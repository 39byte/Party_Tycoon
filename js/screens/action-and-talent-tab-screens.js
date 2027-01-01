'use strict';

function pAct() {
  const n = UPS.filter(u => GameState.current.up[u.k]).length, upk = sum(UPS.filter(u => GameState.current.up[u.k]).map(u => u.m)) * difficulty().upkeep;
  const camp = activeCamps().length, ks = ['online', 'policy', 'media', 'fund', ...(camp ? ['tvad'] : [])], ok = ks.filter(k => !blockReason(k)).length;
  return `<div class="card"><h2>전국 활동<span class="pill gold">행동력 ${GameState.current.ap} / ${apMax()}</span><span class="pill">보유 자금 <b class="num">${formatWon(GameState.current.money)}</b></span><span class="hq-hr"><span class="pill ok">실행 가능 ${ok}건</span></span></h2><div class="acts wide fbg${camp ? ' camp' : ''}">${ks.map(k => actBtn(k, undefined, true)).join('')}</div>
    <p class="tip">종 버튼으로 재사용 알림을 켜 둔 활동은 재사용 대기가 끝나면 메뉴의 '활동' 옆에 숫자로 알려 줍니다. 지역별 활동(당원 모집·봉사·유세)은 '조직·지역' 탭에 있습니다.</p></div>
    <div class="card upcard" style="margin-top:14px"><h2>당 시설·조직<span class="pill ok">${n} / ${UPS.length} 운영 중</span><span class="hq-hr"><span class="pill">총 월 유지비 <b class="num">${upk ? formatWon(upk) : '0'}</b></span><span class="pill gold">영구 패시브 효과</span></span></h2><div class="acts ups">${UPS.map(upCard).join('')}</div></div>`;
}

// 인재 정렬: 기본(직책 순) | 인지도 | 역량 | 청렴, dir 1 오름차순 / -1 내림차순. 같은 기준을 다시 누르면 방향이 바뀜
const P_SORT = [['def', '기본'], ['fame', '인지도'], ['skill', '역량'], ['integ', '청렴'], ['sway', '영향력'], ['loy', '충성']]; // 충성은 계파가 있을 때만
const T_SORT = [...P_SORT.filter(([k]) => k !== 'sway' && k !== 'loy'), ['fee', '가격']]; // 인재 영입 팝업 전용(가격순). 영입 전 후보는 영향력·충성도 없음
let pSort = 'def', pDir = 1, pPage = 0, talentSearch = '', talentSortOpen = false; // talentSortOpen: 정렬 목록 펼침(항목을 골라도 유지) // talentSearch: 인재 이름 검색어
const P_INC = [['mp', '국회의원', isMP], ['gov', '지방자치단체장', isGovP], ['cab', '행정부 내각', p => isPres(p) || !!presidency.postOf(p)], ['post', '당직', p => p.leader || !!postName(p)], ['none', '무직책', p => !p.leader && p.pos === 'pool' && !presidency.postOf(p) && !postName(p)]], talentRoleFilter = {};
const postName = p => party('P').postNameOf(p);

// 직책 분류: 아무것도 안 고르면 전체, 고르면 고른 직책 중 하나라도 맞는 사람(여러 개 고를 수 있음)
const pShown = () => { const on = P_INC.filter(([k]) => talentRoleFilter[k]); return on.length ? poolList().filter(p => on.some(([, , f]) => f(p))) : poolList(); };

// 인재 탭(시안): 머리에 수용량 막대·충성 주의 칩·[카드 | 리스트 표] 토글 | 2줄 필터(직책·정렬·검색 / 계파·빠른 필터) | 카드 3열 또는 표
let pView = 'card', pFac = null; const talentQuickFilter = {}; // pFac: 계파 번호(null 전체) | talentQuickFilter: 빠른 필터 켬
const P_QF = [['clean', '전과 없음만', p => !p.rec?.length], ['pres', '대선 가능 (40세↑)', p => p.age >= 40 && !p.ban], ['loy', `충성 ${LOY_WARN} 미만`, p => p.loy != null && p.loy < LOY_WARN, true]]; // 넷째: 계파가 있을 때만

