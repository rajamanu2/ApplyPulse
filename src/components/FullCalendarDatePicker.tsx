"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, Check } from "lucide-react";

export interface FullCalendarDatePickerProps {
  value: string;
  onChange: (nextDate: string) => void;
  label?: string;
  placeholder?: string;
  minYear?: number;
  maxYear?: number;
  className?: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface ParsedCalendarValue {
  kind: "iso" | "year" | "empty";
  year: number;
  monthIndex: number; // 0–11
  day: number | null; // 1–31 when kind === "iso"
  isoString: string; // "YYYY-MM-DD" when kind === "iso", else ""
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatIso(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampYear(y: number, minYear: number, maxYear: number): number {
  return Math.max(minYear, Math.min(maxYear, y));
}

function parseIncomingValue(
  raw: string,
  minYear: number,
  maxYear: number
): ParsedCalendarValue {
  const trimmed = (raw || "").trim();

  // 1. Standard YYYY-MM-DD (or YYYY-M-D)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const y = clampYear(Number(isoMatch[1]), minYear, maxYear);
    const m = Math.max(0, Math.min(11, Number(isoMatch[2]) - 1));
    const maxDay = getDaysInMonth(y, m);
    const d = Math.max(1, Math.min(maxDay, Number(isoMatch[3])));
    return {
      kind: "iso",
      year: y,
      monthIndex: m,
      day: d,
      isoString: formatIso(y, m, d),
    };
  }

  // 2. Legacy 4-digit YYYY (e.g. "2026") -> opens at May of that year
  const yearMatch = /^(\d{4})$/.exec(trimmed);
  if (yearMatch) {
    const y = clampYear(Number(yearMatch[1]), minYear, maxYear);
    return {
      kind: "year",
      year: y,
      monthIndex: 4, // May default for academic passout season
      day: null,
      isoString: "",
    };
  }

  // 3. Fallback empty state -> default to May 2026 (clamped)
  const defaultYear = clampYear(2026, minYear, maxYear);
  return {
    kind: "empty",
    year: defaultYear,
    monthIndex: 4,
    day: null,
    isoString: "",
  };
}

export function formatCalendarDisplayLabel(
  raw: string,
  minYear = 1990,
  maxYear = 2035
): string {
  const parsed = parseIncomingValue(raw, minYear, maxYear);
  if (parsed.kind === "iso" && parsed.day !== null) {
    return `${pad2(parsed.day)} ${SHORT_MONTHS[parsed.monthIndex]} ${parsed.year} (${parsed.isoString})`;
  }
  if (parsed.kind === "year") {
    return `${parsed.year} (Pick Full Date)`;
  }
  return "";
}

export function FullCalendarDatePicker({
  value,
  onChange,
  label,
  placeholder = "Select date (YYYY-MM-DD)",
  minYear = 1990,
  maxYear = 2035,
  className = "",
}: FullCalendarDatePickerProps): React.JSX.Element {
  const uid = useId();
  const safeMinYear = Math.min(minYear, maxYear);
  const safeMaxYear = Math.max(minYear, maxYear);

  const parsed = useMemo(
    () => parseIncomingValue(value, safeMinYear, safeMaxYear),
    [value, safeMinYear, safeMaxYear]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [viewYear, setViewYear] = useState<number>(parsed.year);
  const [viewMonth, setViewMonth] = useState<number>(parsed.monthIndex);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 324 });

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync calendar month/year whenever external value changes
  useEffect(() => {
    setViewYear(parsed.year);
    setViewMonth(parsed.monthIndex);
  }, [parsed.year, parsed.monthIndex]);

  const updatePopoverPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(332, Math.max(280, vw - 24));
    const estimatedHeight = 398;

    const clampedLeft = Math.max(12, Math.min(rect.left, vw - width - 12));
    const spaceBelow = vh - rect.bottom;
    let top = rect.bottom + 6;
    if (spaceBelow < estimatedHeight && rect.top > estimatedHeight + 12) {
      top = Math.max(12, rect.top - estimatedHeight - 6);
    } else if (top + estimatedHeight > vh - 12) {
      top = Math.max(12, vh - estimatedHeight - 12);
    }

    setPopoverCoords({ top, left: clampedLeft, width });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();

    const handleOutsideMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = () => {
      updatePopoverPosition();
    };

    document.addEventListener("mousedown", handleOutsideMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("mousedown", handleOutsideMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, updatePopoverPosition]);

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = safeMinYear; y <= safeMaxYear; y++) {
      list.push(y);
    }
    return list;
  }, [safeMinYear, safeMaxYear]);

  // Today's ISO for highlighting & preset
  const todayInfo = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    return {
      year: y,
      monthIndex: m,
      day: d,
      iso: formatIso(
        clampYear(y, safeMinYear, safeMaxYear),
        m,
        d
      ),
    };
  }, [safeMinYear, safeMaxYear]);

  // Build 6-week (42-cell) or 5-week calendar grid for viewYear & viewMonth
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const daysInCurrent = getDaysInMonth(viewYear, viewMonth);
    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIdx = viewMonth === 0 ? 11 : viewMonth - 1;
    const daysInPrev = getDaysInMonth(prevMonthYear, prevMonthIdx);

    const cells: {
      day: number;
      monthIndex: number;
      year: number;
      inCurrentMonth: boolean;
      iso: string;
    }[] = [];

    // Leading days from previous month
    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      cells.push({
        day: d,
        monthIndex: prevMonthIdx,
        year: prevMonthYear,
        inCurrentMonth: false,
        iso: formatIso(prevMonthYear, prevMonthIdx, d),
      });
    }

    // Current month days 1..daysInCurrent
    for (let d = 1; d <= daysInCurrent; d++) {
      cells.push({
        day: d,
        monthIndex: viewMonth,
        year: viewYear,
        inCurrentMonth: true,
        iso: formatIso(viewYear, viewMonth, d),
      });
    }

    // Trailing days to complete row of 7
    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIdx = viewMonth === 11 ? 0 : viewMonth + 1;
    const remainder = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
    for (let d = 1; d <= remainder; d++) {
      cells.push({
        day: d,
        monthIndex: nextMonthIdx,
        year: nextMonthYear,
        inCurrentMonth: false,
        iso: formatIso(nextMonthYear, nextMonthIdx, d),
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      if (viewYear > safeMinYear) {
        setViewYear((y) => y - 1);
        setViewMonth(11);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      if (viewYear < safeMaxYear) {
        setViewYear((y) => y + 1);
        setViewMonth(0);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (year: number, monthIndex: number, day: number) => {
    const clampedY = clampYear(year, safeMinYear, safeMaxYear);
    const maxD = getDaysInMonth(clampedY, monthIndex);
    const safeDay = Math.max(1, Math.min(maxD, day));
    const nextIso = formatIso(clampedY, monthIndex, safeDay);
    setViewYear(clampedY);
    setViewMonth(monthIndex);
    onChange(nextIso);
  };

  const handleMonthDropdownChange = (nextMonthIdx: number) => {
    setViewMonth(nextMonthIdx);
    if (parsed.kind === "iso" && parsed.day !== null) {
      const maxD = getDaysInMonth(viewYear, nextMonthIdx);
      onChange(formatIso(viewYear, nextMonthIdx, Math.min(parsed.day, maxD)));
    } else if (parsed.kind === "year") {
      onChange(formatIso(viewYear, nextMonthIdx, 15));
    }
  };

  const handleYearDropdownChange = (nextYr: number) => {
    const clamped = clampYear(nextYr, safeMinYear, safeMaxYear);
    setViewYear(clamped);
    if (parsed.kind === "iso" && parsed.day !== null) {
      const maxD = getDaysInMonth(clamped, viewMonth);
      onChange(formatIso(clamped, viewMonth, Math.min(parsed.day, maxD)));
    } else if (parsed.kind === "year") {
      onChange(formatIso(clamped, viewMonth, 15));
    }
  };

  const displayLabel = formatCalendarDisplayLabel(
    value,
    safeMinYear,
    safeMaxYear
  );

  const presets: { label: string; year: number; monthIndex: number; day: number }[] = [
    { label: "May 2025", year: 2025, monthIndex: 4, day: 15 },
    { label: "May 2026", year: 2026, monthIndex: 4, day: 15 },
    { label: "May 2027", year: 2027, monthIndex: 4, day: 15 },
    {
      label: "Today",
      year: clampYear(todayInfo.year, safeMinYear, safeMaxYear),
      monthIndex: todayInfo.monthIndex,
      day: todayInfo.day,
    },
  ];

  const popoverContent =
    isOpen && mounted ? (
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="false"
        aria-label={label || "Calendar Date Picker"}
        style={{
          position: "fixed",
          top: `${popoverCoords.top}px`,
          left: `${popoverCoords.left}px`,
          width: `${popoverCoords.width}px`,
          zIndex: 9999,
        }}
        className="bento-card rounded-3xl p-3.5 shadow-xl border border-black/10 bg-white text-[#1d1d1f] space-y-3 select-none"
      >
        {/* 1. HEADER CONTROLS: Prev <, Month Dropdown, Full Year Dropdown (1990-2035), Next > */}
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={viewYear <= safeMinYear && viewMonth === 0}
            aria-label="Previous Month"
            className="w-8 h-8 rounded-full bg-[#f5f5f7] hover:bg-indigo-50 hover:text-indigo-700 inline-flex items-center justify-center text-[#1d1d1f] border border-black/[0.07] transition cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <select
              aria-label="Calendar Month"
              value={viewMonth}
              onChange={(e) => handleMonthDropdownChange(Number(e.target.value))}
              className="editorial-input rounded-xl px-2 py-1.5 text-xs font-bold text-[#1d1d1f] flex-1 min-w-0 cursor-pointer"
            >
              {MONTH_NAMES.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>

            <select
              aria-label="Calendar Year"
              value={viewYear}
              onChange={(e) => handleYearDropdownChange(Number(e.target.value))}
              className="editorial-input rounded-xl px-2 py-1.5 text-xs font-bold text-[#1d1d1f] w-[82px] min-w-0 shrink-0 cursor-pointer"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            disabled={viewYear >= safeMaxYear && viewMonth === 11}
            aria-label="Next Month"
            className="w-8 h-8 rounded-full bg-[#f5f5f7] hover:bg-indigo-50 hover:text-indigo-700 inline-flex items-center justify-center text-[#1d1d1f] border border-black/[0.07] transition cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* 2. 7-COLUMN WEEKDAY & DAY GRID (Su Mo Tu We Th Fr Sa) */}
        <div className="space-y-1">
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="text-[10px] font-extrabold uppercase tracking-wider text-[#6e6e73] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell) => {
              const isOutOfBounds =
                cell.year < safeMinYear || cell.year > safeMaxYear;
              const isSelected =
                parsed.kind === "iso" && parsed.isoString === cell.iso;
              const isToday = todayInfo.iso === cell.iso;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isOutOfBounds}
                  onClick={() =>
                    handleSelectDay(cell.year, cell.monthIndex, cell.day)
                  }
                  className={`h-8 w-full rounded-full text-xs transition inline-flex items-center justify-center ${
                    isOutOfBounds
                      ? "text-[#d4d4d8] cursor-not-allowed opacity-50"
                      : isSelected
                      ? "bg-indigo-600 text-white font-extrabold shadow-xs cursor-pointer"
                      : isToday
                      ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-400 font-bold cursor-pointer"
                      : cell.inCurrentMonth
                      ? "text-[#1d1d1f] font-semibold hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer"
                      : "text-[#a1a1aa] font-normal hover:bg-[#f5f5f7] cursor-pointer"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. QUICK FOOTER BAR: Preset Chips + Direct Native Date Input + Done Button */}
        <div className="pt-2 border-t border-black/[0.07] space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => {
              const presetIso = formatIso(
                preset.year,
                preset.monthIndex,
                preset.day
              );
              const active = parsed.isoString === presetIso;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    handleSelectDay(preset.year, preset.monthIndex, preset.day)
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-[#f5f5f7] text-[#1d1d1f] border-black/[0.08] hover:border-indigo-300 hover:bg-indigo-50/60"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <input
              type="date"
              aria-label="Direct date input"
              min={`${safeMinYear}-01-01`}
              max={`${safeMaxYear}-12-31`}
              value={
                parsed.kind === "iso"
                  ? parsed.isoString
                  : formatIso(viewYear, viewMonth, 15)
              }
              onChange={(e) => {
                const next = e.target.value;
                if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
                  onChange(next);
                }
              }}
              className="editorial-input rounded-xl px-2.5 py-1.5 text-xs font-mono font-semibold text-[#1d1d1f] flex-1 min-w-0"
            />

            <button
              type="button"
              onClick={() => {
                if (parsed.kind !== "iso") {
                  onChange(formatIso(viewYear, viewMonth, 15));
                }
                setIsOpen(false);
              }}
              className="btn-indigo inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className={`w-full max-w-full min-w-0 ${className}`}>
      {label && (
        <label
          htmlFor={uid}
          className="block text-xs font-semibold text-[#1d1d1f] mb-1 truncate"
        >
          {label}
        </label>
      )}

      <button
        id={uid}
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          if (!isOpen) {
            updatePopoverPosition();
          }
          setIsOpen((prev) => !prev);
        }}
        className={`w-full max-w-full min-w-0 rounded-xl editorial-input px-3 py-2 text-sm text-left flex items-center justify-between gap-2 cursor-pointer transition ${
          isOpen
            ? "bg-white border-indigo-500 ring-3 ring-indigo-500/15"
            : ""
        }`}
      >
        <span
          className={`truncate min-w-0 ${
            displayLabel
              ? "text-[#1d1d1f] font-medium"
              : "text-[#6e6e73] font-normal"
          }`}
        >
          {displayLabel || placeholder}
        </span>
        <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
      </button>

      {mounted && popoverContent ? createPortal(popoverContent, document.body) : null}
    </div>
  );
}

export default FullCalendarDatePicker;
