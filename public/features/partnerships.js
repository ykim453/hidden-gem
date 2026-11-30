import { h, useState, Button, Field } from "../shared/ui.js";
import { api } from "../shared/api.js";

const statusLabel = { pending: '수락 대기', accepted: '수락 완료', completed: '스왑 완료' };
function ShopDetail({ shop, session, onPropose, busy }) {
  const [message, setMessage] = useState('');
  const own = session.shop;
  const canPropose = own && shop.benefit && own.id !== shop.id && own.category !== shop.category && own.district === shop.district;
  if (!shop.claimed || !own) return null;
  return h('section', { className: 'page detail' },
    h('h2', null, '사장님 제휴'),
    shop.benefit && h('div', { className: 'coupon-preview' }, h('span', null, '제휴 시 제공하는 혜택'), h('strong', null, shop.benefit)),
    canPropose ? h('form', { onSubmit: e => { e.preventDefault(); onPropose(shop.id, message); } },
      h(Field, { label: '제안 메시지 (선택)' }, h('textarea', { value: message, maxLength: 200,
        placeholder: '예: 주말 산책 손님에게 서로의 가게를 소개해요.', onChange: e => setMessage(e.target.value) })),
      h(Button, { type: 'submit', disabled: busy }, '제휴 제안 보내기')) :
      h('p', { className: 'muted' }, own.id === shop.id ? '내 가게입니다.' : '같은 동네에서 업종이 다른 가게에 제안할 수 있어요.'));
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
      (!record.isProposer && h(Button, { disabled: busy, onClick: () => onAccept(record.id) }, '제안 수락')) :
      h('div', { className: 'swap-progress' },
        h('p',null,'우리 매장에서 사용한 손님 쿠폰 '+record.redeemed+'건'),
        record.status==='accepted' && h(Button,{variant:'secondary',onClick:onCoupon},'매장 사용 확인')));
}

function PartnershipDashboard({session,gems,busy,run,refreshSession,findShop,openRedemption,setNotice,swaps}) {
  return h('section', { className: 'activity-section' },
        h('div', { className: 'section-head' },
          h('h2', null, '내 제휴'),
          h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(refreshSession) }, '새로고침')),
        gems.stats && h('p',{className:'coupon-preview'},session.shop.name+' · 가보고 싶어요 '+gems.stats.total+'명 (최근 7일 '+gems.stats.week+'명)'),
        swaps.length ? h('div', { className: 'swaps-list' }, swaps.map(record => h(SwapCard, {
              key: record.id, record, busy, onCoupon: openRedemption,
              onAccept: id => run(async () => {
                await api('/swaps/' + id + '/accept', {});
                await refreshSession();
                setNotice('제휴를 수락했어요. 손님이 가게 상세에서 쿠폰을 받을 수 있어요.');
              })
            }))) : h('div', { className: 'empty' }, h('p', null, '아직 주고받은 제안이 없어요.'),
              h(Button, { variant: 'secondary', onClick: findShop }, '협업할 가게 찾기')));
}

export { ShopDetail, PartnershipDashboard };
