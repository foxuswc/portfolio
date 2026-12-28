const $=id=>document.getElementById(id);
const refs=[
 {id:1,title:'人前压住怒意',tags:['克制','夫妻','近景'],desc:'听到隐瞒后，先停住，视线移向旁人，再低声继续对话。',camera:'固定面部近景',color:'#52685d'},
 {id:2,title:'告别时的沉默',tags:['悲伤','恋人','停顿'],desc:'两人短暂对视，一方吸气后移开视线，用停顿表达难过。',camera:'双人中景转反应近景',color:'#657185'},
 {id:3,title:'试探中的关系冲突',tags:['试探','对话','关系'],desc:'一方追问，另一方避开目光，回答前停顿，拉开人物距离。',camera:'过肩镜头交替',color:'#8a6854'},
 {id:4,title:'从怀疑到确认',tags:['震惊','转折','近景'],desc:'角色听完消息后短暂停顿，眉眼变化，再缓慢转向对方。',camera:'中景推进至近景',color:'#735f75'},
 {id:5,title:'公开争执',tags:['愤怒','争吵','冲突'],desc:'两人提高音量交替说话，身体前倾，反应镜头突出冲突。',camera:'双人中景与反应镜头',color:'#875448'},
 {id:6,title:'长辈的担忧',tags:['亲子','担忧','动作'],desc:'长辈欲言又止，手指轻敲桌面，最终放缓语速询问。',camera:'手部特写转人物中景',color:'#68745b'}
];
const fields={relationship:'人物关系',emotion:'情绪变化',performance:'表演要求',constraint:'场景限制',camera:'镜头建议'};
let ai=false,chosen=null,shots=[];
function el(tag,txt,cls){const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n}
function status(s){$('status').textContent=s}
function localParse(s){
 const pick=(rules,fallback)=>rules.filter(([re])=>re.test(s)).map(([,v])=>v).join('、')||fallback;
 return {relationship:pick([[/丈夫|妻子|夫妻/,'夫妻'],[/男友|女友|恋人/,'恋人'],[/孩子|父亲|母亲|亲子/,'亲子']], '待确认'),emotion:pick([[/愤怒|生气|怒/,'愤怒'],[/克制|强忍|平静/,'克制'],[/难过|悲伤|告别/,'悲伤'],[/怀疑|隐瞒|试探/,'怀疑']], '待确认'),performance:pick([[/眼神|目光|视线/,'视线变化'],[/停顿|沉默/,'停顿'],[/动作/,'动作变化']], '自然表达'),constraint:/孩子|旁人|人前/.test(s)?'第三人在场':'待确认',camera:/近景|特写/.test(s)?'近景或特写':'建议近景与反应镜头'};
}
async function assist(task,reference=''){
 if(!ai)return null;
 try{let r=await fetch('/api/assist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,script:$('script').value,reference})});if(!r.ok)throw Error();return await r.json()}catch{status('AI 服务暂不可用，已使用本地规则。');return null}
}
function showFields(obj){$('fields').replaceChildren();for(const [key,label] of Object.entries(fields)){let l=el('label',label),i=el('input');i.id='f-'+key;i.value=typeof obj[key]==='string'?obj[key]:'';l.htmlFor=i.id;$('fields').append(l,i)}}
async function parse(){if(!$('script').value.trim())return;const data=await assist('parse');showFields(data||localParse($('script').value));search()}
function illustration(color,id){return '<svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="300" height="120" fill="'+color+'"/><rect x="20" y="9" width="82" height="82" fill="#fff" opacity=".13"/><path d="M0 105 L300 82 V120 H0Z" fill="#17221d" opacity=".4"/><g class="actor" fill="#e3c7a5"><circle cx="115" cy="43" r="16"/><path d="M87 112 Q88 62 115 62 Q141 62 146 112Z"/></g><g fill="#bba387"><circle cx="204" cy="45" r="14"/><path d="M180 110 Q180 63 204 62 Q228 62 233 110Z"/></g></svg>'}
function search(){
 const f=Object.fromEntries(Object.keys(fields).map(k=>[k,$('f-'+k)?.value||'']));
 const query=Object.values(f).join(' ');
 const ranked=refs.map(r=>({...r,score:r.tags.reduce((n,t)=>n+(query.includes(t)?2:0),0)+[...query].filter(c=>c.trim()&&(r.desc+r.camera).includes(c)).length/12})).sort((a,b)=>b.score-a.score);
 $('cards').replaceChildren();chosen=null;shots=[];renderBoard();
 for(const r of ranked){const card=el('article',null,'card'),v=el('div',null,'visual');v.innerHTML=illustration(r.color,r.id);const t=el('span','示意图 · 00:0'+r.id,'time');v.append(t);
 const tags=el('div',null,'tags');r.tags.forEach(t=>tags.append(el('span',t,'tag')));
 card.append(v,el('h3',r.title),tags,el('p',r.desc,'muted'),el('p','匹配参考 · '+r.camera,'muted'));
 const actions=el('div',null,'actions'),play=el('button','预览示意'),select=el('button','选为参考');
 play.onclick=()=>{v.classList.toggle('playing');play.textContent=v.classList.contains('playing')?'暂停示意':'预览示意'};
 select.onclick=()=>{chosen=r;document.querySelectorAll('.card').forEach(c=>c.classList.remove('active'));card.classList.add('active');renderBoard()};
 actions.append(play,select);card.append(actions);$('cards').append(card)}
 status('已按意图排列示意参考。');
}
function renderBoard(){
 $('selected').textContent=chosen?'已选参考 · '+chosen.title:'尚未选择参考';
 $('generate').disabled=!chosen;$('save').disabled=!shots.length;$('export').disabled=!shots.length;
 $('shots').replaceChildren();
 shots.forEach((s,i)=>{let d=el('div',null,'shot');d.append(el('strong','镜头 '+(i+1)));for(const [k,l] of Object.entries({action:'表演动作',camera:'镜头',reason:'参考依据'})){let lab=el('label',l),a=el('textarea');a.rows=2;a.value=s[k]||'';a.oninput=()=>s[k]=a.value;lab.append(a);d.append(lab)}$('shots').append(d)})
}
$('parse').onclick=parse;$('search').onclick=search;
$('generate').onclick=async()=>{if(!chosen)return;let data=await assist('suggest',chosen.desc+' '+chosen.camera);
 shots=Array.isArray(data?.shots)&&data.shots.length?data.shots.slice(0,6):[{action:'建立场景，呈现人物之间的距离与当前状态。',camera:'双人中景',reason:'为「'+chosen.title+'」的表达方式铺垫。'},{action:chosen.desc,camera:chosen.camera,reason:'借鉴参考中的表演节奏，按当前剧本调整动作。'},{action:'呈现另一人物的反应，留出短暂停顿。',camera:'反应近景',reason:'用反应镜头承接情绪变化。'}];renderBoard();status('分镜已生成，请结合剧本修改。')};
function payload(){return {script:$('script').value,意图:Object.fromEntries(Object.keys(fields).map(k=>[fields[k],$('f-'+k)?.value])),参考:chosen?.title,shots}}
$('save').onclick=()=>{try{localStorage.setItem('scene-atlas-plan',JSON.stringify(payload()));status('已保存到此浏览器。')}catch{status('浏览器存储不可用。')}};
$('export').onclick=()=>{let a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload(),null,2)],{type:'application/json'}));a.download='scene-atlas-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
fetch('/api/config').then(r=>r.json()).then(c=>{ai=c.ai;$('mode').textContent=ai?'AI 已连接':'本地规则演示'}).catch(()=>{});
showFields(localParse($('script').value));search();
