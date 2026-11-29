import {
  MAX_LEVEL,
  MAX_MOVES,
  MAX_POKEMON_ID,
  MAX_STEPS_PER_REQUEST,
} from "../constants";
import { ValidationError } from "../errors";
import { z } from "../openapi/zod";

const wholeNumberParam = (min: number, max: number) => {
  const error =
    max === Number.MAX_SAFE_INTEGER
      ? `Must be a whole number of at least ${min}`
      : `Must be a whole number from ${min} to ${max}`;
  return z
    .string()
    .regex(/^\d+$/, { error, abort: true })
    .transform(Number)
    .pipe(z.int({ error }).min(min, { error }).max(max, { error }))
    .openapi({
      type: "integer",
      pattern: undefined,
      minimum: min,
      maximum: max,
    });
};

const speciesError = `Must be a number from 1 to ${MAX_POKEMON_ID} or a Pokemon name`;

const speciesNumber = z
  .int({ error: speciesError })
  .min(1, { error: speciesError })
  .max(MAX_POKEMON_ID, { error: speciesError });

const speciesNumberString = z
  .string()
  .regex(/^\d+$/, { error: speciesError, abort: true })
  .transform(Number)
  .pipe(speciesNumber);

const speciesName = z
  .string()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9-]*$/, { error: speciesError })
  .openapi({ pattern: "^[A-Za-z][A-Za-z0-9-]*$" });

export const speciesParams = z.object({
  idOrName: z
    .union([speciesNumberString, speciesName], { error: speciesError })
    .openapi({
      description: "A Pokemon's name or its National Dex number",
      example: "pikachu",
    }),
});

export const registrationParams = z.object({
  registrationId: wholeNumberParam(1, Number.MAX_SAFE_INTEGER).openapi({
    description: "The ID returned when the Pokemon was registered",
    example: 1,
  }),
});

export const stepsParams = z.object({
  stepCount: wholeNumberParam(0, MAX_STEPS_PER_REQUEST).openapi({
    description: "How many steps the trainer has taken",
    example: 1000,
  }),
});

const usernameRule =
  "Must be 8 to 20 characters long and contain only letters, numbers, and underscores";
const passwordRule =
  "Must be 8 to 20 characters long and contain only letters, numbers, and the characters _, $, @, !, and %";

export const credentialsBody = z
  .object({
    username: z
      .string()
      .regex(/^[a-zA-Z0-9_]{8,20}$/, usernameRule)
      .openapi({ description: usernameRule, example: "ash_ketchum" }),
    password: z
      .string()
      .regex(/^[a-zA-Z0-9_$@!%]{8,20}$/, passwordRule)
      .openapi({
        description: passwordRule,
        format: "password",
        example: "Pikachu_25!",
      }),
  })
  .openapi("Credentials");

const levelError = `Must be a whole number from 1 to ${MAX_LEVEL}`;
const movesError = `Must have 1 to ${MAX_MOVES} moves`;

export const pokemonRegistrationBody = z
  .object({
    speciesId: z
      .union([speciesNumber, speciesNumberString, speciesName], {
        error: speciesError,
      })
      .openapi({
        description: "A Pokemon's name or its National Dex number",
        example: "pikachu",
      }),
    level: z
      .int({ error: levelError })
      .min(1, { error: levelError })
      .max(MAX_LEVEL, { error: levelError })
      .openapi({ description: "The Pokemon's current level", example: 5 }),
    moves: z
      .array(z.string())
      .min(1, { error: movesError })
      .max(MAX_MOVES, { error: movesError })
      .refine(moves => new Set(moves).size === moves.length, {
        error: "Must all be different",
      })
      .openapi({
        description:
          "The moves the Pokemon knows, all of which must be among its species' possible moves",
        uniqueItems: true,
        example: ["thunder-shock", "growl"],
      }),
    nickname: z
      .string()
      .trim()
      .min(1, "Can't be blank")
      .optional()
      .openapi({ pattern: "\\S", example: "Sparky" }),
    isFemale: z
      .boolean()
      .optional()
      .openapi({
        description:
          "Must be true for Pokemon that can only be female, and can't be true for Pokemon that can't be. Defaults to false.",
        example: true,
      }),
  })
  .openapi("PokemonRegistration");

export const validate = <T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.output<T> => {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError(result.error);
  }
  return result.data;
};
