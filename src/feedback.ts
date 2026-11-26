import { effectiveObservation, independentActivity, isSubjectRecord, subjectStatusText, type HomeworkStatus } from "./subject-record.ts";
import { formatParentText } from "./text-format.ts";
import { chooseAdvice } from "./advice-variants.ts";
import type { Feedback, Style } from "./domain";
import { subjects } from "./feedback-options.ts";
export const sentences: Record<string, string> = {
  积极主动: "学习时比较积极主动",
  认真订正: "发现错题后能认真订正",
  愿意提问: "遇到不明白的地方，愿意向老师提问",
  配合老师: "学习过程中能够配合老师的安排",
  主动开始作业: "能够主动开始写作业",
  尝试独立完成: "愿意先自己尝试完成任务",
  遇到难题愿意尝试: "碰到难题时也愿意试一试",
  需要鼓励才动笔: "开始动笔前还需要一些鼓励",
  遇到困难容易放弃: "遇到困难时容易停下来、放弃尝试",
  主动帮助同伴: "有主动帮助同伴的表现",
  朗读较流利: "语文朗读比较流利",
  朗读容易漏字: "语文朗读时容易漏字",
  背诵已完成: "语文背诵任务已经完成",
  背诵仍需练习: "语文背诵还需要继续练习",
  生字书写准确: "本次生字书写较准确",
  生字易混淆: "本次练习中有生字容易混淆",
  阅读理解需要引导: "做阅读理解时还需要一些引导",
  能说出自己的想法: "表达时能够说出自己的想法",
  计算较准确: "数学计算比较准确",
  计算仍有错漏: "数学计算中仍有错漏",
  应用题能独立完成: "数学应用题能够独立完成",
  应用题需要引导: "做数学应用题时还需要引导",
  列式思路清楚: "数学列式的思路比较清楚",
  审题容易漏条件: "数学审题时容易遗漏条件",
  能讲解解题过程: "能够讲解数学题的解题过程",
  单位或答句易遗漏: "数学作业中容易遗漏单位或答句",
  单词认读较熟练: "英语单词认读比较熟练",
  单词认读需巩固: "英语单词认读还需要巩固",
  单词听写准确: "本次英语单词听写准确",
  单词听写需巩固: "英语单词听写还需要巩固",
  课文朗读较流利: "英语课文朗读比较流利",
  发音需要纠正: "英语练习中有发音需要纠正",
  英语背诵已完成: "英语背诵任务已经完成",
  英语背诵仍需练习: "英语背诵还需要继续练习",
  主动检查作业: "写完后能够主动检查作业",
  需要提醒才检查: "写完作业后还需要提醒才会检查",
  能按计划推进: "能够按计划推进学习任务",
  开始作业较慢: "开始写作业的速度偏慢",
  容易边写边玩: "写作业时容易边写边玩",
  错题已订正: "本次记录的错题已经订正",
  错题尚未订正: "本次记录的错题还没有完成订正",
  能自主整理学习用品: "能够自己整理学习用品",
  主动整理书包: "能够主动整理书包",
  整理书包需提醒: "整理书包时还需要提醒",
  按要求洗手: "能够按要求洗手",
  用餐有序: "用餐时比较有秩序",
  用餐较慢: "本次用餐速度偏慢",
  主动收拾桌面: "能够主动收拾桌面",
  个人物品易遗忘: "本次有遗忘个人物品的情况",
  能按时准备离开: "能够按时做好离开的准备",
  与同伴友好相处: "能够与同伴友好相处",
  能轮流分享: "与同伴相处时能够轮流和分享",
  愿意听取同伴意见: "愿意听取同伴的意见",
  合作时需要引导: "与同伴合作时还需要引导",
  与同伴发生争执: "本次与同伴发生了争执",
  能主动表达需求: "能够主动表达自己的需求",
};
export const advice: Record<string, string> = {
  书写规范: "留意字的大小和排列",
  检查习惯: "做完后留一点时间自己检查",
  时间安排: "把任务分成小段，按顺序完成",
  独立思考: "遇到问题先试着自己想一想",
  审题习惯: "动笔前把题目要求读完整",
  计算准确: "算完后再核对一次结果",
  朗读习惯: "每天留一点时间开口朗读",
  背诵巩固: "把背诵任务分成小段反复巩固",
  错题回顾: "回头再做一遍当天的错题",
  握笔姿势: "留意握笔姿势",
  课堂规则: "继续练习遵守课堂规则",
  整理物品: "离开前检查并整理好自己的物品",
};
export const handwriting: Record<string, string> = {
  工整清晰: "书写工整清晰",
  基本工整: "书写基本工整",
  字迹潦草: "本次书写的字迹比较潦草",
  卷面需整理: "作业卷面还需要整理",
};
export const discipline: Record<string, string> = {
  遵守纪律: "课堂上能够遵守纪律",
  偶尔交谈: "课堂中偶尔会与同伴交谈",
  多次提醒: "遵守课堂纪律方面需要多次提醒",
  影响同伴: "课堂中有影响同伴学习的情况",
};
const EMOTION =
  /气死|懒|笨|磨蹭|粗心|调皮|不听话|多动|讨厌|烦死|差劲|蠢/;
