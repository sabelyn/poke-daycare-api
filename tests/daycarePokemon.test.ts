import { describe, expect, it } from "vitest";
import DaycarePokemon from "../src/models/daycarePokemon";
import Pokemon from "../src/models/pokemon";

describe("DaycarePokemon", () => {
  describe("levelUpAndLearnMoves", () => {
    it("Should change the Pokemon's level.", () => {
      const species = new Pokemon(25, "Pikachu", true, true, true, [], "", []);
      const pokemon = new DaycarePokemon(1, species, 100, 1, []);

      expect(pokemon.level).toBe(1);

      const learnedMoves = pokemon.levelUpAndLearnMoves(5);
      expect(learnedMoves).toBe(false);
      expect(pokemon.level).toBe(5);
    });

    it("Should teach Pokemon new moves for new levels.", () => {
      const species = new Pokemon(25, "Pikachu", true, true, true, [], "", [
        { name: "tailwhip", levelLearned: 3 },
        { name: "new move 1", levelLearned: 4 },
        { name: "new move 2", levelLearned: 5 },
        { name: "shouldn't learn", levelLearned: 6 },
      ]);

      const pokemon = new DaycarePokemon(1, species, 0, 1, [
        "thundershock",
        "flash",
        "tailwhip",
      ]);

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
    const species = new Pokemon(4, "Charmander", true, true, true, [], "", [
      { name: "flamethrower", levelLearned: 31 },
      { name: "rage", levelLearned: 19 },
      { name: "fire-spin", levelLearned: 49 },
      { name: "smokescreen", levelLearned: 13 },
      { name: "slash", levelLearned: 37 },
      { name: "ember", levelLearned: 7 },
      { name: "scary-face", levelLearned: 25 },
      { name: "dragon-rage", levelLearned: 43 },
    ]);

    it("Should learn moves in level order.", () => {
      const pokemon = new DaycarePokemon(1, species, 0, 1, [
        "scratch",
        "growl",
      ]);
      expect(pokemon.levelUpAndLearnMoves(100)).toBe(true);
      expect(pokemon.moves).toEqual([
        "flamethrower",
        "slash",
        "dragon-rage",
        "fire-spin",
      ]);
    });

    it("Should not report learning moves that were already known.", () => {
      const pokemon = new DaycarePokemon(1, species, 0, 5, ["ember"]);
      expect(pokemon.levelUpAndLearnMoves(8)).toBe(false);
      expect(pokemon.level).toBe(8);
      expect(pokemon.moves).toEqual(["ember"]);
    });

    it("Should leave the species' move list untouched.", () => {
      const before = species.possibleMoves.map(m => m.name);
      new DaycarePokemon(1, species, 0, 1, []).levelUpAndLearnMoves(100);
      expect(species.possibleMoves.map(m => m.name)).toEqual(before);
    });
  });

  describe("getEggParentSpecies", () => {
    const makeSpecies = (id: number, name: string) =>
      new Pokemon(id, name, true, true, true, ["monster"], "", []);
    const ditto = new Pokemon(
      Pokemon.DITTO_ID,
      "ditto",
      false,
      false,
      true,
      ["ditto"],
      "",
      [],
    );
    const genderless = new Pokemon(
      81,
      "magnemite",
      false,
      false,
      true,
      ["mineral"],
      "",
      [],
    );
    const mother = makeSpecies(1, "mother");
    const father = makeSpecies(2, "father");

    const make = (species: Pokemon, isFemale = false) =>
      new DaycarePokemon(1, species, 0, 1, [], null, isFemale);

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
    ])(
      "Should return nickname when set and species name when not.",
      (nickname, expectedName) => {
        const species = new Pokemon(
          25,
          "Pikachu",
          true,
          true,
          true,
          [],
          "",
          [],
        );
        const pokemon = new DaycarePokemon(
          1,
          species,
          100,
          1,
          [],
          nickname,
          true,
        );

        expect(pokemon.name).toBe(expectedName);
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
        const species = new Pokemon(
          0,
          "Blbadoo",
          !isGenderless,
          !isGenderless,
          !isGenderless,
          [],
          "",
          [],
        );
        const pokemon = new DaycarePokemon(
          1,
          species,
          100,
          1,
          [],
          null,
          isFemale,
        );

        expect(pokemon.isMale).toBe(shouldBeMale);
      },
    );
  });

  describe("canBreedWith", () => {
    const femaleOnlySpecies = new Pokemon(
      1,
      "",
      true,
      false,
      true,
      ["monster"],
      "",
      [],
    );
    const maleOnlySpecies = new Pokemon(
      1,
      "",
      false,
      true,
      true,
      ["monster"],
      "",
      [],
    );
    const incompatibleSpecies = new Pokemon(
      4,
      "",
      true,
      true,
      true,
      ["fairy"],
      "",
      [],
    );
    const dittoSpecies = new Pokemon(
      Pokemon.DITTO_ID,
      "Ditto",
      false,
      false,
      true,
      ["ditto"],
      "",
      [],
    );
    const genderlessSpecies = new Pokemon(
      2,
      "",
      false,
      false,
      true,
      ["monster"],
      "",
      [],
    );
    const noBreedingSpecies = new Pokemon(
      10,
      "",
      true,
      true,
      false,
      ["no-eggs"],
      "",
      [],
    );

    it.each([
      [femaleOnlySpecies, maleOnlySpecies],
      [femaleOnlySpecies, dittoSpecies],
      [dittoSpecies, maleOnlySpecies],
      [genderlessSpecies, dittoSpecies],
    ])(
      "Should return true for Pokemon that can breed.",
      (species1, species2) => {
        const pokemon1 = new DaycarePokemon(
          1,
          species1,
          100,
          1,
          [],
          "",
          species1.canBeFemale ? true : false,
        );
        const pokemon2 = new DaycarePokemon(2, species2, 100, 1, [], "", false);

        expect(pokemon1.canBreedWith(pokemon2)).toBe(true);
      },
    );

    it("Should return false for two Dittos.", () => {
      const ditto1 = new DaycarePokemon(1, dittoSpecies, 100, 1);
      const ditto2 = new DaycarePokemon(2, dittoSpecies, 100, 1);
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
        const pokemon1 = new DaycarePokemon(
          1,
          species1,
          100,
          1,
          [],
          "",
          species1.canBeFemale ? true : false,
        );
        const pokemon2 = new DaycarePokemon(2, species2, 100, 1, [], "", false);

        expect(pokemon1.canBreedWith(pokemon2)).toBe(false);
      },
    );
  });
});
