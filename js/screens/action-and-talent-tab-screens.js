'use strict';
function pAct() {
  const n = UPS.filter(u => GameState.current.up[u.k]).length, upk = sum(UPS.filter(u => GameState.current.up[u.k]).map(u => u.m)) * difficulty().upkeep;
  const camp = activeCamps().length, ks = ['online', 'policy', 'media', 'fund', ...(camp ? ['tvad'] : [])], ok = ks.filter(k => !blockReason(k)).length;
  return `<div class="card"><h2>전국 활동<span class="pill gold">행동력 ${GameState.current.ap} / ${apMax()}</span><span class="pill">보유 자금 <b class="num">${formatWon(GameState.current.money)}</b></span><span class="hq-hr"><span class="pill ok">실행 가능 ${ok}건</span></span></h2><div class="acts wide fbg${camp ? ' camp' : ''}">${ks.map(k => actBtn(k, undefined, true)).join('')}</div>
    <p class="tip">종 버튼으로 재사용 알림을 켜 둔 활동은 재사용 대기가 끝나면 메뉴의 '활동' 옆에 숫자로 알려 줍니다. 지역별 활동(당원 모집·봉사·유세)은 '조직·지역' 탭에 있습니다.</p></div>
    <div class="card upcard" style="margin-top:14px"><h2>당 시설·조직<span class="pill ok">${n} / ${UPS.length} 운영 중</span><span class="hq-hr"><span class="pill">총 월 유지비 <b class="num">${upk ? formatWon(upk) : '0'}</b></span><span class="pill gold">영구 패시브 효과</span></span></h2><div class="acts ups">${UPS.map(upCard).join('')}</div></div>`;
}
const statBars = (p, hide, loy, sw) => `<div class="pstat">${[['인지도', p.fame, 'var(--accent)'], ['역량', p.skill, 'var(--primary2)'], ['청렴', hide ? null : p.integ, 'var(--ok)'], ...(sw != null ? [['영향력', sw, '#A78BFA']] : []), ...(loy && p.loy != null ? [['충성', p.loy, 'var(--loyal)']] : [])].map(([n, v, col]) => `<span>${n}</span>${new Bar(v, col)}<b class="num">${v == null ? '?' : Math.round(v)}</b>`).join('')}</div>`; // hide: 청렴을 '?'로 | sw: 당내 영향력 지수(청렴 아래, 충성 위)
const RISK = 35, LOY_WARN = 45; // 충성 35 미만 이탈표·탈당 위험(본부 요주의 인물과 같은 기준) | 45 미만 충성 주의
const grade = v => v == null ? '' : v >= 80 ? ' g-hi' : v <= 40 ? ' g-lo' : ''; // 능력치 숫자 색: 80↑ 초록, 40↓ 빨강
// 인물 서류철 카드(asset/remake 시안): 왼쪽 사진·이름·당직·계파 | 오른쪽 기본 정보·당직 외 직책·능력치·버튼
// 뒤 건물: 내각·대통령은 청와대 | 국회의원은 국회 | 단체장은 시청 | 나머지는 당사
const bdOf = p => p.pos === 'min' || p.pos === 'pres' ? 'blue' : p.pos === 'd' || p.pos === 'pr' ? 'na' : p.pos === 'gov' ? 'city' : 'hq';
// o: c 당 색 | bd 뒤 건물(없으면 bdOf) | info 기본 정보(HTML 조각들) | roles 당직 외 직책 | post 당직(없으면 계파가 그 자리까지 차지) | fac 계파 | key 사진을 누르면 여는 인물 정보 | rec 전과(null이면 비공개) | hide 청렴 '?' | loy 충성 | sw 영향력 | extra·edit·foot HTML
// 우리 당 색(PCOLORS 4가지)이면 생성 배경 asset/bd/색-건물.webp, 다른 정당 색은 기존 노을+건물 SVG
const BD_CLR = { '#F97316': 'orange', '#7C3AED': 'purple', '#0D9488': 'teal', '#DB2777': 'pink', '#D03A3A': 'crimson', '#2563EB': 'royal', '#CA8A04': 'gold', '#0891B2': 'cyan' }; // 우리 당 선택색 4 + 다른 당 A~D 색. 분당 신당·무소속은 없음 → 기존 SVG 배경
const bdImg = (c, b) => BD_CLR[c] ? `asset/bd/${BD_CLR[c]}-${b}.webp` : '';
const dosFace = (p, c) => face(p, c, 512).replace(/asset\/portrait\/(portrait-[\w-]+)\.png/, 'asset/portrait/cut-$1.webp'); // 기본 초상은 배경을 지운 그림을 돔 배경 위에 올림
function dosCard(p, o) {
  const stats = [['인지도', p.fame, '#4aa8f0'], ['역량', p.skill, '#34d399'], ['청렴', o.hide ? null : p.integ, '#f5c242'], ...(o.loy && p.loy != null ? [['충성도', p.loy, p.loy < RISK ? '#f87171' : '#8b9cf4']] : []), ...(o.sw != null ? [['영향력', o.sw, '#c084fc']] : [])];
  const rec = o.rec?.length ? `전과: ${o.rec.join(', ')}${p.ban ? ' | 피선거권 없음' : ''}` : '';
  return `<div class="dp${o.cls ? ` ${o.cls}` : ''}"><div class="in"><div class="l"><div class="frame"><${o.key ? `button type="button" data-pinfo="${o.key}" aria-label="${escapeHtml(p.name)} 정보 보기"` : 'div'} class="photo bd bd-${o.bd || bdOf(p)}${bdImg(o.c, o.bd || bdOf(p)) ? ' bdi' : ''}" style="--pc:${o.c}${bdImg(o.c, o.bd || bdOf(p)) ? `;--img:url(${bdImg(o.c, o.bd || bdOf(p))})` : ''}">${dosFace(p, o.c)}</${o.key ? 'button' : 'div'}>${rec ? `<button type="button" class="rec" aria-label="${escapeHtml(rec)}">${icon('i-law')}</button><span class="rectip" aria-hidden="true">${escapeHtml(rec)}</span>` : ''}</div>
    <h3 class="nm">${escapeHtml(p.name)}</h3>${o.post || o.fac ? `<div class="tags">${o.post ? `<span class="post">${escapeHtml(o.post)}</span>` : ''}${o.fac ? `<span class="fac">${escapeHtml(o.fac)}</span>` : ''}</div>` : ''}</div>
    <div class="r"><div class="dhd">${o.edit || ''}${o.badge || ''}<div class="bio">${o.info.filter(Boolean).join(' | ')}</div></div>
      <div class="roles">${o.roles.filter(Boolean).map(r => `<span>${escapeHtml(r)}</span>`).join('') || '<span class="none">공직 없음</span>'}</div>${o.extra || ''}
      <div class="abil">${stats.map(([n, v, col]) => `<span>${n}</span>${new Bar(v, col)}<b class="num${grade(v)}">${v == null ? '?' : Math.round(v)}</b>`).join('')}</div>${o.foot ? `<div class="acts2">${o.foot}</div>` : ''}</div></div></div>`;
}
const basicInfo = p => [p.gender && (p.gender === 'F' ? '여' : '남'), p.age && `${p.age}세`, p.job && !(p.leader && p.job === '당 대표') && escapeHtml(p.job), escapeHtml(homeTxt(p))];
// 우리 당 사람. 계파는 교섭단체 전에도 '조회'만 됨(수장 표시·충성도·면담은 unityOn일 때)
function poolCard(p, o = {}) {
  facInit(p);
  const uni = unityOn(), cab = presidency.postOf(p);
  return dosCard(p, { c: party('P').color, bd: cab ? 'blue' : undefined, info: basicInfo(p), roles: [roleLabel(p), cab?.n], post: [p.leader && '당 대표', p.dpost?.k === 'adv' && '상임고문', postName(p)].filter(Boolean).join(' | '),
    fac: difficulty().uni > 0 ? `${FACS[p.fac]}${uni && p.fac && facHead(p.fac) === p ? ' 수장' : ''}` : '', rec: p.rec, loy: uni, sw: sway(p), ...o });
}
// 다른 당 의원·인물(명부 fig)의 당직·계파
function figTags(f) {
  if (!f || !TR_IDS.includes(f.party)) return {};
  const lead = party(f.party)?.rx?.lead === f, mp = f.pos === 'd' || f.pos === 'pr';
  if (mp && difficulty().uni > 0) ffac(f);
  return { post: [lead && '대표', party(f.party).postNameOf(f)].filter(Boolean).join(' | '),
    fac: mp && difficulty().uni > 0 ? `${FACS[f.fac]}${isMajorRival(f.party) && f.fac && rHead(f.party, f.fac) === f ? ' 수장' : ''}` : '' };
}
const POOL_MAX = 350;
// 인재 정렬: 기본(직책 순) | 인지도 | 역량 | 청렴, dir 1 오름차순 / -1 내림차순. 같은 기준을 다시 누르면 방향이 바뀜
const P_SORT = [['def', '기본'], ['fame', '인지도'], ['skill', '역량'], ['integ', '청렴'], ['sway', '영향력'], ['loy', '충성']]; // 충성은 계파가 있을 때만
const T_SORT = [...P_SORT.filter(([k]) => k !== 'sway' && k !== 'loy'), ['fee', '가격']]; // 인재 영입 팝업 전용(가격순). 영입 전 후보는 영향력·충성도 없음
let pSort = 'def', pDir = 1, pPage = 0, talentSearch = '', talentSortOpen = false; // talentSortOpen: 정렬 목록 펼침(항목을 골라도 유지) // talentSearch: 인재 이름 검색어
const P_INC = [['mp', '국회의원', isMP], ['gov', '지방자치단체장', isGovP], ['cab', '행정부 내각', p => isPres(p) || !!presidency.postOf(p)], ['post', '당직', p => p.leader || !!postName(p)], ['none', '무직책', p => !p.leader && p.pos === 'pool' && !presidency.postOf(p) && !postName(p)]], talentRoleFilter = {};
const postName = p => party('P').postNameOf(p);
// 직책 분류: 아무것도 안 고르면 전체, 고르면 고른 직책 중 하나라도 맞는 사람(여러 개 고를 수 있음)
const pShown = () => { const on = P_INC.filter(([k]) => talentRoleFilter[k]); return on.length ? poolList().filter(p => on.some(([, , f]) => f(p))) : poolList(); };
// 게시판식 쪽 선택: « 처음 ‹ 이전 [10쪽 묶음] 다음 › 마지막 ». p는 0부터
function pager(p, n, at = 'ppage', aria = '인재 쪽 이동') {
  const g = Math.floor(p / 10) * 10, b = (i, t, lab, off) => `<button class="btn${i === p && !lab ? ' pri' : ''}" data-${at}="${i}" ${lab ? `aria-label="${lab}"` : i === p ? 'aria-current="page"' : ''} ${off ? 'disabled' : ''}>${t}</button>`;
  return `<div class="filters chips pager" role="navigation" aria-label="${aria}">${b(0, '«', '처음 쪽', p === 0)}${b(Math.max(0, g - 1), '‹', '이전 묶음', g === 0)}${Array.from({ length: Math.min(10, n - g) }, (_, i) => b(g + i, g + i + 1)).join('')}${b(Math.min(n - 1, g + 10), '›', '다음 묶음', g + 10 >= n)}${b(n - 1, '»', '마지막 쪽', p === n - 1)}</div>`;
}
// 인재 탭(시안): 머리에 수용량 막대·충성 주의 칩·[카드 | 리스트 표] 토글 | 2줄 필터(직책·정렬·검색 / 계파·빠른 필터) | 카드 3열 또는 표
let pView = 'card', pFac = null; const talentQuickFilter = {}; // pFac: 계파 번호(null 전체) | talentQuickFilter: 빠른 필터 켬
const P_QF = [['clean', '전과 없음만', p => !p.rec?.length], ['pres', '대선 가능 (40세↑)', p => p.age >= 40 && !p.ban], ['loy', `충성 ${LOY_WARN} 미만`, p => p.loy != null && p.loy < LOY_WARN, true]]; // 넷째: 계파가 있을 때만
// 상태 배지: 이탈 위험 > 출마 중 > 전과 > 전과 없음
const pStat = (p, uni, cands) => uni && p.loy != null && p.loy < RISK ? ['bad', '이탈 위험'] : cands.has(p.id) ? ['gold', '출마 중'] : p.rec?.length ? ['warn', `전과 ${p.rec.length}건`] : ['ok', '전과 없음'];
function pFoot(p, uni, cands, risk) {
  if (p.leader) return '';
  const meet = `<button class="talk" data-pinfo="p${p.id}" aria-label="${escapeHtml(p.name)}와(과) ${uni ? '면담' : '대화'}" title="${uni ? '면담·대화' : '대화'}${p.talk?.length ? ` (들은 말 ${p.talk.length})` : ''}">${risk ? '긴급 면담' : uni ? '면담' : '대화'}</button>`;
  return meet + (cands.has(p.id) ? `<button class="fire" disabled title="등록한 선거 후보는 제명할 수 없습니다">제명 불가</button>` : `<button class="fire" data-fire="${p.id}" aria-label="${escapeHtml(p.name)} 제명">제명</button>`);
}
function pPeople() {
  // 직책 있는 사람 먼저: 당 대표 → 대통령 → 지역구 의원 → 비례 의원 → 시·도지사 → 나머지(원래 순서 유지)
  const rank = p => p.leader ? 0 : isPres(p) ? 1 : p.pos === 'd' ? 2 : isPR(p) ? 3 : isGovP(p) ? 4 : 5;
  const uni = unityOn(), facOn = difficulty().uni > 0, all = poolList(); all.forEach(facInit); if (pSort === 'loy' && !uni) pSort = 'def'; // 계파가 사라지면 충성 정렬도 해제
  if (!facOn) pFac = null; if (!uni) delete talentQuickFilter.loy;
  const pVal = p => pSort === 'sway' ? sway(p) : p[pSort] ?? 0, cands = candIds(), P_PER = pView === 'card' ? 21 : 50; // 카드 3열 7줄 | 표 50줄
  const searchText = talentSearch.trim(), quickFilters = P_QF.filter(([k]) => talentQuickFilter[k]);
  const shown = pShown().filter(p => (!searchText || p.name.includes(searchText) || homeTxt(p).includes(searchText) || roleLabel(p).includes(searchText)) && (pFac == null || p.fac === pFac) && quickFilters.every(([, , f]) => f(p)));
  const pages = Math.max(1, Math.ceil(shown.length / P_PER)); pPage = Math.min(pPage, pages - 1); // 제명 등으로 쪽이 줄면 마지막 쪽으로
  const page = [...shown].sort((a, b) => pDir * (pSort === 'def' ? rank(a) - rank(b) : pVal(a) - pVal(b))).slice(pPage * P_PER, (pPage + 1) * P_PER);
  const risky = p => uni && p.loy != null && p.loy < RISK, warnN = uni ? all.filter(p => !p.leader && p.loy != null && p.loy < LOY_WARN).length : 0;
  const badge = p => { const [c, t] = pStat(p, uni, cands); return `<span class="pill ${c} pst">${t}</span>`; };
  const cards = () => page.map(p => poolCard(p, {
    cls: risky(p) ? 'risk' : '', badge: badge(p),
    edit: `<button class="pedit" data-pedit="${p.id}" aria-label="${escapeHtml(p.name)} 이름·사진 변경" title="이름·사진 변경">${icon('i-pencil')}</button>`,
    foot: pFoot(p, uni, cands, risky(p)),
  })).join('');
  // 표: 열 제목을 누르면 그 기준으로 정렬(같은 열을 다시 누르면 방향 바뀜)
  const headerCell = (k, n) => `<th class="n"><button type="button" data-pth="${k}" aria-label="${n} 순 정렬">${n}<i aria-hidden="true">${pSort === k ? (pDir > 0 ? '▲' : '▼') : ''}</i></button></th>`; // 화살표 자리는 늘 비워 둬 열 폭이 안 흔들림
  const FCLR = ['blue', 'ok', 'gold'], gradeCell = v => `<td class="n num${grade(v)}">${v == null ? '?' : Math.round(v)}</td>`;
  const table = () => `<div class="ptbl-w"><table class="ptbl"><colgroup><col class="c-who"><col class="c-role">${facOn ? '<col class="c-fac">' : ''}${'<col class="c-n">'.repeat(uni ? 5 : 4)}<col class="c-st"><col class="c-mg"></colgroup><thead><tr><th>인물</th><th>직책 | 당직</th>${facOn ? '<th>계파</th>' : ''}${headerCell('fame', '인지도')}${headerCell('skill', '역량')}${headerCell('integ', '청렴')}${headerCell('sway', '영향력')}${uni ? headerCell('loy', '충성') : ''}<th>전과 | 상태</th><th class="r">관리</th></tr></thead>
    <tbody>${page.map(p => { const post = [p.leader && '당 대표', p.dpost?.k === 'adv' && '상임고문', postName(p)].filter(Boolean).join(' | ');
      return `<tr${risky(p) ? ' class="risk"' : ''}><td><button type="button" class="pwho" data-pinfo="p${p.id}" aria-label="${escapeHtml(p.name)} 정보 보기">${face(p, party('P').color, 36)}<span><b>${escapeHtml(p.name)}</b><small>${basicInfo(p).filter(Boolean).join(' | ')}</small></span></button></td>
        <td>${escapeHtml(roleLabel(p) || '공직 없음')}${post ? ` <span class="pill gold">${escapeHtml(post)}</span>` : ''}</td>${facOn ? `<td><span class="pill ${FCLR[p.fac] || ''}">${FACS[p.fac]}${uni && p.fac && facHead(p.fac) === p ? ' 수장' : ''}</span></td>` : ''}
        ${gradeCell(p.fame)}${gradeCell(p.skill)}${gradeCell(p.integ)}${gradeCell(sway(p))}${uni ? gradeCell(p.loy) : ''}<td>${badge(p)}</td><td class="r"><div class="pmg">${pFoot(p, uni, cands, risky(p))}</div></td></tr>`; }).join('')}</tbody></table></div>`;
  const cnt = f => all.filter(f).length, chip = (attr, k, n, on, c) => `<button class="btn${on ? ' pri' : ''}" data-${attr}="${k}" aria-pressed="${on}">${n}${c != null ? ` <b class="num">${c}</b>` : ''}</button>`;
  const blockedReason = blockReason('talent'), recruit = `<button class="btn pri" data-act="talent" ${blockedReason ? 'disabled' : ''}>${talOpen() ? '이어서 영입' : '인재 영입'}</button>`;
  return `<div class="card ptab"><div class="phead"><h2>인재풀</h2><span class="pcap"><b class="num">${all.length} / ${POOL_MAX}</b>${new Bar(all.length / POOL_MAX * 100)}</span>${warnN ? `<span class="pill bad">충성 주의 ${warnN}명</span>` : ''}
      <div class="pact">${blockedReason ? `<p class="small warn">${escapeHtml(blockedReason)}</p>` : ''}<div class="pview" role="group" aria-label="보기 방식">${[['card', '카드 3열'], ['list', '리스트 표']].map(([k, n]) => `<button type="button" data-pview="${k}" aria-pressed="${pView === k}">${n}</button>`).join('')}</div>${talOpen() ? `<span class="pill">${Math.max(1, Math.ceil((GameState.current.tal.until - Clock.day) / TURN))}턴 후 갱신</span>` : ''}${recruit}<button class="ib bell" style="width:40px;padding:0" data-watch="talent" aria-pressed="${!!GameState.current.watch.talent}" aria-label="재영입 알림" title="재영입 알림 ${GameState.current.watch.talent ? '켜짐' : '꺼짐'}">${icon('i-bell')}</button></div></div>
    <div class="pfbar"><div class="pfrow"><span class="pfl">직책</span><div class="filters psort chips" role="group" aria-label="직책 분류">${chip('pinc', '', '전체', !P_INC.some(([x]) => talentRoleFilter[x]), all.length)}${P_INC.map(([k, n, f]) => chip('pinc', k, n, !!talentRoleFilter[k], cnt(f))).join('')}</div>
        <div class="pfr"><details class="dd"${talentSortOpen ? ' open' : ''}><summary class="btn" aria-label="인재 정렬">정렬: ${P_SORT.find(([k]) => k === pSort)[1]}${pSort === 'def' ? '' : pDir > 0 ? ' ▲' : ' ▼'}</summary><div class="ddm" role="group" aria-label="정렬 기준">${P_SORT.filter(([k]) => k !== 'loy' || uni).map(([k, n]) => `<button class="btn${pSort === k ? ' pri' : ''}" data-psort="${k}" aria-pressed="${pSort === k}">${n}${pSort === k && k !== 'def' ? (pDir > 0 ? ' ▲' : ' ▼') : ''}</button>`).join('')}</div></details>
        <label class="psearch"><input type="search" aria-label="이름·지역 검색" data-psearch value="${escapeHtml(talentSearch)}" placeholder="🔍 이름 · 지역 검색" autocomplete="off"></label></div></div>
      <div class="pfrow">${facOn ? `<span class="pfl">계파</span><div class="filters psort chips" role="group" aria-label="계파">${chip('pfac', '', '전체', pFac == null)}${FACS.map((n, f) => chip('pfac', f, n, pFac === f, cnt(p => p.fac === f))).join('')}</div>` : ''}
        <div class="pfr"><span class="pfl">빠른 필터</span><div class="filters psort chips" role="group" aria-label="빠른 필터">${P_QF.filter(x => !x[3] || uni).map(([k, n]) => chip('pqf', k, n, !!talentQuickFilter[k])).join('')}</div></div></div></div>
    ${page.length ? pView === 'card' ? `<div class="pcards">${cards()}</div>` : table() : `<div class="pcards"><p class="empty">${searchText ? `'${escapeHtml(searchText)}'에 맞는 인재가 없습니다. 이름·지역 일부만 넣어 보거나, 위 필터를 전체로 바꿔 보세요.` : '고른 조건에 해당하는 인재가 없습니다.'}</p></div>`}
    ${pages > 1 ? pager(pPage, pages) : ''}
    <p class="tip">피선거권: 국회의원·지방선거 만 18세 이상, 대통령 만 40세 이상(공직선거법 제16조). 선거범죄로 벌금 100만원 이상 확정 후 5년 미경과 시 피선거권 없음(제19조). 영입 인재는 전략공천·비례대표·단체장 후보로 쓸 수 있습니다.</p></div>`;
}
// 제명돼도 공직은 그대로(무소속). 공직선거법 제192조 제4항은 비례대표 의원도 '제명'은 퇴직 사유에서 뺌. 단체장은 당적과 무관
// 그래서 그 의석·단체장 자리가 우리 당에서 무소속으로 넘어감
// 인재가 당을 떠남(제명·출당). 국회의원·지사는 무소속으로 직을 지킨 같은 사람으로 명부에 남음
// 교섭한 적이 있는 사람은 친분·대화 내역을 이어 감: 지역구 의원은 교섭 명단에, 비례·지사는 보관(직을 잃으면 원외 인사로), 직이 없으면 원외 인사로
function leaveParty(p, quit, to = 'O') { // quit: 스스로 탈당(비례대표는 퇴직·승계). 제명·출당은 직 유지. to: 옮겨 갈 당(분당이면 새 당)
  const dk = p.pos === 'd' ? p.k : undefined, pr = isPR(p), gk = isGovP(p) ? p.k : undefined;
  const x = { ...statBlock(p), ...aptKeep(p) }, tk = talkKeep(p), home = p.home || party('P').home, wasTalk = talked(p);
  GameState.current.inc = GameState.current.inc.filter(i => i.person !== p); // 우리 당 때 일은 떠나면 보도되지 않음(같은 Person이 명부·원외로 옮겨 가므로 미리 뺌)
  let f = null;
  if (dk && party('P').seatRec.d[dk] > 0) { party('P').seatRec.d[dk]--; party(to).seatRec.d[dk] = (party(to).seatRec.d[dk] || 0) + 1; f = genFig(GameState.current, to, dk, 'd', x, p); }
  else if (pr && quit) prSucceed(p, '탈당(제192조 제4항)');
  else if (pr && party('P').seatRec.pr > 0) { party('P').seatRec.pr--; party('O').seatRec.pr++; f = genFig(GameState.current, 'O', p.home || figHome('O'), 'pr', x, p); }
  else if (dk || pr) loseSeat(false);
  if (gk && region(gk).govParty === 'P') { region(gk).govParty = 'O'; f = genFig(GameState.current, 'O', gk, 'gov', x, p); region(gk).chief = f; GameState.current.aap = Math.min(GameState.current.aap, aapMax()); }
  keepIn(GameState.current, 'pool', q => q !== p); pgovSync(GameState.current);
  if (!wasTalk) return;
  if (f) { Object.assign(mpOf(GameState.current, f), tk); if (f.pos !== 'd') delete f.neg; }
  else recast(GameState.current, p, 'outs', { ...x, pos: 'out', kind: 'exOurs', title: `전 ${party('P').name} 인사`, party: null, ideo: party('P').ideo, k: home, loyalty: 50, neg: 1, act: Clock.day, ...tk }); // 같은 인스턴스가 원외 인사로
}
// 제명에 대한 계파 반발: 역량이 인재풀 평균보다 한참 낮으면 다들 수긍. 아니면 결속↓·같은 계파 충성↓. 1년 안에 한 계파만 세 번 이상 내치면 무능해도 '표적 숙청' 반발
function fireFac(p) {
  if (!unityOn() || p.fac == null) return;
  const xs = poolList().filter(q => !q.leader && q !== p), avg = xs.length ? sum(xs.map(q => q.skill)) / xs.length : 50;
  GameState.current.fired = [...(GameState.current.fired || []).filter(x => Clock.day - x.d < 365), { d: Clock.day, f: p.fac }];
  const same = GameState.current.fired.filter(x => x.f === p.fac).length, purge = same >= 3;
  if (p.skill < avg - 12 && !purge) return addLog(`${p.name}은(는) 역량이 모자란다는 평이 많아 당내 반발 없이 제명이 받아들여졌습니다.`);
  uniAdd(-(p.fac ? 5 : 2) - (purge ? 5 : 0));
  poolList().forEach(q => { if (q.fac === p.fac && q !== p) q.loy = clamp(q.loy - 6, 0, 100); });
  const t = purge ? `${FACS[p.fac]}만 거듭 내친다는 "표적 숙청" 반발이 커졌습니다. 당내 결속이 크게 떨어졌습니다.` : `${FACS[p.fac]} 쪽이 ${p.name} 제명에 반발했습니다. 당내 결속이 떨어졌습니다.`;
  addLog(t, 'bad'); if (purge) toast(t, 'bad', '당내 반발');
}
function fire(id) {
  const p = person(id); if (!p || candIds().has(p.id)) return; // 등록한 후보를 빼면 복사본이 계속 출마함
  const dk = p.pos === 'd' ? p.k : undefined, pr = isPR(p), gk = isGovP(p) ? p.k : undefined;
  const warn = dk || pr ? '현직 국회의원은 제명돼도 의원직을 잃지 않고 무소속 의원이 됩니다(비례대표도 제명은 퇴직 사유가 아님, 공직선거법 제192조 제4항). 우리 당 의석이 1석 줄어듭니다.'
    : gk && region(gk).govParty === 'P' ? `${region(gk).title}은(는) 제명돼도 직을 잃지 않고 무소속 단체장이 됩니다. 우리 당 광역단체장이 1곳 줄어듭니다.` : '';
  // 정당법 제33조: 소속 국회의원 제명은 당헌 절차 외에 소속 국회의원 전원의 2분의 1 이상 찬성이 필요. 본인은 반대표
  const mp = dk || pr, n = seatTotal('P'), need = Math.ceil(n / 2);
  const law = mp ? `<p class="lawnote">국회의원 제명은 의원총회에서 소속 국회의원 ${n}명 중 ${need}명 이상이 찬성해야 합니다(정당법 제33조). 본인은 반대하고, 대표 역량이 높을수록, 전과가 있을수록 찬성이 늘고 인지도가 높을수록 줄어듭니다.</p>` : '';
  openModal({ title: '제명 확인', html: `<p>${escapeHtml(p.name)}을(를) 제명할까요? 되돌릴 수 없습니다.${warn ? `<br><b class="bad">${warn}</b>` : ''}</p>${law}${unityOn() && p.fac != null ? `<p class="small muted">${FACS[p.fac]} 소속입니다. 역량이 모자란 사람이면 반발 없이 받아들여지지만, 아니면 당내 결속이 떨어지고 같은 계파가 등을 돌립니다. 한 계파만 거듭 내치면 '표적 숙청' 반발이 큽니다.</p>` : ''}`,
    buttons: [{ t: '취소' }, { t: mp ? '의원총회 표결' : '제명', pri: true, fn: () => {
      if (mp) {
        const pYes = clamp(0.55 + (player().skill - 50) / 150 + (p.rec.length ? 0.2 : 0) - (p.fame - 20) / 200, 0.1, 0.95);
        const yes = ayes(n - 1, pYes);
        if (yes < need) { PlayerStanding.trust -= 1; addLog(`${p.name} 의원 제명안 부결 (찬성 ${yes}/${n}, 필요 ${need})`, 'bad'); toast(`${p.name} 의원 제명안이 부결됐습니다 (찬성 ${yes}/${n}명, 필요 ${need}명). 당 내홍으로 신뢰가 조금 떨어졌습니다.`, 'bad', '의원총회 제명안 부결'); renderAll(); return; }
        toast(`의원총회 가결: 찬성 ${yes}/${n}명 (필요 ${need}명)`, 'ok');
      }
      fireFac(p); leaveParty(p); addLog(`${p.name} 제명${warn ? ' (무소속으로 직 유지)' : ''}`); renderAll(); } }] });
}
