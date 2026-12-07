const coupon = side => side + '-' + crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
const shortCoupon = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
const shopPinHash = (room, shopId, pin) => digest('shop-pin:' + room + ':' + shopId + ':' + pin);
const maxPinAttempts = 5;

function parsePartnerCouponInput(raw) {
  const trimmed = String(raw || '').trim();
  const upper = trimmed.toUpperCase();
  if (/^G-[A-F0-9]{12}$/.test(upper)) return { col: 'code', value: upper };
  const digits = trimmed.replace(/[\s-]/g, '');
  if (/^\d{6}$/.test(digits)) return { col: 'short_code', value: digits };
  return null;
}

const redemptionAmounts = 'purchase_amount, discount_amount, purchase_amount - discount_amount AS payable_amount';
const visitorCouponFields = `proposal_id, target_shop, target_name, issuer_name,
  COALESCE(issuer_shop, (
    SELECT CASE WHEN p.receiver=target_shop THEN p.sender WHEN p.sender=target_shop THEN p.receiver END
    FROM proposals p WHERE p.id=visitor_coupons.proposal_id AND p.room=visitor_coupons.room
  )) AS issuer_shop,
  code, short_code, pin_attempts,
  EXISTS(SELECT 1 FROM shop_pins sp WHERE sp.room=visitor_coupons.room AND sp.shop_id=visitor_coupons.target_shop) AS target_has_pin,
  benefit, purchase_ref, issuer_purchase, issued_at, expires_at, used_at, ${redemptionAmounts},
  (member_id IS NOT NULL) AS claimed,
  CASE WHEN used_at IS NOT NULL THEN 'used'
       WHEN expires_at <= CURRENT_TIMESTAMP THEN 'expired'
       ELSE 'available' END AS status`;

function visitorCouponDetails(row, catalog) {
  const {issuer_name, target_name, claimed, target_has_pin, pin_attempts, ...ticket} = row;
  return {...ticket,
    claimed: Boolean(claimed),
    target_has_pin: Boolean(target_has_pin),
    pin_locked: Number(pin_attempts || 0) >= maxPinAttempts,
    issuer:issuer_name || catalog.find(item=>item.id===ticket.issuer_shop)?.name || null,
    store:target_name || catalog.find(item=>item.id===ticket.target_shop)?.name || null};
}

function validateRedemptionAmounts(purchaseAmount, discountAmount) {
  const hasAmounts = purchaseAmount !== undefined || discountAmount !== undefined;
  if (!hasAmounts) return { hasAmounts: false, purchaseAmount: null, discountAmount: null };
  if (!Number.isSafeInteger(purchaseAmount) || purchaseAmount < 1 || purchaseAmount > 100000000 ||
      !Number.isSafeInteger(discountAmount) || discountAmount < 1 || discountAmount > purchaseAmount) {
    return { error: '구매금액은 1원~1억원, 할인액은 구매금액 이내의 양의 정수로 입력해 주세요.' };
  }
  return { hasAmounts: true, purchaseAmount, discountAmount };
}

