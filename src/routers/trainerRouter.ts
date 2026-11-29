import { Router } from "express";
import type { Container } from "inversify";
import type { AuthenticatedRequest } from "../auth";
import { pokemonServiceId, trainerServiceId } from "../contracts";
import StatusCodeError from "../errors/statusCodeError";
import authorizationMiddleware from "../middleware/authorizationMiddleware";
import { isCredentials, validateCredentials } from "./dtos/credentials";
import { isPokemonRegistration } from "./dtos/pokemonRegistration";
import { parseRegistrationId, parseSpeciesId, parseStepCount } from "./params";

const trainerRouterFactory = (container: Container) => {
  const router = Router();

  router.post("/register", async (req, res, next) => {
    const creds = req.body;
    if (!isCredentials(creds)) {
      return next(
        new StatusCodeError(
          "Username and password are required to register.",
          400,
        ),
      );
    }

    const validationError = validateCredentials(creds);
    if (validationError) {
      return next(
        new StatusCodeError(`Invalid credentials: ${validationError}`, 400),
      );
    }

    const service = container.get(trainerServiceId);
    try {
      await service.registerNewTrainer(creds.username, creds.password);
      res.status(201);
      return res.send(
        `Thanks for signing up with the Pokemon Daycare, ${creds.username}!`,
      );
    } catch (err) {
      return next(err);
    }
  });

  // Require authenticated requests for remaining routes
  router.use(authorizationMiddleware);

  router.post("/pokemon/register", async (req, res, next) => {
    const regData = req.body;
    if (!isPokemonRegistration(regData)) {
      return next(
        new StatusCodeError("Invalid Pokemon registration data.", 400),
      );
    }

    const { username } = req as AuthenticatedRequest;
    const pokemonService = container.get(pokemonServiceId);

    try {
      const newPokemon = await pokemonService.registerNewPokemon(
        username,
        parseSpeciesId(regData.speciesId),
        regData.level,
        regData.moves,
        regData.nickname,
        regData.isFemale,
      );
      res.status(201);
      res.json({
        registrationId: newPokemon.registrationId,
        message: `Great! We'll take good care of ${newPokemon.name}!`,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/pokemon/:registrationId", async (req, res, next) => {
    const { username } = req as unknown as AuthenticatedRequest; // Ewww...
    const pokemonService = container.get(pokemonServiceId);

    try {
      const registrationId = parseRegistrationId(req.params.registrationId);
      const pokemon = await pokemonService.getTrainersPokemonById(
        username,
        registrationId,
      );
      if (!pokemon) {
        return next(
          new StatusCodeError(
            "Sorry, we don't have a pokemon registered under that ID for you.",
            404,
          ),
        );
      }

      const currentLevel = await pokemonService.getLevelForExp(
        pokemon.species.id,
        pokemon.experience,
      );
      return res.json({
        registrationId,
        name: pokemon.name,
        currentLevel,
        levelsGained: currentLevel - pokemon.levelAtRegistration,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get("/pokemon", async (req, res, next) => {
    const { username } = req as AuthenticatedRequest;
    const pokemonService = container.get(pokemonServiceId);
    try {
      const pokemon = await pokemonService.getTrainersPokemon(username);
      return res.json(
        pokemon.map(p => ({ registrationId: p.registrationId, name: p.name })),
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post("/steps/:count", async (req, res, next) => {
    const { username } = req as unknown as AuthenticatedRequest;
    const trainerService = container.get(trainerServiceId);
    try {
      const steps = parseStepCount(req.params.count);
      await trainerService.addStepsToTrainer(username, steps);
      res.send("Great job! Your Pokemon are growing!");
    } catch (err) {
      return next(err);
    }
  });

  router.delete("/pokemon/pickup/:registrationId", async (req, res, next) => {
    const { username } = req as unknown as AuthenticatedRequest;
    const pokemonService = container.get(pokemonServiceId);
    try {
      const { pokemon, egg, message } = await pokemonService.pickUpPokemon(
        username,
        parseRegistrationId(req.params.registrationId),
      );
      return res.json({
        message,
        pokemon: {
          name: pokemon.name,
          species: pokemon.species.name,
          level: pokemon.level,
          moves: pokemon.moves,
        },
        egg: egg && { species: egg.name },
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};

export default trainerRouterFactory;
