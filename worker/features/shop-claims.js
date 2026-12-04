function expectedAdminHash(env) {
  const override = env?.ADMIN_KEY_HASH;
  return typeof override === 'string' && /^[a-f0-9]{64}$/.test(override) ? override : approvalHash;
}

function adminCookie(request, value) {
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  return 'gem_admin=' + value + '; Path=/; HttpOnly' + (secure ? '; Secure' : '') + '; SameSite=Strict; Max-Age=' + (value ? 604800 : 0);
}

function adminToken(request) {
  return (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gem_admin=([a-f0-9]{48})(?:;|$)/)?.[1] || '';
}

async function isAdminAuthorized(request, env, db) {
  const headerKey = (request.headers.get('X-Gem-Admin') || '').trim();
  const targetHash = expectedAdminHash(env);
  if (headerKey.length === 64 && await digest(headerKey) === targetHash) return true;
  const token = adminToken(request);
  if (!token) return false;
  const session = await db.prepare('SELECT 1 FROM admin_sessions WHERE digest=? AND expires_at>CURRENT_TIMESTAMP')
    .bind(await digest(token)).first();
  return Boolean(session);
}

async function managementOverview({ room, catalog, rows }) {
  const nameOf = id => catalog.find(s => s.id === id)?.name || ('가게 #' + id);
  const districtOf = id => catalog.find(s => s.id === id)?.district || '';
  const [
    pendingClaims,
    approvedOwners,
    discoveries,
    accessReports,
    partnerships,
    coupons,
    stampPrograms,
    stampCards,
    stampTx
  ] = await Promise.all([
    rows("SELECT c.id,c.shop_id,m.nickname,c.created_at,c.benefit FROM ownership_requests c JOIN members m ON m.id=c.member_id WHERE c.room=? AND c.status='pending' ORDER BY c.id", room),
    rows("SELECT c.id,c.shop_id,m.nickname,c.created_at,c.benefit FROM ownership_requests c JOIN members m ON m.id=c.member_id WHERE c.room=? AND c.status='approved' ORDER BY c.id", room),
    rows('SELECT id,shop_id,nickname,headline,reason,owner_post,created_at FROM discoveries WHERE room=? ORDER BY id DESC LIMIT 50', room),
    rows('SELECT r.id,r.shop_id,r.details,r.observed_on,r.created_at,count(c.device) AS checks FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? GROUP BY r.id ORDER BY r.id DESC LIMIT 50', room),
    rows('SELECT id,sender,receiver,message,status FROM proposals WHERE room=? ORDER BY id DESC LIMIT 30', room),
    rows('SELECT id,code,issuer_shop,issuer_name,target_shop,target_name,benefit,issued_at,used_at,expires_at,issuer_purchase,purchase_amount,discount_amount FROM visitor_coupons WHERE room=? ORDER BY id DESC LIMIT 30', room),
    rows('SELECT shop_id,benefit FROM stamp_programs WHERE room=? ORDER BY shop_id', room),
    rows('SELECT shop_id,count(*) AS card_count FROM stamp_cards WHERE room=? GROUP BY shop_id', room),
    rows('SELECT shop_id,COALESCE(SUM(CASE WHEN delta>0 THEN delta ELSE 0 END),0) AS earned,COALESCE(SUM(CASE WHEN delta<0 THEN 1 ELSE 0 END),0) AS redeemed FROM stamp_transactions WHERE room=? GROUP BY shop_id', room)
  ]);

  const cardMap = new Map(stampCards.map(r => [r.shop_id, r.card_count]));
  const txMap = new Map(stampTx.map(r => [r.shop_id, r]));
  const stampList = stampPrograms.map(p => ({
    shop_id: p.shop_id,
    shopName: nameOf(p.shop_id),
    benefit: p.benefit,
    cards: cardMap.get(p.shop_id) || 0,
    earned: txMap.get(p.shop_id)?.earned || 0,
    redeemed: txMap.get(p.shop_id)?.redeemed || 0
  }));

  const redeemedCoupons = coupons.filter(c => Boolean(c.used_at));
  const summary = {
    shopsCount: catalog.length,
    pendingClaimsCount: pendingClaims.length,
    approvedOwnersCount: approvedOwners.length,
    discoveriesCount: discoveries.length,
    accessReportsCount: accessReports.length,
    partnershipsAccepted: partnerships.filter(p => p.status === 'accepted').length,
    partnershipsPending: partnerships.filter(p => p.status === 'pending').length,
    couponsIssued: coupons.length,
    couponsRedeemed: redeemedCoupons.length,
    couponsDiscountTotal: redeemedCoupons.reduce((sum, c) => sum + (Number(c.discount_amount) || 0), 0),
    stampsEarned: stampTx.reduce((sum, r) => sum + (Number(r.earned) || 0), 0),
    stampsRedeemed: stampTx.reduce((sum, r) => sum + (Number(r.redeemed) || 0), 0)
  };

  return json({
    summary,
    pendingClaims: pendingClaims.map(r => ({ ...r, shopName: nameOf(r.shop_id), district: districtOf(r.shop_id) })),
    approvedOwners: approvedOwners.map(r => ({ ...r, shopName: nameOf(r.shop_id), district: districtOf(r.shop_id) })),
    discoveries: discoveries.map(r => ({ ...r, shopName: nameOf(r.shop_id) })),
    accessReports: accessReports.map(r => ({ ...r, shopName: nameOf(r.shop_id), details: JSON.parse(r.details) })),
    partnerships: partnerships.map(p => ({ ...p, senderName: nameOf(p.sender), receiverName: nameOf(p.receiver) })),
    coupons: coupons.map(c => ({
      ...c,
      issuerName: c.issuer_name || nameOf(c.issuer_shop),
      targetName: c.target_name || nameOf(c.target_shop)
    })),
    stamps: stampList
  });
}

