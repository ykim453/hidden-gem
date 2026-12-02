import { h, useState, Button, Field, inputField, options } from "../shared/ui.js";
import { readPhoto, PhotoField } from "../shared/photos.js";
import { api } from "../shared/api.js";
import { ClaimShop } from "./shop-claims.js";
import {categories} from "./shops.js";
import { accessFields, AccessReports } from "./accessibility.js";
import { PartnerCoupons } from "./coupons.js";
import { DiscoveryCover } from "./discovery-cover.js";
import { ShopLocation } from "./shop-location.js";
import {VisitGuide} from './discovery-guide.js';
import { ShopSummary, RelatedShops } from './shop-guide.js';
import { shopLocation } from '../shared/shop-location.js';
import { useEditorialMotion } from './editorial-motion.js';
import { ShopBusinessInfo, ShopMenu, ShopInformationEditor } from './shop-information.js';
import { Participation } from './participation.js';

function RecommendationForm({shops,shop,post,onWrite,refreshGems,refreshShops,close,busy}){
  const [choice,setChoice]=useState(String(shop?.id||shops[0]?.id||'new'));
  async function save(e){
    e.preventDefault(); const data=new FormData(e.currentTarget);
    onWrite(async()=>{
      const body=Object.fromEntries(data);delete body.file;
      body.shopId=Number(choice);body.id=post?.id;body.photo=await readPhoto(data.get('file'))||post?.photo||'';
      await api('/gems/post',body);await Promise.all([refreshShops(),refreshGems()]);close();
    });
  }
  return h('form',{className:'gem-form',onSubmit:save},h('h2',null,post?'내 추천 수정':'가게 추천하기'),
    !post && h(Field,{label:'추천할 가게'},h('select',{value:choice,onChange:e=>setChoice(e.target.value)},
      shops.map(s=>h('option',{key:s.id,value:s.id},s.district+' · '+s.name)),h('option',{value:'new'},'새 가게 등록'))),
    !post && choice==='new' && h(React.Fragment,null,inputField('가게 이름','name',60),inputField('동네','district',32),inputField('주소','address',90),h(Field,{label:'업종'},h('select',{name:'category'},options(categories)))),
    inputField('한 줄 추천','headline',65,post?.headline),inputField('왜 숨은 보석인가요?','reason',500,post?.reason,true),
    h(PhotoField),h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'추천 저장'),h(Button,{variant:'secondary',onClick:close},'닫기')));
}
function ReactionButton({p,onWrite,refreshGems,busy,kind,label,pressed,className='react-chip',accessibleLabel}){
  return h('button',{className,type:'button',disabled:busy,'aria-pressed':!!pressed,'aria-label':accessibleLabel,onClick:()=>onWrite(async()=>{
    await api(p.shop_card?'/gems/shop/react':'/gems/react',p.shop_card
      ?{shopId:p.shop_id,kind,on:!pressed}:{id:p.id,kind,on:!pressed});
    await refreshGems();
  })},label);
}
function ReactionButtons({p,hideSave=false,...props}){
  return h('div',{className:'gem-actions'},
    hideSave && h('span', {className:'story-save-count'}, '가보고 싶어요 '+p.want),
    !hideSave && h(ReactionButton,{...props,p,kind:'want',label:'가보고 싶어요 '+p.want,pressed:p.saved}),
    h(ReactionButton,{...props,p,kind:'visited',label:'저도 가봤어요 '+p.visited,pressed:p.been}));
}
function DiscoveryFeed(props){
  const {gems,shops,selectShop,onWrite}=props;
  const [filter,setFilter]=useState('전체'),[district,setDistrict]=useState(''),[category,setCategory]=useState(''),[query,setQuery]=useState(''),[form,setForm]=useState(false);
  const [condition,setCondition]=useState('');
  const motionRoot=React.useRef(null);
  const [motionPreference,setMotionPreference]=useState(null);
  const [reducedMotion,setReducedMotion]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  React.useEffect(()=>{
    const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setReducedMotion(preference.matches);
    preference.addEventListener('change',update);
    return ()=>preference.removeEventListener('change',update);
  },[]);
  const motionPaused=motionPreference===false||(motionPreference===null&&reducedMotion);
  const forceMotion=motionPreference===true;
  useEditorialMotion(motionRoot,{active:props.active!==false,paused:motionPaused,forceMotion});
  const feedHeading=React.useRef(null);
  function browseRecommendations(){
    feedHeading.current.focus({preventScroll:true});
    feedHeading.current.scrollIntoView({block:'start'});
  }
  function resetFilters(){setFilter('전체');setDistrict('');setCategory('');setQuery('');setCondition('');}
  function openRecommendation(){
    onWrite(async()=>{setForm(true);requestAnimationFrame(()=>{
      const target=motionRoot.current?.querySelector('.gem-form');
      target?.scrollIntoView({block:'start',behavior:'smooth'});
      target?.querySelector('select,input')?.focus({preventScroll:true});
    });});
  }
  const notes=gems.access||[];
  const store=id=>shops.find(s=>s.id===id);
  const normalizedQuery=query.trim().toLowerCase();
  const posts=(gems.cards||[]).filter(p=>store(p.shop_id) && (!district || store(p.shop_id).district===district) &&
    (!category || store(p.shop_id).category===category) &&
    (!normalizedQuery || [store(p.shop_id).name,store(p.shop_id).district,store(p.shop_id).category,store(p.shop_id).description,...(store(p.shop_id).business?.menu||[]).map(item=>item.name),...gems.posts.filter(post=>post.shop_id===p.shop_id).flatMap(post=>[post.headline,post.reason])].some(value=>String(value||'').toLowerCase().includes(normalizedQuery))) &&
    (filter!=='저장한 곳'||p.saved) && (!condition||notes.some(r=>r.shop_id===p.shop_id && Object.values(r.details).includes(condition))));
  if(filter==='관심순') posts.sort((a,b)=>b.want-a.want);
  return h('section',{className:'discovery neighborhood-gazette',ref:motionRoot},
    h(DiscoveryCover,{gems,shops,selectShop,onBrowse:browseRecommendations,onMap:props.browseMap,active:props.active,paused:motionPaused,forceMotion,onToggleMotion:()=>setMotionPreference(motionPaused)}),
    h('div',{className:'gazette-feed-heading directory-heading'},
      h('div',null,h('h2',{ref:feedHeading,tabIndex:-1},'어디에 들를까요?')),
      h('div',{className:'directory-actions'},props.browseShops&&h(Button,{variant:'text',onClick:props.browseShops},'가게 목록'),h(Button,{variant:'secondary',onClick:openRecommendation},'가게 추천하기'))),
    form && h(RecommendationForm,{...props,close:()=>setForm(false)}),
    h('div',{className:'feed-tools'},
      h('label',{className:'directory-search'},h('span',null,'검색'),h('input',{type:'search',value:query,placeholder:'가게, 동네, 메뉴 검색',onChange:e=>setQuery(e.target.value)})),
      h('div',{className:'directory-choices',role:'group','aria-label':'방문 목적별 가게'},[['','모든 업종'],['음식점','식사'],['카페','커피'],['옷수선','수선'],['책방','책']].map(([key,label])=>h('button',{key,type:'button','aria-pressed':category===key,onClick:()=>setCategory(key)},label))),
      h('div',{className:'gem-actions filters-row'},['전체','관심순','저장한 곳'].map(v=>h('button',{className:'react-chip',key:v,'aria-pressed':v===filter,onClick:()=>setFilter(v)},v))),
      h('details',{className:'filter-menu'},h('summary',null,district||category||condition||query?'필터 적용 중':'동네·업종·접근성'),
        h('div',{className:'filter-fields'},
          h(Field,{label:'동네'},h('select',{value:district,onChange:e=>setDistrict(e.target.value)},h('option',{value:''},'전체 동네'),options([...new Set(shops.map(s=>s.district))]))),
          h(Field,{label:'업종'},h('select',{value:category,onChange:e=>setCategory(e.target.value)},h('option',{value:''},'전체 업종'),options([...new Set(shops.map(s=>s.category))]))),
          h(Field,{label:'접근성 조건'},h('select',{value:condition,onChange:e=>setCondition(e.target.value)},h('option',{value:''},'모든 조건'),options([...new Set(accessFields.flatMap(f=>f[2]).filter(v=>v!=='모름'))])))))),
    h('div',{className:'feed-selection-note'},
      h('p',null,[district,category,condition,query.trim()&&'“'+query.trim()+'” 검색',filter!=='전체'&&filter].filter(Boolean).join(' · ') || '동네의 모든 발견',h('span',null,'가게 '+posts.length+'곳')),
      (district||category||condition||query||filter!=='전체')&&h('button',{type:'button',onClick:resetFilters},'전체 추천으로 돌아가기')),
    h('div',{className:'gem-grid gazette-grid journal-grid'},posts.map(p=>{const s=store(p.shop_id);return h('article',{className:'gem-card journal-card '+(s.theme||'general'),key:p.id},
      h('button',{className:'story-link',onClick:()=>selectShop(s)},
        p.photo&&h('div',{className:'story-photo'},h('img',{src:p.photo,alt:s.name+' 추천 사진',loading:'lazy'})),
        h('div',{className:'story-content'},h('span',{className:'meta'},s.district+' · '+s.category),shopLocation(s).sample&&h('span',{className:'sample-badge'},'시연용'),h('h3',null,s.name),
          s.visitGuide&&h('p',{className:'journal-highlight'},s.visitGuide.highlight),
          !p.catalog_post&&h('p',{className:'story-quote'},'“'+p.headline+'”'),h('p',{className:'story-reason'},p.catalog_post?s.description||p.reason:p.reason),
          s.visitGuide&&h('dl',{className:'journal-facts'},
            h('div',null,h('dt',null,'찾아가기'),h('dd',null,s.business?.directions||s.address)),
            h('div',null,h('dt',null,'방문 시간'),h('dd',null,s.business?.hours||'영업시간 공개 안내 없음'))),
          h('small',null,p.catalog_post?'공개 가게 소개 · 네이버 지도':(p.owner_post?'점주 소개 · ':'추천 · ')+p.nickname),
          h('small',{className:'story-recommendation-count'},'주민 추천 '+p.recommendation_count+'개 · 상세에서 모두 보기'),
          notes.some(n=>n.shop_id===s.id)&&h('strong',{className:'gem-label'},'접근성 사진 제보'),
          gems.demoCouponOffers?.some(offer=>offer.sourceId===s.id)&&h('strong',{className:'gem-label'},'시연용 순환 쿠폰'),
          gems.partners.some(pair=>[pair.sender,pair.receiver].includes(s.id))&&h('strong',{className:'gem-label'},'이웃가게 제휴 중'))),
      h(ReactionButton,{...props,p,kind:'want',className:'story-save',label:p.saved?'저장됨':'저장',pressed:p.saved,
        accessibleLabel:s.name+(p.saved?' 추천 저장 취소':' 추천 저장')}),
      h(ReactionButtons,{...props,p,hideSave:true}));})),
    !posts.length&&h('p',{className:'empty'},filter==='저장한 곳'?'‘가보고 싶어요’를 누른 추천글이 여기에 모여요.':'이 조건에 맞는 추천글이 아직 없어요.'),
    h(Participation,{onRecommend:openRecommendation,onReport:()=>props.openAccessReport('')}),
    h(VisitGuide,{onBrowse:browseRecommendations,onMap:props.browseMap}));
}
function GemProfile(props){
  const {shop,gems,onBack,onWrite,refreshGems}=props;
  const [edit,setEdit]=useState(null);
  const partnerCount=gems.partners.filter(pair=>pair.sender===shop.id || pair.receiver===shop.id).length+
    (gems.demoCouponOffers?.filter(offer=>offer.sourceId===shop.id).length||0);
  function showCoupons(){
    const panel=document.getElementById('neighbor-coupons');
    if(panel){
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    }
  }
  function showLocation(){
    const panel=document.getElementById('shop-location');
    if(panel){panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});}
  }
  return h('section',{className:'gem-profile'},h(Button,{variant:'text',onClick:onBack},'목록으로'),h('p',{className:'eyebrow'},shop.district+' · '+shop.category),h('h1',null,shop.name),
    h('div',{className:'shop-visit-links'},
      h('p',{className:'muted'},shop.address||shop.description),
      h('button',{type:'button',className:'coupon-shortcut','aria-controls':'shop-location',onClick:showLocation},'위치 보기'),
      partnerCount>0 && h('button',{type:'button',className:'coupon-shortcut','aria-controls':'neighbor-coupons',onClick:showCoupons},
        '옆가게 쿠폰 '+partnerCount+'곳',h('span',{'aria-hidden':true},'↓'))),
    h(ShopSummary,{shop,gems}),
    h(ShopBusinessInfo,{shop}),h(ShopMenu,{shop}),h(ShopInformationEditor,props),
    h(AccessReports,props),
    h(PartnerCoupons,props),
    h(ShopLocation,{shop}),
    h('h2',null,'주민의 추천'),
    gems.posts.filter(p=>p.shop_id===shop.id&&!p.catalog_post).map(p=>h('article',{className:'gem-note',key:p.id},p.photo&&h('img',{className:'note-img',src:p.photo,alt:shop.name+' 추천 사진'}),
      h('h3',null,p.headline),h('p',null,p.reason),h('small',null,(p.owner_post?'점주 소개 · ':'추천 · ')+p.nickname),h(ReactionButtons,{...props,p}),
      !!p.mine && h('div',{className:'gem-actions'},h(Button,{variant:'text',onClick:()=>setEdit(p)},'수정'),h(Button,{variant:'text',onClick:()=>onWrite(async()=>{
        if(window.confirm('내 추천글을 삭제할까요?')){await api('/gems/remove',{id:p.id});await refreshGems();}
      })},'삭제')))),
    h(Button,{variant:'secondary',onClick:()=>onWrite(async()=>setEdit({}))},'이 가게 추천하기'),
    edit && h(RecommendationForm,{...props,post:edit.id?edit:null,close:()=>setEdit(null)}),
    h(ClaimShop,props),h(RelatedShops,props));
}

export { DiscoveryFeed, GemProfile };
