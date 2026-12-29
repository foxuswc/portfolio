import {evaluateCase,summarizeCases,exportEvaluation,importEvaluation} from './evaluation.js';
import {sampleFrames} from './frames.js';
import {DRAFT_KEY,PLANS_KEY,normalizePlan,moveShot,localShots,shotDuration,shotTimeline} from './plans.js';
import {rankReferences} from './search.js';
import {listClips,putClip,deleteClip,timeLabel,captureFrame} from './media.js';
import {stills} from './stills.js';
const $ = id => document.getElementById(id);
const refs = [
  {id:0,title:'人前压住怒意',tags:['克制','夫妻','近景'],desc:'听到隐瞒后先停住，视线移向旁人，再低声继续对话。',camera:'固定面部近景'},
  {id:1,title:'告别时的沉默',tags:['悲伤','恋人','停顿'],desc:'两人短暂对视，一方吸气后移开视线，用停顿表达难过。',camera:'双人中景'},
  {id:2,title:'试探中的关系冲突',tags:['试探','对话','过肩'],desc:'一方追问，另一方避开目光，回答前停顿，拉开人物距离。',camera:'过肩镜头'},
  {id:3,title:'从怀疑到确认',tags:['震惊','转折','近景'],desc:'角色听完消息后短暂停顿，眉眼变化，再缓慢转向对方。',camera:'中景推进至近景'},
  {id:4,title:'公开争执',tags:['愤怒','争吵','冲突'],desc:'两人提高音量交替说话，身体前倾，反应镜头突出冲突。',camera:'双人中景'},
  {id:5,title:'长辈的担忧',tags:['亲子','担忧','动作'],desc:'长辈欲言又止，手指轻敲桌面，最终放缓语速询问。',camera:'手部特写转中景'}
];
const fields = {relationship:'人物关系',emotion:'情绪变化',performance:'表演要求',constraint:'场景限制',camera:'镜头建议'};
let currentPlanId = null, draftTimer, aiToken = '', textConsent = false;
let vision = false;
let ai = false, featured = 0, shots = [], selected = null, compare = [], favorites = [], page = 'workspace';
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(text, cls, fn) {
  const b = node('button', text, cls);
  b.type = 'button'; b.onclick = fn; return b;
}
function message(text) { $('status').textContent = text; }
function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { message('浏览器存储不可用。'); return false; }
}
favorites = readStorage('sa-favorites', []);
if (!Array.isArray(favorites)) favorites = [];
function imageFor(r) {
  const img = node('img'); img.src = r.thumb || stills[r.id]; img.alt = r.title + (r.local ? ' · 视频画面' : ' · AI 场景示意'); return img;
}
function localParse(s) {
  const pick = (rules, fallback) => rules.filter(([re]) => re.test(s)).map(([,v]) => v).join('、') || fallback;
  return {
    relationship:pick([[/丈夫|妻子|夫妻/,'夫妻'],[/男友|女友|恋人/,'恋人'],[/孩子|父亲|母亲|亲子/,'亲子']],'待确认'),
    emotion:pick([[/愤怒|生气|怒/,'愤怒'],[/克制|强忍|平静/,'克制'],[/难过|悲伤|告别/,'悲伤'],[/怀疑|隐瞒|试探/,'怀疑']],'待确认'),
    performance:pick([[/眼神|目光|视线/,'视线变化'],[/停顿|沉默/,'停顿'],[/动作/,'动作变化']],'自然表达'),
    constraint:/孩子|旁人|人前/.test(s) ? '第三人在场' : '待确认',
    camera:/近景|特写/.test(s) ? '近景或特写' : '建议近景与反应镜头'
  };
}
function showFields(data) {
  $('fields').replaceChildren();
  for (const [key,label] of Object.entries(fields)) {
    const l = node('label', label), input = node('input');
    input.id = 'f-' + key; l.htmlFor = input.id;
    input.value = typeof data[key] === 'string' ? data[key] : '';
    input.oninput = queueDraft;
    $('fields').append(l,input);
  }
}
function currentFields() {
  return Object.fromEntries(Object.keys(fields).map(k => [k,$('f-' + k)?.value || '']));
}
async function assist(task, reference = '') {
  if (!ai) return null;
  const token = textConsent && aiToken ? aiToken : await authorizeAI('text');
  if (!token) return null;
  textConsent = true;
  try {
    const r = await fetch('/api/assist',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},body:JSON.stringify({task,script:$('script').value,reference})});
    if (!r.ok) throw Error();
    return await r.json();
  } catch { message('AI 服务暂不可用，已使用本地规则。'); return null; }
}
function navigate(next) {
  page = next;
  $('workspace').hidden = next !== 'workspace';
  $('board').hidden = next !== 'board';
  $('saved').hidden = next !== 'saved';
  $('evaluation').hidden = next !== 'evaluation';
  $('page-title').textContent = {workspace:'创作参考工作台',board:'分镜方案',saved:'参考收藏夹',evaluation:'检索效果评估'}[next];
  $('page-sub').textContent = {workspace:'从剧本意图出发，探索表演与镜头参考。',board:'编辑镜头动作、景别和参考依据，保存你的创作方案。',saved:'集中查看收藏的参考与本机保存的方案。',evaluation:'记录人工判断，比较不同检索方式的表现。'}[next];
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active',b.dataset.page === next));
  $('compare').hidden = next !== 'workspace' || !compare.length;
  if (next === 'board') renderBoard();
  if (next === 'saved') renderSaved();
  if (next === 'evaluation') renderEvaluation();
  message(''); window.scrollTo({top:0,behavior:'smooth'});
}
function updateCounts() {
  $('fav-count').textContent = favorites.length;
  $('board-count').textContent = shots.length;
}
function toggleFavorite(id) {
  favorites = favorites.includes(id) ? favorites.filter(x => x !== id) : [...favorites,id];
  writeStorage('sa-favorites',favorites); updateCounts(); renderCards();
  if (page === 'saved') renderSaved();
}
function toggleCompare(id) {
  if (compare.includes(id)) compare = compare.filter(x => x !== id);
  else if (compare.length < 2) compare.push(id);
  else { message('最多对比两条参考，请先移除一条。'); return; }
  renderCards(); updateCompare();
}
function updateCompare() {
  $('compare').hidden = page !== 'workspace' || !compare.length;
  $('compare-label').textContent = '已选 ' + compare.length + ' / 2 条对比';
  $('compare-open').disabled = compare.length !== 2;
}
function renderFeature() {
  const r = refs.find(x => x.id === featured);
  const wrap = node('div',null,'feature');
  wrap.append(imageFor(r));
  const top = node('div',null,'feature-top');
  top.append(node('span',r.local ? '本地视频' : '精选参考','pill'),node('span',r.local ? timeLabel(r.start) + ' – ' + timeLabel(r.end) : 'AI 场景示意','pill'));
  const content = node('div',null,'feature-content'), copy = node('div');
  copy.append(node('div',r.camera + '  /  ' + r.tags.slice(0,2).join(' · '),'eyebrow'),node('h3',r.title),node('p',r.desc));
  const reasons = matchReasons(r);
  if (reasons.length) copy.append(node('p','匹配要素 · ' + reasons.slice(0,4).join(' / '),'match-reasons'));
  const actions = node('div',null,'feature-actions');
  actions.append(button(compare.includes(r.id) ? '移出对比' : '加入对比','outline',() => {toggleCompare(r.id); renderFeature();}),
    button('生成分镜 ↗','primary',() => generate(r)));
  if (r.local) {
    actions.prepend(button('播放片段','outline',() => previewClip(r)));
    if (vision) actions.prepend(button('AI 分析','outline',() => analyzeClip(r.url,r.start,r.end,async result => {
      const updated = {...r,title:result.title || r.title,tags:result.tags,desc:result.description,camera:result.camera || r.camera};
      const {url,local,...record} = updated;
      await putClip(record); Object.assign(r,updated); renderFeature(); renderCards(); message('分析结果已保存。');
    })));
  }
  content.append(copy,actions); wrap.append(top,content); $('feature').replaceChildren(wrap);
}
function cardFor(r, inSaved = false) {
  const card = node('article',null,'card' + (r.id === featured ? ' active' : ''));
  const thumb = node('div',null,'thumb'); thumb.append(imageFor(r));
  if (r.local) thumb.append(node('span',timeLabel(r.start) + ' – ' + timeLabel(r.end),'media-badge'));
  const fav = button(favorites.includes(r.id) ? '★' : '☆',favorites.includes(r.id) ? 'faved' : '',() => toggleFavorite(r.id));
  fav.setAttribute('aria-label',favorites.includes(r.id) ? '取消收藏' : '收藏参考'); thumb.append(fav);
  const body = node('div',null,'card-body'), tags = node('div',null,'tags');
  r.tags.forEach(t => tags.append(node('span',t,'tag')));
  const actions = node('div',null,'card-actions');
  actions.append(button('查看参考 →','',() => {
    featured = r.id; renderFeature(); renderCards();
    if (inSaved) navigate('workspace');
    $('feature').scrollIntoView({behavior:'smooth',block:'center'});
  }),button(compare.includes(r.id) ? '已加入对比' : '对比 +','',() => {toggleCompare(r.id); renderFeature();}));
  if (r.local) {
    actions.append(button('编辑','',() => editClip(r)),button('播放','',() => previewClip(r)),button('删除','remove-clip',async () => {
      if (!confirm('从当前浏览器删除这条视频参考？')) return;
      try {
        await deleteClip(r.id);
        const index = refs.findIndex(x => x.id === r.id); if (index >= 0) refs.splice(index,1);
        if (r.url) URL.revokeObjectURL(r.url);
        favorites = favorites.filter(id => id !== r.id); compare = compare.filter(id => id !== r.id);
        writeStorage('sa-favorites',favorites); updateCounts(); updateCompare();
        if (featured === r.id) featured = refs[0].id;
        if (selected?.id === r.id) selected = null;
        renderFeature(); renderCards(); if (page === 'saved') renderSaved(); message('已删除本地视频参考。');
      } catch { message('删除失败，请重试。'); }
    }));
  }
  body.append(node('h4',r.title),tags);
  const reasons = matchReasons(r);
  if (reasons.length) body.append(node('p','匹配 · ' + reasons.slice(0,3).join(' / '),'card-match'));
  body.append(actions); card.append(thumb,body); return card;
}
function rankedRefs() {
  const source = $('source-filter').value;
  const list = refs.filter(r => source === 'all' || (source === 'local' && r.local) ||
    (source === 'builtin' && !r.local) || (source === 'favorite' && favorites.includes(r.id)));
  return rankReferences(list,currentFields(),$('filter').value).map(x => x.ref);
}
function matchReasons(r) {
  return rankReferences([r],currentFields())[0]?.matches || [];
}
function renderCards() {
  const list = rankedRefs();
  $('result-count').textContent = list.length + ' 条参考';
  $('cards').replaceChildren(...list.map(r => cardFor(r)));
  if (!list.length) $('cards').append(node('p','没有匹配的参考，请尝试其他关键词。','empty'));
}
async function parse() {
  const s = $('script').value.trim();
  if (!s) { message('请先填写场景描述。'); return; }
  $('parse').disabled = true;
  try {
    const data = await assist('parse');
    showFields(data || localParse(s)); refreshSearch(); message('意图已解析，可继续调整要素。');
  } finally { $('parse').disabled = false; }
}
function refreshSearch() {
  const list = rankedRefs();
  if (list.length) featured = list[0].id;
  renderFeature(); renderCards();
}
async function generate(r) {
  if (shots.length && !confirm('生成新分镜会替换当前编辑中的草稿。已保存方案仍会保留。继续吗？')) return;
  selected = r;
  const data = await assist('suggest',r.desc + ' ' + r.camera);
  const valid = Array.isArray(data?.shots) && data.shots.length;
  shots = valid ? data.shots.slice(0,6).map(s => ({action:String(s.action || ''),camera:String(s.camera || ''),reason:String(s.reason || '')}))
    : localShots($('script').value,currentFields(),r);
  currentPlanId = null;
  $('plan-name').value = (r.title + ' · 分镜').slice(0,80);
  updateCounts(); persistDraft(); navigate('board'); message('分镜已生成，可以逐镜头编辑。');
}
function renderBoard() {
  const body = $('board-body'); body.replaceChildren();
  if (!shots.length) {
    body.append(node('p','尚未添加镜头。可从参考生成，或手动创建。','empty'),
      button('添加空白镜头','outline',() => {shots.push({action:'',camera:'',reason:'',duration:5}); updateCounts(); persistDraft(); renderBoard();}),
      button('返回工作台','outline',() => navigate('workspace')));
  } else {
    if (selected) {
      body.append(node('p','参考来源 · ' + selected.title,'panel-desc'));
      if (selected.local) body.append(button('播放来源片段','outline',() => previewClip(selected)));
    }
    const summary = node('p','','timeline-summary'); body.append(summary);
    const updateTimeline = () => {
      const times = shotTimeline(shots);
      summary.textContent = '预计总时长 · ' + (times.at(-1)?.end || 0) + ' 秒';
      body.querySelectorAll('.shot-range').forEach((el,i) => {el.textContent = times[i].start + ' – ' + times[i].end + ' 秒';});
    };
    shots.forEach((s,i) => {
      const box = node('div',null,'shot'), head = node('div',null,'shot-head'), tools = node('div',null,'shot-tools');
      head.append(node('strong','镜头 ' + String(i+1).padStart(2,'0')),tools); box.append(head);
      const timing = node('div',null,'shot-timing'), durationInput = node('input');
      durationInput.type = 'number'; durationInput.min = '0.5'; durationInput.max = '600'; durationInput.step = '0.1';
      durationInput.value = shotDuration(s.duration);
      durationInput.setAttribute('aria-label','镜头 ' + (i+1) + ' 时长（秒）');
      durationInput.onchange = () => {s.duration=shotDuration(durationInput.value);durationInput.value=s.duration;updateTimeline();queueDraft();};
      timing.append(node('span','时长'),durationInput,node('span','秒'),node('span','','shot-range')); box.append(timing);
      const move = offset => {if (moveShot(shots,i,offset)) {persistDraft(); renderBoard();}};
      const up = button('上移','outline',() => move(-1)); up.disabled = i === 0;
      const down = button('下移','outline',() => move(1)); down.disabled = i === shots.length-1;
      tools.append(up,down,button('复制','outline',() => {if (shots.length >= 100) return; shots.splice(i+1,0,{...s}); updateCounts(); persistDraft(); renderBoard();}),
        button('删除','outline danger',() => {if (!confirm('删除此镜头？')) return; shots.splice(i,1); updateCounts(); persistDraft(); renderBoard();}));
      for (const [key,label] of Object.entries({action:'表演动作',camera:'景别与镜头',reason:'参考依据'})) {
        const l = node('label',label), a = node('textarea'); a.rows = 2; a.value = s[key];
        a.oninput = () => {s[key] = a.value; queueDraft();}; l.append(a); box.append(l);
      }
      body.append(box);
    });
    updateTimeline();
    body.append(button('添加镜头 +','outline',() => { if (shots.length >= 100) return; shots.push({action:'',camera:'',reason:'',duration:5}); updateCounts(); persistDraft(); renderBoard(); }));
  }
  $('save').disabled = $('export').disabled = !shots.length;
}
function payload() {
  return {version:1,title:$('plan-name').value.trim() || '未命名分镜',script:$('script').value,intent:currentFields(),
    referenceId:selected?.id ?? null,reference:selected ? {title:selected.title,camera:selected.camera,start:selected.start,end:selected.end} : null,shots};
}
function persistDraft() {
  clearTimeout(draftTimer);
  writeStorage(DRAFT_KEY,{...payload(),planId:currentPlanId});
}
function queueDraft() { clearTimeout(draftTimer); draftTimer = setTimeout(persistDraft,400); }
function readPlans() {
  const list = readStorage(PLANS_KEY,[]);
  if (Array.isArray(list) && list.length) return list;
  const legacy = readStorage('sa-plan',null);
  if (legacy?.shots?.length && !readStorage('sa-plans-migrated',false)) {
    try {
      const migrated = {...normalizePlan(legacy),id:crypto.randomUUID(),title:'原有分镜方案',updatedAt:new Date().toISOString()};
      if (writeStorage(PLANS_KEY,[migrated])) {writeStorage('sa-plans-migrated',true); return [migrated];}
    } catch { /* Invalid legacy data remains untouched. */ }
  }
  return Array.isArray(list) ? list : [];
}
function applyPlan(raw,planId = null) {
  const plan = normalizePlan(raw);
  $('script').value = plan.script; $('plan-name').value = plan.title; showFields(plan.intent);
  selected = refs.find(r => r.id === plan.referenceId) || plan.reference;
  shots = plan.shots; currentPlanId = planId;
  updateCounts(); refreshSearch(); persistDraft(); navigate('board');
}
function savePlan() {
  const list = readPlans(), id = currentPlanId || crypto.randomUUID();
  const entry = {...payload(),id,updatedAt:new Date().toISOString()};
  const index = list.findIndex(p => p.id === id);
  if (index < 0) list.unshift(entry); else list[index] = entry;
  if (writeStorage(PLANS_KEY,list)) {currentPlanId = id; persistDraft(); message('方案已保存到收藏夹。');}
}
function renderSaved() {
  const list = favorites.map(id => refs.find(r => r.id === id)).filter(Boolean);
  $('saved-cards').replaceChildren(...list.map(r => cardFor(r,true)));
  if (!list.length) $('saved-cards').append(node('p','还没有收藏参考，可在参考图库点击星标。','empty'));
  const area = $('saved-plan'); area.replaceChildren();
  const plans = readPlans();
  if (!plans.length) area.append(node('p','还没有保存的分镜方案。','empty'));
  for (const p of plans) {
    const row = node('div',null,'plan-item'), info = node('div'), actions = node('div',null,'button-row');
    info.append(node('strong',p.title || '未命名分镜'),node('small',' · ' + (p.shots?.length || 0) + ' 个镜头'));
    actions.append(button('打开','outline',() => {try {applyPlan(p,p.id);} catch {message('方案格式不正确。');}}),
      button('删除','quiet danger',() => {
        if (!confirm('删除已保存的方案？')) return;
        if (writeStorage(PLANS_KEY,readPlans().filter(x => x.id !== p.id))) {
          if (currentPlanId === p.id) {currentPlanId = null; persistDraft();}
          renderSaved();
        }
      }));
    row.append(info,actions); area.append(row);
  }
}
$('parse').onclick = parse;
$('search').onclick = () => {refreshSearch(); message('参考排序已更新。');};
$('filter').oninput = refreshSearch;
$('source-filter').onchange = refreshSearch;
document.querySelectorAll('.nav').forEach(b => b.onclick = () => navigate(b.dataset.page));
document.querySelector('.back').onclick = () => navigate('workspace');
$('save').onclick = savePlan;
$('plan-name').oninput = queueDraft;
$('script').oninput = queueDraft;
$('plan-import-open').onclick = () => $('plan-file').click();
$('plan-file').onchange = async () => {
  const file = $('plan-file').files[0]; $('plan-file').value = '';
  if (!file) return;
  try {
    if (file.size > 1024*1024) throw Error('文件过大');
    const plan = normalizePlan(JSON.parse(await file.text()));
    if (shots.length && !confirm('导入将替换当前草稿。继续吗？')) return;
    applyPlan(plan); message('方案已导入，可编辑并保存。');
  } catch { message('无法导入，请选择有效的 Scene Atlas JSON 方案。'); }
};
window.addEventListener('pagehide',() => {if (draftTimer) persistDraft();});
$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload(),null,2)],{type:'application/json'}));
  const a = node('a'); a.href = url; a.download = 'scene-atlas-plan.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
};
$('compare-clear').onclick = () => {compare = []; renderCards(); renderFeature(); updateCompare();};
$('compare-open').onclick = () => {
  if (compare.length !== 2) return;
  const body = $('compare-body'); body.replaceChildren();
  for (const id of compare) {
    const r = refs.find(x => x.id === id), c = node('div',null,'card'), t = node('div',null,'thumb'), b = node('div',null,'card-body');
    t.append(imageFor(r)); b.append(node('h4',r.title),node('p',r.desc),node('p',r.camera),button('使用此参考','primary',() => {$('dialog').close(); generate(r);}));
    c.append(t,b); body.append(c);
  }
  $('dialog').showModal();
};
$('close').onclick = () => $('dialog').close();
showFields(localParse($('script').value)); refreshSearch(); updateCounts(); updateCompare();
fetch('/api/config').then(r => r.json()).then(c => {ai = !!c.ai; vision = !!c.vision; $('mode').textContent = ai ? 'AI 已配置' : '本地演示';
  $('analyze-import').disabled = !vision;
  $('vision-hint').textContent = vision ? '抽取 4 帧发送至 OpenAI，分析前需授权。' : 'AI 未配置。管理员需在 Render 设置 OPENAI_API_KEY 和 AI_ACCESS_TOKEN。';}).catch(() => {});

