import type { RouteConfig } from "@asteasolutions/zod-to-openapi";
import {
  messageResponse,
  pickupResponse,
  pokemonDetailsResponse,
  registeredPokemonResponse,
  registrationResponse,
  speciesResponse,
} from "../routers/responses";
import {
  credentialsBody,
  pokemonRegistrationBody,
  registrationParams,
  speciesParams,
  stepsParams,
} from "../routers/schemas";
import { errors } from "./errors";
import type { z } from "./zod";

export const BASIC_AUTH = "basicAuth";

const security = [{ [BASIC_AUTH]: [] }];

const json = (schema: z.ZodType, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

const body = (schema: z.ZodType) => ({
  body: { required: true, content: { "application/json": { schema } } },
});

const pokeApiErrors = errors({
  502: ["POKEAPI_ERROR"],
  504: ["POKEAPI_TIMEOUT"],
});

const bodyErrors = errors({
  413: ["INVALID_REQUEST"],
  415: ["INVALID_REQUEST"],
});

const operations: RouteConfig[] = [
  {
    method: "get",
    path: "/api/pokemon/{idOrName}",
    operationId: "getSpecies",
    tags: ["Pokemon"],
    summary: "Look up a Pokemon species",
    description:
      "Gets what you need to know about a species to register one of your own. Only Generations I and II are supported.",
    request: { params: speciesParams },
    responses: {
      200: json(speciesResponse, "The species"),
      ...errors({
        400: ["VALIDATION_ERROR", "POKEMON_OUT_OF_RANGE", "INVALID_REQUEST"],
        404: ["POKEMON_NOT_FOUND"],
        500: ["INTERNAL_ERROR"],
      }),
      ...pokeApiErrors,
    },
  },
  {
    method: "post",
    path: "/api/trainer/register",
    operationId: "registerTrainer",
    tags: ["Trainer"],
    summary: "Sign up as a trainer",
    description:
      "Every other trainer endpoint requires the username and password you sign up with.",
    request: body(credentialsBody),
    responses: {
      201: json(messageResponse, "You're signed up"),
      ...errors({
        400: ["VALIDATION_ERROR", "INVALID_JSON"],
        409: ["USERNAME_UNAVAILABLE"],
        500: ["INTERNAL_ERROR"],
      }),
      ...bodyErrors,
    },
  },
  {
    method: "post",
    path: "/api/trainer/pokemon",
    operationId: "registerPokemon",
    tags: ["Daycare"],
    summary: "Leave a Pokemon at the daycare",
    description:
      "You can leave up to 2 Pokemon at a time. Their experience starts at the minimum for their level.",
    security,
    request: body(pokemonRegistrationBody),
    responses: {
      201: json(registrationResponse, "The Pokemon is registered"),
      ...errors({
        400: [
          "VALIDATION_ERROR",
          "INVALID_JSON",
          "INVALID_MOVES",
          "INVALID_GENDER",
          "POKEMON_OUT_OF_RANGE",
        ],
        401: ["UNAUTHORIZED"],
        404: ["POKEMON_NOT_FOUND"],
        409: ["DAYCARE_FULL"],
        500: ["INTERNAL_ERROR"],
      }),
      ...bodyErrors,
      ...pokeApiErrors,
    },
  },
  {
    method: "get",
    path: "/api/trainer/pokemon",
    operationId: "listPokemon",
    tags: ["Daycare"],
    summary: "List your Pokemon",
    security,
    responses: {
      200: json(registeredPokemonResponse, "Your Pokemon"),
      ...errors({ 401: ["UNAUTHORIZED"], 500: ["INTERNAL_ERROR"] }),
      ...pokeApiErrors,
    },
  },
  {
    method: "post",
    path: "/api/trainer/steps/{stepCount}",
    operationId: "logSteps",
    tags: ["Daycare"],
    summary: "Log steps",
    description:
      "Each of your Pokemon gains 1 experience per step. Two Pokemon that can breed might also produce an egg after 150 or more steps together.",
    security,
    request: { params: stepsParams },
    responses: {
      200: json(messageResponse, "The steps are logged"),
      ...errors({
        400: ["VALIDATION_ERROR", "INVALID_REQUEST"],
        401: ["UNAUTHORIZED"],
        500: ["INTERNAL_ERROR"],
      }),
    },
  },
  {
    method: "get",
    path: "/api/trainer/pokemon/{registrationId}",
    operationId: "getPokemon",
    tags: ["Daycare"],
    summary: "Check on a Pokemon",
    security,
    request: { params: registrationParams },
    responses: {
      200: json(pokemonDetailsResponse, "The Pokemon's progress"),
      ...errors({
        400: ["VALIDATION_ERROR", "INVALID_REQUEST"],
        401: ["UNAUTHORIZED"],
        404: ["REGISTRATION_NOT_FOUND"],
        500: ["INTERNAL_ERROR"],
      }),
      ...pokeApiErrors,
    },
  },
  {
    method: "delete",
    path: "/api/trainer/pokemon/{registrationId}",
    operationId: "pickUpPokemon",
    tags: ["Daycare"],
    summary: "Pick up a Pokemon",
    description:
      "Takes a Pokemon out of the daycare, along with an egg if it has one.",
    security,
    request: { params: registrationParams },
    responses: {
      200: json(pickupResponse, "The Pokemon and its egg"),
      ...errors({
        400: ["VALIDATION_ERROR", "INVALID_REQUEST"],
        401: ["UNAUTHORIZED"],
        404: ["REGISTRATION_NOT_FOUND"],
        500: ["INTERNAL_ERROR"],
      }),
      ...pokeApiErrors,
    },
  },
];

export default operations;
