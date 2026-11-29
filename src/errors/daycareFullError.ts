import StatusCodeError from "./statusCodeError";

export default class DaycareFullError extends StatusCodeError {
  constructor() {
    super("Only up to 2 Pokemon can be registered at a time.", 400);
  }
}
