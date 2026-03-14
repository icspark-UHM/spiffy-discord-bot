/**
 * @file config.ts
 *
 * @description Parser for the config yaml file
 * @author Derek Garcia
 */
import * as fs from "node:fs";
import yaml from "js-yaml";
import logger from "./logger.js";
import type { Client } from "discord.js";
import {MentorRegistry} from "./mentorRegistry.js";
import {SpiffyBot} from "../spiffy/spiffyBot.js";

const DEFAULT_CONFIG_PATH = ".config.yaml" as const;


class EmptyConfigError extends Error {
    /**
     * Config file is empty
     */
    constructor() {
        super("Config file is empty");
        this.name = "EmptyConfigError";
        Object.setPrototypeOf(this, EmptyConfigError.prototype);
    }
}

class MissingMentorsError extends Error {
    /**
     * Mentors key not in config or is or no mentors listed
     *
     * @param reason Reason why mentors are missing
     */
    constructor(reason: string) {
        super(`Config file does not have any mentors: ${reason}`);
        this.name = "MissingMentorsError";
        Object.setPrototypeOf(this, MissingMentorsError.prototype);
    }
}

/**
 * Load the config file to configure the bot
 *
 * @param client Discord client to use to register services
 * @throws {EmptyConfigError} when no data is found in the config file
 * @throws {MissingMentorsError} when no channels are listed in the config
 */
export function initBot(client: Client): void {
    logger.info("Configuring bot. . .");
    // load config yaml
    const fileContents: string = fs.readFileSync(DEFAULT_CONFIG_PATH, "utf8");
    const data: Record<string, any> = yaml.load(fileContents) as Record<
        string,
        any
    >;
    if (!data) throw new EmptyConfigError();

    // load and register mentors
    if (!("mentors" in data))
        throw new MissingMentorsError("'mentors' key is missing in the config");
    if (data["mentors"] == undefined)
        throw new MissingMentorsError("'mentors' list is empty");
    const mentorRegistry: MentorRegistry = new MentorRegistry(
        new Map<string, string>(Object.entries(data["mentors"])),
    );

    // create the bot
    new SpiffyBot(client, mentorRegistry)

    logger.info("Config | Configuration complete");
}