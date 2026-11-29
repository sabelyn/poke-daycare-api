import type { Request, Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../auth";
import type { Container } from "inversify";
import { trainerServiceId } from "../contracts";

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

const authMiddlewareFactory = (container: Container) => {
  const trainerService = container.get(trainerServiceId);

  return async (req: Request, res: Response, next: NextFunction) => {
    const credentials = parseBasicAuth(req.headers.authorization ?? "");
    if (!credentials) {
      return next();
    }

    const { username, password } = credentials;
    try {
      const isATrainer = await trainerService.authenticateTrainer(
        username,
        password,
      );
      if (isATrainer) {
        (req as AuthenticatedRequest).username = username;
        (req as AuthenticatedRequest).role = "trainer";
      }
    } catch (err) {
      return next(err);
    }

    return next();
  };
};

export default authMiddlewareFactory;
