// Basic guardrails complement, but cannot replace, the teacher's factual review.
export function validParentFeedback(text, name, record) {
  if (typeof text !== "string" || !text.trim() || !text.includes(`${name}家长`)) return false;
  if (/(?:今天你|你完成|你表现|你学习|同学你好)/.test(text)) return false;
  const input = JSON.stringify(record);
  const hasObservation = (value) => typeof value === "string" && value !== "未记录" && value !== "未核实" && value.trim() !== "";
  if (/书写|字迹|卷面|握笔/.test(text) && !hasObservation(record.handwriting) && !/书写|字迹|卷面|握笔/.test(input)) return false;
  if (/课堂纪律|遵守纪律|纪律表现/.test(text) && !hasObservation(record.discipline) && !/课堂纪律|遵守纪律|纪律表现/.test(input)) return false;
  if (/专注|注意力|走神|分心/.test(text) && !hasObservation(record.focus) && !/专注|注意力|走神|分心/.test(input)) return false;
  if (/学习态度|学习状态|学习积极/.test(text) && !(Array.isArray(record.attitudes) && record.attitudes.length) && !/学习态度|学习状态|学习积极/.test(input)) return false;
  for (const term of ["积极", "主动"]) if (text.includes(term) && !input.includes(term)) return false;
  const subjects = [
    { id: "chinese", name: "语文", icon: "📖" },
    { id: "math", name: "数学", icon: "🔢" },
    { id: "english", name: "英语", icon: "🔤" },
  ];
  for (const subject of subjects) {
    const check = record.subjectChecks?.[subject.id];
    const rate = record.accuracy?.[subject.id];
    const detail = record.details?.[subject.id];
    const structured = Boolean(check?.inspection || check?.correction || typeof rate === "number" || (Array.isArray(detail) && detail.length));
    const mentioned = typeof record.event === "string" && record.event.includes(subject.name);
    const line = text.split("\n").some((part) => part.trimStart().startsWith(`${subject.icon} ${subject.name}`) || part.trimStart().startsWith(`${subject.icon}${subject.name}`));
    if (structured && !line) return false;
    if (line && !structured && !mentioned) return false;
  }
  return true;
}
