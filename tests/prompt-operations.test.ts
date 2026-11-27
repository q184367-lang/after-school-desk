import {it,expect,vi,afterEach} from 'vitest';
// @ts-expect-error service module
import {generateDaily} from '../server/ai.mjs';
const env={AI_API_KEY:'virtual',AI_BASE_URL:'https://example.invalid/v1',AI_MODEL:'qwen-flash'};
afterEach(()=>vi.unstubAllGlobals());
it('语气调整传入当前人工文案、任务与长度，不传入内部积分',async()=>{
 let sent:any;
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{sent=JSON.parse(init.body);return Response.json({choices:[{message:{content:'今天作业全部完成。'}}]})}));
 const result=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成',scores:10},text:'今天作业都做完了。'},operation:'restyle',style:'温和鼓励',length:'简短',emoji:false},env);
 expect(result.body.source).toBe('ai');const context=JSON.parse(sent.messages[1].content);expect(context.operation).toBe('restyle');expect(context.draft).toBe('今天作业都做完了。');expect(JSON.stringify(sent)).not.toContain('scores');expect(sent.messages[0].content).toContain('保留');
});
it('润色仍以当前文本为底稿，提示词含人工修改保护和少套话规则',async()=>{
 let sent:any;vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{sent=JSON.parse(init.body);return Response.json({choices:[{message:{content:'今天作业全部完成。'}}]})}));
 const result=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'},text:'今天作业都做完了。'},operation:'polish',style:'自然亲切',emoji:false},env);
 expect(result.body.source).toBe('ai');expect(sent.messages[0].content).toContain('人工修改');expect(sent.messages[0].content).toContain('整体表现良好');expect(JSON.parse(sent.messages[1].content).draft).toBe('今天作业都做完了。');
});
it('日常微信、简短清楚与事件优先规则会进入实际模型请求',async()=>{
 let sent:any;vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{sent=JSON.parse(init.body);return Response.json({choices:[{message:{content:'今天作业全部完成。'}}]})}));
 await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'}},operation:'generate',style:'自然亲切',emoji:false},env);
 const prompt=sent.messages[0].content;expect(prompt).toContain('日常微信型');expect(prompt).toContain('简短清楚型');expect(prompt).toContain('具体事情型');expect(prompt).toContain('不固定开头和结尾');
});
it('遗漏事实重试提供具体缺失项与认可措辞，不再要求省略已选建议',async()=>{
 const calls:any[]=[];vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{const sent=JSON.parse(init.body);calls.push(sent);return Response.json({choices:[{message:{content:calls.length===1?'今天作业全部完成。':'今天作业全部完成。建议做完后留一点时间自己检查，动笔前把题目要求读完整。'}}]})}));
 const r=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成',improvements:['检查习惯','审题习惯']}},operation:'generate',style:'自然亲切',emoji:false},env);
 expect(r.body.source).toBe('ai');const retry=JSON.parse(calls[1].messages[1].content);expect(retry.missingFacts.map((v:any)=>v.label)).toEqual(['检查习惯','审题习惯']);expect(retry.missingFacts[0].wording).toContain('做完后留一点时间自己检查');expect(calls[1].messages[0].content).not.toContain('省略可选的建议');
});
it('两次自然改写仍遗漏时，只补回已选事实再校验，不丢弃整篇AI文案',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({choices:[{message:{content:'今天作业全部完成。'}}]})));
 const r=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成',handwriting:'基本工整',improvements:['检查习惯','审题习惯']}},operation:'generate',style:'自然亲切',emoji:false},env);
 expect(r.body.source).toBe('ai');expect(r.body.text).toContain('今天作业全部完成。');expect(r.body.text).toContain('书写基本工整');expect(r.body.text).toContain('做完后留一点时间自己检查');expect(r.body.text).toContain('动笔前把题目要求读完整');expect(r.body.factsRestored).toBe(true);
});
it('AI建议计划避开当前原句，重新生成会轮换具体行动',async()=>{
 const plans:any[]=[];vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{plans.push(JSON.parse(JSON.parse(init.body).messages[1].content).suggestionPlan);return Response.json({choices:[{message:{content:'建议：做完后留一点时间自己检查。'}}]})}));
 for(const generationCount of [0,1,2]) await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{improvements:['检查习惯']},generationCount},operation:'generate',style:'自然亲切',emoji:false},env);
 expect(new Set(plans.slice(0,3).map(p=>p[0].wording)).size).toBe(3);
 await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{improvements:['检查习惯']},text:'建议：做完后留一点时间自己检查。'},operation:'restyle',style:'自然亲切',emoji:false},env);
 expect(plans.at(-1)[0].wording).not.toBe('做完后留一点时间自己检查');
});
it('不同语气仅注入专属风格契约，且按操作区分温度并传递避开开头',async()=>{
 const calls:any[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
   const body=JSON.parse(init.body);calls.push(body);
   return Response.json({choices:[{message:{content:'今日作业全部完成。'}}]});
 }));
 await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'}},operation:'generate',style:'简洁专业',length:'简短',emoji:false},env);
 await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'},text:'今天作业都做完了。'},operation:'polish',style:'温和鼓励',length:'详细',emoji:false},env);
 await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'},text:'今天作业都做完了。'},operation:'restyle',style:'自然亲切',length:'简短',emoji:false},env);
 expect(calls[0].temperature).toBe(0.35);
 expect(calls[0].messages[0].content).toContain('本次目标语气【简洁专业】');
 expect(calls[0].messages[0].content).not.toContain('本次目标语气【自然亲切】');
 expect(calls[0].messages[0].content).not.toContain('本次目标语气【温和鼓励】');
 expect(calls[1].temperature).toBe(0.45);
 expect(calls[1].messages[0].content).toContain('本次目标语气【温和鼓励】');
 expect(calls[2].temperature).toBe(0.55);
 expect(calls[2].messages[0].content).toContain('本次目标语气【自然亲切】');
 const restyleInput=JSON.parse(calls[2].messages[1].content);
 expect(restyleInput.openingAngle).toContain('切入角度');
 expect(restyleInput.avoidOpening).toBe('今天作业都做完了。');
});
it('切换语气时若原样吐回或混入禁用口语词，自动带纠偏指令重试一次',async()=>{
 const calls:any[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
   const body=JSON.parse(init.body);calls.push(body);
   return Response.json({choices:[{message:{content:calls.length===1?'今天作业都做完了，不妨慢慢检查哦。':'今日作业全部完成。'}}]});
 }));
 const r=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'},text:'今天作业都做完了。'},operation:'restyle',style:'简洁专业',length:'简短',emoji:false},env);
 expect(calls).toHaveLength(2);
 expect(calls[1].messages[0].content).toContain('与原稿句式过于雷同或混入了非目标语气的词');
 expect(r.body.text).toBe('今日作业全部完成。');
});
it('一句话精修 refine 把老师指令传入上下文并守住事实核对',async()=>{
 let sent:any;
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
   sent=JSON.parse(init.body);
   return Response.json({choices:[{message:{content:'今天的作业都完成了，写字也基本工整。'}}]});
 }));
 const r=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成',handwriting:'基本工整'},text:'今日作业已完成，书写基本工整。'},operation:'refine',instruction:'语气再亲切一点',style:'自然亲切',length:'简短',emoji:false},env);
 expect(r.body.source).toBe('ai');
 expect(sent.messages[0].content).toContain('refineInstruction');
 expect(JSON.parse(sent.messages[1].content).refineInstruction).toBe('语气再亲切一点');
 const invalid=await generateDaily({name:'虚拟学生',feedback:{date:'2026-11-17',record:{homework:'全部完成'},text:'今日作业已完成。'},operation:'refine',instruction:'',style:'自然亲切',length:'简短',emoji:false},env);
 expect(invalid.status).toBe(400);
});
