#!/usr/bin/env node
import { createRequire } from "node:module";
import { hostname } from "node:os";
import type { McpBridge } from "./bridge.js";
import { loadCredentials, saveCredentials, tryLoadLocalConfig, writeSampleConfig } from "./config.js";
import { HttpBridge } from "./http-bridge.js";
import { StdioBridge } from "./stdio-bridge.js";
import { TunnelClient } from "./tunnel-client.js";

const require = createRequire(import.meta.url);
let CLI_VERSION = "0.1.3";
try {
  CLI_VERSION = (require("../package.json") as { version?: string }).version || CLI_VERSION;
} catch {
  // ignore
}

const DEFAULT_CLOUD_URL = "https://slipport.epsitech.site";

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

function getAllFlags(args: string[], flag: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && i + 1 < args.length) {
      values.push(args[i + 1]);
      i++;
    }
  }
  return values;
}

function parseHeaderFlags(rawHeaders: string[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const raw of rawHeaders) {
    const colonIdx = raw.indexOf(":");
    const eqIdx = raw.indexOf("=");
    const sepIdx = colonIdx !== -1 ? colonIdx : eqIdx;
    if (sepIdx <= 0) continue;
    const key = raw.slice(0, sepIdx).trim();
    const val = raw.slice(sepIdx + 1).trim();
    if (key) headers[key] = val;
  }
  return headers;
}

function findInlineSlug(args: string[]): string {
  const flagsWithValue = new Set(["--url", "--key", "--config", "--http", "--header"]);
  const dashIdx = args.indexOf("--");
  const limit = dashIdx === -1 ? args.length : dashIdx;
  for (let i = 0; i < limit; i++) {
    const token = args[i];
    if (flagsWithValue.has(token)) {
      i++;
      continue;
    }
    if (token.startsWith("-")) continue;
    return token.toLowerCase();
  }
  return "default";
}

function isHttpUrl(val: string): boolean {
  return /^https?:\/\//i.test(val.trim());
}

async function cmdLogin(args: string[]): Promise<void> {
  const cloudUrl = (getFlag(args, "--url") || process.env.SLIPPORT_URL || DEFAULT_CLOUD_URL).replace(/\/+$/, "");

  const startRes = await fetch(`${cloudUrl}/api/device/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceName: hostname() }),
  });
  if (!startRes.ok) {
    throw new Error(`Failed to start device login (${startRes.status}) at ${cloudUrl}`);
  }
  const data = (await startRes.json()) as {
    deviceCode: string;
    userCode: string;
    verificationUri: string;
    interval: number;
  };

  console.log("\nSlipport CLI Login");
  console.log(`  1. Open: ${data.verificationUri}`);
  console.log(`  2. Confirm code: ${data.userCode}\n`);
  console.log("Waiting for browser approval...");

  while (true) {
    await new Promise((r) => setTimeout(r, (data.interval || 2) * 1000));
    const pollRes = await fetch(`${cloudUrl}/api/device/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceCode: data.deviceCode }),
    });
    const pollData = (await pollRes.json()) as { status: string; agentKey?: string };
    if (pollData.status === "pending") continue;
    if (pollData.status === "approved" && pollData.agentKey) {
      saveCredentials({ cloudUrl, agentKey: pollData.agentKey });
      console.log("✓ Authenticated! Credentials saved to ~/.slipport/credentials.json");
      console.log("  Next: run `npx slipport up` and manage servers from your Slipport Console.");
      return;
    }
    throw new Error(`Device login ended with status: ${pollData.status}`);
  }
}

function cmdInit(args: string[]): void {
  const configPath = getFlag(args, "--config") || "slipport.json";
  const written = writeSampleConfig(configPath);
  console.log(`✓ Created optional local config at ${written}`);
  console.log("Tip: You can also manage servers directly from the Slipport Web Console without a local JSON file.");
}

