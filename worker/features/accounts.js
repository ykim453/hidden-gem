const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2,'0')).join('');
async function digest(text) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function membership(request,db,path,body,write) {
  const token=(request.headers.get('Cookie')||'').match(/(?:^|;\s*)gem_session=([a-f0-9]{48})(?:;|$)/)?.[1];
  const sessionHash=token ? await digest(token) : '';
  const secure = new URL(request.url).protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const cookie=value=>'gem_session='+value+'; Path=/; HttpOnly'+(secure?'; Secure':'')+'; SameSite=Strict; Max-Age='+(value?2592000:0);
  if(write && path==='/api/session/logout'){
    await db.prepare('DELETE FROM member_sessions WHERE digest=?').bind(sessionHash).run();
    return json({ok:true},200,{'Set-Cookie':cookie('')});
  }
  if(write && (path==='/api/session/join' || path==='/api/session/login')){
    const signup=path.endsWith('/join');
    if(signup && !isText(body.nickname,24))return fail('닉네임을 24자 이내로 입력해 주세요.');
    const recovery=signup?randomKey():String(body.recovery||'').trim();
    if(!/^[a-f0-9]{48}$/.test(recovery))return fail('로그인 키를 확인해 주세요.',401);
    const hash=await digest(recovery);
    if(signup)await db.prepare('INSERT INTO members(id,nickname,recovery_hash) VALUES(?,?,?)').bind(crypto.randomUUID(),body.nickname.trim(),hash).run();
    const member=await db.prepare('SELECT id FROM members WHERE recovery_hash=?').bind(hash).first();
    if(!member)return fail('로그인 키를 확인해 주세요.',401);
    const key=randomKey();
    await db.prepare("INSERT INTO member_sessions VALUES(?,?,datetime('now','+30 days'))").bind(await digest(key),member.id).run();
    return json(signup?{recovery}:{ok:true},200,{'Set-Cookie':cookie(key)});
  }
  if(!sessionHash)return null;
  return db.prepare("SELECT m.id,m.nickname AS name FROM members m JOIN member_sessions s ON m.id=s.member_id WHERE s.digest=? AND s.expires_at>CURRENT_TIMESTAMP").bind(sessionHash).first();
}

async function currentSession({ user, db, room, author, shop }) {
  const claims=user?await db.prepare('SELECT id,shop_id,status FROM ownership_requests WHERE member_id=? AND room=? ORDER BY id DESC').bind(author,room).all():{results:[]};
  return json({user,shop,claims:claims.results});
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
