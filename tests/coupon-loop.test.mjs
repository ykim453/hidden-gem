import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
function client(DB,room='a'.repeat(32)){
  let cookie='';
  return {async request(path,body,overrideRoom=room){
    const response=await worker.fetch(new Request('https://hidden-gem.test/api'+path,{
      method:body===undefined?'GET':'POST',headers:{'X-Swap-Room':overrideRoom,...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'content-type':'application/json'})},
      body:body===undefined?undefined:JSON.stringify(body)
    }),{DB});
    const updated=response.headers.get('set-cookie');if(updated)cookie=updated.split(';')[0];
    return {status:response.status,data:await response.json()};
  }};
}
async function resident(DB,name){const c=client(DB);assert.equal((await c.request('/session/join',{nickname:name})).status,200);return c;}

test('multiple recommendations keep one shop card and preserve all text',async()=>{
  const {sqlite,DB}=database();
  try{
    const a=await resident(DB,'주민 A'),b=await resident(DB,'주민 B');
    const shopId=2026951475;
    for(const [c,headline] of [[a,'첫 추천'],[b,'두 번째 추천']])assert.equal((await c.request('/gems/post',{shopId,headline,reason:'이웃이 직접 남긴 추천입니다.',photo:''})).status,201);
    const state=(await a.request('/gems')).data;
    assert.equal(state.cards.length,4);assert.equal(state.cards.filter(c=>c.shop_id===shopId).length,1);
    assert.equal(state.cards.find(c=>c.shop_id===shopId).recommendation_count,2);
    assert.equal(state.posts.filter(p=>p.shop_id===shopId&&!p.catalog_post).length,2);
    // Existing post reactions and new shop reactions count one person only.
    const first=state.posts.find(p=>p.shop_id===shopId&&!p.catalog_post);
    assert.equal((await a.request('/gems/react',{id:first.id,kind:'want',on:true})).status,200);
    for(let i=0;i<2;i++)assert.equal((await a.request('/gems/shop/react',{shopId,kind:'want',on:true})).status,200);
    let card=(await a.request('/gems')).data.cards.find(c=>c.shop_id===shopId);
    assert.equal(card.want,1);assert.equal(card.saved,true);
    assert.equal((await b.request('/gems')).data.cards.find(c=>c.shop_id===shopId).saved,false);
    await a.request('/gems/shop/react',{shopId,kind:'want',on:false});
    card=(await a.request('/gems')).data.cards.find(c=>c.shop_id===shopId);
    assert.equal(card.want,0);assert.equal(card.saved,false);
  }finally{sqlite.close();}
});


