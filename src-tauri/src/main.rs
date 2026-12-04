#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;
mod db;
mod models;

use db::DbState;
use std::path::PathBuf;
use std::str::FromStr;
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

fn resolve_db_path(app: &tauri::App) -> PathBuf {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let portable_dir = exe_dir.join("data");
            if portable_dir.exists() && portable_dir.is_dir() {
                return portable_dir.join("lanqiu_tasks.db");
            }
        }
    }
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("lanqiu_tasks.db")
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn toggle_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = win.hide();
        } else {
            show_main_window(app);
            let _ = app.emit("hotkey-focus-input", ());
        }
    }
}

fn switch_mode_from_tray(app: &tauri::AppHandle, mode: &str) {
    let state: tauri::State<DbState> = app.state();
    if let Ok(conn) = state.conn.lock() {
        if let Ok(mut settings) = db::load_settings(&conn) {
            settings.window_mode = mode.to_string();
            let _ = db::save_settings(&conn, &settings);
            if let Some(win) = app.get_webview_window("main") {
                commands::apply_window_mode(&win, mode);
            }
            let _ = app.emit("tray-window-mode", mode);
        }
    };
}

fn main() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_main_window(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            let db_path = resolve_db_path(app);
            let conn = db::init_db(&db_path).expect("无法初始化本地 SQLite 数据库");
            let initial_settings = db::load_settings(&conn).unwrap_or_default();

            app.manage(DbState {
                conn: Mutex::new(conn),
                db_path,
            });

            if let Some(win) = app.get_webview_window("main") {
                commands::restore_window_geometry(&win, &initial_settings);
            }

            // 按用户配置注册全局唤醒/隐藏热键（默认 Alt+Shift+L）
            let shortcut_str = initial_settings.global_shortcut.trim();
            if !shortcut_str.is_empty() {
                if let Ok(parsed) = Shortcut::from_str(shortcut_str) {
                    let _ = app.global_shortcut().register(parsed);
                }
            }

            // 构建系统托盘菜单
            let show_label = if shortcut_str.is_empty() {
                "显示 / 隐藏窗口".to_string()
            } else {
                format!("显示 / 隐藏 ({shortcut_str})")
            };
            let show_item =
                MenuItem::with_id(app, "show", &show_label, true, None::<&str>)?;
            let today_item =
                MenuItem::with_id(app, "goto_today", "回到今日任务", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let mode_desktop =
                MenuItem::with_id(app, "mode_desktop", "窗口：贴合桌面底层", true, None::<&str>)?;
            let mode_normal =
                MenuItem::with_id(app, "mode_normal", "窗口：普通窗口模式", true, None::<&str>)?;
            let mode_topmost =
                MenuItem::with_id(app, "mode_topmost", "窗口：永远置顶悬浮", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let open_data_item =
                MenuItem::with_id(app, "open_data", "打开数据库目录", true, None::<&str>)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "退出 勾勾清单", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &show_item,
                    &today_item,
                    &sep1,
                    &mode_desktop,
                    &mode_normal,
                    &mode_topmost,
                    &sep2,
                    &open_data_item,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("勾勾清单 (Alt+Shift+L 唤醒)")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => toggle_main_window(app),
                    "goto_today" => {
                        show_main_window(app);
                        let _ = app.emit("tray-goto-today", ());
                    }
                    "mode_desktop" => switch_mode_from_tray(app, "desktop"),
                    "mode_normal" => switch_mode_from_tray(app, "normal"),
                    "mode_topmost" => switch_mode_from_tray(app, "topmost"),
                    "open_data" => {
                        let state: tauri::State<DbState> = app.state();
                        let _ = commands::open_data_folder(state);
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                match event {
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                    WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                        let _ = window.emit("window-geometry-changed", ());
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_today_date,
            commands::get_tasks_by_date,
            commands::search_tasks,
            commands::get_date_summaries,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::restore_task,
            commands::clear_completed_tasks,
            commands::reorder_tasks,
            commands::rollover_unfinished,
            commands::get_pending_history_count,
            commands::get_settings,
            commands::update_settings,
            commands::toggle_collapse_window,
            commands::save_window_geometry,
            commands::get_autostart,
            commands::set_autostart,
            commands::get_db_info,
            commands::open_data_folder,
            commands::export_tasks_markdown,
            commands::export_tasks_json,
            commands::import_tasks_json,
            commands::update_global_shortcut,
        ])
        .run(tauri::generate_context!())
        .expect("启动 勾勾清单 失败");
}
