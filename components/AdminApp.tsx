"use client";

import { StoreProvider, useStore } from "@/lib/store";
import Toasts from "@/components/ui/Toasts";
import CashbackModal from "@/components/ui/CashbackModal";

import AdminLogin from "@/components/views/AdminLogin";
import AdminDashboard from "@/components/views/AdminDashboard";
import PackageModule from "@/components/views/PackageModule";
import UsersList from "@/components/views/UsersList";
import UserInfo from "@/components/views/UserInfo";
import UserReferLevel from "@/components/views/UserReferLevel";
import Deposits from "@/components/views/Deposits";
import Withdrawals from "@/components/views/Withdrawals";
import WithdrawSettings from "@/components/views/WithdrawSettings";
import ReferCommission from "@/components/views/ReferCommission";
import SalaryMain from "@/components/views/SalaryMain";
import SalaryRankForm from "@/components/views/SalaryRankForm";
import SalaryApps from "@/components/views/SalaryApps";
import Cashback from "@/components/views/Cashback";
import SupportManage from "@/components/views/SupportManage";
import SupportTeamForm from "@/components/views/SupportTeamForm";
import Events from "@/components/views/Events";
import EventForm from "@/components/views/EventForm";
import UserApp from "@/components/user/UserApp";

/* =========================================================================
   MASTER RENDER ROUTER (render() switch in the original).
   Every action that called render() bumps `tick`, which remounts the active
   view and replays the fadeSlideUp animation exactly like the original.
   ========================================================================= */
function Router() {
  const { state, route, tick } = useStore();

  /* Same guard as the original: unauthenticated users always land on login. */
  let view = route.view;
  let params = route.params;
  if (!state.isAdminLoggedIn && view !== "admin-login") {
    view = "admin-login";
    params = {};
  }

  let content: React.ReactNode = null;
  switch (view) {
    case "admin-login":
      content = <AdminLogin key={tick} />;
      break;
    case "admin-dashboard":
      content = <AdminDashboard key={tick} />;
      break;
    case "package-module":
      content = <PackageModule key={tick} />;
      break;
    case "users-list":
      content = <UsersList key={tick} />;
      break;
    case "user-info":
      content = <UserInfo key={tick} userId={params.userId ?? ""} />;
      break;
    case "user-refer-level":
      content = <UserReferLevel key={tick} userId={params.userId ?? ""} level={Number(params.level ?? 1)} />;
      break;
    case "deposits":
      content = <Deposits key={tick} />;
      break;
    case "withdrawals":
      content = <Withdrawals key={tick} />;
      break;
    case "withdraw-settings":
      content = <WithdrawSettings key={tick} />;
      break;
    case "refer-commission":
      content = <ReferCommission key={tick} />;
      break;
    case "salary-main":
      content = <SalaryMain key={tick} />;
      break;
    case "salary-rank-form":
      content = <SalaryRankForm key={tick} rankId={params.rankId ?? null} />;
      break;
    case "salary-apps":
      content = <SalaryApps key={tick} type={(params.type as "cash" | "monthly") ?? "cash"} />;
      break;
    case "cashback":
      content = <Cashback key={tick} />;
      break;
    case "support-manage":
      content = <SupportManage key={tick} />;
      break;
    case "support-team-form":
      content = <SupportTeamForm key={tick} teamId={params.teamId ?? null} />;
      break;
    case "events":
      content = <Events key={tick} />;
      break;
    case "event-form":
      content = <EventForm key={tick} />;
      break;
    case "user-app":
      content = <UserApp key={tick} />;
      break;
    default:
      content = <AdminDashboard key={tick} />;
  }

  return <div className="app-shell flex flex-col">{content}</div>;
}

export default function AdminApp() {
  return (
    <StoreProvider>
      <Router />
      {/* Toast Notification Container */}
      <Toasts />
      {/* Cashback Modal Root (ONLY permitted modal in the entire app) */}
      <CashbackModal />
    </StoreProvider>
  );
}
