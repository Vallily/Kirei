use crate::extension_package::{verify_official, Manifest, MAX_PACKAGE_BYTES};
use fs2::FileExt;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::Manager;

#[derive(Serialize, Deserialize)]
struct Installed {
    enabled: bool,
    contents: String,
}

#[derive(Serialize)]
pub(crate) struct Listing {
    id: String,
    enabled: bool,
    manifest: Option<Manifest>,
    error: Option<String>,
}

fn item(root: &Path, id: &str) -> Result<PathBuf, String> {
    if id.is_empty()
        || id.len() > 64
        || !id.starts_with(|c: char| c.is_ascii_lowercase())
        || !id
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
    {
        return Err("无效的扩展标识".into());
    }
    Ok(root.join(format!("pkg-{id}.json")))
}

fn read(path: &Path) -> Result<Installed, String> {
    if fs::metadata(path).map_err(|e| e.to_string())?.len() > (MAX_PACKAGE_BYTES * 3) as u64 {
        return Err("已安装扩展大小异常".into());
    }
    serde_json::from_slice(&fs::read(path).map_err(|e| e.to_string())?)
        .map_err(|_| "已安装扩展损坏".into())
}

fn save(path: &Path, record: &Installed) -> Result<(), String> {
    let mut temp = tempfile::NamedTempFile::new_in(path.parent().ok_or("无效的安装目录")?)
        .map_err(|e| e.to_string())?;
    serde_json::to_writer(&mut temp, record).map_err(|e| e.to_string())?;
    temp.flush()
        .and_then(|_| temp.as_file().sync_all())
        .map_err(|e| e.to_string())?;
    temp.persist(path).map_err(|e| e.to_string())?;
    Ok(())
}

fn with_registry<T>(
    app: &tauri::AppHandle,
    f: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    let root = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("extensions");
    fs::create_dir_all(&root).map_err(|e| e.to_string())?;
    let lock = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(root.join("registry.lock"))
        .map_err(|e| e.to_string())?;
    lock.try_lock_exclusive()
        .map_err(|_| "扩展目录正在使用或不可锁定，请重试")?;
    f(&root)
}

fn checked(record: &Installed, id: &str) -> Result<crate::extension_package::Package, String> {
    let package = verify_official(record.contents.as_bytes())?;
    if package.manifest.id != id {
        return Err("扩展标识与安装位置不匹配".into());
    }
    Ok(package)
}

#[tauri::command]
pub(crate) fn list_extensions(app: tauri::AppHandle) -> Result<Vec<Listing>, String> {
    with_registry(&app, |root| {
        let mut list = Vec::new();
        for entry in fs::read_dir(root).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let name = entry.file_name();
            let name = name.to_string_lossy();
            let Some(id) = name
                .strip_prefix("pkg-")
                .and_then(|n| n.strip_suffix(".json"))
            else {
                continue;
            };
            let result =
                read(&item(root, id)?).and_then(|r| Ok((checked(&r, id)?.manifest, r.enabled)));
            let (manifest, enabled, error) = match result {
                Ok((m, on)) => (Some(m), on, None),
                Err(e) => (None, false, Some(e)),
            };
            list.push(Listing {
                id: id.into(),
                manifest,
                enabled,
                error,
            });
        }
        list.sort_by(|a, b| a.id.cmp(&b.id));
        Ok(list)
    })
}

#[tauri::command]
pub(crate) fn install_extension(app: tauri::AppHandle, contents: String) -> Result<(), String> {
    let manifest = verify_official(contents.as_bytes())?.manifest;
    with_registry(&app, |root| {
        let path = item(root, &manifest.id)?;
        // All installations, including updates, require explicit activation.
        save(
            &path,
            &Installed {
                enabled: false,
                contents,
            },
        )
    })
}

#[tauri::command]
pub(crate) fn set_extension_enabled(
    app: tauri::AppHandle,
    id: String,
    enabled: bool,
) -> Result<(), String> {
    with_registry(&app, |root| {
        let path = item(root, &id)?;
        let mut record = read(&path)?;
        if enabled {
            checked(&record, &id)?;
        }
        record.enabled = enabled;
        save(&path, &record)
    })
}

#[tauri::command]
pub(crate) fn uninstall_extension(app: tauri::AppHandle, id: String) -> Result<(), String> {
    with_registry(&app, |root| {
        fs::remove_file(item(root, &id)?).map_err(|e| e.to_string())
    })
}

#[tauri::command]
pub(crate) fn open_extension(app: tauri::AppHandle, id: String) -> Result<String, String> {
    with_registry(&app, |root| {
        let record = read(&item(root, &id)?)?;
        if !record.enabled {
            return Err("请先启用扩展".into());
        }
        Ok(checked(&record, &id)?.document)
    })
}

pub(crate) fn with_permission<T>(
    app: &tauri::AppHandle,
    id: &str,
    permission: &str,
    action: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    with_registry(app, |root| {
        let record = read(&item(root, id)?)?;
        if !record.enabled {
            return Err("扩展尚未启用".into());
        }
        let manifest = checked(&record, id)?.manifest;
        if !manifest.permissions.iter().any(|p| p == permission) {
            return Err("扩展没有项目数据权限".into());
        }
        action()
    })
}

#[tauri::command]
pub(crate) fn legacy_import_source(
    app: tauri::AppHandle,
    id: String,
) -> Result<crate::extension_package::LegacySource, String> {
    with_registry(&app, |root| {
        let record = read(&item(root, &id)?)?;
        if !record.enabled {
            return Err("请先启用扩展".into());
        }
        checked(&record, &id)?
            .manifest
            .legacy_source
            .ok_or_else(|| "此扩展未声明旧数据来源".into())
    })
}
