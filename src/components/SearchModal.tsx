import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, Search, X } from "lucide-react";
import { searchTasks } from "../api";
import { PRIORITY_META, type PriorityLevel, type TaskItem } from "../types";

interface SearchModalProps {
  open: boolean;
  isDark: boolean;
  todayStr: string;
  onClose: () => void;
  onJumpToDate: (date: string) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  isDark,
  todayStr,
  onClose,
  onJumpToDate,
}) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery("");
      setResults([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      searchTasks(trimmed)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 160);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-12 bg-black/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? "bg-slate-900/95 border-white/15 text-slate-100"
            : "bg-white/95 border-slate-200 text-slate-800"
        }`}
      >
        <div
          className={`flex items-center gap-2 px-3 py-2.5 border-b ${
            isDark ? "border-white/10" : "border-slate-200"
          }`}
        >
          <Search className="w-4 h-4 text-blue-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
            }}
            placeholder="搜索全部历史与今日任务标题或备注..."
            className="flex-1 min-w-0 bg-transparent text-[12.5px] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className={`p-1 rounded-lg cursor-pointer ${
              isDark ? "hover:bg-white/10 text-slate-400" : "hover:bg-slate-100 text-slate-500"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto widget-scroll p-2 space-y-1">
          {!query.trim() ? (
            <div className="py-8 text-center text-xs opacity-55">
              输入关键词，秒级检索 SQLite 中的全部历史任务
            </div>
          ) : loading ? (
            <div className="py-8 text-center text-xs opacity-55">检索中...</div>
          ) : results.length === 0 ? (
            <div className="py-8 text-center text-xs opacity-55">
              没有找到匹配「{query.trim()}」的任务
            </div>
          ) : (
            results.map((item) => {
              const meta = PRIORITY_META[item.priority as PriorityLevel] ?? PRIORITY_META[2];
              const isDone = item.status === 1;
              const isRolled = item.status === 2;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onJumpToDate(item.taskDate);
                    onClose();
                  }}
                  className={`w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-xl transition cursor-pointer ${
                    isDark ? "hover:bg-white/8" : "hover:bg-slate-100"
                  }`}
                >
                  <span
                    className="w-1.5 h-6 rounded-full shrink-0"
                    style={{ backgroundColor: meta.barColor }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 opacity-50 shrink-0" />
                      )}
                      <span
                        className={`text-[12px] truncate ${
                          isDone || isRolled ? "line-through opacity-60" : "font-medium"
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10.5px] opacity-60">
                      <span>{item.taskDate === todayStr ? "今天" : item.taskDate}</span>
                      <span>·</span>
                      <span>{meta.shortLabel}优</span>
                      {isRolled && item.rolledToDate && (
                        <span>· 已延至 {item.rolledToDate.slice(5)}</span>
                      )}
                      {item.note && <span className="truncate">· {item.note}</span>}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 opacity-40 shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
