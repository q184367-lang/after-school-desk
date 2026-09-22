# 小辅 AI

面向晚托班老师的手机端 AI 家长反馈工具。老师填写学生当天情况后，系统生成一段可以直接发给家长的今日学习反馈。

当前版本支持草稿自动恢复、常用学生快捷选择、今日处理进度、常用问题快捷填写、反馈长度和语气偏好、反馈内容修改、系统分享、历史反馈编辑和删除、保存状态提示，以及保存并继续下一位学生。偏好、学生和记录都保存在当前手机浏览器中。

## 本地运行

```bash
npm install
npm run dev
```

打开终端里显示的本地地址即可预览。手机使用建议部署到 Cloudflare Pages 后用 Safari 打开公网链接。

如果要在本地同时调试 Pages Functions，先构建前端，再使用 Wrangler：

```bash
npm run cf:build
npx wrangler pages dev dist
```

本地函数密钥可以放在 `.dev.vars`，该文件已被 `.gitignore` 忽略：

```bash
DEEPSEEK_API_KEY=你的 DeepSeek API Key
```

## DeepSeek API Key

不要把 API Key 写进前端代码或提交到仓库。

本地参考 `.env.example`：

```bash
DEEPSEEK_API_KEY=
```

Cloudflare Pages 部署时，在项目设置里添加 Secret：

1. 进入 Cloudflare Dashboard。
2. 打开 Workers & Pages，选择当前 Pages 项目。
3. 进入 Settings。
4. 找到 Environment variables。
5. 新增变量 `DEEPSEEK_API_KEY`，类型选择 Secret，值填写你的 DeepSeek API Key。

前端只会请求 `/api/generate`。如果没有配置 Key、网络失败或模型返回异常，页面会自动使用本地 Fallback 生成反馈，产品不会中断。

## 构建

```bash
npm run build
```

构建产物在 `dist` 目录。

如果要同时构建 Cloudflare Pages Functions：

```bash
npm run cf:build
```

完整检查：

```bash
npm run lint
npm run cf:functions:check
npm run qa:mobile
```

运行 `qa:mobile` 前需保持本地开发服务处于运行状态。测试会覆盖 375px～430px 手机宽度下的核心操作流程。

## 部署到 Cloudflare Pages

推荐配置：

- Framework preset: Vite
- Build command: `npm run cf:build`
- Build output directory: `dist`
- Functions: 已由 `npm run cf:build` 编译到 `dist/_worker.js`
- Compatibility date: `2026-09-06`

部署完成后，Cloudflare Pages 会同时托管静态前端和 `/api/generate` 后端代理。

## 命令行部署

如果本机已经登录 Cloudflare，或已经设置 `CLOUDFLARE_API_TOKEN`，可以直接运行：

```bash
npm run cf:deploy
```

如果命令提示缺少 Cloudflare 凭据，需要先在系统环境变量里设置：

```bash
CLOUDFLARE_API_TOKEN=你的 Cloudflare API Token
CLOUDFLARE_ACCOUNT_ID=你的 Cloudflare Account ID
```

然后重新执行部署命令。

## 纯静态部署兜底

如果部署平台不支持 Cloudflare Pages Functions，也可以只部署 `dist`。这时真实 AI 请求会失败，但前端会自动进入 Fallback 模式，仍然可以完成“输入、生成、复制”的演示闭环。

## 手机添加到主屏幕

iPhone Safari：

1. 用 Safari 打开 Cloudflare Pages 公网地址。
2. 点击底部分享按钮。
3. 选择“添加到主屏幕”。
4. 名称保留“小辅 AI”。
5. 从主屏幕打开后，会以接近 App 的 standalone 模式运行。

## 演示流程

1. 打开“小辅 AI”。
2. 点击“生成今日反馈”。
3. 点击“使用示例”或手动填写学生情况。
4. 点击“AI 生成家长反馈”。
5. 等待“正在整理今日学习情况……”。
6. 点击“分享给家长”或“复制反馈”。
7. 点击“保存并继续下一位”，继续处理尚未完成的常用学生。

核心目标是第一版稳定可用：能打开、能输入、能生成、能复制，AI 失败也能继续使用。
