/**
 * @file mentorStatus.ts
 *
 * @description Util object for tracking mentor busy status
 * @author Derek Garcia
 */
import type {MentorRegistry} from "../../util/mentorRegistry.js";
import logger from "../../util/logger.js";
import {Mutex} from "async-mutex";

export class MentorStatus {
    #mentorRegistry: MentorRegistry;
    readonly #freeMentorIDs: Set<string>;
    #mentorLock: Mutex = new Mutex();

    /**
     * Create new mentor status
     *
     * @param mentorRegistry Lookup for mentors
     */
    constructor(mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        this.#freeMentorIDs = new Set(mentorRegistry.getMentorIDs())
    }

    /**
     * Check if any mentors are available
     *
     * @return True if mentors free, false otherwise
     */
    async anyMentorsAvailable(): Promise<boolean> {
        const release = await this.#mentorLock.acquire()
        try {
            return this.#freeMentorIDs.size !== 0
        } finally {
            release()
        }
    }

    /**
     * Pop a random mentorID from available mentors
     *
     * @return mentor ID if available, undefined otherwise
     */
    async popRandomMentorID(): Promise<string | undefined> {
        const release = await this.#mentorLock.acquire()
        try {
            return Array.from(this.#freeMentorIDs)[Math.floor(Math.random() * this.#freeMentorIDs.size)]
        } finally {
            release()
        }
    }

    /**
     * Mark a mentor as available
     *
     * @param mentorID ID of mentor to mark as free
     */
    async markAsFree(mentorID: string): Promise<void> {
        const release = await this.#mentorLock.acquire()
        try {
            this.#freeMentorIDs.add(mentorID)
            logger.info(`Mentor Status | Marked Mentor ${this.#mentorRegistry.getAlias(mentorID)} as available`)
        } finally {
            release()
        }
    }
}