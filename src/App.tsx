import React, { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ArrowRightCircle, CalendarArrowUp, History, RotateCcw } from "lucide-react";
import {
  clearCompletedTasks,
  createTask,
  deleteTask,
  getDateSummaries,
  getPendingHistoryCount,
  getSettings,
  getTasksByDate,
  getTodayDate,
  isTauriRuntime,
  reorderTasks,
  restoreTask,
  rolloverUnfinished,
  saveWindowGeometry,
  toggleCollapseWindow,
  updateSettings,
  updateTask,
} from "./api";
import { DateStrip } from "./components/DateStrip";
import { HeaderBar } from "./components/HeaderBar";
import { PriorityBoard } from "./components/PriorityBoard";
import { QuickAddInput } from "./components/QuickAddInput";
import { SearchModal } from "./components/SearchModal";
import { SettingsModal } from "./components/SettingsModal";
import type {
  AppSettings,
  DateSummary,
  PriorityLevel,
  TaskItem,
  WindowMode,
} from "./types";
import { addDays, formatMonthDay, getLocalTodayStr } from "./utils/date";

const DEFAULT_SETTINGS: AppSettings = {
  theme: "dark",
  windowMode: "normal",
  isLocked: false,
  isCollapsed: false,
  autoRollover: true,
  showEmptyGroups: false,
  globalShortcut: "Alt+Shift+L",
  opacity: 0.94,
  windowX: null,
  windowY: null,
  windowWidth: 388,
  windowHeight: 680,
};

interface UndoActionState {
  type: "delete" | "complete";
  task: TaskItem;
}