function cmdUp(args: string[]): void {
  const saved = loadCredentials();
  const cloudUrl = (getFlag(args, "--url") || process.env.SLIPPORT_URL || saved?.cloudUrl || DEFAULT_CLOUD_URL).replace(/\/+$/, "");
  const agentKey = getFlag(args, "--key") || process.env.SLIPPORT_KEY || saved?.agentKey || "";
  const configPath = getFlag(args, "--config") || "slipport.json";
  const httpTarget = getFlag(args, "--http");
  const extraHeaders = parseHeaderFlags(getAllFlags(args, "--header"));
  const forceSync = args.includes("--sync");

  if (!agentKey) {
    console.error("Not logged in. Run `npx slipport login` first.");
    process.exit(1);
  }

  const bridges = new Map<string, McpBridge>();
  const dashIdx = args.indexOf("--");
  let hasInlineServer = false;

  if (httpTarget) {
    hasInlineServer = true;
    const slug = findInlineSlug(args);
    const bridge = new HttpBridge(slug, {
      name: slug,
      transport: "http",
      url: httpTarget,
      headers: extraHeaders,
    });
    bridge.start();
    bridges.set(slug, bridge);
  } else if (dashIdx !== -1 && dashIdx + 1 < args.length) {
    hasInlineServer = true;
    const slug = findInlineSlug(args);
    const [command, ...cmdArgs] = args.slice(dashIdx + 1);
    if (isHttpUrl(command) && cmdArgs.length === 0) {
      const bridge = new HttpBridge(slug, {
        name: slug,
        transport: "http",
        url: command,
        headers: extraHeaders,
      });
      bridge.start();
      bridges.set(slug, bridge);
    } else {
      const bridge = new StdioBridge(slug, { name: slug, transport: "stdio", command, args: cmdArgs });
      bridge.start();
      bridges.set(slug, bridge);
    }
  } else {
    const localCfg = tryLoadLocalConfig(configPath);
    if (localCfg) {
      for (const [slug, serverCfg] of Object.entries(localCfg.servers)) {
        const useHttp = serverCfg.transport === "http" || (!serverCfg.transport && Boolean(serverCfg.url));
        const bridge: McpBridge = useHttp
          ? new HttpBridge(slug, { ...serverCfg, transport: "http" })
          : new StdioBridge(slug, { ...serverCfg, transport: "stdio" });
        bridge.start();
        bridges.set(slug.toLowerCase(), bridge);
      }
    }
  }

  const localOnly = args.includes("--local-only") || (hasInlineServer && !forceSync);

  let printedReady = false;
  const client = new TunnelClient({
    cloudUrl,
    agentKey,
    localOnly,
    bridges,
    onRegistered(endpoints) {
      if (!printedReady) {
        printedReady = true;
        console.log(`\n✓ Slipport Agent Connected (${cloudUrl})`);
        console.log(
          localOnly
            ? hasInlineServer
              ? "  Mode: Inline CLI (--local-only, dashboard sync disabled for this terminal)"
              : "  Mode: --local-only (dashboard remote sync disabled)"
            : "  Mode: Dashboard-Managed (add/edit servers in your Slipport Console to sync live)"
        );
      }
      if (endpoints.length > 0) {
        console.log("\nActive MCP Endpoints (OAuth 2.1 + DCR ready):");
        for (const ep of endpoints) {
          console.log(`  • ${ep.slug}: ${ep.url}`);
        }
      } else {
        console.log("\nNo active MCP servers yet. Add one in your Slipport Console -> Servers tab.");
      }
    },
  });

  client.start();

  const shutdown = () => {
    console.log("\nShutting down Slipport CLI...");
    client.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === "login") return cmdLogin(rest);
  if (cmd === "init") return cmdInit(rest);
  if (cmd === "up") return cmdUp(rest);

  console.log(`Slipport CLI (v${CLI_VERSION}) — Connect local stdio & HTTP MCP servers to Claude & Gemini

Usage:
  npx slipport login [--url https://slipport.epsitech.site]
  npx slipport up    [--local-only] [--config slipport.json]
  npx slipport up    <slug> --http <local-mcp-url> [--header "Authorization: Bearer ..."]
  npx slipport up    <slug> -- <command> [args...]
  npx slipport init  [--config slipport.json]
`);
}

main().catch((err) => {
  console.error("Error:", err?.message || err);
  process.exit(1);
});
