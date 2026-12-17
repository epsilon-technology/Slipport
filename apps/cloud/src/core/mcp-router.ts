import { randomId } from "./crypto.js";
import type { TunnelHub } from "./tunnel-hub.js";
import type { Store } from "../db/store.js";

interface DownstreamSession {
  mcpSessionId?: string;
  initializedAt: number;
}

export interface McpRouterContext {
  userId: string;
  allowedSlug: string; // "*" for OAuth / wildcard API token, or specific slug
}

export class McpRouter {
  private downstreamSessions = new Map<string, DownstreamSession>();

  constructor(private hub: TunnelHub, private store?: Store) {}

  private sessionKey(userId: string, slug: string): string {
    return `${userId}:${slug.toLowerCase()}`;
  }

  private async getAllowedServers(ctx: McpRouterContext) {
    const all = this.hub.getAggregatedUserServers(ctx.userId);
    const disabledSet = this.store
      ? new Set((await this.store.getRouterDisabledSlugs(ctx.userId)).map((s) => s.toLowerCase()))
      : new Set<string>();
    const routerFiltered = all.filter((s) => !disabledSet.has(s.slug.toLowerCase()));
    if (ctx.allowedSlug === "*") return routerFiltered;
    const target = ctx.allowedSlug.toLowerCase();
    return routerFiltered.filter((s) => s.slug.toLowerCase() === target);
  }

