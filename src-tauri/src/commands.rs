use crate::db::{self, DbState};
use crate::models::{
    AppSettings, CreateTaskInput, DateSummary, RolloverResult, TaskItem, TaskOrderItem,
    UpdateTaskInput,
};
use chrono::Local;
use std::str::FromStr;
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut};

#[cfg(target_os = "windows")]
fn configure_windows_desktop_style(window: &WebviewWindow, is_desktop: bool) {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, GWL_STYLE, HWND_BOTTOM,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, WS_EX_TOOLWINDOW, WS_MINIMIZEBOX,
    };

    if let Ok(raw_hwnd) = window.hwnd() {
        let hwnd = raw_hwnd.0 as HWND;
        unsafe {
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            if is_desktop {
                // 移除最小化属性并设置 TOOLWINDOW，避免 Win+D 显示桌面时被最小化
                SetWindowLongPtrW(hwnd, GWL_STYLE, style & !(WS_MINIMIZEBOX as isize));
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | (WS_EX_TOOLWINDOW as isize));
                SetWindowPos(
                    hwnd,
                    HWND_BOTTOM,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                );
            } else {
                SetWindowLongPtrW(hwnd, GWL_STYLE, style | (WS_MINIMIZEBOX as isize));
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style & !(WS_EX_TOOLWINDOW as isize));
            }
        }
    }
}

pub fn apply_window_mode(window: &WebviewWindow, mode: &str) {
    match mode {
        "topmost" => {
            #[cfg(target_os = "windows")]
            configure_windows_desktop_style(window, false);
            let _ = window.set_skip_taskbar(false);
            let _ = window.set_always_on_bottom(false);
            let _ = window.set_always_on_top(true);
        }
        "desktop" => {
            let _ = window.set_always_on_top(false);
            let _ = window.set_always_on_bottom(true);
            let _ = window.set_skip_taskbar(true);
            #[cfg(target_os = "windows")]
            configure_windows_desktop_style(window, true);
        }
        _ => {
            #[cfg(target_os = "windows")]
            configure_windows_desktop_style(window, false);
            let _ = window.set_skip_taskbar(false);
            let _ = window.set_always_on_top(false);
            let _ = window.set_always_on_bottom(false);
        }
    }
}

#[tauri::command]
pub fn get_today_date() -> String {
    db::today_str()
}

#[tauri::command]
pub fn get_tasks_by_date(state: State<DbState>, date: String) -> Result<Vec<TaskItem>, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::list_tasks_by_date(&conn, &date)
}

#[tauri::command]
pub fn search_tasks(state: State<DbState>, query: String) -> Result<Vec<TaskItem>, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::search_tasks(&conn, &query)
}

#[tauri::command]
pub fn get_date_summaries(
    state: State<DbState>,
    start_date: String,
    end_date: String,
) -> Result<Vec<DateSummary>, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::list_date_summaries(&conn, &start_date, &end_date)
}

#[tauri::command]
pub fn create_task(state: State<DbState>, input: CreateTaskInput) -> Result<TaskItem, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::create_task(&conn, input)
}

#[tauri::command]
pub fn update_task(state: State<DbState>, input: UpdateTaskInput) -> Result<TaskItem, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::update_task(&conn, input)
}

#[tauri::command]
pub fn delete_task(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::delete_task(&conn, id)
}

#[tauri::command]
pub fn restore_task(state: State<DbState>, id: i64) -> Result<TaskItem, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::restore_task(&conn, id)
}

#[tauri::command]
pub fn clear_completed_tasks(state: State<DbState>, date: String) -> Result<usize, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::clear_completed_tasks(&conn, &date)
}

#[tauri::command]
pub fn reorder_tasks(state: State<DbState>, items: Vec<TaskOrderItem>) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::reorder_tasks(&mut conn, items)
}

#[tauri::command]
pub fn rollover_unfinished(
    state: State<DbState>,
    target_date: Option<String>,
    from_date: Option<String>,
    single_task_id: Option<i64>,
) -> Result<RolloverResult, String> {
    let mut conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    let target = target_date.unwrap_or_else(db::today_str);
    db::rollover_tasks(&mut conn, &target, from_date.as_deref(), single_task_id)
}

