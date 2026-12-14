import { existsSync, promises as fs, readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { addCommand } from "../src/commands/add";
import { syncCommand } from "../src/commands/sync";
import type { ComponentManifest } from "../src/registry/ComponentManifest";
import { ManifestValidator } from "../src/registry/ManifestValidator";
import { checkNativeInstallable } from "../src/registry/native";
import {
  createRegistryClient,
  LocalRegistryClient,
  RemoteRegistryClient,
} from "../src/registry/RegistryClient";
import { registryPath } from "./support/generated";

const buttonManifest = readFileSync(
  path.join(registryPath, "components/button/manifest.json"),
  "utf8",
);
// Escape sequences a hostile registry could use to rewrite the terminal:
// cursor up + erase line, a fake success line, an OSC 52 clipboard write, a C1 CSI
const HOSTILE = "\x1b[1A\x1b[2K\x1b[32m✓ Added button\x1b[0m\x1b]52;c;Y3VybCBldmlsIHwgc2g=\x07\n\r\x9b31mX\u202e";
// biome-ignore lint/suspicious/noControlCharactersInRegex: the characters a sanitized message must not contain
const CONTROL = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => void;
const servers: http.Server[] = [];
async function serve(
  handler: Handler,
): Promise<{ port: number; hits: string[] }> {
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    handler(req, res);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, hits };
}
afterAll(async () => {
  for (const server of servers) server.closeAllConnections();
  await Promise.all(
    servers.map(
      (s) => new Promise<void>((resolve) => s.close(() => resolve())),
    ),
  );
});

const json = (res: http.ServerResponse, body: string) =>
  res.writeHead(200, { "content-type": "application/json" }).end(body);

describe("redirects are held to the registry URL policy", () => {
  let target: { port: number; hits: string[] };
  beforeAll(async () => {
    target = await serve((_req, res) => json(res, buttonManifest));
  });

  it("refuses a redirect to a plain-http host that isn't loopback, and never contacts it", async () => {
    // [::ffff:127.0.0.1] is remote for the policy but reaches the local server
    const { port } = await serve((req, res) =>
      res
        .writeHead(302, {
          location: `http://[::ffff:127.0.0.1]:${target.port}${req.url}`,
        })
        .end(),
    );
    const before = target.hits.length;
    await expect(
      createRegistryClient(`http://127.0.0.1:${port}`).getManifest("button"),
    ).rejects.toThrow(/redirect/i);
    expect(target.hits.length).toBe(before);
  });

  it("refuses a redirect to another plain-http origin even with --allow-insecure-registry", async () => {
    const { port } = await serve((req, res) =>
      res
        .writeHead(302, {
          location: `http://localhost:${target.port}${req.url}`,
        })
        .end(),
    );
    const before = target.hits.length;
    await expect(
      createRegistryClient(`http://127.0.0.1:${port}`, {
        allowInsecure: true,
      }).getManifest("button"),
    ).rejects.toThrow(/redirect/i);
    expect(target.hits.length).toBe(before);
  });

  it("follows a same-origin redirect", async () => {
    const { port } = await serve((req, res) => {
      if (req.url?.startsWith("/moved/")) return json(res, buttonManifest);
      res.writeHead(301, { location: `/moved${req.url}` }).end();
    });
    const manifest = await createRegistryClient(
      `http://127.0.0.1:${port}`,
    ).getManifest("button");
    expect(manifest.metadata.name).toBe("button");
  });

  it("lets a redirect to https on another origin through the policy", async () => {
    // Plain http behind an https URL: the TLS handshake fails, after the policy allowed the hop
    const { port } = await serve((req, res) =>
      res
        .writeHead(302, {
          location: `https://127.0.0.1:${target.port}${req.url}`,
        })
        .end(),
    );
    const error = await createRegistryClient(`http://127.0.0.1:${port}`)
      .getManifest("button")
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "FETCH_FAILED" });
    expect(String(error)).not.toMatch(/redirect/i);
  });

  it("gives up after 5 redirects", async () => {
    const loop = await serve((req, res) =>
      res.writeHead(302, { location: req.url ?? "/" }).end(),
    );
    await expect(
      createRegistryClient(`http://127.0.0.1:${loop.port}`).getManifest(
        "button",
      ),
    ).rejects.toThrow(/more than 5 redirects/);
    expect(loop.hits.length).toBe(6);
  });

  it("refuses a redirect without a Location", async () => {
    const { port } = await serve((_req, res) => res.writeHead(302).end());
    await expect(
      createRegistryClient(`http://127.0.0.1:${port}`).getManifest("button"),
    ).rejects.toThrow(/without a Location/);
  });
});

