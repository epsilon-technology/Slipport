# slipport

Connect local `stdio` and `HTTP/SSE` MCP servers (Blender, Filesystem, Postgres, GitHub, or local HTTP endpoints) to **Claude, Gemini, ChatGPT, and Cursor** in 60 seconds—with built-in **OAuth 2.1 + Dynamic Client Registration** and zero port forwarding.

## Quickstart

```bash
npx slipport login
npx slipport up
```

Or expose a local HTTP MCP server directly from your terminal:

```bash
npx slipport up my-api --http http://localhost:8000/mcp
```

Then open your [Slipport Admin Console](https://slipport.epsitech.site/dashboard), click **+ Add MCP Server**, and paste the generated `https://.../slug/mcp` URL into Claude or Gemini.

## Commands

- `npx slipport login [--url <server>]` — Authenticate your computer via browser Device Flow.
- `npx slipport up` — Start the persistent outbound WebSocket agent (auto-syncs servers from your web console).
- `npx slipport up <slug> --http <url> [--header "Key: Value"]` — Expose a local Streamable HTTP or legacy SSE MCP server immediately.
- `npx slipport up <slug> -- <command> [args...]` — Expose a single local stdio MCP command immediately.
- `npx slipport up --local-only` — Use local `slipport.json` only and disable remote console sync.
- `npx slipport init` — Generate an optional `slipport.json` template.