// 상태 배지: 이탈 위험 > 출마 중 > 전과 > 전과 없음
const pStat = (p, uni, cands) => uni && loyRisk(p) ? ['bad', '이탈 위험'] : uni && !p.leader && p.loy < RISK ? ['warn', '불만'] : cands.has(p.id) ? ['gold', '출마 중'] : p.rec?.length ? ['warn', `전과 ${p.rec.length}건`] : ['ok', '전과 없음'];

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
  const pVal = p => pSort === 'sway' ? sway(p) : pSort === 'loy' ? loyShow(p) ?? 0 : p[pSort] ?? 0, cands = candIds(), P_PER = pView === 'card' ? 21 : 50; // 카드 3열 7줄 | 표 50줄
  const searchText = talentSearch.trim(), quickFilters = P_QF.filter(([k]) => talentQuickFilter[k]);
  const shown = pShown().filter(p => (!searchText || p.name.includes(searchText) || homeTxt(p).includes(searchText) || roleLabel(p).includes(searchText)) && (pFac == null || p.fac === pFac) && quickFilters.every(([, , f]) => f(p)));
  const pages = Math.max(1, Math.ceil(shown.length / P_PER)); pPage = Math.min(pPage, pages - 1); // 제명 등으로 쪽이 줄면 마지막 쪽으로
  const page = [...shown].sort((a, b) => pDir * (pSort === 'def' ? rank(a) - rank(b) : pVal(a) - pVal(b))).slice(pPage * P_PER, (pPage + 1) * P_PER);
  const risky = p => uni && loyRisk(p), warnN = uni ? all.filter(p => !p.leader && p.loy != null && p.loy < LOY_WARN).length : 0;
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
        ${gradeCell(p.fame)}${gradeCell(p.skill)}${gradeCell(p.integ)}${gradeCell(sway(p))}${uni ? gradeCell(loyShow(p)) : ''}<td>${badge(p)}</td><td class="r"><div class="pmg">${pFoot(p, uni, cands, risky(p))}</div></td></tr>`; }).join('')}</tbody></table></div>`;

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

