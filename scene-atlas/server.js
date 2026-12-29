import {authorized,analyzeFrames,validateFrames} from './vision.js';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp'};
const aiReady = () => !!process.env.OPENAI_API_KEY && (process.env.AI_ACCESS_TOKEN?.length || 0) >= 16;
let windowStart = Date.now(), calls = 0, busy = false;
function json(res,status,data) {res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
function permitted(req,res) {
  if (!aiReady()) {json(res,503,{error:'服务端尚未配置 AI 密钥和访问令牌'}); return false;}
  if (!authorized(req.headers.authorization,process.env.AI_ACCESS_TOKEN)) {json(res,401,{error:'访问令牌无效'}); return false;}
  if (Date.now()-windowStart > 3600000) {windowStart=Date.now();calls=0;}
  if (calls >= 30 || busy) {json(res,429,{error:'请求已达限额或服务正忙，请稍后重试'}); return false;}
  return true;
}
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/healthz'){res.writeHead(200);return res.end('ok')}
 if(url.pathname==='/api/vision' && req.method==='POST') {
  if (!permitted(req,res)) return;
  if (Number(req.headers['content-length'] || 0) > 1600000) return json(res,413,{error:'请求过大'});
  let input;
  try {
    let body=''; for await (const chunk of req) {body+=chunk; if (body.length>1600000) throw Error();}
    input=JSON.parse(body); validateFrames(input.frames);
    if (input.consent !== true) throw Error();
  } catch {return json(res,400,{error:'帧数据或授权无效'});}
  busy=true; calls++;
  try {return json(res,200,await analyzeFrames(input,{key:process.env.OPENAI_API_KEY,model:process.env.OPENAI_VISION_MODEL || 'gpt-4o-mini'}));}
  catch {return json(res,502,{error:'视觉模型调用失败，请检查模型权限、余额或稍后重试'});}
  finally {busy=false;}
 }
 if(url.pathname==='/api/assist' && req.method==='POST'){
  if (!permitted(req,res)) return;
  busy=true; calls++;
  try{
   let body='';for await(const chunk of req){body+=chunk;if(body.length>12000)throw Error('too large')}
   const {task,script,reference}=JSON.parse(body);
   if(!['parse','suggest'].includes(task)||typeof script!=='string'||script.length>6000)throw Error('invalid input');
   const prompt=task==='parse'?'提取剧本意图，返回 JSON 对象，字段 relationship、emotion、performance、constraint、camera，值均为中文字符串。':'根据剧本和所选参考的描述，返回 JSON 对象 { "shots": [{"action":"表演动作","camera":"景别与镜头","reason":"参考如何启发本镜头"}] }，给出3个可编辑镜头。不要声称看过未提供的视频。';
   const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4o-mini',response_format:{type:'json_object'},messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify({script,reference:typeof reference==='string'?reference.slice(0,3000):''})}]}) ,signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error('upstream');
   const data=await response.json();const result=JSON.parse(data.choices[0].message.content);
   res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
  }catch{res.writeHead(502,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'AI 请求失败'}))}finally{busy=false;}
 }
 if(url.pathname==='/api/config'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ai:aiReady(),vision:aiReady()}))}
 try{const name=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));if(!/^[\w.-]+$/.test(name))throw Error();const data=await readFile(path.join(root,name));res.writeHead(200,{'Content-Type':types[path.extname(name)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
}).listen(process.env.PORT||3000,'0.0.0.0');
