import { createContext, useContext } from "react";
import type { Data, Feedback } from "./domain";
export type Page =
  | "today"
  | "pending"
  | "history"
  | "more"
  | "students"
  | "settings"
  | "editor"
  | "growth"
  | "weekly";
export type Stage = "record" | "review" | "send";
export interface Workbench {
  data: Data;
  date: string;
  setDate: (date: string) => void;
  page: Page;
  navigate: (p: Page) => void;
  open: (id: string, date?: string, stage?: Stage) => void;
  save: (data: Data) => boolean;
  put: (feedback: Feedback) => boolean;
  rememberSent: (feedback: Feedback) => void;
  markCopied: (id: string, date: string, text: string) => boolean;
  notify: (text: string) => void;
  error: string;
  exportData: () => void;
  readOnly: boolean;
  aiOnline?: boolean | null;
  aiConnectionState?: import("./ai-providers").AiConnectionState;
  aiProviderLabel?: string;
  aiAccessToken?: string;
  openAiConfig?: () => void;
}
export const WorkbenchContext = createContext<Workbench | null>(null);
export function useWorkbench() {
  const context = useContext(WorkbenchContext);
  if (!context) throw Error("Workbench unavailable");
  return context;
}
