import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import { randomToken, sha256Hex } from "../core/crypto.js";
import { getCurrentUser, SESSION_COOKIE } from "./auth.js";
import { renderDashboardPage } from "../ui/templates.js";

export function createDashboardRoutes(store: Store, config: AppConfig): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true, storage: config.storageMode }));

  app.get("/", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login");
    return c.html(
      renderDashboardPage({
        userName: user.name,
        userEmail: user.email,
        publicUrl: config.publicUrl,
      })
    );
  });

  // Require session cookie for all /api/tunnels, /api/tokens, /api/agent-keys, /api/oauth-clients
  const requireUser = async (c: any) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return null;
    return user;
  };

  app.get("/api/tunnels", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const tunnels = await store.listUserTunnels(user.id);
    return c.json({ tunnels });
  });

  app.get("/api/tokens", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const tokens = await store.listApiTokens(user.id);
    return c.json({ tokens });
  });

  app.post("/api/tokens", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const body = await c.req.json().catch(() => ({}));
    const name = String(body.name || "API Token").slice(0, 80);
    const allowedSlug = String(body.allowedSlug || "*").trim().toLowerCase() || "*";
    const rawToken = randomToken("mcp_tk", 28);
    const rec = await store.createApiToken(user.id, name, rawToken, allowedSlug);
    return c.json({ id: rec.id, token: rawToken, allowedSlug }, 201);
  });

  app.delete("/api/tokens/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const ok = await store.revokeApiToken(user.id, c.req.param("id"));
    return c.json({ revoked: ok }, ok ? 200 : 404);
  });

  app.get("/api/agent-keys", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const keys = await store.listAgentKeys(user.id);
    return c.json({ keys });
  });

  app.post("/api/agent-keys", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const body = await c.req.json().catch(() => ({}));
    const name = String(body.name || "CLI Agent").slice(0, 80);
    const rawKey = randomToken("mcp_ag", 24);
    const rec = await store.createAgentKey(user.id, name, rawKey);
    return c.json({ id: rec.id, agentKey: rawKey }, 201);
  });

  app.get("/api/oauth-clients", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const clients = await store.listOAuthClientsByUser(user.id);
    return c.json({ clients });
  });

  app.post("/api/oauth-clients", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const body = await c.req.json().catch(() => ({}));
    const clientName = String(body.clientName || "Custom OAuth Client").slice(0, 80);
    const clientId = randomToken("cid", 16);
    const clientSecret = randomToken("csec", 24);

    await store.createOAuthClient({
      clientId,
      clientSecretHash: sha256Hex(clientSecret),
      clientName,
      redirectUris: ["*"], // Allows Gemini/Claude manual setup without guessing redirect URI
      ownerUserId: user.id,
      isDynamic: false,
      createdAt: new Date(),
    });

    return c.json({ clientId, clientSecret, clientName }, 201);
  });

  return app;
}
