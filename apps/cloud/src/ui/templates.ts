import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function computeCssVersion(): string {
  try {
    const cssPath = fileURLToPath(new URL("../../assets/styles.css", import.meta.url));
    if (existsSync(cssPath)) {
      return createHash("sha256").update(readFileSync(cssPath)).digest("hex").slice(0, 10);
    }
  } catch {
    // fallback below
  }
  return "1";
}

export const CSS_VERSION = computeCssVersion();

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="16" fill="#141413"/>
  <path d="M 44 18 L 24 18 A 8 8 0 0 0 16 26 A 8 8 0 0 0 24 34 L 36 34" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 20 46 L 40 46 A 8 8 0 0 0 48 38 A 8 8 0 0 0 40 30 L 28 30" stroke="#8d8a82" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const BRAND_MARK = `<svg width="26" height="26" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect width="64" height="64" rx="16" fill="#141413"/>
  <path d="M 44 18 L 24 18 A 8 8 0 0 0 16 26 A 8 8 0 0 0 24 34 L 36 34" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 20 46 L 40 46 A 8 8 0 0 0 48 38 A 8 8 0 0 0 40 30 L 28 30" stroke="#8d8a82" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const GITHUB_REPO_URL = "https://github.com/epsilon-technology/Slipport";

const GITHUB_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"/></svg>`;

interface PageMeta {
  title: string;
  exactTitle?: boolean;
  description: string;
  canonicalUrl?: string;
  robots?: string;
  keywords?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  ogImageAlt?: string;
  preloadImage?: { href: string; type?: string };
  jsonLd?: Record<string, unknown>;
}

const DEFAULT_DESCRIPTION =
  "Expose local stdio MCP servers to Claude, Gemini, ChatGPT & Cursor over outbound WSS with built-in OAuth 2.1, PKCE S256 & Dynamic Client Registration.";

function layout(metaInput: string | PageMeta, body: string): string {
  const meta: PageMeta =
    typeof metaInput === "string"
      ? { title: metaInput, description: DEFAULT_DESCRIPTION, robots: "noindex, nofollow" }
      : metaInput;

  const fullTitle = meta.exactTitle ? meta.title : `${meta.title} — Slipport`;
  const robots = meta.robots || "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  const ogType = meta.ogType || "website";
  const ogImageAlt =
    meta.ogImageAlt || "Slipport — The local-to-remote MCP server tunnel with OAuth 2.1, Zero Port Forwarding, and Live Sync";

  const socialTags = meta.canonicalUrl
    ? `
  <link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />
  <meta property="og:site_name" content="Slipport" />
  <meta property="og:type" content="${ogType}" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />
  <meta property="og:title" content="${escapeHtml(fullTitle)}" />
  <meta property="og:description" content="${escapeHtml(meta.description)}" />${
    meta.ogImage
      ? `
  <meta property="og:image" content="${escapeHtml(meta.ogImage)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(meta.ogImage)}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}" />`
      : ""
  }
  <meta name="twitter:card" content="${meta.ogImage ? "summary_large_image" : "summary"}" />
  <meta name="twitter:title" content="${escapeHtml(fullTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(meta.description)}" />${
    meta.ogImage
      ? `
  <meta name="twitter:image" content="${escapeHtml(meta.ogImage)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt)}" />`
      : ""
  }`
    : "";

  const preloadTag = meta.preloadImage
    ? `\n  <link rel="preload" as="image" href="${escapeHtml(meta.preloadImage.href)}"${meta.preloadImage.type ? ` type="${escapeHtml(meta.preloadImage.type)}"` : ""} fetchpriority="high" />`
    : "";

  const keywordsTag = meta.keywords ? `\n  <meta name="keywords" content="${escapeHtml(meta.keywords)}" />` : "";

  const jsonLdTag = meta.jsonLd
    ? `\n  <script type="application/ld+json">${serializeJsonLd(meta.jsonLd)}</script>`
    : "";

  const fontsHref =
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(meta.description)}" />${keywordsTag}
  <meta name="robots" content="${escapeHtml(robots)}" />
  <meta name="theme-color" content="#f8f7f4" />
  <meta name="application-name" content="Slipport" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
  <link rel="manifest" href="/site.webmanifest" />${socialTags}${preloadTag}
  <link rel="stylesheet" href="/styles.css?v=${CSS_VERSION}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${fontsHref}" media="print" onload="this.media='all'" />
  <noscript><link rel="stylesheet" href="${fontsHref}" /></noscript>${jsonLdTag}
</head>
<body class="min-h-screen">
  ${body}
</body>
</html>`;
}

const LANDING_FAQS = [
  {
    q: "How do I connect a local stdio MCP server to Claude Web, Gemini, or ChatGPT?",
    a: "Run npx slipport login once to link your computer, start npx slipport up, and add your local MCP server (such as Blender, PostgreSQL, or Filesystem) in the Slipport web console. Paste the generated https://<gateway>/<slug>/mcp URL into Claude or Gemini as a custom connector and approve the OAuth 2.1 prompt.",
  },
  {
    q: "Why use Slipport instead of ngrok or cloudflared for MCP servers?",
    a: "Raw HTTP tunnels like ngrok and cloudflared expose raw ports without the MCP authentication flow AI clients expect. Slipport implements RFC 9728 Protected Resource Metadata, RFC 8414 Authorization Server Metadata, RFC 7591 Dynamic Client Registration, and mandatory PKCE S256 out of the box—plus live web console syncing without restarting local JSON configs.",
  },
  {
    q: "Does Slipport require router port forwarding or expose my IP address?",
    a: "No. Your local Slipport CLI opens an outbound-only TLS WebSocket connection on port 443. No inbound ports are opened, your public IP is never exposed, and you can disable remote config syncing with --local-only or sever all access instantly with Ctrl+C.",
  },
  {
    q: "Which AI clients and automation tools work with Slipport?",
    a: "Slipport works natively with Claude Web and Mobile, Google Gemini, and ChatGPT via built-in OAuth 2.1 + Dynamic Client Registration, as well as Cursor, n8n, and custom scripts using scoped Static Bearer Tokens.",
  },
  {
    q: "Is Slipport free to use?",
    a: "Yes. Slipport is free during Free Beta with up to 5 local MCP servers per account, full OAuth 2.1 + PKCE S256 + DCR, live console sync, static Bearer tokens, and 1-click GitHub or Google sign-in—no credit card required.",
  },
];

export function renderLandingPage(opts: {
  publicUrl: string;
  isLoggedIn: boolean;
  demoVideoUrl?: string;
}): string {
  const cleanPublicUrl = opts.publicUrl.replace(/\/+$/, "");
  const host = cleanPublicUrl.replace(/^https?:\/\//, "");
  const videoUrl = (opts.demoVideoUrl || "").trim();
  const isLocalBuiltInVideo = videoUrl === "/demo.webm" || videoUrl === "/demo.mp4";
  const isDirectVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(videoUrl);

  const localVideoSources =
    videoUrl === "/demo.mp4"
      ? `<source src="/demo.mp4" type="video/mp4" />
          <source src="/demo.webm" type="video/webm" />`
      : `<source src="/demo.webm" type="video/webm" />
          <source src="/demo.mp4" type="video/mp4" />`;

  const demoBodyHtml = videoUrl
    ? isLocalBuiltInVideo
      ? `<div class="aspect-video bg-[#f8f7f4] w-full">
          <video id="hero-demo-video" class="w-full h-full object-cover block" width="1920" height="1080" poster="/demo-poster.webp" autoplay muted loop playsinline controls preload="metadata" aria-label="Slipport local-to-remote MCP server tunnel product demo">
            ${localVideoSources}
          </video>
        </div>`
      : isDirectVideo
        ? `<div class="aspect-video bg-[#f8f7f4] w-full">
            <video id="hero-demo-video" class="w-full h-full object-cover block" width="1920" height="1080" src="${escapeHtml(videoUrl)}" autoplay muted loop playsinline controls preload="metadata" aria-label="Slipport product demo video"></video>
          </div>`
        : `<div class="aspect-video bg-[#141412] w-full">
            <iframe class="w-full h-full border-0" src="${escapeHtml(videoUrl)}" title="Slipport Demo Video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
          </div>`
    : `<div class="bg-[#151513] text-[#e7e5e0] p-7 sm:p-11">
        <!-- Interactive Scene Switcher -->
        <div class="flex flex-wrap items-center justify-between gap-4 pb-6 mb-7 border-b border-[#272622]">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="setDemoScene(0)" id="demo-tab-0" class="demo-tab text-xs font-medium px-3.5 py-2 rounded-lg bg-white text-[#1c1b18] transition">1. Run CLI</button>
            <button type="button" onclick="setDemoScene(1)" id="demo-tab-1" class="demo-tab text-xs font-medium px-3.5 py-2 rounded-lg text-[#a3a098] hover:text-white transition">2. Add in Console</button>
            <button type="button" onclick="setDemoScene(2)" id="demo-tab-2" class="demo-tab text-xs font-medium px-3.5 py-2 rounded-lg text-[#a3a098] hover:text-white transition">3. Connect Claude &amp; Gemini</button>
          </div>
          <button type="button" onclick="toggleDemoPlay()" id="demo-play-btn" class="text-xs font-mono text-[#a3a098] hover:text-white border border-[#2f2e2a] px-3 py-1.5 rounded-lg transition">Pause ❚❚</button>
        </div>

        <!-- Scene 0: CLI -->
        <div id="demo-scene-0" class="demo-scene min-h-[250px] sm:min-h-[270px] flex flex-col justify-center font-mono text-xs sm:text-sm leading-7 space-y-2.5 text-left">
          <div class="text-[#8d8a82] text-xs uppercase tracking-wider mb-1">Local Machine · Outbound WSS (Port 443)</div>
          <div><span class="text-[#78756e]">$</span> <span class="text-white">npx slipport login</span></div>
          <div class="text-[#4ade80]">✓ Authenticated via browser · saved to ~/.slipport/credentials.json</div>
          <div class="pt-2"><span class="text-[#78756e]">$</span> <span class="text-white">npx slipport up</span></div>
          <div class="text-[#93c5fd]">↻ Connected to ${escapeHtml(host)} · Dashboard-Managed mode active</div>
          <div class="text-[#4ade80]">✓ Ready — add or edit servers in your Slipport Console to sync live</div>
        </div>

        <!-- Scene 1: Console -->
        <div id="demo-scene-1" class="demo-scene hidden min-h-[250px] sm:min-h-[270px] flex flex-col justify-center text-left">
          <div class="rounded-2xl bg-[#f8f7f4] text-[#1c1b18] p-6 sm:p-7 border border-[#e6e4df] space-y-4">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <span class="w-2.5 h-2.5 rounded-full bg-[#16a34a]"></span>
                <span class="text-xs font-semibold">Slipport Admin Console · Live Sync</span>
              </div>
              <span class="text-[11px] font-medium text-[#15803d] bg-[#dcfce7] px-2.5 py-0.5 rounded-full">Synced in 42ms</span>
            </div>
            <div class="bg-white rounded-xl border border-[#e6e4df] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="text-sm font-semibold">Blender Local <span class="ml-2 text-[11px] font-medium text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2 py-0.5 rounded-full">Online</span></div>
                <div class="text-xs font-mono text-[#2563eb] mt-1">https://${escapeHtml(host)}/blender/mcp</div>
              </div>
              <code class="text-xs bg-[#f4f2ee] text-[#474540] px-2.5 py-1.5 rounded-lg">uvx blender-mcp</code>
            </div>
            <div class="bg-white rounded-xl border border-[#e6e4df] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="text-sm font-semibold">PostgreSQL Local <span class="ml-2 text-[11px] font-medium text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2 py-0.5 rounded-full">Online</span></div>
                <div class="text-xs font-mono text-[#2563eb] mt-1">https://${escapeHtml(host)}/postgres/mcp</div>
              </div>
              <code class="text-xs bg-[#f4f2ee] text-[#474540] px-2.5 py-1.5 rounded-lg">npx @modelcontextprotocol/server-postgres</code>
            </div>
          </div>
        </div>

        <!-- Scene 2: Claude & Gemini OAuth -->
        <div id="demo-scene-2" class="demo-scene hidden min-h-[250px] sm:min-h-[270px] flex flex-col justify-center text-left">
          <div class="grid sm:grid-cols-2 gap-5">
            <div class="rounded-2xl bg-[#1f1e1b] border border-[#2f2e2a] p-6 space-y-3">
              <div class="text-xs font-medium text-[#93c5fd]">Claude / Gemini Custom Connector</div>
              <div class="text-xs font-mono bg-[#141412] border border-[#2c2b28] rounded-lg px-3 py-2.5 text-white break-all">https://${escapeHtml(host)}/blender/mcp</div>
              <div class="space-y-1.5 text-xs text-[#a3a098] pt-1">
                <div class="text-[#4ade80]">✓ Connected to server</div>
                <div class="text-[#4ade80]">✓ Discovered OAuth 2.1 metadata</div>
                <div class="text-[#4ade80]">✓ Dynamic Client Registration complete</div>
              </div>
            </div>
            <div class="rounded-2xl bg-white text-[#1c1b18] p-6 border border-[#e6e4df] flex flex-col justify-between space-y-4">
              <div>
                <div class="text-[11px] font-semibold uppercase tracking-wider text-[#2563eb]">OAuth 2.1 Consent</div>
                <div class="text-base font-semibold mt-1">Allow Claude to access Blender?</div>
                <p class="text-xs text-[#62605b] mt-1.5">PKCE S256 verified · Revoke anytime in Console.</p>
              </div>
              <div class="flex gap-2.5">
                <span class="flex-1 text-center text-xs font-medium border border-[#dcdad4] rounded-lg py-2 text-[#62605b]">Deny</span>
                <span class="flex-1 text-center text-xs font-medium bg-[#2563eb] text-white rounded-lg py-2">Allow Access ✓</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Subtle Progress Bar -->
        <div class="mt-7 h-1 w-full bg-[#272622] rounded-full overflow-hidden">
          <div id="demo-progress" class="h-full bg-[#3b82f6] transition-all duration-300" style="width: 33%"></div>
        </div>
      </div>`;

  const landingDescription =
    "Expose local stdio MCP servers (Blender, Postgres, Filesystem) to Claude, Gemini & Cursor over outbound WSS with built-in OAuth 2.1 & DCR. Free Beta.";

  const jsonLdGraph: Array<Record<string, unknown>> = [
    {
      "@type": "Organization",
      "@id": `${cleanPublicUrl}/#organization`,
      name: "Slipport",
      url: `${cleanPublicUrl}/`,
      logo: {
        "@type": "ImageObject",
        url: `${cleanPublicUrl}/apple-touch-icon.png`,
        width: 180,
        height: 180,
      },
      description: landingDescription,
    },
    {
      "@type": "WebSite",
      "@id": `${cleanPublicUrl}/#website`,
      url: `${cleanPublicUrl}/`,
      name: "Slipport",
      description: landingDescription,
      publisher: { "@id": `${cleanPublicUrl}/#organization` },
      inLanguage: "en-US",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${cleanPublicUrl}/#software`,
      name: "Slipport",
      applicationCategory: "DeveloperApplication",
      applicationSubCategory: "MCP Server Tunnel & OAuth 2.1 Gateway",
      operatingSystem: "macOS, Windows, Linux",
      softwareVersion: "0.1.1",
      url: `${cleanPublicUrl}/`,
      description: landingDescription,
      image: `${cleanPublicUrl}/og-image.png`,
      screenshot: `${cleanPublicUrl}/og-image.png`,
      publisher: { "@id": `${cleanPublicUrl}/#organization` },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        description: "Free Beta — up to 5 local MCP servers, built-in OAuth 2.1 + PKCE S256 + DCR, and live console sync.",
      },
      featureList: [
        "Outbound-only TLS WebSocket tunnel on port 443 with zero router port forwarding",
        "Built-in OAuth 2.1 with mandatory PKCE S256, RFC 9728, RFC 8414, and RFC 7591 Dynamic Client Registration",
        "Streamable HTTP MCP remote endpoints for Claude Web & Mobile, Google Gemini, ChatGPT, Cursor, and n8n",
        "Dashboard-managed MCP server configuration with instant live CLI sync",
        "Scoped static Bearer tokens with one-click revocation",
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${cleanPublicUrl}/#faq`,
      mainEntity: LANDING_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ];

  if (isLocalBuiltInVideo) {
    jsonLdGraph.push({
      "@type": "VideoObject",
      "@id": `${cleanPublicUrl}/#demo-video`,
      name: "Slipport — Local-to-Remote MCP Server Tunnel Demo",
      description:
        "Walkthrough showing how Slipport turns local stdio MCP servers like Blender, PostgreSQL, and Filesystem into secure OAuth 2.1 remote endpoints for Claude, Gemini, ChatGPT, and Cursor.",
      thumbnailUrl: [`${cleanPublicUrl}/demo-poster.webp`, `${cleanPublicUrl}/og-image.png`],
      contentUrl: `${cleanPublicUrl}${videoUrl}`,
      embedUrl: `${cleanPublicUrl}/#demo`,
      duration: "PT44S",
      uploadDate: "2026-12-04T00:00:00Z",
      publisher: { "@id": `${cleanPublicUrl}/#organization` },
    });
  }

  const faqHtml = LANDING_FAQS.map(
    (item, idx) => `<details class="group rounded-2xl border border-[#e6e4df] bg-white px-6 py-5 sm:px-7 sm:py-6"${idx === 0 ? " open" : ""}>
                <summary class="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-semibold text-[#1c1b18]">
                  <span>${escapeHtml(item.q)}</span>
                  <span aria-hidden="true" class="shrink-0 text-xl leading-none text-[#78756e] transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p class="mt-3.5 text-sm leading-relaxed text-[#62605b]">${escapeHtml(item.a)}</p>
              </details>`
  ).join("\n              ");

  return layout(
    {
      title: "Slipport — Local-to-Remote MCP Server Tunnel with OAuth 2.1",
      exactTitle: true,
      description: landingDescription,
      keywords:
        "MCP server tunnel, local to remote MCP, Model Context Protocol, OAuth 2.1 MCP, Claude custom connector MCP, Gemini MCP server, Cursor remote MCP, ngrok alternative for MCP, stdio MCP gateway",
      canonicalUrl: `${cleanPublicUrl}/`,
      ogType: "website",
      ogImage: `${cleanPublicUrl}/og-image.png`,
      preloadImage: isLocalBuiltInVideo ? { href: "/demo-poster.webp", type: "image/webp" } : undefined,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": jsonLdGraph,
      },
    },
    `<a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-[#1c1b18] focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white">Skip to main content</a>
    <div class="min-h-screen flex flex-col">
      <!-- Clean Sticky Navigation -->
      <header class="sticky top-0 z-30 bg-[#f8f7f4]/90 backdrop-blur border-b border-[#e6e4df]">
        <div class="max-w-5xl mx-auto px-6 sm:px-10 h-20 flex items-center justify-between gap-4">
          <a href="/" class="flex items-center gap-3" aria-label="Slipport home">
            ${BRAND_MARK}
            <span class="text-lg font-semibold tracking-tight text-[#1c1b18]">Slipport</span>
          </a>
          <nav aria-label="Primary" class="hidden md:flex items-center gap-8 text-sm text-[#62605b]">
            <a href="#demo" class="hover:text-[#1c1b18] transition">Demo</a>
            <a href="#architecture" class="hover:text-[#1c1b18] transition">Architecture</a>
            <a href="#why" class="hover:text-[#1c1b18] transition">Why Slipport</a>
            <a href="#security" class="hover:text-[#1c1b18] transition">Security</a>
            <a href="#faq" class="hover:text-[#1c1b18] transition">FAQ</a>
            <a href="/docs" class="hover:text-[#1c1b18] transition font-medium text-[#1c1b18]">Docs</a>
          </nav>
          <div class="flex items-center gap-2.5 sm:gap-3">
            <a href="/docs" class="md:hidden text-sm font-medium text-[#474540] hover:text-[#1c1b18] px-2 py-2">Docs</a>
            <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" aria-label="Slipport on GitHub" title="GitHub Repository" class="inline-flex items-center justify-center text-[#62605b] hover:text-[#1c1b18] p-2 rounded-lg transition">${GITHUB_ICON}</a>
            ${
              opts.isLoggedIn
                ? `<a href="/dashboard" class="btn-primary text-sm font-medium px-4 sm:px-5 py-2.5 rounded-xl">Go to Dashboard →</a>`
                : `<a href="/login" class="hidden sm:inline text-sm font-medium text-[#62605b] hover:text-[#1c1b18] px-3.5 py-2.5">Sign in</a>
                   <a href="/register" class="btn-primary text-sm font-medium px-4 sm:px-5 py-2.5 rounded-xl">Start free</a>`
            }
          </div>
        </div>
      </header>

      <main id="main-content" class="flex-1">
        <!-- Centered Hero (3-Second Clarity) -->
        <section class="max-w-5xl mx-auto px-6 sm:px-10 pt-20 pb-24 sm:pt-28 sm:pb-32">
          <div class="max-w-3xl mx-auto text-center">
            <div class="inline-flex items-center gap-2.5 text-xs font-medium text-[#2563eb] bg-[#eff4ff] border border-[#d6e4ff] px-4 py-1.5 rounded-full mb-8">
              <span class="w-1.5 h-1.5 rounded-full bg-[#2563eb]"></span>
              Local-to-Remote MCP Server Tunnel · Free Beta
            </div>
            <h1 class="text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.06] text-[#1c1b18]">
              Turn local MCP servers into secure remote endpoints.
            </h1>
            <p class="mt-7 text-lg sm:text-xl leading-relaxed text-[#62605b] max-w-2xl mx-auto">
              Expose Blender, Postgres, Filesystem, or any local stdio MCP to Claude, Gemini &amp; Cursor—with built-in OAuth 2.1, zero port forwarding, and a clean web console.
            </p>

            <div class="mt-10 flex flex-wrap items-center justify-center gap-3.5">
              <a href="${opts.isLoggedIn ? "/dashboard" : "/register"}" class="btn-primary text-sm sm:text-base font-medium px-8 py-3.5 rounded-xl">
                ${opts.isLoggedIn ? "Go to Dashboard" : "Start free — no card required"}
              </a>
              <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="btn-secondary text-sm sm:text-base font-medium px-6 py-3.5 rounded-xl inline-flex items-center gap-2.5">
                ${GITHUB_ICON}
                <span>View on GitHub</span>
              </a>
            </div>

            <!-- Copyable 1-Line CLI Pill -->
            <div class="mt-8 inline-flex items-center gap-3 bg-white border border-[#e4e2dc] rounded-full pl-5 pr-2 py-2 shadow-sm">
              <code class="text-xs sm:text-sm font-mono text-[#1c1b18]"><span class="text-[#8a8780] mr-1.5">$</span>npx slipport up</code>
              <button type="button" onclick="copyLandingCmd()" id="copy-hero-btn" class="text-xs font-medium bg-[#f4f2ee] hover:bg-[#e8e5de] text-[#1c1b18] px-3.5 py-1.5 rounded-full transition">Copy</button>
            </div>
          </div>

          <!-- Centered Video / Interactive Demo Showcase -->
          <div id="demo" class="mt-16 sm:mt-20 max-w-4xl mx-auto">
            <div class="rounded-[24px] bg-white border border-[#e4e2dc] shadow-[0_24px_70px_-24px_rgba(28,27,24,0.18)] overflow-hidden">
              ${
                isDirectVideo
                  ? ""
                  : `<div class="px-6 py-4 bg-[#f4f2ee] border-b border-[#e6e4df] flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <span class="w-3 h-3 rounded-full bg-[#dcdad4]"></span>
                  <span class="w-3 h-3 rounded-full bg-[#dcdad4]"></span>
                  <span class="w-3 h-3 rounded-full bg-[#dcdad4]"></span>
                </div>
                <div class="text-xs font-mono text-[#78756e]">${videoUrl ? "product demo · slipport" : "interactive walkthrough · slipport"}</div>
                <div class="w-12"></div>
              </div>`
              }
              ${demoBodyHtml}
            </div>
          </div>

          <!-- Compatibility Strip -->
          <div class="mt-16 pt-12 border-t border-[#e6e4df] text-center space-y-5">
            <p class="text-xs uppercase tracking-[0.18em] font-medium text-[#8a8780]">Works natively with</p>
            <div class="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-sm sm:text-base font-medium text-[#474540]">
              <span>Claude Web &amp; Mobile</span>
              <span>Google Gemini</span>
              <span>ChatGPT</span>
              <span>Cursor</span>
              <span>n8n</span>
            </div>
          </div>
        </section>

        <!-- Centered Architecture Diagram Section -->
        <section id="architecture" class="border-t border-[#e6e4df] bg-white">
          <div class="max-w-5xl mx-auto px-6 sm:px-10 py-24 sm:py-32">
            <div class="max-w-2xl mx-auto text-center mb-16">
              <p class="text-xs font-semibold uppercase tracking-widest text-[#2563eb] mb-3">Architecture</p>
              <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight">How your local tools reach the cloud safely.</h2>
              <p class="text-base text-[#62605b] mt-4 leading-relaxed">
                Slipport reverses the connection: your laptop dials out over TLS WebSocket, while Slipport handles OAuth 2.1 discovery, PKCE verification, and Streamable HTTP routing.
              </p>
            </div>

            <div class="card bg-[#f8f7f4] p-6 sm:p-10 overflow-x-auto">
              <svg viewBox="0 0 880 180" class="w-full min-w-[640px] h-auto" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Slipport local-to-remote MCP tunnel architecture">
                <defs>
                  <marker id="slp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M 2 1.5 L 8 5 L 2 8.5" fill="none" stroke="#62605b" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                  </marker>
                </defs>

                <!-- Node 1: Local MCP -->
                <rect x="16" y="42" width="184" height="96" rx="18" fill="#ffffff" stroke="#e2e0da" stroke-width="1.25"/>
                <text x="108" y="80" text-anchor="middle" font-size="14" font-weight="600" fill="#1c1b18">Local MCP Server</text>
                <text x="108" y="104" text-anchor="middle" font-size="12" fill="#62605b">Blender · DB · Filesystem</text>

                <!-- Connector 1 -> 2 -->
                <line x1="208" y1="90" x2="254" y2="90" stroke="#62605b" stroke-width="1.4" stroke-dasharray="3 4" marker-end="url(#slp-arrow)"/>
                <text x="231" y="76" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#78756e">stdio</text>

                <!-- Node 2: Slipport CLI -->
                <rect x="262" y="42" width="176" height="96" rx="18" fill="#ffffff" stroke="#e2e0da" stroke-width="1.25"/>
                <text x="350" y="80" text-anchor="middle" font-size="14" font-weight="600" fill="#1c1b18">Slipport CLI</text>
                <text x="350" y="104" text-anchor="middle" font-size="12" font-family="JetBrains Mono, monospace" fill="#62605b">npx slipport up</text>

                <!-- Connector 2 -> 3 -->
                <line x1="446" y1="90" x2="504" y2="90" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="3 4" marker-end="url(#slp-arrow)"/>
                <rect x="448" y="58" width="54" height="20" rx="10" fill="#eff4ff"/>
                <text x="475" y="72" text-anchor="middle" font-size="10.5" font-family="JetBrains Mono, monospace" fill="#2563eb">WSS 443</text>

                <!-- Node 3: Slipport Cloud (Focal) -->
                <rect x="512" y="34" width="188" height="112" rx="20" fill="#eff4ff" stroke="#2563eb" stroke-width="1.5"/>
                <text x="606" y="76" text-anchor="middle" font-size="14.5" font-weight="600" fill="#1c1b18">Slipport Gateway</text>
                <text x="606" y="100" text-anchor="middle" font-size="12" fill="#2563eb">OAuth 2.1 + DCR</text>
                <text x="606" y="120" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#474540">/{slug}/mcp</text>

                <!-- Connector 3 -> 4 -->
                <line x1="708" y1="90" x2="746" y2="90" stroke="#62605b" stroke-width="1.4" stroke-dasharray="3 4" marker-end="url(#slp-arrow)"/>
                <text x="727" y="76" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#78756e">HTTPS</text>

                <!-- Node 4: AI Clients -->
                <rect x="754" y="42" width="112" height="96" rx="18" fill="#1c1b18"/>
                <text x="810" y="80" text-anchor="middle" font-size="14" font-weight="600" fill="#ffffff">AI Clients</text>
                <text x="810" y="104" text-anchor="middle" font-size="11.5" fill="#b8b5ad">Claude · Gemini</text>
              </svg>
            </div>
          </div>
        </section>

        <!-- Why Slipport vs Raw Tunnels -->
        <section id="why" class="border-t border-[#e6e4df]">
          <div class="max-w-5xl mx-auto px-6 sm:px-10 py-24 sm:py-32">
            <div class="max-w-2xl mx-auto text-center mb-16">
              <p class="text-xs font-semibold uppercase tracking-widest text-[#2563eb] mb-3">Why not raw tunnels?</p>
              <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight">Built specifically for Remote MCP auth, not just raw HTTP forwarding.</h2>
            </div>

            <div class="grid md:grid-cols-2 gap-8">
              <div class="rounded-2xl border border-[#e6e4df] bg-white p-9 sm:p-11">
                <div class="text-xs font-semibold uppercase tracking-wider text-[#78756e] mb-4">ngrok / cloudflared</div>
                <h3 class="text-xl font-semibold mb-6">Raw tunnel, DIY auth</h3>
                <ul class="space-y-4 text-sm text-[#62605b] leading-relaxed">
                  <li class="flex gap-3"><span class="text-[#a3a098]">✕</span><span>Exposes an unprotected public URL—anyone with the link can invoke tools on your laptop.</span></li>
                  <li class="flex gap-3"><span class="text-[#a3a098]">✕</span><span>No OAuth 2.1 discovery (<code class="text-xs bg-[#f4f2ee] px-1.5 py-0.5 rounded">/.well-known/*</code>), which Claude &amp; Gemini custom connectors expect.</span></li>
                  <li class="flex gap-3"><span class="text-[#a3a098]">✕</span><span>Requires editing local JSON configs and restarting processes every time you add a tool.</span></li>
                </ul>
              </div>

              <div class="rounded-2xl border-2 border-[#2563eb]/20 bg-[#f7faff] p-9 sm:p-11">
                <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb] mb-4">Slipport</div>
                <h3 class="text-xl font-semibold mb-6">Zero-config MCP gateway</h3>
                <ul class="space-y-4 text-sm text-[#2c2b28] leading-relaxed">
                  <li class="flex gap-3"><span class="text-[#16a34a] font-semibold">✓</span><span><strong>Built-in OAuth 2.1 + PKCE + DCR</strong>: paste your URL into Claude or Gemini, click Allow, and you're connected.</span></li>
                  <li class="flex gap-3"><span class="text-[#16a34a] font-semibold">✓</span><span><strong>Dashboard-managed servers</strong>: add, edit, pause, or delete local MCP servers from the web console with real-time sync.</span></li>
                  <li class="flex gap-3"><span class="text-[#16a34a] font-semibold">✓</span><span><strong>Static Bearer Tokens included</strong> for Cursor, n8n, and scripts—scoped per server and revocable in one click.</span></li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <!-- Security & Control -->
        <section id="security" class="border-t border-[#e6e4df] bg-white">
          <div class="max-w-5xl mx-auto px-6 sm:px-10 py-24 sm:py-32">
            <div class="max-w-2xl mx-auto text-center mb-16">
              <p class="text-xs font-semibold uppercase tracking-widest text-[#2563eb] mb-3">Security &amp; Control</p>
              <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight">Calm, predictable infrastructure you stay in control of.</h2>
            </div>

            <div class="grid sm:grid-cols-2 gap-8">
              <div class="p-9 rounded-2xl border border-[#e6e4df] bg-[#f8f7f4]/50">
                <h3 class="text-base font-semibold mb-2.5">Zero open inbound ports</h3>
                <p class="text-sm text-[#62605b] leading-relaxed">Your laptop initiates an outbound TLS WebSocket on port 443. No router port forwarding, no public IP exposure.</p>
              </div>
              <div class="p-9 rounded-2xl border border-[#e6e4df] bg-[#f8f7f4]/50">
                <h3 class="text-base font-semibold mb-2.5">OAuth 2.1 with PKCE S256</h3>
                <p class="text-sm text-[#62605b] leading-relaxed">Full RFC 9728 &amp; RFC 8414 discovery with mandatory S256 PKCE—every AI client authenticates cleanly without shared static URLs.</p>
              </div>
              <div class="p-9 rounded-2xl border border-[#e6e4df] bg-[#f8f7f4]/50">
                <h3 class="text-base font-semibold mb-2.5">Transparent local execution</h3>
                <p class="text-sm text-[#62605b] leading-relaxed">Your terminal prints every synced command verbatim. Prefer local config only? Pass <code class="text-xs bg-white border border-[#e6e4df] px-1.5 py-0.5 rounded">--local-only</code> to disable remote sync.</p>
              </div>
              <div class="p-9 rounded-2xl border border-[#e6e4df] bg-[#f8f7f4]/50">
                <h3 class="text-base font-semibold mb-2.5">Instant kill switch</h3>
                <p class="text-sm text-[#62605b] leading-relaxed">Toggle any MCP server off from the web console or press <code class="text-xs bg-white border border-[#e6e4df] px-1.5 py-0.5 rounded">Ctrl+C</code> locally to sever access immediately.</p>
              </div>
            </div>
          </div>
        </section>

        <!-- Frequently Asked Questions (Semantic SEO & Developer Clarity) -->
        <section id="faq" class="border-t border-[#e6e4df]">
          <div class="max-w-3xl mx-auto px-6 sm:px-10 py-24 sm:py-28">
            <div class="text-center mb-12">
              <p class="text-xs font-semibold uppercase tracking-widest text-[#2563eb] mb-3">FAQ</p>
              <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight">Frequently asked questions</h2>
            </div>
            <div class="space-y-3.5">
              ${faqHtml}
            </div>
          </div>
        </section>

        <!-- Centered Free Beta CTA -->
        <section aria-label="Get started with Slipport" class="border-t border-[#e6e4df] bg-white">
          <div class="max-w-5xl mx-auto px-6 sm:px-10 py-20 sm:py-24">
            <div class="rounded-3xl bg-[#1c1b18] text-white p-12 sm:p-16 text-center space-y-6">
              <div class="inline-block text-xs uppercase tracking-[0.2em] text-[#93c5fd] font-medium">Free Beta</div>
              <h2 class="text-3xl sm:text-4xl font-semibold tracking-tight max-w-2xl mx-auto">Start tunneling local MCP servers in under a minute.</h2>
              <p class="text-sm sm:text-base text-[#b8b5ad] max-w-xl mx-auto leading-relaxed">Free during Beta—up to 5 local MCP servers, built-in OAuth 2.1 + DCR, live console sync, and GitHub/Google 1-click sign in.</p>
              <div class="pt-2 flex flex-wrap items-center justify-center gap-4">
                <a href="${opts.isLoggedIn ? "/dashboard" : "/register"}" class="inline-block bg-white hover:bg-[#f2f0ec] text-[#1c1b18] font-medium text-sm sm:text-base px-8 py-4 rounded-xl transition">
                  ${opts.isLoggedIn ? "Go to Dashboard →" : "Create free account →"}
                </a>
                <a href="/docs" class="inline-block border border-[#3a3934] hover:border-[#62605b] text-[#e7e5e0] font-medium text-sm sm:text-base px-7 py-4 rounded-xl transition">
                  Read Documentation
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer class="border-t border-[#e6e4df] py-12">
        <div class="max-w-5xl mx-auto px-6 sm:px-10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-[#62605b]">
          <div class="flex items-center gap-2.5">
            ${BRAND_MARK}
            <span class="font-medium text-[#1c1b18]">Slipport</span>
            <span>· Local-to-Remote MCP Server Tunnel</span>
          </div>
          <nav aria-label="Footer" class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <a href="#demo" class="hover:text-[#1c1b18] transition">Demo</a>
            <a href="#architecture" class="hover:text-[#1c1b18] transition">Architecture</a>
            <a href="#why" class="hover:text-[#1c1b18] transition">Why Slipport</a>
            <a href="#security" class="hover:text-[#1c1b18] transition">Security</a>
            <a href="#faq" class="hover:text-[#1c1b18] transition">FAQ</a>
            <a href="/docs" class="hover:text-[#1c1b18] font-medium text-[#1c1b18] transition">Docs</a>
            <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="hover:text-[#1c1b18] transition inline-flex items-center gap-1.5">GitHub</a>
            <a href="${opts.isLoggedIn ? "/dashboard" : "/login"}" class="hover:text-[#1c1b18] transition">${opts.isLoggedIn ? "Console" : "Sign in"}</a>
          </nav>
        </div>
      </footer>
    </div>

    <script>
      function copyLandingCmd() {
        const text = 'npx slipport up';
        const onCopied = () => {
          const btn = document.getElementById('copy-hero-btn');
          if (!btn) return;
          btn.textContent = 'Copied ✓';
          setTimeout(() => btn.textContent = 'Copy', 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(onCopied).catch(() => {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); onCopied(); } finally { document.body.removeChild(ta); }
          });
        }
      }

      let demoIndex = 0;
      let demoPlaying = true;
      function setDemoScene(idx) {
        demoIndex = idx;
        for (let i = 0; i < 3; i++) {
          const sc = document.getElementById('demo-scene-' + i);
          const tb = document.getElementById('demo-tab-' + i);
          if (!sc || !tb) continue;
          if (i === idx) {
            sc.classList.remove('hidden');
            tb.className = 'demo-tab text-xs font-medium px-3.5 py-2 rounded-lg bg-white text-[#1c1b18] transition';
          } else {
            sc.classList.add('hidden');
            tb.className = 'demo-tab text-xs font-medium px-3.5 py-2 rounded-lg text-[#a3a098] hover:text-white transition';
          }
        }
        const bar = document.getElementById('demo-progress');
        if (bar) bar.style.width = ((idx + 1) * 33.33) + '%';
      }

      function toggleDemoPlay() {
        demoPlaying = !demoPlaying;
        const btn = document.getElementById('demo-play-btn');
        if (btn) btn.textContent = demoPlaying ? 'Pause ❚❚' : 'Play ▶';
      }

      if (document.getElementById('demo-scene-0')) {
        setInterval(() => {
          if (demoPlaying) setDemoScene((demoIndex + 1) % 3);
        }, 4500);
      }

      const heroVideo = document.getElementById('hero-demo-video');
      if (heroVideo) {
        const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) {
          heroVideo.removeAttribute('autoplay');
          heroVideo.pause();
        } else {
          const tryAutoplay = () => {
            heroVideo.muted = true;
            const p = heroVideo.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          };
          if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting) tryAutoplay();
                else heroVideo.pause();
              }
            }, { threshold: 0.25 });
            observer.observe(heroVideo);
          } else {
            heroVideo.addEventListener('canplay', tryAutoplay, { once: true });
            tryAutoplay();
          }
        }
      }
    </script>`
  );
}

