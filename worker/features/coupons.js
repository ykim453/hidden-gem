const coupon = side => side + '-' + crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();

const redemptionAmounts = 'purchase_amount, discount_amount, purchase_amount - discount_amount AS payable_amount';
const visitorCouponFields = `proposal_id, target_shop, target_name, issuer_name,
  COALESCE(issuer_shop, (
    SELECT CASE WHEN p.receiver=target_shop THEN p.sender WHEN p.sender=target_shop THEN p.receiver END
    FROM proposals p WHERE p.id=visitor_coupons.proposal_id AND p.room=visitor_coupons.room
  )) AS issuer_shop,
  code, benefit, purchase_ref, issuer_purchase, issued_at, expires_at, used_at, ${redemptionAmounts},
  (member_id IS NOT NULL) AS claimed,
  CASE WHEN used_at IS NOT NULL THEN 'used'
       WHEN expires_at <= CURRENT_TIMESTAMP THEN 'expired'
       ELSE 'available' END AS status`;

function visitorCouponDetails(row, catalog) {
  const {issuer_name, target_name, claimed, ...ticket} = row;
  return {...ticket,
    claimed: Boolean(claimed),
    issuer:issuer_name || catalog.find(item=>item.id===ticket.issuer_shop)?.name || null,
    store:target_name || catalog.find(item=>item.id===ticket.target_shop)?.name || null};
}

