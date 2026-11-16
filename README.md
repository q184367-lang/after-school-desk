# 小辅 AI · After School Desk

面向晚托老师的家长反馈工具，使用 React、TypeScript、Vite 和 Cloudflare Pages Functions，支持 Qwen Flash／Plus 与本地模板。

## 首次在另一台电脑使用

安装 Git 和 Node.js 24+，用有权限的 GitHub 账号登录后执行：

```powershell
git clone https://github.com/q184367-lang/after-school-desk.git
cd after-school-desk
npm ci
Copy-Item .env.example .env
```

在本机 `.env` 中填写 `DASHSCOPE_API_KEY` 和 `DASHSCOPE_WORKSPACE_ID`，然后启动完整本地版本：

```powershell
npm run cf:build
npm run test:local
```

打开 http://127.0.0.1:8788 。`npm run dev` 只有前端，不包含 AI 后端。

现有电脑可继续使用 `.dev.vars`；Wrangler 优先读取它，存在时不会再读取 `.env`，因此两者选一个维护即可。修改环境变量后重启本地服务。

## 两台电脑与 Codex 协作

每次开始修改前，先确认上一轮修改已提交，再同步：

```powershell
git switch main
git pull --ff-only
```

改完后检查差异、提交并推送（将下面的文件路径替换为实际修改的文件）：

```powershell
git diff
git status
git add src/实际修改的文件.tsx README.md
git diff --cached
git commit -m "说明这次修改"
git push
```

大改动先从最新 main 开新分支：

```powershell
git switch -c codex/feature-name
# 修改、检查并提交后
git push -u origin codex/feature-name
```

在 GitHub 创建 Pull Request，合并到 main 后，另一台电脑再切回 main 并 `git pull --ff-only`。两台电脑同时工作时使用不同分支；接着做同一个分支时，先 `git fetch origin`，再切换该分支并 `git pull --ff-only`。如遇冲突或同步被拒绝，先让 Codex 检查和合并，避免强制推送覆盖另一台电脑的修改。

## 密钥与检查

- `.env`、`.dev.vars`、`node_modules`、构建产物和常见密钥／凭据文件已忽略；只提交不含真实值的 `.env.example`。
- Qwen key 只由服务端环境变量读取，不要写进代码、README、截图或 `VITE_*` 变量。每台电脑单独配置；线上使用部署平台的环境变量。
- 提交前运行 `npm test`、`npm run lint` 和 `npm run cf:build`。
- GitHub 同步代码；学生、反馈与草稿仍在各自浏览器中，不会随仓库同步。

详细开发、模型与部署说明见 [docs/development.md](docs/development.md)。
