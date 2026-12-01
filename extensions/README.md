# Kirei 扩展

`audio-workbench/` 是音频工作台的独立源码。桌面本体通过设置页安装已签名的扩展包，构建本体时不会将这个目录装进应用。

在仓库根目录用 `npm ci` 安装前端依赖，`npm start` 启动桌面开发版。Windows 还需要 Rust MSVC 工具链、C++ Build Tools、Windows SDK 和 WebView2。视频封面使用 FFmpeg，部分音频格式的元数据读取使用 FFprobe。

## 发布者如何打包

扩展目录包含 `manifest.json` 和自包含的 `index.html`。发布者在自己的环境中将 `KIREI_EXTENSION_SIGNING_KEY_FILE` 指向仓库之外的 Ed25519 私钥 PEM 文件，再运行：

```powershell
node scripts/pack-extension.mjs extensions/audio-workbench audio-workbench-0.1.0.kirei-ext.json
```

将输出附件上传到扩展自己的 GitHub Release。安装器支持具体版本的 Release 页面或该附件的下载链接；一个 Release 含多个扩展附件时使用具体附件链接。核对签名通过后才能安装和启用。

本体的构建环境通过 `KIREI_EXTENSION_PUBLIC_KEY` 指定对应的公钥，值为原始 32 字节公钥的标准 Base64 编码。未配置公钥的开发构建会拒绝安装。正式私钥由发布者单独保管。
