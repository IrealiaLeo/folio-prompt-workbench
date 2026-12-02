# 系统架构

## 1. 目标与状态标记

Desktop 工程将已经验证的 Prompt 创作交互迁移到真正的本地应用，同时把系统能力、持久化和业务规则隔离，避免形成只能在某个平台维护的单体脚本。

本文使用三种状态：

- **已实现**：代码已落盘并通过当前可执行的静态或前端验证。
- **待原生验证**：已有实现或配置，但当前环境尚未成功运行 Tauri。
- **计划**：尚未实现，不能作为当前能力对外承诺。

## 2. 运行时结构

```text
                         ┌────────────────────────┐
                         │       UI views         │
                         │ orb / composer / modal │
                         └───────────┬────────────┘
                                     │
                 ┌───────────────────┼───────────────────┐
                 │                   │                   │
        ┌────────▼────────┐ ┌────────▼────────┐ ┌────────▼────────┐
        │ domain rules    │ │ WorkspaceRepo   │ │ PlatformAdapter │
        │ models/markdown │ │ interface       │ │ interface       │
        └─────────────────┘ └────────┬────────┘ └────────┬────────┘
                                     │                   │
                          ┌──────────┴─────────┐ ┌───────┴──────────┐
                          │ Memory   SQLite    │ │ Browser   Tauri  │
                          │ preview  production│ │ preview   desktop│
                          └──────────┬─────────┘ └────────┬──────────┘
                                     │                   │
                                     └─────────┬─────────┘
                                               │
                                    ┌──────────▼──────────┐
                                    │ Tauri/Rust + plugins│
                                    │ windows/tray/db/os  │
                                    └─────────────────────┘
```

生产模式没有 HTTP 服务。Tauri 加载构建后的 `dist/`；Vite 服务器只存在于 `pnpm desktop:dev` 的开发周期。

## 3. 前端模块

### `src/domain/`

纯 TypeScript 业务层：

- `models.ts`：Prompt、Prompt 库条目、版本、设置和工作区类型。
- `markdown.ts`：标题解析、章节统计和 Prompt 库内容拼装规则。
- `seed.ts`：首次体验的最小种子数据。

该层必须可在 Node 测试环境运行，不依赖 DOM、SQLite 或 Tauri。

### `src/infrastructure/`

持久化抽象：

- `workspace-repository.ts`：UI 可依赖的唯一数据接口。
- `memory-workspace-repository.ts`：浏览器预览和测试使用，刷新即丢失。
- `sqlite-workspace-repository.ts`：正式桌面运行使用本机 SQLite。
- `repository-factory.ts`：按运行环境选择实现。

禁止在 UI 中直接拼 SQL。文件选择和安全备份通过 PlatformAdapter/Rust 命令完成；V3 不在主界面展示导入/导出入口，传输校验拒绝标签和旧复用内容字段。

### `src/platform/`

系统能力抽象：

- `platform-adapter.ts`：窗口、剪贴板等契约。
- `browser-platform-adapter.ts`：只为开发预览提供降级行为。
- `tauri-platform-adapter.ts`：调用 Tauri command 和插件。
- `platform-factory.ts`：选择实际 adapter。

“浏览器能跑”不能被当作“桌面能力已经验证”。

### `src/ui/`

- `orb-view.ts`：悬浮球窗口视图。
- `composer-view.ts`：快速编辑与工作区最大化的主视图。
- `markdown-editor.ts`：CodeMirror 6 适配层，负责原始 Markdown 编辑、实时视觉层级、选区、滚动和插入高亮。
- `dom.ts`：受控 DOM 辅助函数。

`main.ts` 根据当前 Tauri 窗口标签或开发查询参数启动 `orb` / `composer`，避免两套业务状态。

## 4. Tauri/Rust 模块

| 模块 | 职责 | 当前状态 |
|---|---|---|
| `main.rs` | 原生二进制入口 | 待原生验证 |
| `lib.rs` | 插件初始化、命令注册、启动编排 | 待原生验证 |
| `commands.rs` | 窗口模式、置顶、安全退出、工作区文件与备份命令 | Rust 编译检查通过，待原生交互验证 |
| `database.rs` | 应用数据目录、SQLite schema 初始化 | 待原生验证 |
| `platform.rs` | Windows/macOS 窗口差异和几何策略 | 待双平台验证 |
| `tray.rs` | 托盘/菜单栏菜单及事件 | 待双平台验证 |
| `state.rs` | quick/full、置顶等运行态 | 待原生验证 |

