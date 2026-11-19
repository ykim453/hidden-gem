const seochonShops = [
  {id:6,name:'바늘과 실',category:'공방',district:'서촌',theme:'studio',address:'서촌길 12 (시연용)',description:'서촌 골목 안 작은 수선 작업실이에요.',benefit:'바지 수선 시 단추 달기 서비스'},
  {id:7,name:'느린 페이지',category:'책방',district:'서촌',theme:'books',address:'책방길 5 (시연용)',description:'독립출판물과 여행 에세이를 만나는 동네 책방이에요.',benefit:'책 구매 시 서촌 책갈피 증정'}
];
const samplePosts = [
  {id:-1,shop_id:6,nickname:'종로사는 지우',headline:'청바지 밑단을 그대로 살려주는 수선집',reason:'워싱 자국까지 살려서 기장을 줄여주셨어요. 아끼는 바지가 있다면 들러 보세요.',photo:'/images/atelier.jpg'},
  {id:-2,shop_id:7,nickname:'주말책방',headline:'책 한 권 고르다 한 시간이 지나는 곳',reason:'오후 햇살이 드는 창가에서 얇은 독립출판물을 천천히 읽을 수 있어요.',photo:'/images/bookshop.jpg'},
  {id:-3,shop_id:1,nickname:'연남 산책자',headline:'골목을 한 번 더 꺾으면 만나는 로스터리',reason:'산책을 마치고 앉아 원두 이야기를 듣기 좋은 작은 카페예요.',photo:''}
];
const accessOptions = {
  wheelchair:['혼자 진입 가능','도움이 필요함','진입 어려움','모름'],
  threshold:['문턱 없음','경사로 있음','문턱 또는 계단 있음','모름'],
  stroller:['유아차 진입 가능','접어서 진입','진입 어려움','모름'],
  order:['직원 주문 가능','키오스크만 있음','모름']
};
const isText = (s,n) => typeof s === 'string' && s.trim().length > 0 && s.length <= n;
const isPhoto = s => typeof s==='string' && s.length<=120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s);

