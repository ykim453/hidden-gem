import {h} from '../shared/ui.js';
import {NightScene} from './night-scene.js';

function DiscoveryCover({shops,selectShop,onBrowse,onMap,active=true,paused=false,forceMotion=false,onToggleMotion}) {
  const featured=shops.filter(shop=>shop.visitGuide);
  return h('header',{className:'night-cover gem-cover field-cover','data-gem-motion':paused?'paused':'running'},
    h(NightScene,{paused,active,forceMotion}),
    h('div',{className:'gem-cover-art','aria-hidden':true},
      h('img',{src:'/images/alley-gem-cover.png',alt:'',width:1672,height:941,fetchPriority:'high'}),
      h('span',{className:'gem-cover-glint'}),
      ...Array.from({length:5},(_,i)=>h('span',{key:i,className:'gem-sparkle sparkle-'+(i+1)}))),
    h('div',{className:'night-cover-inner'},
      h('div',{className:'night-edition'},
        h('p',null,'인천 · 횡성',h('span',null,'동네 가게 안내서')),
        h('button',{type:'button',className:'night-motion','aria-pressed':!paused,onClick:onToggleMotion},paused?'모션 재생':'모션 일시정지')),
      h('div',{className:'night-cover-main'},
        h('div',{className:'night-cover-title'},
          h('h1',null,h('span',null,'골목의 숨은 보석')),
          h('p',{className:'hero-subtitle'},'부평의 전집부터 횡성의 작은 책방까지.'),
          h('div',{className:'gem-cover-actions'},
            h('button',{type:'button',className:'night-primary',onClick:onBrowse},'가게 둘러보기'),
            h('button',{type:'button',className:'night-map-link',onClick:onMap},'지도에서 찾기')))),
      featured.length>0&&h('div',{className:'cover-directory',role:'group','aria-label':'가게 바로가기'},
        featured.map(s=>h('button',{type:'button',key:s.id,onClick:()=>selectShop(s)},
          h('small',null,s.district+' · '+s.visitGuide.purpose),h('strong',null,s.name))))));
}
export {DiscoveryCover};