// Video files stay on this device. IndexedDB stores the original file and a frame thumbnail.
let importUrl = null, importFile = null, duration = 0;
function addLocalClip(c) {
  refs.push({...c,local:true,url:URL.createObjectURL(c.blob)});
}
function previewClip(r) {
  const v = $('preview-video');
  $('preview-title').textContent = r.title;
  $('preview-range').textContent = '片段范围 · ' + timeLabel(r.start) + ' – ' + timeLabel(r.end);
  v.src = r.url;
  v.onloadedmetadata = () => {v.currentTime = r.start;};
  v.ontimeupdate = () => { if (v.currentTime >= r.end) {v.pause(); v.currentTime = r.start;} };
  $('preview-dialog').showModal();
}
$('preview-close').onclick = () => $('preview-dialog').close();
$('preview-dialog').addEventListener('close',() => {
  const v = $('preview-video'); v.pause(); v.removeAttribute('src'); v.load();
});
function importMessage(s) { $('import-status').textContent = s; }
function resetImport() {
  const v = $('import-video'); v.pause(); v.removeAttribute('src'); v.load(); v.hidden = true;
  if (importUrl) URL.revokeObjectURL(importUrl);
  importUrl = importFile = null; duration = 0;
  $('import-form').reset(); importMessage('');
}
$('import-open').onclick = () => {resetImport(); $('import-dialog').showModal();};
$('import-close').onclick = () => $('import-dialog').close();
$('import-dialog').addEventListener('close',resetImport);
$('media-file').onchange = () => {
  const file = $('media-file').files[0], v = $('import-video');
  v.pause(); v.removeAttribute('src'); v.load(); v.hidden = true;
  if (importUrl) URL.revokeObjectURL(importUrl);
  importUrl = importFile = null; duration = 0;
  if (!file) return;
  if (file.size > 200*1024*1024) {importMessage('请选择不超过 200 MB 的视频。'); return;}
  importFile = file; importUrl = URL.createObjectURL(file);
  v.onloadedmetadata = () => {
    duration = v.duration;
    if (!Number.isFinite(duration) || duration < 0.1) {duration = 0; importMessage('无法读取视频时长。'); return;}
    $('clip-start').value = '0'; $('clip-end').value = String(Math.min(5,Math.floor(duration*10)/10));
    $('clip-end').max = String(duration); $('clip-start').max = String(duration);
    v.hidden = false; importMessage('视频时长 ' + timeLabel(duration) + '，请设置参考片段。');
  };
  v.onerror = () => {duration = 0; importMessage('此浏览器无法解码该视频，请尝试 MP4 或 WebM。');};
  v.src = importUrl; importMessage('正在读取视频…');
};
$('import-form').onsubmit = async event => {
  event.preventDefault();
  const start = Number($('clip-start').value), end = Number($('clip-end').value);
  if (!importFile || !duration || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration) {
    importMessage('请确认视频可读取，且片段起止时间在视频范围内。'); return;
  }
  const title = $('clip-title').value.trim(), tags = $('clip-tags').value.split(/[,，、]/).map(t => t.trim()).filter(Boolean).slice(0,8);
  const desc = $('clip-desc').value.trim(), camera = $('clip-camera').value.trim();
  if (!title || !tags.length || !desc || !camera) {importMessage('请填写完整的参考信息。'); return;}
  $('import-submit').disabled = true;
  try {
    const v = $('import-video'); v.pause();
    const thumb = await captureFrame(v,start);
    const c = {id:'local-' + crypto.randomUUID(),title,tags,desc,camera,start,end,thumb,blob:importFile};
    await putClip(c); addLocalClip(c);
    featured = c.id; renderFeature(); renderCards();
    $('import-dialog').close(); message('视频参考已保存到当前浏览器。');
  } catch {importMessage('保存失败，请检查浏览器存储空间和视频格式。');}
  finally {$('import-submit').disabled = false;}
};
listClips().then(list => {
  for (const c of list) addLocalClip(c);
  if (list.length) {renderCards(); if (page === 'saved') renderSaved();}
}).catch(() => message('本地视频存储不可用，内置参考仍可使用。')).finally(() => {
  const draft = readStorage(DRAFT_KEY,null);
  if (draft) {
    try {
      const p = normalizePlan(draft);
      $('script').value = p.script; $('plan-name').value = p.title; showFields(p.intent);
      selected = refs.find(r => r.id === p.referenceId) || p.reference;
      shots = p.shots; currentPlanId = typeof draft.planId === 'string' ? draft.planId : null;
      updateCounts(); refreshSearch();
    } catch { /* Leave an invalid draft untouched. */ }
  }
});

