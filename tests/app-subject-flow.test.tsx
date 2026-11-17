// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { initial, STORAGE } from "../src/domain";
import App from "../src/App";
vi.mock("../src/ai-client", () => ({
  CLIENT_AI_TIMEOUT_MS: 35000,
  AI_CONFIG_PROBLEM: "AI配置有问题",
  requestDailyAI: async (input: any) => ({
    text: `${input.name}语文作业已完成。`,
    model: "qwen-flash",
  }),
}));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
it("连续处理五名虚拟学生：各科保存、复制不发送、手动标记并下一位直到首页", async () => {
  const d = initial();
  d.students = Array.from({ length: 5 }, (_, i) => ({
    id: "flow-" + i,
    name: "虚拟学生" + (i + 1),
    grade: "三年级",
    active: true,
    createdAt: "2026-11-17",
  }));
  localStorage.setItem(STORAGE, JSON.stringify(d));
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn(async () => {}) },
    configurable: true,
  });
  const width = window.innerWidth;
  Object.defineProperty(window, "innerWidth", {
    value: 390,
    configurable: true,
  });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const button = (text: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text,
    )!;
  try {
    await act(async () => root.render(<App />));
    await act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent?.includes("虚拟学生1"))!
        .click(),
    );
    for (let i = 0; i < 5; i++) {
      const select = host.querySelector(
        '[aria-label="语文作业情况"]',
      ) as HTMLSelectElement;
      expect(select).not.toBeNull();
      await act(async () => {
        select.value = "已完成";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await act(async () => button("AI 生成反馈").click());
      expect(host.querySelector('[aria-label="反馈文案"]')).not.toBeNull();
      await act(async () => button("复制反馈").click());
      const before = JSON.parse(localStorage.getItem(STORAGE)!).feedbacks;
      expect(
        Object.values(before).filter((f: any) => f.status === "已发送"),
      ).toHaveLength(i);
      await act(async () => button("标记已发送并下一位").click());
    }
    const feedbacks = Object.values(
      JSON.parse(localStorage.getItem(STORAGE)!).feedbacks,
    ) as any[];
    expect(feedbacks).toHaveLength(5);
    expect(
      feedbacks.every(
        (f) =>
          f.status === "已发送" &&
          f.sentAt &&
          f.record.subjectChecks.chinese.homeworkStatus === "已完成",
      ),
    ).toBe(true);
    expect(host.querySelector(".subject-record-card")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    Object.defineProperty(window, "innerWidth", {
      value: width,
      configurable: true,
    });
  }
});
