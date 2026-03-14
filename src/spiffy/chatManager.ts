/**
 * @file chatWorker.ts
 *
 * @description Manage chats between mentors and participants
 * @author Derek Garcia
 */
import {type Message, type User} from "discord.js";
import {Mutex} from "async-mutex";
import logger from "../util/logger.js";
import type {MentorRegistry} from "../util/mentorRegistry.js";
import {ONE_MINUTE, SPIFFY_PREFIX} from "./spiffyBot.js";


class Chat {
    #mentor: User
    #participant: User
    #nudged: boolean = false
    #lastMessageSent: number = Date.now()

    constructor(mentor: User, participant: User) {
        this.#mentor = mentor
        this.#participant = participant
    }

    async messageMentor(message: string) {
        await this.#mentor.send(message)
        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }

    async forwardMessageToMentor(message: Message) {

        // forward any attachments
        if (message.attachments.size > 0) {
            const files = message.attachments.map(att => att.url);
            await this.#mentor.send({
                content: message.content,
                files: files
            });
        } else {
            // send message
            await this.#mentor.send(message.content)
        }

        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }

    async messageParticipant(message: string) {
        await this.#participant.send(message)
        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }


    async forwardMessageToParticipant(message: Message) {
        // forward any attachments
        if (message.attachments.size > 0) {
            const files = message.attachments.map(att => att.url);
            await this.#participant.send({
                content: message.content,
                files: files
            });
        } else {
            // send message
            await this.#participant.send(message.content)
        }

        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }

    async nudgeMentor() {
        await this.#mentor.send(SPIFFY_PREFIX + `Hey <@${this.#mentor.id}>, are you still there? If you're done with the chat, type \`!spiffy-end\``)
        this.#nudged = true
    }

    isStale(duration: number) {
        return Date.now() - this.#lastMessageSent >= duration;
    }


    async start() {
        await this.messageMentor(SPIFFY_PREFIX + "You are now chatting with a participant!")
        await this.messageParticipant(SPIFFY_PREFIX + "You are now chatting with a mentor! - Please give them a moment to review your question :)")
    }

    async end(stale: boolean = false) {
        const mentorMessage = stale
            ? "Timeout reached, ending the chat"
            : "You have successfully ended the chat"
        await this.messageMentor(SPIFFY_PREFIX + mentorMessage)
        await this.messageParticipant(SPIFFY_PREFIX + "Mentor has ended the chat, DM me again if you have other questions!")
    }


    nudged() {
        return this.#nudged
    }

    lastMessageSent() {
        return this.#lastMessageSent
    }

    mentorID() {
        return this.#mentor.id
    }

    participantID() {
        return this.#participant.id
    }

    participantTag() {
        return this.#participant.tag
    }
}

export class ChatManager {
    #mentorRegistry: MentorRegistry;
    #completeHalpRequestCallback: (mentorID: string) => Promise<void>;
    #chatLock: Mutex = new Mutex();
    // lookups
    #chatIndex: Map<string, Chat> = new Map<string, Chat>()

    #running: boolean = false

    constructor(mentorRegistry: MentorRegistry, completeHalpRequestCallback: (mentorID: string) => Promise<void>) {
        this.#mentorRegistry = mentorRegistry
        this.#completeHalpRequestCallback = completeHalpRequestCallback;
        // start chat monitor script
        this.#monitorStaleChats().then()
    }

    async hasActiveChat(userID: string) {
        const resolve = await this.#chatLock.acquire()
        try {
            return this.#chatIndex.has(userID)
        } finally {
            resolve()
        }
    }

    async forwardMessageToMentor(userID: string, message: Message) {
        const resolve = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToMentor(message)
            logger.info(`Chat | ${this.#chatIndex.get(userID)!.participantTag()} -> ${this.#mentorRegistry.getAlias(this.#chatIndex.get(userID)!.mentorID())}: ${message}`)
        } finally {
            resolve()
        }
    }

    async forwardMessageToParticipant(userID: string, message: Message) {
        const resolve = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToParticipant(message)
            logger.info(`Chat | ${this.#mentorRegistry.getAlias(userID)} -> ${this.#chatIndex.get(userID)!.participantTag()}: ${message}`)
        } finally {
            resolve()
        }
    }


    async startChat(mentor: User, participantMessage: Message) {
        const resolve = await this.#chatLock.acquire()
        try {
            // init conversation
            const chat = new Chat(mentor, participantMessage.author)
            this.#chatIndex.set(mentor.id, chat)
            this.#chatIndex.set(participantMessage.author.id, chat)
            // inform mentor
            await chat.messageMentor(SPIFFY_PREFIX + `Great! Here's what they said:\n\`\`\`${participantMessage.content}\`\`\``)
            await chat.messageMentor(SPIFFY_PREFIX + "Type \`!spiffy-end\` to end the chat")
            // start the conversation
            await chat.start()
            logger.info(`Chat | Chat started between ${this.#mentorRegistry.getAlias(mentor.id)} and ${participantMessage.author.tag}`)
        } finally {
            resolve()
        }
    }


    async endChat(userID: string, stale: boolean = false) {
        const resolve = stale ? null : await this.#chatLock.acquire()
        try {
            // get chat
            const chat = this.#chatIndex.get(userID)!
            // delete chat
            this.#chatIndex.delete(chat.mentorID())
            this.#chatIndex.delete(chat.participantID())
            // send end message
            await chat.end(stale)
            // log end
            const logMessage = `Chat |${stale ? ' (Stale)' : ''} Chat ended between ${this.#mentorRegistry.getAlias(chat.mentorID())} and ${chat.participantTag()}`
            stale ? logger.error(logMessage) : logger.info(logMessage)
            // call the complete halp callback
            await this.#completeHalpRequestCallback(chat.mentorID())

        } finally {
            if (resolve) resolve()
        }

    }

    async #monitorStaleChats() {
        if (this.#running) return; // avoid multiple loops
        this.#running = true;
        logger.info("Stale Chat Monitor | Starting monitor")
        while (this.#running) {
            // run every 3 minutes
            await sleep(3 * ONE_MINUTE)
            logger.info("Stale Chat Monitor | Running monitor")
            const staleConversations: string[] = []
            const resolve = await this.#chatLock.acquire()
            try {
                this.#chatIndex.forEach((c, mid) => {
                    // skip non-mentors
                    if (!this.#mentorRegistry.has(mid)) return
                    // check if mentor needs nudge
                    if (c.isStale(3 * ONE_MINUTE) && !c.nudged()) {
                        c.nudgeMentor()
                        const minutesAgo = Math.floor((Date.now() - c.lastMessageSent()) / ONE_MINUTE)
                        logger.warn(`Nudge | Nudged ${this.#mentorRegistry.getAlias(mid)}, last message was ${minutesAgo} minutes ago`)
                        // end after 5 minutes and a nudge
                    } else if (c.isStale(5 * ONE_MINUTE) && c.nudged()) {
                        staleConversations.push(mid)
                        logger.error(`Stale | ${this.#mentorRegistry.getAlias(mid)} chat marked as stale!`)
                    }
                })
                // end stale conversations
                for (const mid of staleConversations) await this.endChat(mid, true)

            } finally {
                resolve()
            }
            logger.info("Stale Chat Monitor | Monitor run complete")
        }
    }
}


function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}