let authResolve = null;
function authorizeAI(kind) {
  return new Promise(resolve => {
    authResolve = resolve;
    $('ai-title').textContent = kind === 'video' ? '授权视频画面分析' : '授权文本分析';
    $('ai-disclosure').textContent = kind === 'video'
      ? '将从所选片段抽取 4 张画面，经本工作台服务器发送至 OpenAI 视觉模型。原视频和音轨不会发送。请确认拥有素材使用权。'
      : '将剧本文本和参考描述经本工作台服务器发送至 OpenAI 模型。';
    $('ai-token').value = aiToken;
    $('ai-token').required = !aiToken;
    $('ai-consent').checked = false;
    $('ai-form').hidden = false; $('ai-result').replaceChildren(); $('ai-status').textContent = '';
    $('ai-dialog').showModal();
  });
}
$('ai-form').onsubmit = e => {
  e.preventDefault();
  const token = $('ai-token').value.trim();
  if (token.length < 16 || !$('ai-consent').checked) return;
  aiToken = token; const resolve = authResolve; authResolve = null;
  $('ai-dialog').close(); resolve?.(token);
};
$('ai-close').onclick = () => $('ai-dialog').close();
$('ai-dialog').addEventListener('close',() => {
  if (authResolve) {const resolve=authResolve;authResolve=null;resolve(null);}
  $('ai-token').value = ''; $('ai-result').replaceChildren();
});
async function analyzeClip(url,start,end,apply) {
  if (!vision) {message('服务端尚未配置视觉模型。');return;}
  const token = await authorizeAI('video');
  if (!token) return;
  $('ai-title').textContent = '画面分析结果';
  $('ai-disclosure').textContent = '基于抽样静帧的视觉分析，无法判断音轨或完整动作。';
  $('ai-form').hidden = true; $('ai-result').replaceChildren();
  $('ai-status').textContent = '正在抽帧与分析…';
  $('ai-dialog').showModal();
  try {
    const frames = await sampleFrames(url,start,end);
    const response = await fetch('/api/vision',{method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer ' + token},
      body:JSON.stringify({consent:true,frames})});
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) aiToken = '';
      throw Error(result.error || '分析失败');
    }
    if (!$('ai-dialog').open) return;
    $('ai-status').textContent = '请核对结果后再应用。';
    const area = $('ai-result');
    area.append(node('h3',result.title || '场景参考'),node('p',result.description),node('p','标签 · ' + result.tags.join(' / ')),
      node('p','景别 · ' + result.camera));
    for (const o of result.observations || []) area.append(node('div',timeLabel(o.time) + ' · ' + o.description,'shot'));
    if (result.uncertainty) area.append(node('p','局限 · ' + result.uncertainty));
    area.append(button('应用到参考','primary',async () => {
      try {await apply(result); $('ai-dialog').close();} catch {$('ai-status').textContent='保存失败，请检查本地存储。';}
    }));
  } catch(e) {if ($('ai-dialog').open) $('ai-status').textContent = e.message || '分析失败，请重试。';}
}
$('analyze-import').onclick = () => {
  const start = Number($('clip-start').value), end = Number($('clip-end').value);
  if (!importUrl || !duration || start < 0 || end <= start || end > duration) {
    importMessage('请先选择视频并设置有效的片段范围。'); return;
  }
  analyzeClip(importUrl,start,end,result => {
    if (result.title) $('clip-title').value=result.title;
    $('clip-tags').value=result.tags.join('，'); $('clip-desc').value=result.description;
    $('clip-camera').value=result.camera || '';
    importMessage('已填入分析结果，请核对后保存。');
  });
};

