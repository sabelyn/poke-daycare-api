import type { Response } from "express";
import { Router } from "express";
import type { Container } from "inversify";
import { pokemonServiceId } from "../contracts";
import type { z } from "../openapi/zod";
import type { speciesResponse } from "./responses";
import { speciesParams, validate } from "./schemas";

const pokemonRouterFactory = (container: Container) => {
  const router = Router();
  const pokemonService = container.get(pokemonServiceId);

  router.get(
    "/:idOrName",
    async (req, res: Response<z.infer<typeof speciesResponse>>) => {
      const { idOrName } = validate(speciesParams, req.params);
      const pokemon = await pokemonService.getPokemon(idOrName);

      res.json({
        id: pokemon.id,
        name: pokemon.name,
        canBeFemale: pokemon.canBeFemale,
        canBeMale: pokemon.canBeMale,
        isGenderless: pokemon.isGenderless,
        canBreed: pokemon.canBreed,
        eggGroups: pokemon.eggGroups,
        possibleMoves: pokemon.possibleMoves.map(m => ({
          name: m.name,
          learnedAtLevel: m.levelLearned > 0 ? m.levelLearned : null,
        })),
      });
    },
  );

  return router;
};

export default pokemonRouterFactory;
