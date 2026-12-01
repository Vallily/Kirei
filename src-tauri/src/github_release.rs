use crate::extension_package::MAX_PACKAGE_BYTES;
use reqwest::{redirect::Policy, Client, Url};
use serde::Deserialize;
use std::time::Duration;

fn github_https(url: &Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && matches!(url.host_str(), Some("github.com" | "api.github.com"))
}

enum Source {
    Release(Url),
    Asset(Url),
}

fn parse_source(input: &str) -> Result<Source, String> {
    let url = Url::parse(input.trim()).map_err(|_| "请输入完整的 GitHub Release 链接")?;
    if !github_https(&url) || url.host_str() != Some("github.com") {
        return Err("仅支持 GitHub 的 HTTPS Release 链接".into());
    }
    let parts: Vec<_> = url.path().trim_matches('/').split('/').collect();
    match parts.as_slice() {
        [owner, repo, "releases", "tag", tag]
            if !owner.is_empty() && !repo.is_empty() && !tag.is_empty() =>
        {
            let endpoint =
                format!("https://api.github.com/repos/{owner}/{repo}/releases/tags/{tag}");
            Ok(Source::Release(
                Url::parse(&endpoint).map_err(|_| "版本地址无效")?,
            ))
        }
        [_, _, "releases", "download", _, file] if file.ends_with(".kirei-ext.json") => {
            Ok(Source::Asset(url))
        }
        _ => Err("请提供具体版本的 Release 页面或 .kirei-ext.json 附件链接".into()),
    }
}

async fn read_limited(client: &Client, url: Url, limit: usize) -> Result<Vec<u8>, String> {
    let mut response = client
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("GitHub 请求失败：{}", e.without_url()))?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| "下载中断")? {
        if chunk.len() > limit - body.len() {
            return Err("下载内容超过大小限制".into());
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
}
#[derive(Deserialize)]
struct Release {
    assets: Vec<Asset>,
}

#[tauri::command]
pub(crate) async fn download_extension_release(link: String) -> Result<String, String> {
    let source = parse_source(&link)?;
    let client = Client::builder()
        .user_agent("Kirei-Extension-Installer/1")
        .timeout(Duration::from_secs(45))
        .redirect(Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() < 5
                && (github_https(url)
                    || (url.scheme() == "https"
                        && url.port().is_none()
                        && url.username().is_empty()
                        && url.password().is_none()
                        && url
                            .host_str()
                            .is_some_and(|h| h.ends_with(".githubusercontent.com"))))
            {
                attempt.follow()
            } else {
                attempt.error("不支持的下载重定向")
            }
        }))
        .build()
        .map_err(|_| "无法初始化 GitHub 客户端")?;
    let url = match source {
        Source::Asset(url) => url,
        Source::Release(url) => {
            let bytes = read_limited(&client, url, 2 * 1024 * 1024).await?;
            let release: Release =
                serde_json::from_slice(&bytes).map_err(|_| "GitHub Release 数据无效")?;
            let mut matches = release
                .assets
                .iter()
                .filter(|a| a.name.ends_with(".kirei-ext.json"));
            let asset = matches.next().ok_or("此 Release 没有 Kirei 扩展附件")?;
            if matches.next().is_some() {
                return Err("此版本包含多个扩展，请粘贴具体附件的链接".into());
            }
            match parse_source(&asset.browser_download_url)? {
                Source::Asset(url) => url,
                _ => return Err("扩展附件地址无效".into()),
            }
        }
    };
    String::from_utf8(read_limited(&client, url, MAX_PACKAGE_BYTES).await?)
        .map_err(|_| "扩展包编码无效".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_versioned_github_sources() {
        assert!(matches!(
            parse_source("https://github.com/a/b/releases/tag/v1"),
            Ok(Source::Release(_))
        ));
        assert!(matches!(
            parse_source("https://github.com/a/b/releases/download/v1/test.kirei-ext.json"),
            Ok(Source::Asset(_))
        ));
        for bad in [
            "http://github.com/a/b/releases/tag/v1",
            "https://github.com.example/a/b/releases/tag/v1",
            "https://github.com/a/b",
        ] {
            assert!(parse_source(bad).is_err());
        }
    }
}
