import { useEffect, useSyncExternalStore } from "react";
import { currentConfirm, settleConfirm, subscribeConfirm } from "../confirm";

export function ConfirmHost() {
  const request = useSyncExternalStore(subscribeConfirm, currentConfirm);
  useEffect(() => {
    if (!request) return;
    const root = document.getElementById("confirm-dialog");
    const previous = document.activeElement as HTMLElement | null;
    root?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        settleConfirm(false);
        return;
      }
      if (event.key !== "Tab" || !root) return;
      const items = [...root.querySelectorAll<HTMLButtonElement>("button")];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [request]);
  if (!request) return null;
  return (
    <div className="confirm-backdrop">
      <div
        id="confirm-dialog"
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-message"
        tabIndex={-1}
      >
        <p id="confirm-message">{request.message}</p>
        <div className="confirm-actions">
          <button className="secondary" type="button" onClick={() => settleConfirm(false)}>
            {request.cancelLabel}
          </button>
          <button className="primary" type="button" onClick={() => settleConfirm(true)}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
