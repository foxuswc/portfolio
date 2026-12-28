import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/healthz'){res.writeHead(200);return res.end('ok')}
 if(url.pathname==='/api/assist' && req.method==='POST'){
  if(!process.env.OPENAI_API_KEY){res.writeHead(503,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'AI 未配置'}))}
  try{
   let body='';for await(const chunk of req){body+=chunk;if(body.length>12000)throw Error('too large')}
   const {task,script,reference}=JSON.parse(body);
   if(!['parse','suggest'].includes(task)||typeof script!=='string'||script.length>6000)throw Error('invalid input');
   const prompt=task==='parse'?'提取剧本意图，返回 JSON 对象，字段 relationship、emotion、performance、constraint、camera，值均为中文字符串。':'根据剧本和所选参考的描述，返回 JSON 对象 { "shots": [{"action":"表演动作","camera":"景别与镜头","reason":"参考如何启发本镜头"}] }，给出3个可编辑镜头。不要声称看过未提供的视频。';
   const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4o-mini',response_format:{type:'json_object'},messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify({script,reference:typeof reference==='string'?reference.slice(0,3000):''})}]}) ,signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error('upstream');
   const data=await response.json();const result=JSON.parse(data.choices[0].message.content);
   res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
  }catch{res.writeHead(502,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'AI 请求失败'}))}
 }
 if(url.pathname==='/api/config'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ai:!!process.env.OPENAI_API_KEY}))}
 try{const name=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));if(!/^[\w.-]+$/.test(name))throw Error();const data=await readFile(path.join(root,name));res.writeHead(200,{'Content-Type':types[path.extname(name)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
}).listen(process.env.PORT||3000,'0.0.0.0');
