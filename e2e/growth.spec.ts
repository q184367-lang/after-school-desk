import { test, expect, type Page } from "@playwright/test";
import { initial, blank, key } from "../src/domain";
import { shanghaiDate, weekRange } from "../src/weekly";
const storage = "after-school-workbench-v2";
async function seed(page: Page, withFeedback = false) {
  const d = initial();
  if (withFeedback) {
    d.students[1].name = d.students[0].name;
    const f = blank("demo-0", shanghaiDate());
    f.record.event = "数学第3题漏看条件，提醒后已订正";
    f.record.homework = "全部完成";
    f.text = "数学第3题提醒后已订正";
    f.status = "待发送";
    d.feedbacks[key(f.studentId, f.date)] = f;
  }
  await page.addInitScript(
    ({ d, storage }) => {
      if (!localStorage.getItem(storage))
        localStorage.setItem(storage, JSON.stringify(d));
    },
    { d, storage },
  );
  await page.goto("/");
}
async function home(page: Page) {
  if (
    await page
      .locator("header")
      .getByRole("button", { name: "今日工作台", exact: true })
      .count()
  )
    await page
      .locator("header")
      .getByRole("button", { name: "今日工作台", exact: true })
      .click();
  else if ((page.viewportSize()?.width || 0) > 800)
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
async function entry(page: Page, name: string) {
  const container =
    (page.viewportSize()?.width || 0) >= 800
      ? page.locator(".desktop-sidebar")
      : page.locator("main");
  await container.getByRole("button", { name, exact: true }).click();
}
async function openScore(page: Page) {
  const card = page.locator(".score-module");
  if ((await card.getAttribute("open")) === null)
    await card.locator("summary").click();
  return card;
}
const read = (page: Page) =>
  page.evaluate(
    (storage) => JSON.parse(localStorage.getItem(storage)!),
    storage,
  );

test("积分保存8/10、NA分母、刷新修改无重复且不带入每日文案", async ({
  page,
}) => {
  await seed(page);
  await page
    .getByRole("button", { name: "林小满 未记录", exact: true })
    .click();
  await page.getByLabel("具体事件").fill("提醒后重新读题");
  const card = await openScore(page);
  for (const name of ["作业完成4分", "专注与自律2分", "自查与订正2分"])
    await card.getByRole("button", { name, exact: true }).click();
  await expect(card.locator(".score-total")).toContainText("8/10");
  await card.getByRole("button", { name: "保存内部积分", exact: true }).click();
  await expect(page.locator(".score-module>summary")).toContainText("8/10");
  await openScore(page);
  await page
    .getByRole("button", { name: "作业完成不适用", exact: true })
    .click();
  await expect(card.locator(".score-total")).toContainText("4/6");
  await card.getByRole("button", { name: "更新内部积分", exact: true }).click();
  const d = await read(page),
    scores = Object.values(d.scores) as any[];
  expect(scores).toHaveLength(1);
  expect(scores[0].audit).toHaveLength(1);
  expect(scores[0].homeworkScore).toBeNull();
  await page
    .getByRole("button", { name: "AI 生成反馈", exact: true })
    .click();
  if ((page.viewportSize()?.width || 0) >= 1100) await page.getByRole("button", {name:"编辑与复制反馈", exact:true}).click();
  expect(await page.getByLabel("反馈文案").inputValue()).not.toMatch(
    /内部|积分|得分率|4\/6/,
  );
  await page.reload();
  await entry(page, "学生成长记录");
  await expect(page.locator(".growth-summary")).toContainText("4/6");
  await expect(page.locator(".score-detail")).toContainText("作业完成：不适用");
  await page.screenshot({
    path: `docs/qa/growth-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("缺勤全NA、无作业部分维度、低分要求事实，只有积分不能生成周报", async ({
  page,
}) => {
  await seed(page);
  await entry(page, "学生成长记录");
  await page.getByRole("button", { name: "补充当日评分", exact: true }).click();
  await page.getByLabel("评分当天情况").selectOption("absent");
  await expect(page.locator(".score-total")).toContainText("暂无有效评分");
  await page.getByRole("button", { name: "保存内部积分", exact: true }).click();
  await expect(page.locator(".growth-summary")).toContainText("有效评分 0 天");
  await page.getByLabel("评分当天情况").selectOption("no-homework");
  await page
    .getByRole("button", { name: "专注与自律0分", exact: true })
    .click();
  await page
    .getByRole("button", { name: "自查与订正不适用", exact: true })
    .click();
  await page.getByRole("button", { name: "更新内部积分", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("事实依据");
  await page
    .getByLabel("专注与自律评分说明")
    .fill("约定任务后反复提醒，仍未参与");
  await page.getByRole("button", { name: "更新内部积分", exact: true }).click();
  await expect(page.locator(".growth-summary")).toContainText("0/3");
  await home(page);
  await entry(page, "每周反馈");
  await expect(
    page.getByRole("button", { name: "生成本周反馈", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("暂无足够记录。只有积分或空白记录不能生成周报。"),
  ).toBeVisible();
});

test("单日周报有事实来源，人工版本不被重新生成覆盖，复制只含家长文案", async ({
  page,
}) => {
  await seed(page, true);
  await entry(page, "每周反馈");
  await page.getByRole("button", { name: "生成本周反馈", exact: true }).click();
  await expect(
    page.getByText("规则模板生成（非AI） · 请人工核对"),
  ).toBeVisible();
  const input = page.getByLabel("周反馈文案");
  expect(await input.inputValue()).toContain("仅有1天");
  expect(await input.inputValue()).toContain("数学第3题");
  await input.fill("");
  await expect(input).toBeEnabled();
  const manual =
    "家长您好，本周记录提到数学第3题漏看条件，提醒后已订正。下周可以先读完题目再动笔。";
  await input.fill(manual);
  await page.getByLabel("已核对周反馈事实").check();
  await page.getByRole("button", { name: "保存周反馈", exact: true }).click();
  const id = key("demo-0", weekRange().start);
  expect((await read(page)).weeklyFeedbacks[id].finalEditedText).toBe(manual);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "重新生成草稿", exact: true }).click();
  expect((await read(page)).weeklyFeedbacks[id].finalEditedText).toBe(manual);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "恢复已保存的人工版本", exact: true })
    .click();
  await expect(input).toHaveValue(manual);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as any).copiedWeekly = text;
        },
      },
    }),
  );
  await page.getByLabel("已核对周反馈事实").check();
  await page.getByRole("button", { name: "复制到微信", exact: true }).click();
  expect(await page.evaluate(() => (window as any).copiedWeekly)).toBe(manual);
  await page.screenshot({
    path: `docs/qa/weekly-${test.info().project.name}.png`,
    fullPage: true,
  });
  await page.reload();
  await entry(page, "每周反馈");
  await expect(page.getByLabel("周反馈文案")).toHaveValue(manual);
});

test("来源修改提示过期，同名学生和历史周隔离，手机无横向溢出", async ({
  page,
}) => {
  await seed(page, true);
  await entry(page, "每周反馈");
  await page.getByRole("button", { name: "生成本周反馈", exact: true }).click();
  await page.getByLabel("已核对周反馈事实").check();
  await page.getByRole("button", { name: "保存周反馈", exact: true }).click();
  await home(page);
  await page
    .getByRole("button", { name: "林小满 待发送", exact: true })
    .click();
  await page
    .locator(".steps")
    .getByRole("button", { name: "填写信息", exact: true })
    .click();
  await page.getByLabel("具体事件").fill("来源修改后的事实");
  await home(page);
  await entry(page, "每周反馈");
  await expect(page.getByRole("alert")).toContainText("可能过期");
  await expect(
    page.getByRole("button", { name: "复制到微信", exact: true }),
  ).toBeDisabled();
  const labels = await page
    .getByLabel("周反馈学生")
    .locator("option")
    .allTextContents();
  expect(labels[0]).not.toBe(labels[1]);
  await page.getByLabel("周反馈学生").selectOption("demo-1");
  await expect(
    page.getByRole("button", { name: "生成本周反馈", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("周反馈日期").fill("2026-10-28");
  await expect(page.locator(".week-controls")).toContainText(
    "2026-10-26 — 2026-11-01",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => innerWidth),
  );
});

test("标记家教的原记录不加载积分、不作为周反馈来源；后端异常不丢原记录", async ({
  page,
}) => {
  const d = initial(),
    f = blank("demo-0", shanghaiDate());
  f.mode = "tutoring";
  f.text = "家教独立记录";
  f.status = "待发送";
  d.feedbacks[key(f.studentId, f.date)] = f;
  await page.addInitScript(
    ({ d, storage }) => {
      if (!localStorage.getItem(storage))
        localStorage.setItem(storage, JSON.stringify(d));
    },
    { d, storage },
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "林小满 待发送", exact: true })
    .click();
  await page
    .locator(".steps")
    .getByRole("button", { name: "填写信息", exact: true })
    .click();
  await expect(page.locator(".score-module")).toHaveCount(0);
  await home(page);
  await entry(page, "每周反馈");
  await expect(
    page.getByRole("button", { name: "生成本周反馈", exact: true }),
  ).toBeDisabled();
  await page.route("**/api/internal/session", (r) =>
    r.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
  );
  await page.locator(".teacher-connection>summary").click();
  await page.getByLabel("教师访问口令").fill("failing-test-token");
  await page.getByRole("button", { name: "连接认证后端", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("教师服务未配置");
  expect((await read(page)).feedbacks[key("demo-0", shanghaiDate())].text).toBe(
    "家教独立记录",
  );
  expect(JSON.stringify(await read(page))).not.toContain("failing-test-token");
});

test("保存的周备注重新打开会回填，主动清空后重新生成保存不会恢复旧备注", async ({
  page,
}) => {
  await seed(page, true);
  await entry(page, "每周反馈");
  const note = "下周带好阅读本";
  await page.getByLabel("周总结备注").fill(note);
  await page.getByLabel("周反馈语气").selectOption("温和鼓励");
  await page.getByLabel("周反馈Emoji").check();
  await page.getByRole("button", { name: "生成本周反馈", exact: true }).click();
  await page.getByLabel("已核对周反馈事实").check();
  await page.getByRole("button", { name: "保存周反馈", exact: true }).click();
  await home(page);
  await entry(page, "每周反馈");
  await expect(page.getByLabel("周总结备注")).toHaveValue(note);
  await expect(page.getByLabel("周反馈语气")).toHaveValue("温和鼓励");
  await expect(page.getByLabel("周反馈Emoji")).toBeChecked();
  await page.getByLabel("周总结备注").fill("");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "重新生成草稿", exact: true }).click();
  expect(await page.getByLabel("周反馈文案").inputValue()).not.toContain(note);
  await page.getByLabel("已核对周反馈事实").check();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "保存周反馈", exact: true }).click();
  expect(
    (Object.values((await read(page)).weeklyFeedbacks)[0] as any).remark,
  ).toBe("");
  await home(page);
  await entry(page, "每周反馈");
  await expect(page.getByLabel("周总结备注")).toHaveValue("");
});
