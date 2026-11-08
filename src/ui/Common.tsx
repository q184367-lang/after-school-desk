import {
  CalendarDays,
  ChevronRight,
  Search,
  Check,
  Clock,
  FileText,
  Send,
} from "lucide-react";
import type { Feedback, Status } from "../domain";
import { useWorkbench } from "../store";
export const dateLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("zh-CN", {
    month: "long",
    day: "numeric",
  });
export const timeLabel = (value: string | null | undefined) =>
  value
    ? new Date(value).toLocaleString("zh-CN", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "尚未发送";
export function DatePicker() {
  const { date, setDate } = useWorkbench();
  return (
    <label className="date-picker">
      <CalendarDays size={17} />
      <span>{dateLabel(date)}</span>
      <input
        type="date"
        aria-label="反馈日期"
        value={date}
        onChange={(e) => e.target.value && setDate(e.target.value)}
      />
    </label>
  );
}
export function Badge({ status }: { status: Status }) {
  const Icon =
    status === "已发送"
      ? Check
      : status === "待审核"
        ? Clock
        : status === "待发送"
          ? Send
          : FileText;
  return (
    <span className={`badge badge-${status}`}>
      <Icon size={13} />
      {status === "待审核" ? "待处理" : status}
    </span>
  );
}
export function SearchBox({
  value,
  onChange,
  placeholder = "搜索学生",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="search-box">
      <Search size={18} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Empty({
  title = "这里暂时没有记录",
  text = "选择其他日期或筛选条件试试。",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <div className="empty">
      <FileText size={29} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
export function RecordRow({
  f,
  onClick,
  expanded,
}: {
  f: Feedback;
  onClick: () => void;
  expanded?: boolean;
}) {
  const { data } = useWorkbench();
  const s = data.students.find((x) => x.id === f.studentId);
  return (
    <button className="record-row" onClick={onClick} aria-expanded={expanded}>
      <span>
        <b>{s?.name || "归档学生"}</b>
        <small>反馈日期 {f.date}</small>
        <small>实际发送 {timeLabel(f.sentAt)}</small>
      </span>
      <Badge status={f.status} />
      <ChevronRight size={17} />
    </button>
  );
}
