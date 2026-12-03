import type { Style } from "../domain";
import { callName, parentNote } from "../feedback";
import { formatParentText } from "../text-format";
import type {
  TutoringLesson,
  TutoringStudent,
  TutoringSubjectEntry,
} from "./domain";

const punctuate = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /[。！？!?]$/.test(trimmed) ? trimmed : `${trimmed}。`;
};

const highlightDetail: Record<string, string> = {
  专注度高: "听讲比较专注",
  思路清晰: "跟着思考时思路清晰",
  能独立找答题线索: "能够独立找到答题线索",
  愿意主动提问: "遇到拿不准的地方能主动提问",
  订正认真: "发现问题后订正认真",
  举一反三快: "讲解后能够较快举一反三",
};

const focusDetail: Record<string, { explain: string; plan: string }> = {
  语言表达与答案组织待加强: {
    explain: "语言表达和答案组织能力还需要进一步加强",
    plan: "后续课上我会继续引导把找到的线索整理成完整、准确的句子",
  },
  审题易漏条件: {
    explain: "审题时还容易漏掉题目里的关键条件",
    plan: "后续会重点带着养成圈画题目条件的习惯",
  },
  计算易错漏: {
    explain: "计算细节上还容易出现小错漏",
    plan: "后续会继续带着放稳计算节奏、规范验算步骤",
  },
  概念易混淆: {
    explain: "部分基础概念还容易混淆",
    plan: "后面会安排对比梳理和滚动复习，帮助把概念记牢",
  },
  步骤易跳步: {
    explain: "解题时容易跳步，中间过程写得还不够完整",
    plan: "后续会继续要求把关键中间步骤写清楚，减少无谓失分",
  },
  畏难需要引导: {
    explain: "遇到稍难的题目时起步还需要先引导一下",
    plan: "后续会带着把难题拆成小步骤，帮孩子建立独立动笔的信心",
  },
};

function hasEntryContent(entry: TutoringSubjectEntry) {
  return Boolean(
    entry.topic.trim() ||
      entry.mastery ||
      entry.highlights.length ||
      entry.focusAreas.length ||
      entry.detail.trim() ||
      entry.advice.trim(),
  );
}

function buildSubjectSection(
  shortName: string,
  entry: TutoringSubjectEntry,
  style: Style,
  length: "简短" | "详细",
): string {
  const topic = entry.topic.trim();
  const detail = parentNote(entry.detail);
  const advice = entry.advice.trim();
  const heading = style === "简洁专业" ? `${entry.subject}：` : `${entry.subject}方面：`;

  if (style === "简洁专业") {
    const parts: string[] = [];
    if (topic) parts.push(`本节内容为${topic}`);
    if (entry.mastery) parts.push(`掌握情况：${entry.mastery}`);
    if (entry.highlights.length) parts.push(`亮点：${entry.highlights.join("、")}`);
    if (entry.focusAreas.length) parts.push(`需加强：${entry.focusAreas.join("、")}`);
    if (detail) parts.push(detail.replace(/。$/, ""));
    if (advice) parts.push(`建议：${advice.replace(/。$/, "")}`);
    return `${heading}${punctuate(parts.join("；"))}`;
  }

  const paragraphs: string[] = [];

  // 有待办先写待办，有具体事件就写事件，只有作业/课题状态就简报
  if (entry.focusAreas.length) {
    const explains = entry.focusAreas
      .map((f) => focusDetail[f]?.explain || f)
      .join("；");
    const primaryPlan = focusDetail[entry.focusAreas[0]]?.plan;
    const focusSentences: string[] = [];
    if (topic) focusSentences.push(`本节进行了${topic}`);
    focusSentences.push(
      style === "温和鼓励"
        ? `当前重点还需要加强${explains}`
        : `目前待加强的是${explains}`,
    );
    if (detail) focusSentences.push(detail.replace(/。$/, ""));
    if (length === "详细" && primaryPlan) focusSentences.push(primaryPlan);
    paragraphs.push(focusSentences.map(punctuate).join(""));

    if (entry.highlights.length) {
      const hText = entry.highlights
        .map((h) => (length === "详细" ? highlightDetail[h] || h : h))
        .join("，");
      paragraphs.push(
        punctuate(
          style === "温和鼓励"
            ? `课上做到较好的地方是${hText}`
            : `另外，课上${hText}`,
        ),
      );
    }
  } else {
    const firstPara: string[] = [];
    if (detail) {
      if (topic) firstPara.push(`本节进行了${topic}`);
      firstPara.push(detail.replace(/。$/, ""));
      if (entry.highlights.length) {
        const hText = entry.highlights
          .map((h) => (length === "详细" ? highlightDetail[h] || h : h))
          .join("，");
        firstPara.push(`课上${hText}`);
      }
    } else if (topic) {
      if (entry.highlights.length) {
        const hText = entry.highlights
          .map((h) => (length === "详细" ? highlightDetail[h] || h : h))
          .join("，");
        firstPara.push(`今天${shortName}在「${topic}」上${hText}`);
      } else if (entry.mastery) {
        firstPara.push(`今天进行了${topic}，目前${entry.mastery}`);
      } else {
        firstPara.push(`今天进行了${topic}`);
      }
    } else if (entry.highlights.length) {
      const hText = entry.highlights
        .map((h) => (length === "详细" ? highlightDetail[h] || h : h))
        .join("，");
      firstPara.push(`今天${shortName}课堂上${hText}`);
    } else if (entry.mastery) {
      firstPara.push(`目前${entry.mastery}`);
    }

    if (firstPara.length) {
      paragraphs.push(firstPara.map(punctuate).join(""));
    }
  }

  if (advice) {
    paragraphs.push(punctuate(advice));
  }

  return `${heading}\n${paragraphs.join(length === "详细" && paragraphs.length > 1 ? "\n\n" : "\n")}`;
}

