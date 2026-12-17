export interface BridgeResponse {
  status: number;
  headers?: Record<string, string>;
  body: unknown;
}

export interface BridgeRequestContext {
  method?: string;
  headers?: Record<string, string>;
}

export interface McpBridge {
  readonly slug: string;
  readonly name: string;
  readonly transport: "stdio" | "http";
  readonly status: "running" | "error";
  readonly lastError: string | null;
  start(): void;
  stop(): void;
  sendRpc(payload: unknown, timeoutMs?: number, ctx?: BridgeRequestContext): Promise<BridgeResponse>;
}
