'use strict';
// ---------- 렌더링 ----------
// 메뉴 순서: 당 운영·정당·교섭·선거 | 의회·법원·청와대·지방정부 | 읽을거리. NAV_SEP 뒤에 구분선(wide는 위 간격 넓게)
const TABS = [['home', '본부', 'i-home'], ['org', '조직·지역', 'i-map'], ['act', '활동', 'i-mega'], ['people', '인재', 'i-users'], ['party', '정당', 'i-flag'], ['neg', '교섭', 'i-deal'], ['elec', '선거', 'i-vote'], ['fin', '재정', 'i-wallet'], ['office', '국회', 'i-gov'], ['court', '법원', 'i-court'], ['pres', '청와대', 'i-bh'], ['admin', '지방 정부', 'i-city'], ['log', '언론', 'i-news'], ['law', '법령', 'i-law'], ['guide', '가이드', 'i-book'], ['ach', '업적', 'i-star']];
const NAV_SEP = { fin: '', admin: ' wide' };
const icon = id => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;
// 패널이 읽음 처리(지역 소식)를 하므로 탭 배지는 패널 다음에 그림
function renderAll() { if (!GameState.current) return; renderTop(); renderPanel(); renderNav(); }
// 상단바 그림(asset/remake/상단바): 짙은 윤곽선의 채색 아이콘 | 당 문장
const hudSvg = (b, c = 'hic') => `<svg class="${c}" viewBox="0 0 32 32" aria-hidden="true"><g stroke="#10141c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${b}</g></svg>`;
const HUD_IC = {
  cal: '<rect x="4" y="6" width="24" height="22" rx="3" fill="#f0e5c9"/><path d="M4 9a3 3 0 0 1 3-3h18a3 3 0 0 1 3 3v4H4z" fill="#c4473a"/><path d="M10 3v6M22 3v6" fill="none"/><path d="M9 18h3M15 18h3M21 18h2M9 23h3M15 23h3" fill="none" stroke="#5c5142"/>',
  coin: '<circle cx="16" cy="16" r="13" fill="#c99d4a"/><circle cx="16" cy="16" r="8.5" fill="#e8c46a"/><path d="M12 13l2 7 2-5 2 5 2-7M11 16h10" fill="none"/>',
  up: '<path d="M16 3L29 17h-7v12H10V17H3z" fill="#6fa394"/>',
  down: '<path d="M16 29L3 15h7V3h12v12h7z" fill="#d0594b"/>',
  flat: '<path d="M29 16L17 4v7H3v10h14v7z" fill="#b8a98a"/>',
  stamp: '<path d="M12 4h8l-2 6v7h6a3 3 0 0 1 3 3v3H5v-3a3 3 0 0 1 3-3h6v-7z" fill="#c99d4a"/><rect x="5" y="25" width="22" height="4" rx="1.5" fill="#8a6a2e"/>',
  city: '<path d="M4 29V13h8v16zM14 29V4h14v25z" fill="#8fa6bd"/><path d="M18 10h2M23 10h1M18 16h2M23 16h1M18 22h2M23 22h1M7 18h2M7 23h2" fill="none"/>',
  users: '<circle cx="22" cy="11" r="5" fill="#b8a98a"/><path d="M15 28c0-7 3-9 7-9s8 2 8 9z" fill="#b8a98a"/><circle cx="11" cy="10" r="6" fill="#f0e5c9"/><path d="M2 29c0-8 4-11 9-11s9 3 9 11z" fill="#f0e5c9"/>',
  gov: '<path d="M16 3L30 12H2z" fill="#f0e5c9"/><path d="M6 13h4v12H6zM14 13h4v12h-4zM22 13h4v12h-4z" fill="#f0e5c9"/><rect x="3" y="25" width="26" height="4" fill="#b8a98a"/>',
  vote: '<path d="M10 3h12v13H10z" fill="#f0e5c9"/><path d="M13 9l3 3 4-5" fill="none"/><path d="M4 16h24v13H4z" fill="#5d76a6"/><path d="M9 16h14" fill="none"/>',
  gear: '<path d="M13.5 3h5l.8 3.6 2.4 1 3.1-2 3.5 3.6-2 3.1 1 2.4 3.7.8v5l-3.700 .8-1 2.4 2 3.1-3.500 3.5-3.100-2-2.4 1-.8 3.700h-5l-.8-3.700-2.4-1-3.100 2-3.600-3.500 2-3.100-1-2.4-3.600-.8v-5l3.600-.8 1-2.4-2-3.1 3.600-3.600 3.100 2 2.4-1z" transform="translate(1.6 1.2) scale(.9)" fill="#d5dae2"/><circle cx="16" cy="16" r="4.5" fill="#354052"/>',
  disk: '<path d="M4 6a2 2 0 0 1 2-2h18l4 4v18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#d5dae2"/><path d="M9 4h13v9H9z" fill="#354052"/><path d="M8 28V18h16v10z" fill="#f0e5c9"/><path d="M12 22h8M12 25h8" fill="none"/>',
};
const hudIc = k => hudSvg(HUD_IC[k]);
// 당 문장: 금색 다섯 꽃잎 + 당 색 원
const EMBLEM = hudSvg(`${[0, 72, 144, 216, 288].map(a => `<path transform="rotate(${a} 16 16)" d="M16 16C7 13 8 2 16 2s9 11 0 14z" fill="#d9ae55"/>`).join('')}<circle cx="16" cy="16" r="6" fill="var(--party)"/><circle cx="16" cy="16" r="2" fill="#f0d48e"/>`, 'emb');
function renderTop() {
  if (!GameState.current) return;
  document.documentElement.style.setProperty('--party', party('P').color);
  { const [r, g, b] = [1, 3, 5].map(i => parseInt(party('P').color.slice(i, i + 2), 16)); document.documentElement.style.setProperty('--on-party', .299 * r + .587 * g + .114 * b > 150 ? '#0B1220' : '#FFFFFF'); } // 당 색 위 글자색(밝은 당 색은 검정)
  document.documentElement.dataset.ap = GameState.current.ap < 1 ? '0' : ''; document.documentElement.dataset.camp = activeCamps().length ? '1' : ''; // 스킨(그래픽 노블)이 띠 색·CTA 반짝임에 씀
  const upcoming = nextElection(), support = GameState.current.pub, ban = pollBanned();
  const prev = GameState.current.hist.at(-2)?.P, diff = prev == null ? 0 : +(+support.P.toFixed(1) - prev).toFixed(1), trend = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'; // 지난 조사 대비 지지율 추세
  const statHtml = (k, ic, l, v, cls = '', tip = '') => `<div class="stat" data-s="${k}" ${tip ? `title="${tip}"` : ''}>${tip ? `<span class="sr">${tip}</span>` : ''}${hudIc(ic)}<span>${l}</span><b class="num ${cls}">${v}</b></div>`;
  // 버튼은 한 번만 만들고 숫자만 갱신 (매 틱 다시 그리면 빠른 속도에서 클릭이 씹힘)
  if (!$('#stats')) {
    $('#top').innerHTML = `<div class="brand">${EMBLEM}<span id="pname"></span></div><div class="stats num" id="stats"></div>
    <div class="ctrls">
      <button class="ib" id="setBtn" aria-label="설정" title="설정">${hudIc('gear')}</button>
      <button class="ib" id="saveBtn" aria-label="저장" title="저장">${hudIc('disk')}</button>
      <button class="btn pri" id="endTurn" title="턴 종료 (${escapeHtml(endKey())})" aria-keyshortcuts="${escapeHtml(endKey())}"></button>
    </div><div class="banner" id="banner" role="region" aria-label="주요 일정" hidden></div>`;
    lastBn = null;
    $('#endTurn').onclick = endTurn;
    $('#setBtn').onclick = () => settingsModal();
    $('#saveBtn').onclick = () => settingsModal(true);
  }
  $('#pname').textContent = party('P').name;
  $('#stats').innerHTML = [ // 순서는 시안(상단바): 날짜 | 자금 | 지지율 | 행동력, 그 뒤 나머지
    statHtml('date', 'cal', `${turnNo()}턴 | ${GameState.current.phase === 'prep' ? `창준위 D-${Math.max(0, LAW.prepDays - Clock.day)}` : '정식 정당'}`, fdate(Clock.day)),
    statHtml('money', 'coin', '자금', formatWon(GameState.current.money), GameState.current.money < 0 ? 'bad' : ''),
    statHtml('poll', trend, ban ? '지지율(내부조사)' : '지지율', support.P.toFixed(1) + '%', '', trend === 'flat' ? '지난 조사와 같음' : `지난 조사보다 ${diff > 0 ? '+' : ''}${diff}%p`),
    statHtml('ap', 'stamp', '행동력', `${GameState.current.ap}/${apMax()}`, GameState.current.ap ? '' : 'bad'),
    aapMax() ? statHtml('aap', 'city', '행정 행동력', `${GameState.current.aap}/${aapMax()}`, GameState.current.aap ? '' : 'bad') : '',
    statHtml('mem', 'users', '당원', totalMembers().toLocaleString()),
    statHtml('seat', 'gov', '국회 의석', seatTotal('P')),
    upcoming ? statHtml('next', 'vote', upcoming.name.replace(/^제\d+(대|회) /, ''), 'D-' + (upcoming.day - Clock.day)) : ''].join('');
  renderBanner();
  const endButton = $('#endTurn'); endButton.disabled = !!left || !!turnStart || !!GameState.current.over; endButton.textContent = left ? `진행 중 ${TURN - left}/${TURN}일` : '턴 종료';
}
function renderNav() {
  const nav = $('#nav'), vis = (tutUnlock(), TABS.filter(([k]) => tabOk(k)));
  const pend = Calendar.camps().filter(c => !Election.filing(c) && Clock.day <= c.day - LAW.regDeadline[c.type]).length + Calendar.byes().filter(ByElection.openForMe).length;
  const cases = GameState.current.cases.filter(c => !c.mine).length;
  const unread = regionList.filter(r => !autoOn(r.k) && rUnread(r.k)).length; // 행정 자동화 중이면 지방 정부 탭 새 소식 알림 끔
  const badge = { elec: GameState.current.phase === 'reg' ? pend : 0, court: cases, admin: unread, log: GameState.current.stand.length, act: GameState.current.alerts.act.length, neg: GameState.current.alerts.neg.length, party: GameState.current.alerts.party.length, people: GameState.current.alerts.people.length, office: GameState.current.alerts.office.length }, badgeSr = { log: '입장 대기 ', elec: '공천·후보 등록이 필요한 선거 ', people: '다시 영입할 수 있음 ', office: '다시 할 수 있는 의회 활동 ', admin: '새 소식 지역 ', act: '다시 할 수 있는 활동 ', party: '다시 교섭할 수 있는 정당 ', neg: '다시 교섭할 수 있는 상대 ' };
  nav.innerHTML = vis.map(([k, n, ic], i) => `<button data-tab="${k}" ${currentTab === k ? 'aria-current="page"' : ''}>${icon(ic)}${n}${badge[k] ? `<span class="badge">${badgeSr[k] ? `<span class="sr">${badgeSr[k]}</span>` : ''}${badge[k]}</span>` : k === 'office' && assembly.billNew && currentTab !== 'office' ? '<span class="badge ndot"><span class="sr">새 법안 발의</span></span>' : ''}</button>${k in NAV_SEP || vis[i + 1]?.[0] === 'log' ? `<hr class="navsep${NAV_SEP[k] ?? ' wide'}">` : ''}`).join(''); // 숨긴 탭 뒤 구분선은 '소식' 앞으로
  nav.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { currentTab = b.dataset.tab; Sound.sfx('click'); renderPanel(); renderNav(); nav.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); $('#main').focus({ preventScroll: true }); });
}
function renderPanel() {
  if (!GameState.current) return;
  if (!tabOk(currentTab)) currentTab = 'home';
  const main = $('#main');
  const y = main.scrollTop, al = GameState.current.alerts[currentTab], fy = currentTab === shownTab ? [...main.querySelectorAll('.follow')].map(e => e.scrollTop) : []; // 안쪽 스크롤 영역(지역 소식 등)도 유지
  if (currentTab !== shownTab) fresh = [];
  if (currentTab === 'office') assembly.billNew = 0;
  if (al && al.length) { fresh = [...fresh, ...al]; GameState.current.alerts[currentTab] = []; }
  shownTab = currentTab;
  main.innerHTML = sceneHead() + ({ pres: pPres, home: pHome, party: pParty, org: pOrg, act: pAct, people: pPeople, elec: pElec, office: pOffice, court: pCourt, admin: () => localAdmin.tab(), neg: pNeg, fin: pFin, law: pLaw, log: pLog, ach: pAch, guide: pGuide })[currentTab]();
  main.scrollTop = y; main.querySelectorAll('.follow').forEach((e, i) => e.scrollTop = fy[i] || 0);
  main.querySelectorAll('[data-go]').forEach(b => b.hidden = !tabOk(b.dataset.go)); // 아직 안 열린 탭으로 가는 버튼은 숨김
  tipify(main); sentWrap(main); fitAppr();
  markLead();
  bindPanel(main);
  main.querySelectorAll('[data-acat]').forEach(b => b.onclick = () => { achCat = +b.dataset.acat; renderAll(); });
  main.querySelectorAll('[data-afilt]').forEach(b => b.onclick = () => { achFilt = b.dataset.afilt; renderAll(); });
}
// 탭 맨 위 장면 그림 + 제목
const SCENE_SUB = {
  home: () => GameState.current.phase === 'prep' ? `창당준비위원회 | 등록 기한 D-${Math.max(0, LAW.prepDays - Clock.day)}` : `${IDEO[party('P').ideo]} 정당 | 대표 ${player().name}`,
  org: () => `시·도당 ${chaptersOk()}곳 | 당원 ${totalMembers().toLocaleString()}명`, act: () => `행동력 ${GameState.current.ap}/${apMax()} | 활동으로 인지도와 신뢰를 쌓으세요`,
  people: () => `인재풀 ${poolList().length}/${POOL_MAX}명`, elec: () => { const ne = nextElection(); return ne ? `${ne.name} D-${ne.day - Clock.day}` : '선거 일정'; },
  office: () => `국회 의석 ${seatTotal('P')}석 / 300`, court: () => `진행 중인 사건 ${GameState.current.cases.length}건`, party: () => `지지율 ${GameState.current.pub.P.toFixed(1)}% | 다른 정당과의 경쟁과 교섭`, neg: () => '원내 의원·원외 인사와의 협상', admin: () => `광역단체장 ${govCount('P')}곳`,
  pres: () => presidency.title(), fin: () => `보유 자금 ${formatWon(GameState.current.money)}`, law: () => '2026년 현행법 요약', log: () => `${turnNo()}턴째 소식`, guide: () => '목표: 대통령 배출', ach: () => `${ACHS.filter(([k]) => GameState.current.ach[k] != null).length}/${ACHS.length} 달성`,
};
const TAB_ART = { home: 45, guide: 30, pres: 45, elec: 60, act: 40, ach: 55, neg: 60, org: 55, fin: 60, log: 60, office: 60, court: 60, admin: 60, people: 20, party: 40, law: 50 }; // 탭키: 그림띠 세로 위치(%). 그림 파일은 asset/tab_art/{탭키}.jpg, 법령은 그림 없음(SVG 장면)
function sceneHead() {
  const n = TABS.find(t => t[0] === currentTab)[1];
  const art = TAB_ART[currentTab]; // 값이 있는 탭은 SVG 장면 대신 그 그림
  return `<div class="scene${art != null ? ' pic' : ''}"${art != null ? ` style="--art:url(asset/tab_art/${currentTab}.jpg);--y:${art}%"` : ''}>${art != null ? '' : ART.scene(currentTab, party('P').color, { name: party('P').name })}<div class="scene-t"><div><h1>${n}</h1><p>${escapeHtml(SCENE_SUB[currentTab]())}</p></div></div></div>`;
}
// 인물 초상: 성별·나이가 없는 인물(의원·원외 인사)은 이름으로 짐작
// 당 대표는 사용자가 올린 사진(party('P').img)이 있으면 그걸 씀. 복사본(후보 등)도 id 0 + 이름으로 알아봄
const face = (p, c, s = 44) => party('P')?.img && p.id === 0 ? `<img class="face" src="${party('P').img}" width="${s}" height="${s}" alt="" style="box-shadow:0 0 0 1.5px ${c},0 2px 6px rgba(2,6,23,.22)">` : p.img && okImg(p.img) ? `<img class="face" src="${p.img}" width="${s}" height="${s}" alt="" style="box-shadow:0 0 0 1.5px ${c},0 2px 6px rgba(2,6,23,.22)">` : ART.face({ name: p.name, gender: p.gender || (FEMALE_NAMES.includes(p.name.slice(1)) ? 'F' : 'M'), age: p.age }, c, s);
// 설명 문구(p.tip)는 가까운 제목 옆 (i) 버튼 안으로 옮김. 마우스를 올리거나 포커스(터치)하면 보임
// 문단(p·li)의 문장마다 .sent로 감쌈. 안쪽 태그(<b> 등)는 통째로 앞 문장에 붙고, 문장이 하나뿐이거나 블록 자식이 있으면 그대로 둠
function sentWrap(root) {
  for (const el of root.querySelectorAll('p, li')) {
    if (el.querySelector('p, li, ul, ol, div, table, button, input, select, label')) continue;
    const groups = [[]];
    for (const n of [...el.childNodes]) {
      if (n.nodeType !== 3) { groups.at(-1).push(n); continue; }
      const parts = n.textContent.split(/(?<=[.?!])\s+(?=\S)/);
      parts.forEach((t, i) => { if (i) groups.push([]); groups.at(-1).push(document.createTextNode(t)); });
    }
    if (groups.length < 2) continue;
    el.replaceChildren(...groups.flatMap((g, i) => { const sp = document.createElement('span'); sp.className = 'sent'; sp.append(...g); return i ? [' ', sp] : [sp]; }));
  }
}
function tipify(root) {
  const by = new Map();
  for (const p of root.querySelectorAll('p.tip')) {
    let h = null;
    for (let el = p; el && el !== root && !h; el = el.parentElement) {
      for (let x = el.previousElementSibling; x && !h; x = x.previousElementSibling) if (/^(H2|H3|LEGEND)$/.test(x.tagName)) h = x;
      if (el.parentElement?.classList.contains('card')) { h ??= el.parentElement.querySelector('h2,h3'); break; }
    }
    if (h) by.set(h, [...(by.get(h) || []), p]);
  }
  let n = 0;
  for (const [h, ps] of by) {
    h.insertAdjacentHTML('beforeend', `<span class="tipw"><button type="button" class="info" aria-label="설명 보기" aria-describedby="tip${n}">i</button><span class="tipbox" role="tooltip" id="tip${n++}"></span></span>`);
    h.lastElementChild.lastElementChild.append(...ps);
  }
}
let itipN = 0;
const infoTip = html => `<span class="tipw"><button type="button" class="info" aria-label="설명 보기" aria-describedby="itip${++itipN}">i</button><span class="tipbox" role="tooltip" id="itip${itipN}">${html}</span></span>`;
// 툴팁은 화면 기준(fixed)으로 버튼 아래에, 넘치면 위에
function placeTip(b) {
  const box = b.nextElementSibling, r = b.getBoundingClientRect();
  box.style.left = Math.max(8, Math.min(r.left - 12, innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top = (r.bottom + 8 + box.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - box.offsetHeight - 8) : r.bottom + 8) + 'px';
}
document.addEventListener('pointerover', e => { const b = e.target.closest?.('.info, .tierbar'); if (b) placeTip(b); });
document.addEventListener('focusin', e => { if (e.target.classList?.contains('info') || e.target.classList?.contains('tierbar')) placeTip(e.target); });
document.addEventListener('click', e => { const b = e.target.closest?.('.info'); if (b) b.focus(); }); // 사파리는 탭으로 버튼에 포커스가 안 감
// 화면 배치(1~3열)에 따라 맨 윗줄이 바뀌므로 그려진 위치로 고름
function markLead() {
  const cs = [...$('#main').querySelectorAll('.card')].filter(c => !c.parentElement.closest('.card')), t = cs.map(c => c.getBoundingClientRect().top), top = Math.min(...t);
  cs.forEach((c, i) => c.classList.toggle('lead', t[i] - top < 4));
}
// 비용·행동력 확인 창. '다시 보지 않기'는 설정(Sound.set.skipCost)에 남고, 설정 창에서 다시 켤 수 있음
function confirmCost(name, cost, ap, run) {
  if (Sound.set.skipCost) return run();
  openModal({ title: name, html: `<p>비용 <b class="num">${cost ? formatWon(dCost(cost)) : '무료'}</b>, ${ap} <b>1</b>을 씁니다. 진행할까요?</p><label class="small"><input type="checkbox" id="skipCost"> 다시 보지 않기</label>`,
    buttons: [{ t: '취소' }, { t: '실행', pri: true, fn: run }],
    onOpen: m => { m.querySelector('#skipCost').onchange = e => { Sound.set.skipCost = e.target.checked; Sound.saveSet(); }; m.querySelector('[data-b="1"]').setAttribute('autofocus', ''); } });
}
// 지도 확대·축소·끌기. 보이는 범위(mapVB)는 다시 그려도 유지, null이면 전체
let mapVB = null;
const MAPVB = [40, 0, 980, 1560];
function mapZoom(svg, modal) {
  const BASE_VIEWBOX = MAPVB, get = () => mapVB || BASE_VIEWBOX.slice();
  const apply = v => {
    const w = clamp(v[2], BASE_VIEWBOX[2] / 8, BASE_VIEWBOX[2]), h = w * BASE_VIEWBOX[3] / BASE_VIEWBOX[2];
    mapVB = w >= BASE_VIEWBOX[2] - 1 ? null : [clamp(v[0], BASE_VIEWBOX[0] - w / 2, BASE_VIEWBOX[0] + BASE_VIEWBOX[2] - w / 2), clamp(v[1], BASE_VIEWBOX[1] - h / 2, BASE_VIEWBOX[1] + BASE_VIEWBOX[3] - h / 2), w, h];
    svg.setAttribute('viewBox', (mapVB || BASE_VIEWBOX).join(' ')); svg.classList.toggle('zoomed', !!mapVB);
  };
  // 화면 px → 지도 좌표. 비율 유지(meet)라 남는 쪽은 가운데 정렬
  const scale = () => { const v = get(), r = svg.getBoundingClientRect(); return Math.max(v[2] / r.width, v[3] / r.height); };
  const toSvgPoint = (cx, cy) => { const v = get(), r = svg.getBoundingClientRect(), s = scale(); return [v[0] + (cx - r.left - (r.width - v[2] / s) / 2) * s, v[1] + (cy - r.top - (r.height - v[3] / s) / 2) * s]; };
  const zoomAt = (f, cx, cy) => { const v = get(), [px, py] = toSvgPoint(cx, cy); apply([px - (px - v[0]) / f, py - (py - v[1]) / f, v[2] / f, v[3] / f]); };
  const mid = () => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  modal.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => b.dataset.zoom === 'reset' ? apply(BASE_VIEWBOX) : zoomAt(b.dataset.zoom === 'in' ? 1.5 : 1 / 1.5, ...mid()));
  // 전체 보기에서 휠을 아래로 굴리면 페이지가 스크롤되게 둠
  svg.addEventListener('wheel', e => { if (!mapVB && e.deltaY > 0) return; e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  // 끌기: 4px 넘게 움직여야 시작(그 전엔 지역 클릭). 손가락은 확대된 상태에서만(전체 보기에선 페이지 스크롤)
  const pts = new Map(); let moved = 0, dist = 0, dragged = false;
  svg.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !mapVB && pts.size === 0) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; dist = 0; if (pts.size === 1) dragged = false; });
  svg.addEventListener('pointermove', e => {
    const p0 = pts.get(e.pointerId); if (!p0) return;
    const p1 = [e.clientX, e.clientY]; pts.set(e.pointerId, p1);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) zoomAt(d / dist, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); dist = d; dragged = true; return; }
    moved += Math.abs(p1[0] - p0[0]) + Math.abs(p1[1] - p0[1]);
    if (moved < 4) return;
    if (!svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId);
    dragged = true; const s = scale(), v = get(); apply([v[0] - (p1[0] - p0[0]) * s, v[1] - (p1[1] - p0[1]) * s, v[2], v[3]]);
  });
  const onPointerUp = e => { pts.delete(e.pointerId); if (pts.size < 2) dist = 0; };
  svg.addEventListener('pointerup', onPointerUp); svg.addEventListener('pointercancel', onPointerUp);
  svg.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
}
function bindPanel(panel) {
  panel.querySelector('[data-disc]')?.addEventListener('click', discModal);
  panel.querySelectorAll('[data-post]').forEach(b => b.onclick = () => { const k = b.dataset.post; postSet(k, +panel.querySelector(`[data-postsel="${k}"]`)?.value); });
  const zoomMap = panel.querySelector('.kmap.zoom'); if (zoomMap) mapZoom(zoomMap, panel);
  // 행정 사업은 사업 고르는 창에 비용이 따로 나오므로 확인 창 없이
  panel.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { const key = b.dataset.act, k = b.dataset.k;
    if (key === 'govern' || (key === 'talent' && talOpen())) return doAct(key, k); // 이어서 영입은 비용 없음
    confirmCost(`${k ? region(k).n + ' ' : ''}${ACT[key].n}`, ACT[key].c(), '행동력', () => doAct(key, k)); });
  panel.querySelectorAll('[data-reg]').forEach(b => {
    b.onclick = () => { selReg = b.dataset.reg; Sound.sfx('click'); renderPanel(); };
    // 지도 지역(SVG)은 버튼이 아니라 키보드 선택을 직접 붙임. Space가 턴 종료로 새지 않게 막음
    if (!(b instanceof HTMLButtonElement)) b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); b.onclick(); $(`#main [data-reg="${selReg}"]`)?.focus(); } };
  });
  panel.querySelectorAll('[data-up]').forEach(b => b.onclick = () => buyUp(b.dataset.up));
  panel.querySelectorAll('[data-watch]').forEach(b => b.onclick = () => { const k = b.dataset.watch; GameState.current.watch[k] = !GameState.current.watch[k]; save(); renderPanel(); });
  panel.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { currentTab = b.dataset.go; renderAll(); });
  panel.querySelectorAll('[data-lobby]').forEach(b => b.onclick = () => confirmCost(b.dataset.n, 1e7, '행동력', () => assembly.lobby(+b.dataset.lobby)));
  panel.querySelectorAll('[data-feed]').forEach(b => b.onclick = () => { feedF = b.dataset.feed; feedN = 12; renderAll(); });
  panel.querySelectorAll('[data-courtf]').forEach(b => b.onclick = () => { courtF = b.dataset.courtf; Sound.sfx('click'); renderPanel(); });
  panel.querySelectorAll('[data-feedmore]').forEach(b => b.onclick = () => { feedN += 12; renderAll(); });
  panel.querySelectorAll('[data-stand]').forEach(b => b.onclick = () => { const x = GameState.current.stand[+b.dataset.stand]; if (x && !GameState.current.over) showEvent(standEv(x)); });
  panel.querySelectorAll('[data-roll]').forEach(b => b.onclick = () => rollModal(+b.dataset.roll));
  panel.querySelectorAll('[data-stance]').forEach(b => b.onclick = () => { const [id, s] = b.dataset.stance.split('|'); assembly.setStance(+id, +s); });
  panel.querySelectorAll('[data-neg]').forEach(b => b.onclick = () => negModal(b.dataset.neg));
  panel.querySelectorAll('[data-negmp]').forEach(b => b.onclick = () => negMpModal(+b.dataset.negmp));
  panel.querySelector('[data-seatd]')?.addEventListener('toggle', e => seatOpen = e.target.open);
  panel.querySelectorAll('[data-ptyhl]').forEach(b => b.onclick = () => { ptyHl = !!b.dataset.ptyhl; Sound.sfx('click'); renderPanel(); });
  panel.querySelectorAll('[data-ptysel]').forEach(b => b.onclick = () => { ptySel = b.dataset.ptysel; Sound.sfx('click'); renderPanel(); });
  panel.querySelector('[data-gmapd]')?.addEventListener('toggle', e => { if (gmapOpen !== e.target.open) { gmapOpen = e.target.open; renderPanel(); } });
  bindEv(panel);
  panel.querySelectorAll('[data-evview]').forEach(b => b.onclick = () => { evSel = b.dataset.evview; Sound.sfx('click'); renderAll(); });
  panel.querySelectorAll('[data-rescat]').forEach(b => b.onclick = () => { resCat = b.dataset.rescat; renderAll(); });
  panel.querySelectorAll('[data-res]').forEach(b => b.onclick = () => resultModal(GameState.current.results.find(r => r.id === +b.dataset.res)));
  panel.querySelectorAll('[data-distc]').forEach(b => b.onclick = () => distModal(Calendar.camp(b.dataset.distc), b.dataset.distk));
  panel.querySelectorAll('[data-prc]').forEach(b => b.onclick = () => prModal(Calendar.camp(b.dataset.prc)));
  panel.querySelector('[data-partyedit]')?.addEventListener('click', partyEdit);
  panel.querySelectorAll('[data-pinfo]').forEach(b => b.onclick = () => { Sound.sfx('click'); personInfo(b.dataset.pinfo); });
  panel.querySelectorAll('[data-rvreg]').forEach(b => b.onclick = () => { rvReg = b.dataset.rvreg; renderAll(); });
  panel.querySelectorAll('[data-rvpg]').forEach(b => b.onclick = () => { rvPg[b.closest('[data-rvpgk]').dataset.rvpgk] = +b.dataset.rvpg; renderAll(); });
  panel.querySelectorAll('[data-dirmgr]').forEach(b => b.onclick = () => { Sound.sfx('click'); dirMode = dirCat = b.dataset.dirmgr; dirPage = 0; openDir(); });
  panel.querySelectorAll('[data-dircat]').forEach(b => b.onclick = () => { dirCat = b.dataset.dircat; dirPage = 0; renderAll(); });
  panel.querySelectorAll('[data-dirpar]').forEach(b => b.onclick = () => { dirPar = b.dataset.dirpar; dirPage = 0; renderAll(); });
  panel.querySelectorAll('[data-dpage]').forEach(b => b.onclick = () => { dirPage = +b.dataset.dpage; renderAll(); panel.querySelector('.dircard')?.scrollIntoView({ block: 'nearest' }); });
  panel.querySelectorAll('[data-negout]').forEach(b => b.onclick = () => negOutModal(+b.dataset.negout));
  panel.querySelectorAll('[data-negf]').forEach(b => b.onclick = () => { negF = b.dataset.negf; mpPage = 0; renderPanel(); });
  panel.querySelectorAll('[data-outf]').forEach(b => b.onclick = () => { outF = b.dataset.outf; outPage = 0; renderPanel(); });
  panel.querySelectorAll('[data-mppage]').forEach(b => b.onclick = () => { mpPage = +b.dataset.mppage; renderPanel(); });
  panel.querySelectorAll('[data-outpage]').forEach(b => b.onclick = () => { outPage = +b.dataset.outpage; renderPanel(); });
  const admList = panel.querySelector('.admlist'), admNewButton = panel.querySelector('[data-admnew]');
  if (admList && admNewButton) { // 가려진 새 소식 카드 찾기: 세로 목록은 아래, 가로 목록(모바일)은 오른쪽
    let tg = null; const upd = () => { const hz = admList.scrollWidth > admList.clientWidth + 1, lr = admList.getBoundingClientRect();
      tg = [...admList.querySelectorAll('.admtile.new')].find(e => { const r = e.getBoundingClientRect(); return hz ? r.left > lr.right - 24 : r.top > lr.bottom - 24; });
      admNewButton.hidden = !tg; admNewButton.classList.toggle('hz', hz); };
    admList.addEventListener('scroll', upd, { passive: true }); requestAnimationFrame(upd);
    admNewButton.onclick = () => tg?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  panel.querySelectorAll('[data-admsel]').forEach(b => b.onclick = () => { admSel = b.dataset.admsel; Sound.sfx('click'); renderPanel(); renderNav(); });
  panel.querySelectorAll('[data-admside]').forEach(b => b.onclick = () => { admSide = b.dataset.admside; renderPanel(); });
  panel.querySelectorAll('[data-ralert]').forEach(b => b.onclick = () => openModal({ title: '지역 소식 알림 설정',
    html: `<div class="btns"><button class="btn sm" data-rall="1">전체 켜기</button><button class="btn sm" data-rall="">전체 끄기</button></div><p class="small muted" style="margin-top:10px">끈 지역은 새 소식이 나와도 지역 버튼의 점과 지방 정부 탭 배지를 띄우지 않습니다. 직접 바꾸지 않은 지역은 우리 당 단체장이 있는 곳만 켜집니다.</p><div class="ralerts">${R_ADM.map(r => `<label class="sw">${r.n}<input type="checkbox" role="switch" data-ralk="${r.k}" ${rAlert(r.k) ? 'checked' : ''}></label>`).join('')}</div>`,
    buttons: [{ t: '닫기', pri: true }],
    onOpen: md => {
      const set = (k, on) => { region(k).alert = on ? 1 : 0; }, done = () => { Sound.sfx('click'); save(); renderPanel(); renderNav(); };
      md.querySelectorAll('[data-ralk]').forEach(c => c.onchange = () => { set(c.dataset.ralk, c.checked); done(); });
      md.querySelectorAll('[data-rall]').forEach(b => b.onclick = () => { const on = !!b.dataset.rall; md.querySelectorAll('[data-ralk]').forEach(c => { c.checked = on; set(c.dataset.ralk, on); }); done(); });
    } }));
  panel.querySelectorAll('[data-autogov]').forEach(b => b.onchange = () => { regSet(GameState.current, 'auto', b.checked ? Object.fromEntries(opsKs().map(k => [k, true])) : {}); Sound.sfx('click'); save(); renderAll(); });
  panel.querySelectorAll('[data-autok]').forEach(b => b.onchange = () => { region(b.dataset.autok).auto = b.checked ? true : undefined; Sound.sfx('click'); save(); renderAll(); });
  panel.querySelectorAll('[data-des]').forEach(b => b.onclick = () => toggleDes(+b.dataset.des));
  panel.querySelectorAll('[data-pedit]').forEach(b => b.onclick = () => personEdit(+b.dataset.pedit));
  panel.querySelectorAll('[data-fire]').forEach(b => b.onclick = () => fire(+b.dataset.fire));
  panel.querySelectorAll('[data-cabpick]').forEach(b => b.onclick = () => cabPick(b.dataset.cabpick));
  panel.querySelectorAll('[data-cabfire]').forEach(b => b.onclick = () => cabFire(b.dataset.cabfire));
  panel.querySelectorAll('[data-cabauto]').forEach(b => b.onclick = cabAuto);
  const yeongsuButton = panel.querySelector('[data-yeongsu]'); if (yeongsuButton) yeongsuButton.onclick = talkModal;
  const autoVetoBox = panel.querySelector('[data-vetoauto]'); if (autoVetoBox) autoVetoBox.onchange = () => presidency.setAutoVeto(autoVetoBox.checked);
  // 인재 이름 검색: 입력할 때마다 다시 그리고 입력창 포커스·커서를 되살림. 한글 조합 중에는 다시 그리지 않음(조합이 깨짐)
  const searchBox = panel.querySelector('[data-psearch]');
  if (searchBox) { const go = () => { const at = searchBox.selectionStart; talentSearch = searchBox.value; pPage = 0; renderPanel(); const n = $('#main [data-psearch]'); n?.focus(); n?.setSelectionRange(at, at); };
    searchBox.oninput = e => { if (!e.isComposing) go(); }; searchBox.addEventListener('compositionend', go); }
  panel.querySelectorAll('[data-pinc]').forEach(b => b.onclick = () => { const k = b.dataset.pinc; if (k) talentRoleFilter[k] = !talentRoleFilter[k]; else for (const x in talentRoleFilter) delete talentRoleFilter[x]; pPage = 0; renderAll(); });
  panel.querySelector('details.dd')?.addEventListener('toggle', e => talentSortOpen = e.target.open);
  panel.querySelectorAll('[data-psort]').forEach(b => b.onclick = () => { talentSortOpen = true; const k = b.dataset.psort; pDir = k === pSort ? -pDir : k === 'def' ? 1 : -1; pSort = k; pPage = 0; renderAll(); });
  panel.querySelectorAll('[data-pth]').forEach(b => b.onclick = () => { const k = b.dataset.pth; pDir = k === pSort ? -pDir : -1; pSort = k; pPage = 0; renderAll(); });
  panel.querySelectorAll('[data-pview]').forEach(b => b.onclick = () => { pView = b.dataset.pview; pPage = 0; renderAll(); });
  panel.querySelectorAll('[data-pfac]').forEach(b => b.onclick = () => { pFac = b.dataset.pfac === '' ? null : +b.dataset.pfac; pPage = 0; renderAll(); });
  panel.querySelectorAll('[data-pqf]').forEach(b => b.onclick = () => { const k = b.dataset.pqf; talentQuickFilter[k] = !talentQuickFilter[k]; pPage = 0; renderAll(); });
  panel.querySelectorAll('[data-ppage]').forEach(b => b.onclick = () => { pPage = +b.dataset.ppage; renderAll(); panel.querySelector('.phead')?.scrollIntoView({ block: 'nearest' }); });
  panel.querySelectorAll('[data-register]').forEach(b => b.onclick = () => registerCands(b.dataset.register));
  panel.querySelectorAll('[data-bye]').forEach(b => b.onclick = () => byeModal(+b.dataset.bye));
  panel.querySelectorAll('[data-nomauto]').forEach(b => b.onclick = () => nomAutoAsk(b.dataset.nomauto));
  panel.querySelectorAll('[data-nomopt]').forEach(b => b.onchange = () => { nomPref[b.dataset.nomopt] = b.checked; Sound.sfx('click'); renderPanel(); });
  const registerButton = panel.querySelector('#regParty'); if (registerButton) registerButton.onclick = registerParty;
  panel.querySelectorAll('[data-camp]').forEach(el => el.addEventListener('change', () => { draftChange(el); }));
  panel.querySelectorAll('input[type=number][data-camp], input[type=range][data-camp]').forEach(el => el.addEventListener('input', () => draftChange(el, true)));
}
// 활동 카드(시안 '풀블리드 일러스트'): 제목·상태 태그·종·설명(+후원·방송 광고는 현황 칸) | 아래 띠에 비용·행동력·재사용과 실행 버튼(못 하면 이유를 짧게)
// watch: 재사용 알림 토글을 붙임(활동 탭의 전국 활동)
function actBtn(key, k, watch) {
  const a = ACT[key], w = blockReason(key, k), cost = dCost(a.c()), on = !!GameState.current.watch[key], cdk = key + (k ? ':' + k : '');
  const cdT = (GameState.current.cd[cdk] || 0) > Clock.day ? Math.ceil((GameState.current.cd[cdk] - Clock.day) / TURN) : 0, offCamp = a.camp && !activeCamps().length;
  const bell = watch && a.cd ? `<button class="ib bell" data-watch="${key}" aria-pressed="${on}" aria-label="재사용 알림" title="재사용 알림 ${on ? '켜짐' : '꺼짐'}">${icon('i-bell')}</button>` : '';
  const tags = [fresh.includes(cdk) && ['ok', '다시 가능'], cdT && ['wait', `대기 ${cdT}턴`], key === 'online' && GameState.current.up.digital && ['ok', '플랫폼 +30%'], key === 'policy' && GameState.current.up.inst && ['ok', '연구소 +50%'],
    key === 'recruit' && GameState.current.up.academy && ['ok', '교육원 +30%'], key === 'fund' && unityOn() && postOf('sec') && ['ok', '사무총장 보정'], a.camp && ['bad', '선거운동 전용']].filter(Boolean).map(([c, t]) => `<span class="tag ${c}">${t}</span>`).join('');
  const short = { '행동력 소진': '행동력 없음', '행정 행동력 소진': '행동력 없음', '자금 부족': '자금 부족', '턴 진행 중': '진행 중', '게임 종료': '종료' }[w] || (cdT ? `${cdT}턴 뒤 가능` : offCamp ? '기간 외' : '불가');
  const label = w ? short : key === 'talent' && talOpen() ? '이어서 영입' : key === 'policy' ? '분야 선택' : '실행';
  let box = '';
  if (key === 'fund') { const y = Logic.dayToDate(Clock.day).getUTCFullYear(), got = GameState.current.fund.year === y ? GameState.current.fund.raised : 0, cap = fundCap(), ey = SCHED.some(e => Logic.dayToDate(e.day).getUTCFullYear() === y);
    box = `<div class="fb-box"><div><span>${y}년 모금${ey ? ' (선거 해 2배)' : ''}</span><b class="g num">${formatWon(got)} / ${formatWon(cap)}</b></div><div class="fb-bar"><i style="width:${Math.min(100, got / cap * 100).toFixed(1)}%"></i></div></div>`; }
  if (key === 'tvad' && !offCamp) box = `<div class="fb-box"><div><span>이번 선거기간 방송 광고</span><b class="num">${Math.max(...activeCamps().map(c => c.tv || 0))} / ${difficulty().tv}회</b></div></div>`;
  return `<div class="act fb" data-k="${key}"><div class="fb-art" aria-hidden="true">${ART.act(key)}</div>
    <div class="fb-top"><div class="hd"><h3>${a.n}</h3>${tags}${bell}</div><p title="${escapeHtml(a.d)}">${a.s || a.d}</p>${w && short === '불가' ? `<div class="why">${escapeHtml(w)}</div>` : ''}${box}</div>
    <div class="fb-ft"><span class="c cost">${cost ? formatWon(cost) : '무료'}</span><span class="c ap">${key === 'govern' ? '행정 AP' : 'AP'} 1</span>${a.cd ? `<span class="cd">재사용 ${Math.ceil(a.cd / TURN)}턴</span>` : ''}
      <button class="btn pri run" data-act="${key}" ${k ? `data-k="${k}"` : ''} ${w ? `disabled title="${escapeHtml(w)}"` : ''}>${label}</button></div></div>`;
}

