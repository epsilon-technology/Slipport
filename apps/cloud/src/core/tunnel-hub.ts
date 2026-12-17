import type WebSocket from "ws";
import type {
  AgentToCloudMessage,
  CloudToAgentMessage,
  ManagedServerSpec,
  RegisteredServer,
} from "@mcp-relay/protocol";
import { randomId } from "./crypto.js";

export interface TunnelSession {
  sessionId: string;
  userId: string;
  deviceName: string;
  ws: WebSocket;
  servers: Map<string, RegisteredServer>;
  localOnly: boolean;
  connectedAt: number;
  lastHeartbeatAt: number;
}

interface PendingRequest {
  sessionId: string;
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
  private sessionsByUser = new Map<string, Map<string, TunnelSession>>();
  private sessionByWs = new Map<WebSocket, TunnelSession>();
  private pending = new Map<string, PendingRequest>();
  private reconnectWaiters = new Map<string, Waiter[]>();
  private heartbeatInterval: NodeJS.Timeout;

  constructor() {
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();
      for (const session of [...this.sessionByWs.values()]) {
        if (now - session.lastHeartbeatAt > 75_000) {
          this.removeSession(session);
          session.ws.terminate();
          continue;
        }
        if (session.ws.readyState === session.ws.OPEN) {
          this.send(session.ws, { type: "ping", ts: now });
        }
      }
    }, 25_000);
    this.heartbeatInterval.unref();
  }

  private removeSession(session: TunnelSession): void {
    this.sessionByWs.delete(session.ws);
    const userSessions = this.sessionsByUser.get(session.userId);
    if (userSessions) {
      userSessions.delete(session.sessionId);
      if (userSessions.size === 0) {
        this.sessionsByUser.delete(session.userId);
      }
    }
    for (const [reqId, p] of this.pending.entries()) {
      if (p.sessionId === session.sessionId) {
        clearTimeout(p.timer);
        this.pending.delete(reqId);
        p.resolve({
          status: 503,
          body: {
            jsonrpc: "2.0",
            error: {
              code: -32001,
              message: "Local Slipport agent disconnected before responding.",
            },
            id: null,
          },
        });
      }
    }
  }

  registerSession(
    userId: string,
    deviceName: string,
    ws: WebSocket,
    servers: RegisteredServer[],
    localOnly = false
  ): TunnelSession {
    const serverMap = new Map<string, RegisteredServer>();
    for (const s of servers) {
      serverMap.set(s.slug.toLowerCase(), s);
    }

    const existingForWs = this.sessionByWs.get(ws);
    let session: TunnelSession;
    if (existingForWs && existingForWs.userId === userId) {
      existingForWs.deviceName = deviceName;
      existingForWs.servers = serverMap;
      existingForWs.localOnly = localOnly;
      existingForWs.lastHeartbeatAt = Date.now();
      session = existingForWs;
    } else {
      const sessionId = randomId("tunws", 8);
      session = {
        sessionId,
        userId,
        deviceName,
        ws,
        servers: serverMap,
        localOnly,
        connectedAt: Date.now(),
        lastHeartbeatAt: Date.now(),
      };
      this.sessionByWs.set(ws, session);
      let userMap = this.sessionsByUser.get(userId);
      if (!userMap) {
        userMap = new Map();
        this.sessionsByUser.set(userId, userMap);
      }
      userMap.set(sessionId, session);
    }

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
    const userSessions = this.sessionsByUser.get(userId);
    if (!userSessions) return false;
    let pushed = false;
    for (const session of userSessions.values()) {
      if (session.ws.readyState === session.ws.OPEN && !session.localOnly) {
        this.send(session.ws, {
          type: "sync_servers",
          servers,
        });
        pushed = true;
      }
    }
    return pushed;
  }

  unregisterSession(userId: string, ws: WebSocket): boolean {
    const session = this.sessionByWs.get(ws);
    if (session && session.userId === userId) {
      this.removeSession(session);
      return true;
    }
    return false;
  }

  getUserSessions(userId: string): TunnelSession[] {
    const userMap = this.sessionsByUser.get(userId);
    if (!userMap) return [];
    return [...userMap.values()].filter((s) => s.ws.readyState === s.ws.OPEN);
  }

  getSession(userId: string): TunnelSession | undefined {
    const open = this.getUserSessions(userId);
    return open.length > 0 ? open[open.length - 1] : undefined;
  }

  getAggregatedUserServers(userId: string): Array<RegisteredServer & { deviceName: string }> {
    const open = this.getUserSessions(userId).sort((a, b) => a.connectedAt - b.connectedAt);
    const merged = new Map<string, RegisteredServer & { deviceName: string }>();
    for (const sess of open) {
      for (const [slug, srv] of sess.servers.entries()) {
        const prev = merged.get(slug);
        if (!prev || prev.status === "error" || srv.status !== "error") {
          merged.set(slug, { ...srv, deviceName: sess.deviceName });
        }
      }
    }
    return [...merged.values()];
  }

  listSessions(): TunnelSession[] {
    return [...this.sessionByWs.values()].filter((s) => s.ws.readyState === s.ws.OPEN);
  }

  disconnectUser(userId: string, reason = "Disconnected by administrator"): boolean {
    const userMap = this.sessionsByUser.get(userId);
    if (!userMap || userMap.size === 0) return false;
    const list = [...userMap.values()];
    for (const session of list) {
      this.removeSession(session);
      if (session.ws.readyState === session.ws.OPEN || session.ws.readyState === session.ws.CONNECTING) {
        session.ws.close(4001, reason);
      }
    }
    return true;
  }

  handleAgentMessage(userId: string, msg: AgentToCloudMessage, ws?: WebSocket): void {
    const session = (ws ? this.sessionByWs.get(ws) : undefined) || this.getSession(userId);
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
    const existing = this.getSession(userId);
    if (existing) {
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

  private findSessionForSlug(userId: string, normalizedSlug: string): TunnelSession | null {
    const sessions = this.getUserSessions(userId).filter((s) => s.servers.has(normalizedSlug));
    if (sessions.length === 0) return null;
    const healthy = sessions.filter((s) => s.servers.get(normalizedSlug)?.status !== "error");
    const candidates = healthy.length > 0 ? healthy : sessions;
    candidates.sort((a, b) => b.connectedAt - a.connectedAt);
    return candidates[0];
  }

  async forwardMcpRequest(params: {
    userId: string;
    slug: string;
    method: string;
    headers?: Record<string, string>;
    body: unknown;
    timeoutMs?: number;
  }): Promise<{ status: number; headers?: Record<string, string>; body: unknown }> {
    const firstAvailable = await this.waitForSession(params.userId, 3000);
    if (!firstAvailable) {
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
    const session = this.findSessionForSlug(params.userId, normalizedSlug);
    if (!session || session.ws.readyState !== session.ws.OPEN) {
      return {
        status: 404,
        body: {
          jsonrpc: "2.0",
          error: {
            code: -32004,
            message: `MCP server '${params.slug}' is not active on any connected local agent.`,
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

      this.pending.set(reqId, { sessionId: session.sessionId, resolve, reject, timer });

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
    for (const session of [...this.sessionByWs.values()]) {
      session.ws.close(1001, "Server shutting down");
    }
    this.sessionsByUser.clear();
    this.sessionByWs.clear();
  }
}
