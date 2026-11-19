const h = React.createElement;
const { useEffect, useState } = React;
const categories = ['카페', '꽃집', '책방', '공방', '음식점', '기타'];
const statusLabel = { pending: '수락 대기', accepted: '수락 완료', completed: '스왑 완료' };
const accountNames = {visitor:'동네 주민',tailor:'바늘과 실 · 수선집 사장님',reader:'느린 페이지 · 책방 사장님',coffee:'오후의 온도 · 카페 사장님',flowers:'초록 한 다발 · 꽃집 사장님'};
const tabs = [['feed','발견'],['community','동네톡'],['shops','이웃가게'],['swaps','내 제휴'],['coupon','쿠폰']];
const incomingRoom = new URLSearchParams(location.hash.slice(1)).get('room');
const room = /^[a-f0-9]{32}$/.test(incomingRoom || '') ? incomingRoom : crypto.randomUUID().replaceAll('-', '');
history.replaceState(null, '', '#room=' + room);

async function api(url, payload) {
  const options = payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  };
  options.headers = { ...options.headers, 'X-Swap-Room': room };
  const response = await fetch('/api' + url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '잠시 후 다시 시도해 주세요.');
  return data;
}

function Button({ children, onClick, variant = 'primary', disabled, type = 'button' }) {
  return h('button', { className: 'button ' + variant, type, disabled, onClick }, children);
}

function Field({ label, children }) {
  return h('label', { className: 'field' }, h('span', null, label), children);
}

function ShopArt({ shop }) {
  const theme = shop.theme || 'general';
  const image = { books: 'bookshop.jpg', studio: 'atelier.jpg' }[theme];
  const mark = { coffee: '☕', flowers: '✿' }[theme] || '⌂';
  return h('div', { className: 'shop-art ' + theme, 'aria-hidden': true },
    image ? h('img', { src: '/images/' + image, alt: '' }) : h('span', { className: 'shop-mark' }, mark));
}

function Shops({ shops, session, selectShop }) {
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('');
  const districts = [...new Set(shops.map(shop => shop.district))];
  const visible = shops.filter(shop => (!district || shop.district === district) && (!category || shop.category === category));
  return h(React.Fragment, null,
    h('section', { className: 'hero' },
      h('div', { className: 'hero-copy' },
        h('p', { className: 'eyebrow' }, '이웃 가게 쿠폰 교환'),
        h('h1', null, '우리 가게 단골을', h('br'), '옆가게에도.'),
        h('p', { className: 'hero-body' }, '같은 동네의 다른 업종과 쿠폰을 교환하고, 서로의 손님에게 다음에 들를 가게를 소개해요.')),
      h('div', { className: 'ticket-pair', 'aria-hidden': true },
        h('div', { className: 'hero-ticket ticket-coffee' }, h('span', null, 'COFFEE'), h('strong', null, '☕'), h('small', null, '오후의 온도')),
        h('div', { className: 'ticket-exchange' }, '↔'),
        h('div', { className: 'hero-ticket ticket-flowers' }, h('span', null, 'FLOWERS'), h('strong', null, '✿'), h('small', null, '초록 한 다발')))),
    h('section', { className: 'shop-section', 'aria-labelledby': 'shops-heading' },
      h('div', { className: 'section-head' },
        h('div', null, h('h2', { id: 'shops-heading' }, '동네 가게'), h('p', null, visible.length + '곳')),
        h('div', { className: 'filters' },
          h(Field, { label: '동네' }, h('select', { value: district, onChange: e => setDistrict(e.target.value) },
            h('option', { value: '' }, '전체 동네'), districts.map(item => h('option', { key: item }, item)))),
          h(Field, { label: '업종' }, h('select', { value: category, onChange: e => setCategory(e.target.value) },
            h('option', { value: '' }, '전체 업종'), categories.map(item => h('option', { key: item }, item)))))),
      visible.length ? h('div', { className: 'shop-grid' }, visible.map(shop => h('button', {
        type: 'button', key: shop.id, className: 'shop-card', onClick: () => selectShop(shop)
      }, h(ShopArt, { shop }), h('div', { className: 'shop-content' },
        h('span', { className: 'meta' }, shop.district + ' · ' + shop.category),
        h('h3', null, shop.name, session.shop?.id === shop.id && h('small', null, '내 가게')),
        h('p', { className: 'benefit' }, shop.benefit), h('span', { className: 'card-arrow', 'aria-hidden': true }, '↗')))))
        : h('p', { className: 'empty' }, '조건에 맞는 가게가 없어요.')));
}

