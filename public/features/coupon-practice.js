import { h, useState, useEffect, Button } from '../shared/ui.js';
import { api, room } from '../shared/api.js';
import { practiceCode, practiceUrl } from '../shared/coupon-qr.js';
import { CouponImage, CouponDetails, MoneyField, PaymentFields, paymentValues, won } from './coupon-ticket.js';
import { CouponScanner } from './coupon-scanner.js';

const pendingKey='hidden-gems:practice-issue:v2:'+room;
const moneyLimit=100000000;
const issuePath='/practice-coupons/issue', lookupPath='/practice-coupons/lookup', redeemPath='/practice-coupons/redeem';

function merchantUrl(role, code, shopId, sharedRoom=room) {
  const url=new URL(practiceUrl(code,sharedRoom));
  url.searchParams.set('role',role);
  if (shopId) {
    const fragment=new URLSearchParams(url.hash.slice(1));
    fragment.set('shop',shopId);
    url.hash=fragment;
  }
  return url.href;
}

function ShopSelector({label,shops,value,onChange,automatic=false}) {
  return h('label',null,h('span',null,label),h('select',{value,onChange:e=>onChange(e.target.value),required:!automatic},
    automatic && h('option',{value:''},'QR에 지정된 사용처 확인'),
    shops.map(shop=>h('option',{key:shop.id,value:String(shop.id)},shop.name))));
}

function readPending() {
  try { return JSON.parse(sessionStorage.getItem(pendingKey)); } catch { return null; }
}

