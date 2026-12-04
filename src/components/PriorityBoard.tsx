import React, { useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CheckCircle2, ChevronDown, ChevronRight, Sparkles, Trash2 } from "lucide-react";
import { PRIORITY_META, type PriorityLevel, type TaskItem } from "../types";
import { TaskCard } from "./TaskCard";

interface PriorityBoardProps {
  tasks: TaskItem[];
  isDark: boolean;
  isLocked: boolean;
  isPastDate: boolean;
  isToday: boolean;
  showEmptyGroups: boolean;
  onToggleDone: (task: TaskItem) => void;
  onRestoreToPriority: (
    taskId: number,
    targetPriority: PriorityLevel,
    updates: Array<{ id: number; priority: PriorityLevel; sortOrder: number }>
  ) => Promise<void>;
  onCyclePriority: (task: TaskItem) => void;
  onUpdateContent: (id: number, title: string, note: string) => Promise<void>;
  onDelete: (task: TaskItem) => void;
  onClearCompleted: () => void;
  onRolloverSingle: (task: TaskItem) => void;
  onPostponeSingle: (task: TaskItem) => void;
  onPersistReorder: (
    updates: Array<{ id: number; priority: PriorityLevel; sortOrder: number }>
  ) => Promise<void>;
}

interface PrioritySectionProps {
  priority: PriorityLevel;
  tasks: TaskItem[];
  isDark: boolean;
  isDraggingAny: boolean;
  isCollapsed: boolean;
  showEmptyGroups: boolean;
  isPastDate: boolean;
  onToggleCollapse: () => void;
  onToggleDone: (task: TaskItem) => void;
  onCyclePriority: (task: TaskItem) => void;
  onUpdateContent: (id: number, title: string, note: string) => Promise<void>;
  onDelete: (task: TaskItem) => void;
  onRolloverSingle: (task: TaskItem) => void;
  onPostponeSingle: (task: TaskItem) => void;
}

