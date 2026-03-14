/**
 * @file chatWorker.ts
 *
 * @description Manage chats between mentors and participants
 * @author Derek Garcia
 */
import {type Message, type User} from "discord.js";
import {Mutex} from "async-mutex";
import logger from "../../util/logger.js";
import type {MentorRegistry} from "../../util/mentorRegistry.js";
import {ONE_MINUTE, SPIFFY_PREFIX} from "../spiffyBot.js";
import {Chat} from "./chat.js";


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
        const release = await this.#chatLock.acquire()
        try {
            return this.#chatIndex.has(userID)
        } finally {
            release()
        }
    }

    async forwardMessageToMentor(userID: string, message: Message) {
        const release = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToMentor(message)
            logger.info(`Chat | ${this.#chatIndex.get(userID)!.participantTag()} -> ${this.#mentorRegistry.getAlias(this.#chatIndex.get(userID)!.mentorID())}: ${message}`)
        } finally {
            release()
        }
    }

    async forwardMessageToParticipant(userID: string, message: Message) {
        const release = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToParticipant(message)
            logger.info(`Chat | ${this.#mentorRegistry.getAlias(userID)} -> ${this.#chatIndex.get(userID)!.participantTag()}: ${message}`)
        } finally {
            release()
        }
    }


    async startChat(mentor: User, participantMessage: Message) {
        const release = await this.#chatLock.acquire()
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
            release()
        }
    }


    async endChat(userID: string, stale: boolean = false) {
        const release = stale ? null : await this.#chatLock.acquire()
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
            if (release) release()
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
            const release = await this.#chatLock.acquire()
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
                release()
            }
            logger.info("Stale Chat Monitor | Monitor run complete")
        }
    }
}


function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}