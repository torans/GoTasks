use crate::models::{
    AppSettings, BackupPayload, CreateTaskInput, DateSummary, RolloverResult, TaskItem,
    TaskOrderItem, UpdateTaskInput,
};
use chrono::Local;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub struct DbState {
    pub conn: Mutex<Connection>,
    pub db_path: PathBuf,
}

fn now_ms() -> i64 {
    Local::now().timestamp_millis()
}

pub fn today_str() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

pub fn init_db(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("创建数据目录失败: {e}"))?;
    }

    let conn = Connection::open(db_path).map_err(|e| format!("打开 SQLite 数据库失败: {e}"))?;

    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA busy_timeout = 5000;

        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            task_date TEXT NOT NULL,
            priority INTEGER NOT NULL DEFAULT 2,
            sort_order REAL NOT NULL DEFAULT 1024.0,
            status INTEGER NOT NULL DEFAULT 0,
            source_date TEXT DEFAULT NULL,
            rolled_to_date TEXT DEFAULT NULL,
            created_at INTEGER NOT NULL,
            completed_at INTEGER DEFAULT NULL,
            updated_at INTEGER NOT NULL,
            deleted_at INTEGER DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        ",
    )
    .map_err(|e| format!("初始化数据库表结构失败: {e}"))?;

    // 兼容旧版本库的增量迁移：确保 deleted_at 字段存在
    let has_deleted_at: bool = conn
        .prepare("PRAGMA table_info(tasks)")
        .map_err(|e| e.to_string())?
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .filter_map(Result::ok)
        .any(|col| col == "deleted_at");

    if !has_deleted_at {
        conn.execute("ALTER TABLE tasks ADD COLUMN deleted_at INTEGER DEFAULT NULL", [])
            .map_err(|e| format!("迁移 deleted_at 字段失败: {e}"))?;
    }

    conn.execute_batch(
        "
        CREATE INDEX IF NOT EXISTS idx_tasks_date_status_prio
            ON tasks(task_date, deleted_at, status, priority, sort_order);

        CREATE INDEX IF NOT EXISTS idx_tasks_pending_date
            ON tasks(deleted_at, status, task_date);
        ",
    )
    .map_err(|e| format!("创建索引失败: {e}"))?;

    // 自动清理超过 7 天的已软删记录
    let seven_days_ago = now_ms() - 7 * 24 * 60 * 60 * 1000;
    let _ = conn.execute(
        "DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at < ?1",
        params![seven_days_ago],
    );

    Ok(conn)
}

