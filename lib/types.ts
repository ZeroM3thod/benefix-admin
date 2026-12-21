/* Shared types for the BENEFIX admin panel state (mirrors admin-2026.html). */

export interface FdrLock {
  id: string;
  planName: string;
  amount: number;
  profitRate: number;
  startDate: string;
  maturityDate: string;
  status: string;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  status: "Active" | "Hold" | "Suspended";
  referCode: string;
  uplineId: string | null;
  mainBalance: number;
  fdrBalance: number;
  referBalance: number;
  totalDeposit: number;
  totalWithdrawal: number;
  joinedAt: string;
  fdrLocks: FdrLock[];
}

export interface Deposit {
  id: string;
  userId: string;
  amount: number;
  method: string;
  senderNumber: string;
  trxId: string;
  dateTime: string;
  note: string;
  status: "Pending" | "Approved" | "Rejected";
}

export interface Withdrawal {
  id: string;
  userId: string;
  requestedAmount: number;
  feeDeducted: number;
  netPayable: number;
  method: string;
  accountNumber: string;
  dateTime: string;
  status: "Pending" | "Approved" | "Rejected";
}

export interface WithdrawSettings {
  minLimit: number;
  feePercent: number;
  startTime: string;
  endTime: string;
  activeDays: string[];
  manualWithdrawEnabled: boolean;
}

export interface ReferCommission {
  level1: number;
  level2: number;
  level3: number;
}

export interface Rank {
  id: string;
  name: string;
  targetDeposit: number;
  cashReward: number;
  monthlySalary: number;
}

export interface RewardApplication {
  id: string;
  userId: string;
  rankName: string;
  amount: number;
  fullName: string;
  mobile: string;
  receiveVia: string;
  accountNumber: string;
  note: string;
  status: "Pending" | "Approved" | "Rejected";
}

export interface CashbackEntry {
  id: string;
  type: string;
  amount: number;
  userId: string;
  userName: string;
  phone: string;
  dateTime: string;
}

export interface SupportTeam {
  id: string;
  name: string;
  role: string;
  contact: string;
  hours: string;
}

export interface SupportConfig {
  officialTitle: string;
  officialBtnText: string;
  officialUrl: string;
  teams: SupportTeam[];
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  circularCode: string;
  startDate: string;
  status: "Ongoing" | "Ended";
  bannerPreset: string;
  bannerImage: string;
  box1Label: string;
  box1Value: string;
  box2Label: string;
  box2Value: string;
}

export interface BannerPreset {
  id: string;
  label: string;
  css: string;
}

export interface AppState {
  isAdminLoggedIn: boolean;
  users: User[];
  deposits: Deposit[];
  withdrawals: Withdrawal[];
  withdrawSettings: WithdrawSettings;
  referCommission: ReferCommission;
  ranks: Rank[];
  cashRewardApps: RewardApplication[];
  monthlySalaryApps: RewardApplication[];
  cashbackHistory: CashbackEntry[];
  supportConfig: SupportConfig;
  events: EventItem[];
}

/* ---- Navigation / ephemeral UI state (kept outside persistence) ---- */

export type ViewName =
  | "admin-login"
  | "admin-dashboard"
  | "package-module"
  | "package-edit"
  | "users-list"
  | "user-info"
  | "user-refer-level"
  | "deposits"
  | "withdrawals"
  | "withdraw-settings"
  | "refer-commission"
  | "salary-main"
  | "salary-rank-form"
  | "salary-apps"
  | "cashback"
  | "support-manage"
  | "support-team-form"
  | "events"
  | "event-form"
  | "user-app";

export type UserTab = "Home" | "Fixed Deposit" | "Wallet" | "Profile";

export type UserSubView =
  | "deposit"
  | "withdraw"
  | "refer-team"
  | "salary-rank"
  | "support"
  | "events";

export interface Route {
  view: ViewName;
  params: Record<string, string | null>;
}

export interface UiState {
  userSearch: string;
  depositTab: "Pending" | "Approved" | "Rejected";
  withdrawTab: "Pending" | "Approved" | "Rejected";
  cashRewardTab: "Pending" | "Approved" | "Rejected";
  salaryAppTab: "Pending" | "Approved" | "Rejected";
  eventTab: "Ongoing" | "Ended";
  impersonateUserId: string | null;
  userTab: UserTab;
  userSubView: UserSubView | null;
  pendingDeleteId: string | null;
  eventFormDraft: EventFormDraft | null;
}

export interface EventFormDraft {
  id: string | null;
  title: string;
  description: string;
  circularCode: string;
  startDate: string;
  status: string;
  bannerPreset: string;
  bannerImage: string;
  box1Label: string;
  box1Value: string;
  box2Label: string;
  box2Value: string;
}

export interface Toast {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

export interface CashbackModal {
  typeLabel: string;
  amount: number;
}
