import { test, expect, type Page } from "@playwright/test";
import { initial, blank, key, today } from "../src/domain";
async function nav(page: Page, section: "今日" | "待发" | "历史" | "更多") {
  if ((page.viewportSize()?.width || 0) > 800) {
    const labels = {
      今日: "今日工作台",
      待发: "待发送",
      历史: "历史记录",
      更多: "更多",
    };
    await page
      .locator(".desktop-sidebar")
      .getByRole("button", { name: labels[section], exact: true })
      .click();
  } else
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: section, exact: true })
      .click();
}
async function first(page: Page) {
  await page
    .getByRole("button", { name: "林小满 未记录", exact: true })
    .click();
}
async function generate(page: Page) {
  await page
    .getByRole("button", { name: "生成草稿，进入审核", exact: true })
    .click();
  await expect(page.getByRole("textbox", { name: "反馈文案" })).toBeVisible();
}
async function review(page: Page) {
  await page.getByLabel("我已核对事实与待完成事项").check();
  await page
    .getByRole("button", { name: "审核通过，进入待发", exact: true })
    .click();
}
test("记录、审核、复制、手动发送与撤销；下一位独立保存", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "今日工作台", exact: true }),
  ).toBeVisible();
  await first(page);
  await page
    .getByLabel("具体事件")
    .fill("数学第3题漏看条件，提醒后读题并订正。");
  await page.getByLabel("语文检查情况").selectOption("全部正确");
  await page.getByLabel("语文订正情况").selectOption("无需订正");
  await page.getByLabel("数学检查情况").selectOption("少量错题");
  await page.getByLabel("数学订正情况").selectOption("已订正");
  await page.getByLabel("书写工整程度").selectOption("基本工整");
  await generate(page);
  expect(await page.getByLabel("反馈文案").inputValue()).toContain(
    "数学作业有少量错题，已经完成订正",
  );
  await expect(
    page.getByRole("button", { name: "审核通过，进入待发" }),
  ).toBeDisabled();
  await review(page);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => {} },
    }),
  );
  await page.getByRole("button", { name: "复制反馈", exact: true }).click();
  await expect(page.getByText("已复制 · 尚未确认发送")).toBeVisible();
  const before = (await page.evaluate(
    () =>
      Object.values(
        JSON.parse(localStorage.getItem("after-school-workbench-v2")!)
          .feedbacks,
      )[0],
  )) as any;
  expect(before.status).toBe("待发送");
  expect(before.sentAt).toBeNull();
  await page
    .getByRole("button", { name: "我已实际发送，确认标记", exact: true })
    .click();
  await expect(page.getByText("实际发送时间", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "撤销发送确认", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "我已实际发送，确认标记", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "下一位", exact: true }).click();
  await expect(page.getByLabel("具体事件")).toHaveValue("");
  await expect(page.getByLabel("数学检查情况")).toHaveValue("");
  await page.reload();
  await page
    .getByRole("button", { name: "林小满 待发送", exact: true })
    .click();
  await expect(
    page.getByText("数学第3题漏看条件", { exact: false }),
  ).toBeVisible();
});
test("记录修改后阻止审核、恢复上一版保留文案与观察", async ({ page }) => {
  await page.goto("/");
  await first(page);
  await page.getByLabel("具体事件").fill("原始真实事件");
  await generate(page);
  await page.getByLabel("反馈文案").fill("老师人工修改后的文案");
  await page.getByRole("button", { name: "换个说法", exact: true }).click();
  await page.getByRole("button", { name: "恢复上一版", exact: true }).click();
  await expect(page.getByLabel("反馈文案")).toHaveValue("老师人工修改后的文案");
  await page.getByRole("button", { name: "返回修改记录", exact: true }).click();
  await page.getByLabel("具体事件").fill("后来补充的真实事件");
  await page
    .locator(".steps")
    .getByRole("button", { name: "审核", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("记录已更新");
  await expect(page.getByLabel("我已核对事实与待完成事项")).toBeDisabled();
  await page.getByRole("button", { name: "更新草稿", exact: true }).click();
  expect(await page.getByLabel("反馈文案").inputValue()).toContain(
    "后来补充的真实事件",
  );
  await review(page);
});
test("历史补发日期准确，历史和待发可找到跨日期记录", async ({ page }) => {
  const d = initial();
  const old = blank(d.students[0].id, "2026-11-05");
  old.record.event = "历史真实观察";
  old.text = "11月5日的历史反馈";
  old.status = "待审核";
  d.feedbacks[key(old.studentId, old.date)] = old;
  await page.addInitScript(
    (d) => localStorage.setItem("after-school-workbench-v2", JSON.stringify(d)),
    d,
  );
  await page.goto("/");
  await nav(page, "历史");
  await page.getByRole("button", { name: "查看并补发", exact: true }).click();
  await expect(page.getByLabel("反馈日期")).toHaveValue("2026-11-05");
  await review(page);
  await page
    .getByRole("button", { name: "我已实际发送，确认标记", exact: true })
    .click();
  const result = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("after-school-workbench-v2")!).feedbacks[
        "demo-0:2026-11-05"
      ],
  );
  expect(result.date).toBe("2026-11-05");
  expect(result.sentAt).toBeTruthy();
});
test("学生管理、停用、偏好与数据导出可用", async ({ page }) => {
  await page.goto("/");
  await nav(page, "更多");
  await page
    .locator("main")
    .getByRole("button", { name: "学生管理", exact: true })
    .click();
  await page.getByRole("button", { name: "添加学生", exact: true }).click();
  await page.getByLabel("学生姓名").fill("虚拟测试同学");
  await page.getByRole("button", { name: "保存学生", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "虚拟测试同学 三年级" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "虚拟测试同学 三年级" }).click();
  await page.getByLabel("在托学生").uncheck();
  await page.getByRole("button", { name: "保存学生", exact: true }).click();
  await page.getByRole("button", { name: /已停用/ }).click();
  await expect(
    page.getByRole("button", { name: "虚拟测试同学 三年级" }),
  ).toBeVisible();
  await nav(page, "更多");
  await page
    .locator("main")
    .getByRole("button", { name: "设置", exact: true })
    .click();
  await page.getByLabel("默认篇幅").selectOption("详细");
  await page.getByLabel("默认语气").selectOption("温和鼓励");
  await page.getByLabel("少量表情").check();
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "导出全部数据 JSON", exact: true })
    .click();
  expect((await downloaded).suggestedFilename()).toContain(".json");
  await page.reload();
  await nav(page, "更多");
  await page
    .locator("main")
    .getByRole("button", { name: "设置", exact: true })
    .click();
  await expect(page.getByLabel("默认篇幅")).toHaveValue("详细");
  await expect(page.getByLabel("默认语气")).toHaveValue("温和鼓励");
});
test("AI 失败保留草稿、保存失败不会进入审核", async ({ page }) => {
  await page.route("**/api/polish", (r) =>
    r.fulfill({ status: 503, body: "{}", contentType: "application/json" }),
  );
  await page.goto("/");
  await first(page);
  await page.getByLabel("具体事件").fill("不可丢失的真实观察");
  await generate(page);
  const text = await page.getByLabel("反馈文案").inputValue();
  await page.locator(".original-record>summary").click();
  await page.locator(".review-more summary").click();
  await page.getByRole("button", { name: "AI 润色", exact: true }).click();
  await expect(page.getByLabel("反馈文案")).toHaveValue(text);
  await page.getByRole("button", { name: "返回修改记录", exact: true }).click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("QuotaExceededError");
    };
  });
  await page
    .getByRole("button", { name: "生成草稿，进入审核", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("保存失败");
  await expect(page.getByLabel("具体事件")).toBeVisible();
});
test("新版兼容旧记录，删除此日反馈不影响其他日期", async ({ page }) => {
  const d = initial();
  for (const date of ["2026-11-04", "2026-11-05"]) {
    const f = blank("demo-0", date);
    f.record.accuracy = { math: 90 };
    f.record.event = "旧版真实记录";
    f.text = "旧版人工文案";
    f.status = "待审核";
    d.feedbacks[key(f.studentId, date)] = f;
  }
  await page.addInitScript((d) => {
    if (!localStorage.getItem("after-school-workbench-v2"))
      localStorage.setItem("after-school-workbench-v2", JSON.stringify(d));
  }, d);
  await page.goto("/");
  await nav(page, "历史");
  await page.getByLabel("开始日期").fill("2026-11-04");
  await page.getByLabel("结束日期").fill("2026-11-04");
  await page.getByRole("button", { name: "编辑反馈记录", exact: true }).click();
  await expect(page.getByLabel("具体事件")).toHaveValue("旧版真实记录");
  await expect(page.getByText("详细记录：具体百分比（选填）")).toHaveCount(0);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "删除此日反馈" }).click();
  const records = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("after-school-workbench-v2")!).feedbacks,
  );
  expect(records["demo-0:2026-11-04"]).toBeUndefined();
  expect(records["demo-0:2026-11-05"].record.accuracy.math).toBe(90);
});
test("日期切换不会覆盖记录，所有页面无横向溢出", async ({ page }) => {
  await page.goto("/");
  const originalDate = await page.getByLabel("反馈日期").inputValue();
  await first(page);
  await page.getByLabel("具体事件").fill("当天记录");
  await page.getByLabel("反馈日期").fill("2026-11-03");
  await expect(page.getByLabel("具体事件")).toHaveValue("");
  await page.getByLabel("具体事件").fill("历史记录");
  await page.getByLabel("反馈日期").fill(originalDate);
  await expect(page.getByLabel("具体事件")).toHaveValue("当天记录");
  await page
    .locator("header")
    .getByRole("button", { name: "今日工作台", exact: true })
    .click();
  for (const tab of ["今日", "待发", "历史", "更多"] as const) {
    await nav(page, tab);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(await page.evaluate(() => innerWidth));
  }
});