function ShopDetail({ shop, session, onSignIn, onRegister, onPropose, busy }) {
  const [message, setMessage] = useState('');
  const own = session.shop;
  const canPropose = own && shop.benefit && own.id !== shop.id && own.category !== shop.category && own.district === shop.district;
  if (!shop.benefit) return null;
  return h('section', { className: 'page detail' },
    h('h2', null, '사장님 제휴'),
    shop.benefit && h('div', { className: 'coupon-preview' }, h('span', null, '제휴 시 제공하는 혜택'), h('strong', null, shop.benefit)),
    canPropose ? h('form', { onSubmit: e => { e.preventDefault(); onPropose(shop.id, message); } },
      h(Field, { label: '제안 메시지 (선택)' }, h('textarea', { value: message, maxLength: 200,
        placeholder: '예: 주말 산책 손님에게 서로의 가게를 소개해요.', onChange: e => setMessage(e.target.value) })),
      h(Button, { type: 'submit', disabled: busy }, '스왑 제안 보내기')) :
      !shop.benefit ? null : !session.user ? h(Button, { onClick: onSignIn }, '로그인하고 스왑 제안하기') :
        !own ? h(Button, { onClick: onRegister }, '내 가게 등록하기') :
          h('p', { className: 'muted' }, own.id === shop.id ? '내 가게입니다.' : '같은 동네에서 업종이 다른 가게에 제안할 수 있어요.'));
}

function SwapCard({ record, onAccept, onCoupon, busy }) {
  const count = Number(record.ownConfirmed) + Number(record.partnerConfirmed);
  return h('article', { className: 'swap-card' },
    h('div', { className: 'swap-head' },
      h('div', null, h('span', { className: 'meta' }, record.isProposer ? '보낸 제안' : '받은 제안'), h('h2', null, record.partner)),
      h('span', { className: 'badge ' + record.status }, statusLabel[record.status])),
    record.message && h('p', { className: 'swap-message' }, record.message),
    h('div', { className: 'exchange-grid' },
      h('div', null, h('span', null, '우리 가게 혜택'), h('strong', null, record.ownBenefit)),
      h('div', null, h('span', null, '이웃 가게 혜택'), h('strong', null, record.partnerBenefit))),
    record.status === 'pending' ?
      (!record.isProposer && h(Button, { disabled: busy, onClick: () => onAccept(record.id) }, '제안 수락')) :
      h('div', { className: 'swap-progress' },
        h('p', null, '쿠폰 확인 ', h('strong', null, count + ' / 2'), ' · ',
          record.status === 'completed' ? '양쪽 쿠폰이 확인됐어요.' : '양쪽 코드를 확인하면 완료돼요.'),
        record.ownCode && !record.ownConfirmed && h('div', { className: 'issued-code' },
          h('span', null, '손님에게 전달할 내 가게 코드'), h('code', null, record.ownCode)),
        record.status === 'accepted' && h(Button, { variant: 'secondary', onClick: onCoupon }, '쿠폰 코드 입력')));
}

function Coupon({ session, onSignIn, onRedeem, result, busy }) {
  const [code, setCode] = useState('');
  return h('section', { className: 'page coupon-page' },
    h('p', { className: 'eyebrow' }, '쿠폰 교환'),
    h('h1', null, '쿠폰 코드 확인'),
    h('p', { className: 'muted' }, '가게에서 받은 코드를 입력하세요. 협업한 두 가게의 코드가 모두 확인되면 스왑이 완료돼요.'),
    session.user ? h('form', { onSubmit: e => {
      e.preventDefault();
      onRedeem(code, () => setCode(''));
    } },
      h(Field, { label: '쿠폰 코드' },
        h('input', { value: code, required: true, maxLength: 14, autoCapitalize: 'characters', autoComplete: 'off',
          spellCheck: false, placeholder: 'A-1234ABCDEF56', onChange: e => setCode(e.target.value.toUpperCase()) })),
      h(Button, { type: 'submit', disabled: busy }, '코드 확인하기')) :
      h(Button, { onClick: onSignIn }, '로그인하기'),
    result && h('div', { className: 'coupon-result', role: 'status' },
      h('strong', null, result.status === 'completed' ? '스왑 완료!' : '첫 쿠폰을 확인했어요.'),
      h('p', null, result.shop + ' · 쿠폰 확인 ' + result.count + ' / 2')));
}

