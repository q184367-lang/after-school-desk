import { it, expect } from "vitest";
// @ts-expect-error JavaScript service boundary
import { createApp } from "../server/index.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const headers = (token: string) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
});
it("后端执行身份/角色校验，教师隔离且重启后评分不丢", async () => {
  const dir = mkdtempSync(join(tmpdir(), "score-test-")),
    path = join(dir, "scores.sqlite");
  process.env.TEACHER_ACCOUNTS_JSON = JSON.stringify([
    { id: "t1", token: "teacher-one-secret", role: "teacher" },
    { id: "t2", token: "teacher-two-secret", role: "teacher" },
    { id: "parent", token: "parent-test-secret", role: "parent" },
  ]);
  async function run(fn: (url: string) => Promise<void>) {
    const app = createApp({ dbPath: path }),
      server = app.listen(0, "127.0.0.1");
    await new Promise<void>((r) => server.once("listening", r));
    try {
      await fn(`http://127.0.0.1:${server.address().port}`);
    } finally {
      server.close();
      app.locals.closeScores();
    }
  }
  try {
    await run(async (url) => {
      expect((await fetch(url + "/api/internal/scores")).status).toBe(401);
      expect(
        (
          await fetch(url + "/api/internal/scores", {
            headers: headers("parent-test-secret"),
          })
        ).status,
      ).toBe(403);
      const score = {
        studentId: "same-name-id",
        date: "2026-11-06",
        homeworkScore: 4,
        focusScore: 2,
        reviewScore: 2,
        notes: { homework: "", focus: "", review: "" },
        context: "normal",
        evaluatorId: "t1",
      };
      const save = () =>
        fetch(url + "/api/internal/scores", {
          method: "PUT",
          headers: headers("teacher-one-secret"),
          body: JSON.stringify(score),
        });
      expect((await save()).status).toBe(200);
      await save();
      const rows = await (
        await fetch(url + "/api/internal/scores", {
          headers: headers("teacher-one-secret"),
        })
      ).json();
      expect(rows.scores).toHaveLength(1);
      expect(rows.scores[0].actualScore).toBe(8);
      expect(rows.scores[0].audit).toHaveLength(1);
      expect(
        (
          await (
            await fetch(url + "/api/internal/scores", {
              headers: headers("teacher-two-secret"),
            })
          ).json()
        ).scores,
      ).toHaveLength(0);
      expect(
        (
          await fetch(url + "/api/internal/scores", {
            method: "PUT",
            headers: headers("teacher-two-secret"),
            body: JSON.stringify(score),
          })
        ).status,
      ).toBe(403);
    });
    await run(async (url) => {
      expect(
        (
          await (
            await fetch(url + "/api/internal/scores", {
              headers: headers("teacher-one-secret"),
            })
          ).json()
        ).scores[0].actualScore,
      ).toBe(8);
    });
  } finally {
    delete process.env.TEACHER_ACCOUNTS_JSON;
    rmSync(dir, { recursive: true, force: true });
  }
});
