import { Hono } from "hono";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";
import type { SlidingWindowRateLimiter } from "../core/rate-limit.js";

export function createMcpRoutes(
  store: Store,
  config: AppConfig,
  hub: TunnelHub,
  rateLimiter: SlidingWindowRateLimiter
): Hono {
  const app = new Hono();

  // CORS support for browser-based MCP inspectors/clients
  app.options("/:slug/mcp", (c) => {
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, Mcp-Session-Id");
    return c.body(null, 204);
  });

  const handleMcp = async (c: any) => {
    const slug = String(c.req.param("slug") || "").toLowerCase();
    c.header("Access-Control-Allow-Origin", "*");
    c.header("X-Accel-Buffering", "no");
    c.header("Cache-Control", "no-cache");

    const authHeader = c.req.header("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!bearer) {
      const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource/${slug}/mcp`;
      c.header("WWW-Authenticate", `Bearer resource_metadata="${metadataUrl}"`);
      return c.json({ error: "unauthorized", message: "Bearer token or OAuth 2.1 access token required" }, 401);
    }

    // 1. Check OAuth 2.1 Access Token (Claude / Gemini / ChatGPT)
    let userId: string | null = null;
    const oauthMatch = await store.verifyOAuthToken(bearer);
    if (oauthMatch) {
      userId = oauthMatch.userId;
    } else {
      // 2. Check Static Bearer Token (Cursor / n8n / scripts)
      const apiMatch = await store.verifyApiToken(bearer);
      if (apiMatch) {
        if (apiMatch.allowedSlug !== "*" && apiMatch.allowedSlug.toLowerCase() !== slug) {
          return c.json({ error: "forbidden", message: `Token is not scoped for '${slug}'` }, 403);
        }
        userId = apiMatch.userId;
      }
    }

    if (!userId) {
      const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource/${slug}/mcp`;
      c.header("WWW-Authenticate", `Bearer error="invalid_token", resource_metadata="${metadataUrl}"`);
      return c.json({ error: "invalid_token" }, 401);
    }

    // Rate limit per user
    const rl = rateLimiter.check(`mcp:${userId}`);
    if (!rl.allowed) {
      return c.json({ error: "rate_limited", message: "Too many MCP requests. Please slow down." }, 429);
    }

    // For Streamable HTTP GET (optional server-initiated SSE stream) or DELETE (session close)
    if (c.req.method === "DELETE") {
      return c.body(null, 204);
    }
    if (c.req.method === "GET") {
      return c.json({ status: "ok", slug, transport: "streamable-http" }, 200);
    }

    // Enforce body size guard
    const contentLength = Number(c.req.header("content-length") || 0);
    if (contentLength > config.maxBodyBytes) {
      return c.json({ error: "payload_too_large" }, 413);
    }

    const rawText = await c.req.text();
    if (Buffer.byteLength(rawText, "utf8") > config.maxBodyBytes) {
      return c.json({ error: "payload_too_large" }, 413);
    }

    let body: unknown;
    try {
      body = rawText ? JSON.parse(rawText) : null;
    } catch {
      return c.json(
        { jsonrpc: "2.0", error: { code: -32700, message: "Parse error: invalid JSON" }, id: null },
        400
      );
    }

    const result = await hub.forwardMcpRequest({
      userId,
      slug,
      method: c.req.method,
      body,
    });

    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        c.header(k, v);
      }
    }

    if (result.status === 202 || result.status === 204 || result.body === null || result.body === undefined) {
      return c.body(null, result.status as any);
    }

    return c.json(result.body as any, result.status as any);
  };

  app.post("/:slug/mcp", handleMcp);
  app.get("/:slug/mcp", handleMcp);
  app.delete("/:slug/mcp", handleMcp);

  return app;
}
