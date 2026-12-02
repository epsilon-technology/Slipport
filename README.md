# Slipport

**Connect local MCP servers to Claude, Gemini & Cursor in 60 seconds** — with built-in OAuth 2.1 + Dynamic Client Registration, a Tailscale-inspired Admin Console, and real-time WebSocket auto-sync to your laptop.

## Quick Local Test

```bash
npm install
npm run build
npm run test:e2e
```

## Deploy to Dokploy

1. Connect this repository (`Dockerfile` build type, port `3000`).
2. Set environment variables:
   - `PUBLIC_URL=https://mcp.yourdomain.com`
   - `DATABASE_URL=postgresql://...`
   - `STORAGE_MODE=postgres`
   - `SESSION_SECRET=<random-hex>`
3. Deploy — all 10 Postgres tables (including `mcp_configs`) auto-create on startup.

## Connect Your Laptop (Zero JSON Config Needed)

```bash
# Before npm publish (from cloned repo):
node apps/cli/dist/index.js login --url https://mcp.yourdomain.com
node apps/cli/dist/index.js up

# After publishing apps/cli to npm as `slipport`:
npx slipport login --url https://mcp.yourdomain.com
npx slipport up
```

Then open your **Slipport Admin Console → Servers → + Add MCP Server**. Every change syncs live to your laptop over WebSocket.
