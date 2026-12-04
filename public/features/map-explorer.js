import { h, useState } from '../shared/ui.js';
import { shopLocation } from '../shared/shop-location.js';
import { ShopArt } from './shops.js';
import { AccessReports } from './accessibility.js';
import { ShopCouponPanel } from './coupons.js';
import { ShopBusinessInfo, ShopMenu, ShopReviews, ShopInformationEditor } from './shop-information.js';

function useShopPhotos(shop, posts) {
  const [failed, setFailed] = useState(() => new Set());
  const sources = [...new Set(posts.map(post => post.photo).filter(Boolean))];
  const photos = sources.map((src, index) => ({
    src, alt: shop.name + ' 주민 추천 사진 ' + (index + 1), caption: '주민 추천 사진'
  }));
  const guide = shop.visitGuide;
  if (guide?.photo) {
    const { localUrl, url, title, alt } = guide.photo;
    const src = localUrl && !failed.has(localUrl) ? localUrl : url;
    if (src && !sources.includes(src)) photos.push({
      src, alt, caption: title + ' · ' + guide.filmed + ' 촬영', credit: '© NAVER 거리뷰', thumbCredit: '© NAVER', link: guide.streetUrl
    });
  } else if (shop.photo && !sources.includes(shop.photo)) {
    photos.push({
      src: shop.photo,
      alt: shop.photoAlt || (shop.name + ' 대표 이미지'),
      caption: shop.photoCredit ? (shop.photoCredit + ' 이미지') : '가게 대표 이미지',
      credit: shop.photoCredit || '',
      thumbCredit: shop.photoCredit || ''
    });
  }
  return {
    photos: photos.filter(photo => !failed.has(photo.src)),
    onError: event => {
      const src = event.currentTarget.getAttribute('src');
      setFailed(previous => new Set([...previous, src]));
    }
  };
}

function MapResultPhoto({ shop, posts }) {
  const { photos, onError } = useShopPhotos(shop, posts);
  const photo = photos[0];
  return h('div', { className:'map-result-image', 'aria-hidden':true },
    photo ? h(React.Fragment, null,
      h('img', {src:photo.src, alt:'', loading:'lazy', onError}),
      photo.thumbCredit && h('small', {className:'map-thumb-credit'}, photo.thumbCredit))
      : h(ShopArt, {shop}));
}

function MapPhotoFigure({ photo, onError, onEnlarge, lazy = false, showCaption = true }) {
  const image = h('img', {src:photo.src, alt:photo.alt, loading:lazy?'lazy':'eager', onError});
  return h('figure', {className:'map-photo-figure'},
    onEnlarge ? h('button', {type:'button', className:'map-photo-open', 'aria-label':photo.alt+' 크게 보기',
      'aria-haspopup':'dialog', onClick:()=>onEnlarge(photo)}, image) : image,
    showCaption && h('figcaption', null, h('span', null, photo.caption),
      photo.link && h('a', {href:photo.link, target:'_blank', rel:'noopener noreferrer'}, photo.credit)));
}

function MapPhotoDialog({ photo, close }) {
  const dialog = React.useRef(null);
  React.useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return h('dialog', {ref:dialog, className:'map-photo-dialog', 'aria-label':'가게 사진 크게 보기',
    onCancel:event=>{event.preventDefault();close();},
    onClick:event=>{if(event.target===event.currentTarget)close();}},
    h('button', {type:'button', className:'entrance-close', autoFocus:true, onClick:close}, '닫기'),
    h(MapPhotoFigure, {photo}));
}

