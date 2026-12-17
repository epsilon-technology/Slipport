import { createConnection } from "node:net";
import type { BridgeRequestContext, BridgeResponse, McpBridge } from "./bridge.js";
import type { LocalServerConfig } from "./config.js";

interface PendingSseRpc {
  originalId: string | number | null;
  resolve: (msg: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

function normalizeSseMessages(rawText: string): any[] {
  const messages: any[] = [];
  const blocks = rawText.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    if (!block.trim()) continue;
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const joined = dataLines.join("\n").trim();
    if (!joined || joined === "[DONE]") continue;
    try {
      messages.push(JSON.parse(joined));
    } catch {
      // ignore non-JSON SSE comments/events
    }
  }
  return messages;
}

function findMatchingId(msg: any, targetId: unknown): boolean {
  if (!msg || typeof msg !== "object") return false;
  if (Array.isArray(msg)) return msg.some((m) => findMatchingId(m, targetId));
  return msg.id !== undefined && msg.id !== null && msg.id === targetId;
}

function extractForwardResponseHeaders(headers: Headers): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  const sessionId = headers.get("mcp-session-id");
  if (sessionId) out["Mcp-Session-Id"] = sessionId;
  const protoVer = headers.get("mcp-protocol-version");
  if (protoVer) out["Mcp-Protocol-Version"] = protoVer;
  return Object.keys(out).length > 0 ? out : undefined;
}

export class HttpBridge implements McpBridge {
  readonly slug: string;
  readonly name: string;
  readonly transport = "http" as const;
  private readonly cfg: LocalServerConfig;
  private readonly onStatusChange?: () => void;
  private _status: "running" | "error" = "running";
  private _lastError: string | null = null;
  private stopped = false;
  private mode: "auto" | "streamable" | "sse" = "auto";

  // Legacy HTTP+SSE (MCP 2024-11-05) state
  private sseAbort: AbortController | null = null;
  private ssePostUrl: string | null = null;
  private sseReadyPromise: Promise<string> | null = null;
  private nextInternalId = 1;
  private pendingSse = new Map<number, PendingSseRpc>();
  private cachedInitResult: unknown | null = null;
  private initializedNotified = false;

  constructor(slug: string, cfg: LocalServerConfig, onStatusChange?: () => void) {
    this.slug = slug.toLowerCase();
    this.name = cfg.name || slug;
    this.cfg = cfg;
    this.onStatusChange = onStatusChange;
  }

  get status(): "running" | "error" {
    return this._status;
  }

  get lastError(): string | null {
    return this._lastError;
  }

  private get targetUrl(): string {
    return (this.cfg.url || "").trim();
  }

  private setStatus(status: "running" | "error", errMsg: string | null): void {
    const trimmed = errMsg ? errMsg.slice(0, 380) : null;
    if (this._status === status && this._lastError === trimmed) return;
    this._status = status;
    this._lastError = trimmed;
    this.onStatusChange?.();
  }

  start(): void {
    this.stopped = false;
    this.mode = "auto";
    this.cachedInitResult = null;
    this.initializedNotified = false;

    let parsed: URL;
    try {
      parsed = new URL(this.targetUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("URL must start with http:// or https://");
      }
    } catch (err: any) {
      this.setStatus("error", `Invalid local HTTP MCP URL "${this.targetUrl}": ${err?.message || "invalid URL"}`);
      return;
    }

    this.probeTcpReachability(parsed);
  }

  stop(): void {
    this.stopped = true;
    this.closeSseStream();
  }

  private closeSseStream(): void {
    if (this.sseAbort) {
      this.sseAbort.abort();
      this.sseAbort = null;
    }
    this.ssePostUrl = null;
    this.sseReadyPromise = null;
    for (const [id, p] of this.pendingSse.entries()) {
      clearTimeout(p.timer);
      p.reject(new Error(`HTTP SSE bridge '${this.slug}' stopped`));
      this.pendingSse.delete(id);
    }
  }

