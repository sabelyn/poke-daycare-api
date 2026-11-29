import StatusCodeError from "./statusCodeError";

export default class RouteNotFoundError extends StatusCodeError {
  constructor(method: string, path: string) {
    super(`${method} ${path} doesn't exist.`, 404, "NOT_FOUND");
  }
}
