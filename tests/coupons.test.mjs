import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';

const migrationDir=new URL('../drizzle/',import.meta.url);
const migrations=fs.readdirSync(migrationDir).filter(file=>file.endsWith('.sql')).sort();
function database(files = migrations){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  for(const file of files)sqlite.exec(fs.readFileSync(new URL(file,migrationDir),'utf8'));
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
  try {
    DB.prepare('INSERT INTO members(id,nickname,recovery_hash,kakao_id) VALUES(?,?,?,?)').bind(id,name,recoveryHash,'kakao-'+id).run();
  } catch {
    DB.prepare('INSERT INTO members(id,nickname,recovery_hash) VALUES(?,?,?)').bind(id,name,recoveryHash).run();
  }
  DB.prepare("INSERT INTO member_sessions VALUES(?,?,datetime('now','+30 days'))").bind(sessionDigest,id).run();
  return client(DB,'a'.repeat(32),'gem_session='+sessionToken);
}

test('renaming keeps the account and changes only its own recommendation bylines', async()=>{
  const {sqlite,DB}=database();
  try {
    const first=await resident(DB,'같은 이름'),second=await resident(DB,'같은 이름');
    const firstId=(await first.request('/session')).data.user.id;
    const otherId=(await second.request('/session')).data.user.id;
    for (const [member,headline] of [[first,'첫 추천'],[second,'다른 추천']]) {
      assert.equal((await member.request('/gems/post',{shopId:2026951475,headline,reason:'따뜻한 전',photo:''})).status,201);
    }
    assert.equal((await client(DB).request('/session/nickname',{nickname:'홍길동'})).status,401);
    assert.equal((await first.request('/session/nickname',{nickname:'   '})).status,400);
    assert.equal((await first.request('/session/nickname',{nickname:'가'.repeat(25)})).status,400);
    assert.equal((await first.request('/session/nickname',{nickname:' 홍길동 ',memberId:otherId})).status,200);
    assert.deepEqual((await first.request('/session')).data.user,{id:firstId,name:'홍길동'});
    assert.equal((await second.request('/session')).data.user.name,'같은 이름');
    const posts=(await first.request('/gems')).data.posts;
    assert.equal(posts.find(p=>p.headline==='첫 추천').nickname,'홍길동');
    assert.equal(posts.find(p=>p.headline==='다른 추천').nickname,'같은 이름');
  } finally { sqlite.close(); }
});

test('multiple recommendations keep one shop card and preserve all text',async()=>{
  const {sqlite,DB}=database();
  try{
    const a=await resident(DB,'주민 A'),b=await resident(DB,'주민 B');
    const shopId=2026951475;
    for(const [c,headline] of [[a,'첫 추천'],[b,'두 번째 추천']])assert.equal((await c.request('/gems/post',{shopId,headline,reason:'이웃이 직접 남긴 추천입니다.',photo:''})).status,201);
    const state=(await a.request('/gems')).data;
    assert.equal(state.cards.length,7);assert.equal(state.cards.filter(c=>c.shop_id===shopId).length,1);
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

test('only accepted partnerships issue real coupons per sale and only the target shop redeems', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32), from = 2026951475, to = 2091688571;
  try {
    const guest = await resident(DB, '구매자'), other = await resident(DB, '다른 구매자');
    const owner = await resident(DB, '가게 주인');
    const issuerOwner = await resident(DB, '소개한 가게 점주');
    const ownerId = sqlite.prepare('SELECT id FROM members WHERE nickname=?').get('가게 주인').id;
    const issuerOwnerId = (await issuerOwner.request('/session')).data.user.id;
    assert.deepEqual((await guest.request('/coupons')).data, []);
    assert.equal((await guest.request('/coupons/issued')).status, 403);
    assert.equal((await guest.request('/coupons/demo')).status, 404);
    assert.equal((await guest.request('/gems')).data.demoCouponOffers, undefined);
    sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'음료 할인','approved')").run(room,to,ownerId);
    sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'사이드 제공','approved')").run(room,from,issuerOwnerId);
    const proposalId = Number(sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message) VALUES(?,?,?,'제휴 신청')").run(room,from,to).lastInsertRowid);
    const input = {proposalId, shopId:to, purchaseRef:'20261204-001', issuerPurchase:18000};
    assert.equal((await guest.request('/coupons/issue',input)).status,403);
    assert.equal((await issuerOwner.request('/coupons/issue',input)).status,409);
    sqlite.prepare("UPDATE proposals SET status='accepted' WHERE id=?").run(proposalId);
    assert.equal((await guest.request('/coupons/issue',input)).status,403);
    assert.equal((await owner.request('/coupons/issue',input)).status,409);
    assert.equal((await issuerOwner.request('/coupons/issue',{...input,purchaseRef:'   '})).status,400);
    assert.equal((await issuerOwner.request('/coupons/issue',{...input,issuerPurchase:0})).status,400);
    assert.equal((await issuerOwner.request('/coupons/issue',{...input,issuerPurchase:4999})).status,400);
    const issued = await issuerOwner.request('/coupons/issue',input);
    assert.equal(issued.status,200);
    assert.match(issued.data.code,/^G-[A-F0-9]{12}$/);
    assert.equal(issued.data.issuer_shop,from);
    assert.equal(issued.data.target_shop,to);
    assert.equal(issued.data.benefit,'음료 할인');
    assert.equal(issued.data.purchase_ref,'20261204-001');
    assert.equal(issued.data.issuer_purchase,18000);
    assert.equal(issued.data.claimed,false);
    assert.ok(issued.data.issuer && issued.data.store);
    assert.equal(issued.data.status,'available');
    assert.equal(Date.parse(issued.data.expires_at+'Z')-Date.parse(issued.data.issued_at+'Z'),30*86400000);
    // Exact retry for the same sale is idempotent; conflicting sale details on the same receipt are rejected.
    assert.deepEqual((await issuerOwner.request('/coupons/issue',input)).data,issued.data);
    assert.equal((await issuerOwner.request('/coupons/issue',{...input,issuerPurchase:25000})).status,409);
    assert.equal((await issuerOwner.request('/coupons/issued')).data.length,1);
    assert.deepEqual((await guest.request('/coupons')).data,[]);
    // Owners cannot claim customer coupons; guest claims it once and another guest cannot hijack it.
    assert.equal((await issuerOwner.request('/coupons/claim',{code:issued.data.code})).status,403);
    assert.equal((await owner.request('/coupons/claim',{code:issued.data.code})).status,403);
    const claimed = await guest.request('/coupons/claim',{code:issued.data.code.toLowerCase()});
    assert.equal(claimed.status,200);
    assert.equal(claimed.data.claimed,true);
    assert.equal((await guest.request('/coupons/claim',{code:issued.data.code})).status,200);
    assert.equal((await other.request('/coupons/claim',{code:issued.data.code})).status,409);
    assert.equal((await guest.request('/coupons')).data.length,1);
    assert.deepEqual((await other.request('/coupons')).data,[]);
    const code={code:issued.data.code};
    assert.equal((await client(DB).request('/coupons/lookup',code)).status,401);
    assert.equal((await guest.request('/coupons/lookup',code)).status,403);
    assert.equal((await issuerOwner.request('/coupons/lookup',code)).status,404);
    assert.equal((await issuerOwner.request('/coupons/redeem',code)).status,409);
    assert.deepEqual((await owner.request('/coupons/lookup',{code:issued.data.code.toLowerCase()})).data,claimed.data);
    assert.equal((await owner.request('/coupons/lookup',{code:'invalid'})).status,400);
    assert.equal((await guest.request('/coupons/redeem',{code:issued.data.code})).status,403);
    const simultaneous=await Promise.all([owner.request('/coupons/redeem',code),owner.request('/coupons/redeem',code)]);
    assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,409]);
    assert.ok((await guest.request('/coupons')).data[0].used_at);
    assert.equal((await owner.request('/coupons/lookup',code)).data.status,'used');
    assert.equal((await owner.request('/coupons/redeem',{code:issued.data.code})).status,409);
    const second=(await issuerOwner.request('/coupons/issue',{...input,purchaseRef:'20261204-002'})).data;
    assert.equal((await other.request('/coupons/claim',{code:second.code})).status,200);
    sqlite.prepare('UPDATE visitor_coupons SET expires_at=CURRENT_TIMESTAMP WHERE code=?').run(second.code);
    assert.equal((await owner.request('/coupons/lookup',{code:second.code})).data.status,'expired');
    assert.equal((await owner.request('/coupons/redeem',{code:second.code})).status,409);
    assert.equal((await other.request('/coupons')).data[0].status,'expired');
  } finally { sqlite.close(); }
});

