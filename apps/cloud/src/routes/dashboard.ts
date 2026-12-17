import { createReadStream, existsSync, readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import type { ManagedServerSpec } from "@mcp-relay/protocol";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";
import { randomToken, sha256Hex } from "../core/crypto.js";
import { getCurrentUser, SESSION_COOKIE } from "./auth.js";
import { CSS_VERSION, FAVICON_SVG, renderDashboardPage, renderDocsPage, renderLandingPage } from "../ui/templates.js";
import { isAdminEmail } from "./admin.js";

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{0,62}$/;

interface CachedAsset {
  body: Uint8Array<ArrayBuffer>;
  etag: string;
}

function loadStaticAsset(filePath: string): CachedAsset | null {
  if (!existsSync(filePath)) return null;
  const buf = readFileSync(filePath);
  const etag = `"${sha256Hex(buf.toString("base64")).slice(0, 16)}"`;
  return { body: new Uint8Array(buf), etag };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function serveVideoStream(c: Context, filePath: string, contentType: string): Promise<Response> {
  let info;
  try {
    info = await stat(filePath);
  } catch {
    return c.text("Demo video not found", 404);
  }

  const size = info.size;
  const etag = `W/"${size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const lastModified = info.mtime.toUTCString();
  const baseHeaders: Record<string, string> = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
    ETag: etag,
    "Last-Modified": lastModified,
  };

  const range = c.req.header("range");
  if (!range && c.req.header("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }

  if (c.req.method === "HEAD") {
    return new Response(null, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Length": String(size),
      },
    });
  }

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      return c.body(null, 416, { "Content-Range": `bytes */${size}` });
    }
    const maxChunk = 1024 * 1024; // 1 MB streaming chunks for responsive seeking
    let start: number;
    let end: number;

    if (!match[1] && match[2]) {
      // Suffix byte range: bytes=-N
      const suffix = Number(match[2]);
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      start = match[1] ? Number(match[1]) : 0;
      const requestedEnd = match[2] ? Number(match[2]) : Math.min(start + maxChunk - 1, size - 1);
      end = Math.min(requestedEnd, size - 1);
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
      return c.body(null, 416, { "Content-Range": `bytes */${size}` });
    }

    const chunkSize = end - start + 1;
    const nodeStream = createReadStream(filePath, { start, end });
    const webStream = Readable.toWeb(nodeStream) as unknown as BodyInit;

    return new Response(webStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(chunkSize),
      },
    });
  }

  const nodeStream = createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as unknown as BodyInit;
  return new Response(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(size),
    },
  });
}

async function syncUserConfigsToAgent(store: Store, hub: TunnelHub, config: AppConfig, userId: string): Promise<boolean> {
  const configs = await store.listMcpConfigs(userId);
  const specs: ManagedServerSpec[] = configs.slice(0, config.maxTunnelsPerUser).map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.displayName,
    transport: c.transport,
    command: c.command,
    args: c.args,
    env: c.env,
    url: c.url,
    headers: c.headers,
    enabled: c.enabled,
  }));
  return hub.pushServerSync(userId, specs);
}

export function createDashboardRoutes(store: Store, config: AppConfig, hub: TunnelHub): Hono {
  const app = new Hono();
  const assetPath = (name: string) => fileURLToPath(new URL(`../../assets/${name}`, import.meta.url));
  const demoWebmPath = assetPath("demo.webm");
  const demoMp4Path = assetPath("demo.mp4");

  const stylesAsset = loadStaticAsset(assetPath("styles.css"));
  const posterAsset = loadStaticAsset(assetPath("demo-poster.webp"));
  const ogImageAsset = loadStaticAsset(assetPath("og-image.png"));
  const appleIconAsset = loadStaticAsset(assetPath("apple-touch-icon.png"));
  const faviconIcoAsset = loadStaticAsset(assetPath("favicon.ico"));
  const faviconSvgEtag = `"${sha256Hex(FAVICON_SVG).slice(0, 16)}"`;
  const bootDateIso = new Date().toISOString().slice(0, 10);

  const serveCachedAsset = (c: Context, asset: CachedAsset | null, contentType: string, cacheControl: string) => {
    if (!asset) return c.text("Not found", 404);
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      ETag: asset.etag,
    };
    if (c.req.header("if-none-match") === asset.etag) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(c.req.method === "HEAD" ? null : asset.body, {
      status: 200,
      headers: {
        ...headers,
        "Content-Length": String(asset.body.byteLength),
      },
    });
  };

  app.get("/health", (c) => c.json({ ok: true, brand: "Slipport", storage: config.storageMode }));

  // Pre-built minified Tailwind CSS (immutable when versioned with ?v=)
  app.get("/styles.css", (c) => {
    const versioned = c.req.query("v") === CSS_VERSION;
    return serveCachedAsset(
      c,
      stylesAsset,
      "text/css; charset=utf-8",
      versioned ? "public, max-age=31536000, immutable" : "public, max-age=86400"
    );
  });

  // Async-streamed demo videos (WebM primary + MP4 fallback)
  app.get("/demo.webm", (c) => serveVideoStream(c, demoWebmPath, "video/webm"));
  app.get("/demo.mp4", (c) => serveVideoStream(c, demoMp4Path, "video/mp4"));

  // Optimized static images & icons
  app.get("/demo-poster.webp", (c) =>
    serveCachedAsset(c, posterAsset, "image/webp", "public, max-age=604800, stale-while-revalidate=86400")
  );
  app.get("/og-image.png", (c) =>
    serveCachedAsset(c, ogImageAsset, "image/png", "public, max-age=604800, stale-while-revalidate=86400")
  );
  app.get("/apple-touch-icon.png", (c) =>
    serveCachedAsset(c, appleIconAsset, "image/png", "public, max-age=2592000")
  );
  app.get("/favicon.ico", (c) =>
    serveCachedAsset(c, faviconIcoAsset, "image/x-icon", "public, max-age=2592000")
  );
  app.get("/favicon.svg", (c) => {
    const headers: Record<string, string> = {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=2592000",
      ETag: faviconSvgEtag,
    };
    if (c.req.header("if-none-match") === faviconSvgEtag) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(c.req.method === "HEAD" ? null : FAVICON_SVG, { status: 200, headers });
  });

  // Web App Manifest
  app.get("/site.webmanifest", (c) => {
    c.header("Content-Type", "application/manifest+json; charset=utf-8");
    c.header("Cache-Control", "public, max-age=86400");
    return c.body(
      JSON.stringify(
        {
          name: "Slipport — Local-to-Remote MCP Server Tunnel",
          short_name: "Slipport",
          description:
            "Expose local stdio MCP servers to Claude, Gemini, ChatGPT & Cursor over outbound WSS with built-in OAuth 2.1 + DCR.",
          start_url: "/",
          display: "standalone",
          background_color: "#f8f7f4",
          theme_color: "#1c1b18",
          icons: [
            { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
            { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
          ],
        },
        null,
        2
      )
    );
  });

  // SEO: robots.txt
  app.get("/robots.txt", (c) => {
    c.header("Content-Type", "text/plain; charset=utf-8");
    c.header("Cache-Control", "public, max-age=86400");
    return c.body(
      [
        "User-agent: *",
        "Allow: /",
        "Allow: /docs",
        "Allow: /llms.txt",
        "Disallow: /dashboard",
        "Disallow: /admin",
        "Disallow: /device",
        "Disallow: /login",
        "Disallow: /register",
        "Disallow: /auth/",
        "Disallow: /oauth/",
        "Disallow: /api/",
        "",
        `Sitemap: ${config.publicUrl}/sitemap.xml`,
        "",
      ].join("\n")
    );
  });

  // SEO: sitemap.xml (with Google Video Sitemap metadata)
  app.get("/sitemap.xml", (c) => {
    const base = escapeXml(config.publicUrl);
    const hasLocalVideo = config.demoVideoUrl === "/demo.webm" || config.demoVideoUrl === "/demo.mp4";
    const videoXml = hasLocalVideo
      ? `
    <video:video>
      <video:thumbnail_loc>${base}/demo-poster.webp</video:thumbnail_loc>
      <video:title>Slipport — Local-to-Remote MCP Server Tunnel Demo</video:title>
      <video:description>See how Slipport exposes local stdio MCP servers like Blender, PostgreSQL, and Filesystem to Claude, Gemini, ChatGPT, and Cursor with built-in OAuth 2.1, PKCE S256, and Dynamic Client Registration.</video:description>
      <video:content_loc>${base}${escapeXml(config.demoVideoUrl)}</video:content_loc>
      <video:duration>44</video:duration>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>`
      : "";

    c.header("Content-Type", "application/xml; charset=utf-8");
    c.header("Cache-Control", "public, max-age=3600");
    return c.body(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
  <url>
    <loc>${base}/</loc>
    <lastmod>${bootDateIso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>${videoXml}
  </url>
  <url>
    <loc>${base}/docs</loc>
    <lastmod>${bootDateIso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
</urlset>`);
  });

  // GEO / AI Search discovery: llms.txt
  app.get("/llms.txt", (c) => {
    c.header("Content-Type", "text/plain; charset=utf-8");
    c.header("Cache-Control", "public, max-age=86400");
    return c.body(`# Slipport

> Local-to-Remote Model Context Protocol (MCP) Server Tunnel with built-in OAuth 2.1, PKCE S256, Dynamic Client Registration (DCR), and zero inbound port forwarding.

Slipport lets developers expose local stdio and HTTP/SSE MCP servers (such as Blender, PostgreSQL, Filesystem, GitHub, or local HTTP services) as secure Streamable HTTP remote endpoints for Claude Web & Mobile, Google Gemini, ChatGPT, Cursor, and n8n.

## Key Links
- [Home & Overview](${config.publicUrl}/): Architecture, ngrok/cloudflared comparison, security model, and FAQ.
- [Documentation](${config.publicUrl}/docs): 60-second quickstart, CLI reference, OAuth 2.1 + Bearer token guides, quotas, and troubleshooting.

## Quickstart CLI
- \`npx slipport login\` — Authenticate local machine via browser Device Flow.
- \`npx slipport up\` — Connect outbound TLS WebSocket (port 443) and sync MCP servers from the web console.
- \`npx slipport up <slug> -- <cmd> [args...]\` — Expose a single local stdio command immediately.
- \`npx slipport up <slug> --http <url>\` — Expose a local HTTP/SSE MCP server immediately.
- \`npx slipport up --local-only\` — Run only servers defined in local \`slipport.json\`.

## Security & Protocol Standards
- Outbound-only TLS WebSocket (port 443); zero router port forwarding.
- Full OAuth 2.1 with mandatory PKCE S256, RFC 9728 Protected Resource Metadata, RFC 8414 Authorization Server Metadata, and RFC 7591 Dynamic Client Registration.
- Scoped Static Bearer Tokens for Cursor, n8n, and custom scripts.
- Free Beta: up to ${config.maxTunnelsPerUser} local MCP servers per user, ${config.rateLimitRpm} requests/min.
`);
  });

  app.get("/", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    c.header("Vary", "Cookie");
    c.header("Cache-Control", user ? "private, no-store" : "public, max-age=300, stale-while-revalidate=600");
    return c.html(renderLandingPage({ publicUrl: config.publicUrl, isLoggedIn: Boolean(user), demoVideoUrl: config.demoVideoUrl }));
  });

  app.get("/home", (c) => c.redirect("/", 301));

  app.get("/docs", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    c.header("Vary", "Cookie");
    c.header("Cache-Control", user ? "private, no-store" : "public, max-age=300, stale-while-revalidate=600");
    return c.html(renderDocsPage({ publicUrl: config.publicUrl, isLoggedIn: Boolean(user) }));
  });

  app.get("/dashboard", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login?next=/dashboard");
    c.header("Cache-Control", "private, no-store");
    return c.html(
      renderDashboardPage({
        userName: user.name,
        userEmail: user.email,
        publicUrl: config.publicUrl,
        isAdmin: isAdminEmail(user.email, config),
        maxTunnelsPerUser: config.maxTunnelsPerUser,
      })
    );
  });

  const requireUser = async (c: any) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return null;
    return user;
  };

  const isValidHttpUrl = (raw: string): boolean => {
    try {
      const u = new URL(raw);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  };

  // --- Dashboard-Managed MCP Servers CRUD (auto-syncs to connected CLI) ---
  app.get("/api/servers", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const configs = await store.listMcpConfigs(user.id);
    const disabledSlugs = await store.getRouterDisabledSlugs(user.id);
    const disabledSet = new Set(disabledSlugs.map((s) => s.toLowerCase()));
    const sessions = hub.getUserSessions(user.id);
    const aggregated = hub.getAggregatedUserServers(user.id);
    const liveMap = new Map(aggregated.map((s) => [s.slug.toLowerCase(), s]));
    const liveSlugs = [...liveMap.keys()];

    // Mask env and header values for display while returning keys
    const servers = configs.map((cfg) => {
      const live = liveMap.get(cfg.slug.toLowerCase());
      return {
        id: cfg.id,
        slug: cfg.slug,
        displayName: cfg.displayName,
        transport: cfg.transport,
        command: cfg.command,
        args: cfg.args,
        envKeys: Object.keys(cfg.env),
        targetUrl: cfg.url,
        headerKeys: Object.keys(cfg.headers),
        enabled: cfg.enabled,
        routerEnabled: !disabledSet.has(cfg.slug.toLowerCase()),
        online: Boolean(live && live.status !== "error"),
        runtimeStatus: live?.status || null,
        lastError: live?.lastError || null,
        url: `${config.publicUrl}/${cfg.slug}/mcp`,
      };
    });

    // Also surface any local-only servers registered directly by CLI that aren't in mcp_configs
    const configuredSlugs = new Set(configs.map((c) => c.slug.toLowerCase()));
    const localOnlyServers = aggregated
      .filter((s) => !configuredSlugs.has(s.slug.toLowerCase()))
      .map((s) => ({
        id: `local_${s.slug}`,
        slug: s.slug.toLowerCase(),
        displayName: s.name,
        transport: s.transport || "stdio",
        command: s.transport === "http" ? "" : "(local CLI)",
        args: [],
        envKeys: [],
        targetUrl: s.transport === "http" ? "(local CLI HTTP)" : "",
        headerKeys: [],
        enabled: true,
        routerEnabled: !disabledSet.has(s.slug.toLowerCase()),
        online: s.status !== "error",
        runtimeStatus: s.status || "running",
        lastError: s.lastError || null,
        localOnly: true,
        deviceName: s.deviceName,
        url: `${config.publicUrl}/${s.slug.toLowerCase()}/mcp`,
      }));

    const deviceName =
      sessions.length === 0
        ? null
        : sessions.length === 1
          ? sessions[0].deviceName
          : `${sessions.length} agents (${sessions.map((s) => s.deviceName).join(", ")})`;

    return c.json({
      agent: {
        connected: sessions.length > 0,
        deviceName,
        sessionCount: sessions.length,
        localOnly: sessions.length > 0 && sessions.every((s) => s.localOnly),
      },
      liveSlugs,
      routerDisabledSlugs: [...disabledSet],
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
    const rawTargetUrl = String(body.targetUrl ?? body.url ?? "").trim();
    const command = String(body.command || "").trim();
    const transport: "stdio" | "http" =
      body.transport === "http" || (!body.transport && rawTargetUrl && !command) ? "http" : "stdio";

    const args = Array.isArray(body.args) ? body.args.map((a: unknown) => String(a)) : [];
    const env: Record<string, string> = {};
    if (body.env && typeof body.env === "object") {
      for (const [k, v] of Object.entries(body.env)) {
        if (k.trim()) env[k.trim()] = String(v ?? "");
      }
    }
    const headers: Record<string, string> = {};
    if (body.headers && typeof body.headers === "object") {
      for (const [k, v] of Object.entries(body.headers)) {
        if (k.trim()) headers[k.trim()] = String(v ?? "");
      }
    }

    if (!SLUG_RE.test(slug)) {
      return c.json({ error: "Slug must be lowercase letters, numbers, or dashes (e.g. blender)." }, 400);
    }

    if (transport === "http") {
      if (!rawTargetUrl || !isValidHttpUrl(rawTargetUrl)) {
        return c.json({ error: "A valid http:// or https:// Local MCP URL is required (e.g. http://localhost:8000/mcp)." }, 400);
      }
    } else if (!command) {
      return c.json({ error: "Command is required (e.g. uvx or npx)." }, 400);
    }

    try {
      const created = await store.createMcpConfig(user.id, {
        slug,
        displayName: displayName || slug,
        transport,
        command: transport === "stdio" ? command : "",
        args: transport === "stdio" ? args : [],
        env: transport === "stdio" ? env : {},
        url: transport === "http" ? rawTargetUrl : "",
        headers: transport === "http" ? headers : {},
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

    const serverId = c.req.param("id");
    const existingConfigs = await store.listMcpConfigs(user.id);
    const existing = existingConfigs.find((cfg) => cfg.id === serverId);
    if (!existing) return c.json({ error: "not_found" }, 404);

    const body = await c.req.json().catch(() => ({}));
    const patch: Record<string, any> = {};
    if (body.slug !== undefined) {
      const slug = String(body.slug).trim().toLowerCase();
      if (!SLUG_RE.test(slug)) return c.json({ error: "Invalid slug format" }, 400);
      patch.slug = slug;
    }
    if (body.displayName !== undefined) patch.displayName = String(body.displayName).trim().slice(0, 120);

    const nextTransport: "stdio" | "http" =
      body.transport === "http" ? "http" : body.transport === "stdio" ? "stdio" : existing.transport;
    if (body.transport !== undefined) patch.transport = nextTransport;

    if (body.command !== undefined) {
      patch.command = String(body.command).trim();
    }
    if (Array.isArray(body.args)) patch.args = body.args.map((a: unknown) => String(a));

    if (body.targetUrl !== undefined || body.url !== undefined) {
      patch.url = String(body.targetUrl ?? body.url ?? "").trim();
    }

    const hasKeepEnvKeys = Array.isArray(body.keepEnvKeys);
    const hasNewEnv = Boolean(body.env && typeof body.env === "object");
    if (hasKeepEnvKeys || hasNewEnv) {
      const mergedEnv: Record<string, string> = {};
      if (hasKeepEnvKeys) {
        const keepSet = new Set(body.keepEnvKeys.map((k: unknown) => String(k).trim()).filter(Boolean));
        for (const [k, v] of Object.entries(existing.env)) {
          if (keepSet.has(k)) mergedEnv[k] = v;
        }
      }
      if (hasNewEnv) {
        for (const [k, v] of Object.entries(body.env)) {
          if (k.trim()) mergedEnv[k.trim()] = String(v ?? "");
        }
      }
      patch.env = mergedEnv;
    }

    const hasKeepHeaderKeys = Array.isArray(body.keepHeaderKeys);
    const hasNewHeaders = Boolean(body.headers && typeof body.headers === "object");
    if (hasKeepHeaderKeys || hasNewHeaders) {
      const mergedHeaders: Record<string, string> = {};
      if (hasKeepHeaderKeys) {
        const keepSet = new Set(body.keepHeaderKeys.map((k: unknown) => String(k).trim()).filter(Boolean));
        for (const [k, v] of Object.entries(existing.headers)) {
          if (keepSet.has(k)) mergedHeaders[k] = v;
        }
      }
      if (hasNewHeaders) {
        for (const [k, v] of Object.entries(body.headers)) {
          if (k.trim()) mergedHeaders[k.trim()] = String(v ?? "");
        }
      }
      patch.headers = mergedHeaders;
    }

    if (typeof body.enabled === "boolean") patch.enabled = body.enabled;

    const resultingCommand = patch.command !== undefined ? patch.command : existing.command;
    const resultingUrl = patch.url !== undefined ? patch.url : existing.url;
    if (nextTransport === "http") {
      if (!resultingUrl || !isValidHttpUrl(resultingUrl)) {
        return c.json({ error: "A valid http:// or https:// Local MCP URL is required." }, 400);
      }
    } else if (!resultingCommand) {
      return c.json({ error: "Command is required (e.g. uvx or npx)." }, 400);
    }

    try {
      const updated = await store.updateMcpConfig(user.id, serverId, patch);
      if (!updated) return c.json({ error: "not_found" }, 404);

      const synced = await syncUserConfigsToAgent(store, hub, config, user.id);
      return c.json({ server: updated, synced });
    } catch (err: any) {
      return c.json({ error: err?.message || "Failed to update server (slug may already exist)" }, 409);
    }
  });

  app.delete("/api/servers/:id", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const ok = await store.deleteMcpConfig(user.id, c.req.param("id"));
    if (!ok) return c.json({ error: "not_found" }, 404);

    const synced = await syncUserConfigsToAgent(store, hub, config, user.id);
    return c.json({ deleted: true, synced });
  });

  app.put("/api/router/servers", async (c) => {
    const user = await requireUser(c);
    if (!user) return c.json({ error: "unauthorized" }, 401);

    const body = await c.req.json().catch(() => ({}));
    let nextDisabled: string[];

    if (Array.isArray(body.disabledSlugs)) {
      nextDisabled = body.disabledSlugs.map((s: unknown) => String(s || "").trim().toLowerCase()).filter(Boolean);
    } else if (typeof body.slug === "string" && typeof body.enabled === "boolean") {
      const slug = body.slug.trim().toLowerCase();
      if (!slug) return c.json({ error: "Invalid server slug" }, 400);
      const current = await store.getRouterDisabledSlugs(user.id);
      const set = new Set(current.map((s) => s.toLowerCase()));
      if (body.enabled) {
        set.delete(slug);
      } else {
        set.add(slug);
      }
      nextDisabled = [...set];
    } else {
      return c.json({ error: "Provide { slug, enabled } or { disabledSlugs }" }, 400);
    }

    const saved = await store.setRouterDisabledSlugs(user.id, nextDisabled);
    return c.json({ ok: true, disabledSlugs: saved });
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
