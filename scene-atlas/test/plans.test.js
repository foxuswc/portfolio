import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlan,moveShot,localShots} from '../public/plans.js';
test('normalization rejects malformed input and bounds imported fields',() => {
  assert.throws(() => normalizePlan({shots:'bad'}));
  const p = normalizePlan({title:'x'.repeat(100),shots:[{action:'a',camera:'b',reason:'c'}]});
  assert.equal(p.title.length,80);
  assert.deepEqual(p.shots,[{action:'a',camera:'b',reason:'c'}]);
});
test('reorder preserves shot contents and rejects invalid indexes',() => {
  const a = ['one','two','three'];
  assert.equal(moveShot(a,0,-1),false);
  assert.equal(moveShot(a,1,1),true);
  assert.deepEqual(a,['one','three','two']);
});
test('local generation uses script and selected reference',() => {
  const shots = localShots('雨夜重逢',{relationship:'恋人',emotion:'悲伤'},{title:'告别',desc:'移开视线',camera:'近景'});
  assert.equal(shots.length,3);
  assert.match(shots[0].action,/雨夜重逢/);
  assert.equal(shots[1].action,'移开视线');
});
