# Folio Desktop

Folio Desktop 是一个本地优先的桌面 Prompt 撰写器。它面向需要在 IDE、终端和 AI 客户端之间持续工作的用户，通过桌面悬浮球唤起快速编辑窗，在不中断当前工作流的情况下完成复杂 Prompt 撰写、原位复用和复制使用。

当前版本：`0.1.0-alpha.3`

> 当前是内部桌面 Alpha，不是可公开分发的稳定版本。Windows 已通过 TypeScript、单元测试、前端生产构建、Rust 检查、NSIS 打包和原生进程冒烟；透明悬浮球真人左键、DPI/多屏与安装升级仍需人工矩阵验收。macOS 尚未进行真机验证。

## 当前状态

| 能力 | 状态 | 说明 |
|---|---|---|
| 连续 Markdown Prompt 编辑 | 已实现于前端 | 保留原始语法并实时增强标题、列表、引用、强调和代码的视觉层级 |
| 悬浮球与快速编辑窗界面 | 已接入原生窗口 | Windows 快捷键与窗口切换已冒烟；透明窗口真人左键待复核 |
| 快速窗 / 工作区最大化切换 | 已接入原生命令 | 浏览器布局通过；macOS 待原生验证 |
| 快速窗折叠大纲 / 全屏左侧大纲 | 已实现 | 快速窗默认收起并仅由点击开关；全屏固定展开 |
| 复用库搜索与原位插入 | 已实现于前端 | 短指令原样插入；章节为 `## 标题 + 正文` |
| 选区/整篇保存为复用内容 | 已实现于前端 | 目前是最小可用交互 |
| Prompt 版本创建与恢复 | 已实现于前端 | 正式运行时写入本机 SQLite |
| 复制后收起 | 已接入平台适配层 | 只有剪贴板明确成功才收起 |
| 本地 SQLite 数据 | 已接入 | Rust 编译通过，待人工数据恢复矩阵 |
| 工作区导入/导出 | 底层保留、界面暂隐 | 暂不进入当前主流程；校验、备份与事务替换代码未删除 |
| 全局快捷键、单实例、托盘 | 已接入 | Windows 快捷键、右键隐藏与托盘恢复通过原生冒烟 |
| Windows 安装包 | 已生成 | 根目录 `release/` 中提供未签名 Internal Alpha |
| macOS `.app` / DMG | 未生成、未真机验证 | 需要 Mac、Xcode、签名与 notarization |

“已实现于前端”不等于已经通过桌面系统验收。各平台的已知边界见 [平台说明](docs/PLATFORM_NOTES.md)。

## 快速开始

### 1. 环境要求

- Node.js `>= 22`
- pnpm `>= 10`
- 开发原生桌面壳时还需要 Rust stable 与对应平台工具链

当前 `package.json` 固定了 pnpm 版本。安装依赖：

```powershell
cd desktop
corepack enable
pnpm install
```

### 2. 只运行前端开发预览

```powershell
pnpm dev
```

该命令启动 Vite 开发服务器，仅用于 UI 开发。浏览器预览会使用内存仓库，刷新页面后数据消失，也无法验证系统级窗口、剪贴板、快捷键、托盘或 SQLite。

### 3. 检查和构建前端

```powershell
pnpm build
```

`pnpm build` 会执行 TypeScript 严格检查并将静态资源构建到 `dist/`。

`pnpm test:run` 当前覆盖 Markdown、复用插入、内存仓库和工作区导入导出契约。完整范围见 [测试与验收](docs/TESTING.md)。

### 4. 运行原生桌面应用

在 Rust 和平台依赖齐备后：

```powershell
pnpm desktop:dev
```

当前 Windows 开发机已安装 Rust；运行与打包还要求 Microsoft C++ Build Tools。完整安装步骤见 [开发指南](docs/DEVELOPMENT.md)。

## 生产运行方式

正式桌面应用不依赖 HTTP 服务。

- 开发阶段：Vite 通过 `http://127.0.0.1:1420` 提供热更新。
- 生产阶段：Vite 先生成 `dist/`，Tauri 把这些静态文件打入应用并由系统 WebView 加载。
- 用户启动应用时不会运行 Python、Node.js、Vite 或本地 Web Server，也不会占用 `1420` 端口。

如果某个改动让生产版必须连接 `localhost` 才能显示界面，视为架构回归。

## 项目结构

```text
desktop/
├── src/
│   ├── domain/              # 纯业务类型、Markdown 规则和初始数据
│   ├── infrastructure/      # Workspace 仓库接口、内存与 SQLite 实现
│   ├── platform/            # 浏览器/Tauri 平台能力适配
│   ├── ui/                  # 悬浮球和编辑器视图
│   ├── main.ts              # 根据窗口标签启动对应 UI
│   └── styles.css           # 两类窗口的视觉样式
├── src-tauri/
│   ├── src/                 # Rust 入口、命令、窗口、托盘和数据库初始化
│   ├── capabilities/        # Tauri 最小权限声明
│   ├── migrations/          # SQLite schema 迁移
│   └── tauri.conf.json      # 窗口、构建和打包配置
├── docs/                    # 架构、数据、平台、测试和发布文档
├── AGENTS.md                # AI agent / 开发者协作规则
├── VERSION                  # 人类可读版本号
├── CHANGELOG.md             # 本目录版本变更
└── package.json             # 前端依赖和统一命令入口
```

详细模块关系见 [架构说明](docs/ARCHITECTURE.md)。

## 当前产品闭环

```text
启动应用
→ 显示悬浮球
→ 单击或全局快捷键打开快速编辑窗
→ 连续撰写 Prompt
→ 在光标处插入复用内容
→ 必要时进入工作区最大化模式检查结构
→ 复制完整 Prompt
→ 复制成功后收起，草稿保留
```

用户数据只保存在自己的电脑上。正式运行时使用应用数据目录中的 `folio.db`；当前没有账号、云同步、遥测或 AI API。

## 当前不做

- 多 Prompt/项目管理
- 云同步、登录和团队协作
- AI 自动改写或评分
- 读取其他应用内容
- 自动向 ChatGPT、Claude、Codex、Cursor 或终端注入文字
- 复用条目的完整编辑/删除管理
- 完整章节拖拽重排
- 应用商店发布与自动更新

这些能力属于后续候选需求，不应为了“桌面化”顺手加入。

## 与 Web Demo 的关系

根目录 `demo/` 的 `v0.3.4` 是冻结的交互参考和历史验收基线：

- 可以用于比较视觉、交互规则和产品决策；
- 不参与 Desktop 的构建；
- 不是生产运行依赖；
- 不应把其中的 `localStorage` 或浏览器模拟窗口直接复制回桌面正式架构。

Desktop 应重新通过领域层、仓库接口和平台适配层实现相同行为。

## 文档导航

- [AI agent 与开发协作规则](AGENTS.md)
- [macOS 开发交接说明](docs/MACOS_HANDOFF.md)
- [macOS 验收清单](docs/MACOS_ACCEPTANCE_CHECKLIST.md)
- [系统架构](docs/ARCHITECTURE.md)
- [本地数据模型](docs/DATA_MODEL.md)
- [开发环境与工作流](docs/DEVELOPMENT.md)
- [Windows/macOS 平台说明](docs/PLATFORM_NOTES.md)
- [测试与验收](docs/TESTING.md)
- [发布流程](docs/RELEASE.md)
- [架构与产品决策](docs/DECISIONS.md)