const NAME_MAX = 3, nameErr = n => [...n].length > NAME_MAX ? `이름은 ${NAME_MAX}글자까지 지을 수 있습니다.` : ''; // 인물 이름(당 이름 제외)
const partyNameErr = name => {
  const clash = Object.values(PARTY_DEF).find(x => name.replace(/당$/, '') && (x.name.includes(name.replace(/당$/, '')) || name.includes(x.name.replace(/당$/, ''))));
  return !name ? '정당 이름을 입력하세요.' : clash ? `기존 등록 정당 '${clash.name}'과(와) 뚜렷이 구별되지 않습니다 (정당법 제41조).` : '';
};
// 본부 탭 연필 버튼: 당 이름·슬로건·색 바꾸기
// 프로필 사진: 모달(m) 안에 자르기 창을 띄워 드래그·확대로 정사각형 영역을 고르게 하고, 128px WEBP로 줄여 done(dataURL)에 넘김(세이브 크기 억제)
function leaderImg(file, done, modal) {
  if (!file) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { Sound.sfx('bad'); return toast('JPG, PNG, WEBP 파일만 올릴 수 있습니다.', 'sys', '대표 사진'); }
  const url = URL.createObjectURL(file), image = new Image();
  image.onload = () => {
    modal.querySelector('.crop')?.remove();
    const VIEW_SIZE = 240, baseScale = VIEW_SIZE / Math.min(image.width, image.height), box = document.createElement('div');
    box.className = 'crop';
    box.innerHTML = `<div class="cropv" tabindex="0" aria-label="사진 영역. 끌거나 방향키로 옮기고, 휠이나 아래 막대로 확대"><img src="${url}" alt="" draggable="false"></div>
      <label class="f">확대<input type="range" min="1" max="4" step="0.01" value="1"></label>
      <div class="btns"><button type="button" class="btn" data-cc>취소</button><button type="button" class="btn pri" data-ca>이 영역 사용</button></div>`;
    modal.querySelector('.imgpick').parentElement.after(box);
    const cropView = box.querySelector('.cropv'), pic = cropView.querySelector('img'), zoomRange = box.querySelector('input');
    let zoomLevel = 1, x = (VIEW_SIZE - image.width * baseScale) / 2, y = (VIEW_SIZE - image.height * baseScale) / 2;
    const draw = () => {
      const s = baseScale * zoomLevel, w = image.width * s, h = image.height * s;
      x = Math.min(0, Math.max(VIEW_SIZE - w, x)); y = Math.min(0, Math.max(VIEW_SIZE - h, y)); // 사진이 틀을 항상 꽉 채우게
      pic.style.cssText = `width:${w}px;height:${h}px;transform:translate(${x}px,${y}px)`;
    };
    const zoom = nz => { nz = Math.min(4, Math.max(1, nz)); const k = nz / zoomLevel; x = VIEW_SIZE / 2 - (VIEW_SIZE / 2 - x) * k; y = VIEW_SIZE / 2 - (VIEW_SIZE / 2 - y) * k; zoomLevel = nz; zoomRange.value = zoomLevel; draw(); }; // 틀 가운데 기준 확대
    zoomRange.oninput = () => zoom(+zoomRange.value);
    cropView.onwheel = e => { e.preventDefault(); zoom(zoomLevel * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); };
    cropView.onpointerdown = e => {
      cropView.setPointerCapture(e.pointerId); let px = e.clientX, py = e.clientY;
      cropView.onpointermove = ev => { x += ev.clientX - px; y += ev.clientY - py; px = ev.clientX; py = ev.clientY; draw(); };
      cropView.onpointerup = cropView.onpointercancel = () => { cropView.onpointermove = null; };
    };
    cropView.onkeydown = e => { const d = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (d) { e.preventDefault(); x += d[0]; y += d[1]; draw(); } };
    const end = () => { box.remove(); URL.revokeObjectURL(url); };
    box.querySelector('[data-cc]').onclick = end;
    box.querySelector('[data-ca]').onclick = () => {
      const n = 128, s = baseScale * zoomLevel, cv = Object.assign(document.createElement('canvas'), { width: n, height: n });
      cv.getContext('2d').drawImage(image, -x / s, -y / s, VIEW_SIZE / s, VIEW_SIZE / s, 0, 0, n, n);
      end(); done(cv.toDataURL('image/webp', 0.85));
    };
    draw(); cropView.focus();
  };
  image.onerror = () => { URL.revokeObjectURL(url); Sound.sfx('bad'); toast('이미지를 읽을 수 없습니다.', 'sys', '대표 사진'); };
  image.src = url;
}
function partyEdit() {
  openModal({ title: '당 정보 변경', html: `<form id="pe" style="display:flex;flex-direction:column;gap:12px">
      <label class="f">정당 이름 *<input type="text" name="name" maxlength="12" required value="${escapeHtml(party('P').name)}" autocomplete="off"><span class="h" id="peErr" role="alert"></span></label>
      <label class="f">슬로건<input type="text" name="slogan" maxlength="30" placeholder="선택 사항" value="${escapeHtml(party('P').slogan||'')}" autocomplete="off"></label>
      <div class="f">대표 사진<div class="imgpick">
        <label><input type="radio" name="imgmode" value="def" ${party('P').img ? '' : 'checked'}>${ART.face({ name: player().name, gender: player().gender, age: player().age }, party('P').color, 56)}<span>기본 그림</span></label>
        <label><input type="radio" name="imgmode" value="up" ${party('P').img ? 'checked' : ''}><span id="peImg">${party('P').img ? `<img class="face" src="${party('P').img}" width="56" height="56" alt="">` : '<span class="face noimg">+</span>'}</span><span>사진 업로드</span></label>
        <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" id="peFile" hidden aria-label="대표 사진 파일 고르기">
      </div><span class="imghint">.jpg, .png, .webp 지원<br>업로드 칸을 다시 누르면 다른 사진으로 바꿉니다.</span></div>
      <div class="f">정당 색<div class="swatches">${PCOLORS.map(([n, c]) => `<label><input type="radio" name="color" value="${c}" ${c === party('P').color ? 'checked' : ''}><span style="background:${c}" title="${n}"></span><b class="sr">${n}</b></label>`).join('')}</div></div>
      <div class="btns" style="align-items:center"><p class="small muted" style="margin:0 auto 0 0;flex:1 1 200px">지난 로그와 선거 기록의 글에는 예전 당명이 그대로 남습니다.</p><button type="button" class="btn" data-pecancel>취소</button><button class="btn pri">저장</button></div></form>`,
    onOpen: m => {
      m.querySelector('[data-pecancel]').onclick = closeModal;
      const f = m.querySelector('#pe'), fi = m.querySelector('#peFile'), up = f.querySelector('[name=imgmode][value=up]');
      let img = party('P').img; // 저장 누르기 전까지는 미리보기만
      up.parentElement.onclick = e => { e.preventDefault(); fi.click(); }; // 업로드 칸은 누를 때마다 파일 선택, 고르면 그때 선택됨
      fi.onchange = () => leaderImg(fi.files[0], u => { img = u; up.checked = true; m.querySelector('#peImg').innerHTML = `<img class="face" src="${u}" width="56" height="56" alt="">`; }, m); fi.value = '';
      f.onsubmit = e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f)), name = v.name.trim(), err = partyNameErr(name);
        if (err) { const x = m.querySelector('#peErr'); x.textContent = err; x.className = 'h bad'; Sound.sfx('bad'); return; }
        const old = party('P').name; if (v.imgmode === 'up' && img) party('P').img = img; else delete party('P').img; party('P').name = name; party('P').slogan = v.slogan.trim(); if (v.color) party('P').color = v.color;
        if (name !== old) addLog(`당명을 '${old}'에서 '${name}'(으)로 바꿨습니다.`, 'ok');
        save(); closeModal(); renderAll(); Sound.sfx('ok'); toast(`${name} | 당 정보를 저장했습니다.`, 'ok', '당 정보 변경');
      };
    } });
}
// 인재 탭 연필 버튼: 인재 이름·사진 바꾸기. 당 대표 사진은 본부와 같은 party('P').img, 나머지는 p.img
function personEdit(id) {
  const p = poolList().find(x => x.id === id); if (!p) return;
  const cur = p.leader ? party('P').img : p.img, imgTag = u => `<img class="face" src="${u}" width="56" height="56" alt="">`;
  openModal({ title: '이름·사진 변경', html: `<form id="pp" style="display:flex;flex-direction:column;gap:12px">
      <label class="f">이름 *<input type="text" name="name" maxlength="${NAME_MAX}" required value="${escapeHtml(p.name)}" autocomplete="off"><span class="h" id="ppErr" role="alert"></span></label>
      <div class="f">프로필 사진<div class="imgpick">
        <label><input type="radio" name="imgmode" value="def" ${cur ? '' : 'checked'}>${ART.face({ name: p.name, gender: p.gender, age: p.age }, party('P').color, 56)}<span>기본 그림</span></label>
        <label><input type="radio" name="imgmode" value="up" ${cur ? 'checked' : ''}><span id="ppImg">${cur ? imgTag(cur) : '<span class="face noimg">+</span>'}</span><span>사진 업로드</span></label>
        <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" id="ppFile" hidden aria-label="프로필 사진 파일 고르기">
      </div><span class="imghint">.jpg, .png, .webp 지원<br>업로드 칸을 다시 누르면 다른 사진으로 바꿉니다.</span></div>
      <div class="btns"><button type="button" class="btn" data-ppcancel>취소</button><button class="btn pri">저장</button></div></form>`,
    onOpen: m => {
      m.querySelector('[data-ppcancel]').onclick = closeModal;
      const f = m.querySelector('#pp'), fi = m.querySelector('#ppFile'), up = f.querySelector('[name=imgmode][value=up]');
      let img = cur; // 저장 누르기 전까지는 미리보기만
      up.parentElement.onclick = e => { e.preventDefault(); fi.click(); };
      fi.onchange = () => leaderImg(fi.files[0], u => { img = u; up.checked = true; m.querySelector('#ppImg').innerHTML = imgTag(u); }, m); fi.value = '';
      f.onsubmit = e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f)), name = v.name.trim(), old = p.name, u = v.imgmode === 'up' && img ? img : null;
        if (!name) return;
        const bad = name !== old && nameErr(name) || (poolList().some(q => q !== p && q.name === name) ? '우리 당에 같은 이름의 인재가 이미 있습니다.' : '');
        if (bad) { const x = m.querySelector('#ppErr'); x.textContent = bad; x.className = 'h bad'; Sound.sfx('bad'); return; }
        if (p.leader) { if (u) party('P').img = u; else delete party('P').img; } else if (u) p.img = u; else delete p.img;
        if (name !== old) { p.name = name; if (presidency.person === p) presidency.name = name; addLog(`${old}의 이름을 '${name}'(으)로 바꿨습니다.`, 'ok'); }
        save(); closeModal(); renderAll(); Sound.sfx('ok'); toast(`${name} | 이름과 사진을 저장했습니다.`, 'ok', '인재 정보 변경');
      };
    } });
}
// 업적 탭: 달성한 업적과 날짜
// 카테고리별 업적 키(없으면 '기타'). 왼쪽 카테고리, 오른쪽 상세 목록
const ACH_CAT = [['성장', ['found', 'm10k', 'm100k', 'face', 'logfull']], ['국회', ['seat1', 'caucus', 'first', 'law1', 'major', 'seat200', 'laws10']], ['집권', ['pres', 'gov1', 'govall', 'fast', 'nobody', 'nozero']], ['재정', ['debt', 'debt60', 'rich']], ['당내·여론', ['chaos', 'one', 'rec3', 'zero', 'hero']]];
let achCat = 0, achFilt = 'all';
// 미달성 업적 진행도 [현재, 목표, 단위]. 수치로 셀 수 없는 업적은 없음
const ACH_PROG = {
  m10k: () => [totalMembers(), 1e4, '명'], m100k: () => [totalMembers(), 1e5, '명'], face: () => [Math.round(PlayerStanding.fame), 95, ''], logfull: () => [GameState.current.log.length, 400, '건'],
  caucus: () => [seatTotal('P'), 20, '석'], major: () => [seatTotal('P'), assembly.passNeed(), '석'], seat200: () => [seatTotal('P'), 200, '석'], laws10: () => [assembly.lawN, 10, '건'],
  govall: () => { const t = regionList.filter(r => region(r).govParty).length; return t ? [govCount('P'), t, '곳'] : null; },
  debt60: () => [GameState.current.negDays || 0, 60, '일'], rich: () => [Math.max(0, GameState.current.money), 1e11, '원'],
  one: () => unityOn() ? [Math.round(party('P').unity), 98, ''] : null, rec3: () => [people({ kind: 'pool' }).filter(p => p.rec?.length).length, 3, '명'], hero: () => [Math.round(PlayerStanding.trust), 100, ''],
};
const achImg = k => `asset/ach_art/ach_${k}.webp`;
function pAch() {
  const done = k => GameState.current.ach[k] != null, cnt = l => l.filter(([k]) => done(k)).length, n = cnt(ACHS), pct = l => l.length ? cnt(l) / l.length * 100 : 0;
  const cats = [['전체', ACHS], ...ACH_CAT.map(([c, ks]) => [c, ACHS.filter(([k]) => ks.includes(k))])], rest = ACHS.filter(([k]) => !ACH_CAT.some(([, ks]) => ks.includes(k)));
  if (rest.length) cats.push(['기타', rest]);
  const ci = Math.min(achCat, cats.length - 1), list = cats[ci][1].filter(([k]) => achFilt === 'all' || (achFilt === 'done') === done(k));
  const recent = ACHS.filter(([k]) => done(k)).sort(([a], [b]) => GameState.current.ach[b] - GameState.current.ach[a]).slice(0, 2), day = d => fdate(d).slice(0, 10);
  const prog = k => { const p = !done(k) && ACH_PROG[k]?.(); if (!p) return ''; const [c, g, u] = p, f = u === '원' ? formatWon : v => v.toLocaleString();
    return `<div class="achc-p"><div class="bar"><i style="width:${Math.min(100, Math.max(0, c / g * 100))}%"></i></div><b>${f(c)} / ${f(g)}${u === '원' ? '' : u}</b></div>`; };
  return `<div class="card ach"><h2>업적 · 명예의 전당 <span class="pill gold">${n} / ${ACHS.length} 달성</span><span class="ach-f">${[['all', '전체'], ['done', '달성'], ['todo', '미달성']].map(([v, t]) => `<button class="btn${achFilt === v ? ' pri' : ''}" data-afilt="${v}" aria-pressed="${achFilt === v}">${t}</button>`).join('')}</span></h2>
    <div class="ach-top"><div class="ach-box"><div class="ach-rate">전체 업적 달성률<b>${pct(ACHS).toFixed(1)}%</b><span>(${n} / ${ACHS.length})</span></div><div class="bar ach-rbar"><i style="width:${pct(ACHS)}%"></i></div></div>
      <div class="ach-box"><b class="small muted">최근 달성한 업적</b>${recent.length ? `<div class="ach-rec">${recent.map(([k, t]) => `<div><img src="${achImg(k)}" alt=""><div><b>${t}</b><small>${day(GameState.current.ach[k])} 달성</small></div></div>`).join('')}</div>` : '<p class="small muted">아직 달성한 업적이 없습니다.</p>'}</div></div>
    <div class="ach-main"><div class="ach-cats">${cats.map(([c, l], i) => `<button class="ach-cat${i === ci ? ' on' : ''}" data-acat="${i}" aria-pressed="${i === ci}"><span>${c}<i>${cnt(l)} / ${l.length}</i></span><div class="bar"><i style="width:${pct(l)}%"></i></div></button>`).join('')}</div>
    <div class="ach-list">${list.map(([k, t, , d]) => `<div class="achc${done(k) ? ' on' : ''}"><img src="${achImg(k)}" alt="" loading="lazy"><div><h3>${t}<span class="pill">${done(k) ? '달성 ✓' : '미달성'}</span></h3><p>${d}</p>${done(k) ? `<span class="achc-d">${day(GameState.current.ach[k])} 달성</span>` : prog(k)}</div></div>`).join('') || '<p class="muted">해당하는 업적이 없습니다.</p>'}</div></div></div>`;
}
// 규칙 코드가 부탁하는 화면 일을 실제 함수에 이음(부를 때마다 이름으로 찾음: 테스트가 openModal을 바꿔 끼워 팝업을 모으는 것도 따라감)
ScreenRequests.connect({ toast: (...a) => toast(...a), openModal: (...a) => openModal(...a), closeModal: (...a) => closeModal(...a), renderAll: () => renderAll(), renderTop: () => renderTop(), renderPanel: () => renderPanel(), sfx: n => Sound.sfx(n), checkAch: () => checkAch(), achToast: l => achToast(l), save: (...a) => save(...a), query: sel => $(sel) });