let editingClip = null;
function editClip(r) {
  editingClip = r;
  $('edit-title').value=r.title; $('edit-tags').value=r.tags.join('，');
  $('edit-desc').value=r.desc; $('edit-camera').value=r.camera;
  $('edit-start').value=r.start; $('edit-end').value=r.end;
  $('edit-status').textContent='';
  const video=$('edit-video');
  video.onloadedmetadata=()=>{video.currentTime=r.start;$('edit-end').max=String(video.duration);};
  video.onerror=()=>{$('edit-status').textContent='视频无法解码，仍可修改文字信息。';};
  video.src=r.url; $('edit-dialog').showModal();
}
$('edit-close').onclick=()=>$('edit-dialog').close();
$('edit-dialog').addEventListener('close',()=>{
  const v=$('edit-video');v.pause();v.removeAttribute('src');v.load();editingClip=null;
});
$('edit-form').onsubmit=async e=>{
  e.preventDefault();
  const r=editingClip, video=$('edit-video');
  if (!r) return;
  const start=Number($('edit-start').value), end=Number($('edit-end').value);
  const title=$('edit-title').value.trim(), tags=$('edit-tags').value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean).slice(0,8);
  const desc=$('edit-desc').value.trim(), camera=$('edit-camera').value.trim();
  if (!title || !tags.length || !desc || !camera || !Number.isFinite(video.duration) ||
      start<0 || end<=start || end>video.duration) {
    $('edit-status').textContent='请填写完整信息，并确认起止时间在视频范围内。';return;
  }
  $('edit-save').disabled=true; video.pause();
  try {
    const thumb=await captureFrame(video,start);
    const updated={...r,title,tags,desc,camera,start,end,thumb};
    const {url,local,...record}=updated;
    await putClip(record); Object.assign(r,updated);
    $('edit-dialog').close(); renderFeature();renderCards();if(page==='saved')renderSaved();
    message('视频参考已更新。');
  } catch {$('edit-status').textContent='保存失败，请检查视频与浏览器存储。';}
  finally {$('edit-save').disabled=false;}
};

