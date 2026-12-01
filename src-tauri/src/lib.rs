mod extension_package;
mod github_release;
mod installed_extensions;
mod project_records;
mod extension_audio;
mod audio_details;
mod export_text;
mod reference_json;

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::process::Command;
use walkdir::WalkDir;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{Emitter, Manager};
use notify_debouncer_mini::{new_debouncer, notify::RecursiveMode, notify::RecommendedWatcher, Debouncer};
use std::time::Duration;
use tauri::State;

static CANCEL_SCAN: AtomicBool = AtomicBool::new(false);

struct WatcherState(Mutex<(Option<std::path::PathBuf>, Option<Debouncer<RecommendedWatcher>>)>);

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq)]
pub enum FileType {
    Video,
    Image,
    Audio,
    Installer,
    Archive,
    Text,
    Unknown,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileInfo {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub parent_dir: String,
    pub modified_time: u64,
    pub file_type: FileType,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FolderSummary {
    pub path: String,
    pub name: String,
    pub file_count: usize,
    pub total_size: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanResult {
    pub folders: Vec<FolderSummary>,
    pub files: Vec<FileInfo>,
}

const VIDEO_EXTENSIONS: &[&str] = &["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm"];
const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic"];
const AUDIO_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a"];

fn get_file_type(path: &Path) -> Option<FileType> {
    if let Some(ext) = path.extension().and_then(|s| s.to_str()) {
        let ext_lower = ext.to_lowercase();
        if VIDEO_EXTENSIONS.contains(&ext_lower.as_str()) {
            return Some(FileType::Video);
        } else if IMAGE_EXTENSIONS.contains(&ext_lower.as_str()) {
            return Some(FileType::Image);
        } else if AUDIO_EXTENSIONS.contains(&ext_lower.as_str()) {
            return Some(FileType::Audio);
        }
    }
    None
}

#[tauri::command]
async fn cancel_scan() {
    CANCEL_SCAN.store(true, Ordering::SeqCst);
}

#[tauri::command]
fn show_in_explorer(path: String) -> Result<(), String> {
    let path_obj = Path::new(&path);
    #[cfg(target_os = "windows")]
    {
        if path_obj.is_dir() {
            Command::new("explorer").arg(&path).spawn().map_err(|e| e.to_string())?;
        } else {
            Command::new("explorer").arg("/select,").arg(&path).spawn().map_err(|e| e.to_string())?;
        }
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg("-R").arg(&path).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        let parent = path_obj.parent().unwrap_or(path_obj);
        Command::new("xdg-open").arg(parent).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn scan_directory(app: tauri::AppHandle, path: String, max_depth: usize, max_items: usize, target_types: Vec<FileType>) -> Result<ScanResult, String> {
    CANCEL_SCAN.store(false, Ordering::SeqCst);
    let mut files = Vec::new();
    let mut folder_map = std::collections::HashMap::new();
    
    let mut last_emit = std::time::Instant::now();
    let mut it = WalkDir::new(&path).into_iter();

    while let Some(result) = it.next() {
        if CANCEL_SCAN.load(Ordering::SeqCst) {
            return Err("SCAN_CANCELLED".to_string());
        }

        match result {
            Ok(entry) => {
                let path_obj = entry.path();
                let depth = entry.depth();
                
                if path_obj.is_dir() {
                    if last_emit.elapsed().as_millis() > 50 {
                        let _ = app.emit("scan-progress", path_obj.to_string_lossy().to_string());
                        last_emit = std::time::Instant::now();
                    }
                    
                    let mut is_skipped = false;

                    if depth >= max_depth {
                        is_skipped = true;
                    } else {
                        match std::fs::read_dir(path_obj) {
                            Ok(read_dir) => {
                                let count = read_dir.count();
                                if count > max_items {
                                    is_skipped = true;
                                }
                            },
                            Err(_) => {
                                is_skipped = true;
                            }
                        }
                    }

                    if is_skipped {
                        it.skip_current_dir();
                    }
                } else if path_obj.is_file() {
                    if let Some(file_type) = get_file_type(path_obj) {
                        if target_types.contains(&file_type) {
                            if let Ok(metadata) = fs::metadata(path_obj) {
                                let parent_dir = path_obj
                                    .parent()
                                    .unwrap_or_else(|| Path::new(""))
                                    .to_string_lossy()
                                    .to_string();

                                let modified_time = metadata
                                    .modified()
                                    .ok()
                                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                                    .map(|d| d.as_secs())
                                    .unwrap_or(0);

                                let file = FileInfo {
                                    name: entry.file_name().to_string_lossy().to_string(),
                                    path: path_obj.to_string_lossy().to_string(),
                                    size: metadata.len(),
                                    parent_dir: parent_dir.clone(),
                                    modified_time,
                                    file_type,
                                };

                                files.push(file.clone());

                                let entry = folder_map.entry(parent_dir.clone()).or_insert_with(|| {
                                    let name = Path::new(&parent_dir)
                                        .file_name()
                                        .unwrap_or_else(|| std::ffi::OsStr::new(""))
                                        .to_string_lossy()
                                        .to_string();
                                    FolderSummary {
                                        path: parent_dir,
                                        name,
                                        file_count: 0,
                                        total_size: 0,
                                    }
                                });

                                entry.file_count += 1;
                                entry.total_size += file.size;
                            }
                        }
                    }
                }
            },
            Err(e) => {
                if let Some(path_obj) = e.path() {
                    if path_obj.is_dir() {
                        // 访问失败，直接无视，不记录
                    }
                }
            }
        }
    }

    let mut folders: Vec<FolderSummary> = folder_map.into_values().collect();
    folders.sort_by(|a, b| a.path.cmp(&b.path));

    Ok(ScanResult { folders, files })
}

#[tauri::command]
async fn move_to_trash(path: String) -> Result<(), String> {
    trash::delete(&path).map_err(|e| format!("Failed to move to trash: {}", e))
}

#[tauri::command]
async fn extract_thumbnail(video_path: String) -> Result<String, String> {
    // 存在当前项目的文件夹里 (开发模式下是 videomanager 目录，打包后是 exe 所在目录)
    let cache_dir = std::env::current_dir().map_err(|e| e.to_string())?.join(".kirei_thumbnails");
    
    if !cache_dir.exists() {
        fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
    }

    // 生成安全的文件名
    let safe_name = video_path.replace("\\", "_").replace(":", "_").replace("/", "_") + ".jpg";
    let thumb_path = cache_dir.join(safe_name);

    // 如果已经存在，直接返回
    if thumb_path.exists() {
        return Ok(thumb_path.to_string_lossy().to_string());
    }

    #[cfg(target_os = "windows")]
    use std::os::windows::process::CommandExt;

    let mut cmd = Command::new("ffmpeg");
    cmd.args(&[
        "-i", &video_path,
        "-ss", "00:00:00", // 修改为0秒避免极短视频崩溃
        "-vframes", "1",
        "-vf", "scale=320:-1",
        "-q:v", "5",
        "-y",
        &thumb_path.to_string_lossy()
    ]);
    
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000); 

    let output = cmd.output().map_err(|_| "未检测到 ffmpeg，请确保已安装配置。".to_string())?;

    if output.status.success() {
        Ok(thumb_path.to_string_lossy().to_string())
    } else {
        Err(format!("FFmpeg error: {}", String::from_utf8_lossy(&output.stderr)))
    }
}

#[tauri::command]
async fn rename_video(old_path: String, new_name: String) -> Result<String, String> {
    let old_p = Path::new(&old_path);
    if let Some(parent) = old_p.parent() {
        let new_p = parent.join(&new_name);
        fs::rename(old_p, &new_p).map_err(|e| e.to_string())?;
        Ok(new_p.to_string_lossy().to_string())
    } else {
        Err("Invalid path".to_string())
    }
}

#[tauri::command]
fn watch_directory(app: tauri::AppHandle, state: State<'_, WatcherState>, path: String, target_types: Vec<FileType>) -> Result<(), String> {
    let mut watcher = state.0.lock().map_err(|e| e.to_string())?;
    *watcher = (None, None);
    
    watcher.0 = Some(fs::canonicalize(&path).map_err(|e| e.to_string())?);
    let app_handle = app.clone();
    let mut debouncer = new_debouncer(Duration::from_millis(500), move |res: Result<Vec<notify_debouncer_mini::DebouncedEvent>, _>| {
        if let Ok(events) = res {
            let mut should_emit = false;
            for event in events {
                if event.path.extension().is_none() {
                    // No extension, might be a folder operation (create/delete/rename)
                    should_emit = true;
                    break;
                } else if let Some(file_type) = get_file_type(&event.path) {
                    if target_types.contains(&file_type) {
                        should_emit = true;
                        break;
                    }
                }
            }
            if should_emit {
                let _ = app_handle.emit("directory-changed", ());
            }
        }
    }).map_err(|e| e.to_string())?;
    
    debouncer.watcher().watch(Path::new(&path), RecursiveMode::Recursive).map_err(|e| e.to_string())?;
    watcher.1 = Some(debouncer);
    Ok(())
}

#[tauri::command]
fn unwatch_directory(state: State<'_, WatcherState>) -> Result<(), String> {
    let mut watcher = state.0.lock().map_err(|e| e.to_string())?;
    *watcher = (None, None);
    Ok(())
}

#[tauri::command]
fn copy_file_to_clipboard(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("powershell")
            .env("KIREI_COPY_PATH", &path)
            .args(["-NoProfile", "-Command", "Set-Clipboard -LiteralPath $env:KIREI_COPY_PATH"])
            .output()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("Not implemented on this OS".into())
    }
}

fn get_dir_size(dir: &Path) -> u64 {
    let mut size = 0;
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            if let Ok(metadata) = entry.metadata() {
                if metadata.is_dir() {
                    size += get_dir_size(&entry.path());
                } else {
                    size += metadata.len();
                }
            }
        }
    }
    size
}

#[tauri::command]
async fn get_cache_sizes() -> Result<std::collections::HashMap<String, u64>, String> {
    let base = std::env::current_dir().map_err(|e| e.to_string())?;
    
    let mut sizes = std::collections::HashMap::new();
    let thumbnails_total = get_dir_size(&base.join(".kirei_thumbnails"));
    let models_total = get_dir_size(&base.join(".kirei_thumbnails").join("models"));
    
    sizes.insert("thumbnails".to_string(), thumbnails_total.saturating_sub(models_total));
    sizes.insert("models".to_string(), models_total);
    
    Ok(sizes)
}

#[tauri::command]
async fn clear_cache(cache_type: String) -> Result<(), String> {
    let base = std::env::current_dir().map_err(|e| e.to_string())?;
    match cache_type.as_str() {
        "thumbnails" => {
            if let Ok(entries) = fs::read_dir(base.join(".kirei_thumbnails")) {
                for entry in entries.flatten() {
                    let path = entry.path();
                    if path.is_file() {
                        let _ = fs::remove_file(path);
                    }
                }
            }
        }
        "models" => {
            let _ = fs::remove_dir_all(base.join(".kirei_thumbnails").join("models"));
        }
        _ => {}
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            app.handle().plugin(tauri_plugin_dialog::init())?;
            app.manage(WatcherState(Mutex::new((None, None))));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            extension_package::inspect_extension_package,
            github_release::download_extension_release,
            installed_extensions::list_extensions,
            installed_extensions::install_extension,
            installed_extensions::set_extension_enabled,
            installed_extensions::uninstall_extension,
            installed_extensions::open_extension,
            installed_extensions::legacy_import_source,
            project_records::read_project_records,
            project_records::save_project_records,
            extension_audio::check_audio_access,
            extension_audio::read_audio_caption,
            extension_audio::audio_properties,
            export_text::export_extension_text,
            reference_json::read_reference_json,
            scan_directory, 
            cancel_scan,
            move_to_trash,
            extract_thumbnail,
            rename_video,
            show_in_explorer,
            watch_directory,
            unwatch_directory,
            copy_file_to_clipboard,
            get_cache_sizes,
            clear_cache
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
