import "reflect-metadata";
import type { RequestListener, Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import type { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createApp from "../src/app";
import createContainer from "../src/container";
import { createDataSource } from "../src/data/dataSource";
import { axiosClientId } from "../src/repositories/pokemonApiRepository";
import { blobadoo } from "./testData/testPokemonApiData";

describe("PokeAPI outages", () => {
  let dataSource: DataSource;
  let server: Server;

  const lookUpWith = async (listener: RequestListener, isListening = true) => {
    const container = createContainer(dataSource);
    server = createServer(listener);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    if (!isListening) {
      await new Promise(resolve => server.close(resolve));
    }

    const client = container.get(axiosClientId);
    client.defaults.baseURL = `http://127.0.0.1:${port}`;
    client.defaults.timeout = 200;
    return request(createApp(container)).get("/api/pokemon/1");
  };

  beforeEach(async () => {
    dataSource = await createDataSource(":memory:").initialize();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    server.closeAllConnections();
    server.close();
    await dataSource.destroy();
  });

  it("Should set a timeout on the PokeAPI client.", () => {
    server = createServer();
    const client = createContainer(dataSource).get(axiosClientId);
    expect(client.defaults.timeout).toBe(10_000);
  });

  it.each([400, 403, 429, 500, 502, 503, 504])(
    "Should return 502 when the PokeAPI returns %d.",
    async status => {
      const res = await lookUpWith((_, upstream) => {
        upstream.writeHead(status).end("secret details");
      });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe("POKEAPI_ERROR");
      expect(res.text).not.toContain("secret details");
      expect(console.error).toHaveBeenCalledOnce();
    },
  );

  it("Should return 502 when the PokeAPI can't be reached.", async () => {
    const res = await lookUpWith(() => {}, false);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("POKEAPI_ERROR");
  });

  it("Should return 502 when the connection drops.", async () => {
    const res = await lookUpWith(upstream => upstream.socket.destroy());
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("POKEAPI_ERROR");
  });

  it("Should return 502 when the response isn't JSON.", async () => {
    const res = await lookUpWith((_, upstream) => {
      upstream.writeHead(200).end("<h1>Down for maintenance</h1>");
    });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("POKEAPI_ERROR");
  });

  it("Should return 502 when only part of the data is missing.", async () => {
    const res = await lookUpWith((req, upstream) => {
      if (req.url?.includes("species")) {
        upstream.writeHead(200).end(JSON.stringify(blobadoo));
      } else {
        upstream.writeHead(404).end("Not Found");
      }
    });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("POKEAPI_ERROR");
  });

  it("Should return 504 when the PokeAPI takes too long.", async () => {
    const res = await lookUpWith(() => {});
    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe("POKEAPI_TIMEOUT");
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("Should still return 404 for an unknown species.", async () => {
    const res = await lookUpWith((_, upstream) => {
      upstream.writeHead(404).end("Not Found");
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("POKEMON_NOT_FOUND");
    expect(console.error).not.toHaveBeenCalled();
  });
});
