import { h } from '../shared/ui.js';

const questions = [
  ['어떤 가게를 추천하면 좋을까요?', '친구에게 알려 주고 싶은 동네 가게를 추천해 주세요. ‘가게 추천하기’에서 주소 검색으로 가게 위치를 등록하거나, 가게 상세의 ‘이 가게 추천하기’에서 즐겨 찾는 메뉴와 다시 방문하는 이유를 적어 주세요.'],
  ['가게 입구에 계단이나 경사로가 있는지 볼 수 있나요?', '‘가는 길’에서 등록된 가게의 입구 사진과 주차 안내를 볼 수 있어요. 거리뷰는 촬영 당시의 모습이며, 주민이 남긴 현장 기록이 있다면 실제 확인 날짜도 함께 살펴보세요.'],
  ['옆가게 쿠폰과 재방문 도장은 무엇이 다른가요?', '‘옆가게 쿠폰’은 첫 가게에서 5,000원 이상 결제(영수증 1건)할 때마다 사장님이 손님이 원하는 제휴 가게 1곳의 1회성 할인권(6자리 코드·공유 링크·QR)을 발행해 주는 혜택이며, 사용처에서는 매장 직원 4자리 PIN이나 코드·QR로 바로 사용 확정할 수 있어요. ‘재방문 도장’은 같은 가게에서 결제 시 도장 카드 QR·코드로 수량만큼(1회 1~10개) 도장을 모아 10개로 다음 방문 할인을 받는 단골 혜택입니다. 둘 다 ‘내 활동 → 내 쿠폰’에서 확인해요.'],
  ['가게 위치와 주차 안내는 어디에 있나요?', '‘지도’에서 가게 이름·동네·주소로 검색하면 위치와 찾아가는 길을 볼 수 있어요. 주차 안내와 입구 단차 정보는 ‘가는 길’에서 확인하세요.'],
  ['우리 가게가 이미 올라와 있어요. 어떻게 관리하나요?', '가게 상세에서 ‘점주 연결 신청’을 눌러 주세요. 운영자가 매장을 확인하고 승인하면 ‘내 활동’에서 옆가게 제휴 쿠폰, 매장 도장 관리, 영업정보 수정을 모두 이용할 수 있어요.']
];
function VisitGuide({ onBrowse, onMap }) {
  return h('section',{className:'visit-guide','aria-labelledby':'visit-guide-title'},
    h('div',{className:'editorial-rule'},h('span',null,'처음 만나는 숨은 보석'),h('span',null,'BEFORE YOUR VISIT')),
    h('div',{className:'visit-guide-layout'},
      h('div',{className:'visit-guide-intro'},h('h2',{id:'visit-guide-title'},'좋은 발견이',h('span',null,'좋은 방문이 되도록.')),
        h('p',null,'이웃의 추천으로 가게를 찾고 입구를 확인한 뒤,',h('br'),'옆가게 쿠폰과 단골 도장으로 동네를 이어보세요.'),
        h('div',{className:'visit-guide-actions'},h('button',{type:'button',onClick:onBrowse},'이웃의 추천 보기'),h('button',{type:'button',onClick:onMap},'지도에서 찾아보기'))),
      h('div',{className:'visit-questions'},questions.map(([title,answer])=>h('details',{key:title},h('summary',null,title),h('p',null,answer))))));
}
export {VisitGuide};