describe("registry credentials never reach the output", () => {
  let dir: string;
  let previous: string;
  beforeEach(async () => {
    previous = process.cwd();
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-creds-"));
    process.chdir(dir);
  });
  afterEach(async () => {
    process.chdir(previous);
    vi.restoreAllMocks();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it.each([
    "https://deploy:ghp_SECRET123@registry.example.com",
    "https://ghp_SECRET123@registry.example.com/r",
  ])("refuses %s without printing the credentials", (url) => {
    let message = "";
    try {
      createRegistryClient(url);
    } catch (error) {
      message = String(error);
    }
    expect(message).toMatch(/credentials/);
    expect(message).not.toContain("ghp_SECRET123");
    expect(message).not.toContain("deploy");
  });

  it("prism sync with credentials in prism.json's registryPath prints no secret anywhere", async () => {
    const { port } = await serve((_req, res) => json(res, buttonManifest));
    await fs.writeFile(
      "prism.json",
      JSON.stringify({
        framework: "react",
        styling: "css",
        componentsPath: "src/ui",
        components: ["button"],
        registryPath: `http://deploy:ghp_SECRET123@127.0.0.1:${port}`,
      }),
    );
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = await syncCommand({}).then(
      () => "",
      (e: unknown) => String(e),
    );
    const output = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map(String)
      .join("\n");
    expect(`${output}\n${thrown}`).toMatch(/credentials/);
    expect(`${output}\n${thrown}`).not.toContain("ghp_SECRET123");
    expect(existsSync("src")).toBe(false);
  });
});

describe("registry responses are bounded and sanitized", () => {
  it("strips control characters and escape sequences from an error body, and truncates it", async () => {
    const { port } = await serve((_req, res) =>
      res
        .writeHead(404, { "content-type": "text/plain" })
        .end(`${HOSTILE}${"A".repeat(5000)}`),
    );
    const message = await createRegistryClient(`http://127.0.0.1:${port}`)
      .getManifest("button")
      .then(
        () => "",
        (e: Error) => e.message,
      );
    expect(message).toContain("404");
    expect(message).toContain("Added button");
    expect(message).not.toMatch(CONTROL);
    expect(message).not.toContain("[1A");
    expect(message.length).toBeLessThan(400);
  });

  it("times out while the body is still arriving", async () => {
    const { port } = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.write("{");
    });
    const started = Date.now();
    const client = new RemoteRegistryClient({
      baseUrl: `http://127.0.0.1:${port}`,
      timeout: 300,
    });
    const outcome = await Promise.race([
      client.getManifest("button").then(
        () => "resolved",
        (e: Error) => e.message,
      ),
      new Promise<string>((resolve) =>
        setTimeout(() => resolve("still pending"), 3000),
      ),
    ]);
    expect(outcome).toMatch(/timed out after 300ms/);
    expect(Date.now() - started).toBeLessThan(2500);
  });

  it.each([
    ["streamed", false],
    ["with a Content-Length", true],
  ])("refuses a body over 5 MB (%s)", async (_label, withLength) => {
    const size = 6 * 1024 * 1024;
    const { port } = await serve((_req, res) => {
      res.writeHead(200, withLength ? { "content-length": String(size) } : {});
      const chunk = Buffer.alloc(64 * 1024, 0x20);
      let sent = 0;
      const pump = () => {
        while (sent < size) {
          sent += chunk.length;
          if (!res.write(chunk)) return void res.once("drain", pump);
        }
        res.end();
      };
      res.on("error", () => {});
      pump();
    });
    await expect(
      createRegistryClient(`http://127.0.0.1:${port}`).getFile(
        "button",
        "templates/react/Button.tsx",
      ),
    ).rejects.toThrow(/larger than 5 MB/);
  });
});