function IssueForm({shops}) {
  const pending=React.useRef(readPending());
  const previous=pending.current?.values || {};
  const first=shops.find(s=>s.id===previous.issuerShopId) || shops[0];
  const others=id=>shops.filter(shop=>String(shop.id)!==id);
  const next=id=>String((others(id).find(shop=>shop.name==='커피퐁당') || others(id)[0]).id);
  const [issuer,setIssuer]=useState(String(first.id));
  const [target,setTarget]=useState(()=>String(others(issuer).find(s=>s.id===previous.targetShopId)?.id || next(issuer)));
  const [purchase,setPurchase]=useState(previous.purchaseAmount==null?'':String(previous.purchaseAmount));
  const [face,setFace]=useState(previous.faceAmount==null?'':String(previous.faceAmount));
  const [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const lock=React.useRef(false);

  async function issue(event) {
    event.preventDefault();
    if (lock.current) return;
    const values={issuerShopId:Number(issuer),targetShopId:Number(target),purchaseAmount:Number(purchase),faceAmount:Number(face)};
    if (issuer===target) {setError('발행 가게와 다른 사용 가게를 골라 주세요.');return;}
    if (![values.purchaseAmount,values.faceAmount].every(n=>Number.isSafeInteger(n) && n>=1 && n<=moneyLimit)) {
      setError('금액을 1원 이상 1억 원 이하의 정수로 입력해 주세요.'); return;
    }
    lock.current=true;setBusy(true);setError('');
    try {
      const fingerprint=JSON.stringify(values);
      if (pending.current?.fingerprint!==fingerprint)
        pending.current={values,fingerprint,requestId:crypto.randomUUID()};
      try { sessionStorage.setItem(pendingKey,JSON.stringify(pending.current)); } catch {}
      const result=await api(issuePath,{...values,requestId:pending.current.requestId});
      try { sessionStorage.removeItem(pendingKey); } catch {}
      location.replace(merchantUrl('issuer',result.code));
    } catch (err) {setError(err.message);lock.current=false;setBusy(false);}
  }

  return h('form',{className:'coupon-practice-form',onSubmit:issue},
    h('h2',null,'쿠폰 발급'),
    h('p',null,'구매 금액과 옆가게에서 받을 할인 금액을 입력하면 손님에게 보낼 QR이 생겨요.'),
    h('fieldset',{className:'practice-inputs',disabled:busy},
      h(ShopSelector,{label:'발행 가게',shops,value:issuer,onChange:id=>{setIssuer(id);if(target===id)setTarget(next(id));}}),
      h(ShopSelector,{label:'사용 가게',shops:others(issuer),value:target,onChange:setTarget}),
      h(MoneyField,{label:'발행 가게 구매 금액',name:'issuerPurchase',value:purchase,onChange:setPurchase,required:true,placeholder:'예: 20000'}),
      h(MoneyField,{label:'쿠폰 금액',name:'faceAmount',value:face,onChange:setFace,required:true,placeholder:'예: 2000'})),
    h(Button,{type:'submit',disabled:busy},busy?'발급 중…':'체험 QR 쿠폰 발급'),
    error && h('p',{role:'alert',className:'coupon-feedback'},error));
}

function ScanForm({shops}) {
  const [shopId,setShopId]=useState(''), [code,setCode]=useState(''), [error,setError]=useState('');
  function lookup(input, sharedRoom=room) {
    const clean=input.trim().toUpperCase();
    if (!practiceCode.test(clean)) {setError('D-로 시작하는 체험 쿠폰 코드를 확인해 주세요.');return;}
    location.assign(merchantUrl('counter',clean,shopId,sharedRoom));
  }
  return h('div',{className:'coupon-practice-form'},
    h('h2',null,'사용 가게에서 쿠폰 조회'),
    h('p',null,'손님의 QR을 촬영하거나 카카오톡에서 저장한 사진을 선택하세요. 할인을 적용하기 전에 가게와 금액을 확인할 수 있어요.'),
    h(ShopSelector,{label:'현재 사용 가게',shops,value:shopId,onChange:setShopId,automatic:true}),
    h(CouponScanner,{onCode:lookup,practice:true}),
    h('form',{className:'coupon-manual',onSubmit:e=>{e.preventDefault();lookup(code);}},
      h('label',null,'체험 쿠폰 코드 직접 입력',h('input',{value:code,onChange:e=>setCode(e.target.value),required:true,
        placeholder:'D-XXXXXXXXXXXX',maxLength:14,autoCapitalize:'characters',spellCheck:false})),
      h(Button,{type:'submit',variant:'secondary'},'체험 쿠폰 조회')),
    error && h('p',{role:'alert',className:'coupon-feedback'},error));
}

function MerchantStart({role}) {
  const [shops,setShops]=useState(null), [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    api('/shops').then(items=>{if(active)setShops(items.filter(shop=>shop.practiceEligible));})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[]);
  return h(React.Fragment,null,
    h('nav',{className:'practice-menu','aria-label':'매장 역할'},
      h('a',{href:merchantUrl('issuer'),'aria-current':role==='issuer'?'page':undefined},'쿠폰 발급'),
      h('a',{href:merchantUrl('counter'),'aria-current':role==='counter'?'page':undefined},'쿠폰 조회·사용')),
    error ? h('p',{role:'alert'},error,' ',h('a',{href:location.href},'다시 불러오기')) :
    !shops ? h('p',{role:'status'},'가게를 불러오는 중이에요.') :
    shops.length<2 ? h('p',null,'시연에 참여하는 가게를 불러올 수 없어요.') :
    role==='counter' ? h(ScanForm,{shops}) : h(IssueForm,{shops}));
}

function TicketView({code,role,shopId}) {
  const [ticket,setTicket]=useState(null), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const [hint,setHint]=useState(''), [online,setOnline]=useState(false);
  const seq=React.useRef(0), lock=React.useRef(false);
  const customer=role==='customer', counter=role==='counter';

  async function refresh() {
    if (lock.current) return;
    const request=++seq.current;
    try {
      const body=counter && shopId ? {code,shopId} : {code};
      const found=await api(lookupPath,body);
      if (request!==seq.current) return;
      setTicket(found);setOnline(true);setError('');
    } catch (err) {
      if (request!==seq.current) return;
      setOnline(false);
      setError(err.status===404 ? '이 쿠폰을 찾을 수 없어요. 이전 버전에서 기기에만 저장한 쿠폰은 발행 가게에서 새 QR을 받아 주세요.' : err.message);
    }
  }
  useEffect(()=>{
    if (!practiceCode.test(code)) {setError('받은 링크의 쿠폰 코드가 올바르지 않아요.');return;}
    refresh();
    const onVisible=()=>{if(!document.hidden)refresh();};
    const timer=setInterval(onVisible,15000);
    window.addEventListener('focus',onVisible);
    window.addEventListener('pageshow',onVisible);
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{seq.current++;clearInterval(timer);window.removeEventListener('focus',onVisible);
      window.removeEventListener('pageshow',onVisible);document.removeEventListener('visibilitychange',onVisible);};
  },[code,shopId,role]);

  async function redeem(event) {
    event.preventDefault();
    if (!counter || !online || ticket?.status!=='available' || lock.current) return;
    let amounts;
    try { amounts=paymentValues(event.currentTarget,ticket.face_amount,true); }
    catch (err) {setHint(err.message);return;}
    lock.current=true;seq.current++;setBusy(true);setHint('');
    try {
      const used=await api(redeemPath,{code,shopId:ticket.target_shop,...amounts});
      setTicket(used);setOnline(true);
    } catch (err) {
      lock.current=false;
      await refresh();
      setHint(err.message);
    } finally {lock.current=false;setBusy(false);}
  }

  const status=ticket?.status==='available'?'사용 가능':ticket?.status==='used'?'사용 완료':'기간 만료';
  return h('section',{className:'coupon-practice-result','aria-label':'쿠폰 상세'},
    error && h('p',{role:'alert',className:'coupon-feedback'},error,' ',
      practiceCode.test(code) && h(Button,{variant:'text',onClick:refresh},'다시 확인')),
    !ticket && !error && h('p',{role:'status'},'쿠폰을 확인하는 중이에요.'),
    ticket && h(React.Fragment,null,
      h('div',{className:'practice-ticket-heading'},
        h('div',null,h('p',null,ticket.issuer+' → '+ticket.store),h('h2',null,ticket.benefit)),
        h('strong',{className:'practice-status','aria-live':'polite'},online?status:'상태 확인 중')),
      h('div',{className:counter?'':'coupon-practice-issued'},
        !counter && h(CouponImage,{ticket}),h(CouponDetails,{ticket})),
      counter && ticket.status==='available' && h('form',{className:'coupon-practice-form',onSubmit:redeem},
        h('h3',null,ticket.store+'에서 사용 확인'),
        h(PaymentFields,{limit:ticket.face_amount,required:true}),
        h(Button,{type:'submit',disabled:busy||!online},busy?'처리 중…':'할인 적용 및 사용 확정')),
      ticket.status==='used' && h('p',{role:'status'},ticket.store+'에서 사용한 쿠폰이에요.'),
      ticket.status==='expired' && h('p',{role:'status'},'사용 기한이 지난 쿠폰이에요.'),
      customer && online && ticket.status==='available' && h('a',{className:'practice-secondary-link',href:merchantUrl('counter',code,ticket.target_shop)},'매장 시연으로 사용 확인'),
      role==='issuer' && h('a',{className:'practice-secondary-link',href:practiceUrl(code)},'손님이 받는 쿠폰 보기')),
    hint && h('p',{role:'alert',className:'coupon-feedback'},hint),
    !customer && h('div',{className:'practice-menu'},
      h('a',{href:merchantUrl('issuer')},'새 쿠폰 발급'),h('a',{href:merchantUrl('counter')},'다른 쿠폰 조회')));
}

function CouponPractice() {
  const [hash,setHash]=useState(location.hash);
  useEffect(()=>{
    const update=()=>setHash(location.hash);
    window.addEventListener('hashchange',update);
    return ()=>window.removeEventListener('hashchange',update);
  },[]);
  const query=new URLSearchParams(location.search), fragment=new URLSearchParams(hash.slice(1));
  const code=fragment.get('coupon');
  const role=query.get('role')==='counter' ? 'counter' : query.get('role')==='issuer' || code===null ? 'issuer' : 'customer';
  const customer=role==='customer';
  const title=customer ? '받은 쿠폰' : '매장 쿠폰 시연';
  useEffect(()=>{document.title='숨은 보석 · '+title;},[title]);
  return h('div',{className:'practice-page'},
    h('header',{className:'practice-brand'},h('a',{href:location.pathname+'#room='+room},'숨은 보석')),
    h('main',{className:'practice-shell'},
      h('h1',null,title),
      h('p',{className:'practice-note'},customer ? '매장 시연에서 발급한 쿠폰이에요. 실제 결제에는 사용할 수 없어요.' :
        '옆가게 쿠폰을 발급하고 다른 기기에서 할인을 적용해 보세요. 실제 매출에는 반영되지 않아요.'),
      h('div',{className:'practice-panel'}, code!==null ? h(TicketView,{key:hash,code,role,shopId:fragment.get('shop')}) : h(MerchantStart,{role}))));
}

export { CouponPractice };