const SECTION_ICON_MAP: Record<string, string> = {
  语文: "📖",
  数学: "📐",
  英语: "🔤",
  物理: "🔬",
  化学: "🧪",
  科学: "🌿",
};

function stripTutoringSectionIcons(text: string): string {
  return text
    .replace(
      /^(?:[📖📐🔤🔬🧪🌿📌]\uFE0F?\s*)(语文|数学|英语|物理|化学|科学)(方面：|：)/gmu,
      "$1$2",
    )
    .replace(/^💡\uFE0F?\s*(另外提醒一下：|状态提醒：)/gmu, "$1")
    .replace(/^📚\uFE0F?\s*(本节目标：)/gmu, "$1")
    .replace(/^🎒\uFE0F?\s*(课前准备：)/gmu, "$1");
}

function applyTutoringSectionIcons(text: string): string {
  const clean = stripTutoringSectionIcons(text);
  return clean
    .replace(
      /^(语文|数学|英语|物理|化学|科学)(方面：|：)/gm,
      (_, subj: string, suffix: string) =>
        `${SECTION_ICON_MAP[subj] || "📌"} ${subj}${suffix}`,
    )
    .replace(/^(另外提醒一下：|状态提醒：)/gm, "💡 $1")
    .replace(/^(本节目标：)/gm, "📚 $1")
    .replace(/^(课前准备：)/gm, "🎒 $1");
}

/**
 * Pure formatting toggle for tutoring section icons (D-01).
 * Never rewrites or discards teacher-edited prose in either pre-lesson or after-lesson drafts.
 */
export function formatTutoringSectionIcons(text: string, enabled: boolean): string {
  if (!text.trim()) return text;
  return enabled ? applyTutoringSectionIcons(text) : stripTutoringSectionIcons(text);
}

/**
 * Generates warm, structured 1-on-1 tutoring parent feedback strictly from recorded lesson facts.
 * Teacher-only fields (`teacherMemo`, `totalLessons`, `completedLessons`) are never read.
 */
