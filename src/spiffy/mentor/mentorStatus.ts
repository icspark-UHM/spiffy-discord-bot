/**
 * @file mentorStatus.ts
 *
 * @description
 * @author Derek Garcia
 */
import type {MentorRegistry} from "../../util/mentorRegistry.js";
import logger from "../../util/logger.js";
import {Mutex} from "async-mutex";

export class MentorStatus {
    #mentorRegistry: MentorRegistry;
    readonly #freeMentorIDs: Set<string>;
    #mentorLock: Mutex = new Mutex();

    constructor(mentorRegistry: MentorRegistry) {
        this.#mentorRegistry = mentorRegistry
        this.#freeMentorIDs = new Set(mentorRegistry.getMentorIDs())
    }

    async mentorsAvailable() {
        const release = await this.#mentorLock.acquire()
        try {
            return this.#freeMentorIDs.size !== 0
        } finally {
            release()
        }
    }

    async popRandomMentor() {
        const release = await this.#mentorLock.acquire()
        try {
            return Array.from(this.#freeMentorIDs)[Math.floor(Math.random() * this.#freeMentorIDs.size)]!
        } finally {
            release()
        }
    }

    async markAsFree(mentorID: string) {
        const release = await this.#mentorLock.acquire()
        try {
            this.#freeMentorIDs.add(mentorID)
            logger.info(`Mentor Status | Marked ${this.#mentorRegistry.getAlias(mentorID)} as available`)
        } finally {
            release()
        }
    }


}