const EMOTION_PHRASES = [
  "气死我了",
  "气死了",
  "气死",
  "懒死了",
  "懒得要死",
  "懒得",
  "笨死了",
  "磨蹭了一个小时",
  "磨蹭了",
  "磨蹭",
  "粗心",
  "调皮",
  "不听话",
  "多动",
  "讨厌",
  "烦死了",
  "差劲",
];
function danglingFragment(part: string) {
  if (!part || part.length < 2) return true;
  if (/(?:得|很|太|比较|有点)$/.test(part)) return true;
  return /^(?:得|很|太|比较|有点)/.test(part) && part.length < 4;
}
function scrubClause(part: string) {
  const original = part.trim();
  if (!original) return "";
  if (!EMOTION.test(original)) return original;
  let next = original;
  for (const phrase of EMOTION_PHRASES) next = next.split(phrase).join("");
  // Don't cut 懒散 / 笨重 in the middle; drop the clause if the word remains.
  next = next.replace(/懒(?![散惰])/g, "").replace(/笨(?![重拙])/g, "");
  next = next
    .replace(/一个字没写/g, "还没有开始写")
    .replace(/没动笔/g, "还没有开始写")
    .replace(/^(?:了|一个小时|很久|好久)+/, "")
    .replace(/^[的啊呀呢吧\s]+/, "")
    .trim();
  if (!next || EMOTION.test(next) || danglingFragment(next)) return "";
  return next;
}
/** Keep a factual note, and drop emotional or judgmental wording. */
export function parentNote(event: string) {
  const raw = event.trim();
  if (!raw) return "";
  if (!EMOTION.test(raw)) return raw;
  return raw
    .split(/[，,。！？；;\n]+/)
    .map(scrubClause)
    .filter(Boolean)
    .join("，");
}
const punctuate = (value: string) =>
  /[。！？!?]$/.test(value.trim()) ? value.trim() : `${value.trim()}。`;
const join = (values: string[]) =>
  values.filter(Boolean).map(punctuate).join("");
const SUBJECT_TOPIC_RE =
  /^(?:朗读|单词|计算|应用题|列式|审题|单位|背诵|生字|阅读|课文|发音|作业|第|口算|听写|作文)/;
