const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2,'0')).join('');
const randomState = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
async function digest(text) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
function isHttpsRequest(request) {
  return new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
}
function sessionCookieHeader(value, secure) {
  return 'gem_session='+value+'; Path=/; HttpOnly'+(secure?'; Secure':'')+'; SameSite=Strict; Max-Age='+(value?2592000:0);
}
function oauthStateCookieHeader(value, secure) {
  return 'gem_oauth_state='+value+'; Path=/api/auth/kakao; HttpOnly'+(secure?'; Secure':'')+'; SameSite=Lax; Max-Age='+(value?600:0);
}
function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return '';
}
function sanitizeRoomHash(room) {
  return /^[a-f0-9]{32}$/.test(room || '') ? '#room=' + room : '';
}
function buildReturnUrl(origin, returnTo, queryKey, queryVal) {
  const safe = (typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')) ? returnTo : '/';
  const [pathAndQuery, hash = ''] = safe.split('#');
  const url = new URL(pathAndQuery, origin);
  if (queryKey) url.searchParams.set(queryKey, queryVal);
  return url.pathname + url.search + (hash ? '#' + hash : '');
}
function redirectResponse(location, cookies = []) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}
async function membership(request,db,path,body,write) {
  const token=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)gem_session=([a-f0-9]{48})(?:;|$)/)?.[1];
  const sessionHash=token ? await digest(token) : '';
  const secure = isHttpsRequest(request);
  const cookie=value=>sessionCookieHeader(value, secure);
  if(write && path==='/api/session/logout'){
    await db.prepare('DELETE FROM member_sessions WHERE digest=?').bind(sessionHash).run();
    return json({ok:true},200,{'Set-Cookie':cookie('')});
  }
  if(write && (path==='/api/session/join' || path==='/api/session/login')){
    return fail('카카오 계정으로만 로그인할 수 있어요.', 403);
  }
  if(!sessionHash)return null;
  return db.prepare("SELECT m.id,m.nickname AS name FROM members m JOIN member_sessions s ON m.id=s.member_id WHERE s.digest=? AND s.expires_at>CURRENT_TIMESTAMP").bind(sessionHash).first();
}

