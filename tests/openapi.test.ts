import SwaggerParser from "@apidevtools/swagger-parser";
import type { OpenAPIV3_1 } from "openapi-types";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import packageJson from "../package.json" with { type: "json" };
import { createApiRouters } from "../src/app";
import openApiDocument from "../src/openapi/document";
import { errorResponse } from "../src/openapi/errors";
import operations from "../src/openapi/operations";
import {
  credentialsBody,
  pokemonRegistrationBody,
} from "../src/routers/schemas";
import { createTestApp } from "./helpers/testApp";

const copyDocument = () =>
  JSON.parse(JSON.stringify(openApiDocument)) as OpenAPIV3_1.Document;

const describeOperation = (method: string, path: string) =>
  `${method.toUpperCase()} ${path}`;

const operationNames = operations.map(op =>
  describeOperation(op.method, op.path),
);

describe("OpenAPI", () => {
  let testApp: Awaited<ReturnType<typeof createTestApp>>;

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    await testApp.dataSource.destroy();
  });

  it("Should be a valid OpenAPI document.", async () => {
    await expect(SwaggerParser.validate(copyDocument())).resolves.toBeDefined();
  });

  it("Should use the package's version.", () => {
    expect(openApiDocument.info.version).toBe(packageJson.version);
  });

  it("Should document exactly the routes that exist.", () => {
    const routes = Object.entries(createApiRouters(testApp.container)).flatMap(
      ([prefix, router]) =>
        router.stack.flatMap(({ route }) => {
          if (!route) {
            return [];
          }
          const methods = new Set(route.stack.map(layer => layer.method));
          const fullPath = (prefix + route.path).replace(/:(\w+)/g, "{$1}");
          return [...methods].map(method =>
            describeOperation(method, fullPath),
          );
        }),
    );

    expect(routes).not.toHaveLength(0);
    expect([...operationNames].sort()).toEqual(routes.sort());

    const documented = Object.entries(openApiDocument.paths ?? {}).flatMap(
      ([path, item]) =>
        Object.keys(item).map(method => describeOperation(method, path)),
    );
    expect(documented.sort()).toEqual(routes.sort());
  });

  it.each(operations)(
    "Should document whether $method $path requires authentication.",
    async ({ method, path, security }) => {
      const url = path.replace(/\{\w+\}/g, "1");
      const res = await request(testApp.app)[method as "get"](url);
      expect(res.status === 401).toBe(security !== undefined);
    },
  );

  it.each(operations)(
    "Should give $method $path a unique ID, a summary, and a known tag.",
    ({ operationId, summary, tags }) => {
      const sameId = operations.filter(op => op.operationId === operationId);
      expect(sameId).toHaveLength(1);
      expect(summary).toBeTruthy();
      const knownTags = openApiDocument.tags?.map(tag => tag.name);
      expect(knownTags).toEqual(expect.arrayContaining(tags ?? [""]));
    },
  );

  it("Should only use error examples that match the error format.", () => {
    const json = JSON.stringify(openApiDocument.paths);
    const examples = [...json.matchAll(/"value":(\{"error":\{[^}]*\}\})/g)];
    expect(examples).not.toHaveLength(0);
    examples.forEach(([, example]) => {
      expect(errorResponse.safeParse(JSON.parse(example)).success).toBe(true);
    });
  });

  it.each([
    ["Credentials", credentialsBody],
    ["PokemonRegistration", pokemonRegistrationBody],
  ])("Should give %s valid examples.", (name, schema) => {
    const component = copyDocument().components?.schemas?.[name];
    const example = Object.fromEntries(
      Object.entries(component?.properties ?? {}).map(([key, property]) => [
        key,
        (property as OpenAPIV3_1.SchemaObject).example,
      ]),
    );
    expect(schema.safeParse(example)).toMatchObject({ success: true });
  });

  it.each([
    [
      "/api/trainer/pokemon/{registrationId}",
      "get",
      1,
      Number.MAX_SAFE_INTEGER,
    ],
    ["/api/trainer/steps/{stepCount}", "post", 0, 1_000_000],
  ] as const)(
    "Should document the parameter of %s as an integer.",
    (path, method, minimum, maximum) => {
      const parameters = copyDocument().paths?.[path]?.[method]?.parameters;
      const [{ schema }] = parameters as OpenAPIV3_1.ParameterObject[];
      expect(schema).toMatchObject({ type: "integer", minimum, maximum });
      expect(schema).not.toHaveProperty("pattern");
    },
  );

  it.each(["pikachu", "Pikachu", "MR-MIME", "porygon2", "25"])(
    "Should document that %s is an acceptable species.",
    species => {
      const parameters =
        copyDocument().paths?.["/api/pokemon/{idOrName}"]?.get?.parameters;
      const [{ schema }] = parameters as OpenAPIV3_1.ParameterObject[];
      const options = (schema as OpenAPIV3_1.SchemaObject).anyOf ?? [];
      const patterns = options.map(
        option => (option as OpenAPIV3_1.SchemaObject).pattern ?? "",
      );
      expect(patterns.some(p => new RegExp(p).test(species))).toBe(true);
    },
  );

  it("Should serve the document.", async () => {
    const res = await request(testApp.app).get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body).toEqual(copyDocument());
  });

  it.each(["/api/docs", "/api/docs/"])(
    "Should serve Swagger UI at %s.",
    async url => {
      const res = await request(testApp.app).get(url).redirects(1);
      expect(res.status).toBe(200);
      expect(res.type).toBe("text/html");
      expect(res.text).toContain("<title>Pokemon Daycare API</title>");
    },
  );

  it("Should keep Swagger UI from sending the browser's own credentials.", async () => {
    const res = await request(testApp.app).get("/api/docs/swagger-ui-init.js");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/req\.credentials = "omit"/);
    expect(res.text).toMatch(/"validatorUrl": null/);
  });
});
