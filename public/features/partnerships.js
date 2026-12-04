import { h, useEffect, useState, Button, Field } from "../shared/ui.js";
import { api } from "../shared/api.js";
import { samePartnershipArea } from "../shared/shop-location.js";
import { practiceUrl } from "../shared/coupon-qr.js";
import { dayKST } from "../shared/dates.js";
import { CouponDetails, CouponImage, MoneyField } from "./coupon-ticket.js";

const statusLabel = { pending: '수락 대기', accepted: '수락 완료', completed: '스왑 완료' };
function ShopDetail({ shop, session, onPropose, busy }) {
  const [message, setMessage] = useState('');
  const own = session.shop;
  if (!shop.claimed || !shop.benefit?.trim() || !own) return null;
  const canPropose = own.benefit?.trim() && own.id !== shop.id && own.category !== shop.category && samePartnershipArea(own, shop);
  return h('section', { className: 'page detail' },
    h('h2', null, '사장님 제휴'),
    h('div', { className: 'coupon-preview' }, h('span', null, '제휴 시 제공하는 혜택'), h('strong', null, shop.benefit)),
    canPropose ? h('form', { onSubmit: e => { e.preventDefault(); onPropose(shop.id, message); } },
      h(Field, { label: '제안 메시지 (선택)' }, h('textarea', { value: message, maxLength: 200,
        placeholder: '예: 주말 산책 손님에게 서로의 가게를 소개해요.', onChange: e => setMessage(e.target.value) })),
      h(Button, { type: 'submit', disabled: busy }, '제휴 제안 보내기')) :
      h('p', { className: 'muted' }, !own.benefit?.trim() ? '내 활동의 ‘내 제휴’에서 우리 가게 혜택을 먼저 등록해 주세요.' :
        own.id === shop.id ? '내 가게입니다.' : '같은 동네 또는 같은 지역에서 업종이 다른 승인 가게에 제안할 수 있어요.'));
}

function SwapCard({ record, onAccept, onCoupon, busy }) {
  return h('article', { className: 'swap-card' },
    h('div', { className: 'swap-head' },
      h('div', null, h('span', { className: 'meta' }, record.isProposer ? '보낸 제안' : '받은 제안'), h('h2', null, record.partner)),
      h('span', { className: 'badge ' + record.status }, statusLabel[record.status])),
    record.message && h('p', { className: 'swap-message' }, record.message),
    h('div', { className: 'exchange-grid' },
      h('div', null, h('span', null, '우리 가게 혜택'), h('strong', null, record.ownBenefit)),
      h('div', null, h('span', null, '이웃 가게 혜택'), h('strong', null, record.partnerBenefit))),
    record.status === 'pending' ?
      (!record.isProposer && record.ownBenefit?.trim() && record.partnerBenefit?.trim() && h(Button, { disabled: busy, onClick: () => onAccept(record.id) }, '제안 수락')) :
      h('div', { className: 'swap-progress' },
        h('p',null,'우리 매장 발행 '+(record.issued ?? 0)+'건 · 우리 매장 사용 '+record.redeemed+'건'),
        record.status==='accepted' && h(Button,{variant:'secondary',onClick:onCoupon},'매장 사용 확인')));
}

function IssuedRecordCard({ ticket }) {
  const [open, setOpen] = useState(false);
  const available = ticket.status === 'available';
  const status = available ? '사용 가능' : ticket.used_at ? '사용 완료 · ' + dayKST(ticket.used_at) : '기간 만료';
  return h('article', { className: 'gem-note wallet-ticket issued-ticket' + (available ? '' : ' spent') },
    h('header', null,
      h('h4', null, ticket.store + (ticket.purchase_ref ? ' · ' + ticket.purchase_ref : '')),
      h('span', { className: 'coupon-state' }, status)),
    h('p', { className: 'coupon-benefit' }, ticket.benefit),
    h(CouponDetails, { ticket }),
    available && h('button', { type: 'button', className: 'coupon-qr-toggle', 'aria-expanded': open, onClick: () => setOpen(!open) }, open ? 'QR 접기' : '손님에게 QR 보기'),
    available && open && h(CouponImage, { ticket }));
}

