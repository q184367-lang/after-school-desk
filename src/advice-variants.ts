// All alternatives are future actions, never claims about observed behaviour.
export const adviceVariants: Record<string, string[]> = {
  书写规范: ['留意字的大小和排列', '写完一行后看一看字的大小是否一致', '动笔时给每个字留出合适的间距'],
  检查习惯: ['做完后留一点时间自己检查', '完成后按题目顺序回看有没有漏题', '写完先自己核对一遍，再交给老师检查'],
  时间安排: ['把任务分成小段，按顺序完成', '开始前先选好要完成的一小项任务，做完再接着下一项', '把待完成的内容排好先后顺序，再逐项推进'],
  独立思考: ['遇到问题先试着自己想一想', '遇到难题先说说已经看懂的部分，再请老师帮忙', '先尝试写出自己的思路，再一起核对'],
  审题习惯: ['动笔前把题目要求读完整', '先圈出题目条件和问题，再开始作答', '答完后对照题目要求，看是否每一问都回答了'],
  计算准确: ['算完后再核对一次结果', '计算时把中间步骤写清楚，再逐步核对', '做完后按原来的计算过程重新验一遍'],
  朗读习惯: ['每天留一点时间开口朗读', '朗读时先把一句读完整，再接着读下一句', '读完一段后回看有没有漏字，再试着读一遍'],
  背诵巩固: ['把背诵任务分成小段反复巩固', '先熟读一小段，再合上书试着背出来', '背完后对照原文，找出卡住的地方再练习'],
  错题回顾: ['回头再做一遍当天的错题', '订正后先说清错在哪里，再独立重做一次', '回看订正过的题目，核对解题步骤是否理解'],
  握笔姿势: ['留意握笔姿势', '开始书写前先检查手指的握笔位置', '书写间隙停下来调整一下握笔姿势'],
  课堂规则: ['继续练习遵守课堂规则', '开始任务前先明确这一段需要遵守的课堂要求', '需要交流时先示意老师，再开口表达'],
  整理物品: ['离开前检查并整理好自己的物品', '收书包时按作业和学习用品逐项核对', '结束学习后把物品放回固定位置，再检查桌面'],
};
export function chooseAdvice(label: string, variant = 0, avoid = '') {
  const options = adviceVariants[label];
  if (!options) return `关注${label}`;
  const start = ((variant % options.length) + options.length) % options.length;
  for(let i=0;i<options.length;i++) {
    const phrase = options[(start+i)%options.length];
    if(!avoid.includes(phrase)) return phrase;
  }
  return options[start];
}
