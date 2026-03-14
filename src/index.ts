/**
 * @file index.ts
 *
 * @description Configure and launch bot
 * @author Derek Garcia
 */

import dotenv from "dotenv";
import {Client, Events, GatewayIntentBits, Partials} from "discord.js";
import logger from "./util/logger.js";
import { initBot } from "./util/config.js";


dotenv.config(); // load .env


// Create a new discord client instance
const client = new Client({
    intents: [
        GatewayIntentBits.DirectMessages, // direct messages
        GatewayIntentBits.MessageContent, // content of messages
    ],
    partials: [Partials.Channel] // required for DMs
});

// Wait until client is ready
client.once(Events.ClientReady, (readyClient) => {
    logger.info(`Main | Logged in as ${readyClient.user.tag}`);
});

// attempt to load config that configures bot
try {
    initBot(client);
} catch (err) {
    logger.error(err);
    process.exit(1);
}

// Launch the bot
client
    .login(process.env.TOKEN)
    .then(() => logger.info("Main | Bot is online!"));