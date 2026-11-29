import { effectiveObservation, subjectStatusText } from "../src/subject-record.ts";
import { formatParentText } from "../src/text-format.ts";
import { adviceVariants } from "../src/advice-variants.ts";
import { validParentFeedback } from "./feedback-validation.mjs";
import {
  advice,
  discipline,
  handwriting,
  sentences,
} from "../src/feedback.ts";

const SUBJECT_ICONS = ["📖", "🔢", "🔤"];

/** Remove every emoji, including subject icons and combined sequences. */
export function stripDecorativeEmoji(text) {
  return formatParentText(String(text), false);
}

const SYNONYMS = {
  主动开始作业: ["主动开始写作业", "主动着手写作业", "主动着手完成作业", "主动动笔", "自己开始写作业"],
  英语背诵仍需练习: ["英语背诵还需练习", "英语背诵还需要练习", "英语背诵仍需巩固", "背诵还需要练习", "背诵还需巩固", "背诵仍需练习"],
  发音需要纠正: ["发音还需要纠正", "发音需要调整", "发音还需纠正"],
  检查习惯: ["留出时间检查", "留点时间检查", "完成后检查", "做完后检查", "完成作业后检查", "检查一下有没有遗漏"],
  审题习惯: ["把题目要求看完整", "把题目条件看完整", "先看清题目要求", "仔细读题", "读清题目要求"],
  全部完成: [
    "都已完成", "已全部完成", "作业都完成", "作业都做完",
    "作业全做完", "作业都已做完", "作业都已经做完",
  ],
  基本完成: [
    "大部分完成", "大部分已完成", "基本都做完", "基本上都做完",
    "大部分作业做完", "大部分作业已完成",
  ],
  部分未完成: [
    "部分未完成",
    "部分作业没有完成",
    "部分作业没完成",
    "还有部分作业",
    "部分尚未完成",
    "一些作业未完成",
    "还有一些作业",
  ],
  较好: ["质量较好", "较好"],
  一般: ["质量一般"],
  需订正: ["需要订正", "需订正"],
  专注: ["专注", "注意力比较集中", "注意力集中"],
  偶尔分心: ["偶尔会分心", "有时会分心", "偶尔会走神", "分心", "走神"],
  多次提醒: [
    "多次提醒",
    "需要多次提醒",
    "学习过程中需要多次提醒保持专注",
    "专注学习方面还需要多次提醒",
    "完成任务时需要多次提醒保持注意力",
    "遵守课堂纪律方面需要多次提醒",
  ],
  工整清晰: ["工整清晰", "书写工整"],
  基本工整: ["基本工整", "书写基本工整"],
  字迹潦草: ["字迹潦草", "字迹比较潦草", "字迹不够清晰"],
  卷面需整理: ["卷面需整理", "卷面还需要整理", "卷面"],
  遵守纪律: ["遵守纪律"],
  偶尔交谈: ["偶尔交谈", "与同伴交谈", "和同伴交谈", "偶尔会与同伴交谈"],
  影响同伴: ["影响同伴"],
  全部正确: ["都答对了", "都做对了", "全对", "没有发现错题", "没发现错题"],
  少量错题: ["少量错题"],
  错题较多: ["错题较多"],
  尚未检查: ["尚未检查", "还没检查", "未检查"],
  无需订正: ["无需订正", "不用订正"],
  已订正: ["已订正", "已经完成订正", "完成订正", "完成了订正"],
  部分待订正: ["待订正", "部分内容待订正", "部分待订正"],
  订正未核实: ["订正情况尚未核实", "订正尚未核实"],
  认真订正: ["认真订正", "发现错题后能认真订正", "发现错题能认真订正"],
  愿意提问: ["愿意提问", "愿意向老师提问", "向老师提问"],
  配合老师: ["配合老师", "配合老师的安排", "配合老师安排"],
  积极主动: ["积极主动"],
  生字易混淆: ["生字易混淆", "生字容易混淆", "容易混淆"],
  计算仍有错漏: ["计算仍有错漏", "计算中仍有错漏", "仍有错漏"],
  计算较准确: ["计算较准确", "计算比较准确"],
  计算准确: ["计算准确", "核对一次结果", "再核对一次", "算完后再核对"],
  背诵巩固: ["背诵巩固", "分成小段", "反复巩固", "背诵任务分成小段"],
  个人物品易遗忘: ["个人物品易遗忘", "遗忘个人物品", "遗忘物品"],
  检查作业是否带齐: ["检查作业是否带齐", "作业是否带齐"],
  朗读较流利: ["朗读较流利", "朗读比较流利"],
  应用题需要引导: ["应用题需要引导", "应用题时还需要引导", "需要引导"],
};

