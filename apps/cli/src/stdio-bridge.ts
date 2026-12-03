import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { LocalServerConfig } from "./config.js";

interface PendingRpc {
  originalId: string | number | null;
  resolve: (msg: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

export class StdioBridge {
  readonly slug: string;
  readonly name: string;
  private readonly cfg: LocalServerConfig;
  private readonly onStatusChange?: () => void;
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buffer = "";
  private nextInternalId = 1;
  private pending = new Map<number, PendingRpc>();
  private cachedInitResult: unknown | null = null;
  private _status: "running" | "error" = "running";
  private _lastError: string | null = null;
  private stopping = false;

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

  private setStatus(status: "running" | "error", errMsg: string | null): void {
    const trimmed = errMsg ? errMsg.slice(0, 380) : null;
    if (this._status === status && this._lastError === trimmed) return;
    this._status = status;
    this._lastError = trimmed;
    this.onStatusChange?.();
  }

  start(): void {
    if (this.proc && !this.proc.killed) return;
    this.stopping = false;
    this._status = "running";
    this._lastError = null;

    const isWin = process.platform === "win32";
    const child = spawn(this.cfg.command, this.cfg.args || [], {
      env: { ...process.env, ...(this.cfg.env || {}) },
      stdio: ["pipe", "pipe", "pipe"],
      shell: isWin && (this.cfg.command === "npx" || this.cfg.command === "uvx"),
    });

    this.proc = child;
    this.buffer = "";
    this.cachedInitResult = null;
    let lastStderr = "";

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => this.onStdout(chunk));

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      const line = chunk.trim();
      if (line) {
        lastStderr = line;
        console.error(`[${this.slug}:stderr] ${line}`);
      }
    });

    child.on("error", (err: Error) => {
      this.proc = null;
      this.cachedInitResult = null;
      const msg = `Failed to start "${this.cfg.command}": ${err.message}`;
      console.error(`[${this.slug}:error] ${msg}`);
      this.setStatus("error", msg);
      for (const [id, p] of this.pending.entries()) {
        clearTimeout(p.timer);
        p.reject(new Error(msg));
        this.pending.delete(id);
      }
    });

    child.on("exit", (code) => {
      this.proc = null;
      this.cachedInitResult = null;
      if (!this.stopping && code !== 0 && code !== null) {
        const msg = lastStderr
          ? `Process exited (code ${code}): ${lastStderr}`
          : `Process exited unexpectedly with code ${code}`;
        this.setStatus("error", msg);
      }
      for (const [id, p] of this.pending.entries()) {
        clearTimeout(p.timer);
        p.reject(new Error(`Local MCP process '${this.slug}' exited (code ${code})`));
        this.pending.delete(id);
      }
    });
  }

  stop(): void {
    this.stopping = true;
    if (this.proc && !this.proc.killed) {
      this.proc.kill();
    }
    this.proc = null;
  }

  private onStdout(chunk: string): void {
    this.buffer += chunk;
    let idx: number;
    while ((idx = this.buffer.indexOf("\n")) !== -1) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;

      let msg: any;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }

      if (typeof msg.id === "number" && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id)!;
        clearTimeout(entry.timer);
        this.pending.delete(msg.id);
        this.setStatus("running", null);
        entry.resolve({ ...msg, id: entry.originalId });
      }
    }
  }

  async sendRpc(payload: any, timeoutMs = 45_000): Promise<{ status: number; body: unknown }> {
    if (!payload || typeof payload !== "object") {
      return {
        status: 400,
        body: { jsonrpc: "2.0", error: { code: -32600, message: "Invalid Request" }, id: null },
      };
    }

    if (!this.proc) {
      this.start();
    }

    if (payload.method === "initialize" && this.cachedInitResult) {
      return {
        status: 200,
        body: { jsonrpc: "2.0", id: payload.id ?? null, result: this.cachedInitResult },
      };
    }

    const isNotification = payload.id === undefined;
    if (isNotification) {
      this.proc!.stdin.write(JSON.stringify(payload) + "\n");
      return { status: 202, body: null };
    }

    const internalId = this.nextInternalId++;
    const forwarded = { ...payload, id: internalId };

    const response = await new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(internalId);
        reject(new Error(`Timeout waiting for local MCP '${this.slug}'`));
      }, timeoutMs);

      this.pending.set(internalId, {
        originalId: payload.id,
        resolve,
        reject,
        timer,
      });

      this.proc!.stdin.write(JSON.stringify(forwarded) + "\n");
    });

    if (payload.method === "initialize" && response?.result) {
      this.cachedInitResult = response.result;
    }

    return { status: 200, body: response };
  }
}