  private probeTcpReachability(parsed: URL): void {
    const port = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
    const host = parsed.hostname;
    const socket = createConnection({ host, port });
    socket.setTimeout(2500);

    socket.once("connect", () => {
      socket.destroy();
      if (!this.stopped) {
        this.setStatus("running", null);
      }
    });

    socket.once("timeout", () => {
      socket.destroy();
      if (!this.stopped) {
        this.setStatus("error", `Timed out connecting to ${this.targetUrl}`);
      }
    });

    socket.once("error", (err: any) => {
      socket.destroy();
      if (!this.stopped) {
        const reason = err?.code || err?.message || "connection error";
        this.setStatus("error", `Cannot reach ${this.targetUrl} (${reason})`);
      }
    });
  }

  private buildRequestHeaders(ctxHeaders?: Record<string, string>, includeContentType = true): Record<string, string> {
    const out: Record<string, string> = {
      Accept: "application/json, text/event-stream",
    };
    if (includeContentType) {
      out["Content-Type"] = "application/json";
    }
    if (this.cfg.headers) {
      for (const [k, v] of Object.entries(this.cfg.headers)) {
        if (k.trim()) out[k.trim()] = v;
      }
    }
    if (ctxHeaders) {
      if (ctxHeaders["mcp-session-id"]) out["Mcp-Session-Id"] = ctxHeaders["mcp-session-id"];
      if (ctxHeaders["mcp-protocol-version"]) out["Mcp-Protocol-Version"] = ctxHeaders["mcp-protocol-version"];
    }
    return out;
  }

