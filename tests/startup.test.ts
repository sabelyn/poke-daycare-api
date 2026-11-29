import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { AddressInfo, Server } from "node:net";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const tsx = createRequire(import.meta.url).resolve("tsx/cli");

const start = (cwd: string, port: number, databasePath?: string) =>
  new Promise<number | null>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        tsx,
        "--tsconfig",
        path.join(root, "tsconfig.json"),
        path.join(root, "src/index.ts"),
      ],
      {
        cwd,
        env: {
          ...process.env,
          PORT: String(port),
          DATABASE_PATH: databasePath,
        },
        stdio: "ignore",
      },
    );
    child.on("error", reject);
    child.on("exit", resolve);
  });

describe("Startup", () => {
  let cwd: string;

  beforeEach(async () => {
    cwd = await mkdtemp(path.join(tmpdir(), "poke-daycare-"));
  });

  afterEach(async () => {
    await rm(cwd, { recursive: true, force: true, maxRetries: 5 });
  });

  it("Should exit with an error when the database can't be opened.", async () => {
    await mkdir(path.join(cwd, "database.sqlite"));
    await expect(start(cwd, 0)).resolves.toBe(1);
  }, 20000);

  describe("when the port is taken", () => {
    let server: Server;
    let port: number;

    beforeEach(async () => {
      server = createServer();
      await new Promise<void>(resolve => server.listen(0, resolve));
      port = (server.address() as AddressInfo).port;
    });

    afterEach(() => {
      server.close();
    });

    it("Should exit with an error.", async () => {
      await expect(start(cwd, port)).resolves.toBe(1);
    }, 20000);

    it.each([
      ["", "database.sqlite"],
      ["custom.sqlite", "custom.sqlite"],
      [undefined, "database.sqlite"],
    ])(
      "Should have opened the right database (DATABASE_PATH=%s).",
      async (databasePath, expected) => {
        await start(cwd, port, databasePath);
        await expect(readdir(cwd)).resolves.toEqual([expected]);
      },
      20000,
    );

    it.each([
      [undefined, "from-file.sqlite"],
      ["from-shell.sqlite", "from-shell.sqlite"],
    ])(
      "Should read .env without overriding the environment (DATABASE_PATH=%s).",
      async (databasePath, expected) => {
        await writeFile(
          path.join(cwd, ".env"),
          "DATABASE_PATH=from-file.sqlite",
        );
        await start(cwd, port, databasePath);
        await expect(readdir(cwd)).resolves.toEqual([".env", expected]);
      },
      20000,
    );
  });
});