const purchase=o=>({sourceId:o.sourceId,targetId:o.targetId,sourceSaleAmount:o.returnMinSpend,confirmSourcePurchase:true});
test('server-owned amounts, purchase gate, personal issue, expiry and room isolation',async()=>{
 const {sqlite,DB}=database();try{
  assert.equal((await client(DB).request('/coupons/demo')).status,401);
  const a=await resident(DB,'손님 A'),b=await resident(DB,'손님 B'),offers=(await a.request('/gems')).data.demoCouponOffers;
  assert.equal(offers.length,4);const discounts={'카페':1000,'음식점':2000,'옷수선':2000,'책방':1500};
  for(let i=0;i<4;i++){
   const o=offers[i];assert.equal(o.targetId,offers[(i+1)%4].sourceId);assert.equal(o.discountAmount,discounts[o.category]);assert.equal(o.referralPoints,undefined);
   for(const body of [{sourceId:o.sourceId},{...purchase(o),confirmSourcePurchase:false},{...purchase(o),sourceSaleAmount:o.returnMinSpend-1}])assert.equal((await a.request('/coupons/demo/issue',body)).status,400);
   const t=await a.request('/coupons/demo/issue',{...purchase(o),discountAmount:999999,referralPoints:9999});assert.equal(t.status,200);assert.equal(t.data.discount_amount,o.discountAmount);assert(t.data.expires_at);assert.equal(t.data.expired,0);
   assert.equal((await a.request('/coupons/demo/issue',purchase(o))).data.code,t.data.code);assert.notEqual((await b.request('/coupons/demo/issue',purchase(o))).data.code,t.data.code);
  }
  assert.equal((await a.request('/coupons/demo')).data.items.length,4);assert.equal((await a.request('/coupons/demo',undefined,'b'.repeat(32))).data.items.length,0);
  assert.equal(sqlite.prepare('SELECT sum(referral_points) AS n FROM demo_coupons').get().n,0);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,0);
  assert.equal((await a.request('/coupons/demo/issue',{...purchase(offers[0]),targetId:offers[1].targetId})).status,409);
 }finally{sqlite.close();}
});
test('purchase at B returns exactly one A coupon to original customer, no points or endless chain',async()=>{
 const {sqlite,DB}=database();try{
  const guest=await resident(DB,'손님'),clerk=await resident(DB,'시연 담당자'),o=(await guest.request('/coupons/demo')).data.offers[0];
  const t=(await guest.request('/coupons/demo/issue',purchase(o))).data,body={shopId:o.targetId,code:t.code,saleAmount:o.minSpend,confirmDemo:true};
  for(const [change,status] of [[{confirmDemo:false},400],[{shopId:o.sourceId},409],[{saleAmount:o.minSpend-1},400]])assert.equal((await clerk.request('/coupons/demo/redeem',{...body,...change})).status,status);
  assert.equal((await clerk.request('/coupons/demo/redeem',body,'b'.repeat(32))).status,409);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,0);
  const results=await Promise.all([clerk.request('/coupons/demo/redeem',body),clerk.request('/coupons/demo/redeem',body)]);assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const used=results.find(r=>r.status===200).data,r=used.returnCoupon;assert.equal(used.payable,o.minSpend-o.discountAmount);assert.equal(r.target_shop,o.sourceId);assert.equal(r.member_id,t.member_id);assert.equal(r.discount_amount,o.returnDiscountAmount);assert.equal(r.min_spend,o.returnMinSpend);assert.match(r.code,/^R-[A-F0-9]{12}$/);
  assert.equal((await clerk.request('/coupons/demo')).data.items.length,0);assert.equal((await guest.request('/coupons/demo')).data.items.length,2);
  let stats=(await guest.request('/coupons/demo')).data.stats.find(s=>s.shopId===o.sourceId);assert.equal(stats.issued,1);assert.equal(stats.revisits,0);
  assert.equal((await clerk.request('/coupons/demo/redeem',body)).status,409);assert.equal((await guest.request('/coupons/demo/issue',purchase(o))).data.code,t.code);
  const back={shopId:o.sourceId,code:r.code,saleAmount:r.min_spend,confirmDemo:true};
  assert.equal((await clerk.request('/coupons/demo/redeem',{...back,shopId:o.targetId})).status,409);assert.equal((await clerk.request('/coupons/demo/redeem',{...back,saleAmount:r.min_spend-1})).status,400);
  const end=await clerk.request('/coupons/demo/redeem',back);assert.equal(end.status,200);assert.equal(end.data.returnCoupon,null);assert.equal(end.data.revisitCompleted,true);assert.equal((await clerk.request('/coupons/demo/redeem',back)).status,409);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,1);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_referral_credits').get().n,0);
  stats=(await guest.request('/coupons/demo')).data.stats.find(s=>s.shopId===o.sourceId);assert.equal(stats.revisits,1);assert.equal((await guest.request('/coupons/redeem',{code:t.code})).status,403);
 }finally{sqlite.close();}
});
test('expired outbound and return tickets reject purchase confirmation',async()=>{
 const {sqlite,DB}=database();try{
  const a=await resident(DB,'만료 확인'),o=(await a.request('/coupons/demo')).data.offers[0],t=(await a.request('/coupons/demo/issue',purchase(o))).data;
  const body={shopId:o.targetId,code:t.code,saleAmount:o.minSpend,confirmDemo:true};
  sqlite.prepare("UPDATE demo_coupons SET expires_at=datetime('now','-1 second') WHERE code=?").run(t.code);assert.equal((await a.request('/coupons/demo/redeem',body)).status,409);assert.equal((await a.request('/coupons/demo')).data.items[0].expired,1);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,0);
  sqlite.prepare("UPDATE demo_coupons SET expires_at=datetime('now','+1 day') WHERE code=?").run(t.code);const r=(await a.request('/coupons/demo/redeem',body)).data.returnCoupon;
  sqlite.prepare("UPDATE demo_return_coupons SET expires_at=datetime('now','-1 second') WHERE code=?").run(r.code);assert.equal((await a.request('/coupons/demo/redeem',{shopId:o.sourceId,code:r.code,saleAmount:r.min_spend,confirmDemo:true})).status,409);
 }finally{sqlite.close();}
});
test('failed return issuance rolls back outbound redemption',async()=>{
 const {sqlite,DB}=database();try{
  const a=await resident(DB,'원자성 확인'),o=(await a.request('/coupons/demo')).data.offers[0],t=(await a.request('/coupons/demo/issue',purchase(o))).data,body={shopId:o.targetId,code:t.code,saleAmount:o.minSpend,confirmDemo:true};
  sqlite.exec("CREATE TRIGGER reject_return BEFORE INSERT ON demo_return_coupons BEGIN SELECT RAISE(ABORT,'test failure'); END;");
  assert.equal((await a.request('/coupons/demo/redeem',body)).status,503);assert.equal(sqlite.prepare('SELECT used_at FROM demo_coupons WHERE code=?').get(t.code).used_at,null);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,0);
  sqlite.exec('DROP TRIGGER reject_return');assert.equal((await a.request('/coupons/demo/redeem',body)).status,200);
 }finally{sqlite.close();}
});
test('new migration preserves old coupons, recommendations and archived point ledger',()=>{
 const sqlite=new DatabaseSync(':memory:');try{
  sqlite.exec('PRAGMA foreign_keys=ON');for(const file of migrations.filter(f=>!f.startsWith('0005')))sqlite.exec(fs.readFileSync(new URL(file,migrationDir),'utf8'));
  sqlite.exec("INSERT INTO members VALUES('member','기존 주민','hash'); INSERT INTO discoveries(room,author,nickname,shop_id,headline,reason) VALUES('legacy','member','기존 주민',2026951475,'기존 추천','보존할 글'); INSERT INTO proposals(id,room,sender,receiver,message,status) VALUES(1,'legacy',1,4,'기존 제휴','accepted'); INSERT INTO visitor_coupons(room,proposal_id,member_id,target_shop,code,benefit) VALUES('legacy',1,'member',4,'G-000000000001','기존 혜택'); INSERT INTO demo_coupons(room,member_id,source_shop,target_shop,code,discount_amount,min_spend,referral_points,used_at) VALUES('legacy','member',2026951475,2091688571,'D-000000000001',1000,5000,100,CURRENT_TIMESTAMP); INSERT INTO demo_referral_credits(coupon_id,room,shop_id,points) VALUES(1,'legacy',2026951475,100);");
  sqlite.exec(fs.readFileSync(new URL('0005_return_coupons.sql',migrationDir),'utf8'));assert.equal(sqlite.prepare('SELECT headline FROM discoveries').get().headline,'기존 추천');assert.equal(sqlite.prepare('SELECT benefit FROM visitor_coupons').get().benefit,'기존 혜택');assert(sqlite.prepare('SELECT expires_at FROM demo_coupons').get().expires_at);assert.equal(sqlite.prepare('SELECT points FROM demo_referral_credits').get().points,100);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM demo_return_coupons').get().n,0);
 }finally{sqlite.close();}
});
