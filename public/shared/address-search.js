import { h, useEffect, useState, Button } from './ui.js';

const POSTCODE_SRC = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
let loaderPromise = null;

function getPostcodeCtor() {
  return window.kakao?.Postcode || window.daum?.Postcode || null;
}

function loadPostcodeApi() {
  const ready = getPostcodeCtor();
  if (ready) return Promise.resolve(ready);
  if (loaderPromise) return loaderPromise;
  loaderPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = POSTCODE_SRC;
    script.async = true;
    const timer = setTimeout(() => {
      loaderPromise = null;
      reject(new Error('주소 검색 서비스 응답이 지연되고 있어요.'));
    }, 8000);
    script.onload = () => {
      clearTimeout(timer);
      const Ctor = getPostcodeCtor();
      if (Ctor) resolve(Ctor);
      else {
        loaderPromise = null;
        reject(new Error('주소 검색 기능을 초기화하지 못했어요.'));
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      loaderPromise = null;
      reject(new Error('외부 주소 검색을 불러오지 못했어요.'));
    };
    document.head.appendChild(script);
  });
  return loaderPromise;
}

function extractDistrict(data) {
  const candidates = [data.bname, data.bname2, data.bname1, data.sigungu];
  for (const item of candidates) {
    const clean = String(item || '').trim();
    if (clean) return clean;
  }
  return '';
}

function formatBaseAddress(data) {
  const road = String(data.roadAddress || data.autoRoadAddress || '').trim();
  const jibun = String(data.jibunAddress || data.autoJibunAddress || '').trim();
  return road || jibun;
}

function AddressSearchField({
  baseAddress,
  detailAddress,
  onSelectAddress,
  onBaseAddressChange,
  onDetailAddressChange,
  disabled
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState('');
  const embedRef = React.useRef(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    loadPostcodeApi()
      .then(Postcode => {
        if (cancelled || !embedRef.current) return;
        embedRef.current.innerHTML = '';
        new Postcode({
          width: '100%',
          height: '100%',
          oncomplete: data => {
            if (cancelled) return;
            const addr = formatBaseAddress(data);
            const dist = extractDistrict(data);
            const bldg = String(data.buildingName || '').trim();
            onSelectAddress({ address: addr, district: dist, buildingName: bldg });
            setOpen(false);
            setManual(false);
          }
        }).embed(embedRef.current);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        setOpen(false);
        setManual(true);
        setError('외부 주소 검색을 불러오지 못해 직접 입력으로 전환했어요.');
      });
    return () => { cancelled = true; };
  }, [open]);

  return h('div', { className: 'address-search-group' },
    h('label', { className: 'field' },
      h('span', null, '추천할 가게 주소'),
      h('div', { className: 'address-search-row' },
        h('input', {
          type: 'text',
          name: 'baseAddress',
          value: baseAddress,
          readOnly: !manual,
          required: true,
          maxLength: 120,
          placeholder: manual ? '도로명 또는 지번 주소를 직접 입력해 주세요' : '주소 검색 버튼으로 가게 위치를 찾아 주세요',
          onClick: () => { if (!manual && !baseAddress && !disabled) setOpen(true); },
          onChange: e => { if (manual) onBaseAddressChange(e.target.value); }
        }),
        h(Button, {
          variant: open ? 'secondary' : 'primary',
          disabled,
          onClick: () => setOpen(v => !v)
        }, open ? '검색 닫기' : (baseAddress ? '주소 다시 검색' : '주소 검색')))),
    error && h('p', { className: 'address-search-note', role: 'status' }, error),
    open && h('div', { className: 'address-embed-shell' },
      h('div', { className: 'address-embed-head' },
        h('span', null, '도로명·지번 주소 검색'),
        h('button', { type: 'button', className: 'address-embed-close', onClick: () => setOpen(false) }, '닫기')),
      loading && h('p', { className: 'address-embed-loading' }, '주소 검색창을 불러오는 중이에요…'),
      h('div', { ref: embedRef, className: 'address-embed-body' })),
    (baseAddress || manual) && h('label', { className: 'field' },
      h('span', null, '상세 주소 (층·호수 등, 선택)'),
      h('input', {
        type: 'text',
        name: 'detailAddress',
        value: detailAddress,
        maxLength: 40,
        placeholder: '예: 1층, 102호, 골목 안쪽',
        onChange: e => onDetailAddressChange(e.target.value)
      })));
}

export { AddressSearchField, extractDistrict };
