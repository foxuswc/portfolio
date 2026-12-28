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
    $('fields').append(l,input);
  }
}
function currentFields() {
  return Object.fromEntries(Object.keys(fields).map(k => [k,$('f-' + k)?.value || '']));
}
async function assist(task, reference = '') {
  if (!ai) return null;
  try {
    const r = await fetch('/api/assist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,script:$('script').value,reference})});
    if (!r.ok) throw Error();
    return await r.json();
  } catch { message('AI 服务暂不可用，已使用本地规则。'); return null; }
}
function navigate(next) {
  page = next;
  $('workspace').hidden = next !== 'workspace';
  $('board').hidden = next !== 'board';
  $('saved').hidden = next !== 'saved';
  $('page-title').textContent = {workspace:'创作参考工作台',board:'分镜方案',saved:'参考收藏夹'}[next];
  $('page-sub').textContent = {workspace:'从剧本意图出发，探索表演与镜头参考。',board:'编辑镜头动作、景别和参考依据，保存你的创作方案。',saved:'集中查看收藏的参考与本机保存的方案。'}[next];
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active',b.dataset.page === next));
  $('compare').hidden = next !== 'workspace' || !compare.length;
  if (next === 'board') renderBoard();
  if (next === 'saved') renderSaved();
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
  if (r.local) actions.prepend(button('播放片段','outline',() => previewClip(r)));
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
    actions.append(button('播放','',() => previewClip(r)),button('删除','remove-clip',async () => {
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
  return rankReferences(refs,currentFields(),$('filter').value).map(x => x.ref);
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
  $('generate')?.setAttribute('disabled','');
  selected = r;
  const data = await assist('suggest',r.desc + ' ' + r.camera);
  const valid = Array.isArray(data?.shots) && data.shots.length;
  shots = valid ? data.shots.slice(0,6).map(s => ({action:String(s.action || ''),camera:String(s.camera || ''),reason:String(s.reason || '')})) : [
    {action:'建立场景，呈现人物之间的距离与当前状态。',camera:'双人中景',reason:'为「' + r.title + '」的表达方式铺垫。'},
    {action:r.desc,camera:r.camera,reason:'借鉴参考中的表演节奏，按当前剧本调整动作。'},
    {action:'呈现另一人物的反应，留出短暂停顿。',camera:'反应近景',reason:'用反应镜头承接情绪变化。'}
  ];
  updateCounts(); navigate('board'); message('分镜已生成，可以逐镜头编辑。');
}
function renderBoard() {
  const body = $('board-body'); body.replaceChildren();
  if (!shots.length) {
    body.append(node('p','尚未生成分镜。请先在工作台选择参考。','empty'),button('返回工作台','outline',() => navigate('workspace')));
  } else {
    if (selected) body.append(node('p','参考来源 · ' + selected.title,'panel-desc'));
    shots.forEach((s,i) => {
      const box = node('div',null,'shot'); box.append(node('strong','镜头 ' + String(i+1).padStart(2,'0')));
      for (const [key,label] of Object.entries({action:'表演动作',camera:'景别与镜头',reason:'参考依据'})) {
        const l = node('label',label), a = node('textarea'); a.rows = 2; a.value = s[key];
        a.oninput = () => s[key] = a.value; l.append(a); box.append(l);
      }
      body.append(box);
    });
    body.append(button('添加镜头 +','outline',() => { shots.push({action:'',camera:'',reason:''}); updateCounts(); renderBoard(); }));
  }
  $('save').disabled = $('export').disabled = !shots.length;
}
function payload() { return {script:$('script').value,intent:currentFields(),referenceId:selected?.id,shots}; }
function renderSaved() {
  const list = favorites.map(id => refs.find(r => r.id === id)).filter(Boolean);
  $('saved-cards').replaceChildren(...list.map(r => cardFor(r,true)));
  if (!list.length) $('saved-cards').append(node('p','还没有收藏参考，可在参考图库点击星标。','empty'));
  const plan = readStorage('sa-plan',null), area = $('saved-plan'); area.replaceChildren();
  if (plan?.shots?.length) {
    area.append(node('h3','本机保存的方案','panel-desc'),button('恢复分镜方案','outline',() => {
      $('script').value = plan.script || ''; showFields(plan.intent || {});
      selected = refs.find(r => r.id === plan.referenceId) || null;
      shots = plan.shots; updateCounts(); navigate('board');
    }));
  }
}
$('parse').onclick = parse;
$('search').onclick = () => {refreshSearch(); message('参考排序已更新。');};
$('filter').oninput = renderCards;
document.querySelectorAll('.nav').forEach(b => b.onclick = () => navigate(b.dataset.page));
document.querySelector('.back').onclick = () => navigate('workspace');
$('save').onclick = () => { if (writeStorage('sa-plan',payload())) message('方案已保存到此浏览器，可在收藏夹恢复。'); };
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
fetch('/api/config').then(r => r.json()).then(c => {ai = !!c.ai; $('mode').textContent = ai ? 'AI 已连接' : '本地演示';}).catch(() => {});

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
}).catch(() => message('本地视频存储不可用，内置参考仍可使用。'));
