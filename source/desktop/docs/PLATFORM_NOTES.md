# Windows 与 macOS 平台说明

## 1. 兼容性声明

Folio Desktop 以 Windows 和 macOS 共用业务代码为目标，但当前不能宣称双平台已经兼容：

- Windows：release/NSIS 构建与进程启动冒烟通过，完整人工交互矩阵待执行。
- macOS：尚未在真机编译或运行。
- 已经完成的前端构建只说明 WebView 内业务代码具备构建基础，不代表系统窗口行为可用。

平台差异应集中在 `src-tauri/src/platform.rs` 和 TypeScript 平台适配层。

日志目录探测也属于平台边界：V3 Preview 在 Windows 默认使用 `%LOCALAPPDATA%\\app.folio.prompt.v3preview\\logs`，macOS 默认使用 `~/Library/Logs/app.folio.prompt.v3preview`。目录不可写时统一降级到标准错误输出，不能将日志错误升级为启动 panic。该 Preview 标识同时隔离 SQLite 数据，避免与 migration 历史不同的 alpha.9 正式标识共享数据库。

## 2. 共用能力与平台责任

| 能力 | 共用逻辑 | 必须分别验证 |
|---|---|---|
| Prompt 编辑、复用、版本 | TypeScript domain/UI | WebView 排版、输入法、快捷键 |
| SQLite schema | migration 与 repository | 数据目录、锁、升级、卸载 |
| 悬浮球 | 窗口配置与 UI | 透明、点击区域、DPI、Spaces |
| quick/full | 状态机 | 最大化区域、焦点、任务栏/Dock |
| 全局快捷键 | 插件调用 | 冲突、权限、键位映射 |
| 剪贴板 | 平台接口 | 权限、成功判定、恢复原应用 |
| 托盘/菜单栏 | 菜单语义 | Windows tray 与 macOS menu bar |
| 分发 | 统一版本 | 安装器、签名、系统信任 |

## 3. Windows

### 待验证项

- Windows 10/11 的 WebView2 可用性。
- 100%、125%、150%、200% DPI 下 orb/composer 尺寸、透明边界与点击区域。
- 单屏、多屏、负坐标屏幕和主屏切换。
- 快速窗置顶是否被 UAC 提权窗口遮挡；这是系统限制时应明确说明。
- 全局快捷键被占用时的错误反馈。
- 关闭窗口后进程是否仍在托盘，显式退出是否完整释放。
- NSIS/MSI 安装、覆盖升级、卸载后用户数据是否按策略保留。
- 未签名包的 SmartScreen 行为与正式代码签名。

### 快捷键

当前代码注册 `Ctrl + Shift + Space`。全局唤起不能静默抢占已有快捷键；注册失败应显示可恢复提示。快捷键尚不可配置。

## 4. macOS

### 必须真机验证

- Intel 与 Apple Silicon；公开包是否需要 Universal Binary。
- 透明无边框 orb 的点击区域、阴影和拖动。
- composer 在多个 Spaces 和其他应用原生全屏状态下的层级。
- “工作区最大化”不得意外进入独立 macOS Full Screen Space。
- 应用激活、失焦收起、复制后回到 orb 时的焦点行为。
- menu bar、Dock 图标和“关闭窗口不退出”的系统习惯。
- `Command` / `Option` 键位映射及输入法组合态。
- Developer ID 签名、hardened runtime、notarization 和 Gatekeeper。
- `.app`、DMG、升级和卸载后的 Application Support 数据。

当前代码注册 `Command + Shift + Space`，尚未验证与系统或常用应用快捷键的冲突。

### macOS 私有 API 与分发边界

当前 Tauri 配置为透明悬浮窗启用了 `macOSPrivateApi`。这项选择尚未在 Mac 真机验证，并限制发布策略：

- 当前路线只考虑 Developer ID 签名、notarized 的官网/文件直发版本；
- 不把 Mac App Store 作为当前发布目标；
- 必须验证透明窗口确实需要该配置以及它对审核、稳定性和窗口行为的实际影响；
- 若未来要进入 Mac App Store，应先移除或替换私有 API，并单独重新验收。

## 5. 数据目录

代码应通过 Tauri 路径 API获取应用数据目录，不拼接硬编码用户名。

- Windows 通常位于用户 AppData 下。
- macOS 通常位于用户 `Library/Application Support` 下。

具体目录由应用标识和运行时返回值决定，不能在尚未运行时写死。`folio.db` 不应位于安装目录、仓库、桌面或 Documents。

## 6. 平台验收证据

每个平台至少留下：

- OS 与硬件版本；
- 应用版本和 commit；
- 安装包哈希；
- 窗口三态截图/录屏；
- 多显示器/DPI 或 Spaces 结果；
- 快捷键、剪贴板、托盘结果；
- SQLite 数据目录、升级与崩溃恢复结果；
- 控制台/日志错误摘要；
- 未通过项和是否阻断发布。

Windows 证据不能替代 Mac 证据；模拟器或 CI 构建成功也不能替代关键窗口交互真机验收。
