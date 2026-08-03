# 测试与验收

## 1. 测试原则

测试重点不是“按钮能点”，而是用户在跨应用撰写复杂 Prompt 时不会丢内容、跳离现场或被错误成功状态误导。

状态标记必须诚实：

- `PASS`：在记录的平台和 commit 上实际执行通过。
- `FAIL`：实际执行失败。
- `BLOCKED`：缺工具链、设备、证书或权限而未执行。
- `NOT RUN`：尚未执行，不得写成通过。

## 2. 自动化层级

### 当前基线

V3 当前有 12 个 Vitest 测试文件、86 个 TypeScript 用例，以及 20 个 Rust library 用例。真实 Chromium 回归覆盖 Markdown 编辑、大纲、Prompt 卡片原位复用、拖拽归类、文件夹管理、Logo data URI 和悬浮球透明/无阴影样式。SQLite 与完整原生窗口矩阵仍属于目标平台集成测试缺口。

### 领域单元测试

覆盖：

- Markdown 二级标题识别与章节数；
- 复用条目格式化为 `## 标题 + 正文`；
- 同名标题去重；
- 空标题、空正文和 Unicode；
- 光标插入前后的文本完整性；
- 版本创建/恢复的领域规则。

### 仓库契约测试

同一组行为应至少覆盖 MemoryRepository；具备 Tauri/SQLite 测试条件后再覆盖 SQLite：

- 初始化工作区；
- 保存和读取 Prompt；
- 新增、搜索复用内容；
- 创建、列出、恢复版本；
- 设置读写；
- 写入失败不污染已有状态。

### 平台适配测试

- 浏览器 adapter 的可预期降级；
- Tauri command 名称、参数和错误映射；
- 复制失败不触发收起；
- 窗口命令失败能反馈给 UI。

执行：

```powershell
pnpm run test:run
pnpm run build
```

2026-08-03 当前开发基线：`pnpm run test:run` 为 12 文件、86/86 PASS，`pnpm run build` PASS，`cargo fmt --check` PASS，`cargo test --lib` 为 20/20 PASS，`cargo check` PASS。具体命令与未验证边界见 `docs/internal/V3_IMPLEMENTATION_NOTE-v0.2.md`。

## 3. 原生静态检查

具备 Rust 工具链后：

```powershell
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
pnpm run desktop:build
```

还应检查：

- `tauri.conf.json` 与 `capabilities/main.json` 可解析；
- migration SQL 可在空数据库执行；
- command 已注册且 capability 权限最小；
- 正式构建只引用 `../dist`，不依赖 localhost。

`cargo check` 已通过；`pnpm run desktop:build` 与真实窗口回归仍需单独记录结果。

## 4. P0 手工旅程

### A. 启动与三态

1. 冷启动只出现 orb。
2. 单击 orb 打开 quick composer。
3. 展开为工作区最大化。
4. 返回 quick，正文、选区和滚动现场保留。
5. 关闭 composer 返回 orb，进程仍可从托盘唤起。
6. 只有“退出”真正结束进程。

### B. 连续撰写与自动保存

1. 输入至少 1700 字且包含多个 `##` 章节的 Prompt。
2. 中途切换窗口、收起和重新打开。
3. 强制结束应用并重启。
4. 正文、标题和已保存版本不丢失。
5. 模拟写入失败时显示失败，恢复后可重试。

### C. 原位复用

1. 在正文中部保存光标位置。
2. 搜索并插入复用条目。
3. 新内容包含 `## 标题` 且不重复同名标题。
4. 视口保持在插入现场，不跳到整篇末尾。
5. 原文没有被意外替换。

### D. 沉淀与版本

1. 选区保存为复用内容。
2. 整篇保存为复用内容。
3. 创建版本，修改正文，再恢复旧版本。

### E. 悬浮入口与大纲

1. 悬浮球无矩形底色或半透明方框，100%/125%/150% 缩放下均为完整圆形。
2. 左键单击一次立即隐藏悬浮球、显示快速窗并聚焦正文；不要求双击。
3. 右键菜单包含“打开 Folio / 隐藏悬浮球 / 退出 Folio”。
4. 隐藏悬浮球后，快捷键、托盘打开和托盘“显示悬浮球”均能恢复。
5. Windows `Ctrl + Shift + Space` 唤起快速窗；冲突时显示警告且应用仍可使用。
6. 快速窗大纲默认收起，单击展开后失焦保持，再次单击才收起；全屏后同一大纲固定在左侧且始终展开。
7. 从全屏返回快速窗后正文不产生横向滚动，光标、选区和相对滚动位置不丢失。
8. 悬浮球位移小于 6px 时打开快速窗，超过阈值时只拖动窗口，不误触打开。
9. 恢复失败或数据库失败时当前正文仍可找回。

### F. 复制

1. 正常复制完整 Prompt。
2. 确认目标应用粘贴内容完全一致。
3. 复制成功后 composer 收起，草稿不清空。
4. 注入剪贴板失败；窗口必须保持，不能显示成功。

## 5. Windows 专项

- Windows 10/11；
- 100%–200% DPI；
- 单/多显示器、主屏切换；
- 全局快捷键冲突；
- WebView2 缺失/更新；
- 托盘关闭/退出；
- 安装、覆盖升级、卸载；
- SmartScreen 与代码签名；
- 睡眠/唤醒和系统重启后的数据库一致性。

## 6. macOS 专项

- Intel 与 Apple Silicon；
- 菜单栏/Dock 行为；
- 多 Spaces 与其他应用全屏；
- 透明窗口点击/拖动；
- `Command` 快捷键与中文输入法；
- Gatekeeper、签名和 notarization；
- `.app`/DMG 安装与覆盖升级；
- 睡眠/唤醒和数据库恢复。

这些用例目前均未在 Mac 真机执行。

## 7. 发布准入

Alpha 内部测试至少要求：

- 在进入 Internal Alpha 前补齐测试，并使 `pnpm run test:run`、`pnpm run build` 通过；
- 目标平台 `cargo check`、`desktop:build` 通过；
- P0 手工旅程在目标平台通过；
- 数据丢失、复制假成功、无法退出、无法再次唤起为 0 个已知阻断缺陷。

面向公众发布还要求：

- Windows/macOS 分别签名；
- 安装/升级/卸载和迁移回归；
- 数据备份/恢复路径；
- 隐私说明；
- 崩溃日志不含 Prompt 正文；
- 安装包哈希和验收证据归档。