const GOOGLE_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.1Z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.1c.95-2.84 3.6-4.96 6.72-4.96Z"/></svg>`;

export function renderAuthPage(opts: {
  mode: "login" | "register";
  next?: string;
  error?: string;
  providers?: { github?: boolean; google?: boolean };
}): string {
  const isLogin = opts.mode === "login";
  const nextRaw = opts.next || "/dashboard";
  const nextVal = escapeHtml(nextRaw);
  const nextQuery = encodeURIComponent(nextRaw);
  const hasGithub = Boolean(opts.providers?.github);
  const hasGoogle = Boolean(opts.providers?.google);
  const hasSocial = hasGithub || hasGoogle;

  const socialButtons = hasSocial
    ? `<div class="space-y-3 mb-7">
        ${hasGithub ? `<a href="/auth/github?next=${nextQuery}" class="w-full btn-secondary font-medium rounded-xl py-3 px-4 text-sm flex items-center justify-center gap-3">${GITHUB_ICON}<span>Continue with GitHub</span></a>` : ""}
        ${hasGoogle ? `<a href="/auth/google?next=${nextQuery}" class="w-full btn-secondary font-medium rounded-xl py-3 px-4 text-sm flex items-center justify-center gap-3">${GOOGLE_ICON}<span>Continue with Google</span></a>` : ""}
      </div>
      <div class="relative mb-7">
        <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-[#e6e4df]"></div></div>
        <div class="relative flex justify-center text-xs"><span class="bg-white px-3 text-[#8a8780]">or continue with email</span></div>
      </div>`
    : "";
  return layout(
    {
      title: isLogin ? "Sign In" : "Create Account",
      description: isLogin
        ? "Sign in to your Slipport console to manage local MCP tunnels and OAuth 2.1 clients."
        : "Create a free Slipport account to expose local MCP servers to Claude, Gemini, and Cursor.",
      robots: "noindex, nofollow",
    },
    `<div class="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <a href="/" class="flex items-center gap-3 mb-10">
        ${BRAND_MARK}
        <span class="text-lg font-semibold tracking-tight">Slipport</span>
      </a>
      <div class="w-full max-w-md card p-8 sm:p-10">
        <div class="mb-8">
          <h1 class="text-2xl font-semibold tracking-tight">${isLogin ? "Sign in to Slipport" : "Create your free account"}</h1>
          <p class="text-sm text-[#62605b] mt-2 leading-relaxed">Manage local MCP tunnels for Claude, Gemini &amp; Cursor from one clean console.</p>
        </div>
        ${opts.error ? `<div class="mb-6 text-sm text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-4 py-3">${escapeHtml(opts.error)}</div>` : ""}
        ${socialButtons}
        <form method="POST" action="${isLogin ? "/auth/login" : "/auth/register"}" class="space-y-5">
          <input type="hidden" name="next" value="${nextVal}" />
          ${!isLogin ? `<div>
            <label for="auth-name" class="block text-xs font-medium text-[#474540] mb-2">Full name</label>
            <input id="auth-name" name="name" autocomplete="name" required placeholder="Alex Rivera" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-4 py-3 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
          </div>` : ""}
          <div>
            <label for="auth-email" class="block text-xs font-medium text-[#474540] mb-2">Email address</label>
            <input id="auth-email" type="email" name="email" autocomplete="email" required placeholder="you@example.com" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-4 py-3 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
          </div>
          <div>
            <label for="auth-password" class="block text-xs font-medium text-[#474540] mb-2">Password</label>
            <div class="relative">
              <input id="auth-password" type="password" name="password" autocomplete="${isLogin ? "current-password" : "new-password"}" required minlength="6" placeholder="At least 6 characters" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl pl-4 pr-16 py-3 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
              <button type="button" onclick="toggleAuthPassword(this)" aria-label="Show password" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#62605b] hover:text-[#1c1b18] px-2 py-1 rounded-lg">Show</button>
            </div>
          </div>
          <button type="submit" class="w-full btn-primary font-medium rounded-xl py-3.5 text-sm mt-2">
            ${isLogin ? "Sign In" : "Create Free Account"}
          </button>
        </form>
        <p class="text-xs text-[#62605b] text-center mt-8">
          ${isLogin
            ? `New to Slipport? <a href="/register?next=${encodeURIComponent(opts.next || "/dashboard")}" class="text-[#2563eb] font-medium hover:underline">Create a free account</a>`
            : `Already have an account? <a href="/login?next=${encodeURIComponent(opts.next || "/dashboard")}" class="text-[#2563eb] font-medium hover:underline">Sign in</a>`}
        </p>
      </div>
    </div>
    <script>
      function toggleAuthPassword(btn) {
        const inp = document.getElementById('auth-password');
        if (!inp) return;
        const nextType = inp.type === 'password' ? 'text' : 'password';
        inp.type = nextType;
        btn.textContent = nextType === 'text' ? 'Hide' : 'Show';
        btn.setAttribute('aria-label', nextType === 'text' ? 'Hide password' : 'Show password');
      }
    </script>`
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
    {
      title: "Authorize MCP Client",
      description: "Approve or deny OAuth 2.1 access for an AI client connecting to your Slipport MCP servers.",
      robots: "noindex, nofollow",
    },
    `<div class="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <div class="flex items-center gap-3 mb-10">
        ${BRAND_MARK}
        <span class="text-lg font-semibold tracking-tight">Slipport</span>
      </div>
      <div class="w-full max-w-md card p-8 sm:p-10">
        <div class="text-xs font-semibold text-[#2563eb] uppercase tracking-wider mb-3">OAuth 2.1 Authorization</div>
        <h1 class="text-2xl font-semibold tracking-tight">Allow <span class="text-[#2563eb]">${escapeHtml(opts.clientName)}</span>?</h1>
        <p class="text-sm text-[#62605b] mt-3 leading-relaxed">
          Signed in as <strong class="text-[#1c1b18]">${escapeHtml(opts.userEmail)}</strong>. This AI client is requesting permission to call your connected local MCP servers through Slipport.
        </p>
        <div class="mt-6 bg-[#f8f7f4] border border-[#e6e4df] rounded-xl p-5 text-xs space-y-2.5 text-[#474540]">
          <div><span class="text-[#8a8780]">Scope:</span> <code class="text-[#1c1b18]">${escapeHtml(opts.scope || "mcp")}</code></div>
          ${opts.resource ? `<div class="break-all"><span class="text-[#8a8780]">Resource:</span> <code class="text-[#1c1b18]">${escapeHtml(opts.resource)}</code></div>` : ""}
          <div class="break-all"><span class="text-[#8a8780]">Redirect URI:</span> <code class="text-[#1c1b18]">${escapeHtml(opts.redirectUri)}</code></div>
        </div>
        <form method="POST" action="/oauth/authorize" class="mt-8 flex gap-3.5">
          <input type="hidden" name="client_id" value="${escapeHtml(opts.clientId)}" />
          <input type="hidden" name="redirect_uri" value="${escapeHtml(opts.redirectUri)}" />
          <input type="hidden" name="scope" value="${escapeHtml(opts.scope)}" />
          <input type="hidden" name="resource" value="${escapeHtml(opts.resource)}" />
          <input type="hidden" name="state" value="${escapeHtml(opts.state)}" />
          <input type="hidden" name="code_challenge" value="${escapeHtml(opts.codeChallenge)}" />
          <input type="hidden" name="code_challenge_method" value="${escapeHtml(opts.codeChallengeMethod)}" />
          <button type="submit" name="decision" value="deny" class="flex-1 btn-secondary font-medium rounded-xl py-3 text-sm">
            Deny
          </button>
          <button type="submit" name="decision" value="approve" class="flex-1 btn-accent font-medium rounded-xl py-3 text-sm">
            Allow Access
          </button>
        </form>
      </div>
    </div>`
  );
}

