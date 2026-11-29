import type { ErrorCode } from "../errors";
import { errorCodes } from "../errors";
import { z } from "./zod";

const messages: Record<ErrorCode, string> = {
  DAYCARE_FULL: "Only up to 2 Pokemon can be registered at a time.",
  INTERNAL_ERROR: "Sorry, something is broken on our end! Woopsy-doodle!",
  INVALID_GENDER: "nidoran-f can only be female.",
  INVALID_JSON: "The request body isn't valid JSON.",
  INVALID_MOVES: "pikachu cannot learn the following move(s): splash.",
  INVALID_REQUEST: "The request is malformed or too large.",
  NOT_FOUND: "GET /api/digimon doesn't exist.",
  POKEAPI_ERROR:
    "Something went wrong with the PokeAPI. Please try again later.",
  POKEAPI_TIMEOUT:
    "The PokeAPI took too long to respond. Please try again later.",
  POKEMON_NOT_FOUND: "Pokemon with name agumon could not be found.",
  POKEMON_OUT_OF_RANGE:
    "Sorry, Pokemon with ID 413 is not allowed. Only Pokemon 1 through 251 are allowed.",
  REGISTRATION_NOT_FOUND:
    "You don't have a Pokemon with registration ID 1 checked in with us.",
  UNAUTHORIZED: "A valid username and password are required.",
  USERNAME_UNAVAILABLE: "The username ash_ketchum is unavailable. Try another.",
  VALIDATION_ERROR: "level: Must be a whole number from 1 to 100",
};

export const errorResponse = z
  .strictObject({
    error: z.strictObject({ code: z.enum(errorCodes), message: z.string() }),
  })
  .openapi("Error");

const descriptions: Record<number, string> = {
  400: "The request is invalid",
  401: "The username or password is missing or incorrect",
  404: "Not found",
  409: "The request conflicts with existing data",
  413: "The request body is too large",
  415: "The request body's encoding isn't supported",
  500: "Something went wrong on the server",
  502: "The PokeAPI is down or returned something unexpected",
  504: "The PokeAPI took too long to respond",
};

export const errors = (codesByStatus: Record<number, ErrorCode[]>) =>
  Object.fromEntries(
    Object.entries(codesByStatus).map(([status, codes]) => [
      status,
      {
        description: descriptions[Number(status)],
        content: {
          "application/json": {
            schema: errorResponse,
            examples: Object.fromEntries(
              codes.map(code => [
                code,
                { value: { error: { code, message: messages[code] } } },
              ]),
            ),
          },
        },
      },
    ]),
  );
