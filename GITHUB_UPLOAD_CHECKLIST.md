# GitHub upload checklist

## 应上传

- 根目录 `.gitignore`、`.gitattributes`、`.editorconfig`
- 根目录 `README.md`、`CONTRIBUTING.md`
- `product/` 产品需求和迭代记录
- `source/desktop/src/` TypeScript 产品代码
- `source/desktop/src-tauri/src/` Rust 原生代码
- `source/desktop/src-tauri/migrations/` SQLite 迁移
- `source/desktop/src-tauri/capabilities/` Tauri 权限
- `source/desktop/src-tauri/icons/` 应用打包图标
- `source/desktop/tests/` 测试代码
- `source/desktop/docs/` 工程与平台文档
- `package.json`、`pnpm-lock.yaml`、`Cargo.toml`、`Cargo.lock`
- `tauri.conf.json`、`vite.config.ts`、`tsconfig.json`、`index.html`
- `AGENTS.md`、`CHANGELOG.md`、`VERSION`

## 不应上传

- `node_modules/`、`.pnpm-store/`
- `dist/`
- `src-tauri/target/`、`src-tauri/gen/`
- `.DS_Store`、`Thumbs.db`、编辑器缓存
- `.env`、API Key、密码、账号信息
- `folio.db`、SQLite WAL/SHM 文件、真实用户 Prompt
- `.app`、`.dmg`、`.exe`、`.msi` 等安装或构建产物
- Apple/Windows 签名证书、私钥、公证凭据
- 测试日志、截图缓存、旧离线 Git bundle

## 上传前本地确认

```bash
git switch main
git status
git ls-files
git grep -n -I -E '(API_KEY|SECRET|PASSWORD|PRIVATE KEY)' || true
cd source/desktop
pnpm install --frozen-lockfile
pnpm run test:run
pnpm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

## 首次上传命令

先在 GitHub 创建一个空的私有仓库，不要自动生成 README、`.gitignore` 或 License。获得仓库地址后：

```bash
git remote add origin <GitHub-repository-url>
git push -u origin main
git push origin --tags
```

上传 `main` 和标签即可。不要上传本地临时功能分支，除非它需要创建 Pull Request。
