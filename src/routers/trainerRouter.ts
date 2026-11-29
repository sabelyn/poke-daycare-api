import type { Response } from "express";
import { Router } from "express";
import type { Container } from "inversify";
import { pokemonServiceId, trainerServiceId } from "../contracts";
import { RegistrationNotFoundError } from "../errors";
import authMiddlewareFactory, {
  getUsername,
} from "../middleware/authenticationMiddleware";
import type { z } from "../openapi/zod";
import type {
  messageResponse,
  pickupResponse,
  pokemonDetailsResponse,
  registeredPokemonResponse,
  registrationResponse,
} from "./responses";
import {
  credentialsBody,
  pokemonRegistrationBody,
  registrationParams,
  stepsParams,
  validate,
} from "./schemas";

const trainerRouterFactory = (container: Container) => {
  const router = Router();
  const pokemonService = container.get(pokemonServiceId);
  const trainerService = container.get(trainerServiceId);
  const requireTrainer = authMiddlewareFactory(container);

  router.post(
    "/register",
    async (req, res: Response<z.infer<typeof messageResponse>>) => {
      const { username, password } = validate(credentialsBody, req.body);
      await trainerService.registerNewTrainer(username, password);

      res
        .status(201)
        .json({
          message: `Thanks for signing up with the Pokemon Daycare, ${username}!`,
        });
    },
  );

  router.post(
    "/pokemon",
    requireTrainer,
    async (req, res: Response<z.infer<typeof registrationResponse>>) => {
      const { speciesId, level, moves, nickname, isFemale } = validate(
        pokemonRegistrationBody,
        req.body,
      );
      const pokemon = await pokemonService.registerNewPokemon(
        getUsername(req),
        speciesId,
        level,
        moves,
        nickname,
        isFemale,
      );

      res
        .status(201)
        .json({
          registrationId: pokemon.registrationId,
          message: `Great! We'll take good care of ${pokemon.name}!`,
        });
    },
  );

  router.get(
    "/pokemon",
    requireTrainer,
    async (req, res: Response<z.infer<typeof registeredPokemonResponse>>) => {
      const pokemon = await pokemonService.getTrainersPokemon(getUsername(req));

      res.json(
        pokemon.map(p => ({ registrationId: p.registrationId, name: p.name })),
      );
    },
  );

  router.get(
    "/pokemon/:registrationId",
    requireTrainer,
    async (req, res: Response<z.infer<typeof pokemonDetailsResponse>>) => {
      const { registrationId } = validate(registrationParams, req.params);
      const pokemon = await pokemonService.getTrainersPokemonById(
        getUsername(req),
        registrationId,
      );
      if (!pokemon) {
        throw new RegistrationNotFoundError(registrationId);
      }

      const currentLevel = await pokemonService.getLevelForExp(
        pokemon.species.id,
        pokemon.experience,
      );
      res.json({
        registrationId,
        name: pokemon.name,
        currentLevel,
        levelsGained: currentLevel - pokemon.levelAtRegistration,
      });
    },
  );

  router.delete(
    "/pokemon/:registrationId",
    requireTrainer,
    async (req, res: Response<z.infer<typeof pickupResponse>>) => {
      const { registrationId } = validate(registrationParams, req.params);
      const { pokemon, egg, message } = await pokemonService.pickUpPokemon(
        getUsername(req),
        registrationId,
      );

      res.json({
        message,
        pokemon: {
          name: pokemon.name,
          species: pokemon.species.name,
          level: pokemon.level,
          moves: pokemon.moves,
        },
        egg: egg && { species: egg.name },
      });
    },
  );

  router.post(
    "/steps/:stepCount",
    requireTrainer,
    async (req, res: Response<z.infer<typeof messageResponse>>) => {
      const { stepCount } = validate(stepsParams, req.params);
      await trainerService.addStepsToTrainer(getUsername(req), stepCount);

      res.json({ message: "Great job! Your Pokemon are growing!" });
    },
  );

  return router;
};

export default trainerRouterFactory;
