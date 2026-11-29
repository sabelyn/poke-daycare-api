import type { AxiosInstance } from "axios";
import { isAxiosError } from "axios";
import { inject, injectable, ServiceIdentifier } from "inversify";
import { MAX_POKEMON_ID } from "../constants";
import { IPokemonApiRepository } from "../contracts/iPokemonApiRepository";
import {
  PokeApiError,
  PokemonNotFoundError,
  PokemonOutOfRangeError,
} from "../errors";
import Pokemon from "../models/pokemon";
import PokemonMove from "../models/pokemonMove";
import type {
  PokemonMove as ApiPokemonMove,
  GrowthRate,
  PokemonSpecies,
  PokemonVariety,
} from "./pokemonApi";

export const axiosClientId: ServiceIdentifier<AxiosInstance> =
  Symbol.for("AxiosClientId");

@injectable()
export default class PokemonApiRepository implements IPokemonApiRepository {
  constructor(
    @inject(axiosClientId)
    private readonly _client: AxiosInstance,
  ) {}

  public getPokemon = async (pokeId: string | number): Promise<Pokemon> => {
    let species: PokemonSpecies;

    try {
      species = await this.getPokemonSpecies(pokeId);
    } catch (err) {
      if (err instanceof PokeApiError && err.upstreamStatus === 404) {
        throw new PokemonNotFoundError(pokeId);
      }
      throw err;
    }

    // Accounts for a name being passed in, since we don't know its number until we fetch it.
    if (species.id > MAX_POKEMON_ID) {
      throw new PokemonOutOfRangeError(species.id);
    }

    // For simplicity's sake, we're sticking with a "default" variety
    const defaultVariety =
      species.varieties.find(v => v.is_default) ?? species.varieties[0];
    const variety = await this.getPokemonVariety(defaultVariety.pokemon.name);

    const moves = this.filterAndMapMoves(variety.moves);

    const eggGroups = species.egg_groups.some(g => g.name === "no-eggs")
      ? []
      : species.egg_groups.map(g => g.name);
    const canBreed = !(
      species.is_baby ||
      species.is_legendary ||
      species.is_mythical ||
      eggGroups.length === 0
    );

    return new Pokemon({
      id: species.id,
      name: species.name,
      canBeFemale: species.gender_rate > 0,
      canBeMale: species.gender_rate > -1 && species.gender_rate < 8,
      canBreed,
      eggGroups,
      growthRate: species.growth_rate.name,
      possibleMoves: moves,
      evolvesFromId: this.getPreEvolutionId(species),
    });
  };

  public getExperiencePerLevel = async (rate: string): Promise<number[]> => {
    const growthRate = await this.getGrowthRate(rate);
    const exp = growthRate.levels.map(l => l.experience);
    exp.sort((a, b) => a - b);
    return exp;
  };

  // Raw Resource Getters
  private getGrowthRate = (rate: string): Promise<GrowthRate> =>
    this.getResource("growth-rate", rate);

  private getPokemonSpecies = (
    pokeId: string | number,
  ): Promise<PokemonSpecies> => this.getResource("pokemon-species", pokeId);

  private getPokemonVariety = (name: string): Promise<PokemonVariety> =>
    this.getResource("pokemon", name);

  private getResource = async <T>(
    type: string,
    id: string | number,
  ): Promise<T> => {
    try {
      const res = await this._client.get<T>(
        `${type}/${encodeURIComponent(id)}`,
      );
      return res.data;
    } catch (err) {
      throw isAxiosError(err) ? new PokeApiError(err) : err;
    }
  };

  // Helpers
  private getPreEvolutionId = (species: PokemonSpecies): number | null => {
    const url = species.evolves_from_species?.url;
    const match = url?.match(/\/pokemon-species\/(\d+)\/?$/);
    const id = match ? Number(match[1]) : null;
    return id !== null && id <= MAX_POKEMON_ID ? id : null;
  };

  // For my sanity, picking my favorite version and sticking with it!
  private filterAndMapMoves = (apiMoves: ApiPokemonMove[]): PokemonMove[] => {
    const moves: Record<string, PokemonMove> = {};
    for (const m of apiMoves) {
      const crystalDetails = m.version_group_details.filter(
        v => v.version_group.name === "crystal",
      );
      if (crystalDetails.length === 0) {
        continue;
      }

      // We don't need to know all the different ways a move can be learned,
      // only that it can be and at what level - if any.
      crystalDetails.sort(
        (v1, v2) => v2.level_learned_at - v1.level_learned_at,
      );
      const version = crystalDetails[0];

      moves[m.move.name] = new PokemonMove(
        m.move.name,
        version.level_learned_at,
      );
    }

    return Object.values(moves);
  };
}