export function renderDeviceApprovePage(opts: { userEmail: string; userCode?: string; message?: string; error?: string }): string {
  return layout(
    {
      title: "Authorize CLI Device",
      description: "Approve your local Slipport CLI device login.",
      robots: "noindex, nofollow",
    },
    `<div class="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <a href="/dashboard" class="flex items-center gap-3 mb-10">
        ${BRAND_MARK}
        <span class="text-lg font-semibold tracking-tight">Slipport</span>
      </a>
      <div class="w-full max-w-md card p-8 sm:p-10">
        <div class="text-xs font-semibold text-[#2563eb] uppercase tracking-wider mb-3">CLI Device Login</div>
        <h1 class="text-2xl font-semibold tracking-tight">Connect your local machine</h1>
        <p class="text-sm text-[#62605b] mt-2 leading-relaxed">Signed in as <strong class="text-[#1c1b18]">${escapeHtml(opts.userEmail)}</strong>. Confirm the code shown in your terminal.</p>
        ${opts.message ? `<div class="mt-6 text-sm text-[#166534] bg-[#f0fdf4] border border-[#bbf7d0] rounded-xl px-4 py-3">${escapeHtml(opts.message)}</div>` : ""}
        ${opts.error ? `<div class="mt-6 text-sm text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-4 py-3">${escapeHtml(opts.error)}</div>` : ""}
        <form method="POST" action="/device" class="mt-7 space-y-5">
          <div>
            <label for="device-user-code" class="sr-only">Device verification code</label>
            <input id="device-user-code" name="user_code" value="${escapeHtml(opts.userCode || "")}" required autocomplete="one-time-code" oninput="this.value = this.value.toUpperCase()" placeholder="ABCD-1234" class="w-full text-center tracking-widest uppercase font-mono text-xl bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-4 py-4 focus:outline-none focus:bg-white focus:border-[#2563eb]" />
          </div>
          <button type="submit" class="w-full btn-primary font-medium rounded-xl py-3.5 text-sm">
            Approve CLI Device
          </button>
        </form>
        <p class="text-xs text-[#62605b] text-center mt-8"><a href="/dashboard" class="hover:text-[#1c1b18] hover:underline">← Back to Dashboard</a></p>
      </div>
    </div>`
  );
}

