import { Hono } from "hono";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";
import { McpRouter } from "../core/mcp-router.js";
import type { SlidingWindowRateLimiter } from "../core/rate-limit.js";

export function createMcpRoutes(
  store: Store,
  config: AppConfig,
  hub: TunnelHub,
  rateLimiter: SlidingWindowRateLimiter
): Hono {
  const app = new Hono();
  const router = new McpRouter(hub, store);

  const handleCors = (c: any) => {
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    c.header(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID"
    );
    c.header("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
    return c.body(null, 204);
  };

  // CORS support for browser-based MCP inspectors/clients
  app.options("/mcp", handleCors);
  app.options("/:slug/mcp", handleCors);

  const authenticate = async (
    c: any,
    slug: string | null
  ): Promise<{ ok: false; errorResponse: any } | { ok: true; userId: string; allowedSlug: string }> => {
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
    c.header("X-Accel-Buffering", "no");
    c.header("Cache-Control", "no-cache");

    const metadataPath = slug ? `/${slug}/mcp` : "/mcp";
    const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource${metadataPath}`;
    const authHeader = c.req.header("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!bearer) {
      c.header("WWW-Authenticate", `Bearer resource_metadata="${metadataUrl}"`);
      return { ok: false, errorResponse: c.json({ error: "unauthorized", message: "Bearer token or OAuth 2.1 access token required" }, 401) };
    }

    let userId: string | null = null;
    let allowedSlug = "*";

    // 1. Check OAuth 2.1 Access Token (Claude / Gemini / ChatGPT)
    const oauthMatch = await store.verifyOAuthToken(bearer);
    if (oauthMatch) {
      userId = oauthMatch.userId;
    } else {
      // 2. Check Static Bearer Token (Cursor / n8n / scripts)
      const apiMatch = await store.verifyApiToken(bearer);
      if (apiMatch) {
        if (slug && apiMatch.allowedSlug !== "*" && apiMatch.allowedSlug.toLowerCase() !== slug) {
          return { ok: false, errorResponse: c.json({ error: "forbidden", message: `Token is not scoped for '${slug}'` }, 403) };
        }
        userId = apiMatch.userId;
        allowedSlug = apiMatch.allowedSlug;
      }
    }

    if (!userId) {
      c.header("WWW-Authenticate", `Bearer error="invalid_token", resource_metadata="${metadataUrl}"`);
      return { ok: false, errorResponse: c.json({ error: "invalid_token" }, 401) };
    }

    const rl = rateLimiter.check(`mcp:${userId}`);
    if (!rl.allowed) {
      return { ok: false, errorResponse: c.json({ error: "rate_limited", message: "Too many MCP requests. Please slow down." }, 429) };
    }

    return { ok: true, userId, allowedSlug };
  };

  const parseJsonBody = async (c: any) => {
    const contentLength = Number(c.req.header("content-length") || 0);
    if (contentLength > config.maxBodyBytes) {
      return { errorResponse: c.json({ error: "payload_too_large" }, 413) };
    }

    const rawText = await c.req.text();
    if (Buffer.byteLength(rawText, "utf8") > config.maxBodyBytes) {
      return { errorResponse: c.json({ error: "payload_too_large" }, 413) };
    }

    try {
      return { body: rawText ? JSON.parse(rawText) : null };
    } catch {
      return {
        errorResponse: c.json(
          { jsonrpc: "2.0", error: { code: -32700, message: "Parse error: invalid JSON" }, id: null },
          400
        ),
      };
    }
  };

  const handleRouterMcp = async (c: any) => {
    const auth = await authenticate(c, null);
    if (!auth.ok) return auth.errorResponse;

    if (c.req.method === "GET") {
      const accept = (c.req.header("accept") || "").toLowerCase();
      if (accept.includes("text/event-stream")) {
        return c.json(
          {
            jsonrpc: "2.0",
            error: { code: -32000, message: "Server-initiated GET SSE stream is not offered on this gateway; use POST." },
            id: null,
          },
          405
        );
      }
      return c.json({ status: "ok", mode: "router", transport: "streamable-http" }, 200);
    }

    if (c.req.method === "DELETE") {
      return c.body(null, 204);
    }

    const parsed = await parseJsonBody(c);
    if (parsed.errorResponse) return parsed.errorResponse;

    const result = await router.handleRpc(
      { userId: auth.userId, allowedSlug: auth.allowedSlug },
      parsed.body,
      c.req.header("mcp-session-id")
    );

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

  const handleMcp = async (c: any) => {
    const slug = String(c.req.param("slug") || "").toLowerCase();
    const auth = await authenticate(c, slug);
    if (!auth.ok) return auth.errorResponse;

    const forwardHeaders: Record<string, string> = {};
    for (const hName of ["accept", "content-type", "mcp-session-id", "mcp-protocol-version", "last-event-id"]) {
      const val = c.req.header(hName);
      if (val) forwardHeaders[hName] = val;
    }

    // Streamable HTTP GET: per MCP spec, return 405 if client asks for SSE stream (gateway uses POST responses),
    // or return JSON health status for browser/diagnostic probes.
    if (c.req.method === "GET") {
      const accept = (c.req.header("accept") || "").toLowerCase();
      if (accept.includes("text/event-stream")) {
        return c.json(
          {
            jsonrpc: "2.0",
            error: { code: -32000, message: "Server-initiated GET SSE stream is not offered on this gateway; use POST." },
            id: null,
          },
          405
        );
      }
      return c.json({ status: "ok", slug, transport: "streamable-http" }, 200);
    }

    if (c.req.method === "DELETE") {
      const delResult = await hub.forwardMcpRequest({
        userId: auth.userId,
        slug,
        method: "DELETE",
        headers: forwardHeaders,
        body: null,
      });
      if (delResult.headers) {
        for (const [k, v] of Object.entries(delResult.headers)) {
          c.header(k, v);
        }
      }
      if (delResult.status === 200 || delResult.status === 202 || delResult.status === 204 || delResult.body === null) {
        return c.body(null, (delResult.status === 200 ? 204 : delResult.status) as any);
      }
      return c.json(delResult.body as any, delResult.status as any);
    }

    const parsed = await parseJsonBody(c);
    if (parsed.errorResponse) return parsed.errorResponse;

    const result = await hub.forwardMcpRequest({
      userId: auth.userId,
      slug,
      method: c.req.method,
      headers: forwardHeaders,
      body: parsed.body,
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

  app.post("/mcp", handleRouterMcp);
  app.get("/mcp", handleRouterMcp);
  app.delete("/mcp", handleRouterMcp);

  app.post("/:slug/mcp", handleMcp);
  app.get("/:slug/mcp", handleMcp);
  app.delete("/:slug/mcp", handleMcp);

  return app;
}