async function reviewClaims({ request, env, db, room, catalog, path, body, write, stmt, rows }) {
  if (!write && path === '/api/management/session') {
    return json({ authenticated: await isAdminAuthorized(request, env, db) });
  }
  if (write && path === '/api/management/logout') {
    const token = adminToken(request);
    if (token) await stmt('DELETE FROM admin_sessions WHERE digest=?', await digest(token)).run();
    return json({ ok: true }, 200, { 'Set-Cookie': adminCookie(request, '') });
  }
  if (write && path === '/api/management/login') {
    const key = String(body.key || request.headers.get('X-Gem-Admin') || '').trim();
    if (key.length !== 64 || await digest(key) !== expectedAdminHash(env)) {
      return fail('운영자 승인 키를 확인해 주세요.', 403);
    }
    const token = randomKey();
    await db.batch([
      stmt('DELETE FROM admin_sessions WHERE expires_at<=CURRENT_TIMESTAMP'),
      stmt("INSERT INTO admin_sessions(digest,expires_at) VALUES(?,datetime('now','+7 days'))", await digest(token))
    ]);
    return json({ ok: true }, 200, { 'Set-Cookie': adminCookie(request, token) });
  }

  if (!await isAdminAuthorized(request, env, db)) {
    return fail('운영자 승인 키가 필요합니다.', 403);
  }

  if (!write && path === '/api/management/overview') {
    return managementOverview({ room, catalog, rows });
  }
  if (!write && path === '/api/management/claims') {
    const { results } = await db.prepare("SELECT c.id,c.shop_id,m.nickname,c.created_at,c.benefit FROM ownership_requests c JOIN members m ON m.id=c.member_id WHERE c.room=? AND c.status='pending' ORDER BY c.id").bind(room).all();
    return json(results.map(r => ({ ...r, shopName: catalog.find(s => s.id === r.shop_id)?.name })));
  }
  if (write && path === '/api/management/claims' && ['approved', 'declined', 'revoked'].includes(body.status)) {
    const expected = body.status === 'revoked' ? 'approved' : 'pending';
    const result = await db.prepare('UPDATE OR IGNORE ownership_requests SET status=? WHERE room=? AND id=? AND status=?')
      .bind(body.status, room, Number(body.id), expected).run();
    if (!result.meta.changes) {
      return fail(body.status === 'revoked' ? '이미 해제됐거나 승인된 점주가 아닙니다.' : '이미 처리됐거나 다른 점주가 연결된 가게입니다.', 409);
    }
    return json({ ok: true });
  }
  if (write && path === '/api/management/discoveries/delete') {
    const id = Number(body.id);
    if (!Number.isSafeInteger(id) || id < 1) return fail('삭제할 추천글을 확인해 주세요.');
    const target = await stmt('SELECT id FROM discoveries WHERE room=? AND id=?', room, id).first();
    if (!target) return fail('추천글을 찾을 수 없어요.', 404);
    await db.batch([
      stmt('DELETE FROM discoveries WHERE room=? AND id=?', room, id),
      stmt('DELETE FROM discovery_reactions WHERE room=? AND post_id=?', room, id)
    ]);
    return json({ ok: true });
  }
  if (write && path === '/api/management/access/delete') {
    const id = Number(body.id);
    if (!Number.isSafeInteger(id) || id < 1) return fail('삭제할 접근성 제보를 확인해 주세요.');
    const target = await stmt('SELECT id FROM access_reports WHERE room=? AND id=?', room, id).first();
    if (!target) return fail('접근성 제보를 찾을 수 없어요.', 404);
    await db.batch([
      stmt('DELETE FROM access_checks WHERE report_id=?', id),
      stmt('DELETE FROM access_reports WHERE room=? AND id=?', room, id)
    ]);
    return json({ ok: true });
  }
  return fail('지원하지 않는 요청입니다.', 404);
}

async function handleShopClaims({ db, room, author, shop, catalog, path, body, write }) {
  if (write && path === '/api/claims') {
    const target = catalog.find(s => s.id === body.shopId);
    const benefit = body.benefit ?? '';
    if (!target) return fail('신청할 가게를 확인해 주세요.');
    if (typeof benefit !== 'string' || benefit.length > 80) return fail('제휴 혜택은 80자 이내로 입력해 주세요.');
    if (shop || target.claimed) return fail('이미 점주가 연결되어 있습니다.', 409);
    const r = await db.prepare('INSERT OR IGNORE INTO ownership_requests(room,shop_id,member_id,benefit) VALUES(?,?,?,?)').bind(room, target.id, author, benefit.trim()).run();
    return r.meta.changes ? json({ id: r.meta.last_row_id }, 201) : fail('이미 신청했어요.', 409);
  }
  return fail('요청을 찾을 수 없어요.', 404);
}
