import {rankReferences} from './search.js';
export function keywordRank(refs,intent) {
  const words=[...new Set(Object.values(intent || {}).filter(v=>typeof v==='string')
    .flatMap(v=>v.toLowerCase().split(/[、，,。；;\s/]+/)).filter(w=>w.length>=2))];
  return refs.map(ref=>{
    const text=[ref.title,ref.desc,ref.camera,...ref.tags].join(' ').toLowerCase();
    return {ref,score:words.reduce((n,w)=>n+Number(text.includes(w)),0)};
  }).sort((a,b)=>b.score-a.score).map(x=>x.ref);
}
export function rankingMetrics(ids,relevant,k=3) {
  if (!Number.isInteger(k) || k<1) throw Error('k must be positive');
  const gold=new Set(relevant), top=ids.slice(0,k), hits=top.filter(id=>gold.has(id)).length;
  const first=ids.findIndex(id=>gold.has(id));
  return {precision:hits/k,recall:gold.size ? hits/gold.size : null,rr:first<0 ? 0 : 1/(first+1)};
}
export function evaluateCase(test,refs,k=3) {
  const available=new Set(refs.map(r=>r.id));
  const relevant=(test.relevant || []).filter(id=>available.has(id));
  if (!relevant.length) return null;
  const keyword=keywordRank(refs,test.intent).map(r=>r.id);
  const matched=rankReferences(refs,test.intent).map(x=>x.ref.id);
  return {keyword:rankingMetrics(keyword,relevant,k),matched:rankingMetrics(matched,relevant,k),
    missing:(test.relevant || []).length-relevant.length,keywordIds:keyword.slice(0,k),matchedIds:matched.slice(0,k)};
}
export function summarizeCases(cases,refs,k=3) {
  const evaluated=cases.map(c=>evaluateCase(c,refs,k)).filter(Boolean);
  const mean=(group,key)=>evaluated.length ? evaluated.reduce((n,r)=>n+r[group][key],0)/evaluated.length : null;
  const decisions=cases.filter(c=>typeof c.adopted==='boolean');
  const times=cases.map(c=>c.seconds).filter(n=>Number.isFinite(n)&&n>0);
  return {count:evaluated.length,total:cases.length,
    keyword:{precision:mean('keyword','precision'),recall:mean('keyword','recall'),rr:mean('keyword','rr')},
    matched:{precision:mean('matched','precision'),recall:mean('matched','recall'),rr:mean('matched','rr')},
    adoption:decisions.length ? decisions.filter(c=>c.adopted).length/decisions.length : null,
    decisions:decisions.length,seconds:times.length ? times.reduce((a,b)=>a+b,0)/times.length : null};
}

export function exportEvaluation(cases) {
  return {format:'scene-atlas-evaluation',version:1,cases};
}
export function importEvaluation(data) {
  if (!data || data.format!=='scene-atlas-evaluation' || data.version!==1 ||
      !Array.isArray(data.cases) || data.cases.length>1000) throw Error('评估文件格式不正确');
  const ids=new Set();
  return data.cases.map(c=>{
    if (!c || typeof c.id!=='string' || !c.id || c.id.length>100 || ids.has(c.id) ||
        typeof c.name!=='string' || !c.name.trim() || c.name.length>80 ||
        typeof c.description!=='string' || c.description.length>1000 ||
        !c.intent || typeof c.intent!=='object' || Array.isArray(c.intent) ||
        !Array.isArray(c.relevant) || !c.relevant.length || c.relevant.length>500 ||
        c.relevant.some(id=>!(typeof id==='string' && id.length<=100) && !(Number.isInteger(id) && id>=0)))
      throw Error('案例数据不完整或编号重复');
    ids.add(c.id);
    const intent=Object.fromEntries(['relationship','emotion','performance','constraint','camera']
      .map(k=>[k,typeof c.intent[k]==='string'?c.intent[k].slice(0,1000):'']));
    return {id:c.id,name:c.name,description:c.description,intent,relevant:[...new Set(c.relevant)],
      adopted:typeof c.adopted==='boolean'?c.adopted:null,
      seconds:Number.isFinite(c.seconds)&&c.seconds>0&&c.seconds<=86400?c.seconds:null};
  });
}
