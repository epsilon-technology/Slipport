import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Store, UserRecord } from "../db/store.js";
import type { AppConfig } from "../config.js";
import { hashPassword, randomToken, randomUserCode, verifyPassword } from "../core/crypto.js";
import { renderAuthPage, renderDeviceApprovePage } from "../ui/templates.js";

export const SESSION_COOKIE = "slipport_session";
const OAUTH_STATE_COOKIE = "slipport_oauth_state";

export async function getCurrentUser(store: Store, cookieVal: string | undefined): Promise<UserRecord | null> {
  if (!cookieVal) return null;
  return store.getSessionUser(cookieVal);
}

function safeNext(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export function createAuthRoutes(store: Store, config: AppConfig): Hono {
  const app = new Hono();

  const providers = {
    github: Boolean(config.githubClientId && config.githubClientSecret),
    google: Boolean(config.googleClientId && config.googleClientSecret),
  };

  async function issueSessionAndRedirect(c: any, user: UserRecord, nextPath: string) {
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

    return c.redirect(safeNext(nextPath));
  }

  async function findOrCreateOAuthUser(email: string, name: string): Promise<UserRecord> {
    const normalized = email.trim().toLowerCase();
    const existing = await store.findUserByEmail(normalized);
    if (existing) return existing;
    const displayName = (name || normalized.split("@")[0] || "User").trim().slice(0, 100);
    return store.createUser(normalized, displayName, hashPassword(randomToken("oauth", 32)));
  }

  app.get("/login", (c) => {
    return c.html(
      renderAuthPage({
        mode: "login",
        next: safeNext(c.req.query("next")),
        error: c.req.query("error"),
        providers,
      })
    );
  });

  app.get("/register", (c) => {
    return c.html(
      renderAuthPage({
        mode: "register",
        next: safeNext(c.req.query("next")),
        error: c.req.query("error"),
        providers,
      })
    );
  });

  // --- Sign in with GitHub ---
  app.get("/auth/github", (c) => {
    if (!providers.github) {
      return c.redirect("/login?error=" + encodeURIComponent("GitHub login is not configured on this server."));
    }
    const state = randomToken("st", 16);
    const next = safeNext(c.req.query("next"));
    setCookie(c, OAUTH_STATE_COOKIE, JSON.stringify({ state, next, provider: "github" }), {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.publicUrl.startsWith("https://"),
      maxAge: 600,
    });

    const params = new URLSearchParams({
      client_id: config.githubClientId,
      redirect_uri: `${config.publicUrl}/auth/github/callback`,
      scope: "read:user user:email",
      state,
    });
    return c.redirect(`https://github.com/login/oauth/authorize?${params.toString()}`);
  });

  app.get("/auth/github/callback", async (c) => {
    if (!providers.github) return c.redirect("/login");
    const code = c.req.query("code") || "";
    const state = c.req.query("state") || "";
    const rawCookie = getCookie(c, OAUTH_STATE_COOKIE);
    deleteCookie(c, OAUTH_STATE_COOKIE, { path: "/" });

    let saved: { state?: string; next?: string; provider?: string } = {};
    try {
      saved = rawCookie ? JSON.parse(rawCookie) : {};
    } catch {
      saved = {};
    }

    if (!code || !state || saved.state !== state || saved.provider !== "github") {
      return c.redirect("/login?error=" + encodeURIComponent("GitHub sign-in state mismatch. Please try again."));
    }

    try {
      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "Slipport-OAuth",
        },
        body: JSON.stringify({
          client_id: config.githubClientId,
          client_secret: config.githubClientSecret,
          code,
          redirect_uri: `${config.publicUrl}/auth/github/callback`,
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string; error_description?: string };
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to obtain GitHub access token");
      }

      const ghHeaders = {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "Slipport-OAuth",
      };

      const profileRes = await fetch("https://api.github.com/user", { headers: ghHeaders });
      const profile = (await profileRes.json()) as { name?: string; login?: string; email?: string | null };

      let email = profile.email || "";
      if (!email) {
        const emailsRes = await fetch("https://api.github.com/user/emails", { headers: ghHeaders });
        const emails = (await emailsRes.json()) as Array<{ email: string; primary?: boolean; verified?: boolean }>;
        if (Array.isArray(emails)) {
          const best =
            emails.find((e) => e.primary && e.verified) ||
            emails.find((e) => e.verified) ||
            emails[0];
          email = best?.email || "";
        }
      }

      if (!email) {
        return c.redirect("/login?error=" + encodeURIComponent("Could not retrieve a verified email from GitHub."));
      }

      const user = await findOrCreateOAuthUser(email, profile.name || profile.login || email.split("@")[0]);
      return issueSessionAndRedirect(c, user, saved.next || "/dashboard");
    } catch (err: any) {
      return c.redirect("/login?error=" + encodeURIComponent(err?.message || "GitHub sign-in failed."));
    }
  });

  // --- Sign in with Google ---
  app.get("/auth/google", (c) => {
    if (!providers.google) {
      return c.redirect("/login?error=" + encodeURIComponent("Google login is not configured on this server."));
    }
    const state = randomToken("st", 16);
    const next = safeNext(c.req.query("next"));
    setCookie(c, OAUTH_STATE_COOKIE, JSON.stringify({ state, next, provider: "google" }), {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      secure: config.publicUrl.startsWith("https://"),
      maxAge: 600,
    });

    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: `${config.publicUrl}/auth/google/callback`,
      response_type: "code",
      scope: "openid email profile",
      access_type: "online",
      prompt: "select_account",
      state,
    });
    return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get("/auth/google/callback", async (c) => {
    if (!providers.google) return c.redirect("/login");
    const code = c.req.query("code") || "";
    const state = c.req.query("state") || "";
    const rawCookie = getCookie(c, OAUTH_STATE_COOKIE);
    deleteCookie(c, OAUTH_STATE_COOKIE, { path: "/" });

    let saved: { state?: string; next?: string; provider?: string } = {};
    try {
      saved = rawCookie ? JSON.parse(rawCookie) : {};
    } catch {
      saved = {};
    }

    if (!code || !state || saved.state !== state || saved.provider !== "google") {
      return c.redirect("/login?error=" + encodeURIComponent("Google sign-in state mismatch. Please try again."));
    }

    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.googleClientId,
          client_secret: config.googleClientSecret,
          code,
          grant_type: "authorization_code",
          redirect_uri: `${config.publicUrl}/auth/google/callback`,
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string; error_description?: string };
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to obtain Google access token");
      }

      const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const info = (await infoRes.json()) as { email?: string; name?: string; email_verified?: boolean };
      if (!info.email) {
        return c.redirect("/login?error=" + encodeURIComponent("Could not retrieve email from Google account."));
      }

      const user = await findOrCreateOAuthUser(info.email, info.name || info.email.split("@")[0]);
      return issueSessionAndRedirect(c, user, saved.next || "/dashboard");
    } catch (err: any) {
      return c.redirect("/login?error=" + encodeURIComponent(err?.message || "Google sign-in failed."));
    }
  });

  // --- Email & Password Auth ---
  app.post("/auth/register", async (c) => {
    const contentType = c.req.header("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await c.req.json() : await c.req.parseBody();
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || email.split("@")[0] || "User").trim();
    const password = String(body.password || "");
    const next = safeNext(String(body.next || "/dashboard"));

    if (!email || password.length < 6) {
      if (isJson) return c.json({ error: "Valid email and password (min 6 chars) required" }, 400);
      return c.html(renderAuthPage({ mode: "register", next, error: "Valid email and password (min 6 chars) required", providers }), 400);
    }

    const existing = await store.findUserByEmail(email);
    if (existing) {
      if (isJson) return c.json({ error: "Email already registered" }, 409);
      return c.html(renderAuthPage({ mode: "register", next, error: "Email already registered", providers }), 409);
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
    return c.redirect(next);
  });

  app.post("/auth/login", async (c) => {
    const contentType = c.req.header("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await c.req.json() : await c.req.parseBody();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const next = safeNext(String(body.next || "/dashboard"));

    const user = await store.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      if (isJson) return c.json({ error: "Invalid email or password" }, 401);
      return c.html(renderAuthPage({ mode: "login", next, error: "Invalid email or password", providers }), 401);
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
    return c.redirect(next);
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
