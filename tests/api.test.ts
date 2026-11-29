import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pokemonServiceId, trainerServiceId } from "../src/contracts";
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
      expect(res.status).toBe(400);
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
      expect(res.text).toContain(". Only Pokemon 1 through 251 are allowed.");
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
      expect(res.text).not.toContain("..");
    });

    it("Should welcome a new trainer.", async () => {
      const res = await signUp();
      expect(res.text).toBe(
        "Thanks for signing up with the Pokemon Daycare, test_trainer!",
      );
    });

    it("Should reject a username that is already taken.", async () => {
      await signUp();
      const res = await signUp();
      expect(res.status).toBe(403);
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
      expect(results.filter(res => res.status === 403)).toHaveLength(2);

      const trainerService = testApp.container.get(trainerServiceId);
      await expect(
        trainerService.authenticateTrainer(username, created[0]),
      ).resolves.toBe(true);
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
        expect(res.status).toBe(400);
        expect(getPokemon).not.toHaveBeenCalled();
      },
    );

    it.each([
      { level: 5.5 },
      { level: 0 },
      { level: 101 },
      { moves: [] },
      { moves: ["consume", "consume"] },
      { moves: ["splash"] },
      { nickname: "" },
      { nickname: "   " },
    ])("Should return 400 for %j.", async body => {
      const res = await registerPokemon(body);
      expect(res.status).toBe(400);
      expect((await listPokemon()).body).toEqual([]);
    });

    it("Should allow another Pokemon after one is picked up.", async () => {
      const { body } = await registerPokemon();
      await registerPokemon();
      await pickUp(body.registrationId);
      expect((await registerPokemon()).status).toBe(201);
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

    it.each(["0", "-1", "1abc", "1.5", "abc", "9".repeat(400)])(
      "Should return 400 for the registration ID %s.",
      async registrationId => {
        const res = await getDetails(registrationId);
        expect(res.status).toBe(400);
      },
    );

    it("Should return 404 for another trainer's Pokemon.", async () => {
      await signUp(otherUsername);
      const { body } = await registerPokemon({}, otherUsername);
      const res = await getDetails(body.registrationId);
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/trainer/steps/:stepCount", () => {
    it.each(["-1", "abc", "1.5", "1000001", "9".repeat(400)])(
      "Should return 400 for the step count %s.",
      async steps => {
        await signUp();
        const { body } = await registerPokemon();
        const res = await addSteps(steps);
        expect(res.status).toBe(400);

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
        egg: null,
      });
      expect((await listPokemon()).body).toEqual([]);
    });

    it.each(["0", "abc", "1abc", "9".repeat(400)])(
      "Should return 400 for the registration ID %s.",
      async registrationId => {
        const res = await pickUp(registrationId);
        expect(res.status).toBe(400);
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
      expect(res.status).toBe(404);
      expect((await listPokemon(otherUsername)).body).toHaveLength(1);
    });
  });
});
