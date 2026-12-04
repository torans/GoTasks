import React, { useEffect, useRef, useState } from "react";
import {
  Database,
  Download,
  FolderOpen,
  Keyboard,
  LayoutList,
  Moon,
  Power,
  RefreshCw,
  Sun,
  Upload,
  X,
} from "lucide-react";
import type { AppSettings, WindowMode } from "../types";
import {
  exportTasksJson,
  exportTasksMarkdown,
  getAutostart,
  getDbInfo,
  importTasksJson,
  openDataFolder,
  setAutostart,
  updateGlobalShortcut,
} from "../api";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onChangeSettings: (next: AppSettings) => Promise<void>;
  onSyncSettings: (next: AppSettings) => void;
  onRefreshTasks: () => Promise<void>;
  onToast: (msg: string) => void;
}

const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "ShiftLeft",
  "ShiftRight",
  "MetaLeft",
  "MetaRight",
]);

function normalizeMainKey(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  const allowed = new Set([
    "Space",
    "Minus",
    "Equal",
    "BracketLeft",
    "BracketRight",
    "Backslash",
    "Semicolon",
    "Quote",
    "Comma",
    "Period",
    "Slash",
    "Backquote",
  ]);
  return allowed.has(code) ? code : null;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onChangeSettings,
  onSyncSettings,
  onRefreshTasks,
  onToast,
}) => {
  const [autostart, setAutostartState] = useState(false);
  const [dbPath, setDbPath] = useState("");
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setRecordingShortcut(false);
      return;
    }
    getAutostart().then(setAutostartState).catch(() => {});
    getDbInfo().then(setDbPath).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!recordingShortcut) return;
    const onKeyDown = async (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecordingShortcut(false);
        return;
      }
      if (MODIFIER_CODES.has(e.code)) return;

      const mainKey = normalizeMainKey(e.code);
      if (!mainKey) {
        onToast("暂不支持该按键，请使用字母、数字或 F1~F12");
        return;
      }

      const isFnKey = /^F([1-9]|1[0-2])$/.test(mainKey);
      if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && !isFnKey) {
        onToast("请至少搭配 Ctrl / Alt(Option) / Cmd / Shift 组合键");
        return;
      }

      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");
      if (e.metaKey) parts.push("Cmd");
      parts.push(mainKey);

      const combo = parts.join("+");
      setRecordingShortcut(false);
      try {
        const updated = await updateGlobalShortcut(combo);
        onSyncSettings(updated);
        onToast(`全局快捷键已更新为 ${combo}`);
      } catch (err) {
        onToast(String(err));
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingShortcut, onSyncSettings, onToast]);

  if (!open) return null;

  const isDark = settings.theme === "dark";

  const handleToggleAutostart = async () => {
    const next = !autostart;
    try {
      const result = await setAutostart(next);
      setAutostartState(result);
      onToast(result ? "已开启开机自动启动" : "已关闭开机自动启动");
    } catch (err) {
      onToast(`开机自启设置失败: ${String(err)}`);
    }
  };

  const handleExportMd = async () => {
    try {
      const file = await exportTasksMarkdown();
      onToast(`已导出 Markdown 至：${file}`);
    } catch (err) {
      onToast(`导出失败: ${String(err)}`);
    }
  };

  const handleExportJson = async () => {
    try {
      const file = await exportTasksJson();
      onToast(`已导出 JSON 备份至：${file}`);
    } catch (err) {
      onToast(`备份失败: ${String(err)}`);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importTasksJson(text);
      await onRefreshTasks();
      onToast(count > 0 ? `成功导入 ${count} 条历史任务` : "备份内容均已存在，无需重复导入");
    } catch (err) {
      onToast(`导入失败: ${String(err)}`);
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-h-full overflow-y-auto widget-scroll rounded-2xl border shadow-2xl p-4 space-y-3 ${
          isDark
            ? "bg-slate-900/95 border-white/15 text-slate-100"
            : "bg-white/95 border-slate-200 text-slate-800"
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[13.5px] font-semibold">组件设置与本地数据</h2>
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

        {/* 外观主题 */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium opacity-70">外观主题</div>
          <div className="grid grid-cols-2 gap-2">
            {(["dark", "light"] as const).map((themeVal) => {
              const active = settings.theme === themeVal;
              return (
                <button
                  key={themeVal}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, theme: themeVal })}
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-blue-500/20 border-blue-500/60 text-blue-400"
                      : isDark
                      ? "border-white/10 hover:bg-white/5 text-slate-300"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  {themeVal === "dark" ? (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>深色磨砂</span>
                    </>
                  ) : (
                    <>
                      <Sun className="w-3.5 h-3.5" />
                      <span>浅色磨砂</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 背景透明度 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium opacity-70">组件不透明度</span>
            <span className="font-mono opacity-80">{Math.round(settings.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.65}
            max={1}
            step={0.02}
            value={settings.opacity}
            onChange={(e) =>
              onChangeSettings({ ...settings, opacity: Number(e.target.value) })
            }
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>

        {/* 窗口层级模式 */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium opacity-70">桌面窗口层级</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "desktop", label: "贴合桌面" },
                { id: "normal", label: "普通窗口" },
                { id: "topmost", label: "永远置顶" },
              ] as Array<{ id: WindowMode; label: string }>
            ).map((m) => {
              const active = settings.windowMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeSettings({ ...settings, windowMode: m.id })}
                  className={`py-1.5 rounded-xl text-[11.5px] font-medium border transition cursor-pointer ${
                    active
                      ? "bg-blue-500/20 border-blue-500/60 text-blue-400"
                      : isDark
                      ? "border-white/10 hover:bg-white/5 text-slate-300"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 行为开关 */}
        <div
          className={`rounded-xl border divide-y ${
            isDark
              ? "border-white/10 divide-white/8 bg-white/[0.03]"
              : "border-slate-200 divide-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <RefreshCw className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium">昨日未完成自动顺延至今日</div>
                <div className="text-[10px] opacity-60">
                  启动或跨午夜时自动迁移历史待办
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoRollover}
              onChange={(e) =>
                onChangeSettings({ ...settings, autoRollover: e.target.checked })
              }
              className="w-4 h-4 accent-blue-500 cursor-pointer shrink-0"
            />
          </div>

          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <LayoutList className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium">始终显示高/中/低三栏区</div>
                <div className="text-[10px] opacity-60">
                  开启后空优先级栏也会保留投放区域
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showEmptyGroups}
              onChange={(e) =>
                onChangeSettings({ ...settings, showEmptyGroups: e.target.checked })
              }
              className="w-4 h-4 accent-amber-500 cursor-pointer shrink-0"
            />
          </div>

          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Power className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium">开机自动启动</div>
                <div className="text-[10px] opacity-60">
                  支持 Windows 与 macOS 登录自动运行
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={autostart}
              onChange={handleToggleAutostart}
              className="w-4 h-4 accent-emerald-500 cursor-pointer shrink-0"
            />
          </div>
        </div>

        {/* 自定义全局快捷键 */}
        <div
          className={`rounded-xl border px-3 py-2 space-y-1.5 text-[11px] ${
            isDark
              ? "border-white/10 bg-white/[0.03] text-slate-300"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>全局唤醒 / 隐藏快捷键</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setRecordingShortcut((v) => !v)}
                className={`px-2 py-0.5 rounded font-mono text-[10.5px] transition cursor-pointer ${
                  recordingShortcut
                    ? "bg-blue-500 text-white animate-pulse"
                    : isDark
                    ? "bg-white/10 text-slate-100 hover:bg-white/15"
                    : "bg-slate-200 text-slate-800 hover:bg-slate-300"
                }`}
              >
                {recordingShortcut
                  ? "请按下组合键..."
                  : settings.globalShortcut || "已禁用（点此录制）"}
              </button>
              {settings.globalShortcut !== "Alt+Shift+L" && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const updated = await updateGlobalShortcut("Alt+Shift+L");
                      onSyncSettings(updated);
                      onToast("已恢复默认快捷键 Alt+Shift+L");
                    } catch (err) {
                      onToast(String(err));
                    }
                  }}
                  className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                >
                  重置
                </button>
              )}
            </div>
          </div>
          {recordingShortcut && (
            <div className="text-[10px] text-blue-400">
              请直接按下目标组合键（如 Ctrl+Shift+L 或 Alt+Q），按 Esc 取消
            </div>
          )}
        </div>

        {/* 本地 SQLite 数据与导出备份 */}
        <div
          className={`rounded-xl border p-2.5 space-y-2 ${
            isDark
              ? "border-white/10 bg-white/[0.03]"
              : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium opacity-75">
            <Database className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>本地 SQLite 数据与迁移备份</span>
          </div>
          {dbPath && (
            <div className="text-[10px] font-mono opacity-60 break-all leading-tight">
              {dbPath}
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => openDataFolder().catch((e) => onToast(String(e)))}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer transition ${
                isDark
                  ? "border-white/12 hover:bg-white/10 text-slate-200"
                  : "border-slate-300 hover:bg-white text-slate-700"
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              打开目录
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              className="flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-blue-500 text-white hover:bg-blue-600 cursor-pointer transition"
            >
              <Download className="w-3.5 h-3.5" />
              导出 Markdown
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer transition ${
                isDark
                  ? "border-white/12 hover:bg-white/10 text-slate-200"
                  : "border-slate-300 hover:bg-white text-slate-700"
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              备份 JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer transition ${
                isDark
                  ? "border-white/12 hover:bg-white/10 text-slate-200"
                  : "border-slate-300 hover:bg-white text-slate-700"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              恢复 JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
