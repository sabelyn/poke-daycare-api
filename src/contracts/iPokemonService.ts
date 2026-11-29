import type { ServiceIdentifier } from "inversify";
import type DaycarePokemon from "../models/daycarePokemon";
import type Pokemon from "../models/pokemon";

export type PokemonPickupInfo = {
  pokemon: DaycarePokemon;
  egg: Pokemon | null;
  message: string;
};

export interface IPokemonService {
  getLevelForExp(pokeId: number, currentExp: number): Promise<number>;
  getPokemon(pokeId: string | number): Promise<Pokemon>;
  getTrainersPokemon(username: string): Promise<DaycarePokemon[]>;
  getTrainersPokemonById(
    username: string,
    registrationId: number,
  ): Promise<DaycarePokemon | null>;
  registerNewPokemon(
    username: string,
    pokeId: string | number,
    level: number,
    moves: string[],
    nickname?: string,
    isFemale?: boolean,
  ): Promise<DaycarePokemon>;
  pickUpPokemon(
    username: string,
    registrationId: number,
  ): Promise<PokemonPickupInfo>;
}

export const pokemonServiceId: ServiceIdentifier<IPokemonService> =
  Symbol.for("PokemonServiceId");