  private async ensureLegacySse(timeoutMs = 5000): Promise<string> {
    if (this.ssePostUrl && this.sseAbort && !this.sseAbort.signal.aborted) {
      return this.ssePostUrl;
    }
    if (this.sseReadyPromise) return this.sseReadyPromise;

    this.sseReadyPromise = (async () => {
      const controller = new AbortController();
      this.sseAbort = controller;
      const headers: Record<string, string> = {
        Accept: "text/event-stream",
        ...(this.cfg.headers || {}),
      };

      const res = await fetch(this.targetUrl, {
        method: "GET",
        headers,
        signal: controller.signal,
      });

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!res.ok || !contentType.includes("text/event-stream") || !res.body) {
        controller.abort();
        throw new Error(`Endpoint ${this.targetUrl} did not provide an SSE stream (HTTP ${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const endpointUrl = await new Promise<string>((resolveEndpoint, rejectEndpoint) => {
        const timer = setTimeout(() => {
          rejectEndpoint(new Error(`Timed out waiting for legacy SSE 'endpoint' event from ${this.targetUrl}`));
        }, timeoutMs);

        let endpointResolved = false;

        const processBlocks = () => {
          let sepMatch: RegExpExecArray | null;
          while ((sepMatch = /\r?\n\r?\n/.exec(buffer)) !== null) {
            const block = buffer.slice(0, sepMatch.index);
            buffer = buffer.slice(sepMatch.index + sepMatch[0].length);
            if (!block.trim()) continue;

            let eventType = "message";
            const dataLines: string[] = [];
            for (const line of block.split(/\r?\n/)) {
              if (line.startsWith("event:")) eventType = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
            }
            const data = dataLines.join("\n").trim();
            if (!data) continue;

            if (eventType === "endpoint" && !endpointResolved) {
              endpointResolved = true;
              clearTimeout(timer);
              try {
                const resolved = new URL(data, this.targetUrl).toString();
                this.ssePostUrl = resolved;
                this.mode = "sse";
                this.setStatus("running", null);
                resolveEndpoint(resolved);
              } catch (err: any) {
                rejectEndpoint(err);
              }
              continue;
            }

            if (eventType === "message") {
              try {
                const msg = JSON.parse(data);
                if (typeof msg?.id === "number" && this.pendingSse.has(msg.id)) {
                  const pending = this.pendingSse.get(msg.id)!;
                  clearTimeout(pending.timer);
                  this.pendingSse.delete(msg.id);
                  this.setStatus("running", null);
                  pending.resolve({ ...msg, id: pending.originalId });
                }
              } catch {
                // ignore malformed SSE JSON
              }
            }
          }
        };

        (async () => {
          try {
            while (!this.stopped) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              processBlocks();
            }
            if (buffer.trim()) {
              buffer += "\n\n";
              processBlocks();
            }
          } catch (err: any) {
            if (!endpointResolved) {
              clearTimeout(timer);
              rejectEndpoint(err);
            }
          } finally {
            if (!endpointResolved) {
              clearTimeout(timer);
              rejectEndpoint(new Error("SSE stream closed before emitting endpoint event"));
            }
            this.ssePostUrl = null;
            this.sseReadyPromise = null;
            this.cachedInitResult = null;
            this.initializedNotified = false;
            for (const [id, p] of this.pendingSse.entries()) {
              clearTimeout(p.timer);
              p.reject(new Error(`Legacy SSE stream closed for '${this.slug}'`));
              this.pendingSse.delete(id);
            }
          }
        })();
      });

      return endpointUrl;
    })().catch((err) => {
      this.sseReadyPromise = null;
      this.ssePostUrl = null;
      throw err;
    });

    return this.sseReadyPromise;
  }

  private async sendViaLegacySse(payload: any, timeoutMs: number): Promise<BridgeResponse> {
    const postUrl = await this.ensureLegacySse(Math.min(timeoutMs, 10_000));

    if (payload.method === "initialize" && this.cachedInitResult) {
      return {
        status: 200,
        body: { jsonrpc: "2.0", id: payload.id ?? null, result: this.cachedInitResult },
      };
    }

    if (payload.method === "notifications/initialized" && this.initializedNotified) {
      return { status: 202, body: null };
    }

    const isNotification = payload.id === undefined;
    if (isNotification) {
      if (payload.method === "notifications/initialized") {
        this.initializedNotified = true;
      }
      const res = await fetch(postUrl, {
        method: "POST",
        headers: this.buildRequestHeaders(undefined, true),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
      res.body?.cancel().catch(() => {});
      return { status: res.ok ? 202 : res.status, body: null };
    }

    const internalId = this.nextInternalId++;
    const forwarded = { ...payload, id: internalId };

    const response = await new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingSse.delete(internalId);
        reject(new Error(`Timeout waiting for local HTTP+SSE MCP '${this.slug}'`));
      }, timeoutMs);

      this.pendingSse.set(internalId, {
        originalId: payload.id,
        resolve,
        reject,
        timer,
      });

      fetch(postUrl, {
        method: "POST",
        headers: this.buildRequestHeaders(undefined, true),
        body: JSON.stringify(forwarded),
        signal: AbortSignal.timeout(timeoutMs),
      })
        .then(async (res) => {
          if (!res.ok) {
            const text = await res.text().catch(() => "");
            const pending = this.pendingSse.get(internalId);
            if (pending) {
              clearTimeout(pending.timer);
              this.pendingSse.delete(internalId);
              pending.reject(new Error(`HTTP ${res.status} from ${postUrl}: ${text.slice(0, 200)}`));
            }
            return;
          }
          res.body?.cancel().catch(() => {});
        })
        .catch((err) => {
          const pending = this.pendingSse.get(internalId);
          if (pending) {
            clearTimeout(pending.timer);
            this.pendingSse.delete(internalId);
            pending.reject(err instanceof Error ? err : new Error(String(err)));
          }
        });
    });

    if (payload.method === "initialize" && response?.result) {
      this.cachedInitResult = response.result;
    }

    return { status: 200, body: response };
  }

  private async readSsePostResponse(res: Response, payload: any): Promise<unknown> {
    if (!res.body) return null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const allMessages: any[] = [];
    const expectedId = !Array.isArray(payload) && payload?.id !== undefined ? payload.id : undefined;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sepMatch: RegExpExecArray | null;
        while ((sepMatch = /\r?\n\r?\n/.exec(buffer)) !== null) {
          const chunkBlock = buffer.slice(0, sepMatch.index + sepMatch[0].length);
          buffer = buffer.slice(sepMatch.index + sepMatch[0].length);
          const msgs = normalizeSseMessages(chunkBlock);
          for (const m of msgs) {
            allMessages.push(m);
            if (expectedId !== undefined && findMatchingId(m, expectedId)) {
              await reader.cancel().catch(() => {});
              return m;
            }
          }
        }
      }
      if (buffer.trim()) {
        const tailMsgs = normalizeSseMessages(buffer + "\n\n");
        for (const m of tailMsgs) {
          allMessages.push(m);
          if (expectedId !== undefined && findMatchingId(m, expectedId)) {
            return m;
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    if (allMessages.length === 0) return null;
    if (Array.isArray(payload)) return allMessages;
    return allMessages[allMessages.length - 1];
  }

  async sendRpc(payload: unknown, timeoutMs = 45_000, ctx?: BridgeRequestContext): Promise<BridgeResponse> {
    if (!this.targetUrl) {
      this.setStatus("error", "Missing local HTTP MCP URL");
      return {
        status: 500,
        body: { jsonrpc: "2.0", error: { code: -32000, message: "Missing local HTTP MCP URL" }, id: null },
      };
    }

    if (ctx?.method === "DELETE") {
      if (this.mode === "sse") {
        this.closeSseStream();
        return { status: 204, body: null };
      }
      try {
        const res = await fetch(this.targetUrl, {
          method: "DELETE",
          headers: this.buildRequestHeaders(ctx?.headers, false),
          signal: AbortSignal.timeout(Math.min(timeoutMs, 10_000)),
        });
        res.body?.cancel().catch(() => {});
        const respHeaders = extractForwardResponseHeaders(res.headers);
        return { status: res.status === 405 ? 204 : res.status, headers: respHeaders, body: null };
      } catch (err: any) {
        this.setStatus("error", `HTTP DELETE error: ${err?.message || err}`);
        return { status: 502, body: { jsonrpc: "2.0", error: { code: -32000, message: err?.message || "Local HTTP error" }, id: null } };
      }
    }

    if (!payload || typeof payload !== "object") {
      return {
        status: 400,
        body: { jsonrpc: "2.0", error: { code: -32600, message: "Invalid Request" }, id: null },
      };
    }

    if (this.mode === "sse") {
      try {
        return await this.sendViaLegacySse(payload, timeoutMs);
      } catch (err: any) {
        this.setStatus("error", err?.message || "Legacy SSE connection failed");
        throw err;
      }
    }

    try {
      const res = await fetch(this.targetUrl, {
        method: "POST",
        headers: this.buildRequestHeaders(ctx?.headers, true),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      // Auto-detect Legacy HTTP+SSE servers (e.g. GET /sse returning event: endpoint)
      if (this.mode === "auto" && (res.status === 404 || res.status === 405)) {
        const originalStatus = res.status;
        const originalHeaders = extractForwardResponseHeaders(res.headers);
        const originalText = await res.text().catch(() => "");
        try {
          return await this.sendViaLegacySse(payload, timeoutMs);
        } catch {
          // Not a legacy SSE server — return original HTTP response
          let parsedBody: unknown = null;
          try {
            parsedBody = originalText ? JSON.parse(originalText) : null;
          } catch {
            parsedBody = {
              jsonrpc: "2.0",
              error: { code: -32000, message: originalText.slice(0, 400) || `Local HTTP MCP returned ${originalStatus}` },
              id: (payload as any)?.id ?? null,
            };
          }
          return { status: originalStatus, headers: originalHeaders, body: parsedBody };
        }
      }

      if (res.status < 500) {
        this.setStatus("running", null);
        if (res.status < 400 && this.mode === "auto") {
          this.mode = "streamable";
        }
      } else {
        this.setStatus("error", `Local HTTP MCP returned HTTP ${res.status}`);
      }

      const respHeaders = extractForwardResponseHeaders(res.headers);

      if (res.status === 202 || res.status === 204) {
        res.body?.cancel().catch(() => {});
        return { status: res.status, headers: respHeaders, body: null };
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("text/event-stream")) {
        const body = await this.readSsePostResponse(res, payload);
        if (body === null) {
          return { status: res.ok ? 202 : res.status, headers: respHeaders, body: null };
        }
        return { status: res.status, headers: respHeaders, body };
      }

      const rawText = await res.text();
      if (!rawText.trim()) {
        return { status: res.ok ? 202 : res.status, headers: respHeaders, body: null };
      }

      try {
        const json = JSON.parse(rawText);
        return { status: res.status, headers: respHeaders, body: json };
      } catch {
        return {
          status: res.status,
          headers: respHeaders,
          body: {
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: rawText.slice(0, 400) || `Non-JSON response (HTTP ${res.status})`,
            },
            id: (payload as any)?.id ?? null,
          },
        };
      }
    } catch (err: any) {
      const causeCode = err?.cause?.code || err?.code;
      const msg = causeCode
        ? `Cannot reach ${this.targetUrl} (${causeCode})`
        : err?.message || `HTTP request to ${this.targetUrl} failed`;
      this.setStatus("error", msg);
      throw new Error(msg);
    }
  }
}