export function renderDashboardPage(opts: {
  userName: string;
  userEmail: string;
  publicUrl: string;
  isAdmin?: boolean;
  maxTunnelsPerUser?: number;
}): string {
  const maxTunnels = opts.maxTunnelsPerUser ?? 5;
  return layout(
    {
      title: "Dashboard",
      description: "Manage local MCP servers, static Bearer tokens, and OAuth 2.1 AI clients in Slipport.",
      robots: "noindex, nofollow",
    },
    `<div class="min-h-screen flex flex-col">
      <!-- Top Header -->
      <header class="bg-white border-b border-[#e6e4df]">
        <div class="max-w-5xl mx-auto px-6 sm:px-10">
          <div class="py-4 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3 sm:gap-4">
              <a href="/dashboard" class="flex items-center gap-3">
                ${BRAND_MARK}
                <span class="text-base font-semibold tracking-tight">Slipport</span>
              </a>
              <span class="hidden sm:inline-block text-xs text-[#62605b] bg-[#f4f2ee] px-2.5 py-1 rounded-full">Free Beta</span>
            </div>
            <div class="flex items-center gap-3 sm:gap-4 text-sm">
              ${opts.isAdmin ? `<a href="/admin" class="text-xs font-medium bg-[#eff4ff] border border-[#dbeafe] text-[#1d4ed8] px-3 py-1.5 rounded-lg hover:bg-[#dbeafe] transition">Admin</a>` : ""}
              <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="hidden sm:inline text-xs text-[#62605b] hover:text-[#1c1b18] transition">GitHub</a>
              <a href="/docs" class="hidden sm:inline text-xs text-[#62605b] hover:text-[#1c1b18] transition">Docs</a>
              <a href="/" class="hidden sm:inline text-xs text-[#62605b] hover:text-[#1c1b18] transition">Home</a>
              <a href="/device" class="text-xs font-medium text-[#474540] bg-[#f4f2ee] hover:bg-[#e9e6e0] px-3.5 py-2 rounded-lg transition">Approve CLI</a>
              <div class="hidden md:flex flex-col text-right">
                <span class="text-xs font-medium text-[#1c1b18]">${escapeHtml(opts.userName)}</span>
                <span class="text-[11px] text-[#78756e]">${escapeHtml(opts.userEmail)}</span>
              </div>
              <form method="POST" action="/auth/logout">
                <button class="text-xs text-[#62605b] hover:text-[#1c1b18] px-2 py-1.5 transition">Sign out</button>
              </form>
            </div>
          </div>

          <!-- Horizontal Admin Tabs -->
          <nav aria-label="Dashboard sections" class="flex items-center gap-8 -mb-px text-sm overflow-x-auto">
            <button data-tab="servers" onclick="switchTab('servers')" class="tab-btn py-3.5 border-b-2 border-[#1c1b18] font-medium text-[#1c1b18] whitespace-nowrap transition">Servers</button>
            <button data-tab="router" onclick="switchTab('router')" class="tab-btn py-3.5 border-b-2 border-transparent text-[#62605b] hover:text-[#1c1b18] whitespace-nowrap transition flex items-center gap-2">
              <span>MCP Router</span>
              <span id="router-tab-count" class="text-[11px] font-mono bg-[#f4f2ee] text-[#62605b] px-1.5 py-0.5 rounded-md">0</span>
            </button>
            <button data-tab="tokens" onclick="switchTab('tokens')" class="tab-btn py-3.5 border-b-2 border-transparent text-[#62605b] hover:text-[#1c1b18] whitespace-nowrap transition">Access Tokens</button>
            <button data-tab="oauth" onclick="switchTab('oauth')" class="tab-btn py-3.5 border-b-2 border-transparent text-[#62605b] hover:text-[#1c1b18] whitespace-nowrap transition">OAuth Clients</button>
            <button data-tab="setup" onclick="switchTab('setup')" class="tab-btn py-3.5 border-b-2 border-transparent text-[#62605b] hover:text-[#1c1b18] whitespace-nowrap transition">Setup Guide</button>
          </nav>
        </div>
      </header>

      <!-- Main Spacious Canvas -->
      <main class="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-10 sm:py-12 space-y-8">
        <!-- Live Agent Connection Banner -->
        <div id="agent-banner" class="card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-start sm:items-center gap-4">
            <span id="agent-dot" class="mt-1 sm:mt-0 w-3 h-3 rounded-full bg-[#d6d3cd] shrink-0 transition"></span>
            <div>
              <div id="agent-title" class="text-sm font-semibold text-[#1c1b18]">Checking local agent status...</div>
              <div id="agent-subtitle" class="text-xs text-[#62605b] mt-1">Run <code class="bg-[#f4f2ee] px-1.5 py-0.5 rounded">npx slipport up</code> on your computer to sync and expose servers.</div>
            </div>
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <button type="button" onclick="copyText('npx slipport login && npx slipport up', 'Copied CLI command', this)" class="btn-secondary text-xs font-medium px-3.5 py-2 rounded-xl">Copy CLI Command</button>
            <button type="button" id="refresh-btn" onclick="manualRefresh()" class="text-xs font-medium text-[#2563eb] hover:bg-[#eff4ff] px-3 py-2 rounded-xl transition">Refresh</button>
          </div>
        </div>

        <!-- TAB 1: SERVERS -->
        <section id="tab-servers" class="tab-panel space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div class="flex items-center gap-3">
                <h1 class="text-2xl font-semibold tracking-tight">MCP Servers</h1>
                <span id="server-quota-pill" class="text-xs font-mono text-[#62605b] bg-[#f4f2ee] border border-[#e6e4df] px-2.5 py-0.5 rounded-full">0 / ${maxTunnels}</span>
              </div>
              <p class="text-sm text-[#62605b] mt-1.5">Add and manage local stdio or HTTP/SSE MCP servers here. Changes automatically sync to your connected agents.</p>
            </div>
            <button type="button" id="add-server-btn" onclick="openServerModal()" class="btn-primary text-sm font-medium px-5 py-3 rounded-xl shrink-0">
              + Add MCP Server
            </button>
          </div>

          <div class="card overflow-hidden">
            <div id="servers-list" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading servers...</div>
            </div>
          </div>
        </section>

        <!-- TAB 2: MCP ROUTER (9Router-style Interactive Network Canvas & Server Routing) -->
        <section id="tab-router" class="tab-panel hidden space-y-6">
          <!-- Page Header -->
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2.5">
                <h1 class="text-2xl font-semibold tracking-tight text-[#1c1b18]">MCP Router</h1>
                <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#eff4ff] border border-[#dbeafe] text-[#1d4ed8] font-medium">Recommended for Gemini</span>
              </div>
              <p class="text-sm text-[#62605b] mt-1.5">Route selected local MCP servers through one unified Streamable HTTP endpoint.</p>
            </div>
          </div>

          <!-- Unified Endpoint Strip -->
          <div class="card px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-8 h-8 rounded-lg bg-[#f4f2ee] border border-[#e6e4df] flex items-center justify-center text-[#1c1b18] shrink-0" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2.5">
                  <span class="text-[10px] font-semibold uppercase tracking-wider text-[#78756e]">Unified Endpoint</span>
                  <span class="hidden sm:inline text-[11px] font-mono text-[#8a8780]">list_servers · search_tools · execute_tool</span>
                </div>
                <code id="router-endpoint-url" class="block text-xs sm:text-[13px] font-mono font-medium text-[#1c1b18] select-all break-all mt-0.5">${escapeHtml(opts.publicUrl.replace(/\/+$/, ""))}/mcp</code>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" onclick="copyText('${escapeHtml(opts.publicUrl.replace(/\/+$/, ""))}/mcp', 'Copied MCP Router URL', this)" class="btn-accent text-xs font-medium px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shrink-0">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <span>Copy URL</span>
              </button>
              <button type="button" onclick="copyRouterJson(this)" class="btn-secondary text-xs font-medium px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 shrink-0">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                <span>Copy JSON</span>
              </button>
            </div>
          </div>

          <!-- 9Router-Style Interactive Network Canvas -->
          <div class="rounded-2xl overflow-hidden border border-[#272623] bg-[#141413] shadow-[0_20px_50px_-24px_rgba(20,20,19,0.45)]">
            <div id="router-network-canvas" class="router-canvas h-[370px] sm:h-[420px] w-full" role="region" aria-label="Interactive MCP Router network graph">
              <div class="router-canvas-vignette"></div>

              <div id="router-world" class="router-world">
                <svg id="router-network-svg" width="1" height="1" style="overflow: visible" class="absolute left-0 top-0 pointer-events-none" aria-hidden="true"></svg>
                <div id="router-world-nodes" class="absolute left-0 top-0"></div>
              </div>

              <!-- Top-left minimal status pill -->
              <div class="absolute top-3.5 left-3.5 z-20 pointer-events-none">
                <div class="inline-flex items-center gap-2 bg-[#1c1c1a]/90 backdrop-blur-sm border border-[#2e2d2a] rounded-full px-3 py-1.5 shadow-sm">
                  <span id="router-hub-dot" class="w-2 h-2 rounded-full bg-[#62605b]"></span>
                  <span id="router-network-stats" class="text-[11px] font-mono text-[#d6d3cd]">0 / 0 connected</span>
                </div>
              </div>

              <!-- Top-right reset layout button -->
              <div class="absolute top-3.5 right-3.5 z-20">
                <button type="button" id="router-reset-layout" onclick="resetRouterLayout()" class="hidden text-[11px] font-medium text-[#d6d3cd] hover:text-white bg-[#1c1c1a]/90 hover:bg-[#262623] backdrop-blur-sm border border-[#2e2d2a] rounded-lg px-2.5 py-1.5 shadow-sm transition">Reset layout</button>
              </div>

              <!-- Bottom-left 9Router zoom controls -->
              <div class="absolute bottom-3.5 left-3.5 z-20 bg-[#1c1c1a]/95 backdrop-blur-sm border border-[#2e2d2a] rounded-xl shadow-lg overflow-hidden flex flex-col divide-y divide-[#2a2926]">
                <button type="button" onclick="zoomRouterCanvas(1.18)" class="router-ctrl-btn" aria-label="Zoom in" title="Zoom in">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
                <button type="button" onclick="zoomRouterCanvas(1 / 1.18)" class="router-ctrl-btn" aria-label="Zoom out" title="Zoom out">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
                <button type="button" onclick="fitRouterView()" class="router-ctrl-btn" aria-label="Fit view" title="Fit view">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
                </button>
              </div>

              <!-- Bottom-right subtle status key -->
              <div class="hidden sm:flex absolute bottom-3.5 right-3.5 z-20 pointer-events-none items-center gap-3 text-[11px] text-[#8a8780] bg-[#1a1a18]/85 backdrop-blur-sm border border-[#2a2926] rounded-full px-3 py-1">
                <span class="inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#22c55e]"></span>Online</span>
                <span class="inline-flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-[#78756e]"></span>Offline</span>
                <span class="text-[#57544f]">·</span>
                <span>Drag nodes or pan</span>
              </div>
            </div>
          </div>

          <!-- Server Routing Configuration List -->
          <div class="card overflow-hidden">
            <div class="px-5 sm:px-6 py-4 bg-white border-b border-[#eceae5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2.5">
                  <h2 class="text-sm font-semibold text-[#1c1b18]">Connected MCP Servers</h2>
                  <span id="router-list-count" class="text-[11px] font-mono text-[#62605b] bg-[#f4f2ee] border border-[#e6e4df] px-2 py-0.5 rounded-full">0 / 0</span>
                </div>
                <p class="text-xs text-[#62605b] mt-0.5">Toggle which servers are reachable through <code class="bg-[#f4f2ee] px-1 py-0.5 rounded">/mcp</code>. Direct server URLs (<code class="bg-[#f4f2ee] px-1 py-0.5 rounded">/:slug/mcp</code>) remain independent.</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" id="router-connect-all-btn" onclick="bulkSetRouterServers(true)" class="btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed">Connect All</button>
                <button type="button" id="router-disconnect-all-btn" onclick="bulkSetRouterServers(false)" class="btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed">Disconnect All</button>
              </div>
            </div>
            <div id="router-servers-list" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading router configuration...</div>
            </div>
          </div>
        </section>

        <!-- TAB 2: ACCESS TOKENS -->
        <section id="tab-tokens" class="tab-panel hidden space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 class="text-2xl font-semibold tracking-tight">Static Bearer Tokens</h1>
              <p class="text-sm text-[#62605b] mt-1.5">Optional tokens for Cursor, n8n, or scripts. Claude &amp; Gemini use OAuth 2.1 automatically without manual tokens.</p>
            </div>
            <button type="button" onclick="openTokenModal()" class="btn-primary text-sm font-medium px-5 py-3 rounded-xl shrink-0">
              + Generate Token
            </button>
          </div>

          <div id="new-token-box" class="hidden card p-6 border-[#bbf7d0] bg-[#f0fdf4] space-y-2.5">
            <div class="flex items-center justify-between gap-3">
              <div class="text-xs font-semibold text-[#166534] uppercase tracking-wider">Copy token now — shown only once</div>
              <button type="button" onclick="document.getElementById('new-token-box').classList.add('hidden')" class="text-xs text-[#166534] hover:underline">Dismiss</button>
            </div>
            <div class="flex items-center justify-between gap-4 bg-white/70 border border-[#bbf7d0] rounded-xl px-4 py-3">
              <code id="new-token-val" class="text-xs sm:text-sm font-mono text-[#14532d] break-all"></code>
              <button type="button" onclick="copyText(document.getElementById('new-token-val').textContent, 'Copied Bearer token', this)" class="btn-secondary text-xs font-medium px-3.5 py-2 rounded-lg shrink-0">Copy</button>
            </div>
          </div>

          <div class="card overflow-hidden">
            <div id="tokens-list" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading tokens...</div>
            </div>
          </div>
        </section>

        <!-- TAB 3: OAUTH CLIENTS -->
        <section id="tab-oauth" class="tab-panel hidden space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 class="text-2xl font-semibold tracking-tight">OAuth 2.1 Clients</h1>
              <p class="text-sm text-[#62605b] mt-1.5">Dynamic Client Registration works automatically for Claude &amp; Gemini. Generate static credentials here only if needed in Advanced Settings.</p>
            </div>
            <button type="button" onclick="openOAuthModal()" class="btn-primary text-sm font-medium px-5 py-3 rounded-xl shrink-0">
              + Create OAuth Client
            </button>
          </div>

          <div class="space-y-3">
            <h2 class="text-sm font-semibold text-[#1c1b18]">Active Connected AI Clients</h2>
            <div class="card overflow-hidden">
              <div id="oauth-grants-list" class="divide-y divide-[#eceae5]">
                <div class="p-8 text-center text-sm text-[#78756e]">Loading active OAuth grants...</div>
              </div>
            </div>
          </div>

          <div class="pt-2 space-y-3">
            <h2 class="text-sm font-semibold text-[#1c1b18]">Manual Static OAuth Clients (Optional)</h2>
          </div>

          <div id="new-oauth-box" class="hidden card p-6 border-[#bfdbfe] bg-[#eff6ff] space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div class="text-xs font-semibold text-[#1d4ed8] uppercase tracking-wider">Copy Client Secret now — shown only once</div>
              <button type="button" onclick="document.getElementById('new-oauth-box').classList.add('hidden')" class="text-xs text-[#1d4ed8] hover:underline">Dismiss</button>
            </div>
            <div class="space-y-2 text-xs font-mono text-[#1e3a8a]">
              <div class="flex items-center justify-between gap-3 bg-white/80 border border-[#bfdbfe] rounded-xl px-3.5 py-2.5">
                <div class="break-all"><span class="text-[#3b82f6]">Client ID:</span> <span id="new-oauth-id"></span></div>
                <button type="button" onclick="copyText(document.getElementById('new-oauth-id').textContent, 'Copied Client ID', this)" class="btn-secondary text-[11px] font-sans font-medium px-2.5 py-1 rounded-lg shrink-0">Copy</button>
              </div>
              <div class="flex items-center justify-between gap-3 bg-white/80 border border-[#bfdbfe] rounded-xl px-3.5 py-2.5">
                <div class="break-all"><span class="text-[#3b82f6]">Client Secret:</span> <span id="new-oauth-secret"></span></div>
                <button type="button" onclick="copyText(document.getElementById('new-oauth-secret').textContent, 'Copied Client Secret', this)" class="btn-secondary text-[11px] font-sans font-medium px-2.5 py-1 rounded-lg shrink-0">Copy</button>
              </div>
            </div>
          </div>

          <div class="card overflow-hidden">
            <div id="oauth-list" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading OAuth clients...</div>
            </div>
          </div>
        </section>

        <!-- TAB 4: SETUP GUIDE -->
        <section id="tab-setup" class="tab-panel hidden space-y-6">
          <div>
            <h1 class="text-2xl font-semibold tracking-tight">Quickstart Guide</h1>
            <p class="text-sm text-[#62605b] mt-1.5">Connect your computer once, then manage everything from the Servers tab.</p>
          </div>

          <div class="grid gap-6">
            <div class="card p-7 sm:p-8 space-y-4">
              <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">Step 1 · Authenticate your laptop</div>
              <p class="text-sm text-[#62605b]">Run this command in your terminal (add <code class="bg-[#f4f2ee] px-1.5 py-0.5 rounded">--url &lt;your-gateway&gt;</code> only if using a self-hosted instance):</p>
              <div class="bg-[#181816] text-[#e7e5e0] rounded-xl p-5 font-mono text-xs sm:text-sm flex items-center justify-between gap-4">
                <span class="overflow-x-auto">npx slipport login</span>
                <button type="button" onclick="copyText('npx slipport login', 'Copied login command', this)" class="bg-[#2c2b28] hover:bg-[#3d3c38] text-white text-xs px-3 py-1.5 rounded-lg shrink-0">Copy</button>
              </div>
            </div>

            <div class="card p-7 sm:p-8 space-y-4">
              <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">Step 2 · Keep the tunnel running</div>
              <p class="text-sm text-[#62605b]">Start the agent. No JSON config file required—it automatically pulls your servers from this console:</p>
              <div class="bg-[#181816] text-[#e7e5e0] rounded-xl p-5 font-mono text-xs sm:text-sm flex items-center justify-between gap-4">
                <span>npx slipport up</span>
                <button type="button" onclick="copyText('npx slipport up', 'Copied up command', this)" class="bg-[#2c2b28] hover:bg-[#3d3c38] text-white text-xs px-3 py-1.5 rounded-lg shrink-0">Copy</button>
              </div>
            </div>

            <div class="card p-7 sm:p-8 space-y-4">
              <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">Step 3 · Connect Claude or Gemini</div>
              <p class="text-sm text-[#62605b] leading-relaxed">
                Copy any server URL from the <strong>Servers</strong> tab (for example <code class="bg-[#f4f2ee] px-1.5 py-0.5 rounded">${escapeHtml(opts.publicUrl)}/blender/mcp</code>) and paste it into <strong>Claude → Add custom connector</strong> or <strong>Gemini → Connected MCP server</strong>. Click <strong>Allow Access</strong> when prompted.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>

    <!-- MODAL: ADD / EDIT MCP SERVER -->
    <div id="server-modal" role="dialog" aria-modal="true" aria-labelledby="server-modal-title" class="hidden fixed inset-0 z-50 bg-[#1c1b18]/40 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6" onclick="onModalBackdropClick(event, 'server-modal')">
      <div class="modal-panel bg-white border border-[#e6e4df] rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden" onclick="event.stopPropagation()">
        <!-- Sticky Modal Header -->
        <div class="flex items-start justify-between gap-4 px-6 sm:px-8 py-5 border-b border-[#eceae5] shrink-0">
          <div>
            <h2 id="server-modal-title" class="text-lg sm:text-xl font-semibold tracking-tight text-[#1c1b18]">Add MCP Server</h2>
            <p id="server-modal-subtitle" class="text-xs text-[#62605b] mt-0.5">Configure a local stdio process or HTTP/SSE MCP endpoint and sync it live to your CLI.</p>
          </div>
          <button type="button" onclick="closeModal('server-modal')" aria-label="Close modal" class="text-[#78756e] hover:text-[#1c1b18] hover:bg-[#f4f2ee] text-xl leading-none w-8 h-8 rounded-lg flex items-center justify-center transition">×</button>
        </div>

        <!-- Scrollable Modal Body -->
        <form id="server-form" onsubmit="submitServerForm(event)" class="flex flex-col flex-1 min-h-0">
          <div class="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-5">
            <input type="hidden" id="srv-id" />
            <input type="hidden" id="srv-transport" value="stdio" />

            <!-- Quick Presets (Add mode only) -->
            <div id="srv-presets-wrap" class="space-y-2">
              <div class="text-xs font-medium text-[#62605b]">Quick presets</div>
              <div class="flex flex-wrap gap-2">
                <button type="button" data-preset="http" onclick="applyPreset('http')" class="preset-btn btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">Local HTTP</button>
                <button type="button" data-preset="blender" onclick="applyPreset('blender')" class="preset-btn btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">Blender</button>
                <button type="button" data-preset="filesystem" onclick="applyPreset('filesystem')" class="preset-btn btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">Filesystem</button>
                <button type="button" data-preset="postgres" onclick="applyPreset('postgres')" class="preset-btn btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">PostgreSQL</button>
                <button type="button" data-preset="github" onclick="applyPreset('github')" class="preset-btn btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">GitHub</button>
              </div>
            </div>

            <!-- Transport Mode -->
            <div>
              <div class="text-xs font-medium text-[#474540] mb-1.5">Local Server Transport</div>
              <div class="grid grid-cols-2 gap-2 p-1 bg-[#f4f2ee] border border-[#e6e4df] rounded-xl">
                <button type="button" id="trn-btn-stdio" onclick="setTransport('stdio')" class="text-xs font-medium py-2 px-3 rounded-lg bg-white text-[#1c1b18] shadow-sm transition">Local Process (stdio)</button>
                <button type="button" id="trn-btn-http" onclick="setTransport('http')" class="text-xs font-medium py-2 px-3 rounded-lg text-[#62605b] hover:text-[#1c1b18] transition">Local HTTP / SSE</button>
              </div>
            </div>

            <!-- Identity: Display Name & URL Slug -->
            <div class="grid sm:grid-cols-2 gap-4">
              <div>
                <label for="srv-name" class="block text-xs font-medium text-[#474540] mb-1.5">Display Name</label>
                <input id="srv-name" required placeholder="Blender Local" oninput="onNameInput()" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
              </div>
              <div>
                <label for="srv-slug" class="block text-xs font-medium text-[#474540] mb-1.5">URL Slug</label>
                <input id="srv-slug" required pattern="[a-z0-9][a-z0-9-_]*" placeholder="blender" oninput="onSlugInput()" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:bg-white focus:border-[#2563eb]" />
                <div id="srv-url-preview" class="text-[11px] font-mono text-[#62605b] mt-1.5 truncate"></div>
              </div>
            </div>

            <!-- STDIO FIELDS -->
            <div id="srv-stdio-fields" class="space-y-5">
              <!-- Executable Command -->
              <div>
                <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label for="srv-command" class="block text-xs font-medium text-[#474540]">Command</label>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] text-[#8a8780]">Quick:</span>
                    <button type="button" onclick="setCommand('npx')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">npx</button>
                    <button type="button" onclick="setCommand('uvx')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">uvx</button>
                    <button type="button" onclick="setCommand('node')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">node</button>
                    <button type="button" onclick="setCommand('python3')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">python3</button>
                  </div>
                </div>
                <input id="srv-command" required placeholder="uvx or npx or /path/to/binary" oninput="updateServerPreview()" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:bg-white focus:border-[#2563eb]" />
              </div>

              <!-- Full-Width Auto-Growing Arguments -->
              <div>
                <div class="flex items-center justify-between gap-2 mb-1.5">
                  <label for="srv-args" class="block text-xs font-medium text-[#474540]">Arguments</label>
                  <span id="srv-args-count" class="text-[11px] font-mono text-[#78756e]">0 args</span>
                </div>
                <textarea id="srv-args" rows="2" placeholder="-y&#10;@modelcontextprotocol/server-filesystem&#10;&quot;/Users/you/My Folder&quot;" oninput="onArgsInput()" class="auto-grow w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-mono leading-relaxed focus:outline-none focus:bg-white focus:border-[#2563eb]"></textarea>
                <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78756e]">
                  <span>One per line or space-separated · wrap paths with spaces in <code class="bg-[#f4f2ee] px-1 rounded">&quot;...&quot;</code></span>
                </div>
                <div id="srv-cmd-preview" class="mt-2.5 bg-[#f8f7f4] border border-[#e6e4df] rounded-xl p-3 space-y-1.5">
                  <div class="text-[10px] font-semibold uppercase tracking-wider text-[#8a8780]">Parsed execution preview</div>
                  <div id="srv-cmd-tokens" class="flex flex-wrap items-center gap-1.5 text-xs font-mono"></div>
                </div>
              </div>

              <!-- Environment Variables (Saved Encrypted Keys + Auto-Growing Input) -->
              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <label for="srv-env" class="block text-xs font-medium text-[#474540]">Environment Variables <span class="text-[#8a8780] font-normal">(optional)</span></label>
                  <span id="srv-env-count" class="text-[11px] font-mono text-[#78756e]">0 new</span>
                </div>

                <div id="srv-env-saved" class="hidden rounded-xl bg-[#f8f7f4] border border-[#e6e4df] p-3.5 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-semibold text-[#474540]">Saved encrypted variables</span>
                    <span class="text-[11px] text-[#78756e]">Kept automatically unless removed or overridden below</span>
                  </div>
                  <div id="srv-env-saved-list" class="flex flex-wrap gap-2"></div>
                </div>

                <textarea id="srv-env" rows="3" placeholder="GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...&#10;NODE_ENV=production" oninput="onEnvInput()" class="auto-grow w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:bg-white focus:border-[#2563eb]"></textarea>
                <div id="srv-env-hint" class="text-[11px] text-[#78756e]">One <code class="bg-[#f4f2ee] px-1 rounded">KEY=VALUE</code> per line · lines starting with <code class="bg-[#f4f2ee] px-1 rounded">#</code> are ignored.</div>
                <div id="srv-env-warn" class="hidden text-[11px] text-[#b45309] bg-[#fffbeb] border border-[#fde68a] rounded-lg px-3 py-2"></div>
              </div>
            </div>

            <!-- HTTP / SSE FIELDS -->
            <div id="srv-http-fields" class="hidden space-y-5">
              <div>
                <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label for="srv-target-url" class="block text-xs font-medium text-[#474540]">Local HTTP MCP URL</label>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[11px] text-[#8a8780]">Examples:</span>
                    <button type="button" onclick="setTargetUrl('http://localhost:8000/mcp')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">:8000/mcp</button>
                    <button type="button" onclick="setTargetUrl('http://localhost:3001/mcp')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">:3001/mcp</button>
                    <button type="button" onclick="setTargetUrl('http://localhost:8000/sse')" class="text-[11px] font-mono text-[#474540] bg-[#f4f2ee] hover:bg-[#e8e5de] px-2 py-0.5 rounded-md transition">:8000/sse</button>
                  </div>
                </div>
                <input id="srv-target-url" type="url" placeholder="http://localhost:8000/mcp" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:bg-white focus:border-[#2563eb]" />
                <div class="mt-1.5 text-[11px] text-[#78756e]">Supports both <strong>Streamable HTTP</strong> (<code class="bg-[#f4f2ee] px-1 rounded">/mcp</code>) and legacy <strong>HTTP+SSE</strong> (<code class="bg-[#f4f2ee] px-1 rounded">/sse</code>) automatically.</div>
              </div>

              <div class="space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <label for="srv-headers" class="block text-xs font-medium text-[#474540]">Local HTTP Headers <span class="text-[#8a8780] font-normal">(optional)</span></label>
                  <span id="srv-headers-count" class="text-[11px] font-mono text-[#78756e]">0 new</span>
                </div>

                <div id="srv-headers-saved" class="hidden rounded-xl bg-[#f8f7f4] border border-[#e6e4df] p-3.5 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-semibold text-[#474540]">Saved encrypted headers</span>
                    <span class="text-[11px] text-[#78756e]">Kept automatically unless removed or overridden below</span>
                  </div>
                  <div id="srv-headers-saved-list" class="flex flex-wrap gap-2"></div>
                </div>

                <textarea id="srv-headers" rows="3" placeholder="Authorization: Bearer local-secret&#10;X-API-Key: dev_123" oninput="onHeadersInput()" class="auto-grow w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:bg-white focus:border-[#2563eb]"></textarea>
                <div class="text-[11px] text-[#78756e]">One <code class="bg-[#f4f2ee] px-1 rounded">Header: Value</code> (or <code class="bg-[#f4f2ee] px-1 rounded">KEY=VALUE</code>) per line · encrypted at rest with AES-256-GCM.</div>
                <div id="srv-headers-warn" class="hidden text-[11px] text-[#b45309] bg-[#fffbeb] border border-[#fde68a] rounded-lg px-3 py-2"></div>
              </div>
            </div>

            <div id="srv-error" class="hidden text-xs text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-xl px-3.5 py-2.5"></div>
          </div>

          <!-- Sticky Modal Footer -->
          <div class="px-6 sm:px-8 py-4 border-t border-[#eceae5] bg-[#faf9f6] flex items-center justify-between gap-3 shrink-0">
            <span class="hidden sm:inline text-[11px] text-[#78756e]">Encrypted at rest · live syncs when CLI is online</span>
            <div class="flex items-center justify-end gap-3 ml-auto">
              <button type="button" onclick="closeModal('server-modal')" class="btn-secondary text-sm font-medium px-5 py-2.5 rounded-xl">Cancel</button>
              <button type="submit" id="srv-submit-btn" class="btn-primary text-sm font-medium px-6 py-2.5 rounded-xl">Save &amp; Sync</button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL: GENERATE STATIC TOKEN -->
    <div id="token-modal" role="dialog" aria-modal="true" aria-labelledby="token-modal-title" class="hidden fixed inset-0 z-50 bg-[#1c1b18]/40 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6" onclick="onModalBackdropClick(event, 'token-modal')">
      <div class="modal-panel bg-white border border-[#e6e4df] rounded-2xl shadow-2xl w-full max-w-md p-7 sm:p-8" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between mb-6">
          <h2 id="token-modal-title" class="text-xl font-semibold tracking-tight">Generate Bearer Token</h2>
          <button type="button" onclick="closeModal('token-modal')" aria-label="Close modal" class="text-[#78756e] hover:text-[#1c1b18] hover:bg-[#f4f2ee] text-xl leading-none w-8 h-8 rounded-lg flex items-center justify-center transition">×</button>
        </div>
        <form onsubmit="submitTokenForm(event)" class="space-y-5">
          <div>
            <label for="tok-name" class="block text-xs font-medium text-[#474540] mb-1.5">Token Name</label>
            <input id="tok-name" required placeholder="Cursor Laptop" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
          </div>
          <div>
            <label for="tok-slug" class="block text-xs font-medium text-[#474540] mb-1.5">Allowed Server Slug (* for all)</label>
            <input id="tok-slug" value="*" required class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:bg-white focus:border-[#2563eb]" />
            <div id="tok-slug-chips" class="mt-2 flex flex-wrap gap-1.5"></div>
          </div>
          <div class="pt-2 flex justify-end gap-3">
            <button type="button" onclick="closeModal('token-modal')" class="btn-secondary text-sm font-medium px-5 py-2.5 rounded-xl">Cancel</button>
            <button type="submit" id="tok-submit-btn" class="btn-primary text-sm font-medium px-6 py-2.5 rounded-xl">Generate</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL: CREATE OAUTH CLIENT -->
    <div id="oauth-modal" role="dialog" aria-modal="true" aria-labelledby="oauth-modal-title" class="hidden fixed inset-0 z-50 bg-[#1c1b18]/40 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6" onclick="onModalBackdropClick(event, 'oauth-modal')">
      <div class="modal-panel bg-white border border-[#e6e4df] rounded-2xl shadow-2xl w-full max-w-md p-7 sm:p-8" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between mb-6">
          <h2 id="oauth-modal-title" class="text-xl font-semibold tracking-tight">Create OAuth Client</h2>
          <button type="button" onclick="closeModal('oauth-modal')" aria-label="Close modal" class="text-[#78756e] hover:text-[#1c1b18] hover:bg-[#f4f2ee] text-xl leading-none w-8 h-8 rounded-lg flex items-center justify-center transition">×</button>
        </div>
        <form onsubmit="submitOAuthForm(event)" class="space-y-5">
          <div>
            <label for="oa-name" class="block text-xs font-medium text-[#474540] mb-1.5">Client Name</label>
            <input id="oa-name" required placeholder="Gemini Custom App" class="w-full bg-[#f8f7f4] border border-[#dcdad4] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:bg-white focus:border-[#2563eb]" />
          </div>
          <div class="pt-2 flex justify-end gap-3">
            <button type="button" onclick="closeModal('oauth-modal')" class="btn-secondary text-sm font-medium px-5 py-2.5 rounded-xl">Cancel</button>
            <button type="submit" id="oa-submit-btn" class="btn-primary text-sm font-medium px-6 py-2.5 rounded-xl">Create</button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL: CONFIRMATION DIALOG -->
    <div id="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" class="hidden fixed inset-0 z-50 bg-[#1c1b18]/40 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6" onclick="onModalBackdropClick(event, 'confirm-modal')">
      <div class="modal-panel bg-white border border-[#e6e4df] rounded-2xl shadow-2xl w-full max-w-sm p-6 sm:p-7 space-y-5" onclick="event.stopPropagation()">
        <div class="space-y-2">
          <h3 id="confirm-title" class="text-base font-semibold text-[#1c1b18]">Confirm action</h3>
          <p id="confirm-message" class="text-sm text-[#62605b] leading-relaxed"></p>
        </div>
        <div class="flex items-center justify-end gap-3">
          <button type="button" onclick="closeModal('confirm-modal')" class="btn-secondary text-xs font-medium px-4 py-2 rounded-xl">Cancel</button>
          <button type="button" id="confirm-ok-btn" class="bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-medium px-4 py-2 rounded-xl transition">Confirm</button>
        </div>
      </div>
    </div>

    <!-- Toast Notification -->
    <div id="toast" role="status" aria-live="polite" class="hidden fixed bottom-6 right-6 z-50 bg-[#1c1b18] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2"></div>

    <script>
      const PUBLIC_URL = ${JSON.stringify(opts.publicUrl)};
      const MAX_TUNNELS = ${Number(maxTunnels)};
      let cachedServers = [];
      let slugManuallyEdited = false;
      let currentTransport = 'stdio';
      let initialEnvKeys = [];
      let keptEnvKeys = [];
      let initialHeaderKeys = [];
      let keptHeaderKeys = [];
      let pendingConfirmAction = null;

      const PRESETS = {
        http: { transport: 'http', slug: 'local-http', name: 'Local HTTP MCP', targetUrl: 'http://localhost:8000/mcp', headers: '', focus: 'srv-target-url' },
        blender: { transport: 'stdio', slug: 'blender', name: 'Blender Local', command: 'uvx', args: 'blender-mcp', env: '', focus: 'srv-name' },
        filesystem: { transport: 'stdio', slug: 'filesystem', name: 'Local Filesystem', command: 'npx', args: '-y\\n@modelcontextprotocol/server-filesystem\\n.', env: '', focus: 'srv-args' },
        postgres: { transport: 'stdio', slug: 'postgres', name: 'PostgreSQL Local', command: 'npx', args: '-y\\n@modelcontextprotocol/server-postgres\\npostgresql://localhost:5432/mydb', env: '', focus: 'srv-args' },
        github: { transport: 'stdio', slug: 'github', name: 'GitHub MCP', command: 'npx', args: '-y\\n@modelcontextprotocol/server-github', env: 'GITHUB_PERSONAL_ACCESS_TOKEN=', focus: 'srv-env' }
      };

      function esc(v) {
        return String(v == null ? '' : v)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function showToast(msg, type) {
        const el = document.getElementById('toast');
        el.className = 'fixed bottom-6 right-6 z-50 text-xs font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 '
          + (type === 'error' ? 'bg-[#b91c1c] text-white' : 'bg-[#1c1b18] text-white');
        el.innerHTML = (type === 'error' ? '<span>!</span>' : '<span class="text-[#4ade80]">✓</span>') + '<span>' + esc(msg) + '</span>';
        clearTimeout(window.__toastTimer);
        window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
      }

      function fallbackCopy(text, onDone) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          onDone();
        } catch {
          showToast('Copy failed — please copy manually', 'error');
        } finally {
          document.body.removeChild(ta);
        }
      }

      function copyText(text, label, btnEl) {
        const done = () => {
          showToast(label || 'Copied to clipboard');
          if (btnEl) {
            const prev = btnEl.dataset.prevText || btnEl.textContent;
            btnEl.dataset.prevText = prev;
            btnEl.textContent = 'Copied ✓';
            clearTimeout(btnEl.__copyTimer);
            btnEl.__copyTimer = setTimeout(() => { btnEl.textContent = prev; }, 1600);
          }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
        } else {
          fallbackCopy(text, done);
        }
      }

      function switchTab(name, skipHash) {
        const valid = ['servers', 'router', 'tokens', 'oauth', 'setup'];
        const target = valid.includes(name) ? name : 'servers';
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('tab-' + target).classList.remove('hidden');
        document.querySelectorAll('.tab-btn').forEach(b => {
          const active = b.dataset.tab === target;
          b.className = 'tab-btn py-3.5 border-b-2 whitespace-nowrap transition inline-flex items-center gap-2 ' + (active
            ? 'border-[#1c1b18] font-medium text-[#1c1b18]'
            : 'border-transparent text-[#62605b] hover:text-[#1c1b18]');
        });
        if (target === 'router' && typeof onRouterTabShown === 'function') {
          requestAnimationFrame(() => onRouterTabShown());
        }
        if (!skipHash && window.location.hash !== '#' + target) {
          history.replaceState(null, '', '#' + target);
        }
      }

      function closeModal(id) {
        document.getElementById(id).classList.add('hidden');
      }

      function onModalBackdropClick(e, id) {
        if (e.target && e.target.id === id) closeModal(id);
      }

      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        for (const id of ['confirm-modal', 'server-modal', 'token-modal', 'oauth-modal']) {
          const el = document.getElementById(id);
          if (el && !el.classList.contains('hidden')) {
            closeModal(id);
            break;
          }
        }
      });

      function openConfirmModal(opts) {
        document.getElementById('confirm-title').textContent = opts.title || 'Confirm action';
        document.getElementById('confirm-message').textContent = opts.message || '';
        const okBtn = document.getElementById('confirm-ok-btn');
        okBtn.textContent = opts.confirmLabel || 'Confirm';
        pendingConfirmAction = opts.onConfirm;
        document.getElementById('confirm-modal').classList.remove('hidden');
      }

      document.getElementById('confirm-ok-btn').addEventListener('click', async () => {
        const fn = pendingConfirmAction;
        closeModal('confirm-modal');
        pendingConfirmAction = null;
        if (typeof fn === 'function') await fn();
      });

      function autoGrow(el, minPx, maxPx) {
        if (!el) return;
        el.style.height = 'auto';
        const next = Math.max(minPx || 72, Math.min(el.scrollHeight + 2, maxPx || 360));
        el.style.height = next + 'px';
      }

      function slugifyName(name) {
        return String(name || '')
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9-_]+/g, '-')
          .replace(/^[-_]+|[-_]+$/g, '')
          .slice(0, 62);
      }

      function parseArgsInput(raw) {
        const tokens = [];
        let cur = '';
        let quote = null;
        let hasToken = false;
        for (let i = 0; i < raw.length; i++) {
          const ch = raw[i];
          if (quote) {
            if (ch === '\\\\' && raw[i + 1] === quote) {
              cur += quote;
              i++;
            } else if (ch === quote) {
              quote = null;
            } else {
              cur += ch;
            }
          } else if (ch === '"' || ch === "'") {
            quote = ch;
            hasToken = true;
          } else if (ch === ' ' || ch === '\\t' || ch === '\\n' || ch === '\\r') {
            if (hasToken) {
              tokens.push(cur);
              cur = '';
              hasToken = false;
            }
          } else {
            cur += ch;
            hasToken = true;
          }
        }
        if (hasToken) tokens.push(cur);
        return tokens;
      }

      function formatArgsForInput(args) {
        return (args || []).map(a => {
          const s = String(a);
          if (s === '' || /[\\s"']/.test(s)) {
            return '"' + s.replace(/"/g, '\\\\"') + '"';
          }
          return s;
        }).join('\\n');
      }

      function inspectEnvLines(raw) {
        const env = {};
        const invalidLines = [];
        const lines = String(raw || '').split(/\\r?\\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const eq = trimmed.indexOf('=');
          if (eq <= 0) {
            invalidLines.push(idx + 1);
            return;
          }
          const key = trimmed.slice(0, eq).trim();
          if (!key) {
            invalidLines.push(idx + 1);
            return;
          }
          env[key] = trimmed.slice(eq + 1).trim();
        });
        return { env, invalidLines };
      }

      function parseEnvLines(raw) {
        return inspectEnvLines(raw).env;
      }

      function inspectHeaderLines(raw) {
        const headers = {};
        const invalidLines = [];
        const lines = String(raw || '').split(/\\r?\\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const colonIdx = trimmed.indexOf(':');
          const eqIdx = trimmed.indexOf('=');
          const sep = colonIdx > 0 && (eqIdx === -1 || colonIdx < eqIdx) ? colonIdx : eqIdx;
          if (sep <= 0) {
            invalidLines.push(idx + 1);
            return;
          }
          const key = trimmed.slice(0, sep).trim();
          if (!key) {
            invalidLines.push(idx + 1);
            return;
          }
          headers[key] = trimmed.slice(sep + 1).trim();
        });
        return { headers, invalidLines };
      }

      function setTransport(mode) {
        currentTransport = mode === 'http' ? 'http' : 'stdio';
        document.getElementById('srv-transport').value = currentTransport;
        const isHttp = currentTransport === 'http';

        document.getElementById('srv-stdio-fields').classList.toggle('hidden', isHttp);
        document.getElementById('srv-http-fields').classList.toggle('hidden', !isHttp);
        document.getElementById('srv-command').required = !isHttp;
        document.getElementById('srv-target-url').required = isHttp;

        const stdioBtn = document.getElementById('trn-btn-stdio');
        const httpBtn = document.getElementById('trn-btn-http');
        const activeCls = 'text-xs font-medium py-2 px-3 rounded-lg bg-white text-[#1c1b18] shadow-sm transition';
        const inactiveCls = 'text-xs font-medium py-2 px-3 rounded-lg text-[#62605b] hover:text-[#1c1b18] transition';
        stdioBtn.className = isHttp ? inactiveCls : activeCls;
        httpBtn.className = isHttp ? activeCls : inactiveCls;

        const sub = document.getElementById('server-modal-subtitle');
        if (sub) {
          sub.textContent = isHttp
            ? 'Tunnel an existing local HTTP or SSE MCP server (e.g. localhost:8000/mcp) live.'
            : 'Configure a local stdio MCP process and sync it live to your CLI.';
        }
      }

      function setTargetUrl(url) {
        document.getElementById('srv-target-url').value = url;
        document.getElementById('srv-target-url').focus();
      }

      function updateUrlPreview() {
        const slug = (document.getElementById('srv-slug').value || '').trim().toLowerCase() || '<slug>';
        const cleanBase = PUBLIC_URL.replace(/\\/+$/, '');
        document.getElementById('srv-url-preview').textContent = 'Endpoint: ' + cleanBase + '/' + slug + '/mcp';
      }

      function updateServerPreview() {
        const cmd = document.getElementById('srv-command').value.trim();
        const args = parseArgsInput(document.getElementById('srv-args').value);
        document.getElementById('srv-args-count').textContent = args.length + (args.length === 1 ? ' arg' : ' args');
        const box = document.getElementById('srv-cmd-tokens');
        if (!cmd && !args.length) {
          box.innerHTML = '<span class="text-[#8a8780]">Enter a command and arguments above to preview...</span>';
          return;
        }
        const parts = [];
        if (cmd) {
          parts.push('<span class="bg-[#1c1b18] text-white px-2 py-0.5 rounded-md">' + esc(cmd) + '</span>');
        }
        args.forEach(a => {
          parts.push('<span class="bg-white border border-[#dcdad4] text-[#1c1b18] px-2 py-0.5 rounded-md break-all">' + esc(a) + '</span>');
        });
        box.innerHTML = parts.join('');
      }

      function renderSavedEnvChips() {
        const wrap = document.getElementById('srv-env-saved');
        const list = document.getElementById('srv-env-saved-list');
        if (!initialEnvKeys.length) {
          wrap.classList.add('hidden');
          list.innerHTML = '';
          return;
        }
        wrap.classList.remove('hidden');
        const newEnv = parseEnvLines(document.getElementById('srv-env').value);
        list.innerHTML = initialEnvKeys.map(key => {
          const isKept = keptEnvKeys.includes(key);
          const isOverridden = Object.prototype.hasOwnProperty.call(newEnv, key);
          if (!isKept) {
            return '<span class="inline-flex items-center gap-1.5 text-[11px] font-mono bg-white border border-[#fecaca] text-[#991b1b] px-2.5 py-1 rounded-lg">'
              + '<span class="line-through opacity-75">' + esc(key) + '</span>'
              + '<button type="button" data-restore-env="' + esc(key) + '" class="font-sans text-[11px] font-medium text-[#2563eb] hover:underline ml-1">Undo</button>'
              + '</span>';
          }
          return '<span class="inline-flex items-center gap-1.5 text-[11px] font-mono bg-white border border-[#dcdad4] text-[#1c1b18] px-2.5 py-1 rounded-lg">'
            + '<span>' + esc(key) + '</span>'
            + (isOverridden
              ? '<span class="font-sans text-[10px] font-medium text-[#1d4ed8] bg-[#eff4ff] px-1.5 py-0.2 rounded">overridden</span>'
              : '<span class="text-[#8a8780]">••••••</span>')
            + '<button type="button" data-remove-env="' + esc(key) + '" aria-label="Remove ' + esc(key) + '" class="text-[#78756e] hover:text-[#dc2626] font-sans text-sm leading-none px-0.5">×</button>'
            + '</span>';
        }).join('');
      }

      function renderSavedHeaderChips() {
        const wrap = document.getElementById('srv-headers-saved');
        const list = document.getElementById('srv-headers-saved-list');
        if (!initialHeaderKeys.length) {
          wrap.classList.add('hidden');
          list.innerHTML = '';
          return;
        }
        wrap.classList.remove('hidden');
        const newHeaders = inspectHeaderLines(document.getElementById('srv-headers').value).headers;
        list.innerHTML = initialHeaderKeys.map(key => {
          const isKept = keptHeaderKeys.includes(key);
          const isOverridden = Object.prototype.hasOwnProperty.call(newHeaders, key);
          if (!isKept) {
            return '<span class="inline-flex items-center gap-1.5 text-[11px] font-mono bg-white border border-[#fecaca] text-[#991b1b] px-2.5 py-1 rounded-lg">'
              + '<span class="line-through opacity-75">' + esc(key) + '</span>'
              + '<button type="button" data-restore-header="' + esc(key) + '" class="font-sans text-[11px] font-medium text-[#2563eb] hover:underline ml-1">Undo</button>'
              + '</span>';
          }
          return '<span class="inline-flex items-center gap-1.5 text-[11px] font-mono bg-white border border-[#dcdad4] text-[#1c1b18] px-2.5 py-1 rounded-lg">'
            + '<span>' + esc(key) + '</span>'
            + (isOverridden
              ? '<span class="font-sans text-[10px] font-medium text-[#1d4ed8] bg-[#eff4ff] px-1.5 py-0.2 rounded">overridden</span>'
              : '<span class="text-[#8a8780]">••••••</span>')
            + '<button type="button" data-remove-header="' + esc(key) + '" aria-label="Remove ' + esc(key) + '" class="text-[#78756e] hover:text-[#dc2626] font-sans text-sm leading-none px-0.5">×</button>'
            + '</span>';
        }).join('');
      }

      document.getElementById('srv-env-saved-list').addEventListener('click', (e) => {
        const remBtn = e.target.closest('[data-remove-env]');
        if (remBtn) {
          const k = remBtn.getAttribute('data-remove-env');
          keptEnvKeys = keptEnvKeys.filter(item => item !== k);
          renderSavedEnvChips();
          return;
        }
        const resBtn = e.target.closest('[data-restore-env]');
        if (resBtn) {
          const k = resBtn.getAttribute('data-restore-env');
          if (!keptEnvKeys.includes(k)) keptEnvKeys.push(k);
          renderSavedEnvChips();
        }
      });

      document.getElementById('srv-headers-saved-list').addEventListener('click', (e) => {
        const remBtn = e.target.closest('[data-remove-header]');
        if (remBtn) {
          const k = remBtn.getAttribute('data-remove-header');
          keptHeaderKeys = keptHeaderKeys.filter(item => item !== k);
          renderSavedHeaderChips();
          return;
        }
        const resBtn = e.target.closest('[data-restore-header]');
        if (resBtn) {
          const k = resBtn.getAttribute('data-restore-header');
          if (!keptHeaderKeys.includes(k)) keptHeaderKeys.push(k);
          renderSavedHeaderChips();
        }
      });

      function updateEnvStatus() {
        const { env, invalidLines } = inspectEnvLines(document.getElementById('srv-env').value);
        const count = Object.keys(env).length;
        document.getElementById('srv-env-count').textContent = count + (count === 1 ? ' new variable' : ' new variables');
        const warn = document.getElementById('srv-env-warn');
        if (invalidLines.length) {
          warn.textContent = 'Line ' + invalidLines.join(', ') + ' missing "=" (expected KEY=VALUE).';
          warn.classList.remove('hidden');
        } else {
          warn.classList.add('hidden');
        }
        renderSavedEnvChips();
      }

      function updateHeadersStatus() {
        const { headers, invalidLines } = inspectHeaderLines(document.getElementById('srv-headers').value);
        const count = Object.keys(headers).length;
        document.getElementById('srv-headers-count').textContent = count + (count === 1 ? ' new header' : ' new headers');
        const warn = document.getElementById('srv-headers-warn');
        if (invalidLines.length) {
          warn.textContent = 'Line ' + invalidLines.join(', ') + ' missing ":" or "=" (expected Header: Value).';
          warn.classList.remove('hidden');
        } else {
          warn.classList.add('hidden');
        }
        renderSavedHeaderChips();
      }

      function onNameInput() {
        const isEdit = Boolean(document.getElementById('srv-id').value);
        if (!isEdit && !slugManuallyEdited) {
          document.getElementById('srv-slug').value = slugifyName(document.getElementById('srv-name').value);
          updateUrlPreview();
        }
      }

      function onSlugInput() {
        slugManuallyEdited = true;
        updateUrlPreview();
      }

      function setCommand(cmd) {
        document.getElementById('srv-command').value = cmd;
        updateServerPreview();
        document.getElementById('srv-args').focus();
      }

      function onArgsInput() {
        autoGrow(document.getElementById('srv-args'), 76, 220);
        updateServerPreview();
      }

      function onEnvInput() {
        autoGrow(document.getElementById('srv-env'), 92, 380);
        updateEnvStatus();
      }

      function onHeadersInput() {
        autoGrow(document.getElementById('srv-headers'), 92, 380);
        updateHeadersStatus();
      }

      function highlightPreset(activeKey) {
        document.querySelectorAll('.preset-btn').forEach(btn => {
          const isMatch = btn.dataset.preset === activeKey;
          btn.className = 'preset-btn text-xs font-medium px-3 py-1.5 rounded-lg transition '
            + (isMatch
              ? 'bg-[#1c1b18] text-white border border-[#1c1b18]'
              : 'btn-secondary');
        });
      }

      function applyPreset(key) {
        const p = PRESETS[key];
        if (!p) return;
        slugManuallyEdited = true;
        highlightPreset(key);
        setTransport(p.transport || 'stdio');
        document.getElementById('srv-slug').value = p.slug;
        document.getElementById('srv-name').value = p.name;
        document.getElementById('srv-command').value = p.command || '';
        document.getElementById('srv-args').value = p.args || '';
        document.getElementById('srv-env').value = p.env || '';
        document.getElementById('srv-target-url').value = p.targetUrl || '';
        document.getElementById('srv-headers').value = p.headers || '';
        updateUrlPreview();
        onArgsInput();
        onEnvInput();
        onHeadersInput();
        const focusEl = document.getElementById(p.focus || 'srv-args');
        if (focusEl) {
          focusEl.focus();
          if (focusEl.setSelectionRange && focusEl.value) {
            const len = focusEl.value.length;
            focusEl.setSelectionRange(len, len);
          }
        }
      }

      function openServerModal(serverId) {
        document.getElementById('srv-error').classList.add('hidden');
        const srv = serverId ? cachedServers.find(s => s.id === serverId) : null;
        const isEdit = Boolean(srv);
        const transport = srv && srv.transport === 'http' ? 'http' : 'stdio';

        document.getElementById('server-modal-title').textContent = isEdit ? 'Edit MCP Server' : 'Add MCP Server';
        document.getElementById('srv-presets-wrap').classList.toggle('hidden', isEdit);
        highlightPreset('');

        slugManuallyEdited = isEdit;
        initialEnvKeys = isEdit && Array.isArray(srv.envKeys) ? srv.envKeys.slice() : [];
        keptEnvKeys = initialEnvKeys.slice();
        initialHeaderKeys = isEdit && Array.isArray(srv.headerKeys) ? srv.headerKeys.slice() : [];
        keptHeaderKeys = initialHeaderKeys.slice();

        document.getElementById('srv-id').value = srv ? srv.id : '';
        document.getElementById('srv-slug').value = srv ? srv.slug : '';
        document.getElementById('srv-name').value = srv ? srv.displayName : '';
        document.getElementById('srv-command').value = srv ? (srv.command || '') : '';
        document.getElementById('srv-args').value = srv ? formatArgsForInput(srv.args || []) : '';
        document.getElementById('srv-env').value = '';
        document.getElementById('srv-target-url').value = srv ? (srv.targetUrl || '') : '';
        document.getElementById('srv-headers').value = '';

        setTransport(transport);
        document.getElementById('server-modal').classList.remove('hidden');
        updateUrlPreview();
        onArgsInput();
        onEnvInput();
        onHeadersInput();
        const focusId = isEdit ? (transport === 'http' ? 'srv-target-url' : 'srv-args') : 'srv-name';
        setTimeout(() => document.getElementById(focusId).focus(), 20);
      }

      function openTokenModal() {
        document.getElementById('tok-name').value = '';
        document.getElementById('tok-slug').value = '*';
        const chipsWrap = document.getElementById('tok-slug-chips');
        const slugs = ['*', ...cachedServers.filter(s => !s.localOnly).map(s => s.slug)];
        chipsWrap.innerHTML = slugs.map(sl =>
          '<button type="button" data-pick-slug="' + esc(sl) + '" class="text-[11px] font-mono bg-[#f4f2ee] hover:bg-[#e8e5de] text-[#474540] px-2.5 py-1 rounded-lg transition">'
          + (sl === '*' ? '* (all)' : esc(sl))
          + '</button>'
        ).join('');
        document.getElementById('token-modal').classList.remove('hidden');
        setTimeout(() => document.getElementById('tok-name').focus(), 20);
      }

      document.getElementById('tok-slug-chips').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pick-slug]');
        if (btn) document.getElementById('tok-slug').value = btn.getAttribute('data-pick-slug');
      });

      function openOAuthModal() {
        document.getElementById('oa-name').value = '';
        document.getElementById('oauth-modal').classList.remove('hidden');
        setTimeout(() => document.getElementById('oa-name').focus(), 20);
      }

      async function submitServerForm(e) {
        e.preventDefault();
        const errEl = document.getElementById('srv-error');
        const submitBtn = document.getElementById('srv-submit-btn');
        errEl.classList.add('hidden');

        const id = document.getElementById('srv-id').value;
        const transport = currentTransport;
        const payload = {
          slug: document.getElementById('srv-slug').value.trim().toLowerCase(),
          displayName: document.getElementById('srv-name').value.trim(),
          transport
        };

        if (transport === 'http') {
          const targetUrl = document.getElementById('srv-target-url').value.trim();
          const headersRaw = document.getElementById('srv-headers').value.trim();
          const { headers: parsedHeaders, invalidLines } = inspectHeaderLines(headersRaw);
          if (invalidLines.length) {
            errEl.textContent = 'Invalid header format on line ' + invalidLines.join(', ') + '. Use Header: Value.';
            errEl.classList.remove('hidden');
            return;
          }
          payload.targetUrl = targetUrl;
          const headersRemoved = keptHeaderKeys.length !== initialHeaderKeys.length;
          if (!id) {
            payload.headers = parsedHeaders;
          } else if (headersRaw || headersRemoved) {
            payload.headers = parsedHeaders;
            payload.keepHeaderKeys = keptHeaderKeys;
          }
        } else {
          const args = parseArgsInput(document.getElementById('srv-args').value);
          const envRaw = document.getElementById('srv-env').value.trim();
          const { env: parsedEnv, invalidLines } = inspectEnvLines(envRaw);
          if (invalidLines.length) {
            errEl.textContent = 'Invalid environment variable format on line ' + invalidLines.join(', ') + '. Use KEY=VALUE.';
            errEl.classList.remove('hidden');
            return;
          }
          payload.command = document.getElementById('srv-command').value.trim();
          payload.args = args;
          const envRemoved = keptEnvKeys.length !== initialEnvKeys.length;
          if (!id) {
            payload.env = parsedEnv;
          } else if (envRaw || envRemoved) {
            payload.env = parsedEnv;
            payload.keepEnvKeys = keptEnvKeys;
          }
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Saving...';
        try {
          const res = await fetch(id ? '/api/servers/' + encodeURIComponent(id) : '/api/servers', {
            method: id ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            errEl.textContent = data.error || 'Failed to save server';
            errEl.classList.remove('hidden');
            return;
          }
          closeModal('server-modal');
          showToast(data.synced ? 'Saved & synced live to your computer' : 'Saved (start CLI to sync)');
          setTimeout(loadAll, 250);
        } catch {
          errEl.textContent = 'Network error while saving server. Please try again.';
          errEl.classList.remove('hidden');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Save & Sync';
        }
      }

      async function toggleServer(id, enabled) {
        try {
          const res = await fetch('/api/servers/' + encodeURIComponent(id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled })
          });
          if (res.ok) {
            showToast(enabled ? 'Server enabled & synced' : 'Server paused');
            setTimeout(loadAll, 250);
          } else {
            showToast('Failed to update server status', 'error');
          }
        } catch {
          showToast('Network error updating server', 'error');
        }
      }

      function deleteServer(id, slug) {
        openConfirmModal({
          title: 'Remove MCP Server',
          message: 'Remove "' + slug + '" from Slipport? Any AI client using this endpoint will immediately lose access.',
          confirmLabel: 'Remove Server',
          onConfirm: async () => {
            const res = await fetch('/api/servers/' + encodeURIComponent(id), { method: 'DELETE' });
            if (res.ok) {
              showToast('Server removed');
              setTimeout(loadAll, 250);
            } else {
              showToast('Failed to remove server', 'error');
            }
          }
        });
      }

      async function submitTokenForm(e) {
        e.preventDefault();
        const btn = document.getElementById('tok-submit-btn');
        const name = document.getElementById('tok-name').value.trim();
        const allowedSlug = document.getElementById('tok-slug').value.trim() || '*';
        btn.disabled = true;
        btn.textContent = 'Generating...';
        try {
          const res = await fetch('/api/tokens', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, allowedSlug })
          }).then(r => r.json());
          closeModal('token-modal');
          if (res.token) {
            document.getElementById('new-token-val').textContent = res.token;
            document.getElementById('new-token-box').classList.remove('hidden');
            showToast('Bearer token generated');
            loadAll();
          }
        } catch {
          showToast('Failed to generate token', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Generate';
        }
      }

      function revokeOAuthGrant(id, clientName) {
        openConfirmModal({
          title: 'Revoke OAuth Access',
          message: 'Revoke access for "' + (clientName || 'this AI client') + '"? It will need to re-authorize to call your MCP servers.',
          confirmLabel: 'Revoke Access',
          onConfirm: async () => {
            const res = await fetch('/api/oauth-grants/' + encodeURIComponent(id), { method: 'DELETE' });
            if (res.ok) {
              showToast('OAuth access revoked');
              loadAll();
            } else {
              showToast('Failed to revoke access', 'error');
            }
          }
        });
      }

      function revokeToken(id, name) {
        openConfirmModal({
          title: 'Revoke Bearer Token',
          message: 'Revoke token "' + (name || 'API Token') + '"? Scripts or clients using it will receive 401 Unauthorized.',
          confirmLabel: 'Revoke Token',
          onConfirm: async () => {
            const res = await fetch('/api/tokens/' + encodeURIComponent(id), { method: 'DELETE' });
            if (res.ok) {
              showToast('Token revoked');
              loadAll();
            } else {
              showToast('Failed to revoke token', 'error');
            }
          }
        });
      }

      async function submitOAuthForm(e) {
        e.preventDefault();
        const btn = document.getElementById('oa-submit-btn');
        const clientName = document.getElementById('oa-name').value.trim();
        btn.disabled = true;
        btn.textContent = 'Creating...';
        try {
          const res = await fetch('/api/oauth-clients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientName })
          }).then(r => r.json());
          closeModal('oauth-modal');
          if (res.clientId) {
            document.getElementById('new-oauth-id').textContent = res.clientId;
            document.getElementById('new-oauth-secret').textContent = res.clientSecret;
            document.getElementById('new-oauth-box').classList.remove('hidden');
            showToast('OAuth client created');
            loadAll();
          }
        } catch {
          showToast('Failed to create OAuth client', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Create';
        }
      }

      function copyClientSnippet(slug, btnEl) {
        const cleanBase = PUBLIC_URL.replace(/\\/+$/, '');
        const snippet = JSON.stringify({
          mcpServers: {
            [slug]: {
              url: cleanBase + '/' + slug + '/mcp',
              headers: {
                Authorization: 'Bearer YOUR_API_TOKEN'
              }
            }
          }
        }, null, 2);
        copyText(snippet, 'Copied MCP JSON config', btnEl);
      }

      document.getElementById('servers-list').addEventListener('click', (e) => {
        const copyUrlBtn = e.target.closest('[data-copy-url]');
        if (copyUrlBtn) return copyText(copyUrlBtn.getAttribute('data-copy-url'), 'Copied MCP URL', copyUrlBtn);

        const copyJsonBtn = e.target.closest('[data-copy-json]');
        if (copyJsonBtn) return copyClientSnippet(copyJsonBtn.getAttribute('data-copy-json'), copyJsonBtn);

        const toggleBtn = e.target.closest('[data-toggle-id]');
        if (toggleBtn) return toggleServer(toggleBtn.getAttribute('data-toggle-id'), toggleBtn.getAttribute('data-toggle-next') === 'true');

        const editBtn = e.target.closest('[data-edit-id]');
        if (editBtn) return openServerModal(editBtn.getAttribute('data-edit-id'));

        const delBtn = e.target.closest('[data-del-id]');
        if (delBtn) return deleteServer(delBtn.getAttribute('data-del-id'), delBtn.getAttribute('data-del-slug'));
      });

      document.getElementById('tokens-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-revoke-token]');
        if (btn) revokeToken(btn.getAttribute('data-revoke-token'), btn.getAttribute('data-token-name'));
      });

      document.getElementById('oauth-grants-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-revoke-grant]');
        if (btn) revokeOAuthGrant(btn.getAttribute('data-revoke-grant'), btn.getAttribute('data-grant-name'));
      });

      async function manualRefresh() {
        const btn = document.getElementById('refresh-btn');
        if (btn) btn.textContent = 'Refreshing...';
        await loadAll();
        if (btn) {
          btn.textContent = 'Synced ✓';
          setTimeout(() => { btn.textContent = 'Refresh'; }, 1200);
        }
      }

      async function loadAll() {
        try {
          const [srvRes, tokRes, oaRes, grRes] = await Promise.all([
            fetch('/api/servers').then(r => r.json()),
            fetch('/api/tokens').then(r => r.json()),
            fetch('/api/oauth-clients').then(r => r.json()),
            fetch('/api/oauth-grants').then(r => r.json())
          ]);

          // Update Agent Banner
          const dot = document.getElementById('agent-dot');
          const title = document.getElementById('agent-title');
          const sub = document.getElementById('agent-subtitle');
          if (srvRes.agent && srvRes.agent.connected) {
            dot.className = 'mt-1 sm:mt-0 w-3 h-3 rounded-full bg-[#16a34a] status-pulse shrink-0';
            title.textContent = 'Local Agent Connected · ' + (srvRes.agent.deviceName || 'Your Machine');
            sub.textContent = srvRes.agent.localOnly
              ? 'Running in --local-only mode (dashboard remote sync disabled).'
              : 'Live WebSocket tunnel active. Server changes below sync to your laptop immediately.';
          } else {
            dot.className = 'mt-1 sm:mt-0 w-3 h-3 rounded-full bg-[#d6d3cd] shrink-0';
            title.textContent = 'Local Agent Offline';
            sub.innerHTML = 'Run <code class="bg-[#f4f2ee] px-1.5 py-0.5 rounded">npx slipport up</code> on your computer to bring your MCP servers online.';
          }

          // Render Servers
          cachedServers = srvRes.servers || [];
          const managedCount = cachedServers.filter(s => !s.localOnly).length;
          const quotaEl = document.getElementById('server-quota-pill');
          if (quotaEl) quotaEl.textContent = managedCount + ' / ' + MAX_TUNNELS;
          const addBtn = document.getElementById('add-server-btn');
          if (addBtn) {
            const atLimit = managedCount >= MAX_TUNNELS;
            addBtn.disabled = atLimit;
            addBtn.title = atLimit ? 'Free Beta limit reached (' + MAX_TUNNELS + ' servers)' : '';
            addBtn.classList.toggle('opacity-50', atLimit);
            addBtn.classList.toggle('cursor-not-allowed', atLimit);
          }

          const sEl = document.getElementById('servers-list');
          if (!cachedServers.length) {
            sEl.innerHTML = '<div class="p-12 text-center space-y-4">'
              + '<div class="text-sm font-medium text-[#1c1b18]">No MCP servers configured yet</div>'
              + '<p class="text-xs text-[#62605b] max-w-md mx-auto leading-relaxed">Add a local HTTP/SSE MCP server, Blender, Filesystem, or any custom stdio command. It syncs automatically once <code class="bg-[#f4f2ee] px-1 py-0.5 rounded">npx slipport up</code> is running.</p>'
              + '<div><button type="button" onclick="openServerModal()" class="btn-primary text-xs font-medium px-4 py-2.5 rounded-xl">+ Add your first MCP Server</button></div>'
              + '</div>';
          } else {
            sEl.innerHTML = cachedServers.map(s => {
              const isHttp = s.transport === 'http';
              const statusHtml = !s.enabled
                ? '<span class="inline-flex items-center gap-1.5 text-xs font-medium text-[#a16207] bg-[#fefce8] border border-[#fef08a] px-2.5 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-[#eab308]"></span>Paused</span>'
                : s.runtimeStatus === 'error'
                  ? '<span class="inline-flex items-center gap-1.5 text-xs font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] px-2.5 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-[#dc2626]"></span>Error</span>'
                  : s.online
                    ? '<span class="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2.5 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-[#16a34a]"></span>Online</span>'
                    : '<span class="inline-flex items-center gap-1.5 text-xs font-medium text-[#62605b] bg-[#f4f2ee] border border-[#e6e4df] px-2.5 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-[#a8a49c]"></span>Offline</span>';
              const transportBadge = isHttp
                ? '<span class="inline-flex items-center text-[11px] font-mono font-medium text-[#1d4ed8] bg-[#eff4ff] border border-[#dbeafe] px-2 py-0.5 rounded-full">HTTP</span>'
                : '<span class="inline-flex items-center text-[11px] font-mono text-[#62605b] bg-[#f4f2ee] border border-[#e6e4df] px-2 py-0.5 rounded-full">stdio</span>';
              const envBadge = s.envKeys && s.envKeys.length
                ? '<span title="' + esc(s.envKeys.join(', ')) + '" class="inline-flex items-center text-[11px] font-mono text-[#474540] bg-[#f4f2ee] border border-[#e6e4df] px-2 py-0.5 rounded-full">' + s.envKeys.length + ' env</span>'
                : '';
              const hdrBadge = s.headerKeys && s.headerKeys.length
                ? '<span title="' + esc(s.headerKeys.join(', ')) + '" class="inline-flex items-center text-[11px] font-mono text-[#474540] bg-[#f4f2ee] border border-[#e6e4df] px-2 py-0.5 rounded-full">' + s.headerKeys.length + ' hdr</span>'
                : '';
              const errorHtml = s.lastError
                ? '<div class="mt-2 text-xs font-mono text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-3 py-2 break-all">' + esc(s.lastError) + '</div>'
                : '';

              const targetStr = isHttp
                ? (s.targetUrl || '(local CLI HTTP)')
                : [s.command, ...(s.args || [])].join(' ');
              const localLabel = s.deviceName ? 'Local CLI (' + esc(s.deviceName) + ')' : 'Local CLI';
              const actionsHtml = s.localOnly
                ? '<span class="text-xs text-[#8a8780] px-2">' + localLabel + '</span>'
                : '<button type="button" data-toggle-id="' + esc(s.id) + '" data-toggle-next="' + String(!s.enabled) + '" class="btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">' + (s.enabled ? 'Pause' : 'Enable') + '</button>'
                  + '<button type="button" data-edit-id="' + esc(s.id) + '" class="btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">Edit</button>'
                  + '<button type="button" data-del-id="' + esc(s.id) + '" data-del-slug="' + esc(s.slug) + '" class="text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2] px-2.5 py-1.5 rounded-lg transition">Delete</button>';

              return '<div class="p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-[#fcfbf9] transition">'
                + '<div class="space-y-2 min-w-0">'
                + '<div class="flex flex-wrap items-center gap-2.5">'
                + '<span class="text-base font-semibold text-[#1c1b18]">' + esc(s.displayName) + '</span>'
                + transportBadge
                + statusHtml
                + envBadge
                + hdrBadge
                + '</div>'
                + '<div class="flex flex-wrap items-center gap-2 text-xs">'
                + '<code class="text-[#2563eb] bg-[#eff4ff] border border-[#dbeafe] px-2.5 py-1 rounded-lg break-all">' + esc(s.url) + '</code>'
                + '<code class="text-[#62605b] bg-[#f4f2ee] px-2.5 py-1 rounded-lg break-all">' + esc(targetStr) + '</code>'
                + '</div>'
                + errorHtml
                + '</div>'
                + '<div class="flex flex-wrap items-center gap-2 shrink-0">'
                + '<button type="button" data-copy-url="' + esc(s.url) + '" class="btn-accent text-xs font-medium px-3.5 py-1.5 rounded-lg">Copy URL</button>'
                + '<button type="button" data-copy-json="' + esc(s.slug) + '" title="Copy Cursor/JSON config snippet" class="btn-secondary text-xs font-medium px-3 py-1.5 rounded-lg">JSON</button>'
                + actionsHtml
                + '</div></div>';
            }).join('');
          }

          renderRouterView();

          // Render Tokens
          const tokens = tokRes.tokens || [];
          const tEl = document.getElementById('tokens-list');
          if (!tokens.length) {
            tEl.innerHTML = '<div class="p-10 text-center space-y-3">'
              + '<div class="text-sm font-medium text-[#1c1b18]">No static tokens created yet</div>'
              + '<p class="text-xs text-[#62605b] max-w-md mx-auto">Generate a Bearer token if you connect Cursor, n8n, or custom HTTP scripts instead of OAuth 2.1.</p>'
              + '</div>';
          } else {
            tEl.innerHTML = tokens.map(tok =>
              '<div class="p-6 flex items-center justify-between gap-4">'
              + '<div class="space-y-1 min-w-0"><div class="text-sm font-medium text-[#1c1b18] truncate">' + esc(tok.name) + '</div>'
              + '<div class="text-xs font-mono text-[#78756e]">' + esc(tok.tokenPrefix) + '… · scope: ' + esc(tok.allowedSlug) + '</div></div>'
              + (tok.revokedAt
                ? '<span class="text-xs text-[#dc2626] shrink-0">Revoked</span>'
                : '<button type="button" data-revoke-token="' + esc(tok.id) + '" data-token-name="' + esc(tok.name) + '" class="text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2] border border-[#fecaca] px-3 py-1.5 rounded-lg shrink-0 transition">Revoke</button>')
              + '</div>'
            ).join('');
          }

          // Render Active OAuth Grants
          const grants = grRes.grants || [];
          const gEl = document.getElementById('oauth-grants-list');
          if (gEl) {
            if (!grants.length) {
              gEl.innerHTML = '<div class="p-8 text-center text-sm text-[#78756e]">No AI clients connected via OAuth 2.1 yet. Paste an MCP URL into Claude or Gemini to authorize.</div>';
            } else {
              gEl.innerHTML = grants.map(g =>
                '<div class="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">'
                + '<div class="space-y-1 min-w-0"><div class="text-sm font-medium text-[#1c1b18]">' + esc(g.clientName) + '</div>'
                + '<div class="text-xs font-mono text-[#78756e] break-all">' + esc(g.resource || 'All MCP servers') + ' · scope: ' + esc(g.scope) + '</div></div>'
                + '<button type="button" data-revoke-grant="' + esc(g.id) + '" data-grant-name="' + esc(g.clientName) + '" class="text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2] border border-[#fecaca] px-3.5 py-1.5 rounded-lg shrink-0 transition">Revoke Access</button>'
                + '</div>'
              ).join('');
            }
          }

          // Render OAuth Clients
          const clients = oaRes.clients || [];
          const oEl = document.getElementById('oauth-list');
          if (!clients.length) {
            oEl.innerHTML = '<div class="p-10 text-center text-sm text-[#78756e]">No manual OAuth clients created. Claude &amp; Gemini register dynamically automatically.</div>';
          } else {
            oEl.innerHTML = clients.map(c =>
              '<div class="p-6 space-y-1.5"><div class="text-sm font-medium text-[#1c1b18]">' + esc(c.clientName) + '</div>'
              + '<div class="text-xs font-mono text-[#62605b] break-all">Client ID: ' + esc(c.clientId) + '</div></div>'
            ).join('');
          }
        } catch {
          // ignore transient poll error
        }
      }

      const routerGraphState = {
        panX: 0,
        panY: 0,
        zoom: 1,
        initialized: false,
        needsFit: true,
        userMovedCamera: false,
        customPositions: {},
        positions: {},
        hoveredSlug: null,
        selectedSlug: null,
        lastConnectedKey: '',
        dirtyRender: false
      };

      const routerDrag = {
        mode: null,
        slug: null,
        pointerId: null,
        startX: 0,
        startY: 0,
        origPanX: 0,
        origPanY: 0,
        origNodeX: 0,
        origNodeY: 0,
        moved: false
      };

      const ROUTER_GW_KEY = '__gateway__';
      const ROUTER_EMPTY_KEY = '__empty__';

      function getRouterTransportIcon(transport, size) {
        const px = size || 14;
        if (transport === 'http') {
          return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18"/><path d="M12 3a15 15 0 0 0 0 18"/></svg>';
        }
        return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>';
      }

      function getRouterBrandIcon() {
        return '<svg width="16" height="16" viewBox="0 0 64 64" fill="none" aria-hidden="true">'
          + '<path d="M 44 18 L 24 18 A 8 8 0 0 0 16 26 A 8 8 0 0 0 24 34 L 36 34" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>'
          + '<path d="M 20 46 L 40 46 A 8 8 0 0 0 48 38 A 8 8 0 0 0 40 30 L 28 30" stroke="#dbeafe" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>'
          + '</svg>';
      }

      function copyRouterJson(btnEl) {
        const cleanBase = PUBLIC_URL.replace(/\\/+$/, '');
        const snippet = JSON.stringify({
          mcpServers: {
            'slipport-router': {
              url: cleanBase + '/mcp',
              headers: {
                Authorization: 'Bearer YOUR_API_TOKEN'
              }
            }
          }
        }, null, 2);
        copyText(snippet, 'Copied MCP Router JSON config', btnEl);
      }

      function applyRouterCamera() {
        const canvas = document.getElementById('router-network-canvas');
        const world = document.getElementById('router-world');
        if (!canvas || !world) return;
        world.style.transform = 'translate3d(' + routerGraphState.panX + 'px, ' + routerGraphState.panY + 'px, 0) scale(' + routerGraphState.zoom + ')';
        const gridPx = Math.max(14, Math.min(80, 32 * routerGraphState.zoom));
        canvas.style.setProperty('--grid-size', gridPx + 'px');
        canvas.style.setProperty('--grid-x', routerGraphState.panX + 'px');
        canvas.style.setProperty('--grid-y', routerGraphState.panY + 'px');
      }

      function updateRouterResetButton() {
        const resetBtn = document.getElementById('router-reset-layout');
        if (!resetBtn) return;
        const hasCustom = Object.keys(routerGraphState.customPositions).length > 0;
        resetBtn.classList.toggle('hidden', !hasCustom);
      }

      function applyRouterNodeTransform(el, pos) {
        el.style.transform = 'translate3d(' + pos.x + 'px, ' + pos.y + 'px, 0) translate(-50%, -50%)';
      }

      function layoutRouterNodes() {
        const nodesWrap = document.getElementById('router-world-nodes');
        if (!nodesWrap) return;

        const gwEl = nodesWrap.querySelector('[data-router-canvas-node="' + ROUTER_GW_KEY + '"]');
        const emptyEl = nodesWrap.querySelector('[data-router-canvas-node="' + ROUTER_EMPTY_KEY + '"]');
        const serverEls = Array.from(nodesWrap.querySelectorAll('[data-router-node-slug]'));

        const nextPos = {};
        if (gwEl) {
          nextPos[ROUTER_GW_KEY] = routerGraphState.customPositions[ROUTER_GW_KEY]
            ? { ...routerGraphState.customPositions[ROUTER_GW_KEY] }
            : { x: 0, y: 0 };
          applyRouterNodeTransform(gwEl, nextPos[ROUTER_GW_KEY]);
        }

        if (emptyEl) {
          nextPos[ROUTER_EMPTY_KEY] = { x: 0, y: 150 };
          applyRouterNodeTransform(emptyEl, nextPos[ROUTER_EMPTY_KEY]);
        }

        const count = serverEls.length;
        if (count > 0) {
          const gap = 34;
          const placeRow = (rowEls, rowY) => {
            const widths = rowEls.map(el => el.offsetWidth || 160);
            const totalW = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, rowEls.length - 1) * gap;
            let cursorX = -totalW / 2;
            rowEls.forEach((el, idx) => {
              const slug = el.getAttribute('data-router-node-slug');
              const w = widths[idx];
              const autoPos = { x: Math.round(cursorX + w / 2), y: rowY };
              cursorX += w + gap;
              const custom = routerGraphState.customPositions[slug];
              nextPos[slug] = custom ? { ...custom } : autoPos;
              applyRouterNodeTransform(el, nextPos[slug]);
            });
          };

          if (count <= 5) {
            placeRow(serverEls, 172);
          } else {
            const firstRowCount = Math.ceil(count / 2);
            placeRow(serverEls.slice(0, firstRowCount), 162);
            placeRow(serverEls.slice(firstRowCount), 252);
          }
        }

        routerGraphState.positions = nextPos;
        updateRouterResetButton();
      }

      function computeRouterEdgePath(x1, y1, x2, y2) {
        const dy = y2 - y1;
        const ctrl = dy >= 0
          ? Math.max(46, Math.min(140, dy * 0.56))
          : Math.max(58, Math.abs(dy) * 0.45 + Math.abs(x2 - x1) * 0.14);
        return 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + (y1 + ctrl) + ', ' + x2 + ' ' + (y2 - ctrl) + ', ' + x2 + ' ' + y2;
      }

      function drawRouterEdges() {
        const svg = document.getElementById('router-network-svg');
        const nodesWrap = document.getElementById('router-world-nodes');
        if (!svg || !nodesWrap) return;

        const gwEl = nodesWrap.querySelector('[data-router-canvas-node="' + ROUTER_GW_KEY + '"]');
        const gwPos = routerGraphState.positions[ROUTER_GW_KEY];
        if (!gwEl || !gwPos) {
          svg.innerHTML = '';
          return;
        }

        const x1 = gwPos.x;
        const y1 = gwPos.y + (gwEl.offsetHeight || 46) / 2;
        const activeSlug = routerGraphState.hoveredSlug || routerGraphState.selectedSlug;
        const paths = [];

        const emptyEl = nodesWrap.querySelector('[data-router-canvas-node="' + ROUTER_EMPTY_KEY + '"]');
        if (emptyEl && routerGraphState.positions[ROUTER_EMPTY_KEY]) {
          const ep = routerGraphState.positions[ROUTER_EMPTY_KEY];
          const dEmpty = computeRouterEdgePath(x1, y1, ep.x, ep.y - (emptyEl.offsetHeight || 60) / 2);
          paths.push('<path d="' + dEmpty + '" fill="none" stroke="#3b3935" stroke-width="1.5" stroke-dasharray="4 5" opacity="0.7" />');
        }

        const serverEls = nodesWrap.querySelectorAll('[data-router-node-slug]');
        serverEls.forEach((node) => {
          const slug = node.getAttribute('data-router-node-slug');
          const nPos = routerGraphState.positions[slug];
          if (!nPos) return;

          const x2 = nPos.x;
          const y2 = nPos.y - (node.offsetHeight || 44) / 2;
          const d = computeRouterEdgePath(x1, y1, x2, y2);
          const isOnline = node.getAttribute('data-router-online') === 'true';
          const isErr = node.getAttribute('data-router-error') === 'true';
          const isHl = Boolean(activeSlug && activeSlug.toLowerCase() === slug.toLowerCase());

          if (isOnline) {
            paths.push('<path d="' + d + '" fill="none" stroke="#22c55e" stroke-width="' + (isHl ? '7' : '6') + '" stroke-linecap="round" opacity="' + (isHl ? '0.28' : '0.14') + '" />');
            paths.push('<path d="' + d + '" fill="none" stroke="#22c55e" stroke-width="' + (isHl ? '2.1' : '1.8') + '" stroke-linecap="round" opacity="' + (isHl ? '0.96' : '0.78') + '" />');
            paths.push('<path d="' + d + '" fill="none" stroke="#86efac" stroke-width="1.8" stroke-linecap="round" class="router-edge-flow" />');
          } else if (isErr) {
            paths.push('<path d="' + d + '" fill="none" stroke="#ef4444" stroke-width="' + (isHl ? '2.1' : '1.75') + '" stroke-dasharray="5 5" opacity="' + (isHl ? '1' : '0.8') + '" />');
          } else {
            paths.push('<path d="' + d + '" fill="none" stroke="' + (isHl ? '#a8a49c' : '#57544f') + '" stroke-width="' + (isHl ? '1.9' : '1.5') + '" stroke-linecap="round" opacity="' + (isHl ? '0.9' : '0.58') + '" />');
          }
        });

        svg.innerHTML = paths.join('');
      }

      function updateRouterHighlights() {
        const activeSlug = (routerGraphState.hoveredSlug || routerGraphState.selectedSlug || '').toLowerCase();
        document.querySelectorAll('[data-router-node-slug]').forEach((el) => {
          const slug = (el.getAttribute('data-router-node-slug') || '').toLowerCase();
          el.classList.toggle('is-highlighted', Boolean(activeSlug && slug === activeSlug));
        });
        document.querySelectorAll('[data-router-row-slug]').forEach((el) => {
          const slug = (el.getAttribute('data-router-row-slug') || '').toLowerCase();
          el.classList.toggle('router-row-highlight', Boolean(activeSlug && slug === activeSlug));
        });
        drawRouterEdges();
      }

      function setRouterHoveredSlug(slug) {
        routerGraphState.hoveredSlug = slug || null;
        updateRouterHighlights();
      }

      function fitRouterView() {
        const canvas = document.getElementById('router-network-canvas');
        const nodesWrap = document.getElementById('router-world-nodes');
        if (!canvas || !nodesWrap) return;

        const cRect = canvas.getBoundingClientRect();
        if (cRect.width === 0 || cRect.height === 0) return;

        const nodeEls = Array.from(nodesWrap.querySelectorAll('[data-router-canvas-node]'));
        if (!nodeEls.length) {
          routerGraphState.zoom = 1;
          routerGraphState.panX = cRect.width / 2;
          routerGraphState.panY = cRect.height / 2;
          applyRouterCamera();
          return;
        }

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        nodeEls.forEach((el) => {
          const key = el.getAttribute('data-router-canvas-node');
          const pos = routerGraphState.positions[key];
          if (!pos) return;
          const hw = (el.offsetWidth || 160) / 2;
          const hh = (el.offsetHeight || 44) / 2;
          if (pos.x - hw < minX) minX = pos.x - hw;
          if (pos.x + hw > maxX) maxX = pos.x + hw;
          if (pos.y - hh < minY) minY = pos.y - hh;
          if (pos.y + hh > maxY) maxY = pos.y + hh;
        });

        if (!Number.isFinite(minX)) return;

        const padX = 56;
        const padY = 64;
        const boxW = Math.max(120, maxX - minX);
        const boxH = Math.max(80, maxY - minY);
        const availW = Math.max(160, cRect.width - padX * 2);
        const availH = Math.max(140, cRect.height - padY * 2);
        const rawZoom = Math.min(availW / boxW, availH / boxH);
        const zoom = Math.max(0.55, Math.min(1.15, rawZoom));
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;

        routerGraphState.zoom = zoom;
        routerGraphState.panX = cRect.width / 2 - cx * zoom;
        routerGraphState.panY = cRect.height / 2 - cy * zoom;
        routerGraphState.userMovedCamera = false;
        routerGraphState.needsFit = false;
        applyRouterCamera();
      }

      function zoomRouterCanvas(factor, clientX, clientY) {
        const canvas = document.getElementById('router-network-canvas');
        if (!canvas) return;
        const cRect = canvas.getBoundingClientRect();
        if (cRect.width === 0 || cRect.height === 0) return;

        const prevZoom = routerGraphState.zoom;
        const nextZoom = Math.max(0.4, Math.min(2.0, prevZoom * factor));
        if (Math.abs(nextZoom - prevZoom) < 0.001) return;

        const anchorX = typeof clientX === 'number' ? clientX - cRect.left : cRect.width / 2;
        const anchorY = typeof clientY === 'number' ? clientY - cRect.top : cRect.height / 2;
        const worldX = (anchorX - routerGraphState.panX) / prevZoom;
        const worldY = (anchorY - routerGraphState.panY) / prevZoom;

        routerGraphState.zoom = nextZoom;
        routerGraphState.panX = anchorX - worldX * nextZoom;
        routerGraphState.panY = anchorY - worldY * nextZoom;
        routerGraphState.userMovedCamera = true;
        applyRouterCamera();
      }

      function resetRouterLayout() {
        routerGraphState.customPositions = {};
        routerGraphState.userMovedCamera = false;
        routerGraphState.selectedSlug = null;
        layoutRouterNodes();
        updateRouterHighlights();
        fitRouterView();
      }

      function onRouterTabShown() {
        bindRouterCanvasEvents();
        const routerTab = document.getElementById('tab-router');
        if (!routerTab || routerTab.classList.contains('hidden')) return;
        layoutRouterNodes();
        drawRouterEdges();
        if (routerGraphState.needsFit || !routerGraphState.userMovedCamera) {
          fitRouterView();
        } else {
          applyRouterCamera();
        }
      }

      function renderRouterView() {
        if (routerDrag.mode !== null) {
          routerGraphState.dirtyRender = true;
          return;
        }

        const list = cachedServers || [];
        const connectedList = list.filter(s => s.routerEnabled !== false);
        const connectedOnline = connectedList.filter(s => s.enabled && s.online);

        const tabCount = document.getElementById('router-tab-count');
        if (tabCount) tabCount.textContent = connectedList.length + '/' + list.length;

        const listCount = document.getElementById('router-list-count');
        if (listCount) listCount.textContent = connectedList.length + ' / ' + list.length;

        const statsEl = document.getElementById('router-network-stats');
        if (statsEl) {
          statsEl.textContent = connectedList.length + ' / ' + list.length + ' connected · ' + connectedOnline.length + ' online';
        }

        const hubDot = document.getElementById('router-hub-dot');
        if (hubDot) {
          hubDot.className = connectedOnline.length > 0
            ? 'w-2 h-2 rounded-full bg-[#22c55e] status-pulse'
            : connectedList.length > 0
              ? 'w-2 h-2 rounded-full bg-[#78756e]'
              : 'w-2 h-2 rounded-full bg-[#57544f]';
        }

        const connectAllBtn = document.getElementById('router-connect-all-btn');
        const disconnectAllBtn = document.getElementById('router-disconnect-all-btn');
        if (connectAllBtn) connectAllBtn.disabled = !list.length || connectedList.length === list.length;
        if (disconnectAllBtn) disconnectAllBtn.disabled = !list.length || connectedList.length === 0;

        if (routerGraphState.selectedSlug && !connectedList.some(s => s.slug.toLowerCase() === routerGraphState.selectedSlug.toLowerCase())) {
          routerGraphState.selectedSlug = null;
        }

        const nodesWrap = document.getElementById('router-world-nodes');
        const rulesEl = document.getElementById('router-servers-list');

        const gwClass = 'router-node router-node-gateway px-4 py-2.5 flex items-center gap-2.5' + (connectedOnline.length > 0 ? ' is-active' : '');
        const gwPortBg = connectedOnline.length > 0 ? 'bg-[#3b82f6]' : 'bg-[#62605b]';
        const gatewayHtml = '<div id="router-node-hub" data-router-canvas-node="' + ROUTER_GW_KEY + '" class="' + gwClass + '" title="Slipport Gateway (/mcp)">'
          + '<span class="w-[26px] h-[26px] rounded-lg bg-[#2563eb] flex items-center justify-center shrink-0">' + getRouterBrandIcon() + '</span>'
          + '<span class="text-[13.5px] font-semibold text-[#f5f4f0] tracking-[-0.01em] whitespace-nowrap">Slipport Gateway</span>'
          + '<span class="router-port -bottom-[4px] ' + gwPortBg + '"></span>'
          + '</div>';

        if (nodesWrap) {
          if (!list.length) {
            nodesWrap.innerHTML = gatewayHtml
              + '<div data-router-canvas-node="' + ROUTER_EMPTY_KEY + '" class="absolute left-0 top-0 rounded-xl border border-dashed border-[#3b3935] bg-[#1a1a18]/90 px-4 py-3 text-center space-y-2 whitespace-nowrap">'
              + '<div class="text-xs text-[#a8a49c]">No MCP servers yet</div>'
              + '<button type="button" data-router-canvas-action="add-server" class="text-[11px] font-medium text-[#141413] bg-[#f5f4f0] hover:bg-white px-2.5 py-1 rounded-lg transition">+ Add Server</button>'
              + '</div>';
          } else if (!connectedList.length) {
            nodesWrap.innerHTML = gatewayHtml
              + '<div data-router-canvas-node="' + ROUTER_EMPTY_KEY + '" class="absolute left-0 top-0 rounded-xl border border-dashed border-[#3b3935] bg-[#1a1a18]/90 px-4 py-3 text-center space-y-2 whitespace-nowrap">'
              + '<div class="text-xs text-[#a8a49c]">No servers connected to /mcp</div>'
              + '<button type="button" data-router-canvas-action="connect-all" class="text-[11px] font-medium text-[#f5f4f0] bg-[#2a2926] hover:bg-[#3a3833] border border-[#3e3d38] px-2.5 py-1 rounded-lg transition">Connect All</button>'
              + '</div>';
          } else {
            const serverNodesHtml = connectedList.map(s => {
              const isOnline = Boolean(s.enabled && s.online);
              const isErr = s.runtimeStatus === 'error';
              const isPaused = !s.enabled;
              const statusText = isPaused ? 'Paused' : isErr ? 'Error' : isOnline ? 'Online' : 'Offline';
              const portDotBg = isOnline ? 'bg-[#22c55e]' : isErr ? 'bg-[#ef4444]' : 'bg-[#62605b]';
              const badgeDotBg = isOnline ? 'bg-[#22c55e]' : isErr ? 'bg-[#ef4444]' : isPaused ? 'bg-[#eab308]' : 'bg-[#78756e]';
              const iconColor = isOnline ? 'text-[#f5f4f0]' : isErr ? 'text-[#fca5a5]' : 'text-[#a8a49c]';
              const transportLabel = s.transport === 'http' ? 'HTTP' : 'stdio';
              const tip = s.displayName + ' (' + s.slug + ') · ' + transportLabel + ' · ' + statusText;

              return '<div data-router-canvas-node="' + esc(s.slug) + '" data-router-node-slug="' + esc(s.slug) + '" data-router-online="' + String(isOnline) + '" data-router-error="' + String(isErr) + '" class="router-node px-3.5 py-2.5 flex items-center gap-2.5" title="' + esc(tip) + '">'
                + '<span class="router-port -top-[4px] ' + portDotBg + '"></span>'
                + '<span class="relative w-[26px] h-[26px] rounded-lg bg-[#252522] border border-[#34332f] flex items-center justify-center shrink-0 ' + iconColor + '">'
                + getRouterTransportIcon(s.transport, 14)
                + '<span class="absolute -bottom-0.5 -right-0.5 w-[7px] h-[7px] rounded-full border border-[#1b1b19] ' + badgeDotBg + '"></span>'
                + '</span>'
                + '<span class="text-[13px] font-medium text-[#efede8] tracking-[-0.01em] truncate max-w-[160px] whitespace-nowrap">' + esc(s.displayName) + '</span>'
                + '</div>';
            }).join('');
            nodesWrap.innerHTML = gatewayHtml + serverNodesHtml;
          }
        }

        if (rulesEl) {
          if (!list.length) {
            rulesEl.innerHTML = '<div class="p-10 text-center space-y-3">'
              + '<div class="text-sm font-medium text-[#1c1b18]">No MCP servers configured yet</div>'
              + '<p class="text-xs text-[#62605b]">Add an MCP server in the Servers tab first to connect it to the MCP Router.</p>'
              + '<button type="button" onclick="switchTab(\\'servers\\'); openServerModal();" class="btn-secondary text-xs font-medium px-3.5 py-2 rounded-lg">+ Add MCP Server</button>'
              + '</div>';
          } else {
            rulesEl.innerHTML = list.map(s => {
              const isLinked = s.routerEnabled !== false;
              const isOnline = Boolean(s.enabled && s.online);
              const isHealthy = isLinked && isOnline;
              const isHttp = s.transport === 'http';
              const iconBoxClass = isHealthy
                ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]'
                : isLinked
                  ? 'bg-[#eff4ff] border-[#dbeafe] text-[#1d4ed8]'
                  : 'bg-[#f4f2ee] border-[#e6e4df] text-[#78756e]';
              const transportPill = '<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f4f2ee] border border-[#e6e4df] text-[#62605b]">' + (isHttp ? 'HTTP' : 'stdio') + '</span>';
              const statusBadge = !s.enabled
                ? '<span class="text-[11px] font-medium text-[#a16207] bg-[#fefce8] border border-[#fef08a] px-2 py-0.5 rounded-full">Paused</span>'
                : s.runtimeStatus === 'error'
                  ? '<span class="text-[11px] font-medium text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] px-2 py-0.5 rounded-full">Error</span>'
                  : s.online
                    ? '<span class="text-[11px] font-medium text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2 py-0.5 rounded-full">Online</span>'
                    : '<span class="text-[11px] font-medium text-[#62605b] bg-[#f4f2ee] border border-[#e6e4df] px-2 py-0.5 rounded-full">Offline</span>';
              const errHtml = s.lastError
                ? '<div class="mt-1.5 text-[11px] font-mono text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] rounded-lg px-2.5 py-1.5 break-all">' + esc(s.lastError) + '</div>'
                : '';
              const switchBg = isLinked ? 'bg-[#2563eb]' : 'bg-[#d6d3cd]';
              const switchKnob = isLinked ? 'translate-x-5' : 'translate-x-0';

              return '<div data-router-row-slug="' + esc(s.slug) + '" class="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#fcfbf9] transition">'
                + '<div class="flex items-start gap-3.5 min-w-0">'
                + '<div class="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ' + iconBoxClass + '">' + getRouterTransportIcon(s.transport, 16) + '</div>'
                + '<div class="space-y-1 min-w-0">'
                + '<div class="flex flex-wrap items-center gap-2">'
                + '<span class="text-sm font-semibold text-[#1c1b18]">' + esc(s.displayName) + '</span>'
                + transportPill
                + statusBadge
                + '</div>'
                + '<div class="flex flex-wrap items-center gap-2 min-w-0">'
                + '<span class="text-xs font-mono text-[#78756e] truncate">' + esc(s.url) + '</span>'
                + '<button type="button" data-router-copy-url="' + esc(s.url) + '" class="text-[11px] font-medium text-[#62605b] hover:text-[#1c1b18] bg-[#f4f2ee] hover:bg-[#e9e6e0] px-2 py-0.5 rounded-md transition shrink-0">Copy</button>'
                + '</div>'
                + errHtml
                + '</div></div>'
                + '<div class="flex items-center justify-end gap-3 shrink-0">'
                + '<span class="text-xs font-medium ' + (isHealthy ? 'text-[#15803d]' : isLinked ? 'text-[#2563eb]' : 'text-[#8a8780]') + '">'
                + (isLinked ? 'Connected' : 'Excluded')
                + '</span>'
                + '<button type="button" role="switch" aria-checked="' + String(isLinked) + '" aria-label="Toggle ' + esc(s.displayName) + ' in MCP Router" data-router-toggle="' + esc(s.slug) + '" data-router-next="' + String(!isLinked) + '" class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ' + switchBg + '">'
                + '<span class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ' + switchKnob + '"></span>'
                + '</button>'
                + '</div></div>';
            }).join('');
          }
        }

        const connectedKey = connectedList.map(s => s.slug.toLowerCase()).sort().join(',');
        if (connectedKey !== routerGraphState.lastConnectedKey) {
          routerGraphState.lastConnectedKey = connectedKey;
          if (!routerGraphState.userMovedCamera) routerGraphState.needsFit = true;
        }

        bindRouterCanvasEvents();
        requestAnimationFrame(() => {
          const routerTab = document.getElementById('tab-router');
          if (!routerTab || routerTab.classList.contains('hidden')) return;
          layoutRouterNodes();
          updateRouterHighlights();
          if (routerGraphState.needsFit || !routerGraphState.initialized) {
            routerGraphState.initialized = true;
            fitRouterView();
          } else {
            applyRouterCamera();
          }
        });
      }

      let routerEventsBound = false;
      function bindRouterCanvasEvents() {
        if (routerEventsBound) return;
        const canvas = document.getElementById('router-network-canvas');
        if (!canvas) return;
        routerEventsBound = true;

        canvas.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          const actionBtn = e.target.closest('[data-router-canvas-action]');
          if (actionBtn) {
            const action = actionBtn.getAttribute('data-router-canvas-action');
            if (action === 'add-server') {
              switchTab('servers');
              openServerModal();
            } else if (action === 'connect-all') {
              bulkSetRouterServers(true);
            }
            return;
          }
          if (e.target.closest('button')) return;

          const nodeEl = e.target.closest('[data-router-canvas-node]');
          const nodeKey = nodeEl ? nodeEl.getAttribute('data-router-canvas-node') : null;
          if (nodeKey && nodeKey !== ROUTER_EMPTY_KEY && routerGraphState.positions[nodeKey]) {
            routerDrag.mode = 'node';
            routerDrag.slug = nodeKey;
            routerDrag.origNodeX = routerGraphState.positions[nodeKey].x;
            routerDrag.origNodeY = routerGraphState.positions[nodeKey].y;
            nodeEl.classList.add('is-dragging');
          } else {
            routerDrag.mode = 'pan';
            routerDrag.slug = null;
            routerDrag.origPanX = routerGraphState.panX;
            routerDrag.origPanY = routerGraphState.panY;
            canvas.classList.add('is-panning');
          }

          routerDrag.pointerId = e.pointerId;
          routerDrag.startX = e.clientX;
          routerDrag.startY = e.clientY;
          routerDrag.moved = false;
          if (canvas.setPointerCapture) {
            try { canvas.setPointerCapture(e.pointerId); } catch {}
          }
        });

        canvas.addEventListener('pointermove', (e) => {
          if (routerDrag.mode === null || e.pointerId !== routerDrag.pointerId) return;
          const dx = e.clientX - routerDrag.startX;
          const dy = e.clientY - routerDrag.startY;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) routerDrag.moved = true;

          if (routerDrag.mode === 'node' && routerDrag.slug) {
            const nx = Math.round(routerDrag.origNodeX + dx / routerGraphState.zoom);
            const ny = Math.round(routerDrag.origNodeY + dy / routerGraphState.zoom);
            routerGraphState.customPositions[routerDrag.slug] = { x: nx, y: ny };
            routerGraphState.positions[routerDrag.slug] = { x: nx, y: ny };
            const nodeEl = document.querySelector('[data-router-canvas-node="' + CSS.escape(routerDrag.slug) + '"]');
            if (nodeEl) applyRouterNodeTransform(nodeEl, routerGraphState.positions[routerDrag.slug]);
            updateRouterResetButton();
            drawRouterEdges();
          } else if (routerDrag.mode === 'pan') {
            routerGraphState.panX = routerDrag.origPanX + dx;
            routerGraphState.panY = routerDrag.origPanY + dy;
            routerGraphState.userMovedCamera = true;
            applyRouterCamera();
          }
        });

        const finishPointer = (e) => {
          if (routerDrag.mode === null || (e.pointerId !== undefined && e.pointerId !== routerDrag.pointerId)) return;
          const wasMode = routerDrag.mode;
          const wasSlug = routerDrag.slug;
          const wasMoved = routerDrag.moved;
          const pid = routerDrag.pointerId;

          if (wasMode === 'node' && wasSlug) {
            const nodeEl = document.querySelector('[data-router-canvas-node="' + CSS.escape(wasSlug) + '"]');
            if (nodeEl) nodeEl.classList.remove('is-dragging');
          }
          canvas.classList.remove('is-panning');
          if (canvas.releasePointerCapture && pid !== null) {
            try { canvas.releasePointerCapture(pid); } catch {}
          }

          routerDrag.mode = null;
          routerDrag.slug = null;
          routerDrag.pointerId = null;

          if (!wasMoved) {
            if (wasMode === 'node' && wasSlug && wasSlug !== ROUTER_GW_KEY && wasSlug !== ROUTER_EMPTY_KEY) {
              const nextSel = routerGraphState.selectedSlug === wasSlug ? null : wasSlug;
              routerGraphState.selectedSlug = nextSel;
              updateRouterHighlights();
              if (nextSel) {
                const rowEl = document.querySelector('[data-router-row-slug="' + CSS.escape(nextSel) + '"]');
                if (rowEl) rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
            } else if (wasMode === 'pan' && routerGraphState.selectedSlug) {
              routerGraphState.selectedSlug = null;
              updateRouterHighlights();
            }
          }

          if (routerGraphState.dirtyRender) {
            routerGraphState.dirtyRender = false;
            renderRouterView();
          }
        };

        canvas.addEventListener('pointerup', finishPointer);
        canvas.addEventListener('pointercancel', finishPointer);

        canvas.addEventListener('wheel', (e) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
          zoomRouterCanvas(factor, e.clientX, e.clientY);
        }, { passive: false });

        canvas.addEventListener('dblclick', (e) => {
          if (e.target.closest('[data-router-canvas-node]') || e.target.closest('button')) return;
          fitRouterView();
        });

        canvas.addEventListener('mouseover', (e) => {
          const nodeEl = e.target.closest('[data-router-node-slug]');
          if (!nodeEl) return;
          const slug = nodeEl.getAttribute('data-router-node-slug');
          if (routerGraphState.hoveredSlug !== slug) setRouterHoveredSlug(slug);
        });

        canvas.addEventListener('mouseout', (e) => {
          const nodeEl = e.target.closest('[data-router-node-slug]');
          if (!nodeEl) return;
          if (!e.relatedTarget || !nodeEl.contains(e.relatedTarget)) {
            setRouterHoveredSlug(null);
          }
        });
      }

      async function toggleRouterServer(slug, nextEnabled) {
        if (!slug) return;
        const target = cachedServers.find(s => s.slug.toLowerCase() === slug.toLowerCase());
        if (target) target.routerEnabled = nextEnabled;
        renderRouterView();

        try {
          const res = await fetch('/api/router/servers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug, enabled: nextEnabled })
          });
          if (!res.ok) throw new Error('Failed to update router connection');
          showToast(nextEnabled ? "Connected '" + slug + "' to MCP Router" : "Disconnected '" + slug + "' from MCP Router");
        } catch (err) {
          if (target) target.routerEnabled = !nextEnabled;
          renderRouterView();
          showToast(err.message || 'Failed to update router connection', 'error');
        }
      }

      async function bulkSetRouterServers(connectAll) {
        const list = cachedServers || [];
        if (!list.length) return;
        const disabledSlugs = connectAll ? [] : list.map(s => s.slug.toLowerCase());
        list.forEach(s => { s.routerEnabled = connectAll; });
        renderRouterView();

        try {
          const res = await fetch('/api/router/servers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ disabledSlugs })
          });
          if (!res.ok) throw new Error('Failed to update router connections');
          showToast(connectAll ? 'Connected all servers to MCP Router' : 'Disconnected all servers from MCP Router');
        } catch (err) {
          await loadAll();
          showToast(err.message || 'Failed to update router connections', 'error');
        }
      }

      const routerListEl = document.getElementById('router-servers-list');
      if (routerListEl) {
        routerListEl.addEventListener('click', (e) => {
          const copyBtn = e.target.closest('[data-router-copy-url]');
          if (copyBtn) {
            copyText(copyBtn.getAttribute('data-router-copy-url'), 'Copied direct MCP URL', copyBtn);
            return;
          }
          const btn = e.target.closest('[data-router-toggle]');
          if (!btn) return;
          const slug = btn.getAttribute('data-router-toggle');
          const next = btn.getAttribute('data-router-next') === 'true';
          toggleRouterServer(slug, next);
        });

        routerListEl.addEventListener('mouseover', (e) => {
          const row = e.target.closest('[data-router-row-slug]');
          if (!row) return;
          const slug = row.getAttribute('data-router-row-slug');
          if (routerGraphState.hoveredSlug !== slug) setRouterHoveredSlug(slug);
        });

        routerListEl.addEventListener('mouseleave', () => {
          setRouterHoveredSlug(null);
        });
      }

      window.addEventListener('resize', () => {
        const routerTab = document.getElementById('tab-router');
        if (routerTab && !routerTab.classList.contains('hidden')) {
          layoutRouterNodes();
          drawRouterEdges();
          if (!routerGraphState.userMovedCamera) fitRouterView();
        }
      });

      if (window.location.hash) {
        switchTab(window.location.hash.slice(1), true);
      }
      window.addEventListener('hashchange', () => {
        if (window.location.hash) switchTab(window.location.hash.slice(1), true);
      });

      loadAll();
      setInterval(() => {
        if (!document.hidden) loadAll();
      }, 8000);
    </script>`
  );
}