test('a practice QR can be issued once and redeemed exactly once across devices and rooms', async () => {
  const {sqlite,DB} = database();
  try {
    const issuer = client(DB), phone = client(DB, 'b'.repeat(32)), browser = client(DB, '');
    const issue = {issuerShopId:2026951475, targetShopId:2091688571, purchaseAmount:19000,
      faceAmount:2000, requestId:crypto.randomUUID(), issuer:'다른 발행처', store:'다른 사용처'};
    const issuePath = '/practice-coupons/issue', lookupPath = '/practice-coupons/lookup', redeemPath = '/practice-coupons/redeem';
    const [first,retry] = await Promise.all([issuer.request(issuePath,issue), issuer.request(issuePath,issue)]);
    assert.equal(first.status,200);
    assert.deepEqual(retry,first);
    const ticket = first.data;
    assert.match(ticket.code,/^D-[A-F0-9]{12}$/);
    assert.deepEqual([ticket.issuer,ticket.store,ticket.issuer_purchase,ticket.face_amount],['전야제','커피퐁당',19000,2000]);
    assert.deepEqual([ticket.issuer_shop,ticket.target_shop,ticket.used_at,ticket.purchase_amount,ticket.status],
      [issue.issuerShopId,issue.targetShopId,null,null,'available']);
    assert.equal(ticket.request_id,undefined);
    assert.match(ticket.expires_at,/Z$/);
    assert.equal(Date.parse(ticket.expires_at)-Date.parse(ticket.issued_at),30*86400000);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM practice_coupons').get().n,1);
    assert.deepEqual(await browser.request(lookupPath,{code:ticket.code}),first);
    const member = await resident(DB,'다른 기기');
    assert.deepEqual(await member.request(lookupPath,{code:ticket.code.toLowerCase(),shopId:String(issue.targetShopId)},'c'.repeat(32)),first);
    assert.equal((await phone.request(lookupPath,{code:ticket.code,shopId:issue.issuerShopId})).status,409);
    assert.equal((await phone.request(lookupPath,{code:'G-'+ticket.code.slice(2)})).status,400);
    assert.deepEqual((await member.request('/coupons')).data,[]);
    const ownerId=(await member.request('/session')).data.user.id;
    sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'','approved')")
      .run('a'.repeat(32),issue.targetShopId,ownerId);
    assert.equal((await member.request('/coupons/redeem',{code:ticket.code})).status,400);
    const payment={code:ticket.code,shopId:issue.targetShopId,purchaseAmount:8500,discountAmount:1200};
    const attempts=await Promise.all([phone.request(redeemPath,payment), browser.request(redeemPath,payment)]);
    assert.deepEqual(attempts.map(result=>result.status).sort(),[200,409]);
    const receipt=attempts.find(result=>result.status===200);
    assert.deepEqual([receipt.data.purchase_amount,receipt.data.discount_amount,receipt.data.payable_amount],[8500,1200,7300]);
    assert.equal(receipt.data.status,'used');
    assert.match(receipt.data.used_at,/Z$/);
    assert.deepEqual(await issuer.request(lookupPath,{code:ticket.code}),receipt);
    assert.deepEqual(await issuer.request(issuePath,issue),receipt);
    assert.deepEqual((await member.request('/coupons')).data,[]);
    for (const table of ['visitor_coupons','stamp_programs','stamp_cards','stamp_transactions'])
      assert.equal(sqlite.prepare('SELECT count(*) AS n FROM '+table).get().n,0);
  } finally { sqlite.close(); }
});

test('practice payments reject invalid shops, amounts, reused requests and expired codes', async () => {
  const {sqlite,DB}=database();
  try {
    const device=client(DB);
    const issue={issuerShopId:2026951475,targetShopId:2091688571,purchaseAmount:15000,faceAmount:1500,requestId:crypto.randomUUID()};
    const issuePath='/practice-coupons/issue', lookupPath='/practice-coupons/lookup', redeemPath='/practice-coupons/redeem';
    sqlite.prepare('INSERT INTO discoveries_shops(room,name,district,category,address) VALUES(?,?,?,?,?)')
      .run('a'.repeat(32),'다른 가게','동네','카페','동네 1길');
    const catalog=(await device.request('/shops')).data;
    assert.equal(catalog.filter(shop=>shop.practiceEligible).length,7);
    const custom=catalog.find(shop=>shop.name==='다른 가게');
    assert.equal(custom.practiceEligible,false);
    for (const invalid of [{issuerShopId:0},{targetShopId:'999999'},{targetShopId:issue.issuerShopId},
      {targetShopId:custom.id},{issuerShopId:[issue.issuerShopId]},{purchaseAmount:'15000'},{purchaseAmount:-1},{faceAmount:0},
      {faceAmount:1.5},{faceAmount:100000001},{requestId:'1'},{requestId:null}])
      assert.equal((await device.request(issuePath,{...issue,...invalid})).status,400);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM practice_coupons').get().n,0);
    const {data:ticket}=await device.request(issuePath,issue);
    assert.equal((await device.request(issuePath,{...issue,faceAmount:100})).status,409);
    assert.equal((await device.request(lookupPath,{requestId:issue.requestId})).status,400);
    assert.equal((await device.request(lookupPath,{code:'D-000000000000'})).status,404);
    assert.equal((await device.request('/practice-coupons/list',{})).status,404);
    const payment={code:ticket.code,shopId:issue.targetShopId,purchaseAmount:8500,discountAmount:1500};
    for (const [override,status] of [[{shopId:null},400],[{shopId:issue.issuerShopId},409],[{purchaseAmount:1},400],
      [{purchaseAmount:'8500'},400],[{purchaseAmount:100000001},400],[{discountAmount:0},400],
      [{discountAmount:1.2},400],[{discountAmount:1501},409]])
      assert.equal((await device.request(redeemPath,{...payment,...override})).status,status);
    assert.equal((await device.request(lookupPath,{code:ticket.code})).data.status,'available');
    sqlite.prepare('UPDATE practice_coupons SET expires_at=CURRENT_TIMESTAMP WHERE code=?').run(ticket.code);
    assert.equal((await device.request(lookupPath,{code:ticket.code})).data.status,'expired');
    assert.equal((await device.request(redeemPath,payment)).status,409);
    assert.equal(sqlite.prepare('SELECT used_at FROM practice_coupons WHERE code=?').get(ticket.code).used_at,null);
  } finally { sqlite.close(); }
});

