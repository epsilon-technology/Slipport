import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export interface Credentials {
  cloudUrl: string;
  agentKey: string;
}

export interface LocalServerConfig {
  name?: string;
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

export interface RelayConfigFile {
  servers: Record<string, LocalServerConfig>;
}

const CRED_DIR = join(homedir(), ".mcp-relay");
const CRED_FILE = join(CRED_DIR, "credentials.json");

export function loadCredentials(): Credentials | null {
  if (!existsSync(CRED_FILE)) return null;
  try {
    return JSON.parse(readFileSync(CRED_FILE, "utf8")) as Credentials;
  } catch {
    return null;
  }
}

export function saveCredentials(creds: Credentials): void {
  mkdirSync(CRED_DIR, { recursive: true });
  writeFileSync(CRED_FILE, JSON.stringify(creds, null, 2), { mode: 0o600 });
}

export function loadRelayConfig(configPath = "mcp-relay.json"): RelayConfigFile {
  const full = resolve(process.cwd(), configPath);
  if (!existsSync(full)) {
    throw new Error(`Config file not found at ${full}. Run \`mcp-relay init\` first.`);
  }
  const parsed = JSON.parse(readFileSync(full, "utf8")) as RelayConfigFile;
  if (!parsed.servers || typeof parsed.servers !== "object") {
    throw new Error("Invalid mcp-relay.json: missing `servers` object.");
  }
  return parsed;
}

export function writeSampleRelayConfig(configPath = "mcp-relay.json"): string {
  const full = resolve(process.cwd(), configPath);
  const sample: RelayConfigFile = {
    servers: {
      filesystem: {
        name: "Local Filesystem",
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem", "."],
      },
    },
  };
  writeFileSync(full, JSON.stringify(sample, null, 2) + "\n", "utf8");
  return full;
}
