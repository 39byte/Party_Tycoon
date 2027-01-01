'use strict';

// ---------- 모달·토스트 ----------
let modalOpener = null;
const setBgInert = on => document.querySelectorAll('#top,.app').forEach(e => e.toggleAttribute('inert', on)); // 모달 뒤 화면은 키보드·포인터·스크린리더 모두 막음

// 팝업 배너 그림(asset/popup/): 제목에 맞는 첫 항목. img를 직접 주면 그게 우선, img: '' 이면 그림 없음
const POP_IMG = [
  [/TV 토론/, 'pres_debate'], [/^집권 성공/, 'ending_victory'], [/헌법재판소/, 'impeachment_court'], [/비상계엄/, 'martial_law'],
  [/촛불|탄핵소추/, 'candlelight_rally'], [/단일화|합당/, 'coalition_handshake'],
  [/검찰|전직 대통령 수사/, 'prosecution'], [/유죄|무죄|법원 판단|당선무효/, 'court_verdict'],
  [/음주운전|부동산 투기|갑질|논문 표절|막말|성비위|특혜|유용 의혹|이해충돌|비리|가짜뉴스/, 'press_scandal'],
  [/국정감사|필리버스터|회의장 점거|인사청문회|예산안|본회의 표결/, 'assembly_session'], [/대통령 정책 발표|공포 또는 거부권|영수회담/, 'presidential_briefing'],
  [/남북 정상회담/, 'inter_korean_summit'], [/경제 위기|수출 규제/, 'economic_crisis'], [/감염병|의무복무/, 'health_crisis'],
  [/집중호우|대형 참사/, 'disaster_scene'], [/당 대표 피습/, 'leader_attack'], [/계파 갈등|문자 폭탄|의원 탈당|분당|집단 탈당|비주류의 요구/, 'party_turmoil'],
];

function openModal({ title, tip, html, buttons = [], wide, dismiss = true, onOpen, tut, img }) {
  if (!modalOpen) modalOpener = document.activeElement;
  modalOpen = true; setBgInert(true);
  const root = $('#modalRoot');
  img ??= POP_IMG.find(([re]) => re.test(title))?.[1];

  root.innerHTML = `<div class="scrim"><div class="modal ${wide ? 'wide' : ''} ${wide === 'x' ? 'xwide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${escapeHtml(title)}${tip ? infoTip(tip) : ''}</h2>${img ? `<img class="pimg" src="asset/popup/${img}.jpg" alt="">` : ''}<div>${html}</div>${buttons.length ? `<div class="btns" style="margin-top:16px;justify-content:flex-end">${buttons.map((b, i) => `<button class="btn ${b.pri ? 'pri' : ''}" data-b="${i}">${escapeHtml(b.t)}</button>`).join('')}</div>` : ''}</div></div>`;
  const m = root.querySelector('.modal');

  root.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const bt = buttons[+b.dataset.b]; Sound.sfx('click'); closeModal(); if (bt.fn) bt.fn(); });
  if (dismiss) root.querySelector('.scrim').onclick = ev => { if (ev.target === ev.currentTarget) closeModal(); };
  root.dataset.dismiss = dismiss ? '1' : '';

  sentWrap(m);
  if (onOpen) onOpen(m);
  modalChoices().forEach((b, i) => { const k = Sound.set.keys['c' + (i + 1)]; b.insertAdjacentHTML('afterbegin', `<kbd class="ck" aria-hidden="true">${escapeHtml(keyName(k))}</kbd>`); b.setAttribute('aria-keyshortcuts', keyName(k)); });
  if (tut) tutOpen(tut);
  (m.querySelector('[autofocus]') || m.querySelector('button:not(.info),input,select'))?.focus({ preventScroll: true }); // (i)는 건너뜀: 포커스되면 설명이 바로 펼쳐짐
  m.scrollTop = root.querySelector('.scrim').scrollTop = 0; m.querySelectorAll('.tblwrap,.log').forEach(e => e.scrollTop = 0); // 팝업은 항상 맨 위부터
}

function closeModal() { $('#modalRoot').innerHTML = ''; modalOpen = false; setBgInert(false); renderAll(); if (modalOpener?.isConnected) modalOpener.focus({ preventScroll: true }); modalOpener = null; if (left || turnStart) turnTimer = setTimeout(runTurn, 90); }

// 팝업 선택지 1~4번 단축키 대상: 본문 선택지(.choices)가 있으면 그것, 없으면 아래 버튼줄
function modalChoices() {
  const m = $('#modalRoot .modal'); if (!m) return [];
  const c = m.querySelectorAll('.choices .btn');
  return [...(c.length ? c : m.querySelectorAll(':scope>.btns [data-b]'))].slice(0, 4);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalOpen && $('#modalRoot').dataset.dismiss) closeModal();
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const K = Sound.set.keys, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

  if (modalOpen) {
    const n = ['c1', 'c2', 'c3', 'c4'].findIndex(c => K[c] === k), b = n >= 0 && modalChoices()[n];
    if (b && !b.disabled) { e.preventDefault(); b.click(); }
    return;
  }

  if (!GameState.current) return;
  if (k === K.end && !/BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); endTurn(); }
});

// 알림: 굵은 제목(무슨 일인지) + 아랫줄 설명. 제목을 안 주면 '제목: 설명' 꼴에서 떼고, 그것도 없으면 종류 이름
function toast(msg, type = '', head) {
  const [ico, dh] = { ok: ['i-star', '완료'], bad: ['i-bolt', '경고'], sys: ['i-bell', '시스템'] }[type] || ['i-bell', '알림'];
  if (!head) { const m = /^([^:.]{2,24}): (.+)$/s.exec(msg); if (m) [, head, msg] = m; else head = dh; }
  const el = document.createElement('div'); el.className = 'toast ' + type; el.setAttribute('role', type === 'bad' ? 'alert' : 'status');
  el.style.setProperty('--d', clamp(msg.length * 70, 4000, 9000) + 1000 + 'ms'); // 긴 알림은 오래 띄움
  el.innerHTML = `<span class="tico">${icon(ico)}</span><div><b>${escapeHtml(head)}</b><p>${escapeHtml(msg)}</p></div><button class="tx" aria-label="알림 닫기">×</button><i class="tbar"></i>`;
  const close = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 160); };
  sentWrap(el); el.querySelector('.tx').onclick = close; el.querySelector('.tbar').onanimationend = close;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) setTimeout(() => el.remove(), 7000); // 애니메이션이 꺼지면 막대 종료 신호가 없음

  // 위쪽 끝을 상단 배너(선거 등) 위쪽 끝에, 배너가 없으면 사이드 메뉴 '본부' 버튼 위쪽 끝에 맞춤(휴대폰처럼 메뉴가 아래 탭바면 CSS 기본값)
  const bn = $('#banner'), nb = (bn && !bn.hidden ? bn.querySelector('.bn') || bn : $('nav button'))?.getBoundingClientRect(); $('#toasts').style.top = !matchMedia('(max-width:640px)').matches && nb && nb.top > 0 && nb.top < innerHeight / 2 ? nb.top + 'px' : '';
  $('#toasts').appendChild(el);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

