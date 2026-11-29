import StatusCodeError from "./statusCodeError";

export default class UnauthorizedError extends StatusCodeError {
  constructor() {
    super("A valid username and password are required.", 401, "UNAUTHORIZED");
  }
}
