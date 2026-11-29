import type { Request, Response, NextFunction } from "express";
import type { Container } from "inversify";
import { trainerServiceId } from "../contracts";
import { UnauthorizedError } from "../errors";

const parseBasicAuth = (header: string) => {
  const [scheme, encoded] = header.split(" ");
  if (scheme.toLowerCase() !== "basic" || !encoded) {
    return null;
  }

  const [username, ...rest] = Buffer.from(encoded, "base64")
    .toString()
    .split(":");
  const password = rest.join(":");
  return username && password ? { username, password } : null;
};

export const getUsername = (req: Pick<Request, "username">): string => {
  if (!req.username) {
    throw new UnauthorizedError();
  }
  return req.username;
};

const authMiddlewareFactory = (container: Container) => {
  const trainerService = container.get(trainerServiceId);

  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const credentials = parseBasicAuth(req.headers.authorization ?? "");
    if (!credentials) {
      throw new UnauthorizedError();
    }

    const { username, password } = credentials;
    if (!(await trainerService.authenticateTrainer(username, password))) {
      throw new UnauthorizedError();
    }

    req.username = username;
    next();
  };
};

export default authMiddlewareFactory;