export function renderAdminPage(opts: {
  userName: string;
  userEmail: string;
  publicUrl: string;
}): string {
  return layout(
    {
      title: "Owner Admin",
      description: "Slipport platform overview and live tunnel session monitoring.",
      robots: "noindex, nofollow",
    },
    `<div class="min-h-screen flex flex-col">
      <header class="bg-white border-b border-[#e6e4df]">
        <div class="max-w-5xl mx-auto px-6 sm:px-10 h-18 py-4 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3.5">
            <a href="/admin" class="flex items-center gap-3">
              ${BRAND_MARK}
              <span class="text-base font-semibold tracking-tight">Slipport</span>
            </a>
            <span class="text-[11px] font-semibold uppercase tracking-wider bg-[#141413] text-white px-2.5 py-1 rounded-full">Owner Admin</span>
          </div>
          <div class="flex items-center gap-4 text-sm">
            <a href="/dashboard" class="btn-secondary text-xs font-medium px-3.5 py-2 rounded-lg">Dashboard</a>
            <div class="hidden md:flex flex-col text-right">
              <span class="text-xs font-medium text-[#1c1b18]">${escapeHtml(opts.userName)}</span>
              <span class="text-[11px] text-[#78756e]">${escapeHtml(opts.userEmail)}</span>
            </div>
            <form method="POST" action="/auth/logout">
              <button class="text-xs text-[#62605b] hover:text-[#1c1b18] px-2 py-1.5">Sign out</button>
            </form>
          </div>
        </div>
      </header>

      <main class="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-10 sm:py-12 space-y-10">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 class="text-2xl font-semibold tracking-tight">Platform Overview</h1>
            <p class="text-sm text-[#62605b] mt-1">Monitor live WebSocket tunnels, registered users, and active OAuth 2.1 grants across ${escapeHtml(opts.publicUrl)}.</p>
          </div>
          <button onclick="loadAdmin()" class="btn-secondary text-xs font-medium px-4 py-2.5 rounded-xl shrink-0">Refresh Data</button>
        </div>

        <!-- 4 KPI Cards -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div class="card p-6">
            <div class="text-xs font-medium text-[#62605b]">Total Users</div>
            <div id="kpi-users" class="text-3xl font-semibold tracking-tight mt-2">—</div>
          </div>
          <div class="card p-6">
            <div class="text-xs font-medium text-[#62605b]">Live Connected Agents</div>
            <div id="kpi-agents" class="text-3xl font-semibold tracking-tight text-[#16a34a] mt-2">—</div>
          </div>
          <div class="card p-6">
            <div class="text-xs font-medium text-[#62605b]">Configured MCP Servers</div>
            <div id="kpi-servers" class="text-3xl font-semibold tracking-tight mt-2">—</div>
          </div>
          <div class="card p-6">
            <div class="text-xs font-medium text-[#62605b]">Active OAuth Grants</div>
            <div id="kpi-oauth" class="text-3xl font-semibold tracking-tight mt-2">—</div>
          </div>
        </div>

        <!-- Live WebSocket Tunnels -->
        <section class="space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold tracking-tight">Live WebSocket Tunnels</h2>
            <span id="uptime-pill" class="text-xs font-mono text-[#78756e]"></span>
          </div>
          <div class="card overflow-hidden">
            <div id="admin-sessions" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading live sessions...</div>
            </div>
          </div>
        </section>

        <!-- Registered Users -->
        <section class="space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 class="text-lg font-semibold tracking-tight">Registered Users</h2>
            <input id="user-search" oninput="renderUsers()" placeholder="Search by email or name..." class="w-full sm:w-72 bg-white border border-[#dcdad4] rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-[#141413]" />
          </div>
          <div class="card overflow-hidden">
            <div id="admin-users" class="divide-y divide-[#eceae5]">
              <div class="p-10 text-center text-sm text-[#78756e]">Loading users...</div>
            </div>
          </div>
        </section>
      </main>
    </div>

    <div id="toast" class="hidden fixed bottom-6 right-6 z-50 bg-[#141413] text-white text-xs font-medium px-4 py-3 rounded-xl shadow-lg"></div>

    <script>
      let allUsers = [];

      function esc(v) {
        return String(v == null ? '' : v)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function showToast(msg) {
        const el = document.getElementById('toast');
        el.textContent = msg;
        el.classList.remove('hidden');
        clearTimeout(window.__t);
        window.__t = setTimeout(() => el.classList.add('hidden'), 2400);
      }

      function fmtUptime(sec) {
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        return h + 'h ' + m + 'm uptime';
      }

      function renderUsers() {
        const q = (document.getElementById('user-search').value || '').toLowerCase();
        const filtered = allUsers.filter(u =>
          u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q)
        );
        const uEl = document.getElementById('admin-users');
        if (!filtered.length) {
          uEl.innerHTML = '<div class="p-10 text-center text-sm text-[#78756e]">No matching users found.</div>';
          return;
        }
        uEl.innerHTML = filtered.map(u => {
          const onlineBadge = u.online
            ? '<span class="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2.5 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-[#16a34a]"></span>Online</span>'
            : '<span class="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#62605b] bg-[#f4f2ee] px-2.5 py-0.5 rounded-full">Offline</span>';
          const adminBadge = u.isAdmin
            ? '<span class="text-[11px] font-semibold bg-[#141413] text-white px-2 py-0.5 rounded-full">Admin</span>'
            : '';
          const delBtn = u.isAdmin
            ? ''
            : '<button type="button" data-del-user="' + esc(u.id) + '" data-del-email="' + esc(u.email) + '" class="text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2] border border-[#fecaca] px-3 py-1.5 rounded-lg transition">Delete User</button>';

          return '<div class="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#fcfbf9]">'
            + '<div class="space-y-1.5">'
            + '<div class="flex flex-wrap items-center gap-2.5">'
            + '<span class="text-sm font-semibold text-[#1c1b18]">' + esc(u.name) + '</span>'
            + onlineBadge + adminBadge
            + '</div>'
            + '<div class="text-xs text-[#62605b]">' + esc(u.email) + ' · <span class="font-mono">' + Number(u.serversCount) + ' servers</span> · <span class="font-mono">' + Number(u.activeOAuthCount) + ' OAuth</span> · <span class="font-mono">' + Number(u.apiTokensCount) + ' tokens</span></div>'
            + '</div>'
            + '<div class="flex items-center gap-3 shrink-0">' + delBtn + '</div>'
            + '</div>';
        }).join('');
      }

      async function disconnectAgent(userId, email) {
        if (!confirm('Force disconnect CLI agent for ' + email + '?')) return;
        const res = await fetch('/api/admin/sessions/' + encodeURIComponent(userId) + '/disconnect', { method: 'POST' });
        if (res.ok) {
          showToast('Agent disconnected');
          loadAdmin();
        }
      }

      async function deleteUser(userId, email) {
        if (!confirm('Permanently delete user ' + email + ' and all their configs/tokens?')) return;
        const res = await fetch('/api/admin/users/' + encodeURIComponent(userId), { method: 'DELETE' });
        if (res.ok) {
          showToast('User deleted');
          loadAdmin();
        }
      }

      document.getElementById('admin-users').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-del-user]');
        if (btn) deleteUser(btn.getAttribute('data-del-user'), btn.getAttribute('data-del-email'));
      });

      document.getElementById('admin-sessions').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-disc-user]');
        if (btn) disconnectAgent(btn.getAttribute('data-disc-user'), btn.getAttribute('data-disc-email'));
      });

      async function loadAdmin() {
        const res = await fetch('/api/admin/overview');
        if (!res.ok) return;
        const data = await res.json();

        document.getElementById('kpi-users').textContent = data.stats.totalUsers;
        document.getElementById('kpi-agents').textContent = data.stats.onlineAgents;
        document.getElementById('kpi-servers').textContent = data.stats.totalServers;
        document.getElementById('kpi-oauth').textContent = data.stats.totalActiveOAuth;
        document.getElementById('uptime-pill').textContent = fmtUptime(data.stats.uptimeSeconds || 0);

        const sEl = document.getElementById('admin-sessions');
        if (!data.sessions.length) {
          sEl.innerHTML = '<div class="p-10 text-center text-sm text-[#78756e]">No local CLI agents connected right now.</div>';
        } else {
          sEl.innerHTML = data.sessions.map(s => {
            const tags = s.servers.map(srv =>
              srv.status === 'error'
                ? '<span class="text-xs font-mono text-[#b91c1c] bg-[#fef2f2] border border-[#fecaca] px-2.5 py-1 rounded-lg">' + esc(srv.slug) + ' (error)</span>'
                : '<span class="text-xs font-mono text-[#15803d] bg-[#f0fdf4] border border-[#bbf7d0] px-2.5 py-1 rounded-lg">/' + esc(srv.slug) + '/mcp</span>'
            ).join(' ');
            return '<div class="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">'
              + '<div class="space-y-2">'
              + '<div class="flex flex-wrap items-center gap-2.5">'
              + '<span class="w-2.5 h-2.5 rounded-full bg-[#16a34a]"></span>'
              + '<span class="text-sm font-semibold">' + esc(s.userEmail) + '</span>'
              + '<span class="text-xs text-[#62605b]">(' + esc(s.deviceName) + ')</span>'
              + '</div>'
              + '<div class="flex flex-wrap gap-2">' + (tags || '<span class="text-xs text-[#8a8780]">No active servers</span>') + '</div>'
              + '</div>'
              + '<button type="button" data-disc-user="' + esc(s.userId) + '" data-disc-email="' + esc(s.userEmail) + '" class="text-xs font-medium text-[#dc2626] hover:bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2 rounded-lg shrink-0 transition">Disconnect Agent</button>'
              + '</div>';
          }).join('');
        }

        allUsers = data.users || [];
        renderUsers();
      }

      loadAdmin();
      setInterval(() => {
        if (!document.hidden) loadAdmin();
      }, 10000);
    </script>`
  );
}

