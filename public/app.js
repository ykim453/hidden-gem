import { h, useEffect, useState, Button } from "./shared/ui.js";
import { api, room } from "./shared/api.js";
import { formatShortCode, normalizeCouponInput } from "./shared/coupon-qr.js";
import { LoginPanel } from "./features/accounts.js";
import { ClaimsDesk } from "./features/shop-claims.js";
import { Shops } from "./features/shops.js";
import { MapExplorer } from "./features/map-explorer.js";
import { StoreRedemption } from "./features/coupons.js";
import { CouponPractice } from "./features/coupon-practice.js";
import { StampCounter } from "./features/stamp-counter.js";
import { ActivityOverview } from "./features/activity-overview.js";
import { BarrierFreePage } from "./features/visit-tools.js";
import { DiscoveryFeed, GemProfile } from "./features/discoveries.js";
import { ShopDetail, PartnershipDashboard } from "./features/partnerships.js";

const tabs = [['feed','발견'],['map','지도'],['access','가는 길'],['activity','내 활동']];
const discoveryViews = [['feed','추천 피드'],['shops','가게 찾기']];
const ownerViews = [['wallet','내 기록'],['stamps','매장 도장 관리'],['partners','내 제휴'],['redeem','매장 사용 확인']];

function readIncomingCoupon() {
  return normalizeCouponInput(new URLSearchParams(location.search).get('coupon') || '');
}

