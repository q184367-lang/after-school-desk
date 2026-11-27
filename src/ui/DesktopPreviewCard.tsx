import { useState } from "react";
import { Copy, MessageCircle, Pencil, Sparkles } from "lucide-react";
import type { Feedback, Student } from "../domain";
import { RefineBar } from "./RefineBar";

export interface DesktopPreviewCardProps {
  f: Feedback;
  stale: boolean;
  locked: boolean;
  busy: boolean;
  readOnly: boolean;
  canMoveNext: boolean;
  nextPending?: Student;
  onEditText: (text: string) => void;
  onPolish: () => void;
  onRefine: (instruction: string) => void;
  onCopy: () => void;
  onShareWeChat: () => void;
  onMarkAndNext: () => void;
  onMoveNext: () => void;
  onOpenReviewStage: () => void;
}

export function DesktopPreviewCard({
  f,
  stale,
  locked,
  busy,
  readOnly,
  canMoveNext,
  nextPending,
  onEditText,
  onPolish,
  onRefine,
  onCopy,
  onShareWeChat,
  onMarkAndNext,
  onMoveNext,
  onOpenReviewStage,
}: DesktopPreviewCardProps) {
  const [inlineEditing, setInlineEditing] = useState(false);

  return (
    <aside className="desktop-draft-preview surface">
      <div className="preview-heading">
        <h2>反馈预览</h2>
        {f.draftSource && (
          <span className="draft-source-pill">
            {f.draftSource === "ai" ? "AI 生成" : "本地模板"}
          </span>
        )}
      </div>
      <p className="muted">
        {stale
          ? "记录已更新，当前文案需重新生成或修改。"
          : f.copiedAt && !locked
            ? "已复制 · 尚未确认发送"
            : "生成后核对，实际发送后手动标记。"}
      </p>

      {inlineEditing && f.text && !locked ? (
        <textarea
          className="desktop-preview-textarea"
          aria-label="桌面预览微调"
          disabled={busy || readOnly}
          value={f.text}
          onChange={(e) => onEditText(e.target.value)}
        />
      ) : (
        <p className={`desktop-preview-text ${!f.text ? "is-empty" : ""}`}>
          {f.text || "填写左侧记录后点击 AI 生成反馈。"}
        </p>
      )}

      {f.text && (
        <div className="desktop-preview-actions">
          {!locked && (
            <>
              <div className="desktop-preview-tools">
                <button
                  type="button"
                  className="text-button"
                  disabled={busy || readOnly}
                  onClick={() => setInlineEditing((v) => !v)}
                >
                  <Pencil size={14} />
                  {inlineEditing ? "完成微调" : "就地微调"}
                </button>
                <button
                  type="button"
                  className="text-button ai-polish-action"
                  disabled={busy || readOnly || !f.text.trim()}
                  onClick={onPolish}
                >
                  <Sparkles size={14} />
                  {busy ? "处理中…" : "AI 润色"}
                </button>
              </div>
              <RefineBar
                disabled={readOnly || !f.text.trim()}
                busy={busy}
                onRefine={onRefine}
              />
            </>
          )}

          <div className="desktop-preview-copy-row">
            <button
              className="secondary wide"
              disabled={!f.text.trim() || stale || busy}
              onClick={onCopy}
            >
              <Copy size={16} />
              {f.copiedAt ? "再次复制" : "复制反馈"}
            </button>
            <button
              className="wechat-share-btn wide"
              disabled={!f.text.trim() || stale || busy}
              onClick={onShareWeChat}
            >
              <MessageCircle size={16} />
              转发到微信
            </button>
          </div>

          {!locked ? (
            <button
              className="primary wide"
              disabled={!f.text.trim() || stale || busy || readOnly}
              onClick={onMarkAndNext}
            >
              标记已发送并下一位
            </button>
          ) : (
            <button
              className="primary wide"
              disabled={!canMoveNext}
              onClick={onMoveNext}
            >
              处理下一位学生
            </button>
          )}

          <button
            className="text-button preview-edit-link"
            onClick={onOpenReviewStage}
          >
            编辑与复制反馈
          </button>

          {!locked && (
            <p className="preview-next-hint">
              {nextPending
                ? `复制不代表已发送 · 下一位：${nextPending.name}`
                : "复制不代表已发送 · 标记后返回今日工作台"}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
