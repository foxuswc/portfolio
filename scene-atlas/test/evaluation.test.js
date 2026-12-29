import test from 'node:test';
import assert from 'node:assert/strict';
import {rankingMetrics,evaluateCase,summarizeCases,keywordRank} from '../public/evaluation.js';
const refs=[
  {id:0,title:'告别',desc:'悲伤地沉默',camera:'中景',tags:['恋人']},
  {id:1,title:'克制',desc:'强忍愤怒',camera:'近景',tags:['夫妻']},
  {id:2,title:'争执',desc:'公开争吵',camera:'中景',tags:['愤怒']}
];
test('precision, recall and reciprocal rank use explicit gold labels',()=>{
  assert.deepEqual(rankingMetrics([0,1,2],[1,2],2),{precision:0.5,recall:0.5,rr:0.5});
  assert.equal(rankingMetrics([0],[],3).recall,null);
  assert.throws(()=>rankingMetrics([],[],0));
});
test('comparison uses same corpus and excludes missing gold labels',()=>{
  assert.equal(keywordRank(refs,{emotion:'愤怒'})[0].id,1);
  const r=evaluateCase({intent:{emotion:'平静'},relevant:[1,99]},refs);
  assert.equal(r.missing,1);assert.equal(r.matchedIds[0],1);
  assert.equal(evaluateCase({relevant:[99]},refs),null);
});
test('summary does not count unrecorded adoption or time',()=>{
  const s=summarizeCases([{intent:{emotion:'克制'},relevant:[1],adopted:true,seconds:12},
    {intent:{},relevant:[0],adopted:null,seconds:null}],refs);
  assert.equal(s.count,2);assert.equal(s.adoption,1);assert.equal(s.decisions,1);assert.equal(s.seconds,12);
});
