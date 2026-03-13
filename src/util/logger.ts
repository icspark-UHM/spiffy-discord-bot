/**
 * @file logger.ts
 *
 * @description Custom logger using pino
 * @author Derek Garcia
 */

import pino from "pino";

const options =
    process.env.NODE_ENV !== "PROD"
        ? {
            level: "info",
            transport: {
                target: "pino-pretty",
                options: {
                    colorize: true,
                    translateTime: "HH:MM:ss",
                    ignore: "pid,hostname",
                },
            },
        }
        : undefined; // default raw JSON for prod

// enable debug if requested
if (process.env.NODE_ENV === "DEBUG" && options?.level) options.level = "debug";

// make logger available globally
const logger = pino(options);
export default logger;