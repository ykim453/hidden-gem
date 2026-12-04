const practiceFields = `code, issuer_shop, target_shop, issuer_purchase, face_amount,
  strftime('%Y-%m-%dT%H:%M:%SZ', issued_at) AS issued_at,
  strftime('%Y-%m-%dT%H:%M:%SZ', expires_at) AS expires_at,
  strftime('%Y-%m-%dT%H:%M:%SZ', used_at) AS used_at,
  purchase_amount, discount_amount, purchase_amount - discount_amount AS payable_amount,
  CASE WHEN used_at IS NOT NULL THEN 'used' WHEN expires_at <= CURRENT_TIMESTAMP THEN 'expired'
       ELSE 'available' END AS status`;

function practiceShop(id) {
  return shops.find(shop => shop.id === id || String(shop.id) === id);
}

function practiceAmount(value) {
  return Number.isSafeInteger(value) && value >= 1 && value <= 100000000;
}

function practiceTicket(row) {
  return {...row,
    issuer: practiceShop(row.issuer_shop)?.name || '등록 해제된 가게',
    store: practiceShop(row.target_shop)?.name || '등록 해제된 가게',
    benefit: row.face_amount.toLocaleString('ko-KR') + '원 할인 쿠폰'};
}

async function issuePracticeCoupon(db, body) {
  const issuer = practiceShop(body.issuerShopId);
  const target = practiceShop(body.targetShopId);
  if (!issuer || !target || issuer.id === target.id) return fail('발행 가게와 다른 사용 가게를 골라 주세요.');
  const {purchaseAmount, faceAmount, requestId} = body;
  if (!practiceAmount(purchaseAmount) || !practiceAmount(faceAmount))
    return fail('금액을 1원 이상 1억 원 이하의 정수로 입력해 주세요.');
  if (typeof requestId !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestId))
    return fail('발행 요청 번호를 확인해 주세요.');

  const key = requestId.toLowerCase();
  for (let attempt = 0; attempt < 3; attempt++) {
    const issued = await db.prepare(`INSERT INTO practice_coupons
      (code, request_id, issuer_shop, target_shop, issuer_purchase, face_amount)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING ${practiceFields}`)
      .bind(coupon('D'), key, issuer.id, target.id, purchaseAmount, faceAmount).first();
    if (issued) return json(practiceTicket(issued));
    const existing = await db.prepare(`SELECT ${practiceFields} FROM practice_coupons WHERE request_id=?`).bind(key).first();
    if (!existing) continue; // A generated coupon code collided with a different request.
    if (existing.issuer_shop !== issuer.id || existing.target_shop !== target.id ||
        existing.issuer_purchase !== purchaseAmount || existing.face_amount !== faceAmount)
      return fail('같은 발행 요청의 가게나 금액이 달라요. 새 쿠폰으로 발행해 주세요.', 409);
    return json(practiceTicket(existing));
  }
  return fail('발행이 지연되고 있어요. 같은 요청으로 다시 시도해 주세요.', 503);
}

async function handlePracticeCoupons(db, path, body) {
  if (path === '/api/practice-coupons/issue') return issuePracticeCoupon(db, body);
  const lookup = path === '/api/practice-coupons/lookup';
  if (!lookup && path !== '/api/practice-coupons/redeem') return fail('요청을 찾을 수 없어요.', 404);
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!/^D-[A-F0-9]{12}$/.test(code)) return fail('D-로 시작하는 체험 쿠폰 코드를 확인해 주세요.');
  const target = practiceShop(body.shopId);
  if ((!lookup || body.shopId !== undefined) && !target) return fail('사용 가게를 선택해 주세요.');

  if (lookup) {
    const ticket = await db.prepare(`SELECT ${practiceFields} FROM practice_coupons WHERE code=?`).bind(code).first();
    if (!ticket) return fail('등록된 체험 쿠폰을 찾을 수 없어요.', 404);
    if (target && ticket.target_shop !== target.id) return fail('쿠폰에 표시된 사용 가게를 선택해 주세요.', 409);
    return json(practiceTicket(ticket));
  }
  const {purchaseAmount, discountAmount} = body;
  if (!practiceAmount(purchaseAmount) || !practiceAmount(discountAmount) || discountAmount > purchaseAmount)
    return fail('구매 금액과 할인 금액을 확인해 주세요. 할인 금액은 구매 금액 이하여야 해요.');
  const used = await db.prepare(`UPDATE practice_coupons SET used_at=CURRENT_TIMESTAMP, purchase_amount=?, discount_amount=?
    WHERE code=? AND target_shop=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP AND face_amount>=?
    RETURNING ${practiceFields}`).bind(purchaseAmount, discountAmount, code, target.id, discountAmount).first();
  return used ? json(practiceTicket(used)) : fail('쿠폰의 사용처, 할인 한도, 기한과 사용 여부를 확인해 주세요.', 409);
}
