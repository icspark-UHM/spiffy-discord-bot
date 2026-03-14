/**
 * @file messageQueue.ts
 *
 * @description
 * @author Derek Garcia
 */
import type {Message} from "discord.js";
import {SPIFFY_PREFIX} from "../spiffyBot.js";
import {Mutex} from "async-mutex";
import logger from "../../util/logger.js";

export class MessageQueue {
    #messages: Message[] = [];
    #queueLock: Mutex = new Mutex();

    // Add an item to the end
    async enqueue(message: Message) {
        const release = await this.#queueLock.acquire();
        try {
            logger.info(`Assignment | Adding new participant ${message.author.tag} to queue`)
            this.#messages.push(message);
        } finally {
            release()
        }
    }

    // Remove an item from the front
    async dequeue(): Promise<Message | undefined> {
        const release = await this.#queueLock.acquire();
        try {
            return this.#messages.shift();
        } finally {
            release()
        }
    }

    // Check if queue is empty
    async isEmpty(): Promise<boolean> {
        const release = await this.#queueLock.acquire();
        try {
            return this.#messages.length === 0;
        } finally {
            release()
        }
    }

    // Get the size of the queue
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
    async notify() {
        let counter = 1;
        const numItems = this.#messages.length
        for (const i of this.#messages) {
            await i.reply(SPIFFY_PREFIX + `Current waitlist: ${counter} / ${numItems})}`)
            counter += 1
        }
    }
}