export function createTutoringFeedback(
  student: Pick<TutoringStudent, "name">,
  lesson: Pick<
    TutoringLesson,
    "sessionNumber" | "subjectEntries" | "careNote" | "quickNote"
  >,
  style: Style,
  emoji = false,
  length: "简短" | "详细" = "详细",
  sectionIcons = false,
  angleId?: string,
): string {
  const shortName = callName(student.name);
  const activeEntries = lesson.subjectEntries.filter(hasEntryContent);
  const quick = parentNote(lesson.quickNote || "");
  const blocks: string[] = [];

  if (lesson.sessionNumber > 0) {
    blocks.push(`${shortName}第${lesson.sessionNumber}次辅导反馈`);
  }

  // Opening overview (safely rotates phrasing by narrative angle without inventing facts)
  const topicList = activeEntries
    .map((e) => (e.topic.trim() ? `${e.subject}${e.topic.trim()}` : `${e.subject}辅导`))
    .filter(Boolean);

  if (topicList.length) {
    const joinedTopics =
      topicList.length === 2
        ? `${topicList[0]}和${topicList[1]}`
        : topicList.join("、");
    const naturalOpenings: Record<string, string> = {
      discovery: `家长您好！今天带${shortName}重点推进了${joinedTopics}，跟您同步一下课上观察到的细节。`,
      highlight: `家长您好！今天和${shortName}一起完成了${joinedTopics}，有几个不错的课堂表现跟您分享。`,
      story: `家长您好！这节课带着${shortName}顺着${joinedTopics}一步步练了下来，整理了本节情况给您参考。`,
      problem_solving: `家长您好！今天围绕${joinedTopics}帮${shortName}把易卡壳的地方逐项理了一遍。`,
      focus_summary: `家长您好！本节主要完成了${joinedTopics}，分科重点如下：`,
      parent_action: `家长您好！今天主要带${shortName}进行了${joinedTopics}，课后巩固重点也一并整理好了。`,
    };
    blocks.push(
      style === "简洁专业"
        ? `家长您好，今日主要进行了${joinedTopics}。`
        : (angleId && naturalOpenings[angleId]) ||
            `家长您好！今天主要带${shortName}进行了${joinedTopics}。`,
    );
  } else if (quick) {
    blocks.push(
      style === "简洁专业"
        ? `家长您好，${punctuate(quick)}`
        : `家长您好！${punctuate(quick)}`,
    );
  } else {
    blocks.push(`家长您好！今天完成了${shortName}的辅导课程。`);
  }

  if (topicList.length && quick) {
    blocks.push(punctuate(quick));
  }

  // Subject sections
  for (const entry of activeEntries) {
    blocks.push(buildSubjectSection(shortName, entry, style, length));
  }

  // Care reminder (only when filled)
  const care = parentNote(lesson.careNote);
  if (care) {
    blocks.push(
      style === "简洁专业"
        ? `状态提醒：${punctuate(care)}`
        : `另外提醒一下：\n${punctuate(care)}`,
    );
  }

  // 仅在存在明确待跟进项且详细模式时补一句具体动作收尾，绝不输出空泛推断套话
  if (length === "详细" && style !== "简洁专业" && activeEntries.length > 0) {
    const firstFocus = activeEntries.find((e) => e.focusAreas.length > 0);
    if (firstFocus) {
      blocks.push(
        `接下来课上会继续围绕「${firstFocus.focusAreas[0].replace(/待加强$/, "")}」做针对练习，在家练习遇到拿不准的地方随时微信沟通。`,
      );
    }
  }

  const formatted = formatParentText(blocks.join("\n\n"), emoji);
  return sectionIcons ? applyTutoringSectionIcons(formatted) : formatted;
}

/**
 * Generates a concise pre-lesson notice ("课前通知") so parents feel prepared before class.
 * Never includes teacher-only memo or remaining lesson count.
 */
export function createPreLessonNotice(
  student: Pick<TutoringStudent, "name">,
  lesson: Pick<
    TutoringLesson,
    "sessionNumber" | "date" | "duration" | "subjectEntries"
  >,
  sectionIcons = false,
): string {
  const shortName = callName(student.name);
  const subjectsText = lesson.subjectEntries
    .map((e) => (e.topic.trim() ? `${e.subject}（${e.topic.trim()}）` : e.subject))
    .join("、");
  const lines = [
    `${shortName}第${lesson.sessionNumber}次辅导课前提醒`,
    `家长您好！提醒一下今天（${lesson.date}，约 ${lesson.duration || "2 小时"}）的辅导安排：`,
    `${sectionIcons ? "📚 " : ""}本节目标：${subjectsText || "按既定学习计划推进"}。`,
    `${sectionIcons ? "🎒 " : ""}课前准备：请提前备好学校教材、作业本和近期错题本，方便课上直接衔接。`,
  ];
  return lines.join("\n\n");
}
