/**
 * @file mentorPairWorker.ts
 *
 * @description
 * @author Derek Garcia
 */
import {type Client, Message} from "discord.js";
import logger from "../util/logger.js";
import {Mutex} from "async-mutex";
import type {MentorRegistry} from "../util/mentorRegistry.js";
import {SPIFFY_PREFIX} from "./spiffyBot.js";

class MessageQueue {
    #items: Message[] = [];

    // Add an item to the end
    enqueue(item: Message) {
        this.#items.push(item);
    }

    // Remove an item from the front
    dequeue(): Message | undefined {
        return this.#items.shift();
    }

    // Check if queue is empty
    isEmpty(): boolean {
        return this.#items.length === 0;
    }

    // Get the size of the queue
    size(): number {
        return this.#items.length;
    }

    /**
     * Notify other users in the queue that a new mentor is up
     */
    async notify() {
        let counter = 1;
        const numItems = this.#items.length
        for (const i of this.#items) {
            await i.reply(SPIFFY_PREFIX + `Current waitlist: ${counter} / ${numItems})}`)
            counter += 1
        }
    }
}

export class MentorPairWorker {
    #client: Client
    #mentorRegistry: MentorRegistry;
    #freeMentorIDs: Set<string>;
    // locks
    #queueLock: Mutex = new Mutex();
    #mentorLock: Mutex = new Mutex();
    // util set to track who isn't busy
    #participantHalpQueue: MessageQueue = new MessageQueue();
    #pendingHalp: Map<string, [Message, { wait: () => Promise<void>, wake: () => void }]> = new Map();

    #running: boolean = false

    /**
     * Create new worker
     *
     * @param client Discord client
     * @param mentorRegistry Registry to lookup mentors
     */
    constructor(client: Client, mentorRegistry: MentorRegistry) {
        this.#client = client
        this.#mentorRegistry = mentorRegistry
        this.#freeMentorIDs = new Set(mentorRegistry.getMentorIDs())
    }

    /**
     * Add a participant to the queue
     *
     * @param message Message to add
     * @return Length of queue
     */
    async enqueue(message: Message) {
        const release = await this.#queueLock.acquire();
        try {
            logger.info(`Adding new participant to queue: ${message.author.tag}`)
            this.#participantHalpQueue.enqueue(message)
            return this.#participantHalpQueue.size()
        } finally {
            release()
        }
    }

    /**
     * Check if a mentor has a help request
     *
     * @param mentorID ID of mentor to check
     * @return True if has request, false otherwise
     */
    async hasPendingHalpRequest(mentorID: string) {
        const release = await this.#mentorLock.acquire();
        try {
            return this.#pendingHalp.has(mentorID)
        } finally {
            release()
        }

    }

    /**
     * Accept help request
     *
     * @param mentorID ID of accepting mentor
     * @return Original participant message
     */
    async acceptPendingHalpRequest(mentorID: string) {
        await this.#notifyQueue()
        const release = await this.#mentorLock.acquire();
        try {
            const entry = this.#pendingHalp.get(mentorID)
            if (entry) {
                const [pm, wakeup] = entry;
                wakeup.wake()   // notify that mentor accepted request
                logger.info(`Assigned mentor ${this.#mentorRegistry.getAlias(mentorID)} to ${pm.author.tag}`)
                return pm
            }

            throw Error(`${mentorID} has no pending halp requests`)
        } finally {
            this.#pendingHalp.delete(mentorID)
            release()
        }
    }

    async start() {
        if (this.#running) return; // avoid multiple loops
        this.#running = true;

        while (this.#running) {
            // wait until person in queue
            if (this.#participantHalpQueue.isEmpty()) {
                logger.warn("No participants need help, checking again in 5 seconds")
                await sleep(5000)
                continue
            }
            // ensure message to process
            const participantMessage = this.#participantHalpQueue.dequeue()
            if (!participantMessage) continue


            logger.info(`Attempting to assign ${participantMessage.author.tag} a mentor`)
            while (true) {
                // wait until mentor is free
                while (this.#freeMentorIDs.size === 0) {
                    await participantMessage.reply(SPIFFY_PREFIX + "All mentors are busy! 😥 Checking again in a minute")
                    await sleep(60000)
                }
                // attempt to connect random mentor
                const randomMentorID = Array.from(this.#freeMentorIDs)[Math.floor(Math.random() * this.#freeMentorIDs.size)]!;
                // move to pending

                let mentorRelease = await this.#mentorLock.acquire();
                const waiter = createMentorResponseWaiter(60000)
                try {
                    this.#freeMentorIDs.delete(randomMentorID)
                    logger.info(`Attempting to assign mentor ${this.#mentorRegistry.getAlias(randomMentorID)} to ${participantMessage.author.tag}`)
                    this.#pendingHalp.set(randomMentorID, [participantMessage, waiter])
                } finally {
                    mentorRelease()
                }
                const mentorUser = await this.#client.users.fetch(randomMentorID)
                await mentorUser.send(SPIFFY_PREFIX + `<@${mentorUser.id}>\nHalp Requested! Reply 'yes' if available to help`)
                // wait 1 minute to wait for response or mentor response
                await waiter.wait()

                // if not pending, then assigned successfully
                if (!this.#pendingHalp.has(randomMentorID)) break

                // if still pending, try again
                logger.error(`Failed to assign mentor ${this.#mentorRegistry.getAlias(randomMentorID)} to ${participantMessage.author.tag}`)
                await mentorUser.send("Timed out, moving on to the next mentor")
                mentorRelease = await this.#mentorLock.acquire();
                try {
                    this.#pendingHalp.delete(randomMentorID)
                } finally {
                    mentorRelease()
                }
                this.#freeMentorIDs.add(randomMentorID)
            }
        }
    }

    /**
     * Notify all participants in the queue that the line is moving
     * @private
     */
    async #notifyQueue() {
        const release = await this.#queueLock.acquire();
        try {
            await this.#participantHalpQueue.notify()
        } finally {
            release()
        }
    }

}

function createMentorResponseWaiter(ms: number) {
    let resolveFn!: () => void

    const promise = new Promise<void>(resolve => {
        resolveFn = resolve
        setTimeout(resolve, ms)
    })

    return {
        wait: () => promise,
        wake: () => resolveFn()
    }
}


function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