function questionModal() {
  const xs = qAskers(), opp = !presidency.ruling(), hot = CAB.find(c => c.is.includes(GameState.current.issue));
  ScreenRequests.openModal({ title: '대정부 질문', wide: true, html: `<p><label>질문자 <select data-qmp aria-label="질문할 의원">${xs.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (역량 ${p.skill} | 인지도 ${Math.round(p.fame)})</option>`).join('')}</select></label></p><p>${opp ? `${escapeHtml(partyName(presidency.party))} 정부의 국무위원을 몰아세웁니다. 성공하면 국정 지지율과 여당 지지율이 깎이고, 약한 장관은 경질될 수도 있습니다.` : '우리 정부 국무위원에게 정책을 따져 묻습니다. 성공하면 "건강한 여당"이라는 평과 함께 국정 신뢰가 오릅니다.'} 민심이 쏠린 쟁점(${ISSUES.find(i => i.k === GameState.current.issue).n})의 담당 장관을 짚으면 효과가 큽니다.</p>
    <div class="dplist">${CAB.map(c => { const m = presidency.minister(c.k), col = m && (m.party ? partyColor(m.party) : party('P').color);
      return `<div class="dpi"><h3>${c.n}${c === hot ? ' <span class="pill warn">핵심 쟁점</span>' : ''}</h3>${m ? dosCard(m, { c: col, bd: 'blue', info: basicInfo(m), roles: [c.n], rec: m.rec, hide: true, extra: `<div class="extra">성공 가능성 <b data-qodds="${m.skill}">${Math.round(qOdds(xs[0], m) * 100)}</b>%</div>`, foot: `<button type="button" class="talk" data-qk="${c.k}">질문</button>` }) : '<div class="pcard"><p class="empty">공석</p></div>'}</div>`; }).join('')}</div>`,
    buttons: [{ t: '취소' }], onOpen: el => {
      const sel = el.querySelector('[data-qmp]'), mp = () => xs.find(p => p.id === +sel.value);
      sel.onchange = () => el.querySelectorAll('[data-qodds]').forEach(b => b.textContent = Math.round(qOdds(mp(), { skill: +b.dataset.qodds }) * 100));
      el.querySelectorAll('[data-qk]').forEach(b => b.onclick = () => assembly.question(b.dataset.qk, mp()));
    } });
}

function auditModal() {
  const xs = assembly.auditAskers(), gs = assembly.auditGroups();

  ScreenRequests.openModal({ title: '국정감사', wide: true, html: `<p><label>질의자 <select data-amp aria-label="질의할 의원">${xs.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (역량 ${p.skill} | 인지도 ${Math.round(p.fame)})</option>`).join('')}</select></label></p>
    <p>다른 당 단체장의 행정 실책을 추궁합니다. 상대가 사과하면 그 당 신뢰도가 조금 깎이고, 반박에 실패하면 크게 깎입니다. 반박은 우리 질의자 역량과 상대 단체장의 역량·청렴(65:35)으로 겨루고, 상대가 훨씬 뛰어나면 오히려 역공을 당할 수 있습니다.</p>
    <p class="small muted">단체장마다 한 번만 추궁할 수 있고, 행정 실책이 많을수록(1건 늘 때마다 방어력 −5) 몰아붙이기 쉽습니다.</p>
    <div class="dplist">${gs.map(({ k, bs, def }) => { const d = audDp(bs[0]), p = bs[0].p;
      return `<div class="dpi"><h3>${region(k).area} <span class="small muted">행정 실책 ${bs.length}건</span></h3>${dosCard(d || { name: govName(k) }, { c: partyColor(p), bd: 'city', info: [escapeHtml(partyName(p)), ...(d?.age ? basicInfo(d) : [])], roles: [region(k).title], rec: d?.rec, hide: true, extra: `<div class="extra">방어력 ${Math.round(def)} | 공세 성공률 <b data-aodds="${def}">${Math.round(audAtkP(xs[0].skill, def) * 100)}</b>%</div>`, foot: `<button type="button" class="talk" data-ab="${k}">추궁</button>` })}<ul class="small" style="margin:6px 0 0;padding-left:18px">${bs.map(b => `<li>${escapeHtml(b.t)} <span class="muted" style="white-space:nowrap">${fdate(b.d)}</span></li>`).join('')}</ul></div>`; }).join('')}</div>`,
    buttons: [{ t: '취소' }], onOpen: el => {
      const sel = el.querySelector('[data-amp]'), mp = () => xs.find(p => p.id === +sel.value);
      sel.onchange = () => el.querySelectorAll('[data-aodds]').forEach(b => b.textContent = Math.round(audAtkP(mp().skill, +b.dataset.aodds) * 100));
      el.querySelectorAll('[data-ab]').forEach(b => b.onclick = () => assembly.audit(b.dataset.ab, mp()));
    } });
}

function policyModal() {
  const fit = i => i.fit[party('P').ideo + 1];
  ScreenRequests.openModal({
    title: '정책 발표', html: `<p>어떤 분야의 정책을 발표할까요? 민심이 쏠린 쟁점을 짚으면 반응이 뜨겁습니다. 이번 주 뉴스를 참고하세요.</p><div class="split2 pol"><div><h3>이번 주 헤드라인</h3>${newsList()}</div><div><h3>발표할 정책 분야</h3><div class="choices g2">${[...ISSUES].sort((x, y) => fit(y) - fit(x)).map(i => `<button class="btn" data-issue="${i.k}">${i.n}<small>당 노선(${IDEO[party('P').ideo]})과의 궁합 ${fit(i) >= 1.2 ? '매우 좋음' : fit(i) >= 1.05 ? '좋음' : fit(i) >= 1 ? '보통' : '낮음'}</small></button>`).join('')}</div></div></div>`, wide: true,
    buttons: [{ t: '취소' }],
    onOpen: m => (m.classList.add('polm'), m).querySelectorAll('[data-issue]').forEach(b => b.onclick = () => announcePolicy(ISSUES.find(x => x.k === b.dataset.issue), fit)),
  });
}

// 정책 발표: 비용 → 노선 밖 기록·계파 요구 → 역풍 판정 → 효과·알림
function announcePolicy(i, fit) {
  spend(ACT.policy.c(), '활동'); GameState.current.cd.policy = Clock.day + ACT.policy.cd; GameState.current.ap--;
  recordPolicy(i, fit(i));
  const bad = policyBacklash(i, fit(i));
  if (!bad.length) applyPolicyPraise(fit(i) * (i.k === GameState.current.issue ? 1 : 0.5) * (GameState.current.up.inst ? 1.5 : 1)); // 밸런스: 쟁점을 맞혀야 궁합만큼(최대 1.3), 못 맞히면 절반
  reportPolicy(i, fit(i), bad);
}