const PrioritySection: React.FC<PrioritySectionProps> = ({
  priority,
  tasks,
  isDark,
  isDraggingAny,
  isCollapsed,
  showEmptyGroups,
  isPastDate,
  onToggleCollapse,
  onToggleDone,
  onCyclePriority,
  onUpdateContent,
  onDelete,
  onRolloverSingle,
  onPostponeSingle,
}) => {
  const meta = PRIORITY_META[priority];
  const droppableId = `group-${priority}`;
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { type: "group", priority },
  });

  if (tasks.length === 0 && !isDraggingAny && !showEmptyGroups) {
    return null;
  }

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl transition-colors ${
        isOver
          ? isDark
            ? "bg-white/[0.06] ring-1 ring-blue-400/50 p-1.5"
            : "bg-blue-500/[0.06] ring-1 ring-blue-500/40 p-1.5"
          : ""
      }`}
    >
      {/* 可点击折叠的分组标头（折叠时依然支持拖拽投放） */}
      <button
        type="button"
        onClick={onToggleCollapse}
        title={isCollapsed ? `展开${meta.label}` : `折叠${meta.label}`}
        className={`w-full flex items-center justify-between px-1.5 py-1 rounded-lg transition cursor-pointer ${
          isCollapsed ? "mb-0" : "mb-1"
        } ${
          isDark ? "hover:bg-white/[0.05]" : "hover:bg-slate-900/[0.04]"
        }`}
      >
        <div className="flex items-center gap-1.5">
          {isCollapsed ? (
            <ChevronRight
              className={`w-3 h-3 ${isDark ? "text-slate-400" : "text-slate-500"}`}
            />
          ) : (
            <ChevronDown
              className={`w-3 h-3 ${isDark ? "text-slate-400" : "text-slate-500"}`}
            />
          )}
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: meta.dotColor }}
          />
          <span
            className="text-[11px] font-semibold tracking-wide"
            style={{ color: isDark ? meta.badgeTextDark : meta.badgeTextLight }}
          >
            {meta.label}
          </span>
          <span
            className={`text-[10px] px-1.5 rounded-full ${
              isDark
                ? "bg-white/[0.06] text-slate-400"
                : "bg-slate-900/[0.06] text-slate-500"
            }`}
          >
            {tasks.length}
          </span>
        </div>
        <span
          className={`text-[10px] ${
            isOver && isCollapsed
              ? "text-blue-400 font-medium"
              : isDark
              ? "text-slate-500"
              : "text-slate-400"
          }`}
        >
          {isOver && isCollapsed
            ? `松手放入${meta.label}`
            : isCollapsed
            ? "已折叠 · 点击展开"
            : meta.hint}
        </span>
      </button>

      {!isCollapsed && (
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-1.5 min-h-[28px]">
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isDark={isDark}
                isPastDate={isPastDate}
                onToggleDone={onToggleDone}
                onCyclePriority={onCyclePriority}
                onUpdateContent={onUpdateContent}
                onDelete={onDelete}
                onRolloverSingle={onRolloverSingle}
                onPostponeSingle={onPostponeSingle}
              />
            ))}
            {tasks.length === 0 && (isDraggingAny || showEmptyGroups) && (
              <div
                className={`h-9 rounded-xl border border-dashed flex items-center justify-center text-[11px] transition ${
                  isOver
                    ? "border-blue-400 text-blue-400 bg-blue-500/10"
                    : isDark
                    ? "border-white/15 text-slate-500"
                    : "border-slate-300 text-slate-400"
                }`}
              >
                {isDraggingAny
                  ? `拖入此处设为「${meta.label}」（未完成）`
                  : `暂无${meta.label}任务（可拖拽任务至此）`}
              </div>
            )}
          </div>
        </SortableContext>
      )}
    </div>
  );
};

interface CompletedDrawerProps {
  completedTasks: TaskItem[];
  isDark: boolean;
  isPastDate: boolean;
  isDraggingPending: boolean;
  showCompleted: boolean;
  onToggleShow: () => void;
  onClearCompleted: () => void;
  onToggleDone: (task: TaskItem) => void;
  onCyclePriority: (task: TaskItem) => void;
  onUpdateContent: (id: number, title: string, note: string) => Promise<void>;
  onDelete: (task: TaskItem) => void;
}

const CompletedDrawer: React.FC<CompletedDrawerProps> = ({
  completedTasks,
  isDark,
  isPastDate,
  isDraggingPending,
  showCompleted,
  onToggleShow,
  onClearCompleted,
  onToggleDone,
  onCyclePriority,
  onUpdateContent,
  onDelete,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: "group-completed",
    data: { type: "completed" },
  });

  if (completedTasks.length === 0 && !isDraggingPending) {
    return null;
  }

  return (
    <div
      ref={setNodeRef}
      className={`shrink-0 border-t px-4 py-2 transition-colors ${
        isOver
          ? isDark
            ? "border-emerald-400/50 bg-emerald-500/15"
            : "border-emerald-500/50 bg-emerald-500/10"
          : isDark
          ? "border-white/10 bg-white/[0.02]"
          : "border-slate-900/10 bg-slate-900/[0.02]"
      }`}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onToggleShow}
          className={`flex items-center gap-1.5 text-[11.5px] font-medium cursor-pointer transition ${
            isDark
              ? "text-slate-300 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {showCompleted ? (
            <ChevronDown className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span>
            {isDraggingPending && isOver
              ? "松手标记为已完成"
              : `已完成 (${completedTasks.length})`}
          </span>
        </button>

        {showCompleted && completedTasks.length > 0 && (
          <button
            type="button"
            onClick={onClearCompleted}
            className="inline-flex items-center gap-0.5 text-[10.5px] text-rose-400/85 hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            清空已完成
          </button>
        )}
      </div>

      {showCompleted && completedTasks.length > 0 && (
        <SortableContext
          items={completedTasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="mt-2 max-h-36 overflow-y-auto widget-scroll space-y-1.5 pr-0.5">
            {completedTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isDark={isDark}
                isPastDate={isPastDate}
                onToggleDone={onToggleDone}
                onCyclePriority={onCyclePriority}
                onUpdateContent={onUpdateContent}
                onDelete={onDelete}
              />
            ))}
          </div>
        </SortableContext>
      )}
    </div>
  );
};

