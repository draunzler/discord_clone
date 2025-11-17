"use client";

import { createContext, useContext, ReactNode } from "react";

interface CalendarContextType {
  openCalendar: () => void;
}

const CalendarContext = createContext<CalendarContextType | undefined>(undefined);

export function CalendarProvider({
  children,
  onOpenCalendar,
}: {
  children: ReactNode;
  onOpenCalendar: () => void;
}) {
  return (
    <CalendarContext.Provider value={{ openCalendar: onOpenCalendar }}>
      {children}
    </CalendarContext.Provider>
  );
}

export function useCalendar() {
  const context = useContext(CalendarContext);
  if (context === undefined) {
    throw new Error("useCalendar must be used within a CalendarProvider");
  }
  return context;
}


