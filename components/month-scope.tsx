"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import {
  currentMonthKey,
  isCurrentMonth,
  shiftMonth,
  type MonthKey,
} from "@/lib/month";

type MonthScopeValue = {
  monthKey: MonthKey;
  activeMonth: MonthKey;
  viewingCurrent: boolean;
  setMonthKey: (monthKey: MonthKey) => void;
  goPrev: () => void;
  goNext: () => void;
};

const MonthScopeContext = createContext<MonthScopeValue | null>(null);

export function MonthScopeProvider({ children }: { children: React.ReactNode }) {
  const activeMonth = currentMonthKey();
  const [monthKey, setMonthKeyState] = useState<MonthKey>(activeMonth);

  const setMonthKey = useCallback(
    (next: MonthKey) => {
      setMonthKeyState(next > activeMonth ? activeMonth : next);
    },
    [activeMonth]
  );

  const goPrev = useCallback(() => {
    setMonthKeyState((current) => shiftMonth(current, -1));
  }, []);

  const goNext = useCallback(() => {
    setMonthKeyState((current) => {
      const next = shiftMonth(current, 1);
      return next <= activeMonth ? next : current;
    });
  }, [activeMonth]);

  const value = useMemo<MonthScopeValue>(
    () => ({
      monthKey,
      activeMonth,
      viewingCurrent: isCurrentMonth(monthKey, activeMonth),
      setMonthKey,
      goPrev,
      goNext,
    }),
    [monthKey, activeMonth, setMonthKey, goPrev, goNext]
  );

  return (
    <MonthScopeContext.Provider value={value}>
      {children}
    </MonthScopeContext.Provider>
  );
}

export function useMonthScope() {
  const value = useContext(MonthScopeContext);
  if (!value) {
    throw new Error("useMonthScope must be used inside MonthScopeProvider");
  }
  return value;
}
