const fragment = new URLSearchParams(location.hash.slice(1));
const incomingRoom = fragment.get('room');
const room = /^[a-f0-9]{32}$/.test(incomingRoom || '') ? incomingRoom : '28ed38ec005f4b1bae60b94d8febcf6c';
fragment.set('room', room);
if (new URLSearchParams(location.search).get('view')!=='coupon-practice') fragment.delete('coupon');
history.replaceState(null, '', '#' + fragment);

async function api(url, payload) {
  const options = payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  };
  options.headers = { ...options.headers, 'X-Swap-Room': room };
  const response = await fetch('/api' + url, options);
  let data = null;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) {
    const fallback = response.status === 413 ? '요청 크기가 너무 커요. 사진 용량을 줄여 다시 시도해 주세요.' : '잠시 후 다시 시도해 주세요.';
    const error=new Error(data?.error || fallback);
    error.status=response.status;
    throw error;
  }
  return data;
}

export { room, api };
