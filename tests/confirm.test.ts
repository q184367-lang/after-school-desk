import { expect, it } from "vitest";
import { askConfirm, settleConfirm } from "../src/confirm";

it("后一次确认会让前一次得到取消", async () => {
  const first = askConfirm({
    message: "第一句",
    confirmLabel: "好",
    cancelLabel: "取消",
  });
  const second = askConfirm({
    message: "第二句",
    confirmLabel: "好",
    cancelLabel: "取消",
  });
  await expect(first).resolves.toBe(false);
  settleConfirm(true);
  await expect(second).resolves.toBe(true);
});
