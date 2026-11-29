import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import packageJson from "../../package.json" with { type: "json" };
import operations, { BASIC_AUTH } from "./operations";

const registry = new OpenAPIRegistry();
registry.registerComponent("securitySchemes", BASIC_AUTH, {
  type: "http",
  scheme: "basic",
  description: "The username and password you signed up with",
});
operations.forEach(operation => registry.registerPath(operation));

const openApiDocument = new OpenApiGeneratorV31(
  registry.definitions,
).generateDocument({
  openapi: "3.1.0",
  info: {
    title: "Pokemon Daycare API",
    version: packageJson.version,
    description:
      "Sign up as a trainer, leave your Pokemon at the daycare, log your steps, and pick them up again. They might even have an egg for you!",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Pokemon", description: "Look up Pokemon species" },
    { name: "Trainer", description: "Sign up" },
    { name: "Daycare", description: "Look after your Pokemon" },
  ],
});

export default openApiDocument;
