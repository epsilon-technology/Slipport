import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Store, UserRecord } from "../db/store.js";
import type { AppConfig } from "../config.js";
import { hashPassword, randomToken, randomUserCode, verifyPassword } from "../core/crypto.js";
import { renderAuthPage, renderDeviceApprovePage } from "../ui/templates.js";

export const SESSION_COOKIE = "slipport_session";

export async function getCurrentUser(store: Store, cookieVal: string | undefined): Promise<UserRecord | null> {
  if (!cookieVal) return null;
  return store.getSessionUser(cookieVal);
}

export function createAuthRoutes(store: Store, config: AppConfig): Hono {
  const app = new Hono();

  app.get("/login", (c) => {
    return c.html(renderAuthPage({ mode: "login", next: c.req.query("next") || "/dashboard" }));
  });

  app.get("/register", (c) => {
    return c.html(renderAuthPage({ mode: "register", next: c.req.query("next") || "/dashboard" }));
  });

  app.post("/auth/register", async (c) => {
    const contentType = c.req.header("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await c.req.json() : await c.req.parseBody();
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || email.split("@")[0] || "User").trim();
    const password = String(body.password || "");
    const next = String(body.next || "/dashboard");

    if (!email || password.length < 6) {
      if (isJson) return c.json({ error: "Valid email and password (min 6 chars) required" }, 400);
      return c.html(renderAuthPage({ mode: "register", next, error: "Valid email and password (min 6 chars) required" }), 400);
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      if (isJson) return c.json({ error: "Email already registered" }, 409);
      return c.html(renderAuthPage({ mode: "register", next, error: "Email already registered" }), 409);
    }

    const user = await store.createUser(email, name, hashPassword(password));
    const rawSession = randomToken("ses", 24);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await store.createSession(user.id, rawSession, expiresAt);

    setCookie(c, SESSION_COOKIE, rawSession, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.publicUrl.startsWith("https://"),
      maxAge: 30 * 24 * 60 * 60,
    });

    if (isJson) return c.json({ user: { id: user.id, email: user.email, name: user.name } }, 201);
    return c.redirect(next.startsWith("/") ? next : "/dashboard");
  });

  app.post("/auth/login", async (c) => {
    const contentType = c.req.header("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await c.req.json() : await c.req.parseBody();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const next = String(body.next || "/dashboard");

    const user = await store.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      if (isJson) return c.json({ error: "Invalid email or password" }, 401);
      return c.html(renderAuthPage({ mode: "login", next, error: "Invalid email or password" }), 401);
    }

    const rawSession = randomToken("ses", 24);
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await store.createSession(user.id, rawSession, expiresAt);

    setCookie(c, SESSION_COOKIE, rawSession, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.publicUrl.startsWith("https://"),
      maxAge: 30 * 24 * 60 * 60,
    });

    if (isJson) return c.json({ user: { id: user.id, email: user.email, name: user.name } });
    return c.redirect(next.startsWith("/") ? next : "/dashboard");
  });

  app.post("/auth/logout", async (c) => {
    const tok = getCookie(c, SESSION_COOKIE);
    if (tok) await store.deleteSession(tok);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.redirect("/");
  });

  // --- CLI Device Flow (for `npx slipport login`) ---
  app.post("/api/device/start", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const deviceName = String(body.deviceName || "Local Machine").slice(0, 80);
    const deviceCode = randomToken("dev", 24);
    const userCode = randomUserCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await store.createDeviceCode({
      deviceCode,
      userCode,
      deviceName,
      status: "pending",
      userId: null,
      issuedAgentKey: null,
      expiresAt,
    });

    return c.json({
      deviceCode,
      userCode,
      verificationUri: `${config.publicUrl}/device?code=${encodeURIComponent(userCode)}`,
      expiresIn: 600,
      interval: 2,
    });
  });

  app.post("/api/device/poll", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const deviceCode = String(body.deviceCode || "");
    const rec = await store.getDeviceCodeByCode(deviceCode);
    if (!rec) return c.json({ status: "invalid" }, 404);
    if (rec.expiresAt.getTime() <= Date.now()) return c.json({ status: "expired" }, 410);
    if (rec.status === "pending") return c.json({ status: "pending" }, 202);
    if (rec.status === "approved" && rec.issuedAgentKey) {
      const agentKey = rec.issuedAgentKey;
      await store.consumeDeviceCode(deviceCode);
      return c.json({ status: "approved", agentKey });
    }
    return c.json({ status: "consumed" }, 410);
  });

  app.get("/device", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    const code = c.req.query("code") || "";
    if (!user) {
      return c.redirect(`/login?next=${encodeURIComponent(`/device${code ? `?code=${code}` : ""}`)}`);
    }
    return c.html(renderDeviceApprovePage({ userEmail: user.email, userCode: code }));
  });

  app.post("/device", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login?next=/device");

    const body = await c.req.parseBody();
    const userCode = String(body.user_code || "").trim().toUpperCase();
    const rec = await store.getDeviceCodeByUserCode(userCode);
    if (!rec || rec.status !== "pending" || rec.expiresAt.getTime() <= Date.now()) {
      return c.html(renderDeviceApprovePage({ userEmail: user.email, userCode, error: "Invalid or expired device code." }), 400);
    }

    const rawAgentKey = randomToken("slp_ag", 24);
    await store.createAgentKey(user.id, rec.deviceName, rawAgentKey);
    await store.approveDeviceCode(userCode, user.id, rawAgentKey);

    return c.html(
      renderDeviceApprovePage({
        userEmail: user.email,
        message: `CLI device "${rec.deviceName}" approved! You can return to your terminal now.`,
      })
    );
  });

  return app;
}
