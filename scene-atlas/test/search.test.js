import test from 'node:test';
import assert from 'node:assert/strict';
import {rankReferences} from '../public/search.js';
const refs = [
  {id:1,title:'人前压住怒意',desc:'视线移开，强忍愤怒',camera:'面部近景',tags:['克制','夫妻']},
  {id:2,title:'告别时的沉默',desc:'两人伤心地移开目光',camera:'双人中景',tags:['悲伤','恋人']}
];
test('ranks matching emotional intent first with an explanation',() => {
  const result = rankReferences(refs,{emotion:'平静，强忍'});
  assert.equal(result[0].ref.id,1);
  assert.ok(result[0].matches.includes('克制'));
});
test('search supports synonyms and empty results',() => {
  assert.equal(rankReferences(refs,{},'离别')[0].ref.id,2);
  assert.equal(rankReferences(refs,{},'完全无关').length,0);
});
test('empty intent preserves original order',() => {
  assert.deepEqual(rankReferences(refs,{}).map(x=>x.ref.id),[1,2]);
});
