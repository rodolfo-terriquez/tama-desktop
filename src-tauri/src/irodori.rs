//! Only the native folder picker can register a speech.cpp installation.
use crate::irodori_runtime::{collect, Job, Runtime, FAILED, MISSING};
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

fn runtime(app: &AppHandle) -> Result<Runtime, String> {
    let data = app.path().app_data_dir().map_err(|_| MISSING)?;
    let root = match fs::read_to_string(data.join("irodori-folder.json")) {
        Ok(v) => serde_json::from_str::<PathBuf>(&v).map_err(|_| MISSING)?,
        Err(_) => data.join("engines").join("irodori"),
    };
    if !root.is_absolute() {
        return Err(MISSING.into());
    }
    Runtime::find(&root, cfg!(windows))
}

#[tauri::command]
pub fn irodori_available(app: AppHandle) -> bool {
    runtime(&app).is_ok_and(|runtime| runtime.model_ready())
}

#[tauri::command]
pub async fn choose_irodori(app: AppHandle) -> Result<bool, String> {
    let Some(selected) = app
        .dialog()
        .file()
        .set_title("Irodori · speech.cpp")
        .blocking_pick_folder()
    else {
        return Ok(false);
    };
    let folder = selected.into_path().map_err(|_| MISSING)?;
    if !Runtime::find(&folder, cfg!(windows))?.model_ready() {
        return Err(MISSING.into());
    }
    let data = app.path().app_data_dir().map_err(|_| MISSING)?;
    fs::create_dir_all(&data).map_err(|_| MISSING)?;
    fs::write(
        data.join("irodori-folder.json"),
        serde_json::to_vec(&folder).map_err(|_| MISSING)?,
    )
    .map_err(|_| "Could not save the Irodori folder.")?;
    Ok(true)
}

#[derive(Default)]
pub struct Jobs(Mutex<HashMap<String, Job>>);
impl Jobs {
    pub fn shutdown(&self) {
        for child in self.0.lock().unwrap().values() {
            let _ = child.lock().unwrap().kill();
        }
    }
}
#[tauri::command]
pub fn cancel_irodori(jobs: State<'_, Jobs>, request_id: String) {
    if let Some(child) = jobs.0.lock().unwrap().get(&request_id) {
        let _ = child.lock().unwrap().kill();
    }
}

#[tauri::command]
pub async fn synthesize_irodori(
    app: AppHandle,
    jobs: State<'_, Jobs>,
    request_id: String,
    text: String,
    rate: f64,
) -> Result<tauri::ipc::Response, String> {
    if text.trim().is_empty() || text.len() > 4096 || request_id.len() > 64 {
        return Err("Invalid Irodori request.".into());
    }
    let job = {
        let mut active = jobs.0.lock().unwrap();
        if active.contains_key(&request_id) || active.len() >= 2 {
            return Err("Irodori busy.".into());
        }
        let child = runtime(&app)?.command(rate)?.spawn().map_err(|_| FAILED)?;
        let job = Arc::new(Mutex::new(child));
        active.insert(request_id.clone(), job.clone());
        job
    };
    let result = tauri::async_runtime::spawn_blocking(move || collect(job, text)).await;
    jobs.0.lock().unwrap().remove(&request_id);
    result.map_err(|_| FAILED)?.map(tauri::ipc::Response::new)
}
