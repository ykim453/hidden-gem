// Public catalog facts are separate from resident recommendations and old sample reactions.
const catalogPosts = shops.map(shop=>({
  id:-shop.id,shop_id:shop.id,nickname:'공개 가게 소개',catalog_post:true,
  headline:shop.name+' · '+shop.category,reason:shop.description,photo:''
}));
async function handleDiscoveries({ db, room, path, write, body, author, user, shop, catalog, stmt, rows }) {
  const currentShop = catalog.find(s=>s.id===body.shopId);
  const id = Number(body.id);
  if (path==='/api/gems' && !write) {
    const [posts,reactions,partners,reports,stats,shopReactions] = await Promise.all([
      rows('SELECT id,shop_id,nickname,headline,reason,photo,created_at,owner_post,author=? AS mine FROM discoveries WHERE room=? ORDER BY id DESC',author,room),
      rows('SELECT post_id,kind,count(*) AS n,max(actor=?) AS mine FROM discovery_reactions WHERE room=? GROUP BY post_id,kind',author,room),
      rows("SELECT id,sender,receiver FROM proposals WHERE room=? AND status='accepted' AND (used_a=0 OR used_b=0)",room),
      rows("SELECT r.id,r.shop_id,r.details,r.created_at,r.observed_on,max(c.checked_at) AS last_check,count(c.device) AS checks FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? AND r.id=(SELECT x.id FROM access_reports x WHERE x.room=r.room AND x.shop_id=r.shop_id ORDER BY coalesce(x.observed_on,'') DESC,x.id DESC LIMIT 1) GROUP BY r.id",room),
      shop ? stmt("SELECT count(DISTINCT actor) AS total,count(DISTINCT CASE WHEN created_at >= datetime('now','-7 days') THEN actor END) AS week FROM discovery_reactions WHERE room=? AND shop_id=? AND kind='want'",room,shop.id).first() : null,
      rows('SELECT shop_id,kind,count(DISTINCT actor) AS n,max(actor=?) AS mine FROM discovery_reactions WHERE room=? GROUP BY shop_id,kind',author,room)
    ]);
    const allPosts=posts.concat(catalogPosts);
    const groups=new Map();
    for(const post of allPosts){
      if(!groups.has(post.shop_id))groups.set(post.shop_id,[]);
      groups.get(post.shop_id).push(post);
    }
    const cards=catalog.filter(s=>groups.has(s.id)).map(s=>{
      const group=groups.get(s.id),latest=group.find(p=>!p.catalog_post)||group[0];
      const reaction=kind=>shopReactions.find(r=>r.shop_id===s.id&&r.kind===kind);
      return {...latest,shop_card:true,photo:group.find(p=>p.photo)?.photo||'',
        recommendation_count:group.filter(p=>!p.catalog_post).length,
        want:reaction('want')?.n||0,visited:reaction('visited')?.n||0,
        saved:!!reaction('want')?.mine,been:!!reaction('visited')?.mine};
    });
    return json({cards,posts:allPosts.map(p=>{
      const reaction=k=>reactions.find(r=>r.post_id===p.id && r.kind===k);
      return {...p,want:reaction('want')?.n||0,visited:reaction('visited')?.n||0,saved:!!reaction('want')?.mine,been:!!reaction('visited')?.mine};
    }),partners,access:reports.map(r=>({...r,details:JSON.parse(r.details)})),stats});
  }
  if(path==='/api/gems/shop/react' && write){
    if(!currentShop || !['want','visited'].includes(body.kind) || typeof body.on!=='boolean')return fail('가게와 반응을 확인해 주세요.');
    if(body.on)await stmt('INSERT OR IGNORE INTO discovery_reactions(room,post_id,actor,kind,shop_id) VALUES(?,?,?,?,?)',
      room,-9000000000000-currentShop.id,author,body.kind,currentShop.id).run();
    else await stmt('DELETE FROM discovery_reactions WHERE room=? AND shop_id=? AND actor=? AND kind=?',room,currentShop.id,author,body.kind).run();
    return json({ok:true});
  }
  if (path==='/api/gems/post' && write) {
    if (!isText(body.headline,65)||!isText(body.reason,500)||(body.photo && !isPhoto(body.photo))) return fail('추천 제목, 이유, 사진을 확인해 주세요.');
    const values=[author,user.name,body.headline.trim(),body.reason.trim(),body.photo||''];
    if (id) {
      const result=await stmt('UPDATE discoveries SET headline=?,reason=?,photo=? WHERE room=? AND id=? AND author=?',values[2],values[3],values[4],room,id,author).run();
      return result.meta.changes ? json({ok:true}) : fail('내 추천글만 수정할 수 있어요.',403);
    }
    if (currentShop) await stmt('INSERT INTO discoveries(room,shop_id,author,nickname,headline,reason,photo,owner_post) VALUES(?,?,?,?,?,?,?,?)',room,currentShop.id,...values,Number(shop?.id===currentShop.id)).run();
    else {
      if (!isText(body.name,90)||!isText(body.district,90)||!isText(body.category,90)||!isText(body.address,160)) {
        return fail('새 가게의 이름, 동네, 업종, 주소를 입력해 주세요.');
      }
      const name=body.name.trim(),district=body.district.trim();
      const existing=catalog.find(s=>s.name===name && s.district===district);
      if (existing) {
        await stmt('INSERT INTO discoveries(room,shop_id,author,nickname,headline,reason,photo,owner_post) VALUES(?,?,?,?,?,?,?,?)',room,existing.id,...values,Number(shop?.id===existing.id)).run();
      } else {
        await db.batch([stmt('INSERT OR IGNORE INTO discoveries_shops(room,name,district,category,address) VALUES(?,?,?,?,?)',room,name,district,body.category.trim(),body.address.trim()),
          stmt('INSERT INTO discoveries(room,shop_id,author,nickname,headline,reason,photo) SELECT room,id+1000,?,?,?,?,? FROM discoveries_shops WHERE room=? AND name=? AND district=?',...values,room,name,district)]);
      }
    }
    return json({ok:true},201);
  }
  if (path==='/api/gems/remove' && write) {
    const owned=await stmt('SELECT id FROM discoveries WHERE id=? AND room=? AND author=?',id,room,author).first();
    if (!owned) return fail('내 추천글만 삭제할 수 있어요.',403);
    await db.batch([stmt('DELETE FROM discoveries WHERE room=? AND id=?',room,id),stmt('DELETE FROM discovery_reactions WHERE room=? AND post_id=?',room,id)]);
    return json({ok:true});
  }
  if(path==='/api/gems/react' && write) {
    const post=catalogPosts.find(p=>p.id===id) || await stmt('SELECT shop_id FROM discoveries WHERE room=? AND id=?',room,id).first();
    if(!post || !['want','visited'].includes(body.kind) || typeof body.on!=='boolean') return fail('추천글과 반응을 확인해 주세요.');
    if(body.on) await stmt('INSERT OR IGNORE INTO discovery_reactions(room,post_id,actor,kind,shop_id) VALUES(?,?,?,?,?)',room,id,author,body.kind,post.shop_id).run();
    else await stmt('DELETE FROM discovery_reactions WHERE room=? AND post_id=? AND actor=? AND kind=?',room,id,author,body.kind).run();
    return json({ok:true});
  }
  return fail('요청을 찾을 수 없어요.',404);
}
