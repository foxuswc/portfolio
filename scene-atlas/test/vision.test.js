import test from 'node:test';
import assert from 'node:assert/strict';
import {authorized,validateFrames,normalizeAnalysis,analyzeFrames} from '../vision.js';
import {frameTimes} from '../public/frames.js';
const frames = [{time:1,image:'data:image/jpeg;base64,YQ=='},{time:2,image:'data:image/jpeg;base64,Yg=='}];
test('access requires a configured strong token',() => {
  assert.equal(authorized('Bearer abc','abc'),false);
  assert.equal(authorized('Bearer 1234567890123456','1234567890123456'),true);
  assert.equal(authorized('Bearer wrong','1234567890123456'),false);
});
test('rejects invalid frames and samples in chronological order',() => {
  assert.equal(validateFrames(frames).length,2);
  assert.throws(() => validateFrames([frames[1],frames[0]]));
  assert.throws(() => validateFrames([{time:0,image:'https://example.com'},frames[1]]));
  const times=frameTimes(10,20);
  assert.equal(times.length,4); assert.ok(times[0]>10 && times[3]<20);
  assert.throws(() => frameTimes(5,3));
});
test('vision request uses image inputs and maps observations to real timestamps',async () => {
  let request;
  const result=await analyzeFrames({frames},{key:'test',fetcher:async (url,opts) => {
    request={url,body:JSON.parse(opts.body)};
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({
      title:'对视',tags:['近景'],description:'人物侧脸',camera:'近景',
      observations:[{frame:1,description:'转向镜头'}],uncertainty:'无法判断声音'
    })}}]})};
  }});
  assert.match(request.url,/chat\/completions/);
  assert.equal(request.body.messages[0].content.filter(c=>c.type==='image_url').length,2);
  assert.equal(result.observations[0].time,2);
});
test('rejects incomplete model output',() => {
  assert.throws(()=>normalizeAnalysis({description:'',tags:[]},frames));
});
