# Folio Desktop

Folio 是一个本地优先的桌面 Prompt 工作台。Windows 与 macOS 使用同一套 TypeScript、Rust 和 SQLite 源码，通过 Tauri 的平台层处理系统差异。

当前主线版本：`v0.1.0-alpha.3-macos-v3`

## 仓库结构

```text
.
├── source/desktop/       # 可开发、测试和构建的桌面应用
├── product/              # PRD、产品定义和需求迭代记录
├── CONTRIBUTING.md       # 团队分支、提交和验收规则
└── GITHUB_UPLOAD_CHECKLIST.md
```

正式开发入口是 `source/desktop/`。不要从构建产物、安装包或旧交接快照开始修改。

## 快速开始

共同要求：

- Git
- Node.js 22+
- Corepack / pnpm
- Rust stable

macOS 还需要 Xcode Command Line Tools；Windows 还需要 Microsoft C++ Build Tools（Desktop development with C++）和 WebView2 Runtime。

```bash
git clone <repository-url>
cd <repository-name>/source/desktop
corepack enable
pnpm install --frozen-lockfile
pnpm run test:run
pnpm run build
pnpm run desktop:dev
```

`pnpm run dev` 只运行浏览器界面，不能验证悬浮球、原生窗口、快捷键、剪贴板或 SQLite。开发桌面产品应使用 `pnpm run desktop:dev`。

## 常用检查

```bash
cd source/desktop
pnpm run test:run
pnpm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

macOS 安装了 Google Chrome 后，还可以运行：

```bash
pnpm run test:library-dom
```

## 协作原则

- `main` 只接收已经验证并经过同伴审查的改动。
- Windows 与 macOS 不维护两份复制源码。
- 共用功能优先修改 `src/domain/`、`src/infrastructure/` 和 `src/ui/`。
- 系统差异放在 `src/platform/` 或 `src-tauri/src/platform.rs`。
- 数据库迁移只能新增，不能修改已经发布的迁移文件。
- 不提交本机数据库、用户 Prompt、依赖目录、构建产物、安装包、日志或签名材料。

完整工作流见 [CONTRIBUTING.md](CONTRIBUTING.md)。上传前检查见 [GITHUB_UPLOAD_CHECKLIST.md](GITHUB_UPLOAD_CHECKLIST.md)。

## 文档

- [Desktop 开发说明](source/desktop/README.md)
- [架构](source/desktop/docs/ARCHITECTURE.md)
- [数据模型](source/desktop/docs/DATA_MODEL.md)
- [开发环境](source/desktop/docs/DEVELOPMENT.md)
- [平台差异](source/desktop/docs/PLATFORM_NOTES.md)
- [测试](source/desktop/docs/TESTING.md)
- [发布](source/desktop/docs/RELEASE.md)
- [已知风险](source/desktop/docs/internal/KNOWN_ISSUES.md)
- [V3 实施说明](source/desktop/docs/internal/V3_IMPLEMENTATION_NOTE-v0.2.md)

## 数据与隐私

用户数据保存在各自电脑的 Tauri 应用数据目录中，不属于 Git 仓库。仓库不应包含真实 Prompt、`folio.db`、日志、账号信息、证书或密钥。
