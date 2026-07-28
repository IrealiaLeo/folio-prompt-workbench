# Folio Desktop 协作规则

本文件适用于 `desktop/` 下所有 AI agent 和开发者。根目录的过程文件管理要求继续有效；若规则冲突，以更上层明确指令和用户当轮要求为准。

## 开始工作前的阅读顺序

1. 根目录 `AGENTS.md` 或用户提供的同等指令。
2. 根目录 `_codex_work/INDEX.md`，确认是否已有可复用检查脚本和证据。
3. 本文件。
4. `README.md` 和 `docs/DECISIONS.md`，理解产品边界与已定决策。
5. `docs/ARCHITECTURE.md`、`docs/DATA_MODEL.md` 和 `docs/PLATFORM_NOTES.md`。
6. 与任务直接相关的源码及测试；不要先全面读取 `node_modules/`、`dist/`、`target/`。
7. 修改前运行 `git-local.cmd status --short`，确认并保留其他人的改动。

## 核心产品边界

Folio 的核心是复杂 Prompt 的连续撰写和创作现场内复用，不是通用笔记、剪贴板历史、聊天客户端或 Prompt 市场。

必须保护的核心闭环：

```text
悬浮唤起 → 连续撰写 → 原位复用 → 结构检查 → 可靠复制 → 内容沉淀
```

不要因为某项桌面能力容易实现，就把产品改成托盘工具、片段启动器或通用 Markdown 编辑器。

## 模块边界

- `src/domain/`：纯 TypeScript 业务对象和规则。不得导入 DOM、Tauri API、SQLite 或浏览器全局。
- `src/infrastructure/`：持久化边界。UI 只能依赖 `WorkspaceRepository`，不能直接执行 SQL。
- `src/platform/`：剪贴板和原生窗口等平台能力。UI 不能直接散落 `invoke()`。
- `src/ui/`：DOM 渲染和交互编排。不得自行决定数据库位置或平台差异。
- `src-tauri/src/`：原生窗口、托盘、命令、数据库初始化和平台差异。业务文稿规则优先留在领域层。
- `src-tauri/migrations/`：只追加迁移，不覆写已经发布的迁移。
- `tests/`：围绕可观察行为，不复刻实现细节。

跨层调用应遵循：

```text
UI → domain
UI → repository interface → Memory/SQLite adapter
UI → platform interface → Browser/Tauri adapter
Tauri adapter → Rust commands/plugins
```

## 文件管理

- 最终源码和正式文档放在 `desktop/` 的既定位置。
- 临时脚本、调试日志、截图、实验记录、构建调查和草稿统一放到根目录 `_codex_work/`。
- 新增或修改过程文件时同步更新根目录 `_codex_work/INDEX.md`。
- 不提交 `node_modules/`、`dist/`、`src-tauri/target/`、本机数据库、签名材料或私钥。
- 不擅自删除他人过程文件；过期材料在索引中标为“已废弃”。

## 修改规则

1. 先确定修改属于领域、持久化、平台还是 UI，不要跨层打补丁。
2. 新功能必须给出空状态、失败状态和恢复路径。
3. 数据结构变化必须新增 migration，并更新 `DATA_MODEL.md`。
4. 新原生命令必须同步更新：
   - Rust command 注册；
   - Tauri capability；
   - TypeScript 平台接口；
   - 对应测试和 `ARCHITECTURE.md`。
5. 版本发布时同步：
   - `package.json`
   - `src-tauri/tauri.conf.json`
   - `src-tauri/Cargo.toml`
   - `VERSION`
   - `CHANGELOG.md`
6. 产品需求变化还要在根目录 `REQUIREMENT_ITERATIONS.md` 追加带时间戳的记录。
7. 不修改冻结的 `demo/v0.3.4` 行为来掩盖 Desktop 缺陷。

## 数据与可靠性红线

- 正式数据存入应用数据目录的 SQLite，不使用安装目录。
- 浏览器 Memory 仓库只是 UI 预览，刷新丢失是设计行为；不得作为生产回退。
- 不在日志、错误上报或测试快照中写入真实 Prompt 正文。
- 复制只有在系统剪贴板明确成功后才能显示成功并收起。
- 数据库写入失败时不得假装“已保存”，也不得清空用户正文。
- 恢复版本前必须保留当前内容的安全路径。
- 迁移必须可重复判断、在事务中执行；失败时不启动到一个半迁移状态。

## 跨平台红线

- 不把 Windows 验证结果表述为 macOS 已兼容，反之亦然。
- `platform.rs` 和平台适配层集中处理操作系统差异；不要在 UI 中散落 `navigator.userAgent` 分支。
- 生产应用不得依赖 `localhost`、Vite、Node.js、Python 或外部浏览器。
- 不使用 macOS 私有 API，除非已经记录分发影响并由产品负责人确认。
- macOS 的透明窗口、置顶、Spaces、焦点恢复、菜单栏、Intel/Apple Silicon、签名和 notarization 必须在 Mac 真机验证。
- Windows 的 DPI、多显示器、WebView2、SmartScreen、安装升级和签名必须在 Windows 真机验证。
- 快捷键必须可配置或至少具备冲突失败反馈，不能静默覆盖系统快捷键。

## 最低验证要求

普通前端修改：

```powershell
pnpm build
```

`tests/` 已覆盖核心领域规则、内存仓库与工作区传输。修改领域或适配层后必须运行 `pnpm test:run`。

涉及 Rust/Tauri 的修改，在具备工具链的系统上还需：

```powershell
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
pnpm desktop:build
```

涉及窗口、快捷键、托盘、剪贴板、SQLite 或安装包时，自动化通过仍不够；必须按 `docs/TESTING.md` 做对应平台手工验收并留下证据。

当前 Windows 环境没有 Rust 工具链时：

- 可以完成 TypeScript 严格检查、前端构建和 JSON/TOML/SQL 静态检查；
- 当前自动化测试只覆盖纯 TypeScript 层；SQLite、原生窗口和跨平台行为仍需桌面集成验收；
- 必须在交付说明中明确 `cargo check` 和原生运行未执行；
- 不得因此删除、跳过或伪造 Rust 验证结果。

## 结束工作前

1. 再次查看工作区状态，确认没有纳入构建产物或用户数据。
2. 更新相关正式文档和变更日志。
3. 将过程文件登记到 `_codex_work/INDEX.md`。
4. 报告实际执行的验证、未执行项和原因。
5. 使用根目录 `git-local.cmd` 建立清晰提交；不得重写既有标签或历史。