test('only the redeeming shop can record purchase and discount amounts once', async () => {
  const {sqlite, DB}=database();
  const room='a'.repeat(32), issuerShop=2026951475, targetShop=2091688571;
  try {
    const guest=await resident(DB,'손님'), owner=await resident(DB,'사용처'), issuer=await resident(DB,'발행처');
    const approve=sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'음료 할인','approved')");
    approve.run(room, targetShop, (await owner.request('/session')).data.user.id);
    approve.run(room, issuerShop, (await issuer.request('/session')).data.user.id);
    const proposalId=Number(sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message,status) VALUES(?,?,?,'제휴','accepted')")
      .run(room,issuerShop,targetShop).lastInsertRowid);
    const offer={proposalId,shopId:targetShop,purchaseRef:'20261204-R1',issuerPurchase:15000}, amounts={purchaseAmount:5000,discountAmount:1000};
    assert.equal((await issuer.request('/coupons/issue',{...offer,...amounts})).status,400);
    const ticket=(await issuer.request('/coupons/issue',offer)).data;
    assert.equal((await guest.request('/coupons/claim',{code:ticket.code})).status,200);
    assert.equal(ticket.purchase_amount,null);
    assert.equal(ticket.discount_amount,null);
    assert.equal(ticket.payable_amount,null);
    const post=(actor,values)=>actor.request('/coupons/redeem',{code:ticket.code,...values});
    assert.equal((await post(guest,amounts)).status,403);
    assert.equal((await post(issuer,amounts)).status,409);
    assert.equal((await owner.request('/coupons/redeem',{code:'D-0123456789AB',...amounts})).status,400);
    for (const invalid of [
      {purchaseAmount:5000}, {discountAmount:1000}, {...amounts,purchaseAmount:null},
      {...amounts,discountAmount:-1}, {...amounts,discountAmount:0}, {...amounts,discountAmount:5001},
      {...amounts,discountAmount:'1000'}, {...amounts,purchaseAmount:5000.5}, {...amounts,purchaseAmount:100000001}
    ]) assert.equal((await post(owner,invalid)).status,400);
    assert.equal((await owner.request('/coupons/lookup',{code:ticket.code})).data.status,'available');
    const alternatives=[amounts,{purchaseAmount:9000,discountAmount:9000}];
    const attempts=await Promise.all(alternatives.map(value=>post(owner,value)));
    assert.deepEqual(attempts.map(result=>result.status).sort(),[200,409]);
    const success=attempts.findIndex(result=>result.status===200);
    const {purchaseAmount,discountAmount}=alternatives[success];
    const receipt=(await owner.request('/coupons/lookup',{code:ticket.code})).data;
    const wallet=(await guest.request('/coupons')).data[0];
    for (const saved of [attempts[success].data,receipt,wallet]) {
      assert.equal(saved.purchase_amount,purchaseAmount);
      assert.equal(saved.discount_amount,discountAmount);
      assert.equal(saved.payable_amount,purchaseAmount-discountAmount);
    }
    assert.equal(receipt.status,'used');
    assert.ok((await guest.request('/stamps')).data.cards.every(card=>card.balance===0));
  } finally {sqlite.close();}
});

test('a purchase adds one stamp and a later purchase can spend ten at the same shop', async () => {
  const {sqlite,DB}=database();
  const room='a'.repeat(32), shopId=2026951475, otherShop=2091688571;
  try {
    const guest=await resident(DB,'손님'), second=await resident(DB,'다른 손님');
    const owner=await resident(DB,'점주'), otherOwner=await resident(DB,'다른 매장 점주');
    const approve=sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'','approved')");
    approve.run(room,shopId,(await owner.request('/session')).data.user.id);
    approve.run(room,otherShop,(await otherOwner.request('/session')).data.user.id);
    assert.equal((await client(DB).request('/stamps')).status,401);
    const program={shopId,benefit:'재방문 결제 1,000원 할인'};
    assert.equal((await guest.request('/stamps/program',program)).status,403);
    assert.equal((await owner.request('/stamps/program',program)).status,200);
    const wallet=await guest.request('/stamps');
    assert.equal(wallet.status,200);
    assert.equal(wallet.data.threshold,10);
    const cardOf=(wallet,id)=>wallet.cards.find(card=>card.shopId===id);
    assert.equal(cardOf(wallet.data,shopId).balance,0);
    assert.equal(cardOf(wallet.data,shopId).benefit,program.benefit);
    const {code}=(await guest.request('/stamps/card',{shopId})).data;
    assert.ok(code);
    assert.equal((await guest.request('/stamps/card',{shopId})).data.code,code);
    const tx=(purchaseRef,action)=>({shopId,code,purchaseRef,action});
    assert.equal((await guest.request('/stamps/transaction',tx('100','earn'))).status,403);
    assert.equal((await owner.request('/stamps/transaction',tx('100','redeem'))).status,409);
    const first=tx('20261204-001','earn');
    for(const result of await Promise.all([owner.request('/stamps/transaction',first),owner.request('/stamps/transaction',first)])){
      assert.equal(result.status,200); assert.equal(result.data.balance,1);
    }
    for(let i=2;i<=12;i++){
      const result=await owner.request('/stamps/transaction',tx('20261204-'+String(i).padStart(3,'0'),'earn'));
      assert.equal(result.status,200); assert.equal(result.data.balance,i);
    }
    assert.equal((await owner.request('/stamps/transaction',tx('20261204-012','redeem'))).status,409);
    assert.equal((await otherOwner.request('/stamps/program',{shopId:otherShop,benefit:'다른 가게 할인'})).status,200);
    assert.ok((await otherOwner.request('/stamps/transaction',{...tx('20261204-013','redeem'),shopId:otherShop})).status>=400);
    const attempts=await Promise.all(['013','014'].map(n=>owner.request('/stamps/transaction',tx('20261204-'+n,'redeem'))));
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
    const success=attempts.findIndex(r=>r.status===200);
    const retry=await owner.request('/stamps/transaction',tx('20261204-'+['013','014'][success],'redeem'));
    assert.equal(retry.status,200);
    assert.equal(retry.data.balance,2);
    const updated=(await guest.request('/stamps')).data;
    assert.equal(cardOf(updated,shopId).balance,2);
    assert.equal(cardOf(updated,otherShop).balance,0);
    assert.equal(cardOf((await second.request('/stamps')).data,shopId).balance,0);
    assert.equal(cardOf((await guest.request('/stamps',undefined,'b'.repeat(32))).data,shopId).balance,0);
    // Multi-stamp earning (Mega Coffee style: e.g. 3 drinks on 1 receipt) & invalid quantity checks
    for (const badQty of [0, -1, 11, 1.5, '3']) {
      assert.equal((await owner.request('/stamps/transaction',{...tx('20261204-BAD','earn'),quantity:badQty})).status,400);
    }
    const multi=await owner.request('/stamps/transaction',{...tx('20261204-015','earn'),quantity:3});
    assert.equal(multi.status,200);
    assert.equal(multi.data.quantity,3);
    assert.equal(multi.data.balance,5);
    // Exact idempotent retry succeeds; conflicting quantity on the same receipt fails
    assert.equal((await owner.request('/stamps/transaction',{...tx('20261204-015','earn'),quantity:3})).data.balance,5);
    assert.equal((await owner.request('/stamps/transaction',{...tx('20261204-015','earn'),quantity:2})).status,409);
    assert.deepEqual((await guest.request('/coupons')).data,[]);
  } finally { sqlite.close(); }
});

