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
import {ONE_MINUTE} from "../spiffyBot.js";
import {Chat} from "./chat.js";


export class ChatManager {
    #mentorRegistry: MentorRegistry;
    #chatLock: Mutex = new Mutex();
    // lookups
    #chatIndex: Map<string, Chat> = new Map<string, Chat>()

    #running: boolean = false

    /**
     * Create new chat manager
     *
     * @param mentorRegistry Lookup for mentors
     */
    constructor(mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        // start chat monitor script
        this.#monitorStaleChats().then()
    }

    /**
     * Check if user has an active chat
     *
     * @param userID Discord User ID
     * @return True if active chat, false otherwise
     */
    async hasActiveChat(userID: string): Promise<boolean> {
        const release = await this.#chatLock.acquire()
        try {
            return this.#chatIndex.has(userID)
        } finally {
            release()
        }
    }

    /**
     * Forward message to mentor
     *
     * @param userID Discord user ID associated with the chat
     * @param message Message to forward
     */
    async forwardMessageToMentor(userID: string, message: Message): Promise<void> {
        const release = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToMentor(message)
        } finally {
            release()
        }
    }

    /**
     * Forward message to participant
     *
     * @param userID Discord user ID associated with the chat
     * @param message Message to forward
     */
    async forwardMessageToParticipant(userID: string, message: Message): Promise<void> {
        const release = await this.#chatLock.acquire()
        try {
            await this.#chatIndex.get(userID)!.forwardMessageToParticipant(message)
        } finally {
            release()
        }
    }

    /**
     * Start a new chat between a mentor and participant
     *
     * @param mentor Mentor Discord user
     * @param participantMessage Participant message request for help
     */
    async startNewChat(mentor: User, participantMessage: Message): Promise<void> {
        const release = await this.#chatLock.acquire()
        try {
            // init conversation
            const chat = new Chat(this.#mentorRegistry.getAlias(mentor.id)!, mentor, participantMessage.author)
            this.#chatIndex.set(mentor.id, chat)
            this.#chatIndex.set(participantMessage.author.id, chat)
            // inform mentor
            await chat.messageMentorAsSpiffy(`Great! Here's what they said:\n\`\`\`${participantMessage.content}\`\`\``)
            await chat.messageMentorAsSpiffy("Type \`!spiffy-end\` to end the chat")
            // start the conversation
            await chat.start()
        } finally {
            release()
        }
    }

    /**
     * End a chat between a mentor and participant
     *
     * @param mentorID Discord ID of mentor
     * @param stale Was the chat ended because stale (Default: False)
     */
    async endChat(mentorID: string, stale: boolean = false): Promise<void> {
        // if stale already have lock - todo this is hack fix
        const release = stale ? null : await this.#chatLock.acquire()
        try {
            // get chat
            const chat = this.#chatIndex.get(mentorID)!
            // delete chat
            this.#chatIndex.delete(chat.mentorID())
            this.#chatIndex.delete(chat.participantID())
            // send end message
            await chat.end(stale)
        } finally {
            if (release) release()
        }
    }

    /**
     * Start background task to regularly check chats to ensure they're active
     * Nudge mentors if no activity and end stale chats
     *
     * @private
     */
    async #monitorStaleChats(): Promise<void> {
        if (this.#running) return; // avoid multiple loops
        this.#running = true;

        logger.info("Stale Chat Monitor | Starting monitor")
        while (this.#running) {
            // run every 3 minutes
            await sleep(3 * ONE_MINUTE)
            logger.info("Stale Chat Monitor | Running monitor")
            const staleConversations: string[] = []
            const release = await this.#chatLock.acquire()  // prevent any message updates while checking
            try {
                this.#chatIndex.forEach((chat, userID) => {
                    // skip non-mentors
                    if (!this.#mentorRegistry.has(userID)) return

                    const now = Date.now()
                    const lastSent = chat.lastMessageSent()
                    const minutesAgo = Math.floor((now - lastSent) / ONE_MINUTE)

                    // check if mentor needs nudge (No message in past 3 minutes)
                    if (chat.isStale(3 * ONE_MINUTE) && !chat.nudged()) {
                        chat.nudgeMentor()
                        logger.warn(`Nudge | Nudged ${this.#mentorRegistry.getAlias(userID)}, last message was ${minutesAgo} minutes ago`)
                        return
                    }

                    // check if chat is stale (No message in past 5 minutes)
                    if (chat.isStale(5 * ONE_MINUTE) && chat.nudged()) {
                        staleConversations.push(userID)
                        logger.error(`Stale | ${this.#mentorRegistry.getAlias(userID)} chat marked as stale!`)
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

/**
 * Util sleep function
 *
 * @param ms Milliseconds to sleep for
 */
function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}