import type WebSocket from "ws";
import type {
  AgentToCloudMessage,
  CloudToAgentMessage,
  ManagedServerSpec,
  RegisteredServer,
} from "@mcp-relay/protocol";
import { randomId } from "./crypto.js";

export interface TunnelSession {
  userId: string;
  deviceName: string;
  ws: WebSocket;
  servers: Map<string, RegisteredServer>;
  localOnly: boolean;
  connectedAt: number;
  lastHeartbeatAt: number;
}

interface PendingRequest {
  resolve: (res: { status: number; headers?: Record<string, string>; body: unknown }) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface Waiter {
  resolve: (session: TunnelSession) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export class TunnelHub {
  private sessions = new Map<string, TunnelSession>();
  private pending = new Map<string, PendingRequest>();
  private reconnectWaiters = new Map<string, Waiter[]>();
  private heartbeatInterval: NodeJS.Timeout;

  constructor() {
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      for (const [userId, session] of this.sessions.entries()) {
        if (now - session.lastHeartbeatAt > 75_000) {
          session.ws.terminate();
          this.sessions.delete(userId);
          continue;
        }
        if (session.ws.readyState === session.ws.OPEN) {
          this.send(session.ws, { type: "ping", ts: now });
        }
      }
    }, 25_000);
    this.heartbeatInterval.unref();
  }

  registerSession(
    userId: string,
    deviceName: string,
    ws: WebSocket,
    servers: RegisteredServer[],
    localOnly = false
  ): TunnelSession {
    const existing = this.sessions.get(userId);
    if (existing && existing.ws !== ws && existing.ws.readyState === existing.ws.OPEN) {
      existing.ws.close(4000, "Replaced by newer tunnel connection");
    }

    const serverMap = new Map<string, RegisteredServer>();
    for (const s of servers) {
      serverMap.set(s.slug.toLowerCase(), s);
    }

    const session: TunnelSession = {
      userId,
      deviceName,
      ws,
      servers: serverMap,
      localOnly,
      connectedAt: existing?.ws === ws ? existing.connectedAt : Date.now(),
      lastHeartbeatAt: Date.now(),
    };
    this.sessions.set(userId, session);

    const waiters = this.reconnectWaiters.get(userId);
    if (waiters) {
      this.reconnectWaiters.delete(userId);
      for (const w of waiters) {
        clearTimeout(w.timer);
        w.resolve(session);
      }
    }

    return session;
  }

  pushServerSync(userId: string, servers: ManagedServerSpec[]): boolean {
    const session = this.sessions.get(userId);
    if (!session || session.ws.readyState !== session.ws.OPEN || session.localOnly) {
      return false;
    }
    this.send(session.ws, {
      type: "sync_servers",
      servers,
    });
    return true;
  }

  unregisterSession(userId: string, ws: WebSocket): boolean {
    const existing = this.sessions.get(userId);
    if (existing && existing.ws === ws) {
      this.sessions.delete(userId);
      return true;
    }
    return false;
  }

  getSession(userId: string): TunnelSession | undefined {
    return this.sessions.get(userId);
  }

  listSessions(): TunnelSession[] {
    return [...this.sessions.values()];
  }

  disconnectUser(userId: string, reason = "Disconnected by administrator"): boolean {
    const session = this.sessions.get(userId);
    if (!session) return false;
    this.sessions.delete(userId);
    if (session.ws.readyState === session.ws.OPEN || session.ws.readyState === session.ws.CONNECTING) {
      session.ws.close(4001, reason);
    }
    return true;
  }

  handleAgentMessage(userId: string, msg: AgentToCloudMessage): void {
    const session = this.sessions.get(userId);
    if (session) {
      session.lastHeartbeatAt = Date.now();
    }

    if (msg.type === "ping" && session) {
      this.send(session.ws, { type: "pong", ts: msg.ts });
      return;
    }

    if (msg.type === "pong") {
      return;
    }

    if (msg.type === "mcp_response") {
      const pending = this.pending.get(msg.reqId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(msg.reqId);
      pending.resolve({
        status: msg.status,
        headers: msg.headers,
        body: msg.body,
      });
    }
  }

  private waitForSession(userId: string, graceMs = 4000): Promise<TunnelSession | null> {
    const existing = this.sessions.get(userId);
    if (existing && existing.ws.readyState === existing.ws.OPEN) {
      return Promise.resolve(existing);
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const list = (this.reconnectWaiters.get(userId) || []).filter((w) => w.timer !== timer);
        if (list.length === 0) this.reconnectWaiters.delete(userId);
        else this.reconnectWaiters.set(userId, list);
        resolve(null);
      }, graceMs);

      const list = this.reconnectWaiters.get(userId) || [];
      list.push({
        resolve: (s) => resolve(s),
        reject: () => resolve(null),
        timer,
      });
      this.reconnectWaiters.set(userId, list);
    });
  }

  async forwardMcpRequest(params: {
    userId: string;
    slug: string;
    method: string;
    headers?: Record<string, string>;
    body: unknown;
    timeoutMs?: number;
  }): Promise<{ status: number; headers?: Record<string, string>; body: unknown }> {
    const session = await this.waitForSession(params.userId, 3000);
    if (!session || session.ws.readyState !== session.ws.OPEN) {
      return {
        status: 503,
        body: {
          jsonrpc: "2.0",
          error: {
            code: -32001,
            message: "Local Slipport agent is offline. Start it with `npx slipport up`.",
          },
          id: null,
        },
      };
    }

    const normalizedSlug = params.slug.toLowerCase();
    if (!session.servers.has(normalizedSlug)) {
      return {
        status: 404,
        body: {
          jsonrpc: "2.0",
          error: {
            code: -32004,
            message: `MCP server '${params.slug}' is not active on the connected local agent.`,
          },
          id: null,
        },
      };
    }

    const reqId = randomId("req", 12);
    const timeoutMs = params.timeoutMs ?? 60_000;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        resolve({
          status: 504,
          body: {
            jsonrpc: "2.0",
            error: {
              code: -32002,
              message: "Timed out waiting for local MCP server response.",
            },
            id: null,
          },
        });
      }, timeoutMs);

      this.pending.set(reqId, { resolve, reject, timer });

      this.send(session.ws, {
        type: "mcp_request",
        reqId,
        slug: normalizedSlug,
        method: params.method,
        headers: params.headers,
        body: params.body,
      });
    });
  }

  send(ws: WebSocket, msg: CloudToAgentMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  close(): void {
    clearInterval(this.heartbeatInterval);
    for (const session of this.sessions.values()) {
      session.ws.close(1001, "Server shutting down");
    }
    this.sessions.clear();
  }
}
