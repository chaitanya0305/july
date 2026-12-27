use super::helpers::{_download_files_internal, err_to_string};
use super::models::DownloadItem;
use crate::core::app::commands::get_jan_data_folder_path;
use crate::core::filesystem::helpers::resolve_path_within_jan_data_folder;
use crate::core::state::AppState;
use std::collections::HashMap;
use tauri::{Runtime, State};

#[tauri::command]
pub async fn download_files<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    items: Vec<DownloadItem>,
    task_id: &str,
    headers: HashMap<String, String>,
) -> Result<(), String> {
    let run = state.download_manager.lock().await.start_run(task_id);
    let result = _download_files_internal(
        app.clone(),
        &items,
        &headers,
        task_id,
        true,
        run.token.clone(),
    )
    .await;

    let discard_files = state
        .download_manager
        .lock()
        .await
        .finish_run(task_id, &run);

    if discard_files {
        let jan_data_folder = get_jan_data_folder_path(app.clone());
        for item in items {
            if let Ok((_, save_path)) =
                resolve_path_within_jan_data_folder(&jan_data_folder, &item.save_path)
            {
                let _ = std::fs::remove_file(&save_path);
                let _ = std::fs::remove_file(with_appended_ext(&save_path, "tmp"));
                let _ = std::fs::remove_file(with_appended_ext(&save_path, "url"));
            }
        }
    }

    result.map_err(err_to_string)
}

fn with_appended_ext(path: &std::path::Path, ext: &str) -> std::path::PathBuf {
    match path.extension() {
        Some(cur) if !cur.is_empty() => {
            path.with_extension(format!("{}.{ext}", cur.to_string_lossy()))
        }
        _ => path.with_extension(ext),
    }
}

#[tauri::command]
pub async fn cancel_download_task(state: State<'_, AppState>, task_id: &str) -> Result<(), String> {
    // NOTE: might want to add User-Agent header
    if state.download_manager.lock().await.cancel(task_id) {
        log::info!("Cancelled download task: {task_id}");
        Ok(())
    } else {
        Err(format!("No download task: {task_id}"))
    }
}

#[tauri::command]
pub async fn pause_download_task(state: State<'_, AppState>, task_id: &str) -> Result<(), String> {
    if state.download_manager.lock().await.pause(task_id) {
        log::info!("Paused download task: {task_id}");
        Ok(())
    } else {
        Err(format!("No download task: {task_id}"))
    }
}
