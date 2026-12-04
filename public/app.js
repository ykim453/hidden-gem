import { h, useEffect, useState, Button } from "./shared/ui.js";
import { api } from "./shared/api.js";
import { LoginPanel, joinAsResident } from "./features/accounts.js";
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
  const [origin,setOrigin] = useState('feed');
  const [gems,setGems] = useState({posts:[],partners:[],stats:null});
  const refreshGems = async () => setGems(await api('/gems'));
  const [selection, setSelected] = useState(null);
  const selected = shops.find(s=>s.id===selection?.id)||selection;
  const [account, setAccount] = useState(false);
  const [recovery, setRecovery] = useState('');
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

  async function enter(announce = false) {
    const current = await api('/session');
    let created = false;
    if (!current.user) {
      setRecovery(await joinAsResident());
      created = true;
    }
    await refreshSession();
    if (announce && created) {
      setNotice('임시 계정이 만들어졌어요. 상단 닉네임을 눌러 로그인 키를 복사해 두면 다른 기기에서도 이어서 쓸 수 있어요.');
    }
  }
  function signIn() {
    if (session.user) { setAccount(true); window.scrollTo(0,0); return; }
    return run(() => enter(true));
  }
  const selectShop = s => {setSelected(s); if(page!=='detail') setOrigin(page); navigate('detail');};
  const onWrite = action => run(async () => {
    if (!session.user) await enter();
    await action();
  });
  const shared = {gems,shops,session,busy,selectShop,onWrite,refreshGems,refreshShops,refreshSession,
    openAccessReport:id=>navigate('activity','wallet',String(id),'report'),
    openWallet:(id='')=>navigate('activity','wallet',String(id),'coupons'),
    openPartners:()=>navigate('activity','partners'),
    browseMap:()=>navigate('map'), browseShops:()=>navigate('shops')};
  const listView = page==='detail' ? origin : page;
  const activeTab = listView==='shops' ? 'feed' : listView;
  const currentActivity = session.shop ? activityView : 'wallet';
  const showFullWidth = ready && !account && !error && !notice;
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
      account && h(LoginPanel,{session,recovery,setRecovery,refresh:async()=>{await Promise.all([refreshSession(),refreshShops()]);},run,busy,close:()=>setAccount(false)}),
      error && h('p', { className: 'alert error', role: 'alert' }, error),
      notice && h('p', { className: 'alert', role: 'status' }, notice),
      !ready && h('p', { className: 'empty' }, '가게를 불러오는 중이에요.'),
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
        currentActivity==='redeem' && h(StoreRedemption,{shop:session.shop,run,busy}))
    ),
    h('footer', { className: 'shell footer room-invite' },
       h('div',{className:'footer-imprint'},h('strong',null,'숨은 보석'),h('span',null,'동네 가게 안내서'))));
}

const route=new URLSearchParams(location.search);
const Entry=route.has('manage') ? ClaimsDesk : route.get('view')==='coupon-practice' ? CouponPractice : App;
ReactDOM.render(h(Entry), document.getElementById('root'));
