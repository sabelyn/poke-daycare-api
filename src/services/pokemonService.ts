import { inject, injectable } from "inversify";
import type {
  ICachingService,
  IPokemonApiRepository,
  IPokemonRepository,
  IPokemonService,
  ITrainerRepository,
  PokemonPickupInfo,
} from "../contracts";
import {
  cachingServiceId,
  pokemonApiRepositoryId,
  pokemonRepositoryId,
  trainerRepositoryId,
} from "../contracts";
import type PokemonEntity from "../data/entities/pokemonEntity";
import { isSqliteError } from "../data/sqliteErrors";
import {
  DaycareFullError,
  RegistrationNotFoundError,
  StatusCodeError,
} from "../errors";
import DaycarePokemon from "../models/daycarePokemon";
import { rollForEgg } from "../models/eggRolls";
import Pokemon from "../models/pokemon";

const SAME_SPECIES_EGG_CHANCE = 40 / 256;
const DIFFERENT_SPECIES_EGG_CHANCE = 10 / 256;

const pokemonKeysFunc = (pokemon: Pokemon) => [
  `pokemon_${pokemon.id}`,
  `pokemon_${pokemon.name}`,
];

@injectable()
export default class PokemonService implements IPokemonService {
  constructor(
    @inject(cachingServiceId)
    private readonly _cachingService: ICachingService,
    @inject(pokemonApiRepositoryId)
    private readonly _pokemonApiRepository: IPokemonApiRepository,
    @inject(pokemonRepositoryId)
    private readonly _pokemonRepository: IPokemonRepository,
    @inject(trainerRepositoryId)
    private readonly _trainerRepository: ITrainerRepository,
  ) {}

  public getBaseExpForLevel = async (
    pokeId: number,
    level: number,
  ): Promise<number> => {
    const pokemon = await this.getPokemon(pokeId);
    const exp = await this.getExperienceFromCache(pokemon.growthRate);
    return exp[level - 1];
  };

  public getLevelForExp = async (
    pokeId: number,
    currentExp: number,
  ): Promise<number> => {
    const pokemon = await this.getPokemon(pokeId);
    const exp = await this.getExperienceFromCache(pokemon.growthRate);

    const level = exp.findIndex(e => e > currentExp);
    return level === -1 ? exp.length : level;
  };

  public getPokemon = (pokeId: string | number): Promise<Pokemon> =>
    this.getPokemonFromCache(pokeId);

  public getPossiblePokemonMoves = async (
    pokeId: string | number,
  ): Promise<string[]> => {
    const pokemon = await this.getPokemonFromCache(pokeId);
    return pokemon.possibleMoves.map(m => m.name);
  };

  public getTrainersPokemon = async (
    username: string,
  ): Promise<DaycarePokemon[]> => {
    const entities = await this._pokemonRepository.findBy({
      trainer: { username },
    });
    if (entities.length === 0) {
      return [];
    }

    const pokemon: DaycarePokemon[] = [];
    for (const e of entities) {
      const mapped = await this.mapDaycarePokemonFromEntity(e);
      pokemon.push(mapped);
    }

    return pokemon;
  };

  public getTrainersPokemonById = async (
    username: string,
    registrationId: number,
  ): Promise<DaycarePokemon | null> => {
    const entity = await this._pokemonRepository.findOneBy({
      registrationId,
      trainer: { username },
    });

    return entity ? this.mapDaycarePokemonFromEntity(entity) : null;
  };

  public registerNewPokemon = async (
    username: string,
    pokeId: string | number,
    level: number,
    moves: string[],
    nickname?: string,
    isFemale?: boolean,
  ): Promise<DaycarePokemon> => {
    const species = await this.getPokemonFromCache(pokeId);

    // Validate level
    if (!Number.isInteger(level) || level < 1 || level > 100) {
      throw new StatusCodeError(
        "Pokemon level must be a whole number between 1 and 100.",
        400,
      );
    }

    // Validate move list
    if (moves.length < 1 || moves.length > 4) {
      throw new StatusCodeError("A pokemon must have from 1 to 4 moves.", 400);
    }
    if (new Set(moves).size !== moves.length) {
      throw new StatusCodeError(
        "A pokemon's moves must all be different.",
        400,
      );
    }
    const validMoves = species.possibleMoves.map(m => m.name);
    const invalidMoves = moves.filter(m => !validMoves.includes(m));
    if (invalidMoves.length > 0) {
      throw new StatusCodeError(
        `${species.name} cannot learn the following move(s): ${invalidMoves.join(", ")}.`,
        400,
      );
    }

    // Validate gender
    if (isFemale && !species.canBeFemale) {
      throw new StatusCodeError(`${species.name} cannot be female.`, 400);
    } else if (!isFemale && !species.canBeMale && !species.isGenderless) {
      throw new StatusCodeError(`${species.name} can only be female.`, 400);
    }

    // Good enough!
    const trainer = await this._trainerRepository.findOneByOrFail({ username });
    const newPokemon = this._pokemonRepository.create({
      pokemonId: species.id,
      nickname,
      exp: await this.getBaseExpForLevel(species.id, level),
      levelAtRegistration: level,
      isFemale: isFemale ?? false,
      moves,
      trainer,
    });
    try {
      await this._pokemonRepository.insert(newPokemon);
    } catch (err) {
      if (isSqliteError(err, "SQLITE_CONSTRAINT_TRIGGER")) {
        throw new DaycareFullError();
      }
      throw err;
    }

    return this.mapDaycarePokemonFromEntity(newPokemon);
  };

