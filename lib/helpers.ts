import type { AppState, User } from "./types";

/* ---- Helpers & computations (identical logic to admin-2026.html) ---- */

export function fmtBDT(num: number | string | undefined | null): string {
  const n = Number(num || 0);
  return "৳ " + n.toLocaleString("en-BD");
}

export function getUserById(state: AppState, id: string): User | null {
  return state.users.find((u) => u.id === id) || null;
}

export function getUserByPhone(state: AppState, phone: string): User | null {
  const clean = String(phone || "").replace(/\s+/g, "");
  return state.users.find((u) => u.phone === clean) || null;
}

/* Dynamically compute 3-Level Referral Team for any user */
export interface ReferralLevels {
  level1: User[];
  level2: User[];
  level3: User[];
  total: number;
}

export function getReferralLevels(state: AppState, userId: string): ReferralLevels {
  const level1 = state.users.filter((u) => u.uplineId === userId);
  const l1Ids = new Set(level1.map((u) => u.id));
  const level2 = state.users.filter((u) => u.uplineId && l1Ids.has(u.uplineId));
  const l2Ids = new Set(level2.map((u) => u.id));
  const level3 = state.users.filter((u) => u.uplineId && l2Ids.has(u.uplineId));
  return {
    level1,
    level2,
    level3,
    total: level1.length + level2.length + level3.length,
  };
}

export function getLevel1DepositVolume(state: AppState, userId: string): number {
  const { level1 } = getReferralLevels(state, userId);
  return level1.reduce((sum, u) => sum + Number(u.totalDeposit || 0), 0);
}

export function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
}

export function nowFormatted(): string {
  const d = new Date();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  const mon = months[d.getMonth()];
  const yr = d.getFullYear();
  let hr = d.getHours();
  const min = String(d.getMinutes()).padStart(2, "0");
  const ampm = hr >= 12 ? "PM" : "AM";
  hr = hr % 12 || 12;
  return `${day} ${mon} ${yr}, ${String(hr).padStart(2, "0")}:${min} ${ampm}`;
}

/* Clipboard copy with execCommand fallback (same behavior as original). */
export function copyText(
  text: string,
  label: string,
  showToast: (message: string, type?: "success" | "error" | "info") => void
): void {
  const doFallback = () => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`${label}: ${text}`, "success");
    } catch {
      showToast("Copy failed", "error");
    }
    document.body.removeChild(ta);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast(`${label}: ${text}`, "success"),
      () => doFallback()
    );
  } else {
    doFallback();
  }
}
