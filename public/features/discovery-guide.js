import { h } from '../shared/ui.js';

const themes = [
  { category:'카페', title:'잠깐 쉬어가는 한 잔', description:'산책의 끝에 앉을 자리를 찾아요. 이웃이 소개한 카페부터 살펴보세요.', mood:'coffee' },
  { category:'책방', title:'한 페이지 더 머무는 오후', description:'다음에 읽을 책과 새로운 이야기를 만나는 시간. 동네 책방을 모았어요.', mood:'book' },
  { category:'옷수선', title:'다시 오래 입는 즐거움', description:'아끼는 옷을 고쳐 입는 동네의 손길. 가까운 수선집을 만나보세요.', mood:'craft' },
  { category:'음식점', title:'한 끼에 담긴 동네', description:'골목에서 만나는 식사 한 끼. 메뉴와 가격부터 차근차근 살펴보세요.', mood:'food' }
];

function TasteCollections({ shops, gems, onChoose }) {
  const recommended = new Set((gems.posts || []).map(post=>post.shop_id));
  return h('section',{className:'taste-collections','aria-labelledby':'taste-title'},
    h('div',{className:'editorial-rule'},h('span',null,'오늘의 산책에 어울리는 곳'),h('span',null,'FIND YOUR LITTLE MOMENT')),
    h('div',{className:'taste-heading'},h('h2',{id:'taste-title'},'어떤 하루를',h('span',null,'발견하고 싶나요?')),
      h('p',null,'취향을 고르면, 그에 맞는 가게 소개와 이웃의 추천을 보여드려요.')),
    h('div',{className:'taste-grid'},themes.map(theme=>{
      const count=shops.filter(shop=>recommended.has(shop.id)&&shop.category===theme.category).length;
      return h('button',{key:theme.category,type:'button',className:'taste-card taste-'+theme.mood,onClick:()=>onChoose(theme.category)},
        h('span',{className:'taste-category'},theme.category),h('h3',null,theme.title),h('p',null,theme.description),
        h('span',{className:'taste-action'},count ? '가게 '+count+'곳 살펴보기' : '첫 추천을 기다리는 중'));
    })));
}

const questions = [
  ['어떤 가게를 추천하면 좋을까요?', '작은 책방, 자주 가는 수선집, 골목 안 카페처럼 직접 경험하고 다시 소개하고 싶은 가게를 추천해 주세요. ‘가게 추천하기’에서 새 가게를 등록하거나 기존 가게에 사진과 한 줄 추천을 남길 수 있어요.'],
  ['입구 사진과 확인 날짜는 어떻게 봐야 하나요?', '접근성 정보는 주민이 직접 보고 남긴 기록이에요. 사진과 현장 확인일, 휠체어 진입·문턱·유아차·주문 방식을 함께 확인해 주세요. 다른 주민의 추가 확인도 볼 수 있지만 공식 인증이나 현재 이용 가능 여부를 보장하지는 않아요.'],
  ['옆가게 쿠폰은 어디에서 쓰나요?', '제휴가 수락된 가게 상세에서 옆가게의 혜택을 확인하고 쿠폰을 받으세요. 내 활동의 쿠폰 코드를 혜택을 제공하는 매장에 보여주면 해당 매장이 사용을 확인해요. 사용한 쿠폰은 다시 쓸 수 없어요.'],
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
export { TasteCollections, VisitGuide };
