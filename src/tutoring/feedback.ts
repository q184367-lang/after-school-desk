import type { Style } from "../domain";
import { callName, parentNote } from "../feedback";
import { formatParentText } from "../text-format";
import type { TutoringLesson, TutoringStudent } from "./domain";

const punctuate = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /[。！？!?]$/.test(trimmed) ? trimmed : `${trimmed}。`;
};

const focusLabels: Record<string, Record<Style, string>> = {
  审题易漏条件: {
    自然亲切: "审题时容易漏掉题目里的关键条件",
    温和鼓励: "审题时偶尔会漏看条件，可以先慢下来圈一圈",
    简洁专业: "审题存在漏看条件现象",
  },
  计算易错漏: {
    自然亲切: "计算过程中还有少量错漏",
    温和鼓励: "计算细节还需要再放稳一点",
    简洁专业: "计算仍有错漏",
  },
  概念易混淆: {
    自然亲切: "部分基础概念还容易混淆",
    温和鼓励: "有几个概念还容易弄混，多对比两次就能理顺",
    简洁专业: "部分概念存在混淆",
  },
  畏难需要引导: {
    自然亲切: "遇到难题时还需要先引导一下思路",
    温和鼓励: "碰到难题时先需要一点鼓励和引导，理顺开头后就能往下做",
    简洁专业: "难题起步阶段需引导",
  },
  步骤易跳步: {
    自然亲切: "解题步骤容易跳步",
    温和鼓励: "写步骤时容易跳步，把中间过程写完整会更稳",
    简洁专业: "解题过程存在跳步",
  },
  表达不够完整: {
    自然亲切: "口头或书面表达还可以再完整一些",
    温和鼓励: "思路有了，表达可以试着说得再完整一点",
    简洁专业: "答题表达不够完整",
  },
};

const masteryText: Record<string, Record<Style, string>> = {
  已掌握: {
    自然亲切: "本节内容已经掌握",
    温和鼓励: "本节内容已经扎实掌握",
    简洁专业: "已掌握",
  },
  "基本掌握，需巩固": {
    自然亲切: "基本掌握，需巩固",
    温和鼓励: "已经基本掌握，细节再巩固一下就更稳了",
    简洁专业: "基本掌握，需巩固",
  },
  仍需重点突破: {
    自然亲切: "这部分还需要重点突破",
    温和鼓励: "这部分目前还有些吃力，我们后面分小步重点突破",
    简洁专业: "仍需重点突破",
  },
};

/**
 * Generates parent-facing 1-on-1 tutoring feedback strictly from lesson facts.
 * Teacher-only fields (`teacherMemo`, `totalLessons`, `completedLessons`) are never read.
 */
export function createTutoringFeedback(
  student: Pick<TutoringStudent, "name">,
  lesson: Pick<
    TutoringLesson,
    "subject" | "topic" | "mastery" | "highlights" | "focusAreas" | "detail" | "homework"
  >,
  style: Style,
  emoji = false,
  length: "简短" | "详细" = "详细",
): string {
  const shortName = callName(student.name);
  const topic = lesson.topic.trim();
  const detail = parentNote(lesson.detail);
  const homework = lesson.homework.trim();
  const highlights = lesson.highlights.filter(Boolean);
  const focus = lesson.focusAreas
    .filter(Boolean)
    .map((tag) => focusLabels[tag]?.[style] || tag);

  const openingParts: string[] = [];
  if (topic) {
    if (style === "简洁专业") {
      const suffix = lesson.mastery ? `（${masteryText[lesson.mastery][style]}）` : "";
      openingParts.push(`今日${lesson.subject}课内容：${topic}${suffix}`);
    } else if (style === "温和鼓励") {
      openingParts.push(`今天${lesson.subject}课一起梳理了「${topic}」`);
    } else {
      openingParts.push(`今天${lesson.subject}课主要学习了「${topic}」`);
    }
  } else if (lesson.subject) {
    openingParts.push(
      style === "简洁专业"
        ? `今日完成了${lesson.subject}课学习`
        : `今天完成了${lesson.subject}课的学习`,
    );
  }

  if (highlights.length && style !== "简洁专业") {
    const joined = highlights.join("、");
    openingParts.push(
      style === "温和鼓励"
        ? `${shortName}课堂上${joined}，状态很稳`
        : `${shortName}课堂上${joined}`,
    );
  }

  const opening = openingParts.length
    ? punctuate(`${shortName}家长您好，${openingParts.join("，")}`)
    : `${shortName}家长您好！`;

  const bodyPieces: string[] = [];
  if (style === "简洁专业") {
    const notes: string[] = [];
    if (highlights.length) notes.push(`亮点：${highlights.join("、")}`);
    if (focus.length) notes.push(focus.join("，"));
    if (detail) notes.push(detail.replace(/。$/, ""));
    if (notes.length) {
      bodyPieces.push(punctuate(`课堂情况：${notes.join("；")}`));
    }
  } else {
    const masteryLine = lesson.mastery
      ? `掌握情况：${masteryText[lesson.mastery][style]}`
      : "";
    const detailItems: string[] = [];
    if (length === "详细" && focus.length) {
      detailItems.push(focus.join("，"));
    }
    if (detail) {
      detailItems.push(detail.replace(/。$/, ""));
    }
    const combined = [masteryLine, ...detailItems].filter(Boolean);
    if (combined.length) {
      bodyPieces.push(
        combined.length > 1
          ? punctuate(combined[0]) + punctuate(combined.slice(1).join("；"))
          : punctuate(combined[0]),
      );
    }
  }

  const homeworkBlock = homework
    ? punctuate(
        style === "简洁专业"
          ? `课后建议：${homework.replace(/。$/, "")}`
          : style === "温和鼓励"
            ? `课后小练习：不妨${homework.replace(/^不妨/, "").replace(/。$/, "")}`
            : `课后巩固：${homework.replace(/。$/, "")}`,
      )
    : "";

  const blocks = [opening, bodyPieces.join("\n"), homeworkBlock].filter(Boolean);
  return formatParentText(blocks.join("\n\n"), emoji);
}
