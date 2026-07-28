# Folio macOS 验收清单

版本：`0.1.0-alpha.3`  
源码基线：`desktop-ts-v0.1.0-alpha.3` / `2ae3d5d`

本文件必须在真实 Mac 上填写。`PASS`、`FAIL`、`BLOCKED`、`NOT RUN` 只能按实际执行结果填写。

## 1. 环境记录

| 项目 | 实际值 |
|---|---|
| 验收人 |  |
| 日期 |  |
| Mac 型号 |  |
| 芯片 | Apple Silicon / Intel |
| macOS |  |
| Xcode / CLT |  |
| Node |  |
| pnpm |  |
| rustc / cargo |  |
| Folio commit |  |
| 构建 target |  |
| `.app` SHA-256 |  |
| DMG SHA-256 |  |
| 签名状态 | unsigned / ad-hoc / Developer ID |
| notarization | 未做 / 成功 / 失败 |

## 2. 静态和构建

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| B01 | `pnpm install --frozen-lockfile` | NOT RUN |  |
| B02 | `pnpm test:run` 11/11 | NOT RUN |  |
| B03 | `pnpm build` | NOT RUN |  |
| B04 | `cargo fmt --check` | NOT RUN |  |
| B05 | `cargo check` | NOT RUN |  |
| B06 | `pnpm desktop:dev` 启动 | NOT RUN |  |
| B07 | `.app` 构建 | NOT RUN |  |
| B08 | DMG 构建 | NOT RUN |  |
| B09 | Universal 构建（如需要） | NOT RUN |  |

## 3. 悬浮球与入口

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| O01 | 冷启动只显示 orb | NOT RUN |  |
| O02 | orb 为真圆，无矩形底板或异常阴影 | NOT RUN |  |
| O03 | 单击一次打开 quick | NOT RUN |  |
| O04 | 拖动 orb 不误触打开 | NOT RUN |  |
| O05 | 拖动后位置在本次进程内保持 | NOT RUN |  |
| O06 | 重启后回到默认右下角 | NOT RUN |  |
| O07 | 右键菜单包含打开、隐藏、退出 | NOT RUN |  |
| O08 | 隐藏后可由菜单栏恢复 | NOT RUN |  |
| O09 | `Command + Shift + Space` 可唤起 | NOT RUN |  |
| O10 | 快捷键冲突时有可见反馈 | NOT RUN |  |

## 4. quick/full 与系统窗口

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| W01 | quick 聚焦正文 | NOT RUN |  |
| W02 | quick 可移动、缩放且不越界 | NOT RUN |  |
| W03 | composer 无外层矩形框 | NOT RUN |  |
| W04 | quick 大纲默认收起，点击开合 | NOT RUN |  |
| W05 | 大纲失焦后保持 | NOT RUN |  |
| W06 | full 大纲固定左侧 | NOT RUN |  |
| W07 | full 不进入独立 Full Screen Space | NOT RUN |  |
| W08 | quick/full 往返正文、光标、选区、滚动保持 | NOT RUN |  |
| W09 | 多个 Spaces 可见性符合预期 | NOT RUN |  |
| W10 | 其他应用全屏时可恢复 Folio | NOT RUN |  |
| W11 | 图钉开启时置顶 | NOT RUN |  |
| W12 | 图钉关闭后失焦收起 | NOT RUN |  |
| W13 | 关闭 composer 回到 orb，不退出进程 | NOT RUN |  |
| W14 | 显式退出完成保存后进程结束 | NOT RUN |  |

## 5. 编辑与输入法

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| E01 | 中文输入法组合态不重复、不丢字 | NOT RUN |  |
| E02 | 英文、日文、Emoji 输入正常 | NOT RUN |  |
| E03 | `Command + Z` / `Shift + Command + Z` | NOT RUN |  |
| E04 | 标题、列表、引用、强调、代码视觉增强 | NOT RUN |  |
| E05 | Markdown 原始符号仍可编辑和复制 | NOT RUN |  |
| E06 | 千字级正文输入、滚动无明显卡顿 | NOT RUN |  |
| E07 | 选区保存按钮可用且选区不丢失 | NOT RUN |  |
| E08 | 大纲点击定位准确 | NOT RUN |  |

## 6. 复用与复制

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| R01 | `Command + K` 打开复用库 | NOT RUN |  |
| R02 | 点击弹窗外关闭并恢复现场 | NOT RUN |  |
| R03 | 短指令原位插入且不加标题 | NOT RUN |  |
| R04 | 章节插入 `## 标题 + 正文` | NOT RUN |  |
| R05 | 不重复已有同名标题 | NOT RUN |  |
| R06 | 插入后视口不跳到整篇末端 | NOT RUN |  |
| R07 | 冷绿色高亮与实际新增范围对齐 | NOT RUN |  |
| R08 | 点击其他位置后高亮消失 | NOT RUN |  |
| R09 | 整篇保存后立即可搜索 | NOT RUN |  |
| R10 | 复制文本与编辑器内容一致 | NOT RUN |  |
| R11 | 复制成功后收起且草稿保留 | NOT RUN |  |
| R12 | 复制失败时保持窗口、不显示成功 | NOT RUN |  |

## 7. SQLite 与恢复

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| D01 | `folio.db` 位于应用数据目录 | NOT RUN |  |
| D02 | 数据不在 `.app`、仓库、Desktop 或 Documents | NOT RUN |  |
| D03 | 正常退出重启恢复标题和正文 | NOT RUN |  |
| D04 | 强制结束后恢复最后已保存内容 | NOT RUN |  |
| D05 | 保存失败状态可见且正文保留 | NOT RUN |  |
| D06 | 新增复用内容后重启仍存在 | NOT RUN |  |
| D07 | 版本保存标题和正文 | NOT RUN |  |
| D08 | 恢复版本前生成安全快照 | NOT RUN |  |
| D09 | 恢复失败不破坏当前正文 | NOT RUN |  |
| D10 | 覆盖安装后数据保留 | NOT RUN |  |
| D11 | 卸载后的数据策略已确认 | NOT RUN |  |

## 8. 分发

| ID | 检查 | 结果 | 证据/备注 |
|---|---|---|---|
| P01 | `.app` 在构建机启动 | NOT RUN |  |
| P02 | DMG 拖入 Applications 后启动 | NOT RUN |  |
| P03 | 另一台干净 Mac 启动 | NOT RUN |  |
| P04 | `codesign --verify --deep --strict` | NOT RUN |  |
| P05 | `spctl --assess` | NOT RUN |  |
| P06 | notarization 成功并 staple | NOT RUN |  |
| P07 | Gatekeeper 不阻断正式包 | NOT RUN |  |
| P08 | 产物、commit、版本和哈希一致 | NOT RUN |  |
| P09 | 包内无证书、凭据、Prompt 数据和调试日志 | NOT RUN |  |

## 9. 发布结论

- [ ] 可以继续内部测试
- [ ] 可以公开直发
- [ ] 阻断，需要修复

阻断问题：

1. 
2. 
3. 

未运行项及原因：

1. 
2. 

验收人签字/确认：

