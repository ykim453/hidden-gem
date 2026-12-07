import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from './dist/server/index.js';

if (fs.existsSync('.env')) {
  for (const rawLine of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (k && process.env[k] === undefined) process.env[k] = v;
  }
}

fs.mkdirSync('data',{recursive:true});
const adminKeyPath='data/admin-key.txt';
let localAdminKey=(process.env.GEM_ADMIN_KEY||'').trim();
if(!localAdminKey){
  if(fs.existsSync(adminKeyPath)) localAdminKey=fs.readFileSync(adminKeyPath,'utf8').trim();
  if(localAdminKey.length!==64){
    localAdminKey=crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(adminKeyPath,localAdminKey+'\n',{encoding:'utf8',mode:0o600});
  }
}
const ADMIN_KEY_HASH=localAdminKey.length===64
  ? crypto.createHash('sha256').update(localAdminKey).digest('hex')
  : '';
const KAKAO_REST_API_KEY=(process.env.KAKAO_REST_API_KEY||'').trim();
const KAKAO_CLIENT_SECRET=(process.env.KAKAO_CLIENT_SECRET||'').trim();
const KAKAO_REDIRECT_URI=(process.env.KAKAO_REDIRECT_URI||'').trim();
const dbPath=process.env.DB_PATH||'data/gems.sqlite';
const sqlite=new DatabaseSync(dbPath);
sqlite.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)');
for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT 1 FROM migrations WHERE name=?').get(file)) continue;
  sqlite.exec('BEGIN');
  try {
    sqlite.exec(fs.readFileSync('drizzle/'+file,'utf8'));
    sqlite.prepare('INSERT INTO migrations VALUES (?)').run(file);
    sqlite.exec('COMMIT');
  }catch(err){sqlite.exec('ROLLBACK');throw err;}
}
function prepare(sql,values=[]){
  const s=sqlite.prepare(sql);
  return {bind:(...args)=>prepare(sql,args),first:()=>s.get(...values)||null,all:()=>({results:s.all(...values)}),run:()=>{
    const result=s.run(...values);return {meta:{changes:result.changes,last_row_id:result.lastInsertRowid}};
  }};
}
const DB={prepare,batch(statements){
  sqlite.exec('BEGIN');
  try{const out=statements.map(s=>s.run());sqlite.exec('COMMIT');return out;}
  catch(err){sqlite.exec('ROLLBACK');throw err;}
}};
const port=Number(process.env.PORT||3000);
const host=process.env.HOST||'127.0.0.1';
const sendJson=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(body));};
const server=http.createServer(async(req,res)=>{
  try{
    const parts=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>200000){sendJson(res,413,{error:'요청 크기가 너무 커요. 사진 용량을 줄여 다시 시도해 주세요.'});return;}parts.push(chunk);}
    const reqHost=req.headers.host||'localhost:'+port;
    const proto=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https'?'https':'http';
    const request=new Request(proto+'://'+reqHost+req.url,{method:req.method,headers:req.headers,body:parts.length?Buffer.concat(parts):undefined});
    const response=await worker.fetch(request,{DB,ADMIN_KEY_HASH,KAKAO_REST_API_KEY,KAKAO_CLIENT_SECRET,KAKAO_REDIRECT_URI});
    for(const [key,value] of response.headers)if(key!=='set-cookie')res.setHeader(key,value);
    const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
    res.writeHead(response.status);res.end(Buffer.from(await response.arrayBuffer()));
  }catch(err){console.error('local-server',err);if(!res.headersSent)sendJson(res,500,{error:'서버 처리 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.'});}
});
server.listen(port,host,()=>console.log('http://'+(host==='0.0.0.0'?'localhost':host)+':'+port+(host==='0.0.0.0'?' (LAN listening on 0.0.0.0)':'')+' · admin key: '+adminKeyPath+(KAKAO_REST_API_KEY?' · kakao oauth: enabled':'')));
function shutdown(){
  server.close(()=>{try{sqlite.close();}catch{} process.exit(0);});
  setTimeout(()=>process.exit(0),3000).unref();
}
process.on('SIGINT',shutdown);
process.on('SIGTERM',shutdown);
