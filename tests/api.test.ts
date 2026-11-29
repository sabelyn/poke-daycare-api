import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pokemonServiceId } from "../src/contracts";
import { createTestApp } from "./helpers/testApp";

const username = "test_trainer";
const otherUsername = "other_trainer";
const password = "Password_1";

describe("API", () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;

  const signUp = (name = username) =>
    request(testApp.app)
      .post("/api/trainer/register")
      .send({ username: name, password });

  const registerPokemon = (body: object = {}, name = username) =>
    request(testApp.app)
      .post("/api/trainer/pokemon/register")
      .auth(name, password)
      .send({ speciesId: 1, level: 5, moves: ["consume"], ...body });

  const listPokemon = (name = username) =>
    request(testApp.app).get("/api/trainer/pokemon").auth(name, password);

  const getDetails = (registrationId: number) =>
    request(testApp.app)
      .get(`/api/trainer/pokemon/${registrationId}`)
      .auth(username, password);

  const addSteps = (steps: number) =>
    request(testApp.app)
      .post(`/api/trainer/steps/${steps}`)
      .auth(username, password);

  const pickUp = (registrationId: number) =>
    request(testApp.app)
      .delete(`/api/trainer/pokemon/pickup/${registrationId}`)
      .auth(username, password);

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testApp.dataSource.destroy();
  });

  describe("GET /api/pokemon/:idOrName", () => {
    it.each(["1", "blobadoo"])(
      "Should return the species for %s without authentication.",
      async idOrName => {
        const res = await request(testApp.app).get(`/api/pokemon/${idOrName}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({
          Id: 1,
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
      expect(res.status).toBe(404);
      expect(res.text).toContain("could not be found");
    });

    it.each([0, 252])("Should return 400 for ID %d.", async id => {
      const res = await request(testApp.app).get(`/api/pokemon/${id}`);
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/trainer/register", () => {
    it("Should register a trainer who can then authenticate.", async () => {
      const res = await signUp();
      expect(res.status).toBe(201);
      expect(res.text).toContain(username);
      expect((await listPokemon()).status).toBe(200);
    });

    it.each([
      {},
      { username },
      { username: "short", password },
      { username, password: "short" },
    ])("Should return 400 for credentials %j.", async credentials => {
      const res = await request(testApp.app)
        .post("/api/trainer/register")
        .send(credentials);
      expect(res.status).toBe(400);
    });
  });

  describe("Authentication", () => {
    const routes = [
      ["post", "/api/trainer/pokemon/register"],
      ["get", "/api/trainer/pokemon"],
      ["get", "/api/trainer/pokemon/1"],
      ["post", "/api/trainer/steps/10"],
      ["delete", "/api/trainer/pokemon/pickup/1"],
    ] as const;

    it.each(routes)(
      "Should reject %s %s without credentials.",
      async (method, path) => {
        const res = await request(testApp.app)[method](path);
        expect(res.status).toBe(401);
      },
    );

    it.each(routes)(
      "Should reject %s %s with the wrong password.",
      async (method, path) => {
        await signUp();
        const client = request(testApp.app);
        const res = await client[method](path).auth(username, "wrong_password");
        expect(res.status).toBe(401);
      },
    );
  });

  describe("POST /api/trainer/pokemon/register", () => {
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
      expect(res.status).toBe(400);
    });

    it("Should return 400 for a third Pokemon.", async () => {
      await registerPokemon();
      await registerPokemon();
      const res = await registerPokemon();
      expect(res.status).toBe(400);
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
      expect(res.status).toBe(500);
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

    it("Should return 404 for another trainer's Pokemon.", async () => {
      await signUp(otherUsername);
      const { body } = await registerPokemon({}, otherUsername);
      const res = await getDetails(body.registrationId);
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/trainer/steps/:stepCount", () => {
    it("Should level up only the trainer's own Pokemon.", async () => {
      await signUp();
      await signUp(otherUsername);
      const { body } = await registerPokemon();
      await registerPokemon({}, otherUsername);

      const res = await addSteps(30);
      expect(res.status).toBe(200);

      const details = await getDetails(body.registrationId);
      expect(details.body).toMatchObject({ currentLevel: 8, levelsGained: 3 });

      const [other] = await testApp.container
        .get(pokemonServiceId)
        .getTrainersPokemon(otherUsername);
      expect(other.experience).toBe(40);
    });
  });

  describe("DELETE /api/trainer/pokemon/pickup/:registrationId", () => {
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
      });
      expect((await listPokemon()).body).toEqual([]);
    });

    it("Should leave another trainer's Pokemon alone.", async () => {
      await signUp(otherUsername);
      const { body } = await registerPokemon({}, otherUsername);

      const res = await pickUp(body.registrationId);
      expect(res.status).toBe(404);
      expect((await listPokemon(otherUsername)).body).toHaveLength(1);
    });
  });
});
