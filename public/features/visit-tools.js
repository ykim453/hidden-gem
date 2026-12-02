import {h,useState,Button} from '../shared/ui.js';
import {AccessReports,accessFields,facilityFields,accessValue as valueFor} from './accessibility.js';
import {CouponLoopWallet} from './coupon-loop.js';
import {PlaceEvidence} from './place-evidence.js';
import {EntrancePhoto} from './entrance-photo.js';

const featuredShopIds=[2026951475,2091688571,1418825189,1732008617];
const facilityLabels=[...accessFields,...facilityFields].map(([key,label])=>[key,label]);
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
  const {shops,gems,selectShop}=props;
  const catalog=featuredShopIds.map(id=>shops.find(s=>s.id===id)).filter(Boolean);
  const [filter,setFilter]=useState('all'),[shopId,setShopId]=useState(null);
  const selected=catalog.find(s=>s.id===shopId);
  const reports=new Map((gems.access||[]).map(r=>[r.shop_id,r]));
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
      h('h1',null,'배리어프리'),h('p',null,'오는 길부터 입구와 주문까지. 네 가게의 현장 기록을 비교하고, 직접 확인한 모습을 남겨주세요.')),
    h('div',{className:'feature-stat-row'},
      h('p',null,h('strong',null,catalog.length),'개 가게'),
      h('p',null,h('strong',null,catalog.filter(s=>reports.has(s.id)).length),'곳 현장 기록'),
      h('p',null,h('strong',null,catalog.filter(s=>s.visitGuide).length),'곳 거리뷰 안내')),
    h('p',{className:'feature-context'},'거리뷰에는 촬영 당시의 입구가 보입니다. 휠체어 혼자 진입·경사로·유아차 필터는 주민이 직접 확인한 항목을 기준으로 합니다.'),
    h('div',{className:'feature-filters',role:'group','aria-label':'접근성 조건'},filters.map(([key,label])=>h('button',{key,type:'button','aria-pressed':filter===key,onClick:()=>setFilter(key)},label))),
    h('p',{className:'feature-result-count',role:'status'},visible.length+'개 가게 · '+filters.find(f=>f[0]===filter)[1]),
    h('div',{className:'barrier-shop-grid'},visible.map(shop=>{
      const record=reports.get(shop.id);
      return h('article',{key:shop.id,className:'barrier-shop-card'},h('div',{className:'feature-card-top'},h('span',{className:'feature-badge'},record?'주민 현장 기록':shop.visitGuide?'거리뷰 안내':'현장 기록 대기'),h('span',null,shop.district+' · '+shop.category)),
        h('h2',null,h('button',{type:'button',className:'barrier-shop-open','aria-haspopup':'dialog',onClick:()=>choose(shop.id)},shop.name)),h('p',{className:'feature-address'},shop.address||'주소 미등록'),
        h('p',null,shop.business?.directions),
        record&&h('dl',{className:'barrier-facts'},[['wheelchair','휠체어'],['threshold','문턱·계단'],['ramp','경사로'],['stroller','유아차']].map(([key,label])=>h('div',{key},h('dt',null,label),h('dd',null,valueFor(record,key))))),
        record&&h('p',{className:'evidence-date'},reportAge(record)),
        h(PlaceEvidence,{shop,compact:true}),
        h('button',{className:'button secondary entrance-card-action',type:'button','aria-haspopup':'dialog',onClick:()=>choose(shop.id)},shop.visitGuide?.photo?shop.name+' 사진·현장 기록 보기':shop.name+' 현장 기록 보기'));
    })),
    !visible.length&&h('div',{className:'activity-empty'},h('p',null,'이 조건으로 확인된 가게가 아직 없어요. 전체 가게에서 미확인 항목을 살펴보거나 현장 기록을 남겨주세요.'),h(Button,{variant:'secondary',onClick:()=>setFilter('all')},'전체 가게 보기')),
    h('section',{className:'feature-comparison'},h('h2',null,'네 가게 방문 정보 비교'),h('p',null,'공개 자료에서 확인한 도착 지점과 주차 안내입니다. 현장 제보가 들어오면 시설별 비교도 함께 표시됩니다.'),
      h('div',{className:'feature-table-scroll',role:'region','aria-label':'네 가게 접근성 비교표',tabIndex:0},h('table',null,
        h('caption',{className:'sr-only'},'네 가게의 공개 방문 정보와 주민 현장 기록'),
        h('thead',null,h('tr',null,h('th',{scope:'col'},'확인 항목'),catalog.map(s=>h('th',{key:s.id,scope:'col'},h('button',{type:'button',onClick:()=>choose(s.id)},s.name))))),
        h('tbody',null,
          [['도착 지점',s=>s.address],['매장 주차 안내',s=>s.visitGuide?.parking||'공개 안내 없음'],['거리뷰 촬영',s=>s.visitGuide?.filmed||'자료 없음']].map(([label,read])=>h('tr',{key:label},h('th',{scope:'row'},label),catalog.map(s=>h('td',{key:s.id},read(s))))),
          catalog.some(s=>reports.has(s.id))&&h(React.Fragment,null,facilityLabels.map(([key,label])=>h('tr',{key},h('th',{scope:'row'},label),catalog.map(s=>h('td',{key:s.id},valueFor(reports.get(s.id),key))))),
          h('tr',null,h('th',{scope:'row'},'문 통과 폭'),catalog.map(s=>h('td',{key:s.id},reports.get(s.id)?.details.doorWidth?reports.get(s.id).details.doorWidth+'cm':'미측정'))),
          h('tr',null,h('th',{scope:'row'},'확인한 오는 길'),catalog.map(s=>h('td',{key:s.id},reports.get(s.id)?.details.routeCondition||'미확인'))),
          h('tr',null,h('th',{scope:'row'},'현장 확인일'),catalog.map(s=>h('td',{key:s.id},reports.get(s.id)?.observed_on||'기록 없음')))))))),
    selected&&h(BarrierShopDialog,{...props,key:selected.id,shop:selected,close:()=>setShopId(null)}));
}

