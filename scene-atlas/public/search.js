// Transparent local matching. Synonyms are grouped by a shared creative intent.
const concepts = [
  ['克制','平静','强忍','压住','隐忍','冷静','忍住'],
  ['愤怒','生气','怒意','争吵','争执','冲突'],
  ['悲伤','难过','告别','伤心','离别','沉默'],
  ['怀疑','试探','隐瞒','秘密','确认','震惊'],
  ['夫妻','丈夫','妻子','婚姻','伴侣'],
  ['恋人','男友','女友','情侣','爱情'],
  ['亲子','孩子','父亲','母亲','长辈'],
  ['近景','特写','面部','眼神','视线'],
  ['中景','双人','距离','全景'],
  ['停顿','停住','沉默','欲言又止'],
  ['过肩','对话','追问','交流']
];
function hit(text,words) { return words.some(w => text.includes(w)); }
export function rankReferences(references, intent, query = '') {
  const parts = Object.entries(intent || {}).filter(([,v]) => typeof v === 'string');
  const filter = query.trim().toLowerCase();
  return references.map(ref => {
    const desc = [ref.title,ref.desc,ref.camera,...ref.tags].join(' ').toLowerCase();
    const matches = new Set();
    let score = 0;
    for (const [key,value] of parts) {
      const weight = key === 'emotion' || key === 'relationship' ? 3 : 1;
      for (const words of concepts) {
        if (hit(value,words) && hit(desc,words)) {
          score += weight; matches.add(words[0]);
        }
      }
    }
    if (ref.tags.some(t => filter && t.toLowerCase().includes(filter))) score += 2;
    const visible = !filter || desc.includes(filter) || concepts.some(words => hit(filter,words) && hit(desc,words));
    return {ref,score,matches:[...matches],visible};
  }).filter(r => r.visible).sort((a,b) => b.score-a.score);
}
