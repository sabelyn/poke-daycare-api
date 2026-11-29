import type { Express } from "express";
import express from "express";
import type { Container } from "inversify";
import errorMiddleware from "./middleware/errorMiddleware";
import notFoundMiddleware from "./middleware/notFoundMiddleware";
import docsRouterFactory from "./routers/docsRouter";
import pokemonRouterFactory from "./routers/pokemonRouter";
import trainerRouterFactory from "./routers/trainerRouter";

export const createApiRouters = (container: Container) => ({
  "/api/pokemon": pokemonRouterFactory(container),
  "/api/trainer": trainerRouterFactory(container),
});

const createApp = (container: Container): Express => {
  const app = express();
  app.use(express.json());

  for (const [path, router] of Object.entries(createApiRouters(container))) {
    app.use(path, router);
  }
  app.use("/api", docsRouterFactory());

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

export default createApp;
