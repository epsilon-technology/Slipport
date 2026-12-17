import { hostname } from "node:os";
import WebSocket from "ws";
import {
  CloudToAgentMessageSchema,
  type AgentToCloudMessage,
  type ManagedServerSpec,
  type RegisteredServer,
} from "./protocol.js";
import type { McpBridge } from "./bridge.js";
import { HttpBridge } from "./http-bridge.js";
import { StdioBridge } from "./stdio-bridge.js";

export interface TunnelClientOptions {
  cloudUrl: string;
  agentKey: string;
  deviceName?: string;
  localOnly?: boolean;
  bridges: Map<string, McpBridge>;
  onRegistered?: (endpoints: Array<{ slug: string; url: string }>) => void;
  onSynced?: (activeSlugs: string[]) => void;
}

interface ManagedEntry {
  signature: string;
  bridge: McpBridge;
}

export class TunnelClient {
  private readonly opts: TunnelClientOptions;
  private managed = new Map<string, ManagedEntry>();
  private ws: WebSocket | null = null;
  private stopped = false;
  private attempt = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private statusDebounce: NodeJS.Timeout | null = null;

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
    if (this.statusDebounce) clearTimeout(this.statusDebounce);
    if (this.ws) {
      this.ws.close(1000, "CLI stopped");
      this.ws = null;
    }
    for (const bridge of this.opts.bridges.values()) {
      bridge.stop();
    }
    for (const entry of this.managed.values()) {
      entry.bridge.stop();
    }
    this.managed.clear();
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

  private getAllActiveBridges(): Map<string, McpBridge> {
    const merged = new Map<string, McpBridge>();
    for (const [slug, b] of this.opts.bridges.entries()) {
      merged.set(slug.toLowerCase(), b);
    }
    for (const [slug, entry] of this.managed.entries()) {
      merged.set(slug.toLowerCase(), entry.bridge);
    }
    return merged;
  }

  private scheduleStatusPush(): void {
    if (this.statusDebounce) clearTimeout(this.statusDebounce);
    this.statusDebounce = setTimeout(() => this.sendRegister(), 120);
  }

  private sendRegister(): void {
    const active = this.getAllActiveBridges();
    const servers: RegisteredServer[] = [...active.values()].map((b) => ({
      slug: b.slug,
      name: b.name,
      transport: b.transport,
      status: b.status,
      lastError: b.lastError,
    }));

    this.send({
      type: "register",
      deviceName: this.opts.deviceName || hostname(),
      servers,
      localOnly: Boolean(this.opts.localOnly),
    });
  }

  private specSignature(spec: ManagedServerSpec): string {
    return JSON.stringify([
      spec.transport,
      spec.name,
      spec.command,
      spec.args,
      spec.env,
      spec.url,
      spec.headers,
    ]);
  }

  private applyServerSync(specs: ManagedServerSpec[]): void {
    if (this.opts.localOnly) return;

    const desired = new Map<string, ManagedServerSpec>();
    for (const s of specs) {
      if (s.enabled) desired.set(s.slug.toLowerCase(), s);
    }

    for (const [slug, entry] of [...this.managed.entries()]) {
      const next = desired.get(slug);
      const nextSig = next ? this.specSignature(next) : "";
      if (!next || nextSig !== entry.signature) {
        console.log(`[slipport:sync] Stopping "${slug}"`);
        entry.bridge.stop();
        this.managed.delete(slug);
      }
    }

    for (const [slug, spec] of desired.entries()) {
      if (this.managed.has(slug)) continue;
      const sig = this.specSignature(spec);
      let bridge: McpBridge;
      if (spec.transport === "http") {
        console.log(`[slipport:sync] Connecting HTTP "${slug}" -> ${spec.url}`);
        bridge = new HttpBridge(
          slug,
          {
            name: spec.name,
            transport: "http",
            url: spec.url,
            headers: spec.headers,
          },
          () => this.scheduleStatusPush()
        );
      } else {
        console.log(`[slipport:sync] Starting "${slug}" -> ${spec.command} ${spec.args.join(" ")}`.trim());
        bridge = new StdioBridge(
          slug,
          {
            name: spec.name,
            transport: "stdio",
            command: spec.command,
            args: spec.args,
            env: spec.env,
          },
          () => this.scheduleStatusPush()
        );
      }
      bridge.start();
      this.managed.set(slug, { signature: sig, bridge });
    }

    this.sendRegister();
    this.opts.onSynced?.([...this.getAllActiveBridges().keys()]);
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
      this.sendRegister();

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

      if (msg.type === "sync_servers") {
        this.applyServerSync(msg.servers);
        return;
      }

      if (msg.type === "mcp_request") {
        const bridge = this.getAllActiveBridges().get(msg.slug.toLowerCase());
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
          const result = await bridge.sendRpc(msg.body, 45_000, {
            method: msg.method,
            headers: msg.headers,
          });
          this.send({
            type: "mcp_response",
            reqId: msg.reqId,
            status: result.status,
            headers: result.headers,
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

    ws.on("close", (code, reasonBuf) => {
      if (this.pingTimer) clearInterval(this.pingTimer);
      if (this.stopped) return;
      const reason = reasonBuf?.toString("utf8") || "";
      if (code === 4001 || code === 4003) {
        console.error(`[slipport] Connection closed by gateway (${code}): ${reason || "disconnected"}`);
        this.stop();
        return;
      }
      this.scheduleReconnect();
    });

    ws.on("error", () => {
      // 'close' event handles reconnect
    });
  }

  private scheduleReconnect(): void {
    const delayMs = Math.min(15_000, 1000 * Math.pow(2, this.attempt++));
    console.log(`[slipport] Disconnected. Reconnecting in ${Math.round(delayMs / 1000)}s...`);
    this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
  }
}
