# 发布流程

## 1. 发布阶段

当前 `0.1.0-alpha.3` 仍是内部 Alpha。发布分为：

1. **Engineering Alpha**：开发人员本机运行，不对外。
2. **Internal Alpha**：目标平台安装包，少量内部用户。
3. **Public Beta**：签名安装包、迁移和恢复路径齐备。
4. **Stable**：双平台发布与升级机制经过连续版本验证。

不能用前端构建产物代替桌面安装包，也不能把未签名内部包称为人人可用版本。

## 2. 版本同步

发布前同步以下版本：

- `VERSION`
- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`
- `CHANGELOG.md`

预发布版本采用 SemVer，例如 `0.1.0-alpha.3`。本目录实现使用 `desktop-ts-v0.1.0-alpha.3` 标签；既有 `desktop-v0.1.0-alpha.1` 已属于并行的 `folio-app/` 实现，不得移动或覆盖。

## 3. 发布前检查

```powershell
pnpm install --frozen-lockfile
pnpm run test:run
pnpm run build
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
pnpm run desktop:build
```

然后按 `TESTING.md` 完成目标平台手工验收。

还要确认：

- 工作区无 `node_modules/`、`dist/`、`target/`、数据库或密钥被跟踪；
- migration 只追加未改写；
- capability 没有多余权限；
- 生产包在断网、无 Node/Python、本地端口被占用时仍可启动；
- 日志不含 Prompt 正文；
- 安装包版本、应用内版本与 Git 标签一致。

## 4. Windows 制品

预期生成 NSIS `.exe` 或 MSI；最终格式以 Tauri 配置为准。

公开发布前：

- 使用受保护的代码签名证书；
- 验证 SmartScreen；
- 验证安装、覆盖升级、卸载与用户数据保留；
- 在干净 Windows 10/11 设备上验证 WebView2。

不要把证书、PFX、密码或时间戳服务凭据写进仓库。CI 使用安全 Secrets。

## 5. macOS 制品

必须在 Mac 上构建和验收：

- 根据分发范围生成目标架构或 Universal `.app`；
- 使用 Developer ID 签名；
- 开启适当 hardened runtime；
- 提交 notarization 并 staple；
- 生成 DMG；
- 在另一台干净 Mac 上通过 Gatekeeper 验证。

没有签名/notarization 或没有真机验收时，只能标记为开发构建。

## 6. 数据升级与回滚

- schema 变化必须新增 migration；
- 安装升级前后验证旧 `folio.db` 可被新版本读取；
- 应用代码回滚不代表数据库能自动降级；
- 任何不可逆迁移都必须先实现本地备份和恢复说明；
- 卸载默认不应静默删除用户数据。

当前 Alpha 尚未实现完整备份/恢复，不具备公众发布条件。

## 7. 归档

每次制品至少归档：

- Git commit/tag；
- 安装包及 SHA-256；
- lockfile；
- 构建环境版本；
- Windows/macOS 独立验收结果；
- migration 版本；
- 已知问题；
- 发布说明。

本机过程日志、截图和临时验收输出放根目录 `.local-work/`，不提交 Git。需要团队共享的验收结论整理为 `docs/` 下的正式文档；对外安装包放本机 `release/` 目录，文件名应包含 `Folio`、平台、架构和版本。
