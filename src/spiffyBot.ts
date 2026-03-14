/**
 * @file spiffyBot.ts
 *
 * @description Bot to dm that connects participants to mentors
 * @author Derek Garcia
 */

import {type Client,} from "discord.js";
import {UserRegistry} from "./util/userRegistry.js";


export class SpiffyBot {
    #mentorRegistry: UserRegistry;

    /**
     * Create new bot
     *
     * @param mentorRegistry Registry of mentors to DM
     * @param client Discord client to setup events
     */
    constructor(mentorRegistry: UserRegistry, client: Client) {
        this.#mentorRegistry = mentorRegistry

        // configure discord events
        this.#setupEventHandlers(client)
    }

    /**
     * Set up the relay to listen to transmit channels and post to receive channels
     *
     * @param client Client to add listener to
     */
    #setupEventHandlers(client: Client): void {
        // todo
    }

}

