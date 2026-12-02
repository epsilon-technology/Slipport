# MCP Relay SaaS (MVP)

Local-to-Remote MCP Gateway with built-in **OAuth 2.1 + Dynamic Client Registration** (`/{slug}/mcp`), **Outbound WebSocket Tunnel** (`npx mcp-relay up`), and **PostgreSQL** — ready for one-click deployment on **Dokploy**.

## Monorepo Structure

```text
mcp-relay-saas/
├── packages/protocol/   # Shared Zod schemas & WS tunnel frame types
├── apps/cloud/          # Node.js + Hono + ws + Postgres + OAuth 2.1 + Dashboard UI
├── apps/cli/            # Local Agent CLI (`npx mcp-relay login | init | up`)
├── tests/               # Full E2E integration tests (Device Flow, OAuth 2.1 PKCE, WSS Tunnel)
├── Dockerfile           # Production multi-stage image for Dokploy
└── docker-compose.yml   # Cloud Gateway + PostgreSQL stack
```

## Quick Local Test (Zero Postgres Needed)

```bash
npm install
npm run build
npm run test:e2e
```

To run the Cloud Gateway locally in memory mode:

```bash
STORAGE_MODE=memory PUBLIC_URL=http://localhost:3000 npm run start:cloud
```

Then in another terminal:

```bash
npm run cli -- login --url http://localhost:3000
npm run cli -- init
npm run cli -- up
```

## Deploy to Dokploy (VPS)

1. Push this repo to GitHub/GitLab and create a **Compose** (or **Application + PostgreSQL**) project in Dokploy.
2. Attach your domain (e.g. `https://mcp.yourdomain.com`) to service `cloud` on port `3000`.
3. Set environment variables in Dokploy:
   - `PUBLIC_URL=https://mcp.yourdomain.com`
   - `DATABASE_URL=postgres://user:pass@postgres:5432/mcprelay`
   - `STORAGE_MODE=postgres`
   - `SESSION_SECRET=<random-64-char-hex>`
4. Deploy! Tables are auto-created on first boot.

## Connect Claude & Gemini

1. Run `npx mcp-relay login --url https://mcp.yourdomain.com` and `npx mcp-relay up`.
2. Paste `https://mcp.yourdomain.com/blender/mcp` into **Claude Custom Connector** or **Gemini Connected Apps**.
3. Click **Allow Access** on the OAuth 2.1 consent screen — done!
   *(Optional: generate static Client ID/Secret or Bearer Tokens directly from the Dashboard.)*
