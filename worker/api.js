const roles = {coffee: [1,'윤서'], flowers: [2,'하나'], visitor: [5,'동네 손님'], tailor: [6,'수선집 사장님'], reader: [7,'책방 사장님']};
const json = (value, status=200, headers={}) => Response.json(value, {status, headers:{'Cache-Control':'no-store', ...headers}});
const fail = (message, status=400) => json({error:message},status);
const coupon = side => side + '-' + crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();

async function api(request, env, path) {
  const room = request.headers.get('X-Swap-Room') || '';
  if (!/^[a-f0-9]{32}$/.test(room)) return fail('체험방 주소를 다시 열어 주세요.');
  const cookie = 'yg_' + room;
  const role = (request.headers.get('Cookie') || '').split(/;\s*/).find(item => item.startsWith(cookie + '='))?.split('=')[1];
  const actor = Object.hasOwn(roles,role) ? roles[role] : null;
  const device = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)gem_device=([a-f0-9-]{36})(?:;|$)/)?.[1];
  const author = actor ? (role === 'visitor' && device ? 'visitor-'+device : role) : '';
  const user = actor ? {id:actor[0],name:actor[1],role:role === 'visitor' ? 'visitor':'owner',provider:'demo'} : null;
  const write = request.method === 'POST';
  if (!write && request.method !== 'GET') return fail('지원하지 않는 요청이에요.',405);
  let body = {};
  if (write) {
    if (!request.headers.get('content-type')?.includes('application/json')) return fail('JSON 요청이 필요해요.',415);
    try { body = await request.json(); } catch { return fail('입력 내용을 확인해 주세요.'); }
    if (!body || typeof body !== 'object') return fail('입력 내용을 확인해 주세요.');
  }
  if (write && ['/api/session/demo','/api/session/logout'].includes(path)) {
    const login = path.endsWith('demo');
    if (login && !Object.hasOwn(roles,body.role)) return fail('계정을 선택해 주세요.');
    const headers = new Headers({'Cache-Control':'no-store'});
    headers.append('Set-Cookie',cookie + '=' + (login ? body.role : '') + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + (login ? 604800 : 0));
    if (!device && login) headers.append('Set-Cookie','gem_device='+crypto.randomUUID()+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=2592000');
    return Response.json({ok:true},{headers});
  }
  const db = env.DB;
  const extra = await db.prepare('SELECT details FROM guest_shops WHERE room=?').bind(room).first();
  const custom = await db.prepare('SELECT id+1000 AS id,name,district,category,address FROM discoveries_shops WHERE room=?').bind(room).all();
  const catalog = shops.concat(seochonShops, extra ? [JSON.parse(extra.details)] : [], custom.results);
  const shop = catalog.find(s => s.id === actor?.[0]) || null;
  if (path.startsWith('/api/gems')) return gemsApi({db,room,path,write,body,author,device,user,shop,catalog});
  if (!write && path === '/api/session') return json({user,shop,kakaoEnabled:false,demoEnabled:true});
  if (!write && path === '/api/shops') return json(catalog);
  if (!user) return fail('먼저 체험 계정을 선택해 주세요.',401);
  if (write && path === '/api/shops') {
    if (shop) return fail('이미 내 가게가 있어요.',409);
    const entry = {id:5,theme:'general'};
    for (const [key,max] of Object.entries({name:40,category:12,district:24,description:240,benefit:80})) {
      if (typeof body[key] !== 'string' || !body[key].trim() || body[key].trim().length > max) return fail('가게 정보를 확인해 주세요.');
      entry[key] = body[key].trim();
    }
    const result = await db.prepare('INSERT OR IGNORE INTO guest_shops VALUES (?,?)').bind(room,JSON.stringify(entry)).run();
    return result.meta.changes ? json(entry,201) : fail('이미 등록했어요.',409);
  }
  if (path === '/api/swaps' && !write) {
    if (!shop) return json([]);
    const {results} = await db.prepare('SELECT * FROM proposals WHERE room=? AND (sender=? OR receiver=?) ORDER BY id DESC').bind(room,shop.id,shop.id).all();
    return json(results.map(r => {
      const isProposer = r.sender === shop.id;
      const partner = catalog.find(s => s.id === (isProposer ? r.receiver : r.sender));
      return {id:r.id,status:r.status,message:r.message,isProposer,partner:partner.name,ownBenefit:shop.benefit,partnerBenefit:partner.benefit,
        ownConfirmed:isProposer?r.used_a:r.used_b,partnerConfirmed:isProposer?r.used_b:r.used_a,ownCode:r.status==='accepted'?(isProposer?r.code_a:r.code_b):null};
    }));
  }
  if (write && path === '/api/swaps') {
    const partner = catalog.find(s => s.id === body.shopId);
    if (!shop || !partner?.benefit || shop.district !== partner.district || shop.category === partner.category) return fail('같은 동네의 제휴 가능 가게에 제안할 수 있어요.');
    const msg = body.message ?? '';
    if (typeof msg !== 'string' || msg.length>200) return fail('메시지는 200자 이내로 입력해 주세요.');
    const result = await db.prepare('INSERT OR IGNORE INTO proposals(room,sender,receiver,message) VALUES(?,?,?,?)').bind(room,shop.id,partner.id,msg.trim()).run();
    return result.meta.changes ? json({id:result.meta.last_row_id},201) : fail('이미 진행 중인 제안이 있어요.',409);
  }
  const accept = path.match(/^\/api\/swaps\/(\d+)\/accept$/);
  if (write && accept && shop) {
    const result = await db.prepare("UPDATE proposals SET status='accepted',code_a=?,code_b=? WHERE room=? AND id=? AND receiver=? AND status='pending'").bind(coupon('A'),coupon('B'),room,Number(accept[1]),shop.id).run();
    return result.meta.changes ? json({ok:true}) : fail('내 가게가 받은 대기 중 제안만 수락할 수 있어요.',409);
  }
  if (write && path === '/api/coupons/redeem') {
    const code = String(body.code || '').trim().toUpperCase();
    if (!/^[AB]-[A-F0-9]{12}$/.test(code)) return fail('코드를 확인해 주세요.');
    const a = code.startsWith('A-');
    const [own,other,allowed,issuer] = a ? ['used_a','used_b','receiver','sender'] : ['used_b','used_a','sender','receiver'];
    const sql = "UPDATE proposals SET "+own+"=1, status=CASE WHEN "+other+"=1 THEN 'completed' ELSE 'accepted' END WHERE room=? AND "+(a?'code_a':'code_b')+"=? AND "+own+"=0 AND status='accepted' AND (?=0 OR "+allowed+"=?) RETURNING status, "+issuer+" AS issuer, used_a+used_b AS count";
    const row = await db.prepare(sql).bind(room,code,shop?.id || 0,shop?.id || 0).first();
    return row ? json({status:row.status,count:row.count,shop:catalog.find(s=>s.id===row.issuer).name}) : fail('사용할 수 없는 코드예요.',409);
  }
  return fail('요청을 찾을 수 없어요.',404);
}

export default {async fetch(request,env) {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/api/')) {
    try { return await api(request,env,path); }
    catch (err) { console.error('swap-api',String(err.message)); return fail('저장소 연결을 확인 중이에요. 잠시 후 다시 시도해 주세요.',503); }
  }
  const key = path === '/' ? '/index.html' : path;
  if (!Object.hasOwn(assets,key)) return new Response('Not found',{status:404});
  const type = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',txt:'text/plain; charset=utf-8'}[key.split('.').pop()];
  return new Response(Uint8Array.from(atob(assets[key]), c => c.charCodeAt(0)),{headers:{'Content-Type':type,'Cache-Control':'no-cache','Referrer-Policy':'no-referrer'}});
}};
