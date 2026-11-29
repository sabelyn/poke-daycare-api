import "reflect-metadata";
import type { Request, Response } from "express";
import { Container } from "inversify";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ITrainerService } from "../src/contracts";
import { trainerServiceId } from "../src/contracts";
import { UnauthorizedError } from "../src/errors";
import authMiddlewareFactory, {
  getUsername,
} from "../src/middleware/authenticationMiddleware";

describe("authenticationMiddleware", () => {
  const authenticateTrainer = vi.fn();
  const container = new Container();
  container
    .bind(trainerServiceId)
    .toConstantValue({ authenticateTrainer } as unknown as ITrainerService);
  const middleware = authMiddlewareFactory(container);

  const basic = (credentials: string) =>
    `Basic ${Buffer.from(credentials).toString("base64")}`;

  const run = (authorization?: string) => {
    const req = { headers: { authorization } } as Request;
    const next = vi.fn();
    const result = middleware(req, {} as Response, next);
    return { req, next, result };
  };

  beforeEach(() => {
    authenticateTrainer.mockReset();
  });

  it.each([
    undefined,
    "",
    "nospace",
    "Basic",
    "Basic ",
    "Bearer abc123",
    basic("no_separator"),
    basic(":password"),
    basic("username:"),
  ])("Should reject the header %j.", async header => {
    const { next, result } = run(header);
    await expect(result).rejects.toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
    expect(authenticateTrainer).not.toHaveBeenCalled();
  });

  it.each([
    ["test_trainer:Password_1", "test_trainer", "Password_1"],
    ["test_trainer:Pass:word:1", "test_trainer", "Pass:word:1"],
  ])(
    "Should authenticate a trainer with the credentials %j.",
    async (credentials, username, password) => {
      authenticateTrainer.mockResolvedValue(true);
      const { req, next, result } = run(basic(credentials));
      await result;
      expect(authenticateTrainer).toHaveBeenCalledWith(username, password);
      expect(getUsername(req)).toBe(username);
      expect(next).toHaveBeenCalledExactlyOnceWith();
    },
  );

  it("Should reject a trainer with invalid credentials.", async () => {
    authenticateTrainer.mockResolvedValue(false);
    const { req, next, result } = run(basic("test_trainer:nope"));
    await expect(result).rejects.toThrow(UnauthorizedError);
    expect(() => getUsername(req)).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  it("Should forward errors to the error handler.", async () => {
    const error = new Error("Database is down");
    authenticateTrainer.mockRejectedValue(error);
    const { next, result } = run(basic("test_trainer:Password_1"));
    await expect(result).rejects.toBe(error);
    expect(next).not.toHaveBeenCalled();
  });
});