fn map_task_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaskItem> {
    Ok(TaskItem {
        id: row.get(0)?,
        title: row.get(1)?,
        note: row.get(2)?,
        task_date: row.get(3)?,
        priority: row.get(4)?,
        sort_order: row.get(5)?,
        status: row.get(6)?,
        source_date: row.get(7)?,
        rolled_to_date: row.get(8)?,
        created_at: row.get(9)?,
        completed_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

pub fn list_tasks_by_date(conn: &Connection, date: &str) -> Result<Vec<TaskItem>, String> {
    let mut stmt = conn
        .prepare(
            "
            SELECT id, title, note, task_date, priority, sort_order, status,
                   source_date, rolled_to_date, created_at, completed_at, updated_at
            FROM tasks
            WHERE task_date = ?1 AND deleted_at IS NULL
            ORDER BY status ASC, priority ASC, sort_order ASC, id ASC
            ",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![date], map_task_row)
        .map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for item in rows {
        result.push(item.map_err(|e| e.to_string())?);
    }
    Ok(result)
}

pub fn search_tasks(conn: &Connection, query: &str) -> Result<Vec<TaskItem>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    let pattern = format!("%{}%", q);
    let mut stmt = conn
        .prepare(
            "
            SELECT id, title, note, task_date, priority, sort_order, status,
                   source_date, rolled_to_date, created_at, completed_at, updated_at
            FROM tasks
            WHERE deleted_at IS NULL AND (title LIKE ?1 OR note LIKE ?1)
            ORDER BY task_date DESC, status ASC, priority ASC, sort_order ASC
            LIMIT 60
            ",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![pattern], map_task_row)
        .map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for item in rows {
        result.push(item.map_err(|e| e.to_string())?);
    }
    Ok(result)
}

pub fn list_date_summaries(
    conn: &Connection,
    start_date: &str,
    end_date: &str,
) -> Result<Vec<DateSummary>, String> {
    let mut stmt = conn
        .prepare(
            "
            SELECT
                task_date,
                SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS pending_count,
                SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed_count,
                SUM(CASE WHEN status = 2 THEN 1 ELSE 0 END) AS rolled_count,
                SUM(CASE WHEN status = 0 AND priority = 1 THEN 1 ELSE 0 END) AS high_pending_count
            FROM tasks
            WHERE deleted_at IS NULL AND task_date >= ?1 AND task_date <= ?2
            GROUP BY task_date
            ORDER BY task_date ASC
            ",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![start_date, end_date], |row| {
            Ok(DateSummary {
                date: row.get(0)?,
                pending_count: row.get(1)?,
                completed_count: row.get(2)?,
                rolled_count: row.get(3)?,
                high_pending_count: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut result = Vec::new();
    for item in rows {
        result.push(item.map_err(|e| e.to_string())?);
    }
    Ok(result)
}

pub fn create_task(conn: &Connection, input: CreateTaskInput) -> Result<TaskItem, String> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err("任务标题不能为空".to_string());
    }
    let priority = input.priority.clamp(1, 3);
    let note = input.note.unwrap_or_default().trim().to_string();
    let now = now_ms();

    let max_order: Option<f64> = conn
        .query_row(
            "SELECT MAX(sort_order) FROM tasks WHERE task_date = ?1 AND priority = ?2 AND status = 0 AND deleted_at IS NULL",
            params![input.task_date, priority],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .flatten();

    let next_order = max_order.unwrap_or(0.0) + 1024.0;

    conn.execute(
        "
        INSERT INTO tasks (title, note, task_date, priority, sort_order, status, created_at, updated_at, deleted_at)
        VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?6, NULL)
        ",
        params![title, note, input.task_date, priority, next_order, now],
    )
    .map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();
    get_task_by_id(conn, id)
}

pub fn get_task_by_id(conn: &Connection, id: i64) -> Result<TaskItem, String> {
    conn.query_row(
        "
        SELECT id, title, note, task_date, priority, sort_order, status,
               source_date, rolled_to_date, created_at, completed_at, updated_at
        FROM tasks WHERE id = ?1 AND deleted_at IS NULL
        ",
        params![id],
        map_task_row,
    )
    .map_err(|e| format!("未找到任务 (id={id}): {e}"))
}

pub fn update_task(conn: &Connection, input: UpdateTaskInput) -> Result<TaskItem, String> {
    let existing = get_task_by_id(conn, input.id)?;
    let now = now_ms();

    let next_title = match input.title {
        Some(t) => {
            let trimmed = t.trim().to_string();
            if trimmed.is_empty() {
                return Err("任务标题不能为空".to_string());
            }
            trimmed
        }
        None => existing.title,
    };
    let next_note = input.note.map(|n| n.trim().to_string()).unwrap_or(existing.note);
    let next_priority = input.priority.map(|p| p.clamp(1, 3)).unwrap_or(existing.priority);
    let next_status = input.status.unwrap_or(existing.status);

    let next_completed_at = if next_status == 1 && existing.status != 1 {
        Some(now)
    } else if next_status == 0 {
        None
    } else {
        existing.completed_at
    };

    let next_sort_order = if next_priority != existing.priority && next_status == 0 {
        let max_order: Option<f64> = conn
            .query_row(
                "SELECT MAX(sort_order) FROM tasks WHERE task_date = ?1 AND priority = ?2 AND status = 0 AND deleted_at IS NULL AND id != ?3",
                params![existing.task_date, next_priority, existing.id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .flatten();
        max_order.unwrap_or(0.0) + 1024.0
    } else {
        existing.sort_order
    };

    conn.execute(
        "
        UPDATE tasks
        SET title = ?1, note = ?2, priority = ?3, sort_order = ?4, status = ?5,
            completed_at = ?6, updated_at = ?7
        WHERE id = ?8 AND deleted_at IS NULL
        ",
        params![
            next_title,
            next_note,
            next_priority,
            next_sort_order,
            next_status,
            next_completed_at,
            now,
            input.id
        ],
    )
    .map_err(|e| e.to_string())?;

    get_task_by_id(conn, input.id)
}

/// 软删除：保留 sortOrder / sourceDate / createdAt，方便点击“撤销”无损恢复
pub fn delete_task(conn: &Connection, id: i64) -> Result<(), String> {
    let now = now_ms();
    conn.execute(
        "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// 无损恢复软删除的任务
pub fn restore_task(conn: &Connection, id: i64) -> Result<TaskItem, String> {
    let now = now_ms();
    conn.execute(
        "UPDATE tasks SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )
    .map_err(|e| e.to_string())?;
    get_task_by_id(conn, id)
}

pub fn clear_completed_tasks(conn: &Connection, date: &str) -> Result<usize, String> {
    let now = now_ms();
    let affected = conn
        .execute(
            "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE task_date = ?2 AND status = 1 AND deleted_at IS NULL",
            params![now, date],
        )
        .map_err(|e| e.to_string())?;
    Ok(affected)
}

pub fn reorder_tasks(conn: &mut Connection, items: Vec<TaskOrderItem>) -> Result<(), String> {
    let now = now_ms();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("UPDATE tasks SET priority = ?1, sort_order = ?2, updated_at = ?3 WHERE id = ?4 AND deleted_at IS NULL")
            .map_err(|e| e.to_string())?;
        for item in items {
            stmt.execute(params![item.priority.clamp(1, 3), item.sort_order, now, item.id])
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn rollover_tasks(
    conn: &mut Connection,
    target_date: &str,
    from_date: Option<&str>,
    single_task_id: Option<i64>,
) -> Result<RolloverResult, String> {
    let now = now_ms();
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let candidates: Vec<TaskItem> = if let Some(task_id) = single_task_id {
        let mut stmt = tx
            .prepare(
                "
                SELECT id, title, note, task_date, priority, sort_order, status,
                       source_date, rolled_to_date, created_at, completed_at, updated_at
                FROM tasks
                WHERE id = ?1 AND status = 0 AND deleted_at IS NULL AND task_date != ?2
                ",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![task_id, target_date], map_task_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
    } else if let Some(src_date) = from_date {
        let mut stmt = tx
            .prepare(
                "
                SELECT id, title, note, task_date, priority, sort_order, status,
                       source_date, rolled_to_date, created_at, completed_at, updated_at
                FROM tasks
                WHERE task_date = ?1 AND status = 0 AND deleted_at IS NULL AND task_date != ?2
                ORDER BY priority ASC, sort_order ASC, id ASC
                ",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![src_date, target_date], map_task_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
    } else {
        let mut stmt = tx
            .prepare(
                "
                SELECT id, title, note, task_date, priority, sort_order, status,
                       source_date, rolled_to_date, created_at, completed_at, updated_at
                FROM tasks
                WHERE task_date < ?1 AND status = 0 AND deleted_at IS NULL
                ORDER BY task_date ASC, priority ASC, sort_order ASC, id ASC
                ",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![target_date], map_task_row)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
    };

    let mut inserted_ids = Vec::with_capacity(candidates.len());
    for item in &candidates {
        let origin_date = item
            .source_date
            .clone()
            .unwrap_or_else(|| item.task_date.clone());

        let max_order: Option<f64> = tx
            .query_row(
                "SELECT MAX(sort_order) FROM tasks WHERE task_date = ?1 AND priority = ?2 AND status = 0 AND deleted_at IS NULL",
                params![target_date, item.priority],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .flatten();

        let next_order = max_order.unwrap_or(0.0) + 1024.0;

        tx.execute(
            "
            INSERT INTO tasks (title, note, task_date, priority, sort_order, status, source_date, created_at, updated_at, deleted_at)
            VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, ?7, NULL)
            ",
            params![
                item.title,
                item.note,
                target_date,
                item.priority,
                next_order,
                origin_date,
                now
            ],
        )
        .map_err(|e| e.to_string())?;

        inserted_ids.push(tx.last_insert_rowid());

        tx.execute(
            "UPDATE tasks SET status = 2, rolled_to_date = ?1, updated_at = ?2 WHERE id = ?3",
            params![target_date, now, item.id],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())?;

    let tasks = list_tasks_by_date(conn, target_date)?;
    Ok(RolloverResult {
        rolled_count: inserted_ids.len(),
        target_date: target_date.to_string(),
        tasks,
    })
}

pub fn count_unfinished_before(conn: &Connection, today: &str) -> Result<i64, String> {
    conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE task_date < ?1 AND status = 0 AND deleted_at IS NULL",
        params![today],
        |row| row.get(0),
    )
    .map_err(|e| e.to_string())
}

pub fn load_settings(conn: &Connection) -> Result<AppSettings, String> {
    let json: Option<String> = conn
        .query_row(
            "SELECT value FROM settings WHERE key = 'app_settings'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    match json {
        Some(raw) => serde_json::from_str::<AppSettings>(&raw).or_else(|_| Ok(AppSettings::default())),
        None => Ok(AppSettings::default()),
    }
}

pub fn save_settings(conn: &Connection, settings: &AppSettings) -> Result<(), String> {
    let raw = serde_json::to_string(settings).map_err(|e| e.to_string())?;
    conn.execute(
        "
        INSERT INTO settings (key, value) VALUES ('app_settings', ?1)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        ",
        params![raw],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn export_all_tasks_markdown(conn: &Connection) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "
            SELECT id, title, note, task_date, priority, sort_order, status,
                   source_date, rolled_to_date, created_at, completed_at, updated_at
            FROM tasks
            WHERE deleted_at IS NULL
            ORDER BY task_date DESC, status ASC, priority ASC, sort_order ASC
            ",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], map_task_row)
        .map_err(|e| e.to_string())?;

    let mut md = String::from("# 勾勾清单导出记录\n\n");
    let mut current_date = String::new();

    for item in rows {
        let task = item.map_err(|e| e.to_string())?;
        if task.task_date != current_date {
            current_date = task.task_date.clone();
            md.push_str(&format!("## {}\n\n", current_date));
        }
        let prio_label = match task.priority {
            1 => "【高】",
            2 => "【中】",
            _ => "【低】",
        };
        let check = match task.status {
            1 => "[x]",
            2 => "[→]",
            _ => "[ ]",
        };
        let suffix = if let Some(ref to_d) = task.rolled_to_date {
            format!(" *(已顺延至 {to_d})*")
        } else if let Some(ref from_d) = task.source_date {
            format!(" *(延自 {from_d})*")
        } else {
            String::new()
        };
        md.push_str(&format!("- {} {} {}{}\n", check, prio_label, task.title, suffix));
        if !task.note.is_empty() {
            md.push_str(&format!("  > {}\n", task.note));
        }
    }

    Ok(md)
}

pub fn export_all_tasks_json(conn: &Connection) -> Result<String, String> {
    let mut stmt = conn
        .prepare(
            "
            SELECT id, title, note, task_date, priority, sort_order, status,
                   source_date, rolled_to_date, created_at, completed_at, updated_at
            FROM tasks
            WHERE deleted_at IS NULL
            ORDER BY task_date ASC, status ASC, priority ASC, sort_order ASC
            ",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], map_task_row)
        .map_err(|e| e.to_string())?;

    let mut tasks = Vec::new();
    for item in rows {
        tasks.push(item.map_err(|e| e.to_string())?);
    }

    let payload = BackupPayload {
        version: "1.0.0".to_string(),
        exported_at: now_ms(),
        tasks,
    };
    serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())
}

pub fn import_tasks_json(conn: &mut Connection, json_str: &str) -> Result<usize, String> {
    let payload: BackupPayload =
        serde_json::from_str(json_str).map_err(|e| format!("备份 JSON 格式无效: {e}"))?;

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut imported = 0usize;

    for task in payload.tasks {
        let exists: i64 = tx
            .query_row(
                "SELECT COUNT(*) FROM tasks WHERE task_date = ?1 AND title = ?2 AND created_at = ?3 AND deleted_at IS NULL",
                params![task.task_date, task.title, task.created_at],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if exists == 0 {
            tx.execute(
                "
                INSERT INTO tasks (title, note, task_date, priority, sort_order, status, source_date, rolled_to_date, created_at, completed_at, updated_at, deleted_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, NULL)
                ",
                params![
                    task.title,
                    task.note,
                    task.task_date,
                    task.priority.clamp(1, 3),
                    task.sort_order,
                    task.status,
                    task.source_date,
                    task.rolled_to_date,
                    task.created_at,
                    task.completed_at,
                    task.updated_at,
                ],
            )
            .map_err(|e| e.to_string())?;
            imported += 1;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_mem_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "
            CREATE TABLE tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                task_date TEXT NOT NULL,
                priority INTEGER NOT NULL DEFAULT 2,
                sort_order REAL NOT NULL DEFAULT 1024.0,
                status INTEGER NOT NULL DEFAULT 0,
                source_date TEXT DEFAULT NULL,
                rolled_to_date TEXT DEFAULT NULL,
                created_at INTEGER NOT NULL,
                completed_at INTEGER DEFAULT NULL,
                updated_at INTEGER NOT NULL,
                deleted_at INTEGER DEFAULT NULL
            );
            CREATE TABLE settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            ",
        )
        .unwrap();
        conn
    }

    #[test]
    fn test_crud_soft_delete_restore_and_search() {
        let mut conn = setup_mem_db();
        let t1 = create_task(
            &conn,
            CreateTaskInput {
                title: "写周报".into(),
                note: Some("下午三点前".into()),
                task_date: "2026-12-03".into(),
                priority: 2,
            },
        )
        .unwrap();
        let t2 = create_task(
            &conn,
            CreateTaskInput {
                title: "修线上 Bug".into(),
                note: None,
                task_date: "2026-12-03".into(),
                priority: 1,
            },
        )
        .unwrap();

        reorder_tasks(
            &mut conn,
            vec![
                TaskOrderItem {
                    id: t1.id,
                    priority: 1,
                    sort_order: 1024.0,
                },
                TaskOrderItem {
                    id: t2.id,
                    priority: 1,
                    sort_order: 2048.0,
                },
            ],
        )
        .unwrap();

        // 软删除 t1 并无损恢复
        delete_task(&conn, t1.id).unwrap();
        assert_eq!(list_tasks_by_date(&conn, "2026-12-03").unwrap().len(), 1);

        let restored = restore_task(&conn, t1.id).unwrap();
        assert_eq!(restored.priority, 1);
        assert_eq!(restored.sort_order, 1024.0);
        assert_eq!(list_tasks_by_date(&conn, "2026-12-03").unwrap().len(), 2);

        // 全局搜索
        let found = search_tasks(&conn, "周报").unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].id, t1.id);
    }

    #[test]
    fn test_rollover_and_json_backup_roundtrip() {
        let mut conn = setup_mem_db();
        let old_pending = create_task(
            &conn,
            CreateTaskInput {
                title: "昨日未完成任务".into(),
                note: None,
                task_date: "2026-12-02".into(),
                priority: 1,
            },
        )
        .unwrap();

        let res1 = rollover_tasks(&mut conn, "2026-12-03", None, None).unwrap();
        assert_eq!(res1.rolled_count, 1);
        assert_eq!(res1.tasks[0].source_date.as_deref(), Some("2026-12-02"));

        let res2 = rollover_tasks(&mut conn, "2026-12-03", None, None).unwrap();
        assert_eq!(res2.rolled_count, 0);

        let yesterday_tasks = list_tasks_by_date(&conn, "2026-12-02").unwrap();
        let rolled_src = yesterday_tasks.iter().find(|t| t.id == old_pending.id).unwrap();
        assert_eq!(rolled_src.status, 2);

        // JSON 导出后导入新库
        let backup = export_all_tasks_json(&conn).unwrap();
        let mut conn2 = setup_mem_db();
        let count = import_tasks_json(&mut conn2, &backup).unwrap();
        assert_eq!(count, 2);
        // 重复导入幂等去重
        let count_dup = import_tasks_json(&mut conn2, &backup).unwrap();
        assert_eq!(count_dup, 0);
    }
}
