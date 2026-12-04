const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function getLocalTodayStr(): string {
  const d = new Date();
  return formatDateStr(d);
}

export function formatDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateStr: string, delta: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return formatDateStr(d);
}

export function getDayNumber(dateStr: string): number {
  return parseDateStr(dateStr).getDate();
}

export function getWeekdayShort(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return WEEKDAYS[d.getDay()];
}

export function formatMonthDay(dateStr: string): string {
  const [, m, d] = dateStr.split("-");
  return `${Number(m)}-${Number(d)}`;
}

export function diffDays(fromDateStr: string, toDateStr: string): number {
  const from = parseDateStr(fromDateStr).getTime();
  const to = parseDateStr(toDateStr).getTime();
  return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

export function formatDisplayDateCn(dateStr: string, todayStr: string): string {
  const d = parseDateStr(dateStr);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const wk = WEEKDAYS[d.getDay()];
  if (dateStr === todayStr) return `${m}月${day}日 · ${wk} · 今天`;
  if (dateStr === addDays(todayStr, -1)) return `${m}月${day}日 · ${wk} · 昨天`;
  if (dateStr === addDays(todayStr, 1)) return `${m}月${day}日 · ${wk} · 明天`;
  return `${d.getFullYear()}年${m}月${day}日 · ${wk}`;
}

/**
 * 构建以当日（或所选日期当周）为中心的 7 天日期轴：
 * 若 selectedDate 在 [today-5, today+1] 范围内，则稳定展示 [today-5 ... today+1]，突出“以当日为中心”；
 * 否则展示以 selectedDate 为中心的 [selected-3 ... selected+3]。
 */
export function buildDateStrip(selectedDate: string, todayStr: string): string[] {
  const minWindow = addDays(todayStr, -5);
  const maxWindow = addDays(todayStr, 1);
  if (selectedDate >= minWindow && selectedDate <= maxWindow) {
    return Array.from({ length: 7 }, (_, i) => addDays(todayStr, i - 5));
  }
  return Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i - 3));
}

export function getMonthCalendarCells(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(formatDateStr(new Date(year, monthIndex, d)));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}
