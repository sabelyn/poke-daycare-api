import { MAX_MOVES } from "../constants";
import type Pokemon from "./pokemon";

export default class DaycarePokemon {
  private _level: number;

  constructor(
    public readonly registrationId: number,
    public readonly species: Pokemon,
    public readonly experience: number,
    public readonly levelAtRegistration: number,
    private _moves: string[] = [],
    public readonly nickname: string | null = null,
    public readonly isFemale: boolean = false,
  ) {
    this._level = levelAtRegistration;
  }

  get isMale() {
    return !this.species.isGenderless && !this.isFemale;
  }

  get level() {
    return this._level;
  }

  get moves() {
    return [...this._moves];
  }

  get name() {
    return this.nickname ?? this.species.name;
  }

  public canBreedWith = (other: DaycarePokemon): boolean => {
    if (!this.species.canBreedWithSpecies(other.species)) {
      return false;
    } else if (this.species.isDitto || other.species.isDitto) {
      return true;
    }

    return (this.isFemale && other.isMale) || (this.isMale && other.isFemale);
  };

  public getEggParentSpecies = (other: DaycarePokemon): Pokemon | null => {
    if (!this.canBreedWith(other)) {
      return null;
    } else if (this.species.isDitto) {
      return other.species;
    } else if (other.species.isDitto) {
      return this.species;
    }

    return this.isFemale ? this.species : other.species;
  };

  public levelUpAndLearnMoves = (level: number): boolean => {
    if (level > this._level) {
      this._level = level;
      return this.tryLearnMovesAfterLevelUp(this.levelAtRegistration, level);
    }
    return false;
  };

  private tryLearnMovesAfterLevelUp = (
    prevLevel: number,
    currentLevel: number,
  ): boolean => {
    const movesToLearn = this.species.possibleMoves
      .filter(m => m.levelLearned > prevLevel && m.levelLearned <= currentLevel)
      .sort((a, b) => a.levelLearned - b.levelLearned);

    const currentMoves = this.moves;
    let hasLearnedMoves = false;
    for (const newMove of movesToLearn) {
      if (currentMoves.includes(newMove.name)) {
        continue;
      }
      if (currentMoves.length === MAX_MOVES) {
        currentMoves.shift();
      }
      currentMoves.push(newMove.name);
      hasLearnedMoves = true;
    }

    this._moves = currentMoves;
    return hasLearnedMoves;
  };
}
