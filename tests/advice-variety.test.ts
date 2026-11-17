import {expect,it} from 'vitest';
import {blank,template} from '../src/domain';
// @ts-expect-error service module
import {acceptDailyFeedback} from '../server/fact-check.mjs';
it('同一关注项重新生成有不同可执行建议，同时校验接受这些表达',()=>{
 const f=blank('virtual','2026-11-17');f.record.improvements=['检查习惯','审题习惯'];
 const texts=[0,1,2].map(v=>template('虚拟学生',f,'自然亲切',false,v,'简短'));
 expect(new Set(texts).size).toBe(3);
 for(const text of texts)expect(acceptDailyFeedback(text,'虚拟学生',f.record)).toBe(true);
});
it('没有勾选关注项时不为了变化补造建议',()=>{
 const f=blank('virtual','2026-11-17');f.record.homework='全部完成';
 for(const v of [0,1,2])expect(template('虚拟学生',f,'自然亲切',false,v,'简短')).not.toMatch(/建议|可以试/);
});
it('各类关注项的不同做法均能通过事实校验',async()=>{
 const {adviceVariants}=await import('../src/advice-variants');
 for(const [label,options] of Object.entries(adviceVariants)){
   const f=blank('virtual','2026-11-17');f.record.improvements=[label];
   for(const phrase of options)expect(acceptDailyFeedback(`建议：${phrase}。`,'虚拟学生',f.record),`${label}: ${phrase}`).toBe(true);
 }
});
