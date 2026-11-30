const coupon = side => side + '-' + crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();

async function handleCoupons({ db, room, author, shop, catalog, path, body, write }) {
  if(!write && path==='/api/coupons'){
    const data=await db.prepare('SELECT proposal_id,target_shop,code,benefit,issued_at,used_at FROM visitor_coupons WHERE room=? AND member_id=? ORDER BY id DESC').bind(room,author).all();
    return json(data.results.map(c=>({...c,store:catalog.find(s=>s.id===c.target_shop)?.name})));
  }
  if(write && path==='/api/coupons/issue'){
    const p=await db.prepare("SELECT sender,receiver FROM proposals WHERE room=? AND id=? AND status='accepted'").bind(room,Number(body.proposalId)).first();
    const target=catalog.find(s=>s.id===body.shopId);
    if(!p || !target?.claimed || ![p.sender,p.receiver].includes(target.id))return fail('발급할 수 없는 제휴 혜택입니다.',409);
    if(shop && [p.sender,p.receiver].includes(shop.id))return fail('제휴에 참여한 점주는 손님 쿠폰을 받을 수 없어요.',403);
    await db.prepare('INSERT INTO visitor_coupons(room,proposal_id,member_id,target_shop,code,benefit) VALUES(?,?,?,?,?,?) ON CONFLICT(room,proposal_id,member_id,target_shop) DO NOTHING').bind(room,body.proposalId,author,target.id,coupon('G'),target.benefit).run();
    const issued=await db.prepare('SELECT code,used_at FROM visitor_coupons WHERE room=? AND proposal_id=? AND member_id=? AND target_shop=?').bind(room,body.proposalId,author,target.id).first();
    return json(issued);
  }
  if (write && path === '/api/coupons/redeem') {
    if(!shop)return fail('혜택을 제공하는 매장의 승인된 점주만 사용 확인할 수 있어요.',403);
    const code = String(body.code || '').trim().toUpperCase();
    if(/^G-[A-F0-9]{12}$/.test(code)){
      const used=await db.prepare('UPDATE visitor_coupons SET used_at=CURRENT_TIMESTAMP WHERE room=? AND code=? AND target_shop=? AND used_at IS NULL RETURNING benefit,used_at').bind(room,code,shop.id).first();
      return used?json({shop:shop.name,...used}):fail('이 매장에서 사용할 수 없거나 이미 사용한 쿠폰입니다.',409);
    }
    if (!/^[AB]-[A-F0-9]{12}$/.test(code)) return fail('코드를 확인해 주세요.');
    const a = code.startsWith('A-');
    const [own,other,allowed,issuer] = a ? ['used_a','used_b','receiver','sender'] : ['used_b','used_a','sender','receiver'];
    const sql = "UPDATE proposals SET "+own+"=1, status=CASE WHEN "+other+"=1 THEN 'completed' ELSE 'accepted' END WHERE room=? AND "+(a?'code_a':'code_b')+"=? AND "+own+"=0 AND status='accepted' AND (?=0 OR "+allowed+"=?) RETURNING status, "+issuer+" AS issuer, used_a+used_b AS count";
    const row = await db.prepare(sql).bind(room,code,shop?.id || 0,shop?.id || 0).first();
    return row ? json({status:row.status,count:row.count,shop:catalog.find(s=>s.id===row.issuer).name}) : fail('사용할 수 없는 코드예요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
