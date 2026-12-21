# BENEFIX Admin — Cloudflare Pages Deploy Guide

## 1. Prerequisites

- Node.js 20+
- A Cloudflare account
- `npm install` completed in this project

## 2. Build

```bash
npm run build
```

This produces a fully static `out/` directory (HTML + one compiled CSS file + small JS chunks + self-hosted fonts + logo). No server is needed.

## 3. Deploy (wrangler CLI)

```bash
npx wrangler login
npx wrangler pages deploy out --project-name benefix-admin
```

First deploy creates the Pages project; subsequent runs upload only changed assets.

## 4. Deploy (Git integration, alternative)

In Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git:

- Framework preset: **Next.js (static export)** — or "None"
- Build command: `npm run build`
- Build output directory: `out`
- Node version variable: `NODE_VERSION = 20`

## 5. After deploy

1. Open `https://benefix-admin.pages.dev` (or your custom domain).
2. Sign in with the admin credentials (`administrator@login.com` / `SRSBSJ#2026` — change these in `components/views/AdminLogin.tsx` before going live).
3. Everything (users, deposits, withdrawals, ranks, events, support teams) persists in the browser `localStorage` (key `benefix_admin_state_v1`). "Reset Demo Data" restores the defaults.

## Notes

- The panel is 100% client-side; there is no API/database dependency.
- When you later connect this panel to the BENEFIX website backend (Cloudflare Functions + D1), replace the `updateState` mutations in `lib/store.tsx` consumers with real API calls — the component tree stays unchanged.
- Performance: Tailwind is compiled at build time (no CDN compiler), fonts are self-hosted woff2 subsets, icons are tree-shaken from `lucide-react` — first load JS is ~128 kB total, and the CSS ships as one small file.
