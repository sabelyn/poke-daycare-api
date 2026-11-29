import { z } from "../openapi/zod";

const registrationId = z
  .int()
  .openapi({
    description: "The Pokemon's unique ID in the daycare",
    example: 1,
  });

const pokemonName = z
  .string()
  .openapi({
    description: "The Pokemon's nickname, or its species name if it has none",
    example: "Sparky",
  });

export const messageResponse = z
  .strictObject({ message: z.string() })
  .openapi("Message");

export const speciesResponse = z
  .strictObject({
    id: z.int().openapi({ description: "National Dex number", example: 25 }),
    name: z.string().openapi({ example: "pikachu" }),
    canBeFemale: z.boolean(),
    canBeMale: z.boolean(),
    isGenderless: z.boolean().openapi({ example: false }),
    canBreed: z
      .boolean()
      .openapi({
        description: "Whether it could produce an egg with another Pokemon",
      }),
    eggGroups: z.array(z.string()).openapi({ example: ["ground", "fairy"] }),
    possibleMoves: z
      .array(
        z.strictObject({
          name: z.string(),
          learnedAtLevel: z
            .int()
            .nullable()
            .openapi({
              description: "Null for moves that aren't learned by leveling up",
            }),
        }),
      )
      .openapi({
        example: [
          { name: "thunder-shock", learnedAtLevel: 1 },
          { name: "surf", learnedAtLevel: null },
        ],
      }),
  })
  .openapi("Species");

export const registrationResponse = z
  .strictObject({
    registrationId,
    message: z
      .string()
      .openapi({ example: "Great! We'll take good care of Sparky!" }),
  })
  .openapi("Registration");

export const registeredPokemonResponse = z
  .array(z.strictObject({ registrationId, name: pokemonName }))
  .openapi("RegisteredPokemon");

export const pokemonDetailsResponse = z
  .strictObject({
    registrationId,
    name: pokemonName,
    currentLevel: z
      .int()
      .openapi({
        description: "The Pokemon's level, counting the steps logged so far",
        example: 10,
      }),
    levelsGained: z.int().openapi({ example: 5 }),
  })
  .openapi("PokemonDetails");

export const pickupResponse = z
  .strictObject({
    message: z
      .string()
      .openapi({
        example: "Sparky looks happy to see you and has grown by 5 levels!",
      }),
    pokemon: z.strictObject({
      name: pokemonName,
      species: z.string().openapi({ example: "pikachu" }),
      level: z.int().openapi({ example: 10 }),
      moves: z
        .array(z.string())
        .openapi({
          description: "Might include moves learned in the daycare",
          example: ["thunder-shock", "growl", "thunder-wave"],
        }),
    }),
    egg: z
      .strictObject({ species: z.string().openapi({ example: "pichu" }) })
      .nullable()
      .openapi({ description: "Null if there isn't an egg" }),
  })
  .openapi("Pickup");
