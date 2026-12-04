import React from "react";
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  Minus,
  Move,
  Pin,
  Search,
  Settings2,
  Unlock,
} from "lucide-react";
import type { AppSettings, WindowMode } from "../types";

interface HeaderBarProps {
  settings: AppSettings;
  pendingCount: number;
  highCount: number;
  isViewingToday: boolean;
  onToggleLock: () => void;
  onCycleWindowMode: () => void;
  onToggleCollapse: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onHideToTray: () => void;
  onBackToToday: () => void;
}

const MODE_LABELS: Record<WindowMode, { title: string; badge: string }> = {
  desktop: { title: "当前：桌面贴合（底层），点击切换普通窗口", badge: "贴底" },
  normal: { title: "当前：普通窗口，点击切换永远置顶", badge: "普通" },
  topmost: { title: "当前：永远置顶，点击切换桌面贴合", badge: "置顶" },
};

export const HeaderBar: React.FC<HeaderBarProps> = ({
  settings,
  pendingCount,
  highCount,
  isViewingToday,
  onToggleLock,
  onCycleWindowMode,
  onToggleCollapse,
  onOpenSearch,
  onOpenSettings,
  onHideToTray,
  onBackToToday,
}) => {
  const isDark = settings.theme === "dark";
  const modeInfo = MODE_LABELS[settings.windowMode];
  const dragAttr = settings.isLocked ? undefined : "deep";

  return (
    <div
      data-tauri-drag-region={dragAttr}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest("button")) {
          onToggleCollapse();
        }
      }}
      title={settings.isLocked ? "位置已锁定，点击右侧锁图标可解锁拖拽" : "按住标题栏空白或文字区域可拖动位置，双击可折叠"}
      className={`flex items-center justify-between px-4 py-3 select-none transition-colors ${
        settings.isLocked ? "cursor-default" : "cursor-grab active:cursor-grabbing"
      } ${
        isDark
          ? "border-b border-white/10 text-slate-100"
          : "border-b border-slate-900/10 text-slate-800"
      }`}
    >
      {/* 左侧品牌标题 & 当日概况 */}
      <div className="flex items-center gap-2 min-w-0">
        {!settings.isLocked && (
          <Move
            className={`w-3 h-3 shrink-0 opacity-40 ${
              isDark ? "text-slate-300" : "text-slate-600"
            }`}
          />
        )}
        {/* 无边框无底色的极简任务列表 + 书法笔锋感“✓”图标 */}
        <svg viewBox="0 0 24 24" className="w-5.5 h-5.5 shrink-0" fill="none">
          <circle cx="4.8" cy="6.4" r="1.4" fill="#FF5A5F" />
          <rect
            x="7.6"
            y="5.5"
            width="8.8"
            height="1.8"
            rx="0.9"
            fill={isDark ? "rgba(241,245,249,0.9)" : "rgba(30,41,59,0.78)"}
          />
          <circle cx="4.8" cy="11.4" r="1.4" fill="#FBA830" />
          <rect
            x="7.6"
            y="10.5"
            width="7.4"
            height="1.8"
            rx="0.9"
            fill={isDark ? "rgba(241,245,249,0.9)" : "rgba(30,41,59,0.78)"}
          />
          <circle cx="4.8" cy="16.4" r="1.4" fill="#449EFF" />
          <rect
            x="7.6"
            y="15.5"
            width="4.4"
            height="1.8"
            rx="0.9"
            fill={isDark ? "rgba(241,245,249,0.9)" : "rgba(30,41,59,0.78)"}
          />
          {/* 书法笔锋感对勾：起笔敦厚，转折蓄势，向右上挑锋收尖 */}
          <path
            d="M8.6 13.6C10.3 14.3 11.8 15.8 13.2 17.6C15.9 14.1 19.1 10.2 22.8 6.0C19.5 10.8 16.7 15.5 14.1 19.6C13.5 20.6 12.3 20.6 11.7 19.6C10.4 17.7 9.1 16.0 7.6 15.1C6.9 14.6 7.7 13.2 8.6 13.6Z"
            fill={isDark ? "#34D399" : "#10B981"}
          />
        </svg>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-[13.5px] font-semibold tracking-tight truncate">
              勾勾清单
            </h1>
            {settings.isCollapsed && (
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${
                  pendingCount > 0
                    ? "bg-amber-500/20 text-amber-400"
                    : "bg-emerald-500/20 text-emerald-400"
                }`}
              >
                {pendingCount > 0 ? `待办 ${pendingCount}` : "已清零"}
              </span>
            )}
            {!settings.isCollapsed && highCount > 0 && isViewingToday && (
              <span
                title={`今日有 ${highCount} 项高优先级任务`}
                className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/18 text-rose-400 font-medium"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                {highCount} 高优
              </span>
            )}
          </div>
          {settings.isCollapsed && (
            <p
              className={`text-[10.5px] truncate ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              {highCount > 0
                ? `含 ${highCount} 项高优先级任务 · 双击展开`
                : "双击标题栏展开完整列表"}
            </p>
          )}
        </div>
      </div>

      {/* 右侧桌面组件控制按钮 */}
      <div className="flex items-center gap-0.5 shrink-0">
        {!isViewingToday && !settings.isCollapsed && (
          <button
            type="button"
            onClick={onBackToToday}
            className="mr-1 px-2 py-1 rounded-md text-[11px] font-medium bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition cursor-pointer"
            title="回到今日"
          >
            回今天
          </button>
        )}

        <button
          type="button"
          onClick={onCycleWindowMode}
          title={modeInfo.title}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10.5px] font-medium transition cursor-pointer ${
            settings.windowMode === "topmost"
              ? "bg-indigo-500/25 text-indigo-300"
              : settings.windowMode === "desktop"
              ? "bg-emerald-500/20 text-emerald-400"
              : isDark
              ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
          }`}
        >
          {settings.windowMode === "topmost" ? (
            <Pin className="w-3 h-3" />
          ) : (
            <Layers className="w-3 h-3" />
          )}
          <span className="hidden sm:inline">{modeInfo.badge}</span>
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          title={settings.isLocked ? "已锁定窗口位置（点击解锁拖拽）" : "点击锁定窗口位置，防拖拽任务时误移动"}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            settings.isLocked
              ? "bg-amber-500/20 text-amber-400"
              : isDark
              ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
          }`}
        >
          {settings.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          title={settings.isCollapsed ? "展开任务面板" : "收起成桌面迷你条"}
          className={`p-1.5 rounded-md transition cursor-pointer ${
            isDark
              ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
          }`}
        >
          {settings.isCollapsed ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5" />
          )}
        </button>

        {!settings.isCollapsed && (
          <button
            type="button"
            onClick={onOpenSearch}
            title="全局搜索历史与今日任务"
            className={`p-1.5 rounded-md transition cursor-pointer ${
              isDark
                ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
                : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          title="组件设置与数据导出"
          className={`p-1.5 rounded-md transition cursor-pointer ${
            isDark
              ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onHideToTray}
          title="隐藏到系统托盘"
          className={`p-1.5 rounded-md transition cursor-pointer ${
            isDark
              ? "text-slate-400 hover:bg-white/10 hover:text-slate-200"
              : "text-slate-500 hover:bg-slate-900/10 hover:text-slate-800"
          }`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