const SUBJECTS = [
  ["语文", "chinese"],
  ["数学", "math"],
  ["英语", "english"],
];

export function normalizeSubjectHeadings(text) {
  return text.replace(
    /^[ \t]*(?:[📖🔢🔤]\uFE0F?[ \t]*)?(语文|数学|英语)[ \t]*[:：][ \t]*/gmu,
    "$1：",
  );
}

function templatePhrase(label) {
  return sentences[label] || advice[label] || handwriting[label] || discipline[label] || "";
}

export function phrasesFor(label) {
  return [
    ...new Set(
      [label, templatePhrase(label), ...(SYNONYMS[label] || []), ...(adviceVariants[label] || [])].filter(Boolean),
    ),
  ];
}

const COVERAGE_NEGATION = /(?:不够|没有|不)$/;
const CLAIM_NEGATION =
  /(?:不够|不是很|不怎么|不算|没那么|未能|没有|不太|未|没|不)$/;

function findPhrase(text, phrase, negation) {
  if (!phrase) return false;
  let from = 0;
  while (from < text.length) {
    const at = text.indexOf(phrase, from);
    if (at < 0) return false;
    if (!negation.test(text.slice(0, at))) return true;
    from = at + phrase.length;
  }
  return false;
}

/** Coverage only ignores 不 / 不够 / 没有, so 尚未检查 and 部分未完成 still match. */
export function phraseMatches(text, phrase) {
  return findPhrase(text, phrase, COVERAGE_NEGATION);
}

function negatedPhrase(text, phrase) {
  if (!phrase) return false;
  let from = 0;
  while (from < text.length) {
    const at = text.indexOf(phrase, from);
    if (at < 0) return false;
    if (CLAIM_NEGATION.test(text.slice(0, at))) return true;
    from = at + phrase.length;
  }
  return false;
}

function claimMatches(text, phrase) {
  return phraseMatches(text, phrase) && !negatedPhrase(text, phrase);
}

