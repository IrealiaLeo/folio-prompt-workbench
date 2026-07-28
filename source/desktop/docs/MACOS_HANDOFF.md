# Folio Desktop macOS 开发交接说明

| 项目 | 内容 |
|---|---|
| 交接对象 | macOS 开发同事、后续 AI agent |
| 应用版本 | `0.1.0-alpha.3` |
| 源码基线 | Git tag `desktop-ts-v0.1.0-alpha.3`，commit `2ae3d5d` |
| 技术栈 | Tauri 2、Rust、TypeScript、CodeMirror 6、SQLite |
| 当前平台状态 | Windows 已构建和部分冒烟；macOS 尚未真机运行 |
| Mac 首要目标 | 证明核心闭环在 Mac 上可靠，而不是新增产品功能 |

## 1. 先理解我们在做什么

Folio 是一个本地优先的桌面 Prompt 撰写器。

它位于“用户产生任务意图”和“把 Prompt 发送给 ChatGPT、Claude、Codex、Cursor 或 CLI”之间，解决发送前的撰写、结构检查和个人内容复用问题。

核心价值是：

> 让用户在不中断当前思路的情况下，写清下一轮 Prompt，并调用已经证明有价值的个人内容。

它不调用模型，不提供聊天，不自动把文字注入其他应用，也不是通用笔记或 Prompt 市场。

## 2. 用户为什么需要它

真实问题来自 AI 重度用户在客户端、网页和命令行输入框中的创作体验：

1. 长 Prompt 可视区域小，滚动核对结构时容易丢失位置或误发送。
2. 开发规范、输出格式和验收标准散落在聊天记录或文件中，查找时会打断思路。
3. 调整长文本段落容易误选、漏行或破坏 Markdown。
4. 相似任务会重复输入背景、规则和输出要求，但现有工具要么太重，要么只适合短片段。

Folio 不假设所有用户都写超长 Prompt。A/B/C 是同一个用户在不同任务中的行为：

- A：第一轮集中描述复杂任务；
- B：通过很多短轮次持续纠偏；
- C：先完整启动，再用短指令迭代。

## 3. 必须保护的核心闭环

```text
启动应用
→ 桌面显示悬浮球
→ 单击悬浮球或全局快捷键打开快速窗
→ 连续撰写 Markdown Prompt
→ 在当前光标处调用旧内容
→ 必要时进入全屏检查结构
→ 可靠复制
→ 复制成功后收起，草稿保留
→ 将有效选区或整篇 Prompt 存入复用库
```

任何 Mac 改动都不能破坏以下语义：

- 快速窗和全屏是同一份草稿；
- 复用内容插入当前创作位置，不跳到文末，不覆盖无关文字；
- 只有保存和剪贴板写入明确成功后才自动收起；
- 保存失败、复制失败时窗口保持打开，正文不清空；
- 正式数据只保存在用户电脑；
- 生产应用不依赖 localhost、Node、Python 或外部浏览器。

## 4. 当前已经实现的功能

### 4.1 桌面入口与窗口

- `orb` 与 `composer` 是两个独立 Tauri 原生窗口。
- 应用启动只显示 56×56 的透明悬浮球。
- 悬浮球短按打开快速窗；移动超过约 6px 后进入原生拖动，不误触打开。
- 悬浮球右键菜单包含打开、隐藏和退出。
- `Command + Shift + Space` 是当前 Mac 全局快捷键候选。
- composer 支持快速窗和工作区最大化两种形态。
- 关闭 composer 只回到悬浮球；显式“退出 Folio”才结束进程。
- 显式退出前通过 `folio://before-quit` 通知前端完成保存。

### 4.2 Prompt 编辑

