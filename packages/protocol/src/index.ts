import { z } from "zod";

export const RegisteredServerSchema = z.object({
  slug: z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-_]*$/i),
  name: z.string().min(1).max(120),
  toolsCount: z.number().int().nonnegative().optional(),
});

export type RegisteredServer = z.infer<typeof RegisteredServerSchema>;

// Client (Local CLI) -> Cloud Gateway messages
export const AgentToCloudMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("register"),
    deviceName: z.string().min(1).max(100),
    servers: z.array(RegisteredServerSchema),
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

// Cloud Gateway -> Client (Local CLI) messages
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
