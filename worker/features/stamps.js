const stampThreshold = 10;

async function stampWallet({ room, author, catalog, rows }) {
  const [programs, cards] = await Promise.all([
    rows('SELECT shop_id, benefit FROM stamp_programs WHERE room=?', room),
    rows(`SELECT c.shop_id, c.code, COALESCE(SUM(t.delta),0) AS balance
          FROM stamp_cards c LEFT JOIN stamp_transactions t ON t.card_code=c.code
          WHERE c.room=? AND c.member_id=? GROUP BY c.code`, room, author)
  ]);
  const rewards = new Map(programs.map(p => [p.shop_id, p.benefit]));
  const wallet = new Map(cards.map(c => [c.shop_id, c]));
  return json({threshold: stampThreshold, cards: catalog.map(({ id }) => ({
    shopId: id,
    balance: wallet.get(id)?.balance ?? 0,
    code: wallet.get(id)?.code ?? null,
    benefit: rewards.get(id) ?? ''
  }))});
}

async function showStampCard({ room, author, stmt }, shopId) {
  // A concurrent request for this member returns the same card. A rare code
  // collision with another card retries with fresh random bytes.
  for (let attempt = 0; attempt < 3; attempt++) {
    await stmt(`INSERT OR IGNORE INTO stamp_cards(room,shop_id,member_id,code)
                VALUES(?,?,?,hex(randomblob(6)))`, room, shopId, author).run();
    const card = await stmt('SELECT code FROM stamp_cards WHERE room=? AND shop_id=? AND member_id=?',
      room, shopId, author).first();
    if (card) return json(card);
  }
  return fail('도장 카드를 발급하지 못했어요. 다시 시도해 주세요.', 503);
}

async function applyStampPurchase({ room, author, shop, body, stmt }) {
  const { action } = body;
  if (action !== 'earn' && action !== 'redeem') return fail('적립 또는 할인 사용을 선택해 주세요.');
  const code = typeof body.code === 'string' ? body.code.replace(/[\s-]/g,'').toUpperCase() : '';
  if (!/^[0-9A-F]{12}$/.test(code)) return fail('고객 도장 카드의 12자리 코드를 확인해 주세요.');
  if (!isText(body.purchaseRef,64)) return fail('영수증 번호를 64자 이내로 입력해 주세요.');
  const purchaseRef = body.purchaseRef.trim().normalize('NFC');
  const quantity = body.quantity === undefined ? 1 : body.quantity;
  if (action === 'earn' && (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > stampThreshold)) {
    return fail('도장은 한 번에 1~' + stampThreshold + '개까지 적립할 수 있어요.');
  }
  const card = await stmt(`SELECT c.member_id, p.benefit FROM stamp_cards c
                           LEFT JOIN stamp_programs p ON p.room=c.room AND p.shop_id=c.shop_id
                           WHERE c.room=? AND c.shop_id=? AND c.code=?`, room, shop.id, code).first();
  if (!card) return fail('이 가게의 고객 카드 코드를 확인해 주세요.', 404);
  if (card.member_id === author) return fail('자기 가게의 도장은 직접 적립하거나 사용할 수 없어요.', 403);
  if (!card.benefit) return fail('도장 10개로 받을 할인 혜택을 먼저 등록해 주세요.', 409);

  const delta = action === 'earn' ? quantity : -stampThreshold;
  // Check funds inside the debit statement. The receipt key prevents the
  // same purchase from crediting twice or both earning and redeeming.
  await stmt(`INSERT INTO stamp_transactions(room,shop_id,purchase_ref,card_code,delta,benefit)
              SELECT room,shop_id,?,?,?,benefit FROM stamp_programs
              WHERE room=? AND shop_id=? AND
                (?>0 OR (SELECT COALESCE(SUM(delta),0) FROM stamp_transactions WHERE card_code=?)>=?)
              ON CONFLICT(room,shop_id,purchase_ref) DO NOTHING`,
    purchaseRef, code, delta, room, shop.id, delta, code, stampThreshold).run();
  const entry = await stmt(`SELECT card_code, delta, benefit FROM stamp_transactions
                             WHERE room=? AND shop_id=? AND purchase_ref=?`, room, shop.id, purchaseRef).first();
  if (!entry) return fail('할인에 필요한 도장 10개가 아직 모이지 않았어요.', 409);
  if (entry.card_code !== code || entry.delta !== delta) return fail('이 영수증은 이미 다른 도장 거래에 사용됐어요.', 409);
  const { balance } = await stmt('SELECT SUM(delta) AS balance FROM stamp_transactions WHERE card_code=?', code).first();
  return json({action, quantity: Math.abs(entry.delta), balance, benefit: entry.benefit});
}

async function handleStamps(context) {
  const { room, shop, catalog, write, path, body, stmt } = context;
  if (!write && path === '/api/stamps') return stampWallet(context);
  if (!write) return fail('요청을 찾을 수 없어요.', 404);
  if (path === '/api/stamps/card') {
    if (!catalog.some(s => s.id === body.shopId)) return fail('가게를 찾을 수 없어요.', 404);
    return showStampCard(context, body.shopId);
  }
  if (path !== '/api/stamps/program' && path !== '/api/stamps/transaction') return fail('요청을 찾을 수 없어요.', 404);
  if (!shop || shop.id !== body.shopId) return fail('해당 가게의 승인된 점주만 처리할 수 있어요.', 403);
  if (path === '/api/stamps/transaction') return applyStampPurchase(context);
  if (!isText(body.benefit,80)) return fail('도장 10개로 받을 할인 혜택을 80자 이내로 입력해 주세요.');
  await stmt(`INSERT INTO stamp_programs(room,shop_id,benefit) VALUES(?,?,?)
              ON CONFLICT(room,shop_id) DO UPDATE SET benefit=excluded.benefit`,
    room, shop.id, body.benefit.trim()).run();
  return json({ok:true});
}
