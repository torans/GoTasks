import React, { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { DateSummary } from "../types";
import {
  addDays,
  buildDateStrip,
  formatDisplayDateCn,
  getDayNumber,
  getMonthCalendarCells,
  getWeekdayShort,
  parseDateStr,
} from "../utils/date";

interface DateStripProps {
  todayStr: string;
  selectedDate: string;
  summaries: Record<string, DateSummary>;
  isDark: boolean;
  isLocked: boolean;
  onSelectDate: (date: string) => void;
  onLoadMonthSummaries: (year: number, monthIndex: number) => void;
}

export const DateStrip: React.FC<DateStripProps> = ({
  todayStr,
  selectedDate,
  summaries,
  isDark,
  isLocked,
  onSelectDate,
  onLoadMonthSummaries,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const initialDate = parseDateStr(selectedDate);
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const popoverRef = useRef<HTMLDivElement>(null);

  const stripDates = buildDateStrip(selectedDate, todayStr);

  useEffect(() => {
    if (calendarOpen) {
      const d = parseDateStr(selectedDate);
      setCalYear(d.getFullYear());
      setCalMonth(d.getMonth());
      onLoadMonthSummaries(d.getFullYear(), d.getMonth());
    }
  }, [calendarOpen, selectedDate, onLoadMonthSummaries]);

  useEffect(() => {
    if (!calendarOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [calendarOpen]);

  const changeMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
    onLoadMonthSummaries(next.getFullYear(), next.getMonth());
  };

  const monthCells = getMonthCalendarCells(calYear, calMonth);

  const renderDot = (summary?: DateSummary) => {
    if (!summary) return <span className="w-1 h-1 rounded-full opacity-0" />;
    if (summary.highPendingCount > 0) {
      return <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="有高优待办" />;
    }
    if (summary.pendingCount > 0) {
      return <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="有待办" />;
    }
    if (summary.completedCount > 0) {
      return <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="已全部完成" />;
    }
    if (summary.rolledCount > 0) {
      return <span className="w-1.5 h-1.5 rounded-full bg-slate-400/70" title="已顺延" />;
    }
    return <span className="w-1 h-1 rounded-full opacity-0" />;
  };

  return (
    <div className="relative px-4 pt-2.5 pb-2" ref={popoverRef}>
      {/* 当前日期总览标题 + 前后日微调 + 历史日历 */}
      <div className="flex items-center justify-between mb-1.5">
        <div
          data-tauri-drag-region={isLocked ? undefined : "deep"}
          className={`flex-1 flex items-center gap-1.5 min-w-0 ${
            isLocked ? "" : "cursor-grab active:cursor-grabbing"
          }`}
        >
          <span
            className={`text-[12px] font-semibold truncate ${
              selectedDate === todayStr
                ? isDark
                  ? "text-white"
                  : "text-slate-900"
                : isDark
                ? "text-amber-300"
                : "text-amber-700"
            }`}
          >
            {formatDisplayDateCn(selectedDate, todayStr)}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            title="前一天"
            className={`p-1 rounded-md transition cursor-pointer ${
              isDark
                ? "text-slate-400 hover:bg-white/10 hover:text-slate-100"
                : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            title="后一天"
            className={`p-1 rounded-md transition cursor-pointer ${
              isDark
                ? "text-slate-400 hover:bg-white/10 hover:text-slate-100"
                : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCalendarOpen((v) => !v)}
            title="查看历史任意日期日历"
            className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] transition cursor-pointer ${
              calendarOpen
                ? "bg-blue-500/25 text-blue-400"
                : isDark
                ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
                : "text-slate-600 hover:bg-slate-900/10 hover:text-slate-900"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>日历</span>
          </button>
        </div>
      </div>

      {/* 7天时间轴条（以当日为中心） */}
      <div className="grid grid-cols-7 gap-1">
        {stripDates.map((date) => {
          const isSelected = date === selectedDate;
          const isToday = date === todayStr;
          const summary = summaries[date];

          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDate(date)}
              className={`flex flex-col items-center py-1 rounded-lg transition cursor-pointer relative ${
                isSelected
                  ? "bg-blue-500 text-white shadow-sm"
                  : isToday
                  ? isDark
                    ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/40 hover:bg-blue-500/25"
                    : "bg-blue-500/10 text-blue-600 ring-1 ring-blue-500/35 hover:bg-blue-500/20"
                  : isDark
                  ? "text-slate-300 hover:bg-white/8"
                  : "text-slate-700 hover:bg-slate-900/6"
              }`}
            >
              <span
                className={`text-[9.5px] leading-tight ${
                  isSelected
                    ? "text-blue-100"
                    : isToday
                    ? "font-semibold"
                    : isDark
                    ? "text-slate-400"
                    : "text-slate-500"
                }`}
              >
                {isToday ? "今" : getWeekdayShort(date).replace("周", "")}
              </span>
              <span className="text-[12.5px] font-semibold leading-tight mt-0.5">
                {getDayNumber(date)}
              </span>
              <div className="mt-0.5 h-1.5 flex items-center justify-center">
                {renderDot(summary)}
              </div>
            </button>
          );
        })}
      </div>

      {/* 月份历史日历弹出面板 */}
      {calendarOpen && (
        <div
          className={`absolute left-3 right-3 top-full mt-1.5 z-40 rounded-xl p-3 shadow-2xl border backdrop-blur-xl ${
            isDark
              ? "bg-slate-900/95 border-white/15 text-slate-100"
              : "bg-white/95 border-slate-200 text-slate-800"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className={`p-1 rounded-md cursor-pointer ${
                isDark ? "hover:bg-white/10" : "hover:bg-slate-100"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold">
                {calYear}年 {calMonth + 1}月
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelectDate(todayStr);
                  setCalendarOpen(false);
                }}
                className="text-[10.5px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 cursor-pointer"
              >
                今天
              </button>
            </div>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className={`p-1 rounded-md cursor-pointer ${
                isDark ? "hover:bg-white/10" : "hover:bg-slate-100"
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] mb-1 opacity-60">
            {["日", "一", "二", "三", "四", "五", "六"].map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {monthCells.map((cellDate, idx) => {
              if (!cellDate) return <div key={`empty-${idx}`} className="h-7" />;
              const isSel = cellDate === selectedDate;
              const isTod = cellDate === todayStr;
              const sum = summaries[cellDate];
              return (
                <button
                  key={cellDate}
                  type="button"
                  onClick={() => {
                    onSelectDate(cellDate);
                    setCalendarOpen(false);
                  }}
                  className={`h-7 rounded-md flex flex-col items-center justify-center text-[11px] transition cursor-pointer ${
                    isSel
                      ? "bg-blue-500 text-white font-semibold"
                      : isTod
                      ? isDark
                        ? "ring-1 ring-blue-400/60 text-blue-300 font-semibold hover:bg-white/10"
                        : "ring-1 ring-blue-500/50 text-blue-600 font-semibold hover:bg-slate-100"
                      : isDark
                      ? "hover:bg-white/10 text-slate-200"
                      : "hover:bg-slate-100 text-slate-700"
                  }`}
                >
                  <span className="leading-none">{getDayNumber(cellDate)}</span>
                  <span className="mt-0.5 h-1 flex items-center">
                    {renderDot(sum)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-center gap-3 text-[10px] opacity-75">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              有高优待办
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              有待办
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              全清
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
