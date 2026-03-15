/**
 * @file mentorManager.ts
 *
 * @description Manager for assigning mentors to participants
 * @author Derek Garcia
 */
import {type Client, Message} from "discord.js";
import logger from "../../util/logger.js";
import {Mutex} from "async-mutex";
import type {MentorRegistry} from "../../util/mentorRegistry.js";
import {ONE_MINUTE, SPIFFY_PREFIX} from "../spiffyBot.js";
import {MentorStatus} from "./mentorStatus.js";
import {MessageQueue} from "./messageQueue.js";


export class MentorManager {
    #client: Client
    #mentorRegistry: MentorRegistry;
    #mentorStatus: MentorStatus;
    // waiters
    #participantHalpWaiter: { wait: () => Promise<void>, wake: () => void } | null = null;
    #mentorFreeWaiter: { wait: () => Promise<void>, wake: () => void } | null = null;
    // locks
    #mentorLock: Mutex = new Mutex();
    // util set to track who isn't busy
    #participantHalpQueue: MessageQueue = new MessageQueue();
    #pendingHalp: Map<string, [Message, { wait: () => Promise<void>, wake: () => void }]> = new Map();

    #running: boolean = false

    /**
     * Create new managers
     *
     * @param client Discord client
     * @param mentorRegistry Registry to lookup mentors
     */
    constructor(client: Client, mentorRegistry: MentorRegistry) {
        this.#client = client
        this.#mentorRegistry = mentorRegistry
        this.#mentorStatus = new MentorStatus(mentorRegistry)
    }

    /**
     * Add a participant to the queue
     *
     * @param message Message to add
     * @return Length of queue
     */
    async enqueue(message: Message): Promise<number> {
        // add to queue
        await this.#participantHalpQueue.enqueue(message)
        // notify that participant joined the queue
        if (this.#participantHalpWaiter) this.#participantHalpWaiter.wake()
        return await this.#participantHalpQueue.size()
    }

    /**
     * Check if a mentor has a help request
     *
     * @param mentorID ID of mentor to check
     * @return True if has request, false otherwise
     */
    async hasPendingHalpRequest(mentorID: string): Promise<boolean> {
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
    async acceptPendingHalpRequest(mentorID: string): Promise<Message> {
        const release = await this.#mentorLock.acquire();
        try {
            const entry = this.#pendingHalp.get(mentorID)
            if (entry) {
                const [pm, wakeup] = entry;
                wakeup.wake()   // notify that mentor accepted request
                logger.info(`Assignment | Assigned Mentor ${this.#mentorRegistry.getAlias(mentorID)} to Participant ${pm.author.tag}`)
                // notify update to queue
                await this.#participantHalpQueue.notify()
                return pm
            }
            // should not reach here
            throw Error(`Mentor ${mentorID} has no pending halp requests`)
        } finally {
            this.#pendingHalp.delete(mentorID)
            release()
        }
    }

    /**
     * Report that chat / halp has been completed
     *
     * @param mentorID
     */
    async completeHalpRequest(mentorID: string): Promise<void> {
        await this.#mentorStatus.markAsFree(mentorID)
        // notify that a mentor is free
        if (this.#mentorFreeWaiter) this.#mentorFreeWaiter.wake()
    }

    /**
     * Start checking halp queue for participants to assign mentors to
     */
    async start(): Promise<void> {
        if (this.#running) return; // avoid multiple loops
        this.#running = true;

        while (this.#running) {
            // wait until person in queue
            if (await this.#participantHalpQueue.isEmpty()) {
                logger.warn("Assignment | No participants need help, checking again in 60 seconds")
                this.#participantHalpWaiter = createWaiter(ONE_MINUTE)
                // wait 1 minute to check again or participant join queue
                await this.#participantHalpWaiter?.wait()
                continue
            }
            // ensure message to process
            const participantMessage = await this.#participantHalpQueue.dequeue()
            if (!participantMessage) continue

            logger.info(`Assignment | Attempting to assign Participant ${participantMessage.author.tag} a mentor`)
            while (true) {
                // wait until mentor is free
                while (!await this.#mentorStatus.anyMentorsAvailable()) {
                    await participantMessage.reply(SPIFFY_PREFIX + "All mentors are busy! 😥 Checking again in a minute")
                    this.#mentorFreeWaiter = createWaiter(ONE_MINUTE)
                    // wait 1 minute to check again or mentor is free
                    await this.#participantHalpWaiter?.wait()
                }
                // attempt to connect random mentor, retry if no id to use
                const randomMentorID = await this.#mentorStatus.popRandomMentorID();
                if (!randomMentorID){
                    logger.warn("Attempted to get mentor but found non-available")
                    continue
                }
                const waiter = createWaiter(ONE_MINUTE)
                // move to pending
                logger.info(`Assignment | Attempting to assign Mentor ${this.#mentorRegistry.getAlias(randomMentorID)} to Participant ${participantMessage.author.tag}`)
                let mentorRelease = await this.#mentorLock.acquire();
                try {
                    this.#pendingHalp.set(randomMentorID, [participantMessage, waiter])
                } finally {
                    mentorRelease()
                }
                // DM halp request to mentor
                const mentorUser = await this.#client.users.fetch(randomMentorID)
                await mentorUser.send(SPIFFY_PREFIX + `<@${mentorUser.id}>\nHalp Requested! Reply 'yes' if available to help`)
                // wait 1 minute to wait for response or mentor response
                await waiter.wait()
                // if no longer pending, then assigned successfully
                if (!this.#pendingHalp.has(randomMentorID)) break

                // if still pending, try again
                logger.error(`Assignment | Failed to assign mentor ${this.#mentorRegistry.getAlias(randomMentorID)} to ${participantMessage.author.tag}`)
                await mentorUser.send(SPIFFY_PREFIX + "Timed out, moving on to the next mentor")
                // remove from pending and set as free
                mentorRelease = await this.#mentorLock.acquire();
                try {
                    this.#pendingHalp.delete(randomMentorID)
                } finally {
                    mentorRelease()
                }
                await this.#mentorStatus.markAsFree(randomMentorID)
            }
        }
    }
}

/**
 * Create a simple waiter that resolves after a timeout or when manually woken.
 *
 * @param ms
 * @returns An object containing:
 * - `wait()` — Returns the promise that resolves when the waiter completes.
 * - `wake()` — Immediately resolves the waiter if it has not already resolved.
 */
function createWaiter(ms: number): { wait: () => Promise<void>, wake: () => void } {
    // placeholder sleep function
    let resolveFn!: () => void
    const promise = new Promise<void>(resolve => {
        resolveFn = resolve
        setTimeout(resolve, ms)
    })

    return {
        // Returns the promise that resolves when the waiter completes
        wait: () => promise,
        // Immediately resolves the waiter, waking any awaiting code
        wake: () => resolveFn()
    }
}