function NeighborPage(props){
  const offers=props.gems.demoCouponOffers||[],catalog=new Map(props.shops.map(s=>[s.id,s]));
  const wallet=React.useRef(null),[sourceId,setSourceId]=useState(null);
  return h('section',{className:'gem-profile activity-page feature-page neighbor-page'},
    h('header',{className:'feature-intro'},h('p',{className:'feature-kicker'},'좋은 방문이 다음 방문으로'),h('h1',null,'옆가게'),
      h('p',null,'한 가게에서 발견한 즐거움을 옆가게로. 다른 가게에서 구매를 확인하면 처음 가게의 재방문 쿠폰이 돌아옵니다.')),
    h('p',{className:'feature-context'},'네 곳의 실제 가게 정보로 쿠폰 흐름을 체험하는 시연입니다. 서로 다른 지역을 포함하며, 실제 할인 약정이나 도보 이동 코스는 아닙니다.'),
    h('div',{className:'neighbor-pair-grid'},offers.map(o=>h('article',{key:o.sourceId,className:'neighbor-pair-card'},
      h('div',{className:'feature-card-top'},h('span',{className:'feature-badge'},'시연 연결'),h('span',null,catalog.get(o.sourceId)?.category+' · '+catalog.get(o.targetId)?.category)),
      h('h2',null,o.sourceName,h('span',null,'다음 방문은 '+o.targetName)),
      h('p',null,(catalog.get(o.sourceId)?.district||'')+' / '+(catalog.get(o.targetId)?.district||'')),
      h('dl',{className:'neighbor-benefits'},h('div',null,h('dt',null,'옆가게 방문 할인'),h('dd',null,o.discountAmount.toLocaleString('ko-KR')+'원')),
        h('div',null,h('dt',null,o.sourceName+' 재방문 할인'),h('dd',null,o.returnDiscountAmount.toLocaleString('ko-KR')+'원'))),
      h('p',{className:'feature-terms'},o.targetName+'에서 '+o.minSpend.toLocaleString('ko-KR')+'원 이상 구매 시 '+(o.minSpend-o.discountAmount).toLocaleString('ko-KR')+'원부터 결제. '+o.sourceName+' 재방문 조건은 '+o.returnMinSpend.toLocaleString('ko-KR')+'원 이상입니다. 각 쿠폰은 발급 후 '+o.validDays+'일간 1회 사용할 수 있어요.'),
      h('div',{className:'feature-actions'},h(Button,{variant:'secondary',onClick:()=>props.selectShop(catalog.get(o.targetId))},o.targetName+' 정보'),
        h(Button,{variant:'text',onClick:()=>{setSourceId(o.sourceId);wallet.current?.focus({preventScroll:true});wallet.current?.scrollIntoView({block:'start',behavior:'smooth'});}},o.sourceName+'에서 쿠폰 시작'))))),
    h('section',{className:'activity-content neighbor-wallet',ref:wallet,tabIndex:-1,'aria-label':'옆가게 쿠폰 이용'},h(CouponLoopWallet,{...props,focusSourceId:sourceId,openWallet:()=>wallet.current?.focus({preventScroll:true})})));
}
export {BarrierFreePage,NeighborPage};
