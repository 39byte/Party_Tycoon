'use strict';

// 글자·숫자·날짜 서식: 게임 상태(game)를 읽지 않음
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatPercent = (x, d = 1) => (x * 100).toFixed(d) + '%';

function formatWon(n) {
  const s = n < 0 ? '-' : '', a = Math.abs(n);
  if (a >= 99995000) return s + (+(a / 1e8).toFixed(a >= 1e10 ? 0 : a >= 1e9 ? 1 : 2)).toLocaleString() + '억'; // 9,999.5만부터는 '10,000만' 대신 1억
  if (a >= 1e4) return s + Math.round(a / 1e4).toLocaleString() + '만';
  return s + Math.round(a) + '원';
}

const WEEKDAYS = '일월화수목금토';
function fdate(d) { const t = Logic.dayToDate(d); return `${t.getUTCFullYear()}.${String(t.getUTCMonth() + 1).padStart(2, '0')}.${String(t.getUTCDate()).padStart(2, '0')} (${WEEKDAYS[t.getUTCDay()]})`; }
const shortDate = d => fdate(d).slice(0, 10);
const sexName = g => g === 'F' ? '여' : '남';
