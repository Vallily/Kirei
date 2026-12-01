use crate::{installed_extensions::with_permission, WatcherState};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use fs2::FileExt;
use ring::digest::{digest, SHA256};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{
    fs,
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
};
use tauri::Manager;

const MAX_BYTES: usize = 32 * 1024 * 1024;
type Records = Map<String, Value>;

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Document {
    version: u32,
    records: Records,
}

#[derive(Serialize)]
pub(crate) struct Snapshot {
    revision: Option<String>,
    records: Records,
}

fn revision(bytes: &[u8]) -> String {
    URL_SAFE_NO_PAD.encode(digest(&SHA256, bytes).as_ref())
}

fn validate(records: &Records) -> Result<(), String> {
    for (key, value) in records {
        if key.contains(['\\', ':', '\0'])
            || key.split('/').any(|s| matches!(s, "" | "." | ".."))
            || !value.is_object()
        {
            return Err(format!("记录不是相对素材路径或记录内容无效：{key}"));
        }
    }
    Ok(())
}

fn location(root: &Path, id: &str, create: bool) -> Result<PathBuf, String> {
    // The caller obtained id from a verified manifest. Keep the entire namespace
    // below the canonical root even when an existing directory is a junction.
    let mut path = root.to_owned();
    for part in [".kirei", "extensions", id] {
        path.push(part);
        if create {
            match fs::create_dir(&path) {
                Ok(()) => {}
                Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
                Err(e) => return Err(format!("{}：{e}", path.display())),
            }
        }
        match fs::symlink_metadata(&path) {
            Ok(m) if m.is_dir() && fs::canonicalize(&path).ok().as_ref() == Some(&path) => {}
            Ok(_) => return Err(format!("项目数据目录异常：{}", path.display())),
            Err(e) if e.kind() == ErrorKind::NotFound && !create => {}
            Err(e) => return Err(format!("{}：{e}", path.display())),
        }
    }
    Ok(path.join("annotations.json"))
}

fn read_snapshot(path: &Path) -> Result<Snapshot, String> {
    let failure = |message: String| format!("读取 {} 失败：{message}", path.display());
    match fs::symlink_metadata(path) {
        Err(e) if e.kind() == ErrorKind::NotFound => {
            return Ok(Snapshot {
                revision: None,
                records: Records::new(),
            })
        }
        Err(e) => return Err(failure(e.to_string())),
        Ok(m) if !m.is_file() || m.file_type().is_symlink() => {
            return Err(failure("需要常规文件".into()))
        }
        Ok(_) => {}
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|f| f.take((MAX_BYTES + 1) as u64).read_to_end(&mut bytes))
        .map_err(|e| failure(e.to_string()))?;
    if bytes.len() > MAX_BYTES {
        return Err(failure("项目文件超过 32 MiB".into()));
    }
    let doc: Document = serde_json::from_slice(&bytes).map_err(|e| failure(e.to_string()))?;
    if doc.version != 1 {
        return Err(failure(format!("不支持的数据版本 {}", doc.version)));
    }
    validate(&doc.records).map_err(failure)?;
    Ok(Snapshot {
        revision: Some(revision(&bytes)),
        records: doc.records,
    })
}

fn save(
    root: &Path,
    id: &str,
    expected: Option<String>,
    records: Records,
) -> Result<String, String> {
    validate(&records)?;
    let bytes = serde_json::to_vec(&Document {
        version: 1,
        records,
    })
    .map_err(|e| e.to_string())?;
    if bytes.len() > MAX_BYTES {
        return Err("项目数据超过 32 MiB".into());
    }
    let path = location(root, id, true)?;
    let dir = path.parent().ok_or("项目目录无效")?;
    let lock_path = dir.join("annotations.lock");
    if fs::symlink_metadata(&lock_path).is_ok_and(|m| !m.is_file() || m.file_type().is_symlink()) {
        return Err(format!("锁文件异常：{}", lock_path.display()));
    }
    let failure = |e: std::io::Error| format!("保存 {} 失败：{e}", path.display());
    let lock = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(lock_path)
        .map_err(failure)?;
    lock.try_lock_exclusive()
        .map_err(|_| format!("项目被占用：{}", path.display()))?;
    if read_snapshot(&path)?.revision != expected {
        return Err(format!(
            "{} 已在别处修改，请重新读取后再保存",
            path.display()
        ));
    }
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(failure)?;
    tmp.write_all(&bytes)
        .and_then(|_| tmp.as_file().sync_all())
        .map_err(failure)?;
    tmp.persist(&path).map_err(|e| failure(e.error))?;
    Ok(revision(&bytes))
}

pub(crate) fn with_project<T>(
    app: &tauri::AppHandle,
    id: &str,
    expected: &str,
    permission: &str,
    action: impl FnOnce(&Path) -> Result<T, String>,
) -> Result<T, String> {
    with_permission(app, id, permission, || {
        let state = app.state::<WatcherState>();
        let guard = state.0.lock().map_err(|e| e.to_string())?;
        let root = guard.0.as_ref().ok_or("请先选择扫描根目录")?;
        if fs::canonicalize(expected).map_err(|e| format!("{expected}：{e}"))? != *root {
            return Err("扫描根目录已切换，请重新打开项目".into());
        }
        action(root)
    })
}

#[tauri::command]
pub(crate) fn read_project_records(
    app: tauri::AppHandle,
    id: String,
    root: String,
) -> Result<Snapshot, String> {
    with_project(&app, &id, &root, "project-records", |base| {
        read_snapshot(&location(base, &id, false)?)
    })
}
#[tauri::command]
pub(crate) fn save_project_records(
    app: tauri::AppHandle,
    id: String,
    root: String,
    expected: Option<String>,
    records: Records,
) -> Result<String, String> {
    with_project(&app, &id, &root, "project-records", |base| {
        save(base, &id, expected, records)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn portable_records_and_failure_recovery() {
        let fixture = tempfile::tempdir().unwrap();
        let original = fixture.path().join("original");
        fs::create_dir(&original).unwrap();
        let base = fs::canonicalize(&original).unwrap();
        let path = location(&base, "sample", false).unwrap();
        assert!(read_snapshot(&path).unwrap().revision.is_none());
        assert!(!base.join(".kirei").exists());
        let mut records = Records::new();
        records.insert(
            "角色/样本.wav".into(),
            serde_json::json!({"emotion":"happy"}),
        );
        let rev = save(&base, "sample", None, records.clone()).unwrap();
        assert!(save(&base, "sample", None, Records::new()).is_err());
        let moved = fixture.path().join("moved");
        fs::rename(original, &moved).unwrap();
        let base = fs::canonicalize(moved).unwrap();
        let path = location(&base, "sample", false).unwrap();
        let found = read_snapshot(&path).unwrap();
        assert_eq!(found.records, records);
        assert_eq!(found.revision, Some(rev.clone()));
        for bad in [b"{".as_slice(), br#"{"version":2,"records":{}}"#] {
            fs::write(&path, bad).unwrap();
            assert!(read_snapshot(&path).is_err());
            assert!(save(&base, "sample", Some(rev.clone()), Records::new()).is_err());
            assert_eq!(fs::read(&path).unwrap(), bad);
        }
    }
}
