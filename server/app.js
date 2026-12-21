/**
 * BENEFIX — API router (shared by Cloudflare Pages Functions and the
 * local dev/preview server).
 *
 * handleApi(request, ctx) where ctx = { db, cfg, ip }
 *   db  : one of the drivers from ./db.js
 *   cfg : { sessionSecret, pbkdf2Iterations, secure }
 *   ip  : client IP string
 */

import {
  handleHealth,
  handleOtpSend,
  handleOtpVerify,
  handleSignup,
  handleSignin,
  handleSignout,
  handleForgotVerify,
  handleForgotReset,
  handleChangePassword,
  handleReferralCheck,
  handleMe,
  handleAvatar,
  handleLedger,
  handleTransfer,
  handlePackagesList,
  handlePackageDetail,
  handleFdSummary,
  handleFdLock,
  handleAdminLogin,
  handleAdminLogout,
  handleAdminMe,
  handleAdminOverview,
  handleAdminUsers,
  handleAdminUserDetail,
  handleAdminUserStatus,
  handleAdminUserBalance,
  handleAdminOrders,
  handleAdminPackages,
  handleAdminPackageCreate,
  handleAdminPackageUpdate,
  handleAdminPackageDelete,
  adminGuard,
} from "./logic.js";
import { sha256Hex } from "./crypto.js";

const SESSION_COOKIE = "sv_session";

function parseCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

/** Return the signed-in user row (with __token attached) or null. */
async function resolveSession(db, request) {
  const token = parseCookie(request.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.get(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
    tokenHash,
    Date.now()
  );
  if (!row) return null;
  row.__token = token;
  return row;
}

async function readBody(request) {
  if (request.method !== "POST" && request.method !== "PUT" && request.method !== "PATCH") {
    return {};
  }
  try {
    const text = await request.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return null; // malformed JSON
  }
}

function notFound() {
  return new Response(
    JSON.stringify({ ok: false, error: "not_found", message: "Unknown API endpoint." }),
    {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    }
  );
}

export async function handleApi(request, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/+api/, "").replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  let body = null;
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    body = await readBody(request);
    if (body === null) {
      return new Response(
        JSON.stringify({ ok: false, error: "bad_request", message: "Invalid JSON body." }),
        {
          status: 400,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        }
      );
    }
  }

  try {
    /* ---------------- public routes ---------------- */
    if (method === "GET" && path === "/health") return handleHealth();

    if (method === "GET" && path === "/packages") {
      return await handlePackagesList({ ...ctx, url });
    }
    const pkgDetailMatch = path.match(/^\/packages\/([a-z0-9-]+)$/i);
    if (method === "GET" && pkgDetailMatch) {
      return await handlePackageDetail({ ...ctx, url, slug: pkgDetailMatch[1] });
    }

    if (method === "POST" && path === "/otp/send") {
      return await handleOtpSend({ ...ctx, body, url });
    }
    if (method === "POST" && path === "/otp/verify") {
      return await handleOtpVerify({ ...ctx, body, url });
    }
    if (method === "POST" && path === "/auth/signup") {
      return await handleSignup({ ...ctx, body, url });
    }
    if (method === "POST" && path === "/auth/signin") {
      return await handleSignin({ ...ctx, body, url });
    }
    if (method === "POST" && path === "/auth/forgot/verify") {
      return await handleForgotVerify({ ...ctx, body, url });
    }
    if (method === "POST" && path === "/auth/forgot/reset") {
      return await handleForgotReset({ ...ctx, body, url });
    }
    if (method === "GET" && path === "/auth/referral-check") {
      return await handleReferralCheck({ ...ctx, url });
    }

    /* ---------------- authenticated routes ---------------- */
    if (
      path === "/auth/signout" ||
      path === "/me" ||
      path === "/me/avatar" ||
      path === "/ledger" ||
      path === "/wallet/transfer" ||
      path === "/auth/change-password" ||
      path === "/fd" ||
      path === "/fd/lock"
    ) {
      const session = await resolveSession(ctx.db, request);
      if (!session) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: "unauthorized",
            message: "Please sign in to continue.",
          }),
          {
            status: 401,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            },
          }
        );
      }
      if (method === "POST" && path === "/auth/signout") {
        return await handleSignout({ ...ctx, session, body, url });
      }
      if (method === "POST" && path === "/auth/change-password") {
        return await handleChangePassword({ ...ctx, session, body, url });
      }
      if (method === "POST" && path === "/me/avatar") {
        return await handleAvatar({ ...ctx, session, body, url });
      }
      if (method === "POST" && path === "/wallet/transfer") {
        return await handleTransfer({ ...ctx, session, body, url });
      }
      if (method === "GET" && path === "/me") {
        return await handleMe({ ...ctx, session, url });
      }
      if (method === "GET" && path === "/ledger") {
        return await handleLedger({ ...ctx, session, url });
      }
      if (method === "GET" && path === "/fd") {
        return await handleFdSummary({ ...ctx, session, url });
      }
      if (method === "POST" && path === "/fd/lock") {
        return await handleFdLock({ ...ctx, session, body, url });
      }
    }

    /* ---------------- admin panel routes (same database) ---------------- */
    if (path === "/admin" || path.startsWith("/admin/")) {
      if (method === "POST" && path === "/admin/login") {
        return await handleAdminLogin({ ...ctx, body, url });
      }

      const adminAuth = await adminGuard(ctx.db, request);
      if (adminAuth.response) return adminAuth.response;
      const admin = adminAuth.admin;

      if (method === "POST" && path === "/admin/logout") {
        return await handleAdminLogout({ ...ctx, admin });
      }
      if (method === "GET" && path === "/admin/me") {
        return await handleAdminMe({ ...ctx, admin });
      }
      if (method === "GET" && path === "/admin/overview") {
        return await handleAdminOverview({ ...ctx, admin, url });
      }
      if (method === "GET" && path === "/admin/users") {
        return await handleAdminUsers({ ...ctx, admin, url });
      }
      if (method === "GET" && path === "/admin/orders") {
        return await handleAdminOrders({ ...ctx, admin, url });
      }
      if (method === "GET" && path === "/admin/packages") {
        return await handleAdminPackages({ ...ctx, admin });
      }
      if (method === "POST" && path === "/admin/packages") {
        return await handleAdminPackageCreate({ ...ctx, admin, body });
      }

      const userMatch = path.match(/^\/admin\/users\/(\d+)(\/(status|balance))?$/);
      if (userMatch) {
        const userId = userMatch[1];
        const sub = userMatch[3] ?? null;
        if (method === "GET" && !sub) {
          return await handleAdminUserDetail({ ...ctx, admin, id: userId, url });
        }
        if (method === "POST" && sub === "status") {
          return await handleAdminUserStatus({ ...ctx, admin, id: userId, body });
        }
        if (method === "POST" && sub === "balance") {
          return await handleAdminUserBalance({ ...ctx, admin, id: userId, body });
        }
      }

      const pkgMatch = path.match(/^\/admin\/packages\/(\d+)$/);
      if (pkgMatch) {
        if (method === "PUT" || method === "PATCH") {
          return await handleAdminPackageUpdate({ ...ctx, admin, id: pkgMatch[1], body });
        }
        if (method === "DELETE") {
          return await handleAdminPackageDelete({ ...ctx, admin, id: pkgMatch[1] });
        }
      }

      return notFound();
    }

    return notFound();
  } catch (err) {
    console.error("API error:", method, url.pathname, err);
    return new Response(
      JSON.stringify({
        ok: false,
        error: "internal",
        message: "Something went wrong on the server. Please try again.",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      }
    );
  }
}
