# slipport

Connect local stdio MCP servers (Blender, Filesystem, Postgres, GitHub, custom tools) to **Claude, Gemini, ChatGPT, and Cursor** in 60 seconds—with built-in **OAuth 2.1 + Dynamic Client Registration** and zero port forwarding.

## Quickstart

```bash
npx slipport login
npx slipport up
```

Then open your [Slipport Admin Console](https://slipport.salmanfikri.my.id/dashboard), click **+ Add MCP Server**, and paste the generated `https://.../slug/mcp` URL into Claude or Gemini.

## Commands

- `npx slipport login [--url <server>]` — Authenticate your computer via browser Device Flow.
- `npx slipport up` — Start the persistent outbound WebSocket agent (auto-syncs servers from your web console).
- `npx slipport up <slug> -- <command> [args...]` — Expose a single local MCP command immediately.
- `npx slipport up --local-only` — Use local `slipport.json` only and disable remote console sync.
- `npx slipport init` — Generate an optional `slipport.json` template.
