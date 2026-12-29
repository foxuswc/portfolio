import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlan,moveShot,localShots,shotDuration,shotTimeline} from '../public/plans.js';
test('normalization rejects malformed input and bounds imported fields',() => {
  assert.throws(() => normalizePlan({shots:'bad'}));
  const p = normalizePlan({title:'x'.repeat(100),shots:[{action:'a',camera:'b',reason:'c',duration:5}]});
  assert.equal(p.title.length,80);
  assert.deepEqual(p.shots,[{action:'a',camera:'b',reason:'c',duration:5}]);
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

test('timeline handles fractional and invalid durations',() => {
  assert.equal(shotDuration(-1),5);
  assert.equal(shotDuration(900),5);
  assert.deepEqual(shotTimeline([{duration:2.5},{duration:3},{duration:0}]),
    [{start:0,end:2.5},{start:2.5,end:5.5},{start:5.5,end:10.5}]);
});
