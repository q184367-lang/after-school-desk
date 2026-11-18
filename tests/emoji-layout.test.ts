import {it,expect} from 'vitest';
import {blank,template} from '../src/domain';
import {formatParentText} from '../src/text-format';
it('关闭表情清除科目、组合、旗帜、肤色及键帽，保留事实数字',()=>{
 const text=formatParentText('📖 语文：第3题需订正。👨‍👩‍👧👍🏽🇨🇳1️⃣',false);
 expect(text).toContain('第3题需订正');expect(text).not.toMatch(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u200d|\u20e3/gu);
});
it('开启后一个文末图标，移除警告和情绪性图标',()=>{
 const text=formatParentText('📝 今天作业完成。📖 语文。🌱 英语。❌⚠️😡👏🌟',true);
 expect([...text.matchAll(/\p{Extended_Pictographic}/gu)]).toHaveLength(1);expect(text.endsWith("📝")).toBe(true);expect(text).not.toMatch(/[❌⚠😡👏🌟]/u);
});
it('本地反馈默认无表情、不强制问候，小量事实只用一段',()=>{
 const f=blank('virtual','2026-11-17');f.record.homework='全部完成';f.record.handwriting='基本工整';
 const text=template('虚拟学生',f,'自然亲切',false,0,'简短');
 expect(text).not.toContain('家长您好');expect(text).not.toMatch(/\p{Extended_Pictographic}/u);expect(text).not.toContain('\n\n');
});