async function handleKakaoAuth(request, env, db, path) {
  if (request.method !== 'GET') return fail('GET 요청만 지원해요.', 405);
  const url = new URL(request.url);
  const secure = isHttpsRequest(request);
  const clientId = String(env.KAKAO_REST_API_KEY || '').trim();
  const clientSecret = String(env.KAKAO_CLIENT_SECRET || '').trim();
  const redirectUri = String(env.KAKAO_REDIRECT_URI || '').trim() || (url.origin + '/api/auth/kakao/callback');
  const authBase = String(env.KAKAO_AUTH_BASE || 'https://kauth.kakao.com').replace(/\/+$/, '');
  const apiBase = String(env.KAKAO_API_BASE || 'https://kapi.kakao.com').replace(/\/+$/, '');

  if (path === '/api/auth/kakao/start') {
    const roomHash = sanitizeRoomHash(url.searchParams.get('room') || '');
    const returnTo = '/' + roomHash;
    if (!clientId) {
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_unconfigured'));
    }
    const existing = await membership(request, db, '', {}, false);
    const state = randomState();
    await db.prepare("DELETE FROM oauth_states WHERE expires_at <= CURRENT_TIMESTAMP").run();
    await db.prepare("INSERT INTO oauth_states(state,member_id,return_to,expires_at) VALUES(?,?,?,datetime('now','+10 minutes'))")
      .bind(state, existing?.id || null, returnTo).run();
    const authorize = new URL(authBase + '/oauth/authorize');
    authorize.searchParams.set('client_id', clientId);
    authorize.searchParams.set('redirect_uri', redirectUri);
    authorize.searchParams.set('response_type', 'code');
    authorize.searchParams.set('state', state);
    return redirectResponse(authorize.toString(), [oauthStateCookieHeader(state, secure)]);
  }

  if (path === '/api/auth/kakao/callback') {
    const clearState = oauthStateCookieHeader('', secure);
    const errParam = url.searchParams.get('error') || '';
    const state = url.searchParams.get('state') || '';
    const code = url.searchParams.get('code') || '';
    const cookieState = readCookie(request, 'gem_oauth_state');

    let returnTo = '/';
    const stateRow = (/^[a-f0-9]{32}$/.test(state) && state === cookieState)
      ? await db.prepare("SELECT state,member_id,return_to FROM oauth_states WHERE state=? AND expires_at>CURRENT_TIMESTAMP").bind(state).first()
      : null;
    if (stateRow) returnTo = stateRow.return_to || '/';

    if (errParam) {
      if (stateRow) await db.prepare('DELETE FROM oauth_states WHERE state=?').bind(state).run();
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_cancelled'), [clearState]);
    }
    if (!clientId || !stateRow || !code) {
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_invalid_state'), [clearState]);
    }
    const consumed = await db.prepare('DELETE FROM oauth_states WHERE state=?').bind(state).run();
    if (!consumed.meta.changes) {
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_invalid_state'), [clearState]);
    }

    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code
    });
    if (clientSecret) tokenBody.set('client_secret', clientSecret);

    let accessToken = '';
    try {
      const tokenRes = await fetch(authBase + '/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
        body: tokenBody.toString()
      });
      if (!tokenRes.ok) throw new Error('token ' + tokenRes.status);
      const tokenData = await tokenRes.json();
      accessToken = String(tokenData.access_token || '');
      if (!accessToken) throw new Error('no access_token');
    } catch (err) {
      console.error('kakao-token', String(err.message || err));
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_token_failed'), [clearState]);
    }

    let kakaoId = '';
    let kakaoNickname = '';
    try {
      const meRes = await fetch(apiBase + '/v2/user/me', {
        headers: { Authorization: 'Bearer ' + accessToken }
      });
      if (!meRes.ok) throw new Error('me ' + meRes.status);
      const me = await meRes.json();
      kakaoId = me?.id !== undefined && me?.id !== null ? String(me.id).trim() : '';
      if (!kakaoId) throw new Error('no kakao id');
      const rawNick = String(me?.kakao_account?.profile?.nickname || me?.properties?.nickname || '').trim();
      kakaoNickname = (rawNick || ('카카오 이웃 ' + kakaoId.slice(-4))).slice(0, 24);
    } catch (err) {
      console.error('kakao-profile', String(err.message || err));
      return redirectResponse(buildReturnUrl(url.origin, returnTo, 'auth_error', 'kakao_profile_failed'), [clearState]);
    }

    let memberId = '';
    let authStatus = 'kakao';
    const existingByKakao = await db.prepare('SELECT id FROM members WHERE kakao_id=?').bind(kakaoId).first();
    if (existingByKakao) {
      memberId = existingByKakao.id;
    } else if (stateRow.member_id) {
      const currentMember = await db.prepare('SELECT id, kakao_id FROM members WHERE id=?').bind(stateRow.member_id).first();
      if (currentMember && !currentMember.kakao_id) {
        await db.prepare('UPDATE members SET kakao_id=? WHERE id=?').bind(kakaoId, currentMember.id).run();
        memberId = currentMember.id;
        authStatus = 'kakao_linked';
      }
    }
    if (!memberId) {
      memberId = crypto.randomUUID();
      await db.prepare('INSERT INTO members(id,nickname,recovery_hash,kakao_id) VALUES(?,?,?,?)')
        .bind(memberId, kakaoNickname, await digest(randomKey()), kakaoId).run();
    }

    const sessionKey = randomKey();
    await db.prepare("INSERT INTO member_sessions VALUES(?,?,datetime('now','+30 days'))")
      .bind(await digest(sessionKey), memberId).run();
    return redirectResponse(
      buildReturnUrl(url.origin, returnTo, 'auth', authStatus),
      [sessionCookieHeader(sessionKey, secure), clearState]
    );
  }

  return fail('요청을 찾을 수 없어요.', 404);
}

async function currentSession({ env, user, db, room, author, shop }) {
  const claims=user?await db.prepare('SELECT id,shop_id,status FROM ownership_requests WHERE member_id=? AND room=? ORDER BY id DESC').bind(author,room).all():{results:[]};
  const publicUser = user ? { id: user.id, name: user.name } : null;
  let kakaoLinked = false;
  if (user) {
    try {
      const linked = await db.prepare('SELECT kakao_id FROM members WHERE id=?').bind(user.id).first();
      kakaoLinked = Boolean(linked?.kakao_id);
    } catch {
      kakaoLinked = false;
    }
  }
  const auth = {
    kakaoEnabled: Boolean(String(env?.KAKAO_REST_API_KEY || '').trim()),
    kakaoLinked
  };
  return json({user: publicUser, shop, claims: claims.results, auth});
}
async function renameMember({ db, author, body, stmt }) {
  if (!isText(body.nickname, 24)) return fail('닉네임을 1자 이상 24자 이내로 입력해 주세요.');
  const nickname = body.nickname.trim();
  await db.batch([
    stmt('UPDATE members SET nickname=? WHERE id=?', nickname, author),
    stmt('UPDATE discoveries SET nickname=? WHERE author=?', nickname, author)
  ]);
  return json({ok:true});
}
