// Each ID owns its wording choices. The model can select register and a
// relevant action, but cannot attach a new claim to a legitimate source ID.
import { createFeedback, dailyActions } from "../src/feedback.ts";
import { formatParentText } from "../src/text-format.ts";
import { independentActivity } from "../src/subject-record.ts";

const styles = [
  ["作业已完成", "作业已经做完了", "作业已经完成"],
  ["作业基本完成", "作业大部分已经完成", "作业已基本完成"],
  ["作业留在学校", "作业留在学校了"],
  ["写作业时比较专注", "做作业时比较专注"],
  ["写完作业后还需要提醒才会检查", "写完后，需要提醒才会检查"],
  ["英语单词认读还需要巩固", "英语单词认读还要再练一练"],
  ["作业在学校已上交", "作业已在学校交了"],
  ["课堂中偶尔会与同伴交谈", "上课时偶尔会和同伴说话"],
  ["书写工整清晰", "今天写字工整、清楚"],
  ["课堂上能够遵守纪律", "上课时遵守纪律"],
  ["朗读比较流利", "朗读得比较流利"],
  ["单词认读比较熟练", "认读单词比较熟练"],
  ["计算比较准确", "计算时算得比较准"],
  ["还需要一些引导", "仍需要一些引导"],
];

function choices(text, protectedNotes) {

  const alternatives = [text, text, text];
  for (const terms of styles) {
    const found = terms.find(term => text.includes(term));
    if (!found || protectedNotes.some(note => note.includes(found))) continue;
    terms.forEach((term, i) => { alternatives[i] = alternatives[i].replace(found, () => term); });
  }
  return [...new Set(alternatives)];
}

export function draftConflict(draft, record) {
  if (!draft) return "";
  const plain = formatParentText(draft);
  const knownNotes = [record.event, ...Object.values(record.subjectChecks || {}).map(c => c.learningNote)]
    .filter(Boolean);
  for (const [id, name] of [["math","数学"],["chinese","语文"],["english","英语"]]) {
    const check = record.subjectChecks?.[id];
    if (!check) continue;
    const scoped = plain.match(new RegExp(name + "[^]*?(?=语文|数学|英语|$)", "g")) || [];
    for (let part of scoped) {
      // Only the matching subject's note can substantiate a separate exercise.
      const supporting = [check.learningNote, ...String(record.event || "").split(/[。！？\n]/)
        .filter(sentence => sentence.includes(name) && !["语文","数学","英语"].some(other => other !== name && sentence.includes(other)))];
      for (const note of supporting.filter(Boolean)) part = part.replaceAll(note.replace(/[。！？]$/, ""), "");
      if (independentActivity(check.homeworkStatus) && /准确|算得.{0,3}准|流利|熟练|正确|已完成|做完|已订正|独立完成/.test(part))
        return "请核对原稿中的「" + part.trim().slice(0,90) + "」，当天的作业去向无法说明这项表现。";
      if (check.homeworkStatus === "未完成" && /作业(?:已|已经|全部|都)完成|作业做完了/.test(part))
        return "当天记录是“未完成”，请核对原稿里的" + name + "作业完成情况。";
    }
  }
  if (knownNotes.some(n=>n.includes("提醒后")) && /主动完成|独立完成/.test(plain))
    return "原稿写了主动或独立完成，当天记录包含“提醒后”，请核对这两处表述。";
  if (!dailyActions(record).length && /(?:建议|下次可以|接下来可以)[^。！？]+/.test(plain))
    return "原稿包含建议，当天记录没有对应的改进事项。请核对建议，或重新生成反馈。";
  return "";
}

export function prepareGrounded(context, rotation, recentText) {
  const {record, draft, operation, style, length} = context;
  const normalized = { homework:"未核实", focus:"未记录", quality:"未记录", attitudes:[], improvements:[], event:"", ...record };
  const rewriting = operation !== "generate";
  const raw = rewriting ? formatParentText(draft) : createFeedback(context.name,
    {record:normalized,date:context.date}, style, false, rotation, length, false, true);
  const notes = [record.event,...Object.values(record.subjectChecks || {}).map(c=>c.learningNote)].filter(Boolean);
  const rows = raw.split(/(\n+)/);
  const facts = [];
  for (let i=0;i<rows.length;i+=2) {
    if (!rows[i]) continue;
    const id = "r" + i;
    const row = rows[i];
    facts.push({id, options:choices(row, notes)});
  }
  const actions = rewriting ? [] : dailyActions(normalized,rotation,recentText);
  return { facts, actions, render(reply) {
    if (!Array.isArray(reply?.lines) || reply.lines.length !== facts.length) throw Error("missing rows");
    const output = [...rows];
    for (const [i,fact] of facts.entries()) {
      const selection=reply.lines[i];
      if (selection?.id !== fact.id || !Number.isInteger(selection.choice) || !fact.options[selection.choice]) throw Error("invalid evidence");
      output[Number(fact.id.slice(1))]=fact.options[selection.choice];
    }
    const action = reply.action;
    if (action !== null && (!Number.isInteger(action) || !actions[action])) throw Error("invalid action");
    return formatParentText([output.join(""), actions[action] && actions[action] + "。"].filter(Boolean).join("\n\n"),context.emoji);
  }};
}

export const groundedPrompt = `你是当天带班的老师，收信人是这个孩子的家长。让家长先看到自己孩子的具体情况，再了解相关作业或需要配合的一件事。用能直接粘贴到一对一微信对话的措辞，避免工作汇报、条目标题和空泛结语。
每行证据属于当天同一学科、同一活动。作业留校、已上交、没布置都不能推断学习表现。
从每行 options 中选择与用户语气、篇幅最贴合的等义措辞，保留具体记录、提醒和所有未完成事项。
润色和调整语气以人工修改为底稿。事实少就写短，温和不等于夸奖。禁止补充成绩、趋势、情绪、用时及表情。
actions 只含有依据的未来动作。有切实帮助时选最具体的一项，否则 action 为 null。纯正向时不要建议。
只返回 JSON 对象 {"lines":[{"id":"对应的行ID","choice":0}],"action":null}。每行原顺序出现一次，选项和动作从0编号，不能输出其他正文。`;
