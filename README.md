# 小辅 AI

面向晚托班老师的手机端 AI 家长反馈 Demo。老师填写学生当天情况后，系统生成一段可以直接发给家长的今日学习反馈。

## 本地运行

```bash
npm install
npm run dev
```

打开终端里显示的本地地址即可预览。手机演示不要依赖本地地址，建议部署到 Cloudflare Pages 后用 Safari 打开公网链接。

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

前端只会请求 `/api/generate`。如果没有配置 Key、网络失败或模型返回异常，页面会自动使用本地 Fallback 生成反馈，Demo 不会中断。

## 构建

```bash
npm run build
```

构建产物在 `dist` 目录。

## 部署到 Cloudflare Pages

推荐配置：

- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Functions directory: `functions`

部署完成后，Cloudflare Pages 会同时托管静态前端和 `/api/generate` 后端代理。

## 纯静态部署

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
6. 点击“复制反馈”。

核心目标是明天面试能稳定展示：能打开、能输入、能生成、能复制，AI 失败也能继续演示。
