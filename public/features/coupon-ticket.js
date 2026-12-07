import { h, useState } from '../shared/ui.js';
import { couponCode, couponTime, couponUrl, formatShortCode, makeCouponImage, practiceUrl, practiceCode } from '../shared/coupon-qr.js';

const COUPON_MIN_ISSUER_PURCHASE = 5000;
const COUPON_COMMON_TERMS = [
  '발행 기준: 발행 가게 5,000원 이상 결제 시 영수증 1건당 1장 발행',
  '사용 기준: 사용처 권장 최소 결제액(할인액의 2.5~3배 이상 또는 매장 별도 기준) 충족 시 적용',
  '중복 제한: 결제(테이블) 1건당 1매 사용 · 타 할인 및 단골 도장 적립과 중복 불가',
  '유효기간: 발급 즉시 사용 가능 · 발급일로부터 30일 이내 1회 사용',
  '이용 안내: 결제 전 매장 직원 PIN(4자리) 확인 또는 6자리 코드·QR 제시 · 현금 환불 및 잔액 반환 불가'
];

function CouponCommonTerms({compact = false}) {
  return h('div', {className:'coupon-terms' + (compact ? ' is-compact' : '')},
    h('p', {className:'coupon-terms-title'}, '옆가게 쿠폰 공통 기본 조건'),
    h('ul', null, COUPON_COMMON_TERMS.map(item => h('li', {key:item}, item))));
}

function CouponDetails({ticket, showTerms = true}) {
  const fields = [
    ['발행 가게',ticket.issuer || '기록 없음'],['사용처',ticket.store || '기록 없음']
  ];
  if (ticket.short_code) fields.push(['간편 코드', formatShortCode(ticket.short_code)]);
  fields.push(['발급 일시',couponTime(ticket.issued_at)],['사용 기한',couponTime(ticket.expires_at) || '기한 없음']);
  if (ticket.issuer_purchase!=null) fields.push(['발행점 구매액',won(ticket.issuer_purchase)]);
  if (ticket.purchase_ref) fields.push(['영수증 번호',ticket.purchase_ref]);
  if (ticket.face_amount!=null) fields.push(['쿠폰 할인액',won(ticket.face_amount)]);
  if (ticket.purchase_amount!=null) fields.push(['구매 금액',won(ticket.purchase_amount)],['적용 할인',won(ticket.discount_amount)],['결제 금액',won(ticket.payable_amount)]);
  return h(React.Fragment, null,
    h('dl',{className:'coupon-facts'},fields.map(([label,value])=>
      h('div',{key:label},h('dt',null,label),h('dd',null,value)))),
    showTerms && h(CouponCommonTerms, {compact: true}));
}

function CouponImage({ticket}) {
  const [shareNote,setShareNote]=useState('');
  const [manualCopy,setManualCopy]=useState(false);
  const demo=practiceCode.test(ticket.code);
  const partner=couponCode.test(ticket.code);
  const link=demo ? practiceUrl(ticket.code) : partner ? couponUrl(ticket.code) : '';
  const formattedShort = ticket.short_code ? formatShortCode(ticket.short_code) : '';
  const image = React.useMemo(()=>makeCouponImage(ticket),
    [ticket.code,ticket.issuer,ticket.store,ticket.benefit,ticket.issued_at,ticket.expires_at]);
  async function copyShortCode() {
    if (!ticket.short_code) return;
    try {
      await navigator.clipboard.writeText(ticket.short_code);
      setShareNote('6자리 코드 ' + formattedShort + '을 복사했어요.');
    } catch {
      setShareNote('6자리 코드: ' + formattedShort + ' (직접 입력해 주세요)');
    }
  }
  async function share() {
    const shareText = [ticket.store + ' · ' + ticket.benefit, formattedShort ? '간편 코드 ' + formattedShort : ''].filter(Boolean).join(' / ');
    const data={title:'숨은 보석 · 받은 쿠폰',text:shareText,url:link};
    if (navigator.share) {
      try { await navigator.share(data); return; }
      catch (err) { if (err.name==='AbortError') return; }
    }
    try { await navigator.clipboard.writeText(link); setShareNote('쿠폰 링크를 복사했어요. 카카오톡·문자에 바로 붙여 넣으세요.'); }
    catch { setManualCopy(true); setShareNote('아래 링크를 복사해 카카오톡이나 문자로 보내세요.'); }
  }
  return h('div',{className:'coupon-qr-image'},
    formattedShort && h('div',{className:'coupon-short-code-box'},
      h('span',{className:'coupon-short-label'},'6자리 간편 코드'),
      h('strong',{className:'coupon-short-digits'},formattedShort),
      h('div',{className:'coupon-share-actions'},
        h('button',{type:'button',className:'coupon-share-primary',onClick:copyShortCode},'6자리 코드 복사'),
        link && h('button',{type:'button',className:'coupon-share-primary',onClick:share},navigator.share?'쿠폰 공유하기':'쿠폰 링크 복사'))),
    h('img',{src:image,alt:ticket.store+'에서 사용할 옆가게 쿠폰 QR',width:256,height:256}),
    h('span',null,'전체 쿠폰 코드'), h('strong',null,ticket.code),
    h('div',{className:'coupon-share-actions'},
      h('a',{href:image,download:ticket.store+'_옆가게쿠폰_'+ticket.code+'.png'},'QR 이미지 저장'),
      !formattedShort && link && h('button',{type:'button',onClick:share},navigator.share?'쿠폰 공유하기':'쿠폰 링크 복사')),
    link && h('small',null,formattedShort
      ? '6자리 코드를 입력하거나 공유 링크·QR을 열면 바로 쿠폰을 받을 수 있어요.'
      : '기본 카메라로 QR을 찍거나 공유 링크를 열면 바로 쿠폰을 받을 수 있어요.'),
    shareNote && h('small',{role:'status'},shareNote),
    manualCopy && h('input',{value:link,readOnly:true,'aria-label':'공유할 쿠폰 링크',onFocus:e=>e.target.select()}));
}

