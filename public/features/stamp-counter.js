import { h, useEffect, useState, Button, Field } from '../shared/ui.js';
import { api } from '../shared/api.js';
import { defaultReceiptRef } from '../shared/coupon-qr.js';
import { CouponScanner } from './coupon-scanner.js';

const stampPresets = [
  ['카페 추천', '음료 1잔당 1개 · 10개 모으면 아메리카노 1잔 무료'],
  ['음식점 추천', '결제 1건당 1개 · 10개 모으면 2,000원 할인 또는 음료 무료'],
  ['수선·생활 추천', '이용 1건당 1개 · 10개 모으면 2,000원 할인']
];
const quickQuantities = [1, 2, 3, 4, 5];

function StampCounter({shop}) {
  const [benefit,setBenefit] = useState(null);
  const [benefitDraft,setBenefitDraft] = useState('');
  const [attempt,setAttempt] = useState(0);
  const [action,setAction] = useState('earn');
  const [quantity,setQuantity] = useState(1);
  const [code,setCode] = useState('');
  const [purchaseRef,setPurchaseRef] = useState(() => defaultReceiptRef());
  const [feedback,setFeedback] = useState(null);
  const [busy,setBusy] = useState(false);
  const pending = React.useRef(false);

  useEffect(() => {
    let active = true;
    setBenefit(null);
    setFeedback(null);
    api('/stamps').then(({cards}) => {
      if (!active) return;
      const card = cards.find(item => item.shopId === shop.id);
      if (!card) throw Error('이 매장의 도장 정보를 찾을 수 없어요.');
      setBenefit(card.benefit || '');
      setBenefitDraft(card.benefit || '');
    }).catch(error => {
      if (active) setFeedback({error:true, text:error.message});
    });
    return () => { active = false; };
  }, [shop.id,attempt]);

  async function saveBenefit(event) {
    event.preventDefault();
    if (pending.current) return;
    const next = benefitDraft.trim();
    if (!next) {
      setFeedback({error:true, text:'손님에게 제공할 할인 내용을 입력해 주세요.'});
      return;
    }
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await api('/stamps/program', {shopId:shop.id, benefit:next});
      setBenefit(next);
      setFeedback({text:'도장 10개로 받을 보상 혜택을 저장했어요.'});
    } catch (error) {
      setFeedback({error:true, text:error.message});
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function submitTransaction(event) {
    event.preventDefault();
    if (pending.current) return;
    const cleanCode = code.replace(/[\s-]/g,'').toUpperCase();
    const ref = purchaseRef.trim();
    const count = Number(quantity);
    if (!/^[0-9A-F]{12}$/.test(cleanCode)) {
      setFeedback({error:true, text:'손님 도장 카드의 QR을 스캔하거나 12자리 코드를 확인해 주세요.'});
      return;
    }
    if (!ref) {
      setFeedback({error:true, text:'결제 건을 구분할 영수증 번호를 입력해 주세요.'});
      return;
    }
    if (action === 'earn' && (!Number.isSafeInteger(count) || count < 1 || count > 10)) {
      setFeedback({error:true, text:'적립 수량은 1~10개 사이로 선택해 주세요.'});
      return;
    }
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const payload = action === 'earn'
        ? {shopId:shop.id, code:cleanCode, purchaseRef:ref, action, quantity:count}
        : {shopId:shop.id, code:cleanCode, purchaseRef:ref, action};
      const result = await api('/stamps/transaction', payload);
      const earned = result.quantity || count;
      const details = result.action === 'earn' ? '도장 ' + earned + '개 적립' : '도장 10개 사용 · ' + result.benefit;
      setFeedback({text:'영수증 ' + ref + ' · ' + details + ' · 남은 도장 ' + result.balance + '개'});
      setCode('');
      setQuantity(1);
      setAction('earn');
      setPurchaseRef(defaultReceiptRef());
    } catch (error) {
      setFeedback({error:true, text:error.message});
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const benefitForm = h('form',{className:'gem-form',onSubmit:saveBenefit},
    h(Field,{label:'도장 10개로 받을 보상 혜택'},
      h('input',{name:'benefit',value:benefitDraft,onChange:e=>setBenefitDraft(e.target.value),maxLength:80,required:true,disabled:busy,
        placeholder:'예: 음료 1잔당 1개 · 10개 모으면 아메리카노 1잔 무료'})),
    h('div',{className:'quick-chip-row',role:'group','aria-label':'업종별 혜택 예시'},
      stampPresets.map(([label,text])=>h('button',{key:label,type:'button',className:'quick-chip',disabled:busy,
        onClick:()=>setBenefitDraft(text)},label))),
    h(Button,{type:'submit',disabled:busy,variant:benefit?'secondary':'primary'},'보상 혜택 저장'));

  return h('section',{className:'activity-section stamp-counter'},
    h('h2',null,shop.name+' 도장 관리'),
    benefit === null && !feedback && h('p',{role:'status'},'매장 도장 정보를 불러오고 있어요.'),
    feedback && h('p',{role:feedback.error?'alert':'status',className:'alert'+(feedback.error?' error':'')},feedback.text),
    benefit === null && feedback?.error && h(Button,{variant:'secondary',onClick:()=>setAttempt(value=>value+1)},'다시 불러오기'),
    benefit === '' && h(React.Fragment,null,
      h('p',null,'도장 적립을 시작하려면 도장 10개로 제공할 보상 혜택을 먼저 등록해 주세요.'), benefitForm),
    benefit && h(React.Fragment,null,
      h('div',{className:'stamp-counter-scanner'},
        h('h3',null,'손님 도장 카드 QR 스캔'),
        h('p',{className:'muted'},'손님 화면의 도장 카드 QR을 찍으면 12자리 코드가 자동으로 입력됩니다.'),
        h(CouponScanner,{mode:'stamp',disabled:busy,onCode:scanned=>{
          setCode(scanned);
          setFeedback({text:'손님 도장 카드(' + scanned.match(/.{1,4}/g).join(' ') + ')를 인식했어요. 수량을 확인하고 처리해 주세요.'});
        }})),
      h('form',{className:'gem-form',onSubmit:submitTransaction},
        h('h3',null,'매장 구매 확인'),
        h('p',null,'도장 10개 달성 시 · '+benefit),
        h(Field,{label:'손님 도장 카드 코드'},h('input',{name:'code',value:code,onChange:e=>setCode(e.target.value),maxLength:20,autoCapitalize:'characters',
          spellCheck:false,autoComplete:'off',placeholder:'QR 스캔 시 자동 입력 (직접 입력 가능)',required:true,disabled:busy})),
        h(Field,{label:'이번 결제에서 할 일'},h('select',{value:action,disabled:busy,onChange:e=>setAction(e.target.value)},
          h('option',{value:'earn'},'구매 도장 적립 (메뉴 수량만큼)'),h('option',{value:'redeem'},'모은 도장 10개로 보상 쿠폰 사용'))),
        action === 'earn' && h('div',{className:'stamp-qty-control'},
          h('span',{className:'stamp-qty-label'},'적립 수량 (1~10개)'),
          h('div',{className:'quick-chip-row',role:'group','aria-label':'적립 수량 빠른 선택'},
            quickQuantities.map(n=>h('button',{key:n,type:'button',className:'quick-chip','aria-pressed':quantity===n,disabled:busy,
              onClick:()=>setQuantity(n)},'+'+n+'개'))),
          h('input',{type:'number',min:1,max:10,step:1,inputMode:'numeric',value:quantity,disabled:busy,'aria-label':'직접 입력할 적립 수량',
            onChange:e=>setQuantity(Math.max(1,Math.min(10,Number(e.target.value)||1)))})),
        h(Field,{label:'영수증 번호 (자동 생성 · 필요 시 수정)'},
          h('div',{className:'receipt-input-row'},
            h('input',{name:'purchaseRef',value:purchaseRef,onChange:e=>setPurchaseRef(e.target.value),maxLength:64,autoComplete:'off',
              placeholder:'예: 20261204-183512-42',required:true,disabled:busy}),
            h('button',{type:'button',className:'quick-chip',disabled:busy,onClick:()=>setPurchaseRef(defaultReceiptRef())},'새 번호'))),
        h(Button,{type:'submit',disabled:busy},busy?'처리 중…':action==='earn'?'구매 확인하고 도장 '+quantity+'개 적립':'도장 10개 보상 쿠폰 사용 처리')),
      h('details',{className:'stamp-benefit-edit'},h('summary',null,'매장 보상 혜택 수정'),benefitForm)));
}

export { StampCounter };

