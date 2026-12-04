import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { ManagedServerSpec } from "@mcp-relay/protocol";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";
import { randomToken, sha256Hex } from "../core/crypto.js";
import { getCurrentUser, SESSION_COOKIE } from "./auth.js";
import { FAVICON_SVG, renderDashboardPage, renderDocsPage, renderLandingPage } from "../ui/templates.js";
import { isAdminEmail } from "./admin.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{0,62}$/;

async function syncUserConfigsToAgent(store: Store, hub: TunnelHub, config: AppConfig, userId: string): Promise<boolean> {
  const configs = await store.listMcpConfigs(userId);
  const specs: ManagedServerSpec[] = configs.slice(0, config.maxTunnelsPerUser).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.displayName,
    command: c.command,
    args: c.args,
    env: c.env,
    enabled: c.enabled,
  }));
  return hub.pushServerSync(userId, specs);
}

export function createDashboardRoutes(store: Store, config: AppConfig, hub: TunnelHub): Hono {
  const app = new Hono();
  const demoVideoPath = fileURLToPath(new URL("../../assets/demo.mp4", import.meta.url));

  app.get("/health", (c) => c.json({ ok: true, brand: "Slipport", storage: config.storageMode }));

  app.get("/demo.mp4", (c) => {
    if (!existsSync(demoVideoPath)) {
      return c.text("Demo video not found", 404);
    }

    const { size } = statSync(demoVideoPath);
    const baseHeaders: Record<string, string> = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400",
    };

    if (c.req.method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Length": String(size),
        },
      });
    }

    const range = c.req.header("range");
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        return c.body(null, 416, { "Content-Range": `bytes */${size}` });
      }
      const start = match[1] ? Number(match[1]) : 0;
      const maxChunk = 2 * 1024 * 1024;
      const requestedEnd = match[2] ? Number(match[2]) : Math.min(start + maxChunk - 1, size - 1);
      const end = Math.min(requestedEnd, size - 1);
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
        return c.body(null, 416, { "Content-Range": `bytes */${size}` });
      }

      const chunkSize = end - start + 1;
      const buf = Buffer.allocUnsafe(chunkSize);
      const fd = openSync(demoVideoPath, "r");
      try {
        readSync(fd, buf, 0, chunkSize, start);
      } finally {
        closeSync(fd);
      }

      return new Response(buf, {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Content-Length": String(chunkSize),
        },
      });
    }

    const buf = readFileSync(demoVideoPath);
    return new Response(buf, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(size),
      },
    });
  });

  app.get("/favicon.svg", (c) => {
    c.header("Content-Type", "image/svg+xml; charset=utf-8");
    c.header("Cache-Control", "public, max-age=86400");
    return c.body(FAVICON_SVG);
  });

  app.get("/", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    return c.html(renderLandingPage({ publicUrl: config.publicUrl, isLoggedIn: Boolean(user), demoVideoUrl: config.demoVideoUrl }));
  });

  app.get("/home", (c) => c.redirect("/"));

  app.get("/docs", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    return c.html(renderDocsPage({ publicUrl: config.publicUrl, isLoggedIn: Boolean(user) }));
  });

  app.get("/dashboard", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login?next=/dashboard");
    return c.html(
      renderDashboardPage({
        userName: user.name,
        userEmail: user.email,
        publicUrl: config.publicUrl,
        isAdmin: isAdminEmail(user.email, config),
      })
    );
  });

  const requireUser = async (c: any) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return null;
    return user;
  };

  // --- Dashboard-Managed MCP Servers CRUD (auto-syncs to connected CLI) ---
  app.get("/api/servers", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const configs = await store.listMcpConfigs(user.id);
    const session = hub.getSession(user.id);
    const liveSlugs = session ? [...session.servers.keys()] : [];

    // Mask env values for display while returning keys
    const servers = configs.map((cfg) => {
      const live = session?.servers.get(cfg.slug.toLowerCase());
      return {
        id: cfg.id,
        slug: cfg.slug,
        displayName: cfg.displayName,
        command: cfg.command,
        args: cfg.args,
        envKeys: Object.keys(cfg.env),
        enabled: cfg.enabled,
        online: Boolean(live && live.status !== "error"),
        runtimeStatus: live?.status || null,
        lastError: live?.lastError || null,
        url: `${config.publicUrl}/${cfg.slug}/mcp`,
      };
    });

    // Also surface any local-only servers registered directly by CLI that aren't in mcp_configs
    const configuredSlugs = new Set(configs.map((c) => c.slug.toLowerCase()));
    const localOnlyServers = session
      ? [...session.servers.values()]
          .filter((s) => !configuredSlugs.has(s.slug.toLowerCase()))
          .map((s) => ({
            id: `local_${s.slug}`,
            slug: s.slug.toLowerCase(),
            displayName: s.name,
            command: "(local CLI)",
            args: [],
            envKeys: [],
            enabled: true,
            online: s.status !== "error",
            runtimeStatus: s.status || "running",
            lastError: s.lastError || null,
            localOnly: true,
            url: `${config.publicUrl}/${s.slug.toLowerCase()}/mcp`,
          }))
      : [];

    return c.json({
      agent: {
        connected: Boolean(session),
        deviceName: session?.deviceName || null,
        localOnly: session?.localOnly || false,
      },
      liveSlugs,
      servers: [...servers, ...localOnlyServers],
    });
  });

  app.post("/api/servers", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const existing = await store.listMcpConfigs(user.id);
    if (existing.length >= config.maxTunnelsPerUser) {
      return c.json({ error: `Free Beta limit reached (max ${config.maxTunnelsPerUser} servers).` }, 403);
    }

    const body = await c.req.json().catch(() => ({}));
    const slug = String(body.slug || "").trim().toLowerCase();
    const displayName = String(body.displayName || slug).trim().slice(0, 120);
    const command = String(body.command || "").trim();
    const args = Array.isArray(body.args) ? body.args.map((a: unknown) => String(a)) : [];
    const env: Record<string, string> = {};
    if (body.env && typeof body.env === "object") {
      for (const [k, v] of Object.entries(body.env)) {
        if (k.trim()) env[k.trim()] = String(v ?? "");
      }
    }

    if (!SLUG_RE.test(slug)) {
      return c.json({ error: "Slug must be lowercase letters, numbers, or dashes (e.g. blender)." }, 400);
    }
    if (!command) {
      return c.json({ error: "Command is required (e.g. uvx or npx)." }, 400);
    }

    try {
      const created = await store.createMcpConfig(user.id, {
        slug,
        displayName: displayName || slug,
        command,
        args,
        env,
        enabled: body.enabled !== false,
      });
      const synced = await syncUserConfigsToAgent(store, hub, config, user.id);
      return c.json({ server: created, synced }, 201);
    } catch (err: any) {
      return c.json({ error: err?.message || "Failed to create server (slug may already exist)" }, 409);
    }
  });

  app.patch("/api/servers/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const body = await c.req.json().catch(() => ({}));
    const patch: Record<string, any> = {};
    if (body.slug !== undefined) {
      const slug = String(body.slug).trim().toLowerCase();
      if (!SLUG_RE.test(slug)) return c.json({ error: "Invalid slug format" }, 400);
      patch.slug = slug;
    }
    if (body.displayName !== undefined) patch.displayName = String(body.displayName).trim().slice(0, 120);
    if (body.command !== undefined) patch.command = String(body.command).trim();
    if (Array.isArray(body.args)) patch.args = body.args.map((a: unknown) => String(a));
    if (body.env && typeof body.env === "object") {
      const env: Record<string, string> = {};
      for (const [k, v] of Object.entries(body.env)) {
        if (k.trim()) env[k.trim()] = String(v ?? "");
      }
      patch.env = env;
    }
    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;

    const updated = await store.updateMcpConfig(user.id, c.req.param("id"), patch);
    if (!updated) return c.json({ error: "not_found" }, 404);

    const synced = await syncUserConfigsToAgent(store, hub, config, user.id);
    return c.json({ server: updated, synced });
  });

  app.delete("/api/servers/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const ok = await store.deleteMcpConfig(user.id, c.req.param("id"));
    if (!ok) return c.json({ error: "not_found" }, 404);

    const synced = await syncUserConfigsToAgent(store, hub, config, user.id);
    return c.json({ deleted: true, synced });
  });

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
    const rawToken = randomToken("slp_tk", 28);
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
    const rawKey = randomToken("slp_ag", 24);
    const rec = await store.createAgentKey(user.id, name, rawKey);
    return c.json({ id: rec.id, agentKey: rawKey }, 201);
  });


  app.get("/api/oauth-grants", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const tokens = await store.listOAuthTokens(user.id);
    const grants = await Promise.all(
      tokens.map(async (t) => {
        const client = await store.getOAuthClient(t.clientId);
        return {
          id: t.id,
          clientId: t.clientId,
          clientName: client?.clientName || "Connected AI Client",
          scope: t.scope,
          resource: t.resource,
          createdAt: t.createdAt,
          expiresAt: t.expiresAt,
        };
      })
    );
    return c.json({ grants });
  });

  app.delete("/api/oauth-grants/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);
    const ok = await store.revokeOAuthToken(user.id, c.req.param("id"));
    return c.json({ revoked: ok }, ok ? 200 : 404);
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
      redirectUris: ["*"],
      ownerUserId: user.id,
      isDynamic: false,
      createdAt: new Date(),
    });

    return c.json({ clientId, clientSecret, clientName }, 201);
  });

  return app;
}
