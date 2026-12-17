import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import { randomToken, sha256Hex, verifyPkceS256 } from "../core/crypto.js";
import { getCurrentUser, SESSION_COOKIE } from "./auth.js";
import { renderOAuthConsentPage } from "../ui/templates.js";

export function createOAuthRoutes(store: Store, config: AppConfig): Hono {
  const app = new Hono();

  // RFC 9728: OAuth 2.0 Protected Resource Metadata (root and per-slug paths)
  const protectedResourceHandler = (c: any) => {
    const reqPath = c.req.path;
    const prefix = "/.well-known/oauth-protected-resource";
    const suffix = reqPath.startsWith(prefix) ? reqPath.slice(prefix.length) : "";
    const resource = suffix ? `${config.publicUrl}${suffix}` : config.publicUrl;

    return c.json({
      resource,
      authorization_servers: [config.publicUrl],
      bearer_methods_supported: ["header"],
      scopes_supported: ["mcp"],
    });
  };

  app.get("/.well-known/oauth-protected-resource", protectedResourceHandler);
  app.get("/.well-known/oauth-protected-resource/*", protectedResourceHandler);

  // RFC 8414: OAuth 2.0 Authorization Server Metadata (root, path-inserted, and OIDC fallback)
  const authServerMetadataHandler = (c: any) => {
    return c.json({
      issuer: config.publicUrl,
      authorization_endpoint: `${config.publicUrl}/oauth/authorize`,
      token_endpoint: `${config.publicUrl}/oauth/token`,
      registration_endpoint: `${config.publicUrl}/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["mcp"],
    });
  };

  app.get("/.well-known/oauth-authorization-server", authServerMetadataHandler);
  app.get("/.well-known/oauth-authorization-server/*", authServerMetadataHandler);
  app.get("/.well-known/openid-configuration", authServerMetadataHandler);
  app.get("/.well-known/openid-configuration/*", authServerMetadataHandler);

  // RFC 7591: Dynamic Client Registration (used automatically by Claude & Gemini)
  app.post("/oauth/register", async (c) => {
    const body = await c.req.json().catch(() => null);
    if (!body || !Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
      return c.json({ error: "invalid_client_metadata", error_description: "redirect_uris array is required" }, 400);
    }

    const clientId = randomToken("cid", 16);
    const authMethod = String(body.token_endpoint_auth_method || "none");
    const rawSecret = authMethod === "none" ? null : randomToken("csec", 24);
    const clientName = String(body.client_name || "MCP AI Client").slice(0, 100);
    const redirectUris = body.redirect_uris.map((u: unknown) => String(u));

    await store.createOAuthClient({
      clientId,
      clientSecretHash: rawSecret ? sha256Hex(rawSecret) : null,
      clientName,
      redirectUris,
      ownerUserId: null,
      isDynamic: true,
      createdAt: new Date(),
    });

    const resp: Record<string, unknown> = {
      client_id: clientId,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: authMethod,
      client_id_issued_at: Math.floor(Date.now() / 1000),
    };
    if (rawSecret) {
      resp.client_secret = rawSecret;
      resp.client_secret_expires_at = 0;
    }

    return c.json(resp, 201);
  });

  // OAuth 2.1 Authorization Endpoint (Consent Page)
  app.get("/oauth/authorize", async (c) => {
    const clientId = c.req.query("client_id") || "";
    const redirectUri = c.req.query("redirect_uri") || "";
    const responseType = c.req.query("response_type") || "";
    const state = c.req.query("state") || "";
    const scope = c.req.query("scope") || "mcp";
    const resource = c.req.query("resource") || "";
    const codeChallenge = c.req.query("code_challenge") || "";
    const codeChallengeMethod = c.req.query("code_challenge_method") || "S256";

    if (responseType !== "code" || !clientId || !redirectUri) {
      return c.text("Invalid OAuth request: response_type=code, client_id, and redirect_uri are required.", 400);
    }
    if (!codeChallenge || codeChallengeMethod !== "S256") {
      return c.text("PKCE with code_challenge_method=S256 is required (OAuth 2.1).", 400);
    }

    const client = await store.getOAuthClient(clientId);
    if (!client) {
      return c.text("Unknown OAuth client_id.", 400);
    }
    if (client.redirectUris.length > 0 && !client.redirectUris.includes("*") && !client.redirectUris.includes(redirectUri)) {
      return c.text("redirect_uri does not match registered client.", 400);
    }

    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) {
      const fullNext = c.req.path + (c.req.url.includes("?") ? "?" + c.req.url.split("?")[1] : "");
      return c.redirect(`/login?next=${encodeURIComponent(fullNext)}`);
    }

    return c.html(
      renderOAuthConsentPage({
        userEmail: user.email,
        clientName: client.clientName,
        clientId,
        redirectUri,
        scope,
        resource,
        state,
        codeChallenge,
        codeChallengeMethod,
      })
    );
  });

  app.post("/oauth/authorize", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login");

    const body = await c.req.parseBody();
    const decision = String(body.decision || "deny");
    const clientId = String(body.client_id || "");
    const redirectUri = String(body.redirect_uri || "");
    const scope = String(body.scope || "mcp");
    const resource = String(body.resource || "");
    const state = String(body.state || "");
    const codeChallenge = String(body.code_challenge || "");
    const codeChallengeMethod = String(body.code_challenge_method || "S256");

    const client = await store.getOAuthClient(clientId);
    if (!client) return c.text("Unknown client_id", 400);

    const target = new URL(redirectUri);
    if (decision !== "approve") {
      target.searchParams.set("error", "access_denied");
      if (state) target.searchParams.set("state", state);
      return c.redirect(target.toString());
    }

    const rawCode = randomToken("oac", 24);
    await store.createOAuthCode({
      codeHash: sha256Hex(rawCode),
      clientId,
      userId: user.id,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      scope,
      resource: resource || null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    target.searchParams.set("code", rawCode);
    if (state) target.searchParams.set("state", state);
    return c.redirect(target.toString());
  });

  // OAuth 2.1 Token Endpoint (supports form-urlencoded and JSON, Basic or Post client auth)
  app.post("/oauth/token", async (c) => {
    const contentType = c.req.header("content-type") || "";
    const params: Record<string, string> = {};

    if (contentType.includes("application/json")) {
      const json = await c.req.json().catch(() => ({}));
      for (const [k, v] of Object.entries(json || {})) params[k] = String(v);
    } else {
      const form = await c.req.parseBody();
      for (const [k, v] of Object.entries(form || {})) params[k] = String(v);
    }

    let clientId = params.client_id || "";
    let clientSecret = params.client_secret || "";

    const authHeader = c.req.header("authorization") || "";
    if (authHeader.startsWith("Basic ")) {
      const decoded = Buffer.from(authHeader.slice(6), "base64").toString("utf8");
      const sep = decoded.indexOf(":");
      if (sep !== -1) {
        clientId = clientId || decodeURIComponent(decoded.slice(0, sep));
        clientSecret = clientSecret || decodeURIComponent(decoded.slice(sep + 1));
      }
    }

    if (params.grant_type !== "authorization_code") {
      return c.json({ error: "unsupported_grant_type" }, 400);
    }

    const code = params.code || "";
    const codeVerifier = params.code_verifier || "";
    const redirectUri = params.redirect_uri || "";

    if (!code || !codeVerifier) {
      return c.json({ error: "invalid_request", error_description: "code and code_verifier are required" }, 400);
    }

    const codeRec = await store.consumeOAuthCode(code);
    if (!codeRec) {
      return c.json({ error: "invalid_grant", error_description: "Invalid or expired authorization code" }, 400);
    }

    if (clientId && codeRec.clientId !== clientId) {
      return c.json({ error: "invalid_grant", error_description: "client_id mismatch" }, 400);
    }

    const client = await store.getOAuthClient(codeRec.clientId);
    if (!client) {
      return c.json({ error: "invalid_client" }, 401);
    }

    if (client.clientSecretHash) {
      if (!clientSecret || sha256Hex(clientSecret) !== client.clientSecretHash) {
        return c.json({ error: "invalid_client", error_description: "Invalid client_secret" }, 401);
      }
    }

    if (redirectUri && codeRec.redirectUri !== redirectUri) {
      return c.json({ error: "invalid_grant", error_description: "redirect_uri mismatch" }, 400);
    }

    if (!verifyPkceS256(codeVerifier, codeRec.codeChallenge)) {
      return c.json({ error: "invalid_grant", error_description: "PKCE verification failed" }, 400);
    }

    const accessToken = randomToken("mcp_oa", 32);
    const expiresIn = 30 * 24 * 60 * 60; // 30 days
    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    await store.createOAuthToken(
      codeRec.userId,
      codeRec.clientId,
      accessToken,
      codeRec.scope,
      codeRec.resource,
      expiresAt
    );

    return c.json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      scope: codeRec.scope,
    });
  });

  return app;
}