test('a shop owner can run stamps without registering a partner coupon benefit',async()=>{
  const {sqlite,DB}=database();
  const shopId=2026951475;
  try {
    const owner=await resident(DB,'도장만 운영하는 점주');
    const result=await owner.request('/claims',{shopId});
    assert.equal(result.status,201);
    sqlite.prepare("UPDATE ownership_requests SET status='approved' WHERE id=?").run(result.data.id);
    assert.equal((await owner.request('/session')).data.shop.id,shopId);
    assert.equal((await owner.request('/stamps/program',{shopId,benefit:'다음 구매 할인'})).status,200);
    const publicShop=(await client(DB).request('/shops')).data.find(item=>item.id===shopId);
    assert.equal(publicShop.stampBenefit,'다음 구매 할인');
    assert.equal(publicShop.benefit,'');
    assert.deepEqual((await owner.request('/coupons')).data,[]);
    assert.equal((await owner.request('/session')).data.shop.benefit,'');
    const guest=await resident(DB,'다른 방문자'), otherOwner=await resident(DB,'제휴 발행 점주'), otherShopId=2091688571;
    sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'제휴 할인','approved')")
      .run('a'.repeat(32),otherShopId,(await otherOwner.request('/session')).data.user.id);
    const partnerId=Number(sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message,status) VALUES(?,?,?,'','accepted')").run('a'.repeat(32),otherShopId,shopId).lastInsertRowid);
    const offer={proposalId:partnerId,shopId,purchaseRef:'20261204-S1',issuerPurchase:12000};
    assert.equal((await otherOwner.request('/coupons/issue',offer)).status,409);
    const optIn={shopId,benefit:'제휴 손님 할인'};
    assert.equal((await guest.request('/swaps/benefit',optIn)).status,403);
    assert.equal((await owner.request('/swaps/benefit',optIn)).status,200);
    const issued=await otherOwner.request('/coupons/issue',offer);
    assert.equal(issued.status,200);
    assert.equal((await guest.request('/coupons/claim',{code:issued.data.code})).status,200);
    assert.equal((await guest.request('/coupons')).data[0].benefit,optIn.benefit);
  }finally{sqlite.close();}
});

test('upgrade removes only demonstration data and preserves existing records', async () => {
  const removal = '0006_remove_demo_coupons.sql';
  const {sqlite, DB} = database(migrations.filter(name => name < removal));
  try {
    const guest = await resident(DB,'기존 이용자'), shopId = 2026951475;
    assert.equal((await guest.request('/gems/post',{shopId,headline:'가게 추천',reason:'직접 등록한 추천입니다.',photo:''})).status,201);
    const member = sqlite.prepare('SELECT id FROM members').get().id, room = 'a'.repeat(32);
    sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message,status) VALUES(?,?,?,'협업','accepted')").run(room,shopId,2091688571);
    sqlite.prepare("INSERT INTO visitor_coupons(room,proposal_id,member_id,target_shop,code,benefit) VALUES(?,1,?,?,'G-000000000010','음료 할인')").run(room,member,shopId);
    sqlite.prepare("INSERT INTO demo_coupons(room,member_id,source_shop,target_shop,code,discount_amount,min_spend,referral_points) VALUES(?,?,1,2,'DEMO',1,2,0)").run(room,member);
    sqlite.prepare("INSERT INTO demo_return_coupons(parent_coupon_id,room,member_id,source_shop,target_shop,code,discount_amount,min_spend,expires_at) VALUES(1,?,?,2,1,'RETURN',1,2,'2026-12-31')").run(room,member);
    sqlite.prepare("INSERT INTO demo_referral_credits(coupon_id,room,shop_id,points) VALUES(1,?,1,1)").run(room);
    const migration = fs.readFileSync(new URL(removal,migrationDir),'utf8');
    sqlite.exec(migration);
    sqlite.exec(migration);
    for(const file of migrations.filter(name=>name>removal))sqlite.exec(fs.readFileSync(new URL(file,migrationDir),'utf8'));
    assert.equal(sqlite.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name GLOB 'demo_*'").get().n,0);
    assert.equal(sqlite.prepare('SELECT count(*) AS n FROM members').get().n,1);
    const oldTicket=(await guest.request('/coupons')).data[0];
    assert.equal(oldTicket.code,'G-000000000010');
    assert.equal(oldTicket.issuer_shop,2091688571);
    assert.ok(oldTicket.issuer && oldTicket.store);
    assert.equal(oldTicket.expires_at,null);
    assert.equal(oldTicket.status,'available');
    assert.equal((await guest.request('/gems')).data.posts.filter(post => post.mine).length,1);
  } finally { sqlite.close(); }
});

test('partnerships allow same-region different-category shops and reject distant regions or same category', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32);
  const incheonFood = 2026951475; // 전야제 (인천 부평동 · 음식점)
  const incheonCafe = 2091688571; // 커피퐁당 (인천 만수동 · 카페)
  try {
    const ownerFood = await resident(DB, '전야제 점주');
    const ownerCafe = await resident(DB, '커피퐁당 점주');
    const ownerBook = await resident(DB, '서울서점 점주');
    const ownerLocal = await resident(DB, '서울카페 점주');
    const approve = sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'제휴 할인','approved')");
    approve.run(room, incheonFood, (await ownerFood.request('/session')).data.user.id);
    approve.run(room, incheonCafe, (await ownerCafe.request('/session')).data.user.id);

    // Default catalog excludes removed Hoengseong shop and only includes Incheon shops
    const defaultShops = (await ownerFood.request('/shops')).data;
    assert.equal(defaultShops.some(s => s.id === 1732008617), false);

    // Legacy proposal referencing a removed shop does not crash /api/swaps
    sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message,status) VALUES(?,?,?,'이전 기록','accepted')")
      .run(room, incheonFood, 1732008617);
    assert.equal((await ownerFood.request('/swaps')).status, 200);

    // Same metropolitan region (인천) + different category succeeds via API
    const proposal = await ownerFood.request('/swaps', {shopId: incheonCafe, message: '인천 이웃 제휴해요'});
    assert.equal(proposal.status, 201);
    assert.equal((await ownerCafe.request('/swaps/' + proposal.data.id + '/accept', {})).status, 200);

    // Boundary check: 5,000 KRW minimum issuerPurchase succeeds
    assert.equal((await ownerFood.request('/coupons/issue', {
      proposalId: proposal.data.id, shopId: incheonCafe, purchaseRef: '20261204-MIN5000', issuerPurchase: 5000
    })).status, 200);

    // Distant region (인천 vs 서울 마포구) is rejected
    assert.equal((await ownerBook.request('/gems/post', {
      name: '연남 책방', district: '연남동', category: '책방', address: '서울 마포구 동교로 200',
      headline: '골목 서점', reason: '조용한 동네 책방', photo: ''
    })).status, 201);
    const distantBook = (await ownerBook.request('/shops')).data.find(s => s.name === '연남 책방');
    approve.run(room, distantBook.id, (await ownerBook.request('/session')).data.user.id);
    assert.equal((await ownerFood.request('/swaps', {shopId: distantBook.id, message: '원거리 제휴'})).status, 400);

    // Resident-registered shop in same district (연남동) + different category succeeds
    assert.equal((await ownerLocal.request('/gems/post', {
      name: '연남 로스터스', district: '연남동', category: '카페', address: '서울 마포구 동교로 204',
      headline: '서점 옆 카페', reason: '책 사고 들르기 좋아요', photo: ''
    })).status, 201);
    const localShop = (await ownerLocal.request('/shops')).data.find(s => s.name === '연남 로스터스');
    approve.run(room, localShop.id, (await ownerLocal.request('/session')).data.user.id);
    const localProposal = await ownerLocal.request('/swaps', {shopId: distantBook.id, message: '같은 연남동 제휴'});
    assert.equal(localProposal.status, 201);

    // Same category in same region is still rejected
    const ownerSameCat = await resident(DB, '인천음식점 점주');
    assert.equal((await ownerSameCat.request('/gems/post', {
      name: '부평 국밥', district: '부평동', category: '음식점', address: '인천 부평구 부평대로 10',
      headline: '든든한 국밥', reason: '점심 단골집', photo: ''
    })).status, 201);
    const sameCatShop = (await ownerSameCat.request('/shops')).data.find(s => s.name === '부평 국밥');
    approve.run(room, sameCatShop.id, (await ownerSameCat.request('/session')).data.user.id);
    assert.equal((await ownerFood.request('/swaps', {shopId: sameCatShop.id, message: '같은 업종'})).status, 400);
  } finally { sqlite.close(); }
});

