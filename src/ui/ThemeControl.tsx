import { useEffect, useLayoutEffect, useState } from "react";
import { Moon, Sun, SunMoon } from "lucide-react";
import { useWorkbench } from "../store";
export type ThemePreference = "system" | "light" | "dark";

function resolveTheme(theme: ThemePreference): "light" | "dark" {
  if (theme === "dark" || theme === "light") return theme;
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function useTheme(theme: ThemePreference = "system") {
  useLayoutEffect(() => {
    const media =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const apply = () => {
      const resolved =
        theme === "system" ? (media?.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", resolved === "dark" ? "#121316" : "#f7f6f2");
    };
    apply();
    media?.addEventListener("change", apply);
    return () => media?.removeEventListener("change", apply);
  }, [theme]);
}

export function ThemeControl({ compact = false }: { compact?: boolean }) {
  const { data, save, readOnly } = useWorkbench();
  const pref: ThemePreference = data.settings.theme || "system";
  const [resolved, setResolved] = useState<"light" | "dark">(() =>
    resolveTheme(pref),
  );

  useEffect(() => {
    if (!compact) return;
    setResolved(resolveTheme(pref));
    if (pref !== "system" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setResolved(media.matches ? "dark" : "light");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [compact, pref]);

  if (compact) {
    const isDark = resolved === "dark";
    const nextTheme: ThemePreference = isDark ? "light" : "dark";
    return (
      <button
        type="button"
        className={`theme-toggle-btn ${isDark ? "is-dark" : "is-light"}`}
        disabled={readOnly}
        aria-label={isDark ? "切换为浅色模式" : "切换为深色模式"}
        title={isDark ? "当前深色模式，点击切换浅色" : "当前浅色模式，点击切换深色"}
        onClick={() =>
          save({
            ...data,
            settings: {
              ...data.settings,
              theme: nextTheme,
            },
          })
        }
      >
        {isDark ? (
          <Moon size={16} strokeWidth={2.1} aria-hidden="true" />
        ) : (
          <Sun size={17} strokeWidth={2.1} aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <label className="theme-control">
      <SunMoon size={18} />
      <span>显示模式</span>
      <select
        aria-label="显示模式"
        disabled={readOnly}
        value={pref}
        onChange={(e) =>
          save({
            ...data,
            settings: {
              ...data.settings,
              theme: e.target.value as ThemePreference,
            },
          })
        }
      >
        <option value="system">跟随系统</option>
        <option value="light">浅色模式</option>
        <option value="dark">深色模式</option>
      </select>
    </label>
  );
}
