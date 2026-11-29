import "reflect-metadata";
import Cache from "node-cache";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IPokemonApiRepository } from "../src/contracts";
import { createDataSource } from "../src/data/dataSource";
import PokemonEntity from "../src/data/entities/pokemonEntity";
import TrainerEntity from "../src/data/entities/trainerEntity";
import { PokemonNotFoundError } from "../src/errors";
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

const makeSpecies = (
  id: number,
  name: string,
  evolvesFromId: number | null = null,
) =>
  new Pokemon(
    id,
    name,
    true,
    true,
    true,
    ["monster"],
    "slow",
    [{ name: "consume", levelLearned: 1 }],
    evolvesFromId,
  );

const blobaby = makeSpecies(10, "blobaby");
const blobteen = makeSpecies(11, "blobteen", blobaby.id);
const blobadult = makeSpecies(12, "blobadult", blobteen.id);
const ditto = new Pokemon(
  Pokemon.DITTO_ID,
  "ditto",
  false,
  false,
  true,
  ["ditto"],
  "slow",
  [{ name: "consume", levelLearned: 1 }],
);

const makeNidoran = (id: number, name: string, isFemale: boolean) =>
  new Pokemon(id, name, isFemale, !isFemale, true, ["monster"], "slow", [
    { name: "consume", levelLearned: 1 },
  ]);

const nidoranF = makeNidoran(Pokemon.NIDORAN_F_ID, "nidoran-f", true);
const nidoranM = makeNidoran(Pokemon.NIDORAN_M_ID, "nidoran-m", false);

const allSpecies = [
  blobadoo,
  blobaby,
  blobteen,
  blobadult,
  ditto,
  nidoranF,
  nidoranM,
];

