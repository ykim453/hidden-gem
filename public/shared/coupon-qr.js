import qrcode from '../vendor/qrcode-generator.js';
import { room } from './api.js';

const qrTitle = '숨은 보석 옆가게 쿠폰';
const practiceTitle = '숨은 보석 체험 쿠폰';
const couponCode = /^G-[A-F0-9]{12}$/;
const practiceCode = /^D-[A-F0-9]{12}$/;

function practiceUrl(code, sharedRoom = room) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('view','coupon-practice');
  const params = new URLSearchParams({room:sharedRoom});
  if (code) params.set('coupon',code);
  url.hash = params;
  return url.href;
}

function readPracticeLink(text) {
  let url;
  try { url=new URL(text); } catch { return null; }
  if (url.origin!==location.origin || url.pathname!==location.pathname ||
      url.searchParams.get('view')!=='coupon-practice') return null;
  const params=new URLSearchParams(url.hash.slice(1));
  const code=params.get('coupon'), sharedRoom=params.get('room');
  return practiceCode.test(code || '') && /^[a-f0-9]{32}$/.test(sharedRoom || '')
    ? {code,room:sharedRoom} : null;
}
const kstFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone:'Asia/Seoul', year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});

function couponTime(value) {
  if (!value) return '';
  const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T')+'Z');
  return Number.isFinite(parsed.getTime()) ? kstFormat.format(parsed) : '';
}

function ticketText(ticket) {
  if (practiceCode.test(ticket.code)) return practiceUrl(ticket.code);
  return [qrTitle, ticket.code, '발행처 '+(ticket.issuer || '기록 없음'), '사용처 '+(ticket.store || '기록 없음'), '혜택 '+ticket.benefit,
    '발급 '+couponTime(ticket.issued_at), '사용기한 '+(couponTime(ticket.expires_at) || '기한 없음')].join('\n');
}

function readCouponCode(text, practice = false) {
  if (practice) {
    const link=readPracticeLink(text.trim());
    if (link) return link.code;
  }
  const lines = text.trim().split(/\r?\n/);
  const title=practice?practiceTitle:qrTitle;
  const code = lines[0] === title ? lines[1] : lines.length === 1 ? lines[0] : '';
  return (practice?practiceCode:couponCode).test(code || '') ? code : null;
}

function makeCouponImage(ticket) {
  const qr = qrcode(0, 'M');
  // The encoder accepts byte strings. Encode Korean text as UTF-8 first.
  qr.addData(String.fromCharCode(...new TextEncoder().encode(ticketText(ticket))), 'Byte');
  qr.make();
  const cells = qr.getModuleCount();
  const quiet = 4;
  const size = Math.ceil(460/(cells+quiet*2));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (cells+quiet*2)*size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = 'black';
  for (let row=0; row<cells; row++) {
    for (let col=0; col<cells; col++) {
      if (qr.isDark(row,col)) ctx.fillRect((col+quiet)*size,(row+quiet)*size,size,size);
    }
  }
  return canvas.toDataURL('image/png');
}

export { couponTime, makeCouponImage, readCouponCode, readPracticeLink, practiceUrl, practiceCode };