- 正文是一份连续 Markdown，不采用 Notebook Block。
- CodeMirror 6 保留原始 Markdown 字符，同时增强标题、列表、引用、强调、代码和链接的视觉层级。
- 快速窗右上角大纲默认收起，只由点击展开/收起。
- 全屏模式大纲固定在左侧。
- 大纲来自同一份 Markdown Section 数据，点击可定位正文。
- 标题和正文自动保存。

### 4.3 复用内容

- `Ctrl/Command + K` 打开复用库。
- 可按标题、类别和正文搜索。
- 短指令原样插入。
- 结构化章节插入为 `## 标题`、空行和正文，并避免重复同名标题。
- 打开复用库前保存光标、选区和滚动位置。
- 插入后保留原阅读现场，并用冷绿色常亮标识新增范围。
- 用户点击其他位置或继续修改后，插入高亮消失。
- 支持把选区或整篇 Prompt 保存到本地复用库。

### 4.4 数据与可靠性

- 正式运行使用应用数据目录下的 SQLite `folio.db`。
- 浏览器预览使用 MemoryRepository，刷新丢失是预期行为。
- Prompt、复用内容、版本和设置没有云同步或遥测。
- 版本快照保存标题和正文；恢复前创建安全快照。
- JSON 导入/导出、校验、安全备份和事务替换代码仍保留，但 alpha.3 暂时隐藏界面入口。
- migration 是 schema 权威；已经发布的 migration 不得回写。

## 5. 设计原则

### 5.1 撰写优先

复用库和大纲都服务于当前 Prompt。不要把用户带到独立管理后台，也不要增加常驻三栏。

### 5.2 默认轻，按需展开

悬浮球低干扰常驻；快速窗承接高频撰写；全屏只用于复杂结构检查。

### 5.3 连续文本优先

用户按正常 Markdown 文稿习惯写作。不要重新引入 Notebook Block、强制槽位或卡片化段落。

### 5.4 同一份草稿

窗口和布局变化只是视图状态，不能创建文本副本或要求用户手动同步。

### 5.5 失败必须真实可见

不能用乐观 Toast 掩盖保存或复制失败。不能为了“体验顺滑”在失败后自动收起。

### 5.6 本地可信

默认不上传 Prompt，不扫描其他应用内容，不监听全局剪贴板。新增外部通信必须单独获得产品确认。

### 5.7 平台差异集中处理

操作系统差异应放在：

- `src-tauri/src/platform.rs`
- `src-tauri/src/tray.rs`
- `src-tauri/src/commands.rs`
- `src/platform/tauri-platform-adapter.ts`
- 平台配置文件

不要在 UI 中散落 `navigator.userAgent` 或 Mac 专用条件分支。

## 6. 当前不做

Mac 适配期间不要顺手增加：

- AI 对话或模型调用；
- 多 Prompt/项目管理；
- 云同步、账号和团队协作；
- AI 自动改写、评分或效果归因；
- 自动向其他应用注入文字；
- 通用剪贴板历史；
- Prompt 市场；
- Skill、Agent 或 Workflow 编排；
- 完整知识库或笔记功能；
- App Store 上架。

若发现这些能力确实阻断 Mac 适配，应先形成需求证据和独立决策，不要混入平台提交。

## 7. 工程结构

```text
desktop/
├── src/
│   ├── domain/             # 纯业务规则：模型、Markdown、复用插入
│   ├── infrastructure/     # Memory/SQLite Repository
│   ├── platform/           # Browser/Tauri 平台接口与实现
│   ├── ui/                 # orb、composer、CodeMirror 适配
│   ├── main.ts
│   └── styles.css
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs          # 插件、快捷键、窗口事件、启动
│   │   ├── commands.rs     # 窗口、退出、文件与备份命令
│   │   ├── platform.rs     # Windows/macOS 几何和键位
│   │   ├── tray.rs         # 托盘/菜单栏
│   │   ├── database.rs
│   │   └── state.rs
│   ├── migrations/
│   ├── capabilities/
│   ├── icons/
│   └── tauri.conf.json
├── tests/
├── docs/
├── package.json
└── pnpm-lock.yaml
```

