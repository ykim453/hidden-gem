import {h,useEffect,useState,Button,Field} from '../shared/ui.js';
import {api} from '../shared/api.js';
import {dayKST} from '../shared/dates.js';

const money=value=>Number(value).toLocaleString('ko-KR');
function LoopOffer({offer,onWrite,busy,openWallet,afterIssue}){
  const [open,setOpen]=useState(false),[sale,setSale]=useState(''),[confirmed,setConfirmed]=useState(false);
  function issue(event){event.preventDefault();onWrite(async()=>{
    await api('/coupons/demo/issue',{sourceId:offer.sourceId,targetId:offer.targetId,sourceSaleAmount:Number(sale),confirmSourcePurchase:confirmed});
    if(afterIssue)await afterIssue();
    setOpen(false);setConfirmed(false);openWallet();
  });}
  return h('article',{className:'loop-offer'},
    h('span',{className:'demo-badge'},'시연용'),
    h('p',{className:'loop-source'},offer.sourceName+'에서 구매한 뒤'),
    h('h3',null,offer.targetName+' 방문 쿠폰'),
    h('strong',{className:'loop-discount'},money(offer.discountAmount)+'원 할인'),
    h('p',null,money(offer.minSpend)+'원 이상 구매 시 · 발급 후 '+offer.validDays+'일 · 1인 1회'),
    h('p',{className:'loop-referral'},offer.targetName+'에서 구매·사용을 확인하면 '+offer.sourceName+' '+money(offer.returnDiscountAmount)+'원 재방문 쿠폰을 받습니다.'),
    h(Button,{variant:'secondary',onClick:()=>setOpen(!open),'aria-expanded':open,disabled:busy},offer.sourceName+' 구매 확인 시연'),
    open&&h('form',{className:'loop-source-purchase',onSubmit:issue},
      h(Field,{label:offer.sourceName+' 할인 전 구매 금액 (원)'},h('input',{type:'number',required:true,min:offer.returnMinSpend,max:100000000,step:1,value:sale,onChange:e=>setSale(e.target.value)})),
      h('p',null,money(offer.returnMinSpend)+'원 이상 구매 조건입니다.'),
      h('label',{className:'loop-confirm'},h('input',{type:'checkbox',required:true,checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),'매장에서 구매를 확인한 상황을 시연합니다.'),
      h(Button,{type:'submit',disabled:busy},offer.targetName+' 방문 쿠폰 발급')));
}
function DemoCouponOffers({gems,shop,...props}){
  const offers=(gems.demoCouponOffers||[]).filter(offer=>offer.sourceId===shop.id);
  if(!offers.length)return null;
  return h('div',{className:'demo-coupon-offers'},
    h('p',{className:'loop-notice'},'구매 확인을 체험하는 시연 캠페인입니다. 실제 매장에서 사용할 수 있는 할인 약정이 아닙니다.'),
    offers.map(offer=>h(LoopOffer,{...props,key:offer.sourceId,offer})));
}
function CouponLoopWallet({session,onSignIn,onWrite,busy,openWallet,focusSourceId}){
  const [data,setData]=useState(null),[error,setError]=useState('');
  const [offerSource,setOfferSource]=useState(focusSourceId||null),[ticketFilter,setTicketFilter]=useState('all');
  const [showRedeem,setShowRedeem]=useState(false),[storeId,setStoreId]=useState('');
  const [code,setCode]=useState(''),[saleAmount,setSaleAmount]=useState(''),[confirmed,setConfirmed]=useState(false),[message,setMessage]=useState('');
  const userId=session.user?.id,formRef=React.useRef(null);
  useEffect(()=>{if(focusSourceId)setOfferSource(focusSourceId);},[focusSourceId]);
  async function refresh(){const fresh=await api('/coupons/demo');setData(fresh);setError('');}
  useEffect(()=>{
    setData(null);setError('');setMessage('');setShowRedeem(false);setStoreId('');setCode('');setSaleAmount('');setConfirmed(false);
    if(!userId)return;
    let active=true,loading=false;
    async function update(){
      if(document.hidden||loading)return;loading=true;
      try{const fresh=await api('/coupons/demo');if(active){setData(fresh);setError('');}}
      catch(e){if(active)setError(e.message);}finally{loading=false;}
    }
    update();const timer=setInterval(update,5000);
    window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};
  },[userId]);
  function prepare(ticket){
    setShowRedeem(true);setStoreId(String(ticket.target_shop));setCode(ticket.code);setSaleAmount(String(ticket.min_spend));setConfirmed(false);setMessage('');
    requestAnimationFrame(()=>formRef.current?.scrollIntoView({block:'start',behavior:'smooth'}));
  }
  function redeem(event){
    event.preventDefault();setMessage('');onWrite(async()=>{
      const used=await api('/coupons/demo/redeem',{shopId:Number(storeId),code,saleAmount:Number(saleAmount),confirmDemo:confirmed});
      await refresh();setConfirmed(false);setCode('');
      setMessage('시연 사용 완료 · '+used.store+' '+money(used.discountAmount)+'원 할인, 모의 결제액 '+money(used.payable)+'원. '+
        (used.returnCoupon?used.returnCoupon.store+' '+money(used.returnCoupon.discount_amount)+'원 재방문 쿠폰을 원래 손님의 쿠폰함에 지급했습니다.':'재방문을 완료했습니다. 추가 쿠폰은 발급되지 않습니다.'));
    });
  }
  const activeOffer=data&&(data.offers.find(o=>o.sourceId===offerSource)||data.offers[0]);
  const outbound=data?.items.find(t=>t.kind==='outbound'&&t.source_shop===activeOffer?.sourceId&&t.target_shop===activeOffer?.targetId);
  const returned=data?.items.find(t=>t.kind==='return'&&t.target_shop===activeOffer?.sourceId&&t.source_shop===activeOffer?.targetId);
  const stage=returned?.used_at?3:returned?2:outbound?1:0;
  const ended=!!((outbound?.expired&&!outbound.used_at)||(returned?.expired&&!returned.used_at));
  const displayedTickets=(data?.items||[]).filter(t=>ticketFilter==='all'||(ticketFilter==='ready'&&!t.used_at&&!t.expired)||(ticketFilter==='return'&&t.kind==='return')||(ticketFilter==='finished'&&(t.used_at||t.expired)));
  const previewTicket=data?.items.find(t=>t.code===code.trim().toUpperCase()&&t.target_shop===Number(storeId));
  const previewSale=Number(saleAmount);
  return h('section',{className:'coupon-loop-wallet'},
    h('header',{className:'loop-heading'},h('span',{className:'demo-badge'},'시연 캠페인'),h('h3',null,'옆가게에서 다시 단골가게로'),
      h('p',null,'첫 가게 구매 확인, 옆가게 구매·쿠폰 사용, 원래 가게 재방문으로 이어집니다.')),
    h('p',{className:'loop-notice'},'실제 할인 약정과 구매 인증은 제공하지 않는 시연입니다. 실제 운영은 가까운 가게 간 제휴와 점주 확인이 필요합니다. 각 가게는 자기 쿠폰의 할인만 부담하며 가게 간 현금 정산이나 포인트 적립은 하지 않습니다.'),
    h('ol',{className:'loop-journey','aria-label':'재방문 쿠폰 이용 순서'},
      h('li',null,'첫 가게에서 구매 확인 후 옆가게 방문 쿠폰 받기'),h('li',null,'옆가게에서 구매하고 쿠폰 사용 확인 받기'),h('li',null,'원래 가게의 재방문 쿠폰으로 다시 방문하기')),
    !userId&&h(Button,{onClick:onSignIn,disabled:busy},'로그인하고 시연 쿠폰 보기'),error&&h('p',{role:'alert'},error),
    userId&&!data&&!error&&h('p',{role:'status'},'시연 쿠폰을 불러오는 중이에요.'),
    data&&h(React.Fragment,null,
      h('div',{className:'loop-campaign-tabs',role:'group','aria-label':'쿠폰 시작 가게 선택'},data.offers.map(o=>h('button',{key:o.sourceId,type:'button','aria-pressed':activeOffer?.sourceId===o.sourceId,onClick:()=>setOfferSource(o.sourceId)},o.sourceName+'에서 시작'))),
      activeOffer&&h('section',{className:'loop-progress','aria-label':activeOffer.sourceName+' 재방문 진행 상황'},
        h('h4',null,activeOffer.sourceName+'에서 시작한 방문'),
        h('ol',null,[activeOffer.sourceName+' 구매 확인',activeOffer.targetName+' 방문 쿠폰',activeOffer.sourceName+' 재방문 쿠폰','재방문 완료'].map((text,index)=>h('li',{key:text,className:index<=stage?'is-reached':'','aria-current':index===stage?'step':undefined},h('strong',null,text),h('small',null,index<stage?'완료':index===stage?(ended?'만료':stage===0?'구매 확인 대기':stage===3?'사용 완료':'진행 중'):'대기')))),
        h('p',null,outbound?.expired&&!outbound.used_at?'방문 쿠폰이 만료되어 이 연결이 종료됐습니다.':returned?.expired&&!returned.used_at?'재방문 쿠폰의 유효기간이 지났습니다.':stage===0?'시작 가게의 구매 금액을 확인한 뒤 방문 쿠폰을 받으세요.':stage===1?'옆가게에서 구매하고 쿠폰을 사용하면 재방문 쿠폰이 지급됩니다.':stage===2?'처음 가게에서 재방문 쿠폰을 사용해 보세요.':'두 가게 방문을 완료했습니다. 추가 쿠폰은 발급되지 않습니다.')),
      activeOffer&&h('div',{className:'loop-offer-grid single-offer'},h(LoopOffer,{key:activeOffer.sourceId,offer:activeOffer,onWrite,busy,openWallet,afterIssue:refresh})),
      h('h3',null,'내 방문·재방문 쿠폰'),
      h('div',{className:'loop-campaign-tabs',role:'group','aria-label':'쿠폰 상태 선택'},[['all','전체'],['ready','사용 가능'],['return','재방문'],['finished','사용 완료·만료']].map(([key,text])=>h('button',{key,type:'button','aria-pressed':ticketFilter===key,onClick:()=>setTicketFilter(key)},text))),
      !data.items.length&&h('p',{className:'activity-empty'},'구매 확인 시연 후 방문 쿠폰이 표시됩니다. 옆가게에서 사용하면 재방문 쿠폰이 여기에 추가돼요.'),
      data.items.length>0&&!displayedTickets.length&&h('p',{className:'activity-empty'},'이 상태에 해당하는 쿠폰이 없어요.'),
      h('div',{className:'loop-ticket-list'},displayedTickets.map(ticket=>h('article',{key:ticket.code,className:'loop-ticket'+(ticket.kind==='return'?' is-return':'')+(ticket.used_at?' is-used':ticket.expired?' is-expired':'')},
        h('span',{className:'demo-badge'},ticket.kind==='return'?'재방문 · 시연용':'옆가게 방문 · 시연용'),
        h('h4',null,ticket.store+' '+money(ticket.discount_amount)+'원 할인'),
        h('p',null,(ticket.kind==='return'?'돌아갈 가게 · '+ticket.store:'소개한 가게 · '+ticket.source)+' / '+money(ticket.min_spend)+'원 이상 구매 조건'),
        h('p',null,'유효기간 · '+dayKST(ticket.expires_at)+'까지 (한국시간 '+new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(ticket.expires_at.replace(' ','T')+'Z'))+')'),
        h('strong',{className:'loop-code'},ticket.code),
        ticket.used_at?h('p',{className:'loop-used'},'사용 완료 · '+dayKST(ticket.used_at)):ticket.expired?h('p',{className:'loop-used'},'유효기간 만료'):
          h(Button,{variant:'secondary',disabled:busy,onClick:()=>prepare(ticket)},'이 쿠폰으로 매장 사용 시연')))),
      h('details',{className:'loop-redemption-help',open:showRedeem,onToggle:e=>setShowRedeem(e.currentTarget.open)},
        h('summary',null,'시연 매장 구매·사용 확인'),
        h('form',{ref:formRef,className:'loop-redemption',onSubmit:redeem},
          h('p',null,'시연 담당자가 구매 금액과 매장을 확인합니다. 재방문 쿠폰은 담당자가 아닌 처음 쿠폰을 받은 손님에게 지급됩니다. 실제 제휴 쿠폰은 승인된 점주만 사용 확인할 수 있습니다.'),
          h(Field,{label:'시연 사용 매장'},h('select',{required:true,value:storeId,onChange:e=>setStoreId(e.target.value)},h('option',{value:''},'사용 매장을 선택해 주세요'),data.offers.map(offer=>h('option',{key:offer.sourceId,value:offer.sourceId},offer.sourceName)))),
          h(Field,{label:'시연 쿠폰 코드'},h('input',{required:true,value:code,maxLength:14,onChange:e=>setCode(e.target.value),placeholder:'D- 또는 R-로 시작하는 코드'})),
          h(Field,{label:'할인 전 구매 금액 (원)'},h('input',{required:true,type:'number',min:0,max:100000000,step:1,value:saleAmount,onChange:e=>setSaleAmount(e.target.value)})),
          previewTicket&&h('p',{className:'loop-payment-preview',role:'status'},previewSale<previewTicket.min_spend
            ?money(previewTicket.min_spend)+'원 이상 구매 시 사용할 수 있어요.'
            :'시연 결제 미리보기 · '+money(previewSale)+'원에서 '+money(previewTicket.discount_amount)+'원 할인, 예상 '+money(previewSale-previewTicket.discount_amount)+'원'),
          h('label',{className:'loop-confirm'},h('input',{required:true,type:'checkbox',checked:confirmed,onChange:e=>setConfirmed(e.target.checked)}),'매장에서 실제 구매와 쿠폰을 확인한 상황을 시연합니다.'),
          h(Button,{type:'submit',disabled:busy},'시연 구매·쿠폰 사용 확인'))),
      message&&h('p',{className:'loop-result',role:'status'},message),
      h('section',{className:'loop-credit-summary'},h('h3',null,'가게별 재방문 연결'),h('p',null,'구매 확인 후 지급한 재방문 쿠폰과 실제 시연 사용 건수입니다. 발급 건수를 방문 실적으로 세지 않습니다.'),
        h('div',{className:'loop-table-scroll'},h('table',null,h('thead',null,h('tr',null,h('th',{scope:'col'},'돌아갈 가게'),h('th',{scope:'col'},'재방문 쿠폰 지급'),h('th',{scope:'col'},'재방문 사용 완료'))),
          h('tbody',null,data.stats.map(stat=>h('tr',{key:stat.shopId},h('th',{scope:'row'},stat.shop),h('td',null,stat.issued+'장'),h('td',null,stat.revisits+'건')))))))));
}
export {DemoCouponOffers,CouponLoopWallet};
