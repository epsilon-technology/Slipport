import pg from "pg";
import { decryptEnvMap, encryptEnvMap, randomId, sha256Hex } from "../core/crypto.js";

const { Pool } = pg;

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

export interface AgentKeyRecord {
  id: string;
  userId: string;
  name: string;
  keyPrefix: string;
  lastSeenAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface ApiTokenRecord {
  id: string;
  userId: string;
  name: string;
  tokenPrefix: string;
  allowedSlug: string;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface DeviceCodeRecord {
  deviceCode: string;
  userCode: string;
  deviceName: string;
  status: "pending" | "approved" | "consumed";
  userId: string | null;
  issuedAgentKey: string | null;
  expiresAt: Date;
}

export interface OAuthClientRecord {
  clientId: string;
  clientSecretHash: string | null;
  clientName: string;
  redirectUris: string[];
  ownerUserId: string | null;
  isDynamic: boolean;
  createdAt: Date;
}

export interface OAuthCodeRecord {
  codeHash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  resource: string | null;
  expiresAt: Date;
}

export interface OAuthTokenRecord {
  id: string;
  userId: string;
  clientId: string;
  scope: string;
  resource: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface TunnelRecord {
  id: string;
  userId: string;
  slug: string;
  displayName: string;
  deviceName: string;
  status: "online" | "offline";
  toolsCount: number;
  lastConnectedAt: Date;
}

export interface McpConfigRecord {
  id: string;
  userId: string;
  slug: string;
  displayName: string;
  transport: "stdio" | "http";
  command: string;
  args: string[];
  env: Record<string, string>;
  url: string;
  headers: Record<string, string>;
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  serversCount: number;
  activeOAuthCount: number;
  apiTokensCount: number;
}

export interface AdminStats {
  totalUsers: number;
  totalServers: number;
  totalActiveOAuth: number;
  totalApiTokens: number;
}

export interface Store {
  init(): Promise<void>;
  close(): Promise<void>;

  createUser(email: string, name: string, passwordHash: string): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;

  createSession(userId: string, rawToken: string, expiresAt: Date): Promise<void>;
  getSessionUser(rawToken: string): Promise<UserRecord | null>;
  deleteSession(rawToken: string): Promise<void>;

  createAgentKey(userId: string, name: string, rawKey: string): Promise<AgentKeyRecord>;
  verifyAgentKey(rawKey: string): Promise<{ userId: string; keyId: string } | null>;
  listAgentKeys(userId: string): Promise<AgentKeyRecord[]>;
  revokeAgentKey(userId: string, keyId: string): Promise<boolean>;

  createApiToken(userId: string, name: string, rawToken: string, allowedSlug: string): Promise<ApiTokenRecord>;
  verifyApiToken(rawToken: string): Promise<{ userId: string; allowedSlug: string; tokenId: string } | null>;
  listApiTokens(userId: string): Promise<ApiTokenRecord[]>;
  revokeApiToken(userId: string, tokenId: string): Promise<boolean>;

  createDeviceCode(rec: DeviceCodeRecord): Promise<void>;
  getDeviceCodeByCode(deviceCode: string): Promise<DeviceCodeRecord | null>;
  getDeviceCodeByUserCode(userCode: string): Promise<DeviceCodeRecord | null>;
  approveDeviceCode(userCode: string, userId: string, issuedAgentKey: string): Promise<boolean>;
  consumeDeviceCode(deviceCode: string): Promise<void>;

  createOAuthClient(rec: OAuthClientRecord): Promise<OAuthClientRecord>;
  getOAuthClient(clientId: string): Promise<OAuthClientRecord | null>;
  listOAuthClientsByUser(userId: string): Promise<OAuthClientRecord[]>;

  createOAuthCode(rec: OAuthCodeRecord): Promise<void>;
  consumeOAuthCode(rawCode: string): Promise<OAuthCodeRecord | null>;

  createOAuthToken(userId: string, clientId: string, rawToken: string, scope: string, resource: string | null, expiresAt: Date): Promise<OAuthTokenRecord>;
  verifyOAuthToken(rawToken: string): Promise<{ userId: string; clientId: string; scope: string; resource: string | null } | null>;
  listOAuthTokens(userId: string): Promise<OAuthTokenRecord[]>;
  revokeOAuthToken(userId: string, tokenId: string): Promise<boolean>;

  upsertUserTunnels(userId: string, deviceName: string, servers: Array<{ slug: string; name: string; deviceName?: string; toolsCount?: number }>): Promise<void>;
  markUserTunnelsOffline(userId: string): Promise<void>;
  listUserTunnels(userId: string): Promise<TunnelRecord[]>;

  listMcpConfigs(userId: string): Promise<McpConfigRecord[]>;
  createMcpConfig(userId: string, data: { slug: string; displayName: string; transport?: "stdio" | "http"; command?: string; args?: string[]; env?: Record<string, string>; url?: string; headers?: Record<string, string>; enabled?: boolean }): Promise<McpConfigRecord>;
  updateMcpConfig(userId: string, id: string, data: Partial<{ slug: string; displayName: string; transport: "stdio" | "http"; command: string; args: string[]; env: Record<string, string>; url: string; headers: Record<string, string>; enabled: boolean }>): Promise<McpConfigRecord | null>;
  deleteMcpConfig(userId: string, id: string): Promise<boolean>;

  getRouterDisabledSlugs(userId: string): Promise<string[]>;
  setRouterDisabledSlugs(userId: string, disabledSlugs: string[]): Promise<string[]>;

  getAdminStats(): Promise<AdminStats>;
  listAllUsersAdmin(): Promise<AdminUserSummary[]>;
  deleteUser(userId: string): Promise<boolean>;
}

const BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  allowed_slug TEXT NOT NULL DEFAULT '*',
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS device_codes (
  device_code TEXT PRIMARY KEY,
  user_code TEXT NOT NULL UNIQUE,
  device_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  user_id TEXT,
  issued_agent_key TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_secret_hash TEXT,
  client_name TEXT NOT NULL,
  redirect_uris_json TEXT NOT NULL,
  owner_user_id TEXT,
  is_dynamic BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL DEFAULT 'S256',
  scope TEXT NOT NULL DEFAULT 'mcp',
  resource TEXT,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL DEFAULT 'mcp',
  resource TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tunnels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  display_name TEXT NOT NULL,
  device_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offline',
  tools_count INTEGER NOT NULL DEFAULT 0,
  last_connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);

CREATE TABLE IF NOT EXISTS mcp_configs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  display_name TEXT NOT NULL,
  transport TEXT NOT NULL DEFAULT 'stdio',
  command TEXT NOT NULL DEFAULT '',
  args_json TEXT NOT NULL DEFAULT '[]',
  env_json TEXT NOT NULL DEFAULT '{}',
  url TEXT NOT NULL DEFAULT '',
  headers_json TEXT NOT NULL DEFAULT '{}',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);

ALTER TABLE mcp_configs ADD COLUMN IF NOT EXISTS transport TEXT NOT NULL DEFAULT 'stdio';
ALTER TABLE mcp_configs ADD COLUMN IF NOT EXISTS url TEXT NOT NULL DEFAULT '';
ALTER TABLE mcp_configs ADD COLUMN IF NOT EXISTS headers_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS router_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  disabled_slugs_json TEXT NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export class PostgresStore implements Store {
  private pool: pg.Pool;
  private encryptionSecret: string;

  constructor(databaseUrl: string, encryptionSecret: string) {
    if (!encryptionSecret || encryptionSecret === "dev-insecure-session-secret-change-me") {
      throw new Error("PostgresStore requires a non-default encryptionSecret.");
    }
    this.pool = new Pool({ connectionString: databaseUrl });
    this.encryptionSecret = encryptionSecret;
  }

  async init(): Promise<void> {
    await this.pool.query(BOOTSTRAP_SQL);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async createUser(email: string, name: string, passwordHash: string): Promise<UserRecord> {
    const id = randomId("usr", 10);
    const res = await this.pool.query(
      `INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, email.toLowerCase(), name, passwordHash]
    );
    const r = res.rows[0];
    return { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.pool.query(`SELECT * FROM users WHERE email = $1`, [email.toLowerCase()]);
    const r = res.rows[0];
    return r ? { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at } : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const res = await this.pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
    const r = res.rows[0];
    return r ? { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at } : null;
  }

  async createSession(userId: string, rawToken: string, expiresAt: Date): Promise<void> {
    await this.pool.query(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
      [randomId("ses", 10), userId, sha256Hex(rawToken), expiresAt]
    );
  }

  async getSessionUser(rawToken: string): Promise<UserRecord | null> {
    const res = await this.pool.query(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
      [sha256Hex(rawToken)]
    );
    const r = res.rows[0];
    return r ? { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at } : null;
  }

  async deleteSession(rawToken: string): Promise<void> {
    await this.pool.query(`DELETE FROM sessions WHERE token_hash = $1`, [sha256Hex(rawToken)]);
  }

  async createAgentKey(userId: string, name: string, rawKey: string): Promise<AgentKeyRecord> {
    const id = randomId("agk", 10);
    const prefix = rawKey.slice(0, 12);
    const res = await this.pool.query(
      `INSERT INTO agent_keys (id, user_id, name, key_prefix, key_hash) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, userId, name, prefix, sha256Hex(rawKey)]
    );
    const r = res.rows[0];
    return {
      id: r.id, userId: r.user_id, name: r.name, keyPrefix: r.key_prefix,
      lastSeenAt: r.last_seen_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    };
  }

  async verifyAgentKey(rawKey: string): Promise<{ userId: string; keyId: string } | null> {
    const res = await this.pool.query(
      `UPDATE agent_keys SET last_seen_at = NOW() WHERE key_hash = $1 AND revoked_at IS NULL RETURNING id, user_id`,
      [sha256Hex(rawKey)]
    );
    const r = res.rows[0];
    return r ? { userId: r.user_id, keyId: r.id } : null;
  }

  async listAgentKeys(userId: string): Promise<AgentKeyRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM agent_keys WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id, userId: r.user_id, name: r.name, keyPrefix: r.key_prefix,
      lastSeenAt: r.last_seen_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    }));
  }

  async revokeAgentKey(userId: string, keyId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE agent_keys SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [keyId, userId]
    );
    return (res.rowCount || 0) > 0;
  }

  async createApiToken(userId: string, name: string, rawToken: string, allowedSlug: string): Promise<ApiTokenRecord> {
    const id = randomId("tok", 10);
    const prefix = rawToken.slice(0, 12);
    const res = await this.pool.query(
      `INSERT INTO api_tokens (id, user_id, name, token_prefix, token_hash, allowed_slug) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, userId, name, prefix, sha256Hex(rawToken), allowedSlug]
    );
    const r = res.rows[0];
    return {
      id: r.id, userId: r.user_id, name: r.name, tokenPrefix: r.token_prefix,
      allowedSlug: r.allowed_slug, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    };
  }

  async verifyApiToken(rawToken: string): Promise<{ userId: string; allowedSlug: string; tokenId: string } | null> {
    const res = await this.pool.query(
      `UPDATE api_tokens SET last_used_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING id, user_id, allowed_slug`,
      [sha256Hex(rawToken)]
    );
    const r = res.rows[0];
    return r ? { userId: r.user_id, allowedSlug: r.allowed_slug, tokenId: r.id } : null;
  }

  async listApiTokens(userId: string): Promise<ApiTokenRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM api_tokens WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id, userId: r.user_id, name: r.name, tokenPrefix: r.token_prefix,
      allowedSlug: r.allowed_slug, lastUsedAt: r.last_used_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    }));
  }

  async revokeApiToken(userId: string, tokenId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE api_tokens SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [tokenId, userId]
    );
    return (res.rowCount || 0) > 0;
  }

  async createDeviceCode(rec: DeviceCodeRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO device_codes (device_code, user_code, device_name, status, expires_at) VALUES ($1, $2, $3, $4, $5)`,
      [rec.deviceCode, rec.userCode, rec.deviceName, rec.status, rec.expiresAt]
    );
  }

  async getDeviceCodeByCode(deviceCode: string): Promise<DeviceCodeRecord | null> {
    const res = await this.pool.query(`SELECT * FROM device_codes WHERE device_code = $1`, [deviceCode]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      deviceCode: r.device_code, userCode: r.user_code, deviceName: r.device_name,
      status: r.status, userId: r.user_id, issuedAgentKey: r.issued_agent_key, expiresAt: r.expires_at,
    };
  }

  async getDeviceCodeByUserCode(userCode: string): Promise<DeviceCodeRecord | null> {
    const res = await this.pool.query(`SELECT * FROM device_codes WHERE user_code = $1`, [userCode.toUpperCase()]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      deviceCode: r.device_code, userCode: r.user_code, deviceName: r.device_name,
      status: r.status, userId: r.user_id, issuedAgentKey: r.issued_agent_key, expiresAt: r.expires_at,
    };
  }

  async approveDeviceCode(userCode: string, userId: string, issuedAgentKey: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE device_codes SET status = 'approved', user_id = $1, issued_agent_key = $2 WHERE user_code = $3 AND status = 'pending' AND expires_at > NOW()`,
      [userId, issuedAgentKey, userCode.toUpperCase()]
    );
    return (res.rowCount || 0) > 0;
  }

  async consumeDeviceCode(deviceCode: string): Promise<void> {
    await this.pool.query(
      `UPDATE device_codes SET status = 'consumed', issued_agent_key = NULL WHERE device_code = $1`,
      [deviceCode]
    );
  }

  async createOAuthClient(rec: OAuthClientRecord): Promise<OAuthClientRecord> {
    await this.pool.query(
      `INSERT INTO oauth_clients (client_id, client_secret_hash, client_name, redirect_uris_json, owner_user_id, is_dynamic) VALUES ($1, $2, $3, $4, $5, $6)`,
      [rec.clientId, rec.clientSecretHash, rec.clientName, JSON.stringify(rec.redirectUris), rec.ownerUserId, rec.isDynamic]
    );
    return rec;
  }

  async getOAuthClient(clientId: string): Promise<OAuthClientRecord | null> {
    const res = await this.pool.query(`SELECT * FROM oauth_clients WHERE client_id = $1`, [clientId]);
    const r = res.rows[0];
    if (!r) return null;
    return {
      clientId: r.client_id, clientSecretHash: r.client_secret_hash, clientName: r.client_name,
      redirectUris: JSON.parse(r.redirect_uris_json), ownerUserId: r.owner_user_id,
      isDynamic: r.is_dynamic, createdAt: r.created_at,
    };
  }

  async listOAuthClientsByUser(userId: string): Promise<OAuthClientRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM oauth_clients WHERE owner_user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      clientId: r.client_id, clientSecretHash: r.client_secret_hash, clientName: r.client_name,
      redirectUris: JSON.parse(r.redirect_uris_json), ownerUserId: r.owner_user_id,
      isDynamic: r.is_dynamic, createdAt: r.created_at,
    }));
  }

  async createOAuthCode(rec: OAuthCodeRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, code_challenge_method, scope, resource, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [rec.codeHash, rec.clientId, rec.userId, rec.redirectUri, rec.codeChallenge, rec.codeChallengeMethod, rec.scope, rec.resource, rec.expiresAt]
    );
  }

  async consumeOAuthCode(rawCode: string): Promise<OAuthCodeRecord | null> {
    const res = await this.pool.query(
      `DELETE FROM oauth_codes WHERE code_hash = $1 AND expires_at > NOW() RETURNING *`,
      [sha256Hex(rawCode)]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      codeHash: r.code_hash, clientId: r.client_id, userId: r.user_id,
      redirectUri: r.redirect_uri, codeChallenge: r.code_challenge,
      codeChallengeMethod: r.code_challenge_method, scope: r.scope,
      resource: r.resource, expiresAt: r.expires_at,
    };
  }

  async createOAuthToken(userId: string, clientId: string, rawToken: string, scope: string, resource: string | null, expiresAt: Date): Promise<OAuthTokenRecord> {
    const id = randomId("oat", 10);
    const res = await this.pool.query(
      `INSERT INTO oauth_tokens (id, user_id, client_id, token_hash, scope, resource, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [id, userId, clientId, sha256Hex(rawToken), scope, resource, expiresAt]
    );
    const r = res.rows[0];
    return {
      id: r.id, userId: r.user_id, clientId: r.client_id, scope: r.scope,
      resource: r.resource, expiresAt: r.expires_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    };
  }

  async verifyOAuthToken(rawToken: string): Promise<{ userId: string; clientId: string; scope: string; resource: string | null } | null> {
    const res = await this.pool.query(
      `SELECT user_id, client_id, scope, resource FROM oauth_tokens WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [sha256Hex(rawToken)]
    );
    const r = res.rows[0];
    return r ? { userId: r.user_id, clientId: r.client_id, scope: r.scope, resource: r.resource } : null;
  }

  async listOAuthTokens(userId: string): Promise<OAuthTokenRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM oauth_tokens WHERE user_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id, userId: r.user_id, clientId: r.client_id, scope: r.scope,
      resource: r.resource, expiresAt: r.expires_at, revokedAt: r.revoked_at, createdAt: r.created_at,
    }));
  }

  async revokeOAuthToken(userId: string, tokenId: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE oauth_tokens SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [tokenId, userId]
    );
    return (res.rowCount || 0) > 0;
  }

  async upsertUserTunnels(userId: string, deviceName: string, servers: Array<{ slug: string; name: string; deviceName?: string; toolsCount?: number }>): Promise<void> {
    await this.pool.query(`UPDATE tunnels SET status = 'offline' WHERE user_id = $1`, [userId]);
    for (const s of servers) {
      const slug = s.slug.toLowerCase();
      await this.pool.query(
        `INSERT INTO tunnels (id, user_id, slug, display_name, device_name, status, tools_count, last_connected_at)
         VALUES ($1, $2, $3, $4, $5, 'online', $6, NOW())
         ON CONFLICT (user_id, slug) DO UPDATE SET
           display_name = EXCLUDED.display_name,
           device_name = EXCLUDED.device_name,
           status = 'online',
           tools_count = EXCLUDED.tools_count,
           last_connected_at = NOW()`,
        [randomId("tun", 10), userId, slug, s.name, s.deviceName || deviceName, s.toolsCount ?? 0]
      );
    }
  }

  async markUserTunnelsOffline(userId: string): Promise<void> {
    await this.pool.query(`UPDATE tunnels SET status = 'offline' WHERE user_id = $1`, [userId]);
  }

  async listUserTunnels(userId: string): Promise<TunnelRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM tunnels WHERE user_id = $1 ORDER BY status DESC, slug ASC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: r.id, userId: r.user_id, slug: r.slug, displayName: r.display_name,
      deviceName: r.device_name, status: r.status, toolsCount: r.tools_count, lastConnectedAt: r.last_connected_at,
    }));
  }

  private mapMcpConfigRow(r: any): McpConfigRecord {
    return {
      id: r.id,
      userId: r.user_id,
      slug: r.slug,
      displayName: r.display_name,
      transport: r.transport === "http" ? "http" : "stdio",
      command: r.command || "",
      args: JSON.parse(r.args_json || "[]"),
      env: decryptEnvMap(r.env_json || "", this.encryptionSecret),
      url: r.url || "",
      headers: decryptEnvMap(r.headers_json || "", this.encryptionSecret),
      enabled: Boolean(r.enabled),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async listMcpConfigs(userId: string): Promise<McpConfigRecord[]> {
    const res = await this.pool.query(
      `SELECT * FROM mcp_configs WHERE user_id = $1 ORDER BY created_at ASC`,
      [userId]
    );
    return res.rows.map((r) => this.mapMcpConfigRow(r));
  }

  async createMcpConfig(
    userId: string,
    data: { slug: string; displayName: string; transport?: "stdio" | "http"; command?: string; args?: string[]; env?: Record<string, string>; url?: string; headers?: Record<string, string>; enabled?: boolean }
  ): Promise<McpConfigRecord> {
    const id = randomId("cfg", 10);
    const slug = data.slug.toLowerCase();
    const transport = data.transport === "http" ? "http" : "stdio";
    const res = await this.pool.query(
      `INSERT INTO mcp_configs (id, user_id, slug, display_name, transport, command, args_json, env_json, url, headers_json, enabled)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        id,
        userId,
        slug,
        data.displayName,
        transport,
        data.command || "",
        JSON.stringify(data.args || []),
        encryptEnvMap(data.env || {}, this.encryptionSecret),
        data.url || "",
        encryptEnvMap(data.headers || {}, this.encryptionSecret),
        data.enabled ?? true,
      ]
    );
    return this.mapMcpConfigRow(res.rows[0]);
  }

  async updateMcpConfig(
    userId: string,
    id: string,
    data: Partial<{ slug: string; displayName: string; transport: "stdio" | "http"; command: string; args: string[]; env: Record<string, string>; url: string; headers: Record<string, string>; enabled: boolean }>
  ): Promise<McpConfigRecord | null> {
    const existing = await this.pool.query(`SELECT * FROM mcp_configs WHERE id = $1 AND user_id = $2`, [id, userId]);
    if (!existing.rows[0]) return null;
    const cur = existing.rows[0];
    const nextSlug = (data.slug ?? cur.slug).toLowerCase();
    const nextName = data.displayName ?? cur.display_name;
    const nextTransport = data.transport ?? (cur.transport === "http" ? "http" : "stdio");
    const nextCmd = data.command !== undefined ? data.command : cur.command;
    const nextArgs = data.args !== undefined ? JSON.stringify(data.args) : cur.args_json;
    const nextEnv = data.env !== undefined ? encryptEnvMap(data.env, this.encryptionSecret) : cur.env_json;
    const nextUrl = data.url !== undefined ? data.url : (cur.url || "");
    const nextHeaders = data.headers !== undefined ? encryptEnvMap(data.headers, this.encryptionSecret) : (cur.headers_json || "{}");
    const nextEnabled = data.enabled !== undefined ? data.enabled : cur.enabled;

    const res = await this.pool.query(
      `UPDATE mcp_configs SET slug = $1, display_name = $2, transport = $3, command = $4, args_json = $5, env_json = $6, url = $7, headers_json = $8, enabled = $9, updated_at = NOW()
       WHERE id = $10 AND user_id = $11 RETURNING *`,
      [nextSlug, nextName, nextTransport, nextCmd, nextArgs, nextEnv, nextUrl, nextHeaders, nextEnabled, id, userId]
    );
    return this.mapMcpConfigRow(res.rows[0]);
  }

  async deleteMcpConfig(userId: string, id: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM mcp_configs WHERE id = $1 AND user_id = $2`, [id, userId]);
    return (res.rowCount || 0) > 0;
  }

  async getRouterDisabledSlugs(userId: string): Promise<string[]> {
    const res = await this.pool.query(`SELECT disabled_slugs_json FROM router_settings WHERE user_id = $1`, [userId]);
    if (!res.rows[0]) return [];
    try {
      const parsed = JSON.parse(res.rows[0].disabled_slugs_json || "[]");
      return Array.isArray(parsed)
        ? [...new Set(parsed.map((s) => String(s).trim().toLowerCase()).filter(Boolean))]
        : [];
    } catch {
      return [];
    }
  }

  async setRouterDisabledSlugs(userId: string, disabledSlugs: string[]): Promise<string[]> {
    const normalized = [...new Set(disabledSlugs.map((s) => String(s).trim().toLowerCase()).filter(Boolean))];
    await this.pool.query(
      `INSERT INTO router_settings (user_id, disabled_slugs_json, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         disabled_slugs_json = EXCLUDED.disabled_slugs_json,
         updated_at = NOW()`,
      [userId, JSON.stringify(normalized)]
    );
    return normalized;
  }

  async getAdminStats(): Promise<AdminStats> {
    const [u, s, oa, tk] = await Promise.all([
      this.pool.query(`SELECT COUNT(*)::int AS c FROM users`),
      this.pool.query(`SELECT COUNT(*)::int AS c FROM mcp_configs`),
      this.pool.query(`SELECT COUNT(*)::int AS c FROM oauth_tokens WHERE revoked_at IS NULL AND expires_at > NOW()`),
      this.pool.query(`SELECT COUNT(*)::int AS c FROM api_tokens WHERE revoked_at IS NULL`),
    ]);
    return {
      totalUsers: u.rows[0]?.c || 0,
      totalServers: s.rows[0]?.c || 0,
      totalActiveOAuth: oa.rows[0]?.c || 0,
      totalApiTokens: tk.rows[0]?.c || 0,
    };
  }

  async listAllUsersAdmin(): Promise<AdminUserSummary[]> {
    const res = await this.pool.query(`
      SELECT
        u.id,
        u.email,
        u.name,
        u.created_at,
        (SELECT COUNT(*)::int FROM mcp_configs m WHERE m.user_id = u.id) AS servers_count,
        (SELECT COUNT(*)::int FROM oauth_tokens o WHERE o.user_id = u.id AND o.revoked_at IS NULL AND o.expires_at > NOW()) AS oauth_count,
        (SELECT COUNT(*)::int FROM api_tokens t WHERE t.user_id = u.id AND t.revoked_at IS NULL) AS tokens_count
      FROM users u
      ORDER BY u.created_at DESC
    `);
    return res.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      createdAt: r.created_at,
      serversCount: r.servers_count || 0,
      activeOAuthCount: r.oauth_count || 0,
      apiTokensCount: r.tokens_count || 0,
    }));
  }

  async deleteUser(userId: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    return (res.rowCount || 0) > 0;
  }
}

export class MemoryStore implements Store {
  private users = new Map<string, UserRecord>();
  private sessions = new Map<string, { userId: string; expiresAt: Date }>();
  private agentKeys = new Map<string, AgentKeyRecord & { keyHash: string }>();
  private apiTokens = new Map<string, ApiTokenRecord & { tokenHash: string }>();
  private deviceCodes = new Map<string, DeviceCodeRecord>();
  private oauthClients = new Map<string, OAuthClientRecord>();
  private oauthCodes = new Map<string, OAuthCodeRecord>();
  private oauthTokens = new Map<string, OAuthTokenRecord & { tokenHash: string }>();
  private tunnels = new Map<string, TunnelRecord>();
  private mcpConfigs = new Map<string, McpConfigRecord>();
  private routerDisabledSlugs = new Map<string, string[]>();

  async init(): Promise<void> {}
  async close(): Promise<void> {}

  async createUser(email: string, name: string, passwordHash: string): Promise<UserRecord> {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === lower) throw new Error("Email already registered");
    }
    const rec: UserRecord = { id: randomId("usr", 10), email: lower, name, passwordHash, createdAt: new Date() };
    this.users.set(rec.id, rec);
    return rec;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === lower) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) || null;
  }

  async createSession(userId: string, rawToken: string, expiresAt: Date): Promise<void> {
    this.sessions.set(sha256Hex(rawToken), { userId, expiresAt });
  }

  async getSessionUser(rawToken: string): Promise<UserRecord | null> {
    const s = this.sessions.get(sha256Hex(rawToken));
    if (!s || s.expiresAt.getTime() <= Date.now()) return null;
    return this.users.get(s.userId) || null;
  }

  async deleteSession(rawToken: string): Promise<void> {
    this.sessions.delete(sha256Hex(rawToken));
  }

  async createAgentKey(userId: string, name: string, rawKey: string): Promise<AgentKeyRecord> {
    const rec = {
      id: randomId("agk", 10), userId, name, keyPrefix: rawKey.slice(0, 12),
      keyHash: sha256Hex(rawKey), lastSeenAt: null, revokedAt: null, createdAt: new Date(),
    };
    this.agentKeys.set(rec.id, rec);
    return rec;
  }

  async verifyAgentKey(rawKey: string): Promise<{ userId: string; keyId: string } | null> {
    const hash = sha256Hex(rawKey);
    for (const k of this.agentKeys.values()) {
      if (k.keyHash === hash && !k.revokedAt) {
        k.lastSeenAt = new Date();
        return { userId: k.userId, keyId: k.id };
      }
    }
    return null;
  }

  async listAgentKeys(userId: string): Promise<AgentKeyRecord[]> {
    return [...this.agentKeys.values()].filter((k) => k.userId === userId);
  }

  async revokeAgentKey(userId: string, keyId: string): Promise<boolean> {
    const k = this.agentKeys.get(keyId);
    if (!k || k.userId !== userId || k.revokedAt) return false;
    k.revokedAt = new Date();
    return true;
  }

  async createApiToken(userId: string, name: string, rawToken: string, allowedSlug: string): Promise<ApiTokenRecord> {
    const rec = {
      id: randomId("tok", 10), userId, name, tokenPrefix: rawToken.slice(0, 12),
      tokenHash: sha256Hex(rawToken), allowedSlug, lastUsedAt: null, revokedAt: null, createdAt: new Date(),
    };
    this.apiTokens.set(rec.id, rec);
    return rec;
  }

  async verifyApiToken(rawToken: string): Promise<{ userId: string; allowedSlug: string; tokenId: string } | null> {
    const hash = sha256Hex(rawToken);
    for (const t of this.apiTokens.values()) {
      if (t.tokenHash === hash && !t.revokedAt) {
        t.lastUsedAt = new Date();
        return { userId: t.userId, allowedSlug: t.allowedSlug, tokenId: t.id };
      }
    }
    return null;
  }

  async listApiTokens(userId: string): Promise<ApiTokenRecord[]> {
    return [...this.apiTokens.values()].filter((t) => t.userId === userId);
  }

  async revokeApiToken(userId: string, tokenId: string): Promise<boolean> {
    const t = this.apiTokens.get(tokenId);
    if (!t || t.userId !== userId || t.revokedAt) return false;
    t.revokedAt = new Date();
    return true;
  }

  async createDeviceCode(rec: DeviceCodeRecord): Promise<void> {
    this.deviceCodes.set(rec.deviceCode, rec);
  }

  async getDeviceCodeByCode(deviceCode: string): Promise<DeviceCodeRecord | null> {
    return this.deviceCodes.get(deviceCode) || null;
  }

  async getDeviceCodeByUserCode(userCode: string): Promise<DeviceCodeRecord | null> {
    const upper = userCode.toUpperCase();
    for (const d of this.deviceCodes.values()) {
      if (d.userCode === upper) return d;
    }
    return null;
  }

  async approveDeviceCode(userCode: string, userId: string, issuedAgentKey: string): Promise<boolean> {
    const d = await this.getDeviceCodeByUserCode(userCode);
    if (!d || d.status !== "pending" || d.expiresAt.getTime() <= Date.now()) return false;
    d.status = "approved";
    d.userId = userId;
    d.issuedAgentKey = issuedAgentKey;
    return true;
  }

  async consumeDeviceCode(deviceCode: string): Promise<void> {
    const d = this.deviceCodes.get(deviceCode);
    if (d) {
      d.status = "consumed";
      d.issuedAgentKey = null;
    }
  }

  async createOAuthClient(rec: OAuthClientRecord): Promise<OAuthClientRecord> {
    this.oauthClients.set(rec.clientId, rec);
    return rec;
  }

  async getOAuthClient(clientId: string): Promise<OAuthClientRecord | null> {
    return this.oauthClients.get(clientId) || null;
  }

  async listOAuthClientsByUser(userId: string): Promise<OAuthClientRecord[]> {
    return [...this.oauthClients.values()].filter((c) => c.ownerUserId === userId);
  }

  async createOAuthCode(rec: OAuthCodeRecord): Promise<void> {
    this.oauthCodes.set(rec.codeHash, rec);
  }

  async consumeOAuthCode(rawCode: string): Promise<OAuthCodeRecord | null> {
    const hash = sha256Hex(rawCode);
    const rec = this.oauthCodes.get(hash);
    if (!rec) return null;
    this.oauthCodes.delete(hash);
    if (rec.expiresAt.getTime() <= Date.now()) return null;
    return rec;
  }

  async createOAuthToken(userId: string, clientId: string, rawToken: string, scope: string, resource: string | null, expiresAt: Date): Promise<OAuthTokenRecord> {
    const rec = {
      id: randomId("oat", 10), userId, clientId, tokenHash: sha256Hex(rawToken),
      scope, resource, expiresAt, revokedAt: null, createdAt: new Date(),
    };
    this.oauthTokens.set(rec.id, rec);
    return rec;
  }

  async verifyOAuthToken(rawToken: string): Promise<{ userId: string; clientId: string; scope: string; resource: string | null } | null> {
    const hash = sha256Hex(rawToken);
    for (const t of this.oauthTokens.values()) {
      if (t.tokenHash === hash && !t.revokedAt && t.expiresAt.getTime() > Date.now()) {
        return { userId: t.userId, clientId: t.clientId, scope: t.scope, resource: t.resource };
      }
    }
    return null;
  }

  async listOAuthTokens(userId: string): Promise<OAuthTokenRecord[]> {
    return [...this.oauthTokens.values()].filter((t) => t.userId === userId && !t.revokedAt);
  }

  async revokeOAuthToken(userId: string, tokenId: string): Promise<boolean> {
    const t = this.oauthTokens.get(tokenId);
    if (!t || t.userId !== userId || t.revokedAt) return false;
    t.revokedAt = new Date();
    return true;
  }

  async upsertUserTunnels(userId: string, deviceName: string, servers: Array<{ slug: string; name: string; deviceName?: string; toolsCount?: number }>): Promise<void> {
    for (const t of this.tunnels.values()) {
      if (t.userId === userId) t.status = "offline";
    }
    for (const s of servers) {
      const slug = s.slug.toLowerCase();
      const key = `${userId}:${slug}`;
      const existing = this.tunnels.get(key);
      this.tunnels.set(key, {
        id: existing?.id || randomId("tun", 10),
        userId,
        slug,
        displayName: s.name,
        deviceName: s.deviceName || deviceName,
        status: "online",
        toolsCount: s.toolsCount ?? 0,
        lastConnectedAt: new Date(),
      });
    }
  }

  async markUserTunnelsOffline(userId: string): Promise<void> {
    for (const t of this.tunnels.values()) {
      if (t.userId === userId) t.status = "offline";
    }
  }

  async listUserTunnels(userId: string): Promise<TunnelRecord[]> {
    return [...this.tunnels.values()].filter((t) => t.userId === userId);
  }

  async listMcpConfigs(userId: string): Promise<McpConfigRecord[]> {
    return [...this.mcpConfigs.values()].filter((c) => c.userId === userId);
  }

  async createMcpConfig(
    userId: string,
    data: { slug: string; displayName: string; transport?: "stdio" | "http"; command?: string; args?: string[]; env?: Record<string, string>; url?: string; headers?: Record<string, string>; enabled?: boolean }
  ): Promise<McpConfigRecord> {
    const slug = data.slug.toLowerCase();
    for (const c of this.mcpConfigs.values()) {
      if (c.userId === userId && c.slug === slug) throw new Error("Slug already exists");
    }
    const now = new Date();
    const rec: McpConfigRecord = {
      id: randomId("cfg", 10),
      userId,
      slug,
      displayName: data.displayName,
      transport: data.transport === "http" ? "http" : "stdio",
      command: data.command || "",
      args: data.args || [],
      env: data.env || {},
      url: data.url || "",
      headers: data.headers || {},
      enabled: data.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    this.mcpConfigs.set(rec.id, rec);
    return rec;
  }

  async updateMcpConfig(
    userId: string,
    id: string,
    data: Partial<{ slug: string; displayName: string; transport: "stdio" | "http"; command: string; args: string[]; env: Record<string, string>; url: string; headers: Record<string, string>; enabled: boolean }>
  ): Promise<McpConfigRecord | null> {
    const cur = this.mcpConfigs.get(id);
    if (!cur || cur.userId !== userId) return null;
    if (data.slug !== undefined) cur.slug = data.slug.toLowerCase();
    if (data.displayName !== undefined) cur.displayName = data.displayName;
    if (data.transport !== undefined) cur.transport = data.transport;
    if (data.command !== undefined) cur.command = data.command;
    if (data.args !== undefined) cur.args = data.args;
    if (data.env !== undefined) cur.env = data.env;
    if (data.url !== undefined) cur.url = data.url;
    if (data.headers !== undefined) cur.headers = data.headers;
    if (data.enabled !== undefined) cur.enabled = data.enabled;
    cur.updatedAt = new Date();
    return cur;
  }

  async deleteMcpConfig(userId: string, id: string): Promise<boolean> {
    const cur = this.mcpConfigs.get(id);
    if (!cur || cur.userId !== userId) return false;
    return this.mcpConfigs.delete(id);
  }

  async getRouterDisabledSlugs(userId: string): Promise<string[]> {
    return [...(this.routerDisabledSlugs.get(userId) || [])];
  }

  async setRouterDisabledSlugs(userId: string, disabledSlugs: string[]): Promise<string[]> {
    const normalized = [...new Set(disabledSlugs.map((s) => String(s).trim().toLowerCase()).filter(Boolean))];
    this.routerDisabledSlugs.set(userId, normalized);
    return normalized;
  }

  async getAdminStats(): Promise<AdminStats> {
    const now = Date.now();
    return {
      totalUsers: this.users.size,
      totalServers: this.mcpConfigs.size,
      totalActiveOAuth: [...this.oauthTokens.values()].filter((t) => !t.revokedAt && t.expiresAt.getTime() > now).length,
      totalApiTokens: [...this.apiTokens.values()].filter((t) => !t.revokedAt).length,
    };
  }

  async listAllUsersAdmin(): Promise<AdminUserSummary[]> {
    const now = Date.now();
    return [...this.users.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        createdAt: u.createdAt,
        serversCount: [...this.mcpConfigs.values()].filter((c) => c.userId === u.id).length,
        activeOAuthCount: [...this.oauthTokens.values()].filter((t) => t.userId === u.id && !t.revokedAt && t.expiresAt.getTime() > now).length,
        apiTokensCount: [...this.apiTokens.values()].filter((t) => t.userId === u.id && !t.revokedAt).length,
      }));
  }

  async deleteUser(userId: string): Promise<boolean> {
    const existed = this.users.delete(userId);
    if (!existed) return false;
    for (const [k, s] of this.sessions.entries()) if (s.userId === userId) this.sessions.delete(k);
    for (const [k, v] of this.agentKeys.entries()) if (v.userId === userId) this.agentKeys.delete(k);
    for (const [k, v] of this.apiTokens.entries()) if (v.userId === userId) this.apiTokens.delete(k);
    for (const [k, v] of this.oauthTokens.entries()) if (v.userId === userId) this.oauthTokens.delete(k);
    for (const [k, v] of this.tunnels.entries()) if (v.userId === userId) this.tunnels.delete(k);
    for (const [k, v] of this.mcpConfigs.entries()) if (v.userId === userId) this.mcpConfigs.delete(k);
    this.routerDisabledSlugs.delete(userId);
    return true;
  }
}
