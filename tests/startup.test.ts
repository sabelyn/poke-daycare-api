import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const tsx = createRequire(import.meta.url).resolve("tsx/cli");

const start = (cwd: string, port: number) =>
  new Promise<number | null>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        tsx,
        "--tsconfig",
        path.join(root, "tsconfig.json"),
        path.join(root, "src/index.ts"),
      ],
      { cwd, env: { ...process.env, PORT: String(port) }, stdio: "ignore" },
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

  it("Should exit with an error when the port is taken.", async () => {
    const server = createServer();
    await new Promise<void>(resolve => server.listen(0, resolve));
    try {
      const { port } = server.address() as AddressInfo;
      await expect(start(cwd, port)).resolves.toBe(1);
    } finally {
      server.close();
    }
  }, 20000);
});
