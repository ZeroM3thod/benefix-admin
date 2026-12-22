# BENEFIX Admin — Cloudflare Pages Deploy Guide

The admin panel and the user website are **two separate Pages projects / domains** sharing the **same D1 database** (`safevault-db`) and the same backend logic.

## 1. Apply the database migrations (once for the whole database)

```bash
cd benefix-website      # or benefix-admin — both contain migrations/
npx wrangler d1 migrations apply safevault-db --remote
```

`0002_packages_fd_admin.sql` + `0003_backend_modules.sql` add packages, FD orders, withdrawals, payout wallets, settings, salary, cashback, support teams, events (banner upload) and impersonation. D1 tracks applied migrations per database, so running them from either project is safe.

## 2. Build & deploy the admin panel

```bash
npm install
npm run build
npx wrangler pages deploy out --project-name benefix-admin
```

`wrangler.toml` already points at `safevault-db` (database_id `737ae5e9-02f5-4177-b5d5-e6341e35ad91`).

## 3. Environment variables (Pages project → Settings → Environment variables)

| Variable | Required | Value |
|---|---|---|
| `SESSION_SECRET` | ✅ | **The same value as the user website project** (sessions live in the same DB) |
| `ADMIN_EMAIL` | recommended | Admin sign-in email (default `administrator@login.com`) |
| `ADMIN_PASSWORD` | recommended | Strong password (dev default `SRSBSJ#2026`) |
| `USER_SITE_URL` | recommended | e.g. `https://your-user-domain` — target of the “View as Login” redirect |
| `ADMIN_SITE_URL` | optional | admin panel URL, used as the return target after impersonation |

## 4. Verify

1. Open the admin domain → you land on `/login`.
2. Sign in → `/dashboard` shows **live numbers** from the database (users, deposits, withdrawals, packages).
3. `/package-module` → edit a package (rate, amounts, durations, popup photo) → the user site's `/fixed-deposit` + `/scheme-learners?p=<slug>` reflect the change immediately.
4. `/users` → member profile → adjust balances / set Hold–Suspend → sign-in, transfers and new locks react accordingly.

## Notes

- Static export → Cloudflare Pages Functions serve `/api/*` from this same project (`functions/api/[[route]].js`).
- Both projects must run the same `migrations/` files — keep them in sync when you add migrations.
- To harden the panel: set a strong `ADMIN_PASSWORD` secret and keep the admin domain private.
