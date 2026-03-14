/**
 * @file chat.ts
 *
 * @description
 * @author Derek Garcia
 */
import type {Message, User} from "discord.js";
import {SPIFFY_PREFIX} from "../spiffyBot.js";

export class Chat {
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