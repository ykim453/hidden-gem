import { h, useEffect, useState } from '../shared/ui.js';
import { api } from '../shared/api.js';
import { NightScene } from './night-scene.js';

function CoverLink({ children, onClick }) {
  return h('button', { type: 'button', className: 'glass-link', onClick }, children);
}

function EntranceEvidence({ report, shop }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    let active = true;
    api('/gems/access/' + shop.id).then(records => {
      const match = records.find(record => record.id === report.id);
      if (active) setPhoto(match?.photo || '');
    }).catch(() => { if (active) setPhoto(''); });
    return () => { active = false; };
  }, [shop.id, report.id]);

  return h(React.Fragment, null,
    photo ? h('img', { className: 'glass-entrance-photo', src: photo, alt: shop.name + ' 입구 현장 사진' }) :
      h('p', { className: 'glass-photo-status', role: 'status' },
        photo === null ? '입구 사진을 불러오는 중이에요.' : '입구 사진을 불러오지 못했어요.'),
    h('strong', { className: 'glass-shop-name' }, shop.name),
    h('p', { className: 'glass-card-note' },
      '문턱 · ' + (report.details.threshold || '모름'), h('br'),
      '주문 · ' + (report.details.order || '모름')),
    h('p', { className: 'glass-date' }, '현장 확인일 ',
      report.observed_on ? h('time', { dateTime: report.observed_on }, report.observed_on.replaceAll('-', '.')) : '기록 없음'));
}

function DiscoveryCover({ gems, shops, selectShop, onBrowse, onMap, active = true, paused = false, forceMotion = false, onToggleMotion }) {
  const catalog = new Map(shops.map(shop => [shop.id, shop]));
  const recommendedIds = new Set(gems.posts.map(post => post.shop_id));
  const recommended = Array.from(recommendedIds, id => catalog.get(id)).filter(Boolean);
  const fallback = recommended[0] || shops[0];
  // The feed supplies one report summary per shop, without the photo itself.
  const latest = (gems.access || []).filter(report => catalog.has(report.shop_id))
    .sort((a, b) => (b.observed_on || '').localeCompare(a.observed_on || '') || b.id - a.id)[0];
  const entranceShop = latest ? catalog.get(latest.shop_id) : fallback;
  const pair = gems.partners.find(item => catalog.get(item.sender)?.claimed && catalog.get(item.receiver)?.claimed);
  const referringShop = pair ? catalog.get(pair.sender) : fallback;
  const couponShop = pair && catalog.get(pair.receiver);

  return h(React.Fragment, null,
    h('header', { className: 'night-cover gem-cover', 'data-gem-motion':paused?'paused':'running' },
      h(NightScene, { paused, active, forceMotion }),
      h('div', { className:'gem-cover-art', 'aria-hidden':true },
        h('img', { src:'/images/alley-gem-cover.png', alt:'', width:1664, height:939, fetchPriority:'high' }),
        h('span', { className:'gem-cover-glint' }),
        ...Array.from({length:5}, (_, index) => h('span', {key:index, className:'gem-sparkle sparkle-'+(index+1)}))),
      h('div', { className: 'night-cover-inner' },
        h('div', { className: 'night-edition' },
          h('p', null, 'HIDDEN GEM', h('span', null, '동네의 작은 발견')),
          h('button', { type:'button', className:'night-motion', 'aria-pressed':!paused, onClick:onToggleMotion, title:paused?'배경과 스크롤 모션 재생':'배경과 스크롤 모션 일시정지' }, paused ? '모션 재생' : '모션 일시정지')),
        h('div', { className:'night-cover-main' },
          h('div', { className:'night-cover-title' },
            h('h1', null, h('span', null, '숨은 보석')),
            h('div', { className:'night-cover-story' },
              h('p', { className:'night-lead' }, '매일 걷던 골목,', h('br'), '아직 몰랐던 좋은 곳.'),
              h('p', { className:'night-description' }, '이웃이 추천한 가게를 발견하고, 가는 길과 입구도 살펴보세요.'),
              h('div', {className:'gem-cover-actions'},
                h('button', { type:'button', className:'night-primary', onClick:onBrowse }, '가게 둘러보기'),
                onMap && h('button', { type:'button', className:'night-map-link', onClick:onMap }, '지도에서 찾기'))))),
        h('div', { className:'night-cover-foot' },
          h('p', null, '동네 가게 모아보기', h('span', null, recommended.length+'곳의 작은 발견')),
          h('button', { type:'button', onClick:onBrowse }, '추천 목록 보기')))),
    h('section', { className:'neighborhood-intro', 'aria-labelledby':'neighborhood-intro-title' },
      h('div', { className:'editorial-rule' }, h('span', null, '우리 동네를 만나는 방법'), h('span', null, 'NEIGHBORHOOD JOURNAL')),
      h('div', { className:'neighborhood-intro-heading' },
        h('h2', { id:'neighborhood-intro-title' }, '지나쳤던 곳에서,', h('span', null, '머물고 싶은 곳으로.')),
        h('p', null, '누군가의 추천이 나의 방문이 되고,', h('br'), '그 방문이 다음 가게로 이어집니다.')),
      h('div', { className: 'discovery-glass-panels' },
        h('article', { className: 'discovery-glass-card' },
          h('h2', { className: 'glass-card-label' }, '발견한 가게'),
          h('p', { className: 'glass-metric' }, recommended.length, h('small', null, '곳')),
          h('p', { className: 'glass-card-note' }, '함께 기록해 갈 동네 가게'),
          recommended.slice(0, 2).map(shop => h('button', { type: 'button', className: 'glass-shop-row', key: shop.id, onClick: () => selectShop(shop) },
            h('strong', null, shop.name), h('small', null, shop.district))),
          h(CoverLink, { onClick: onBrowse }, '추천 목록 보기')),
        h('article', { className: 'discovery-glass-card' },
          h('h2', { className: 'glass-card-label' }, '방문 전 입구 확인'),
          latest ? h(EntranceEvidence, { key: latest.id, report: latest, shop: entranceShop }) :
            h(React.Fragment, null,
              h('span', { className: 'glass-door-icon', 'aria-hidden': true }),
              h('strong', { className: 'glass-shop-name' }, '사진으로 먼저 살펴봐요'),
              h('p', { className: 'glass-card-note' }, '아직 현장 제보가 없어요.')),
          entranceShop && h(CoverLink, { onClick: () => selectShop(entranceShop) }, latest ? '입구 정보 보기' : '가는 길과 입구 살펴보기')),
        h('article', { className: 'discovery-glass-card' },
          h('h2', { className: 'glass-card-label' }, '이어지는 옆가게'),
          h('p', { className: 'glass-metric' }, couponShop ? couponShop.benefit : '옆가게'),
          h('p', { className: 'glass-card-note' }, couponShop
            ? referringShop.name + '에서 소개하는 ' + couponShop.name + '의 혜택이에요.'
            : '한 가게에서 다음 가게로, 동네를 이어 주는 작은 혜택.'),
          !couponShop && h('p', { className: 'glass-date' }, '제휴 가게를 기다리고 있어요.'),
          referringShop && h(CoverLink, { onClick: () => selectShop(referringShop) }, couponShop ? '옆가게 쿠폰 보기' : '이웃 가게 살펴보기')))));
}

export { DiscoveryCover };