const EVAL_KEY='sa-evaluation-v1';
function evaluationCases() {
  const list=readStorage(EVAL_KEY,[]);
  return Array.isArray(list) ? list : [];
}
const percent=n=>n==null ? '—' : Math.round(n*100)+'%';
function renderEvaluation() {
  const cases=evaluationCases(), stats=summarizeCases(cases,refs);
  const summary=$('eval-summary');summary.replaceChildren();
  for (const [label,value,detail] of [
    ['有效案例',String(stats.count),'已标注 '+stats.total+' 个'],
    ['意图匹配 P@3',percent(stats.matched.precision),'关键词 '+percent(stats.keyword.precision)],
    ['参考采纳率',percent(stats.adoption),'已记录 '+stats.decisions+' 个案例'],
    ['意图匹配 Recall@3',percent(stats.matched.recall),'关键词 '+percent(stats.keyword.recall)],
    ['意图匹配 MRR',stats.matched.rr==null?'—':stats.matched.rr.toFixed(2),'关键词 '+(stats.keyword.rr==null?'—':stats.keyword.rr.toFixed(2))],
    ['平均选材耗时',stats.seconds==null?'—':stats.seconds.toFixed(1)+' 秒','仅统计手动记录']
  ]) {
    const card=node('div',null,'metric');card.append(node('small',label),node('strong',value),node('small',detail));summary.append(card);
  }
  const choices=$('eval-references');choices.replaceChildren();
  for (const r of refs) {
    const l=node('label'),input=node('input');input.type='checkbox';input.value=String(r.id);
    l.append(input,node('span',r.title));choices.append(l);
  }
  const area=$('eval-cases');area.replaceChildren();
  if (!cases.length) area.append(node('p','暂无测试记录。请先标注一个案例。','empty'));
  for (const c of cases) {
    const row=node('article',null,'eval-case'), result=evaluateCase(c,refs);
    row.append(node('strong',c.name),node('p',c.description || ''));
    if (result) {
      const table=node('table',null,'eval-table');
      const head=node('tr');for(const t of ['方式','P@3','Recall@3','前 3 条参考']) head.append(node('th',t));
      table.append(head);
      for(const [key,label,ids] of [['keyword','关键词',result.keywordIds],['matched','意图匹配',result.matchedIds]]) {
        const tr=node('tr');
        for (const v of [label,percent(result[key].precision),percent(result[key].recall),
          ids.map(id=>refs.find(r=>r.id===id)?.title || '已删除').join('、')]) tr.append(node('td',v));
        table.append(tr);
      }
      row.append(table);
      if (result.missing) row.append(node('p','部分标注参考已删除，当前指标仅基于仍存在的参考。'));
    } else row.append(node('p','缺少仍存在的相关参考，暂不计入检索指标。'));
    row.append(button('删除记录','quiet',()=>{
      if (!confirm('删除此评估记录？')) return;
      if (writeStorage(EVAL_KEY,evaluationCases().filter(x=>x.id!==c.id))) renderEvaluation();
    }));
    area.append(row);
  }
}
let evalIntentSnapshot=null, evalIntentText='';
$('eval-current').onclick=()=>{
  evalIntentSnapshot=currentFields();
  $('eval-intent').value=Object.entries(currentFields()).map(([k,v])=>fields[k]+'：'+v).join('；');
  evalIntentText=$('eval-intent').value;
};
$('eval-form').onsubmit=e=>{
  e.preventDefault();
  const chosen=new Set([...$('eval-references').querySelectorAll('input:checked')].map(x=>x.value));
  const relevant=refs.filter(r=>chosen.has(String(r.id))).map(r=>r.id);
  if (!relevant.length) {$('eval-status').textContent='请至少标注一条相关参考。';return;}
  const description=$('eval-intent').value.trim(), name=$('eval-name').value.trim();
  if (!description || !name) {$('eval-status').textContent='请填写案例名称和意图。';return;}
  const adopted=$('eval-adopted').value, seconds=Number($('eval-seconds').value);
  const record={id:crypto.randomUUID(),name,description,intent:evalIntentSnapshot && description===evalIntentText.trim()?evalIntentSnapshot:{...localParse(description),performance:description},relevant,
    adopted:adopted==='yes'?true:adopted==='no'?false:null,seconds:seconds>0?seconds:null};
  if (writeStorage(EVAL_KEY,[record,...evaluationCases()])) {
    $('eval-form').reset();evalIntentSnapshot=null;renderEvaluation();$('eval-status').textContent='测试案例已保存。';
  }
};