  private extractHeader(headers: Record<string, string> | undefined, name: string): string | undefined {
    if (!headers) return undefined;
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) return v;
    }
    return undefined;
  }

  private async ensureDownstreamSession(userId: string, slug: string, forceRefresh = false): Promise<DownstreamSession> {
    const key = this.sessionKey(userId, slug);
    const existing = this.downstreamSessions.get(key);
    if (existing && !forceRefresh) {
      return existing;
    }

    const baseHeaders: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };

    const initRes = await this.hub.forwardMcpRequest({
      userId,
      slug,
      method: "POST",
      headers: baseHeaders,
      body: {
        jsonrpc: "2.0",
        id: `init_${randomId("r", 6)}`,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "slipport-router", version: "0.1.0" },
        },
      },
      timeoutMs: 25_000,
    });

    const mcpSessionId = this.extractHeader(initRes.headers, "mcp-session-id");
    const sessionHeaders: Record<string, string> = { ...baseHeaders };
    if (mcpSessionId) {
      sessionHeaders["mcp-session-id"] = mcpSessionId;
    }

    await this.hub.forwardMcpRequest({
      userId,
      slug,
      method: "POST",
      headers: sessionHeaders,
      body: {
        jsonrpc: "2.0",
        method: "notifications/initialized",
      },
      timeoutMs: 15_000,
    });

    const sess: DownstreamSession = {
      mcpSessionId,
      initializedAt: Date.now(),
    };
    this.downstreamSessions.set(key, sess);
    return sess;
  }

  private async callDownstream(userId: string, slug: string, method: string, params?: unknown): Promise<any> {
    let sess = await this.ensureDownstreamSession(userId, slug, false);
    const buildHeaders = (s: DownstreamSession): Record<string, string> => {
      const h: Record<string, string> = {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      };
      if (s.mcpSessionId) h["mcp-session-id"] = s.mcpSessionId;
      return h;
    };

    const payload = {
      jsonrpc: "2.0",
      id: `call_${randomId("r", 6)}`,
      method,
      params: params ?? {},
    };

    let res = await this.hub.forwardMcpRequest({
      userId,
      slug,
      method: "POST",
      headers: buildHeaders(sess),
      body: payload,
      timeoutMs: 60_000,
    });

    // Retry once with a fresh downstream session if session expired or server restarted
    if (res.status === 400 || res.status === 404 || (res.body as any)?.error?.code === -32000) {
      sess = await this.ensureDownstreamSession(userId, slug, true);
      res = await this.hub.forwardMcpRequest({
        userId,
        slug,
        method: "POST",
        headers: buildHeaders(sess),
        body: payload,
        timeoutMs: 60_000,
      });
    }

    if (res.status >= 400) {
      const errMsg = (res.body as any)?.error?.message || `Downstream server '${slug}' returned HTTP ${res.status}`;
      throw new Error(errMsg);
    }

    const rpcBody = res.body as any;
    if (rpcBody?.error) {
      throw new Error(rpcBody.error.message || `MCP error ${rpcBody.error.code ?? ""}`);
    }

    return rpcBody?.result ?? rpcBody;
  }

  private getMetaTools() {
    return [
      {
        name: "slipport_list_servers",
        description:
          "List all local MCP servers currently online through your Slipport tunnel (e.g. figcraft, dokploy, playwright) with their transport type and status.",
        inputSchema: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
        },
      },
      {
        name: "slipport_search_tools",
        description:
          "Discover available tools and their input schemas from one or all online local MCP servers. Call this before slipport_execute_tool to get exact tool names and required arguments.",
        inputSchema: {
          type: "object",
          properties: {
            server: {
              type: "string",
              description: "Optional server slug from slipport_list_servers. Omit to search across all online servers.",
            },
            query: {
              type: "string",
              description: "Optional keyword to filter tools by name or description.",
            },
          },
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
        },
      },
      {
        name: "slipport_execute_tool",
        description: "Execute a tool on a specific online local MCP server through the Slipport tunnel.",
        inputSchema: {
          type: "object",
          properties: {
            server: {
              type: "string",
              description: "Target MCP server slug from slipport_list_servers.",
            },
            tool: {
              type: "string",
              description: "Exact tool name returned by slipport_search_tools.",
            },
            arguments: {
              type: "object",
              description: "Arguments object matching the target tool's inputSchema.",
              additionalProperties: true,
            },
          },
          required: ["server", "tool"],
          additionalProperties: false,
        },
        annotations: {
          readOnlyHint: false,
        },
      },
    ];
  }

  private async handleToolCall(ctx: McpRouterContext, name: string, args: Record<string, any>) {
    const servers = await this.getAllowedServers(ctx);

    if (name === "slipport_list_servers") {
      const list = servers.map((s) => ({
        slug: s.slug,
        name: s.name,
        transport: s.transport || "stdio",
        status: s.status || "running",
        device: s.deviceName,
        error: s.lastError || null,
      }));
      return {
        content: [
          {
            type: "text",
            text:
              list.length === 0
                ? "No local MCP servers are currently online. Run `npx slipport up` on your machine."
                : JSON.stringify({ servers: list }, null, 2),
          },
        ],
      };
    }

    if (name === "slipport_search_tools") {
      const targetSlug = typeof args?.server === "string" ? args.server.trim().toLowerCase() : "";
      const query = typeof args?.query === "string" ? args.query.trim().toLowerCase() : "";

      const candidates = targetSlug
        ? servers.filter((s) => s.slug.toLowerCase() === targetSlug)
        : servers.filter((s) => s.status !== "error");

      if (targetSlug && candidates.length === 0) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Server '${targetSlug}' is not online or not accessible. Call slipport_list_servers to see active servers.`,
            },
          ],
        };
      }

      const results: Array<{
        server: string;
        tools?: Array<{ name: string; description?: string; inputSchema?: unknown; annotations?: unknown }>;
        error?: string;
      }> = [];

      await Promise.all(
        candidates.map(async (srv) => {
          try {
            const listRes = await this.callDownstream(ctx.userId, srv.slug, "tools/list", {});
            const rawTools: any[] = Array.isArray(listRes?.tools) ? listRes.tools : [];
            const filtered = query
              ? rawTools.filter((t) => {
                  const n = String(t?.name || "").toLowerCase();
                  const d = String(t?.description || "").toLowerCase();
                  return n.includes(query) || d.includes(query);
                })
              : rawTools;
            results.push({
              server: srv.slug,
              tools: filtered.map((t) => ({
                name: t.name,
                description: t.description,
                inputSchema: t.inputSchema,
                ...(t.annotations ? { annotations: t.annotations } : {}),
              })),
            });
          } catch (err: any) {
            results.push({
              server: srv.slug,
              error: err?.message || "Failed to list tools",
            });
          }
        })
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ results }, null, 2),
          },
        ],
      };
    }

    if (name === "slipport_execute_tool") {
      const serverSlug = typeof args?.server === "string" ? args.server.trim().toLowerCase() : "";
      const toolName = typeof args?.tool === "string" ? args.tool.trim() : "";
      const toolArgs = args?.arguments && typeof args.arguments === "object" ? args.arguments : {};

      if (!serverSlug || !toolName) {
        return {
          isError: true,
          content: [{ type: "text", text: "Both 'server' and 'tool' are required." }],
        };
      }

      const match = servers.find((s) => s.slug.toLowerCase() === serverSlug);
      if (!match) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Server '${serverSlug}' is not online or not accessible. Call slipport_list_servers first.`,
            },
          ],
        };
      }

      try {
        const callRes = await this.callDownstream(ctx.userId, match.slug, "tools/call", {
          name: toolName,
          arguments: toolArgs,
        });
        if (callRes && Array.isArray(callRes.content)) {
          return callRes;
        }
        return {
          content: [{ type: "text", text: JSON.stringify(callRes ?? {}, null, 2) }],
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: "text", text: `Failed executing '${toolName}' on '${match.slug}': ${err?.message || err}` }],
        };
      }
    }

    return {
      isError: true,
      content: [{ type: "text", text: `Unknown router tool '${name}'` }],
    };
  }

  async handleRpc(
    ctx: McpRouterContext,
    payload: any,
    incomingSessionId?: string
  ): Promise<{ status: number; headers?: Record<string, string>; body: unknown }> {
    if (!payload || typeof payload !== "object") {
      return {
        status: 400,
        body: { jsonrpc: "2.0", error: { code: -32600, message: "Invalid Request" }, id: null },
      };
    }

    if (Array.isArray(payload)) {
      if (payload.length === 0) {
        return {
          status: 400,
          body: { jsonrpc: "2.0", error: { code: -32600, message: "Invalid Request" }, id: null },
        };
      }
      const results = await Promise.all(payload.map((item) => this.handleRpc(ctx, item, incomingSessionId)));
      const bodies = results.filter((r) => r.body !== null && r.body !== undefined).map((r) => r.body);
      const sessionHeader = results.find((r) => r.headers?.["Mcp-Session-Id"])?.headers?.["Mcp-Session-Id"];
      return {
        status: bodies.length > 0 ? 200 : 202,
        headers: sessionHeader ? { "Mcp-Session-Id": sessionHeader } : undefined,
        body: bodies.length > 0 ? bodies : null,
      };
    }

    const id = payload.id;
    const method = String(payload.method || "");

    // Notifications (no id)
    if (id === undefined) {
      return { status: 202, body: null };
    }

    if (method === "initialize") {
      const requestedVersion =
        typeof payload.params?.protocolVersion === "string" && payload.params.protocolVersion
          ? payload.params.protocolVersion
          : "2025-03-26";
      const sessionId = incomingSessionId || randomId("mcprouter", 8);
      return {
        status: 200,
        headers: {
          "Mcp-Session-Id": sessionId,
          "Mcp-Protocol-Version": requestedVersion,
        },
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: requestedVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: "slipport-router",
              version: "0.1.0",
            },
            instructions:
              "Slipport MCP Router connects you to multiple local MCP servers through one endpoint. First call slipport_list_servers or slipport_search_tools to discover available servers and tool schemas, then call slipport_execute_tool with { server, tool, arguments }.",
          },
        },
      };
    }

    if (method === "ping") {
      return { status: 200, body: { jsonrpc: "2.0", id, result: {} } };
    }

    if (method === "tools/list") {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result: {
            tools: this.getMetaTools(),
          },
        },
      };
    }

    if (method === "tools/call") {
      const toolName = String(payload.params?.name || "");
      const toolArgs = (payload.params?.arguments && typeof payload.params.arguments === "object"
        ? payload.params.arguments
        : {}) as Record<string, any>;
      const result = await this.handleToolCall(ctx, toolName, toolArgs);
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          result,
        },
      };
    }

    if (method === "resources/list") {
      return { status: 200, body: { jsonrpc: "2.0", id, result: { resources: [] } } };
    }

    if (method === "prompts/list") {
      return { status: 200, body: { jsonrpc: "2.0", id, result: { prompts: [] } } };
    }

    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        error: {
          code: -32601,
          message: `Method '${method}' not found on Slipport MCP Router`,
        },
      },
    };
  }
}
