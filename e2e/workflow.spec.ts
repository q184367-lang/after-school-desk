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

test("新增书写纪律和各科正确率可保存，换说法不改变记录或串到下位学生", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await page
    .getByRole("button", { name: "书写工整程度：基本工整", exact: true })
    .click();
  await page
    .getByRole("button", { name: "课堂纪律：偶尔交谈", exact: true })
    .click();
  await page.locator(".rate-details summary").click();
  await page.getByLabel("语文正确率", { exact: true }).fill("90");
  await page.getByLabel("数学正确率", { exact: true }).fill("100");
  await page.getByLabel("英语正确率", { exact: true }).fill("0");
  await page.getByText("语文具体表现", { exact: true }).click();
  await page.getByRole("button", { name: "朗读较流利", exact: true }).click();
  await page.getByText("同伴相处", { exact: true }).click();
  const social = page
    .locator(".observation-group")
    .filter({ has: page.locator("summary").filter({ hasText: "同伴相处" }) });
  await social.getByRole("button", { name: "自定义", exact: true }).click();
  await page.getByLabel("同伴相处自定义内容").fill("主动邀请新同学一起阅读");
  await social.getByRole("button", { name: "添加", exact: true }).click();
  await page
    .getByRole("textbox", { name: "具体事件" })
    .fill("语文第2题订正后重新做对");
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  const first = await page
    .getByRole("textbox", { name: "反馈文案" })
    .inputValue();
  for (const phrase of [
    "书写基本工整",
    "偶尔会与同伴交谈",
    "语文作业正确率为90%",
    "数学作业正确率为100%",
    "英语作业正确率为0%",
    "朗读",
    "主动邀请新同学一起阅读",
  ])
    expect(first).toContain(phrase);
  await page.getByRole("button", { name: "换个说法", exact: true }).click();
  const second = await page
    .getByRole("textbox", { name: "反馈文案" })
    .inputValue();
  expect(second).not.toBe(first);
  expect(second).toContain("语文第2题订正后重新做对");
  await page.getByRole("button", { name: "关闭录入", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "继续处理" }).first().click();
  await page.locator(".rate-details summary").click();
  await expect(page.getByLabel("语文正确率", { exact: true })).toHaveValue(
    "90",
  );
  await expect(page.getByLabel("数学正确率", { exact: true })).toHaveValue(
    "100",
  );
  await expect(page.getByLabel("英语正确率", { exact: true })).toHaveValue("0");
  await expect(
    page.getByRole("button", { name: "书写工整程度：基本工整", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "清除英语正确率", exact: true })
    .click();
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  expect(
    await page.getByRole("textbox", { name: "反馈文案" }).inputValue(),
  ).not.toContain("英语作业正确率");
  await page.getByRole("button", { name: "下一位", exact: false }).click();
  await expect(page.getByLabel("语文正确率", { exact: true })).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "书写工整程度：未记录", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => innerWidth),
  );
});

test("升级后兼容旧记录，自定义可撤销，冲突学科选项不会同时选中", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "after-school-workbench-v2",
      JSON.stringify({
        version: 1,
        students: [
          {
            id: "legacy",
            name: "旧版测试同学",
            grade: "三年级",
            active: true,
            createdAt: new Date().toISOString(),
          },
        ],
        settings: { style: "自然亲切", emoji: false },
        feedbacks: {
          "legacy:2026-11-04": {
            studentId: "legacy",
            date: "2026-11-04",
            record: {
              homework: "基本完成",
              quality: "一般",
              focus: "偶尔分心",
              attitudes: ["配合老师"],
              improvements: ["书写规范"],
              event: "旧版真实记录保留",
            },
            text: "旧版人工修改后的反馈",
            status: "待审核",
            sentAt: null,
            updatedAt: new Date().toISOString(),
          },
        },
      }),
    ),
  );
  await page.reload();
  await page.getByLabel("反馈日期").fill("2026-11-04");
  await page.getByRole("button", { name: "继续处理" }).first().click();
  await expect(page.getByRole("textbox", { name: "反馈文案" })).toHaveValue(
    "旧版人工修改后的反馈",
  );
  await expect(page.getByRole("textbox", { name: "具体事件" })).toHaveValue(
    "旧版真实记录保留",
  );
  await page.getByText("数学具体表现", { exact: true }).click();
  await page.getByRole("button", { name: "计算较准确", exact: true }).click();
  await page.getByRole("button", { name: "计算仍有错漏", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "计算较准确", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("button", { name: "计算仍有错漏", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "计算仍有错漏", exact: true }).click();
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  const text = await page
    .getByRole("textbox", { name: "反馈文案" })
    .inputValue();
  expect(text).toContain("旧版真实记录保留");
  expect(text).not.toContain("数学计算");
});

test("分科检查与订正快捷记录、撤销、持久化和学生隔离", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "记录反馈" }).first().click();
  await expect(page.locator(".rate-details")).not.toHaveAttribute("open", "");
  await expect(
    page.getByLabel("数学正确率", { exact: true }),
  ).not.toBeVisible();
  await page
    .getByRole("button", { name: "语文检查情况：全部正确", exact: true })
    .click();
  await page
    .getByRole("button", { name: "语文订正情况：无需订正", exact: true })
    .click();
  await page
    .getByRole("button", { name: "数学检查情况：少量错题", exact: true })
    .click();
  await page
    .getByRole("button", { name: "数学订正情况：已订正", exact: true })
    .click();
  await page
    .getByRole("button", { name: "英语检查情况：尚未检查", exact: true })
    .click();
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  let text = await page.getByRole("textbox", { name: "反馈文案" }).inputValue();
  expect(text).toContain("数学作业有少量错题，已经完成订正");
  expect(text).toContain("语文作业全部正确，无需订正");
  expect(text).toContain("英语作业尚未检查");
  expect(text).not.toContain("%");
  await page.getByRole("button", { name: "关闭录入" }).click();
  await page.reload();
  await page.getByRole("button", { name: "继续处理" }).first().click();
  await expect(
    page.getByRole("button", { name: "数学订正情况：已订正", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "数学订正情况：已订正", exact: true })
    .click();
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  text = await page.getByRole("textbox", { name: "反馈文案" }).inputValue();
  expect(text).toContain("数学作业有少量错题");
  expect(text).not.toContain("已经完成订正");
  await page
    .getByRole("button", { name: "数学检查情况：错题较多", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "数学检查情况：少量错题", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "下一位", exact: false }).click();
  await expect(
    page.getByRole("button", { name: "数学检查情况：错题较多", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "生成基础反馈", exact: true }).click();
  expect(
    await page.getByRole("textbox", { name: "反馈文案" }).inputValue(),
  ).not.toContain("数学作业");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => innerWidth),
  );
});
