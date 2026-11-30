import {h,Button} from '../shared/ui.js';

// Entry points share the existing recommendation and personal report flows.
function Participation({onRecommend,onReport}) {
  return h('section',{className:'participation','aria-labelledby':'participation-title'},
    h('div',{className:'participation-copy'},
      h('p',{className:'participation-kicker'},'당신의 발견을 다음 사람에게'),
      h('h2',{id:'participation-title'},'당신만 알고 있던',h('br'),'작은 보석을 꺼내주세요.'),
      h('p',null,'지도만으로는 알기 어려운 동네의 작은 매력. 우연한 발걸음으로 발견한 맛집, 수선집, 책방을 함께 기록합니다.'),
      h(Button,{onClick:onRecommend},'내 단골 가게 추천하기')),
    h('div',{className:'participation-evidence'},
      h('span',{className:'participation-gem','aria-hidden':true},'✧'),
      h('h3',null,'방문을 돕는 한 장의 사진'),
      h('p',null,'입구의 문턱, 계단, 경사로와 가게까지 오는 길. 현장에서 확인한 모습과 날짜를 남겨주세요.'),
      h('ul',null,h('li',null,'현장 사진과 확인한 날짜'),h('li',null,'직접 확인한 진입·주문 정보'),h('li',null,'확인한 이동 구간과 장애물')),
      h(Button,{variant:'secondary',onClick:onReport},'내 활동에서 현장 기록 남기기')));
}

export {Participation};
