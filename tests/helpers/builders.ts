import type { DaycarePokemonOptions } from "../../src/models/daycarePokemon";
import DaycarePokemon from "../../src/models/daycarePokemon";
import type { PokemonOptions } from "../../src/models/pokemon";
import Pokemon from "../../src/models/pokemon";

export const buildPokemon = (options: Partial<PokemonOptions> = {}) =>
  new Pokemon({
    id: 1,
    name: "blobadoo",
    canBeFemale: true,
    canBeMale: true,
    canBreed: true,
    eggGroups: ["monster"],
    growthRate: "slow",
    possibleMoves: [{ name: "consume", levelLearned: 1 }],
    evolvesFromId: null,
    ...options,
  });

export const buildDitto = () =>
  buildPokemon({
    id: Pokemon.DITTO_ID,
    name: "ditto",
    canBeFemale: false,
    canBeMale: false,
    eggGroups: ["ditto"],
  });

export const buildDaycarePokemon = (
  options: Partial<DaycarePokemonOptions> = {},
) =>
  new DaycarePokemon({
    registrationId: 1,
    species: buildPokemon(),
    experience: 0,
    levelAtRegistration: 1,
    moves: [],
    isFemale: false,
    ...options,
  });
