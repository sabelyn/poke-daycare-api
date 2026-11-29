import "reflect-metadata";
import type { Request, Response } from "express";
import { Container } from "inversify";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ITrainerService } from "../src/contracts";
import { trainerServiceId } from "../src/contracts";
import authMiddlewareFactory from "../src/middleware/authenticationMiddleware";

describe("authenticationMiddleware", () => {
  const authenticateTrainer = vi.fn();
  const container = new Container();
  container
    .bind(trainerServiceId)
    .toConstantValue({ authenticateTrainer } as unknown as ITrainerService);
  const middleware = authMiddlewareFactory(container);

  const basic = (credentials: string) =>
    `Basic ${Buffer.from(credentials).toString("base64")}`;

  const run = async (authorization?: string) => {
    const req = { headers: { authorization } } as Request;
    const next = vi.fn();
    await middleware(req, {} as Response, next);
    return { req, next };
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
  ])("Should pass %p through unauthenticated.", async header => {
    const { req, next } = await run(header);
    expect(next).toHaveBeenCalledWith();
    expect(req).not.toHaveProperty("username");
    expect(authenticateTrainer).not.toHaveBeenCalled();
  });

  it("Should authenticate a trainer with valid credentials.", async () => {
    authenticateTrainer.mockResolvedValue(true);
    const { req, next } = await run(basic("test_trainer:Password_1"));
    expect(authenticateTrainer).toHaveBeenCalledWith(
      "test_trainer",
      "Password_1",
    );
    expect(req).toMatchObject({ username: "test_trainer", role: "trainer" });
    expect(next).toHaveBeenCalledWith();
  });

  it("Should not authenticate a trainer with invalid credentials.", async () => {
    authenticateTrainer.mockResolvedValue(false);
    const { req, next } = await run(basic("test_trainer:nope"));
    expect(req).not.toHaveProperty("username");
    expect(next).toHaveBeenCalledWith();
  });

  it("Should forward errors to the error handler.", async () => {
    const error = new Error("Database is down");
    authenticateTrainer.mockRejectedValue(error);
    const { next } = await run(basic("test_trainer:Password_1"));
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(error);
  });
});
