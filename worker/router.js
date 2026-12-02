async function api(request, env, path) {
  const room = request.headers.get('X-Swap-Room') || '';
  if (!/^[a-f0-9]{32}$/.test(room)) return fail('체험방 주소를 다시 열어 주세요.');
  const write = request.method === 'POST';
  if (!write && request.method !== 'GET') return fail('지원하지 않는 요청이에요.',405);
  let body = {};
  if (write) {
    if (!request.headers.get('content-type')?.includes('application/json')) return fail('JSON 요청이 필요해요.',415);
    try { body = await request.json(); } catch { return fail('입력 내용을 확인해 주세요.'); }
    if (!body || typeof body !== 'object') return fail('입력 내용을 확인해 주세요.');
  }
  const db=env.DB;
  const user=await membership(request,db,path,body,write);
  if(user instanceof Response)return user;
  const author = user?.id || '';
  const { catalog, shop } = await loadShops(db, room, author);
  const stmt = (sql, ...args) => db.prepare(sql).bind(...args);
  const rows = async (sql, ...args) => (await stmt(sql, ...args).all()).results;
  const context = { request, db, room, user, author, device: author, catalog, shop, stmt, rows, path, body, write };

  if (path.startsWith('/api/management/')) return reviewClaims(context, env.GEM_ADMIN_APPROVAL_HASH);
  if (!write && path === '/api/session') return currentSession(context);
  if (!write && path === '/api/shops') return json(catalog);

  if (path.startsWith('/api/gems')) {
    if (write && !user) return fail('로그인에서 체험 계정을 선택해 주세요.', 401);
    if (path.startsWith('/api/gems/access') || path === '/api/gems/confirm') return handleAccessibility(context);
    return handleDiscoveries(context);
  }

  if (!user) return fail('먼저 로그인해 주세요.', 401);
  if (path === '/api/shops/information' && write) return updateShopInformation(context);
  if (path === '/api/claims') return handleShopClaims(context);
  if (path.startsWith('/api/coupons/demo')) return handleCouponLoop(context);
  if (path.startsWith('/api/coupons')) return handleCoupons(context);
  if (path.startsWith('/api/swaps')) return handlePartnerships(context);
  return fail('요청을 찾을 수 없어요.', 404);
}

export default {async fetch(request,env) {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/api/')) {
    try { return await api(request,env,path); }
    catch (err) { console.error('swap-api',String(err.message)); return fail('저장소 연결을 확인 중이에요. 잠시 후 다시 시도해 주세요.',503); }
  }
  const key = path === '/' ? '/index.html' : path;
  if (!Object.hasOwn(assets,key)) return new Response('Not found',{status:404});
  const type = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',png:'image/png',txt:'text/plain; charset=utf-8'}[key.split('.').pop()];
  return new Response(Uint8Array.from(atob(assets[key]), c => c.charCodeAt(0)),{headers:{'Content-Type':type,'Cache-Control':'no-cache','Referrer-Policy':'no-referrer'}});
}};
