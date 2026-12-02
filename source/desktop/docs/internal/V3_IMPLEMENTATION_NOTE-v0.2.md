# Folio V3 实施说明 v0.2

日期：2026-08-03
分支：`codex/v3-20260803`
基线：`origin/main` / `7ce6d1b`

## 本轮目标

本轮按仓库外的《Folio V3 迭代修改清单 v0.2》收敛现有桌面端，不扩展产品范围。核心路径仍是：

`打开悬浮球 → 在当前草稿连续撰写 → 用 Prompt 库原位插入 → 保存草稿快照 → 复制并收起`

## 已实施行为

| 清单 | 实施结果 | 关键位置 |
|---|---|---|
| V3-01 | 日志目录和文件追加能力预探测；不可写时使用 stderr，不阻断启动 | `src-tauri/src/logging.rs` |
| V3-02 | 删除标签类型、筛选、Repository 写入和标签字段；迁移清理旧表/列；传输遇到标签或旧 reusableBlocks 直接拒绝 | `src/domain/models.ts`、`src-tauri/migrations/0006_remove_tags.sql`、`workspace-transfer.ts` |
| V3-03 | 搜索栏右侧使用文件夹图标“管理”入口 | `src/ui/composer-view.ts`、`src/styles.css` |
| V3-04 | “未分类”排序固定在 Prompt 库底部 | `src/domain/library.ts` |
| V3-05/V3-06 | Prompt 卡片复制动作、常驻插入说明移除；卡片点击插入保留 | `src/ui/composer-view.ts` |
| V3-07 | “保存草稿”按钮；首个同名标题无序号，后续从 1 递增；删除后不复用；返回历史无动效 | `src/domain/history.ts`、`src-tauri/migrations/0007_version_sequences.sql`、`workspace_store.rs` |
| V3-08 | 清空草稿 Tooltip、确认文案、一次撤销和串行保存保持一致 | `src/ui/composer-view.ts`、`src/domain/draft-clear.ts` |
| V3-09 | CodeMirror 空文档光标限制为正文行高 | `src/ui/markdown-editor.ts` |
| V3-10 | 编辑器 Logo 与悬浮球改用桌面图标母版 SVG | `src-tauri/icons/app-icon.svg` |
| V3-11 | 悬浮球/编辑器外层不绘制阴影；内部控件局部反馈保留 | `src/styles.css` |

## 数据迁移边界

- 不修改 `0001`–`0005`；`0006` 和 `0007` 只能追加到 migration 列表。
- `0006` 重建 `reusable_contents`、`library_prompts` 并移除标签结构，同时保留非标签数据。
- `0007` 使用 `prompt_version_sequences` 为每个 Prompt/规范化标题维护单调序号。
- 版本序号分配、版本写入和版本数量裁剪在同一 SQLite 事务内完成。
- 前端 `MemoryRepository` 仅用于浏览器测试；生产路径仍由 SQLite/Rust 提供原子性。

## 当前验证

在本地 Windows 开发环境执行：

```powershell
pnpm run test:run
pnpm run build
cargo fmt --all -- --check
cargo test --lib
cargo check --manifest-path src-tauri/Cargo.toml
```

其中 Windows 原生窗口、安装包启动和 macOS 真机窗口/签名/公证仍必须在目标平台单独留下证据；前端构建不能替代这些验收。

## 未重新开启的范围

- 不启动 `KNOWN_ISSUES.md` 中暂停的设置/折叠握手重设计。
- 不新增云同步、账号、AI 改写、多级文件夹、流程树或主题系统。
- 导入/导出入口继续隐藏；底层安全备份命令为恢复流程保留，但不接受标签和旧复用内容字段。

## Windows 启动故障续作（2026-08-03）

