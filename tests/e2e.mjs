import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { startCloudServer } from "../apps/cloud/dist/index.js";
import { loadConfig } from "../apps/cloud/dist/config.js";
import { encryptEnvMap, decryptEnvMap } from "../apps/cloud/dist/core/crypto.js";
import { renderDashboardPage, renderAdminPage, renderLandingPage } from "../apps/cloud/dist/ui/templates.js";
import vm from "node:vm";
import { TunnelClient } from "../apps/cli/dist/tunnel-client.js";

const PORT = 3457;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function run() {
  const { shutdown } = await startCloudServer({
    port: PORT,
    publicUrl: BASE_URL,
    storageMode: "memory",
    databaseUrl: "",
    sessionSecret: "e2e-test-session-secret-0123456789",
    githubClientId: "gh_test_id",
    githubClientSecret: "gh_test_secret",
    googleClientId: "gg_test_id",
    googleClientSecret: "gg_test_secret",
    adminEmails: ["salman@example.com"],
  });

  let tunnelClient;
  try {
    console.log("1. Verify public Slipport Landing Page at /...");
    const landingHtml = await fetch(`${BASE_URL}/`).then((r) => r.text());
    assert.ok(landingHtml.includes("Slipport") && landingHtml.includes("Turn local MCP servers into secure remote endpoints"));

    console.log("2. Register user & obtain session cookie...");
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "salman@example.com", name: "Salman", password: "password123" }),
    });
    assert.equal(regRes.status, 201);
    const cookie = regRes.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie, "Session cookie must be set");

    console.log("3. Complete CLI Device Flow login...");
    const devStart = await fetch(`${BASE_URL}/api/device/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceName: "Salman-Laptop" }),
    }).then((r) => r.json());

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
    assert.ok(pollData.agentKey?.startsWith("slp_ag_"));

    console.log("4. Connect Local CLI Agent with ZERO local config (pure Dashboard-Managed mode)...");
    let syncResolve;
    const syncedPromise = new Promise((r) => (syncResolve = r));

    await new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error("Tunnel register timeout")), 5000);
      let first = true;
      tunnelClient = new TunnelClient({
        cloudUrl: BASE_URL,
        agentKey: pollData.agentKey,
        deviceName: "Salman-Laptop",
        bridges: new Map(),
        onRegistered() {
          if (first) {
            first = false;
            clearTimeout(timer);
            resolveReady();
          }
        },
        onSynced(slugs) {
          if (slugs.includes("blender")) syncResolve(slugs);
        },
      });
      tunnelClient.start();
    });

    console.log("5. Add Blender MCP server via Dashboard API (POST /api/servers) & wait for live WS sync...");
    const createSrv = await fetch(`${BASE_URL}/api/servers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "blender",
        displayName: "Blender Local",
        command: process.execPath,
        args: [resolve("tests/mock-mcp-server.mjs")],
      }),
    });
    assert.equal(createSrv.status, 201);
    const createdData = await createSrv.json();
    assert.equal(createdData.synced, true);

    await syncedPromise;
    await new Promise((r) => setTimeout(r, 150));

    console.log("6. Verify OAuth 2.1 Discovery + DCR + PKCE S256 + MCP call to synced /blender/mcp...");
    const unauth = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    assert.equal(unauth.status, 401);

    const asMeta = await fetch(`${BASE_URL}/.well-known/oauth-authorization-server`).then((r) => r.json());
    const dcrClient = await fetch(asMeta.registration_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Claude Web",
        redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
        token_endpoint_auth_method: "none",
      }),
    }).then((r) => r.json());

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
        state: "state123",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      }),
    });
    const authCode = new URL(consentRes.headers.get("location")).searchParams.get("code");

    const tokenData = await fetch(asMeta.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode,
        client_id: dcrClient.client_id,
        redirect_uri: "https://claude.ai/api/mcp/auth_callback",
        code_verifier: codeVerifier,
      }),
    }).then((r) => r.json());

    const callRes = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenData.access_token}` },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "add_cube", arguments: { size: 7 } },
      }),
    }).then((r) => r.json());
    assert.equal(callRes.result.content[0].text, "Created cube of size 7");

    console.log("7. Pause server from Dashboard (PATCH /api/servers/:id) & verify /blender/mcp returns 404...");
    const pauseRes = await fetch(`${BASE_URL}/api/servers/${createdData.server.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(pauseRes.status, 200);
    await new Promise((r) => setTimeout(r, 150));

    const afterPause = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenData.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    });
    assert.equal(afterPause.status, 404);


    console.log("8. Verify GitHub & Google OAuth login buttons and CSRF state redirects...");
    const loginHtml = await fetch(`${BASE_URL}/login`).then((r) => r.text());
    assert.ok(loginHtml.includes("Continue with GitHub") && loginHtml.includes("Continue with Google"));

    const ghInit = await fetch(`${BASE_URL}/auth/github?next=/dashboard`, { redirect: "manual" });
    assert.equal(ghInit.status, 302);
    const ghLoc = ghInit.headers.get("location") || "";
    assert.ok(ghLoc.startsWith("https://github.com/login/oauth/authorize?"));
    assert.ok((ghInit.headers.get("set-cookie") || "").includes("slipport_oauth_state="));

    const ggInit = await fetch(`${BASE_URL}/auth/google?next=/dashboard`, { redirect: "manual" });
    assert.equal(ggInit.status, 302);
    const ggLoc = ggInit.headers.get("location") || "";
    assert.ok(ggLoc.startsWith("https://accounts.google.com/o/oauth2/v2/auth?"));
    assert.ok((ggInit.headers.get("set-cookie") || "").includes("slipport_oauth_state="));


    console.log("9. Verify AES-256-GCM env_json encryption & legacy plain-JSON fallback...");
    const secret = "super-secret-key-for-e2e";
    const enc = encryptEnvMap({ GITHUB_TOKEN: "ghp_12345" }, secret);
    assert.ok(enc.startsWith("enc:v1:"));
    assert.ok(!enc.includes("ghp_12345"));
    assert.deepEqual(decryptEnvMap(enc, secret), { GITHUB_TOKEN: "ghp_12345" });
    assert.deepEqual(decryptEnvMap('{"LEGACY":"ok"}', secret), { LEGACY: "ok" });

    console.log("10. Verify OAuth Grants list & 1-click Revoke immediately invalidates access token...");
    const grantsRes = await fetch(`${BASE_URL}/api/oauth-grants`, { headers: { Cookie: cookie } }).then((r) => r.json());
    assert.equal(grantsRes.grants.length, 1);
    assert.equal(grantsRes.grants[0].clientName, "Claude Web");
    const revRes = await fetch(`${BASE_URL}/api/oauth-grants/${grantsRes.grants[0].id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    assert.equal(revRes.status, 200);
    const afterOAuthRevoke = await fetch(`${BASE_URL}/blender/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenData.access_token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
    });
    assert.equal(afterOAuthRevoke.status, 401);

    console.log("11. Verify live CLI spawn error reporting surfaces in GET /api/servers...");
    const badSrv = await fetch(`${BASE_URL}/api/servers`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        slug: "broken",
        displayName: "Broken MCP",
        command: "definitely_missing_binary_xyz_999",
        args: [],
      }),
    });
    assert.equal(badSrv.status, 201);
    await new Promise((r) => setTimeout(r, 400));
    const srvList = await fetch(`${BASE_URL}/api/servers`, { headers: { Cookie: cookie } }).then((r) => r.json());
    const brokenEntry = srvList.servers.find((s) => s.slug === "broken");
    assert.equal(brokenEntry.runtimeStatus, "error");
    assert.ok(brokenEntry.lastError && brokenEntry.lastError.includes("definitely_missing_binary_xyz_999"));


    console.log("12. Verify Owner Admin Dashboard (/admin) access control, live session disconnect, and user deletion...");
    const normalReg = await fetch(`${BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "member@example.com", name: "Member", password: "password123" }),
    });
    assert.equal(normalReg.status, 201);
    const memberCookie = normalReg.headers.get("set-cookie")?.split(";")[0];

    const forbiddenAdmin = await fetch(`${BASE_URL}/api/admin/overview`, { headers: { Cookie: memberCookie } });
    assert.equal(forbiddenAdmin.status, 403);

    const adminPage = await fetch(`${BASE_URL}/admin`, { headers: { Cookie: cookie } });
    assert.equal(adminPage.status, 200);
    const adminOverview = await fetch(`${BASE_URL}/api/admin/overview`, { headers: { Cookie: cookie } }).then((r) => r.json());
    assert.equal(adminOverview.stats.totalUsers, 2);
    assert.equal(adminOverview.stats.onlineAgents, 1);

    const memberUser = adminOverview.users.find((u) => u.email === "member@example.com");
    assert.ok(memberUser);
    const delUserRes = await fetch(`${BASE_URL}/api/admin/users/${memberUser.id}`, {
      method: "DELETE",
      headers: { Cookie: cookie },
    });
    assert.equal(delUserRes.status, 200);

    const adminUser = adminOverview.users.find((u) => u.email === "salman@example.com");
    const discRes = await fetch(`${BASE_URL}/api/admin/sessions/${adminUser.id}/disconnect`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(discRes.status, 200);


    console.log("13. Verify all inline <script> blocks in Landing, Dashboard, and Admin HTML parse cleanly...");
    for (const html of [
      renderLandingPage({ publicUrl: BASE_URL, isLoggedIn: false }),
      renderDashboardPage({ userName: "Salman", userEmail: "salman@example.com", publicUrl: BASE_URL, isAdmin: true }),
      renderAdminPage({ userName: "Salman", userEmail: "salman@example.com", publicUrl: BASE_URL }),
    ]) {
      for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
        new vm.Script(m[1]);
      }
    }


    console.log("14. Verify / renders Landing Page with Go to Dashboard CTA even when logged in...");
    const loggedInHome = await fetch(`${BASE_URL}/`, { headers: { Cookie: cookie }, redirect: "manual" });
    assert.equal(loggedInHome.status, 200);
    assert.equal(loggedInHome.headers.get("cache-control"), "private, no-store");
    const loggedInHomeHtml = await loggedInHome.text();
    assert.ok(loggedInHomeHtml.includes("Go to Dashboard"));

    console.log("15. Verify SEO metadata, JSON-LD, pre-built CSS, compression, async video streaming, robots & sitemap...");
    const pubHomeRes = await fetch(`${BASE_URL}/`, { headers: { "Accept-Encoding": "gzip" } });
    assert.equal(pubHomeRes.status, 200);
    assert.equal(pubHomeRes.headers.get("content-encoding"), "gzip");
    assert.equal(pubHomeRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(pubHomeRes.headers.get("x-frame-options"), "SAMEORIGIN");
    assert.ok((pubHomeRes.headers.get("cache-control") || "").includes("public"));
    const pubHomeHtml = await pubHomeRes.text();
    assert.ok(!pubHomeHtml.includes("cdn.tailwindcss.com"), "Tailwind Play CDN must be removed");
    assert.ok(pubHomeHtml.includes('/styles.css?v='), "Versioned pre-built CSS must be linked");
    assert.ok(pubHomeHtml.includes('name="description"'), "Meta description required");
    assert.ok(pubHomeHtml.includes(`rel="canonical" href="${BASE_URL}/"`), "Canonical URL required");
    assert.ok(pubHomeHtml.includes('property="og:image"'), "Open Graph image required");
    assert.ok(pubHomeHtml.includes('name="twitter:card" content="summary_large_image"'), "Twitter card required");
    assert.ok(pubHomeHtml.includes('poster="/demo-poster.webp"'), "WebP video poster required");
    assert.ok(pubHomeHtml.includes('<source src="/demo.webm" type="video/webm"'), "WebM primary video source required");
    assert.ok(pubHomeHtml.includes('<source src="/demo.mp4" type="video/mp4"'), "MP4 fallback video source required");
    const ldMatch = pubHomeHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, "JSON-LD script must exist on landing page");
    const ldJson = JSON.parse(ldMatch[1]);
    const ldTypes = ldJson["@graph"].map((n) => n["@type"]);
    assert.ok(ldTypes.includes("SoftwareApplication") && ldTypes.includes("FAQPage") && ldTypes.includes("VideoObject"));

    const docsRes = await fetch(`${BASE_URL}/docs`);
    assert.equal(docsRes.status, 200);
    const docsHtml = await docsRes.text();
    assert.ok(docsHtml.includes(`rel="canonical" href="${BASE_URL}/docs"`));
    assert.ok(docsHtml.includes('"TechArticle"') && docsHtml.includes('"BreadcrumbList"'));

    const loginRes = await fetch(`${BASE_URL}/login`);
    assert.equal(loginRes.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.ok((await loginRes.text()).includes('name="robots" content="noindex, nofollow"'));

    const homeRedirect = await fetch(`${BASE_URL}/home`, { redirect: "manual" });
    assert.equal(homeRedirect.status, 301);

    const cssMatch = pubHomeHtml.match(/href="(\/styles\.css\?v=[^"]+)"/);
    assert.ok(cssMatch);
    const cssRes = await fetch(`${BASE_URL}${cssMatch[1]}`);
    assert.equal(cssRes.status, 200);
    assert.ok((cssRes.headers.get("content-type") || "").includes("text/css"));
    assert.ok((cssRes.headers.get("cache-control") || "").includes("immutable"));

    for (const [assetPath, expectedType] of [
      ["/robots.txt", "text/plain"],
      ["/sitemap.xml", "application/xml"],
      ["/llms.txt", "text/plain"],
      ["/site.webmanifest", "application/manifest+json"],
      ["/og-image.png", "image/png"],
      ["/demo-poster.webp", "image/webp"],
      ["/apple-touch-icon.png", "image/png"],
      ["/favicon.ico", "image/x-icon"],
      ["/favicon.svg", "image/svg+xml"],
    ]) {
      const r = await fetch(`${BASE_URL}${assetPath}`);
      assert.equal(r.status, 200, `${assetPath} must return 200`);
      assert.ok((r.headers.get("content-type") || "").includes(expectedType), `${assetPath} content-type mismatch`);
    }

    const sitemapXml = await fetch(`${BASE_URL}/sitemap.xml`).then((r) => r.text());
    assert.ok(sitemapXml.includes(`${BASE_URL}/docs`) && sitemapXml.includes("demo.webm"));

    for (const vidPath of ["/demo.webm", "/demo.mp4"]) {
      const headRes = await fetch(`${BASE_URL}${vidPath}`, { method: "HEAD" });
      assert.equal(headRes.status, 200, `HEAD ${vidPath} must return 200`);
      assert.equal(headRes.headers.get("accept-ranges"), "bytes");
      const rangeRes = await fetch(`${BASE_URL}${vidPath}`, { headers: { Range: "bytes=0-1023" } });
      assert.equal(rangeRes.status, 206, `Range ${vidPath} must return 206`);
      assert.equal(rangeRes.headers.get("content-length"), "1024");
      const chunk = new Uint8Array(await rangeRes.arrayBuffer());
      assert.equal(chunk.byteLength, 1024);
    }

    console.log("16. Verify SESSION_SECRET / ENV_ENCRYPTION_KEY startup validation in production & postgres modes...");
    const prevEnv = {
      NODE_ENV: process.env.NODE_ENV,
      STORAGE_MODE: process.env.STORAGE_MODE,
      DATABASE_URL: process.env.DATABASE_URL,
      SESSION_SECRET: process.env.SESSION_SECRET,
      ENV_ENCRYPTION_KEY: process.env.ENV_ENCRYPTION_KEY,
    };
    const restoreEnv = () => {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    };
    try {
      delete process.env.ENV_ENCRYPTION_KEY;
      delete process.env.DATABASE_URL;

      process.env.NODE_ENV = "production";
      process.env.STORAGE_MODE = "memory";
      delete process.env.SESSION_SECRET;
      assert.throws(() => loadConfig(), /SESSION_SECRET/);

      process.env.SESSION_SECRET = "dev-insecure-session-secret-change-me";
      assert.throws(() => loadConfig(), /SESSION_SECRET/);

      process.env.NODE_ENV = "development";
      process.env.STORAGE_MODE = "postgres";
      process.env.SESSION_SECRET = "change-me-to-a-long-random-hex-string";
      assert.throws(() => loadConfig(), /SESSION_SECRET/);

      process.env.SESSION_SECRET = "a-strong-random-production-secret-1234567890";
      process.env.ENV_ENCRYPTION_KEY = "change-me-in-production";
      assert.throws(() => loadConfig(), /ENV_ENCRYPTION_KEY/);

      delete process.env.ENV_ENCRYPTION_KEY;
      process.env.NODE_ENV = "production";
      const validCfg = loadConfig();
      assert.equal(validCfg.sessionSecret, "a-strong-random-production-secret-1234567890");
      assert.equal(validCfg.envEncryptionKey, "a-strong-random-production-secret-1234567890");
    } finally {
      restoreEnv();
    }

    console.log("\n✅ ALL SLIPPORT E2E TESTS PASSED!");
  } finally {
    tunnelClient?.stop();
    await shutdown();
  }
}

run().catch((err) => {
  console.error("❌ E2E TEST FAILED:", err);
  process.exit(1);
});
