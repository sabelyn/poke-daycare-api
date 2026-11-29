import { MAX_POKEMON_ID } from "../constants";
import StatusCodeError from "./statusCodeError";

export default class PokemonOutOfRangeError extends StatusCodeError {
  constructor(pokeId: number) {
    super(
      `Sorry, Pokemon with ID ${pokeId} is not allowed. Only Pokemon 1 through ${MAX_POKEMON_ID} are allowed.`,
      400,
      "POKEMON_OUT_OF_RANGE",
    );
  }
}
