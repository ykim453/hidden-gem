async function api(request, env, path) {
  const db = env.DB;
  if (path.startsWith('/api/auth/kakao/')) return handleKakaoAuth(request, env, db, path);
  const room = request.headers.get('X-Swap-Room') || '';
  const practice = path.startsWith('/api/practice-coupons/');
  if (!practice && !/^[a-f0-9]{32}$/.test(room)) return fail('공유 주소를 다시 열어 주세요.');
  const write = request.method === 'POST';
  if (!write && request.method !== 'GET') return fail('지원하지 않는 요청이에요.',405);
  let body = {};
  if (write) {
    if (!request.headers.get('content-type')?.includes('application/json')) return fail('JSON 요청이 필요해요.',415);
    try { body = await request.json(); } catch { return fail('입력 내용을 확인해 주세요.'); }
    if (!body || typeof body !== 'object') return fail('입력 내용을 확인해 주세요.');
  }
  if (practice) return write ? handlePracticeCoupons(db, path, body) : fail('POST 요청이 필요해요.', 405);
  const user=await membership(request,db,path,body,write);
  if(user instanceof Response)return user;
  const author = user?.id || '';
  const { catalog, shop } = await loadShops(db, room, author);
  const stmt = (sql, ...args) => db.prepare(sql).bind(...args);
  const rows = async (sql, ...args) => (await stmt(sql, ...args).all()).results;
  const context = { request, env, db, room, user, author, device: author, catalog, shop, stmt, rows, path, body, write };

  if (path.startsWith('/api/management/')) return reviewClaims(context);
  if (!write && path === '/api/session') return currentSession(context);
  if (!write && path === '/api/shops') {
    const programs = await rows('SELECT shop_id, benefit FROM stamp_programs WHERE room=?', room);
    const benefits = new Map(programs.map(program => [program.shop_id, program.benefit]));
    return json(catalog.map(item => ({...item, practiceEligible:!!practiceShop(item.id), stampBenefit:benefits.get(item.id) || ''})));
  }

  if (path.startsWith('/api/gems')) {
    if (write && !user) return fail('로그인 후 이용해 주세요.', 401);
    if (path.startsWith('/api/gems/access') || path === '/api/gems/confirm') return handleAccessibility(context);
    return handleDiscoveries(context);
  }

  if (!user) return fail('먼저 로그인해 주세요.', 401);
  if (write && path === '/api/session/nickname') return renameMember(context);
  if (path === '/api/shops/information' && write) return updateShopInformation(context);
  if (path === '/api/claims') return handleShopClaims(context);
  if (path === '/api/stamps' || path.startsWith('/api/stamps/')) return handleStamps(context);
  if (path.startsWith('/api/coupons')) return handleCoupons(context);
  if (path.startsWith('/api/swaps')) return handlePartnerships(context);
  return fail('요청을 찾을 수 없어요.', 404);
}

export default {async fetch(request,env) {
  const path = new URL(request.url).pathname;
  if (path === '/healthz') return json({ ok: true });
  if (path.startsWith('/api/')) {
    try { return await api(request,env,path); }
    catch (err) { console.error('swap-api',String(err.message)); return fail('저장소 연결을 확인 중이에요. 잠시 후 다시 시도해 주세요.',503); }
  }
  const key = path === '/' ? '/index.html' : path;
  if (!Object.hasOwn(assets,key)) return new Response('Not found',{status:404,headers:{'X-Content-Type-Options':'nosniff'}});
  const ext = key.split('.').pop();
  const type = {
    html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8',
    jpg:'image/jpeg', png:'image/png', svg:'image/svg+xml', ico:'image/x-icon', txt:'text/plain; charset=utf-8'
  }[ext] || 'application/octet-stream';
  const cacheControl = (key.startsWith('/images/') || key.startsWith('/vendor/')) ? 'public, max-age=3600' : 'no-cache';
  return new Response(Uint8Array.from(atob(assets[key]), c => c.charCodeAt(0)),{
    headers:{
      'Content-Type': type,
      'Cache-Control': cacheControl,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN'
    }
  });
}};
