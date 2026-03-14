/**
 * @file mentorRegistry.ts
 *
 * @description Registry for mapping for discord mentors
 * @author Derek Garcia
 */
import logger from "./logger.js";

/**
 * DTO for mentors
 */
export interface MentorDTO {
    id: string;
    alias: string;
}

/**
 * Format a user DTO
 *
 * @param userDTO User DTO to format
 * @return Formated DTO string
 */
export function formatUserDTO(userDTO: MentorDTO): string {
    return `${userDTO.alias}:${userDTO.id}`;
}

class DuplicateIDError extends Error {
    /**
     * Attempt to register mentor with existing alias
     *
     * @param id ID of user
     * @param existingAlias Alias of user that the alias is already registered as
     */
    constructor(id: string, existingAlias: string) {
        super(`ID '${id}' already registered as '${existingAlias}'`);
        this.name = "DuplicateIDError";
        Object.setPrototypeOf(this, DuplicateIDError.prototype);
    }
}

class MentorNotFound extends Error {
    /**
     * Could not find mentor in the registry
     *
     * @param id ID used to attempt to find channel
     */
    constructor(id: string) {
        super(`Channel not found using the provided identifier: ${id}`);
        this.name = "MentorNotFoundError";
        Object.setPrototypeOf(this, MentorNotFound.prototype);
    }
}

export class MentorRegistry {
    #registry: Map<string, MentorDTO> = new Map<string, MentorDTO>();

    /**
     * Create new registry for tracking mentor ids and aliases
     *
     * @param mentors Map of users from the config file
     * @throws {DuplicateIDError} if attempt to register user with existing alias
     */
    constructor(mentors: Map<string, string>) {
        // add each user to the registry
        mentors.forEach((id: string, alias: string) => {
            const mentorDTO = {id, alias};
            // validate unique ID
            const existing = this.#registry.get(id);
            if (existing)
                throw new DuplicateIDError(id, existing.alias);
            // add to registry
            this.#registry.set(id, mentorDTO);
            // success
            logger.debug(
                `Registry | Registered user: ${formatUserDTO(mentorDTO)}`,
            );
        });
    }
}