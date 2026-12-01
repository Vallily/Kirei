use crate::{get_file_type, project_records::with_project, FileType};
use std::{
    fs,
    io::{ErrorKind, Read},
    path::{Component, Path, PathBuf},
};

fn audio_path(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let rel = Path::new(relative);
    if relative.contains(['\\', ':', '\0'])
        || relative.split('/').any(|p| matches!(p, "" | "." | ".."))
        || !rel.components().all(|c| matches!(c, Component::Normal(_)))
    {
        return Err("需要相对音频路径".into());
    }
    let full = fs::canonicalize(root.join(rel)).map_err(|e| format!("{relative}：{e}"))?;
    if !full.starts_with(root) || !full.is_file() || get_file_type(&full) != Some(FileType::Audio) {
        return Err("文件不在当前项目的音频范围内".into());
    }
    Ok(full)
}

#[tauri::command]
pub(crate) fn check_audio_access(
    app: tauri::AppHandle,
    id: String,
    root: String,
    relative: Option<String>,
) -> Result<(), String> {
    with_project(&app, &id, &root, "audio-read", |base| {
        if let Some(rel) = relative {
            audio_path(base, &rel)?;
        }
        Ok(())
    })
}

#[tauri::command]
pub(crate) fn read_audio_caption(
    app: tauri::AppHandle,
    id: String,
    root: String,
    relative: String,
) -> Result<Option<String>, String> {
    with_project(&app, &id, &root, "audio-read", |base| {
        let caption = audio_path(base, &relative)?.with_extension("lab");
        let real = match fs::canonicalize(&caption) {
            Ok(path) => path,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(format!("{}：{e}", caption.display())),
        };
        if !real.starts_with(base) || real != caption {
            return Err("字幕路径超出项目或关联到其他文件".into());
        }
        let mut text = String::new();
        fs::File::open(&real)
            .and_then(|f| f.take(1024 * 1024 + 1).read_to_string(&mut text))
            .map_err(|e| format!("{}：{e}", real.display()))?;
        if text.len() > 1024 * 1024 {
            return Err("字幕超过 1 MiB".into());
        }
        Ok(Some(text))
    })
}

#[tauri::command]
pub(crate) async fn audio_properties(
    app: tauri::AppHandle,
    id: String,
    root: String,
    relative: String,
) -> Result<(Option<f64>, Option<u32>), String> {
    let path = with_project(&app, &id, &root, "audio-read", |base| {
        audio_path(base, &relative)
    })?;
    tauri::async_runtime::spawn_blocking(move || crate::audio_details::get_audio_metadata(&path))
        .await
        .map_err(|e| e.to_string())
}
