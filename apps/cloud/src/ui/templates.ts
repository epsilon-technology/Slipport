function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — MCP Relay</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    body { background: #09090b; color: #f4f4f5; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
    code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  </style>
</head>
<body class="min-h-screen antialiased">
  ${body}
</body>
</html>`;
}

export function renderAuthPage(opts: { mode: "login" | "register"; next?: string; error?: string }): string {
  const isLogin = opts.mode === "login";
  const nextVal = escapeHtml(opts.next || "/");
  return layout(
    isLogin ? "Sign In" : "Create Account",
    `<div class="min-h-screen flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-xl">
        <div class="mb-6">
          <div class="inline-flex items-center gap-2 text-xs font-medium text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2.5 py-1 rounded-full mb-3">
            MCP Relay · Free MVP
          </div>
          <h1 class="text-2xl font-semibold tracking-tight">${isLogin ? "Sign in to MCP Relay" : "Create your free account"}</h1>
          <p class="text-sm text-zinc-400 mt-1">Expose local MCP servers to Claude, Gemini & Cursor with built-in OAuth 2.1.</p>
        </div>
        ${opts.error ? `<div class="mb-4 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">${escapeHtml(opts.error)}</div>` : ""}
        <form method="POST" action="${isLogin ? "/auth/login" : "/auth/register"}" class="space-y-4">
          <input type="hidden" name="next" value="${nextVal}" />
          ${!isLogin ? `<div>
            <label class="block text-xs font-medium text-zinc-300 mb-1">Name</label>
            <input name="name" required placeholder="Alex Rivera" class="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500" />
          </div>` : ""}
          <div>
            <label class="block text-xs font-medium text-zinc-300 mb-1">Email</label>
            <input type="email" name="email" required placeholder="you@example.com" class="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500" />
          </div>
          <div>
            <label class="block text-xs font-medium text-zinc-300 mb-1">Password</label>
            <input type="password" name="password" required minlength="6" placeholder="••••••••" class="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-sky-500" />
          </div>
          <button type="submit" class="w-full bg-sky-500 hover:bg-sky-400 text-zinc-950 font-medium rounded-lg py-2.5 text-sm transition">
            ${isLogin ? "Sign In" : "Create Free Account"}
          </button>
        </form>
        <p class="text-xs text-zinc-400 text-center mt-5">
          ${isLogin
            ? `No account yet? <a href="/register?next=${encodeURIComponent(opts.next || "/")}" class="text-sky-400 hover:underline">Create one free</a>`
            : `Already have an account? <a href="/login?next=${encodeURIComponent(opts.next || "/")}" class="text-sky-400 hover:underline">Sign in</a>`}
        </p>
      </div>
    </div>`
  );
}

export function renderOAuthConsentPage(opts: {
  userEmail: string;
  clientName: string;
  clientId: string;
  redirectUri: string;
  scope: string;
  resource: string;
  state: string;
  codeChallenge: string;
  codeChallengeMethod: string;
}): string {
  return layout(
    "Authorize MCP Client",
    `<div class="min-h-screen flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-xl">
        <div class="text-xs font-medium text-sky-400 uppercase tracking-wider mb-2">OAuth 2.1 Authorization</div>
        <h1 class="text-xl font-semibold">Authorize <span class="text-sky-400">${escapeHtml(opts.clientName)}</span>?</h1>
        <p class="text-sm text-zinc-400 mt-2">
          Signed in as <strong class="text-zinc-200">${escapeHtml(opts.userEmail)}</strong>.
          This AI client is requesting permission to invoke your connected local MCP servers via MCP Relay.
        </p>
        <div class="mt-4 bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-xs space-y-1.5 text-zinc-300">
          <div><span class="text-zinc-500">Scope:</span> <code>${escapeHtml(opts.scope || "mcp")}</code></div>
          ${opts.resource ? `<div class="break-all"><span class="text-zinc-500">Resource:</span> <code>${escapeHtml(opts.resource)}</code></div>` : ""}
          <div class="break-all"><span class="text-zinc-500">Redirect:</span> <code>${escapeHtml(opts.redirectUri)}</code></div>
        </div>
        <form method="POST" action="/oauth/authorize" class="mt-6 flex gap-3">
          <input type="hidden" name="client_id" value="${escapeHtml(opts.clientId)}" />
          <input type="hidden" name="redirect_uri" value="${escapeHtml(opts.redirectUri)}" />
          <input type="hidden" name="scope" value="${escapeHtml(opts.scope)}" />
          <input type="hidden" name="resource" value="${escapeHtml(opts.resource)}" />
          <input type="hidden" name="state" value="${escapeHtml(opts.state)}" />
          <input type="hidden" name="code_challenge" value="${escapeHtml(opts.codeChallenge)}" />
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(opts.codeChallengeMethod)}" />
          <button type="submit" name="decision" value="deny" class="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-lg py-2.5 text-sm">
            Deny
          </button>
          <button type="submit" name="decision" value="approve" class="flex-1 bg-sky-500 hover:bg-sky-400 text-zinc-950 font-medium rounded-lg py-2.5 text-sm">
            Allow Access
          </button>
        </form>
      </div>
    </div>`
  );
}

export function renderDeviceApprovePage(opts: { userEmail: string; userCode?: string; message?: string; error?: string }): string {
  return layout(
    "Authorize CLI Device",
    `<div class="min-h-screen flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-xl">
        <h1 class="text-xl font-semibold">Connect Local CLI Agent</h1>
        <p class="text-sm text-zinc-400 mt-1">Signed in as <strong class="text-zinc-200">${escapeHtml(opts.userEmail)}</strong>. Enter the code shown in your terminal.</p>
        ${opts.message ? `<div class="mt-4 text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">${escapeHtml(opts.message)}</div>` : ""}
        ${opts.error ? `<div class="mt-4 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">${escapeHtml(opts.error)}</div>` : ""}
        <form method="POST" action="/device" class="mt-5 space-y-4">
          <input name="user_code" value="${escapeHtml(opts.userCode || "")}" required placeholder="ABCD-1234" class="w-full text-center tracking-widest uppercase font-mono text-lg bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 focus:outline-none focus:border-sky-500" />
          <button type="submit" class="w-full bg-sky-500 hover:bg-sky-400 text-zinc-950 font-medium rounded-lg py-2.5 text-sm">
            Approve CLI Device
          </button>
        </form>
        <p class="text-xs text-zinc-500 text-center mt-4"><a href="/" class="hover:text-zinc-300">← Back to Dashboard</a></p>
      </div>
    </div>`
  );
}

export function renderDashboardPage(opts: {
  userName: string;
  userEmail: string;
  publicUrl: string;
}): string {
  return layout(
    "Dashboard",
    `<div class="max-w-5xl mx-auto px-4 py-8">
      <header class="flex items-center justify-between border-b border-zinc-800 pb-5 mb-8">
        <div>
          <h1 class="text-xl font-semibold tracking-tight">MCP Relay</h1>
          <p class="text-xs text-zinc-400">${escapeHtml(opts.userName)} · ${escapeHtml(opts.userEmail)}</p>
        </div>
        <div class="flex items-center gap-3">
          <a href="/device" class="text-xs bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg">Approve CLI Code</a>
          <form method="POST" action="/auth/logout">
            <button class="text-xs text-zinc-400 hover:text-zinc-200 px-2 py-1.5">Sign out</button>
          </form>
        </div>
      </header>

      <section class="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 mb-6">
        <h2 class="text-sm font-semibold text-zinc-200 mb-2">Quickstart (60 seconds)</h2>
        <p class="text-xs text-zinc-400 mb-3">Run your local MCP servers and expose them securely with OAuth 2.1 for Claude & Gemini:</p>
        <pre class="bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-xs text-sky-300 overflow-x-auto">npx mcp-relay login --url ${escapeHtml(opts.publicUrl)}
