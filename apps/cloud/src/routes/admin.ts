import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Store } from "../db/store.js";
import type { AppConfig } from "../config.js";
import type { TunnelHub } from "../core/tunnel-hub.js";
import { getCurrentUser, SESSION_COOKIE } from "./auth.js";
import { renderAdminPage } from "../ui/templates.js";

export function isAdminEmail(email: string, config: AppConfig): boolean {
  return config.adminEmails.includes(email.trim().toLowerCase());
}

export function createAdminRoutes(store: Store, config: AppConfig, hub: TunnelHub): Hono {
  const app = new Hono();

  app.get("/admin", async (c) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return c.redirect("/login?next=/admin");
    if (!isAdminEmail(user.email, config)) {
      return c.text("403 Forbidden — Admin access is restricted to configured ADMIN_EMAILS.", 403);
    }
    return c.html(
      renderAdminPage({
        userName: user.name,
        userEmail: user.email,
        publicUrl: config.publicUrl,
      })
    );
  });

  const requireAdminApi = async (c: any) => {
    const user = await getCurrentUser(store, getCookie(c, SESSION_COOKIE));
    if (!user) return { error: c.json({ error: "unauthorized" }, 401) };
    if (!isAdminEmail(user.email, config)) return { error: c.json({ error: "forbidden" }, 403) };
    return { user };
  };

  app.get("/api/admin/overview", async (c) => {
    const auth = await requireAdminApi(c);
    if ("error" in auth) return auth.error;

    const [stats, users] = await Promise.all([
      store.getAdminStats(),
      store.listAllUsersAdmin(),
    ]);

    const userById = new Map(users.map((u) => [u.id, u]));
    const activeSessions = hub.listSessions().map((s) => {
      const u = userById.get(s.userId);
      return {
        userId: s.userId,
        userEmail: u?.email || s.userId,
        userName: u?.name || "Unknown",
        deviceName: s.deviceName,
        localOnly: s.localOnly,
        connectedAt: s.connectedAt,
        lastHeartbeatAt: s.lastHeartbeatAt,
        servers: [...s.servers.values()].map((srv) => ({
          slug: srv.slug,
          name: srv.name,
          status: srv.status || "running",
          lastError: srv.lastError || null,
        })),
      };
    });

    const onlineUserIds = new Set(activeSessions.map((s) => s.userId));

    return c.json({
      stats: {
        ...stats,
        onlineAgents: activeSessions.length,
        uptimeSeconds: Math.floor(process.uptime()),
      },
      sessions: activeSessions,
      users: users.map((u) => ({
        ...u,
        online: onlineUserIds.has(u.id),
        isAdmin: isAdminEmail(u.email, config),
      })),
    });
  });

  app.post("/api/admin/sessions/:userId/disconnect", async (c) => {
    const auth = await requireAdminApi(c);
    if ("error" in auth) return auth.error;

    const targetUserId = c.req.param("userId");
    const disconnected = hub.disconnectUser(targetUserId, "Disconnected by Slipport admin");
    await store.markUserTunnelsOffline(targetUserId);
    return c.json({ disconnected });
  });

  app.delete("/api/admin/users/:userId", async (c) => {
    const auth = await requireAdminApi(c);
    if ("error" in auth) return auth.error;

    const targetUserId = c.req.param("userId");
    if (targetUserId === auth.user.id) {
      return c.json({ error: "Cannot delete your own admin account." }, 400);
    }

    hub.disconnectUser(targetUserId, "Account removed by admin");
    const deleted = await store.deleteUser(targetUserId);
    return c.json({ deleted }, deleted ? 200 : 404);
  });

  return app;
}
