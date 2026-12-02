import { h, useEffect, useState, Button, inputField } from "../shared/ui.js";
import { dayKST } from "../shared/dates.js";
import { api } from "../shared/api.js";
import { DemoCouponOffers } from './coupon-loop.js';

function PartnerCoupons({gems, shops, shop, session, selectShop, busy, onWrite, openWallet}) {
  const offers = gems.partners
    .filter(pair => pair.sender === shop.id || pair.receiver === shop.id)
    .map(pair => ({
      id: pair.id,
      store: shops.find(s => s.id === (pair.sender === shop.id ? pair.receiver : pair.sender))
    }))
    .filter(offer => offer.store);

  function issue(offer) {
    onWrite(async () => {
      await api('/coupons/issue', {proposalId: offer.id, shopId: offer.store.id});
      openWallet();
    });
  }

  return h('section', {className:'gem-note partner-coupons', id:'neighbor-coupons', tabIndex:-1},
    h('h2', null, '옆가게 쿠폰'),
    h(DemoCouponOffers,{gems,shop,onWrite,busy,openWallet}),
    !offers.length && h('p', {className:'muted'}, '실제 매장 제휴 쿠폰은 아직 없어요.'),
    offers.map(offer => {
      const partner = offer.store;
      const isPartner = session.shop?.id === shop.id || session.shop?.id === partner.id;
      return h('article', {key:offer.id, className:'coupon-offer'},
        h(Button, {variant:'text', onClick:() => selectShop(partner)}, partner.name),
        h('p', null, partner.benefit),
        partner.claimed && !isPartner && h(Button, {disabled:busy, onClick:() => issue(offer)},
          partner.name+'에서 쓸 쿠폰 받기'));
    }));
}

function CouponWallet({session, onSignIn, busy, onBrowse, onVisit, shopIds, hideHeading=false}) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const userId = session.user?.id;
  useEffect(() => {
    if (!userId) return;
    let active = true, loading = false;
    async function refresh() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const result = await api('/coupons');
        if (active) {setItems(result); setError('');}
      } catch (e) {
        if (active) setError(e.message);
      } finally { loading = false; }
    }
    refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId]);

  return h('section', {className:'activity-section'},
    !hideHeading && h('h2', null, '내 쿠폰'),
    !session.user && h(Button, {onClick:onSignIn, disabled:busy}, '로그인하고 쿠폰 보기'),
    error && h('p', {role:'alert'}, error),
    session.user && !items && !error && h('p', {role:'status'}, '쿠폰을 불러오는 중이에요.'),
    items?.length === 0 && h('div', {className:'gem-note'},
      h('p', null, '받은 쿠폰이 없어요. 제휴 중인 가게 상세에서 쿠폰을 받을 수 있어요.'),
      onBrowse && h(Button, {variant:'text',onClick:onBrowse}, '지도에서 가게 보기')),
    items?.map(c => h('article', {className:'gem-note wallet-ticket'+(c.used_at?' spent':''), key:c.code},
      h('h3', null, c.store), h('p', null, c.benefit),
      h('div', {className:'ticket-stub'}, c.used_at
        ? h('strong', null, '사용 완료 · '+dayKST(c.used_at))
        : h(React.Fragment, null, h('span', null, '매장에 보여줄 코드'), h('strong', null, c.code))),
      onVisit && shopIds?.has(c.target_shop) && h(Button, {
        variant:'text', onClick:()=>onVisit(c.target_shop)
      }, '사용 매장 가는 길과 입구'))));
}

function StoreRedemption({shop, run, busy}) {
  const [message, setMessage] = useState('');
  function redeem(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = new FormData(form).get('code');
    setMessage('');
    run(async () => {
      const used = await api('/coupons/redeem', {code});
      form.reset();
      setMessage(used.shop+'에서 사용 처리했어요.');
    });
  }
  return h('section', {className:'activity-section'},
    h('h2', null, '매장 사용 확인'),
    h('form', {className:'gem-form', onSubmit:redeem},
      h('p', null, shop.name), inputField('손님이 제시한 쿠폰 코드','code',20),
      h(Button, {type:'submit', disabled:busy}, '이 매장에서 사용 처리')),
    message && h('p', {className:'alert', role:'status'}, message));
}

export { PartnerCoupons, CouponWallet, StoreRedemption };
