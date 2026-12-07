import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const migrationDir=new URL('../drizzle/',import.meta.url);
const migrations=fs.readdirSync(migrationDir).filter(file=>file.endsWith('.sql')).sort();
function database(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of migrations)sqlite.exec(fs.readFileSync(new URL(file,migrationDir),'utf8'));
  function prepare(sql,values=[]){
    const statement=sqlite.prepare(sql);
    return {bind:(...args)=>prepare(sql,args),first:()=>statement.get(...values)||null,
      all:()=>({results:statement.all(...values)}),run:()=>{const result=statement.run(...values);return {meta:{changes:result.changes,last_row_id:result.lastInsertRowid}};}};
  }
  return {sqlite,DB:{prepare,batch(statements){
    sqlite.exec('BEGIN');
    try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}
    catch(error){sqlite.exec('ROLLBACK');throw error;}
  }}};
}
function client(DB,room='a'.repeat(32),initialCookie=''){
  let cookie=initialCookie;
  return {async request(path,body,overrideRoom=room){
    const response=await worker.fetch(new Request('https://hidden-gem.test/api'+path,{
      method:body===undefined?'GET':'POST',headers:{'X-Swap-Room':overrideRoom,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'content-type':'application/json'})},
      body:body===undefined?undefined:JSON.stringify(body)
    }),{DB});
    const updated=response.headers.get('set-cookie');if(updated)cookie=updated.split(';')[0];
    return {status:response.status,data:await response.json()};
  }};
}
async function resident(DB,name){
  const id=crypto.randomUUID();
  const recoveryHash=crypto.createHash('sha256').update(crypto.randomBytes(24).toString('hex')).digest('hex');
  const sessionToken=crypto.randomBytes(24).toString('hex');
  const sessionDigest=crypto.createHash('sha256').update(sessionToken).digest('hex');
  DB.prepare('INSERT INTO members(id,nickname,recovery_hash,kakao_id) VALUES(?,?,?,?)').bind(id,name,recoveryHash,'kakao-'+id).run();
  DB.prepare("INSERT INTO member_sessions VALUES(?,?,datetime('now','+30 days'))").bind(sessionDigest,id).run();
  return client(DB,'a'.repeat(32),'gem_session='+sessionToken);
}


const shopId=2026951475;
const base={shopId,wheelchair:'모름',threshold:'모름',stroller:'모름',order:'모름',photo:'data:image/jpeg;base64,AA==',observedOn:'2026-01-20'};
test('optional facilities persist for the selected shop and room without inventing absent measurements',async()=>{
 const {sqlite,DB}=database();try{
  const a=await resident(DB,'시설 확인');
  const body={...base,ramp:'경사로 있음',door:'자동문',doorWidth:'95.5',elevator:'1층 매장',toilet:'장애인 화장실 없음',parking:'모름'};
  assert.equal((await a.request('/gems/access',body)).status,201);
  const r=(await a.request('/gems/access/'+shopId)).data[0];assert.equal(r.details.ramp,'경사로 있음');assert.equal(r.details.door,'자동문');assert.equal(r.details.doorWidth,95.5);assert.equal(r.details.parking,'모름');assert.equal(r.observed_on,body.observedOn);
  assert.equal((await a.request('/gems/access/'+1418825189)).data.length,0);assert.equal((await a.request('/gems/access/'+shopId,undefined,'b'.repeat(32))).data.length,0);
  assert.equal((await a.request('/gems')).data.access[0].details.toilet,'장애인 화장실 없음');
  const old=await a.request('/gems/access',{...base,shopId:1418825189,threshold:'문턱 없음'});assert.equal(old.status,201);
  const oldRecord=(await a.request('/gems/access/'+1418825189)).data[0];assert.equal(oldRecord.details.ramp,'모름');assert.equal(oldRecord.details.doorWidth,undefined);
  assert.equal((await a.request('/gems/access',{...base,shopId:2091688571,threshold:'경사로 있음'})).status,201);
  assert.equal((await a.request('/gems/access/'+2091688571)).data[0].details.ramp,'경사로 있음');
 }finally{sqlite.close();}
});
test('invalid, contradictory and unverified facility reports do not get stored',async()=>{
 const {sqlite,DB}=database();try{
  const a=await resident(DB,'입력 검사');
  for(const change of [{},{ramp:'추측상 가능'},{ramp:'경사로 있음',doorWidth:'추측 90'},{ramp:'경사로 있음',doorWidth:10},{ramp:'경사로 있음',doorWidth:9999},{ramp:'경사로 있음',doorWidth:true},{threshold:'경사로 있음',ramp:'경사로 없음'},{ramp:'경사로 있음',observedOn:'2999-01-01'},{ramp:'경사로 있음',photo:''}]){
   assert.equal((await a.request('/gems/access',{...base,...change})).status,400,JSON.stringify(change));
  }
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM access_reports').get().n,0);
 }finally{sqlite.close();}
});
test('comparison uses latest observation date, while older evidence is preserved',async()=>{
 const {sqlite,DB}=database();try{
  const a=await resident(DB,'날짜 확인');
  await a.request('/gems/access',{...base,ramp:'경사로 있음',observedOn:'2026-02-20'});
  await a.request('/gems/access',{...base,ramp:'경사로 없음',observedOn:'2026-01-20'});
  const summary=(await a.request('/gems')).data.access.find(r=>r.shop_id===shopId);assert.equal(summary.observed_on,'2026-02-20');assert.equal(summary.details.ramp,'경사로 있음');assert.equal((await a.request('/gems/access/'+shopId)).data.length,2);
  const b=await resident(DB,'추가 확인');assert.equal((await b.request('/gems/confirm',{id:summary.id})).status,200);assert.equal((await b.request('/gems/confirm',{id:summary.id})).status,409);assert.equal((await a.request('/gems/confirm',{id:summary.id})).status,409);
 }finally{sqlite.close();}
});