// 역풍 판정에 쓰는 45일 기록(노선 밖 발표)과 계파 요구 처리
function recordPolicy(i, fitness) {
  GameState.current.polOff = (GameState.current.polOff || []).filter(d => Clock.day - d < POL_OFF_DAYS);
  if (fitness < 1) GameState.current.polOff.push(Clock.day);
  if (GameState.current.demand?.i === i.k) { uniAdd(6); addLog(`계파 요구대로 ${i.n} 정책을 발표해 당내 결속이 올랐습니다.`, 'ok'); GameState.current.demand = null; }
}

// 역풍: 노선 밖 분야를 45일 안에 거듭 발표, 이번 주 헤드라인에 없는 분야. 돌려주는 것: 비판 문장들(신뢰는 여기서 깎음)
function policyBacklash(i, fitness) {
  const nOff = fitness < 1 ? GameState.current.polOff.length : 0, stray = press.heads().some(n => n.i) && !press.heads().some(n => n.i === i.k || n.a?.includes(i.k)), bad = [];
  const o2 = 2 + difficulty().offPlus; // 난이도: 역풍이 늦게 옴(신인 인사는 없음)
  if (nOff >= o2) { const d = Math.min(6, 2 * (nOff - o2 + 1)); PlayerStanding.trust = clamp(PlayerStanding.trust - d, 0, 100); bad.push(`지지층에서 '당 정체성이 뭐냐'는 반발이 나왔습니다.`); }
  if (stray && difficulty().stray) { PlayerStanding.trust = clamp(PlayerStanding.trust - 1.5, 0, 100); bad.push('지금 여론과 동떨어졌다는 비판이 나왔습니다.'); }
  return bad;
}

function applyPolicyPraise(mult) {
  PlayerStanding.trust = clamp(PlayerStanding.trust + 1.5 * mult, 0, 100); PlayerStanding.fame = clamp(PlayerStanding.fame + 1 * mult, 0, 100); GameState.current.buzz += 0.4 * mult; leadFame(1 * mult);
}

function reportPolicy(i, fitness, bad) {
  const hot = i.k === GameState.current.issue;
  const re = bad.length ? bad.join(' ') : hot ? '언론과 여론의 반응이 뜨겁습니다!' : fitness >= 1.05 ? '지지층에서 무난한 반응이 나왔습니다.' : '반응이 미지근합니다.';
  ScreenRequests.closeModal();
  const msg = `${i.n} 정책 발표: ${re}`;
  ScreenRequests.toast(msg, bad.length ? 'bad' : hot ? 'ok' : ''); addLog(msg, bad.length ? 'bad' : ''); ScreenRequests.sfx(bad.length ? 'bad' : 'ok'); ScreenRequests.renderAll();
}

let tSort = 'def', tDir = 1;

// 영입비 Logic.talentFee(후보 점수). 전과는 점수 감점(건당 CW.rec)에 같은 만큼 더 깎아 값이 두 배로 떨어짐(건당 약 -45%)
// 난이도 비용 배율을 넣은 값(spend에서 다시 곱하지 않음)
const talentFee = p => p.free ? 0 : Math.round(dCost(Logic.talentFee(Logic.candScore(p) - Logic.CW.rec * Math.min(3, p.rec.length))) / 1e5) * 1e5;

// 인재 영입 안내를 처음 볼 때 맨 앞 후보를 튜토리얼용 인재(무료)로 바꿈
function swapInTutorialTalent(cands) {
  const tut = GameState.current.tut;
  if (tut && !tut.off && !tut.seen?.tal && !cands.some(p => p.free)) Object.assign(cands[0], { name: '한지원', gender: 'M', age: 21, job: '연구자', home: 'gyeonggi', fame: 10, skill: 55, integ: 60, rec: [], ban: false, free: 1 });
}

