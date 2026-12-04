import { h } from '../shared/ui.js';
import { shopLocation, samePartnershipArea } from '../shared/shop-location.js';
import { ShopArt } from './shops.js';

function postsForShop(gems, shopId) {
  return (gems?.posts || []).filter(post => String(post.shop_id) === String(shopId));
}

function ShopSummary({ shop, gems }) {
  const posts = postsForShop(gems, shop.id);
  const firstHeadline = posts.find(post => !post.catalog_post && String(post.headline || '').trim())?.headline;
  const wantCount = gems.cards?.find(card=>card.shop_id===shop.id)?.want || 0;
  const description = String(shop.description || '').trim();
  const location = shopLocation(shop);

  return h('section', { className: 'shop-summary', 'aria-labelledby': 'shop-summary-heading' },
    h('h2', { id: 'shop-summary-heading' }, '이 가게를 소개합니다'),
    location.sample && h('p', { className: 'shop-summary-sample' },
      '시연용 가게 · 지도에는 실제 매장 위치 대신 동네 참고 위치가 표시돼요.'),
    h('p', { className: 'shop-summary-description' }, description || '아직 가게 소개가 등록되지 않았어요.'),
    firstHeadline && h('blockquote', { className: 'shop-summary-recommendation' },
      h('p', null, firstHeadline)),
    h('div', { className: 'shop-summary-counts' },
      h('p', null, '주민 추천글 ', h('strong', null, posts.filter(post=>!post.catalog_post).length + '개')),
      h('p', null, '가보고 싶어요 반응 ', h('strong', null, wantCount + '건'))));
}

function RelatedShops({ shop, shops, gems, selectShop }) {
  const district = String(shop.district || '').trim();
  const others = (shops || []).filter(candidate => String(candidate.id) !== String(shop.id));
  const sameDistrict = district ? others.filter(candidate => String(candidate.district || '').trim() === district) : [];
  const sameRegion = others.filter(candidate => !sameDistrict.includes(candidate) && samePartnershipArea(shop, candidate));
  const nearby = [...sameDistrict, ...sameRegion].slice(0, 3);

  const related = nearby.length ? nearby : others.filter(s => s.visitGuide).slice(0, 3);
  if (!related.length) return null;
  const heading = sameDistrict.length ? '같은 동네, 다른 발견' : sameRegion.length ? '같은 지역, 다른 발견' : '다른 동네의 가게';
  return h('section', { className: 'related-shops', 'aria-labelledby': 'related-shops-heading' },
    h('h2', { id: 'related-shops-heading' }, heading),
    h('div', { className: 'related-shops-grid' }, related.map(candidate => {
      const posts = postsForShop(gems, candidate.id);
      const photo = posts.find(post => post.photo)?.photo;
      const headline = posts.find(post => !post.catalog_post&&String(post.headline || '').trim())?.headline;
      const description = headline || candidate.visitGuide?.highlight || String(candidate.description || '').trim();
      const sample = shopLocation(candidate).sample;
      return h('button', {
        type: 'button', className: 'related-shop-card', key: candidate.id,
        onClick: () => selectShop(candidate), 'aria-label': candidate.name + ' 가게 상세 보기'
      },
      photo ? h('img', { src: photo, alt: candidate.name + ' 추천 사진', loading: 'lazy' }) : h(ShopArt, { shop: candidate }),
      h('span', { className: 'related-shop-copy' },
        h('span', { className: 'related-shop-meta' }, [candidate.district, candidate.category].filter(Boolean).join(' · ')),
        h('strong', { className: 'related-shop-name' }, candidate.name),
        description && h('span', { className: 'related-shop-description' }, description),
        sample && h('span', { className: 'related-shop-sample' }, '시연용 가게')));
    })));
}

export { ShopSummary, RelatedShops };
