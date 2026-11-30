import { h, Button, Field } from "../shared/ui.js";
import { api } from "../shared/api.js";

export async function joinAsResident() {
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const result = await api('/session/join', { nickname: '이웃 ' + suffix });
  return result.recovery;
}

export function LoginPanel({ session, recovery, setRecovery, refresh, run, busy, close }) {
  async function finish() {
    setRecovery('');
    await refresh();
    close();
  }
  function restore(event) {
    event.preventDefault();
    const key = new FormData(event.currentTarget).get('recovery');
    run(async () => {
      await api('/session/login', { recovery: key });
      await finish();
    });
  }
  return h('section', { className: 'account-panel' },
    h('div', { className: 'account-head' },
      h('h2', null, session.user?.name || '내 계정'),
      h(Button, { variant: 'text', onClick: close }, '닫기')),
    recovery && h('details', null, h('summary', null, '내 로그인 키 보관하기'),
      h('p', null, '다른 기기에서 내 쿠폰을 열려면 지금 이 키를 보관하세요.'),
      h('input', { readOnly: true, value: recovery, 'aria-label': '내 로그인 키', onFocus: e => e.target.select() })),
    h('details', null, h('summary', null, '기존 계정으로 전환'),
      h('form', { onSubmit: restore },
        h(Field, { label: '기존 계정 로그인 키' }, h('input', { type: 'password', name: 'recovery', required: true })),
        h(Button, { type: 'submit', disabled: busy }, '기존 계정 열기'))),
    session.user && h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(async () => {
      await api('/session/logout', {});
      await finish();
    }) }, '로그아웃'));
}
