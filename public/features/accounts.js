import { h, Button, Field } from "../shared/ui.js";
import { api, room } from "../shared/api.js";

function KakaoIcon() {
  return h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, className: 'kakao-icon' },
    h('path', {
      fill: 'currentColor',
      d: 'M12 3C6.48 3 2 6.58 2 11c0 2.83 1.85 5.31 4.65 6.72-.16.58-.59 2.13-.68 2.46-.11.41.15.4.32.29.13-.09 2.09-1.42 2.94-2 .9.13 1.83.2 2.77.2 5.52 0 10-3.58 10-8S17.52 3 12 3z'
    }));
}

export function LoginPanel({ session, refresh, run, busy, close }) {
  const kakaoEnabled = Boolean(session.auth?.kakaoEnabled);
  const kakaoStartUrl = '/api/auth/kakao/start?room=' + encodeURIComponent(room);

  async function finish() {
    await refresh();
    close();
  }
  function rename(event) {
    event.preventDefault();
    const nickname = new FormData(event.currentTarget).get('nickname');
    run(async () => {
      await api('/session/nickname', { nickname });
      await finish();
    });
  }
  return h('section', { className: 'account-panel' },
    h('div', { className: 'account-head' },
      h('h2', null, session.user?.name || '카카오 로그인'),
      h(Button, { variant: 'text', onClick: close }, '닫기')),
    !session.user && h('div', { className: 'auth-option-stack' },
      h('p', { className: 'auth-lead' }, '카카오 계정으로 로그인하면 동네 가게 추천·접근성 제보·옆가게 쿠폰과 단골 도장을 모든 기기에서 이어 쓸 수 있어요.'),
      kakaoEnabled
        ? h('a', { className: 'kakao-login-btn', href: kakaoStartUrl }, h(KakaoIcon), '카카오로 로그인')
        : h('div', { className: 'kakao-setup-box' },
            h('button', { type: 'button', className: 'kakao-login-btn is-disabled', disabled: true }, h(KakaoIcon), '카카오로 로그인 (REST API 키 설정 필요)'),
            h('p', { className: 'auth-hint' }, '서버 .env 파일에 KAKAO_REST_API_KEY를 설정하고 재시작하면 카카오 계정이 바로 활성화돼요.'))),
    session.user && h('div', { className: 'kakao-account-box' },
      h('p', { className: 'kakao-linked-badge' }, h(KakaoIcon), '카카오 계정으로 로그인되어 있어요.')),
    session.user && h('form', { onSubmit: rename },
      h(Field, { label: '내 닉네임' }, h('input', {
        name: 'nickname', defaultValue: session.user.name, maxLength: 24, required: true, autoComplete: 'nickname'
      })),
      h(Button, { type: 'submit', disabled: busy }, '닉네임 저장')),
    session.user && h(Button, { variant: 'secondary', disabled: busy, onClick: () => run(async () => {
      await api('/session/logout', {});
      await finish();
    }) }, '로그아웃'));
}
