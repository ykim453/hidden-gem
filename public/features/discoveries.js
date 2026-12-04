import { h, useState, Button, Field, inputField, options } from "../shared/ui.js";
import { readPhoto, PhotoField } from "../shared/photos.js";
import { api } from "../shared/api.js";
import { AddressSearchField } from "../shared/address-search.js";
import { ClaimShop } from "./shop-claims.js";
import {categories} from "./shops.js";
import { AccessReports, accessValue } from "./accessibility.js";
import { PartnerCoupons, partnerOffers } from "./coupons.js";
import { DiscoveryCover } from "./discovery-cover.js";
import { ShopLocation } from "./shop-location.js";
import {VisitGuide} from './discovery-guide.js';
import { ShopSummary, RelatedShops } from './shop-guide.js';
import { useEditorialMotion } from './editorial-motion.js';
import { ShopBusinessInfo, ShopMenu, ShopInformationEditor } from './shop-information.js';
import { Participation } from './participation.js';

function RecommendationForm({shops,shop,post,onWrite,refreshGems,refreshShops,close,busy}){
  const fixedShop = shop || null;
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [baseAddress, setBaseAddress] = useState('');
  const [detailAddress, setDetailAddress] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [formError, setFormError] = useState('');

  const fullAddress = [baseAddress.trim(), detailAddress.trim()].filter(Boolean).join(' ').slice(0, 160);
  const matchedShop = !post && !fixedShop && name.trim() && district.trim()
    ? shops.find(s => s.name.trim() === name.trim() && s.district.trim() === district.trim())
    : null;

  async function save(e){
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!post && !fixedShop) {
      if (!fullAddress) { setFormError('주소 검색 버튼으로 가게 주소를 먼저 선택해 주세요.'); return; }
      if (!name.trim() || !district.trim()) { setFormError('가게 이름과 동네를 입력해 주세요.'); return; }
    }
    setFormError('');
    onWrite(async()=>{
      const body = {
        id: post?.id,
        headline: String(data.get('headline') || ''),
        reason: String(data.get('reason') || ''),
        photo: await readPhoto(data.get('file')) || post?.photo || ''
      };
      if (!post) {
        if (fixedShop) {
          body.shopId = fixedShop.id;
        } else if (matchedShop) {
          body.shopId = matchedShop.id;
        } else {
          body.name = name.trim();
          body.district = district.trim();
          body.address = fullAddress;
          body.category = category;
        }
      }
      await api('/gems/post', body);
      await Promise.all([refreshShops(), refreshGems()]);
      close();
    });
  }

  return h('form',{className:'gem-form',onSubmit:save},
    h('h2',null,post?'내 추천 수정':'가게 추천하기'),
    !post && fixedShop && h('p', {className:'recommend-target-chip'},
      h('span', null, '추천할 가게'),
      h('strong', null, fixedShop.district + ' · ' + fixedShop.name)),
    !post && !fixedShop && h(React.Fragment, null,
      h(AddressSearchField, {
        baseAddress, detailAddress, disabled: busy,
        onSelectAddress: ({ address, district: foundDistrict }) => {
          setBaseAddress(address);
          if (foundDistrict) setDistrict(foundDistrict);
          setFormError('');
        },
        onBaseAddressChange: value => { setBaseAddress(value); setFormError(''); },
        onDetailAddressChange: setDetailAddress
      }),
      h('div', { className: 'recommend-shop-grid' },
        h(Field, { label: '가게 이름' },
          h('input', {
            type: 'text', name: 'name', value: name, maxLength: 60, required: true,
            placeholder: '예: 전야제, 모퉁이 로스터스',
            onChange: e => setName(e.target.value)
          })),
        h(Field, { label: '동네' },
          h('input', {
            type: 'text', name: 'district', value: district, maxLength: 32, required: true,
            placeholder: '주소 검색 시 자동 입력돼요',
            onChange: e => setDistrict(e.target.value)
          })),
        h(Field, { label: '업종' },
          h('select', { name: 'category', value: category, onChange: e => setCategory(e.target.value) }, options(categories)))),
      matchedShop && h('p', { className: 'address-match-note', role: 'status' },
        '이미 등록된 ‘' + matchedShop.name + ' (' + matchedShop.district + ')’ 가게가 있어요. 저장하면 해당 가게에 새 추천글이 추가돼요.')),
    formError && h('p', { className: 'alert error', role: 'alert' }, formError),
    inputField('한 줄 추천','headline',65,post?.headline),
    inputField('왜 숨은 보석인가요?','reason',500,post?.reason,true),
    h(PhotoField),
    h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'추천 저장'),h(Button,{variant:'secondary',onClick:close},'닫기')));
}
function ReactionButton({p,onWrite,refreshGems,busy,kind,label,pressed}){
  return h('button',{className:'react-chip',type:'button',disabled:busy,'aria-pressed':!!pressed,onClick:()=>onWrite(async()=>{
    await api(p.shop_card?'/gems/shop/react':'/gems/react',p.shop_card
      ?{shopId:p.shop_id,kind,on:!pressed}:{id:p.id,kind,on:!pressed});
    await refreshGems();
  })},label);
}
function ReactionButtons({p,...props}){
  return h('div',{className:'gem-actions'},
    h(ReactionButton,{...props,p,kind:'want',label:'가보고 싶어요 '+p.want,pressed:p.saved}),
    h(ReactionButton,{...props,p,kind:'visited',label:'저도 가봤어요 '+p.visited,pressed:p.been}));
}
const photoThemes = {
  '음식점': {image:'editorial-jeon.jpg', alt:'철판 위에서 노릇하게 익는 전'},
  '옷수선': {image:'atelier.jpg', alt:'수선 작업대 위의 재봉틀과 옷감'},
  '책방': {image:'bookshop.jpg', alt:'책이 빼곡하게 꽂힌 동네 서가'},
  '카페': {image:'editorial-coffee.jpg', alt:'드리퍼에 물을 붓는 바리스타의 손'},
  '공방': {image:'atelier.jpg', alt:'작업대 위의 공방 도구'},
  '꽃집': {image:'journal-lane.jpg', alt:'햇살이 드는 동네 골목'}
};
const accessFilterOptions = [
  ['all','접근성 전체'],
  ['reported','현장 기록 있음'],
  ['wheelchair','휠체어 혼자 진입'],
  ['ramp','경사로 있음'],
  ['stroller','유아차 진입']
];

