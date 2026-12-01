use crate::project_records::with_project;
use std::{fs, io::Read, path::Path};

pub(crate) fn allowed_dir(name: &str) -> bool {
    name.strip_prefix(".kirei_").is_some_and(|s| {
        !s.is_empty()
            && s.len() <= 60
            && s.bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'_')
    })
}

fn read(root: &Path, directory: &str) -> Result<Vec<serde_json::Value>, String> {
    if !allowed_dir(directory) {
        return Err("参考目录名称无效".into());
    }
    let dir = root.join(directory);
    if fs::canonicalize(&dir).map_err(|e| format!("{}：{e}", dir.display()))? != dir {
        return Err("参考目录关联到其他位置".into());
    }
    let mut paths = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| format!("{}：{e}", dir.display()))? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().and_then(|s| s.to_str()) == Some("json") {
            if paths.len() >= 256 {
                return Err("参考目录超过 256 份 JSON 文件".into());
            }
            paths.push(path);
        }
    }
    paths.sort();
    let mut remaining = 16 * 1024 * 1024;
    let mut docs = Vec::new();
    for path in paths {
        if fs::canonicalize(&path).map_err(|e| e.to_string())? != path || !path.is_file() {
            return Err(format!("参考文件路径无效：{}", path.display()));
        }
        let mut bytes = Vec::new();
        fs::File::open(&path)
            .and_then(|f| f.take(remaining + 1).read_to_end(&mut bytes))
            .map_err(|e| format!("{}：{e}", path.display()))?;
        if bytes.len() as u64 > remaining {
            return Err("参考 JSON 总量超过 16 MiB".into());
        }
        remaining -= bytes.len() as u64;
        docs.push(serde_json::from_slice(&bytes).map_err(|e| format!("{}：{e}", path.display()))?);
    }
    Ok(docs)
}

#[tauri::command]
pub(crate) fn read_reference_json(
    app: tauri::AppHandle,
    id: String,
    root: String,
    directory: String,
) -> Result<Vec<serde_json::Value>, String> {
    with_project(
        &app,
        &id,
        &root,
        &format!("reference-json:{directory}"),
        |base| read(base, &directory),
    )
}
