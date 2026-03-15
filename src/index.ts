/**
 * @file index.ts
 *
 * @description Configure and launch bot
 * @author Derek Garcia
 */

import dotenv from "dotenv";
import { Client, Events, GatewayIntentBits, Partials } from "discord.js";
import logger from "./util/logger.js";
import { initBot } from "./util/config.js";

const BOT_AVATAR_PATH = new URL("./assets/spiffy_avatar.webp", import.meta.url);

dotenv.config(); // load .env

// Create a new discord client instance
const client = new Client({
  intents: [
    GatewayIntentBits.DirectMessages, // direct messages
    GatewayIntentBits.MessageContent, // content of messages
  ],
  partials: [Partials.Channel], // required for DMs
});

// Report when client is ready
client.once(Events.ClientReady, async (readyClient) => {
  logger.info(`Main | Logged in as ${readyClient.user.tag}`);
  // set spiffy avatar
  // todo - disabled since exceeding rate limit
  // try {
  //   await readyClient.user.setAvatar(BOT_AVATAR_PATH.pathname);
  //   logger.info("Main | Avatar set");
  // } catch (err) {
  //   logger.error(err);
  // }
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