async function handleCoupons({ db, room, author, shop, catalog, path, body, write }) {
  if (!write && path === '/api/coupons/pin') {
    if (!shop) return fail('승인된 점주만 매장 직원 확인 PIN을 조회할 수 있어요.', 403);
    const row = await db.prepare('SELECT updated_at FROM shop_pins WHERE room=? AND shop_id=?').bind(room, shop.id).first();
    return json({ hasPin: Boolean(row), updatedAt: row?.updated_at || null });
  }
  if (write && path === '/api/coupons/pin') {
    if (!shop) return fail('승인된 점주만 매장 직원 확인 PIN을 설정할 수 있어요.', 403);
    const pin = String(body.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) return fail('매장 직원 확인 PIN은 숫자 4자리로 입력해 주세요.');
    const hash = await shopPinHash(room, shop.id, pin);
    await db.prepare(`INSERT INTO shop_pins(room, shop_id, pin_hash, updated_at)
      VALUES(?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(room, shop_id) DO UPDATE SET pin_hash=excluded.pin_hash, updated_at=CURRENT_TIMESTAMP`)
      .bind(room, shop.id, hash).run();
    return json({ ok: true, hasPin: true });
  }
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
    for (let attempt = 0; attempt < 5; attempt++) {
      const inserted = await db.prepare(`INSERT INTO visitor_coupons
        (room,proposal_id,member_id,issued_by,target_shop,code,short_code,benefit,issuer_shop,issuer_name,target_name,expires_at,purchase_ref,issuer_purchase)
        VALUES(?,?,NULL,?,?,?,?,?,?,?,?,datetime('now','+30 days'),?,?)
        ON CONFLICT DO NOTHING RETURNING ${visitorCouponFields}`)
        .bind(room,p.id,author,target.id,coupon('G'),shortCoupon(),target.benefit,shop.id,shop.name,target.name,purchaseRef,issuerPurchase).first();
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
    const parsed = parsePartnerCouponInput(body.code);
    if (!parsed) return fail('6자리 숫자 코드 또는 G-로 시작하는 옆가게 쿠폰 코드를 확인해 주세요.');
    const existing = await db.prepare(`SELECT id, member_id, ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND ${parsed.col}=?`)
      .bind(room, parsed.value).first();
    if (!existing) return fail('등록할 수 있는 옆가게 쿠폰을 찾을 수 없어요.',404);
    if (shop && (shop.id === existing.issuer_shop || shop.id === existing.target_shop)) {
      return fail('해당 제휴에 참여한 점주는 손님 쿠폰을 본인 쿠폰함에 등록할 수 없어요.',403);
    }
    if (existing.member_id === author) {
      const {id, member_id, ...rest} = existing;
      return json(visitorCouponDetails(rest,catalog));
    }
    if (existing.member_id) return fail('이미 다른 손님 쿠폰함에 등록된 쿠폰이에요.',409);
    if (existing.status !== 'available') return fail('이미 사용했거나 사용 기한이 지난 쿠폰은 등록할 수 없어요.',409);
    const claimed = await db.prepare(`UPDATE visitor_coupons SET member_id=?
      WHERE id=? AND room=? AND member_id IS NULL AND used_at IS NULL
      AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
      RETURNING ${visitorCouponFields}`).bind(author,existing.id,room).first();
    return claimed ? json(visitorCouponDetails(claimed,catalog)) : fail('쿠폰을 등록할 수 없어요. 상태를 다시 확인해 주세요.',409);
  }
  if (write && path === '/api/coupons/redeem-pin') {
    const parsed = parsePartnerCouponInput(body.code);
    if (!parsed) return fail('쿠폰 코드를 확인해 주세요.');
    const pin = String(body.pin || '').trim();
    if (!/^\d{4}$/.test(pin)) return fail('매장 직원 확인 PIN 4자리를 입력해 주세요.');
    const amounts = validateRedemptionAmounts(body.purchaseAmount, body.discountAmount);
    if (amounts.error) return fail(amounts.error);
    const existing = await db.prepare(`SELECT id, member_id, ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND ${parsed.col}=?`)
      .bind(room, parsed.value).first();
    if (!existing || existing.member_id !== author) return fail('내 쿠폰함에 보관된 쿠폰만 직원 PIN으로 사용할 수 있어요.', 404);
    if (existing.status !== 'available') return fail('사용처, 유효기간 또는 사용 완료 여부를 다시 확인해 주세요.', 409);
    if (Number(existing.pin_attempts || 0) >= maxPinAttempts) {
      return fail('PIN 입력 횟수를 초과했어요. 매장 사용 확인 화면에서 6자리 코드나 QR로 처리해 주세요.', 429);
    }
    const storedPin = await db.prepare('SELECT pin_hash FROM shop_pins WHERE room=? AND shop_id=?')
      .bind(room, existing.target_shop).first();
    if (!storedPin) return fail('이 매장은 아직 4자리 직원 확인 PIN이 설정되지 않았어요. 매장 사용 확인 화면에서 처리해 주세요.', 409);
    const candidateHash = await shopPinHash(room, existing.target_shop, pin);
    if (candidateHash !== storedPin.pin_hash) {
      const nextAttempts = Number(existing.pin_attempts || 0) + 1;
      await db.prepare('UPDATE visitor_coupons SET pin_attempts=pin_attempts+1 WHERE id=? AND room=?').bind(existing.id, room).run();
      const left = Math.max(0, maxPinAttempts - nextAttempts);
      return fail(left > 0
        ? '매장 PIN 4자리가 맞지 않아요. (남은 시도 ' + left + '회)'
        : 'PIN 입력 횟수를 초과했어요. 매장 사용 확인 화면에서 6자리 코드나 QR로 처리해 주세요.', left > 0 ? 403 : 429);
    }
    const used = await db.prepare(`UPDATE visitor_coupons SET used_at=CURRENT_TIMESTAMP, purchase_amount=?, discount_amount=?
      WHERE id=? AND room=? AND member_id=? AND used_at IS NULL
      AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
      RETURNING benefit,used_at,${redemptionAmounts}`)
      .bind(amounts.purchaseAmount, amounts.discountAmount, existing.id, room, author).first();
    if (!used) return fail('사용처, 유효기간 또는 사용 완료 여부를 다시 확인해 주세요.', 409);
    const storeName = existing.target_name || catalog.find(s => s.id === existing.target_shop)?.name || '사용 매장';
    return json({ shop: storeName, ...used });
  }
  if (write && path === '/api/coupons/lookup') {
    if (!shop) return fail('사용처의 승인된 점주만 쿠폰을 확인할 수 있어요.',403);
    const parsed = parsePartnerCouponInput(body.code);
    if (!parsed) return fail('6자리 숫자 코드 또는 옆가게 쿠폰 코드를 확인해 주세요.');
    const ticket=await db.prepare(`SELECT ${visitorCouponFields} FROM visitor_coupons WHERE room=? AND target_shop=? AND ${parsed.col}=?`)
      .bind(room,shop.id,parsed.value).first();
    return ticket ? json(visitorCouponDetails(ticket,catalog)) : fail('이 매장에서 발급 내역을 확인할 수 없는 쿠폰이에요.',404);
  }
  if (write && path === '/api/coupons/redeem') {
    if(!shop)return fail('혜택을 제공하는 매장의 승인된 점주만 사용 확인할 수 있어요.',403);
    const raw = String(body.code || '').trim();
    const parsed = parsePartnerCouponInput(raw);
    const amounts = validateRedemptionAmounts(body.purchaseAmount, body.discountAmount);
    if (parsed) {
      if (amounts.error) return fail(amounts.error);
      const used=await db.prepare(`UPDATE visitor_coupons SET used_at=CURRENT_TIMESTAMP, purchase_amount=?, discount_amount=?
                                   WHERE room=? AND ${parsed.col}=? AND target_shop=? AND used_at IS NULL
                                   AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)
                                   RETURNING benefit,used_at,${redemptionAmounts}`)
        .bind(amounts.purchaseAmount, amounts.discountAmount, room, parsed.value, shop.id).first();
      return used?json({shop:shop.name,...used}):fail('사용처, 유효기간 또는 사용 완료 여부를 다시 확인해 주세요.',409);
    }
    const code = raw.toUpperCase();
    if (!/^[AB]-[A-F0-9]{12}$/.test(code)) return fail('코드를 확인해 주세요.');
    if (amounts.hasAmounts) return fail('이전 제휴 코드는 금액 입력 없이 사용 확인해 주세요.');
    const a = code.startsWith('A-');
    const [own,other,allowed,issuer] = a ? ['used_a','used_b','receiver','sender'] : ['used_b','used_a','sender','receiver'];
    const sql = "UPDATE proposals SET "+own+"=1, status=CASE WHEN "+other+"=1 THEN 'completed' ELSE 'accepted' END WHERE room=? AND "+(a?'code_a':'code_b')+"=? AND "+own+"=0 AND status='accepted' AND (?=0 OR "+allowed+"=?) RETURNING status, "+issuer+" AS issuer, used_a+used_b AS count";
    const row = await db.prepare(sql).bind(room,code,shop?.id || 0,shop?.id || 0).first();
    return row ? json({status:row.status,count:row.count,shop:catalog.find(s=>s.id===row.issuer).name}) : fail('사용할 수 없는 코드예요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
