# 晚托工作台 2.1 · 本地 MVP

基于确认的 Apple 风格设计稿，实现今日工作台、整页记录、人工审核、待发送、历史、学生管理和设置。手机使用底部导航与分步录入；Windows 桌面使用侧栏与居中的工作区。

## 技术栈

React 19 + TypeScript，Vite 6，Tailwind CSS 4 / CSS 变量，Lucide 图标。Vitest 验证数据规则，Playwright 验证真实浏览器流程。可选 AI 适配器使用 Node.js / Express；当前没有云同步、云数据库或多机构账户。

## 运行

需要 Node.js 22+：

```bash
npm ci
npm run dev
```

首次提供8名虚拟学生，未默认填写任何评价。到“更多 → 学生管理”修改名单。

## 每日操作

1. 在首页选择反馈所属日期、搜索学生。选择历史日期可以补录。
2. 记录一件具体事件，快捷选择语数英检查和订正情况，选择书写、纪律；低频项目在“更多观察”。未选内容不评价，选“未选择”可清除。
3. “生成草稿，进入审核”会使用无需 AI 的基础模板。文案可编辑，可更换语气、恢复上一版。
4. 核对事实和待完成事项后，勾选确认，点击“审核通过，进入待发”。
5. 复制并实际发给家长后，再手动“我已实际发送，确认标记”。复制与生成不算发送。
6. 误确认可撤销；已发送的记录锁定修改，撤销后可返回记录页修改。

更改记录会使原草稿过期，不能继续沿用审核。请重新生成或人工修改文案。自动精简与排版不能解除过期状态。恢复上一版只恢复文案，不覆盖观察。

## 数据与备份

使用原有 localStorage 键 `after-school-workbench-v2`、版本1，新增可选草稿元数据。旧记录、已发送时间、旧百分比和手改文案保留；界面没有百分比录入入口。重新生成是老师主动操作，可能更换原文，请留意上一版恢复功能。

数据仅在当前浏览器和站点域名下保存，不在手机与电脑之间同步。清理浏览器、使用隐私模式或更换域名可能导致原数据不可用。设置页可导出完整 JSON、删除全部本机数据；每个学生的单日反馈可单独删除。停用学生保留历史。

并发标签页有存储事件同步和保存前快照冲突检查，检测到外部修改会拒绝本次旧写入并提醒核对重试。这不是多人协作事务系统。损坏存储进入只读保护，保留原始导出，不用默认数据覆盖。

共享电脑请使用独立系统/浏览器账户。当前为单老师本地工具，不适合直接作为多机构 SaaS。云版需另外实现认证、机构成员关系、数据库权限及越权测试。

## 可选 AI

基础流程不依赖 AI。开发环境 `/api` 代理到3001。服务端配置：

```bash
cp .env.example .env
# 在服务器配置 AI_BASE_URL、AI_MODEL、AI_API_KEY、AI_ACCESS_TOKEN
node --env-file=.env server/index.mjs
```

审核页“查看原始记录 → 更多操作”可以填写仅本次会话使用的服务访问口令并尝试润色。这里不接收模型 API 密钥。静态托管未配置后端时润色不可用，会保留原文。真实模型未连接、质量与账单未实测。所有输出仍须人工审核。

## 构建与检查

```bash
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

测试包含390px手机与1440px桌面、记录审核发送、撤销、过期草稿、恢复、历史补发、保存失败、延迟复制和标签页冲突。浏览器测试使用简体中文、Asia/Shanghai 时区。截图在 docs/qa，视觉说明在 design-qa.md。

生产：`npm run build` 生成 dist。可以静态部署；可选 Node 服务也能托管 dist：

```bash
HOST=0.0.0.0 PORT=3001 npm run server
```

远程使用须 HTTPS，保证剪贴板可用；复制失败时可以手动选择文案。线上访问限制由 Sites 私有站点负责，但学生数据仍为本地存储。

## 上一版 Git 和恢复

重构前提交：`c1ed15e18390e50f9420d4d352e6f40ba8712217`。
旧版标签：`pre-apple-mvp-20261107`。
开发分支：`feature/apple-mvp`。
完整 Git bundle：`/workspace/shared/downloads/after-school-before-apple-20261107.bundle`（已验证完整历史）。

在另一个目录查看旧版，不覆盖当前工作：

```bash
git clone /workspace/shared/downloads/after-school-before-apple-20261107.bundle after-school-old
cd after-school-old
git switch --detach pre-apple-mvp-20261107
npm ci
npm run dev
```

Git 备份保存代码历史，不包含老师浏览器中的业务数据。业务数据应在设置页单独导出。

后续升级先备份 JSON，保留兼容读取和明确的数据迁移；不要把未知版本当作空数据覆盖。