function DiscoveryCard({shop, post, accessReport, partnerCount, featured=false, selectShop, onWrite, refreshGems, busy}) {
  const theme = photoThemes[shop.category] || {image:'alley-cover.jpg', alt:'저녁의 동네 골목'};
  const storefront = shop.visitGuide?.photo?.localUrl || '';
  const [failed, setFailed] = useState(() => new Set());
  const candidates = [
    post.photo && {src: post.photo, alt: shop.name + ' 주민 추천 사진', credit: ''},
    storefront && {src: storefront, alt: shop.visitGuide.photo.alt || shop.name + ' 입구 사진', credit: '© NAVER 거리뷰'},
    shop.photo && {src: shop.photo, alt: shop.photoAlt || shop.name + ' 대표 이미지', credit: shop.photoCredit || ''},
    {src: '/images/' + theme.image, alt: '업종 이미지 · ' + theme.alt, credit: ''}
  ].filter(Boolean);
  const image = candidates.find(item => !failed.has(item.src)) || candidates[candidates.length - 1];
  const hasResidentRec = post.recommendation_count > 0;
  const quote = hasResidentRec ? post.headline : (shop.visitGuide?.highlight || shop.description || post.reason);

  return h('article', {className:'discovery-card'+(featured?' is-featured':'')},
    h('button', {type:'button', className:'discovery-card-trigger', onClick:()=>selectShop(shop), 'aria-label':shop.name+' 상세 보기'},
      h('span', {className:'discovery-card-media'},
        h('img', {
          src: image.src, alt: image.alt, loading: featured ? 'eager' : 'lazy', decoding: 'async',
          onError: () => setFailed(prev => new Set([...prev, image.src]))
        }),
        featured && h('span', {className:'discovery-spotlight-tag'}, '이웃의 주목 가게'),
        image.credit && h('small', {className:'discovery-card-credit'}, image.credit)),
      h('span', {className:'discovery-card-body'},
        h('span', {className:'discovery-card-meta'}, shop.district + ' · ' + shop.category),
        h('strong', {className:'discovery-card-title'}, shop.name),
        quote && h('span', {className:'discovery-card-quote'}, quote),
        h('span', {className:'discovery-card-badges'},
          h('span', {className:'discovery-badge'}, hasResidentRec ? '주민 추천 ' + post.recommendation_count + '개' : '공개 가게 소개'),
          accessReport && h('span', {className:'discovery-badge access'}, '현장 접근성 확인'),
          partnerCount > 0 && h('span', {className:'discovery-badge coupon'}, '옆가게 쿠폰 ' + partnerCount + '곳')))),
    h('div', {className:'discovery-card-footer'},
      h(ReactionButtons, {p:post, onWrite, refreshGems, busy})));
}

