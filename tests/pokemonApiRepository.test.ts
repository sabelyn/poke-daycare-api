import type { AxiosInstance, AxiosResponse } from "axios";
import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PokeApiError,
  PokemonNotFoundError,
  PokemonOutOfRangeError,
} from "../src/errors";
import PokemonApiRepository from "../src/repositories/pokemonApiRepository";
import * as fakes from "./testData/testPokemonApiData";

describe("PokemonApiRepository", () => {
  const fakeAxios = { get: vi.fn() };
  const repo = new PokemonApiRepository(fakeAxios as unknown as AxiosInstance);

  beforeEach(() => {
    fakeAxios.get.mockReset();
  });

  describe("getPokemon", () => {
    it("Should build a basic Pokemon.", async () => {
      fakeAxios.get.mockImplementation((path: string) => {
        if (path.includes("species")) {
          return Promise.resolve({ data: fakes.blobadoo });
        } else {
          return Promise.resolve({ data: fakes.blobadooVariety });
        }
      });

      const result = await repo.getPokemon("blobadoo");
      expect(result.id).toBe(1);
      expect(result.name).toBe("Blobadoo");
      expect(result.canBeFemale).toBe(true);
      expect(result.canBeMale).toBe(true);
      expect(result.canBreed).toBe(true);
      expect(result.eggGroups).toEqual(["monster"]);
      expect(result.growthRate).toBe("slow");
      expect(result.possibleMoves).toHaveLength(1);
      expect(result.possibleMoves[0].levelLearned).toBe(40);
      expect(result.possibleMoves[0].name).toBe("Consume");
    });
    it.each([
      [fakes.femaleOnlyBlobadoo, true, false],
      [fakes.maleOnlyBlobadoo, false, true],
      [fakes.genderlessBlobadoo, false, false],
    ])(
      "Should set gender properties according to species.",
      async (blobadoo, canBeFemale, canBeMale) => {
        fakeAxios.get.mockImplementation((path: string) => {
          if (path.includes("species")) {
            return Promise.resolve({ data: blobadoo });
          }
          return Promise.resolve({ data: fakes.blobadooVariety });
        });

        const result = await repo.getPokemon(1);
        expect(result.canBeFemale).toBe(canBeFemale);
        expect(result.canBeMale).toBe(canBeMale);
      },
    );
    it.each([
      fakes.babyBlobadoo,
      fakes.legendaryBlobadoo,
      fakes.mythicalBlobadoo,
      fakes.noEggsBlobadoo,
    ])(
      "Should set baby, legendary, mythical, and 'no-egg' Pokemon as unable to breed.",
      async blobadoo => {
        fakeAxios.get.mockImplementation((path: string) => {
          if (path.includes("species")) {
            return Promise.resolve({ data: blobadoo });
          }
          return Promise.resolve({ data: fakes.blobadooVariety });
        });

        const result = await repo.getPokemon(1);
        expect(result.canBreed).toBe(false);
      },
    );

    it.each([
      [null, null],
      ["https://pokeapi.co/api/v2/pokemon-species/1/", 1],
      ["https://pokeapi.co/api/v2/pokemon-species/251/", 251],
      ["https://pokeapi.co/api/v2/pokemon-species/252/", null],
      ["https://pokeapi.co/api/v2/pokemon-species/446/", null],
    ])("Should map the pre-evolution %s to %s.", async (url, expectedId) => {
      fakeAxios.get.mockImplementation((path: string) =>
        Promise.resolve({
          data: path.includes("species")
            ? {
                ...fakes.blobadoo,
                evolves_from_species: url && { name: "Blobaby", url },
              }
            : fakes.blobadooVariety,
        }),
      );

      const result = await repo.getPokemon(1);
      expect(result.evolvesFromId).toBe(expectedId);
    });

    it("Should encode identifiers in request paths.", async () => {
      fakeAxios.get.mockImplementation((path: string) =>
        Promise.resolve({
          data: path.includes("species")
            ? fakes.blobadoo
            : fakes.blobadooVariety,
        }),
      );

      await repo.getPokemon("25/../26?x=1");
      expect(fakeAxios.get).toHaveBeenCalledWith(
        "pokemon-species/25%2F..%2F26%3Fx%3D1",
      );
    });

    it("Should sort the experience for each level.", async () => {
      fakeAxios.get.mockResolvedValue({
        data: {
          levels: [{ experience: 100 }, { experience: 0 }, { experience: 8 }],
        },
      });
      await expect(repo.getExperiencePerLevel("slow")).resolves.toEqual([
        0, 8, 100,
      ]);
      expect(fakeAxios.get).toHaveBeenCalledWith("growth-rate/slow");
    });

    // Errors
    it("Should throw PokemonNotFoundError if species is not found.", async () => {
      fakeAxios.get.mockImplementation(() => {
        const response = { status: 404 } as AxiosResponse;
        throw new AxiosError("Fake error", "", undefined, null, response);
      });

      return expect(() => repo.getPokemon(123)).rejects.toThrow(
        new PokemonNotFoundError(123),
      );
    });
    it("Should throw PokemonOutOfRangeError when returned Pokemon ID is greater than 251.", async () => {
      fakeAxios.get.mockImplementation(() =>
        Promise.resolve({ data: { id: 413, name: "wormadam" } }),
      );

      return expect(() => repo.getPokemon("wormadam")).rejects.toThrow(
        new PokemonOutOfRangeError(413),
      );
    });
    it("Should pass other errors through.", async () => {
      const error = new Error("Unrelated");
      fakeAxios.get.mockRejectedValue(error);
      await expect(repo.getPokemon(1)).rejects.toBe(error);
    });
    it("Should throw PokeApiError if a Pokemon variety is not found.", async () => {
      fakeAxios.get.mockImplementation((path: string) => {
        if (path.includes("species")) {
          return Promise.resolve({
            data: {
              id: 25,
              name: "Pikachu",
              varieties: [
                { is_default: true, pokemon: { name: "Fake-Pikachu" } },
              ],
            },
          });
        } else {
          const response = { status: 404 } as AxiosResponse;
          throw new AxiosError("Fake error", "", undefined, null, response);
        }
      });

      return expect(() => repo.getPokemon(25)).rejects.toThrow(PokeApiError);
    });
  });
});
