import {h} from '../shared/ui.js';

function DiscoveryCover({searchText,onSearchTextChange,onSearch,onBrowse,onDirectory,onMap}) {
  return h('header',{className:'discovery-hero'},
    h('div',{className:'discovery-hero-inner'},
      h('div',{className:'discovery-hero-copy'},
        h('span',{className:'discovery-hero-pill'},'우리 동네 숨은 가게 안내서'),
        h('h1',null,'골목의 숨은 보석'),
        h('p',{className:'hero-subtitle'},'이웃의 추천으로 찾고, 입구 접근성을 미리 확인하고, 옆가게 쿠폰으로 이어집니다.')),
      h('form',{className:'cover-search',role:'search','aria-label':'가게 검색',onSubmit:event=>{
        event.preventDefault();
        onSearch(searchText.trim());
      }},
        h('input',{type:'search','aria-label':'가게 이름, 동네 또는 메뉴',placeholder:'가게 이름, 동네, 메뉴, 추천 내용 검색',enterKeyHint:'search',
          value:searchText,onChange:event=>onSearchTextChange(event.target.value)}),
        h('button',{type:'submit','aria-label':'검색'},
          h('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor',strokeWidth:2.2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
            h('circle',{cx:11,cy:11,r:7}),
            h('path',{d:'M20 20l-3.5-3.5'})),
          h('span',null,'검색'))),
      h('div',{className:'discovery-hero-links'},
        h('button',{type:'button',className:'hero-quick-link',onClick:onBrowse},'추천 피드 바로 보기'),
        onDirectory && h('button',{type:'button',className:'hero-quick-link',onClick:onDirectory},'동네·업종별 전체 가게'),
        h('button',{type:'button',className:'hero-quick-link accent',onClick:onMap},'지도에서 찾기'))));
}
export {DiscoveryCover};