function MapShopPanel({ shop, posts, location, close, onSelect, ...props }) {
  const panel = React.useRef(null);
  const heading = React.useRef(null);
  const [view, setView] = useState('intro');
  const [enlargedPhoto, setEnlargedPhoto] = useState(null);
  const { photos, onError } = useShopPhotos(shop, posts);
  const summary = posts.find(post=>!post.catalog_post)?.headline || shop.visitGuide?.highlight || shop.description;
  React.useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (window.matchMedia('(max-width: 900px)').matches) {
      panel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [shop.id]);

  return h('section', { ref:panel, className:'map-shop-panel place-panel', 'aria-labelledby':'map-shop-title' },
    h('header', { className:'map-shop-header' },
      h('span', { className:'map-result-meta' }, [shop.district, shop.category].filter(Boolean).join(' · ')),
      h('button', { type:'button', className:'map-shop-close', onClick:close, 'aria-label':'상세 닫기' }, '×')),
    h('h2', { id:'map-shop-title', ref:heading, tabIndex:-1 }, shop.name),
    h('p', { className:'place-meta' }, shop.category+' · 이웃의 추천 '+posts.filter(post=>!post.catalog_post).length+'개'),
    h('p', {className:'place-hours-summary'},shop.business?.sample?'시연용 영업시간 · ':'영업시간 · ',shop.business?.hours?.split('\n')[0] || '미등록'),
    summary && h('p', { className:'map-shop-summary' }, summary),
    photos.length>0 && view==='intro' && h('div', {className:'map-photo-cover'},
      h(MapPhotoFigure, {photo:photos[0], onError, onEnlarge:setEnlargedPhoto, showCaption:false})),
    h('div', { className:'place-actions' },
      location.query && h('a', { href:location.google, target:'_blank', rel:'noopener noreferrer' }, '위치 보기'),
      location.hasAddress && h('a', {
        href:'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(location.query)+'&travelmode=walking',
        target:'_blank', rel:'noopener noreferrer'
      }, '도보 길찾기'),
      h('button', {type:'button', onClick:()=>props.selectShop(shop)}, '전체 상세')),
    h('div', {className:'place-tabs', role:'group', 'aria-label':'가게 정보 선택'},
      [['intro','홈'],['menu',shop.business?.menu?.length?'메뉴':'이용 안내'],['reviews','리뷰'],['photos','사진'],['coupon','쿠폰'],['access','가는 길']].map(([key,label])=>h('button', {
        key, type:'button', 'aria-pressed':view===key, onClick:()=>setView(key)
      },label))),
    h('div', {className:'place-content'},
      view==='intro' && h('div', {className:'place-intro'},
        h(ShopBusinessInfo,{shop}),
        h(ShopInformationEditor,{...props,shop}),
        shop.description && h('section',null,h('h3',null,'가게 소개'),h('p',null,shop.description)),
        h(ShopMenu,{shop,limit:3})),
      view==='menu' && h(ShopMenu,{shop}),
      view==='reviews' && h(ShopReviews,{posts}),
      view==='photos' && h('section',{className:'place-photo-gallery'},
        h('h3',null,'가게 사진 ',photos.length),
        photos.length ? photos.map((photo,index)=>h(MapPhotoFigure,{key:photo.src,photo,onError,onEnlarge:setEnlargedPhoto,lazy:index>0}))
          : h('p',null,'아직 등록된 가게 사진이 없어요.')),
      view==='coupon' && h(ShopCouponPanel, { ...props, shop, selectShop:onSelect }),
      view==='access' && h(AccessReports, { ...props, shop })),
    enlargedPhoto && h(MapPhotoDialog, {photo:enlargedPhoto, close:()=>setEnlargedPhoto(null)}));
}

