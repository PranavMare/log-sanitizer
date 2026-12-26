# LogSanitizer

**100% Client-Side Log, JSON & Secret Redaction Workbench**

LogSanitizer is a standalone, zero-friction developer web application for scrubbing PII, authentication secrets, and internal infrastructure metadata from application logs, stack traces, `.env` configs, XML/CSV exports, and nested JSON payloads **strictly inside your browser**—before sharing them with AI assistants (ChatGPT, Claude), Slack channels, Jira tickets, GitHub issues, or third-party support.

> **Verifiable Zero-Network Privacy:** Production builds enforce `Content-Security-Policy: connect-src 'none'`, self-host all fonts (`next/font`), and register an offline Service Worker so you can disable Wi-Fi and verify **0 outbound requests** in Chrome DevTools.

---

## Table of Contents

- [Why LogSanitizer?](#why-logsanitizer)
- [Key Features](#key-features)
- [Detection Engine Reference](#detection-engine-reference)
  - [Personal Info (PII)](#1-personal-info-pii)
  - [Secrets & Auth](#2-secrets--auth)
  - [Network & Infra](#3-network--infra)
  - [Custom Rules](#4-custom-rules)
  - [Priority & Overlap Resolution](#priority--overlap-resolution)
- [Redaction Modes](#redaction-modes)
- [JSON-Aware Mode](#json-aware-mode)
- [Reversible Local Mapping & Restore](#reversible-local-mapping--restore)
- [Security, Privacy & Offline PWA](#security-privacy--offline-pwa)
- [Performance & Web Worker Architecture](#performance--web-worker-architecture)
- [UI & Keyboard Shortcuts](#ui--keyboard-shortcuts)
- [Getting Started](#getting-started)
- [Deploy on Vercel](#deploy-on-vercel)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Author](#author)

---

## Why LogSanitizer?

| Pain Point | How LogSanitizer Solves It |
| --- | --- |
| **Backend risk in online tools** | Runs 100% in browser memory with production CSP `connect-src 'none'`. No server API, no telemetry, no log persistence. |
| **Broken JSON & log syntax** | Tokenizes valid JSON strings independently, re-escaping quotes, newlines, and PEM blocks so `JSON.parse()` always succeeds after redaction. |
| **Lost debugging traceability** | Maps identical values to deterministic indexed tokens (`alice@corp.io` → `[EMAIL_1]`, `bob@corp.io` → `[EMAIL_2]`) across hundreds of log lines. |
| **Noisy false positives** | Validates credit cards with **Luhn + IIN/BIN**, filters out version numbers (`1.0.2.4`, `v3.2.4`), ignores `@2x` asset names, and checks secret entropy. |
| **Irreversible redaction** | Generates an in-memory (exportable) mapping table so you can paste an AI's response into the **Restore** tab to swap placeholders back locally. |

---

## Key Features

- **Zero-Friction Workbench:** Opens directly into a dark-first (`#09090B`) split-pane editor with a clean Light Mode toggle, `150ms` debounced live scrubbing, and synchronized scrolling.
- **Drag-and-Drop & File Support:** Accepts `.log`, `.txt`, `.json`, `.csv`, `.env`, and `.xml` files up to **10 MB**, exporting `<filename>-sanitized.<ext>`.
- **3 One-Click Sample Presets:**
  - **Spring Boot Trace** (`spring-boot-error.log`) — JDBC PostgreSQL URI, JWT, emails, IPv4s, plus software version numbers (`v3.2.4`, `1.0.2.4`).
  - **JSON API Payload** (`checkout-webhook.json`) — Nested JSON with SSN, US/India phones, Luhn card, non-Luhn order ID, `x-api-key`, and Bearer token.
  - **ELK Server Log** (`edge-gateway-elk.log`) — IPv4/IPv6, MAC address, AWS keys, session IDs, and basic-auth webhook URL.
- **17 Built-in Rules + Unlimited Custom Rules:** Grouped into toggleable categories with individual rule switches, live draft match previews, and per-rule hit counters.
- **Line Wrapping & Highlighting Controls:** Soft word-wrap enabled by default (`Wrap` toggle) with pixel-aligned line numbers, click-to-copy highlighted entity badges, and `Highlighted` / `Raw` output views.
- **Automated ReDoS Protection:** Static backtracking analyzer + `2000ms` timeout-guarded Web Worker execution with graceful main-thread fallback.

---

## Detection Engine Reference

All detection logic lives in [`src/lib/sanitizer/`](src/lib/sanitizer/) with zero React dependencies.

### 1. Personal Info (PII)

| Rule ID | Name | Placeholder | Priority | Validation / Anti-False-Positive Logic |
| --- | --- | --- | --- | --- |
| `credit_card` | Credit Cards | `[CARD_N]` | `220` | IIN/BIN prefix + length rules for Visa, Mastercard, Amex, Discover, separator consistency, identical-digit rejection, and **Luhn checksum** (prevents flagging 16-digit order/transaction IDs). |
| `ssn` | Social Security Numbers | `[SSN_N]` | `210` | Enforces SSA allocation bounds (rejects area `000`, `666`, `900–999`, group `00`, serial `0000`). |
| `email` | Email Addresses | `[EMAIL_N]` | `200` | RFC-bounded local/domain length checks and filters Retina image asset names (e.g., `hero@2x.png`). |
| `phone` | Phone Numbers | `[PHONE_N]` | `190` | Matches US, India, and E.164 international formats; rejects UUID chunks, `YYYY-MM-DD` timestamps, and unformatted 10-digit order IDs unless preceded by phone context (`phone=`, `mobile:`, `tel`, etc.). |

### 2. Secrets & Auth

| Rule ID | Name | Placeholder | Priority | Validation / Anti-False-Positive Logic |
| --- | --- | --- | --- | --- |
| `private_key` | Private Key Blocks | `[PRIVATE_KEY_N]` | `360` | Multi-line PEM RSA, EC, OpenSSH, and PKCS8 private key blocks (`-----BEGIN ... PRIVATE KEY-----`). |
| `db_uri` | Database Connection URIs | `[DB_URI_N]` | `350` | `postgres://`, `postgresql://`, `mysql://`, `mariadb://`, `mongodb://`, `mongodb+srv://`, `redis://`, `rediss://`, `amqp://`, `mssql://`, `cockroachdb://`, and `jdbc:` URIs. |
| `jwt` | JSON Web Tokens (JWT) | `[JWT_N]` | `330` | Three-segment `eyJ...` tokens (`>= 24` chars) verified by Base64URL-decoding the header to confirm JSON (`{...}`). |
| `aws_key` | AWS Access Keys | `[AWS_KEY_N]` | `325` | `AKIA`, `ASIA`, `ABIA`, and `ACCA` 20-character IAM/STS access key IDs. |
| `github_token` | GitHub Tokens | `[GITHUB_TOKEN_N]` | `325` | `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, and `github_pat_` tokens. |
| `stripe_key` | Stripe API Keys | `[STRIPE_KEY_N]` | `325` | `sk_live_`, `sk_test_`, `rk_live_`, `rk_test_`, `whsec_`, and `pk_live_` keys. |
| `slack_token` | Slack Tokens & Webhooks | `[SLACK_TOKEN_N]` | `325` | `xoxb-`, `xoxp-`, `xoxa-`, `xoxr-`, `xoxs-` tokens and `https://hooks.slack.com/services/...` URLs. |
| `bearer` | Bearer Tokens | `[BEARER_N]` | `315` | `Authorization: Bearer <token>` values (`>= 16` chars) screened via entropy/placeholder checks. |
| `secret_kv` | Key-Value Secrets | `[SECRET_N]` | `290` | Assignments like `password=`, `api_key:`, `secret=`, `client_secret=`, `session_id=`, `x-api-key:`, `token=` (plus JSON property-key matching). Ignores booleans, placeholders (`true`, `null`, `expired`, `changeme`), already-redacted `[TOKENS]`, and low-entropy strings. |

### 3. Network & Infra

| Rule ID | Name | Placeholder | Priority | Validation / Anti-False-Positive Logic |
| --- | --- | --- | --- | --- |
| `auth_url` | URLs with Embedded Auth | `[AUTH_URL_N]` | `260` | `http://`, `https://`, `ftp://`, `ftps://`, `ws://`, `wss://` URLs containing `user:password@` credentials. |
| `ipv6` | IPv6 Addresses | `[IPV6_N]` | `105` | Full, compressed (`::`), zone-indexed (`%eth0`), and IPv4-mapped IPv6 addresses while rejecting MAC addresses and timestamps. |
| `ipv4` | IPv4 Addresses | `[IP_N]` | `100` | Dotted quads with octet bounds (`0–255`), rejecting leading zeros, `0.x.x.x`, `v`-prefixed versions (`v3.2.4`), and small version-like quads (`1.0.2.4`) lacking IP/port/CIDR context. |
| `mac` | MAC Addresses | `[MAC_N]` | `95` | Colon- and hyphen-delimited 48-bit hardware MAC addresses. |

### 4. Custom Rules

- **Keyword & RegEx Modes:** Define plain-text keywords (company names, internal domains, codenames) or custom RegEx patterns with custom `[LABEL_N]` tags and optional case sensitivity (`Match case`).
- **JS `/pattern/flags` Literal Support:** Automatically parses regex literals like `/proj-\d+/gi` while preserving URL path regexes like `/api/v1/users`, and provides a one-click `Strip slashes` helper for patterns wrapped in `/.../` without flags.
- **Live Draft Preview & Hit Counters:** Shows how many matches a draft pattern hits before clicking `+ Add`, flags patterns already covered inside longer built-in matches, and displays live per-rule `N hits` pills on saved cards.
- **ReDoS Safety Analyzer (`validateCustomRegex`):** Blocks syntax errors, empty-string matches (`.*`, `a*`), deep group nesting (`> 10`), nested unbounded quantifiers (`(a+)+`, `(a+){3}`), and quantified wildcard alternations (`(.|\s)+`), while allowing safe bounded repetitions (`(\d{1,3}\.){3}\d{1,3}`).
- **Local Persistence:** Custom rules are persisted in `localStorage` under `logsanitizer_custom_rules_v1` with a one-click **Clear storage** action. Pasted logs are **never** stored.

### Priority & Overlap Resolution

`resolveOverlaps()` in [`src/lib/sanitizer/engine.ts`](src/lib/sanitizer/engine.ts) uses binary-search interval insertion (`O(k log k)`) with deterministic conflict resolution:

1. **Custom Rule Containment Guard:** If a custom rule matches a shorter substring strictly inside a built-in match (e.g., keyword `acme` inside `alice@acme.io` or `prod` inside `postgres://.../prod`), the enclosing built-in match is kept so surrounding credentials/PII do not leak.
2. **Custom Rule Override (`priority: 400`):** When a custom rule matches an **equal-length or larger** span (e.g., `alice.chen@acme-corp.io`, `sess_[a-f0-9]+`, `Bearer tok_...`, or `(\d{1,3}\.){3}\d{1,3}`), the custom rule wins over built-ins.
3. **Built-in Precedence:** `Secrets & URIs (290–360)` > `Auth URLs (260)` > `PII (190–220)` > `Network (95–105)`, breaking ties by longest match, earliest start offset, and rule ID.

---

## Redaction Modes

| Mode | Behavior | Example (`alice@corp.com`, `192.168.12.34`, `4532-0151-1283-0366`) |
| --- | --- | --- |
| **Deterministic** *(Default)* | Maps identical values to consistent indexed placeholders across the entire payload and populates the reversible mapping table. | `[EMAIL_1]`, `[IP_1]`, `[CARD_1]` |
| **Static** | Replaces all matches of a category/type with uniform tags. | `[EMAIL]`, `[IP]`, `[CARD]` |
| **Partial** | Masks the sensitive core while preserving format context (first char + domain, first two octets, last 4 card/SSN/phone digits, PEM headers, URI host/path). | `a***@corp.com`, `192.168.***.***`, `****-****-****-0366` |

---

## JSON-Aware Mode

When `tryParseJsonObjectOrArray()` detects valid JSON (`{...}` or `[...]`):
- **Token-Level Scanning:** Scans JSON string value tokens (preserving object keys and numbers) and runs secret-key detection on sensitive JSON property names (`password`, `apiKey`, `client_secret`, `session_id`, `x-api-key`, etc.).
- **Safe Escaping:** Re-serializes redacted segments via `JSON.stringify` escaping so embedded quotes, newlines, and PEM blocks remain valid JSON (`JSON.parse(output)` verified after every run).
- **Formatting Controls:** Switch live between **Orig** (`preserve` original whitespace), **Pretty** (`2`-space indent), and **Minify** (compact single-line JSON).

---

## Reversible Local Mapping & Restore

1. Sanitize your log or JSON in **Deterministic** mode.
2. Click **Mapping** in the top toolbar to inspect, search, or export the local mapping table as `logsanitizer-mapping.json` (or import a mapping JSON from an earlier session).
3. Send the sanitized payload to an LLM or support channel.
4. Switch to the **Restore** tab, paste the AI's reply containing `[EMAIL_1]`, `[DB_URI_1]`, etc., and `restoreText()` swaps placeholders back to original values locally in a **single pass** (preventing cascading collisions if original values contain placeholder-like text).

---

## Security, Privacy & Offline PWA

- **Strict Production CSP** ([`next.config.ts`](next.config.ts)):
  ```text
  Content-Security-Policy:
    default-src 'self';
    script-src 'self' 'unsafe-inline';
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: blob:;
    font-src 'self';
    worker-src 'self' blob:;
    manifest-src 'self';
    connect-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
  ```
- **Self-Hosted Fonts:** `Inter` and `JetBrains Mono` are bundled locally at build time via `next/font/google` in [`src/app/layout.tsx`](src/app/layout.tsx)—zero calls to `fonts.googleapis.com` at runtime.
- **Offline Service Worker:** [`public/sw.js`](public/sw.js) and [`ServiceWorkerRegistrar.tsx`](src/components/ServiceWorkerRegistrar.tsx) cache the app shell (`/`, `/privacy`, `/manifest.webmanifest`, `/icon.svg`) and `/_next/static/*` assets for full offline operation.
- **Memory Hygiene:** Input logs, uploaded files, and active mapping tables exist strictly in React memory (never written to `localStorage`, `sessionStorage`, cookies, or URL query params). Clicking **Clear** (`Cmd/Ctrl + K`) wipes all in-memory state.
- **Self-Audit Route (`/privacy`):** Explains the CSP, memory hygiene, and 30-second Chrome DevTools Network/Offline verification steps.

---

## Performance & Web Worker Architecture

```text
Input (< 200 KB, no active RegEx) ──▶ 150ms debounce ──▶ Main-thread sanitizeText() (< 50ms)
Input (>= 200 KB or active RegEx)  ──▶ 150ms debounce ──▶ Web Worker (sanitizer.worker.ts)
                                                              ├── <= 2000ms ──▶ Result + Stats
                                                              ├── > 2000ms  ──▶ Terminate worker + halt RegEx
                                                              └── Load err  ──▶ Safe main-thread fallback
```

- **60fps Large-Payload Rendering:** Above `200 KB` (or `4,500` segments), the output pane switches automatically to raw plaintext mode while still applying full redactions to Copy & Download, and [`VirtualizedLineGutter.tsx`](src/components/VirtualizedLineGutter.tsx) virtualizes line numbers above `400` lines.

---

## UI & Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Cmd / Ctrl + Shift + C` | Copy sanitized output to clipboard |
| `Cmd / Ctrl + K` | Clear all in-memory input, output, and imported mappings |
| `Cmd / Ctrl + B` | Collapse / expand the Rules sidebar |

- **Responsive Layout:** Side-by-side split pane on desktop (`>= 1024px`) and tabbed view (`Input` | `Sanitized Output` | `Rules`) on mobile/tablet (`< 1024px`).

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20` (tested on Node `v24.13.0`)
- **npm** `>= 10`

### Installation & Development

```bash
# 1. Clone the repository
git clone https://github.com/PranavMare/log-sanitizer.git
cd log-sanitizer

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (and [http://localhost:3000/privacy](http://localhost:3000/privacy) for CSP details).

### Production Build & Run

```bash
npm run build
npm run start
```

> **Note:** `npm run build` fetches `Inter` and `JetBrains Mono` once at build time via `next/font/google` and emits self-hosted `.woff2` files into `.next/static/media/`. Subsequent `npm run start` execution is 100% offline-capable with `connect-src 'none'`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Compile optimized production bundle & static pages |
| `npm run start` | Serve production build with strict CSP headers |
| `npm run test` | Run Vitest unit test suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run lint` | Run ESLint (`next/core-web-vitals`, `next/typescript`) |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |

---

## Deploy on Vercel

LogSanitizer requires **no environment variables, no database, and no external API keys**. Vercel auto-detects Next.js (`next build`) and enforces all security/CSP headers configured in [`next.config.ts`](next.config.ts).

### Option 1: Vercel Dashboard (Recommended)
1. Push your branch to GitHub (`https://github.com/PranavMare/log-sanitizer.git`).
2. Import the repository in [Vercel](https://vercel.com/new) with **Framework Preset: Next.js** and default build/output settings (`npm run build`).
3. Deploy — `metadataBase`, `robots.txt`, and `sitemap.xml` automatically resolve from Vercel's built-in `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` system environment variables (or set optional `NEXT_PUBLIC_SITE_URL` if using a custom canonical domain).

### Option 2: Vercel CLI
```bash
npm i -g vercel
vercel --prod
```

---

## Project Structure

```text
log-sanitizer/
├── public/
│   ├── icon.svg                    # App & PWA vector icon
│   ├── manifest.webmanifest        # PWA web manifest
│   └── sw.js                       # Offline-ready Service Worker
├── src/
│   ├── app/
│   │   ├── globals.css             # Theme tokens, grid backdrop, accordions & animations
│   │   ├── layout.tsx              # Self-hosted Inter & JetBrains Mono, metadataBase, SW registration
│   │   ├── page.tsx                # Main workbench page
│   │   ├── robots.ts               # Dynamic robots.txt metadata route
│   │   ├── sitemap.ts              # Dynamic sitemap.xml metadata route
│   │   └── privacy/page.tsx        # Zero-network CSP & DevTools self-audit guide
│   ├── components/
│   │   ├── categoryTheme.ts        # Semantic badge & token color styles (PII, Secrets, Network, Custom)
│   │   ├── HeroHeader.tsx          # Product summary & capability badges
│   │   ├── MappingDrawer.tsx       # Searchable local mapping viewer + JSON import/export
│   │   ├── Navbar.tsx              # Top navbar with privacy badge, offline indicator, theme toggle
│   │   ├── RestorePanel.tsx        # Un-sanitize tab to swap placeholders back locally
│   │   ├── RulesSidebar.tsx        # Category/rule switches, custom rule builder, live preview & hits
│   │   ├── SanitizerWorkspace.tsx  # Main workspace orchestrator, shortcuts, worker lifecycle
│   │   ├── ServiceWorkerRegistrar.tsx # Registers /sw.js and caches static assets
│   │   ├── SplitEditor.tsx         # Dual-pane editor with line wrap, drag-drop & synced scroll
│   │   ├── TelemetryBar.tsx        # Live redaction stats, mode segmented control, copy/download
│   │   ├── TrustSection.tsx        # Pattern coverage, architecture pillars, interactive FAQ
│   │   └── VirtualizedLineGutter.tsx # Line-number gutter supporting wrapped & large logs
│   ├── config/
│   │   └── site.ts                 # Site metadata & author links
│   └── lib/
│       ├── sanitizer/
│       │   ├── engine.test.ts      # Vitest unit test suite (24 tests)
│       │   ├── engine.ts           # Overlap resolution, sanitizeText & restoreText
│       │   ├── index.ts            # Public core engine barrel exports
│       │   ├── json-aware.ts       # Token-level JSON scanner & pretty/minify formatter
│       │   ├── masking.ts          # Deterministic, static & partial redaction strategies
│       │   ├── presets.ts          # 3 built-in sample log/JSON presets
│       │   ├── rules.ts            # 17 built-in PII, Secret & Network rules
│       │   ├── types.ts            # Core TypeScript interfaces
│       │   └── validators.ts       # Luhn, SSA SSN, @2x email, IPv4/v6, entropy, JWT & ReDoS checks
│       └── worker/
│           ├── sanitizer.worker.ts # Background Web Worker entry
│           └── sanitizerClient.ts  # Timeout-guarded worker client with main-thread fallback
├── eslint.config.mjs
├── next.config.ts                  # Strict CSP & security headers
├── package.json
├── postcss.config.mjs
├── tsconfig.json
└── vitest.config.ts
```

---

## Testing

The core sanitization engine is verified by **24 unit tests** in [`src/lib/sanitizer/engine.test.ts`](src/lib/sanitizer/engine.test.ts):

- **Anti-false-positive traps:** Non-Luhn 16-digit order IDs, software version numbers (`v3.2.4`, `1.0.2.4`, `0.1.2.3`), UUIDs, timestamps, invalid SSA SSNs, `@2x` image assets, and low-entropy/boolean secret placeholders.
- **Full rule coverage:** Verifies all 17 built-in rules across PII, Secrets & Auth, and Network & Infra.
- **Overlap resolution:** Tests `DB_URI > Email/IP`, `JWT > Bearer`, `AUTH_URL > IP`, enclosing `Email > short Custom keyword`, and equal/longer `Custom > built-in`.
- **Redaction modes & Restore:** Deterministic consistency, static tags, partial masks, and single-pass collision-free restoration.
- **JSON integrity:** Validates `JSON.parse()` succeeds across `preserve`, `pretty`, and `minify` modes with escaped quotes, newlines, and PEM blocks.
- **Custom RegEx & ReDoS safety:** Tests `/pattern/flags` literals, bounded repetitions, nested-quantifier rejection, and `250 KB+` payload performance.

Run the full verification suite:

```bash
npm test && npm run lint && npm run typecheck
```

---

## Author

Built by **[Pranav Mare](https://pranavmare.dev)** · [GitHub](https://github.com/PranavMare/log-sanitizer)