#[tauri::command]
pub fn get_pending_history_count(state: State<DbState>, today: Option<String>) -> Result<i64, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    let t = today.unwrap_or_else(db::today_str);
    db::count_unfinished_before(&conn, &t)
}

#[tauri::command]
pub fn get_settings(state: State<DbState>) -> Result<AppSettings, String> {
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::load_settings(&conn)
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<DbState>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::save_settings(&conn, &settings)?;
    }

    if let Some(win) = app.get_webview_window("main") {
        apply_window_mode(&win, &settings.window_mode);
    }

    Ok(settings)
}

#[tauri::command]
pub fn toggle_collapse_window(
    app: AppHandle,
    state: State<DbState>,
    collapsed: bool,
) -> Result<AppSettings, String> {
    let mut settings = {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::load_settings(&conn)?
    };

    if let Some(win) = app.get_webview_window("main") {
        let scale = win.scale_factor().unwrap_or(1.0);
        let size = win.inner_size().unwrap_or(PhysicalSize::new(388, 680));
        let width_logical = ((size.width as f64) / scale).round() as u32;

        if collapsed {
            if !settings.is_collapsed {
                let height_logical = ((size.height as f64) / scale).round() as u32;
                if height_logical >= 200 {
                    settings.window_width = Some(width_logical.max(340));
                    settings.window_height = Some(height_logical);
                }
            }
            let _ = win.set_size(tauri::LogicalSize::new(width_logical.max(340) as f64, 86.0));
        } else {
            let restore_w = settings.window_width.unwrap_or(388).max(340);
            let restore_h = settings.window_height.unwrap_or(680).max(460);
            let _ = win.set_size(tauri::LogicalSize::new(restore_w as f64, restore_h as f64));
        }
    }

    settings.is_collapsed = collapsed;
    {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::save_settings(&conn, &settings)?;
    }
    Ok(settings)
}

#[tauri::command]
pub fn save_window_geometry(app: AppHandle, state: State<DbState>) -> Result<(), String> {
    let win = match app.get_webview_window("main") {
        Some(w) => w,
        None => return Ok(()),
    };
    let mut settings = {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::load_settings(&conn)?
    };

    if let Ok(pos) = win.outer_position() {
        settings.window_x = Some(pos.x);
        settings.window_y = Some(pos.y);
    }

    if !settings.is_collapsed {
        let scale = win.scale_factor().unwrap_or(1.0);
        if let Ok(size) = win.inner_size() {
            let w = ((size.width as f64) / scale).round() as u32;
            let h = ((size.height as f64) / scale).round() as u32;
            if w >= 320 && h >= 260 {
                settings.window_width = Some(w);
                settings.window_height = Some(h);
            }
        }
    }

    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::save_settings(&conn, &settings)?;
    Ok(())
}

#[cfg(target_os = "macos")]
fn macos_plist_path() -> Option<std::path::PathBuf> {
    dirs_next::home_dir().map(|h| h.join("Library/LaunchAgents/tech.lanqiu.todaytask.plist"))
}

#[tauri::command]
pub fn get_autostart() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(run_key) = hkcu.open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Run") {
            let val: Result<String, _> = run_key.get_value("LanqiuTodayTask");
            return Ok(val.is_ok());
        }
        Ok(false)
    }
    #[cfg(target_os = "macos")]
    {
        Ok(macos_plist_path().map(|p| p.exists()).unwrap_or(false))
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        Ok(false)
    }
}

#[tauri::command]
pub fn set_autostart(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use winreg::enums::{HKEY_CURRENT_USER, KEY_WRITE};
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let run_key = hkcu
            .open_subkey_with_flags("Software\\Microsoft\\Windows\\CurrentVersion\\Run", KEY_WRITE)
            .map_err(|e| format!("无法访问开机自启注册表项: {e}"))?;

        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let path_str = format!("\"{}\"", exe.display());
            run_key
                .set_value("LanqiuTodayTask", &path_str)
                .map_err(|e| format!("写入开机自启失败: {e}"))?;
        } else {
            let _ = run_key.delete_value("LanqiuTodayTask");
        }
        Ok(enabled)
    }
    #[cfg(target_os = "macos")]
    {
        let plist_path = macos_plist_path().ok_or_else(|| "无法定位 LaunchAgents 目录".to_string())?;
        if enabled {
            if let Some(parent) = plist_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let plist_content = format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>tech.lanqiu.todaytask</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
"#,
                exe.display()
            );
            std::fs::write(&plist_path, plist_content).map_err(|e| format!("写入开机自启配置失败: {e}"))?;
        } else if plist_path.exists() {
            std::fs::remove_file(&plist_path).map_err(|e| format!("移除开机自启配置失败: {e}"))?;
        }
        Ok(enabled)
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = enabled;
        Ok(false)
    }
}