function MapExplorer(props) {
  const { shops, gems, active = true } = props;
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const resultHeading = React.useRef(null);
  const lastResult = React.useRef(null);

  const entranceIds = new Set((gems.access || []).map(report => report.shop_id));
  const catalog = new Map(shops.map(shop => [shop.id, shop]));
  const couponIds = new Set();
  for (const pair of gems.partners) {
    const sender=catalog.get(pair.sender), receiver=catalog.get(pair.receiver);
    if (receiver?.claimed && receiver.benefit) couponIds.add(pair.sender);
    if (sender?.claimed && sender.benefit) couponIds.add(pair.receiver);
  }
  const postsByShop = new Map();
  for (const post of gems.posts) {
    if (!postsByShop.has(post.shop_id)) postsByShop.set(post.shop_id, []);
    postsByShop.get(post.shop_id).push(post);
  }
  // Keep the discovery feed's order for recommended shops, then include the rest of the catalog.
  const ids = new Set([...postsByShop.keys(), ...catalog.keys()]);
  const terms = query.trim().toLocaleLowerCase('ko').split(/\s+/).filter(Boolean);
  const visible = [...ids].map(id => catalog.get(id)).filter(shop => {
    if (!shop) return false;
    const posts = postsByShop.get(shop.id) || [];
    const words = [shop.name, shop.district, shop.category, shop.address, shop.description,
      ...posts.flatMap(post => [post.headline, post.reason])].join(' ').toLocaleLowerCase('ko');
    return terms.every(term => words.includes(term));
  });
  const selected = visible.find(shop => shop.id === selectedId);
  const mapShop = selected || visible[0];
  const location = mapShop && shopLocation(mapShop);
  const hasFilters = Boolean(query);
  const panelOpen = active && Boolean(selected);

  function clearFilters() {
    setQuery('');
    setSelectedId(null);
  }
  function closeDetails() {
    setSelectedId(null);
    (lastResult.current?.isConnected ? lastResult.current : resultHeading.current)?.focus();
  }
  function search(event) {
    event.preventDefault();
    resultHeading.current?.focus({ preventScroll: true });
    resultHeading.current?.scrollIntoView({ block: 'nearest' });
  }

  return h('section', { className: 'map-explorer'+(panelOpen?' has-shop-panel':''), 'aria-label': '지도에서 가게 찾기' },
    h('aside', { className: 'map-sidebar' },
      h('header', { className: 'map-search-panel' },
        h('h1', null, '지도에서 발견'),
        h('form', { className: 'map-search-form', role: 'search', onSubmit: search },
          h('input', { type: 'search', value: query, 'aria-label': '가게 이름, 동네, 주소 검색',
            placeholder: '가게 이름, 동네, 주소 검색', onChange: e => { setQuery(e.target.value); setSelectedId(null); } }),
          h('button', { type: 'submit' }, '검색'))),
      h('div', { className: 'map-results-heading', tabIndex: -1, ref: resultHeading },
        h('strong', { role: 'status' }, '가게 '+visible.length+'곳'),
        hasFilters && h('button', { type: 'button', onClick: clearFilters }, '검색 초기화')),
      h('div', { className: 'map-results-list', role: 'group', 'aria-label': '검색된 가게' },
        visible.map(shop => {
          const posts = postsByShop.get(shop.id) || [];
          const detail = posts.find(post=>!post.catalog_post)?.headline || shop.visitGuide?.highlight || shop.description;
          const status = [entranceIds.has(shop.id) && '입구 제보', couponIds.has(shop.id) && '옆가게 쿠폰'].filter(Boolean).join(' · ');
          const chosen = selected?.id === shop.id;
          return h('button', { type: 'button', key: shop.id, className: 'map-result' + (chosen ? ' is-selected' : ''),
            'aria-expanded': chosen, onClick: event => { lastResult.current = event.currentTarget; setSelectedId(shop.id); } },
            h(MapResultPhoto, {shop,posts}),
            h('div', { className: 'map-result-copy' },
              h('strong', null, shop.name), h('span', { className: 'map-result-meta' }, shop.district+' · '+shop.category),
              detail && h('p', { className: 'map-result-reason' }, detail),
              status && h('small', { className: 'map-result-status' }, status)));
        }),
        !visible.length && h('p', { className: 'map-empty' }, '검색 결과가 없어요. 검색어나 필터를 바꿔 보세요.'))),
    panelOpen && h(MapShopPanel, {
      ...props, key:selected.id, shop:selected, posts:postsByShop.get(selected.id) || [], location,
      close:closeDetails, onSelect:partner=>{
        setQuery('');
        setSelectedId(partner.id);
      }
    }),
    h('section', { className: 'map-canvas', 'aria-label': '가게 위치 지도' },
      mapShop ? h(React.Fragment, null,
        h('div', { className: 'map-frame' },
          location.embed
            ? active && h('iframe', { src: location.embed, title: mapShop.name+' '+location.label+' 지도',
              referrerPolicy: 'no-referrer-when-downgrade', allowFullScreen: true })
            : h('p', { className: 'map-empty' }, '이 가게에는 아직 주소나 동네가 등록되지 않았어요.')),
        location.query && h('a', { className:'map-external-link', href:location.google,
          target:'_blank', rel:'noopener noreferrer' }, 'Google 지도에서 열기'))
        : h('p', { className: 'map-empty' }, '조건에 맞는 가게를 찾으면 여기에 위치를 표시해요.')));
}

export { MapExplorer };
