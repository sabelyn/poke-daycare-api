import { MAX_REGISTERED_POKEMON } from "../constants";
import StatusCodeError from "./statusCodeError";

export default class DaycareFullError extends StatusCodeError {
  constructor() {
    super(
      `Only up to ${MAX_REGISTERED_POKEMON} Pokemon can be registered at a time.`,
      409,
      "DAYCARE_FULL",
    );
  }
}