const fakeApi: IPokemonApiRepository = {
  getExperiencePerLevel: () => Promise.resolve(expPerLevel),
  getPokemon: async pokeId => {
    const species = allSpecies.find(s => s.id === pokeId);
    if (!species) {
      throw new PokemonNotFoundError(pokeId);
    }
    return species;
  },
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

  const addSteps = (steps = 255) =>
    trainerService.addStepsToTrainer(username, steps);

  beforeEach(async () => {
    dataSource = await createDataSource(":memory:").initialize();
    const trainers = dataSource.getRepository(TrainerEntity);
    trainerService = new TrainerService(
      trainers,
      dataSource.getRepository(PokemonEntity),
    );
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

    it("Should hold the limit of 2 when requests race.", async () => {
      const results = await Promise.allSettled(
        Array.from({ length: 5 }, () => register(true)),
      );

      const rejected = results.filter(r => r.status === "rejected");
      expect(rejected).toHaveLength(3);
      rejected.forEach(r => expect(r.reason).toMatchObject({ status: 400 }));
      await expect(service.getTrainersPokemon(username)).resolves.toHaveLength(
        2,
      );
    });

    it("Should apply the limit to each trainer separately.", async () => {
      await trainerService.registerNewTrainer("other_trainer", "Password_1");
      await register(true);
      await register(true);

      await expect(
        service.registerNewPokemon("other_trainer", blobadoo.id, 5, [
          "consume",
        ]),
      ).resolves.toMatchObject({ level: 5 });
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

    it("Should count every step when requests race.", async () => {
      await register(true);
      await Promise.all(
        Array.from({ length: 20 }, () =>
          trainerService.addStepsToTrainer(username, 10),
        ),
      );

      const [pokemon] = await service.getTrainersPokemon(username);
      expect(pokemon.experience).toBe(240);
    });

    it("Should not bring back a Pokemon picked up at the same time.", async () => {
      const { registrationId } = await register(true);
      await Promise.all([
        trainerService.addStepsToTrainer(username, 10),
        service.pickUpPokemon(username, registrationId),
      ]);

      await expect(service.getTrainersPokemon(username)).resolves.toEqual([]);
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
        await addSteps();

        const { egg, message } = await service.pickUpPokemon(
          username,
          registrationId,
        );
        expect(egg?.name ?? null).toBe(hasEgg ? "blobadoo" : null);
        expect(message.includes("egg")).toBe(hasEgg);
        await expect(
          service.getTrainersPokemon(username),
        ).resolves.toHaveLength(1);
      },
    );

    it.each([
      [39 / 256, true],
      [40 / 256, false],
    ])(
      "Should use the odds for two of the same species (roll %s).",
      async (roll, hasEgg) => {
        vi.spyOn(Math, "random").mockReturnValue(roll);
        const { registrationId } = await register(true);
        await register(false);
        await addSteps();

        const { message } = await service.pickUpPokemon(
          username,
          registrationId,
        );
        expect(message.includes("egg")).toBe(hasEgg);
      },
    );

    describe("eggs", () => {
      const registerSpecies = (species: Pokemon, isFemale = false) =>
        service.registerNewPokemon(
          username,
          species.id,
          5,
          ["consume"],
          undefined,
          isFemale,
        );

      it.each([
        ["Ditto and a base form", ditto, false, blobaby, false, "blobaby"],
        ["Ditto and an evolution", ditto, false, blobadult, false, "blobaby"],
        ["different species", blobadoo, true, blobadult, false, "blobadoo"],
        ["an evolved mother", blobadult, true, blobadoo, false, "blobaby"],
        ["a middle evolution", blobteen, true, blobadoo, false, "blobaby"],
        ["an evolved pair", blobadult, true, blobadult, false, "blobaby"],
      ])(
        "Should produce the right egg for %s, whichever is picked up.",
        async (_, species1, isFemale1, species2, isFemale2, expected) => {
          vi.spyOn(Math, "random").mockReturnValue(0);

          for (const pickUpFirst of [true, false]) {
            const first = await registerSpecies(species1, isFemale1);
            const second = await registerSpecies(species2, isFemale2);
            await addSteps();
            const [target, other] = pickUpFirst
              ? [first, second]
              : [second, first];

            const { egg } = await service.pickUpPokemon(
              username,
              target.registrationId,
            );
            expect(egg?.name).toBe(expected);
            await service.pickUpPokemon(username, other.registrationId);
          }
        },
      );

      it.each([
        ["a Ditto pairing", 9 / 256, ditto, blobadoo, true],
        ["a Ditto pairing", 10 / 256, ditto, blobadoo, false],
        ["different species", 9 / 256, nidoranF, blobadoo, true],
        ["different species", 10 / 256, nidoranF, blobadoo, false],
      ])(
        "Should use the odds for %s (roll %s).",
        async (_, roll, species1, species2, hasEgg) => {
          vi.spyOn(Math, "random").mockReturnValue(roll);
          const { registrationId } = await registerSpecies(
            species1,
            species1.canBeFemale,
          );
          await registerSpecies(species2);
          await addSteps();

          const { egg } = await service.pickUpPokemon(username, registrationId);
          expect(egg !== null).toBe(hasEgg);
        },
      );

      it.each([
        ["Ditto", ditto, 0, "nidoran-f"],
        ["Ditto", ditto, 127 / 256, "nidoran-f"],
        ["Ditto", ditto, 128 / 256, "nidoran-m"],
        ["Ditto", ditto, 255 / 256, "nidoran-m"],
        ["Nidoran M", nidoranM, 127 / 256, "nidoran-f"],
        ["Nidoran M", nidoranM, 128 / 256, "nidoran-m"],
        ["a different father", blobadoo, 127 / 256, "nidoran-f"],
        ["a different father", blobadoo, 128 / 256, "nidoran-m"],
      ])(
        "Should produce either Nidoran from Nidoran F and %s.",
        async (_, partner, speciesRoll, expected) => {
          vi.spyOn(Math, "random")
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(speciesRoll);
          const { registrationId } = await registerSpecies(nidoranF, true);
          await registerSpecies(partner);
          await addSteps();

          const { egg } = await service.pickUpPokemon(username, registrationId);
          expect(egg?.name).toBe(expected);
        },
      );

      it.each([
        ["Ditto", ditto, false, 0, "nidoran-m"],
        ["Ditto", ditto, false, 0.9, "nidoran-m"],
        ["a different mother", blobadoo, true, 0, "blobadoo"],
        ["a different mother", blobadoo, true, 0.9, "blobadoo"],
      ])(
        "Should not vary the egg from Nidoran M and %s.",
        async (_, partner, isFemale, speciesRoll, expected) => {
          vi.spyOn(Math, "random")
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(0)
            .mockReturnValue(speciesRoll);
          const { registrationId } = await registerSpecies(nidoranM);
          await registerSpecies(partner, isFemale);
          await addSteps();

          const { egg } = await service.pickUpPokemon(username, registrationId);
          expect(egg?.name).toBe(expected);
        },
      );

      it("Should not produce an egg without any steps.", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0);
        const { registrationId } = await registerSpecies(ditto);
        await registerSpecies(blobadoo);

        const { egg } = await service.pickUpPokemon(username, registrationId);
        expect(egg).toBeNull();
      });

      it.each([
        [149, true, false],
        [149, false, false],
        [150, true, true],
        [150, false, true],
      ])(
        "Should only count the %d steps taken together (first picked up: %s).",
        async (sharedSteps, pickUpFirst, hasEgg) => {
          vi.spyOn(Math, "random").mockReturnValue(0);
          const first = await registerSpecies(ditto);
          await addSteps(1000);
          const second = await registerSpecies(blobadoo);
          await addSteps(sharedSteps);

          const target = pickUpFirst ? first : second;
          const { egg } = await service.pickUpPokemon(
            username,
            target.registrationId,
          );
          expect(egg !== null).toBe(hasEgg);
        },
      );

      it("Should count steps for level 100 Pokemon.", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0);
        const { registrationId } = await register(true, 100);
        await register(false, 100);
        await addSteps(150);

        const { egg } = await service.pickUpPokemon(username, registrationId);
        expect(egg?.name).toBe("blobadoo");
      });

      it("Should not produce an egg from two Dittos.", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0);
        const { registrationId } = await registerSpecies(ditto);
        await registerSpecies(ditto);
        await addSteps();

        const { egg } = await service.pickUpPokemon(username, registrationId);
        expect(egg).toBeNull();
      });

      it("Should not produce an egg from a single Pokemon.", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0);
        const { registrationId } = await registerSpecies(ditto);
        await addSteps();
        const { egg } = await service.pickUpPokemon(username, registrationId);
        expect(egg).toBeNull();
      });

      it("Should keep the Pokemon registered if the egg lookup fails.", async () => {
        vi.spyOn(Math, "random").mockReturnValue(0);
        const { registrationId } = await registerSpecies(blobadult, true);
        await registerSpecies(blobadult);
        await addSteps();
        vi.spyOn(fakeApi, "getPokemon").mockRejectedValue(
          new Error("PokeAPI is down"),
        );

        await expect(
          service.pickUpPokemon(username, registrationId),
        ).rejects.toThrow("PokeAPI is down");
        await expect(
          service.getTrainersPokemon(username),
        ).resolves.toHaveLength(2);
      });
    });

    it("Should release a Pokemon only once when requests race.", async () => {
      const { registrationId } = await register(true);
      const results = await Promise.allSettled([
        service.pickUpPokemon(username, registrationId),
        service.pickUpPokemon(username, registrationId),
      ]);
      expect(results.map(r => r.status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
    });

    it("Should not produce an egg from two Pokemon of the same gender.", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const { registrationId } = await register(true);
      await register(true);
      await addSteps();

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
      expect(message).toBe(
        "blobadoo looks happy to see you but hasn't grown much.",
      );
    });
  });
});
