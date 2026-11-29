import { AxiosError } from "axios";
import type { Response } from "supertest";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pokemonServiceId, trainerServiceId } from "../src/contracts";
import { PokeApiError } from "../src/errors";
import { createTestApp } from "./helpers/testApp";

const username = "test_trainer";
const otherUsername = "other_trainer";
const password = "Password_1";

const expectError = (res: Response, status: number, code: string) => {
  expect(res.status).toBe(status);
  expect(res.type).toBe("application/json");
  expect(res.body).toEqual({ error: { code, message: expect.any(String) } });
};

describe("API", () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;

  const signUp = (name = username) =>
    request(testApp.app)
      .post("/api/trainer/register")
      .send({ username: name, password });

  const registerPokemon = (body: object = {}, name = username) =>
    request(testApp.app)
      .post("/api/trainer/pokemon")
      .auth(name, password)
      .send({ speciesId: 1, level: 5, moves: ["consume"], ...body });

  const listPokemon = (name = username) =>
    request(testApp.app).get("/api/trainer/pokemon").auth(name, password);

  const getDetails = (registrationId: number | string) =>
    request(testApp.app)
      .get(`/api/trainer/pokemon/${registrationId}`)
      .auth(username, password);

  const addSteps = (steps: number | string) =>
    request(testApp.app)
      .post(`/api/trainer/steps/${steps}`)
      .auth(username, password);

  const pickUp = (registrationId: number | string) =>
    request(testApp.app)
      .delete(`/api/trainer/pokemon/${registrationId}`)
      .auth(username, password);

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testApp.dataSource.destroy();
    expect(testApp.specViolations).toEqual([]);
  });

  describe("GET /api/pokemon/:idOrName", () => {
    it.each(["1", "blobadoo"])(
      "Should return the species for %s without authentication.",
      async idOrName => {
        const res = await request(testApp.app).get(`/api/pokemon/${idOrName}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
          id: 1,
          name: "blobadoo",
          canBeFemale: true,
          canBeMale: true,
          isGenderless: false,
          canBreed: true,
          eggGroups: ["monster"],
          possibleMoves: [
            { name: "consume", learnedAtLevel: 1 },
            { name: "engulf", learnedAtLevel: 7 },
            { name: "surf", learnedAtLevel: null },
          ],
        });
      },
    );

    it("Should return 404 for an unknown species.", async () => {
      const res = await request(testApp.app).get("/api/pokemon/missingno");
      expectError(res, 404, "POKEMON_NOT_FOUND");
    });

    it.each([
      "0",
      "252",
      "1000",
      "1.5",
      "-1",
      "25%2F..%2F26",
      "mr%20blob2",
      "blobadoo%3Fx=1",
    ])("Should return 400 for the invalid species %s.", async id => {
      const getPokemon = vi.spyOn(testApp.pokemonApi, "getPokemon");
      const res = await request(testApp.app).get(`/api/pokemon/${id}`);
      expectError(res, 400, "VALIDATION_ERROR");
      expect(getPokemon).not.toHaveBeenCalled();
    });

    it("Should accept names with hyphens and digits.", async () => {
      const res = await request(testApp.app).get("/api/pokemon/mr-blob2");
      expect(res.status).toBe(200);
      expect(res.body.name).toBe("mr-blob2");
    });

    it("Should look up and cache names regardless of case.", async () => {
      const getPokemon = vi.spyOn(testApp.pokemonApi, "getPokemon");
      for (const name of ["Blobadoo", "BLOBADOO", "blobadoo"]) {
        const res = await request(testApp.app).get(`/api/pokemon/${name}`);
        expect(res.status).toBe(200);
      }
      expect(getPokemon).toHaveBeenCalledTimes(1);
    });

    it("Should explain which IDs are allowed.", async () => {
      const res = await request(testApp.app).get("/api/pokemon/252");
      expect(res.body.error.message).toBe(
        "idOrName: Must be a number from 1 to 251 or a Pokemon name",
      );
    });

    it("Should not authenticate requests that don't need it.", async () => {
      const authenticate = vi.spyOn(
        testApp.container.get(trainerServiceId),
        "authenticateTrainer",
      );
      const res = await request(testApp.app)
        .get("/api/pokemon/1")
        .auth(username, "wrong_password");
      expect(res.status).toBe(200);
      expect(authenticate).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/trainer/register", () => {
    it("Should register a trainer who can then authenticate.", async () => {
      const res = await signUp();
      expect(res.status).toBe(201);
      expect((await listPokemon()).status).toBe(200);
    });

    it.each([
      {},
      { username },
      { username: 12345678, password },
      { username: "short", password },
      { username: "a".repeat(21), password },
      { username: "has spaces", password },
      { username, password: "short" },
      { username, password: "a".repeat(21) },
      { username, password: "Password#1" },
    ])("Should return 400 for credentials %j.", async credentials => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .send(credentials);
      expectError(res, 400, "VALIDATION_ERROR");
    });

    it("Should return 400 without a body.", async () => {
      const res = await request(testApp.app).post("/api/trainer/register");
      expectError(res, 400, "VALIDATION_ERROR");
    });

    it("Should name every invalid field.", async () => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .send({ username: "short", password: "short" });
      expect(res.body.error.message).toContain("username: ");
      expect(res.body.error.message).toContain("password: ");
    });

    it.each([
      "Pass%word1",
      "Pass_word1",
      "Pass@word1",
      "Pass$word1",
      "Pass!word1",
    ])("Should accept the password %j.", async symbolPassword => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .send({ username, password: symbolPassword });
      expect(res.status).toBe(201);

      const list = await request(testApp.app)
        .get("/api/trainer/pokemon")
        .auth(username, symbolPassword);
      expect(list.status).toBe(200);
    });

    it("Should welcome a new trainer.", async () => {
      const res = await signUp();
      expect(res.body).toEqual({
        message:
          "Thanks for signing up with the Pokemon Daycare, test_trainer!",
      });
    });

    it("Should reject a username that is already taken.", async () => {
      await signUp();
      const res = await signUp();
      expectError(res, 409, "USERNAME_UNAVAILABLE");
    });

    it("Should register only one trainer when requests race.", async () => {
      const passwords = ["Password_1", "Password_2", "Password_3"];
      const results = await Promise.all(
        passwords.map(p =>
          request(testApp.app)
            .post("/api/trainer/register")
            .send({ username, password: p }),
        ),
      );

      const created = passwords.filter((_, i) => results[i].status === 201);
      expect(created).toHaveLength(1);
      expect(results.filter(res => res.status === 409)).toHaveLength(2);

      const trainerService = testApp.container.get(trainerServiceId);
      await expect(
        trainerService.authenticateTrainer(username, created[0]),
      ).resolves.toBe(true);
    });
  });

  describe("Authentication", () => {
    const routes = [
      ["post", "/api/trainer/pokemon"],
      ["get", "/api/trainer/pokemon"],
      ["get", "/api/trainer/pokemon/1"],
      ["post", "/api/trainer/steps/10"],
      ["delete", "/api/trainer/pokemon/1"],
    ] as const;

    it.each(routes)(
      "Should reject %s %s without credentials.",
      async (method, path) => {
        const res = await request(testApp.app)[method](path);
        expectError(res, 401, "UNAUTHORIZED");
        expect(res.headers["www-authenticate"]).toBe(
          'Basic realm="Pokemon Daycare", charset="UTF-8"',
        );
      },
    );

    it.each(routes)(
      "Should reject %s %s with the wrong password.",
      async (method, path) => {
        await signUp();
        const client = request(testApp.app);
        const res = await client[method](path).auth(username, "wrong_password");
        expectError(res, 401, "UNAUTHORIZED");
      },
    );
  });

  describe("Errors", () => {
    it.each([
      ["get", "/"],
      ["get", "/api/nope"],
      ["get", "/api/pokemon"],
      ["get", "/api/trainer/nope"],
      ["post", "/api/trainer/pokemon/register"],
      ["delete", "/api/trainer/pokemon/pickup/1"],
      ["put", "/api/trainer/pokemon"],
    ] as const)("Should return 404 for %s %s.", async (method, path) => {
      const res = await request(testApp.app)[method](path);
      expectError(res, 404, "NOT_FOUND");
    });

    it("Should return 400 for malformed JSON.", async () => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .type("json")
        .send("{bad");
      expectError(res, 400, "INVALID_JSON");
    });

    it("Should return 413 for a body that's too large.", async () => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .send({ username: "a".repeat(200_000), password });
      expectError(res, 413, "INVALID_REQUEST");
    });

    it("Should return 415 for an unsupported encoding.", async () => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .set("Content-Encoding", "nope")
        .send({ username, password });
      expectError(res, 415, "INVALID_REQUEST");
    });

    it.each([502, 504])(
      "Should pass along a %d from the PokeAPI.",
      async status => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        await signUp();
        const { body } = await registerPokemon();
        const error = new AxiosError("", status === 504 ? "ECONNABORTED" : "");
        const code = status === 504 ? "POKEAPI_TIMEOUT" : "POKEAPI_ERROR";
        const pokemonService = testApp.container.get(pokemonServiceId);
        for (const method of [
          "getPokemon",
          "registerNewPokemon",
          "getTrainersPokemon",
          "getTrainersPokemonById",
          "pickUpPokemon",
        ] as const) {
          vi.spyOn(pokemonService, method).mockRejectedValue(
            new PokeApiError(error),
          );
        }

        expectError(
          await request(testApp.app).get("/api/pokemon/1"),
          status,
          code,
        );
        expectError(await registerPokemon(), status, code);
        expectError(await listPokemon(), status, code);
        expectError(await getDetails(body.registrationId), status, code);
        expectError(await pickUp(body.registrationId), status, code);
      },
    );

    it("Should return 400 for a malformed URL.", async () => {
      const res = await request(testApp.app).get("/api/pokemon/%ZZ");
      expectError(res, 400, "INVALID_REQUEST");
    });

    it("Should not treat an unexpected Axios error as the client's fault.", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = new AxiosError("secret details");
      error.status = 404;
      vi.spyOn(testApp.pokemonApi, "getPokemon").mockRejectedValue(error);

      const res = await request(testApp.app).get("/api/pokemon/1");
      expectError(res, 500, "INTERNAL_ERROR");
      expect(res.text).not.toContain("secret details");
      expect(console.error).toHaveBeenCalledWith(error);
    });
  });

  describe("POST /api/trainer/pokemon", () => {
    beforeEach(async () => {
      await signUp();
    });

    it.each([1, "blobadoo"])(
      "Should register a Pokemon by species %j.",
      async speciesId => {
        const res = await registerPokemon({ speciesId, nickname: "Blobby" });
        expect(res.status).toBe(201);
        expect(res.body).toEqual({
          registrationId: expect.any(Number),
          message: expect.stringContaining("Blobby"),
        });
      },
    );

    it("Should return 400 for a malformed body.", async () => {
      const res = await registerPokemon({ level: "5" });
      expectError(res, 400, "VALIDATION_ERROR");
    });

    it.each(["1", "Blobadoo", "mr-blob2"])(
      "Should accept the species %j.",
      async speciesId => {
        const res = await registerPokemon({ speciesId });
        expect(res.status).toBe(201);
      },
    );

    it.each(["", "../pokemon/1", "1/../2", "blobadoo?x=1", "-1", 0, 1.5, 252])(
      "Should return 400 for the species %j without calling the PokeAPI.",
      async speciesId => {
        const getPokemon = vi.spyOn(testApp.pokemonApi, "getPokemon");
        const res = await registerPokemon({ speciesId });
        expectError(res, 400, "VALIDATION_ERROR");
        expect(getPokemon).not.toHaveBeenCalled();
      },
    );

    it.each([
      { level: 5.5 },
      { level: 0 },
      { level: 101 },
      { moves: [] },
      { moves: ["a", "b", "c", "d", "e"] },
      { moves: ["consume", "consume"] },
      { moves: [1] },
      { moves: "consume" },
      { nickname: "" },
      { nickname: "   " },
      { nickname: null },
      { isFemale: "yes" },
    ])("Should return 400 for %j.", async body => {
      const res = await registerPokemon(body);
      expectError(res, 400, "VALIDATION_ERROR");
      expect((await listPokemon()).body).toEqual([]);
    });

    it.each([
      [{ level: 5.5 }, "level: Must be a whole number from 1 to 100"],
      [{ level: 101 }, "level: Must be a whole number from 1 to 100"],
      [{ moves: [] }, "moves: Must have 1 to 4 moves"],
      [{ moves: ["consume", "consume"] }, "moves: Must all be different"],
    ])("Should explain what's wrong with %j.", async (body, message) => {
      const res = await registerPokemon(body);
      expect(res.body.error.message).toBe(message);
    });

    it.each([
      ["INVALID_MOVES", { moves: ["splash"] }],
      ["INVALID_GENDER", { speciesId: 3, isFemale: true }],
      ["INVALID_GENDER", { speciesId: 4 }],
      ["INVALID_GENDER", { speciesId: 4, isFemale: false }],
    ])("Should return 400 with %s for %j.", async (code, body) => {
      const res = await registerPokemon(body);
      expectError(res, 400, code);
      expect((await listPokemon()).body).toEqual([]);
    });

    it("Should allow another Pokemon after one is picked up.", async () => {
      const { body } = await registerPokemon();
      await registerPokemon();
      await pickUp(body.registrationId);
      expect((await registerPokemon()).status).toBe(201);
    });

    it("Should return 409 for a third Pokemon.", async () => {
      await registerPokemon();
      await registerPokemon();
      const res = await registerPokemon();
      expectError(res, 409, "DAYCARE_FULL");
      expect((await listPokemon()).body).toHaveLength(2);
    });
  });

  describe("GET /api/trainer/pokemon", () => {
    it("Should list only the trainer's own Pokemon.", async () => {
      await signUp();
      await signUp(otherUsername);
      const { body: named } = await registerPokemon({ nickname: "Blobby" });
      const { body: unnamed } = await registerPokemon();
      await registerPokemon({}, otherUsername);

      const res = await listPokemon();
      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { registrationId: named.registrationId, name: "Blobby" },
        { registrationId: unnamed.registrationId, name: "blobadoo" },
      ]);
    });

    it("Should hide the details of unexpected errors.", async () => {
      await signUp();
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(
        testApp.container.get(pokemonServiceId),
        "getTrainersPokemon",
      ).mockRejectedValue(new Error("secret details"));

      const res = await listPokemon();
      expectError(res, 500, "INTERNAL_ERROR");
      expect(res.text).not.toContain("secret details");
    });
  });

  describe("GET /api/trainer/pokemon/:registrationId", () => {
    beforeEach(async () => {
      await signUp();
    });

    it("Should return the Pokemon's details.", async () => {
      const { body } = await registerPokemon();
      const res = await getDetails(body.registrationId);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        registrationId: body.registrationId,
        name: "blobadoo",
        currentLevel: 5,
        levelsGained: 0,
      });
    });

    it.each(["0", "-1", "1abc", "1.5", "abc", "9".repeat(400)])(
      "Should return 400 for the registration ID %s.",
      async registrationId => {
        const res = await getDetails(registrationId);
        expectError(res, 400, "VALIDATION_ERROR");
      },
    );

    it("Should return 404 for another trainer's Pokemon.", async () => {
      await signUp(otherUsername);
      const { body } = await registerPokemon({}, otherUsername);
      const res = await getDetails(body.registrationId);
      expectError(res, 404, "REGISTRATION_NOT_FOUND");
    });
  });

  describe("POST /api/trainer/steps/:stepCount", () => {
    it.each(["-1", "abc", "1.5", "1000001", "9".repeat(400)])(
      "Should return 400 for the step count %s.",
      async steps => {
        await signUp();
        const { body } = await registerPokemon();
        const res = await addSteps(steps);
        expectError(res, 400, "VALIDATION_ERROR");

        const details = await getDetails(body.registrationId);
        expect(details.body.currentLevel).toBe(5);
      },
    );

    it.each([0, 1000000])("Should accept %d steps.", async steps => {
      await signUp();
      await registerPokemon();
      expect((await addSteps(steps)).status).toBe(200);
    });

    it("Should level up only the trainer's own Pokemon.", async () => {
      await signUp();
      await signUp(otherUsername);
      const { body } = await registerPokemon();
      await registerPokemon({}, otherUsername);

      const res = await addSteps(30);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        message: "Great job! Your Pokemon are growing!",
      });

      const details = await getDetails(body.registrationId);
      expect(details.body).toMatchObject({ currentLevel: 8, levelsGained: 3 });

      const [other] = await testApp.container
        .get(pokemonServiceId)
        .getTrainersPokemon(otherUsername);
      expect(other.experience).toBe(40);
    });
  });

  describe("DELETE /api/trainer/pokemon/:registrationId", () => {
    beforeEach(async () => {
      await signUp();
    });

    it("Should return the Pokemon with its progress and remove it.", async () => {
      const { body } = await registerPokemon({ nickname: "Blobby" });
      await addSteps(30);

      const res = await pickUp(body.registrationId);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        message: expect.stringContaining("3 levels"),
        pokemon: {
          name: "Blobby",
          species: "blobadoo",
          level: 8,
          moves: ["consume", "engulf"],
        },
        egg: null,
      });
      expect((await listPokemon()).body).toEqual([]);
    });

    it.each(["0", "abc", "1abc", "9".repeat(400)])(
      "Should return 400 for the registration ID %s.",
      async registrationId => {
        const res = await pickUp(registrationId);
        expectError(res, 400, "VALIDATION_ERROR");
      },
    );

    it("Should include the species of an egg.", async () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const { body } = await registerPokemon({ isFemale: true });
      await registerPokemon({ speciesId: 2 });
      await addSteps(255);

      const res = await pickUp(body.registrationId);
      expect(res.status).toBe(200);
      expect(res.body.egg).toEqual({ species: "blobadoo" });
    });

    it("Should leave another trainer's Pokemon alone.", async () => {
      await signUp(otherUsername);
      const { body } = await registerPokemon({}, otherUsername);

      const res = await pickUp(body.registrationId);
      expectError(res, 404, "REGISTRATION_NOT_FOUND");
      expect((await listPokemon(otherUsername)).body).toHaveLength(1);
    });
  });
});