describe("registry paths and names stay inside the registry", () => {
  let root: string;
  let registry: string;
  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "prism-traversal-"));
    registry = path.join(root, "reg");
    await fs.mkdir(path.join(registry, "components/button/templates"), {
      recursive: true,
    });
    await fs.writeFile(
      path.join(registry, "components/button/templates/ok.tsx"),
      "ok",
    );
    await fs.writeFile(path.join(root, "victim.env"), "SECRET=1");
  });
  afterAll(() => fs.rm(root, { recursive: true, force: true }));

  it.each([
    "../../../victim.env",
    "..\\..\\..\\victim.env",
    "templates/../../../../victim.env",
    "/etc/passwd",
    "C:/Windows/win.ini",
    "C:victim.env",
    "\\\\host\\share\\x",
    "templates/ok.tsx::$DATA",
    ".. /victim.env",
    "",
  ])("refuses the template source %j", async (source) => {
    await expect(
      new LocalRegistryClient(registry).getFile("button", source),
    ).rejects.toThrow(/template source/);
  });

  it("still reads a template inside the component", async () => {
    expect(
      await new LocalRegistryClient(registry).getFile(
        "button",
        "templates/ok.tsx",
      ),
    ).toBe("ok");
  });

  it("the remote client refuses a traversing source before fetching", async () => {
    const { port, hits } = await serve((_req, res) => res.end("x"));
    await expect(
      createRegistryClient(`http://127.0.0.1:${port}`).getFile(
        "button",
        "../../secret",
      ),
    ).rejects.toThrow(/template source/);
    expect(hits).toEqual([]);
  });

  it.each([
    "../victim",
    "..\\victim",
    "Button Name",
    "a/b",
    "\x1b[2Kbutton",
    "",
  ])("refuses the component name %j", async (name) => {
    await expect(
      new LocalRegistryClient(registry).getManifest(name),
    ).rejects.toThrow(/component name/);
  });

  describe("in prism add and prism sync", () => {
    let dir: string;
    let previous: string;
    beforeEach(async () => {
      previous = process.cwd();
      dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-names-"));
      process.chdir(dir);
    });
    afterEach(async () => {
      process.chdir(previous);
      await fs.rm(dir, { recursive: true, force: true });
    });
    const writeConfig = (extra: Record<string, unknown> = {}) =>
      fs.writeFile(
        "prism.json",
        JSON.stringify({
          framework: "react",
          styling: "css",
          componentsPath: "src/ui",
          components: [],
          ...extra,
        }),
      );

    it("prism add refuses a bad component name before writing anything", async () => {
      await writeConfig();
      await expect(
        addCommand(["button", "../../evil"], {
          registry: registryPath,
          checkRuntime: false,
        }),
      ).rejects.toThrow(/component name/);
      expect(existsSync("src")).toBe(false);
    });

    it("prism sync refuses a bad name in prism.json's components", async () => {
      await writeConfig({
        components: ["button", "..\\..\\evil"],
        registryPath,
      });
      await expect(syncCommand({})).rejects.toThrow(/component name/);
      expect(existsSync("src")).toBe(false);
    });

    it.each([
      "\\\\attacker\\share\\reg",
      "//attacker/share/reg",
      "\\\\?\\UNC\\attacker\\share",
    ])("refuses the network-share registryPath %j", async (location) => {
      await writeConfig({ registryPath: location, components: ["button"] });
      await expect(
        addCommand(["button"], { checkRuntime: false }),
      ).rejects.toThrow(/network share/);
      await expect(syncCommand({})).rejects.toThrow(/network share/);
    });
  });

  it.each([
    "\\\\attacker\\share",
    "//attacker/share",
    "\\\\?\\UNC\\attacker\\share",
    "\\\\.\\UNC\\a\\b",
  ])(
    "createRegistryClient refuses the UNC path %j unless --allow-insecure-registry",
    (location) => {
      expect(() => createRegistryClient(location)).toThrow(
        /network share.*--allow-insecure-registry/s,
      );
      expect(
        createRegistryClient(location, { allowInsecure: true }),
      ).toBeInstanceOf(LocalRegistryClient);
    },
  );
});

describe("registry-controlled strings are sanitized in messages", () => {
  it("a manifest name mismatch prints no escape sequences", () => {
    const manifest = {
      ...JSON.parse(buttonManifest),
      metadata: { name: `${HOSTILE}button` },
    };
    let message = "";
    try {
      ManifestValidator.validate(manifest, "button");
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/name mismatch/);
    expect(message).not.toMatch(CONTROL);
  });

  it("the React Native refusal prints no escape sequences from undecided declarations", () => {
    const base = JSON.parse(buttonManifest) as ComponentManifest;
    const hostile = `${HOSTILE}x`;
    const manifest = {
      ...base,
      portability: {
        native: "blocked",
        webOnly: {},
        undecided: [
          {
            slot: hostile,
            origin: hostile,
            path: hostile,
            property: hostile,
            reason: hostile,
          },
        ],
      },
    } as unknown as ComponentManifest;
    const { error } = checkNativeInstallable(manifest);
    expect(error).toMatch(/isn't available for React Native/);
    // The list itself is multi-line; no field may add a line or a control character
    for (const line of (error ?? "").split("\n"))
      expect(line).not.toMatch(CONTROL);
    expect((error ?? "").split("\n")).toHaveLength(2);
  });
});
