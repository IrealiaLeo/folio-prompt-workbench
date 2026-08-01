# 开发指南

## 1. 当前环境事实

Windows 与 macOS 使用同一套工程。开发者必须分别记录自己平台的工具链与真机验收结果，不能沿用旧交接包中的历史结论。当前自动化覆盖 TypeScript、浏览器交互和 Rust/SQLite，但仍不能替代窗口、DPI、多屏、焦点、签名与安装验证。

## 2. 通用依赖

```powershell
node --version
corepack enable
pnpm --version
cd source/desktop
pnpm install --frozen-lockfile
```

最低版本以 `package.json#engines` 为准。不要手动修改 lockfile；依赖变更统一通过 pnpm。

## 3. Windows 原生开发环境

需要：

1. Rust stable（通过 rustup 安装）。
2. Microsoft C++ Build Tools，包含“使用 C++ 的桌面开发”和 Windows SDK。
3. Microsoft Edge WebView2 Runtime。
4. Node.js 与 pnpm。

安装后重新打开终端并确认：

```powershell
rustc --version
cargo --version
pnpm tauri info
```

不同企业网络环境可能影响 rustup、Cargo 或 pnpm 下载；不要把代理、镜像地址或凭据写入仓库。

## 4. macOS 原生开发环境

需要：

1. 一台 Intel 或 Apple Silicon Mac。
2. 仅做桌面开发时至少安装 Xcode Command Line Tools；需要完整 Apple 工具链时安装并首次启动 Xcode。
3. Rust stable。
4. Node.js 与 pnpm。
5. 对外分发时需要 Apple Developer Program 账号、Developer ID 证书和 notarization 凭据。

```bash
xcode-select --install
node --version
corepack enable
pnpm --version
rustc --version
cargo --version
pnpm install --frozen-lockfile
pnpm tauri info
```

macOS 构建必须在 Mac 上完成。Windows 上的源码检查不能替代 macOS 真机验证。

## 5. 常用命令

在 `desktop/` 下执行：

```powershell
# 仅前端热更新；使用 MemoryRepository
pnpm run dev

# 前端单元测试
pnpm run test:run

# TypeScript 检查 + 生产静态资源
pnpm run build

# Tauri 原生开发
pnpm run desktop:dev

# Tauri 安装包构建
pnpm run desktop:build
```

Rust 单独检查：

```powershell
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

## 6. 开发模式与生产模式

| 模式 | UI 来源 | 数据仓库 | 原生能力 | 用途 |
|---|---|---|---|---|
| `pnpm run dev` | Vite HTTP | Memory | 浏览器降级 | 快速开发 UI |
| `pnpm run desktop:dev` | Vite HTTP | SQLite | Tauri | 原生联调 |
| 安装包/正式二进制 | 内置 `dist/` | SQLite | Tauri | 用户运行 |

Vite 的 `127.0.0.1:1420` 只属于开发。生产包由 WebView 直接加载内置资源，不要求用户安装 Node/Python，也不启动 HTTP 服务。

## 7. 建议开发流程

1. 从用户旅程写出可观察行为和失败路径。
2. 业务规则优先写入 `domain/`，并添加单元测试。
3. 数据操作扩展 `WorkspaceRepository`，为 Memory 和 SQLite 两个实现补齐行为。
4. 系统能力扩展 `PlatformAdapter`，为 Browser 和 Tauri 两个实现明确差异。
5. UI 只编排接口，不直接调用 SQL 或散落 Tauri `invoke`。
6. 涉及原生能力时，在 Windows 和 macOS 分别执行专项手工验收。
7. 更新文档、版本和需求迭代日志。

## 8. 调试注意

### 浏览器预览数据会丢失

这是 MemoryRepository 的预期行为，不要为了方便改回 `localStorage`。持久化验证必须通过 Tauri + SQLite。

### `pnpm run desktop:dev` 无法启动

先检查：

```powershell
rustc --version
cargo --version
pnpm tauri info
```

若命令不存在，先安装 Rust/平台依赖；不要通过删除 `src-tauri` 或把 Tauri 调用改成浏览器模拟来“修复”。

### 生产界面空白

检查：

- `pnpm run build` 是否生成 `dist/`；
- `tauri.conf.json` 的 `frontendDist` 是否指向 `../dist`；
- 前端资源是否使用可打包路径；
- 是否错误依赖了 `localhost` 或浏览器扩展 API。

### SQLite 无法写入

检查应用数据目录权限、migration 日志和插件 capability。不要把数据库临时改到源码或安装目录。

## 9. 临时文件与证据

临时脚本、日志、截图、测试副本和调查笔记放在仓库根目录 `.local-work/`，该目录不会上传 GitHub。需要团队共享的验收结论应整理为正式文档放入 `docs/`，不得提交真实用户 Prompt。
