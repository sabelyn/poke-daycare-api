import type { AxiosError } from "axios";
import StatusCodeError from "./statusCodeError";

const TIMEOUT_CODES = ["ECONNABORTED", "ETIMEDOUT"];

export default class PokeApiError extends StatusCodeError {
  public readonly upstreamStatus?: number;

  constructor(cause: AxiosError) {
    if (TIMEOUT_CODES.includes(cause.code ?? "")) {
      super(
        "The PokeAPI took too long to respond. Please try again later.",
        504,
        "POKEAPI_TIMEOUT",
      );
    } else {
      super(
        "Something went wrong with the PokeAPI. Please try again later.",
        502,
        "POKEAPI_ERROR",
      );
    }
    this.cause = cause;
    this.upstreamStatus = cause.response?.status;
  }
}