test('a shop issues one partner coupon per sale so multiple purchases can issue coupons for chosen partner shops', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32);
  const issuerShop = 2026951475; // 전야제 (인천 · 음식점)
  const partnerCafe = 2091688571; // 커피퐁당 (인천 · 카페)
  const partnerTailor = 1418825189; // 진수선실 (인천 · 옷수선)
  try {
    const ownerIssuer = await resident(DB, '전야제 점주');
    const ownerCafe = await resident(DB, '커피퐁당 점주');
    const ownerTailor = await resident(DB, '진수선실 점주');
    const customerA = await resident(DB, '단골 A');
    const approve = sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'제휴 2,000원 할인','approved')");
    approve.run(room, issuerShop, (await ownerIssuer.request('/session')).data.user.id);
    approve.run(room, partnerCafe, (await ownerCafe.request('/session')).data.user.id);
    approve.run(room, partnerTailor, (await ownerTailor.request('/session')).data.user.id);

    const pCafe = (await ownerIssuer.request('/swaps', {shopId: partnerCafe, message: '카페 제휴'})).data.id;
    const pTailor = (await ownerIssuer.request('/swaps', {shopId: partnerTailor, message: '수선실 제휴'})).data.id;
    assert.equal((await ownerCafe.request('/swaps/' + pCafe + '/accept', {})).status, 200);
    assert.equal((await ownerTailor.request('/swaps/' + pTailor + '/accept', {})).status, 200);

    // Sale 1 -> customer chooses partnerCafe; Sale 2 -> customer chooses partnerTailor
    const c1 = await ownerIssuer.request('/coupons/issue', {
      proposalId: pCafe, shopId: partnerCafe, purchaseRef: '20261204-A01', issuerPurchase: 22000
    });
    const c2 = await ownerIssuer.request('/coupons/issue', {
      proposalId: pTailor, shopId: partnerTailor, purchaseRef: '20261204-A02', issuerPurchase: 19000
    });
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);
    assert.notEqual(c1.data.code, c2.data.code);

    // Sale 3 -> customer can also receive another coupon for partnerCafe (no permanent 1-per-account block)
    const c3 = await ownerIssuer.request('/coupons/issue', {
      proposalId: pCafe, shopId: partnerCafe, purchaseRef: '20261204-A03', issuerPurchase: 25000
    });
    assert.equal(c3.status, 200);
    assert.notEqual(c3.data.code, c1.data.code);

    // Same receipt cannot be reused for a different partner shop
    assert.equal((await ownerIssuer.request('/coupons/issue', {
      proposalId: pTailor, shopId: partnerTailor, purchaseRef: '20261204-A01', issuerPurchase: 22000
    })).status, 409);

    // Customer A can claim multiple coupons (including two for partnerCafe) into their wallet
    assert.equal((await customerA.request('/coupons/claim', {code: c1.data.code})).status, 200);
    assert.equal((await customerA.request('/coupons/claim', {code: c2.data.code})).status, 200);
    assert.equal((await customerA.request('/coupons')).data.length, 2);

    // Unclaimed QR coupon (c3) can also be redeemed directly at the partner shop via QR without claiming first
    assert.equal((await ownerCafe.request('/coupons/redeem', {
      code: c3.data.code, purchaseAmount: 8000, discountAmount: 2000
    })).status, 200);

    // Issuer sees accurate issued/redeemed counts and history
    const swaps = (await ownerIssuer.request('/swaps')).data;
    assert.equal(swaps.find(s => s.partnerId === partnerCafe).issued, 2);
    assert.equal(swaps.find(s => s.partnerId === partnerTailor).issued, 1);
    assert.equal((await ownerIssuer.request('/coupons/issued')).data.length, 3);
  } finally { sqlite.close(); }
});

test('session cookie sets Secure only on HTTPS or forwarded HTTPS requests', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32);
  const env = { DB, KAKAO_REST_API_KEY: 'test-key' };
  try {
    const logout = (url, extraHeaders = {}) => worker.fetch(new Request(url, {
      method: 'POST',
      headers: { 'X-Swap-Room': room, 'content-type': 'application/json', ...extraHeaders },
      body: JSON.stringify({})
    }), env);
    const oauthStart = (url, extraHeaders = {}) => worker.fetch(new Request(url, {
      method: 'GET',
      headers: extraHeaders
    }), env);

    const httpsRes = await logout('https://hidden-gem.test/api/session/logout');
    assert.equal(httpsRes.status, 200);
    const httpsCookie = httpsRes.headers.get('set-cookie') || '';
    assert.match(httpsCookie, /HttpOnly/);
    assert.match(httpsCookie, /SameSite=Strict/);
    assert.match(httpsCookie, /;\s*Secure/);

    const lanHttpRes = await logout('http://192.168.0.10:3000/api/session/logout');
    assert.equal(lanHttpRes.status, 200);
    const lanCookie = lanHttpRes.headers.get('set-cookie') || '';
    assert.match(lanCookie, /HttpOnly/);
    assert.match(lanCookie, /SameSite=Strict/);
    assert.doesNotMatch(lanCookie, /;\s*Secure/);

    const forwardedHttpsRes = await logout('http://192.168.0.10:3000/api/session/logout', { 'X-Forwarded-Proto': 'https' });
    assert.equal(forwardedHttpsRes.status, 200);
    assert.match(forwardedHttpsRes.headers.get('set-cookie') || '', /;\s*Secure/);

    const oauthHttps = await oauthStart(`https://hidden-gem.test/api/auth/kakao/start?room=${room}`);
    assert.match(oauthHttps.headers.get('set-cookie') || '', /SameSite=Lax/);
    assert.match(oauthHttps.headers.get('set-cookie') || '', /;\s*Secure/);
    const oauthLan = await oauthStart(`http://192.168.0.10:3000/api/auth/kakao/start?room=${room}`);
    assert.doesNotMatch(oauthLan.headers.get('set-cookie') || '', /;\s*Secure/);
  } finally { sqlite.close(); }
});