function talentModal() {
  const { cands } = GameState.current.tal;
  swapInTutorialTalent(cands);
  const fee = talentFee;

  ScreenRequests.openModal({
    title: '인재 영입', wide: 'x', tut: 'tal',
    html: `<p class="muted small">영입비는 후보 점수(인지도·청렴·전과·역량)가 높을수록 가파르게 오르고, 전과가 있으면 더 크게 떨어집니다. 당의 인지도·신뢰도와 대표 역량이 높을수록 뛰어난 인재가 찾아옵니다(지금 역량 상한 ${Logic.talentCap(PlayerStanding.fame, PlayerStanding.trust, player()?.skill ?? 60, difficulty().tal).skill}). 재사용 대기가 끝나기 전(${fdate(GameState.current.tal.until)})까지는 창을 닫아도 남은 후보를 행동력·탐색비 없이 이어서 영입할 수 있습니다.</p><details class="dd" style="width:max-content;margin-bottom:8px"><summary class="btn" aria-label="후보 정렬"></summary><div class="ddm" role="group" aria-label="정렬 기준">${T_SORT.map(([k, n]) => `<button class="btn" data-tsort="${k}">${n}</button>`).join('')}</div></details><div class="dplist tal">${cands.map((p, i) => `<div class="dpi" data-ci="${i}">${dosCard(p, { c: party('P').color, info: basicInfo(p), roles: [], rec: p.rec, extra: p.ban ? '<div class="extra bad">피선거권 없음 (공직선거법 제19조)</div>' : '', foot: `<button type="button" class="talk" data-i="${i}" ${GameState.current.money < fee(p) ? 'disabled' : ''}>영입 (${p.free ? '무료' : formatWon(fee(p))})</button>` })}</div>`).join('')}</div>
      <div class="btns" style="margin-top:12px"><button class="btn" data-all="1">남은 후보 모두 영입</button><span class="push"></span><button class="btn" data-close>닫기</button></div>`,
    // 닫기는 '모두 영입'과 같은 줄에
    // 창을 닫지 않고 여러 명 영입 가능. 영입한 후보는 '영입 완료'로 잠김
    onOpen: modal => { wireTalentSort(modal, cands); wireTalentHiring(modal, cands); }, // 정렬한 뒤 버튼 상태를 맞춤
  });
}

// 영입 버튼(한 명·남은 전부)과 버튼 상태
function wireTalentHiring(modal, cands) {
  const got = { has: i => GameState.current.tal.got.includes(i), add: i => GameState.current.tal.got.push(i) }, fee = talentFee;
  const buttons = [...modal.querySelectorAll('[data-i]')], all = modal.querySelectorAll('[data-all]')[0];
  modal.querySelector('[data-close]').onclick = () => { ScreenRequests.sfx('click'); ScreenRequests.closeModal(); };
  const rest = () => cands.map((p, i) => i).filter(i => !got.has(i));
  const can = is => poolList().length + is.length <= POOL_MAX && GameState.current.money >= sum(is.map(i => fee(cands[i])));

  const sync = () => {
    buttons.forEach(b => { const i = +b.dataset.i; if (got.has(i)) { b.disabled = true; b.textContent = '영입 완료'; } else b.disabled = !can([i]); });
    const r = rest(); all.disabled = !r.length || !can(r); all.textContent = r.length ? `남은 후보 모두 영입 (${formatWon(sum(r.map(i => fee(cands[i]))))})` : '모두 영입했습니다';
  };

  const hire = is => {
    is = is.filter(i => !got.has(i)); // 이미 영입한 후보는 다시 영입하지 않음
    if (!is.length || !can(is)) return;
    for (const i of is) {
      const p = cands[i]; got.add(i); spend(fee(p), '활동', 1); addTo(GameState.current, 'pool', p); lateRec(p, p.job);
      PlayerStanding.fame = clamp(PlayerStanding.fame + p.fame / 20, 0, 100); addLog(`${p.name}(${p.job}) 영입 완료`, 'ok');
    }
    ScreenRequests.toast(is.map(i => cands[i].name).join(', '), 'ok', '인재 영입'); ScreenRequests.sfx('ok'); sync(); ScreenRequests.renderAll();
  };

  buttons.forEach(b => b.onclick = () => hire([+b.dataset.i]));
  all.onclick = () => hire(rest());
  sync();
}

