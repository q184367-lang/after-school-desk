import { test, expect } from "@playwright/test";
test("润色失败保留原文，可从持久提示重试", async ({ page }) => {
  let failed = true;
  await page.route("**/api/polish", (route) =>
    route.fulfill(
      failed
        ? { status: 405, body: "" }
        : {
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              text: "重试成功的文案",
              model: "qwen-flash",
            }),
          },
    ),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "林小满 未记录", exact: true })
    .click();
  await page.getByLabel("具体事件").fill("数学订正完成");
  await page.getByRole("button", { name: /^(AI 生成反馈|用本地模板生成)$/ }).click();
  if ((page.viewportSize()?.width || 0) >= 1100) {
    await page
      .getByRole("button", { name: "编辑与复制反馈", exact: true })
      .click();
  }
  await page.getByLabel("反馈文案").fill("老师手动修改的原文");
  await page.locator(".review-more > summary").click();
  await page.getByRole("button", { name: "AI 润色", exact: true }).click();
  await page.getByRole("button", { name: "替换", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("接口尚未上线");
  await expect(page.getByLabel("反馈文案")).toHaveValue("老师手动修改的原文");
  failed = false;
  await page.getByRole("button", { name: "重试 AI 润色", exact: true }).click();
  await page.getByRole("button", { name: "替换", exact: true }).click();
  await expect(page.getByLabel("反馈文案")).toHaveValue("重试成功的文案");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("小辅备份先匹配和备份再导入，刷新保留记录", async ({ page }) => {
  await page.route("**/api/ai/status", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ configured: true, models: ["qwen-flash"] }),
    }),
  );
  await page.goto("/");
  const mobile = (page.viewportSize()?.width || 0) < 800;
  if (mobile) {
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "更多", exact: true })
      .click();
    await page
      .locator("main")
      .getByRole("button", { name: "设置", exact: true })
      .click();
  } else {
    await page
      .locator(".desktop-sidebar")
      .getByRole("button", { name: "设置", exact: true })
      .click();
  }
  await expect(page.getByText("已配置千问 · 调用时检测可用性")).toBeVisible();
  const backup = {
    format: "xiaofu-ai-backup",
    version: 1,
    students: [{ name: "虚拟导入学生", grade: "三年级" }],
    records: [
      {
        name: "虚拟导入学生",
        grade: "三年级",
        generatedAt: "2026-11-09T17:00:00Z",
        finalText: "原站保留的文案",
      },
    ],
  };
  await page
    .getByLabel("选择备份文件")
    .setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
  await expect(
    page.getByRole("button", { name: "确认匹配并导入" }),
  ).toBeDisabled();
  await page.getByLabel("匹配 虚拟导入学生 三年级").selectOption("new");
  await expect(
    page.getByRole("button", { name: "确认匹配并导入" }),
  ).toBeDisabled();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "先下载当前工作台备份" }).click();
  expect((await download).suggestedFilename()).toContain("导入前备份");
  await page.getByRole("button", { name: "确认匹配并导入" }).click();
  await page.reload();
  const data = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("after-school-workbench-v2")!),
  );
  expect(data.students.some((s: any) => s.name === "虚拟导入学生")).toBe(true);
  expect(
    Object.values(data.feedbacks).some(
      (f: any) => f.text === "原站保留的文案" && f.status === "待发送",
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
