use crate::project_records::with_project;
use std::io::Write;
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub(crate) async fn export_extension_text(
    app: tauri::AppHandle,
    id: String,
    root: String,
    format: String,
    text: String,
) -> Result<bool, String> {
    if !matches!(format.as_str(), "csv" | "md") || text.len() > 32 * 1024 * 1024 {
        return Err("导出格式或大小不受支持".into());
    }
    with_project(&app, &id, &root, "export-text", |_| Ok(()))?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .set_title("保存扩展导出文件")
            .set_file_name(format!("annotations.{format}"))
            .add_filter("标注清单", &[format.as_str()])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        if !path
            .extension()
            .and_then(|s| s.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case(&format))
        {
            return Err(format!("请选择 .{format} 文件"));
        }
        with_project(&app, &id, &root, "export-text", |_| {
            let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("无效的导出目录")?)
                .map_err(|e| e.to_string())?;
            tmp.write_all(text.as_bytes())
                .and_then(|_| tmp.as_file().sync_all())
                .map_err(|e| e.to_string())?;
            tmp.persist(&path)
                .map_err(|e| format!("{}：{}", path.display(), e.error))?;
            Ok(true)
        })
    })
    .await
    .map_err(|e| e.to_string())?
}