// 정렬: 인재 탭과 같은 기준(기본 = 뽑힌 순서). 같은 버튼을 다시 누르면 방향이 바뀜
function wireTalentSort(modal, cands) {
  const fee = talentFee;
  const box = modal.querySelector('.dplist.tal'), sortButtons = [...modal.querySelectorAll('[data-tsort]')];
  const sortBy = k => {
    tDir = k === tSort ? -tDir : k === 'def' ? 1 : -1; tSort = k;
    [...box.children].sort((a, b) => { const x = cands[+a.dataset.ci], y = cands[+b.dataset.ci]; return tDir * (k === 'def' ? +a.dataset.ci - +b.dataset.ci : k === 'fee' ? fee(x) - fee(y) : x[k] - y[k]); }).forEach(el => box.appendChild(el));
    sortButtons.forEach(b => { const on = b.dataset.tsort === k, n = T_SORT.find(x => x[0] === b.dataset.tsort)[1]; b.classList.toggle('pri', on); b.setAttribute('aria-pressed', on); b.textContent = n + (on && k !== 'def' ? (tDir > 0 ? ' ▲' : ' ▼') : ''); if (on) modal.querySelector('details.dd>summary').textContent = '정렬: ' + b.textContent; });
  };
  sortButtons.forEach(b => b.onclick = () => { sortBy(b.dataset.tsort); if (!ScreenRequests.query('#tut').hidden) b.closest('details').open = false; }); // 안내 중엔 목록이 다음 단계의 후보 카드를 가리지 않게 닫음
  tDir = -tDir; sortBy(tSort); // 지난번 정렬 유지
}

function billModal() {
  const fit = i => billFit(i.k);

  ScreenRequests.openModal({
    title: '법안 발의', html: `<p class="small muted">상임위 심사(3주)와 본회의(2주)를 거칩니다. 재적의원 ${assembly.size()}명의 과반인 찬성 ${assembly.passNeed()}표가 필요하고, 다른 당 의원들은 노선과 법안 성격에 따라 찬반을 정합니다. 민심이 쏠린 쟁점의 법안은 반응이 ${!offOn() ? '큽니다.' : `크고, ${difficulty().stray ? '이번 주 헤드라인에 없는 분야나 ' : ''}노선과 먼 분야를 거듭 발의하면 역풍을 맞습니다.`}${party('P').ideo === 0 && difficulty().side ? ' 중도 정당은 한쪽 노선 법안만 거듭 내도 역풍을 맞습니다.' : ''}${seatTotal('P') < 10 && difficulty().cosign ? ' 우리 당 의원이 10명 미만이라 다른 당 의원의 공동발의 서명을 받아야 합니다.' : ''}</p>
      <div class="split2 pol bill"><div><h3>이번 주 헤드라인</h3>${newsList()}</div><div><h3>발의할 법안</h3>${[...ISSUES].sort((x, y) => fit(y) - fit(x)).map(i => `<details style="margin-bottom:8px"><summary style="cursor:pointer;font-weight:700;padding:6px 0">${i.n} <small class="muted">노선 궁합 ${FIT_N(fit(i))}</small></summary><div class="choices g2">${BILLS[i.k].map(t => `<button class="btn" data-bill="${i.k}|${escapeHtml(t)}" ${assembly.bills.some(x => x.t === t) ? 'disabled' : ''}>${escapeHtml(t)}${assembly.bills.some(x => x.t === t) ? '<small>계류 중</small>' : ''}</button>`).join('')}</div></details>`).join('')}</div></div>`, wide: true,
    buttons: [{ t: '취소' }],
    onOpen: m => (m.classList.add('polm'), m).querySelectorAll('[data-bill]').forEach(b => b.onclick = () => {
      const [issue, t] = b.dataset.bill.split('|');
      ScreenRequests.closeModal(); assembly.propose(issue, t);
    }),
  });
}

Object.assign(TAB_PAGES, { act: pAct, people: pPeople });

PANEL_BINDERS.push(panel => {
  panel.querySelectorAll('[data-pedit]').forEach(b => b.onclick = () => personEdit(+b.dataset.pedit));
  panel.querySelectorAll('[data-fire]').forEach(b => b.onclick = () => fire(+b.dataset.fire));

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
});