async function handleCoupons({ db, room, author, shop, catalog, path, body, write }) {
  if(!write && path==='/api/coupons'){
    const data=await db.prepare(`SELECT ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND member_id=? ORDER BY id DESC`).bind(room,author).all();
    return json(data.results.map(c=>visitorCouponDetails(c,catalog)));
  }
  if(!write && path==='/api/coupons/issued'){
    if(!shop) return fail('발행 가게의 승인된 점주만 발행 내역을 확인할 수 있어요.',403);
    const data=await db.prepare(`SELECT ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND issuer_shop=? ORDER BY id DESC LIMIT 50`).bind(room,shop.id).all();
    return json(data.results.map(c=>visitorCouponDetails(c,catalog)));
  }
  if(write && path==='/api/coupons/issue'){
    if(!shop) return fail('발행 가게의 승인된 점주만 매출 확인 후 옆가게 쿠폰을 발행할 수 있어요.',403);
    if ('purchaseAmount' in body || 'discountAmount' in body) return fail('사용처 결제 금액과 할인액은 사용처 점주가 쿠폰 사용 시 확인해요.');
    const proposalId = Number(body.proposalId);
    const p=await db.prepare("SELECT id,sender,receiver FROM proposals WHERE room=? AND id=? AND status='accepted'").bind(room,proposalId).first();
    const target=catalog.find(s=>s.id===body.shopId);
    if(!p || !target?.claimed || !target.benefit.trim() || ![p.sender,p.receiver].includes(shop.id) || ![p.sender,p.receiver].includes(target.id) || target.id===shop.id){
      return fail('수락된 제휴의 상대 가게로만 옆가게 쿠폰을 발행할 수 있어요.',409);
    }
    if(!isText(body.purchaseRef,64)) return fail('매출 건을 구분할 영수증 번호를 64자 이내로 입력해 주세요.');
    const purchaseRef = body.purchaseRef.trim().normalize('NFC');
    const issuerPurchase = body.issuerPurchase;
    if(!Number.isSafeInteger(issuerPurchase) || issuerPurchase < 5000 || issuerPurchase > 100000000){
      return fail('옆가게 쿠폰은 발행 가게에서 5,000원 이상(최대 1억 원) 결제한 매출부터 발행할 수 있어요.');
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const inserted = await db.prepare(`INSERT INTO visitor_coupons
        (room,proposal_id,member_id,issued_by,target_shop,code,benefit,issuer_shop,issuer_name,target_name,expires_at,purchase_ref,issuer_purchase)
        VALUES(?,?,NULL,?,?,?,?,?,?,?,datetime('now','+30 days'),?,?)
        ON CONFLICT DO NOTHING RETURNING ${visitorCouponFields}`)
        .bind(room,p.id,author,target.id,coupon('G'),target.benefit,shop.id,shop.name,target.name,purchaseRef,issuerPurchase).first();
      if (inserted) return json(visitorCouponDetails(inserted,catalog));
      const existing = await db.prepare(`SELECT ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND issuer_shop=? AND purchase_ref=?`)
        .bind(room,shop.id,purchaseRef).first();
      if (!existing) continue;
      if (existing.proposal_id !== p.id || existing.target_shop !== target.id || existing.issuer_purchase !== issuerPurchase) {
        return fail('이 영수증 번호로 이미 다른 제휴 쿠폰이 발행됐어요. 새 매출의 영수증 번호를 입력해 주세요.',409);
      }
      return json(visitorCouponDetails(existing,catalog));
    }
    return fail('발행이 지연되고 있어요. 같은 요청으로 다시 시도해 주세요.',503);
  }
  if (write && path === '/api/coupons/claim') {
    const code = String(body.code || '').trim().toUpperCase();
    if (!/^G-[A-F0-9]{12}$/.test(code)) return fail('G-로 시작하는 옆가게 쿠폰 코드를 확인해 주세요.');
    const existing = await db.prepare(`SELECT member_id, ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND code=?`).bind(room,code).first();
    if (!existing) return fail('등록할 수 있는 옆가게 쿠폰을 찾을 수 없어요.',404);
    if (shop && (shop.id === existing.issuer_shop || shop.id === existing.target_shop)) {
      return fail('해당 제휴에 참여한 점주는 손님 쿠폰을 본인 쿠폰함에 등록할 수 없어요.',403);
    }
    if (existing.member_id === author) {
      const {member_id, ...rest} = existing;
      return json(visitorCouponDetails(rest,catalog));
    }
    if (existing.member_id) return fail('이미 다른 손님 쿠폰함에 등록된 쿠폰이에요.',409);
    if (existing.status !== 'available') return fail('이미 사용했거나 사용 기한이 지난 쿠폰은 등록할 수 없어요.',409);
    const claimed = await db.prepare(`UPDATE visitor_coupons SET member_id=?
      WHERE room=? AND code=? AND member_id IS NULL AND used_at IS NULL
      AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
      RETURNING ${visitorCouponFields}`).bind(author,room,code).first();
    return claimed ? json(visitorCouponDetails(claimed,catalog)) : fail('쿠폰을 등록할 수 없어요. 상태를 다시 확인해 주세요.',409);
  }
  if (write && path === '/api/coupons/lookup') {
    if (!shop) return fail('사용처의 승인된 점주만 쿠폰을 확인할 수 있어요.',403);
    const code=String(body.code || '').trim().toUpperCase();
    if (!/^G-[A-F0-9]{12}$/.test(code)) return fail('옆가게 쿠폰 코드를 확인해 주세요.');
    const ticket=await db.prepare(`SELECT ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND target_shop=? AND code=?`)
      .bind(room,shop.id,code).first();
    return ticket ? json(visitorCouponDetails(ticket,catalog)) : fail('이 매장에서 발급 내역을 확인할 수 없는 쿠폰이에요.',404);
  }
  if (write && path === '/api/coupons/redeem') {
    if(!shop)return fail('혜택을 제공하는 매장의 승인된 점주만 사용 확인할 수 있어요.',403);
    const code = String(body.code || '').trim().toUpperCase();
    const {purchaseAmount, discountAmount} = body;
    const hasAmounts = purchaseAmount !== undefined || discountAmount !== undefined;
    if(/^G-[A-F0-9]{12}$/.test(code)){
      if (hasAmounts && (!Number.isSafeInteger(purchaseAmount) || purchaseAmount < 1 || purchaseAmount > 100000000 ||
          !Number.isSafeInteger(discountAmount) || discountAmount < 1 || discountAmount > purchaseAmount)) {
        return fail('구매금액은 1원~1억원, 할인액은 구매금액 이내의 양의 정수로 입력해 주세요.');
      }
      const used=await db.prepare(`UPDATE visitor_coupons SET used_at=CURRENT_TIMESTAMP, purchase_amount=?, discount_amount=?
                                   WHERE room=? AND code=? AND target_shop=? AND used_at IS NULL
                                   AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
                                   RETURNING benefit,used_at,${redemptionAmounts}`)
        .bind(purchaseAmount ?? null, discountAmount ?? null, room, code, shop.id).first();
      return used?json({shop:shop.name,...used}):fail('사용처, 유효기간 또는 사용 완료 여부를 다시 확인해 주세요.',409);
    }
    if (!/^[AB]-[A-F0-9]{12}$/.test(code)) return fail('코드를 확인해 주세요.');
    if (hasAmounts) return fail('이전 제휴 코드는 금액 입력 없이 사용 확인해 주세요.');
    const a = code.startsWith('A-');
    const [own,other,allowed,issuer] = a ? ['used_a','used_b','receiver','sender'] : ['used_b','used_a','sender','receiver'];
    const sql = "UPDATE proposals SET "+own+"=1, status=CASE WHEN "+other+"=1 THEN 'completed' ELSE 'accepted' END WHERE room=? AND "+(a?'code_a':'code_b')+"=? AND "+own+"=0 AND status='accepted' AND (?=0 OR "+allowed+"=?) RETURNING status, "+issuer+" AS issuer, used_a+used_b AS count";
    const row = await db.prepare(sql).bind(room,code,shop?.id || 0,shop?.id || 0).first();
    return row ? json({status:row.status,count:row.count,shop:catalog.find(s=>s.id===row.issuer).name}) : fail('사용할 수 없는 코드예요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
