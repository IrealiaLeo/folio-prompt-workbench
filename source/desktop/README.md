# Folio Desktop engineering workspace

这里是 Folio 的完整 Tauri Desktop 工程。Windows 与 macOS 共用领域、仓库、界面和数据库代码，只在平台适配层处理必要差异。

## 当前产品能力

- Markdown Prompt 连续编辑与大纲定位
- 悬浮球、快速编辑窗和全屏工作区
- 统一 Prompt 库、标题/正文搜索和原位插入
- 单层文件夹管理与 Prompt 拖拽归属
- Prompt 新建、编辑、插入、复制和删除
- 草稿自动保存、清空确认和一次撤销
- 手动历史快照、查看、恢复和删除
- 本机 SQLite 持久化与 schema 迁移
- V3 追加 `0006_remove_tags.sql` 与 `0007_version_sequences.sql`，不再维护标签模型
- 全局快捷键、托盘、置顶和复制后收起

当前是内部 Alpha。自动化通过不代表 Windows/macOS 的窗口、DPI、多屏、焦点、签名和安装行为已经全部验收。

## 安装

```bash
corepack enable
pnpm install --frozen-lockfile
```

环境要求见 [开发指南](docs/DEVELOPMENT.md)。

## 运行

```bash
# 只看浏览器 UI，使用内存仓库
pnpm run dev

# 运行真实 Tauri 开发版，使用 SQLite 和原生能力
pnpm run desktop:dev
```

浏览器模式不能验证悬浮球、快捷键、剪贴板、托盘、窗口层级或数据重启持久化。

## 检查

```bash
pnpm run test:run
pnpm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

macOS 安装 Google Chrome 后可额外运行：

```bash
pnpm run test:library-dom
```

## 目录

```text
src/
├── domain/             # 纯业务规则
├── infrastructure/     # Memory/SQLite 仓库实现
├── platform/           # Browser/Tauri 平台适配
├── ui/                 # 产品界面和交互
├── assets/             # UI 品牌资源
└── main.ts

src-tauri/
├── capabilities/       # Tauri 权限
├── migrations/         # 只追加的 SQLite 迁移
├── src/                # Rust 原生窗口、数据库和命令
└── tauri.conf.json
```

## 关键规则

- UI 通过 `WorkspaceRepository` 使用数据，不能直接执行 SQL。
- UI 通过 `PlatformAdapter` 使用系统能力，不能散落 Tauri `invoke()`。
- 已发布 migration 不得修改；schema 变化必须新增 migration。
- 正式应用不能依赖 Vite、localhost、Node.js 或外部浏览器运行。
- 不把一个平台的测试结果描述成另一个平台已通过。

团队 Git 流程见仓库根目录 [CONTRIBUTING.md](../../CONTRIBUTING.md)。
