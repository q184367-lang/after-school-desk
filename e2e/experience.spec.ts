import { test, expect, type Page } from "@playwright/test";
import { initial, blank, key } from "../src/domain";
import { shanghaiDate } from "../src/weekly";
async function start(page: Page) {
  const d = initial(),
    f = blank("demo-0", shanghaiDate());
  f.record.event = "数学第3题仍待订正";
  f.text = "数学第3题仍待订正";
  f.status = "待发送";
  d.feedbacks[key(f.studentId, f.date)] = f;
  await page.addInitScript((d) => {
    if (!localStorage.getItem("after-school-workbench-v2"))
      localStorage.setItem("after-school-workbench-v2", JSON.stringify(d));
  }, d);
  await page.goto("/");
}
async function home(page: Page) {
  if ((page.viewportSize()?.width || 0) > 800)
    await page
      .locator(".desktop-sidebar")
      .getByRole("button", { name: "今日工作台", exact: true })
      .click();
  else
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "今日", exact: true })
      .click();
}
test("周报未保存人工草稿切页与刷新可恢复，不自动归档", async ({ page }) => {
  await start(page);
  await page
    .locator("main")
    .getByRole("button", { name: "每周反馈", exact: true })
    .click();
  await page.getByRole("button", { name: "生成本周反馈", exact: true }).click();
  await page
    .getByLabel("周反馈文案")
    .fill("尚未归档的人工草稿：数学第3题仍待订正");
  await home(page);
  await page
    .locator("main")
    .getByRole("button", { name: "每周反馈", exact: true })
    .click();
  await expect(page.getByLabel("周反馈文案")).toHaveValue(
    "尚未归档的人工草稿：数学第3题仍待订正",
  );
  await page.reload();
  await page
    .locator("main")
    .getByRole("button", { name: "每周反馈", exact: true })
    .click();
  await expect(page.getByLabel("周反馈文案")).toHaveValue(
    "尚未归档的人工草稿：数学第3题仍待订正",
  );
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("after-school-workbench-v2")!)
          .weeklyFeedbacks,
    ),
  ).toBeUndefined();
});
test("未保存积分切换前可取消，选择仍保留", async ({ page }) => {
  await start(page);
  await page
    .getByRole("button", { name: "陈一诺 未记录", exact: true })
    .click();
  await page.locator(".score-module>summary").click();
  await page.getByRole("button", { name: "作业完成4分", exact: true }).click();
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "下一位", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "陈一诺", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "作业完成4分", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "下一位", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "许星禾", exact: true }),
  ).toBeVisible();
});

test("清除本机数据同时清除周报暂存", async ({ page }) => {
  await start(page);
  await page.evaluate(() =>
    sessionStorage.setItem(
      "after-school-weekly-draft-v1:virtual",
      "private-draft",
    ),
  );
  if ((page.viewportSize()?.width || 0) > 800)
    await page
      .locator(".desktop-sidebar")
      .getByRole("button", { name: "设置", exact: true })
      .click();
  else {
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name: "更多", exact: true })
      .click();
    await page.locator("main").getByRole("button", { name: /设置/ }).click();
  }
  page.once("dialog", (d) => d.accept("删除全部数据"));
  await page.getByRole("button", { name: "删除本机全部数据" }).click();
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem("after-school-weekly-draft-v1:virtual"),
    ),
  ).toBeNull();
});
