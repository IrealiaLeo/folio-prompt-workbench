# Folio collaboration guide

## 1. 第一次加入项目

```bash
git clone <repository-url>
cd <repository-name>
git switch main
git pull --ff-only
cd source/desktop
corepack enable
pnpm install --frozen-lockfile
pnpm run test:run
pnpm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

然后使用 `pnpm run desktop:dev` 启动本机开发版。

## 2. 分支命名

不要直接在 `main` 上开发。每项工作从最新主线建立短期分支：

```text
feature/shared-功能名称
feature/windows-功能名称
feature/macos-功能名称
fix/shared-问题名称
fix/windows-问题名称
fix/macos-问题名称
docs/说明名称
```

示例：

```bash
git switch main
git pull --ff-only
git switch -c feature/shared-prompt-search
```

## 3. 代码放置规则

| 改动类型 | 首选目录 |
|---|---|
| 产品规则、数据计算 | `source/desktop/src/domain/` |
| SQLite 仓库边界 | `source/desktop/src/infrastructure/` |
| 共用界面与交互 | `source/desktop/src/ui/`、`styles.css` |
| TypeScript 平台接口 | `source/desktop/src/platform/` |
| Rust 原生命令与窗口 | `source/desktop/src-tauri/src/` |
| SQLite schema 变化 | 新增 `source/desktop/src-tauri/migrations/` 文件 |
| 产品需求 | `product/` |
| 工程说明 | `source/desktop/docs/` |

平台判断不要散落在 UI 代码中。能共用的逻辑必须共用，真正的 Windows/macOS 差异才进入平台层。

## 4. 每次修改功能

```bash
git switch main
git pull --ff-only
git switch -c feature/shared-功能名称
```

完成代码后运行：

```bash
cd source/desktop
pnpm run test:run
pnpm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

然后提交并推送自己的分支：

```bash
git add <本次相关文件>
git commit -m "feat: 简短说明"
git push -u origin feature/shared-功能名称
```

在 GitHub 创建 Pull Request，由另一位成员审查。确认测试、界面和对应平台真机行为后再合并到 `main`。

## 5. 合并前检查

- 功能路径可以完整走通，按钮不是空交互。
- 本机重启后数据仍然存在。
- 没有覆盖或删除用户已有 Prompt。
- 共用改动至少运行 TypeScript 和 Rust 测试。
- 平台改动在对应 Windows 或 macOS 真机运行。
- 没有提交 `node_modules/`、`dist/`、`target/`、数据库、日志、安装包、密钥或证书。
- PR 说明包含改动内容、验证方式和剩余风险。

## 6. 与主线同步

自己的分支开发期间，先保存当前修改，再同步主线：

```bash
git fetch origin
git rebase origin/main
```

如果不熟悉 rebase，可以在团队确认后使用：

```bash
git merge origin/main
```

不要使用 `git reset --hard` 或强制推送覆盖队友历史。

## 7. 版本与回退

稳定节点使用 Git 标签保存。V2、V3 标签应保留，不删除、不复用已上传的标签名。需要查看旧版本时从标签建立新分支：

```bash
git switch -c restore/v2 v0.1.0-alpha.3-macos-v2
```

不要为了回退本机查看而重置远程 `main`。