test("延迟复制不能撤销已发送状态，自动排版不能解除过期草稿", async ({
  page,
}) => {
  await page.goto("/");
  await first(page);
  await page.getByLabel("具体事件").fill("最初记录");
  await generate(page);
  await page.getByRole("button", { name: "返回修改记录", exact: true }).click();
  await page.getByLabel("具体事件").fill("更新记录");
  await page
    .locator(".steps")
    .getByRole("button", { name: "审核", exact: true })
    .click();
  await page.locator(".original-record>summary").click();
  await page.locator(".review-more summary").click();
  await expect(
    page.getByRole("button", { name: "重新排版", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "更新草稿", exact: true }).click();
  await review(page);
  await page
    .locator("header")
    .getByRole("button", { name: "今日工作台", exact: true })
    .click();
  await nav(page, "待发");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () =>
          new Promise<void>((resolve) => {
            (window as any).finishCopy = resolve;
          }),
      },
    }),
  );
  await page.getByRole("button", { name: "复制反馈", exact: true }).click();
  await page
    .getByRole("button", { name: "我已实际发送，确认标记", exact: true })
    .click();
  await page.evaluate(() => {
    (window as any).finishCopy();
  });
  await page.waitForTimeout(100);
  const f = (await page.evaluate(
    () =>
      Object.values(
        JSON.parse(localStorage.getItem("after-school-workbench-v2")!)
          .feedbacks,
      )[0],
  )) as any;
  expect(f.status).toBe("已发送");
  expect(f.sentAt).toBeTruthy();
});
test("未收到同步事件时也拒绝覆盖其他标签页写入，损坏数据保持只读", async ({
  page,
}) => {
  await page.goto("/");
  await first(page);
  await page.getByLabel("具体事件").fill("老师甲记录");
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("after-school-workbench-v2")!);
    d.students[0].grade = "外部标签页的新年级";
    localStorage.setItem("after-school-workbench-v2", JSON.stringify(d));
  });
  await page.getByLabel("书写工整程度").selectOption("基本工整");
  await expect(page.getByRole("alert")).toContainText("其他标签页");
  let d = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("after-school-workbench-v2")!),
  );
  expect(d.students[0].grade).toBe("外部标签页的新年级");
  await page.evaluate(() => {
    localStorage.setItem("after-school-workbench-v2", "corrupted-original");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "after-school-workbench-v2" }),
    );
  });
  await expect(page.getByRole("alert")).toContainText("无法读取");
  await expect(
    page.getByRole("button", { name: "生成草稿，进入审核" }),
  ).toBeDisabled();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("after-school-workbench-v2"),
    ),
  ).toBe("corrupted-original");
});
