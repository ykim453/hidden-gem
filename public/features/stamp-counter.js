import { h, useEffect, useState, Button, Field } from '../shared/ui.js';
import { api } from '../shared/api.js';

function StampCounter({shop}) {
  const [benefit,setBenefit] = useState(null);
  const [attempt,setAttempt] = useState(0);
  const [action,setAction] = useState('earn');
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
    }).catch(error => {
      if (active) setFeedback({error:true, text:error.message});
    });
    return () => { active = false; };
  }, [shop.id,attempt]);

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    pending.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      if (data.has('benefit')) {
        const next = data.get('benefit').trim();
        if (!next) throw Error('손님에게 제공할 할인 내용을 입력해 주세요.');
        await api('/stamps/program', {shopId:shop.id, benefit:next});
        setBenefit(next);
        setFeedback({text:'도장 10개로 받을 할인 혜택을 저장했어요.'});
      } else {
        const code = data.get('code').replace(/[\s-]/g,'').toUpperCase();
        if (!/^[0-9A-F]{12}$/.test(code)) throw Error('손님이 보여 준 도장 카드 코드 12자리를 확인해 주세요.');
        const purchaseRef = data.get('purchaseRef').trim();
        if (!purchaseRef) throw Error('결제 건을 구분할 영수증 번호를 입력해 주세요.');
        const result = await api('/stamps/transaction', {shopId:shop.id, code, purchaseRef, action});
        const details = result.action === 'earn' ? '도장 1개 적립' : '도장 10개 사용 · ' + result.benefit;
        setFeedback({text:'영수증 ' + purchaseRef + ' · ' + details + ' · 남은 도장 ' + result.balance + '개'});
        form.reset();
        setAction('earn');
      }
    } catch (error) {
      setFeedback({error:true, text:error.message});
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const benefitForm = h('form',{className:'gem-form',onSubmit:submit},
    h(Field,{label:'도장 10개로 받을 할인'},
      h('input',{name:'benefit',defaultValue:benefit || '',maxLength:80,required:true,disabled:busy,
        placeholder:'할인 금액이나 비율과 적용 조건을 입력해 주세요'})),
    h(Button,{type:'submit',disabled:busy,variant:benefit?'secondary':'primary'},'할인 혜택 저장'));

  return h('section',{className:'activity-section stamp-counter'},
    h('h2',null,shop.name+' 도장 관리'),
    benefit === null && !feedback && h('p',{role:'status'},'매장 도장 정보를 불러오고 있어요.'),
    feedback && h('p',{role:feedback.error?'alert':'status',className:'alert'+(feedback.error?' error':'')},feedback.text),
    benefit === null && feedback?.error && h(Button,{variant:'secondary',onClick:()=>setAttempt(value=>value+1)},'다시 불러오기'),
    benefit === '' && h(React.Fragment,null,
      h('p',null,'도장 적립을 시작하려면 이 매장에서 제공할 다음 방문 할인을 등록해 주세요.'), benefitForm),
    benefit && h(React.Fragment,null,
      h('form',{className:'gem-form',onSubmit:submit},
        h('h3',null,'매장 구매 확인'),
        h('p',null,'도장 10개 사용 시 '+benefit),
        h(Field,{label:'손님 도장 카드 코드'},h('input',{name:'code',maxLength:20,autoCapitalize:'characters',
          spellCheck:false,autoComplete:'off',placeholder:'손님이 내 활동에서 보여 주는 12자리',required:true,disabled:busy})),
        h(Field,{label:'영수증 번호'},h('input',{name:'purchaseRef',maxLength:64,autoComplete:'off',
          placeholder:'날짜와 결제 번호 조합 (예: 20261204-0037)',required:true,disabled:busy})),
        h(Field,{label:'이번 결제에서 할 일'},h('select',{value:action,disabled:busy,onChange:e=>setAction(e.target.value)},
          h('option',{value:'earn'},'구매 도장 1개 적립'),h('option',{value:'redeem'},'모은 도장 10개로 할인'))),
        h(Button,{type:'submit',disabled:busy},busy?'처리 중…':action==='earn'?'구매 확인하고 1개 적립':'도장 10개 사용 처리')),
      h('details',{className:'stamp-benefit-edit'},h('summary',null,'매장 할인 혜택 수정'),benefitForm)));
}

export { StampCounter };