  public pickUpPokemon = async (
    username: string,
    registrationId: number,
  ): Promise<PokemonPickupInfo> => {
    const allPokemon = await this.getTrainersPokemon(username);

    const pokemon = allPokemon.find(p => p.registrationId === registrationId);
    if (!pokemon) {
      throw new RegistrationNotFoundError(registrationId);
    }

    const level = await this.getLevelForExp(
      pokemon.species.id,
      pokemon.experience,
    );
    const hasLearnedMoves = pokemon.levelUpAndLearnMoves(level);

    const otherPokemon = allPokemon.find(p => p !== pokemon);
    const egg = otherPokemon
      ? await this.tryProduceEgg(pokemon, otherPokemon)
      : null;

    const message = this.generatePickupMessage(
      pokemon,
      hasLearnedMoves,
      egg !== null,
    );

    const { affected } = await this._pokemonRepository.delete(registrationId);
    if (affected === 0) {
      throw new RegistrationNotFoundError(registrationId);
    }
    return { pokemon, egg, message };
  };

  private tryProduceEgg = async (
    pokemon: DaycarePokemon,
    otherPokemon: DaycarePokemon,
  ): Promise<Pokemon | null> => {
    const parentSpecies = pokemon.getEggParentSpecies(otherPokemon);
    if (!parentSpecies) {
      return null;
    }

    const eggChance =
      pokemon.species.id === otherPokemon.species.id
        ? SAME_SPECIES_EGG_CHANCE
        : DIFFERENT_SPECIES_EGG_CHANCE;
    const stepsTogether = Math.min(
      await this.getStepsTaken(pokemon),
      await this.getStepsTaken(otherPokemon),
    );

    return rollForEgg(stepsTogether, eggChance)
      ? this.getEggSpecies(parentSpecies)
      : null;
  };

  private getStepsTaken = async (pokemon: DaycarePokemon): Promise<number> => {
    const startingExp = await this.getBaseExpForLevel(
      pokemon.species.id,
      pokemon.levelAtRegistration,
    );
    return pokemon.experience - startingExp;
  };

  private getEggSpecies = async (parentSpecies: Pokemon): Promise<Pokemon> => {
    const baseForm = await this.getBaseForm(parentSpecies);
    const isNidoranM =
      baseForm.id === Pokemon.NIDORAN_F_ID && Math.random() >= 0.5;
    return isNidoranM ? this.getPokemon(Pokemon.NIDORAN_M_ID) : baseForm;
  };

  private getBaseForm = async (species: Pokemon): Promise<Pokemon> => {
    let baseForm = species;
    while (baseForm.evolvesFromId !== null) {
      baseForm = await this.getPokemon(baseForm.evolvesFromId);
    }
    return baseForm;
  };

  private generatePickupMessage = (
    pokemon: DaycarePokemon,
    hasLearnedMoves: boolean,
    hasAnEgg: boolean,
  ): string => {
    const levelsGained = pokemon.level - pokemon.levelAtRegistration;
    let message = `${pokemon.name} looks happy to see you `;
    if (levelsGained > 0) {
      message += `and has grown by ${levelsGained} level${levelsGained > 1 ? "s" : ""}!`;
      if (hasLearnedMoves) {
        message += " It has even learned some new moves!";
      }
    } else {
      message += "but hasn't grown much.";
    }

    if (hasAnEgg) {
      message +=
        " Oh, and we found your pokemon holding this egg. Hope you're ready for parenthood!";
    }

    return message;
  };

  private getExperienceFromCache = (rate: string): Promise<number[]> => {
    const key = `rate_${rate}`;
    const payloadFunc = async () =>
      await this._pokemonApiRepository.getExperiencePerLevel(rate);

    return this._cachingService.cached(key, payloadFunc);
  };

  private getPokemonFromCache = (pokeId: string | number): Promise<Pokemon> => {
    const key = `pokemon_${pokeId}`;
    const payloadFunc = async () =>
      await this._pokemonApiRepository.getPokemon(pokeId);

    return this._cachingService.cached(key, payloadFunc, pokemonKeysFunc);
  };

  private mapDaycarePokemonFromEntity = async (
    entity: PokemonEntity,
  ): Promise<DaycarePokemon> => {
    const species = await this.getPokemonFromCache(entity.pokemonId);
    return new DaycarePokemon(
      entity.registrationId,
      species,
      entity.exp,
      entity.levelAtRegistration,
      entity.moves,
      entity.nickname,
      entity.isFemale,
    );
  };
}