function PartnerCouponIssuer({ shop, swaps, busy, onIssued }) {
  const accepted = swaps.filter(item => item.status === 'accepted' && item.partnerBenefit?.trim());
  const [selectedId, setSelectedId] = useState(() => accepted[0] ? String(accepted[0].id) : '');
  const [issuerPurchase, setIssuerPurchase] = useState('');
  const [purchaseRef, setPurchaseRef] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState(null);

  const activeProposal = accepted.find(item => String(item.id) === selectedId) || accepted[0] || null;

  useEffect(() => {
    if (accepted.length && !accepted.some(item => String(item.id) === selectedId)) {
      setSelectedId(String(accepted[0].id));
    }
  }, [accepted.map(item => item.id).join(',')]);

  async function loadHistory() {
    try {
      setHistory(await api('/coupons/issued'));
    } catch {
      setHistory([]);
    }
  }

  useEffect(() => {
    loadHistory();
  }, [shop.id]);

  if (!accepted.length) return null;

  async function submit(event) {
    event.preventDefault();
    if (pending || busy || !activeProposal) return;
    const amount = Number(issuerPurchase);
    const ref = purchaseRef.trim();
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) {
      setError('발행 가게 구매 금액을 1원~1억 원의 정수로 입력해 주세요.');
      return;
    }
    if (!ref) {
      setError('매출 건을 구분할 영수증 번호를 입력해 주세요.');
      return;
    }
    setPending(true); setError('');
    try {
      const ticket = await api('/coupons/issue', {
        proposalId: activeProposal.id,
        shopId: activeProposal.partnerId,
        issuerPurchase: amount,
        purchaseRef: ref
      });
      setLatest(ticket);
      setIssuerPurchase('');
      setPurchaseRef('');
      await Promise.all([loadHistory(), onIssued()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return h('section', { className: 'partner-coupon-issuer' },
    h('h3', null, '매출 확인 후 옆가게 QR 쿠폰 발행'),
    h('p', { className: 'muted' }, shop.name + '에서 일정 기준 이상 결제한 손님에게 매출 1건(영수증)당 원하는 제휴 가게 1곳의 쿠폰 1장을 발행합니다. 2번 결제하면 원하는 제휴 가게로 총 2장을 발행할 수 있어요.'),
    h('form', { className: 'gem-form', onSubmit: submit },
      h(Field, { label: '손님이 선택한 사용처 (제휴 가게)' },
        h('select', { value: activeProposal ? String(activeProposal.id) : '', disabled: busy || pending, onChange: e => setSelectedId(e.target.value) },
          accepted.map(item => h('option', { key: item.id, value: String(item.id) }, item.partner + ' · ' + item.partnerBenefit)))),
      h(MoneyField, { label: '우리 매장 구매 금액', name: 'issuerPurchase', value: issuerPurchase, onChange: setIssuerPurchase, required: true, placeholder: '예: 15000' }),
      h(Field, { label: '영수증 번호 (매출 1건당 1장)' },
        h('input', { value: purchaseRef, onChange: e => setPurchaseRef(e.target.value), maxLength: 64, required: true, disabled: busy || pending,
          autoComplete: 'off', placeholder: '예: 20261204-0037' })),
      h(Button, { type: 'submit', disabled: busy || pending }, pending ? '발행 중…' : '옆가게 QR 쿠폰 발행')),
    error && h('p', { role: 'alert', className: 'coupon-feedback' }, error),
    latest && h('div', { className: 'issued-latest' },
      h('h4', null, '방금 발행한 쿠폰 — QR을 보여 주거나 저장해 손님께 전달하세요'),
      h(CouponImage, { ticket: latest }),
      h(CouponDetails, { ticket: latest })),
    history && history.length > 0 && h('details', { className: 'issued-history-list' },
      h('summary', null, '최근 우리 매장이 발행한 옆가게 쿠폰 ' + history.length + '건'),
      history.map(ticket => h(IssuedRecordCard, { key: ticket.code, ticket }))));
}

function PartnershipDashboard({session,gems,busy,run,refreshSession,findShop,openRedemption,setNotice,swaps}) {
  const benefit = session.shop.benefit || '';
  function saveBenefit(event) {
    event.preventDefault();
    const next = new FormData(event.currentTarget).get('benefit').trim();
    run(async () => {
      await api('/swaps/benefit',{shopId:session.shop.id,benefit:next});
      await refreshSession();
      setNotice('옆가게 제휴 혜택을 저장했어요.');
    });
  }
  return h('section', { className: 'activity-section' },
        h('div', { className: 'section-head' },
          h('h2', null, '내 제휴'),
          h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(refreshSession) }, '새로고침')),
        h('p', { className: 'muted' }, '같은 동네 또는 같은 지역의 다른 업종 가게와 제휴를 맺으면, 매장 매출 1건(영수증)당 손님이 원하는 제휴 가게 1곳의 QR 쿠폰을 발행할 수 있어요. (단골 재방문 도장은 ‘매장 도장 관리’에서 별도 운영)'),
        h('form', {className:'gem-form',onSubmit:saveBenefit},
          h(Field,{label:'옆가게에서 소개받은 손님에게 제공할 혜택'},
            h('input',{name:'benefit',key:session.shop.id+'-'+benefit,defaultValue:benefit,maxLength:80,required:true})),
          h(Button,{type:'submit',variant:'secondary',disabled:busy},benefit?'제휴 혜택 수정':'제휴 혜택 등록')),
        gems.stats && h('p',{className:'coupon-preview'},session.shop.name+' · 가보고 싶어요 '+gems.stats.total+'명 (최근 7일 '+gems.stats.week+'명)'),
        h(PartnerCouponIssuer, { shop: session.shop, swaps, busy, onIssued: refreshSession }),
        swaps.length ? h('div', { className: 'swaps-list' }, swaps.map(record => h(SwapCard, {
              key: record.id, record, busy, onCoupon: openRedemption,
              onAccept: id => run(async () => {
                await api('/swaps/' + id + '/accept', {});
                await refreshSession();
                setNotice('제휴를 수락했어요. 이제 매출 확인 후 옆가게 QR 쿠폰을 발행할 수 있어요.');
              })
            }))) : h('div', { className: 'empty' }, h('p', null, '아직 주고받은 제안이 없어요.'),
              h(Button, { variant: 'secondary', onClick: findShop }, '협업할 가게 찾기')),
        h('div', { className: 'practice-bridge' },
          h('p', null, '점주 승인 없이도 매장 간 QR 발급·스캔 과정을 미리 체험해 볼 수 있어요.'),
          h('a', { className: 'button secondary', href: practiceUrl() }, '매장 QR 쿠폰 시연 열기')));
}

export { ShopDetail, PartnershipDashboard };
