import "reflect-metadata";
import Cache from "node-cache";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IPokemonApiRepository } from "../src/contracts";
import { createDataSource } from "../src/data/dataSource";
import PokemonEntity from "../src/data/entities/pokemonEntity";
import TrainerEntity from "../src/data/entities/trainerEntity";
import Pokemon from "../src/models/pokemon";
import CachingService from "../src/services/cachingService";
import PokemonService from "../src/services/pokemonService";
import TrainerService from "../src/services/trainerService";

const username = "test_trainer";
const expPerLevel = Array.from({ length: 100 }, (_, i) => i * 10);

const blobadoo = new Pokemon(
  1,
  "blobadoo",
  true,
  true,
  true,
  ["monster"],
  "slow",
  [{ name: "consume", levelLearned: 1 }],
);

const fakeApi: IPokemonApiRepository = {
  getExperiencePerLevel: () => Promise.resolve(expPerLevel),
  getPokemon: () => Promise.resolve(blobadoo),
};

describe("PokemonService", () => {
  let dataSource: DataSource;
  let service: PokemonService;
  let trainerService: TrainerService;

  const register = (isFemale: boolean, level = 5) =>
    service.registerNewPokemon(
      username,
      blobadoo.id,
      level,
      ["consume"],
      undefined,
      isFemale,
    );

  beforeEach(async () => {
    dataSource = await createDataSource(":memory:").initialize();
    const trainers = dataSource.getRepository(TrainerEntity);
    trainerService = new TrainerService(trainers);
    service = new PokemonService(
      new CachingService(new Cache()),
      fakeApi,
      dataSource.getRepository(PokemonEntity),
      trainers,
    );
    await trainerService.registerNewTrainer(username, "Password_1");
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await dataSource.destroy();
  });

  describe("registerNewPokemon", () => {
    it("Should keep the first Pokemon when a second is registered.", async () => {
      const first = await register(true);
      const second = await register(false);

      const registered = await service.getTrainersPokemon(username);
      expect(registered.map(p => p.registrationId)).toEqual([
        first.registrationId,
        second.registrationId,
      ]);
    });

    it("Should leave the trainer's credentials intact.", async () => {
      await register(true);
      await expect(
        trainerService.authenticateTrainer(username, "Password_1"),
      ).resolves.toBe(true);
    });
  });

  describe("addStepsToTrainer", () => {
    it("Should add experience to every registered Pokemon.", async () => {
      await register(true);
      await register(false);
      await trainerService.addStepsToTrainer(username, 25);

      const registered = await service.getTrainersPokemon(username);
      expect(registered.map(p => p.experience)).toEqual([65, 65]);
    });
  });

  describe("getLevelForExp", () => {
    it.each([
      [0, 1],
      [9, 1],
      [10, 2],
      [989, 99],
      [990, 100],
      [100000, 100],
    ])("Should turn %d experience into level %d.", async (exp, level) => {
      await expect(service.getLevelForExp(blobadoo.id, exp)).resolves.toBe(
        level,
      );
    });
  });

  describe("pickUpPokemon", () => {
    it.each([
      [0, true],
      [0.99, false],
    ])(
      "Should roll for an egg when two Pokemon can breed (roll %d).",
      async (roll, hasEgg) => {
        vi.spyOn(Math, "random").mockReturnValue(roll);
        const { registrationId } = await register(true);
        await register(false);

        const { message } = await service.pickUpPokemon(
          username,
          registrationId,
        );
        expect(message.includes("egg")).toBe(hasEgg);
        await expect(
          service.getTrainersPokemon(username),
        ).resolves.toHaveLength(1);
      },
    );

    it("Should not produce an egg from two Pokemon of the same gender.", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const { registrationId } = await register(true);
      await register(true);

      const { message } = await service.pickUpPokemon(username, registrationId);
      expect(message).not.toContain("egg");
    });

    it("Should report no growth for a level 100 Pokemon.", async () => {
      const { registrationId } = await register(true, 100);
      await trainerService.addStepsToTrainer(username, 5000);

      const { pokemon, message } = await service.pickUpPokemon(
        username,
        registrationId,
      );
      expect(pokemon.level).toBe(100);
      expect(message).toContain("hasn't grown much");
    });
  });
});
