"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { X, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Globe } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface Holiday {
  id: string;
  summary: string;
  description?: string;
  start_date: string;
  end_date: string;
  is_all_day: boolean;
}

interface CalendarViewProps {
  onClose: () => void;
}

// Country holiday calendar mapping
const COUNTRY_CALENDARS = {
  "United States": "en.usa#holiday@group.v.calendar.google.com",
  "United Kingdom": "en.uk#holiday@group.v.calendar.google.com",
  "Canada": "en.canadian#holiday@group.v.calendar.google.com",
  "Australia": "en.australian#holiday@group.v.calendar.google.com",
  "India": "en.indian#holiday@group.v.calendar.google.com",
  "Germany": "en.german#holiday@group.v.calendar.google.com",
  "France": "en.french#holiday@group.v.calendar.google.com",
  "Japan": "en.japanese#holiday@group.v.calendar.google.com",
  "China": "en.china#holiday@group.v.calendar.google.com",
  "Brazil": "en.brazilian#holiday@group.v.calendar.google.com",
  "Mexico": "en.mexican#holiday@group.v.calendar.google.com",
  "Italy": "en.italian#holiday@group.v.calendar.google.com",
  "Spain": "en.spanish#holiday@group.v.calendar.google.com",
  "South Korea": "en.south_korea#holiday@group.v.calendar.google.com",
  "Russia": "en.russian#holiday@group.v.calendar.google.com",
};

