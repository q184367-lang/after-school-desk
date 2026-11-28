import { useState } from "react";
import { Copy, MessageCircle, Sparkles } from "lucide-react";
import type { Feedback, Student } from "../domain";
import { NARRATIVE_ANGLES } from "../voice-style";
import { RefineBar } from "./RefineBar";

export interface DesktopPreviewCardProps {
  f: Feedback;
  stale: boolean;
  locked: boolean;
  busy: boolean;
  readOnly: boolean;
  canMoveNext: boolean;
  nextPending?: Student;
  hasStyleProfile?: boolean;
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
  hasStyleProfile,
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
  const angleLabel = f.angleId
    ? NARRATIVE_ANGLES.find((a) => a.id === f.angleId)?.shortLabel
    : "";

  return (
    <aside className="desktop-draft-preview surface">
      <div className="preview-topbar">
        <div className="preview-heading">
          <h2>反馈预览</h2>
          {f.draftSource && (
            <span className="draft-source-pill">
              {f.draftSource === "ai" ? "AI 生成" : "本地模板"}
            </span>
          )}
        </div>
        {f.text && !locked && (
          <label className="inline-edit-toggle">
            <input
              type="checkbox"
              disabled={busy || readOnly}
              checked={inlineEditing}
              onChange={(e) => setInlineEditing(e.target.checked)}
            />
            <span>就地微调</span>
          </label>
        )}
      </div>

      {(angleLabel || hasStyleProfile) && (
        <div className="v2-meta-badges">
          {angleLabel && (
            <span className="v2-mini-pill">视角 · {angleLabel}</span>
          )}
          {hasStyleProfile && (
            <span className="v2-mini-pill">已套用我的文风</span>
          )}
        </div>
      )}

      {stale && (
        <p className="preview-stale-note" role="status">
          记录已更新，当前文案需重新生成或微调后再复制发送。
        </p>
      )}

      <div className="wechat-preview-frame">
        <div className="wechat-frame-header">
          <MessageCircle size={13} />
          <span>微信消息预览</span>
          {f.copiedAt && !locked && (
            <span className="wechat-copied-tag">已复制 · 待确认发送</span>
          )}
        </div>
        <div className="wechat-bubble">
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
              {f.text || "填写左侧记录后点击 AI 生成反馈，这里会以微信气泡样式实时预览。"}
            </p>
          )}
        </div>
      </div>

      {f.text && (
        <div className="desktop-preview-actions">
          {!locked && (
            <>
              <div className="desktop-preview-tools">
                <span className="muted">✨ 一句话精修</span>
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
              className="wechat-share-btn wide"
              disabled={!f.text.trim() || stale || busy}
              onClick={onShareWeChat}
            >
              <MessageCircle size={16} />
              转发到微信
            </button>
            <button
              className="secondary wide"
              disabled={!f.text.trim() || stale || busy}
              onClick={onCopy}
            >
              <Copy size={16} />
              {f.copiedAt ? "再次复制" : "复制反馈"}
            </button>
          </div>

          {!locked ? (
            <button
              className="primary wide cockpit-mark-btn"
              disabled={!f.text.trim() || stale || busy || readOnly}
              onClick={onMarkAndNext}
            >
              标记已发送并下一位
            </button>
          ) : (
            <button
              className="primary wide cockpit-mark-btn"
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
