import "reflect-metadata";
import express from "express";
import createApp from "../../src/app";
import createContainer from "../../src/container";
import type { IPokemonApiRepository } from "../../src/contracts";
import { pokemonApiRepositoryId } from "../../src/contracts";
import { createDataSource } from "../../src/data/dataSource";
import { PokemonNotFoundError } from "../../src/errors";
import Pokemon from "../../src/models/pokemon";
import { recordSpecViolations } from "./specConformance";

const blobadoo = new Pokemon(
  1,
  "blobadoo",
  true,
  true,
  true,
  ["monster"],
  "slow",
  [
    { name: "consume", levelLearned: 1 },
    { name: "engulf", levelLearned: 7 },
    { name: "surf", levelLearned: 0 },
  ],
);

const mrBlob = new Pokemon(
  2,
  "mr-blob2",
  true,
  true,
  true,
  ["monster"],
  "slow",
  [{ name: "consume", levelLearned: 1 }],
);

const maleBlob = new Pokemon(
  3,
  "male-blob",
  false,
  true,
  true,
  ["monster"],
  "slow",
  [{ name: "consume", levelLearned: 1 }],
);

const femaleBlob = new Pokemon(
  4,
  "female-blob",
  true,
  false,
  true,
  ["monster"],
  "slow",
  [{ name: "consume", levelLearned: 1 }],
);

const expPerLevel = Array.from({ length: 100 }, (_, i) => i * 10);

const fakePokemonApi: IPokemonApiRepository = {
  getExperiencePerLevel: async () => expPerLevel,
  getPokemon: async pokeId => {
    const match = [blobadoo, mrBlob, maleBlob, femaleBlob].find(
      p => p.id === pokeId || p.name === pokeId,
    );
    if (!match) {
      throw new PokemonNotFoundError(pokeId);
    }
    return match;
  },
};

export const createTestApp = async () => {
  const dataSource = await createDataSource(":memory:").initialize();
  const container = createContainer(dataSource);
  container.rebindSync(pokemonApiRepositoryId).toConstantValue(fakePokemonApi);
  const specViolations: string[] = [];
  const app = express();
  app.use(recordSpecViolations(specViolations));
  app.use(createApp(container));

  return {
    app,
    container,
    dataSource,
    pokemonApi: fakePokemonApi,
    specViolations,
  };
};