function learningNoteCovered(text, note, record) {
  const compact = (value) => [...String(value).replace(/[\s，。！？、；：,.!?;:“”"'（）()]/gu, "")];
  const source = compact(note), output = compact(text);
  const relatedTags = Object.entries(record?.subjectChecks||{}).filter(([,c])=>c.learningNote===note).flatMap(([id])=>record.details?.[id]||[]).join("");
  const connectiveChars = new Set([...note + relatedTags + "的了时还在需要一些特别是目前老师做也并且以及和与对于这方面今天本次学习练习中"]);
  if(source.length < 5) return false;
  // Every original character must remain in order. Only non-negating connective
  // additions are allowed; inserted digits or scope changes do not count.
  for(let start=0,attempted=0; start<output.length && attempted<32; start++) {
    if(output[start]!==source[0]) continue;
    attempted++;
    let index=0,end=start,added="";
    for(let at=start; at<output.length && index<source.length; at++) {
      if(output[at]===source[index]) index++; else added+=output[at];
      end=at;
    }
    if(index!==source.length) return false;
    const prefix=output.slice(Math.max(0,start-3),start).join("");
    if(/(?:不是|并非|没有|不)$/.test(prefix)) continue;
    if(/[\d不没未非]|全部|基本|部分|可能|似乎|以前|昨天/.test(added)) continue;
    if([...added].some(char=>!connectiveChars.has(char))) continue;
    if(end>=start) return true;
  }
  return false;
}
function covered(text, label, record) {
  if(phrasesFor(label).some((phrase) => phraseMatches(text, phrase))) return true;
  return Object.values(record?.subjectChecks||{}).some(c=>c.learningNote===label) && learningNoteCovered(text,label,record);
}

function checkedOptions(record) {
  const items = [];
  if (record.homework && record.homework !== "未核实") items.push(record.homework);
  if (record.quality && record.quality !== "未记录") items.push(record.quality);
  if (record.focus && record.focus !== "未记录") items.push(record.focus);
  if (record.handwriting && record.handwriting !== "未记录")
    items.push(record.handwriting);
  if (record.discipline && record.discipline !== "未记录")
    items.push(record.discipline);
  for (const [id, check] of Object.entries(record.subjectChecks || {})) {
    if(check?.homeworkStatus) items.push(subjectStatusText({chinese:"语文",math:"数学",english:"英语"}[id],check.homeworkStatus));
    if(check?.learningNote) items.push(check.learningNote);
    if (check?.inspection) items.push(check.inspection);
    if (check?.correction && check.correction !== "未核实")
      items.push(check.correction);
    if (check?.correction === "未核实") items.push("订正未核实");
  }
  const lists = [
    record.attitudes,
    record.improvements,
    ...Object.values(record.details || {}),
  ];
  for (const list of lists) if (Array.isArray(list)) items.push(...list);
  return items;
}

export function missingDailyFacts(text, record) {
  return [...new Set(checkedOptions(record))]
    .filter((label) => !covered(text, label, record))
    .map((label) => ({label, wording: templatePhrase(label) || label}));
}

export function dailyWordingHints(record) {
  return [...new Set(checkedOptions(record))];
}

const SUBJECT_CUES = {
  语文: ["语文", "朗读", "背诵", "生字", "阅读"],
  数学: ["数学", "计算", "应用题", "列式", "审题", "答句"],
  英语: ["英语", "单词", "听写", "发音"],
};

const TRAIT_CLAIMS = {
  focus: [
    { label: "专注", phrases: ["专注", "注意力集中", "注意力比较集中"] },
    { label: "偶尔分心", phrases: ["分心", "走神"] },
    { label: "多次提醒", phrases: ["多次提醒"] },
  ],
  handwriting: [
    { label: "工整清晰", phrases: ["工整清晰", "书写工整"] },
    { label: "基本工整", phrases: ["基本工整"] },
    { label: "字迹潦草", phrases: ["潦草"] },
    { label: "卷面需整理", phrases: ["卷面需整理", "卷面还需要整理"] },
  ],
  discipline: [
    { label: "遵守纪律", phrases: ["遵守纪律"] },
    { label: "偶尔交谈", phrases: ["交谈"] },
    { label: "多次提醒", phrases: ["多次提醒"] },
    { label: "影响同伴", phrases: ["影响同伴"] },
  ],
};

function optionBlob(record) {
  return checkedOptions(record)
    .flatMap((label) => phrasesFor(label))
    .join("\n");
}

function subjectAllowed(record, id, name) {
  const check = record.subjectChecks?.[id];
  if (
    check?.homeworkStatus || check?.learningNote || check?.inspection ||
    check?.correction ||
    typeof record.accuracy?.[id] === "number" ||
    (Array.isArray(record.details?.[id]) && record.details[id].length) ||
    (typeof record.event === "string" && record.event.includes(name))
  )
    return true;
  const blob = optionBlob(record);
  return (SUBJECT_CUES[name] || []).some((cue) => blob.includes(cue));
}

function traitContradiction(text, field, selected, allowed) {
  if (!selected || selected === "未记录") return "";
  if (field === "focus" && selected === "专注") {
    if (text.includes("注意力不集中")) return "注意力不集中";
    if (["分心", "走神"].some((phrase) => claimMatches(text, phrase)))
      return "分心";
    if (["专注", "注意力集中", "注意力比较集中"].some((phrase) => negatedPhrase(text, phrase)))
      return "否定";
    return "";
  }
  // “大部分时间比较专注，偶尔会分心” and “基本遵守纪律，偶尔会交谈” describe these options.
  if (
    (field === "focus" && selected === "偶尔分心") ||
    (field === "discipline" && selected === "偶尔交谈")
  )
    return "";
  for (const claim of TRAIT_CLAIMS[field]) {
    if (claim.label === selected) {
      if (claim.phrases.some((phrase) => negatedPhrase(text, phrase) && !claimMatches(text, phrase)))
        return "否定";
      continue;
    }
    for (const phrase of claim.phrases) {
      if (!claimMatches(text, phrase)) continue;
      if (phraseMatches(allowed, phrase)) continue;
      return claim.label;
    }
  }
  return "";
}

function homeworkContradiction(text, homework) {
  const statuses = ["全部完成", "基本完成", "部分未完成", "未完成"];
  if (!statuses.includes(homework)) return "";
  if (phrasesFor(homework).some((phrase) => negatedPhrase(text, phrase)))
    return "作业完成情况";
  for (const label of statuses) {
    if (label === homework) continue;
    if (
      (homework === "部分未完成" && label === "未完成") ||
      (homework === "未完成" && label === "部分未完成")
    )
      continue;
    if (phrasesFor(label).some((phrase) => claimMatches(text, phrase)))
      return "作业完成情况";
  }
  return "";
}

function correctionUnverified(record) {
  return Object.values(record.subjectChecks || {}).some(
    (check) => check?.correction === "未核实",
  );
}

/** A fact, action, or emotion that the input does not support. */
export function inventedFact(text, record) {
  const source = JSON.stringify(record ?? {});
  if (/气死|懒|笨|磨蹭|粗心|调皮|不听话|多动|讨厌|烦死|差劲/.test(text))
    return "情绪或评价";
  if (text.includes("提醒后") && !source.includes("提醒后")) return "提醒后";
  if (text.includes("进步") && !source.includes("进步")) return "进步";
  if (/其他同学|别的同学|比别人|和其他孩子/.test(text)) return "比较";
  const allowed = optionBlob(record);
  const focusConflict = traitContradiction(text, "focus", record.focus, allowed);
  if (focusConflict) return "专注";
  const handwritingConflict = traitContradiction(
    text,
    "handwriting",
    record.handwriting,
    allowed,
  );
  if (handwritingConflict) return "书写";
  const disciplineConflict = traitContradiction(
    text,
    "discipline",
    record.discipline,
    allowed,
  );
  if (disciplineConflict) return "纪律";
  for (const [name, id] of SUBJECTS) {
    if (text.includes(name) && !subjectAllowed(record, id, name)) return name;
  }
  if (homeworkContradiction(text, record.homework)) return "作业完成情况";
  const pctMatches = text.match(/\d{1,3}\s*[%％]/g) || [];
  if (pctMatches.length) {
    const allowedNumbers = new Set(
      Object.values(record.accuracy || {})
        .filter((v) => typeof v === "number")
        .map((v) => String(v)),
    );
    for (const token of pctMatches) {
      const num = token.replace(/[^\d]/g, "");
      if (!allowedNumbers.has(num) && !source.includes(num)) return "未记录正确率";
    }
  }
  if (/尚未核实/.test(text) && !correctionUnverified(record) && !Object.values(record.subjectChecks||{}).some(c=>c.homeworkStatus==="未核实")) return "尚未核实";
  return "";
}

export function coversCheckedOptions(text, record) {
  return (
    checkedOptions(record).every((label) => covered(text, label, record)) &&
    Object.values(record.accuracy || {}).every(
      (rate) => typeof rate !== "number" || text.includes(String(rate)),
    )
  );
}

export function dailyFeedbackIssue(text, name, record) {
  record = effectiveObservation(record);
  const statuses = Object.values(record.subjectChecks||{}).map(c=>c.homeworkStatus).filter(Boolean);
  if(statuses.length && (statuses.length < 3 || statuses.some(status=>status!=="已完成")) && /(?:所有|全部|各科)(?:的)?作业(?:已经|已|都|全部|均)*完成|作业(?:都已|都|全部|均已|均)完成/.test(text)) return "contradicted_fact";
  for (const [subject, id] of SUBJECTS) {
    const status = record.subjectChecks?.[id]?.homeworkStatus;
    if (!status) continue;
    const parts = text.split(/[。！？\n；]/).filter(part=>part.includes(subject));
    if (["作业留在学校","作业在学校已上交","没有布置该学科作业","未核实","未完成","基本完成"].includes(status) && parts.some(part=>new RegExp(subject+"(?:的)?作业(?:已经|已|都|全部|均){0,3}完成").test(part))) return "contradicted_fact";
  }
  if (!validParentFeedback(text, name, record)) return "fact_or_layout";
  if (inventedFact(text, record)) return "contradicted_fact";
  if (!coversCheckedOptions(text, record)) return "missing_checked_fact";
  return "";
}

export function acceptDailyFeedback(text, name, record) {
  return !dailyFeedbackIssue(text, name, record);
}
