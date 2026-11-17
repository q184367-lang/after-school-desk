import type {Data} from './domain';
import {isAfterSchool,hasWeeklyFacts} from './weekly';
import {effectiveObservation} from './subject-record';
export interface RecentFeedbackSource {id:string;studentId:string;date:string;content:string;record?:unknown}
export function recentFeedbackSources(data:Pick<Data,'feedbacks'>,studentId:string,date:string):RecentFeedbackSource[]{
 const end=Date.parse(date+'T00:00:00Z');
 const rows=Object.entries(data.feedbacks).filter(([,f])=>{
  const age=(end-Date.parse(f.date+'T00:00:00Z'))/86400000;
  return f.studentId===studentId&&isAfterSchool(f)&&age>0&&age<=30&&hasWeeklyFacts(f.generatedFrom&&f.generatedFrom!==JSON.stringify(f.record)?'':f.text,f.record);
 }).sort(([,a],[,b])=>b.date.localeCompare(a.date));
 const seen=new Set<string>();
 return rows.filter(([,f])=>{if(seen.has(f.date))return false;seen.add(f.date);return true}).slice(0,7).map(([id,f])=>({id,studentId,date:f.date,content:(f.generatedFrom&&f.generatedFrom!==JSON.stringify(f.record)?'':f.text).slice(0,600),record:effectiveObservation(f.record)}));
}
