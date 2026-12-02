import { h, useState, useEffect, Button, Field } from '../shared/ui.js';
import { api } from '../shared/api.js';
import { dayKST } from '../shared/dates.js';
import { AccessReports } from './accessibility.js';
import { CouponWallet } from './coupons.js';
import { CouponLoopWallet } from './coupon-loop.js';
import { ShopArt } from './shops.js';

const activityViews = [
  ['saved','저장한 가게'],['visited','가본 가게'],['posts','내 추천글'],
  ['reports','내 제보'],['report','사진 제보'],['coupons','내 쿠폰']
];

function ActivityOverview(props) {
  const { shops, gems, session, onSignIn, busy, browseMap, selectShop, initialShopId='', initialView='saved' } = props;
  const [shopId,setShopId] = useState(initialShopId);
  const [view,setView] = useState(initialView);
  const [writing,setWriting] = useState(initialView==='report');
  const [ownAccess,setOwnAccess] = useState({userId:null,total:0,items:[],error:'',loading:false});
  const heading = React.useRef(null);
  const userId = session.user?.id;
  const savedIds = new Set((gems.cards||[]).filter(post=>post.saved).map(post=>post.shop_id));
  const visitedIds = new Set((gems.cards||[]).filter(post=>post.been).map(post=>post.shop_id));
  const savedShops = shops.filter(shop=>savedIds.has(shop.id));
  const visitedShops = shops.filter(shop=>visitedIds.has(shop.id));
  const ownPosts = gems.posts.filter(post=>post.mine);
  const selected = shops.find(shop=>String(shop.id)===shopId);
  const access = ownAccess.userId===userId ? ownAccess : {total:0,items:[],error:'',loading:!!userId};

  useEffect(()=>{
    setShopId(initialShopId);
    setView(initialView);
    setWriting(initialView==='report');
  },[initialShopId,initialView]);

  useEffect(()=>{
    if(!userId)return;
    let active=true;
    setOwnAccess({userId,total:0,items:[],error:'',loading:true});
    api('/gems/access/mine').then(data=>{
      if(active)setOwnAccess({...data,userId,error:'',loading:false});
    }).catch(error=>{
      if(active)setOwnAccess({userId,total:0,items:[],error:error.message,loading:false});
    });
    return ()=>{active=false;};
  },[userId,gems.access]);

  function chooseView(next) {
    if(next==='report')setWriting(true);
    setView(next);
    heading.current?.focus({preventScroll:true});
  }
  function showReport(targetId,write=false) {
    setShopId(String(targetId));
    setWriting(write);
    setView('report');
    heading.current?.scrollIntoView({block:'start'});
  }
  function showShopList(items,emptyText) {
    if(!items.length)return h('div',{className:'activity-empty'},
      h('p',null,emptyText),
      h('h3',null,'먼저 둘러볼 가게'),
      h('div',{className:'activity-starters'},shops.filter(s=>s.visitGuide).map(s=>h('button',{type:'button',key:s.id,onClick:()=>selectShop(s)},
        h('small',null,s.district+' · '+s.category),h('strong',null,s.name),h('span',null,s.visitGuide.highlight)))),
      h(Button,{variant:'secondary',onClick:browseMap},'지도에서 위치 보기'));
    return h('div',{className:'activity-shop-grid'},items.map(shop=>{
      const photo=gems.posts.find(post=>post.shop_id===shop.id&&post.photo)?.photo;
      return h('button',{key:shop.id,type:'button',className:'activity-shop-card',onClick:()=>selectShop(shop)},
        photo?h('img',{src:photo,alt:shop.name+' 추천 사진',loading:'lazy'}):h(ShopArt,{shop}),
        h('span',null,h('small',null,shop.district+' · '+shop.category),h('strong',null,shop.name)));
    }));
  }
  const metrics=[
    ['saved','저장한 가게',savedShops.length,'곳'],
    ['visited','가본 가게',visitedShops.length,'곳'],
    ['posts','내 추천글',ownPosts.length,'개'],
    ['reports','내 제보',access.loading?'…':access.total,'건']
  ];
  const shopOption=shop=>h('option',{key:shop.id,value:shop.id},shop.name+' · '+shop.district);

  return h('div',{className:'activity-dashboard'},
    h('section',{className:'activity-profile'},
      h('div',null,h('p',{className:'activity-profile-label'},'나의 동네 기록'),
        h('h2',null,session.user?session.user.name+'님의 발견':'나만의 동네를 모아보세요'),
        h('p',null,'저장한 가게와 남긴 이야기를 한곳에서 다시 만나보세요.')),
      h(Button,{onClick:()=>chooseView('report'),variant:'secondary'},'입구·가는 길 사진 제보')),
    h('div',{className:'activity-metrics'},metrics.map(([key,label,count,unit])=>
      h('button',{key,type:'button','aria-pressed':view===key,onClick:()=>chooseView(key)},
        h('span',null,label),h('strong',null,count,h('small',null,' '+unit))))),
    h('div',{className:'activity-view-tabs',role:'group','aria-label':'나의 기록 선택'},
      activityViews.map(([key,label])=>h('button',{key,type:'button','aria-pressed':view===key,onClick:()=>chooseView(key)},label))),
    h('section',{className:'activity-content'},
      h('h2',{ref:heading,tabIndex:-1},activityViews.find(([key])=>key===view)[1]),
      view==='saved'&&showShopList(savedShops,'가보고 싶은 가게를 저장하면 여기에 모여요.'),
      view==='visited'&&showShopList(visitedShops,'추천글에서 ‘저도 가봤어요’를 누른 가게가 여기에 모여요.'),
      view==='posts'&&(ownPosts.length
        ? h('div',{className:'activity-record-list'},ownPosts.map(post=>{
          const shop=shops.find(item=>item.id===post.shop_id);
          return h('article',{key:post.id},h('small',null,shop?.name || '가게 정보 없음'),
            h('h3',null,post.headline),h('p',null,post.reason),
            shop&&h(Button,{variant:'text',onClick:()=>selectShop(shop)},'가게 상세에서 수정·삭제'));
        }))
        : h('div',{className:'activity-empty'},h('p',null,'직접 추천한 가게의 이야기를 모아볼 수 있어요.'),
          h(Button,{variant:'secondary',onClick:browseMap},'추천할 가게 찾아보기'))),
      view==='reports'&&h(React.Fragment,null,
        !userId&&h(Button,{onClick:onSignIn,disabled:busy},'로그인하고 내 제보 보기'),
        access.loading&&h('p',{role:'status'},'내 제보를 불러오는 중이에요.'),
        access.error&&h('p',{role:'alert'},access.error),
        userId&&!access.loading&&!access.error&&!access.items.length&&h('div',{className:'activity-empty'},
          h('p',null,'아직 남긴 제보가 없어요. 직접 확인한 입구나 오는 길 사진을 올려보세요.'),
          h(Button,{variant:'secondary',onClick:()=>chooseView('report')},'첫 사진 제보하기')),
        h('div',{className:'activity-record-list'},access.items.map(record=>{
          const shop=shops.find(item=>item.id===record.shop_id);
          return h('article',{key:record.id},h('h3',null,shop?.name || '가게 정보 없음'),
            h('p',null,'현장 확인일 '+(record.observed_on || '기록 없음')),
            h('p',null,record.details.routeCondition || record.details.threshold || '입구 제보'),
            h('small',null,'등록일 '+dayKST(record.created_at)+' · 추가 확인 '+record.checks+'건'),
            shop&&h(Button,{variant:'text',onClick:()=>showReport(shop.id)},'사진과 전체 기록 보기'));
        })),
        access.total>access.items.length&&h('p',null,'최근 제보 '+access.items.length+'건을 표시합니다.')),
      view==='report'&&h('div',{className:'activity-visit'},
        h('div',{className:'activity-report-intro'},h('p',{className:'activity-profile-label'},'함께 남기는 방문 정보'),
          h('h3',null,'가는 길과 입구를 직접 확인해 주세요.'),
          h('p',null,'사진과 확인 날짜가 있는 현장 기록은 다음 방문자에게 도움이 됩니다. 직접 확인한 항목만 선택하고, 모르는 내용은 그대로 남겨주세요.')),
        h(Field,{label:'제보할 가게'},h('select',{value:shopId,onChange:event=>setShopId(event.target.value)},
          h('option',{value:''},'가게를 선택해 주세요'),
          savedShops.length>0&&h('optgroup',{label:'저장한 가게'},savedShops.map(shopOption)),
          h('optgroup',{label:'등록된 가게'},shops.filter(shop=>!savedIds.has(shop.id)).map(shopOption)))),
        selected?h(AccessReports,{...props,key:selected.id+'-'+writing,shop:selected,embedded:true,startWriting:writing})
          : h('div',{className:'activity-empty'},h('p',null,'가게를 고르면 사진 제보 양식이 열립니다.'),
            h(Button,{variant:'text',onClick:browseMap},'지도에서 가게 찾아보기'))),
      view==='coupons'&&h(React.Fragment,null,h(CouponLoopWallet,props),h('h3',null,'실제 매장 제휴 쿠폰'),h(CouponWallet,{
        key:userId,session,onSignIn,busy,onBrowse:browseMap,onVisit:showReport,hideHeading:true,
        shopIds:new Set(shops.map(shop=>shop.id))
      }))));
}

export {ActivityOverview};
