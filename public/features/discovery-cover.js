import {h} from '../shared/ui.js';

function DiscoveryCover({shops=[],selectShop,searchText,onSearchTextChange,onSearch,onBrowse,onDirectory,onMap,shopCount=0,accessCount=0,partnerCount=0}) {
  const stats=[
    shopCount>0 && '등록 가게 '+shopCount+'곳',
    accessCount>0 && '입구 현장 기록 '+accessCount+'곳',
    partnerCount>0 && '옆가게 제휴 '+partnerCount+'곳'
  ].filter(Boolean).join(' · ');
  const featured=shops.filter(shop=>shop.visitGuide).slice(0,4);

  return h('header',{className:'discovery-hero'},
    h('div',{className:'discovery-hero-inner'},
      h('div',{className:'discovery-hero-main'},
        h('div',{className:'discovery-hero-copy'},
          h('p',{className:'discovery-hero-kicker'},'NEIGHBORHOOD CURATION GUIDE'),
          h('h1',null,'골목의 숨은 보석'),
          h('p',{className:'hero-subtitle'},'이웃의 추천으로 발견하고, 입구 접근성을 미리 확인하며, 옆가게 쿠폰으로 이어지는 동네 큐레이션.')),
        h('div',{className:'discovery-hero-bar'},
          h('form',{className:'cover-search',role:'search','aria-label':'가게 검색',onSubmit:event=>{
            event.preventDefault();
            onSearch(searchText.trim());
          }},
            h('span',{className:'cover-search-prefix','aria-hidden':true},
              h('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'},
                h('circle',{cx:11,cy:11,r:7}),
                h('path',{d:'M20 20l-3.5-3.5'}))),
            h('input',{type:'search','aria-label':'가게 이름, 동네 또는 메뉴',placeholder:'가게 이름, 동네, 메뉴, 추천 내용 검색',enterKeyHint:'search',
              value:searchText,onChange:event=>onSearchTextChange(event.target.value)}),
            h('button',{type:'submit','aria-label':'검색'},'검색')),
          h('div',{className:'discovery-hero-links'},
            h('button',{type:'button',className:'hero-quick-link',onClick:onBrowse},'추천 피드'),
            onDirectory && h('button',{type:'button',className:'hero-quick-link',onClick:onDirectory},'전체 가게'),
            h('button',{type:'button',className:'hero-quick-link accent',onClick:onMap},'지도에서 찾기')))),
      h('figure',{className:'discovery-hero-visual'},
        h('img',{src:'/images/alley-cover.jpg',alt:'저녁 불빛이 켜진 따뜻한 동네 골목 풍경',loading:'eager',decoding:'async'}),
        h('figcaption',{className:'discovery-hero-caption'},
          h('span',{className:'hero-caption-tag'},'동네 현장 기록'),
          h('strong',null,stats || '이웃이 직접 걸어 보고 남긴 골목 안내서')))),
    featured.length>0 && selectShop && h('div',{className:'hero-directory',role:'group','aria-label':'주요 가게 바로가기'},
      featured.map((shop,index)=>h('button',{type:'button',key:shop.id,className:'hero-directory-item',onClick:()=>selectShop(shop)},
        h('span',{className:'hero-directory-head'},
          h('span',{className:'hero-directory-index'},String(index+1).padStart(2,'0')),
          h('small',null,shop.district+' · '+shop.visitGuide.purpose)),
        h('strong',null,shop.name)))));
}
export {DiscoveryCover};
