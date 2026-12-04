import {h,useState,Button} from '../shared/ui.js';
import {AccessReports,accessValue as valueFor} from './accessibility.js';
import {PlaceEvidence} from './place-evidence.js';
import {EntrancePhoto} from './entrance-photo.js';

const featuredShopOrder = new Map([2026951475,2091688571,1418825189,1732008617].map((id, i) => [id, i]));
function reportAge(report){
  if(!report?.observed_on)return '현장 확인 기록 없음';
  const age=Math.floor((Date.now()-Date.parse(report.observed_on+'T00:00:00+09:00'))/86400000);
  return '현장 확인 '+report.observed_on.replaceAll('-','.')+(age>90?' · 90일 경과, 재확인 권장':'');
}

function BarrierShopDialog({shop,close,...props}) {
  const dialog=React.useRef(null);
  React.useLayoutEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  return h('dialog',{
    ref:dialog,className:'barrier-detail entrance-dialog','aria-labelledby':'entrance-dialog-title',
    onCancel:event=>{event.preventDefault();close();},
    onClick:event=>{if(event.target===event.currentTarget)close();}
  },h('div',{className:'entrance-dialog-body'},
    h('header',{className:'entrance-dialog-header'},
      h('div',null,h('p',null,shop.district+' · '+shop.category),
        h('h2',{id:'entrance-dialog-title'},shop.name)),
      h('button',{type:'button',className:'entrance-close',autoFocus:true,onClick:close},'닫기')),
    h(EntrancePhoto,{shop}),
    h(AccessReports,{...props,shop,embedded:true}),
    h(Button,{variant:'secondary',onClick:()=>props.selectShop(shop)},'가게 상세·연락처 보기')));
}

function BarrierFreePage(props){
  const {shops,gems,openAccessReport}=props;
  const reports=new Map((gems.access||[]).map(r=>[r.shop_id,r]));
  const catalog=(shops||[]).slice().sort((a,b)=>{
    const ra=reports.has(a.id)?0:1, rb=reports.has(b.id)?0:1;
    if(ra!==rb)return ra-rb;
    const fa=featuredShopOrder.has(a.id)?featuredShopOrder.get(a.id):999;
    const fb=featuredShopOrder.has(b.id)?featuredShopOrder.get(b.id):999;
    if(fa!==fb)return fa-fb;
    return b.id-a.id;
  });
  const [filter,setFilter]=useState('all'),[shopId,setShopId]=useState(null);
  const selected=catalog.find(s=>s.id===shopId);
  const filters=[['all','전체'],['wheelchair','휠체어 혼자 진입'],['ramp','경사로 있음'],['stroller','유아차 진입'],['unknown','현장 기록 없음']];
  const visible=catalog.filter(s=>{
    const r=reports.get(s.id);
    if(filter==='all')return true;if(filter==='unknown')return !r;
    const expected={wheelchair:'혼자 진입 가능',ramp:'경사로 있음',stroller:'유아차 진입 가능'};
    return valueFor(r,filter)===expected[filter];
  });
  function choose(id){setShopId(id);}
  return h('section',{className:'gem-profile activity-page feature-page barrier-page'},
    h('header',{className:'feature-intro'},h('p',{className:'feature-kicker'},'방문 전, 한 번 더 살펴보기'),
      h('h1',null,'가는 길'),h('p',null,'등록된 모든 가게의 주차 안내와 입구 사진을 살펴보고, 직접 확인한 모습을 남겨주세요.')),
    h('div',{className:'feature-stat-row'},
      h('p',null,h('strong',null,catalog.length),'개 가게'),
      h('p',null,h('strong',null,catalog.filter(s=>reports.has(s.id)).length),'곳 현장 기록'),
      h('p',null,h('strong',null,catalog.filter(s=>s.visitGuide).length),'곳 거리뷰 안내')),
    h('div',{className:'feature-toolbar'},
      h('div',{className:'feature-filters',role:'group','aria-label':'접근성 조건'},filters.map(([key,label])=>h('button',{key,type:'button','aria-pressed':filter===key,onClick:()=>setFilter(key)},label))),
      openAccessReport && h(Button,{variant:'secondary',onClick:()=>openAccessReport('')},'현장 사진 제보하기')),
    h('p',{className:'feature-result-count',role:'status'},visible.length+'개 가게 · '+filters.find(f=>f[0]===filter)[1]),
    h('div',{className:'barrier-shop-grid'},visible.map(shop=>{
      const record=reports.get(shop.id);
      return h('article',{key:shop.id,className:'barrier-shop-card'},h('div',{className:'feature-card-top'},h('span',{className:'feature-badge'},record?'주민 현장 기록':shop.visitGuide?'거리뷰 안내':'현장 기록 대기'),h('span',null,shop.district+' · '+shop.category)),
        h('h2',null,h('button',{type:'button',className:'barrier-shop-open','aria-haspopup':'dialog',onClick:()=>choose(shop.id)},shop.name)),h('p',{className:'feature-address'},shop.address||'주소 미등록'),
        h('dl',{className:'barrier-parking'},
          h('dt',null,'매장 주차 안내'),h('dd',null,shop.visitGuide?.parking||'공개 안내 없음')),
        shop.business?.directions && h('p',null,shop.business.directions),
        record&&h('dl',{className:'barrier-facts'},[['wheelchair','휠체어'],['threshold','문턱·계단'],['ramp','경사로'],['stroller','유아차']].map(([key,label])=>h('div',{key},h('dt',null,label),h('dd',null,valueFor(record,key))))),
        record&&h('p',{className:'evidence-date'},reportAge(record)),
        h(PlaceEvidence,{shop,compact:true}),
        h('button',{className:'button secondary entrance-card-action',type:'button','aria-haspopup':'dialog',onClick:()=>choose(shop.id)},shop.visitGuide?.photo?shop.name+' 사진·현장 기록 보기':shop.name+' 현장 기록 보기'));
    })),
    !visible.length&&h('div',{className:'activity-empty'},h('p',null,'이 조건으로 확인된 가게가 아직 없어요. 전체 가게에서 미확인 항목을 살펴보거나 현장 기록을 남겨주세요.'),h(Button,{variant:'secondary',onClick:()=>setFilter('all')},'전체 가게 보기')),
    selected&&h(BarrierShopDialog,{...props,key:selected.id,shop:selected,close:()=>setShopId(null)}));
}

export {BarrierFreePage};