const amountLimit=100000000;
const won=value=>Number(value).toLocaleString('ko-KR')+'원';

function MoneyField({label,name,value,onChange,required,minimum=1,maximum=amountLimit,placeholder}) {
  return h('label',null,h('span',null,label+' (원)'),h('input',{
    type:'number',name,min:minimum,max:maximum,step:1,inputMode:'numeric',value,onChange:e=>onChange(e.target.value),required,placeholder
  }));
}

function paymentValues(form,limit=amountLimit,required=false) {
  const data=new FormData(form);
  const purchase=data.get('purchaseAmount'), discount=data.get('discountAmount');
  if (!required && !purchase && !discount) return {};
  const p=Number(purchase), d=Number(discount);
  if (![p,d].every(n=>Number.isSafeInteger(n) && n>=1 && n<=amountLimit))
    throw new Error('구매 금액과 할인 금액을 모두 1원 이상 1억 원 이하로 입력해 주세요.');
  if (d>p) throw new Error('할인 금액은 구매 금액 이하여야 해요.');
  if (d>limit) throw new Error('할인 금액은 쿠폰 금액을 넘을 수 없어요.');
  return {purchaseAmount:p,discountAmount:d};
}

function PaymentFields({limit=amountLimit,required=false}) {
  const [sale,setSale]=useState(''), [discount,setDiscount]=useState('');
  const amount=Number(sale), saving=Number(discount);
  const validAmounts=Number.isSafeInteger(amount) && Number.isSafeInteger(saving) && amount<=amountLimit && saving>=1 && saving<=amount && saving<=limit;
  const belowRecommendedSpend=validAmounts && amount < saving * 2.5;
  return h('fieldset',{className:'coupon-money'},
    h('legend',null,required?'결제 금액 입력':'금액 기록 (선택)'),
    h(MoneyField,{label:'구매 금액',name:'purchaseAmount',value:sale,onChange:setSale,required:required||!!discount,placeholder:'예: 10000'}),
    h(MoneyField,{label:'현장 할인 금액',name:'discountAmount',value:discount,onChange:setDiscount,required:required||!!sale,
      maximum:Math.min(limit,amount>0?amount:amountLimit),placeholder:'예: 1000'}),
    validAmounts && h('p',{className:'coupon-payable','aria-live':'polite'},'결제 예정 금액 ',h('strong',null,won(amount-saving))),
    belowRecommendedSpend && h('p',{className:'coupon-ratio-warning',role:'status'},
      '권장 기준(할인액의 2.5배 이상 결제 · 최소 '+won(Math.ceil(saving * 2.5))+')보다 결제 금액이 적어요. 매장 혜택 조건을 확인해 주세요.'));
}

export { COUPON_MIN_ISSUER_PURCHASE, COUPON_COMMON_TERMS, CouponCommonTerms, CouponDetails, CouponImage, MoneyField, PaymentFields, paymentValues, won };
