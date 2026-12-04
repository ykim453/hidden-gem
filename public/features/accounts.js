import { h, useState, Button, Field } from "../shared/ui.js";
import { api } from "../shared/api.js";

export async function joinAsResident() {
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const result = await api('/session/join', { nickname: '이웃 ' + suffix });
  return result.recovery;
}

export function LoginPanel({ session, recovery, setRecovery, refresh, run, busy, close }) {
  const [copied, setCopied] = useState(false);
  async function finish() {
    setRecovery('');
    await refresh();
    close();
  }
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(recovery);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  function restore(event) {
    event.preventDefault();
    const key = new FormData(event.currentTarget).get('recovery');
    run(async () => {
      await api('/session/login', { recovery: key });
      await finish();
    });
  }
  function rename(event) {
    event.preventDefault();
    const nickname = new FormData(event.currentTarget).get('nickname');
    run(async () => {
      await api('/session/nickname', { nickname });
      await refresh();
      close();
    });
  }
  return h('section', { className: 'account-panel' },
    h('div', { className: 'account-head' },
      h('h2', null, session.user?.name || '내 계정'),
      h(Button, { variant: 'text', onClick: close }, '닫기')),
    session.user && h('form', { onSubmit: rename },
      h(Field, { label: '내 닉네임' }, h('input', {
        name: 'nickname', defaultValue: session.user.name, maxLength: 24, required: true, autoComplete: 'nickname'
      })),
      h(Button, { type: 'submit', disabled: busy }, '닉네임 저장')),
    recovery && h('details', { open: true, className: 'recovery-key-box' }, h('summary', null, '내 로그인 키 보관하기 (새로고침 전 복사 권장)'),
      h('p', null, '페이지를 새로고침하면 이 키는 다시 표시되지 않아요. 다른 기기에서 쿠폰함과 계정을 열려면 지금 복사해 보관하세요.'),
      h('div', { className: 'recovery-key-row' },
        h('input', { readOnly: true, value: recovery, 'aria-label': '내 로그인 키', onFocus: e => e.target.select() }),
        h(Button, { type: 'button', variant: 'secondary', onClick: copyKey }, copied ? '복사됨' : '키 복사'))),
    h('details', null, h('summary', null, '기존 계정으로 전환'),
      h('form', { onSubmit: restore },
        h(Field, { label: '기존 계정 로그인 키' }, h('input', { type: 'password', name: 'recovery', required: true })),
        h(Button, { type: 'submit', disabled: busy }, '기존 계정 열기'))),
    session.user && h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(async () => {
      await api('/session/logout', {});
      await finish();
    }) }, '로그아웃'));
}
