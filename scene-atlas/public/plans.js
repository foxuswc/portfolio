export const DRAFT_KEY = 'sa-draft-v1';
export const PLANS_KEY = 'sa-plans-v1';
const text = (v,max) => typeof v === 'string' ? v.slice(0,max) : '';
export function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.shots) || raw.shots.length > 100) throw Error('方案格式不正确');
  const intent = {};
  for (const k of ['relationship','emotion','performance','constraint','camera']) intent[k] = text(raw.intent?.[k],300);
  const ref = raw.reference && typeof raw.reference === 'object' ? raw.reference : null;
  return {
    version:1, title:text(raw.title,80) || '未命名分镜', script:text(raw.script,6000), intent,
    referenceId: typeof raw.referenceId === 'string' || Number.isInteger(raw.referenceId) ? raw.referenceId : null,
    reference:ref ? {title:text(ref.title,80),camera:text(ref.camera,80),start:Number.isFinite(ref.start)?ref.start:null,end:Number.isFinite(ref.end)?ref.end:null} : null,
    shots:raw.shots.map(s => ({action:text(s?.action,2000),camera:text(s?.camera,200),reason:text(s?.reason,2000),duration:shotDuration(s?.duration)}))
  };
}
export function moveShot(shots,index,offset) {
  const target = index + offset;
  if (!Number.isInteger(index) || !Number.isInteger(target) || index < 0 || index >= shots.length || target < 0 || target >= shots.length) return false;
  [shots[index],shots[target]] = [shots[target],shots[index]];
  return true;
}
export function localShots(script,intent,ref) {
  const scene = script.trim().slice(0,160);
  return [
    {action:'建立场景与人物位置。' + (scene ? ' 场景：' + scene : ''),camera:'双人中景',reason:'先交代' + (intent.relationship || '人物') + '关系与空间。'},
    {action:ref.desc,camera:ref.camera,reason:'借鉴「' + ref.title + '」的表演节奏，结合' + (intent.emotion || '场景情绪') + '调整。'},
    {action:'呈现对方反应，保留适当停顿。',camera:'反应近景',reason:'承接' + (intent.performance || '表演动作') + '，检查情绪衔接。'}
  ];
}

export function shotDuration(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0.5 && n <= 600 ? Math.round(n*10)/10 : 5;
}
export function shotTimeline(shots) {
  let end=0;
  return shots.map(s => {const start=end;end=Math.round((end+shotDuration(s.duration))*10)/10;return {start,end};});
}