async function gemsApi({db,room,path,write,body,author,device,user,shop,catalog}) {
  const stmt = (sql,...args)=>db.prepare(sql).bind(...args);
  const rows = async (sql,...args)=>(await stmt(sql,...args).all()).results;
  const currentShop = catalog.find(s=>s.id===body.shopId);
  const id = Number(body.id);
  if (write && !user) return fail('로그인에서 체험 계정을 선택해 주세요.',401);
  if (path==='/api/gems' && !write) {
    const [posts,reactions,partners,reports,stats] = await Promise.all([
      rows('SELECT id,shop_id,nickname,headline,reason,photo,created_at,author=? AS mine FROM discoveries WHERE room=? ORDER BY id DESC',author,room),
      rows('SELECT post_id,kind,count(*) AS n,max(actor=?) AS mine FROM discovery_reactions WHERE room=? GROUP BY post_id,kind',author,room),
      rows("SELECT id,sender,receiver FROM proposals WHERE room=? AND status='accepted' AND (used_a=0 OR used_b=0)",room),
      rows('SELECT r.id,r.shop_id,r.details,r.created_at,count(c.device) AS checks FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? AND r.id=(SELECT max(x.id) FROM access_reports x WHERE x.room=r.room AND x.shop_id=r.shop_id) GROUP BY r.id',room),
      shop ? stmt("SELECT count(DISTINCT actor) AS total,count(DISTINCT CASE WHEN created_at >= datetime('now','-7 days') THEN actor END) AS week FROM discovery_reactions WHERE room=? AND shop_id=? AND kind='want'",room,shop.id).first() : null
    ]);
    return json({posts:posts.concat(samplePosts).map(p=>{
      const reaction=k=>reactions.find(r=>r.post_id===p.id && r.kind===k);
      return {...p,want:reaction('want')?.n||0,visited:reaction('visited')?.n||0,saved:!!reaction('want')?.mine,been:!!reaction('visited')?.mine};
    }),partners,badges:reports.filter(r=>r.checks>=3 && JSON.parse(r.details).wheelchair==='혼자 진입 가능').map(r=>r.shop_id),stats});
  }
  if (path==='/api/gems/post' && write) {
    if (!isText(body.headline,65)||!isText(body.reason,500)||(body.photo && !isPhoto(body.photo))) return fail('추천 제목, 이유, 사진을 확인해 주세요.');
    const values=[author,user.name,body.headline.trim(),body.reason.trim(),body.photo||''];
    if (id) {
      const result=await stmt('UPDATE discoveries SET headline=?,reason=?,photo=? WHERE room=? AND id=? AND author=?',values[2],values[3],values[4],room,id,author).run();
      return result.meta.changes ? json({ok:true}) : fail('내 추천글만 수정할 수 있어요.',403);
    }
    if (currentShop) await stmt('INSERT INTO discoveries(room,shop_id,author,nickname,headline,reason,photo) VALUES(?,?,?,?,?,?,?)',room,currentShop.id,...values).run();
    else {
      if (![body.name,body.district,body.category,body.address].every(s=>isText(s,90))) return fail('새 가게의 이름, 동네, 업종, 주소를 입력해 주세요.');
      const name=body.name.trim(),district=body.district.trim();
      const existing=catalog.find(s=>s.name===name && s.district===district);
      if (existing) return fail('이미 등록된 가게예요. 목록에서 선택해 주세요.',409);
      await db.batch([stmt('INSERT OR IGNORE INTO discoveries_shops(room,name,district,category,address) VALUES(?,?,?,?,?)',room,name,district,body.category.trim(),body.address.trim()),
        stmt('INSERT INTO discoveries(room,shop_id,author,nickname,headline,reason,photo) SELECT room,id+1000,?,?,?,?,? FROM discoveries_shops WHERE room=? AND name=? AND district=?',...values,room,name,district)]);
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
    const post=samplePosts.find(p=>p.id===id) || await stmt('SELECT shop_id FROM discoveries WHERE room=? AND id=?',room,id).first();
    if(!post || !['want','visited'].includes(body.kind) || typeof body.on!=='boolean') return fail('추천글과 반응을 확인해 주세요.');
    if(body.on) await stmt('INSERT OR IGNORE INTO discovery_reactions(room,post_id,actor,kind,shop_id) VALUES(?,?,?,?,?)',room,id,author,body.kind,post.shop_id).run();
    else await stmt('DELETE FROM discovery_reactions WHERE room=? AND post_id=? AND actor=? AND kind=?',room,id,author,body.kind).run();
    return json({ok:true});
  }
  const access=path.match(/^\/api\/gems\/access\/(\d+)$/);
  if(access && !write) return json((await rows('SELECT r.id,r.details,r.photo,r.created_at,r.device=? AS mine,count(c.device) AS checks,coalesce(max(c.device=?),0) AS checked FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? AND r.shop_id=? GROUP BY r.id ORDER BY r.id DESC',device||'',device||'',room,Number(access[1]))).map(r=>({...r,details:JSON.parse(r.details)})));
  if(path==='/api/gems/access' && write) {
    if(!device) return fail('계정을 다시 선택해 주세요.');
    if(!currentShop || !isPhoto(body.photo)) return fail('가게와 현장 사진 한 장이 필요해요.');
    const details={};
    for(const [key,values] of Object.entries(accessOptions)){
      if(!values.includes(body[key])) return fail('접근성 항목을 확인해 주세요.');
      details[key]=body[key];
    }
    if(Object.values(details).every(v=>v==='모름')) return fail('직접 확인한 항목을 하나 이상 선택해 주세요.');
    await stmt('INSERT INTO access_reports(room,shop_id,device,details,photo) VALUES(?,?,?,?,?)',room,currentShop.id,device,JSON.stringify(details),body.photo).run();
    return json({ok:true},201);
  }
  if(path==='/api/gems/confirm' && write) {
    if(!device) return fail('계정을 다시 선택해 주세요.');
    const result=await stmt('INSERT OR IGNORE INTO access_checks(report_id,device) SELECT id,? FROM access_reports WHERE room=? AND id=? AND device<>?',device,room,id,device).run();
    return result.meta.changes ? json({ok:true}) : fail('자신의 제보이거나 이미 확인한 제보예요.',409);
  }
  if (path==='/api/gems/community' && !write) return json(await rows('SELECT t.*, (SELECT count(*) FROM replies r WHERE r.thread_id=t.id) AS replies FROM threads t WHERE room=? ORDER BY id DESC',room));
  if (path==='/api/gems/community' && write) {
    if(!isText(body.district,32)||!['질문','소식','동행'].includes(body.category)||!isText(body.title,70)||!isText(body.body,600)) return fail('동네와 글 내용을 확인해 주세요.');
    await stmt('INSERT INTO threads(room,district,category,nickname,title,body) VALUES(?,?,?,?,?,?)',room,body.district.trim(),body.category,user.name,body.title.trim(),body.body.trim()).run();
    return json({ok:true},201);
  }
  const thread=path.match(/^\/api\/gems\/community\/(\d+)$/);
  if(thread) {
    const t=await stmt('SELECT id FROM threads WHERE id=? AND room=?',Number(thread[1]),room).first();
    if(!t) return fail('글을 찾을 수 없어요.',404);
    if(!write) return json(await rows('SELECT id,nickname,body FROM replies WHERE thread_id=? ORDER BY id',t.id));
    if(!isText(body.body,300)) return fail('댓글은 300자 이내로 입력해 주세요.');
    await stmt('INSERT INTO replies(thread_id,nickname,body) VALUES(?,?,?)',t.id,user.name,body.body.trim()).run();
    return json({ok:true},201);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
