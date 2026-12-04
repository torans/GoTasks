use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskItem {
    pub id: i64,
    pub title: String,
    pub note: String,
    pub task_date: String,
    /// 1 = 高优先级 (紧急重要), 2 = 中优先级 (重要), 3 = 低优先级 (日常)
    pub priority: i32,
    pub sort_order: f64,
    /// 0 = 待办, 1 = 已完成, 2 = 已顺延到后续日期
    pub status: i32,
    pub source_date: Option<String>,
    pub rolled_to_date: Option<String>,
    pub created_at: i64,
    pub completed_at: Option<i64>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DateSummary {
    pub date: String,
    pub pending_count: i64,
    pub completed_count: i64,
    pub rolled_count: i64,
    pub high_pending_count: i64,
}

fn default_global_shortcut() -> String {
    "Alt+Shift+L".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,        // "dark" | "light"
    pub window_mode: String,  // "desktop" | "normal" | "topmost"
    pub is_locked: bool,
    pub is_collapsed: bool,
    pub auto_rollover: bool,
    #[serde(default)]
    pub show_empty_groups: bool,
    #[serde(default = "default_global_shortcut")]
    pub global_shortcut: String,
    pub opacity: f64,         // 0.65 .. 1.0
    pub window_x: Option<i32>,
    pub window_y: Option<i32>,
    pub window_width: Option<u32>,
    pub window_height: Option<u32>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            window_mode: "normal".to_string(),
            is_locked: false,
            is_collapsed: false,
            auto_rollover: true,
            show_empty_groups: false,
            global_shortcut: default_global_shortcut(),
            opacity: 0.94,
            window_x: None,
            window_y: None,
            window_width: Some(388),
            window_height: Some(680),
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
    pub note: Option<String>,
    pub task_date: String,
    pub priority: i32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTaskInput {
    pub id: i64,
    pub title: Option<String>,
    pub note: Option<String>,
    pub priority: Option<i32>,
    pub status: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskOrderItem {
    pub id: i64,
    pub priority: i32,
    pub sort_order: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RolloverResult {
    pub rolled_count: usize,
    pub target_date: String,
    pub tasks: Vec<TaskItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPayload {
    pub version: String,
    pub exported_at: i64,
    pub tasks: Vec<TaskItem>,
}