function clearCouponQuery() {
  const url = new URL(location.href);
  if (!url.searchParams.has('coupon')) return;
  url.searchParams.delete('coupon');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function NavIcon({ tab }) {
  const common = { viewBox:'0 0 24 24', width:20, height:20, fill:'none', stroke:'currentColor', strokeWidth:1.6, strokeLinecap:'round', strokeLinejoin:'round' };
  if (tab === 'feed') {
    return h('svg', common,
      h('path', { d:'M12 3l2.6 5.6L20.5 11l-5.9 2.4L12 19l-2.6-5.6L3.5 11l5.9-2.4z' }));
  }
  if (tab === 'map') {
    return h('svg', common,
      h('path', { d:'M12 21s-6-5.3-6-10.2a6 6 0 1 1 12 0C18 15.7 12 21 12 21z' }),
      h('circle', { cx:12, cy:10.5, r:2.2 }));
  }
  if (tab === 'access') {
    return h('svg', common,
      h('circle', { cx:12, cy:4, r:2 }),
      h('path', { d:'M11 8v6h6l3 6M11 11H8a6 6 0 1 0 7 8M11 8l5 2' }));
  }
  return h('svg', common,
    h('circle', { cx:12, cy:8, r:3.5 }),
    h('path', { d:'M5 20a7 7 0 0 1 14 0' }));
}

function ViewSwitcher({label, views, selected, onSelect, busy}) {
  return h('div', {className:'view-switcher', role:'group', 'aria-label':label},
    views.map(([key, text]) => h('button', {
      type:'button', key, disabled:busy, 'aria-pressed':selected===key, onClick:()=>onSelect(key)
    }, text)));
}
function App() {
  const [session, setSession] = useState({ user: null });
  const [shops, setShops] = useState([]);
  const [swaps, setSwaps] = useState([]);
  const [page, setPage] = useState('feed');
  const [activityView,setActivityView] = useState('wallet');
  const [activityShopId,setActivityShopId] = useState('');
  const [activitySection,setActivitySection] = useState('saved');
  const [incomingCoupon,setIncomingCoupon] = useState(() => readIncomingCoupon());
  const [redeemCode,setRedeemCode] = useState('');
  const [origin,setOrigin] = useState('feed');
  const [gems,setGems] = useState({posts:[],partners:[],stats:null});
  const refreshGems = async () => setGems(await api('/gems'));
  const [selection, setSelected] = useState(null);
  const selected = shops.find(s=>s.id===selection?.id)||selection;
  const [account, setAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');


  const refreshSession = async () => {
    const fresh = await api('/session');
    const records = fresh.user && fresh.shop ? await api('/swaps') : [];
    setSession(fresh);
    setSwaps(records);
    await refreshGems();
  };

  const refreshShops = async () => setShops(await api('/shops'));

  useEffect(() => {
    if (page !== 'activity' || activityView !== 'partners' || !session.shop || busy) return;
    let active = true, loading = false;
    async function update() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const records = await api('/swaps');
        if (active) setSwaps(records);
      } catch {} finally { loading = false; }
    }
    const timer = setInterval(update, 4000);
    window.addEventListener('focus', update);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', update); };
  }, [page, activityView, session.shop?.id, busy]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const authOk = params.get('auth') || '';
    const authErr = params.get('auth_error') || '';
    if (authOk || authErr) {
      const url = new URL(location.href);
      url.searchParams.delete('auth');
      url.searchParams.delete('auth_error');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
      if (authOk === 'kakao' || authOk === 'kakao_linked') setNotice('카카오 계정으로 로그인했어요.');
      else if (authErr === 'kakao_cancelled') setNotice('카카오 로그인을 취소했어요.');
      else if (authErr === 'kakao_unconfigured') setError('서버에 KAKAO_REST_API_KEY가 아직 설정되지 않았어요. .env 파일에 REST API 키를 설정한 뒤 서버를 재시작해 주세요.');
      else if (authErr) setError('카카오 로그인을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    Promise.all([refreshSession(), refreshShops()])
      .catch(err => setError(err.message)).finally(() => setReady(true));
  }, []);

  function navigate(nextPage, nextView = 'wallet', reportShopId = '', startSection = 'saved') {
    setPage(nextPage);
    setAccount(false);
    setError('');
    setNotice('');

    if (nextPage === 'activity') {
      setActivityShopId(reportShopId);
      setActivitySection(startSection);
      setActivityView(nextView);
      refreshSession().catch(err => setError(err.message));
    }
    if (['feed','detail','shops','map','access'].includes(nextPage)) Promise.all([refreshGems(),refreshShops()]).catch(err=>setError(err.message));
    window.scrollTo(0, 0);
  }

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function signIn() {
    setAccount(true);
    window.scrollTo(0, 0);
  }
  const selectShop = s => {setSelected(s); if(page!=='detail') setOrigin(page); navigate('detail');};
  const onWrite = action => {
    if (!session.user) {
      setError('');
      setNotice('카카오 계정으로 로그인한 뒤 이용할 수 있어요.');
      setAccount(true);
      window.scrollTo(0, 0);
      return;
    }
    return run(action);
  };
  function dismissIncomingCoupon() {
    setIncomingCoupon('');
    clearCouponQuery();
  }
  function claimIncomingCoupon() {
    const code = incomingCoupon;
    if (!code) return;
    onWrite(async () => {
      const ticket = await api('/coupons/claim', { code });
      dismissIncomingCoupon();
      setPage('activity');
      setActivityView('wallet');
      setActivitySection('coupons');
      setActivityShopId(String(ticket.target_shop || ''));
      setNotice(ticket.store + '에서 쓸 옆가게 쿠폰을 내 쿠폰함에 저장했어요.');
      window.scrollTo(0, 0);
    });
  }
  function openIncomingForRedemption() {
    const code = incomingCoupon;
    if (!code) return;
    dismissIncomingCoupon();
    setRedeemCode(code);
    setPage('activity');
    setActivityView('redeem');
    window.scrollTo(0, 0);
  }
  const shared = {gems,shops,session,busy,selectShop,onWrite,refreshGems,refreshShops,refreshSession,
    openAccessReport:id=>navigate('activity','wallet',String(id),'report'),
    openWallet:(id='')=>navigate('activity','wallet',String(id),'coupons'),
    openPartners:()=>navigate('activity','partners'),
    browseMap:()=>navigate('map'), browseShops:()=>navigate('shops')};
  const listView = page==='detail' ? origin : page;
  const activeTab = listView==='shops' ? 'feed' : listView;
  const currentActivity = session.shop ? activityView : 'wallet';
  const showFullWidth = ready && !account && !error && !notice && !incomingCoupon;
  const immersive = showFullWidth && page==='feed';
  const mapLayout = showFullWidth && page==='map';

  const actor = session.shop ? session.shop.name : session.user?.name;
  return h('div', {className: 'app-frame'+(immersive ? ' immersive-discovery' : '')+(mapLayout ? ' map-layout' : '')},
    h('header', { className: 'topbar' }, h('div', { className: 'shell nav-wrap' },
      h('button', { type: 'button', className: 'brand', onClick: () => navigate('feed') }, '숨은 보석'),
      h('nav', { className:'primary-nav', 'aria-label': '주 메뉴' }, tabs.map(([key, label]) => h('button', {
        key, type: 'button', className: activeTab === key ? 'active' : '', 'aria-current':activeTab===key?'page':undefined,
        disabled: busy, onClick: () => navigate(key)
      }, h('span', {className:'nav-symbol '+key, 'aria-hidden':true}, h(NavIcon, {tab:key})), label))),
      h(Button, { variant: 'account', onClick: signIn, disabled: !ready || busy }, actor || '로그인'))),
    h('main', { className: 'shell', id: 'main' },
      account && h(LoginPanel,{session,refresh:async()=>{await Promise.all([refreshSession(),refreshShops()]);},run,busy,close:()=>setAccount(false)}),
      ready && incomingCoupon && h('section', { className: 'incoming-coupon-banner', 'aria-label': '받은 옆가게 쿠폰' },
        h('div', null,
          h('span', { className: 'incoming-coupon-tag' }, '옆가게 쿠폰 · ' + (/^\d{6}$/.test(incomingCoupon) ? formatShortCode(incomingCoupon) : incomingCoupon)),
          h('p', null, session.shop
            ? '사용처 점주로 로그인되어 있어요. 바로 쿠폰 조회 및 사용 확인을 진행할 수 있어요.'
            : '버튼을 누르면 내 쿠폰함에 바로 저장되어 매장에서 직원 PIN(4자리)이나 6자리 코드·QR로 사용할 수 있어요.')),
        h('div', { className: 'incoming-coupon-actions' },
          session.shop
            ? h(Button, { disabled: busy, onClick: openIncomingForRedemption }, '매장 사용 확인으로 열기')
            : h(Button, { disabled: busy, onClick: claimIncomingCoupon }, '내 쿠폰함에 바로 받기'),
          h(Button, { variant: 'secondary', disabled: busy, onClick: dismissIncomingCoupon }, '닫기'))),
      error && h('p', { className: 'alert error', role: 'alert' }, error),
      notice && h('p', { className: 'alert', role: 'status' }, notice),
      !ready && h('div', { className: 'app-boot', 'aria-busy': true },
        h('span', { className: 'app-boot-mark', 'aria-hidden': true }),
        h('strong', null, '숨은 보석'),
        h('p', null, '동네 가게 안내서를 불러오는 중이에요…')),
      ready && activeTab==='feed' && h('div',{hidden:page==='detail'},
        listView==='shops' && h(ViewSwitcher,{label:'발견 목록 선택',views:discoveryViews,selected:listView,onSelect:navigate,busy}),
        listView==='shops' ? h(Shops,{shops,session,selectShop}) : h(DiscoveryFeed,{...shared,active:page==='feed'})),
      ready && activeTab==='map' && h('div',{className:'map-explorer-container',hidden:page!=='map'},
        h(MapExplorer,{...shared,active:page==='map',onSignIn:signIn})),
      ready && page==='access' && h(BarrierFreePage,shared),
      ready && page === 'detail' && selected && h(React.Fragment,null,h(GemProfile,{...shared,key:selected.id,shop:selected,onBack:()=>navigate(origin)}),h(ShopDetail, {
        key:'proposal-'+selected.id, shop: selected, session, busy,
        onPropose: (shopId, message) => run(async () => {
          await api('/swaps', { shopId, message });
          await refreshSession();
          setPage('activity');
          setActivityView('partners');
          setNotice('제안을 보냈어요.');
          window.scrollTo(0, 0);
        })
      })),
      ready && page==='activity' && h('section',{className:'gem-profile activity-page'},
        h('h1',null,'내 활동'),
        session.shop && h(ViewSwitcher,{label:'내 활동 선택',views:ownerViews,selected:currentActivity,onSelect:setActivityView,busy}),
        currentActivity==='wallet' && h(ActivityOverview,{...shared,initialShopId:activityShopId,initialView:activitySection,onSignIn:signIn}),
        currentActivity==='stamps' && h(StampCounter,{key:session.shop.id,shop:session.shop}),
        currentActivity==='partners' && h(PartnershipDashboard,{session,gems,busy,run,refreshSession,setNotice,swaps,
          findShop:()=>navigate('shops'),openRedemption:()=>setActivityView('redeem')}),
        currentActivity==='redeem' && h(StoreRedemption,{shop:session.shop,run,busy,initialCode:redeemCode,onInitialConsumed:()=>setRedeemCode('')}))
    ),
    h('footer', { className: 'shell footer room-invite' },
      h('div', { className: 'footer-top' },
        h('div', { className: 'footer-imprint' },
          h('strong', null, '숨은 보석'),
          h('span', null, '이웃의 추천, 현장 접근성 기록, 옆가게 쿠폰으로 동네 골목 상권을 잇는 로컬 큐레이션 가이드')),
        h('nav', { className: 'footer-nav', 'aria-label': '하단 바로가기' },
          tabs.map(([key, label]) => h('button', { key, type: 'button', onClick: () => navigate(key) }, label)),
          h('a', { className: 'footer-admin-link', href: location.pathname + '?manage=1#room=' + room }, '운영자 관리'))),
      h('div', { className: 'footer-bottom' },
        h('span', null, '© 2026 숨은 보석 · 동네 가게 안내서'),
        h('span', null, '매장 영업시간과 메뉴는 방문 전 현장 안내를 함께 확인해 주세요.'))));
}

const route=new URLSearchParams(location.search);
const Entry=route.has('manage') ? ClaimsDesk : route.get('view')==='coupon-practice' ? CouponPractice : App;
ReactDOM.render(h(Entry), document.getElementById('root'));
