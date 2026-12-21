"use client";

import { useSearchParams } from "next/navigation";
import { useApi } from "@/lib/useApi";
import UserApp from "@/components/user/UserApp";
import type { User } from "@/lib/types";

/* Impersonation route (/users/app?id=<db id>) — loads the REAL member from
   the shared database and renders the full user-app experience for them. */
type DetailResponse = {
  ok: true;
  user: {
    id: number;
    accountId: string;
    name: string;
    phone: string;
    status: string;
    mainBalance: number;
    fdBalance: number;
    refBalance: number;
    totalDeposit: number;
    upline: { id: number; accountId: string } | null;
  };
  fdOrders: {
    id: string;
    packageName: string;
    amount: number;
    dailyRate: number;
    startAt: string;
    maturityAt: string | null;
  }[];
};

export default function UserAppImpersonate() {
  const sp = useSearchParams();
  const userId = sp.get("id") ?? "";
  const detail = useApi<DetailResponse>(
    `admin_user_${userId}`,
    `/api/admin/users/${userId}`,
    { enabled: !!userId }
  );

  if (!userId || !detail.data?.ok) {
    return (
      <div className="p-6 text-center text-xs text-slate-500">
        {detail.loading ? "Loading member…" : "Member not found."}
      </div>
    );
  }

  const u = detail.data.user;
  const mapped: User = {
    id: u.accountId,
    name: u.name,
    phone: u.phone,
    status: (u.status as User["status"]) ?? "Active",
    referCode: u.accountId,
    uplineId: u.upline ? String(u.upline.id) : null,
    mainBalance: u.mainBalance,
    fdrBalance: u.fdBalance,
    referBalance: u.refBalance,
    totalDeposit: u.totalDeposit,
    totalWithdrawal: 0,
    joinedAt: "",
    fdrLocks: detail.data.fdOrders.map((o) => ({
      id: o.id,
      planName: o.packageName,
      amount: o.amount,
      profitRate: o.dailyRate,
      startDate: o.startAt,
      maturityDate: o.maturityAt ?? "",
      status: "Locked",
    })),
  };

  return <UserApp externalUser={mapped} />;
}
