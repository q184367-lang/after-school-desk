export const subjects = [
  { id: "chinese", name: "语文" },
  { id: "math", name: "数学" },
  { id: "english", name: "英语" },
] as const;
export const handwritingOptions = [
  "工整清晰",
  "基本工整",
  "字迹潦草",
  "卷面需整理",
  "未记录",
];
export const disciplineOptions = [
  "遵守纪律",
  "偶尔交谈",
  "多次提醒",
  "影响同伴",
  "未记录",
];
export const noteGroups = [
  {
    id: "attitudes",
    label: "学习态度",
    hint: "选择今天实际观察到的表现",
    options: [
      "积极主动",
      "认真订正",
      "愿意提问",
      "配合老师",
      "主动开始作业",
      "尝试独立完成",
      "遇到难题愿意尝试",
      "需要鼓励才动笔",
      "遇到困难容易放弃",
      "主动帮助同伴",
    ],
  },
  {
    id: "improvements",
    label: "需要关注",
    hint: "生成时会作为后续建议表达",
    options: [
      "书写规范",
      "检查习惯",
      "时间安排",
      "独立思考",
      "审题习惯",
      "计算准确",
      "朗读习惯",
      "背诵巩固",
      "错题回顾",
      "握笔姿势",
      "课堂规则",
      "整理物品",
    ],
  },
  {
    id: "chinese",
    label: "语文具体表现",
    hint: "阅读、背诵、字词与表达",
    options: [
      "朗读较流利",
      "朗读容易漏字",
      "背诵已完成",
      "背诵仍需练习",
      "生字书写准确",
      "生字易混淆",
      "阅读理解需要引导",
      "能说出自己的想法",
    ],
  },
  {
    id: "math",
    label: "数学具体表现",
    hint: "计算、审题与解题过程",
    options: [
      "计算较准确",
      "计算仍有错漏",
      "应用题能独立完成",
      "应用题需要引导",
      "列式思路清楚",
      "审题容易漏条件",
      "能讲解解题过程",
      "单位或答句易遗漏",
    ],
  },
  {
    id: "english",
    label: "英语具体表现",
    hint: "单词、朗读、听写与背诵",
    options: [
      "单词认读较熟练",
      "单词认读需巩固",
      "单词听写准确",
      "单词听写需巩固",
      "课文朗读较流利",
      "发音需要纠正",
      "英语背诵已完成",
      "英语背诵仍需练习",
    ],
  },
  {
    id: "habits",
    label: "效率与学习习惯",
    hint: "完成过程，比笼统评价更具体",
    options: [
      "主动检查作业",
      "需要提醒才检查",
      "能按计划推进",
      "开始作业较慢",
      "容易边写边玩",
      "错题已订正",
      "错题尚未订正",
      "能自主整理学习用品",
    ],
  },
  {
    id: "routine",
    label: "生活习惯",
    hint: "只选今天观察到的生活细节",
    options: [
      "主动整理书包",
      "整理书包需提醒",
      "按要求洗手",
      "用餐有序",
      "用餐较慢",
      "主动收拾桌面",
      "个人物品易遗忘",
      "能按时准备离开",
    ],
  },
  {
    id: "social",
    label: "同伴相处",
    hint: "用具体行为代替性格判断",
    options: [
      "与同伴友好相处",
      "能轮流分享",
      "愿意听取同伴意见",
      "合作时需要引导",
      "与同伴发生争执",
      "能主动表达需求",
    ],
  },
  {
    id: "family",
    label: "希望家长配合",
    hint: "这些内容会明确写成建议，不是已发生的事实",
    options: [
      "检查作业是否带齐",
      "留出短时朗读时间",
      "复习当天错题",
      "巩固当天生字",
      "巩固当天单词",
      "练习独立整理书包",
      "关注握笔姿势",
      "保持规律作息",
    ],
  },
] as const;
export const exclusiveNotes = [
  ["朗读较流利", "朗读容易漏字"],
  ["背诵已完成", "背诵仍需练习"],
  ["生字书写准确", "生字易混淆"],
  ["计算较准确", "计算仍有错漏"],
  ["应用题能独立完成", "应用题需要引导"],
  ["单词认读较熟练", "单词认读需巩固"],
  ["单词听写准确", "单词听写需巩固"],
  ["英语背诵已完成", "英语背诵仍需练习"],
  ["主动检查作业", "需要提醒才检查"],
  ["错题已订正", "错题尚未订正"],
  ["主动整理书包", "整理书包需提醒"],
];
export function toggleNote(selected: string[], value: string) {
  if (selected.includes(value)) return selected.filter((x) => x !== value);
  const conflict = exclusiveNotes.find((pair) => pair.includes(value));
  return [...selected.filter((x) => !conflict?.includes(x)), value];
}

export const inspectionOptions = [
  "全部正确",
  "少量错题",
  "错题较多",
  "尚未检查",
] as const;
export const correctionOptions = [
  "无需订正",
  "已订正",
  "部分待订正",
  "未核实",
] as const;
export type SubjectId = (typeof subjects)[number]["id"];
export type Inspection = (typeof inspectionOptions)[number];
export type Correction = (typeof correctionOptions)[number];
