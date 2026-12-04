import { h, useEffect, useState, Button, Field } from "../shared/ui.js";
import { room, api } from "../shared/api.js";
import { couponTime } from "../shared/coupon-qr.js";

function ClaimShop({ shop, session, onWrite, busy, refreshSession, refreshShops }) {
  const [form, setForm] = useState(false);
  const claim = session.claims?.find(c => c.shop_id === shop.id);
  if (shop.claimed) return h('p', { className: 'gem-label' }, session.shop?.id === shop.id ? '내가 관리하는 가게' : '점주 연결됨');
  if (session.shop) return null;
  if (claim?.status === 'pending') return h('p', { className: 'gem-note' }, '점주 확인 대기 · 신청번호 ' + claim.id + ' (운영자에게 이 번호를 알려주세요.)');
  return h('section', { className: 'gem-note' }, h('h2', null, '이 가게 사장님인가요?'),
    h('p', null, '운영자가 매장 소유를 확인하면 옆가게 제휴 쿠폰, 도장 적립·재방문 할인, 영업정보 수정을 관리할 수 있어요. 제휴 혜택은 승인 후에도 등록할 수 있어요.'),
    claim?.status === 'declined' && h('p', null, '이전 신청이 반려됐어요. 정보를 확인하고 다시 신청할 수 있어요.'),
    form ? h('form', {
      onSubmit: e => {
        e.preventDefault();
        const benefit = new FormData(e.currentTarget).get('benefit');
        onWrite(async () => {
          await api('/claims', { shopId: shop.id, benefit });
          await Promise.all([refreshSession(), refreshShops()]);
          setForm(false);
        });
      }
    }, h(Field, { label: '옆가게 제휴 시 제공할 혜택 (선택)' }, h('input', { name: 'benefit', maxLength: 80 })), h(Button, { type: 'submit', disabled: busy }, '점주 연결 신청하기')) :
      h(Button, { variant: 'secondary', onClick: () => onWrite(async () => setForm(true)) }, '점주 연결 신청'));
}

const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';

function accessSummary(details = {}) {
  return [
    details.wheelchair && details.wheelchair !== '모름' && '휠체어: ' + details.wheelchair,
    details.threshold && details.threshold !== '모름' && '입구: ' + details.threshold,
    details.stroller && details.stroller !== '모름' && '유아차: ' + details.stroller,
    details.order && details.order !== '모름' && '주문: ' + details.order,
    details.doorWidth && '출입문 폭 ' + details.doorWidth + 'cm'
  ].filter(Boolean).join(' · ') || '세부 항목 미기입';
}