export function CalendarView({ onClose }: CalendarViewProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string>("United States");
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Month names
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  // Day names
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  useEffect(() => {
    loadHolidays();

    // Handle Escape key to close
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [year, month, selectedCountry, onClose]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".country-dropdown")) {
        setShowCountryDropdown(false);
      }
    };
    
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadHolidays = async () => {
    setLoading(true);
    try {
      const calendarId = COUNTRY_CALENDARS[selectedCountry as keyof typeof COUNTRY_CALENDARS];
      const response = await api.getCalendarHolidays(year, month + 1, calendarId) as any;
      setHolidays(response.holidays || []);
    } catch (error) {
      console.error("Failed to load holidays:", error);
      toast.error("Failed to load holidays");
    } finally {
      setLoading(false);
    }
  };

  // Get the first day of the month (0 = Sunday, 6 = Saturday)
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  
  // Get the number of days in the month
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  // Get the number of days in the previous month
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  // Create array of days to display
  const calendarDays: (number | null)[] = [];
  
  // Add days from previous month
  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    calendarDays.push(null);
  }
  
  // Add days from current month
  for (let day = 1; day <= daysInMonth; day++) {
    calendarDays.push(day);
  }
  
  // Add days from next month to complete the grid
  const remainingDays = 42 - calendarDays.length; // 6 rows x 7 days = 42
  for (let i = 1; i <= remainingDays; i++) {
    calendarDays.push(null);
  }

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Check if a date has a holiday
  const getHolidaysForDate = (day: number): Holiday[] => {
    if (!day) return [];
    
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return holidays.filter(holiday => holiday.start_date === dateStr);
  };

  // Check if a date is today
  const isToday = (day: number): boolean => {
    const today = new Date();
    return (
      day === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear()
    );
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[#0c0e12]">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border flex items-center justify-between flex-shrink-0 bg-[#161921]">
        <div className="flex items-center gap-4">
          <CalendarIcon className="w-6 h-6 text-primary" />
          <h2 className="text-xl font-bold text-foreground">Calendar</h2>
          
          {/* Country Selector */}
          <div className="relative country-dropdown">
            <Button
              variant="outline"
              onClick={() => setShowCountryDropdown(!showCountryDropdown)}
              className="h-9 px-3 flex items-center gap-2"
            >
              <Globe className="w-4 h-4" />
              <span className="text-sm">{selectedCountry}</span>
              <ChevronRight className={`w-4 h-4 transition-transform ${showCountryDropdown ? "rotate-90" : ""}`} />
            </Button>
            
            {showCountryDropdown && (
              <div className="absolute top-full left-0 mt-2 w-56 bg-[#161921] border border-border rounded-lg shadow-2xl z-50 max-h-96 overflow-y-auto">
                {Object.keys(COUNTRY_CALENDARS).map((country) => (
                  <button
                    key={country}
                    onClick={() => {
                      setSelectedCountry(country);
                      setShowCountryDropdown(false);
                    }}
                    className={`
                      w-full px-4 py-2 text-left text-sm hover:bg-primary/10 transition-colors
                      ${selectedCountry === country ? "bg-primary/20 text-primary font-medium" : "text-foreground"}
                    `}
                  >
                    {country}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Close button */}
        <Button
          variant="outline"
          onClick={onClose}
          className="p-2 hover:bg-card text-muted-foreground hover:text-foreground rounded-full transition-colors"
          title="Close Calendar (ESC)"
        >
          <X className="w-5 h-5" />
        </Button>
      </div>

      {/* Calendar Controls */}
      <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-[#161921]/50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrevMonth}
              className="h-8 w-8"
            >
              <ChevronLeft className="w-5 h-5" />
            </Button>
            <div className="min-w-[200px] text-center">
              <h3 className="text-lg font-semibold text-foreground">
                {monthNames[month]} {year}
              </h3>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextMonth}
              className="h-8 w-8"
            >
              <ChevronRight className="w-5 h-5" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleToday}
            className="h-8"
          >
            Today
          </Button>
        </div>

        {/* Calendar Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-muted-foreground">Loading holidays...</p>
              </div>
            </div>
          ) : (
            <>
              {/* Day Names Header */}
              <div className="grid grid-cols-7 gap-2 mb-2">
                {dayNames.map((day) => (
                  <div
                    key={day}
                    className="text-center text-sm font-semibold text-muted-foreground py-2"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Days */}
              <div className="grid grid-cols-7 gap-2">
                {calendarDays.map((day, index) => {
                  const dayHolidays = day ? getHolidaysForDate(day) : [];
                  const isCurrentDay = day ? isToday(day) : false;
                  const hasHoliday = dayHolidays.length > 0;

                  return (
                    <div
                      key={index}
                      className={`
                        min-h-[100px] p-2 rounded-lg border transition-colors
                        ${day ? "bg-card border-border" : "bg-transparent border-transparent"}
                        ${isCurrentDay ? "ring-2 ring-primary" : ""}
                        ${hasHoliday ? "bg-primary/5 border-primary/30" : ""}
                      `}
                    >
                      {day && (
                        <>
                          <div
                            className={`
                              text-sm font-medium mb-1
                              ${isCurrentDay ? "text-primary" : "text-foreground"}
                            `}
                          >
                            {day}
                          </div>
                          {dayHolidays.length > 0 && (
                            <div className="space-y-1">
                              {dayHolidays.map((holiday) => (
                                <div
                                  key={holiday.id}
                                  className="text-xs px-1.5 py-1 rounded bg-primary/20 text-primary font-medium truncate"
                                  title={holiday.summary}
                                >
                                  {holiday.summary}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Holiday Summary */}
              {holidays.length > 0 && (
                <div className="mt-6 p-4 bg-card rounded-lg border border-border">
                  <h4 className="text-sm font-semibold text-foreground mb-3">
                    Holidays this month ({holidays.length})
                  </h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {holidays.map((holiday) => {
                      const date = new Date(holiday.start_date);
                      const formattedDate = date.toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      });
                      return (
                        <div
                          key={holiday.id}
                          className="flex items-center justify-between text-sm py-1"
                        >
                          <span className="text-primary font-medium">
                            {holiday.summary}
                          </span>
                          <span className="text-muted-foreground">{formattedDate}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-[#161921]/50 flex items-center justify-between text-xs text-muted-foreground flex-shrink-0">
          <div>{selectedCountry} Holidays powered by Google Calendar</div>
          <div>Press <kbd className="px-1.5 py-0.5 rounded bg-muted text-foreground">Esc</kbd> to close</div>
        </div>
    </div>
  );
}

