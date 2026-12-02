#!/usr/bin/env node
import { hostname } from "node:os";
import { loadCredentials, loadRelayConfig, saveCredentials, writeSampleRelayConfig } from "./config.js";
import { StdioBridge } from "./stdio-bridge.js";
import { TunnelClient } from "./tunnel-client.js";

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function cmdLogin(args: string[]): Promise<void> {
  const cloudUrl = (getFlag(args, "--url") || process.env.MCP_RELAY_URL || "http://localhost:3000").replace(/\/+$/, "");

  const startRes = await fetch(`${cloudUrl}/api/device/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceName: hostname() }),
  });
  if (!startRes.ok) {
    throw new Error(`Failed to start device login (${startRes.status})`);
  }
  const data = (await startRes.json()) as {
    deviceCode: string;
    userCode: string;
    verificationUri: string;
    interval: number;
  };

  console.log("\n🔐 MCP Relay Device Login");
  console.log(`   1. Open: ${data.verificationUri}`);
  console.log(`   2. Confirm code: ${data.userCode}\n`);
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
      console.log("✅ Authenticated! Credentials saved to ~/.mcp-relay/credentials.json");
      return;
    }
    throw new Error(`Device login ended with status: ${pollData.status}`);
  }
}

function cmdInit(args: string[]): void {
  const configPath = getFlag(args, "--config") || "mcp-relay.json";
  const written = writeSampleRelayConfig(configPath);
  console.log(`✅ Created sample config at ${written}`);
  console.log("Edit your local MCP servers, then run: npx mcp-relay up");
}

function cmdUp(args: string[]): void {
  const saved = loadCredentials();
  const cloudUrl = (getFlag(args, "--url") || process.env.MCP_RELAY_URL || saved?.cloudUrl || "").replace(/\/+$/, "");
  const agentKey = getFlag(args, "--key") || process.env.MCP_RELAY_KEY || saved?.agentKey || "";
  const configPath = getFlag(args, "--config") || "mcp-relay.json";

  if (!cloudUrl || !agentKey) {
    console.error("Not logged in. Run `npx mcp-relay login --url https://mcp.yourdomain.com` first.");
    process.exit(1);
  }

  const cfg = loadRelayConfig(configPath);
  const bridges = new Map<string, StdioBridge>();
  for (const [slug, serverCfg] of Object.entries(cfg.servers)) {
    const bridge = new StdioBridge(slug, serverCfg);
    bridge.start();
    bridges.set(slug.toLowerCase(), bridge);
  }

  const client = new TunnelClient({
    cloudUrl,
    agentKey,
    bridges,
    onRegistered(endpoints) {
      console.log("\n🚀 MCP Relay Tunnel Online! Paste any URL into Claude or Gemini:\n");
      for (const ep of endpoints) {
        console.log(`   • ${ep.slug}: ${ep.url}`);
      }
      console.log("\n(OAuth 2.1 + Dynamic Client Registration is active automatically. Press Ctrl+C to stop.)");
    },
  });

  client.start();

  const shutdown = () => {
    console.log("\nShutting down MCP Relay CLI...");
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

  console.log(`MCP Relay CLI (v0.1.0)

Usage:
  mcp-relay login [--url https://mcp.yourdomain.com]
  mcp-relay init  [--config mcp-relay.json]
  mcp-relay up    [--config mcp-relay.json] [--url ...] [--key ...]
`);
}

main().catch((err) => {
  console.error("Error:", err?.message || err);
  process.exit(1);
});
