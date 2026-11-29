import type PokemonMove from "./pokemonMove";

export type PokemonOptions = {
  id: number;
  name: string;
  canBeFemale: boolean;
  canBeMale: boolean;
  canBreed: boolean;
  eggGroups: string[];
  growthRate: string;
  possibleMoves: PokemonMove[];
  evolvesFromId: number | null;
};

export default class Pokemon {
  static readonly DITTO_ID = 132;
  static readonly NIDORAN_F_ID = 29;
  static readonly NIDORAN_M_ID = 32;

  public readonly id: number;
  public readonly name: string;
  public readonly canBeFemale: boolean;
  public readonly canBeMale: boolean;
  public readonly canBreed: boolean;
  public readonly eggGroups: string[];
  public readonly growthRate: string;
  public readonly possibleMoves: PokemonMove[];
  public readonly evolvesFromId: number | null;

  constructor(options: PokemonOptions) {
    this.id = options.id;
    this.name = options.name;
    this.canBeFemale = options.canBeFemale;
    this.canBeMale = options.canBeMale;
    this.canBreed = options.canBreed;
    this.eggGroups = options.eggGroups;
    this.growthRate = options.growthRate;
    this.possibleMoves = options.possibleMoves;
    this.evolvesFromId = options.evolvesFromId;
  }

  get isDitto() {
    return this.id === Pokemon.DITTO_ID;
  }

  get isGenderless() {
    return !this.canBeFemale && !this.canBeMale;
  }

  public canBreedWithSpecies = (other: Pokemon): boolean => {
    if (!this.canBreed || !other.canBreed) {
      return false;
    } else if (this.isDitto || other.isDitto) {
      return this.isDitto !== other.isDitto;
    } else if (this.isGenderless || other.isGenderless) {
      return false;
    } else if (!this.eggGroups.some(g => other.eggGroups.includes(g))) {
      return false;
    }

    return (
      (this.canBeFemale && other.canBeMale) ||
      (this.canBeMale && other.canBeFemale)
    );
  };
}
