import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { startCloudServer } from "../apps/cloud/dist/index.js";
import { StdioBridge } from "../apps/cli/dist/stdio-bridge.js";
import { TunnelClient } from "../apps/cli/dist/tunnel-client.js";

const PORT = 3456;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function run() {
  const { shutdown } = await startCloudServer({
    port: PORT,
    publicUrl: BASE_URL,
    storageMode: "memory",
    databaseUrl: "",
  });

  let tunnelClient;
  try {
    console.log("1. Register user & obtain session cookie...");
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "salman@example.com", name: "Salman", password: "password123" }),
    });
    assert.equal(regRes.status, 201);
    const cookie = regRes.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie, "Session cookie must be set");

    console.log("2. Complete CLI Device Flow login...");
    const devStart = await fetch(`${BASE_URL}/api/device/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceName: "Salman-Laptop" }),
    }).then((r) => r.json());
    assert.ok(devStart.deviceCode && devStart.userCode);

    const approveRes = await fetch(`${BASE_URL}/device`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie },
      body: new URLSearchParams({ user_code: devStart.userCode }),
    });
    assert.equal(approveRes.status, 200);

    const pollData = await fetch(`${BASE_URL}/api/device/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceCode: devStart.deviceCode }),
    }).then((r) => r.json());
    assert.equal(pollData.status, "approved");
    assert.ok(pollData.agentKey?.startsWith("mcp_ag_"));

    console.log("3. Connect Local CLI Agent over WebSocket with mock Blender MCP...");
    const bridge = new StdioBridge("blender", {
      name: "Blender Local",
      command: process.execPath,
      args: [resolve("tests/mock-mcp-server.mjs")],
    });
    bridge.start();
    const bridges = new Map([["blender", bridge]]);

    await new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error("Tunnel register timeout")), 5000);
      tunnelClient = new TunnelClient({
        cloudUrl: BASE_URL,
        agentKey: pollData.agentKey,
        deviceName: "Salman-Laptop",
        bridges,
        onRegistered(endpoints) {
          clearTimeout(timer);
          assert.equal(endpoints.length, 1);
          assert.equal(endpoints[0].url, `${BASE_URL}/blender/mcp`);
          resolveReady();
        },
      });
      tunnelClient.start();
    });

    console.log("4. Verify unauthenticated /blender/mcp returns 401 + RFC 9728 WWW-Authenticate...");
    const unauth = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(unauth.status, 401);
    const wwwAuth = unauth.headers.get("www-authenticate") || "";
    assert.ok(wwwAuth.includes("/.well-known/oauth-protected-resource/blender/mcp"));

    console.log("5. Verify OAuth 2.1 Discovery + Dynamic Client Registration (Claude/Gemini flow)...");
    const prMeta = await fetch(`${BASE_URL}/.well-known/oauth-protected-resource/blender/mcp`).then((r) => r.json());
    assert.deepEqual(prMeta.authorization_servers, [BASE_URL]);

    const asMeta = await fetch(`${BASE_URL}/.well-known/oauth-authorization-server`).then((r) => r.json());
    assert.equal(asMeta.registration_endpoint, `${BASE_URL}/oauth/register`);

    const dcrRes = await fetch(asMeta.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude Web",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    assert.equal(dcrRes.status, 201);
    const dcrClient = await dcrRes.json();

    console.log("6. Complete OAuth 2.1 PKCE S256 Authorize + Token Exchange...");
    const codeVerifier = randomBytes(32).toString("base64url");
    const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");

    const consentRes = await fetch(`${BASE_URL}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookie },
      body: new URLSearchParams({
        decision: "approve",
        client_id: dcrClient.client_id,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        scope: "mcp",
        resource: `${BASE_URL}/blender/mcp`,
        state: "xyz123",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      }),
    });
    assert.equal(consentRes.status, 302);
    const redirectLocation = new URL(consentRes.headers.get("location"));
    assert.equal(redirectLocation.searchParams.get("state"), "xyz123");
    const authCode = redirectLocation.searchParams.get("code");
    assert.ok(authCode);

    const tokenRes = await fetch(asMeta.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode,
        client_id: dcrClient.client_id,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_verifier: codeVerifier,
      }),
    });
    assert.equal(tokenRes.status, 200);
    const tokenData = await tokenRes.json();
    assert.ok(tokenData.access_token?.startsWith("mcp_oa_"));

    console.log("7. Invoke /blender/mcp through WebSocket tunnel using OAuth access token...");
    const initRpc = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenData.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    }).then((r) => r.json());
    assert.equal(initRpc.result.serverInfo.name, "mock-blender-mcp");

    const parallelCalls = await Promise.all(
      [1, 2, 3, 4, 5].map((size) =>
        fetch(`${BASE_URL}/blender/mcp`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenData.access_token}` },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "add_cube", arguments: { size } },
          }),
        }).then((r) => r.json())
      )
    );
    parallelCalls.forEach((res, idx) => {
      assert.equal(res.result.content[0].text, `Created cube of size ${idx + 1}`);
    });

    console.log("8. Verify Static Bearer Token (Cursor/n8n) + slug scope + revocation...");
    const tokCreate = await fetch(`${BASE_URL}/api/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ name: "Cursor", allowedSlug: "blender" }),
    }).then((r) => r.json());

    const okStatic = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokCreate.token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }),
    });
    assert.equal(okStatic.status, 200);

    const wrongSlug = await fetch(`${BASE_URL}/other/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokCreate.token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" }),
    });
    assert.equal(wrongSlug.status, 403);

    await fetch(`${BASE_URL}/api/tokens/${tokCreate.id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    const afterRevoke = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokCreate.token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 11, method: "tools/list" }),
    });
    assert.equal(afterRevoke.status, 401);

    console.log("\n✅ ALL E2E TESTS PASSED!");
  } finally {
    tunnelClient?.stop();
    await shutdown();
  }
}

run().catch((err) => {
  console.error("❌ E2E TEST FAILED:", err);
  process.exit(1);
});
