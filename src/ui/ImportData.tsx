import { useState } from "react";
import {
  downloadBackup,
  mergeImport,
  parseImport,
  type ImportBundle,
} from "../import-data";
import { useWorkbench } from "../store";
import { today } from "../domain";

export function ImportData() {
  const { data, save, notify, readOnly } = useWorkbench();
  const [bundle, setBundle] = useState<ImportBundle | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [backedUp, setBackedUp] = useState("");
  let preview: ReturnType<typeof mergeImport> | null = null;
  if (bundle && bundle.students.every((s) => choices[s.id])) {
    try {
      preview = mergeImport(data, bundle, choices);
    } catch {
      /* Display validation on submit. */
    }
  }
  return (
    <section className="surface import-panel">
      <h3>导入小辅 / 工作台备份</h3>
      <p>先在原站导出 JSON，再选择文件。请逐个核对学生，同日已有记录会跳过。</p>
      <label className="form-label">
        选择备份文件
        <input
          aria-label="选择备份文件"
          type="file"
          accept=".json,application/json"
          disabled={readOnly}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setBundle(null);
            setChoices({});
            setError("");
            setBackedUp("");
            if (!file) return;
            try {
              if (file.size > 5 * 1024 * 1024)
                throw Error("备份文件超过 5MB，请联系维护人员协助迁移");
              setBundle(parseImport(JSON.parse(await file.text())));
            } catch (err) {
              setError(err instanceof Error ? err.message : "文件无法读取");
            }
            e.target.value = "";
          }}
        />
      </label>
      {bundle && (
        <div>
          <p>
            {bundle.students.length} 位学生 ·{" "}
            {Object.keys(bundle.data.feedbacks).length} 条每日反馈
          </p>
          {bundle.notes.map((note) => (
            <p key={note} className="setting-help">
              {note}
            </p>
          ))}
          {bundle.students.map((student) => (
            <label className="form-label" key={student.id}>
              {student.name} · {student.grade}
              <select
                aria-label={`匹配 ${student.name} ${student.grade}`}
                value={choices[student.id] || ""}
                onChange={(e) =>
                  setChoices({ ...choices, [student.id]: e.target.value })
                }
              >
                <option value="">请选择对应学生</option>
                <option value="new">作为新学生导入（重复导入会复用）</option>
                {data.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.grade} · {s.id.slice(-6)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {preview && (
            <p role="status">
              将导入 {preview.added} 条记录，跳过 {preview.skipped}{" "}
              条已有或同日重复记录。
              {preview.conflicts.length > 0 &&
                `冲突：${preview.conflicts.slice(0, 5).join("、")}`}
            </p>
          )}
          <button
            className="secondary wide"
            onClick={() => {
              try {
                downloadBackup(data, `晚托导入前备份-${today()}.json`);
                setBackedUp(JSON.stringify(data));
              } catch {
                setError("备份下载失败，请重试");
              }
            }}
          >
            先下载当前工作台备份
          </button>
          <p className="setting-help">
            请确认备份文件已下载。原站数据不会删除；不自动开启手机电脑同步。
          </p>
          <button
            className="primary wide"
            disabled={!preview || readOnly || backedUp !== JSON.stringify(data)}
            onClick={() => {
              try {
                const result = mergeImport(data, bundle, choices);
                if (save(result.data)) {
                  setBundle(null);
                  notify(
                    `已导入 ${result.added} 条记录，跳过 ${result.skipped} 条冲突记录`,
                  );
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : "导入失败");
              }
            }}
          >
            确认匹配并导入
          </button>
          <button className="secondary wide" onClick={() => setBundle(null)}>
            取消导入
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
