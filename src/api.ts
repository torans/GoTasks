import { invoke } from "@tauri-apps/api/core";
import type {
  AppSettings,
  DateSummary,
  PriorityLevel,
  RolloverResult,
  TaskItem,
} from "./types";

export const isTauriRuntime = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function getTodayDate(): Promise<string> {
  return invoke<string>("get_today_date");
}

export async function getTasksByDate(date: string): Promise<TaskItem[]> {
  return invoke<TaskItem[]>("get_tasks_by_date", { date });
}

export async function searchTasks(query: string): Promise<TaskItem[]> {
  return invoke<TaskItem[]>("search_tasks", { query });
}

export async function getDateSummaries(
  startDate: string,
  endDate: string
): Promise<DateSummary[]> {
  return invoke<DateSummary[]>("get_date_summaries", { startDate, endDate });
}

export async function createTask(input: {
  title: string;
  note?: string;
  taskDate: string;
  priority: PriorityLevel;
}): Promise<TaskItem> {
  return invoke<TaskItem>("create_task", { input });
}

export async function updateTask(input: {
  id: number;
  title?: string;
  note?: string;
  priority?: PriorityLevel;
  status?: number;
}): Promise<TaskItem> {
  return invoke<TaskItem>("update_task", { input });
}

export async function deleteTask(id: number): Promise<void> {
  return invoke<void>("delete_task", { id });
}

export async function restoreTask(id: number): Promise<TaskItem> {
  return invoke<TaskItem>("restore_task", { id });
}

export async function clearCompletedTasks(date: string): Promise<number> {
  return invoke<number>("clear_completed_tasks", { date });
}

export async function reorderTasks(
  items: Array<{ id: number; priority: PriorityLevel; sortOrder: number }>
): Promise<void> {
  return invoke<void>("reorder_tasks", { items });
}

export async function rolloverUnfinished(params: {
  targetDate?: string;
  fromDate?: string;
  singleTaskId?: number;
}): Promise<RolloverResult> {
  return invoke<RolloverResult>("rollover_unfinished", params);
}

export async function getPendingHistoryCount(today?: string): Promise<number> {
  return invoke<number>("get_pending_history_count", { today });
}

export async function getSettings(): Promise<AppSettings> {
  return invoke<AppSettings>("get_settings");
}

export async function updateSettings(settings: AppSettings): Promise<AppSettings> {
  return invoke<AppSettings>("update_settings", { settings });
}

export async function toggleCollapseWindow(collapsed: boolean): Promise<AppSettings> {
  return invoke<AppSettings>("toggle_collapse_window", { collapsed });
}

export async function saveWindowGeometry(): Promise<void> {
  return invoke<void>("save_window_geometry");
}

export async function getAutostart(): Promise<boolean> {
  return invoke<boolean>("get_autostart");
}

export async function setAutostart(enabled: boolean): Promise<boolean> {
  return invoke<boolean>("set_autostart", { enabled });
}

export async function getDbInfo(): Promise<string> {
  return invoke<string>("get_db_info");
}

export async function openDataFolder(): Promise<void> {
  return invoke<void>("open_data_folder");
}

export async function exportTasksMarkdown(): Promise<string> {
  return invoke<string>("export_tasks_markdown");
}

export async function exportTasksJson(): Promise<string> {
  return invoke<string>("export_tasks_json");
}

export async function importTasksJson(jsonStr: string): Promise<number> {
  return invoke<number>("import_tasks_json", { jsonStr });
}

export async function updateGlobalShortcut(shortcutStr: string): Promise<AppSettings> {
  return invoke<AppSettings>("update_global_shortcut", { shortcutStr });
}
