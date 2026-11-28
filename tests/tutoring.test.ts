// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { STORAGE } from "../src/domain";
import {
  bootTutoringData,
  initialTutoringData,
  latestMemoForStudent,
  patchTutoringSlot,
  readTutoringSlot,
  saveTutoringData,
  toggleLessonCountedState,
  TUTORING_STORAGE,
} from "../src/tutoring/domain";
import {
  createPreLessonNotice,
  createTutoringFeedback,
} from "../src/tutoring/feedback";
import { TutoringApp } from "../src/tutoring/TutoringApp";

describe("家教工作台 Demo（多科 + 温暖长反馈）", () => {
  it("家教存储键与晚托存储键物理隔离", () => {
    expect(TUTORING_STORAGE).not.toBe(STORAGE);
    const data = initialTutoringData();
    expect(data.students.length).toBeGreaterThanOrEqual(3);
    expect(data.lessons.every((l) => l.mode === "tutoring")).toBe(true);
  });

  it("支持单节多科、第X次标题、生活关怀提醒，且严禁泄露老师备忘与剩余课时", () => {
    const data = initialTutoringData();
    const student = data.students[0];
    const lesson = data.lessons[0];
    const natural = createTutoringFeedback(student, lesson, "自然亲切", false, "详细");
    const warm = createTutoringFeedback(student, lesson, "温和鼓励", false, "详细");
    const pro = createTutoringFeedback(student, lesson, "简洁专业", false, "详细");

    for (const text of [natural, warm, pro]) {
      expect(text).toContain("小满第15次辅导反馈");
      expect(text).toContain("语文");
      expect(text).toContain("英语");
      expect(text).toContain("流鼻涕");
      expect(text).not.toContain("先口头说完整句");
      expect(text).not.toContain("剩余");
      expect(text).not.toContain("20");
    }

    expect(natural).toContain("语文方面：");
    expect(natural).toContain("英语方面：");
    expect(natural).toContain("另外提醒一下：");
    // Stage 2: 去掉空泛推断套话，有待办先写待办
    for (const banned of [
      "值得肯定的进步",
      "状态比较稳定",
      "说明正在慢慢摸清解题思路",
      "这一点很值得肯定",
      "希望继续保持",
    ]) {
      expect(natural).not.toContain(banned);
      expect(warm).not.toContain(banned);
    }
    expect(natural.indexOf("目前待加强的是")).toBeLessThan(
      natural.indexOf("能够独立找到答题线索"),
    );
    expect(pro).toContain("状态提醒：");

    // 只有作业/课题状态时只输出简报，不硬塞空泛收尾
    const statusOnly = createTutoringFeedback(
      { name: "林小满" },
      {
        sessionNumber: 9,
        subjectEntries: [
          {
            subject: "数学",
            topic: "两位数乘法练习",
            mastery: "表现不错，已掌握",
            highlights: [],
            focusAreas: [],
            detail: "",
            advice: "",
          },
        ],
        careNote: "",
      },
      "自然亲切",
      false,
      "详细",
    );
    expect(statusOnly).toContain("两位数乘法练习");
    expect(statusOnly).not.toContain("状态比较稳定");
    expect(statusOnly).not.toContain("总体来说");
  });

  it("表情管理与晚托一致：关闭零表情，开启且无待办时文末最多 1 个", () => {
    const smooth = {
      sessionNumber: 8,
      subjectEntries: [
        {
          subject: "英语",
          topic: "第六单元单词复习",
          mastery: "表现不错，已掌握" as const,
          highlights: ["专注度高"],
          focusAreas: [],
          detail: "",
          advice: "",
        },
      ],
      careNote: "",
    };
    const off = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", false, "简短");
    const on = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", true, "简短");
    expect(off).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(on.endsWith("📝")).toBe(true);
    expect([...on.matchAll(/\p{Extended_Pictographic}/gu)]).toHaveLength(1);
  });

  it("能准确读取该学员上一节课的老师备忘", () => {
    const data = initialTutoringData();
    const memo = latestMemoForStudent(data.lessons, "tut-s1");
    expect(memo?.teacherMemo).toContain("第六单元新词");
  });

  it("损坏存储进入只读保护且保留原数据，跨标签页外部修改触发冲突拦截", () => {
    localStorage.setItem(TUTORING_STORAGE, "{broken-json");
    const broken = bootTutoringData();
    expect(broken.readOnly).toBe(true);
    expect(localStorage.getItem(TUTORING_STORAGE)).toBe("{broken-json");

    localStorage.removeItem(TUTORING_STORAGE);
    const clean = initialTutoringData();
    const first = saveTutoringData(clean, null);
    expect(first.ok).toBe(true);

    // Simulate external tab write
    localStorage.setItem(TUTORING_STORAGE, JSON.stringify({ ...clean, settings: { ...clean.settings, emoji: true } }));
    const staleWrite = saveTutoringData(clean, first.raw);
    expect(staleWrite.ok).toBe(false);
    expect(staleWrite.conflict).toBe(true);
    localStorage.removeItem(TUTORING_STORAGE);
  });

  it("支持一句话大白话速记直接出稿，以及家教长文轻分节图标开关", () => {
    const quickOnly = {
      sessionNumber: 16,
      subjectEntries: [],
      quickNote: "今天主要练习了语文阅读找线索和英语单词听写，整体状态很稳",
      careNote: "有点流鼻涕，今晚留意休息喝水",
    };
    const pure = createTutoringFeedback({ name: "林小满" }, quickOnly, "自然亲切", false, "详细", false);
    expect(pure).toContain("小满第16次辅导反馈");
    expect(pure).toContain("今天主要练习了语文阅读找线索");
    expect(pure).not.toContain("💡");

    const data = initialTutoringData();
    const withIcons = createTutoringFeedback(
      data.students[0],
      data.lessons[0],
      "自然亲切",
      false,
      "详细",
      true,
    );
    expect(withIcons).toContain("📖 语文方面：");
    expect(withIcons).toContain("🔤 英语方面：");
    expect(withIcons).toContain("💡 另外提醒一下：");
  });

  it("支持生成课前通知（含课次/日期/本节目标与可选轻图标，绝不泄露老师备忘与剩余课时）", () => {
    const data = initialTutoringData();
    const student = data.students[0];
    const lesson = data.lessons[0];

    const plain = createPreLessonNotice(student, lesson, false);
    expect(plain).toContain("小满第15次辅导课前提醒");
    expect(plain).toContain(lesson.date);
    expect(plain).toContain("语文");
    expect(plain).toContain("英语");
    expect(plain).not.toContain("📚");
    expect(plain).not.toContain("先口头说完整句");
    expect(plain).not.toContain("剩余");
    expect(plain).not.toContain("课时");
    expect(plain).not.toContain("20节");

    const icons = createPreLessonNotice(student, lesson, true);
    expect(icons).toContain("📚 本节目标：");
    expect(icons).toContain("🎒 课前准备：");
  });

  it("阶段 1 验收：课前通知与课后反馈分槽存储，切页与重复点击绝不覆盖草稿，且发送不误计课时", async () => {
    localStorage.removeItem(TUTORING_STORAGE);
    const data = initialTutoringData();
    const draftLesson = data.lessons[1]; // 陈一诺 第 5 次课（未发送，未记课时）

    // 1) Pure slot isolation & independent lesson counting
    const withAfter = patchTutoringSlot(draftLesson, "after", {
      text: "老师手写的课后反馈草稿",
      status: "待发送",
    });
    const withBoth = patchTutoringSlot(withAfter, "before", {
      text: "老师手写的课前通知草稿",
      status: "已发送",
      sentAt: new Date().toISOString(),
    });
    expect(readTutoringSlot(withBoth, "after").text).toBe("老师手写的课后反馈草稿");
    expect(readTutoringSlot(withBoth, "after").status).toBe("待发送");
    expect(readTutoringSlot(withBoth, "before").text).toBe("老师手写的课前通知草稿");
    expect(readTutoringSlot(withBoth, "before").status).toBe("已发送");

    const counted = toggleLessonCountedState(data, draftLesson.id)!;
    expect(counted.counted).toBe(true);
    expect(counted.next.students.find((s) => s.id === "tut-s2")?.completedLessons).toBe(6);
    const undone = toggleLessonCountedState(counted.next, draftLesson.id)!;
    expect(undone.counted).toBe(false);
    expect(undone.next.students.find((s) => s.id === "tut-s2")?.completedLessons).toBe(5);

    // 2) Full React UI test with virtual student 陈一诺
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const notes: string[] = [];
    await act(async () => {
      root.render(createElement(TutoringApp, { notify: (m: string) => notes.push(m) }));
    });

    const btn = (text: string) =>
      Array.from(host.querySelectorAll("button")).find((b) =>
        b.textContent?.trim().includes(text),
      ) as HTMLButtonElement | undefined;

    // Open 陈一诺's draft lesson (second student card -> 记第 6 次课)
    const startButtons = Array.from(host.querySelectorAll("button")).filter((b) =>
      b.textContent?.includes("记第"),
    ) as HTMLButtonElement[];
    await act(async () => {
      startButtons[1].click(); // 陈一诺 (initial completedLessons = 5)
    });

    // Generate after-lesson feedback, then manually edit it in preview
    await act(async () => {
      btn("生成课后反馈")!.click();
    });
    const editToggle = host.querySelector(
      '.desktop-draft-preview input[type="checkbox"] + span',
    );
    const desktopEditBox = Array.from(
      host.querySelectorAll(".desktop-draft-preview label"),
    ).find((l) => l.textContent?.includes("就地微调"))?.querySelector("input") as HTMLInputElement;
    expect(editToggle).toBeTruthy();
    await act(async () => {
      desktopEditBox.click();
    });
    const afterArea = host.querySelector(
      'textarea[aria-label="桌面家教预览微调"]',
    ) as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )!.set!;
    const handEditedAfter = "陈一诺手写课后反馈：绝不可被切页覆盖。";
    await act(async () => {
      setter.call(afterArea, handEditedAfter);
      afterArea.dispatchEvent(new Event("input", { bubbles: true }));
      afterArea.dispatchEvent(new Event("change", { bubbles: true }));
    });

    // Switch to 课前通知 -> MUST NOT overwrite after-lesson draft and starts empty
    await act(async () => {
      btn("课前通知")!.click();
    });
    expect(
      host.querySelector(".desktop-draft-preview .desktop-preview-text")?.textContent,
    ).not.toContain(handEditedAfter);

    // Generate & mark 课前通知 as sent -> completedLessons MUST stay 5 (zero miscount!)
    await act(async () => {
      btn("生成课前通知")!.click();
    });
    const markBefore = Array.from(
      host.querySelectorAll(".desktop-draft-preview button"),
    ).find((b) => b.textContent?.trim() === "标记已发送") as HTMLButtonElement;
    await act(async () => {
      markBefore.click();
    });
    expect(host.textContent).toContain("已上 5/16 节");

    // Switch back to 课后反馈 -> hand-edited draft is 100% preserved and still unlocked!
    await act(async () => {
      btn("课后反馈")!.click();
    });
    expect(
      host.querySelector(".desktop-draft-preview .desktop-preview-text")?.textContent,
    ).toBe(handEditedAfter);

    // Repeat-clicking active tab 课后反馈 MUST NOT overwrite
    await act(async () => {
      btn("课后反馈")!.click();
    });
    expect(
      host.querySelector(".desktop-draft-preview .desktop-preview-text")?.textContent,
    ).toBe(handEditedAfter);

    // Mark 课后反馈 as sent -> completedLessons STILL stays 5 (zero miscount!)
    const markAfter = Array.from(
      host.querySelectorAll(".desktop-draft-preview button"),
    ).find((b) => b.textContent?.trim() === "标记已发送") as HTMLButtonElement;
    await act(async () => {
      markAfter.click();
    });
    expect(host.textContent).toContain("已上 5/16 节");

    // Explicitly register delivered lesson -> completedLessons accurately becomes 6
    await act(async () => {
      btn("登记已授课")!.click();
    });
    expect(host.textContent).toContain("已上 6/16 节");

    // Undo delivered lesson -> back to 5
    await act(async () => {
      btn("已记本节课时")!.click();
    });
    expect(host.textContent).toContain("已上 5/16 节");

    await act(async () => {
      root.unmount();
    });
    host.remove();
    localStorage.removeItem(TUTORING_STORAGE);
  });
});
