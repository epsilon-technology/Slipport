export interface AppConfig {
  port: number;
  publicUrl: string;
  databaseUrl: string;
  storageMode: "postgres" | "memory";
  sessionSecret: string;
  envEncryptionKey: string;
  maxBodyBytes: number;
  rateLimitRpm: number;
  maxTunnelsPerUser: number;
  githubClientId: string;
  githubClientSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  demoVideoUrl: string;
  adminEmails: string[];
}

const DEV_DEFAULT_SECRET = "dev-insecure-session-secret-change-me";
const INSECURE_SECRETS = new Set([
  "",
  DEV_DEFAULT_SECRET,
  "change-me-in-production",
  "change-me-to-a-long-random-hex-string",
]);

function isInsecureSecret(value: string): boolean {
  return INSECURE_SECRETS.has(value.trim().toLowerCase());
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const port = overrides.port ?? Number(process.env.PORT || 3000);
  const publicUrl = (overrides.publicUrl ?? (process.env.PUBLIC_URL || `http://localhost:${port}`)).replace(/\/+$/, "");
  const databaseUrl = overrides.databaseUrl ?? (process.env.DATABASE_URL || "");
  const rawMode = (
    overrides.storageMode ??
    (process.env.STORAGE_MODE || (databaseUrl ? "postgres" : "memory"))
  ).toLowerCase();
  const storageMode: "postgres" | "memory" = rawMode === "postgres" ? "postgres" : "memory";

  const rawSessionSecret = (overrides.sessionSecret ?? (process.env.SESSION_SECRET || "")).trim();
  const rawEnvEncryptionKey = (overrides.envEncryptionKey ?? (process.env.ENV_ENCRYPTION_KEY || "")).trim();
  const isProdOrPostgres = process.env.NODE_ENV === "production" || storageMode === "postgres";

  if (isProdOrPostgres) {
    if (isInsecureSecret(rawSessionSecret)) {
      throw new Error(
        "SESSION_SECRET must be set to a strong non-default value when NODE_ENV=production or STORAGE_MODE=postgres (generate with: openssl rand -hex 32)."
      );
    }
    if (rawEnvEncryptionKey && isInsecureSecret(rawEnvEncryptionKey)) {
      throw new Error(
        "ENV_ENCRYPTION_KEY cannot use a known placeholder value when NODE_ENV=production or STORAGE_MODE=postgres."
      );
    }
  }

  const sessionSecret = rawSessionSecret || DEV_DEFAULT_SECRET;
  const envEncryptionKey = rawEnvEncryptionKey || sessionSecret;

  return {
    port,
    publicUrl,
    databaseUrl,
    storageMode,
    sessionSecret,
    envEncryptionKey,
    maxBodyBytes: overrides.maxBodyBytes ?? Number(process.env.MAX_BODY_BYTES || 4 * 1024 * 1024),
    rateLimitRpm: overrides.rateLimitRpm ?? Number(process.env.RATE_LIMIT_RPM || 120),
    maxTunnelsPerUser: overrides.maxTunnelsPerUser ?? Number(process.env.MAX_TUNNELS_PER_USER || 5),
    githubClientId: (overrides.githubClientId ?? (process.env.GITHUB_CLIENT_ID || "")).trim(),
    githubClientSecret: (overrides.githubClientSecret ?? (process.env.GITHUB_CLIENT_SECRET || "")).trim(),
    googleClientId: (overrides.googleClientId ?? (process.env.GOOGLE_CLIENT_ID || "")).trim(),
    googleClientSecret: (overrides.googleClientSecret ?? (process.env.GOOGLE_CLIENT_SECRET || "")).trim(),
    demoVideoUrl: (overrides.demoVideoUrl ?? (process.env.DEMO_VIDEO_URL || "/demo.webm")).trim(),
    adminEmails:
      overrides.adminEmails ??
      (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  };
}
