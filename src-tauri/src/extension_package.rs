use base64::{engine::general_purpose::STANDARD, Engine};
use ring::signature::{UnparsedPublicKey, ED25519};
use serde::{Deserialize, Serialize};

pub(crate) const MAX_PACKAGE_BYTES: usize = 8 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Envelope {
    payload: String,
    signature: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Manifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub api_version: u32,
    pub permissions: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub legacy_source: Option<LegacySource>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct LegacySource {
    database: String,
    store: String,
    local_storage_key: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Package {
    pub manifest: Manifest,
    pub document: String,
}

fn verify(bytes: &[u8], key: &[u8]) -> Result<Package, String> {
    if bytes.len() > MAX_PACKAGE_BYTES {
        return Err("扩展包超过 8 MiB".into());
    }
    let envelope: Envelope = serde_json::from_slice(bytes).map_err(|_| "扩展包格式无效")?;
    let signature = STANDARD
        .decode(envelope.signature)
        .map_err(|_| "签名格式无效")?;
    UnparsedPublicKey::new(&ED25519, key)
        .verify(envelope.payload.as_bytes(), &signature)
        .map_err(|_| "官方签名校验失败")?;
    let pkg: Package = serde_json::from_str(&envelope.payload).map_err(|_| "扩展内容格式无效")?;
    let m = &pkg.manifest;
    if m.api_version != 1 {
        return Err(format!("不支持扩展接口版本 {}", m.api_version));
    }
    if m.id.is_empty()
        || m.id.len() > 64
        || !m.id.starts_with(|c: char| c.is_ascii_lowercase())
        || !m
            .id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    {
        return Err("扩展标识无效".into());
    }
    if m.name.trim().is_empty()
        || m.name.len() > 120
        || m.version.trim().is_empty()
        || m.version.len() > 64
        || pkg.document.trim().is_empty()
    {
        return Err("扩展名称、版本或页面无效".into());
    }
    if m.permissions.iter().any(|p| {
        if p.strip_prefix("reference-json:")
            .is_some_and(crate::reference_json::allowed_dir)
        {
            return false;
        }
        !matches!(
            p.as_str(),
            "project-records" | "audio-read" | "legacy-import" | "export-text"
        )
    }) {
        return Err("此版本尚不支持扩展请求的权限".into());
    }
    if m.permissions.iter().any(|p| p == "legacy-import") != m.legacy_source.is_some() {
        return Err("旧数据导入权限与来源声明不匹配".into());
    }
    Ok(pkg)
}

pub(crate) fn verify_official(bytes: &[u8]) -> Result<Package, String> {
    let configured =
        option_env!("KIREI_EXTENSION_PUBLIC_KEY").ok_or("当前构建未配置官方扩展公钥")?;
    let key = STANDARD
        .decode(configured)
        .map_err(|_| "官方公钥格式无效")?;
    if key.len() != 32 {
        return Err("官方公钥长度无效".into());
    }
    verify(bytes, &key)
}

#[tauri::command]
pub(crate) fn inspect_extension_package(contents: String) -> Result<Manifest, String> {
    Ok(verify_official(contents.as_bytes())?.manifest)
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::{
        rand::SystemRandom,
        signature::{Ed25519KeyPair, KeyPair},
    };
    use serde_json::json;

    #[test]
    fn checks_signer_content_and_host_contract() {
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new()).unwrap();
        let key = Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap();
        let mut content = json!({"manifest":{"id":"sample","name":"示例","version":"1.0.0","apiVersion":1,"permissions":[]},"document":"<p>Hello</p>"});
        let envelope = |payload: &str| json!({"payload":payload,"signature":STANDARD.encode(key.sign(payload.as_bytes()))});
        let trusted = key.public_key().as_ref();
        let mut signed = envelope(&content.to_string());
        assert_eq!(
            verify(signed.to_string().as_bytes(), trusted)
                .unwrap()
                .manifest
                .id,
            "sample"
        );
        assert!(verify(signed.to_string().as_bytes(), &[0; 32]).is_err());
        content["document"] = json!("changed");
        signed["payload"] = json!(content.to_string());
        assert!(verify(signed.to_string().as_bytes(), trusted).is_err());
        content["manifest"]["apiVersion"] = json!(2);
        assert!(verify(
            envelope(&content.to_string()).to_string().as_bytes(),
            trusted
        )
        .is_err());
    }
}
