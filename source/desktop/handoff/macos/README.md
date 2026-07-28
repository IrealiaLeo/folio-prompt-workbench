# Folio Desktop macOS 开发交接包

你收到的是 Folio Desktop `0.1.0-alpha.3` 的 macOS 开发交接包，不是已经完成 Mac 兼容验证的安装包。

当前应用已经在 Windows 上完成源码构建、安装包构建和部分原生冒烟；macOS 的透明窗口、悬浮球手势、全局快捷键、焦点、Spaces、多架构构建、签名与 notarization 必须由接收方在 Mac 真机完成。

## 先按这个顺序阅读

1. `README.md`：本文件，了解包内内容和起步方式。
2. `source/desktop/docs/MACOS_HANDOFF.md`：产品目标、现有功能、设计原则、架构边界和 Mac 开发任务。
3. `product/PRD-Folio-A_B_C用户与核心需求定义-v0.4-draft.md`：当前产品需求基线，理解 A/B/C 三类使用行为。
4. `source/desktop/AGENTS.md`：开发和 AI agent 必须遵守的工程规则。
5. `source/desktop/docs/ARCHITECTURE.md`、`PLATFORM_NOTES.md`、`DATA_MODEL.md`：理解代码、平台差异和本地数据。
6. `source/desktop/docs/MACOS_ACCEPTANCE_CHECKLIST.md`：开发完成后逐项验收。
7. `PACKAGE_INFO.md` 与 `MANIFEST.json`：确认本包来源、范围和文件完整性。

不要先从 UI 细节猜产品。先读交接说明和当前 PRD，再运行源码。

## 你要完成的目标

在不扩张产品范围的前提下，让以下闭环在 macOS 上可靠运行：

```text
启动 Folio
→ 桌面显示透明悬浮球
→ 左键单击或全局快捷键打开快速编辑窗
→ 连续撰写 Markdown Prompt
→ 在当前光标处插入本机复用内容
→ 必要时切换到工作区模式检查大纲
→ 完整复制 Prompt
→ 复制成功后收起，草稿与复用库仍保存在本机
```

第一阶段不是增加 AI 润色、云同步、团队协作、多项目或通用笔记能力。

## 包内结构

```text
.
├── README.md
├── PACKAGE_INFO.md
├── MANIFEST.json
├── source/
│   └── desktop/                 # 可直接开发的完整 Desktop 源码
├── product/                     # 当前产品基线与历史交接说明
├── evidence/                    # Windows 已验证事项，不能代替 Mac 验证
└── history/
    └── Folio-alpha3.bundle      # Git 历史快照
```

本包故意不包含：

- `node_modules/`、`dist/`、Rust `target/`；
- Windows 安装包、旧 Web Demo、并行实验工程；
- 竞品、问卷、截图和其他研究过程材料；
- 本机数据库、日志、Prompt 正文、签名证书、密钥或账号信息。

## 在 Mac 上开始开发

先安装 Xcode Command Line Tools、Rust stable、Node.js 22+ 和 pnpm。然后：

```bash
cd source/desktop
corepack enable
pnpm install --frozen-lockfile
pnpm test:run
pnpm build
pnpm desktop:dev
```

`pnpm dev` 只能验证浏览器 UI，不能证明透明窗口、快捷键、剪贴板、托盘或 SQLite 在 macOS 上可用。

更完整的环境、构建、Universal、签名和 notarization 说明见 `source/desktop/docs/MACOS_HANDOFF.md`。

## Git 历史如何使用

`source/desktop/` 是本次交接时的可开发源码快照。若需要查看 Git 历史：

```bash
git clone -b main history/Folio-alpha3.bundle folio-history
cd folio-history
git log --oneline --decorate --all
```

建议把 `source/desktop/` 作为新 Mac 开发工作区，并在开始修改前建立自己的 Git 分支或仓库；`history/Folio-alpha3.bundle` 主要用于追溯既有决策和版本。

这里显式使用 `-b main`，因为离线 bundle 不提供普通远端服务器上的默认分支发现能力。

## 交付时必须留下什么

- Mac 型号、芯片、macOS、Xcode、Rust、Node 和 pnpm 版本；
- `pnpm test:run`、`pnpm build`、`cargo fmt --check`、`cargo check` 结果；
- Apple Silicon 和 Intel/Universal 构建结果；
- `MACOS_ACCEPTANCE_CHECKLIST.md` 的逐项结论；
- 未通过项的复现步骤，不得只写“已适配”；
- 若准备给外部用户分发，还需记录签名、notarization、Gatekeeper 和 DMG 安装验证。

## 遇到冲突时的判断顺序

1. 保护用户 Prompt 和复用内容，不丢数据。
2. 保护“悬浮唤起 → 连续撰写 → 原位复用 → 可靠复制”核心闭环。
3. 平台差异放在 Rust 平台层或 TypeScript 平台适配层，不散落到 UI。
4. 当前 PRD 高于旧 Demo；正式交接文档高于截图中的临时表现。
5. 无法验证的能力明确标为“未验证”，不要推断为兼容。
