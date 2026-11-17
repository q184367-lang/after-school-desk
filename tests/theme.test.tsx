// @vitest-environment happy-dom
import { it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { initial, type Data } from "../src/domain";
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { WorkbenchContext } from "../src/store";
import { ThemeControl, useTheme } from "../src/ui/ThemeControl";
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  delete document.documentElement.dataset.theme;
});
it("跟随系统监听变化，显式浅色覆盖系统深色，主题可保存", async () => {
  let listener: () => void = () => {};
  let dark = true;
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return dark;
    },
    addEventListener: (_e: string, fn: () => void) => (listener = fn),
    removeEventListener: () => {},
  }));
  const d = initial(),
    save = vi.fn((_data: Data) => true),
    host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  function Harness({
    theme = "system",
  }: {
    theme?: "system" | "light" | "dark";
  }) {
    useTheme(theme);
    return (
      <WorkbenchContext.Provider value={{ data: d, save } as any}>
        <ThemeControl />
      </WorkbenchContext.Provider>
    );
  }
  await act(async () => root.render(<Harness />));
  expect(document.documentElement.dataset.theme).toBe("dark");
  dark = false;
  await act(async () => listener());
  expect(document.documentElement.dataset.theme).toBe("light");
  await act(async () => root.render(<Harness theme="light" />));
  dark = true;
  await act(async () => listener());
  expect(document.documentElement.dataset.theme).toBe("light");
  const select = host.querySelector("select")!;
  await act(async () => {
    select.value = "dark";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(save.mock.calls[0][0].settings.theme).toBe("dark");
  await act(async () => root.unmount());
});
