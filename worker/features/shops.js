async function loadShops(db, room, author) {
  const [extra,custom,approved,information] = await Promise.all([
    db.prepare('SELECT details FROM guest_shops WHERE room=?').bind(room).first(),
    db.prepare('SELECT id+1000 AS id,name,district,category,address FROM discoveries_shops WHERE room=?').bind(room).all(),
    db.prepare("SELECT shop_id,member_id,benefit FROM ownership_requests WHERE room=? AND status='approved'").bind(room).all(),
    db.prepare('SELECT shop_id,details,updated_at FROM shop_information WHERE room=?').bind(room).all()
  ]);
  const catalog=shops.concat(extra?[JSON.parse(extra.details)]:[],custom.results).map(s=>{
    const c=approved.results.find(v=>v.shop_id===s.id);
    const saved = information.results.find(item=>item.shop_id===s.id);
    const business = saved ? {...JSON.parse(saved.details),updatedAt:saved.updated_at}
      : {...s.business,sample:Boolean(s.business?.sample)};
    const address = business.address || s.address || '';
    return {...s,address,visitGuide:address===s.address?s.visitGuide:undefined,business,claimed:!!c,benefit:c?.benefit??s.benefit??''};
  });
  const shop=catalog.find(s=>approved.results.some(v=>v.member_id===author && v.shop_id===s.id))||null;
  return { catalog, shop };
}

async function updateShopInformation({body,shop,stmt,room}) {
  if (!shop || shop.id !== body.shopId) return fail('연결된 가게의 점주만 정보를 수정할 수 있어요.',403);
  const fields = {address:160,hours:500,directions:600,phone:30};
  const details = {};
  for (const [key,max] of Object.entries(fields)) {
    if (typeof body[key] !== 'string' || body[key].length > max) return fail('가게 정보의 입력 길이를 확인해 주세요.');
    details[key] = body[key].trim();
  }
  if (details.phone && !/^[0-9+()\s-]{5,30}$/.test(details.phone)) return fail('전화번호를 확인해 주세요.');
  if (!Array.isArray(body.facilities) || body.facilities.length>12 ||
      body.facilities.some(value=>typeof value!=='string'||!value.trim()||value.length>30)) return fail('편의시설은 30자 이내로 최대 12개까지 입력해 주세요.');
  if (!Array.isArray(body.menu) || body.menu.length>40 ||
      body.menu.some(item=>!item||typeof item.name!=='string'||!item.name.trim()||item.name.length>60||
        !Number.isSafeInteger(item.price)||item.price<0||item.price>100000000)) return fail('메뉴 이름과 0원 이상의 정수 가격을 확인해 주세요.');
  details.facilities = [...new Set(body.facilities.map(value=>value.trim()))];
  details.menu = body.menu.map(item=>({name:item.name.trim(),price:item.price}));
  await stmt("INSERT INTO shop_information(room,shop_id,details) VALUES(?,?,?) ON CONFLICT(room,shop_id) DO UPDATE SET details=excluded.details,updated_at=CURRENT_TIMESTAMP",
    room,shop.id,JSON.stringify(details)).run();
  return json({ok:true});
}
