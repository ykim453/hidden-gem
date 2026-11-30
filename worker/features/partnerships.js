async function handlePartnerships({ db, room, shop, catalog, path, body, write }) {
  if (path === '/api/swaps' && !write) {
    if (!shop) return json([]);
    const {results} = await db.prepare('SELECT p.*, (SELECT count(*) FROM visitor_coupons c WHERE c.proposal_id=p.id AND c.target_shop=? AND c.used_at IS NOT NULL) AS redeemed FROM proposals p WHERE room=? AND (sender=? OR receiver=?) ORDER BY id DESC').bind(shop.id,room,shop.id,shop.id).all();
    return json(results.map(r => {
      const isProposer = r.sender === shop.id;
      const partner = catalog.find(s => s.id === (isProposer ? r.receiver : r.sender));
      return {id:r.id,status:r.status,message:r.message,isProposer,partner:partner.name,ownBenefit:shop.benefit,partnerBenefit:partner.benefit,
        redeemed:r.redeemed};
    }));
  }
  if (write && path === '/api/swaps') {
    const partner = catalog.find(s => s.id === body.shopId);
    if (!shop || !partner?.claimed || shop.district !== partner.district || shop.category === partner.category) return fail('같은 동네의 제휴 가능 가게에 제안할 수 있어요.');
    const msg = body.message ?? '';
    if (typeof msg !== 'string' || msg.length>200) return fail('메시지는 200자 이내로 입력해 주세요.');
    const result = await db.prepare('INSERT OR IGNORE INTO proposals(room,sender,receiver,message) VALUES(?,?,?,?)').bind(room,shop.id,partner.id,msg.trim()).run();
    return result.meta.changes ? json({id:result.meta.last_row_id},201) : fail('이미 진행 중인 제안이 있어요.',409);
  }
  const accept = path.match(/^\/api\/swaps\/(\d+)\/accept$/);
  if (write && accept && shop) {
    const result = await db.prepare("UPDATE proposals SET status='accepted' WHERE room=? AND id=? AND receiver=? AND status='pending'").bind(room,Number(accept[1]),shop.id).run();
    return result.meta.changes ? json({ok:true}) : fail('내 가게가 받은 대기 중 제안만 수락할 수 있어요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