function ClaimsDesk() {
  const [auth, setAuth] = useState(null);
  const [key, setKey] = useState('');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('owners');
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const homeUrl = location.pathname + '#room=' + room;

  async function loadOverview() {
    const overview = await api('/management/overview');
    setData(overview);
    setAuth(true);
  }

  useEffect(() => {
    (async () => {
      try {
        const s = await api('/management/session');
        if (s.authenticated) await loadOverview();
        else setAuth(false);
      } catch (e) {
        setAuth(false);
        setErr(e.message);
      }
    })();
  }, []);

  async function runAdmin(task, successMessage) {
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      await task();
      if (successMessage) setNotice(successMessage);
    } catch (e) {
      if (e.status === 403) setAuth(false);
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleLogin(e) {
    e.preventDefault();
    runAdmin(async () => {
      await api('/management/login', { key: key.trim() });
      setKey('');
      await loadOverview();
    }, '운영자 세션으로 로그인했어요. (7일간 유지)');
  }

  function handleLogout() {
    runAdmin(async () => {
      await api('/management/logout', {});
      setAuth(false);
      setData(null);
    }, '운영자 세션에서 로그아웃했어요.');
  }

  function handleClaim(id, status, label) {
    if (status === 'revoked' && !window.confirm(label + '의 점주 연결을 해제할까요? 해제 후 다시 신청할 수 있습니다.')) return;
    const msg = status === 'approved' ? '점주 연결을 승인했어요.' : status === 'declined' ? '점주 신청을 반려했어요.' : '점주 연결을 해제했어요.';
    runAdmin(async () => {
      await api('/management/claims', { id, status });
      await loadOverview();
    }, msg);
  }

  function handleDeleteDiscovery(item) {
    if (!window.confirm('[' + item.shopName + '] "' + item.headline + '" 추천글을 삭제할까요?')) return;
    runAdmin(async () => {
      await api('/management/discoveries/delete', { id: item.id });
      await loadOverview();
    }, '추천글을 삭제했어요.');
  }

  function handleDeleteAccess(item) {
    if (!window.confirm('[' + item.shopName + '] 접근성 제보(#' + item.id + ')를 삭제할까요?')) return;
    runAdmin(async () => {
      await api('/management/access/delete', { id: item.id });
      await loadOverview();
    }, '접근성 제보를 삭제했어요.');
  }

  const s = data?.summary;
  const tabs = [
    ['owners', '점주 심사·관리 (' + ((s?.pendingClaimsCount || 0) + (s?.approvedOwnersCount || 0)) + ')'],
    ['commerce', '제휴·쿠폰·스탬프'],
    ['discoveries', '추천글 관리 (' + (s?.discoveriesCount || 0) + ')'],
    ['access', '접근성 제보 (' + (s?.accessReportsCount || 0) + ')']
  ];

  return h('div', { className: 'app-frame admin-frame' },
    h('header', { className: 'topbar' },
      h('div', { className: 'shell nav-wrap' },
        h('a', { className: 'brand', href: homeUrl }, '숨은 보석 · 운영자'),
        h('div', { className: 'admin-top-actions' },
          h('a', { className: 'button secondary', href: homeUrl }, '서비스로 돌아가기'),
          auth && h(Button, { variant: 'secondary', disabled: busy, onClick: () => runAdmin(loadOverview, '최신 현황을 불러왔어요.') }, '새로고침'),
          auth && h(Button, { variant: 'text', disabled: busy, onClick: handleLogout }, '로그아웃')))),
    h('main', { className: 'shell admin-desk', id: 'main' },
      err && h('p', { className: 'alert error', role: 'alert' }, err),
      notice && h('p', { className: 'alert', role: 'status' }, notice),
      auth === null && h('p', { className: 'empty' }, '운영자 세션을 확인하고 있어요.'),
      auth === false && h('section', { className: 'admin-login-card' },
        h('span', { className: 'admin-kicker' }, 'ADMINISTRATION DESK'),
        h('h1', null, '운영자 로그인'),
        h('p', null, '점주 연결 심사·해제, 추천글·접근성 제보 관리, 제휴·쿠폰·스탬프 현황을 한곳에서 관리합니다. 64자리 운영자 키로 로그인하면 7일간 세션이 유지됩니다.'),
        h('form', { className: 'gem-form', onSubmit: handleLogin },
          h(Field, { label: '운영자 승인 키 (64자리)' },
            h('input', {
              type: 'password',
              value: key,
              onChange: e => setKey(e.target.value),
              placeholder: '64자리 운영자 키를 입력하세요',
              autoComplete: 'current-password',
              required: true
            })),
          h(Button, { type: 'submit', disabled: busy || key.trim().length !== 64 }, '운영자 로그인'))),
      auth === true && data && h(React.Fragment, null,
        h('section', { className: 'admin-head' },
          h('div', null,
            h('span', { className: 'admin-kicker' }, 'ROOM ' + room.slice(0, 8)),
            h('h1', null, '운영자 대시보드')),
          h('p', null, '등록 가게 ' + s.shopsCount + '곳 · 승인 점주 ' + s.approvedOwnersCount + '명 · 대기 신청 ' + s.pendingClaimsCount + '건')),
        h('section', { className: 'admin-kpi-grid', 'aria-label': '운영 요약' },
          h('article', { className: 'admin-kpi' }, h('span', null, '승인 점주 / 대기'), h('strong', null, s.approvedOwnersCount + ' / ' + s.pendingClaimsCount)),
          h('article', { className: 'admin-kpi' }, h('span', null, '수락 제휴 / 대기'), h('strong', null, s.partnershipsAccepted + ' / ' + s.partnershipsPending)),
          h('article', { className: 'admin-kpi' }, h('span', null, '쿠폰 사용 / 발급'), h('strong', null, s.couponsRedeemed + ' / ' + s.couponsIssued)),
          h('article', { className: 'admin-kpi' }, h('span', null, '도장 적립 / 보상 사용'), h('strong', null, s.stampsEarned + '개 / ' + s.stampsRedeemed + '회'))),
        h('nav', { className: 'admin-tabs', role: 'tablist', 'aria-label': '운영 관리 메뉴' },
          tabs.map(([id, label]) => h('button', {
            key: id, type: 'button', role: 'tab', 'aria-selected': tab === id,
            className: tab === id ? 'admin-tab active' : 'admin-tab',
            onClick: () => setTab(id)
          }, label))),

        tab === 'owners' && h('section', { className: 'admin-section' },
          h('div', { className: 'admin-block' },
            h('h2', null, '승인 대기 중인 점주 신청 (' + data.pendingClaims.length + ')'),
            data.pendingClaims.length === 0
              ? h('p', { className: 'admin-empty' }, '현재 대기 중인 점주 연결 신청이 없습니다.')
              : h('div', { className: 'admin-list' }, data.pendingClaims.map(c =>
                h('article', { className: 'admin-card', key: c.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge pending' }, '대기 · 신청 #' + c.id),
                    h('h3', null, c.shopName + (c.district ? ' (' + c.district + ')' : '')),
                    h('p', null, '신청자: ' + c.nickname + (c.benefit ? ' · 제안 혜택: ' + c.benefit : ' · 혜택 미등록')),
                    h('small', null, '신청일 ' + (couponTime(c.created_at) || c.created_at))),
                  h('div', { className: 'admin-card-actions' },
                    h(Button, { disabled: busy, onClick: () => handleClaim(c.id, 'approved', c.shopName) }, '소유 확인 후 승인'),
                    h(Button, { variant: 'secondary', disabled: busy, onClick: () => handleClaim(c.id, 'declined', c.shopName) }, '반려')))))),
          h('div', { className: 'admin-block' },
            h('h2', null, '승인된 점주 목록 (' + data.approvedOwners.length + ')'),
            data.approvedOwners.length === 0
              ? h('p', { className: 'admin-empty' }, '아직 승인된 점주가 없습니다.')
              : h('div', { className: 'admin-list' }, data.approvedOwners.map(o =>
                h('article', { className: 'admin-card', key: o.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge ok' }, '승인됨 · #' + o.id),
                    h('h3', null, o.shopName + (o.district ? ' (' + o.district + ')' : '')),
                    h('p', null, '점주 계정: ' + o.nickname + (o.benefit ? ' · 제휴 혜택: ' + o.benefit : ' · 제휴 혜택 미등록')),
                    h('small', null, '등록일 ' + (couponTime(o.created_at) || o.created_at))),
                  h('div', { className: 'admin-card-actions' },
                    h(Button, { variant: 'secondary', disabled: busy, onClick: () => handleClaim(o.id, 'revoked', o.shopName + ' (' + o.nickname + ')') }, '점주 연결 해제'))))))),

        tab === 'commerce' && h('section', { className: 'admin-section' },
          h('div', { className: 'admin-block' },
            h('h2', null, '옆가게 제휴 현황 (' + data.partnerships.length + ')'),
            data.partnerships.length === 0
              ? h('p', { className: 'admin-empty' }, '등록된 제휴 내역이 없습니다.')
              : h('div', { className: 'admin-list' }, data.partnerships.map(p =>
                h('article', { className: 'admin-card', key: p.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge ' + (p.status === 'accepted' ? 'ok' : 'pending') }, p.status === 'accepted' ? '제휴 중' : p.status),
                    h('h3', null, p.senderName + ' ↔ ' + p.receiverName),
                    p.message && h('p', null, p.message)))))),
          h('div', { className: 'admin-block' },
            h('h2', null, '최근 옆가게 쿠폰 (사용 ' + s.couponsRedeemed + ' / 발급 ' + s.couponsIssued + ' · 누적 할인 ' + won(s.couponsDiscountTotal) + ')'),
            data.coupons.length === 0
              ? h('p', { className: 'admin-empty' }, '발급된 옆가게 쿠폰이 없습니다.')
              : h('div', { className: 'admin-list' }, data.coupons.map(c =>
                h('article', { className: 'admin-card', key: c.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge ' + (c.used_at ? 'ok' : 'pending') }, (c.used_at ? '사용 완료' : '미사용') + ' · ' + c.code),
                    h('h3', null, c.issuerName + ' → ' + c.targetName + ' (' + c.benefit + ')'),
                    h('p', null, '발행 결제 ' + won(c.issuer_purchase) + (c.used_at ? ' · 사용 결제 ' + won(c.purchase_amount) + ' / 할인 ' + won(c.discount_amount) : '')),
                    h('small', null, '발급 ' + (couponTime(c.issued_at) || c.issued_at) + (c.used_at ? ' · 사용 ' + couponTime(c.used_at) : ''))))))),
          h('div', { className: 'admin-block' },
            h('h2', null, '가게별 단골 스탬프 운영 (' + data.stamps.length + ')'),
            data.stamps.length === 0
              ? h('p', { className: 'admin-empty' }, '등록된 스탬프 혜택이 없습니다.')
              : h('div', { className: 'admin-list' }, data.stamps.map(st =>
                h('article', { className: 'admin-card', key: st.shop_id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge ok' }, '카드 ' + st.cards + '개'),
                    h('h3', null, st.shopName + ' · 10개 보상: ' + st.benefit),
                    h('p', null, '누적 적립 ' + st.earned + '개 · 10개 보상 사용 ' + st.redeemed + '회'))))))),

        tab === 'discoveries' && h('section', { className: 'admin-section' },
          h('div', { className: 'admin-block' },
            h('h2', null, '등록된 주민 추천글 (' + data.discoveries.length + ')'),
            data.discoveries.length === 0
              ? h('p', { className: 'admin-empty' }, '등록된 추천글이 없습니다.')
              : h('div', { className: 'admin-list' }, data.discoveries.map(item =>
                h('article', { className: 'admin-card', key: item.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge' }, item.shopName + (item.owner_post ? ' · 점주 글' : '')),
                    h('h3', null, item.headline),
                    h('p', null, item.reason),
                    h('small', null, '작성자 ' + item.nickname + ' · ' + (couponTime(item.created_at) || item.created_at))),
                  h('div', { className: 'admin-card-actions' },
                    h(Button, { variant: 'secondary', disabled: busy, onClick: () => handleDeleteDiscovery(item) }, '추천글 삭제'))))))),

        tab === 'access' && h('section', { className: 'admin-section' },
          h('div', { className: 'admin-block' },
            h('h2', null, '접근성 현장 제보 (' + data.accessReports.length + ')'),
            data.accessReports.length === 0
              ? h('p', { className: 'admin-empty' }, '등록된 접근성 제보가 없습니다.')
              : h('div', { className: 'admin-list' }, data.accessReports.map(item =>
                h('article', { className: 'admin-card', key: item.id },
                  h('div', { className: 'admin-card-body' },
                    h('span', { className: 'admin-badge' }, item.shopName + ' · 확인일 ' + (item.observed_on || '미기록')),
                    h('h3', null, accessSummary(item.details)),
                    item.details?.routeCondition && h('p', null, '오는 길(' + (item.details.routeFrom || '') + '): ' + item.details.routeCondition + (item.details.routeNote ? ' — ' + item.details.routeNote : '')),
                    h('small', null, '제보 #' + item.id + ' · 이웃 확인 ' + item.checks + '건 · 등록 ' + (couponTime(item.created_at) || item.created_at))),
                  h('div', { className: 'admin-card-actions' },
                    h(Button, { variant: 'secondary', disabled: busy, onClick: () => handleDeleteAccess(item) }, '제보 삭제'))))))))));
}

export { ClaimsDesk, ClaimShop };