调用边界：

```text
UI → domain
UI → WorkspaceRepository → Memory / SQLite
UI → PlatformAdapter → Browser / Tauri
Tauri adapter → Rust commands / plugins
```

## 8. macOS 现有代码假设

当前代码已经有少量 Mac 分支，但全部属于“待验证假设”：

- `platform.rs` 在 macOS 使用 `SUPER | SHIFT + Space`。
- `configure_application()` 把应用设置为 `Accessory`，意图是不在 Dock 显示。
- `prepare_expanded_window()` 使用 maximize，意图是不进入独立 Full Screen Space。
- tray icon 在 macOS 使用 template icon。
- 窗口配置启用了透明、无边框、置顶、所有工作区可见。
- `macOSPrivateApi` 和 Rust `macos-private-api` feature 已启用。
- bundle 最低版本当前为 macOS 11.0。
- `icon.icns` 已存在。

不要把“有分支”解释成“已经兼容”。这些代码尚未在 Intel、Apple Silicon、Spaces、中文输入法和 Gatekeeper 下运行。

## 9. Mac 开发任务分解

### M0：建立可重复环境

1. 记录 Mac 型号、芯片、macOS、Xcode、Rust、Node 和 pnpm 版本。
2. 安装依赖并运行冻结 lockfile。
3. 完成前端测试、前端生产构建和 Rust 检查。
4. 不配置签名，先跑 `pnpm desktop:dev`。

### M1：窗口 Spike

按顺序验证：

1. 冷启动只显示真圆透明 orb；
2. orb 点击区域与视觉区域一致；
3. 短按打开，拖动不打开；
4. quick 出现在屏幕可见区域并获得编辑焦点；
5. quick/full 往返不进入独立 Space；
6. 置顶、失焦、多个 Spaces 和其他应用全屏行为；
7. 隐藏 orb 后可由快捷键和菜单栏恢复；
8. 关闭 composer 不退出，显式退出先保存。

只有窗口 Spike 成立，才继续分发工作。若 Tauri 无法可靠实现，应记录最小复现和退出条件，再讨论 Electron；不要先重写 UI。

### M2：编辑与输入

1. 中英文、日文、Emoji 和中文输入法组合态；
2. `Command + K`、`Command + S`、`Command + Shift + C`；
3. 千字级 Markdown 输入、撤销、重做、选区和滚动；
4. 快速窗与全屏切换后的光标、选区和滚动；
5. 大纲定位和折叠；
6. 复用插入标题、高亮和现场恢复。

### M3：数据与可靠性

1. 确认 `folio.db` 位于 Tauri 返回的 Application Support 数据目录；
2. 输入后退出、强制结束和重启恢复；
3. 保存失败时保持窗口与正文；
4. 复制成功后收起，复制失败时保持；
5. 创建版本、修改、恢复并验证恢复前安全快照；
6. 验证导入/导出底层代码，不恢复 UI 入口；
7. 验证卸载/覆盖安装是否保留用户数据。

### M4：打包与内部交付

1. 先生成 unsigned/ad-hoc `.app` 供开发验证；
2. 生成当前架构 DMG；
3. 如决定同时支持 Intel 和 Apple Silicon，再生成 Universal；
4. 使用另一台干净 Mac 验证安装、启动、复制和数据恢复；
5. 最后接入 Developer ID 签名和 notarization。

## 10. 开发环境与命令

Tauri 官方当前说明，仅开发 macOS 桌面应用时可安装 Xcode Command Line Tools；同时需要 Rust 和 Node。参考：

- <https://v2.tauri.app/start/prerequisites/>
- <https://v2.tauri.app/distribute/macos-application-bundle/>
- <https://v2.tauri.app/distribute/dmg/>
- <https://v2.tauri.app/distribute/sign/macos/>

