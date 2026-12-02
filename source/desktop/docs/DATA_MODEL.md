# 本地数据模型

## 1. 数据原则

- 正式桌面运行以本机 SQLite `folio.db` 为唯一持久化事实源。
- 数据库位于 Tauri 返回的应用数据目录，不位于安装目录或仓库。
- `src-tauri/migrations/` 是 schema 的唯一权威；TypeScript repository 不执行 DDL。
- migration 只能追加，已经发布后不得回写 `0001_initial.sql`。
- 浏览器 `pnpm dev` 使用 MemoryRepository，刷新后丢失，不与正式数据库同步。
- 当前没有云同步、账号或遥测。

当前 schema 版本：`7`。

## 2. 关系概览

```text
prompts 1 ────── * prompt_versions

library_prompts     归属于文件夹的 Prompt 库条目
prompt_version_sequences  历史快照序号的单调计数器
settings            键值型应用偏好（当前预留）
```

Alpha 的产品层只有一个当前 Prompt，但 schema 保留多个 `prompts` 行的可能性。Repository 目前选择 `updated_at` 最新的一条，不等于已经实现多 Prompt 管理。

## 3. `prompts`

保存 Prompt 文档。

| 字段 | 类型 | 约束/含义 |
|---|---|---|
| `id` | TEXT | 主键，应用生成 |
| `title` | TEXT | Prompt 标题 |
| `content` | TEXT | 连续 Markdown 正文 |
| `status` | TEXT | `draft` 或 `archived`；当前只写 `draft` |
| `created_at` | INTEGER | Unix epoch 毫秒 |
| `updated_at` | INTEGER | Unix epoch 毫秒，索引降序 |

领域层使用 ISO 8601 字符串表示 `updatedAt`，SQLite adapter 在读写边界转换为 epoch 毫秒。

当前限制：

- UI 没有归档入口；
- 没有 Prompt 列表；
- Repository 读取最近更新的一条作为当前文稿。

## 4. `library_prompts`

保存可在当前光标处插入的 Prompt 库内容。

| 字段 | 类型 | 约束/含义 |
|---|---|---|
| `id` | TEXT | 主键 |
| `title` | TEXT | 插入时生成 `## 标题` |
| `content` | TEXT | Prompt 库正文 |
| `folder_id` | TEXT | 所属单层文件夹；系统文件夹为“未分类” |
| `created_at` | INTEGER | epoch 毫秒 |
| `updated_at` | INTEGER | epoch 毫秒，索引降序 |

当前限制：

- 一个 Prompt 同一时间只能属于一个文件夹；
- UI 支持新增、编辑、删除、搜索、拖拽归类和原位插入；
- V3 不再有标签实体、标签关联、标签筛选或标签字段。

## 5. `prompt_versions`

保存正文快照。

| 字段 | 类型 | 约束/含义 |
|---|---|---|
| `id` | TEXT | 主键 |
| `prompt_id` | TEXT | 外键到 `prompts.id`，Prompt 删除时级联 |
| `label` | TEXT | 用户可读的版本名称或安全快照原因 |
| `title` | TEXT | 创建快照时的 Prompt 标题 |
| `content` | TEXT | 正文快照 |
| `reason` | TEXT | 创建原因，默认 `manual` |
| `created_at` | INTEGER | epoch 毫秒，按 Prompt 建复合索引 |

当前实现最多保留 20 个版本。

当前实现保存标题和正文；恢复历史版本前先创建“恢复前安全快照”，使恢复动作可逆。Alpha 尚未发布，因此这一契约直接进入初始 migration；一旦对外发布，后续变更必须新增 migration，不能回写历史文件。

## 6. `settings`

预留应用偏好：

| 字段 | 类型 | 约束/含义 |
|---|---|---|
| `key` | TEXT | 主键 |
| `value` | TEXT | 由具体设置定义编码 |
| `updated_at` | INTEGER | epoch 毫秒 |

当前 Repository 尚未读写该表。quick/full、pinned 等状态目前由 Rust 运行态管理，不应宣称设置已经跨重启持久化。

未来写入结构化值时应记录 JSON schema 和默认值；不要将任意不受控对象直接序列化进 `value`。

## 7. `prompt_version_sequences`

该表按 `prompt_id + title_key` 保存下一可用历史序号。序号分配和快照写入由 Rust 在同一 `BEGIN IMMEDIATE` 事务内完成：第一次同名快照不带序号，后续从 `1` 开始；删除历史版本不会让序号重新可用。

## 8. Migration

`src-tauri/migrations/0001_initial.sql` 由 Tauri SQL 插件在事务中执行。当前迁移链为 `0001`–`0007`：

- `0005_unify_prompt_library.sql`：将旧复用内容统一到 Prompt 库；
- `0006_remove_tags.sql`：重建 Prompt 库相关表并移除标签列、关联表和索引；
- `0007_version_sequences.sql`：加入历史版本单调序号计数器。

任何 schema 变更：

1. 新增递增版本 migration，例如 `0002_add_version_title.sql`；
2. 在 Rust `database.rs` 注册；
3. 更新 TypeScript row 映射和 repository；
4. 增加从旧数据库升级的自动化/手工测试；
5. 更新本文和 `CHANGELOG.md`。

禁止：

- 在 `SqliteWorkspaceRepository.initialize()` 中再次 `CREATE TABLE`；
- 根据 UI 是否打开决定 schema 是否创建；
- 删除用户数据库来绕过 migration 错误；
- 在日志中输出 `content`。

## 9. 备份、导入与删除

当前 JSON 导入/导出入口暂不在主界面展示；底层安全备份与传输校验仍保留。V3 传输格式只接受当前 Prompt、文件夹、草稿、设置和历史版本结构，遇到标签字段或旧 `reusableBlocks` 字段直接拒绝，不做兼容迁移。正式恢复入口重新开放前仍需要：

- 用户可见的“打开数据目录”或导出路径；
- 备份清理、备份恢复入口与跨平台文件格式回归；
- migration 前数据库快照策略；
- 卸载时是否保留数据的明确说明；
- 用户主动删除全部数据的入口与二次确认。
