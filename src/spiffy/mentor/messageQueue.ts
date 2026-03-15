/**
 * @file messageQueue.ts
 *
 * @description Simple queue for handling messages with critical sections
 * @author Derek Garcia
 */
import type {Message} from "discord.js";
import {SPIFFY_PREFIX} from "../spiffyBot.js";
import {Mutex} from "async-mutex";
import logger from "../../util/logger.js";

export class MessageQueue {
    #messages: Message[] = [];
    #queueLock: Mutex = new Mutex();

    /**
     * Add a message to the queue
     *
     * @param message Participant Discord help message
     */
    async enqueue(message: Message): Promise<void> {
        const release = await this.#queueLock.acquire();
        try {
            logger.info(`Assignment | Adding new Participant ${message.author.tag} to queue`)
            this.#messages.push(message);
        } finally {
            release()
        }
    }

    /**
     * Remove message from front of the queue
     *
     * @return Participant Discord help message
     */
    async dequeue(): Promise<Message> {
        const release = await this.#queueLock.acquire();
        try {
            const message = this.#messages.shift();
            if (message) {
                logger.info(`Assignment | Adding new Participant ${message.author.tag} to queue`)
                return message
            }
            // shouldn't reach here
            throw Error("Attempt to dequeue an empty queue")
        } finally {
            release()
        }
    }

    /**
     * Check if queue is empty
     *
     * @return True if empty, false otherwise
     */
    async isEmpty(): Promise<boolean> {
        const release = await this.#queueLock.acquire();
        try {
            return this.#messages.length === 0;
        } finally {
            release()
        }
    }

    /**
     * Get the size of queue
     *
     * @return Size of queue
     */
    async size(): Promise<number> {
        const release = await this.#queueLock.acquire();
        try {
            return this.#messages.length;
        } finally {
            release()
        }
    }

    /**
     * Notify other users in the queue that a new mentor is up
     */
    async notify(): Promise<void> {
        let counter = 1;
        const numItems = this.#messages.length
        for (const i of this.#messages) {
            await i.reply(SPIFFY_PREFIX + `Current waitlist: ${counter} / ${numItems})}`)
            counter += 1
        }
    }
}