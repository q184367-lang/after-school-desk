# 小辅 AI

面向晚托老师的手机端家长反馈工具。保留草稿恢复、常用学生、今日进度、快捷填写、长度/语气偏好、反馈编辑、复制分享、历史编辑删除和保存继续下一位。

线上站点：https://xiaofu-ai-demo.auinn-01.chatgpt.site 。原版备份标签：`backup/pre-qwen-20261109`（`f7475a6`）。

## 配置千问

要求 Node.js 24+；新环境使用 `npm ci` 安装依赖。
在项目根目录 `.dev.vars` 填入（格式参考 `.env.example`）：

```dotenv
DASHSCOPE_API_KEY=重新创建的通用API密钥
DASHSCOPE_WORKSPACE_ID=北京地域业务空间ID
```

`.dev.vars` 已被 Git 忽略。不要将密钥写入前端、截图、日志或聊天。此前暴露的密钥应在百炼撤销，本项目不会代替你撤销云端密钥。

- [创建通用 API Key](https://bailian.console.aliyun.com/model/settings/api-key)
- [官方首次调用说明与业务空间入口](https://help.aliyun.com/zh/model-studio/first-api-call-to-qwen)
- 服务端构造北京地址：`https://业务空间ID.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions`。
- 业务空间需要同时具备 `qwen-flash` 和 `qwen-plus` 访问权限。

## 启动完整本地测试版

```powershell
npm run cf:build
npm run test:local
```

打开 http://127.0.0.1:8788 。更改 `.dev.vars` 后重启本地服务；代码修改后重新构建并重启。

`npm run dev` 仅提供 Vite 前端，不包含 `/api/generate` 后端，不能据此验证真实 AI。`cf:build` 使用 Wrangler 的 `--outdir` 构建目录格式的 `dist/_worker.js`，避免旧 `--outfile` 的 multipart 输出被当作 JavaScript。

## 模型与失败处理

1. 默认 `qwen-flash`，关闭思考模式。
2. 网络错误、15秒超时、408/429/5xx、无效或不合规反馈，切换 `qwen-plus` 一次，也关闭思考。
3. 密钥/业务空间未配置、认证失败、请求参数错误，不尝试备用模型。
4. 两模型都失败，前端使用本地模板；前端总等待上限35秒。

结果页显示“Qwen Flash · 主模型”“Qwen Plus · 备用模型”或“模板生成”。来源随新记录保存；没有来源字段的旧记录仍可正常打开与编辑。

AI 反馈可能出现老师未提供的细节。发送给家长前，请老师核对并修改内容；“未填写”的项目不应被解释为未完成。

`POST /api/generate` 输入仍为 `{ record, preferences }`。成功响应保留 `positive / issue / suggestion / finalText`，增加 `source: 'ai'`、`model` 和可选 `usage: { inputTokens, outputTokens, totalTokens }`。失败响应包括 `code` 与安全错误说明，不回传上游错误正文或密钥。

用量只对应成功响应，失败尝试也可能产生费用；总费用以百炼账单为准。本地模板不会调用模型。

## 验证

```powershell
npm test
npm run lint
npm run cf:functions:check
npm run cf:build
```

保持本地服务运行，在另一个终端执行：

```powershell
$env:QA_BASE_URL='http://127.0.0.1:8788/'
npm run qa:mobile
npm run qa:qwen
npm run test:live
```

- 两个 UI 检查使用独立浏览器和模拟接口，不消耗额度：覆盖375～430px手机、桌面、草稿刷新、编辑保存、复制分享、分享取消、历史兼容与模型来源。
- 浏览器检查默认使用 `C:\Program Files\Google\Chrome\Application\chrome.exe`。
- `test:live` 发送一条匿名示例，输出实际模型、用量和反馈；失败返回非零退出码。通常调用 Flash，符合降级条件时最多再调用一次 Plus。这是实际接口验证，与模拟测试分开。

## 数据与回退

学生、记录和草稿仍保存在当前浏览器，未改变存储键或清空数据。不同域名/端口不共享数据，本地测试地址看不到线上记录属于正常情况。原有40条记录/40名学生限制保留，数据治理留待后续合并。

回退：原版保留在备份标签 `backup/pre-qwen-20261109`。需要检查原版时，先提交当前修改，再执行 `git switch -c codex/restore-original backup/pre-qwen-20261109`；返回最新版执行 `git switch main`。main 现在包含 Qwen 功能，不再是原版。不要使用 `git reset --hard` 清除未保存修改。

Sites 发布使用 `npm run site:build`，将前端资源和 `/api/generate` 打包为一个 Worker；线上密钥通过 Sites 环境变量配置，不写入仓库。`cf:build` 和 `cf:deploy` 仍用于 Cloudflare Pages 流程。

站点发布只同步代码，不同步浏览器中的学生、反馈和草稿。手机首次打开线上地址时不会自动出现电脑浏览器或旧域名上的记录。
