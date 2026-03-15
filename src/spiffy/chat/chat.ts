/**
 * @file chat.ts
 *
 * @description
 * @author Derek Garcia
 */
import type {Message, User} from "discord.js";
import {SPIFFY_PREFIX} from "../spiffyBot.js";
import logger from "../../util/logger.js";
import type {MentorRegistry} from "../../util/mentorRegistry.js";

export class Chat {
    readonly #mentorAlias: string
    readonly #mentor: User
    #participant: User
    // chat status
    #started: boolean = false
    #nudged: boolean = false
    #lastMessageSent: number = Date.now()

    /**
     * Start a new chat between a mentor and participant
     *
     * @param mentorAlias Alias for discord mentor
     * @param mentor Mentor Discord User
     * @param participant Participant Discord User
     */
    constructor(mentorAlias: string, mentor: User, participant: User) {
        this.#mentorAlias = mentorAlias
        this.#mentor = mentor
        this.#participant = participant
    }

    /**
     * Forward a message to discord user
     *
     * @param user Discord user to dm
     * @param message Message to forward
     * @private
     */
    async #forwardMessage(user: User, message: Message): Promise<void> {
        const files = message.attachments.size > 0 ? message.attachments.map(att => att.url) : []
        files.length > 0
            // send with files
            ? await user.send({
                content: message.content,
                files: files
            })
            // just send message
            : await user.send(message.content)

        // mark as active
        this.#lastMessageSent = Date.now()
        this.#nudged = false
    }

    /**
     * Send a DM as Spiffy to the mentor
     *
     * @param messageContent Content of the message
     */
    async messageMentorAsSpiffy(messageContent: string): Promise<void> {
        await this.#mentor.send(SPIFFY_PREFIX + messageContent)
    }

    /**
     * Forward a Discord message to the mentor
     *
     * @param message Discord Message
     */
    async forwardMessageToMentor(message: Message): Promise<void> {
        // forward message
        await this.#forwardMessage(this.#mentor, message)
        // log
        if(message.content) logger.info(`Chat | Participant ${this.#participant.tag} -> Mentor ${this.#mentorAlias}: ${message.content}`)
        message.attachments.forEach((att) => logger.info(`Chat | Participant ${this.#participant.tag} -> Mentor ${this.#mentorAlias}: Sent file ${att.url}`))
    }

    /**
     * Send a DM as Spiffy to the participant
     *
     * @param messageContent Content of the message
     */
    async messageParticipantAsSpiffy(messageContent: string): Promise<void> {
        await this.#participant.send(SPIFFY_PREFIX + messageContent)
    }


    /**
     * Forward a Discord message to the participant
     *
     * @param message Discord Message
     */
    async forwardMessageToParticipant(message: Message): Promise<void> {
        // forward message
        await this.#forwardMessage(this.#mentor, message)
        // log
        if(message.content) logger.info(`Chat | Mentor ${this.#mentorAlias} -> Participant ${this.#participant.tag}: ${message.content}`)
        message.attachments.forEach((att) => logger.info(`Chat | Mentor ${this.#mentorAlias} -> Participant ${this.#participant.tag}: Sent file ${att.url}`))
    }

    /**
     * Send a mentor a nudge notification
     */
    async nudgeMentor(): Promise<void> {
        await this.messageMentorAsSpiffy(`Hey <@${this.#mentor.id}>, are you still there? If you're done with the chat, type \`!spiffy-end\``)
        this.#nudged = true
    }

    /**
     * Check if the chat is stale or inactive
     *
     * @param duration Duration in ms to consider the chat stale
     * @return True if stale, false otherwise
     */
    isStale(duration: number): boolean {
        return Date.now() - this.#lastMessageSent >= duration;
    }


    /**
     * Initiate the chat
     */
    async start(): Promise<void> {
        // only start once
        if (this.#started) return
        this.#started = true
        // send messages
        await this.messageMentorAsSpiffy("You are now chatting with a participant!")
        await this.messageParticipantAsSpiffy("You are now chatting with a mentor! - Please give them a moment to review your question :)")
        // log start
        logger.info(`Chat | Chat started between Mentor ${this.#mentorAlias} and Participant ${this.#participant.tag}`)
    }

    /**
     * End the chat
     *
     * @param stale Chat ended because stale (Default: False)
     */
    async end(stale: boolean = false): Promise<void> {
        const mentorMessage = stale
            ? "Timeout reached, ending the chat"
            : "You have successfully ended the chat"
        // message
        await this.messageMentorAsSpiffy(mentorMessage)
        await this.messageParticipantAsSpiffy("Mentor has ended the chat, DM me again if you have other questions!")
        // chat is single use - don't set this.#started back to false
        // log end
        const logMessage = `Chat |${stale ? ' (Stale)' : ''} Chat ended between Mentor ${this.#mentorAlias} and Participant ${this.#participant.tag}`
        stale ? logger.error(logMessage) : logger.info(logMessage)
    }

    /**
     * @return True if mentor has been nudged, false otheriwse
     */
    nudged(): boolean {
        return this.#nudged
    }

    /**
     * @return Timestamp in ms when last message was sent
     */
    lastMessageSent(): number {
        return this.#lastMessageSent
    }

    /**
     * @return Discord ID of mentor
     */
    mentorID() {
        return this.#mentor.id
    }

    /**
     * @return Discord ID of participant
     */
    participantID() {
        return this.#participant.id
    }

    /**
     * @return Discord tag of participant
     */
    participantTag() {
        return this.#participant.tag
    }
}