# macOS 开发状态

更新时间：2026-07-27

## 当前工作区

本目录是从 `Folio-Desktop-v0.1.0-alpha.3-macOS-dev-handoff` 建立的独立 macOS 开发副本。原始 Windows 交接包不在本目录内修改。

工作区目标是验证并完善以下已有闭环：

```text
悬浮球唤起 → 快速编辑 → 原位复用 → 结构检查 → 可靠复制 → 本地保存
```

## 当前环境

| 项目 | 结果 |
|---|---|
| 芯片 | Apple Silicon (`arm64`) |
| macOS | `26.4.1` |
| Node.js | `22.22.2` |
| pnpm | `11.9.0` |
| Xcode | 未安装完整 Xcode；已安装 Command Line Tools |
| Rust / Cargo | 未安装或未加入 PATH |

## 已完成

- 完整复制交接包至桌面 `prompt/Folio-Desktop-v0.1.0-alpha.3-macOS`。
- 保留源码、产品文档、Mac 交接文档、验收清单和历史快照。
- 修正 Mac 平台窗口逻辑：macOS 不再调用不受支持的 `skipTaskbar` 动态接口；菜单栏和 Accessory activation policy 继续负责应用可见性。
- 安装 Rust stable `1.97.1`，并使用 npm 完成项目依赖安装。
- `npm run test:run`：3 个测试文件、11 个用例全部通过。
- `npm run build`：TypeScript 严格检查和 Vite 生产构建通过。
- `cargo fmt --check`、`cargo check`：通过。
- 已生成 Apple Silicon `.app`，并通过 `Command + Shift + Space` 验证可打开编辑窗口。
- 已生成并验证可挂载的 Apple Silicon DMG；同时安装到 `/Applications/Folio macOS Alpha 3.app`，旧的 `/Applications/Folio.app` 未覆盖。
- 修复 orb 被 Dock 遮挡的问题：macOS 使用 `NSStatusWindowLevel`，orb 保持在 Dock 上方；编辑窗口不使用该高层级。

## 当前限制

- Tauri 默认的 DMG 美化脚本在当前桌面环境失败，因此使用系统 `hdiutil` 生成了可挂载的基础 DMG；应用本身和 DMG 内容均已验证。
- 尚未完成完整的人工验收矩阵：中文输入法、多个 Spaces、其他应用全屏、强制结束恢复、签名、notarization 和 Gatekeeper。
- 当前制品为未签名内部 Alpha，不应直接分发给外部用户。

## 下一步

1. 按 `MACOS_ACCEPTANCE_CHECKLIST.md` 补充窗口、输入法、剪贴板、SQLite 和 Spaces 的人工证据。
2. 如需外部发布，再配置 Developer ID、hardened runtime、notarization 和 Gatekeeper 验证。

以上状态只描述实际检查结果，不代表 macOS 已经兼容或可以分发。
