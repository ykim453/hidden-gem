import { h, useEffect, useState, Button } from "../shared/ui.js";
import { dayKST } from "../shared/dates.js";
import { api } from "../shared/api.js";
import { ShopStampSummary, StampWallet } from "./stamp-wallet.js";
import { CouponCommonTerms, CouponDetails, CouponImage, PaymentFields, paymentValues, won } from "./coupon-ticket.js";
import { CouponScanner } from "./coupon-scanner.js";

function partnerOffers(gems, shops, shop) {
  return gems.partners
    .filter(pair => pair.sender === shop.id || pair.receiver === shop.id)
    .map(pair => ({
      id: pair.id,
      store: shops.find(s => s.id === (pair.sender === shop.id ? pair.receiver : pair.sender))
    }))
    .filter(offer => offer.store?.claimed && offer.store.benefit?.trim());
}

function PartnerCoupons({gems, shops, shop, session, selectShop, busy, openPartners, showEmpty = false}) {
  const offers = partnerOffers(gems, shops, shop);
  if (!offers.length && !showEmpty) return null;
  const isOwner = session.shop?.id === shop.id;

  return h('section', {className:'gem-note partner-coupons', id:'neighbor-coupons', tabIndex:-1},
    h('h2', null, '옆가게 쿠폰'),
    !offers.length && h('p', null, '현재 '+shop.name+'에서 받을 수 있는 옆가게 쿠폰은 없어요.'),
    offers.length > 0 && h('p', {className:'coupon-wallet-hint'},
      isOwner
        ? '우리 매장에서 5,000원 이상 결제(영수증 1건)가 발생할 때마다 손님이 원하는 제휴 가게 1곳의 QR 쿠폰을 발행할 수 있어요.'
        : shop.name+'에서 5,000원 이상 결제한 뒤 사장님께 원하는 제휴 가게 1곳의 옆가게 쿠폰(QR)을 요청하세요. 영수증 1건당 1장 발행됩니다.'),
    offers.map(offer => {
      const partner = offer.store;
      return h('article', {key:offer.id, className:'coupon-offer'},
        h(Button, {variant:'text', onClick:() => selectShop(partner)}, partner.name),
        h('p', null, partner.benefit));
    }),
    offers.length > 0 && h(CouponCommonTerms, {compact: true}),
    isOwner && offers.length > 0 && openPartners && h(Button, {disabled:busy, onClick:openPartners}, '내 제휴에서 매출 쿠폰 발행하기'));
}

function ShopCouponPanel(props) {
  const {shop, shops, session, openWallet} = props;
  const userId = session.user?.id;
  return h('div', {className:'shop-coupon-panel'},
    h(ShopStampSummary, {key:userId || 'guest', shop, session, onSignIn:props.onSignIn, busy:props.busy}),
    userId && h(IssuedCoupons, {key:userId, userId, shops, redeemAt:shop.id}),
    h('div', {className:'shop-coupon-partners'}, h(PartnerCoupons, {...props, showEmpty:true})),
    h('button', {className:'shop-coupon-wallet', type:'button', onClick:()=>openWallet(shop.id)}, '내 활동에서 쿠폰함 열기'));
}