function DiscoveryFeed(props){
  const {gems,shops,selectShop,onWrite,refreshGems,busy}=props;
  const [query,setQuery]=useState(''),[form,setForm]=useState(false);
  const [searchText,setSearchText]=useState('');
  const [category,setCategory]=useState('all');
  const [district,setDistrict]=useState('all');
  const [accessFilter,setAccessFilter]=useState('all');
  const [sortBy,setSortBy]=useState('recent');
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
    feedHeading.current?.focus({preventScroll:true});
    feedHeading.current?.scrollIntoView({block:'start'});
  }
  function showDirectory(term){
    setQuery(term);setSearchText(term);
    browseRecommendations();
  }
  function clearAllFilters(){
    setQuery('');setSearchText('');setCategory('all');setDistrict('all');setAccessFilter('all');setSortBy('recent');
  }
  function openRecommendation(){
    onWrite(async()=>{setForm(true);requestAnimationFrame(()=>{
      const target=motionRoot.current?.querySelector('.gem-form');
      target?.scrollIntoView({block:'start',behavior:'smooth'});
      target?.querySelector('select,input')?.focus({preventScroll:true});
    });});
  }
  const accessMap = new Map((gems.access||[]).map(r=>[r.shop_id,r]));
  const availableCategories = [...new Set(shops.map(s=>s.category).filter(Boolean))];
  const availableDistricts = [...new Set(shops.map(s=>s.district).filter(Boolean))];
  const normalizedQuery=query.trim().toLowerCase();
  const entries=[];
  for (const post of gems.cards||[]) {
    const shop=shops.find(item=>item.id===post.shop_id);
    if(!shop) continue;
    if(category!=='all' && shop.category!==category) continue;
    if(district!=='all' && shop.district!==district) continue;
    const accessReport = accessMap.get(shop.id);
    if(accessFilter==='reported' && !accessReport) continue;
    if(accessFilter==='wheelchair' && accessValue(accessReport,'wheelchair')!=='혼자 진입 가능') continue;
    if(accessFilter==='ramp' && accessValue(accessReport,'ramp')!=='경사로 있음') continue;
    if(accessFilter==='stroller' && accessValue(accessReport,'stroller')!=='유아차 진입 가능') continue;
    if(normalizedQuery) {
      const words=[shop.name, shop.district, shop.category, shop.address, shop.description,
        ...(shop.business?.menu||[]).map(item=>item.name),
        ...gems.posts.filter(item=>item.shop_id===shop.id).flatMap(item=>[item.headline,item.reason])];
      if(!words.some(word=>String(word||'').toLowerCase().includes(normalizedQuery))) continue;
    }
    entries.push({shop, post, accessReport, partnerCount: partnerOffers(gems, shops, shop).length});
  }
  if (sortBy === 'want') {
    entries.sort((a,b)=>(b.post.want - a.post.want) || (b.post.recommendation_count - a.post.recommendation_count));
  }
  const hasFilters = Boolean(normalizedQuery || category!=='all' || district!=='all' || accessFilter!=='all' || sortBy!=='recent');
  const partnerShopCount = shops.filter(shop => partnerOffers(gems, shops, shop).length > 0).length;

  return h('section',{className:'discovery neighborhood-gazette',ref:motionRoot},
    h(DiscoveryCover,{shops,selectShop,searchText,onSearchTextChange:setSearchText,onSearch:showDirectory,onBrowse:browseRecommendations,
      onDirectory:props.browseShops,onMap:props.browseMap,shopCount:shops.length,accessCount:accessMap.size,partnerCount:partnerShopCount,
      active:props.active,paused:motionPaused,forceMotion,onToggleMotion:()=>setMotionPreference(motionPaused)}),
    h('section',{className:'shop-collection discovery-directory',ref:feedHeading,tabIndex:-1,'aria-label':'동네 가게 추천 목록'},
      h('div',{className:'discovery-controls'},
        h('div',{className:'discovery-controls-head'},
          h('div',null,
            h('p',{className:'discovery-kicker'},'이웃이 추천한 동네 가게'),
            h('h2',null,'발견 피드 ',h('span',{className:'discovery-count',role:'status'},entries.length+'곳'))),
          h('div',{className:'discovery-controls-actions'},
            h(Button,{variant:'primary',onClick:openRecommendation,disabled:busy},'가게 추천하기'),
            props.browseShops && h(Button,{variant:'secondary',onClick:props.browseShops},'가게 찾기'))),
        h('div',{className:'discovery-category-chips',role:'group','aria-label':'업종 선택'},
          h('button',{type:'button','aria-pressed':category==='all',onClick:()=>setCategory('all')},'전체 업종'),
          availableCategories.map(item=>h('button',{key:item,type:'button','aria-pressed':category===item,onClick:()=>setCategory(item)},item))),
        h('div',{className:'discovery-filter-row'},
          h('label',null,h('span',null,'동네'),
            h('select',{value:district,onChange:e=>setDistrict(e.target.value)},
              h('option',{value:'all'},'전체 동네'),
              availableDistricts.map(item=>h('option',{key:item,value:item},item)))),
          h('label',null,h('span',null,'접근성'),
            h('select',{value:accessFilter,onChange:e=>setAccessFilter(e.target.value)},
              accessFilterOptions.map(([key,label])=>h('option',{key,value:key},label)))),
          h('label',null,h('span',null,'정렬'),
            h('select',{value:sortBy,onChange:e=>setSortBy(e.target.value)},
              h('option',{value:'recent'},'기본 추천순'),
              h('option',{value:'want'},'관심순 (가보고 싶어요)'))),
          hasFilters && h('button',{type:'button',className:'discovery-reset',onClick:clearAllFilters},'조건 초기화'))),
      entries.length > 0
        ? h('div',{className:'discovery-card-grid'},
            entries.map((entry,index)=>h(DiscoveryCard,{key:entry.shop.id,...entry,featured:index===0 && entries.length>=3,selectShop,onWrite,refreshGems,busy})))
        : h('div',{className:'collage-empty'},
            h('p',null,'선택한 조건에 맞는 가게가 아직 없어요. 조건을 초기화하거나 새 가게를 추천해 보세요.'),
            hasFilters && h(Button,{variant:'secondary',onClick:clearAllFilters},'조건 초기화'))),
    form && h(RecommendationForm,{...props,close:()=>setForm(false)}),
    h(Participation,{onRecommend:openRecommendation,onReport:()=>props.openAccessReport('')}),
    h(VisitGuide,{onBrowse:browseRecommendations,onMap:props.browseMap}));
}
function GemProfile(props){
  const {shop,gems,onBack,onWrite,refreshGems}=props;
  const [edit,setEdit]=useState(null);
  const shopCard=gems.cards?.find(card=>card.shop_id===shop.id);
  const partnerCount=partnerOffers(gems,props.shops,shop).length;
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
      h('button',{type:'button',className:'coupon-shortcut',onClick:()=>props.openWallet(shop.id)},'이 가게 쿠폰 보기'),
      partnerCount>0 && h('button',{type:'button',className:'coupon-shortcut','aria-controls':'neighbor-coupons',onClick:showCoupons},
        '옆가게 쿠폰 '+partnerCount+'곳')),
    h(ShopSummary,{shop,gems}),
    shopCard && h(ReactionButtons,{...props,p:shopCard}),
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