#[tauri::command]
pub fn get_db_info(state: State<DbState>) -> Result<String, String> {
    Ok(state.db_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_data_folder(state: State<DbState>) -> Result<(), String> {
    let dir = state
        .db_path
        .parent()
        .ok_or_else(|| "无法获取数据目录".to_string())?;

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn export_tasks_markdown(state: State<DbState>) -> Result<String, String> {
    let md = {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::export_all_tasks_markdown(&conn)?
    };

    let export_dir = dirs_next::desktop_dir()
        .or_else(dirs_next::download_dir)
        .or_else(|| state.db_path.parent().map(|p| p.to_path_buf()))
        .ok_or_else(|| "无法定位导出目录".to_string())?;

    let filename = format!("勾勾清单导出_{}.md", Local::now().format("%Y%m%d_%H%M%S"));
    let out_path = export_dir.join(filename);
    std::fs::write(&out_path, md.as_bytes()).map_err(|e| format!("写入导出文件失败: {e}"))?;
    Ok(out_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn export_tasks_json(state: State<DbState>) -> Result<String, String> {
    let json = {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::export_all_tasks_json(&conn)?
    };

    let export_dir = dirs_next::desktop_dir()
        .or_else(dirs_next::download_dir)
        .or_else(|| state.db_path.parent().map(|p| p.to_path_buf()))
        .ok_or_else(|| "无法定位导出目录".to_string())?;

    let filename = format!("勾勾清单备份_{}.json", Local::now().format("%Y%m%d_%H%M%S"));
    let out_path = export_dir.join(filename);
    std::fs::write(&out_path, json.as_bytes()).map_err(|e| format!("写入备份文件失败: {e}"))?;
    Ok(out_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn import_tasks_json(state: State<DbState>, json_str: String) -> Result<usize, String> {
    let mut conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::import_tasks_json(&mut conn, &json_str)
}

#[tauri::command]
pub fn update_global_shortcut(
    app: AppHandle,
    state: State<DbState>,
    shortcut_str: String,
) -> Result<AppSettings, String> {
    let trimmed = shortcut_str.trim().to_string();

    let mut settings = {
        let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        db::load_settings(&conn)?
    };
    let previous_shortcut = settings.global_shortcut.clone();

    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    if !trimmed.is_empty() {
        let parsed = Shortcut::from_str(&trimmed)
            .map_err(|e| format!("快捷键格式无效 ({trimmed}): {e}"))?;

        if let Err(err) = gs.register(parsed) {
            // 注册失败时回滚原快捷键
            if !previous_shortcut.is_empty() {
                if let Ok(prev_parsed) = Shortcut::from_str(&previous_shortcut) {
                    let _ = gs.register(prev_parsed);
                }
            }
            return Err(format!("快捷键「{trimmed}」可能已被系统或其他软件占用: {err}"));
        }
    }

    settings.global_shortcut = trimmed;
    let conn = state.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
    db::save_settings(&conn, &settings)?;
    Ok(settings)
}

pub fn restore_window_geometry(window: &WebviewWindow, settings: &AppSettings) {
    apply_window_mode(window, &settings.window_mode);

    let w = settings.window_width.unwrap_or(388).max(340);
    let h = if settings.is_collapsed {
        86
    } else {
        settings.window_height.unwrap_or(680).max(460)
    };
    let _ = window.set_size(tauri::LogicalSize::new(w as f64, h as f64));

    if let (Some(x), Some(y)) = (settings.window_x, settings.window_y) {
        if (-300..=5000).contains(&x) && (-100..=3000).contains(&y) {
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
    }
}
