export interface AppConfig {
  port: number;
  publicUrl: string;
  databaseUrl: string;
  storageMode: "postgres" | "memory";
  sessionSecret: string;
  maxBodyBytes: number;
  rateLimitRpm: number;
  maxTunnelsPerUser: number;
}

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT || 3000);
  const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, "");
  const databaseUrl = process.env.DATABASE_URL || "";
  const rawMode = (process.env.STORAGE_MODE || (databaseUrl ? "postgres" : "memory")).toLowerCase();
  const storageMode = rawMode === "postgres" ? "postgres" : "memory";

  return {
    port,
    publicUrl,
    databaseUrl,
    storageMode,
    sessionSecret: process.env.SESSION_SECRET || "dev-insecure-session-secret-change-me",
    maxBodyBytes: Number(process.env.MAX_BODY_BYTES || 4 * 1024 * 1024),
    rateLimitRpm: Number(process.env.RATE_LIMIT_RPM || 120),
    maxTunnelsPerUser: Number(process.env.MAX_TUNNELS_PER_USER || 5),
  };
}
