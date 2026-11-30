// All map providers use the same query. Demo shops have no verified street location.
const sampleDistricts = {
  1:'서울 마포구 연남동', 2:'서울 마포구 연남동', 3:'서울 마포구 연남동',
  4:'서울 마포구 망원동', 6:'서울 종로구 서촌', 7:'서울 종로구 서촌'
};

function shopLocation(shop) {
  const address = String(shop.address || '').trim();
  const district = String(shop.district || '').trim();
  const sample = Object.hasOwn(sampleDistricts, shop.id);
  const placeholder = /시연|예시|샘플|테스트|미정|미등록/.test(address);
  const hasAddress = !sample && !!address && !placeholder;
  const query = hasAddress ? address : (sampleDistricts[shop.id] || district);
  const encoded = encodeURIComponent(query);
  return {
    query, hasAddress, sample,
    label: hasAddress ? '등록 주소' : '동네 참고 위치',
    embed: query ? 'https://maps.google.com/maps?q='+encoded+'&output=embed&hl=ko&z='+(hasAddress?'16':'14') : '',
    google: 'https://www.google.com/maps/search/?api=1&query='+encoded,
    naver: shop.sourceUrl || 'https://map.naver.com/p/search/'+encoded
  };
}

export { shopLocation };
