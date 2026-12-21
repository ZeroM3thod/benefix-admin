# BENEFIX Admin & User Portal

Pixel-perfect **Next.js (App Router + TypeScript)** conversion of `admin-2026.html` — same design 1:1 (pin-point exact), restructured into real React components, prepared for **Cloudflare Pages** static deployment.

## What changed vs the original HTML (design untouched)

| Original | This project |
|---|---|
| Single 3,611-line HTML file | Structured React component tree (see map below) |
| Tailwind **Play CDN** (runtime JS compiler) | Tailwind **compiled at build time** (one small CSS file — much faster) |
| `lucide@latest` CDN + `createIcons()` | `lucide-react` (tree-shaken, only the used icons ship) |
| Google Fonts request | Self-hosted `Plus Jakarta Sans` woff2 subsets in `public/fonts/` |
| `innerHTML` template strings | Real JSX (React auto-escapes; `escapeHtml` no longer needed) |
| Global `state` / `uiState` / `navStack` variables | React context store (`lib/store.tsx`) with identical behavior |
| Brand "SafeVault BD" | **BENEFIX** (name/wordmark only — every other design token is identical) |

Everything else — colors, spacing, badges, animations (`fadeSlideUp`), toasts, the cashback modal, all 19 views, the full user-impersonation portal, the localStorage persistence model, demo data and the login credentials — is the same as the original.

## Project structure

```
benefix-admin/
├─ app/
│  ├─ layout.tsx            # metadata + viewport + globals.css
│  ├─ page.tsx              # renders <AdminApp/>
│  └─ globals.css           # Tailwind + @font-face + original custom CSS
├─ components/
│  ├─ AdminApp.tsx          # StoreProvider + master render router (render() parity)
│  ├─ ui/
│  │  ├─ TopAppBar.tsx      # sticky navy bar + back button (topAppBar())
│  │  ├─ Badges.tsx         # StatusBadge + PaymentMethodBadge
│  │  ├─ Toasts.tsx         # #toast-container + showToast timing (2600ms/fade 200ms)
│  │  ├─ CashbackModal.tsx  # the ONLY modal in the app
│  │  └─ EventBanner.tsx    # eventBannerHTML (image or gradient preset)
│  ├─ views/                # all 18 admin views (login, dashboard, users,
│  │  │                     # user-info, refer-level, deposits, withdrawals,
│  │  │                     # withdraw-settings, refer-commission, salary,
│  │  │                     # rank-form, salary-apps, cashback, support,
│  │  │                     # team-form, events, event-form, package-module)
│  └─ user/                 # impersonation portal: UserApp (banner, hold/suspend
│    │                      # blocks, 4-tab dockbar) + Home/FDR/Wallet/Profile tabs
│    └─ UserSubViews.tsx    # deposit, withdraw, refer-team, salary-rank, support, events
├─ lib/
│  ├─ types.ts              # all state/UI TypeScript interfaces
│  ├─ data.ts               # STORAGE_KEY, BANNER_PRESETS, FDR_PACKAGES, initial demo data
│  ├─ store.tsx             # context store: state + navStack + toasts + localStorage
│  ├─ helpers.ts            # fmtBDT, referral levels, copyText, nowFormatted…
│  └─ uiTypes.ts            # shared tab key unions
├─ public/                  # logo + self-hosted fonts
├─ next.config.ts           # output: "export" (static -> out/)
├─ tailwind.config.ts       # identical theme extension as the CDN config
└─ postcss.config.mjs
```

## Run & build

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static export -> out/
npm run typecheck
```

Demo admin credentials (same as the original): `administrator@login.com` / `SRSBSJ#2026`.
All data persists in `localStorage` under `benefix_admin_state_v1` ("Reset Demo Data" restores defaults).

## Deploy to Cloudflare Pages

```bash
npm run build
npx wrangler pages deploy out --project-name benefix-admin
```

Or connect the repo in the Cloudflare Pages dashboard:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Build output directory | `out` |
| Node version | 20+ |

No environment variables are required — the panel is a client-side SPA.