$('eval-export').onclick=()=>{
  const blob=new Blob([JSON.stringify(exportEvaluation(evaluationCases()),null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download='scene-atlas-evaluation.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('eval-import').onclick=()=>$('eval-file').click();
$('eval-file').onchange=async()=>{
  const file=$('eval-file').files[0], status=$('eval-transfer-status');
  if (!file) return;
  try {
    if (file.size>5*1024*1024) throw Error('文件不能超过 5 MB');
    const incoming=importEvaluation(JSON.parse(await file.text()));
    const existing=evaluationCases(), known=new Set(existing.map(c=>c.id));
    const added=incoming.filter(c=>!known.has(c.id));
    if (!writeStorage(EVAL_KEY,[...added,...existing])) throw Error('浏览器存储失败');
    renderEvaluation();
    const missing=new Set(added.flatMap(c=>c.relevant).filter(id=>!refs.some(r=>r.id===id)));
    status.textContent='已导入 '+added.length+' 条，跳过 '+(incoming.length-added.length)+' 条重复案例。'+
      (missing.size?' 有 '+missing.size+' 条参考在当前图库中不存在，相关指标将忽略它们。':'');
  } catch (e) {status.textContent='导入失败。'+(e.message||'请检查文件。');}
  finally {$('eval-file').value='';}
};