test('consolidated stylesheets are served without !important and legacy CSS routes return 404', async () => {
  const {sqlite, DB} = database();
  try {
    const indexRes = await worker.fetch(new Request('https://hidden-gem.test/'), { DB });
    assert.equal(indexRes.status, 200);
    const html = await indexRes.text();
    const expected = ['/styles/tokens.css', '/styles/layout.css', '/styles/pages.css', '/styles/coupons.css'];
    for (const href of expected) {
      assert.ok(html.includes(href), 'index.html should reference ' + href);
      const cssRes = await worker.fetch(new Request('https://hidden-gem.test' + href), { DB });
      assert.equal(cssRes.status, 200);
      assert.match(cssRes.headers.get('content-type') || '', /text\/css/);
      const css = await cssRes.text();
      assert.ok(css.length > 0);
      assert.equal(css.includes('!important'), false, href + ' should not contain !important');
    }
    const legacyRes = await worker.fetch(new Request('https://hidden-gem.test/style.css'), { DB });
    assert.equal(legacyRes.status, 404);
  } finally { sqlite.close(); }
});

test('approved shop owner can save structured menu items and invalid menu rows are rejected', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32);
  const shopId = 2091688571; // 커피퐁당
  try {
    const owner = await resident(DB, '커피퐁당 점주');
    const ownerId = (await owner.request('/session')).data.user.id;
    sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'아메리카노 500원 할인','approved')")
      .run(room, shopId, ownerId);

    const payload = {
      shopId,
      address: '인천 남동구 만수로 77',
      directions: '만수역 도보 5분',
      hours: '매일 09:00 - 21:00',
      phone: '032-462-1234',
      facilities: ['포장', '무선 인터넷'],
      menu: [{ name: '아메리카노', price: 4500 }, { name: '카페라떼', price: 5000 }]
    };
    assert.equal((await owner.request('/shops/information', payload)).status, 200);
    const updatedShop = (await owner.request('/shops')).data.find(s => s.id === shopId);
    assert.deepEqual(updatedShop.business.menu, payload.menu);
    assert.ok(updatedShop.business.updatedAt);
    assert.ok(!updatedShop.business.sample);

    assert.equal((await owner.request('/shops/information', {
      ...payload, menu: [{ name: '', price: 4500 }]
    })).status, 400);
    assert.equal((await owner.request('/shops/information', {
      ...payload, menu: [{ name: '아메리카노', price: -100 }]
    })).status, 400);
  } finally { sqlite.close(); }
});

test('admin desk supports session login, owner approve/revoke, content moderation, and logout', async () => {
  const {sqlite, DB} = database();
  const room = 'a'.repeat(32);
  const adminKey = 'b'.repeat(64);
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(adminKey));
  const ADMIN_KEY_HASH = Array.from(new Uint8Array(hashBuf), b => b.toString(16).padStart(2, '0')).join('');
  let adminCookie = '';
  async function adminCall(path, body, extraHeaders = {}) {
    const res = await worker.fetch(new Request('https://hidden-gem.test/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'X-Swap-Room': room,
        ...(adminCookie ? { Cookie: adminCookie } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...extraHeaders
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    }), { DB, ADMIN_KEY_HASH });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) adminCookie = setCookie.includes('Max-Age=0') ? '' : setCookie.split(';')[0];
    return { status: res.status, data: await res.json(), setCookie };
  }

  try {
    // 1. Unauthenticated requests are rejected
    assert.deepEqual((await adminCall('/management/session')).data, { authenticated: false });
    assert.equal((await adminCall('/management/overview')).status, 403);
    assert.equal((await adminCall('/management/login', { key: 'c'.repeat(64) })).status, 403);

    // 2. Login establishes HttpOnly cookie session
    const login = await adminCall('/management/login', { key: adminKey });
    assert.equal(login.status, 200);
    assert.match(login.setCookie || '', /gem_admin=[a-f0-9]{48}; Path=\/; HttpOnly; Secure; SameSite=Strict/);
    assert.deepEqual((await adminCall('/management/session')).data, { authenticated: true });

    // 3. Create resident claim, discovery, and access report (+ neighbor check)
    const userA = await resident(DB, '점주 후보');
    const userB = await resident(DB, '이웃 확인자');
    const claimRes = await userA.request('/claims', { shopId: 2026951475, benefit: '음료 1천원 할인' });
    assert.equal(claimRes.status, 201);
    assert.equal((await userA.request('/gems/post', { shopId: 2026951475, headline: '스팸 테스트 글', reason: '삭제 검증용 글입니다.', photo: '' })).status, 201);
    const tinyPhoto = 'data:image/jpeg;base64,AA==';
    assert.equal((await userA.request('/gems/access', {
      shopId: 2026951475, photo: tinyPhoto, observedOn: '2026-12-01',
      wheelchair: '혼자 진입 가능', threshold: '문턱 없음', stroller: '유아차 진입 가능', order: '직원 주문 가능'
    })).status, 201);
    const reports = (await userB.request('/gems/access/2026951475')).data;
    assert.equal(reports.length, 1);
    assert.equal((await userB.request('/gems/confirm', { id: reports[0].id })).status, 200);

    // 4. Overview reflects pending claim, discovery, and access report
    let overview = (await adminCall('/management/overview')).data;
    assert.equal(overview.pendingClaims.length, 1);
    assert.equal(overview.approvedOwners.length, 0);
    assert.equal(overview.discoveries.length, 1);
    assert.equal(overview.accessReports.length, 1);
    assert.equal(overview.accessReports[0].checks, 1);

    // 5. Approve claim, verify approved list, then revoke and verify re-claim works
    assert.equal((await adminCall('/management/claims', { id: claimRes.data.id, status: 'approved' })).status, 200);
    overview = (await adminCall('/management/overview')).data;
    assert.equal(overview.approvedOwners.length, 1);
    assert.equal((await userA.request('/session')).data.shop.id, 2026951475);

    assert.equal((await adminCall('/management/claims', { id: claimRes.data.id, status: 'revoked' })).status, 200);
    assert.equal((await userA.request('/session')).data.shop, null);
    assert.equal((await userA.request('/claims', { shopId: 2026951475, benefit: '' })).status, 201);

    // 6. Delete discovery and access report (with FK child access_checks)
    assert.equal((await adminCall('/management/discoveries/delete', { id: overview.discoveries[0].id })).status, 200);
    assert.equal((await adminCall('/management/access/delete', { id: overview.accessReports[0].id })).status, 200);
    overview = (await adminCall('/management/overview')).data;
    assert.equal(overview.discoveries.length, 0);
    assert.equal(overview.accessReports.length, 0);

    // 7. Logout invalidates admin session cookie
    assert.equal((await adminCall('/management/logout', {})).status, 200);
    assert.deepEqual((await adminCall('/management/session')).data, { authenticated: false });
    assert.equal((await adminCall('/management/overview')).status, 403);
  } finally { sqlite.close(); }
});

