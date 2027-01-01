'use strict';

// ---------- 시작 ----------
(function boot() {
  // 상단바(배너 포함) 높이를 따라오는 칸의 기준으로
  new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', $('#top').offsetHeight + 'px')).observe($('#top'));
  new ResizeObserver(markLead).observe($('#main'));
  GameState.replace(loadSave());
  if (GameState.current) askResume();
  else newGameModal();
  if (location.hash.includes('qr=')) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); qrRecv(h); } // QR로 연 링크면 세이브 받기
})();

// 저장 기록이 있을 때: 이어하기 / 새 게임 / 불러오기. 새로 고침하면 Enter로 바로 이어하기
function askResume() {
  renderAll();
  openModal({ title: '정당 키우기', html: `<p><b>${escapeHtml(party('P').name)}</b> | ${fdate(Clock.day)} 저장 기록이 있습니다.</p><p class="small muted">난이도: <b>${escapeHtml(difficulty().n)}</b> (설정에서 바꿀 수 있습니다)</p>`, dismiss: false, buttons: [{ t: '새 게임', fn: newGameModal }, { t: '이어하기', pri: true }], onOpen: addImportButton });
  if (GameState.current.over) gameOver(GameState.current.over.title, GameState.current.over.text);
}

function addImportButton(m) {
  const f = document.createElement('button'); f.className = 'btn'; f.type = 'button'; f.textContent = '불러오기'; f.onclick = () => $('#importFile').click();
  m.querySelector('[data-b="0"]').after(f); m.querySelector('.btns').style.justifyContent = 'flex-start';
  const go = m.querySelector('[data-b="1"]'); go.style.marginLeft = 'auto'; go.setAttribute('autofocus', '');
}

// 대선 단일화 제안 트리거(선거운동기간, 우리 후보가 앞설 때 한 번)
setInterval(() => {
  if (!GameState.current || GameState.current.over || modalOpen || left || turnStart || GameState.current.queue.some(q => q.ev === 'unify')) return; // 턴 사이 쉬는 동안에만, 한 번에 한 건
  // 대선 선거운동기간에 우리가 앞서면 작은 당(푸른내일당·반석당)이 단일화를 제안. 당마다 한 번, 한 번에 하나씩
  for (const c of activeCamps()) if (c.type === 'pres' && !uniId(c)) {
    const asked = c.uniAsk ??= [], id = TR_IDS.slice(2).find(x => Election.rivals(c)[x] && !asked.includes(x) && !(x === 'D' && party('P').ideo > 0) && !(x === 'C' && party('P').ideo < 0) && GameState.current.pub.P > party(x).poll); // 반석당(보수)은 진보, 푸른내일당(중도진보)은 보수 정당과 단일화하지 않음
    if (id) { asked.push(id); GameState.current.queue.push({ ev: 'unify', key: c.key, id }); processQueue(); save(); return; } // 바로 띄움(다음 턴까지 미루면 선거가 먼저 끝날 수 있음)
  }
}, 1000);

// 웹게임: 홈 화면 설치·오프라인 실행(sw.js), 저장 데이터가 브라우저 정리로 지워지지 않게 요청
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
