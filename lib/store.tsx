"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createInitialState, STORAGE_KEY } from "./data";
import type { AppState, CashbackModal, Route, Toast, UiState, UserSubView, UserTab, ViewName } from "./types";

/* =========================================================================
   STATE MANAGEMENT & PERSISTENCE (mirrors admin-2026.html)
   - AppState (persisted to localStorage) + UiState + navStack (ephemeral)
   - `tick` replays the fadeSlideUp view animation exactly where the original
     called render() (not on search typing / silent saves).
   ========================================================================= */

export const initialUi: UiState = {
  userSearch: "",
  depositTab: "Pending",
  withdrawTab: "Pending",
  cashRewardTab: "Pending",
  salaryAppTab: "Pending",
  eventTab: "Ongoing",
  impersonateUserId: null,
  userTab: "Home",
  userSubView: null,
  pendingDeleteId: null,
  eventFormDraft: null,
};

export type ToastType = "success" | "error" | "info";

interface StoreValue {
  state: AppState;
  ui: UiState;
  route: Route;
  tick: number;
  toasts: Toast[];
  cashbackModal: CashbackModal | null;
  showToast: (message: string, type?: ToastType) => void;
  removeToast: (id: number) => void;
  rerender: () => void;
  navigate: (view: ViewName, params?: Record<string, string | null>) => void;
  goBack: () => void;
  resetTo: (view: ViewName, params?: Record<string, string | null>) => void;
  setUi: (patch: Partial<UiState>) => void;
  updateState: (mutate: (draft: AppState) => void) => void;
  openCashbackModal: (typeLabel: string, amount: number) => void;
  closeCashbackModal: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createInitialState());
  const [ui, setUiState] = useState<UiState>(initialUi);
  const [navStack, setNavStack] = useState<Route[]>([
    { view: "admin-login", params: {} },
  ]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [cashbackModal, setCashbackModal] = useState<CashbackModal | null>(null);
  const [tick, setTick] = useState(0);
  const toastId = useRef(0);
  const hydrated = useRef(false);

  /* Load persisted state once after mount (avoids SSR hydration mismatch). */
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        setState(parsed);
        setNavStack([
          { view: parsed.isAdminLoggedIn ? "admin-dashboard" : "admin-login", params: {} },
        ]);
        return;
      }
    } catch {
      /* corrupted state -> fall back to defaults */
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(createInitialState()));
    } catch {
      /* storage full — ignore */
    }
  }, []);

  /* Persist on every state change (same as saveState()). */
  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("Storage limit reached. Try smaller banner image.", "error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const rerender = useCallback(() => setTick((v) => v + 1), []);

  const scrollTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const navigate = useCallback(
    (view: ViewName, params: Record<string, string | null> = {}) => {
      setUiState((prev) => ({ ...prev, pendingDeleteId: null }));
      setNavStack((prev) => [...prev, { view, params }]);
      setTick((v) => v + 1);
      scrollTop();
    },
    [scrollTop]
  );

  const goBack = useCallback(() => {
    setUiState((prev) => ({ ...prev, pendingDeleteId: null }));
    setNavStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    setTick((v) => v + 1);
    scrollTop();
  }, [scrollTop]);

  const resetTo = useCallback(
    (view: ViewName, params: Record<string, string | null> = {}) => {
      setUiState((prev) => ({ ...prev, pendingDeleteId: null }));
      setNavStack([{ view, params }]);
      setTick((v) => v + 1);
      scrollTop();
    },
    [scrollTop]
  );

  const setUi = useCallback((patch: Partial<UiState>) => {
    setUiState((prev) => ({ ...prev, ...patch }));
  }, []);

  /* Immutable draft update of the persisted state (all data mutations). */
  const updateState = useCallback((mutate: (draft: AppState) => void) => {
    setState((prev) => {
      const draft: AppState = JSON.parse(JSON.stringify(prev));
      mutate(draft);
      return draft;
    });
  }, []);

  const openCashbackModal = useCallback((typeLabel: string, amount: number) => {
    setCashbackModal({ typeLabel, amount });
  }, []);

  const closeCashbackModal = useCallback(() => setCashbackModal(null), []);

  const value = useMemo<StoreValue>(
    () => ({
      state,
      ui,
      route: navStack[navStack.length - 1],
      tick,
      toasts,
      cashbackModal,
      showToast,
      removeToast,
      rerender,
      navigate,
      goBack,
      resetTo,
      setUi,
      updateState,
      openCashbackModal,
      closeCashbackModal,
    }),
    [state, ui, navStack, tick, toasts, cashbackModal, showToast, removeToast, rerender, navigate, goBack, resetTo, setUi, updateState, openCashbackModal, closeCashbackModal]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export type { UserSubView, UserTab, ViewName };
