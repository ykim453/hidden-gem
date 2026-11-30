const incomingRoom = new URLSearchParams(location.hash.slice(1)).get('room');
const room = /^[a-f0-9]{32}$/.test(incomingRoom || '') ? incomingRoom : '28ed38ec005f4b1bae60b94d8febcf6c';
history.replaceState(null, '', '#room=' + room);

async function api(url, payload) {
  const options = payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  };
  options.headers = { ...options.headers, 'X-Swap-Room': room };
  const response = await fetch('/api' + url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '잠시 후 다시 시도해 주세요.');
  return data;
}

export { room, api };
