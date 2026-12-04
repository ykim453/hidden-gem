import {h} from '../shared/ui.js';

const journalPhotos = ['journal-table.jpg', 'journal-stitch.jpg', 'journal-shelf.jpg', 'journal-cup.jpg'];

// Entry points share the existing recommendation and personal report flows.
function Participation({onRecommend,onReport}) {
  return h('section',{className:'local-journal','aria-labelledby':'participation-title'},
    h('div',{className:'journal-inner'},
      h('header',{className:'journal-rule'},h('span',null,'동네 기록')),
      h('div',{className:'journal-spread'},
        h('div',{className:'journal-feature'},
          h('img',{src:'/images/journal-lane.jpg',alt:'골목을 따라 이어진 동네 풍경',loading:'lazy',decoding:'async'}),
          h('h2',{id:'participation-title'},h('span',null,'우리 동네 단골집을'),' ',h('span',null,'소개해 주세요.'))),
        h('div',{className:'journal-invitation'},
          h('p',null,'단골만 아는 메뉴, 바짓단을 꼭 맞게 고쳐 주는 수선집, 한 권 더 들춰보게 되는 책방. 다시 찾는 가게가 있다면 그 이유를 들려주세요.'),
          h('button',{type:'button',className:'journal-link',onClick:onRecommend},'내 단골 가게 추천하기'),
          h('h3',null,'방문을 돕는 한 장의 사진'),
          h('p',null,'골목의 계단이나 입구의 문턱·경사로를 사진에 담아주세요. 직접 확인한 날짜와 위치를 적으면 다음 사람이 방문을 준비할 수 있어요.'),
          h('button',{type:'button',className:'journal-link',onClick:onReport},'내 활동에서 현장 기록 남기기'))),
      h('div',{className:'journal-contact-sheet','aria-hidden':true},
        journalPhotos.map(file=>h('figure',{key:file},h('img',{src:'/images/'+file,alt:'',loading:'lazy',decoding:'async'}))))));
}

export {Participation};
