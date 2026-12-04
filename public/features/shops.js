import { h, useState, Field } from "../shared/ui.js";

const categories = ['카페', '꽃집', '책방', '공방', '옷수선', '음식점', '기타'];
function ShopArt({ shop }) {
  const theme = shop.theme || 'general';
  const guidePhoto = shop.visitGuide?.photo;
  const photoSrc = shop.photo || guidePhoto?.localUrl || guidePhoto?.url || '';
  if (photoSrc) {
    const credit = shop.photoCredit || (guidePhoto ? '© NAVER' : '');
    return h('div', { className: 'shop-art has-photo ' + theme, 'aria-hidden': true },
      h('img', { src: photoSrc, alt: '', loading: 'lazy', decoding: 'async' }),
      credit && h('span', { className: 'shop-art-credit' }, credit));
  }
  const image = { books: 'bookshop.jpg', studio: 'atelier.jpg' }[theme];
  const mark = { coffee: '☕', flowers: '✿', food: '♧', sewing: '✂', reading: '▤' }[theme] || '⌂';
  return h('div', { className: 'shop-art ' + theme, 'aria-hidden': true },
    image ? h('img', { src: '/images/' + image, alt: '' }) : h('span', { className: 'shop-mark' }, mark));
}

function Shops({ shops, session, selectShop }) {
  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('');
  const districts = [...new Set(shops.map(shop => shop.district))];
  const visible = shops.filter(shop => (!district || shop.district === district) && (!category || shop.category === category));
  return h('section', { className: 'shop-section', 'aria-labelledby': 'shops-heading' },
    h('div', { className: 'section-head' },
      h('div', null, h('h1', { id: 'shops-heading' }, '가게 찾기'), h('p', null, '등록 가게 ' + visible.length + '곳')),
      h('div', { className: 'filters' },
        h(Field, { label: '동네' }, h('select', { value: district, onChange: e => setDistrict(e.target.value) },
          h('option', { value: '' }, '전체 동네'), districts.map(item => h('option', { key: item }, item)))),
        h(Field, { label: '업종' }, h('select', { value: category, onChange: e => setCategory(e.target.value) },
          h('option', { value: '' }, '전체 업종'), categories.map(item => h('option', { key: item }, item)))))),
    visible.length ? h('div', { className: 'shop-grid' }, visible.map(shop => h('button', {
      type: 'button', key: shop.id, className: 'shop-card', onClick: () => selectShop(shop)
    }, h(ShopArt, { shop }), h('div', { className: 'shop-content' },
      h('span', { className: 'meta' }, shop.district + ' · ' + shop.category),
      h('h3', null, shop.name, session.shop?.id === shop.id && h('small', null, '내 가게')),
      shop.claimed && shop.benefit && h('span', { className: 'shop-benefit-chip' }, '제휴 · ' + shop.benefit),
      h('p', { className: 'benefit' }, shop.description || '주민이 등록한 가게')))))
      : h('p', { className: 'empty' }, '조건에 맞는 가게가 없어요.'));
}

export { categories, ShopArt, Shops };
