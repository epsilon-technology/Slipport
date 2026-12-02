import { hostname } from "node:os";
import WebSocket from "ws";
import {
  CloudToAgentMessageSchema,
  type AgentToCloudMessage,
  type RegisteredServer,
} from "@mcp-relay/protocol";
import type { StdioBridge } from "./stdio-bridge.js";

export interface TunnelClientOptions {
  cloudUrl: string;
  agentKey: string;
  deviceName?: string;
  bridges: Map<string, StdioBridge>;
  onRegistered?: (endpoints: Array<{ slug: string; url: string }>) => void;
}

export class TunnelClient {
  private readonly opts: TunnelClientOptions;
  private ws: WebSocket | null = null;
  private stopped = false;
  private attempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;

  constructor(opts: TunnelClientOptions) {
    this.opts = opts;
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.close(1000, "CLI stopped");
      this.ws = null;
    }
    for (const bridge of this.opts.bridges.values()) {
      bridge.stop();
    }
  }

  private getWsUrl(): string {
    const base = this.opts.cloudUrl.replace(/\/+$/, "");
    const wsBase = base.replace(/^http:/, "ws:").replace(/^https:/, "wss:");
    return `${wsBase}/agent/connect`;
  }

  private send(msg: AgentToCloudMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private connect(): void {
    if (this.stopped) return;
    const wsUrl = this.getWsUrl();

    const ws = new WebSocket(wsUrl, {
      headers: {
        Authorization: `Bearer ${this.opts.agentKey}`,
      },
    });
    this.ws = ws;

    ws.on("open", () => {
      this.attempt = 0;
      const servers: RegisteredServer[] = [...this.opts.bridges.values()].map((b) => ({
        slug: b.slug,
        name: b.name,
      }));

      this.send({
        type: "register",
        deviceName: this.opts.deviceName || hostname(),
        servers,
      });

      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        this.send({ type: "ping", ts: Date.now() });
      }, 25_000);
      this.pingTimer.unref();
    });

    ws.on("message", async (raw) => {
      let json: unknown;
      try {
        json = JSON.parse(raw.toString("utf8"));
      } catch {
        return;
      }

      const parsed = CloudToAgentMessageSchema.safeParse(json);
      if (!parsed.success) return;
      const msg = parsed.data;

      if (msg.type === "ping") {
        this.send({ type: "pong", ts: msg.ts });
        return;
      }

      if (msg.type === "registered") {
        this.opts.onRegistered?.(msg.endpoints);
        return;
      }

      if (msg.type === "mcp_request") {
        const bridge = this.opts.bridges.get(msg.slug.toLowerCase());
        if (!bridge) {
          this.send({
            type: "mcp_response",
            reqId: msg.reqId,
            status: 404,
            body: {
              jsonrpc: "2.0",
              error: { code: -32004, message: `Unknown local MCP server: ${msg.slug}` },
              id: null,
            },
          });
          return;
        }

        try {
          const result = await bridge.sendRpc(msg.body);
          this.send({
            type: "mcp_response",
            reqId: msg.reqId,
            status: result.status,
            body: result.body,
          });
        } catch (err: any) {
          this.send({
            type: "mcp_response",
            reqId: msg.reqId,
            status: 500,
            body: {
              jsonrpc: "2.0",
              error: { code: -32000, message: err?.message || "Local MCP execution error" },
              id: (msg.body as any)?.id ?? null,
            },
          });
        }
      }
    });

    ws.on("close", () => {
      if (this.pingTimer) clearInterval(this.pingTimer);
      if (this.stopped) return;
      this.scheduleReconnect();
    });

    ws.on("error", () => {
      // 'close' event handles reconnect
    });
  }

  private scheduleReconnect(): void {
    const delayMs = Math.min(15_000, 1000 * Math.pow(2, this.attempt++));
    console.log(`[mcp-relay] Disconnected. Reconnecting in ${Math.round(delayMs / 1000)}s...`);
    this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
  }
}
