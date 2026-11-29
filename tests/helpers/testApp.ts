import "reflect-metadata";
import createApp from "../../src/app";
import createContainer from "../../src/container";
import type { IPokemonApiRepository } from "../../src/contracts";
import { pokemonApiRepositoryId } from "../../src/contracts";
import { createDataSource } from "../../src/data/dataSource";
import { PokemonNotFoundError } from "../../src/errors";
import Pokemon from "../../src/models/pokemon";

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

const expPerLevel = Array.from({ length: 100 }, (_, i) => i * 10);

const fakePokemonApi: IPokemonApiRepository = {
  getExperiencePerLevel: async () => expPerLevel,
  getPokemon: async pokeId => {
    if (pokeId !== blobadoo.id && pokeId !== blobadoo.name) {
      throw new PokemonNotFoundError(pokeId);
    }
    return blobadoo;
  },
};

export const createTestApp = async () => {
  const dataSource = await createDataSource(":memory:").initialize();
  const container = createContainer(dataSource);
  container.rebindSync(pokemonApiRepositoryId).toConstantValue(fakePokemonApi);
  return { app: createApp(container), container, dataSource };
};
