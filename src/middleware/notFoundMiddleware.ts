import type { Request } from "express";
import { RouteNotFoundError } from "../errors";

const notFoundMiddleware = (req: Request) => {
  throw new RouteNotFoundError(req.method, req.path);
};

export default notFoundMiddleware;
