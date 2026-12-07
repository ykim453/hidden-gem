import { h, useEffect, useState, Button } from '../shared/ui.js';
import { api } from '../shared/api.js';
import { makeStampQrImage } from '../shared/coupon-qr.js';

function StampCard({card, shop, threshold, ownShop, showProgress = false}) {
  const [expanded, setExpanded] = useState(false);
  const [issuedCode, setIssuedCode] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState('');
  const code = card.code || issuedCode;
  const discounts = card.benefit ? Math.floor(card.balance / threshold) : 0;
  const sheetMarks = card.balance % threshold;
  const remaining = threshold - sheetMarks;
  const qrImage = React.useMemo(() => code ? makeStampQrImage(code) : '', [code]);

  async function toggleCode() {
    setError('');
    if (expanded || code) {
      setExpanded(!expanded);
      return;
    }
    setIssuing(true);
    try {
      const result = await api('/stamps/card', {shopId:card.shopId});
      setIssuedCode(result.code);
      setExpanded(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setIssuing(false);
    }
  }

  return h('article', {className:'stamp-card'},
    h('header', {className:'stamp-card-heading'},
      h('h3', null, shop.name),
      h('span', {className:discounts ? 'stamp-status available' : 'stamp-status'},
        card.benefit ? (discounts ? '보상 쿠폰 '+discounts+'장 사용 가능' : '다음 보상까지 '+remaining+'개') : '혜택 등록 전')),
    discounts > 0 && card.benefit && h('div', {className:'stamp-reward-banner'},
      h('span', {className:'stamp-reward-tag'}, '10개 달성 보상 쿠폰 · '+discounts+'장'),
      h('strong', null, card.benefit),
      h('small', null, '매장에서 아래 QR을 보여 주면 도장 10개가 보상 쿠폰 1회로 사용됩니다.')),
    h('p', {className:'stamp-balance'},
      '현재 판 ', h('strong', null, sheetMarks + ' / ' + threshold),
      card.balance >= threshold && h('span', {className:'stamp-total-count'}, ' (총 보유 도장 ' + card.balance + '개)')),
    h('div', {className:'stamp-marks','aria-hidden':true}, Array.from({length:threshold}, (_,i)=>
      h('span', {className:i<sheetMarks?'filled':'',key:i}, i<sheetMarks?'✓':String(i+1)))),
    card.benefit && h('p', {className:'stamp-benefit'}, '도장 '+threshold+'개 완성 시 · '+card.benefit),
    showProgress && card.benefit && !ownShop && h('p', {className:'shop-stamp-progress'},
      discounts ? '지금 바로 보상 쿠폰 '+discounts+'장을 쓰거나 도장을 더 모을 수 있어요.'
        : '다음 보상 쿠폰까지 도장 '+remaining+'개 남았어요.'),
    card.benefit && !ownShop && h('button', {
      type:'button',className:'stamp-code-button',disabled:issuing,'aria-expanded':expanded,
      onClick:toggleCode
    }, issuing?'QR 준비 중…':expanded?'QR·코드 닫기':'매장에 보여줄 QR · 코드'),
    expanded && code && h('div', {className:'stamp-counter-code'},
      qrImage && h('img', {src:qrImage, alt:shop.name+' 단골 도장 카드 QR', width:200, height:200}),
      h('span', null, '적립·보상 사용용 도장 카드 코드'),
      h('strong', null, code.match(/.{1,4}/g).join(' '))),
    error && h('p', {role:'alert'}, error));
}

function useStampWallet(userId) {
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let mounted = true, pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const data = await api('/stamps');
        if (mounted) {setWallet(data); setError('');}
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        pending = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      mounted = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId, attempt]);

  return {wallet, error, retry:()=>setAttempt(value=>value+1)};
}

function ShopStampSummary({shop, session, onSignIn, busy}) {
  const userId = session.user?.id;
  const {wallet, error, retry} = useStampWallet(userId);
  const threshold = wallet?.threshold ?? 10;
  const card = wallet?.cards.find(item=>item.shopId===shop.id);
  const benefit = card?.benefit ?? shop.stampBenefit;
  return h('section', {className:'shop-coupon-stamps'},
    h('h3', null, '재방문 도장'),
    userId && card && h(StampCard, {key:shop.id, shop, card, threshold,
      ownShop:session.shop?.id===shop.id, showProgress:true}),
    !userId && benefit && h('p', {className:'shop-stamp-benefit'}, shop.name+' · '+benefit),
    benefit === '' && h('p', {className:'shop-stamp-program'}, '아직 '+shop.name+'에서 등록한 도장 혜택이 없어요.'),
    h('dl', {className:'shop-coupon-terms'},
      h('div', null, h('dt', null, '적립 방법'), h('dd', null, '참여 매장에서 결제 시 QR을 보여 주면 수량만큼 도장 적립')),
      h('div', null, h('dt', null, '사용 방법'), h('dd', null, '도장 '+threshold+'개가 모이면 보상 쿠폰 1회로 사용'))),
    !userId && h(Button, {onClick:onSignIn, disabled:busy, variant:'secondary'}, '로그인하고 내 도장 확인'),
    userId && !wallet && !error && h('p', {role:'status'}, '내 도장을 불러오는 중이에요.'),
    error && h('div', null, h('p', {role:'alert'}, error),
      h(Button, {onClick:retry, variant:'secondary'}, '다시 불러오기')));
}

function StampWallet({userId, ownShopId, onSignIn, busy, shops, initialShopId}) {
  const {wallet, error, retry} = useStampWallet(userId);
  const cards = wallet?.cards.map(card=>({card,shop:shops.find(shop=>shop.id===card.shopId)}))
    .filter(entry=>entry.shop) || [];
  if (initialShopId) {
    cards.sort((a,b)=>Number(String(b.card.shopId)===String(initialShopId))-Number(String(a.card.shopId)===String(initialShopId)));
  }

  return h('div', {className:'stamp-wallet'},
    h('p', {className:'stamp-wallet-intro'}, '참여 가게에서 결제할 때 도장 카드 QR이나 코드를 보여 주세요. 구매 수량만큼(1회 1~10개) 도장을 모으고, 같은 가게의 도장 10개를 모으면 보상 쿠폰 1회로 사용할 수 있어요. 혜택은 가게마다 달라요.'),
    !userId && h(Button, {onClick:onSignIn,disabled:busy}, '로그인하고 내 쿠폰 보기'),
    userId && !wallet && !error && h('p', {role:'status'}, '도장을 불러오는 중이에요.'),
    error && h('div', null, h('p', {role:'alert'}, error),
      h(Button, {variant:'secondary',onClick:retry}, '다시 불러오기')),
    wallet && !cards.length && h('p', null, '아직 표시할 가게가 없어요.'),
    cards.length>0 && h('div', {className:'stamp-card-grid'}, cards.map(({card,shop})=>
      h(StampCard, {key:card.shopId,shop,card,threshold:wallet.threshold,ownShop:card.shopId===ownShopId}))));
}

export { ShopStampSummary, StampWallet };