```bash
xcode-select --install

node --version
corepack enable
pnpm --version
rustc --version
cargo --version

cd source/desktop
pnpm install --frozen-lockfile
pnpm test:run
pnpm build
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
pnpm tauri info
pnpm desktop:dev
```

开发版 App Bundle：

```bash
pnpm tauri build --bundles app --no-sign
```

开发版 DMG：

```bash
pnpm tauri build --bundles dmg --no-sign
```

Universal 构建前安装两个 Rust targets：

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
pnpm tauri build --bundles app,dmg --target universal-apple-darwin --no-sign
```

Universal 不是默认承诺。应先依据目标用户设备决定是否需要。

## 11. 签名与 notarization 边界

公开分发的 Mac 包和“在开发机能运行”是两个阶段。

内部开发阶段：

- 不需要把证书或 Apple 凭据放进仓库；
- 可以用 `--no-sign` 或 ad-hoc 签名测试；
- 产物必须标为开发构建。

公开直发阶段：

- 需要 Apple Developer Program；
- 使用 Developer ID Application；
- 开启并验证适当的 hardened runtime；
- 向 Apple 提交 notarization；
- staple 后在另一台干净 Mac 上验证 Gatekeeper；
- 私钥、API key、Apple ID 密码和 Team ID 不得写入源码、日志或交接包。

当前启用了 `macOSPrivateApi`。现阶段只考虑 Developer ID + notarization 的站外分发，不以 Mac App Store 为目标。Mac 同事需要验证透明窗口是否真的依赖该配置，并记录关闭它后的对照结果。

## 12. 完成定义

Mac 适配不能仅以“编译通过”结束。至少交付：

- 可复现的 Mac 开发环境说明；
- 变更后的源码和清晰 commit；
- Apple Silicon `.app` 和 DMG；
- 如果确认需要，Universal `.app` 和 DMG；
- `MACOS_ACCEPTANCE_CHECKLIST.md` 的逐项结果；
- OS/硬件/commit/产物哈希；
- orb、quick、full、菜单栏和数据目录截图或录屏；
- 未通过项、复现步骤、日志摘要和是否阻断；
- 签名/notarization 状态的真实说明。

以下任一问题未解决，不应称为可分发 Mac 版本：

- orb 无法可靠点击或拖动；
- quick 无法从其他应用稳定唤起；
- 进入 full 后落入独立 Space 或无法返回现场；
- 中文输入法破坏正文；
- SQLite 数据位置错误或重启丢失；
- 复制失败仍收起；
- 隐藏后无法找回应用；
- 无法安全退出；
- Gatekeeper 阻断正式产物。

## 13. 交接时的优先阅读顺序

1. 包根目录 `README.md`
2. 本文 `source/desktop/docs/MACOS_HANDOFF.md`
3. `product/PRD-Folio-A_B_C用户与核心需求定义-v0.4-draft.md`
4. `source/desktop/docs/ARCHITECTURE.md`
5. `source/desktop/docs/DECISIONS.md`
6. `source/desktop/docs/PLATFORM_NOTES.md`
7. `source/desktop/docs/MACOS_ACCEPTANCE_CHECKLIST.md`
8. `source/desktop/AGENTS.md`
9. 源码入口：`src/main.ts`、`src/ui/`、`src/platform/`、`src-tauri/src/`

## 14. 遇到问题时如何记录

每个 Mac 缺陷至少记录：

- 系统和硬件；
- 应用版本与 commit；
- 前置状态；
- 最短复现步骤；
- 实际结果与期望结果；
- 是否造成数据丢失或应用不可恢复；
- 截图/录屏；
- Rust、WebView 或系统日志中不含 Prompt 正文的错误摘要；
- 临时规避方式；
- 建议修改属于 UI、PlatformAdapter、Rust platform、配置还是分发链路。

不要把真实 Prompt 正文、Apple 凭据或用户目录完整路径写入公开日志。