export const PriorityBoard: React.FC<PriorityBoardProps> = ({
  tasks,
  isDark,
  isLocked,
  isPastDate,
  isToday,
  showEmptyGroups,
  onToggleDone,
  onRestoreToPriority,
  onCyclePriority,
  onUpdateContent,
  onDelete,
  onClearCompleted,
  onRolloverSingle,
  onPostponeSingle,
  onPersistReorder,
}) => {
  const [localPending, setLocalPending] = useState<TaskItem[]>([]);
  const [localCompleted, setLocalCompleted] = useState<TaskItem[]>([]);
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showRolled, setShowRolled] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<PriorityLevel, boolean>>({
    1: false,
    2: false,
    3: false,
  });
  const prevPendingIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const pending = tasks.filter((t) => t.status === 0);
    // 若在同日视图下新加/恢复了某优先级任务，自动展开该组以免被折叠隐藏
    const addedPriorities = new Set<PriorityLevel>();
    if (prevPendingIdsRef.current.size > 0) {
      pending.forEach((t) => {
        if (!prevPendingIdsRef.current.has(t.id)) {
          addedPriorities.add(t.priority as PriorityLevel);
        }
      });
    }
    prevPendingIdsRef.current = new Set(pending.map((t) => t.id));
    if (addedPriorities.size > 0) {
      setCollapsedGroups((prev) => {
        const next = { ...prev };
        addedPriorities.forEach((p) => {
          next[p] = false;
        });
        return next;
      });
    }

    setLocalPending(pending);
    setLocalCompleted(tasks.filter((t) => t.status === 1));
  }, [tasks]);

  const rolledTasks = tasks.filter((t) => t.status === 2);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const findTargetPriority = (
    id: string | number,
    pendingList: TaskItem[]
  ): PriorityLevel | null => {
    if (typeof id === "string" && id.startsWith("group-")) {
      const p = Number(id.replace("group-", ""));
      if (p === 1 || p === 2 || p === 3) return p;
    }
    const found = pendingList.find((t) => t.id === Number(id));
    return found ? (found.priority as PriorityLevel) : null;
  };

  const isTargetCompletedArea = (
    id: string | number,
    completedList: TaskItem[]
  ): boolean => {
    if (id === "group-completed") return true;
    return completedList.some((t) => t.id === Number(id));
  };

  const buildOrderUpdates = (pendingList: TaskItem[]) => {
    const updates: Array<{ id: number; priority: PriorityLevel; sortOrder: number }> = [];
    ([1, 2, 3] as PriorityLevel[]).forEach((prio) => {
      const groupItems = pendingList.filter((t) => t.priority === prio);
      groupItems.forEach((item, idx) => {
        updates.push({
          id: item.id,
          priority: prio,
          sortOrder: (idx + 1) * 1024,
        });
      });
    });
    return updates;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = Number(event.active.id);
    const task =
      localPending.find((t) => t.id === id) ||
      localCompleted.find((t) => t.id === id);
    if (task) setActiveTask(task);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over || !activeTask) return;

    const activeId = Number(active.id);
    const overId = over.id;
    if (activeId === Number(overId)) return;

    // 1. 若拖的是已完成任务 -> 移入上方未完成优先级分组预览
    if (activeTask.status === 1) {
      const overPrio = findTargetPriority(overId, localPending);
      if (!overPrio) return;

      setLocalCompleted((prev) => prev.filter((t) => t.id !== activeId));
      setLocalPending((prev) => {
        if (prev.some((t) => t.id === activeId)) {
          return prev.map((t) => (t.id === activeId ? { ...t, priority: overPrio } : t));
        }
        const restoredItem: TaskItem = {
          ...activeTask,
          status: 0,
          priority: overPrio,
        };
        if (typeof overId === "number" || !String(overId).startsWith("group-")) {
          const idx = prev.findIndex((t) => t.id === Number(overId));
          if (idx !== -1) {
            const copy = [...prev];
            copy.splice(idx, 0, restoredItem);
            return copy;
          }
        }
        return [...prev, restoredItem];
      });
      return;
    }

    // 2. 若拖的是未完成任务 -> 跨优先级预览
    const activePrio = findTargetPriority(activeId, localPending);
    const overPrio = findTargetPriority(overId, localPending);
    if (!activePrio || !overPrio || activePrio === overPrio) return;

    setLocalPending((prev) => {
      const activeIndex = prev.findIndex((t) => t.id === activeId);
      if (activeIndex === -1) return prev;

      const updated = [...prev];
      updated[activeIndex] = { ...updated[activeIndex], priority: overPrio };

      if (typeof overId === "number" || !String(overId).startsWith("group-")) {
        const overIndex = updated.findIndex((t) => t.id === Number(overId));
        if (overIndex !== -1) {
          return arrayMove(updated, activeIndex, overIndex);
        }
      }
      return updated;
    });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedOrigin = activeTask;
    setActiveTask(null);

    if (!over || !draggedOrigin) {
      setLocalPending(tasks.filter((t) => t.status === 0));
      setLocalCompleted(tasks.filter((t) => t.status === 1));
      return;
    }

    const activeId = Number(active.id);
    const overId = over.id;

    // 情况 A：把未完成任务拖入底部「已完成」抽屉 -> 直接完成
    if (
      draggedOrigin.status === 0 &&
      isTargetCompletedArea(overId, localCompleted)
    ) {
      onToggleDone(draggedOrigin);
      return;
    }

    // 情况 B：把已完成任务拖回未完成优先级区 -> 恢复为待办并调整到目标优先级/顺序
    if (draggedOrigin.status === 1) {
      const targetPrio = findTargetPriority(overId, localPending);
      if (!targetPrio) {
        // 仍停留在已完成区域，恢复原状
        setLocalPending(tasks.filter((t) => t.status === 0));
        setLocalCompleted(tasks.filter((t) => t.status === 1));
        return;
      }

      let finalPending = [...localPending];
      if (!finalPending.some((t) => t.id === activeId)) {
        finalPending.push({ ...draggedOrigin, status: 0, priority: targetPrio });
      } else {
        finalPending = finalPending.map((t) =>
          t.id === activeId ? { ...t, status: 0, priority: targetPrio } : t
        );
      }

      if (!String(overId).startsWith("group-")) {
        const activeIdx = finalPending.findIndex((t) => t.id === activeId);
        const overIdx = finalPending.findIndex((t) => t.id === Number(overId));
        if (activeIdx !== -1 && overIdx !== -1 && activeIdx !== overIdx) {
          finalPending = arrayMove(finalPending, activeIdx, overIdx);
        }
      }

      const updates = buildOrderUpdates(finalPending);
      setCollapsedGroups((prev) => ({ ...prev, [targetPrio]: false }));
      await onRestoreToPriority(activeId, targetPrio, updates);
      return;
    }

    // 情况 C：未完成任务之间同级/跨级排序
    let finalPending = [...localPending];
    const targetPrio = findTargetPriority(overId, finalPending);
    const activeIndex = finalPending.findIndex((t) => t.id === activeId);
    if (activeIndex === -1) return;

    if (targetPrio && finalPending[activeIndex].priority !== targetPrio) {
      finalPending[activeIndex] = { ...finalPending[activeIndex], priority: targetPrio };
    }
    if (targetPrio) {
      setCollapsedGroups((prev) => ({ ...prev, [targetPrio]: false }));
    }

    if (!String(overId).startsWith("group-")) {
      const overIndex = finalPending.findIndex((t) => t.id === Number(overId));
      if (overIndex !== -1 && activeIndex !== overIndex) {
        finalPending = arrayMove(finalPending, activeIndex, overIndex);
      }
    }

    setLocalPending(finalPending);
    const updates = buildOrderUpdates(finalPending);
    if (updates.length > 0) {
      await onPersistReorder(updates);
    }
  };

  const grouped: Record<PriorityLevel, TaskItem[]> = {
    1: localPending.filter((t) => t.priority === 1),
    2: localPending.filter((t) => t.priority === 2),
    3: localPending.filter((t) => t.priority === 3),
  };

  const isCompletelyEmpty =
    !showEmptyGroups &&
    activeTask === null &&
    localPending.length === 0 &&
    localCompleted.length === 0 &&
    rolledTasks.length === 0;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setActiveTask(null);
        setLocalPending(tasks.filter((t) => t.status === 0));
        setLocalCompleted(tasks.filter((t) => t.status === 1));
      }}
    >
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          data-tauri-drag-region={isLocked ? undefined : ""}
          className="flex-1 min-h-0 overflow-y-auto widget-scroll px-4 pb-3 space-y-3"
        >
          {isCompletelyEmpty ? (
            <div
              data-tauri-drag-region={isLocked ? undefined : "deep"}
              className="py-12 flex flex-col items-center justify-center text-center opacity-70"
            >
              <Sparkles
                className={`w-8 h-8 mb-2 ${
                  isDark ? "text-blue-400/70" : "text-blue-500/70"
                }`}
              />
              <p className="text-[12.5px] font-medium">
                {isToday ? "今天还没有安排任务" : "这一天没有任务记录"}
              </p>
              <p className="text-[11px] mt-1 opacity-75">
                {isToday
                  ? "在上方输入待办，用红/橙/蓝一眼区分轻重缓急"
                  : "可点选日历查看其他日期，或在此补录任务"}
              </p>
            </div>
          ) : (
            <>
              {localPending.length === 0 &&
                localCompleted.length > 0 &&
                activeTask === null && (
                  <div
                    className={`py-4 rounded-xl border border-dashed flex items-center justify-center gap-1.5 text-[12px] ${
                      isDark
                        ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-300"
                        : "border-emerald-500/30 bg-emerald-500/5 text-emerald-700"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isToday ? "今日待办已全部清零！" : "当日待办已全部完成"}</span>
                  </div>
                )}

              <div className="space-y-2.5">
                {([1, 2, 3] as PriorityLevel[]).map((prio) => (
                  <PrioritySection
                    key={prio}
                    priority={prio}
                    tasks={grouped[prio]}
                    isDark={isDark}
                    isDraggingAny={activeTask !== null}
                    isCollapsed={collapsedGroups[prio]}
                    showEmptyGroups={showEmptyGroups}
                    isPastDate={isPastDate}
                    onToggleCollapse={() =>
                      setCollapsedGroups((prev) => ({ ...prev, [prio]: !prev[prio] }))
                    }
                    onToggleDone={onToggleDone}
                    onCyclePriority={onCyclePriority}
                    onUpdateContent={onUpdateContent}
                    onDelete={onDelete}
                    onRolloverSingle={onRolloverSingle}
                    onPostponeSingle={onPostponeSingle}
                  />
                ))}
              </div>
            </>
          )}

          {/* 历史日期中已顺延到后续日期的任务记录 */}
          {rolledTasks.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRolled((v) => !v)}
                className={`flex items-center gap-1 px-1 mb-1 text-[11px] font-medium cursor-pointer transition ${
                  isDark
                    ? "text-slate-500 hover:text-slate-300"
                    : "text-slate-400 hover:text-slate-700"
                }`}
              >
                {showRolled ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span>已顺延 ({rolledTasks.length})</span>
              </button>

              {showRolled && (
                <div className="space-y-1.5">
                  {rolledTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isDark={isDark}
                      isPastDate={isPastDate}
                      onToggleDone={onToggleDone}
                      onCyclePriority={onCyclePriority}
                      onUpdateContent={onUpdateContent}
                      onDelete={onDelete}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 固定在统计栏上方的「已完成」抽屉（支持把已完成项拖回未完成） */}
        <CompletedDrawer
          completedTasks={localCompleted}
          isDark={isDark}
          isPastDate={isPastDate}
          isDraggingPending={activeTask?.status === 0}
          showCompleted={showCompleted}
          onToggleShow={() => setShowCompleted((v) => !v)}
          onClearCompleted={onClearCompleted}
          onToggleDone={onToggleDone}
          onCyclePriority={onCyclePriority}
          onUpdateContent={onUpdateContent}
          onDelete={onDelete}
        />
      </div>

      <DragOverlay>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            isDark={isDark}
            isPastDate={isPastDate}
            isOverlay
            onToggleDone={() => {}}
            onCyclePriority={() => {}}
            onUpdateContent={async () => {}}
            onDelete={() => {}}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
