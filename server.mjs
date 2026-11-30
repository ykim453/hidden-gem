import http from 'node:http';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from './dist/server/index.js';

fs.mkdirSync('data',{recursive:true});
const sqlite=new DatabaseSync('data/gems.sqlite');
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
http.createServer(async(req,res)=>{
  try{
    const parts=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>200000){res.writeHead(413).end();return;}parts.push(chunk);}
    const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers:req.headers,body:parts.length?Buffer.concat(parts):undefined});
    const response=await worker.fetch(request,{DB,GEM_ADMIN_APPROVAL_HASH:process.env.GEM_ADMIN_APPROVAL_HASH});
    for(const [key,value] of response.headers)if(key!=='set-cookie')res.setHeader(key,value);
    const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
    res.writeHead(response.status);res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500).end('Request failed');}
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port));