test('address-based shop recommendation creates new shop and gracefully appends when name+district already exists', async () => {
  const { sqlite, DB } = database();
  try {
    const a = await resident(DB, '주소 등록 주민');
    const b = await resident(DB, '중복 추천 주민');
    const longAddress = '인천광역시 부평구 경원대로1367번길 42-1 1층 102호 (부평동 골목 안쪽)';
    const created = await a.request('/gems/post', {
      name: '골목 떡방앗간',
      district: '부평동',
      category: '음식점',
      address: longAddress,
      headline: '아침마다 갓 찐 백설기가 맛있는 곳',
      reason: '주소 검색으로 새로 찾은 부평동 골목 방앗간입니다.',
      photo: ''
    });
    assert.equal(created.status, 201);
    const shops = (await a.request('/shops')).data;
    const added = shops.find(s => s.name === '골목 떡방앗간' && s.district === '부평동');
    assert.ok(added);
    assert.equal(added.address, longAddress);

    // Recommending an already-registered shop by name+district without shopId appends to that shop cleanly
    const appended = await b.request('/gems/post', {
      name: '전야제',
      district: '부평동',
      category: '음식점',
      address: '인천 부평구 경원대로1367번길 12 1층',
      headline: '주소 검색으로 남긴 전야제 추천',
      reason: '이미 등록된 가게라도 오류 없이 추천글이 이어집니다.',
      photo: ''
    });
    assert.equal(appended.status, 201);
    const gems = (await b.request('/gems')).data;
    assert.equal(gems.posts.filter(p => p.shop_id === 2026951475 && !p.catalog_post).length, 1);
    assert.equal(gems.cards.filter(c => c.shop_id === 2026951475).length, 1);
  } finally { sqlite.close(); }
});

test('partner coupons support 6-digit short codes, 4-digit store PIN redemption, and 5-attempt lockout with owner fallback', async () => {
  const { sqlite, DB } = database();
  const room = 'a'.repeat(32);
  const issuerShop = 2026951475; // 전야제
  const targetShop = 2091688571; // 커피퐁당
  try {
    const issuerOwner = await resident(DB, '전야제 점주');
    const targetOwner = await resident(DB, '커피퐁당 점주');
    const guest = await resident(DB, '손님 A');
    const stranger = await resident(DB, '다른 손님');

    const approve = sqlite.prepare("INSERT INTO ownership_requests(room,shop_id,member_id,benefit,status) VALUES(?,?,?,'아메리카노 1,000원 할인','approved')");
    approve.run(room, issuerShop, (await issuerOwner.request('/session')).data.user.id);
    approve.run(room, targetShop, (await targetOwner.request('/session')).data.user.id);
    const proposalId = Number(sqlite.prepare("INSERT INTO proposals(room,sender,receiver,message,status) VALUES(?,?,?,'제휴','accepted')")
      .run(room, issuerShop, targetShop).lastInsertRowid);

    // 1. Non-owners cannot view/set store PIN; invalid PIN format is rejected
    assert.equal((await guest.request('/coupons/pin')).status, 403);
    assert.equal((await guest.request('/coupons/pin', { pin: '1234' })).status, 403);
    assert.deepEqual((await targetOwner.request('/coupons/pin')).data, { hasPin: false, updatedAt: null });
    for (const badPin of ['', '123', '12345', 'abcd', '12 34']) {
      assert.equal((await targetOwner.request('/coupons/pin', { pin: badPin })).status, 400);
    }

    // 2. Issuing generates a 6-digit short_code alongside G-code; guest claims using spaced 6-digit code
    const issued = await issuerOwner.request('/coupons/issue', {
      proposalId, shopId: targetShop, purchaseRef: '20261207-PIN01', issuerPurchase: 15000
    });
    assert.equal(issued.status, 200);
    assert.match(issued.data.short_code, /^\d{6}$/);
    assert.equal(issued.data.target_has_pin, false);
    const spacedShort = issued.data.short_code.slice(0, 3) + ' ' + issued.data.short_code.slice(3);
    const claimed = await guest.request('/coupons/claim', { code: spacedShort });
    assert.equal(claimed.status, 200);
    assert.equal(claimed.data.code, issued.data.code);
    assert.equal(claimed.data.short_code, issued.data.short_code);

    // 3. Before target shop sets a PIN, redeem-pin returns 409
    assert.equal((await guest.request('/coupons/redeem-pin', { code: issued.data.short_code, pin: '2580' })).status, 409);

    // 4. Target owner sets 4-digit store PIN; guest wallet reflects target_has_pin = true
    assert.equal((await targetOwner.request('/coupons/pin', { pin: '2580' })).status, 200);
    assert.equal((await targetOwner.request('/coupons/pin')).data.hasPin, true);
    assert.equal((await guest.request('/coupons')).data[0].target_has_pin, true);

    // 5. Another user cannot redeem guest's coupon via PIN; wrong PIN returns 403
    assert.equal((await stranger.request('/coupons/redeem-pin', { code: issued.data.code, pin: '2580' })).status, 404);
    assert.equal((await guest.request('/coupons/redeem-pin', { code: issued.data.code, pin: '0000' })).status, 403);

    // 6. Correct PIN redeems once atomically with amounts; repeat returns 409
    const redeemed = await guest.request('/coupons/redeem-pin', {
      code: spacedShort, pin: '2580', purchaseAmount: 9000, discountAmount: 1000
    });
    assert.equal(redeemed.status, 200);
    assert.equal(redeemed.data.payable_amount, 8000);
    assert.equal((await guest.request('/coupons/redeem-pin', { code: issued.data.code, pin: '2580' })).status, 409);
    assert.equal((await guest.request('/coupons')).data[0].status, 'used');

    // 7. 5 wrong PIN attempts lock PIN entry (429), while owner lookup & redeem via 6-digit short code still succeeds
    const second = (await issuerOwner.request('/coupons/issue', {
      proposalId, shopId: targetShop, purchaseRef: '20261207-PIN02', issuerPurchase: 12000
    })).data;
    const dashedShort = second.short_code.slice(0, 3) + '-' + second.short_code.slice(3);
    assert.equal((await guest.request('/coupons/claim', { code: dashedShort })).status, 200);
    for (let i = 0; i < 4; i++) {
      assert.equal((await guest.request('/coupons/redeem-pin', { code: second.code, pin: '9999' })).status, 403);
    }
    assert.equal((await guest.request('/coupons/redeem-pin', { code: second.code, pin: '9999' })).status, 429);
    assert.equal((await guest.request('/coupons/redeem-pin', { code: second.code, pin: '2580' })).status, 429);
    const guestTickets = (await guest.request('/coupons')).data;
    assert.equal(guestTickets.find(t => t.code === second.code).pin_locked, true);

    const lookedUp = await targetOwner.request('/coupons/lookup', { code: dashedShort });
    assert.equal(lookedUp.status, 200);
    assert.equal(lookedUp.data.code, second.code);
    assert.equal((await targetOwner.request('/coupons/redeem', {
      code: spacedShort === dashedShort ? second.code : dashedShort,
      purchaseAmount: 7000, discountAmount: 1000
    })).status, 200);
    assert.equal((await targetOwner.request('/coupons/lookup', { code: second.short_code })).data.status, 'used');
  } finally { sqlite.close(); }
});

