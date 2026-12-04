import React, { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRightCircle,
  CalendarArrowUp,
  Check,
  GripVertical,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { PRIORITY_META, type PriorityLevel, type TaskItem } from "../types";
import { diffDays, formatMonthDay } from "../utils/date";

interface TaskCardProps {
  task: TaskItem;
  isDark: boolean;
  isPastDate: boolean;
  isOverlay?: boolean;
  onToggleDone: (task: TaskItem) => void;
  onCyclePriority: (task: TaskItem) => void;
  onUpdateContent: (id: number, title: string, note: string) => Promise<void>;
  onDelete: (task: TaskItem) => void;
  onRolloverSingle?: (task: TaskItem) => void;
  onPostponeSingle?: (task: TaskItem) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  isDark,
  isPastDate,
  isOverlay = false,
  onToggleDone,
  onCyclePriority,
  onUpdateContent,
  onDelete,
  onRolloverSingle,
  onPostponeSingle,
}) => {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editNote, setEditNote] = useState(task.note);

  const isDraggable = (task.status === 0 || task.status === 1) && !editing;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !isDraggable || isOverlay,
    data: {
      type: "task",
      task,
    },
  });

  const meta = PRIORITY_META[task.priority as PriorityLevel] ?? PRIORITY_META[2];
  const isDone = task.status === 1;
  const isRolled = task.status === 2;

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    backgroundColor: isDone || isRolled
      ? isDark
        ? "rgba(255, 255, 255, 0.03)"
        : "rgba(15, 23, 42, 0.03)"
      : isDark
      ? meta.cardTintDark
      : meta.cardTintLight,
    opacity: isDragging ? 0.3 : isDone ? 0.62 : isRolled ? 0.55 : 1,
  };

  const handleSaveEdit = async () => {
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    await onUpdateContent(task.id, trimmed, editNote.trim());
    setEditing(false);
  };

  const handleCancelEdit = () => {
    setEditTitle(task.title);
    setEditNote(task.note);
    setEditing(false);
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      className={`group relative flex items-stretch rounded-xl overflow-hidden border transition-shadow ${
        isOverlay
          ? "shadow-2xl ring-2 ring-blue-500/60 backdrop-blur-xl scale-[1.02]"
          : isDark
          ? "border-white/8 hover:border-white/15"
          : "border-slate-900/8 hover:border-slate-900/18"
      }`}
    >
      {/* 左侧直观优先等级色带（待办状态下点击也可快速切换等级） */}
      <div
        onClick={() => {
          if (task.status === 0 && !isOverlay) {
            onCyclePriority(task);
          }
        }}
        title={task.status === 0 ? "点击切换优先等级（高 → 中 → 低）" : undefined}
        className={`w-1.5 shrink-0 transition-all ${
          task.status === 0 ? "cursor-pointer hover:w-2" : ""
        }`}
        style={{
          backgroundColor: isDone || isRolled ? "rgba(148,163,184,0.35)" : meta.barColor,
        }}
      />

      <div className="flex-1 min-w-0 px-2.5 py-2 flex items-start gap-1.5">
        {/* 拖拽手柄 */}
        {!isRolled ? (
          <button
            type="button"
            {...(isOverlay ? {} : attributes)}
            {...(isOverlay ? {} : listeners)}
            title={
              isDone
                ? "按住可拖回上方高/中/低优先级区恢复为待办"
                : "按住上下拖拽调整排序或跨越优先级分组"
            }
            className={`mt-[1px] p-0.5 rounded cursor-grab active:cursor-grabbing shrink-0 transition ${
              isDark
                ? "text-slate-500 hover:text-slate-200"
                : "text-slate-400 hover:text-slate-700"
            }`}
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div className="w-4 shrink-0" />
        )}

        {/* 完成勾选框（顶部对齐首行文字） */}
        {!isRolled ? (
          <button
            type="button"
            onClick={() => onToggleDone(task)}
            title={isDone ? "取消完成，恢复为待办" : "标记已完成"}
            className="mt-[1px] w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer"
            style={{
              border: `1.8px solid ${isDone ? "#10B981" : meta.barColor}`,
              backgroundColor: isDone ? "#10B981" : "transparent",
            }}
          >
            {isDone && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
          </button>
        ) : (
          <span
            title={`已顺延至 ${task.rolledToDate}`}
            className="mt-[1px] w-4 h-4 rounded-full flex items-center justify-center shrink-0 bg-slate-500/20 text-slate-400"
          >
            <ArrowRightCircle className="w-3 h-3" />
          </span>
        )}

        {/* 主体内容 */}
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="space-y-1.5">
              <input
                autoFocus
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveEdit();
                  if (e.key === "Escape") handleCancelEdit();
                }}
                className={`w-full px-2 py-1 rounded-md text-[12.5px] outline-none border ${
                  isDark
                    ? "bg-slate-900/80 border-blue-400/50 text-white"
                    : "bg-white border-blue-500/50 text-slate-900"
                }`}
              />
              <input
                type="text"
                value={editNote}
                placeholder="备注（可选）..."
                onChange={(e) => setEditNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveEdit();
                  if (e.key === "Escape") handleCancelEdit();
                }}
                className={`w-full px-2 py-1 rounded-md text-[11px] outline-none border ${
                  isDark
                    ? "bg-slate-900/60 border-white/10 text-slate-300"
                    : "bg-white/90 border-slate-300 text-slate-600"
                }`}
              />
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className={`px-2 py-0.5 rounded text-[10.5px] cursor-pointer ${
                    isDark
                      ? "bg-white/10 text-slate-300 hover:bg-white/15"
                      : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                  }`}
                >
                  <X className="w-3 h-3 inline mr-0.5" />
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="px-2 py-0.5 rounded text-[10.5px] bg-blue-500 text-white hover:bg-blue-600 cursor-pointer"
                >
                  保存
                </button>
              </div>
            </div>
          ) : (
            <div
              onDoubleClick={() => {
                if (!isRolled) {
                  setEditTitle(task.title);
                  setEditNote(task.note);
                  setEditing(true);
                }
              }}
              className="cursor-default"
            >
              <div className="flex items-start gap-1.5">
                <span
                  className={`text-[12.5px] leading-[18px] break-all flex-1 ${
                    isDone || isRolled ? "line-through" : "font-medium"
                  } ${isDark ? "text-slate-100" : "text-slate-800"}`}
                >
                  {task.title}
                </span>
              </div>

              {(task.note || task.sourceDate || task.rolledToDate) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {task.sourceDate && (() => {
                    const delayedDays = diffDays(task.sourceDate, task.taskDate);
                    const isSevere = delayedDays >= 3 && task.status === 0;
                    const isModerate = delayedDays === 2 && task.status === 0;
                    return (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                          isSevere
                            ? isDark
                              ? "bg-gradient-to-r from-orange-500/25 to-rose-500/25 text-rose-300 ring-1 ring-rose-500/35"
                              : "bg-rose-500/15 text-rose-700 ring-1 ring-rose-500/30"
                            : isModerate
                            ? isDark
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-amber-500/15 text-amber-700"
                            : isDark
                            ? "bg-indigo-500/20 text-indigo-300"
                            : "bg-indigo-500/12 text-indigo-600"
                        }`}
                      >
                        {isSevere ? "⚠ " : ""}
                        延自 {formatMonthDay(task.sourceDate)}
                        {delayedDays >= 2 ? ` · 已延${delayedDays}天` : ""}
                      </span>
                    );
                  })()}
                  {task.rolledToDate && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                        isDark
                          ? "bg-slate-700 text-slate-300"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      已顺延至 {formatMonthDay(task.rolledToDate)}
                    </span>
                  )}
                  {task.note && (
                    <span
                      className={`text-[11px] leading-tight break-all ${
                        isDark ? "text-slate-400" : "text-slate-500"
                      }`}
                    >
                      {task.note}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 右侧悬浮快捷操作区：改期/恢复/编辑/删除（顶部对齐首行） */}
        {!editing && (
          <div className="mt-[1px] flex items-center gap-0.5 shrink-0 ml-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            {isDone && (
              <button
                type="button"
                onClick={() => onToggleDone(task)}
                title="撤销完成，恢复为未完成待办"
                className="p-1 rounded hover:bg-emerald-500/20 text-emerald-400 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}

            {isPastDate && task.status === 0 && onRolloverSingle && (
              <button
                type="button"
                onClick={() => onRolloverSingle(task)}
                title="顺延此任务到今日"
                className="p-1 rounded hover:bg-blue-500/20 text-blue-400 cursor-pointer"
              >
                <ArrowRightCircle className="w-3.5 h-3.5" />
              </button>
            )}

            {!isPastDate && task.status === 0 && onPostponeSingle && (
              <button
                type="button"
                onClick={() => onPostponeSingle(task)}
                title="推迟到明天"
                className="p-1 rounded hover:bg-amber-500/20 text-amber-400 cursor-pointer"
              >
                <CalendarArrowUp className="w-3.5 h-3.5" />
              </button>
            )}

            {!isRolled && (
              <button
                type="button"
                onClick={() => {
                  setEditTitle(task.title);
                  setEditNote(task.note);
                  setEditing(true);
                }}
                title="编辑任务"
                className={`p-1 rounded cursor-pointer ${
                  isDark
                    ? "text-slate-400 hover:bg-white/10 hover:text-slate-100"
                    : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
                }`}
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDelete(task)}
              title="删除任务"
              className="p-1 rounded text-rose-400/80 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
