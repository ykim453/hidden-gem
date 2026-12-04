async function reviewClaims({request,db,room,catalog,path,body,write}){
  const key=request.headers.get('X-Gem-Admin')||'';
  if(key.length!==64 || await digest(key)!==approvalHash)return fail('운영자 승인 키가 필요합니다.',403);
  if(!write && path==='/api/management/claims'){
    const {results}=await db.prepare("SELECT c.id,c.shop_id,m.nickname,c.created_at,c.benefit FROM ownership_requests c JOIN members m ON m.id=c.member_id WHERE c.room=? AND c.status='pending' ORDER BY c.id").bind(room).all();
    return json(results.map(r=>({...r,shopName:catalog.find(s=>s.id===r.shop_id)?.name})));
  }
  if(write && path==='/api/management/claims' && ['approved','declined'].includes(body.status)){
    const result=await db.prepare("UPDATE OR IGNORE ownership_requests SET status=? WHERE room=? AND id=? AND status='pending'").bind(body.status,room,Number(body.id)).run();
    if(!result.meta.changes)return fail('이미 처리됐거나 다른 점주가 연결된 가게입니다.',409);
    return json({ok:true});
  }
  return fail('지원하지 않는 요청입니다.',404);
}

async function handleShopClaims({ db, room, author, shop, catalog, path, body, write }) {
  if(write && path==='/api/claims'){
    const target=catalog.find(s=>s.id===body.shopId);
    const benefit=body.benefit??'';
    if(!target)return fail('신청할 가게를 확인해 주세요.');
    if(typeof benefit!=='string'||benefit.length>80)return fail('제휴 혜택은 80자 이내로 입력해 주세요.');
    if(shop || target.claimed)return fail('이미 점주가 연결되어 있습니다.',409);
    const r=await db.prepare("INSERT OR IGNORE INTO ownership_requests(room,shop_id,member_id,benefit) VALUES(?,?,?,?)").bind(room,target.id,author,benefit.trim()).run();
    return r.meta.changes?json({id:r.meta.last_row_id},201):fail('이미 신청했어요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
