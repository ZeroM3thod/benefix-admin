import type { ViewName } from "./types";

/**
 * Every admin page & subpage has its own real URL route.
 * navigate(view, params) in the store builds the path from this map,
 * so all views keep their original navigate()/goBack() calls untouched.
 */
const ROUTE_PATHS: Record<ViewName, string> = {
  "admin-login": "/login",
  "admin-dashboard": "/dashboard",
  "package-module": "/package-module",
  "package-edit": "/package-module/edit",
  "users-list": "/users",
  "user-info": "/users/info",
  "user-refer-level": "/users/refer",
  deposits: "/deposits",
  withdrawals: "/withdrawals",
  "withdraw-settings": "/withdraw-settings",
  "refer-commission": "/refer-commission",
  "salary-main": "/salary",
  "salary-rank-form": "/salary/rank-form",
  "salary-apps": "/salary/apps",
  cashback: "/cashback",
  "support-manage": "/support",
  "support-team-form": "/support/team-form",
  events: "/events",
  "event-form": "/events/form",
  "user-app": "/users/app",
};

export function routePathFor(
  view: ViewName,
  params: Record<string, string | null> = {}
): string {
  const base = ROUTE_PATHS[view] ?? "/dashboard";
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val != null && val !== "") search.set(key, val);
  }
  const qs = search.toString();
  return qs ? `${base}?${qs}` : base;
}

export function viewForPath(pathname: string): ViewName | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  for (const [view, route] of Object.entries(ROUTE_PATHS)) {
    if (route === p) return view as ViewName;
  }
  return null;
}
