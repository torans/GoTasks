export type PriorityLevel = 1 | 2 | 3;

export interface TaskItem {
  id: number;
  title: string;
  note: string;
  taskDate: string;
  priority: PriorityLevel;
  sortOrder: number;
  status: number; // 0: pending, 1: completed, 2: rolled over
  sourceDate: string | null;
  rolledToDate: string | null;
  createdAt: number;
  completedAt: number | null;
  updatedAt: number;
}

export interface DateSummary {
  date: string;
  pendingCount: number;
  completedCount: number;
  rolledCount: number;
  highPendingCount: number;
}

export type WindowMode = "desktop" | "normal" | "topmost";

export interface AppSettings {
  theme: "dark" | "light";
  windowMode: WindowMode;
  isLocked: boolean;
  isCollapsed: boolean;
  autoRollover: boolean;
  showEmptyGroups: boolean;
  globalShortcut: string;
  opacity: number;
  windowX: number | null;
  windowY: number | null;
  windowWidth: number | null;
  windowHeight: number | null;
}

export interface RolloverResult {
  rolledCount: number;
  targetDate: string;
  tasks: TaskItem[];
}

export interface PriorityMeta {
  level: PriorityLevel;
  label: string;
  shortLabel: string;
  hint: string;
  barColor: string;
  dotColor: string;
  badgeBgDark: string;
  badgeTextDark: string;
  badgeBgLight: string;
  badgeTextLight: string;
  cardTintDark: string;
  cardTintLight: string;
}

export const PRIORITY_META: Record<PriorityLevel, PriorityMeta> = {
  1: {
    level: 1,
    label: "高优先级",
    shortLabel: "高",
    hint: "紧急重要 · 优先推进",
    barColor: "#FF4D4F",
    dotColor: "#FF4D4F",
    badgeBgDark: "rgba(255, 77, 79, 0.18)",
    badgeTextDark: "#FF8585",
    badgeBgLight: "rgba(255, 77, 79, 0.12)",
    badgeTextLight: "#DC2626",
    cardTintDark: "rgba(255, 77, 79, 0.08)",
    cardTintLight: "rgba(255, 77, 79, 0.05)",
  },
  2: {
    level: 2,
    label: "中优先级",
    shortLabel: "中",
    hint: "重要待办 · 稳步完成",
    barColor: "#FA8C16",
    dotColor: "#FA8C16",
    badgeBgDark: "rgba(250, 140, 22, 0.18)",
    badgeTextDark: "#FFB25B",
    badgeBgLight: "rgba(250, 140, 22, 0.12)",
    badgeTextLight: "#D97706",
    cardTintDark: "rgba(250, 140, 22, 0.06)",
    cardTintLight: "rgba(250, 140, 22, 0.04)",
  },
  3: {
    level: 3,
    label: "低优先级",
    shortLabel: "低",
    hint: "日常琐事 · 顺手处理",
    barColor: "#3B82F6",
    dotColor: "#3B82F6",
    badgeBgDark: "rgba(59, 130, 246, 0.18)",
    badgeTextDark: "#7BB2FF",
    badgeBgLight: "rgba(59, 130, 246, 0.12)",
    badgeTextLight: "#2563EB",
    cardTintDark: "rgba(59, 130, 246, 0.05)",
    cardTintLight: "rgba(59, 130, 246, 0.035)",
  },
};
