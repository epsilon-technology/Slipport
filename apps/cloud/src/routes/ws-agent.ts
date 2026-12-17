import type { IncomingMessage, Server } from "node:http";
import { WebSocketServer, type WebSocket, type RawData } from "ws";
import { AgentToCloudMessageSchema, type ManagedServerSpec } from "@mcp-relay/protocol";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";

export function attachAgentWebSocketServer(
  server: Server,
  store: Store,
  config: AppConfig,
  hub: TunnelHub
): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", async (req: IncomingMessage, socket, head) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname !== "/agent/connect") {
      socket.destroy();
      return;
    }

    const authHeader = String(req.headers.authorization || "");
    const rawKey = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : url.searchParams.get("key") || "";

    if (!rawKey) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const verified = await store.verifyAgentKey(rawKey);
    if (!verified) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      handleAgentConnection(ws, verified.userId, store, config, hub);
    });
  });

  return wss;
}

function handleAgentConnection(
  ws: WebSocket,
  userId: string,
  store: Store,
  config: AppConfig,
  hub: TunnelHub
): void {
  let initialSynced = false;

  ws.on("message", async (raw: RawData) => {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw.toString("utf8"));
    } catch {
      hub.send(ws, { type: "error", code: "BAD_JSON", message: "Invalid JSON frame" });
      return;
    }

    const parsed = AgentToCloudMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      hub.send(ws, { type: "error", code: "BAD_FRAME", message: "Invalid tunnel protocol message" });
      return;
    }

    const msg = parsed.data;
    if (msg.type === "register") {
      const existingOtherSlugs = new Set(
        hub
          .getUserSessions(userId)
          .filter((s) => s.ws !== ws)
          .flatMap((s) => [...s.servers.keys()])
      );
      const remainingBudget = Math.max(0, config.maxTunnelsPerUser - existingOtherSlugs.size);
      const allowedServers: typeof msg.servers = [];
      for (const srv of msg.servers) {
        const slug = srv.slug.toLowerCase();
        if (existingOtherSlugs.has(slug) || allowedServers.length < remainingBudget) {
          allowedServers.push(srv);
        }
      }

      const localOnly = Boolean(msg.localOnly);
      hub.registerSession(userId, msg.deviceName, ws, allowedServers, localOnly);
      const aggregated = hub.getAggregatedUserServers(userId);
      await store.upsertUserTunnels(userId, msg.deviceName, aggregated);

      hub.send(ws, {
        type: "registered",
        userId,
        publicUrl: config.publicUrl,
        endpoints: allowedServers.map((s) => ({
          slug: s.slug.toLowerCase(),
          url: `${config.publicUrl}/${s.slug.toLowerCase()}/mcp`,
        })),
      });

      // Push dashboard-managed configs to the CLI on first registration
      if (!initialSynced && !localOnly) {
        initialSynced = true;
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
        hub.send(ws, { type: "sync_servers", servers: specs });
      }
      return;
    }

    hub.handleAgentMessage(userId, msg, ws);
  });

  ws.on("close", async () => {
    const removed = hub.unregisterSession(userId, ws);
    if (removed) {
      const remaining = hub.getAggregatedUserServers(userId);
      if (remaining.length > 0) {
        await store.upsertUserTunnels(userId, remaining[0].deviceName, remaining);
      } else {
        await store.markUserTunnelsOffline(userId);
      }
    }
  });
}