原生插件包括单实例、全局快捷键、剪贴板、对话框、日志、OS、进程和 SQL。实际清单以 `src-tauri/Cargo.toml` 与 `lib.rs` 为准。

### 悬浮入口状态

- 悬浮球用 6px 阈值区分单击与拖动：阈值内的 `pointerup` 调用 `show_quick`，超过阈值后调用原生窗口拖动，且不再触发打开。
- 悬浮球右键菜单由 Tauri menu API 创建，调用 `show_quick`、`hide_orb` 与 `request_quit`。
- `hide_orb` 只隐藏 orb；托盘、全局快捷键、SQLite 和应用进程继续存活。
- 托盘“显示悬浮球”和全局快捷键是隐藏状态的恢复路径。
- 任意显式退出都进入 `folio://before-quit` 保存握手，不直接结束进程。

### 大纲呈现

`composer-view.ts` 只维护一个由 `extractSections()` 生成的大纲 DOM。快速模式通过 CSS 将其呈现为右上角默认收起的卡片，只由显式点击开合；全屏模式将同一 DOM 放入左侧并强制展开。模式切换不复制章节数据，也不重建 Prompt 状态。

### Markdown 编辑

正文数据始终是原始 Markdown 字符串。`markdown-editor.ts` 使用 CodeMirror 6 解析语法，并用 HighlightStyle、行 Decoration 和插入 Decoration 提供视觉增强；不会生成或保存 HTML，也不会把视觉标题转换成不可见的富文本节点。这样既保留 Prompt 可复制性，也避免旧 textarea 镜像层在可变行高下产生光标和高亮错位。

## 5. 窗口模型

使用两个原生窗口，而不是把编辑器 DOM 缩成一个球：

### `orb`

- 启动可见；
- 透明、无边框、置顶；
- `56 × 56` 逻辑像素；
- 跳过任务栏；
- 单击后打开 composer，拖动会移动 orb 原生窗口。

### `composer`

- 启动隐藏；
- 透明、无边框且关闭原生阴影；圆角和阴影只由应用内容器绘制；
- `quick` 与 `full` 两个布局状态；
- 关闭按钮不退出进程，而是回到 orb；
- 只有托盘“退出”或显式 `quit` 才结束应用。

建议状态流：

```text
process start → orb visible
orb click / global shortcut → composer quick
quick expand → composer full
full collapse → composer quick
copy success / close → orb visible
tray quit → process exit
```

窗口实际位置、DPI、屏幕边界和焦点行为属于平台职责，不应写进 Prompt 领域模型。

## 6. 关键业务流

### 原位复用

1. UI 保存当前光标/选区。
2. 仓库读取 Prompt 库内容。
3. 用户选择条目。
4. 领域规则生成 `## 标题\n\n正文`。
5. UI 在捕获的位置插入，不跳到整篇末尾。
6. 保存 Prompt，提供明确的插入反馈。

### 可靠复制

1. 先保存当前正文。
2. 通过 `PlatformAdapter.copyText()` 调用系统剪贴板。
3. 只有明确成功才显示成功反馈。
4. 成功后调用 `showOrb()` 收起 composer。
5. 任一环节失败都保留窗口与正文。

### 版本恢复

当前 Alpha：

1. 读取目标版本正文。
2. 先把当前标题和正文写成“恢复前安全快照”。
3. 恢复目标版本的标题与正文。
4. 通过 Repository 持久化，并把历史数量限制在 `MAX_VERSIONS`。

当前初始 migration 已保存版本标题和正文。此能力仍需在 macOS 的真实 SQLite 运行时验证，但不得为了平台适配降级为仅恢复正文。

## 7. 信任边界

- Prompt 正文、Prompt 库内容和版本属于用户本地敏感数据。
- 前端只能通过受限 capability 使用必要的原生能力。
- 不上传内容，不调用 AI API，不监听全局剪贴板。
- 日志只记录动作、版本、错误类别和匿名技术上下文，不记录正文。
- 文件日志目录在初始化前执行可写性探测；探测失败时降级到 stderr，不能阻断数据库、窗口或快捷键启动。
- `capabilities/main.json` 应保持最小权限；新增权限必须同时解释使用场景。

## 8. Web Demo 隔离

根目录 Web Demo `v0.3.4` 是冻结的产品参考，不是模块依赖：

- Desktop 不 import `demo/assets/app.js`；
- Desktop 不共享浏览器 `localStorage` schema；
- Desktop 不依赖 Demo 的 HTTP 启动脚本；
- 交互一致性通过需求与验收标准迁移，而不是复制单文件实现。
