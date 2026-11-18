import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8")
  .replace('@import "tailwindcss";', "");

it.each([390, 1280])("深色模式的表单、编辑和设置控件使用深色表面 (%i px)", width => {
  const window = new Window({width});
  const doc = window.document;
  doc.documentElement.dataset.theme = "dark";
  const style = doc.createElement("style");
  style.textContent = css;
  doc.head.appendChild(style);
  doc.body.innerHTML = '<textarea class="feedback-text"></textarea><div class="history-filters"><select></select></div><label class="form-label"><input></label><div class="growth-roster"><button>学生</button></div><div class="bottom-nav"></div><label class="settings-list"><input type="checkbox" class="switch" checked></label>';
  for (const element of doc.querySelectorAll(".feedback-text,select,.form-label input,.growth-roster button")) {
    expect(window.getComputedStyle(element).background).toBe("#1d1f24");
  }
  expect(window.getComputedStyle(doc.querySelector(".switch")!).background).toBe("#1766bc");
  if (width === 390) expect(window.getComputedStyle(doc.querySelector(".bottom-nav")!).background).toBe("#121316");
  window.close();
});