export function renderDocsPage(opts: {
  publicUrl: string;
  isLoggedIn: boolean;
}): string {
  const cleanPublicUrl = opts.publicUrl.replace(/\/+$/, "");
  const pub = escapeHtml(cleanPublicUrl);
  const docsDescription =
    "Slipport docs: 60-second quickstart, CLI reference, OAuth 2.1 & Bearer setup for Claude, Gemini & Cursor, security architecture, and troubleshooting.";
  const codeBlock = (code: string, id: string) =>
    `<div class="bg-[#181816] text-[#e7e5e0] rounded-xl p-4 sm:p-5 font-mono text-xs sm:text-sm flex items-start justify-between gap-4 overflow-x-auto">
      <pre id="${id}" class="whitespace-pre leading-relaxed">${escapeHtml(code)}</pre>
      <button type="button" onclick="copyDocCode('${id}', this)" class="bg-[#2c2b28] hover:bg-[#3d3c38] text-white text-xs px-3 py-1.5 rounded-lg shrink-0 transition">Copy</button>
    </div>`;

  return layout(
    {
      title: "Documentation — Slipport MCP Server Tunnel & CLI Reference",
      exactTitle: true,
      description: docsDescription,
      keywords:
        "Slipport documentation, npx slipport up, MCP tunnel CLI, OAuth 2.1 MCP setup, Claude MCP connector guide, Gemini MCP guide, Cursor MCP Bearer token",
      canonicalUrl: `${cleanPublicUrl}/docs`,
      ogType: "article",
      ogImage: `${cleanPublicUrl}/og-image.png`,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "TechArticle",
            headline: "Slipport Documentation — Local-to-Remote MCP Server Tunnel",
            description: docsDescription,
            url: `${cleanPublicUrl}/docs`,
            image: `${cleanPublicUrl}/og-image.png`,
            author: { "@type": "Organization", name: "Slipport", url: `${cleanPublicUrl}/` },
            publisher: {
              "@type": "Organization",
              name: "Slipport",
              logo: { "@type": "ImageObject", url: `${cleanPublicUrl}/apple-touch-icon.png` },
            },
            inLanguage: "en-US",
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${cleanPublicUrl}/` },
              { "@type": "ListItem", position: 2, name: "Documentation", item: `${cleanPublicUrl}/docs` },
            ],
          },
        ],
      },
    },
    `<a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-xl focus:bg-[#1c1b18] focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white">Skip to documentation</a>
    <div class="min-h-screen flex flex-col">
      <!-- Sticky Top Navigation -->
      <header class="sticky top-0 z-30 bg-[#f8f7f4]/90 backdrop-blur border-b border-[#e6e4df]">
        <div class="max-w-5xl mx-auto px-6 sm:px-10 h-20 flex items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            <a href="/" class="flex items-center gap-3">
              ${BRAND_MARK}
              <span class="text-lg font-semibold tracking-tight text-[#1c1b18]">Slipport</span>
            </a>
            <span class="text-xs font-medium text-[#2563eb] bg-[#eff4ff] border border-[#d6e4ff] px-2.5 py-0.5 rounded-full">Docs</span>
          </div>
          <nav aria-label="Documentation sections" class="hidden md:flex items-center gap-7 text-sm text-[#62605b]">
            <a href="#quickstart" class="hover:text-[#1c1b18] transition">Quickstart</a>
            <a href="#cli" class="hover:text-[#1c1b18] transition">CLI</a>
            <a href="#clients" class="hover:text-[#1c1b18] transition">AI Clients</a>
            <a href="#troubleshooting" class="hover:text-[#1c1b18] transition">Troubleshooting</a>
          </nav>
          <div class="flex items-center gap-3">
            <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" aria-label="Slipport on GitHub" title="GitHub Repository" class="inline-flex items-center justify-center text-[#62605b] hover:text-[#1c1b18] p-2 rounded-lg transition">${GITHUB_ICON}</a>
            ${
              opts.isLoggedIn
                ? `<a href="/dashboard" class="btn-primary text-sm font-medium px-5 py-2.5 rounded-xl">Open Console →</a>`
                : `<a href="/login" class="text-sm font-medium text-[#62605b] hover:text-[#1c1b18] px-3 py-2">Sign in</a>
                   <a href="/register" class="btn-primary text-sm font-medium px-5 py-2.5 rounded-xl">Start free</a>`
            }
          </div>
        </div>
      </header>

      <main id="main-content" class="flex-1 max-w-5xl w-full mx-auto px-6 sm:px-10 py-12 sm:py-16">
        <div class="grid lg:grid-cols-[210px_1fr] gap-10 lg:gap-12 items-start">
          <!-- Sticky Sidebar TOC -->
          <aside class="hidden lg:block sticky top-28 space-y-6">
            <div>
              <div class="text-[11px] font-semibold uppercase tracking-widest text-[#8a8780] mb-3">On this page</div>
              <nav class="flex flex-col space-y-2.5 text-sm text-[#62605b]">
                <a href="#overview" class="hover:text-[#1c1b18] transition">Overview</a>
                <a href="#quickstart" class="hover:text-[#1c1b18] transition">Quickstart (60s)</a>
                <a href="#cli" class="hover:text-[#1c1b18] transition">CLI Reference</a>
                <a href="#clients" class="hover:text-[#1c1b18] transition">Connecting AI Clients</a>
                <a href="#security" class="hover:text-[#1c1b18] transition">Security &amp; Limits</a>
                <a href="#troubleshooting" class="hover:text-[#1c1b18] transition">Troubleshooting</a>
              </nav>
            </div>
            <div class="card p-4 bg-[#f8f7f4] space-y-2">
              <div class="text-xs font-semibold text-[#1c1b18]">Need a tunnel URL?</div>
              <p class="text-xs text-[#62605b] leading-relaxed">Sign in to manage local MCP servers live from your browser.</p>
              <a href="${opts.isLoggedIn ? "/dashboard" : "/register"}" class="inline-block text-xs font-medium text-[#2563eb] hover:underline">
                ${opts.isLoggedIn ? "Go to Console →" : "Create free account →"}
              </a>
            </div>
          </aside>

          <!-- Documentation Content -->
          <div class="space-y-14 min-w-0">
            <!-- Overview -->
            <section id="overview" class="scroll-mt-28 space-y-4">
              <div class="inline-flex items-center gap-2 text-xs font-medium text-[#2563eb] bg-[#eff4ff] border border-[#d6e4ff] px-3 py-1 rounded-full">
                Documentation · v0.1.1
              </div>
              <h1 class="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1c1b18]">Slipport Documentation</h1>
              <p class="text-base text-[#62605b] leading-relaxed">
                Slipport is a local-to-remote <strong>Model Context Protocol (MCP)</strong> tunnel. It bridges local <code class="text-xs bg-[#eceae4] px-1.5 py-0.5 rounded">stdio</code> and local <code class="text-xs bg-[#eceae4] px-1.5 py-0.5 rounded">HTTP / SSE</code> MCP servers (such as Blender, PostgreSQL, Filesystem, GitHub, or local HTTP endpoints) to remote AI clients over an outbound TLS WebSocket—with built-in <strong>OAuth 2.1 + PKCE S256</strong>, <strong>Dynamic Client Registration (DCR)</strong>, and zero inbound port forwarding.
              </p>
              <div class="grid sm:grid-cols-3 gap-4 pt-2">
                <div class="card p-5 space-y-1.5">
                  <div class="text-xs font-semibold text-[#1c1b18]">Zero Inbound Ports</div>
                  <p class="text-xs text-[#62605b] leading-relaxed">Your laptop dials out over <code class="bg-[#f4f2ee] px-1 rounded">wss://</code> on port 443. Works behind NAT and firewalls.</p>
                </div>
                <div class="card p-5 space-y-1.5">
                  <div class="text-xs font-semibold text-[#1c1b18]">OAuth 2.1 + DCR</div>
                  <p class="text-xs text-[#62605b] leading-relaxed">Implements RFC 9728, RFC 8414, and RFC 7591 for Claude, Gemini &amp; ChatGPT.</p>
                </div>
                <div class="card p-5 space-y-1.5">
                  <div class="text-xs font-semibold text-[#1c1b18]">Live Console Sync</div>
                  <p class="text-xs text-[#62605b] leading-relaxed">Add, edit, or pause stdio and HTTP MCP servers in the web console and sync instantly to your CLI.</p>
                </div>
              </div>
            </section>

            <!-- Quickstart -->
            <section id="quickstart" class="scroll-mt-28 space-y-5">
              <div>
                <h2 class="text-2xl font-semibold tracking-tight">Quickstart (60 Seconds)</h2>
                <p class="text-sm text-[#62605b] mt-1">Requires <strong>Node.js 18+</strong> on your local machine.</p>
              </div>

              <div class="card p-6 sm:p-7 space-y-5">
                <div class="space-y-2">
                  <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">1. Authenticate your machine</div>
                  <p class="text-sm text-[#62605b]">Run the Device Flow login once. Your agent key is saved to <code class="text-xs bg-[#f4f2ee] px-1.5 py-0.5 rounded">~/.slipport/credentials.json</code>.</p>
                  ${codeBlock("npx slipport login", "doc-login")}
                </div>

                <div class="space-y-2">
                  <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">2. Start the tunnel agent</div>
                  <p class="text-sm text-[#62605b]">Launch the persistent outbound WebSocket agent. In Dashboard-Managed mode, no local JSON file is needed:</p>
                  ${codeBlock(`npx slipport up`, "doc-up")}
                </div>

                <div class="space-y-2">
                  <div class="text-xs font-semibold uppercase tracking-wider text-[#2563eb]">3. Add a server &amp; copy its URL</div>
                  <p class="text-sm text-[#62605b] leading-relaxed">
                    Open <strong>Console → Servers → + Add MCP Server</strong>, pick <strong>Local Process (stdio)</strong> or <strong>Local HTTP / SSE</strong> (e.g. <code class="text-xs bg-[#f4f2ee] px-1 py-0.5 rounded">http://localhost:8000/mcp</code>), and click <strong>Save &amp; Sync</strong>. Copy your endpoint (<code class="text-xs bg-[#f4f2ee] px-1.5 py-0.5 rounded">${pub}/&lt;slug&gt;/mcp</code>) into your AI client.
                  </p>
                </div>
              </div>
            </section>

            <!-- CLI Reference -->
            <section id="cli" class="scroll-mt-28 space-y-5">
              <div>
                <h2 class="text-2xl font-semibold tracking-tight">CLI Reference</h2>
                <p class="text-sm text-[#62605b] mt-1">All commands supported by the <code class="text-xs bg-[#eceae4] px-1.5 py-0.5 rounded">slipport</code> CLI. Multiple CLI agents can run concurrently across terminals or machines.</p>
              </div>

              <div class="card overflow-hidden">
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-sm">
                    <thead class="bg-[#f8f7f4] border-b border-[#e6e4df] text-xs uppercase tracking-wider text-[#62605b]">
                      <tr>
                        <th class="px-5 py-3.5 font-semibold">Command</th>
                        <th class="px-5 py-3.5 font-semibold">Description</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#e6e4df] text-xs sm:text-sm">
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport login [--url &lt;url&gt;]</td>
                        <td class="px-5 py-4 text-[#62605b]">Starts browser Device Flow authentication and saves credentials locally. Defaults to <code class="bg-[#f4f2ee] px-1 rounded">SLIPPORT_URL</code> or production gateway.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport up</td>
                        <td class="px-5 py-4 text-[#62605b]">Connects to the gateway in <strong>Dashboard-Managed mode</strong> and auto-syncs servers configured in the web console.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport up &lt;slug&gt; --http &lt;url&gt; [--header "Key: Value"]</td>
                        <td class="px-5 py-4 text-[#62605b]">Exposes a local HTTP Streamable or legacy SSE MCP server immediately without editing <code class="bg-[#f4f2ee] px-1 rounded">slipport.json</code>.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport up &lt;slug&gt; -- &lt;cmd&gt; [args...]</td>
                        <td class="px-5 py-4 text-[#62605b]">Exposes a single local stdio command immediately without adding it to <code class="bg-[#f4f2ee] px-1 rounded">slipport.json</code>.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport up --local-only [--config path]</td>
                        <td class="px-5 py-4 text-[#62605b]">Runs only servers defined in <code class="bg-[#f4f2ee] px-1 rounded">slipport.json</code> and ignores remote dashboard sync.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#1c1b18] whitespace-nowrap">npx slipport init [--config slipport.json]</td>
                        <td class="px-5 py-4 text-[#62605b]">Generates an optional <code class="bg-[#f4f2ee] px-1 rounded">slipport.json</code> template in the current directory.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="card p-6 sm:p-7 space-y-3">
                <div class="text-sm font-semibold">Optional <code class="font-mono text-xs bg-[#f4f2ee] px-1.5 py-0.5 rounded">slipport.json</code> format</div>
                <p class="text-xs text-[#62605b]">Useful if you prefer version-controlled local configs or run with <code class="bg-[#f4f2ee] px-1 rounded">--local-only</code>:</p>
                ${codeBlock(`{
  "servers": {
    "filesystem": {
      "name": "Local Filesystem",
      "transport": "stdio",
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    },
    "local-api": {
      "name": "Local HTTP MCP",
      "transport": "http",
      "url": "http://localhost:8000/mcp",
      "headers": {
        "Authorization": "Bearer local-secret"
      }
    }
  }
}`, "doc-json")}
              </div>
            </section>

            <!-- Connecting AI Clients -->
            <section id="clients" class="scroll-mt-28 space-y-5">
              <div>
                <h2 class="text-2xl font-semibold tracking-tight">Connecting AI Clients</h2>
                <p class="text-sm text-[#62605b] mt-1">Slipport exposes Streamable HTTP MCP endpoints at <code class="text-xs bg-[#eceae4] px-1.5 py-0.5 rounded">${pub}/&lt;slug&gt;/mcp</code> and supports two authentication modes.</p>
              </div>

              <div class="grid md:grid-cols-2 gap-6">
                <div class="card p-6 sm:p-7 space-y-3">
                  <div class="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#2563eb] bg-[#eff4ff] px-2.5 py-1 rounded-full">OAuth 2.1 + DCR</div>
                  <h3 class="text-lg font-semibold">Claude, Gemini &amp; ChatGPT</h3>
                  <p class="text-xs sm:text-sm text-[#62605b] leading-relaxed">
                    Clients that support MCP OAuth discovery automatically fetch <code class="bg-[#f4f2ee] px-1 rounded">/.well-known/oauth-protected-resource</code>, register via <code class="bg-[#f4f2ee] px-1 rounded">/oauth/register</code>, and open Slipport’s PKCE S256 consent screen.
                  </p>
                  <ul class="text-xs text-[#62605b] space-y-1.5 pt-1">
                    <li>• <strong>Claude:</strong> Settings → Connectors → Add custom connector → paste URL.</li>
                    <li>• <strong>Gemini:</strong> Connected MCP server → paste URL → Allow Access.</li>
                  </ul>
                </div>

                <div class="card p-6 sm:p-7 space-y-3">
                  <div class="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#474540] bg-[#f4f2ee] px-2.5 py-1 rounded-full">Static Bearer Token</div>
                  <h3 class="text-lg font-semibold">Cursor, n8n &amp; Custom Scripts</h3>
                  <p class="text-xs sm:text-sm text-[#62605b] leading-relaxed">
                    For tools that expect a static API key instead of OAuth 2.1, create a token in <strong>Console → Access Tokens</strong> (optionally scoped to a single server slug).
                  </p>
                  ${codeBlock(`{
  "mcpServers": {
    "blender": {
      "url": "${opts.publicUrl}/blender/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_TOKEN"
      }
    }
  }
}`, "doc-cursor")}
                </div>
              </div>
            </section>

            <!-- Security & Limits -->
            <section id="security" class="scroll-mt-28 space-y-5">
              <div>
                <h2 class="text-2xl font-semibold tracking-tight">Security &amp; Default Limits</h2>
                <p class="text-sm text-[#62605b] mt-1">How Slipport protects your local tools and gateway.</p>
              </div>
              <div class="card p-6 sm:p-7">
                <ul class="space-y-3 text-sm text-[#62605b] leading-relaxed">
                  <li><strong class="text-[#1c1b18]">In-Memory Relay:</strong> MCP JSON-RPC payloads are forwarded directly over the active WebSocket session and are not persisted as request logs in the database.</li>
                  <li><strong class="text-[#1c1b18]">Hashed Credentials:</strong> Agent keys, static API tokens, OAuth authorization codes, and OAuth access tokens are stored as SHA-256 hashes.</li>
                  <li><strong class="text-[#1c1b18]">PKCE S256 Enforced:</strong> OAuth 2.1 authorization requests without <code class="text-xs bg-[#f4f2ee] px-1 rounded">code_challenge_method=S256</code> are rejected.</li>
                  <li><strong class="text-[#1c1b18]">Default Quotas:</strong> Up to <code class="text-xs bg-[#f4f2ee] px-1 rounded">5</code> tunnels per user (<code class="text-xs bg-[#f4f2ee] px-1 rounded">MAX_TUNNELS_PER_USER</code>), <code class="text-xs bg-[#f4f2ee] px-1 rounded">120</code> requests/min per user (<code class="text-xs bg-[#f4f2ee] px-1 rounded">RATE_LIMIT_RPM</code>), and <code class="text-xs bg-[#f4f2ee] px-1 rounded">4 MB</code> max request body (<code class="text-xs bg-[#f4f2ee] px-1 rounded">MAX_BODY_BYTES</code>).</li>
                </ul>
              </div>
            </section>

            <!-- Troubleshooting -->
            <section id="troubleshooting" class="scroll-mt-28 space-y-5">
              <div>
                <h2 class="text-2xl font-semibold tracking-tight">Troubleshooting</h2>
                <p class="text-sm text-[#62605b] mt-1">Common HTTP/JSON-RPC errors and how to resolve them.</p>
              </div>
              <div class="card overflow-hidden">
                <div class="overflow-x-auto">
                  <table class="w-full text-left text-sm">
                    <thead class="bg-[#f8f7f4] border-b border-[#e6e4df] text-xs uppercase tracking-wider text-[#62605b]">
                      <tr>
                        <th class="px-5 py-3.5 font-semibold">Status</th>
                        <th class="px-5 py-3.5 font-semibold">Cause &amp; Fix</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[#e6e4df] text-xs sm:text-sm">
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#dc2626] whitespace-nowrap">401 Unauthorized</td>
                        <td class="px-5 py-4 text-[#62605b]">Missing or invalid Bearer/OAuth token. Re-authorize the connector or generate a fresh token in <strong>Access Tokens</strong>.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#d97706] whitespace-nowrap">404 Not Found</td>
                        <td class="px-5 py-4 text-[#62605b]">The server slug is paused, disabled, or not running on the connected CLI agent. Enable it in <strong>Servers</strong> and ensure <code class="bg-[#f4f2ee] px-1 rounded">npx slipport up</code> is running.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#d97706] whitespace-nowrap">503 Service Unavailable</td>
                        <td class="px-5 py-4 text-[#62605b]">Local Slipport CLI agent is offline. Run <code class="bg-[#f4f2ee] px-1 rounded">npx slipport up</code> on your computer.</td>
                      </tr>
                      <tr>
                        <td class="px-5 py-4 font-mono text-[#d97706] whitespace-nowrap">504 Gateway Timeout</td>
                        <td class="px-5 py-4 text-[#62605b]">The local MCP process did not respond within 45–60 seconds. Check your terminal for <code class="bg-[#f4f2ee] px-1 rounded">[slug:stderr]</code> output (e.g., missing <code class="bg-[#f4f2ee] px-1 rounded">uvx</code> or invalid env vars).</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer class="border-t border-[#e6e4df] bg-white mt-16">
        <div class="max-w-5xl mx-auto px-6 sm:px-10 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#78756e]">
          <div class="flex items-center gap-2.5">
            ${BRAND_MARK}
            <span>Slipport · Local-to-Remote MCP Tunnel</span>
          </div>
          <div class="flex items-center gap-6">
            <a href="/" class="hover:text-[#1c1b18]">Home</a>
            <a href="/docs" class="hover:text-[#1c1b18] font-medium text-[#1c1b18]">Docs</a>
            <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer" class="hover:text-[#1c1b18]">GitHub</a>
            <a href="/dashboard" class="hover:text-[#1c1b18]">Console</a>
          </div>
        </div>
      </footer>
    </div>
    <script>
      async function copyDocCode(id, btn) {
        const el = document.getElementById(id);
        if (!el) return;
        const text = el.textContent || '';
        const prev = btn.textContent;
        const done = () => {
          btn.textContent = 'Copied ✓';
          setTimeout(() => { btn.textContent = prev; }, 1600);
        };
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            done();
            return;
          }
        } catch {
          // fallback below
        }
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } finally { document.body.removeChild(ta); }
      }
    </script>`
  );
}
