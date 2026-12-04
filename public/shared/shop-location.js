// All map providers use the same query. Placeholder addresses fall back to the district area.
function shopRegion(shop) {
  const tokens = String(shop?.address || '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return '';
  const head = tokens[0].replace(/(특별자치시|특별자치도|광역시|특별시|도)$/, '');
  if (['서울','인천','부산','대구','광주','대전','울산','세종'].includes(head)) return head;
  if (tokens[1] && /(시|군|구)$/.test(tokens[1])) return head + ' ' + tokens[1];
  return '';
}

function samePartnershipArea(a, b) {
  if (!a || !b) return false;
  if (a.district && b.district && a.district.trim() === b.district.trim()) return true;
  const areaA = shopRegion(a), areaB = shopRegion(b);
  return Boolean(areaA && areaA === areaB);
}

function shopLocation(shop) {
  const address = String(shop.address || '').trim();
  const district = String(shop.district || '').trim();
  const placeholder = /시연|예시|샘플|테스트|미정|미등록/.test(address);
  const hasAddress = !!address && !placeholder;
  const query = hasAddress ? address : district;
  const encoded = encodeURIComponent(query);
  return {
    query, hasAddress, sample: placeholder,
    label: hasAddress ? '등록 주소' : '동네 참고 위치',
    embed: query ? 'https://maps.google.com/maps?q='+encoded+'&output=embed&hl=ko&z='+(hasAddress?'16':'14') : '',
    google: 'https://www.google.com/maps/search/?api=1&query='+encoded,
    naver: shop.sourceUrl || 'https://map.naver.com/p/search/'+encoded
  };
}

export { shopLocation, shopRegion, samePartnershipArea };
