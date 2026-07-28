# 本地数据模型

## 1. 数据原则

- 正式桌面运行以本机 SQLite `folio.db` 为唯一持久化事实源。
- 数据库位于 Tauri 返回的应用数据目录，不位于安装目录或仓库。
- `src-tauri/migrations/` 是 schema 的唯一权威；TypeScript repository 不执行 DDL。
- migration 只能追加，已经发布后不得回写 `0001_initial.sql`。
- 浏览器 `pnpm dev` 使用 MemoryRepository，刷新后丢失，不与正式数据库同步。
- 当前没有云同步、账号或遥测。

当前 schema 版本：`1`。

## 2. 关系概览

```text
prompts 1 ────── * prompt_versions

reusable_contents   独立于当前 Prompt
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

## 4. `reusable_contents`

保存可在光标处插入的复用内容。

| 字段 | 类型 | 约束/含义 |
|---|---|---|
| `id` | TEXT | 主键 |
| `title` | TEXT | 插入时生成 `## 标题` |
| `content` | TEXT | 复用正文 |
| `tag` | TEXT | 类型/标签；领域层名称为 `category` |
| `use_count` | INTEGER | 非负调用次数，默认 `0` |
| `created_at` | INTEGER | epoch 毫秒 |
| `updated_at` | INTEGER | epoch 毫秒，索引降序 |

当前限制：

- `use_count` 已在 schema 预留，但插入后尚未递增；
- UI 支持新增与搜索，不支持完整编辑、删除、批量导入；
- 当前 `tag` 是单字符串，不是多对多标签系统。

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

## 7. Migration

`src-tauri/migrations/0001_initial.sql` 由 Tauri SQL 插件在事务中执行。任何 schema 变更：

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

## 8. 备份、导入与删除

当前已实现 JSON 导入/导出：导入先校验 schema 和必填字段，展示影响数量，创建旧工作区安全备份，再在 SQLite 事务中替换。公众发布前仍需要：

- 用户可见的“打开数据目录”或导出路径；
- 备份清理、备份恢复入口与跨平台文件格式回归；
- migration 前数据库快照策略；
- 卸载时是否保留数据的明确说明；
- 用户主动删除全部数据的入口与二次确认。
