function shopRegion(shop) {
  const tokens = String(shop?.address || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return '';
  const head = tokens[0].replace(/(특별자치시|특별자치도|광역시|특별시|도)$/, '');
  if (['서울','인천','부산','대구','광주','대전','울산','세종'].includes(head)) return head;
  if (tokens[1] && /(시|군|구)$/.test(tokens[1])) return head + ' ' + tokens[1];
  return '';
}
function samePartnershipArea(a, b) {
  if (!a || !b) return false;
  if (a.district && b.district && a.district.trim() === b.district.trim()) return true;
  const areaA = shopRegion(a), areaB = shopRegion(b);
  return Boolean(areaA && areaA === areaB);
}

async function handlePartnerships({ db, room, author, shop, catalog, path, body, write }) {
  if (write && path === '/api/swaps/benefit') {
    if (!shop || shop.id !== body.shopId) return fail('연결된 가게의 점주만 제휴 혜택을 등록할 수 있어요.',403);
    if (!isText(body.benefit,80)) return fail('제휴 혜택을 1~80자로 입력해 주세요.');
    const updated = await db.prepare("UPDATE ownership_requests SET benefit=? WHERE room=? AND shop_id=? AND member_id=? AND status='approved'").bind(body.benefit.trim(),room,shop.id,author).run();
    return updated.meta.changes ? json({ok:true}) : fail('점주 연결 상태를 확인해 주세요.',403);
  }
  if (path === '/api/swaps' && !write) {
    if (!shop) return json([]);
    const {results} = await db.prepare(`SELECT p.*,
      (SELECT count(*) FROM visitor_coupons c WHERE c.proposal_id=p.id AND c.issuer_shop=?) AS issued,
      (SELECT count(*) FROM visitor_coupons c WHERE c.proposal_id=p.id AND c.target_shop=? AND c.used_at IS NOT NULL) AS redeemed
      FROM proposals p WHERE room=? AND (sender=? OR receiver=?) ORDER BY id DESC`).bind(shop.id,shop.id,room,shop.id,shop.id).all();
    return json(results.flatMap(r => {
      const isProposer = r.sender === shop.id;
      const partner = catalog.find(s => s.id === (isProposer ? r.receiver : r.sender));
      if (!partner) return [];
      return [{id:r.id,status:r.status,message:r.message,isProposer,partnerId:partner.id,partner:partner.name,ownBenefit:shop.benefit,partnerBenefit:partner.benefit,
        issued:r.issued,redeemed:r.redeemed}];
    }));
  }
  if (write && path === '/api/swaps') {
    const partner = catalog.find(s => s.id === body.shopId);
    if (!shop || !partner?.claimed || shop.id === partner.id || !samePartnershipArea(shop, partner) || shop.category === partner.category) {
      return fail('같은 동네 또는 같은 지역의 다른 업종 승인 가게에 제안할 수 있어요.');
    }
    if (!shop.benefit.trim() || !partner.benefit.trim()) return fail('두 가게 모두 제휴 혜택을 등록한 뒤 제안할 수 있어요.',409);
    const msg = body.message ?? '';
    if (typeof msg !== 'string' || msg.length>200) return fail('메시지는 200자 이내로 입력해 주세요.');
    const result = await db.prepare('INSERT OR IGNORE INTO proposals(room,sender,receiver,message) VALUES(?,?,?,?)').bind(room,shop.id,partner.id,msg.trim()).run();
    return result.meta.changes ? json({id:result.meta.last_row_id},201) : fail('이미 진행 중인 제안이 있어요.',409);
  }
  const accept = path.match(/^\/api\/swaps\/(\d+)\/accept$/);
  if (write && accept && shop) {
    const result = await db.prepare(`UPDATE proposals SET status='accepted' WHERE room=? AND id=? AND receiver=? AND status='pending'
      AND 2=(SELECT count(*) FROM ownership_requests c WHERE c.room=proposals.room AND c.shop_id IN (proposals.sender,proposals.receiver) AND c.status='approved' AND trim(c.benefit)<>'')`).bind(room,Number(accept[1]),shop.id).run();
    return result.meta.changes ? json({ok:true}) : fail('내 가게가 받은 대기 중 제안만 수락할 수 있어요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
