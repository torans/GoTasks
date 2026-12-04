import React, { useRef, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { PRIORITY_META, type PriorityLevel } from "../types";

interface QuickAddInputProps {
  selectedDate: string;
  todayStr: string;
  isDark: boolean;
  onAddTask: (title: string, priority: PriorityLevel, note: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const QuickAddInput: React.FC<QuickAddInputProps> = ({
  selectedDate,
  todayStr,
  isDark,
  onAddTask,
  onToast,
}) => {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [priority, setPriority] = useState<PriorityLevel>(2);
  const [submitting, setSubmitting] = useState(false);
  const [highlightInput, setHighlightInput] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleTitleChange = (val: string) => {
    // 快捷前缀解析：支持英文/中文感叹号 !1 / ！1 / !2 / !3（带或不带空格）
    const prefixMatch = val.match(/^[!！]([123])(?:\s+(.*)|([^0-9\s].*))$/);
    if (prefixMatch) {
      const lvl = Number(prefixMatch[1]) as PriorityLevel;
      const rest = prefixMatch[2] ?? prefixMatch[3] ?? "";
      setPriority(lvl);
      setTitle(rest);
      return;
    }
    if (/^[!！][123]\s$/.test(val)) {
      const lvl = Number(val[1]) as PriorityLevel;
      setPriority(lvl);
      setTitle("");
      return;
    }
    setTitle(val);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      setPriority((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setPriority((prev) => (prev === 1 ? 3 : ((prev - 1) as PriorityLevel)));
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setPriority((prev) => (prev === 3 ? 1 : ((prev + 1) as PriorityLevel)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      setHighlightInput(true);
      window.setTimeout(() => setHighlightInput(false), 600);
      onToast("请先输入任务内容，再点 + 或按回车添加");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAddTask(trimmed, priority, note.trim());
      setTitle("");
      setNote("");
      setShowNote(false);
    } catch (err) {
      onToast(`添加任务失败: ${String(err)}`);
    } finally {
      setSubmitting(false);
    }
  };

  const placeholder =
    selectedDate === todayStr
      ? "输入待办内容（Tab / ↑↓ 或 !1 !2 !3 设优先级）"
      : selectedDate < todayStr
      ? `补录 ${selectedDate.slice(5)} 任务内容...`
      : `规划 ${selectedDate.slice(5)} 任务内容...`;

  const hasText = title.trim().length > 0;
  const activeMeta = PRIORITY_META[priority];

  return (
    <form onSubmit={handleSubmit} className="px-4 pb-2.5">
      <div
        className={`rounded-xl border transition-all ${
          highlightInput
            ? "border-blue-400 ring-2 ring-blue-500/35"
            : isDark
            ? "bg-white/[0.06] border-white/12 focus-within:bg-white/[0.09]"
            : "bg-slate-900/[0.04] border-slate-900/12 focus-within:bg-white/90"
        }`}
        style={
          !highlightInput
            ? {
                borderLeftWidth: "3px",
                borderLeftColor: activeMeta.barColor,
              }
            : undefined
        }
      >
        {/* 第一行：宽敞的输入框 + 始终醒目可点的添加按钮 */}
        <div className="flex items-center gap-1.5 px-2.5 pt-2 pb-1.5">
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder}
            className={`flex-1 min-w-0 bg-transparent text-[12.5px] outline-none ${
              isDark
                ? "text-slate-100 placeholder:text-slate-400/75"
                : "text-slate-800 placeholder:text-slate-400"
            }`}
          />

          <button
            type="submit"
            disabled={submitting}
            title={hasText ? "添加任务" : "点击输入任务内容"}
            className={`px-2 py-1 rounded-lg transition shrink-0 flex items-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              hasText
                ? "bg-blue-500 text-white hover:bg-blue-600 shadow-xs"
                : isDark
                ? "bg-blue-500/20 text-blue-300 hover:bg-blue-500/30"
                : "bg-blue-500/15 text-blue-600 hover:bg-blue-500/25"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>添加</span>
          </button>
        </div>

        {/* 第二行：优先级快速点选 + 备注展开 */}
        <div
          className={`flex items-center justify-between px-2.5 py-1.5 border-t ${
            isDark ? "border-white/8" : "border-slate-900/8"
          }`}
        >
          <div
            className="flex items-center gap-1"
            title="点击或按 Tab / ↑↓ / 输入 !1 !2 !3 快速切换优先级"
          >
            <span className={`text-[10.5px] mr-0.5 ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              优先级:
            </span>
            {([1, 2, 3] as PriorityLevel[]).map((lvl) => {
              const meta = PRIORITY_META[lvl];
              const active = priority === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setPriority(lvl)}
                  title={`${meta.label} (${meta.hint})`}
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                    active ? "shadow-xs" : "opacity-55 hover:opacity-90"
                  }`}
                  style={{
                    backgroundColor: active
                      ? isDark
                        ? meta.badgeBgDark
                        : meta.badgeBgLight
                      : "transparent",
                    color: isDark ? meta.badgeTextDark : meta.badgeTextLight,
                    boxShadow: active ? `inset 0 0 0 1px ${meta.barColor}66` : undefined,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: meta.dotColor }}
                  />
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowNote((v) => !v)}
            title="展开或收起备注栏"
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] transition cursor-pointer ${
              showNote
                ? "bg-blue-500/20 text-blue-400"
                : isDark
                ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
                : "text-slate-500 hover:bg-slate-900/8 hover:text-slate-800"
            }`}
          >
            <FileText className="w-3 h-3" />
            <span>备注</span>
          </button>
        </div>

        {showNote && (
          <div
            className={`px-2.5 pb-2 pt-1.5 border-t ${
              isDark ? "border-white/8" : "border-slate-900/8"
            }`}
          >
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="可选：补充简短备注说明..."
              className={`w-full bg-transparent text-[11.5px] outline-none ${
                isDark
                  ? "text-slate-300 placeholder:text-slate-500"
                  : "text-slate-600 placeholder:text-slate-400"
              }`}
            />
          </div>
        )}
      </div>
    </form>
  );
};
