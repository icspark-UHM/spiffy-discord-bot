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
import {SPIFFY_PREFIX} from "./spiffyBot.js";

const ONE_MINUTE: number = 60 * 1000

class Chat {
    #mentor: User
    #participant: User
    #id: string = generateUID()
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

    async messageParticipant(message: string) {
        await this.#participant.send(message)
        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }

    async nudgeMentor() {
        await this.messageMentor(SPIFFY_PREFIX + `Hey <@${this.#mentor.id}>, are you still there? If you're done with the conversation, type \`!spiffy-end\``)
        this.#nudged = true
    }

    isStale(duration: number) {
        return Date.now() - this.#lastMessageSent >= duration;
    }


    async start() {
        await this.messageMentor(SPIFFY_PREFIX + "You are now chatting with a participant!")
        await this.messageParticipant(SPIFFY_PREFIX + "You are now chatting with a mentor! - Please give them a moment to review your question :)")
    }

    async end(timeout: boolean = false) {
        const mentorMessage = timeout
            ? "Timeout reached, ending the chat"
            : "You have successfully ended the chat"
        await this.messageMentor(SPIFFY_PREFIX + mentorMessage)
        await this.messageParticipant(SPIFFY_PREFIX + "Mentor has ended the chat, DM me again if you have other questions!")
    }


    nudged() {
        return this.#nudged
    }

    mentorID() {
        return this.#mentor.id
    }

    participantID() {
        return this.#participant.id
    }
}

export class ChatManager {
    #mentorRegistry: MentorRegistry;

    #chatLock: Mutex = new Mutex();
    // lookups
    #chatIndex: Map<string, Chat> = new Map<string, Chat>()

    #running: boolean = false

    constructor(mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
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

    async messageMentor(userID: string, message: string) {
        const resolve = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.messageMentor(message)
        } finally {
            resolve()
        }
    }

    async messageParticipant(userID: string, message: string) {
        const resolve = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.messageParticipant(message)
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
        } finally {
            resolve()
        }
    }


    async endChat(userID: string, timeout: boolean = false) {
        const resolve = await this.#chatLock.acquire()
        try {
            // get chat
            const chat = this.#chatIndex.get(userID)!
            // delete chat
            this.#chatIndex.delete(chat.mentorID())
            this.#chatIndex.delete(chat.participantID())
            // send end message
            await chat.end(timeout)
        } finally {
            resolve()
        }

    }

    async #monitorStaleChats() {
        if (this.#running) return; // avoid multiple loops
        this.#running = true;
        logger.info("Starting conversation monitor")
        while (this.#running) {
            // run every 5 minutes
            await sleep(5 * ONE_MINUTE)
            const staleConversations: string[] = []
            const resolve = await this.#chatLock.acquire()
            try {
                this.#chatIndex.forEach((c, mid) => {
                    // check if mentor needs nudge
                    if (c.isStale(3 * ONE_MINUTE) && !c.nudged()) {
                        c.nudgeMentor()
                        // end after 5 minutes and a nudge
                    } else if (c.isStale(5 * ONE_MINUTE) && c.nudged()) {
                        staleConversations.push(mid)
                    }
                })
                // end stale conversations
                for (const mid of staleConversations) await this.endChat(mid, true)

            } finally {
                resolve()
            }
        }
    }
}

function generateUID() {
    return `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}