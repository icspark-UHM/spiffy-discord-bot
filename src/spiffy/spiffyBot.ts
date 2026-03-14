/**
 * @file spiffyBot.ts
 *
 * @description Bot to dm that connects participants to mentors
 * @author Derek Garcia
 */

import {ChannelType, type Client, Message,} from "discord.js";
import type {MentorRegistry} from "../util/mentorRegistry.js";
import {MentorPairWorker} from "./mentorPairWorker.js";
import {Mutex} from "async-mutex";
import {ChatManager} from "./chatManager.js";
import logger from "../util/logger.js";

const END_CHAT_COMMAND = '!spiffy-end'
const SPIFFY_FIRST_MESSAGE = "Hi, I’m Spiffy, a bot here to help you anonymously connect with a mentor! " +
    "I’m here to help you be on your way. You don’t need to share any personally identifiable information unless " +
    "you want to. I’m just a friendly space dog, so please be kind to me and to the mentor assisting you."
export const SPIFFY_PREFIX = "**Spiffy** | "
export const ONE_MINUTE: number = 60 * 1000

export class MentorStatus {
    #mentorRegistry: MentorRegistry;
    readonly #freeMentorIDs: Set<string>;
    #mentorLock: Mutex = new Mutex();

    constructor(mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        this.#freeMentorIDs = new Set(mentorRegistry.getMentorIDs())
    }

    async mentorsAvailable() {
        const resolve = await this.#mentorLock.acquire()
        try {
            return this.#freeMentorIDs.size !== 0
        } finally {
            resolve()
        }
    }

    async popRandomMentor() {
        const resolve = await this.#mentorLock.acquire()
        try {
            return Array.from(this.#freeMentorIDs)[Math.floor(Math.random() * this.#freeMentorIDs.size)]!
        } finally {
            resolve()
        }
    }

    async markAsFree(mentorID: string) {
        const resolve = await this.#mentorLock.acquire()
        try {
            this.#freeMentorIDs.add(mentorID)
            logger.info(`Mentor Status | Marked ${this.#mentorRegistry.getAlias(mentorID)} as available`)
        } finally {
            resolve()
        }
    }


}

export class SpiffyBot {
    #mentorRegistry: MentorRegistry;
    #mentorPairWorker: MentorPairWorker;
    #chatManager: ChatManager;

    #pendingParticipantHalpLock: Mutex = new Mutex();
    #pendingParticipantHalp: Set<string> = new Set<string>();
    #seenParticipantIDs: Set<string> = new Set<string>();

    /**
     * Create new bot
     *
     * @param mentorRegistry Registry of mentors to DM
     * @param client Discord client to setup events
     */
    constructor(client: Client, mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        this.#mentorPairWorker = new MentorPairWorker(client, mentorRegistry)
        this.#chatManager = new ChatManager(mentorRegistry, this.#mentorPairWorker.completeHalpRequest.bind(this.#mentorPairWorker));
        // start the pair worker
        this.#mentorPairWorker.start().then()

        // User DMs Bot
        client.on('messageCreate', async message => {
            if (message.author.bot) return // ignore messages from self
            if (message.channel.type !== ChannelType.DM) return // ignore any non-dms

            // check if dm from mentor or participant
            this.#mentorRegistry.has(message.author.id)
                ? await this.#handleMentorDM(message)
                : await this.#handleParticipantDM(message)
        });
    }


    async #handleMentorDM(message: Message) {
        logger.debug(`Mentor | Received message from ${this.#mentorRegistry.getAlias(message.author.id)}`)
        // Existing chat
        if (await this.#chatManager.hasActiveChat(message.author.id)) {
            message.content.toLowerCase() === END_CHAT_COMMAND
                // mentor ends chat
                ? await this.#chatManager.endChat(message.author.id)
                // just forward message to participant
                : await this.#chatManager.messageParticipant(message.author.id, message.content)
            return
        }

        // Accept a help request
        if (await this.#mentorPairWorker.hasPendingHalpRequest(message.author.id) && message.content.toLowerCase() == 'yes') {
            const resolve = await this.#pendingParticipantHalpLock.acquire()
            try {
                // get participant
                const participantMessage = await this.#mentorPairWorker.acceptPendingHalpRequest(message.author.id)
                this.#pendingParticipantHalp.delete(participantMessage.author.id)
                // start chat
                await this.#chatManager.startChat(message.author, participantMessage)
            } finally {
                resolve()
            }
        }
    }

    async #handleParticipantDM(message: Message) {
        logger.debug(`Participant | Received message from ${message.author.tag}`)
        // Existing chat - just forward message to mentor
        if (await this.#chatManager.hasActiveChat(message.author.id)) {
            await this.#chatManager.messageMentor(message.author.id, message.content)
            return
        }

        // Start a new chat if not already pending (prevent spamming)
        const resolve = await this.#pendingParticipantHalpLock.acquire()
        try {
            // exit early if already pending
            if (this.#pendingParticipantHalp.has(message.author.id)) {
                logger.warn(`Participant | ${message.author.tag} is already queued for a mentor, ignoring message`)
                return
            }
            // add to waitlist
            const waitlistSize = await this.#mentorPairWorker.enqueue(message)
            this.#pendingParticipantHalp.add(message.author.id)
            // let participant know we're searching
            let receivedMessage = this.#seenParticipantIDs.has(message.author.id)
                ? "Connecting you to a mentor!"
                : SPIFFY_FIRST_MESSAGE
            // add queue details if waitlist
            if (waitlistSize > 1) receivedMessage += `\nCurrent waitlist: ${waitlistSize}`
            await message.reply(SPIFFY_PREFIX + receivedMessage)
            await message.author.send(SPIFFY_PREFIX + "Any other messages will be ignored until connected with a mentor")
            // cache participant ID so only present large welcome message once
            this.#seenParticipantIDs.add(message.author.id)
            logger.info(`Participant | Added ${message.author.tag} to mentor queue`)
        } finally {
            resolve()
        }
    }
}