test('kakao oauth supports real authorization flow, csrf/replay defense, re-login, and account linking', async () => {
  const { sqlite, DB } = database();
  const room = 'b'.repeat(32);
  let lastTokenBody = '';
  let mockProfile = { id: 42424242, kakao_account: { profile: { nickname: '카카오 이광빈' } } };

  const mockKakao = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      if (req.method === 'POST' && req.url === '/oauth/token') {
        lastTokenBody = Buffer.concat(chunks).toString('utf8');
        const params = new URLSearchParams(lastTokenBody);
        if (params.get('code') === 'bad-code') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: 'mock-access-' + params.get('code') }));
        return;
      }
      if (req.method === 'GET' && req.url === '/v2/user/me') {
        if (req.headers.authorization !== 'Bearer mock-access-good-code') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ msg: 'unauthorized' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(mockProfile));
        return;
      }
      res.writeHead(404);
      res.end();
    });
  });

  await new Promise(resolve => mockKakao.listen(0, '127.0.0.1', resolve));
  const { port } = mockKakao.address();
  const mockBase = `http://127.0.0.1:${port}`;
  const kakaoEnv = {
    DB,
    KAKAO_REST_API_KEY: 'test-kakao-rest-key',
    KAKAO_CLIENT_SECRET: 'test-kakao-secret',
    KAKAO_AUTH_BASE: mockBase,
    KAKAO_API_BASE: mockBase
  };

  function getSetCookies(res) {
    return typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
  }
  function extractCookiePair(cookies, name) {
    const match = cookies.find(c => c.startsWith(name + '='));
    return match ? match.split(';')[0] : '';
  }

  try {
    // 1. Unconfigured fallback
    const unconfSession = await (await worker.fetch(new Request('https://hidden-gem.test/api/session', {
      headers: { 'X-Swap-Room': room }
    }), { DB })).json();
    assert.deepEqual(unconfSession.auth, { kakaoEnabled: false, kakaoLinked: false });

    const unconfStart = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/start?room=${room}`), { DB });
    assert.equal(unconfStart.status, 302);
    assert.equal(unconfStart.headers.get('location'), `/?auth_error=kakao_unconfigured#room=${room}`);

    // 2. Configured session exposes kakaoEnabled: true
    const confSession = await (await worker.fetch(new Request('https://hidden-gem.test/api/session', {
      headers: { 'X-Swap-Room': room }
    }), kakaoEnv)).json();
    assert.deepEqual(confSession.auth, { kakaoEnabled: true, kakaoLinked: false });

    // 3. Start OAuth issues state cookie & Kakao authorize redirect
    const startRes = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/start?room=${room}`), kakaoEnv);
    assert.equal(startRes.status, 302);
    const authorizeUrl = new URL(startRes.headers.get('location'));
    assert.equal(authorizeUrl.origin + authorizeUrl.pathname, mockBase + '/oauth/authorize');
    assert.equal(authorizeUrl.searchParams.get('client_id'), 'test-kakao-rest-key');
    assert.equal(authorizeUrl.searchParams.get('redirect_uri'), 'https://hidden-gem.test/api/auth/kakao/callback');
    assert.equal(authorizeUrl.searchParams.get('response_type'), 'code');
    const state = authorizeUrl.searchParams.get('state');
    assert.match(state, /^[a-f0-9]{32}$/);
    const startCookies = getSetCookies(startRes);
    const stateCookieRaw = startCookies.find(c => c.startsWith('gem_oauth_state='));
    assert.ok(stateCookieRaw.includes('HttpOnly') && stateCookieRaw.includes('SameSite=Lax'));
    const stateCookie = stateCookieRaw.split(';')[0];

    // 4. CSRF defense: callback without matching state cookie fails
    const csrfRes = await worker.fetch(
      new Request(`https://hidden-gem.test/api/auth/kakao/callback?code=good-code&state=${state}`),
      kakaoEnv
    );
    assert.equal(csrfRes.status, 302);
    assert.equal(csrfRes.headers.get('location'), '/?auth_error=kakao_invalid_state');

    // 5. Successful Kakao callback creates member, sets session cookie, preserves room hash
    const cbRes = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/callback?code=good-code&state=${state}`, {
      headers: { Cookie: stateCookie }
    }), kakaoEnv);
    assert.equal(cbRes.status, 302);
    assert.equal(cbRes.headers.get('location'), `/?auth=kakao#room=${room}`);
    assert.ok(lastTokenBody.includes('client_secret=test-kakao-secret'));
    const cbCookies = getSetCookies(cbRes);
    const sessionPair = extractCookiePair(cbCookies, 'gem_session');
    assert.ok(sessionPair.startsWith('gem_session='));
    assert.ok(cbCookies.find(c => c.startsWith('gem_session=')).includes('SameSite=Strict'));

    const loggedSession = await (await worker.fetch(new Request('https://hidden-gem.test/api/session', {
      headers: { 'X-Swap-Room': room, Cookie: sessionPair }
    }), kakaoEnv)).json();
    assert.equal(loggedSession.user.name, '카카오 이광빈');
    assert.deepEqual(loggedSession.auth, { kakaoEnabled: true, kakaoLinked: true });
    const firstMemberId = loggedSession.user.id;

    // 6. Replay defense: reusing the same state fails
    const replayRes = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/callback?code=good-code&state=${state}`, {
      headers: { Cookie: stateCookie }
    }), kakaoEnv);
    assert.equal(replayRes.status, 302);
    assert.equal(replayRes.headers.get('location'), '/?auth_error=kakao_invalid_state');

    // 7. User cancel flow
    const cancelStart = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/start?room=${room}`), kakaoEnv);
    const cancelState = new URL(cancelStart.headers.get('location')).searchParams.get('state');
    const cancelCookie = extractCookiePair(getSetCookies(cancelStart), 'gem_oauth_state');
    const cancelCb = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/callback?error=access_denied&state=${cancelState}`, {
      headers: { Cookie: cancelCookie }
    }), kakaoEnv);
    assert.equal(cancelCb.status, 302);
    assert.equal(cancelCb.headers.get('location'), `/?auth_error=kakao_cancelled#room=${room}`);

    // 8. Re-login with same Kakao ID reuses the exact same member account
    const reloginStart = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/start?room=${room}`), kakaoEnv);
    const reloginState = new URL(reloginStart.headers.get('location')).searchParams.get('state');
    const reloginStateCookie = extractCookiePair(getSetCookies(reloginStart), 'gem_oauth_state');
    const reloginCb = await worker.fetch(new Request(`https://hidden-gem.test/api/auth/kakao/callback?code=good-code&state=${reloginState}`, {
      headers: { Cookie: reloginStateCookie }
    }), kakaoEnv);
    const reloginSessionPair = extractCookiePair(getSetCookies(reloginCb), 'gem_session');
    const reloginSession = await (await worker.fetch(new Request('https://hidden-gem.test/api/session', {
      headers: { 'X-Swap-Room': room, Cookie: reloginSessionPair }
    }), kakaoEnv)).json();
    assert.equal(reloginSession.user.id, firstMemberId);

    // 9. Legacy guest join and recovery login endpoints are rejected (Kakao-only login)
    const joinRes = await worker.fetch(new Request('https://hidden-gem.test/api/session/join', {
      method: 'POST',
      headers: { 'X-Swap-Room': room, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: '기존 이웃' })
    }), kakaoEnv);
    assert.equal(joinRes.status, 403);
    const loginRes = await worker.fetch(new Request('https://hidden-gem.test/api/session/login', {
      method: 'POST',
      headers: { 'X-Swap-Room': room, 'content-type': 'application/json' },
      body: JSON.stringify({ recovery: 'a'.repeat(48) })
    }), kakaoEnv);
    assert.equal(loginRes.status, 403);
  } finally {
    await new Promise(resolve => mockKakao.close(resolve));
    sqlite.close();
  }
});