function Register({ onSubmit, onBack, busy }) {
  return h('section', { className: 'page detail' },
    h(Button, { variant: 'text', onClick: onBack }, '← 돌아가기'),
    h('h1', null, '내 가게 등록'),
    h('form', { onSubmit: e => { e.preventDefault(); onSubmit(Object.fromEntries(new FormData(e.currentTarget))); } },
      h(Field, { label: '가게 이름' }, h('input', { name: 'name', required: true, maxLength: 40 })),
      h(Field, { label: '업종' }, h('select', { name: 'category', required: true },
        categories.map(item => h('option', { key: item }, item)))),
      h(Field, { label: '동네' }, h('input', { name: 'district', required: true, maxLength: 24, placeholder: '예: 연남동' })),
      h(Field, { label: '가게 소개' }, h('textarea', { name: 'description', required: true, maxLength: 240 })),
      h(Field, { label: '쿠폰 혜택' }, h('input', {
        name: 'benefit', required: true, maxLength: 80, placeholder: '예: 아메리카노 1,000원 할인'
      })),
      h(Button, { type: 'submit', disabled: busy }, '가게 등록하기')));
}

function App() {
  const [session, setSession] = useState({ user: null });
  const [shops, setShops] = useState([]);
  const [swaps, setSwaps] = useState([]);
  const [page, setPage] = useState('feed');
  const [origin,setOrigin] = useState('feed');
  const [gems,setGems] = useState({posts:[],partners:[],badges:[],stats:null});
  const refreshGems = async () => setGems(await api('/gems'));
  const [selected, setSelected] = useState(null);
  const [account, setAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState(null);

  const refreshSession = async () => {
    const fresh = await api('/session');
    const records = fresh.user && fresh.shop ? await api('/swaps') : [];
    setSession(fresh);
    setSwaps(records);
    await refreshGems();
  };

  const refreshShops = async () => setShops(await api('/shops'));

  useEffect(() => {
    if (page !== 'swaps' || !session.shop || busy) return;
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
  }, [page, session.shop?.id, busy]);

  async function shareRoom() {
    try {
      await navigator.clipboard.writeText(location.href);
      setNotice('같은 체험방 링크를 복사했어요. 다른 폰에 보내 주세요.');
    } catch { window.prompt('이 주소를 복사해 다른 폰에 보내 주세요.', location.href); }
  }

  useEffect(() => {
    Promise.all([refreshSession(), refreshShops()])
      .catch(err => setError(err.message)).finally(() => setReady(true));
    const query = new URLSearchParams(location.search);
    if (query.has('auth')) {
      setError(query.get('auth') === 'setup' ? '카카오 앱 설정을 먼저 완료해 주세요.' : '카카오 로그인에 실패했어요. 다시 시도해 주세요.');
      setAccount(true);
      history.replaceState(null, '', '/');
    }
  }, []);

  function navigate(nextPage) {
    setPage(nextPage);
    setError('');
    setNotice('');
    setResult(null);
    if (nextPage === 'swaps') refreshSession().catch(err => setError(err.message));
    if (['feed','detail','shops'].includes(nextPage)) Promise.all([refreshGems(),refreshShops()]).catch(err=>setError(err.message));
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

  const signIn = () => setAccount(true);
  const selectShop = s => {setSelected(s); if(page!=='detail') setOrigin(page); navigate('detail');};
  const onWrite = action => {if (!session.user) {setAccount(true);window.scrollTo(0,0);return;} return run(action);};
  const shared = {gems,shops,session,busy,selectShop,onWrite,refreshGems,refreshShops};
  const register = () => navigate('register');
  const actor = session.shop ? session.shop.name : session.user?.name;
  return h(React.Fragment, null,
    h('header', { className: 'topbar' }, h('div', { className: 'shell nav-wrap' },
      h('button', { type: 'button', className: 'brand', onClick: () => navigate('feed') },
        h('span', { 'aria-hidden': true }, '◇'), '숨은 보석'),
      h('nav', { 'aria-label': '주 메뉴' }, tabs.map(([key, label]) => h('button', {
        key, type: 'button', className: page === key || (key === origin && page === 'detail') ? 'active' : '',
        disabled: busy, onClick: () => navigate(key)
      }, label))),
      h(Button, { variant: 'account', onClick: signIn, disabled: !ready }, actor || '로그인'))),
    h('main', { className: 'shell', id: 'main' },
      account && h('section', { className: 'account-panel', 'aria-label': '계정' },
        h('div', { className: 'account-head' }, h('h2', null, actor || '로그인'),
          h(Button, { variant: 'text', onClick: () => setAccount(false) }, '닫기')),
        session.kakaoEnabled && !session.user && h('a', { className: 'button kakao', href: '/auth/kakao' }, '카카오 로그인'),
        session.demoEnabled && h(React.Fragment, null,
          h('p', { className: 'muted' }, '시연용 계정으로 전환'),
          h('div', { className: 'account-options' }, Object.entries(accountNames).map(([key, name]) =>
            h(Button, { key, variant: 'secondary', disabled: busy, onClick: () => run(async () => {
              await api('/session/demo', { role: key });
              await refreshSession();
              setResult(null);
              setAccount(false);
              setNotice(name + ' 계정으로 전환했어요.');
            }) }, name)))),
        session.user && h(Button, { variant: 'text', disabled: busy, onClick: () => run(async () => {
          await api('/session/logout', {});
          await refreshSession();
          setAccount(false);
          setResult(null);
        }) }, '로그아웃'),
        !session.demoEnabled && !session.kakaoEnabled && h('p', { className: 'muted' }, '서버에서 카카오 로그인을 설정해야 해요.')),
      error && h('p', { className: 'alert error', role: 'alert' }, error),
      notice && h('p', { className: 'alert', role: 'status' }, notice),
      !ready ? h('p', { className: 'empty' }, '가게를 불러오는 중이에요.') :
      page === 'feed' ? h(DiscoveryFeed,shared) :
      page === 'community' ? h(Community,{...shared,onError:setError}) :
      page === 'shops' ? h(Shops, { shops:shops.filter(s=>s.benefit), session, selectShop }) :
      page === 'detail' && selected ? h(React.Fragment,null,h(GemProfile,{...shared,key:selected.id,shop:selected,onBack:()=>navigate(origin),onError:setError}),h(ShopDetail, {
        shop: selected, session, onBack: () => navigate(origin), onSignIn: signIn, onRegister: register, busy,
        onPropose: (shopId, message) => run(async () => {
          await api('/swaps', { shopId, message });
          await refreshSession();
          setPage('swaps');
          setNotice('제안을 보냈어요.');
          window.scrollTo(0, 0);
        })
      })) :
      page === 'swaps' ? h('section', { className: 'page swaps-page' },
        session.shop && gems.stats && h('p',{className:'coupon-preview'},session.shop.name+' · 가보고 싶어요 '+gems.stats.total+'명 (최근 7일 '+gems.stats.week+'명)'),
        h('div', { className: 'section-head' },
          h('div', null, h('p', { className: 'eyebrow' }, '가게끼리 협업'), h('h1', null, '내 스왑')),
          session.shop && h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(refreshSession) }, '새로고침')),
        !session.user ? h(Button, { onClick: signIn }, '로그인하기') :
          !session.shop ? h(Button, { onClick: register }, '내 가게 등록하기') :
            swaps.length ? h('div', { className: 'swaps-list' }, swaps.map(record => h(SwapCard, {
              key: record.id, record, busy, onCoupon: () => navigate('coupon'),
              onAccept: id => run(async () => {
                await api('/swaps/' + id + '/accept', {});
                await refreshSession();
                setNotice('수락했어요. 각 가게에 쿠폰 코드가 발급됐어요.');
              })
            }))) : h('div', { className: 'empty' }, h('p', null, '아직 주고받은 제안이 없어요.'),
              h(Button, { variant: 'secondary', onClick: () => navigate('shops') }, '협업할 가게 찾기'))) :
      page === 'coupon' ? h(Coupon, {
        session, onSignIn: signIn, busy, result,
        onRedeem: (code, clear) => run(async () => {
          setResult(null);
          setResult(await api('/coupons/redeem', { code }));
          clear();
        })
      }) :
      page === 'register' && h(Register, { busy, onBack: () => navigate('swaps'),
        onSubmit: fields => run(async () => {
          await api('/shops', fields);
          await Promise.all([refreshSession(), refreshShops()]);
          setPage('shops');
          setNotice('가게를 등록했어요.');
        })
      })
    ),
    h('footer', { className: 'shell footer room-invite' }, '숨은 보석 · 동네 가게 발견 피드',
       h(Button,{variant:'secondary',onClick:shareRoom},'체험방 링크 복사')));
}

ReactDOM.render(h(App), document.getElementById('root'));
