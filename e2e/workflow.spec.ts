import { test, expect } from "@playwright/test";
test("多学生记录、保存刷新、审核、发送撤销和历史补发", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "把每一份成长，认真记录。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.getByRole("button", { name: "全部完成", exact: true }).click();
  await page.getByRole("button", { name: "专注", exact: true }).click();
  await page
    .getByRole("textbox", { name: "具体事件" })
    .fill("数学第三题订正后能解释思路");
  await page.getByRole("button", { name: "生成基础反馈" }).click();
  await expect(page.getByRole("textbox", { name: "反馈文案" })).toContainText(
    "",
  );
  expect(
    await page.getByRole("textbox", { name: "反馈文案" }).inputValue(),
  ).toContain("数学第三题");
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.reload();
  await page.getByRole("button", { name: "继续处理" }).first().click();
  await expect(page.getByRole("textbox", { name: "具体事件" })).toHaveValue(
    "数学第三题订正后能解释思路",
  );
  await page.getByRole("button", { name: "审核通过", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "确认已发送", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "确认已发送", exact: true }).click();
  await expect(
    page.getByText("实际发送时间：", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "撤销发送确认" }).click();
  await expect(
    page.getByRole("button", { name: "确认已发送", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "确认已发送", exact: true }).click();
  await page.getByRole("button", { name: "下一位", exact: false }).click();
  await expect(page.getByRole("textbox", { name: "具体事件" })).toHaveValue("");
  await page.getByRole("button", { name: "基本完成", exact: true }).click();
  await page.getByRole("button", { name: "生成基础反馈" }).click();
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.getByLabel("反馈日期").fill("2026-11-04");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.getByRole("button", { name: "部分未完成", exact: true }).click();
  await page.getByRole("button", { name: "生成基础反馈" }).click();
  expect(
    await page.getByRole("textbox", { name: "反馈文案" }).inputValue(),
  ).toContain("2026-11-04");
  await page.getByRole("button", { name: "审核通过", exact: true }).click();
  await page.getByRole("button", { name: "确认已发送", exact: true }).click();
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.getByRole("button", { name: "历史记录", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("已发送");
  await expect(page.locator("body")).toHaveJSProperty(
    "scrollWidth",
    await page.evaluate(() => window.innerWidth),
  );
});
test("AI 不可用保留记录与模板；学生添加停用与导出", async ({ page }) => {
  await page.goto("/");
  await page.route("**/api/polish", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
  );
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.getByRole("textbox", { name: "具体事件" }).fill("需继续检查标点");
  await page.getByRole("button", { name: "AI 润色", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "反馈文案" })).toHaveValue(
    /需继续检查标点/,
  );
  await expect(page.getByRole("textbox", { name: "具体事件" })).toHaveValue(
    "需继续检查标点",
  );
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.getByRole("button", { name: "学生管理", exact: true }).click();
  await page.getByRole("button", { name: "添加学生", exact: false }).click();
  await page.getByLabel("学生姓名").fill("测试同学");
  await page.getByRole("button", { name: "保存学生", exact: true }).click();
  await expect(page.getByText("测试同学", { exact: true })).toBeVisible();
  await page
    .locator(".manage-row")
    .filter({ hasText: "测试同学" })
    .getByRole("button", { name: "停用", exact: true })
    .click();
  await expect(
    page.locator(".manage-row").filter({ hasText: "测试同学" }),
  ).toContainText("已停用");
  await page.getByRole("button", { name: "设置", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出全部数据 JSON" }).click();
  expect((await download).suggestedFilename()).toContain(".json");
});

test("复制不标记发送，编辑撤销审核，历史待办可定位", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("反馈日期").fill("2026-11-03");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.getByRole("button", { name: "全部完成", exact: true }).click();
  await page.getByRole("button", { name: "生成基础反馈" }).click();
  await page.getByRole("button", { name: "审核通过", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => {} },
    });
  });
  await page.getByRole("button", { name: "复制反馈", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "确认已发送", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "反馈文案" })
    .fill("老师核对后的文案");
  await expect(
    page.getByRole("button", { name: "审核通过", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "确认已发送", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await expect(page.locator(".history-pending")).toContainText("2026-11-03");
  await page.locator(".pending-items button").first().click();
  await expect(page.getByRole("textbox", { name: "反馈文案" })).toHaveValue(
    "老师核对后的文案",
  );
});

test("本机保存失败明确提示，删除单条反馈不影响其他学生", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.getByRole("button", { name: "全部完成", exact: true }).click();
  await page.getByRole("button", { name: "下一位", exact: false }).click();
  await page.getByRole("button", { name: "基本完成", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "删除此日反馈" }).click();
  await expect(page.locator("tbody tr").first()).toContainText("全部完成");
  await expect(page.locator("tbody tr").nth(1)).toContainText("未记录");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "专注", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("保存失败");
});
