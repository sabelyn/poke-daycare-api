import { describe, expect, it } from "vitest";
import type Pokemon from "../src/models/pokemon";
import {
  buildDaycarePokemon,
  buildDitto,
  buildPokemon,
} from "./helpers/builders";

describe("DaycarePokemon", () => {
  describe("levelUpAndLearnMoves", () => {
    it("Should change the Pokemon's level.", () => {
      const pokemon = buildDaycarePokemon();

      expect(pokemon.level).toBe(1);

      const learnedMoves = pokemon.levelUpAndLearnMoves(5);
      expect(learnedMoves).toBe(false);
      expect(pokemon.level).toBe(5);
    });

    it("Should teach Pokemon new moves for new levels.", () => {
      const species = buildPokemon({
        possibleMoves: [
          { name: "tailwhip", levelLearned: 3 },
          { name: "new move 1", levelLearned: 4 },
          { name: "new move 2", levelLearned: 5 },
          { name: "shouldn't learn", levelLearned: 6 },
        ],
      });
      const pokemon = buildDaycarePokemon({
        species,
        moves: ["thundershock", "flash", "tailwhip"],
      });

      const learnedMoves = pokemon.levelUpAndLearnMoves(5);
      expect(learnedMoves).toBe(true);
      expect(pokemon.moves).toEqual([
        "flash",
        "tailwhip",
        "new move 1",
        "new move 2",
      ]);
    });
  });

  describe("levelUpAndLearnMoves with unordered moves", () => {
    const species = buildPokemon({
      name: "charmander",
      possibleMoves: [
        { name: "flamethrower", levelLearned: 31 },
        { name: "rage", levelLearned: 19 },
        { name: "fire-spin", levelLearned: 49 },
        { name: "smokescreen", levelLearned: 13 },
        { name: "slash", levelLearned: 37 },
        { name: "ember", levelLearned: 7 },
        { name: "scary-face", levelLearned: 25 },
        { name: "dragon-rage", levelLearned: 43 },
      ],
    });

    it("Should learn moves in level order.", () => {
      const pokemon = buildDaycarePokemon({
        species,
        moves: ["scratch", "growl"],
      });
      expect(pokemon.levelUpAndLearnMoves(100)).toBe(true);
      expect(pokemon.moves).toEqual([
        "flamethrower",
        "slash",
        "dragon-rage",
        "fire-spin",
      ]);
    });

    it("Should not report learning moves that were already known.", () => {
      const pokemon = buildDaycarePokemon({
        species,
        levelAtRegistration: 5,
        moves: ["ember"],
      });
      expect(pokemon.levelUpAndLearnMoves(8)).toBe(false);
      expect(pokemon.level).toBe(8);
      expect(pokemon.moves).toEqual(["ember"]);
    });

    it("Should leave the species' move list untouched.", () => {
      const before = species.possibleMoves.map(m => m.name);
      buildDaycarePokemon({ species }).levelUpAndLearnMoves(100);
      expect(species.possibleMoves.map(m => m.name)).toEqual(before);
    });
  });

  describe("getEggParentSpecies", () => {
    const ditto = buildDitto();
    const genderless = buildPokemon({
      id: 81,
      name: "magnemite",
      canBeFemale: false,
      canBeMale: false,
      eggGroups: ["mineral"],
    });
    const mother = buildPokemon({ id: 1, name: "mother" });
    const father = buildPokemon({ id: 2, name: "father" });

    const make = (species: Pokemon, isFemale = false) =>
      buildDaycarePokemon({ species, isFemale });

    it.each([
      ["female and male", make(mother, true), make(father), "mother"],
      ["Ditto and female", make(ditto), make(mother, true), "mother"],
      ["Ditto and male", make(ditto), make(father), "father"],
      ["Ditto and genderless", make(ditto), make(genderless), "magnemite"],
    ])(
      "Should pick the right parent for %s in either order.",
      (_, pokemon1, pokemon2, expected) => {
        expect(pokemon1.getEggParentSpecies(pokemon2)?.name).toBe(expected);
        expect(pokemon2.getEggParentSpecies(pokemon1)?.name).toBe(expected);
      },
    );

    it("Should return null for two Dittos.", () => {
      expect(make(ditto).getEggParentSpecies(make(ditto))).toBeNull();
    });

    it("Should return null for Pokemon that can't breed.", () => {
      const pokemon1 = make(father);
      const pokemon2 = make(father);
      expect(pokemon1.getEggParentSpecies(pokemon2)).toBeNull();
    });
  });

  describe("get name", () => {
    it.each([
      ["Ouch", "Ouch"],
      [null, "Pikachu"],
      [undefined, "Pikachu"],
    ])(
      "Should return nickname when set and species name when not.",
      (nickname, expectedName) => {
        const species = buildPokemon({ name: "Pikachu" });
        const pokemon = buildDaycarePokemon({ species, nickname });

        expect(pokemon.name).toBe(expectedName);
        expect(pokemon.nickname).toBe(nickname ?? null);
      },
    );
  });

  describe("get isMale", () => {
    it.each([
      [false, false, true],
      [true, false, false],
      [false, true, false],
    ])(
      "Should return true only when Pokemon is not female or genderless.",
      (isFemale, isGenderless, shouldBeMale) => {
        const species = buildPokemon({
          canBeFemale: !isGenderless,
          canBeMale: !isGenderless,
        });
        const pokemon = buildDaycarePokemon({ species, isFemale });

        expect(pokemon.isMale).toBe(shouldBeMale);
      },
    );
  });

  describe("canBreedWith", () => {
    const femaleOnlySpecies = buildPokemon({ canBeMale: false });
    const maleOnlySpecies = buildPokemon({ canBeFemale: false });
    const incompatibleSpecies = buildPokemon({ eggGroups: ["fairy"] });
    const dittoSpecies = buildDitto();
    const genderlessSpecies = buildPokemon({
      canBeFemale: false,
      canBeMale: false,
    });
    const noBreedingSpecies = buildPokemon({
      canBreed: false,
      eggGroups: ["no-eggs"],
    });

    it.each([
      [femaleOnlySpecies, maleOnlySpecies],
      [femaleOnlySpecies, dittoSpecies],
      [dittoSpecies, maleOnlySpecies],
      [genderlessSpecies, dittoSpecies],
    ])(
      "Should return true for Pokemon that can breed.",
      (species1, species2) => {
        const pokemon1 = buildDaycarePokemon({
          species: species1,
          isFemale: species1.canBeFemale,
        });
        const pokemon2 = buildDaycarePokemon({ species: species2 });

        expect(pokemon1.canBreedWith(pokemon2)).toBe(true);
      },
    );

    it("Should return false for two Dittos.", () => {
      const ditto1 = buildDaycarePokemon({ species: dittoSpecies });
      const ditto2 = buildDaycarePokemon({ species: dittoSpecies });
      expect(ditto1.canBreedWith(ditto2)).toBe(false);
    });

    it.each([
      [femaleOnlySpecies, incompatibleSpecies],
      [incompatibleSpecies, maleOnlySpecies],
      [genderlessSpecies, maleOnlySpecies],
      [femaleOnlySpecies, genderlessSpecies],
      [genderlessSpecies, genderlessSpecies],
      [dittoSpecies, noBreedingSpecies],
      [maleOnlySpecies, maleOnlySpecies],
    ])(
      "Should return false for incompatible Pokemon.",
      (species1, species2) => {
        const pokemon1 = buildDaycarePokemon({
          species: species1,
          isFemale: species1.canBeFemale,
        });
        const pokemon2 = buildDaycarePokemon({ species: species2 });

        expect(pokemon1.canBreedWith(pokemon2)).toBe(false);
      },
    );
  });
});
