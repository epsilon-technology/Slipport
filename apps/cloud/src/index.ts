import type { Server } from "node:http";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { loadConfig, type AppConfig } from "./config.js";
import { MemoryStore, PostgresStore, type Store } from "./db/store.js";
import { TunnelHub } from "./core/tunnel-hub.js";
import { SlidingWindowRateLimiter } from "./core/rate-limit.js";
import { createAuthRoutes } from "./routes/auth.js";
import { createOAuthRoutes } from "./routes/oauth.js";
import { createDashboardRoutes } from "./routes/dashboard.js";
import { createAdminRoutes } from "./routes/admin.js";
import { createMcpRoutes } from "./routes/mcp.js";
import { attachAgentWebSocketServer } from "./routes/ws-agent.js";

export async function startCloudServer(overrideConfig?: Partial<AppConfig>) {
  const config: AppConfig = { ...loadConfig(), ...overrideConfig };
  const store: Store =
    config.storageMode === "postgres" && config.databaseUrl
      ? new PostgresStore(config.databaseUrl, config.envEncryptionKey)
      : new MemoryStore();

  await store.init();

  const hub = new TunnelHub();
  const rateLimiter = new SlidingWindowRateLimiter(config.rateLimitRpm);
  const app = new Hono();

  app.route("/", createAuthRoutes(store, config));
  app.route("/", createOAuthRoutes(store, config));
  app.route("/", createDashboardRoutes(store, config, hub));
  app.route("/", createAdminRoutes(store, config, hub));
  app.route("/", createMcpRoutes(store, config, hub, rateLimiter));

  const server = serve({
    fetch: app.fetch,
    port: config.port,
  }) as unknown as Server;

  const wss = attachAgentWebSocketServer(server, store, config, hub);

  const shutdown = async () => {
    hub.close();
    wss.close();
    server.close();
    await store.close();
  };

  return { server, wss, store, hub, config, shutdown };
}

const isMain = process.argv[1]?.endsWith("index.js") || process.argv[1]?.endsWith("index.ts");
if (isMain) {
  startCloudServer()
    .then(({ config }) => {
      console.log(`[slipport-cloud] Listening on :${config.port} (${config.publicUrl}) [storage=${config.storageMode}]`);
    })
    .catch((err) => {
      console.error("[slipport-cloud] Failed to start:", err);
      process.exit(1);
    });
}