function ClaimCouponForm({onClaimed, disabled}) {
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function claim(input) {
    if (pending || disabled) return;
    const clean = input.trim().toUpperCase();
    setError(''); setNotice('');
    if (!/^G-[A-F0-9]{12}$/.test(clean)) {
      setError('발행 가게에서 받은 G-로 시작하는 12자리 쿠폰 코드를 확인해 주세요.');
      return;
    }
    setPending(true);
    try {
      const ticket = await api('/coupons/claim', {code: clean});
      setCode('');
      setNotice(ticket.store + '에서 쓸 쿠폰을 내 쿠폰함에 등록했어요.');
      onClaimed(ticket);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return h('div', {className:'coupon-claim-box'},
    h('p', {className:'coupon-wallet-hint'}, '발행 가게의 QR을 기본 카메라로 찍거나 아래 QR 스캐너·코드 입력으로 내 쿠폰함에 바로 보관할 수 있어요.'),
    h(CouponScanner, {onCode: scanned => claim(scanned), disabled: disabled || pending}),
    h('form', {className:'coupon-manual coupon-claim-form', onSubmit:e=>{e.preventDefault();claim(code);}},
      h('label', null, '받은 쿠폰 코드 직접 등록',
        h('input', {value:code, onChange:e=>setCode(e.target.value), disabled:disabled||pending,
          placeholder:'G-XXXXXXXXXXXX', required:true, maxLength:20, autoCapitalize:'characters', spellCheck:false})),
      h(Button, {type:'submit', variant:'secondary', disabled:disabled||pending}, pending?'등록 중…':'내 쿠폰함에 등록')),
    error && h('p', {role:'alert', className:'coupon-feedback'}, error),
    notice && h('p', {role:'status', className:'coupon-feedback'}, notice));
}

function CouponWallet({session, onSignIn, busy, onVisit, shops, initialShopId}) {
  const userId = session.user?.id;
  const [refreshKey, setRefreshKey] = useState(0);
  return h('div', {className:'my-coupons'},
    h('section', {className:'coupon-wallet-group'},
      userId ? h(React.Fragment, null,
          h(IssuedCoupons, {key:'tickets-'+userId, userId, shops, onVisit, refreshKey}),
          h(ClaimCouponForm, {disabled:busy, onClaimed:()=>setRefreshKey(v=>v+1)}))
        : h(React.Fragment, null,
            h('h3', null, '받은 옆가게 쿠폰'),
            h('p', {className:'coupon-wallet-hint'}, '발행 가게에서 받은 옆가게 QR은 기본 카메라로 찍거나 로그인 후 내 쿠폰함에 바로 저장할 수 있어요.'),
            h(Button, {variant:'secondary', disabled:busy, onClick:onSignIn}, '로그인하고 받은 쿠폰 보관하기'))),
    h('section', {className:'coupon-wallet-group'},
      h('h3', null, '단골 재방문 도장'),
      h(StampWallet, {key:userId || 'guest', userId, ownShopId:session.shop?.id, shops, initialShopId, onSignIn, busy})));
}

function IssuedTicket({ticket, onVisit}) {
  const [open,setOpen] = useState(false);
  const available = ticket.status==='available';
  const status = available ? '사용 가능' : ticket.used_at ? '사용 완료 · '+dayKST(ticket.used_at) : '기간 만료';
  return h('article',{className:'gem-note wallet-ticket issued-ticket'+(available?'':' spent')},
    h('header',null,h('h4',null,ticket.store), h('span',{className:'coupon-state'},status)),
    h('p',{className:'coupon-benefit'},ticket.benefit),
    h(CouponDetails,{ticket}),
    available && h('button',{type:'button',className:'coupon-qr-toggle','aria-expanded':open,onClick:()=>setOpen(!open)},open?'QR 접기':'QR 보기'),
    available && open && h(CouponImage,{ticket}),
    onVisit && h(Button,{variant:'text',onClick:()=>onVisit(ticket.target_shop)},'사용 매장 가는 길'));
}

function IssuedCoupons({userId, shops, onVisit, redeemAt, refreshKey = 0}) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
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
  }, [userId, refreshKey]);

  if (!items && error) return h('p', {role:'alert'}, '옆가게 쿠폰을 불러오지 못했어요. '+error);
  if (!items) return h('p', {role:'status'}, '받은 옆가게 쿠폰을 확인하는 중이에요.');
  const coupons = redeemAt === undefined ? items : items.filter(c=>c.target_shop===redeemAt && c.status==='available');
  if (!coupons.length && redeemAt!==undefined) return null;
  const shopIds = new Set(shops.map(shop=>shop.id));
  return h('section', {className:'issued-coupons'},
    h('h3', null, redeemAt === undefined ? '받은 옆가게 쿠폰' : '이 가게에서 쓸 수 있는 쿠폰'),
    error && h('p',{role:'alert'},'최근 사용 상태를 확인하지 못했어요. '+error),
    !coupons.length && h('p',{className:'coupon-wallet-hint'},'아직 등록한 옆가게 쿠폰이 없어요. 발행 가게의 QR을 찍거나 아래에 코드를 등록하면 여기에서 바로 열 수 있어요.'),
    coupons.map(ticket=>h(IssuedTicket,{key:ticket.code,ticket,onVisit:shopIds.has(ticket.target_shop)?onVisit:undefined})));
}

