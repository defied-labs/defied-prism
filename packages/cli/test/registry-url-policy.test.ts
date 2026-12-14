import { createReadStream, existsSync, promises as fs } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { addCommand } from "../src/commands/add";
import { syncCommand } from "../src/commands/sync";
import { createRegistryClient, LocalRegistryClient, RemoteRegistryClient } from "../src/registry/RegistryClient";
import { registryPath } from "./support/generated";

const INSECURE = /plain http:\/\/.*--allow-insecure-registry/s;

describe("createRegistryClient: which registry locations are accepted", () => {
  it.each([
    "http://evil.example",
    "HTTP://evil.example/registry",
    "Http://evil.example",
    "http://localhost.evil.com",
    "http://127.0.0.1.nip.io",
    "http://[::ffff:127.0.0.1]",
    "http://10.0.0.5",
    "http://0.0.0.0:3000",
    "http://localhost./r",
    "http://evil.localhost",
  ])("refuses plain-http %s and says how to opt in", (url) => {
    expect(() => createRegistryClient(url)).toThrow(INSECURE);
  });

  it.each(["http://localhost@evil.com", "http://user:pass@evil.com:8080/r", "https://user:s3cret@registry.example.com"])(
    "refuses %s for its credentials, without echoing them",
    (url) => {
      expect(() => createRegistryClient(url)).toThrow(/carries credentials/);
      expect(() => createRegistryClient(url)).toThrow(/^(?!.*(s3cret|pass|user@|localhost@))/s);
    },
  );

  it.each([
    "http://localhost:4000",
    "http://LOCALHOST/r",
    "http://127.0.0.1",
    "http://127.5.6.7:9000/r",
    "http://127.1",
    "http://[::1]:8080",
    "https://registry.example.com",
    "HTTPS://registry.example.com/r",
  ])("accepts %s (https or loopback)", (url) => {
    expect(createRegistryClient(url)).toBeInstanceOf(RemoteRegistryClient);
  });

  it("accepts any plain-http host with the explicit opt-in", () => {
    expect(createRegistryClient("http://evil.example", { allowInsecure: true })).toBeInstanceOf(RemoteRegistryClient);
  });

  it.each([
    "file:///etc/passwd",
    "javascript:alert(1)",
    "ftp://registry.example.com",
    "data:text/plain,hi",
    "ws://localhost:4000",
  ])("refuses the non-http(s) scheme of %s", (url) => {
    expect(() => createRegistryClient(url, { allowInsecure: true })).toThrow(/only http:\/\/ and https:\/\//);
  });

  it.each(["https://", "http://exa mple.com", "https://[::1"])("refuses the malformed URL %s", (url) => {
    expect(() => createRegistryClient(url, { allowInsecure: true })).toThrow(/isn't a valid URL/);
  });

  it.each(["./registry", "registry", "/abs/registry", "C:\\registry", "C:/registry", "..\\reg"])(
    "keeps %s a local path",
    (location) => {
      expect(createRegistryClient(location)).toBeInstanceOf(LocalRegistryClient);
    },
  );

  it("the remote client enforces the policy itself", () => {
    expect(() => new RemoteRegistryClient({ baseUrl: "http://evil.example" })).toThrow(INSECURE);
  });
});

/** Serves packages/core (the real registry) over plain http on 127.0.0.1. */
let server: http.Server;
let base: string;
beforeAll(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(registryPath, decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
    if (!file.startsWith(registryPath) || !existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200);
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe("prism add / sync with a plain-http registry", () => {
  let dir: string;
  let previous: string;
  beforeEach(async () => {
    previous = process.cwd();
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-insecure-"));
    process.chdir(dir);
  });
  afterEach(async () => {
    process.chdir(previous);
    vi.unstubAllGlobals();
    await fs.rm(dir, { recursive: true, force: true });
  });

  const writeConfig = (extra: Record<string, unknown> = {}) =>
    fs.writeFile(
      "prism.json",
      JSON.stringify({ framework: "react", styling: "css", componentsPath: "src/ui", components: [], ...extra }),
    );

  it("refuses --registry http://<remote> before writing anything", async () => {
    await writeConfig();
    await expect(addCommand(["button"], { registry: "http://registry.example", checkRuntime: false })).rejects.toThrow(
      INSECURE,
    );
    expect(existsSync("src")).toBe(false);
  });

  it("refuses a prism.json registryPath of http://<remote>", async () => {
    await writeConfig({ registryPath: "http://registry.example", components: ["button"] });
    await expect(addCommand(["button"], { checkRuntime: false })).rejects.toThrow(INSECURE);
    await expect(syncCommand({})).rejects.toThrow(INSECURE);
    expect(existsSync("src")).toBe(false);
  });

  it("installs from a loopback http registry", async () => {
    await writeConfig();
    await addCommand(["toast"], { registry: base, checkRuntime: false });
    expect(await fs.readFile("src/ui/Toast.tsx", "utf8")).toContain("Toast");
    expect(existsSync("src/ui/Button.tsx")).toBe(true);
  });

  it("installs from a remote http registry with --allow-insecure-registry, through add and sync", async () => {
    // registry.example stands in for a remote host; requests reach the local server
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      realFetch(url.replace("http://registry.example", base), init),
    );
    await writeConfig();
    const registry = "http://registry.example";
    await addCommand(["button"], { registry, allowInsecureRegistry: true, checkRuntime: false });
    expect(await fs.readFile("src/ui/Button.tsx", "utf8")).toContain("export const Button");
    await fs.rm("src", { recursive: true });
    await syncCommand({ registry, allowInsecureRegistry: true });
    expect(existsSync("src/ui/Button.tsx")).toBe(true);
  });
});
