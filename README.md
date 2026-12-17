# Slipport

**Local-to-Remote MCP Gateway with built-in OAuth 2.1, Dynamic Client Registration (DCR), and persistent WebSocket multiplexing.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![npm version](https://img.shields.io/npm/v/slipport.svg)](https://www.npmjs.com/package/slipport)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![CI](https://github.com/epsilon-technology/mcp-tunnel/actions/workflows/ci.yml/badge.svg)](https://github.com/epsilon-technology/mcp-tunnel/actions/workflows/ci.yml)

Expose local `stdio` and `HTTP/SSE` Model Context Protocol (MCP) servers—such as Blender, Filesystem, PostgreSQL, GitHub, or local HTTP endpoints—to **Claude Web & Mobile, Google Gemini, ChatGPT, Cursor, and n8n** in 60 seconds with zero router port forwarding.

---

## Demo

<p align="center">
  <a href="https://slipport.epsitech.site/#demo">
    <img src="apps/cloud/assets/demo-poster.webp" alt="Slipport — Local-to-Remote MCP Server Tunnel Demo" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://slipport.epsitech.site/#demo">Interactive Web Demo</a> ·
  <a href="apps/cloud/assets/demo.mp4">Demo Video (MP4)</a> ·
  <a href="apps/cloud/assets/demo.webm">Demo Video (WebM)</a> ·
  <a href="https://slipport.epsitech.site/docs">Full Docs</a>
</p>

---

## Architecture

Slipport reverses the connection direction: your local machine initiates an **outbound TLS WebSocket** to the Cloud Gateway, so no inbound ports or public IP exposure are required.

```text
┌──────────────────────┐   stdio    ┌───────────────────────┐   WSS :443 (/agent/connect)   ┌──────────────────────────────────┐
│  Local MCP Server    │ ◀────────▶ │     Slipport CLI      │ ◀───────────────────────────▶ │      Slipport Cloud Gateway      │
│  Blender · DB · FS   │            │   (npx slipport up)   │   Live config sync & RPC      │   OAuth 2.1 + PKCE S256 + DCR    │
└──────────────────────┘            └───────────────────────┘                               │   Streamable HTTP: /{slug}/mcp   │
                                                                                            └────────────────┬─────────────────┘
                                                                                                             │ HTTPS + Bearer / OAuth
                                                                                                             ▼
                                                                                            ┌──────────────────────────────────┐
                                                                                            │           AI Clients             │
                                                                                            │ Claude · Gemini · ChatGPT · Cursor│
                                                                                            └──────────────────────────────────┘
```

### Protocol & Standards Support
- **Streamable HTTP MCP Endpoints:** `POST` / `GET` / `DELETE /{slug}/mcp`
- **OAuth 2.1 + Mandatory PKCE (`S256`):** `/oauth/authorize` and `/oauth/token`
- **RFC 9728 Protected Resource Metadata:** `/.well-known/oauth-protected-resource`
- **RFC 8414 Authorization Server Metadata:** `/.well-known/oauth-authorization-server`
- **RFC 7591 Dynamic Client Registration (DCR):** `/oauth/register` (used automatically by Claude and Gemini)
- **Scoped Static Bearer Tokens:** `slp_tk_...` tokens for Cursor, n8n, and scripts, scoped to `*` or a specific server slug

---

## Quickstart

Choose between the **Managed Cloud** (fastest) or **Self-Host** on your own infrastructure.

### Option 1: Managed Cloud (`slipport.epsitech.site`)

> Requires **Node.js 18+** locally for the CLI (`22+` recommended).

1. **Authenticate your computer** via browser Device Flow:
   ```bash
   npx slipport login
   ```
   Your agent key is stored locally in `~/.slipport/credentials.json` (`0600`).

2. **Start the outbound tunnel agent** (Dashboard-Managed mode):
   ```bash
   npx slipport up
   ```

3. **Add your MCP server & connect your AI client:**
   - Open the [Slipport Console](https://slipport.epsitech.site/dashboard) → **Servers → + Add MCP Server**.
   - Changes sync live to your running CLI over WebSocket—no manual JSON restarts needed.
   - Paste the generated `https://slipport.epsitech.site/<slug>/mcp` URL into **Claude**, **Gemini**, or **ChatGPT**, or configure a **Static Bearer Token** for **Cursor / n8n**.

---

### Option 2: Self-Host (Docker Compose or Dokploy)

#### A. Docker Compose

1. **Clone the repository and configure environment variables:**
   ```bash
   git clone https://github.com/epsilon-technology/mcp-tunnel.git
   cd mcp-tunnel
   cp .env.example .env
   ```

2. **Edit `.env`** and set a strong `SESSION_SECRET` (required in production/Postgres mode) along with your `PUBLIC_URL`:
   ```bash
   # Generate a 32-byte hex secret:
   openssl rand -hex 32
   ```
   ```env
   PUBLIC_URL=https://mcp.yourdomain.com
   SESSION_SECRET=<your-generated-64-char-hex-secret>

   # Optional: dedicated AES-256-GCM key for env_json (defaults to SESSION_SECRET)
   ENV_ENCRYPTION_KEY=

   # Optional: comma-separated emails allowed to access /admin
   ADMIN_EMAILS=you@yourdomain.com

   # Optional: 1-click social login buttons
   GITHUB_CLIENT_ID=
   GITHUB_CLIENT_SECRET=
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   ```

3. **Start PostgreSQL 16 and Slipport Cloud:**
   ```bash
   docker compose up -d
   ```
   On first boot, Slipport automatically creates all 10 PostgreSQL tables (`users`, `sessions`, `agent_keys`, `api_tokens`, `device_codes`, `oauth_clients`, `oauth_codes`, `oauth_tokens`, `tunnels`, and `mcp_configs`).

#### B. Dokploy (Dockerfile)

1. Create a new Application from this repository using the **Dockerfile** build type (exposed port `3000`).
2. Set the required environment variables:
   - `PUBLIC_URL=https://mcp.yourdomain.com`
   - `DATABASE_URL=postgresql://...`
   - `STORAGE_MODE=postgres`
   - `SESSION_SECRET=<random-hex>`
3. Optionally configure `ENV_ENCRYPTION_KEY`, `ADMIN_EMAILS`, `GITHUB_CLIENT_ID`/`SECRET`, `GOOGLE_CLIENT_ID`/`SECRET`, and `DEMO_VIDEO_URL`.
4. Deploy—schema bootstrap runs automatically at startup.

#### C. Point the CLI to Your Self-Hosted Server

```bash
npx slipport login --url https://mcp.yourdomain.com
npx slipport up
```

You can also override the gateway URL anytime via the `SLIPPORT_URL` environment variable or `--url`.

---

## CLI Reference

| Command | Description |
| --- | --- |
| `npx slipport login [--url <url>]` | Authenticate via browser Device Flow and save `~/.slipport/credentials.json`. |
| `npx slipport up` | Connect outbound WSS agent in Dashboard-Managed mode (live console sync). |
| `npx slipport up <slug> --http <url> [--header "Key: Value"]` | Immediately expose a local Streamable HTTP or legacy SSE MCP server. |
| `npx slipport up <slug> -- <cmd> [args...]` | Immediately expose a single local `stdio` MCP command without a config file. |
| `npx slipport up --local-only [--config path]` | Run only servers defined in `slipport.json` and disable remote dashboard sync. |
| `npx slipport init [--config slipport.json]` | Generate an optional starter `slipport.json` file. |

---

## Security

- **AES-256-GCM Encryption at Rest:** Sensitive environment variables configured for managed MCP servers (`mcp_configs.env_json`) are encrypted before storage using **AES-256-GCM** (`enc:v1:<iv>:<tag>:<ciphertext>`) derived from `ENV_ENCRYPTION_KEY` (or `SESSION_SECRET` when omitted).
- **Startup Secret Enforcement:** When `NODE_ENV=production` or `STORAGE_MODE=postgres`, the Cloud Gateway refuses to start if `SESSION_SECRET` is empty or still set to a known placeholder value.
- **Hashed Credentials & Tokens:** Passwords use `scrypt` with per-user random salts; session tokens, agent keys, static API tokens, OAuth authorization codes, and OAuth access tokens are stored strictly as SHA-256 hashes.
- **OAuth 2.1 + PKCE S256 & Instant Revocation:** All OAuth authorization requests require `code_challenge_method=S256`. Active OAuth grants and static Bearer tokens can be revoked in one click from the console.
- **Zero Inbound Ports & In-Memory Relay:** Local machines connect outbound over `wss://` (port 443). MCP JSON-RPC payloads are proxied in memory without persisting request/response bodies to the database.
- **Transparent Local Control:** The CLI logs every synced server command verbatim. Use `--local-only` to disallow remote server sync, or stop the agent (`Ctrl+C`) to sever all tunnel access immediately.

---

## Project Structure

```text
mcp-tunnel/
├── apps/
│   ├── cli/                # `slipport` npm CLI & local stdio-to-WSS bridge
│   └── cloud/              # Cloud Gateway, OAuth 2.1 server, Web Console & /admin
├── packages/
│   └── protocol/           # Shared Zod schemas for CLI ↔ Cloud WebSocket frames
├── tests/                  # End-to-end integration & security test suite
├── Dockerfile              # Multi-stage Node 22 Alpine container image
└── docker-compose.yml      # Production-ready Postgres 16 + Slipport Cloud stack
```

---

## Development & Testing

Requires **Node.js 22+**.

```bash
npm ci
npm run build
npm run test:e2e
```

To run the Cloud Gateway locally in in-memory mode (no Postgres required):

```bash
npm run dev:cloud
```

---

## License

Licensed under the [MIT License](./LICENSE).
