import { h } from '../shared/ui.js';

const questions = [
  ['어떤 가게를 추천하면 좋을까요?', '작은 책방, 자주 가는 수선집, 골목 안 카페처럼 직접 경험하고 다시 소개하고 싶은 가게를 추천해 주세요. ‘가게 추천하기’에서 새 가게를 등록하거나 기존 가게에 사진과 한 줄 추천을 남길 수 있어요.'],
  ['거리뷰와 현장 기록은 어떻게 읽나요?', '거리뷰 설명에는 촬영월과 원본 링크가 있어요. 매장 앞 바닥과 출입문 위치를 먼저 살펴보세요. 주민이 방문해 남긴 사진은 별도의 현장 확인일과 함께 표시돼요. 휠체어 혼자 진입이나 경사로 필터는 직접 확인된 현장 기록을 사용합니다.'],
  ['옆가게 쿠폰은 어디에서 쓰나요?', '제휴가 수락된 가게 상세에서 옆가게의 혜택을 확인하고 쿠폰을 받으세요. 내 활동의 쿠폰 코드를 혜택을 제공하는 매장에 보여주면 해당 매장이 사용을 확인해요. 사용한 쿠폰은 다시 쓸 수 없어요.'],
  ['재방문 쿠폰은 어떻게 받나요?', '첫 가게에서 구매 확인을 시연하면 옆가게 방문 쿠폰을 받습니다. 옆가게에서 구매하고 쿠폰 사용을 확인하면 처음 가게의 재방문 쿠폰이 손님에게 한 번 지급됩니다. 각 쿠폰은 발급 후 14일, 업종별 최소 구매액과 1회 사용 조건이 있습니다. 내 활동의 내 쿠폰에서 체험할 수 있으며 실제 할인 약정·현금 정산·포인트 적립은 아닙니다.'],
  ['지도의 위치와 실제 방문 정보는 같은가요?', '지도는 등록 주소를 검색해 보여줍니다. 상세 주소가 없는 가게나 ‘시연용’으로 표시된 예시 가게는 동네 주변을 보여줘요. 실제 방문 전에는 연결된 지도에서 주소와 최신 영업정보를 확인해 주세요.'],
  ['우리 가게가 이미 추천되어 있으면 어떻게 하나요?', '가게 상세에서 점주 연결을 신청해 주세요. 운영자가 실제 가게 소유를 확인하고 승인하면 주민이 남긴 추천 기록을 이어받아 이웃가게 제휴와 쿠폰을 관리할 수 있어요.']
];
function VisitGuide({ onBrowse, onMap }) {
  return h('section',{className:'visit-guide','aria-labelledby':'visit-guide-title'},
    h('div',{className:'editorial-rule'},h('span',null,'처음 만나는 숨은 보석'),h('span',null,'BEFORE YOUR VISIT')),
    h('div',{className:'visit-guide-layout'},
      h('div',{className:'visit-guide-intro'},h('h2',{id:'visit-guide-title'},'좋은 발견이',h('span',null,'좋은 방문이 되도록.')),
        h('p',null,'추천을 읽고, 입구를 살피고,',h('br'),'옆가게의 이야기까지 만나보세요.'),
        h('div',{className:'visit-guide-actions'},h('button',{type:'button',onClick:onBrowse},'이웃의 추천 보기'),h('button',{type:'button',onClick:onMap},'지도에서 찾아보기'))),
      h('div',{className:'visit-questions'},questions.map(([title,answer])=>h('details',{key:title},h('summary',null,title),h('p',null,answer))))));
}
export {VisitGuide};