function StoreRedemption({shop, busy, initialCode = '', onInitialConsumed}) {
  const [code,setCode]=useState('');
  const [ticket,setTicket]=useState(null);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [pending,setPending]=useState(false);
  const lock=React.useRef(false);
  const disabled=busy || pending;

  async function lookup(input) {
    if (lock.current || busy) return;
    const clean=input.trim().toUpperCase();
    setTicket(null); setMessage(''); setError(''); setCode(clean);
    if (!/^[GAB]-[A-F0-9]{12}$/.test(clean)) {setError('쿠폰에 적힌 코드를 확인해 주세요.');return;}
    if (/^[AB]-/.test(clean)) {setTicket({code:clean,legacy:true,status:'available'});return;}
    lock.current=true; setPending(true);
    try { setTicket(await api('/coupons/lookup',{code:clean})); }
    catch (err) { setError(err.message); }
    finally { lock.current=false; setPending(false); }
  }

  useEffect(() => {
    if (!initialCode) return;
    lookup(initialCode);
    onInitialConsumed?.();
  }, [initialCode]);

  async function redeem(event) {
    event.preventDefault();
    if (lock.current || busy || ticket?.status!=='available') return;
    lock.current=true; setPending(true); setError('');
    try {
      const details=ticket.legacy?{}:paymentValues(event.currentTarget);
      const used=await api('/coupons/redeem',{code:ticket.code,...details});
      const amount=used.payable_amount==null?'':' 할인 '+won(used.discount_amount)+', 결제 '+won(used.payable_amount)+'.';
      setMessage(shop.name+'에서 쿠폰 사용을 완료했어요.'+amount); setTicket(null); setCode('');
    } catch (err) {setError(err.message);}
    finally {lock.current=false;setPending(false);}
  }
  return h('section', {className:'activity-section shop-redemption'},
    h('h2',null,'매장 사용 확인'), h('p',null,shop.name+'에서 사용할 쿠폰을 확인해 주세요.'),
    !ticket && h(React.Fragment,null,
      h(CouponScanner,{onCode:lookup,disabled}),
      h('form',{className:'coupon-manual',onSubmit:e=>{e.preventDefault();lookup(code);}},
        h('label',null,'쿠폰 코드 직접 입력',h('input',{value:code,onChange:e=>setCode(e.target.value),disabled,
          placeholder:'G-XXXXXXXXXXXX',required:true,maxLength:20,autoCapitalize:'characters',spellCheck:false})),
        h(Button,{type:'submit',variant:'secondary',disabled},pending?'확인 중…':'쿠폰 조회'))),
    ticket && h('form',{className:'coupon-review',onSubmit:redeem},
      h('h3',null,ticket.legacy?'이전 제휴 쿠폰':ticket.benefit),
      ticket.legacy ? h('p',null,shop.name+'에서 이 코드를 사용할지 확인해 주세요.') : h(CouponDetails,{ticket}),
      h('p',null,'쿠폰 코드 '+ticket.code),
      ticket.status==='available' && !ticket.legacy && h(PaymentFields),
      ticket.status==='available' ? h(Button,{disabled,type:'submit'},pending?'처리 중…':'이 매장에서 사용 확정')
        : h('p',{role:'status'},ticket.status==='used'?'이미 사용한 쿠폰이에요.':'사용 기한이 지난 쿠폰이에요.'),
      h(Button,{variant:'secondary',disabled,onClick:()=>{setTicket(null);setCode('');}},'다른 쿠폰 확인')),
    error && h('p',{role:'alert',className:'coupon-feedback'},error),
    message && h('p',{role:'status',className:'coupon-feedback'},message));
}

export { partnerOffers, PartnerCoupons, ShopCouponPanel, CouponWallet, StoreRedemption };
