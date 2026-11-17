import {it,expect} from 'vitest';
import {blank,initial,key,template,validData} from '../src/domain';
import {weeklySources,sourceFingerprint} from '../src/weekly';
it('学科状态与具体文字持久化并校验，不破坏旧字段',()=>{
 const d=initial(),f=blank(d.students[0].id,'2026-11-17');
 (f.record as any).subjectChecks={chinese:{homeworkStatus:'没有布置该学科作业',learningNote:'阅读练习中能找到依据',inspection:'全部正确'}};
 d.feedbacks[key(f.studentId,f.date)]=f;
 expect(validData(JSON.parse(JSON.stringify(d)))).toBe(true);
 (f.record.subjectChecks!.chinese as any).learningNote='a'.repeat(1001);expect(validData(d)).toBe(false);
});
it('学校状态不推断完成或订正，旧总体与该科检查不混入新记录',()=>{
 const f=blank('virtual','2026-11-17');f.record.homework='全部完成';
 (f.record as any).subjectChecks={math:{homeworkStatus:'作业留在学校',learningNote:'',inspection:'全部正确',correction:'已订正'}};
 const text=template('虚拟学生',f,'自然亲切',false,0,'简短');
 expect(text).toContain('数学');expect(text).toContain('作业留在学校');expect(text).not.toMatch(/全部完成|全部正确|已订正|完成订正/);
});
it('无作业仍保留该科学习观察并进入周反馈来源和指纹',()=>{
 const d=initial(),f=blank(d.students[0].id,'2026-11-17');
 (f.record as any).subjectChecks={english:{homeworkStatus:'没有布置该学科作业',learningNote:'阅读时第二句漏词'}};d.feedbacks[key(f.studentId,f.date)]=f;
 const text=template('虚拟学生',f,'自然亲切',false);expect(text).toContain('没有布置');expect(text).toContain('阅读时第二句漏词');
 const sources=weeklySources(d,f.studentId,'2026-11-16');expect(sources).toHaveLength(1);const fp=sourceFingerprint(sources);
 (f.record.subjectChecks!.english as any).learningNote='阅读已核对';expect(sourceFingerprint(weeklySources(d,f.studentId,'2026-11-16'))).not.toBe(fp);
});
