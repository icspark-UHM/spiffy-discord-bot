/**
 * @file spiffyBot.ts
 *
 * @description Bot to dm that connects participants to mentors
 * @author Derek Garcia
 */

import {ChannelType, type Client, Message, type User,} from "discord.js";
import type {MentorRegistry} from "../util/mentorRegistry.js";
import {MentorPairWorker} from "./mentorPairWorker.js";

class Conversation {
    mentor: User
    participant: User

    constructor(mentor: User, participant: User) {
        this.mentor = mentor
        this.participant = participant
    }

    async start() {
        await this.mentor.send("**Spiffy** | You are now chatting with a participant!")
        await this.participant.send("**Spiffy** | You are now chatting with a mentor! - Please give them a moment to review your question :)")
    }
}

export class SpiffyBot {
    #mentorRegistry: MentorRegistry;
    #mentorPairWorker: MentorPairWorker;
    #pendingParticipantHalp: Set<string> = new Set<string>();
    #mentorConversationIndex: Map<string, Conversation> = new Map<string, Conversation>()
    #participantConversationIndex: Map<string, Conversation> = new Map<string, Conversation>()

    /**
     * Create new bot
     *
     * @param mentorRegistry Registry of mentors to DM
     * @param client Discord client to setup events
     */
    constructor(client: Client, mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        this.#mentorPairWorker = new MentorPairWorker(client, mentorRegistry)
        // start the pair worker
        this.#mentorPairWorker.start().then()

        // configure discord events
        this.#setupEventHandlers(client)
    }

    /**
     * Set up the relay to listen to transmit channels and post to receive channels
     *
     * @param client Client use to register events
     */
    #setupEventHandlers(client: Client): void {

        // User DMs Bot
        client.on('messageCreate', async message => {
            if (message.author.bot) return // ignore messages from self
            if (message.channel.type !== ChannelType.DM) return // ignore any non-dms

            // check if dm from mentor or participant
            this.#mentorRegistry.has(message.author.id)
                ? await this.#handleMentorDM(message)
                : await this.#handleParticipantDM(message)
        });

        // todo - timer to check all channels when no dms to release mentor
    }

    async #handleMentorDM(message: Message) {
        const conversation = this.#mentorConversationIndex.get(message.author.id)
        // Existing conversation -
        if (conversation) {
            // mentor ends conversation
            if (message.content.toLowerCase() == '!spiffy-end') {
                this.#mentorConversationIndex.delete(message.author.id)
                await conversation.participant.send("**Spiffy** | Mentor has ended the chat, DM me again if you have other questions!")
                await conversation.mentor.send("**Spiffy** | You have successfully ended the chat")
                // just forward message to participant
            } else {
                await conversation.participant.send(message.content)
            }
            return
        }

        // accepting a request
        if (await this.#mentorPairWorker.hasPendingHalpRequest(message.author.id) && message.content.toLowerCase() == 'yes') {
            const participantMessage = await this.#mentorPairWorker.acceptPendingHalpRequest(message.author.id)
            this.#pendingParticipantHalp.delete(participantMessage.author.id)
            // init conversation
            const conversation = new Conversation(message.author, participantMessage.author)
            this.#mentorConversationIndex.set(message.author.id, conversation)
            this.#participantConversationIndex.set(participantMessage.author.id, conversation)
            // inform mentor
            await message.author.send(`**Spiffy** | Great! Here's what they said:\n\`\`\`${participantMessage.content}\`\`\`\``)
            await message.author.send("**Spiffy** | Type \`!spiffy-end\` to end the conversation")
            // start the conversation
            await conversation.start()
            return
        }
    }

    async #handleParticipantDM(message: Message) {
        const conversation = this.#participantConversationIndex.get(message.author.id)
        // Existing conversation - just forward message to mentor
        if (conversation) {
            await conversation.mentor.send(message.content)
            return
        }

        // Start a new conversation if not already pending (prevent spamming)
        if (!this.#pendingParticipantHalp.has(message.author.id)) {
            const waitlistSize = await this.#mentorPairWorker.enqueue(message)
            this.#pendingParticipantHalp.add(message.author.id)
            // let participant know we're searching
            let receivedMessage = "**Spiffy** | Connecting you to a mentor!"
            // add queue details if waitlist
            if (waitlistSize > 1) receivedMessage += ` Current waitlist: ${waitlistSize}`
            await message.reply(receivedMessage)
            await message.author.send("**Spiffy** | Any other messages will be ignored until connected with a mentor")
        }

    }
}

