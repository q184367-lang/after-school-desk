import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { saveScore, validDate } from "../src/growth.ts";
function accounts() {
  try {
    const list = JSON.parse(process.env.TEACHER_ACCOUNTS_JSON || "[]");
    return Array.isArray(list)
      ? list.filter(
          (a) =>
            typeof a.id === "string" &&
            typeof a.token === "string" &&
            a.token.length >= 16,
        )
      : [];
  } catch {
    return [];
  }
}
export function teacherAuth(req, res, next) {
  res.set("Cache-Control", "no-store");
  const configured = accounts();
  if (!configured.length)
    return res
      .status(503)
      .json({ error: "教师身份服务未配置；当前仅可本机保存" });
  const token = req.get("Authorization")?.replace(/^Bearer /, "") || "";
  const user = configured.find((a) => {
    const x = Buffer.from(a.token),
      y = Buffer.from(token);
    return x.length === y.length && timingSafeEqual(x, y);
  });
  if (!user) return res.status(401).json({ error: "教师访问口令无效" });
  if (!["teacher", "admin"].includes(user.role))
    return res.status(403).json({ error: "仅授权教师或管理员可访问内部评分" });
  req.teacher = { id: user.id, role: user.role };
  next();
}
export function installInternal(app, options = {}) {
  let db;
  const connection = () => {
    if (!db) {
      const path =
        options.dbPath ||
        process.env.SCORES_DB_PATH ||
        resolve("data/scores.sqlite");
      if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
      db = new DatabaseSync(path);
      db.exec(
        "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS daily_scores (teacher_id TEXT NOT NULL, student_id TEXT NOT NULL, date TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY(teacher_id,student_id,date));",
      );
    }
    return db;
  };
  app.get("/api/internal/session", teacherAuth, (req, res) =>
    res.json({ teacher: req.teacher }),
  );
  app.get("/api/internal/scores", teacherAuth, (req, res) => {
    try {
      const rows = connection()
        .prepare(
          "SELECT json FROM daily_scores WHERE teacher_id=? ORDER BY date DESC",
        )
        .all(req.teacher.id);
      return res.json({ scores: rows.map((row) => JSON.parse(row.json)) });
    } catch {
      return res.status(500).json({ error: "内部评分读取失败" });
    }
  });
  app.put("/api/internal/scores", teacherAuth, (req, res) => {
    try {
      const body = req.body;
      if (body?.evaluatorId && body.evaluatorId !== req.teacher.id)
        return res.status(403).json({ error: "不可为其他教师写入评分" });
      const input = {
        studentId: body?.studentId,
        date: body?.date,
        homeworkScore: body?.homeworkScore,
        focusScore: body?.focusScore,
        reviewScore: body?.reviewScore,
        notes: body?.notes,
        evaluatorId: req.teacher.id,
        context: body?.context,
      };
      const db = connection();
      db.exec("BEGIN IMMEDIATE");
      try {
        const old = db
          .prepare(
            "SELECT json FROM daily_scores WHERE teacher_id=? AND student_id=? AND date=?",
          )
          .get(req.teacher.id, input.studentId || "", input.date || "");
        const saved = saveScore(old ? JSON.parse(old.json) : undefined, input);
        db.prepare(
          "INSERT INTO daily_scores(teacher_id,student_id,date,json) VALUES(?,?,?,?) ON CONFLICT(teacher_id,student_id,date) DO UPDATE SET json=excluded.json",
        ).run(
          req.teacher.id,
          saved.studentId,
          saved.date,
          JSON.stringify(saved),
        );
        db.exec("COMMIT");
        return res.json({ score: saved });
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } catch (e) {
      return res
        .status(400)
        .json({ error: e instanceof Error ? e.message : "评分保存失败" });
    }
  });
  app.delete(
    "/api/internal/scores/:studentId/:date",
    teacherAuth,
    (req, res) => {
      if (!validDate(req.params.date))
        return res.status(400).json({ error: "日期不正确" });
      try {
        connection()
          .prepare(
            "DELETE FROM daily_scores WHERE teacher_id=? AND student_id=? AND date=?",
          )
          .run(req.teacher.id, req.params.studentId, req.params.date);
        return res.json({ deleted: true });
      } catch {
        return res.status(500).json({ error: "删除失败" });
      }
    },
  );
  app.locals.closeScores = () => db?.close();
}
