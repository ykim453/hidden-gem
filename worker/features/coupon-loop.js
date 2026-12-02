// Demonstration only: purchase confirmation is simulated, never a merchant settlement.
const demoCouponLoop=[2026951475,2091688571,1418825189,1732008617];
const demoCouponRules={
  '음식점':{discountAmount:2000,minSpend:20000},
  '카페':{discountAmount:1000,minSpend:5000},
  '옷수선':{discountAmount:2000,minSpend:10000},
  '책방':{discountAmount:1500,minSpend:15000}
};
function getDemoCouponOffers(catalog){
  return demoCouponLoop.flatMap((id,index)=>{
    const source=catalog.find(s=>s.id===id);
    const target=catalog.find(s=>s.id===demoCouponLoop[(index+1)%demoCouponLoop.length]);
    const rule=target&&demoCouponRules[target.category],returnRule=source&&demoCouponRules[source.category];
    return source&&target&&rule&&returnRule?[{sourceId:source.id,targetId:target.id,sourceName:source.name,targetName:target.name,
      category:target.category,...rule,returnDiscountAmount:returnRule.discountAmount,returnMinSpend:returnRule.minSpend,validDays:14,demo:true}]:[];
  });
}
function demoCouponRecord(record,catalog){
  return {...record,demo:true,source:catalog.find(s=>s.id===record.source_shop)?.name||'소개 가게',
    store:catalog.find(s=>s.id===record.target_shop)?.name||'사용 가게'};
}
const demoTicketColumns='id,member_id,source_shop,target_shop,code,discount_amount,min_spend,issued_at,expires_at,used_at,sale_amount,(datetime(expires_at)<=CURRENT_TIMESTAMP) AS expired';
async function handleCouponLoop({db,room,author,catalog,path,body,write,stmt,rows}){
  const offers=getDemoCouponOffers(catalog);
  if(path==='/api/coupons/demo'&&!write){
    const [outbound,returns,stats]=await Promise.all([
      rows('SELECT '+demoTicketColumns+' FROM demo_coupons WHERE room=? AND member_id=? ORDER BY id DESC',room,author),
      rows('SELECT '+demoTicketColumns+' FROM demo_return_coupons WHERE room=? AND member_id=? ORDER BY id DESC',room,author),
      rows('SELECT target_shop AS shop_id,count(*) AS issued,sum(CASE WHEN used_at IS NOT NULL THEN 1 ELSE 0 END) AS revisits FROM demo_return_coupons WHERE room=? GROUP BY target_shop',room)
    ]);
    return json({offers,items:[...returns.map(c=>demoCouponRecord({...c,kind:'return'},catalog)),...outbound.map(c=>demoCouponRecord({...c,kind:'outbound'},catalog))],
      stats:demoCouponLoop.map(id=>({shopId:id,shop:catalog.find(s=>s.id===id)?.name,
        issued:stats.find(s=>s.shop_id===id)?.issued||0,revisits:stats.find(s=>s.shop_id===id)?.revisits||0})).filter(s=>s.shop)});
  }
  if(path==='/api/coupons/demo/issue'&&write){
    const offer=offers.find(o=>o.sourceId===body.sourceId);
    if(!offer||(body.targetId!==undefined&&body.targetId!==offer.targetId))return fail('시연 소개 가게와 사용 가게를 확인해 주세요.',409);
    const sale=body.sourceSaleAmount;
    if(body.confirmSourcePurchase!==true||!Number.isSafeInteger(sale)||sale<offer.returnMinSpend||sale>100000000)
      return fail('소개 가게에서 '+offer.returnMinSpend.toLocaleString('ko-KR')+'원 이상 구매한 상황을 확인해 주세요.');
    await stmt("INSERT INTO demo_coupons(room,member_id,source_shop,target_shop,code,discount_amount,min_spend,referral_points,source_sale_amount,expires_at) VALUES(?,?,?,?,?,?,?,0,?,datetime('now','+14 days')) ON CONFLICT(room,member_id,source_shop,target_shop) DO NOTHING",
      room,author,offer.sourceId,offer.targetId,'D-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),offer.discountAmount,offer.minSpend,sale).run();
    const issued=await stmt('SELECT '+demoTicketColumns+' FROM demo_coupons WHERE room=? AND member_id=? AND source_shop=? AND target_shop=?',room,author,offer.sourceId,offer.targetId).first();
    return json(demoCouponRecord({...issued,kind:'outbound'},catalog));
  }
  if(path==='/api/coupons/demo/redeem'&&write){
    if(body.confirmDemo!==true)return fail('실제 결제가 아닌 시연용 구매 확인임을 확인해 주세요.');
    const code=String(body.code||'').trim().toUpperCase();
    const store=catalog.find(s=>s.id===body.shopId&&demoCouponLoop.includes(s.id)),sale=body.saleAmount;
    if(!store||!/^[DR]-[A-F0-9]{12}$/.test(code)||!Number.isSafeInteger(sale)||sale<0||sale>100000000)return fail('시연 매장, 쿠폰 코드와 할인 전 구매 금액을 확인해 주세요.');
    const isReturn=code.startsWith('R-'),table=isReturn?'demo_return_coupons':'demo_coupons';
    const ticket=await stmt('SELECT '+demoTicketColumns+' FROM '+table+' WHERE room=? AND code=?',room,code).first();
    if(!ticket||ticket.target_shop!==store.id||ticket.used_at)return fail('이 시연 매장용 쿠폰이 아니거나 이미 사용했습니다.',409);
    if(ticket.expired||!ticket.expires_at)return fail('유효기간이 지난 쿠폰입니다.',409);
    if(sale<ticket.min_spend)return fail('이 쿠폰은 '+ticket.min_spend.toLocaleString('ko-KR')+'원 이상 구매 조건입니다.');
    const statements=[stmt('UPDATE '+table+' SET used_at=CURRENT_TIMESTAMP,redeemed_by=?,sale_amount=? WHERE room=? AND code=? AND target_shop=? AND used_at IS NULL AND datetime(expires_at)>CURRENT_TIMESTAMP',author,sale,room,code,store.id)];
    if(!isReturn){
      const original=catalog.find(s=>s.id===ticket.source_shop),rule=original&&demoCouponRules[original.category];
      if(!rule)return fail('재방문 가게의 쿠폰 조건을 찾을 수 없어요.',409);
      // Atomic use + one return ticket for the original customer, never the confirming clerk.
      statements.push(stmt("INSERT INTO demo_return_coupons(parent_coupon_id,room,member_id,source_shop,target_shop,code,discount_amount,min_spend,expires_at) SELECT id,room,member_id,target_shop,source_shop,?,?,?,datetime('now','+14 days') FROM demo_coupons WHERE room=? AND code=? AND target_shop=? AND redeemed_by=? AND used_at IS NOT NULL ON CONFLICT(parent_coupon_id) DO NOTHING",
        'R-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),rule.discountAmount,rule.minSpend,room,code,store.id,author));
    }
    const result=await db.batch(statements);
    if(!result[0].meta.changes)return fail('이미 사용했거나 유효기간이 지난 시연 쿠폰입니다.',409);
    const returnTicket=!isReturn?await stmt('SELECT '+demoTicketColumns+' FROM demo_return_coupons WHERE parent_coupon_id=?',ticket.id).first():null;
    return json({demo:true,store:store.name,discountAmount:ticket.discount_amount,payable:sale-ticket.discount_amount,
      returnCoupon:returnTicket?demoCouponRecord({...returnTicket,kind:'return'},catalog):null,revisitCompleted:isReturn});
  }
  return fail('요청을 찾을 수 없어요.',404);
}
