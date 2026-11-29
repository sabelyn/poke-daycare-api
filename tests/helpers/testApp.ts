import "reflect-metadata";
import express from "express";
import createApp from "../../src/app";
import createContainer from "../../src/container";
import type { IPokemonApiRepository } from "../../src/contracts";
import { pokemonApiRepositoryId } from "../../src/contracts";
import { createDataSource } from "../../src/data/dataSource";
import { PokemonNotFoundError } from "../../src/errors";
import { buildPokemon } from "./builders";
import { recordSpecViolations } from "./specConformance";

const blobadoo = buildPokemon({
  possibleMoves: [
    { name: "consume", levelLearned: 1 },
    { name: "engulf", levelLearned: 7 },
    { name: "surf", levelLearned: 0 },
  ],
});
const mrBlob = buildPokemon({ id: 2, name: "mr-blob2" });
const maleBlob = buildPokemon({ id: 3, name: "male-blob", canBeFemale: false });
const femaleBlob = buildPokemon({
  id: 4,
  name: "female-blob",
  canBeMale: false,
});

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
