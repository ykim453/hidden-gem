import qrcode from '../vendor/qrcode-generator.js';
import { room } from './api.js';

const qrTitle = '숨은 보석 옆가게 쿠폰';
const practiceTitle = '숨은 보석 체험 쿠폰';
const couponCode = /^G-[A-F0-9]{12}$/;
const shortCouponCode = /^\d{6}$/;
const practiceCode = /^D-[A-F0-9]{12}$/;
const stampCode = /^[0-9A-F]{12}$/;

function formatShortCode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 6 ? digits.slice(0, 3) + ' ' + digits.slice(3) : String(value || '');
}

function normalizeCouponInput(raw) {
  const trimmed = String(raw || '').trim();
  const upper = trimmed.toUpperCase();
  if (couponCode.test(upper)) return upper;
  const digits = trimmed.replace(/[\s-]/g, '');
  if (shortCouponCode.test(digits)) return digits;
  return '';
}

function couponUrl(code, sharedRoom = room) {
  const url = new URL(location.pathname, location.origin);
  if (code) url.searchParams.set('coupon', code);
  url.hash = new URLSearchParams({room:sharedRoom});
  return url.href;
}

function readCouponLink(text) {
  let url;
  try { url=new URL(text); } catch { return null; }
  if (url.origin!==location.origin || url.pathname!==location.pathname) return null;
  const code=(url.searchParams.get('coupon') || '').trim().toUpperCase();
  const sharedRoom=new URLSearchParams(url.hash.slice(1)).get('room') || '';
  return couponCode.test(code)
    ? {code, room:/^[a-f0-9]{32}$/.test(sharedRoom) ? sharedRoom : undefined} : null;
}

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

function defaultReceiptRef() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Asia/Seoul', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
  }).formatToParts(new Date());
  const part = type => parts.find(item => item.type === type)?.value || '00';
  const suffix = String(Math.floor(Math.random() * 90) + 10);
  return `${part('year')}${part('month')}${part('day')}-${part('hour')}${part('minute')}${part('second')}-${suffix}`;
}

function ticketText(ticket) {
  if (practiceCode.test(ticket.code)) return practiceUrl(ticket.code);
  if (couponCode.test(ticket.code)) return couponUrl(ticket.code);
  return [qrTitle, ticket.code, '발행처 '+(ticket.issuer || '기록 없음'), '사용처 '+(ticket.store || '기록 없음'), '혜택 '+ticket.benefit,
    '발급 '+couponTime(ticket.issued_at), '사용기한 '+(couponTime(ticket.expires_at) || '기한 없음')].join('\n');
}

function readCouponCode(text, practice = false) {
  const trimmed = String(text || '').trim();
  if (practice) {
    const link=readPracticeLink(trimmed);
    if (link) return link.code;
  } else {
    const link=readCouponLink(trimmed);
    if (link) return link.code;
  }
  const lines = trimmed.split(/\r?\n/);
  const title=practice?practiceTitle:qrTitle;
  const code = (lines[0] === title ? lines[1] : lines.length === 1 ? lines[0] : '').trim().toUpperCase();
  return (practice?practiceCode:couponCode).test(code || '') ? code : null;
}

function readStampCode(text) {
  const lines = String(text || '').trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const candidate = lines[0] === '숨은 보석 도장 카드' && lines[1] ? lines[1] : lines[0] || '';
  const clean = candidate.replace(/^S-/i, '').replace(/[\s-]/g, '').toUpperCase();
  return stampCode.test(clean) ? clean : null;
}

function renderQrDataUrl(text) {
  const qr = qrcode(0, 'M');
  // The encoder accepts byte strings. Encode UTF-8 text first.
  qr.addData(String.fromCharCode(...new TextEncoder().encode(text)), 'Byte');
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

function makeCouponImage(ticket) {
  return renderQrDataUrl(ticketText(ticket));
}

function makeStampQrImage(code) {
  const clean = String(code || '').replace(/[\s-]/g, '').toUpperCase();
  return renderQrDataUrl('S-' + clean);
}

export {
  couponTime, defaultReceiptRef, makeCouponImage, makeStampQrImage,
  couponUrl, readCouponLink, readCouponCode, readStampCode,
  readPracticeLink, practiceUrl, couponCode, shortCouponCode, practiceCode, stampCode,
  formatShortCode, normalizeCouponInput
};
