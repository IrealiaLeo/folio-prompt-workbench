# Folio Desktop Windows 构建证据

- 日期：2026-07-26
- 版本：`0.1.0-alpha.1`
- PRD：`docs/product/PRD-Folio-A_B_C用户与核心需求定义-v0.4-draft.md`

| 检查 | 结果 |
|---|---|
| `pnpm test:run` | PASS，3 个文件、11 个用例 |
| `pnpm build` | PASS，TypeScript 严格检查与 Vite production build |
| `cargo fmt --check` | PASS |
| `cargo check` | PASS |
| `pnpm tauri build --bundles nsis` | PASS |
| release 进程冒烟 | PASS，启动 5 秒保持响应 |

安装包位于忽略提交的构建目录：

`desktop/src-tauri/target/release/bundle/nsis/Folio_0.1.0-alpha.1_x64-setup.exe`

- 大小：3,425,553 bytes
- SHA-256：`30196603A8E48A392C75280D480F72738BA952782B1AEBCAE220CDBB7A909AD8`

尚未完成：Windows 人工交互矩阵、macOS 真机编译/签名/notarization。

---

## v0.1.0-alpha.2

| 检查 | 结果 |
|---|---|
| `pnpm test:run` | PASS，3 个文件、11 个用例 |
| `pnpm build` | PASS，TypeScript 严格检查与 Vite production build |
| `cargo fmt --check` | PASS |
| `cargo check` | PASS |
| `pnpm tauri build --bundles nsis --no-sign` | PASS |
| Chromium 快速窗/全屏视觉 | PASS，无横向溢出，大纲双形态符合预期 |
| Windows 全局快捷键 | PASS，隐藏或 orb 状态均能打开 composer |
| Windows 关闭恢复 | PASS，关闭 composer 返回 orb |
| Windows orb 右键隐藏 | PASS，隐藏后快捷键可恢复 |
| Windows orb 真人左键 | 待人工复验；系统注入鼠标在透明 WebView 上不可靠，浏览器 `mousedown` 路径已通过 |

正式安装包：

`release/Folio-Desktop-v0.1.0-alpha.2-Windows-x64-Setup.exe`

- 大小：3,507,898 bytes
- SHA-256：`A673C64253129B0F2D9935B5934BC5B34ABB723F52D600A66BF75326EA929D78`
- 签名：无，仅作为 Internal Alpha
- macOS：未真机编译、签名或 notarization

---

## v0.1.0-alpha.3

| 检查 | 结果 |
|---|---|
| `pnpm install --frozen-lockfile` | PASS |
| `pnpm test:run` | PASS，3 个文件、11 个用例 |
| `pnpm build` | PASS，TypeScript 严格检查与 Vite production build；主包 563.93 kB / gzip 192.32 kB |
| `cargo fmt --check` | PASS |
| `cargo check` | PASS |
| `pnpm tauri build --bundles nsis --no-sign` | PASS |
| Chromium 560×720 快速窗 | PASS，无左侧装饰栏、无横向溢出、大纲默认收起 |
| Chromium Markdown A 方案 | PASS，源符号保留，标题/列表实时增强 |
| Chromium 选区沉淀/复用插入 | PASS，选区按钮可用，插入高亮与文本对齐 |
| Chromium orb 手势 | PASS，超过 6px 拖动不打开，短按打开 |
| Windows 启动/快捷键/关闭恢复 | PASS |
| Windows orb 真人点击与拖动 | 待人工复验；Win32 合成鼠标会穿透透明 WebView |
| Windows orb 右键隐藏/快捷键恢复 | 本轮键盘注入不稳定；alpha.2 已通过，alpha.3 安装后仍需人工复验 |

正式安装包：

`release/Folio-Desktop-v0.1.0-alpha.3-Windows-x64-Setup.exe`

- 大小：3,877,187 bytes
- SHA-256：`24310B00B85061955670476396BAD3C8F1A67E389D5CA2A20DC6719C2F2EC857`
- 签名：无，仅作为 Internal Alpha
- macOS：未真机编译、签名或 notarization
