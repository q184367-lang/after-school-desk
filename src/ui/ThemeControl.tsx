import { useLayoutEffect } from "react";
import { SunMoon } from "lucide-react";
import { useWorkbench } from "../store";
export type ThemePreference = "system" | "light" | "dark";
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
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved === "dark" ? "#121316" : "#f6f6f8");
    };
    apply();
    media?.addEventListener("change", apply);
    return () => media?.removeEventListener("change", apply);
  }, [theme]);
}
export function ThemeControl({ compact = false }: { compact?: boolean }) {
  const { data, save, readOnly } = useWorkbench();
  return (
    <label
      className={compact ? "theme-control compact-theme" : "theme-control"}
    >
      <SunMoon size={18} />
      <span>{compact ? "外观" : "显示模式"}</span>
      <select
        aria-label={compact ? "切换外观" : "显示模式"}
        disabled={readOnly}
        value={data.settings.theme || "system"}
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
