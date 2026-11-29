import { Router } from "express";
import type { Container } from "inversify";
import { pokemonServiceId } from "../contracts/iPokemonService";
import { parseSpeciesId } from "./params";

const pokemonRouterFactory = (container: Container) => {
  const router = Router();

  router.get("/:pokeId", async (req, res, next) => {
    const pokemonService = container.get(pokemonServiceId);

    try {
      const pokeId = parseSpeciesId(req.params.pokeId);
      const pokemon = await pokemonService.getPokemon(pokeId);
      return res.json({
        Id: pokemon.id,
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
    } catch (err) {
      return next(err);
    }
  });

  return router;
};

export default pokemonRouterFactory;
