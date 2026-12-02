const accessOptions = {
  wheelchair:['혼자 진입 가능','도움이 필요함','진입 어려움','모름'],
  threshold:['문턱 없음','경사로 있음','문턱 또는 계단 있음','모름'],
  stroller:['유아차 진입 가능','접어서 진입','진입 어려움','모름'],
  order:['직원 주문 가능','키오스크만 있음','모름']
};
const routeConditions = ['이 구간에서 계단·턱을 보지 못함','계단 또는 턱이 있음','그 밖의 장애물이 있음','미확인'];
const facilityOptions={
  ramp:['경사로 있음','경사로 없음','모름'],
  door:['자동문','여닫이문','미닫이문','모름'],
  elevator:['엘리베이터 있음','엘리베이터 없음','1층 매장','모름'],
  toilet:['장애인 화장실 있음','장애인 화장실 없음','모름'],
  parking:['장애인 주차구역 있음','장애인 주차구역 없음','모름']
};
async function handleAccessibility({ room, path, write, body, device, catalog, stmt, rows }) {
  const currentShop = catalog.find(s=>s.id===body.shopId);
  const id = Number(body.id);
  const access=path.match(/^\/api\/gems\/access\/(\d+)$/);
  if(path==='/api/gems/access/mine' && !write) {
    if(!device)return fail('내 제보를 보려면 로그인해 주세요.',401);
    const [items,total]=await Promise.all([
      rows('SELECT r.id,r.shop_id,r.details,r.observed_on,r.created_at,count(c.device) AS checks FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? AND r.device=? GROUP BY r.id ORDER BY r.id DESC LIMIT 50',room,device),
      stmt('SELECT count(*) AS count FROM access_reports WHERE room=? AND device=?',room,device).first()
    ]);
    return json({total:total.count,items:items.map(item=>({...item,details:JSON.parse(item.details)}))});
  }
  if(access && !write) return json((await rows('SELECT r.id,r.details,r.photo,r.created_at,r.observed_on,max(c.checked_at) AS last_check,r.device=? AS mine,count(c.device) AS checks,coalesce(max(c.device=?),0) AS checked FROM access_reports r LEFT JOIN access_checks c ON c.report_id=r.id WHERE r.room=? AND r.shop_id=? GROUP BY r.id ORDER BY r.id DESC',device||'',device||'',room,Number(access[1]))).map(r=>({...r,details:JSON.parse(r.details)})));
  if(path==='/api/gems/access' && write) {
    if(!device) return fail('계정을 다시 선택해 주세요.');
    if(!currentShop || !isPhoto(body.photo)) return fail('가게와 현장 사진 한 장이 필요해요.');
    const day=String(body.observedOn||'');
    const utc=Date.parse(day+'T00:00:00Z');
    const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(utc)||new Date(utc).toISOString().slice(0,10)!==day||day>today)return fail('오늘까지의 현장 확인 날짜를 입력해 주세요.');
    const details={};
    for(const [key,values] of Object.entries(accessOptions)){
      if(!values.includes(body[key])) return fail('접근성 항목을 확인해 주세요.');
      details[key]=body[key];
    }
    for(const [key,values] of Object.entries(facilityOptions)){
      const value=body[key]??'모름';
      if(!values.includes(value))return fail('추가 시설 항목을 확인해 주세요.');
      details[key]=value;
    }
    if(details.threshold==='경사로 있음'&&details.ramp==='경사로 없음')return fail('입구 문턱과 경사로 항목이 서로 달라요. 현장 모습을 다시 확인해 주세요.');
    if(details.threshold==='경사로 있음'&&details.ramp==='모름')details.ramp='경사로 있음';
    if(body.doorWidth!==undefined&&body.doorWidth!==''){
      const width=typeof body.doorWidth==='string'?Number(body.doorWidth):body.doorWidth;
      if(!Number.isFinite(width)||width<30||width>500)return fail('직접 측정한 출입문 통과 폭을 30~500cm 사이로 입력해 주세요.');
      details.doorWidth=width;
    }
    const routeCondition = body.routeCondition ?? '미확인';
    const routeFrom = body.routeFrom ?? '';
    const routeNote = body.routeNote ?? '';
    if (!routeConditions.includes(routeCondition) || typeof routeFrom !== 'string' || routeFrom.length > 80
      || typeof routeNote !== 'string' || routeNote.length > 240) {
      return fail('오는 길 제보 내용을 확인해 주세요.');
    }
    if (routeCondition !== '미확인') {
      if (!routeFrom.trim()) return fail('장애물을 확인한 구간의 출발 지점을 입력해 주세요.');
      details.routeCondition = routeCondition;
      details.routeFrom = routeFrom.trim();
      details.routeNote = routeNote.trim();
    } else if (routeFrom.trim() || routeNote.trim()) {
      return fail('오는 길을 설명하려면 확인한 장애물 항목도 선택해 주세요.');
    }
    if (Object.values(details).every(v=>v==='모름')) return fail('직접 확인한 항목을 하나 이상 선택해 주세요.');
    await stmt('INSERT INTO access_reports(room,shop_id,device,details,photo,observed_on) VALUES(?,?,?,?,?,?)',room,currentShop.id,device,JSON.stringify(details),body.photo,day).run();
    return json({ok:true},201);
  }
  if(path==='/api/gems/confirm' && write) {
    if(!device) return fail('계정을 다시 선택해 주세요.');
    const result=await stmt('INSERT OR IGNORE INTO access_checks(report_id,device,checked_at) SELECT id,?,CURRENT_TIMESTAMP FROM access_reports WHERE room=? AND id=? AND device<>?',device,room,id,device).run();
    return result.meta.changes ? json({ok:true}) : fail('자신의 제보이거나 이미 확인한 제보예요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}