export function callName(name: string) {
  const trimmed = name.trim();
  return /^[\u4e00-\u9fa5]{3}$/.test(trimmed) ? trimmed.slice(1) : trimmed;
}
function attachSubject(subject: string, text: string) {
  if (!text || text.startsWith(subject)) return text;
  return SUBJECT_TOPIC_RE.test(text) ? subject + text : `${subject}：${text}`;
}
function formatAdviceAction(phrase: string, style: Style = "自然亲切") {
  if (style === "简洁专业") return "建议：" + phrase;
  const formatted = phrase.replace(
    /^(动笔前|开始前|写完一行后|写完后?|完成后|答完后|算完后|做完后|朗读时|读完一段后|背完后|订正后|离开前|收书包时|结束学习后|书写间隙|开始书写前|开始任务前|需要交流时|遇到难题|遇到问题)/,
    style === "温和鼓励" ? "下次$1，不妨先" : "下次$1，可以",
  );
  if (formatted !== phrase) return formatted;
  return (style === "温和鼓励" ? "下次不妨试着" : "下次可以") + phrase;
}
function subjectStatusForStyle(
  status: HomeworkStatus | undefined,
  style: Style,
) {
  if (!status) return "";
  if (status === "没有布置该学科作业")
    return style === "简洁专业" ? "今日无作业" : "今天没有布置作业";
  if (status === "未核实") return "作业完成情况尚未核实";
  if (status === "作业留在学校" || status === "作业在学校已上交") return status;
  if (status === "已完成")
    return style === "温和鼓励" ? "作业顺利完成" : "作业已完成";
  if (status === "基本完成")
    return style === "温和鼓励" ? "作业已基本完成" : "作业基本完成";
  if (status === "未完成")
    return style === "温和鼓励" ? "还有部分作业待继续完成" : "作业未完成";
  return `作业${status}`;
}
export function createFeedback(
  name: string,
  f: Feedback,
  style: Style,
  emoji: boolean,
  variant = 0,
  length: "简短" | "详细" = "详细",
  includeAction = true,
  dailyLayout = false,
) {
  const r = effectiveObservation(f.record),
    v = ((variant % 3) + 3) % 3,
    professional = style === "简洁专业";
  const hw: Record<string, string[]> = {
    全部完成: ["作业已经全部完成", "本次作业已全部完成", "这次的作业都已完成"],
    基本完成: [
      "作业已基本完成",
      "本次作业大部分已完成",
      "这次的作业基本完成了",
    ],
    部分未完成: [
      "还有部分作业没有完成",
      "本次作业有部分尚未完成",
      "这次还有一些作业未完成",
    ],
  };
  const focus: Record<string, string[]> = {
    专注: [
      "写作业时比较专注",
      "学习过程中注意力比较集中",
      "做学习任务时比较专注",
    ],
    偶尔分心: ["过程中偶尔会分心", "学习时有时会分心", "完成任务时偶尔会走神"],
    多次提醒: [
      "学习过程中需要多次提醒保持专注",
      "专注学习方面还需要多次提醒",
      "完成任务时需要多次提醒保持注意力",
    ],
  };
  const quality: Record<string, string> = {
    较好: "已查看的作业质量较好",
    一般: "已查看的作业质量一般",
    需订正: "已查看的作业中还有内容需要订正",
  };
  const core = professional && !dailyLayout && !Object.values(r.subjectChecks || {}).some(isSubjectRecord)
    ? [
        r.homework !== "未核实" ? `作业：${r.homework}` : "",
        r.quality !== "未记录" ? `质量：${r.quality}` : "",
        r.focus !== "未记录" ? `专注：${r.focus}` : "",
        r.handwriting && r.handwriting !== "未记录"
          ? `书写：${r.handwriting}`
          : "",
        r.discipline && r.discipline !== "未记录"
          ? `纪律：${r.discipline}`
          : "",
      ]
    : [
        r.homework === "未核实" ? "" : hw[r.homework]?.[v] || "",
        quality[r.quality] || "",
        focus[r.focus]?.[v] || "",
        handwriting[r.handwriting || ""] || "",
        discipline[r.discipline || ""] || "",
      ];
  if (style === "温和鼓励" && !dailyLayout && !Object.values(r.subjectChecks || {}).some(isSubjectRecord)) {
    const gentleHomework: Record<string, string> = {
      全部完成: "作业已经全部完成，这一点值得肯定",
      基本完成: "作业已经基本完成，余下部分可以接着安排",
      部分未完成: "还有部分作业未完成，可以分成小段继续做",
    };
    if (r.homework !== "未核实")
      core[0] = gentleHomework[r.homework] || core[0];
    const gentle: Record<string, string> = {
      已查看的作业质量一般: "已查看的作业质量一般，细节可以慢慢完善",
      已查看的作业中还有内容需要订正:
        "已查看的作业里还有需要订正的地方，可以一步步改好",
      本次书写的字迹比较潦草: "本次字迹不够清晰，可以试着放慢一点、把字写清楚",
      作业卷面还需要整理: "卷面还需要整理，可以从保持每一行整齐开始",
      课堂中有影响同伴学习的情况:
        "课堂中有影响同伴学习的情况，后续可以继续练习课堂规则",
    };
    for (let i = 1; i < core.length; i++) core[i] = gentle[core[i]] || core[i];
  }
  const details = r.details || {};
  const parentMessage = dailyLayout || Object.values(r.subjectChecks || {}).some(isSubjectRecord);
  const subjectLines = subjects.flatMap((s) => {
    const check = r.subjectChecks?.[s.id],
      rate = r.accuracy?.[s.id];
    const inspection: Record<string, string> = {
      全部正确: "全部正确",
      少量错题: "有少量错题",
      错题较多: "错题较多",
      尚未检查: "尚未检查",
    };
    const correction: Record<string, string> = {
      无需订正: "无需订正",
      已订正: "已经完成订正",
      部分待订正: "还有部分内容待订正",
      未核实: "订正情况尚未核实",
    };
    const checked = check?.inspection ? inspection[check.inspection] : "";
    const corrected = check?.correction ? correction[check.correction] : "";
    const numeric =
      typeof rate === "number" &&
      Number.isFinite(rate) &&
      rate >= 0 &&
      rate <= 100
        ? `${s.name}作业正确率为${rate}%`
        : "";
    const status = subjectStatusText(s.name, check?.homeworkStatus) || (checked
      ? `${s.name}作业${checked}${corrected ? "，" + corrected : ""}`
      : numeric ? numeric + (corrected ? "，" + corrected : "")
      : corrected ? `${s.name}作业${corrected}` : "");
    const subjectTags = independentActivity(check?.homeworkStatus) ? [] : details[s.id] || [];
    const observations = [...subjectTags.map((item) => sentences[item] || item), parentNote(check?.learningNote || "")].filter(Boolean);
    if (!status && !observations.length) return [];
    const extra = observations.map(value => value.startsWith(s.name) ? value.slice(s.name.length) : value);
    if (isSubjectRecord(check)) {
      const note = parentNote(check?.learningNote || "")
        .replace(new RegExp(`^${s.name}(?:方面[，,]|[:：])`), "");
      const labels = subjectTags.map(item => sentences[item] || item)
        .map(value => value.startsWith(s.name) ? value.slice(s.name.length) : value);
      const detail = labels.filter(label => !note.includes(label)).join("，");
      const styledStatus = subjectStatusForStyle(check?.homeworkStatus, style);
      const head = [styledStatus, detail].filter(Boolean).join("，");
      const trimmedNote = note.trim().replace(/[。！？!?]+$/, "");
      const multiSentenceNote = /[。！？\n]/.test(trimmedNote);
      const body =
        head && note
          ? multiSentenceNote
            ? punctuate(head) + punctuate(note)
            : punctuate(`${head}，${trimmedNote}`)
          : punctuate(head || note);
      return [`${s.name}：${body}`];
    }
    return [status ? join([status, ...extra]) : s.name + "：" + join(extra)];
  });
  const observed = [
    ...(r.attitudes || []),
    ...(details.habits || []),
    ...(details.routine || []),
    ...(details.social || []),
  ].map((item) => sentences[item] || item);
  const recommendations = r.improvements.map(
    (item) => chooseAdvice(item, variant),
  );
  const family = details.family || [];
  const event = parentNote(r.event);
  if (parentMessage) {
    const shortName = callName(name);
    const next = includeAction ? dailyActions(r, variant, "", style)[0] : "";
    const coursework = subjectLines.filter(Boolean);
    const common = [...new Set([...core, ...observed].filter(Boolean))]
      .filter(value => !event.includes(value)).join("，");
    const classroom =
      style === "简洁专业"
        ? common.replace("课堂上能够遵守纪律", "课堂遵守纪律")
        : style === "温和鼓励"
          ? common
              .replace("书写工整清晰", "写字工整清楚")
              .replace("本次书写的字迹比较潦草", "字迹还不够清晰，可以慢慢写稳")
              .replace("作业卷面还需要整理", "卷面还需要再整理一下")
              .replace("课堂上能够遵守纪律", "上课时能遵守纪律")
          : common
              .replace("书写工整清晰", "写字工整清楚")
              .replace("课堂上能够遵守纪律", "上课时遵守纪律");
    const eventText =
      event &&
      event.startsWith("今天") &&
      !event.includes(name) &&
      !event.includes(shortName) &&
      !event.includes("孩子")
        ? shortName + event
        : event;
    const trimmedEvent = eventText.trim().replace(/。$/, "");
    const singleClauseEvent = !!trimmedEvent && !/[。！？!?;\n]/.test(trimmedEvent);
    const observations =
      eventText && classroom
        ? singleClauseEvent
          ? punctuate(
              `${trimmedEvent}，${
                style === "自然亲切" && classroom.startsWith("书写")
                  ? classroom.replace(/^书写/, "写字也")
                  : classroom
              }`,
            )
          : punctuate(eventText) + punctuate(classroom)
        : [eventText && punctuate(eventText), classroom && punctuate(classroom)]
            .filter(Boolean)
            .join("");
    const blocks = [observations, coursework.join("\n"), next && punctuate(next)].filter(Boolean);
    if (!blocks.length) return includeAction ? shortName + "家长您好！" : "";
    const greeting = shortName + "家长您好，";
    if (!/家长[，、 ]*您好|家长[，、 ]*你好/.test(blocks[0])) {
      const lead = !eventText && classroom && !classroom.startsWith("今天") ? (style === "简洁专业" ? "今日" : "今天") : "";
      blocks[0] = greeting + lead + blocks[0];
    }
    return formatParentText(blocks.join("\n\n"), emoji);
  }
  if (length === "简短") {
    // 保留全部已记录事实和待办，通过去掉套话、压缩结构缩短，不截断事实。
    return formatParentText(
      [
        ...new Set(
          [event, ...core, ...observed].filter(Boolean),
        ),
        !event && !core.some(Boolean) && !observed.length && !subjectLines.length && !recommendations.length && !family.length ? `${name}家长您好！` : "",
        subjectLines.join("\n"),
        recommendations.length ? `建议：${recommendations.join("；")}` : "",
        family.length ? `家校建议：${family.join("；")}` : "",
      ]
        .filter(Boolean)
        .map(punctuate)
        .join(subjectLines.length > 1 ? "\n\n" : " ") + (emoji ? " 📝" : ""), emoji
    );
  }
  const paragraphs = professional
    ? [
        `${name}家长您好！`,
        `反馈日期：${f.date}`,
        join(core),
        event ? `具体记录：${punctuate(event)}` : "",
        subjectLines.join("\n"),
        join(observed),
        recommendations.length
          ? `后续建议：${recommendations.join("；")}。`
          : "",
        family.length ? `家校配合建议：${family.join("；")}。` : "",
      ]
    : [
        [
          `${name}家长您好！`,
          `${name}家长您好，和您说说孩子这次的晚托情况。`,
          `${name}家长您好，以下是孩子这次在晚托的记录。`,
        ][v],
        event ? punctuate(event) : "",
        join(core),
        subjectLines.join("\n"),
        join(observed),
        recommendations.length
          ? `接下来可以试着${recommendations.join("，也可以")}。`
          : "",
        family.length ? `在家也可以配合${family.join("、")}。` : "",
        style === "温和鼓励" && (recommendations.length || family.length)
          ? "这些习惯可以一点点练习，不必急于一次做好。"
          : "",
        `反馈日期：${f.date}`,
      ];
  return formatParentText(paragraphs.filter(Boolean).join("\n\n") + (emoji ? " 📝" : ""), emoji);
}
export function compactFeedback(text: string) {
  return text
    .split("\n")
    .filter(
      (line) =>
        !/^.+家长您好[！!]?$/.test(line.trim()) &&
        !/^.+家长您好，(?:和您说说孩子这次的晚托情况|以下是孩子这次在晚托的记录)。$/.test(
          line.trim(),
        ) &&
        line.trim() !== "这些习惯可以一点点练习，不必急于一次做好。" &&
        line.trim() !== "感谢您的配合与支持！",
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function dailyActions(r: Partial<Feedback["record"]>, rotation = 0, avoid = "", style: Style = "自然亲切"): string[] {
  const family = r.details?.family?.[0];
  if (family) return ["在家可以" + family];
  const labels = [...(r.improvements || [])];
  const concrete: string[] = [];
  for (const subject of subjects) {
    const check = r.subjectChecks?.[subject.id];
    const tags = independentActivity(check?.homeworkStatus) ? [] : r.details?.[subject.id] || [];
    const observed = [check?.learningNote, ...tags].filter(Boolean).join("。");
    if (/漏(?:写|标|填).*单位/.test(observed)) concrete.push("写完答案后，对着题目核对一遍单位");
    if (/漏(?:答|写).*问|最后一问漏读/.test(observed)) concrete.push("先圈出题目里的每一问，答完一问就核对一问");
    if (/找.{0,4}依据/.test(observed) && /引导|还需|没找到/.test(observed)) concrete.push("读完问题后，先在原文里找一句支持答案的话");
    const patterns: [RegExp, string][] = [
      [/漏答|漏看.*问|漏读.*要求|漏.*条件|需要先读清/, "审题习惯"],
      [/计算仍有错漏/, "计算准确"], [/朗读容易漏字/, "朗读习惯"], [/背诵仍需练习/, "背诵巩固"],
    ];
    for (const [pattern, label] of patterns) if (pattern.test(observed)) labels.push(label);
  }
  return [...concrete, ...new Set(labels)].map(label => formatAdviceAction(concrete.includes(label) ? label : chooseAdvice(label, rotation, avoid), style));
}
