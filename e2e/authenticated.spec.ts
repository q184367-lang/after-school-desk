import { test, expect } from "@playwright/test";
// @ts-expect-error Node service boundary
import { createApp } from "../server/index.mjs";
import type { Server } from "node:http";
let server: Server, app: any, origin: string;
test.beforeAll(async () => {
  process.env.TEACHER_ACCOUNTS_JSON = JSON.stringify([
    { id: "teacher-ui", token: "test-teacher-session-only", role: "teacher" },
  ]);
  delete process.env.AI_API_KEY;
  app = createApp({ dbPath: ":memory:" });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  origin = `http://127.0.0.1:${(server.address() as any).port}`;
});
test.afterAll(async () => {
  app.locals.closeScores();
  await new Promise<void>((r) => server.close(() => r()));
  delete process.env.TEACHER_ACCOUNTS_JSON;
});
test("真实浏览器→教师认证→SQLite保存读取，AI失败降级且保留人工周报", async ({
  page,
}) => {
  await page.goto(origin);
  const openSection = (name: string) =>
    ((page.viewportSize()?.width || 0) >= 800
      ? page.locator(".desktop-sidebar")
      : page.locator("main")
    )
      .getByRole("button", { name, exact: true })
      .click();
  await openSection("学生成长记录");
  const login = async () => {
    await page.locator(".teacher-connection>summary").click();
    await page.getByLabel("教师访问口令").fill("test-teacher-session-only");
    await page
      .getByRole("button", { name: "连接认证后端", exact: true })
      .click();
    await expect(page.locator(".teacher-connection>summary")).toContainText(
      "认证教师：teacher-ui",
    );
  };
  await login();
  await page.getByRole("button", { name: "补充当日评分", exact: true }).click();
  for (const name of ["作业完成4分", "专注与自律2分", "自查与订正2分"])
    await page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("作业完成评分说明").fill("仅后端保存的内部说明");
  await page.getByRole("button", { name: "保存内部积分", exact: true }).click();
  await expect(page.locator(".growth-summary")).toContainText("8/10");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /test-teacher-session-only|仅后端保存的内部说明/,
  );
  await page.reload();
  await openSection("学生成长记录");
  await login();
  await expect(page.locator(".growth-summary")).toContainText("8/10");
  await page
    .getByRole("button", {
      name: "查看当日反馈（积分不会带入文案）",
      exact: true,
    })
    .click();
  await page.getByLabel("具体事件").fill("阅读时漏读一句，提醒后补读");
  await page
    .getByRole("button", { name: "AI 生成反馈", exact: true })
    .click();
  await page
    .locator("header")
    .getByRole("button", { name: "今日工作台", exact: true })
    .click();
  await openSection("每周反馈");
  const request = page.waitForResponse((r) => r.url().endsWith("/api/weekly"));
  await page.getByRole("button", { name: "生成本周反馈", exact: true }).click();
  expect((await request).status()).toBe(503);
  await expect(
    page.getByText("规则模板生成（非AI） · 请人工核对"),
  ).toBeVisible();
  const text = await page.getByLabel("周反馈文案").inputValue();
  expect(text).toContain("阅读时漏读一句");
  expect(text).not.toMatch(/积分|8\/10|内部说明/);
  const manual =
    "家长您好，记录中提到阅读时漏读一句，提醒后补读。下周可以读完一段后检查有没有漏句。";
  await page.getByLabel("周反馈文案").fill(manual);
  await page.getByLabel("已核对周反馈事实").check();
  await page.getByRole("button", { name: "保存周反馈", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "重新生成草稿", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("AI请求失败");
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("after-school-workbench-v2")!),
  );
  expect(
    (Object.values(stored.weeklyFeedbacks)[0] as any).finalEditedText,
  ).toBe(manual);
});