- `app.folio.prompt` 下的 alpha.9 数据库使用另一条 migration 2 历史；V3 复用同一标识时无法建立 `library_prompts`，工作区初始化报 `no such table: library_prompts`。
- 不删除旧数据库、不改写 `_sqlx_migrations`。当前 V3 开发安装包改为 `Folio V3 Preview` / `app.folio.prompt.v3preview`，使用独立 SQLite、日志、单实例与安装目录。
- 前端 fatal error 现在识别 Tauri 的字符串和已知对象字段，避免将可诊断数据库错误折叠成“发生未知错误”。
- 该隔离只解决安全开发和验收，不等于完成 alpha.9 到 V3 的正式数据迁移；正式升级前仍需设计显式备份、转换和回滚。

## 用户反馈迭代续作 v0.3.2（2026-08-03）

对应分支：`codex/v3-20260803`
对应提交：`18b99ae`
当前版本：`0.1.0-alpha.3.v3.2`

本节是给 Windows 验收和 macOS 开发协作使用的共享交接记录。业务行为、领域模型、组件和样式继续保持一套跨平台源码；Windows 安装包与原生窗口结果不能替代 macOS 验收。

### 本轮已实施

| 反馈项 | 共享源码实现 | Mac 协作关注点 |
|---|---|---|
| 默认入口与快捷键 | 移除设置中的“默认打开入口”；默认打开草稿板；`Ctrl/⌘+K` 仅在快速窗或全屏编辑模式打开 Prompt 库 | 验证 macOS Command 键组合和从悬浮球重新打开时仍回到草稿板 |
| 空草稿光标 | CodeMirror 空状态改为单行 placeholder，说明文字移到独立 hint，避免多行 placeholder 撑大光标 | 在 macOS WebView 中分别检查首次空白、清空、撤销和重开 |
| 历史恢复 | 草稿板为空时直接恢复且不生成空白快照；非空时提供“取消 / 保存 / 不保存”；保存与恢复通过 Repository 原子事务完成 | 检查对话框按钮、Command 键、原子失败后的安全状态 |
| 文件夹管理 | Prompt 库右下角固定入口；已有文件夹右侧 `+`；名称原地编辑，Enter/`✓` 保存、Esc/`×` 取消；最多 12 个字符、空名自动命名、重复名使用全角数字后缀 | 验证 macOS 输入法组合文本、焦点落点和对话框滚动布局 |
| 全屏窗口 | 全屏默认不置顶；显式 pin 才保持置顶；左侧增加“大纲”标题 | 必须在 macOS 单独验证窗口层级、Spaces/桌面切换和标题布局 |
| 最小化恢复 | 原生重新打开时同步重置 `expanded=false` 和前端 quick 模式，避免全屏布局残留到悬浮窗 | 验证最小化 → 点击悬浮球 → 快速窗的文档、光标和滚动位置 |
| 数据边界 | 继续使用 `app.folio.prompt.v3preview` 独立身份；不触碰 alpha.9 的 `app.folio.prompt` 数据 | 不把该隔离误当作正式迁移；Mac 端需确认自己的应用数据目录和升级策略 |

### 平台边界与验证

- 共享验证：TypeScript 15 个测试文件、96/96；Vite 生产构建通过；Rust `fmt`、`check` 和 20/20 单元测试通过。
- Windows：NSIS x64 安装包已生成，制品和 SHA-256 位于仓库外 `release/`；Windows 原生冒烟曾被桌面上已有同标识 Folio 单实例拦截，需退出旧 V3 Preview 后再做人工安装体验。
- macOS：本轮未执行真机窗口、快捷键、签名、公证或数据升级验证；这些项目由 macOS 同事在目标机器留下独立证据。

### 给 macOS 同事的接手步骤

1. 检出 `codex/v3-20260803`，阅读本文件与 `source/desktop/README.md`、`source/desktop/AGENTS.md`。
2. 在 `source/desktop` 执行依赖安装、TypeScript 测试和前端构建；Rust 命令使用 `--manifest-path src-tauri/Cargo.toml`。
3. 重点验收上表中“Mac 协作关注点”，尤其是 `prepare_quick_window` / `prepare_expanded_window` 的窗口层级和最小化恢复。
4. 将 macOS 结果追加到本文件或新建带日期的交接记录，不要把 Windows 结果标记为 macOS 通过。
