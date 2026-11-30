import { h, useState } from '../shared/ui.js';
import { shopLocation } from '../shared/shop-location.js';

function ShopLocation({ shop }) {
  const location = shopLocation(shop);
  const [copied,setCopied] = useState('');
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(location.query);
      setCopied(location.hasAddress ? '주소를 복사했어요.' : '동네 위치를 복사했어요.');
    } catch {
      setCopied('주소를 길게 누르거나 선택해서 복사해 주세요.');
    }
  }

  return h('section', { className:'gem-note shop-location', id:'shop-location', tabIndex:-1, 'aria-labelledby':'shop-location-heading' },
    h('div', { className:'location-heading' },
      h('div', null, h('p', { className:'section-kicker' }, 'AROUND THE CORNER'),
        h('h2', { id:'shop-location-heading' }, '가게 위치')),
      h('svg', { className:'location-pin', viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:1.4, 'aria-hidden':true },
        h('path', { d:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z' }),
        h('circle', { cx:12,cy:10,r:2.5 }))),
    location.query ? h(React.Fragment, null,
      h('div', { className:'location-address' }, h('span', null, location.label), h('p', null, location.query)),
      h('p', { className:'location-note' }, location.hasAddress
        ? '이웃이 등록한 주소를 기준으로 검색한 지도예요. 입구 모습은 현장 사진도 함께 확인해 주세요.'
        : location.sample
          ? '시연용 가게라 정확한 매장 위치 대신 동네 주변을 보여드려요.'
          : '상세 주소가 없어 동네 주변을 보여드려요.'),
      h('div', { className:'location-map' }, h('iframe', {
        key:location.query, src:location.embed,
        title:shop.name+' · '+(location.hasAddress?'등록 주소 지도':'동네 주변 지도'),
        loading:'lazy', referrerPolicy:'strict-origin-when-cross-origin', allowFullScreen:true
      })),
      h('div', { className:'location-actions' },
        h('a', { className:'button location-naver', href:location.naver, target:'_blank', rel:'noopener noreferrer', 'aria-label':'네이버 지도에서 '+location.query+' 검색 (새 창)' }, '네이버 지도'),
        h('a', { className:'button secondary', href:location.google, target:'_blank', rel:'noopener noreferrer', 'aria-label':'구글 지도에서 '+location.query+' 검색 (새 창)' }, '구글 지도'),
        h('button', { className:'button text', type:'button', onClick:copyAddress }, location.hasAddress?'주소 복사':'동네 위치 복사')),
      h('p', { className:'location-fallback' }, '지도가 보이지 않으면 위 버튼으로 지도에서 직접 확인해 주세요.'),
      copied && h('p', { className:'location-copy-status', role:'status' }, copied))
      : h('p', { className:'location-note' }, '아직 등록된 주소나 동네 정보가 없어요.'));
}

export { ShopLocation };