export const App: React.FC = () => {
  const [todayStr, setTodayStr] = useState<string>(getLocalTodayStr());
  const [selectedDate, setSelectedDate] = useState<string>(getLocalTodayStr());
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [summaries, setSummaries] = useState<Record<string, DateSummary>>({});
  const [pendingHistoryCount, setPendingHistoryCount] = useState<number>(0);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<UndoActionState | null>(null);
  const [confirmPostpone, setConfirmPostpone] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const postponeTimerRef = useRef<number | null>(null);
  const todayRef = useRef(todayStr);
  const selectedRef = useRef(selectedDate);
  todayRef.current = todayStr;
  selectedRef.current = selectedDate;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  const loadSummariesRange = useCallback(async (start: string, end: string) => {
    try {
      const list = await getDateSummaries(start, end);
      setSummaries((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          if (key >= start && key <= end) {
            delete next[key];
          }
        }
        for (const item of list) {
          next[item.date] = item;
        }
        return next;
      });
    } catch {
      // ignore
    }
  }, []);

  const loadMonthSummaries = useCallback(
    async (year: number, monthIndex: number) => {
      const start = `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`;
      const lastDay = new Date(year, monthIndex + 1, 0).getDate();
      const end = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
      await loadSummariesRange(start, end);
    },
    [loadSummariesRange]
  );

  const refreshViewData = useCallback(
    async (targetDate: string, currentToday: string) => {
      const [taskList, histCount] = await Promise.all([
        getTasksByDate(targetDate),
        getPendingHistoryCount(currentToday),
      ]);
      setTasks(taskList);
      setPendingHistoryCount(histCount);
      await loadSummariesRange(addDays(currentToday, -14), addDays(currentToday, 7));
      if (targetDate < addDays(currentToday, -14) || targetDate > addDays(currentToday, 7)) {
        await loadSummariesRange(addDays(targetDate, -7), addDays(targetDate, 7));
      }
    },
    [loadSummariesRange]
  );

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (!isTauriRuntime()) return;
      try {
        const [today, loadedSettings] = await Promise.all([
          getTodayDate(),
          getSettings(),
        ]);
        if (!mounted) return;
        setTodayStr(today);
        setSelectedDate(today);
        setSettings({ ...DEFAULT_SETTINGS, ...loadedSettings });

        if (loadedSettings.autoRollover) {
          const res = await rolloverUnfinished({ targetDate: today });
          if (mounted && res.rolledCount > 0) {
            showToast(`已自动将过往 ${res.rolledCount} 项未完成任务顺延到今天`);
          }
        }
        if (mounted) {
          await refreshViewData(today, today);
        }
      } catch (err) {
        if (mounted) showToast(`初始化失败: ${String(err)}`);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [refreshViewData, showToast]);

  // 跨午夜自动检测与切换
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const localNow = getLocalTodayStr();
      if (localNow !== todayRef.current) {
        const prevToday = todayRef.current;
        setTodayStr(localNow);
        if (selectedRef.current === prevToday) {
          setSelectedDate(localNow);
        }
        if (settings.autoRollover) {
          const res = await rolloverUnfinished({ targetDate: localNow }).catch(() => null);
          if (res && res.rolledCount > 0) {
            showToast(`已跨入新的一天，自动顺延 ${res.rolledCount} 项未完成任务`);
          }
        }
        await refreshViewData(
          selectedRef.current === prevToday ? localNow : selectedRef.current,
          localNow
        );
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [settings.autoRollover, refreshViewData, showToast]);

  // 窗口内快捷搜索 Cmd/Ctrl + F
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Tauri 事件监听（托盘回到今天、托盘切换层级、窗口几何记忆）
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const unlisteners: Array<() => void> = [];
    let geoTimer: number | null = null;

    listen("tray-goto-today", async () => {
      const nowToday = await getTodayDate();
      setTodayStr(nowToday);
      setSelectedDate(nowToday);
      await refreshViewData(nowToday, nowToday);
    }).then((fn) => unlisteners.push(fn));

    listen<string>("tray-window-mode", (event) => {
      const mode = event.payload as WindowMode;
      setSettings((prev) => ({ ...prev, windowMode: mode }));
    }).then((fn) => unlisteners.push(fn));

    listen("window-geometry-changed", () => {
      if (geoTimer) window.clearTimeout(geoTimer);
      geoTimer = window.setTimeout(() => {
        saveWindowGeometry().catch(() => {});
      }, 450);
    }).then((fn) => unlisteners.push(fn));

    return () => {
      unlisteners.forEach((fn) => fn());
      if (geoTimer) window.clearTimeout(geoTimer);
    };
  }, [refreshViewData]);

  const handleSelectDate = async (date: string) => {
    setSelectedDate(date);
    await refreshViewData(date, todayStr);
  };

  const handleAddTask = async (title: string, priority: PriorityLevel, note: string) => {
    await createTask({
      title,
      note,
      taskDate: selectedDate,
      priority,
    });
    await refreshViewData(selectedDate, todayStr);
  };

  const handleToggleDone = async (task: TaskItem) => {
    const nextStatus = task.status === 1 ? 0 : 1;
    await updateTask({ id: task.id, status: nextStatus });
    if (nextStatus === 1) {
      setUndoAction({ type: "complete", task });
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoAction(null);
      }, 4500);
    } else {
      showToast("已恢复为未完成待办");
    }
    await refreshViewData(selectedDate, todayStr);
  };

  const handleRestoreToPriority = async (
    taskId: number,
    targetPriority: PriorityLevel,
    updates: Array<{ id: number; priority: PriorityLevel; sortOrder: number }>
  ) => {
    await updateTask({ id: taskId, status: 0, priority: targetPriority });
    if (updates.length > 0) {
      await reorderTasks(updates);
    }
    showToast("已拖回未完成列表");
    await refreshViewData(selectedDate, todayStr);
  };

  const handleCyclePriority = async (task: TaskItem) => {
    const nextPrio: PriorityLevel = task.priority === 1 ? 2 : task.priority === 2 ? 3 : 1;
    await updateTask({ id: task.id, priority: nextPrio });
    await refreshViewData(selectedDate, todayStr);
  };

  const handleUpdateContent = async (id: number, title: string, note: string) => {
    await updateTask({ id, title, note });
    await refreshViewData(selectedDate, todayStr);
  };

  const handleDeleteTask = async (task: TaskItem) => {
    await deleteTask(task.id);
    setUndoAction({ type: "delete", task });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoAction(null);
    }, 4500);
    await refreshViewData(selectedDate, todayStr);
  };

  const handleUndoAction = async () => {
    if (!undoAction) return;
    const action = undoAction;
    setUndoAction(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    if (action.type === "delete") {
      await restoreTask(action.task.id);
      showToast("已无损恢复删除的任务");
    } else {
      await updateTask({ id: action.task.id, status: 0 });
      showToast("已撤销完成，恢复为待办");
    }
    await refreshViewData(selectedDate, todayStr);
  };

  const handleClearCompleted = async () => {
    const count = await clearCompletedTasks(selectedDate);
    await refreshViewData(selectedDate, todayStr);
    if (count > 0) showToast(`已清空 ${count} 项已完成任务`);
  };

  const handleRolloverAll = async (fromDate?: string) => {
    const res = await rolloverUnfinished({
      targetDate: todayStr,
      fromDate,
    });
    if (res.rolledCount > 0) {
      showToast(`已顺延 ${res.rolledCount} 项未完成任务到今日`);
      setSelectedDate(todayStr);
      await refreshViewData(todayStr, todayStr);
    } else {
      showToast("没有需要顺延的未完成任务");
    }
  };

  const handleRolloverSingle = async (task: TaskItem) => {
    const res = await rolloverUnfinished({
      targetDate: todayStr,
      singleTaskId: task.id,
    });
    if (res.rolledCount > 0) {
      showToast(`已将「${task.title}」顺延到今日`);
      await refreshViewData(selectedDate, todayStr);
    }
  };

  const handlePostponeSingle = async (task: TaskItem) => {
    const nextDayStr = addDays(task.taskDate, 1);
    const res = await rolloverUnfinished({
      targetDate: nextDayStr,
      singleTaskId: task.id,
    });
    if (res.rolledCount > 0) {
      showToast(`已将「${task.title}」推迟至 ${formatMonthDay(nextDayStr)}`);
      await refreshViewData(selectedDate, todayStr);
    }
  };

  const handlePostponeAllToTomorrow = async () => {
    if (!confirmPostpone) {
      setConfirmPostpone(true);
      if (postponeTimerRef.current) window.clearTimeout(postponeTimerRef.current);
      postponeTimerRef.current = window.setTimeout(() => {
        setConfirmPostpone(false);
      }, 3000);
      return;
    }
    setConfirmPostpone(false);
    if (postponeTimerRef.current) window.clearTimeout(postponeTimerRef.current);

    const tomorrowStr = addDays(todayStr, 1);
    const res = await rolloverUnfinished({
      targetDate: tomorrowStr,
      fromDate: selectedDate,
    });
    if (res.rolledCount > 0) {
      showToast(`已将 ${res.rolledCount} 项待办全部推迟至明天 (${formatMonthDay(tomorrowStr)})`);
      await refreshViewData(selectedDate, todayStr);
    }
  };

  const handlePersistReorder = async (
    updates: Array<{ id: number; priority: PriorityLevel; sortOrder: number }>
  ) => {
    await reorderTasks(updates);
    await refreshViewData(selectedDate, todayStr);
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    const saved = await updateSettings(next);
    setSettings({ ...DEFAULT_SETTINGS, ...saved });
  };

  const handleCycleWindowMode = async () => {
    const order: WindowMode[] = ["desktop", "normal", "topmost"];
    const nextMode = order[(order.indexOf(settings.windowMode) + 1) % order.length];
    await handleUpdateSettings({ ...settings, windowMode: nextMode });
    const labelMap: Record<WindowMode, string> = {
      desktop: "已切换为：桌面贴合模式（置于底层）",
      normal: "已切换为：普通窗口模式",
      topmost: "已切换为：永远置顶模式",
    };
    showToast(labelMap[nextMode]);
  };

  const handleToggleLock = async () => {
    const nextLocked = !settings.isLocked;
    await handleUpdateSettings({ ...settings, isLocked: nextLocked });
    showToast(nextLocked ? "已锁定桌面组件位置" : "已解锁位置，可拖拽标题栏移动");
  };

  const handleToggleCollapse = async () => {
    const next = await toggleCollapseWindow(!settings.isCollapsed);
    setSettings({ ...DEFAULT_SETTINGS, ...next });
  };

  const handleHideToTray = async () => {
    if (isTauriRuntime()) {
      await getCurrentWindow().hide();
    }
  };

  const isDark = settings.theme === "dark";
  const isViewingToday = selectedDate === todayStr;
  const isPastDate = selectedDate < todayStr;
  const pendingTasks = tasks.filter((t) => t.status === 0);
  const highCount = pendingTasks.filter((t) => t.priority === 1).length;

  const surfaceStyle: React.CSSProperties = {
    backgroundColor: isDark
      ? `rgba(17, 22, 36, ${settings.opacity})`
      : `rgba(250, 252, 255, ${settings.opacity})`,
  };

  return (
    <div className="w-full h-full p-2 box-border">
      <div
        style={surfaceStyle}
        className={`relative w-full h-full rounded-2xl border flex flex-col overflow-hidden backdrop-blur-2xl shadow-2xl transition-colors ${
          isDark
            ? "border-white/15 text-slate-100"
            : "border-slate-900/12 text-slate-800"
        }`}
      >
        <HeaderBar
          settings={settings}
          pendingCount={pendingTasks.length}
          highCount={highCount}
          isViewingToday={isViewingToday}
          onToggleLock={handleToggleLock}
          onCycleWindowMode={handleCycleWindowMode}
          onToggleCollapse={handleToggleCollapse}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onHideToTray={handleHideToTray}
          onBackToToday={() => handleSelectDate(todayStr)}
        />

        {!settings.isCollapsed && (
          <>
            <DateStrip
              todayStr={todayStr}
              selectedDate={selectedDate}
              summaries={summaries}
              isDark={isDark}
              isLocked={settings.isLocked}
              onSelectDate={handleSelectDate}
              onLoadMonthSummaries={loadMonthSummaries}
            />

            {/* 历史视图提醒条 / 今日一键顺延提示条 */}
            {isPastDate ? (
              <div
                className={`mx-4 mb-2 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px] border ${
                  isDark
                    ? "bg-amber-500/12 border-amber-500/25 text-amber-200"
                    : "bg-amber-500/10 border-amber-500/25 text-amber-800"
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <History className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">
                    {pendingTasks.length > 0
                      ? `${formatMonthDay(selectedDate)} 有 ${pendingTasks.length} 项未完成`
                      : `正在查看 ${formatMonthDay(selectedDate)} 历史任务`}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {pendingTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleRolloverAll(selectedDate)}
                      className="px-2 py-0.5 rounded-md bg-amber-500 text-white font-medium hover:bg-amber-600 transition cursor-pointer"
                    >
                      一键顺延今日
                    </button>
                  )}
                </div>
              </div>
            ) : (
              isViewingToday &&
              pendingHistoryCount > 0 && (
                <div
                  className={`mx-4 mb-2 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px] border ${
                    isDark
                      ? "bg-indigo-500/14 border-indigo-400/25 text-indigo-200"
                      : "bg-indigo-500/10 border-indigo-500/25 text-indigo-800"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ArrowRightCircle className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                    <span className="truncate">
                      昨日及过往尚有 <b>{pendingHistoryCount}</b> 项未完成
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRolloverAll()}
                    className="px-2 py-0.5 rounded-md bg-indigo-500 text-white font-medium hover:bg-indigo-600 transition cursor-pointer shrink-0"
                  >
                    一键顺延
                  </button>
                </div>
              )
            )}

            <QuickAddInput
              selectedDate={selectedDate}
              todayStr={todayStr}
              isDark={isDark}
              onAddTask={handleAddTask}
              onToast={showToast}
            />

            <PriorityBoard
              tasks={tasks}
              isDark={isDark}
              isLocked={settings.isLocked}
              isPastDate={isPastDate}
              isToday={isViewingToday}
              showEmptyGroups={settings.showEmptyGroups}
              onToggleDone={handleToggleDone}
              onRestoreToPriority={handleRestoreToPriority}
              onCyclePriority={handleCyclePriority}
              onUpdateContent={handleUpdateContent}
              onDelete={handleDeleteTask}
              onClearCompleted={handleClearCompleted}
              onRolloverSingle={handleRolloverSingle}
              onPostponeSingle={handlePostponeSingle}
              onPersistReorder={handlePersistReorder}
            />
          </>
        )}

        {/* 底部极简状态条（非收起时） */}
        {!settings.isCollapsed && (
          <div
            className={`px-4 py-2 text-[10.5px] flex items-center justify-between border-t ${
              isDark
                ? "border-white/8 text-slate-400"
                : "border-slate-900/8 text-slate-500"
            }`}
          >
            <span
              data-tauri-drag-region={settings.isLocked ? undefined : "deep"}
              className={settings.isLocked ? "" : "flex-1 cursor-grab active:cursor-grabbing"}
            >
              待办 <b className={isDark ? "text-slate-200" : "text-slate-800"}>{pendingTasks.length}</b> 项
              {highCount > 0 ? ` · 高优 ${highCount}` : ""}
            </span>

            {isViewingToday && pendingTasks.length > 0 ? (
              <button
                type="button"
                onClick={handlePostponeAllToTomorrow}
                title="将今日剩余待办一键批量顺延到明天"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition cursor-pointer font-medium ${
                  confirmPostpone
                    ? "bg-amber-500 text-white hover:bg-amber-600"
                    : isDark
                    ? "text-slate-300 hover:bg-white/10"
                    : "text-slate-600 hover:bg-slate-900/8"
                }`}
              >
                <CalendarArrowUp className="w-3 h-3" />
                <span>
                  {confirmPostpone ? `确认推迟 ${pendingTasks.length} 项到明天?` : "全部推迟到明天"}
                </span>
              </button>
            ) : (
              <span className="opacity-75">拖拽手柄可跨级调整 · ⌘/Ctrl+F 搜索</span>
            )}
          </div>
        )}
      </div>

      {/* 撤销操作浮动条（误删 / 误勾选完成） */}
      {undoAction && (
        <div className="fixed bottom-12 left-4 right-4 z-40 flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/95 text-slate-100 border border-white/15 shadow-xl text-xs backdrop-blur-md">
          <span className="truncate mr-2">
            {undoAction.type === "delete"
              ? `已删除「${undoAction.task.title}」`
              : `已完成「${undoAction.task.title}」`}
          </span>
          <button
            type="button"
            onClick={handleUndoAction}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500 text-white font-medium hover:bg-blue-600 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            撤销
          </button>
        </div>
      )}

      {/* 轻提示 Toast */}
      {toastMsg && !undoAction && (
        <div className="fixed bottom-12 left-4 right-4 z-40 text-center pointer-events-none">
          <span className="inline-block px-3 py-1.5 rounded-xl bg-slate-900/92 text-slate-100 border border-white/15 shadow-lg text-[11.5px] backdrop-blur-md">
            {toastMsg}
          </span>
        </div>
      )}

      <SearchModal
        open={searchOpen}
        isDark={isDark}
        todayStr={todayStr}
        onClose={() => setSearchOpen(false)}
        onJumpToDate={handleSelectDate}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onChangeSettings={handleUpdateSettings}
        onSyncSettings={(next) => setSettings({ ...DEFAULT_SETTINGS, ...next })}
        onRefreshTasks={() => refreshViewData(selectedDate, todayStr)}
        onToast={showToast}
      />
    </div>
  );
};

export default App;
