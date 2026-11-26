import { expect, it, vi, afterEach } from "vitest";
import {blank,template} from "../src/domain";
// @ts-expect-error JS service
import {generateDaily} from "../server/ai.mjs";
const f=blank("virtual","2026-11-18");
f.record.subjectChecks={math:{homeworkStatus:"作业留在学校",learningNote:"另外做了口算练习"}};
f.record.details={math:["计算较准确"]};
afterEach(()=>vi.unstubAllGlobals());
it("留校和独立练习不能证明计算准确，保留老师勾选",()=>{
 const text=template("虚拟学生",f,"温和鼓励",true);
 expect(text).toContain("数学：作业留在学校");
 expect(text).toContain("另外做了口算练习");
 expect(text).not.toMatch(/准确|建议|📖/);
 expect(f.record.details?.math).toEqual(["计算较准确"]);
});
it("正向记录不能收到无依据的检查建议或评价",async()=>{
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({choices:[{message:{content:"数学作业留在学校，计算较准确。另外做了口算练习。下次可以在动笔前看清题意。"}}]})));
 const r=await generateDaily({name:"虚拟学生",feedback:f,style:"自然亲切"}, {AI_API_KEY:"test",AI_BASE_URL:"https://example.invalid"});
 expect(r.body.text).not.toMatch(/准确|题意/);
});
it.each(["polish","restyle"])("原稿把作业去向写成表现时保留原文并说明冲突 %s",async operation=>{
 const text="数学作业留在学校，计算比较准确。";
 const r=await generateDaily({name:"虚拟",feedback:{...f,text},style:"温和鼓励",operation},{AI_API_KEY:"virtual",AI_BASE_URL:"https://example.invalid"});
 expect(r.body.text).toBe(text);expect(r.body.reviewNote).toContain("计算比较准确");
});
it.each(["没有布置该学科作业","作业在学校已上交"] as const)("保留独立练习的明确结果 %s",status=>{
 const record={...f.record,subjectChecks:{math:{homeworkStatus:status,learningNote:"另外的口算练习中，计算比较准确。"}}};
 const text=template("虚拟学生",{...f,record},"自然亲切",false);
 expect(text.match(/准确/g)).toHaveLength(1);expect(text).toContain("另外的口算练习中，计算比较准确。");
});
it("语文学科的观察不用于评价数学，不因待办附加表情",()=>{
 const record={...f.record,subjectChecks:{...f.record.subjectChecks,chinese:{homeworkStatus:"未完成" as const,learningNote:"朗读比较流利"}}};
 const text=template("虚拟学生",{...f,record},"自然亲切",true);
 expect(text).not.toContain("准确");expect(text).not.toContain("📝");expect(text).toContain("语文：作业未完成，朗读比较流利");
});
it("跨行的无依据评价也提示核对",async()=>{
 const text="数学作业留在学校。\n计算较准确。";
 const r=await generateDaily({name:"虚拟",feedback:{...f,text},style:"自然亲切",operation:"polish"},{AI_API_KEY:"virtual",AI_BASE_URL:"https://example.invalid"});
 expect(r.body.reason).toBe("DRAFT_CONFLICT");
});
it("真实活动和评价仍可润色，老师手写的题号和提醒必须保留", async()=>{
 const note="晚托口算第3题在提醒后改对了。";
 const record={...f.record,subjectChecks:{math:{homeworkStatus:"作业留在学校" as const,learningNote:note}}};
 const text="数学作业留在学校。"+note;
 vi.stubGlobal("fetch",vi.fn(async()=>Response.json({choices:[{message:{content:JSON.stringify({lines:[{id:"r0",choice:0}],action:null})}}]})));
 const r=await generateDaily({name:"虚拟",feedback:{...f,text,record},style:"温和鼓励",operation:"restyle"},{AI_API_KEY:"virtual",AI_BASE_URL:"https://example.invalid"});
 expect(r.body.source).toBe("ai");expect(r.body.text).toContain(note);
});
it("家长微信分科独立成行，用孩子的具体情况开头，学校去向单独保留",()=>{
 const message=template("小禾",{...f,record:{...f.record,event:"读第二段时停下来查了一个字。",subjectChecks:{chinese:{homeworkStatus:"已完成"},english:{homeworkStatus:"已完成"},math:{homeworkStatus:"作业留在学校"}}}},"自然亲切",false,0,"详细",true);
 expect(message).toMatch(/^小禾家长您好，读第二段/);
 expect(message).toContain("语文：作业已完成。");
 expect(message).toContain("数学：作业留在学校。");
 expect(message).toContain("英语：作业已完成。");
 expect(message).not.toContain("计算较准确");
});
