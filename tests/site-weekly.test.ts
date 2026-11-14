import { afterEach, expect, it, vi } from 'vitest';
// @ts-expect-error Worker boundary
import { handleSiteApi } from '../server/site-api.mjs';
const env = { AI_API_KEY:'test-secret', AI_BASE_URL:'https://example.invalid/v1', AI_MODEL:'qwen-flash' };
const source = { studentId:'demo', id:'1', date:'2026-11-10', content:'', record:{event:'完成作业', score:99}, updatedAt:'2026-11-10' };
const data = {studentId:'demo',name:'虚拟同学',weekStart:'2026-11-09',days:[source],remark:'',style:'自然亲切',emoji:false};
const req = (body: unknown) => new Request('https://desk.example/api/site-weekly',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
afterEach(()=>vi.restoreAllMocks());
it('线上周反馈使用 AI 且不传内部积分', async()=>{ const mock=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({choices:[{message:{content:'虚拟同学家长您好，本次记录显示孩子完成了作业。'}}]})); const res=await handleSiteApi(req(data),env); expect(res.status).toBe(200); expect(await res.json()).toMatchObject({method:'ai'}); expect(String(mock.mock.calls[0][1]?.body)).not.toContain('score'); });
it('拒绝错误学生、跨周日期与空记录', async()=>{ for(const day of [{...source,studentId:'other'},{...source,date:'2026-11-01'},{...source,record:{},content:''}]) expect((await handleSiteApi(req({...data,days:[day]}),env)).status).toBe(400); });
it('AI 故障返回明确错误而不是伪造结果',async()=>{vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response('',{status:503})); expect((await handleSiteApi(req(data),env)).status).toBe(502)});
