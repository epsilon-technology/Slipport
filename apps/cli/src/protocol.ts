import { z } from "zod";

export const McpTransportSchema = z.enum(["stdio", "http"]);
export type McpTransport = z.infer<typeof McpTransportSchema>;

export const RegisteredServerSchema = z.object({
  slug: z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-_]*$/i),
  name: z.string().min(1).max(120),
  transport: McpTransportSchema.optional(),
  toolsCount: z.number().int().nonnegative().optional(),
  status: z.enum(["running", "error"]).optional(),
  lastError: z.string().max(400).nullable().optional(),
});

export type RegisteredServer = z.infer<typeof RegisteredServerSchema>;

export const ManagedServerSpecSchema = z.object({
  id: z.string(),
  slug: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  transport: McpTransportSchema.default("stdio"),
  command: z.string().max(255).default(""),
  args: z.array(z.string()).default([]),
  env: z.record(z.string()).default({}),
  url: z.string().max(2048).default(""),
  headers: z.record(z.string()).default({}),
  enabled: z.boolean().default(true),
});

export type ManagedServerSpec = z.infer<typeof ManagedServerSpecSchema>;

export const AgentToCloudMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("register"),
    deviceName: z.string().min(1).max(100),
    servers: z.array(RegisteredServerSchema),
    localOnly: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("mcp_response"),
    reqId: z.string().min(1),
    status: z.number().int().min(100).max(599),
    headers: z.record(z.string()).optional(),
    body: z.unknown(),
  }),
  z.object({
    type: z.literal("ping"),
    ts: z.number(),
  }),
  z.object({
    type: z.literal("pong"),
    ts: z.number(),
  }),
]);

export type AgentToCloudMessage = z.infer<typeof AgentToCloudMessageSchema>;

export const CloudToAgentMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("registered"),
    userId: z.string(),
    publicUrl: z.string(),
    endpoints: z.array(
      z.object({
        slug: z.string(),
        url: z.string(),
      })
    ),
  }),
  z.object({
    type: z.literal("sync_servers"),
    servers: z.array(ManagedServerSpecSchema),
  }),
  z.object({
    type: z.literal("mcp_request"),
    reqId: z.string().min(1),
    slug: z.string().min(1),
    method: z.string(),
    headers: z.record(z.string()).optional(),
    body: z.unknown(),
  }),
  z.object({
    type: z.literal("ping"),
    ts: z.number(),
  }),
  z.object({
    type: z.literal("pong"),
    ts: z.number(),
  }),
  z.object({
    type: z.literal("error"),
    code: z.string(),
    message: z.string(),
  }),
]);

export type CloudToAgentMessage = z.infer<typeof CloudToAgentMessageSchema>;
