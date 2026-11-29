import type { Express } from "express";
import express from "express";
import type { Container } from "inversify";
import authMiddleware from "./middleware/authenticationMiddleware";
import errorMiddleware from "./middleware/errorMiddleware";
import pokemonRouterFactory from "./routers/pokemonRouter";
import trainerRouterFactory from "./routers/trainerRouter";

const createApp = (container: Container): Express => {
  const app = express();
  app.use(express.json());
  app.use(authMiddleware(container));

  app.use("/api/pokemon", pokemonRouterFactory(container));
  app.use("/api/trainer", trainerRouterFactory(container));

  app.use(errorMiddleware);

  return app;
};

export default createApp;