npx mcp-relay init
npx mcp-relay up</pre>
      </section>

      <section class="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 mb-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-sm font-semibold text-zinc-200">Connected Local MCP Servers</h2>
          <button onclick="loadAll()" class="text-xs text-sky-400 hover:underline">Refresh</button>
        </div>
        <div id="tunnels-list" class="space-y-2.5 text-sm text-zinc-400">Loading...</div>
      </section>

      <div class="grid md:grid-cols-2 gap-6">
        <section class="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-zinc-200">Static Bearer Tokens</h2>
            <button onclick="createToken()" class="text-xs bg-sky-500 hover:bg-sky-400 text-zinc-950 font-medium px-2.5 py-1 rounded-lg">+ New Token</button>
          </div>
          <p class="text-xs text-zinc-500 mb-3">Optional for Cursor / n8n / scripts. Claude & Gemini use OAuth 2.1 automatically.</p>
          <div id="new-token-box" class="hidden mb-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-xs text-emerald-200 break-all"></div>
          <div id="tokens-list" class="space-y-2 text-xs text-zinc-400">Loading...</div>
        </section>

        <section class="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-zinc-200">Manual OAuth Client (Optional)</h2>
            <button onclick="createOAuthClient()" class="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium px-2.5 py-1 rounded-lg">+ Generate</button>
          </div>
          <p class="text-xs text-zinc-500 mb-3">Dynamic Client Registration works automatically, or generate static Client ID & Secret for Gemini Advanced Settings.</p>
          <div id="new-oauth-box" class="hidden mb-3 bg-sky-500/10 border border-sky-500/30 rounded-lg p-3 text-xs text-sky-200 break-all"></div>
          <div id="oauth-list" class="space-y-2 text-xs text-zinc-400">Loading...</div>
        </section>
      </div>
    </div>

    <script>
      const PUBLIC_URL = ${JSON.stringify(opts.publicUrl)};

      async function loadAll() {
        const [tRes, tokRes, oaRes] = await Promise.all([
          fetch('/api/tunnels').then(r => r.json()),
          fetch('/api/tokens').then(r => r.json()),
          fetch('/api/oauth-clients').then(r => r.json())
        ]);

        const tEl = document.getElementById('tunnels-list');
        if (!tRes.tunnels?.length) {
          tEl.innerHTML = '<div class="text-xs text-zinc-500 py-3">No local MCP servers connected yet. Run <code>npx mcp-relay up</code> on your machine.</div>';
        } else {
          tEl.innerHTML = tRes.tunnels.map(t => {
            const url = PUBLIC_URL + '/' + t.slug + '/mcp';
            const badge = t.status === 'online'
              ? '<span class="inline-block w-2 h-2 rounded-full bg-emerald-400 mr-1.5"></span><span class="text-emerald-400">Online</span>'
              : '<span class="inline-block w-2 h-2 rounded-full bg-zinc-600 mr-1.5"></span><span class="text-zinc-500">Offline</span>';
            return '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 rounded-xl p-3.5">'
              + '<div><div class="font-medium text-zinc-100">' + t.displayName + ' <span class="text-xs text-zinc-500">(' + t.deviceName + ')</span></div>'
              + '<div class="text-xs text-sky-400 font-mono mt-0.5">' + url + '</div></div>'
              + '<div class="flex items-center gap-3 text-xs">' + badge
              + '<button onclick="navigator.clipboard.writeText(\\'' + url + '\\')" class="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-2.5 py-1 rounded-md">Copy URL</button></div></div>';
          }).join('');
        }

        const tokEl = document.getElementById('tokens-list');
        if (!tokRes.tokens?.length) {
          tokEl.innerHTML = '<div class="text-zinc-500">No static tokens created.</div>';
        } else {
          tokEl.innerHTML = tokRes.tokens.map(tok =>
            '<div class="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2">'
            + '<div><div class="text-zinc-200">' + tok.name + '</div><div class="text-zinc-500 font-mono">' + tok.tokenPrefix + '… · scope: ' + tok.allowedSlug + '</div></div>'
            + (tok.revokedAt ? '<span class="text-red-400">Revoked</span>' : '<button onclick="revokeToken(\\'' + tok.id + '\\')" class="text-red-400 hover:underline">Revoke</button>')
            + '</div>'
          ).join('');
        }

        const oaEl = document.getElementById('oauth-list');
        if (!oaRes.clients?.length) {
          oaEl.innerHTML = '<div class="text-zinc-500">No manual OAuth clients yet.</div>';
        } else {
          oaEl.innerHTML = oaRes.clients.map(c =>
            '<div class="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2">'
            + '<div class="text-zinc-200">' + c.clientName + '</div>'
            + '<div class="text-zinc-500 font-mono break-all">ID: ' + c.clientId + '</div></div>'
          ).join('');
        }
      }

      async function createToken() {
        const name = prompt('Token name (e.g. Cursor Laptop):', 'Cursor');
        if (!name) return;
        const allowedSlug = prompt('Allowed server slug (* for all):', '*') || '*';
        const res = await fetch('/api/tokens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, allowedSlug })
        }).then(r => r.json());
        if (res.token) {
          const box = document.getElementById('new-token-box');
          box.classList.remove('hidden');
          box.innerHTML = '<strong>Copy now (shown once):</strong><br/><code>' + res.token + '</code>';
          loadAll();
        }
      }

      async function revokeToken(id) {
        await fetch('/api/tokens/' + id, { method: 'DELETE' });
        loadAll();
      }

      async function createOAuthClient() {
        const clientName = prompt('Client label (e.g. Gemini Custom App):', 'Gemini');
        if (!clientName) return;
        const res = await fetch('/api/oauth-clients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientName })
        }).then(r => r.json());
        if (res.clientId) {
          const box = document.getElementById('new-oauth-box');
          box.classList.remove('hidden');
          box.innerHTML = '<strong>Copy Client Secret now (shown once):</strong><br/>Client ID: <code>' + res.clientId + '</code><br/>Client Secret: <code>' + res.clientSecret + '</code>';
          loadAll();
        }
      }

      loadAll();
    </script>`
  );
}
