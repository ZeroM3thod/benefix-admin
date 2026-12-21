# BENEFIX Admin & User Portal

Pixel-perfect **Next.js (App Router + TypeScript)** conversion of `admin-2026.html`, upgraded into a **real routed admin panel** wired to the **same D1 database and same backend logic** as the BENEFIX user website.

## What this project is

| Area | Implementation |
|---|---|
| Design | 1:1 identical to admin-2026.html (pin-point same) — brand renamed to **BENEFIX** |
| Routes | **Every page & subpage has its own URL route** (see table below) |
| Database | **`safevault-db`** (Cloudflare D1) — the same database the user website uses |
| Backend | The same `server/*.js` logic + `functions/api/[[route]].js`, deployed inside this project's Pages Functions |
| Auth | Real session login (`sv_admin_session` cookie) against the backend |
| Live data | Dashboard stats, member list, member profile (wallets, FD orders, referral levels), status & balance controls, **full Package management** |
| Demo modules | Events, Support, Cashback, Salary, Refer commission, Withdraw settings, Deposit/Withdraw lists (localStorage demo state, same as the original HTML) — wire them to the API the same way when needed |

## Routes

| URL | Page |
|---|---|
| `/` | redirect → `/dashboard` or `/login` |
| `/login` | Admin sign in |
| `/dashboard` | Overview + 9 module controls |
| `/package-module` | Package list (real DB) |
| `/package-module/edit?id=new` / `?id=<id>` | Create / edit a package (both types, incl. popup photo) |
| `/users` | Member list (real, searchable) |
| `/users/info?id=<id>` | Member profile (wallets, FD orders, status, balance adjust) |
| `/users/refer?id=<id>&level=1..3` | Referral level members |
| `/users/app?id=<id>` | "View as Login" — full user app for that real member |
| `/deposits`, `/withdrawals`, `/withdraw-settings` | Deposit / withdraw modules |
| `/refer-commission`, `/salary`, `/salary/rank-form?id=`, `/salary/apps?type=`, `/cashback` | Salary & rewards modules |
| `/support`, `/support/team-form?id=`, `/events`, `/events/form` | Support & events modules |

## Package management (connected to the user site)

Everything the user Fixed Deposit pages show comes from the database and is editable here:

- **Type `fixed`** (e.g. *Learners Fixed Deposit*): name, badge, hero rate line ("2.0% Daily"), sub-line, fixed lock amount, daily profit %, terms, popup photo + note.
- **Type `range`** (e.g. *Flexi Growth Deposit*): lock range (min → max, empty max = unlimited) and **lock-duration tiers** (7 Days … 1 Year, each with its own daily profit %). The user page shows the **highest profit % first** and asks for amount + duration; the confirmation popup includes the **term and maturity date**.
- The **Confirm & Lock popup photo** is uploaded here (auto-downscaled client-side) and shown to users when they lock.

## Project structure

```
benefix-admin/
├─ app/                      # one real route per page/subpage (see table)
├─ components/
│  ├─ PanelShell.tsx         # StoreProvider + session guard + toasts + modal
│  ├─ ui/                    # TopAppBar, Badges, Toasts, CashbackModal, EventBanner
│  ├─ views/                 # login, dashboard, users, user-info, packages CRUD, …
│  └─ user/                  # impersonation portal (real member data)
├─ lib/                      # store (router-based nav), api client, SWR hook, helpers
├─ functions/api/[[route]].js  # Pages Function — SAME backend as the website
├─ server/                   # app.js router, logic.js handlers, db.js, crypto.js
├─ migrations/               # 0001_init.sql + 0002_packages_fd_admin.sql (same DB)
├─ public/                   # logo + self-hosted Plus Jakarta Sans woff2
├─ next.config.ts            # output: "export" (+ dev /api proxy)
├─ tailwind.config.ts        # identical theme to the original CDN config
└─ wrangler.toml             # binding DB → safevault-db (same database_id)
```

## Run & build

```bash
npm install
npm run api        # local dev API on :8787 (SQLite .data/dev.db, same logic)
npm run dev        # panel on :3000, /api/* proxied to :8787
npm run build      # static export -> out/
npm run typecheck
```

Default credentials (same as the original HTML — change via the `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment variables in production): `administrator@login.com` / `SRSBSJ#2026`.
