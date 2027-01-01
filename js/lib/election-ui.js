'use strict';
// 선거 화면: 선거 탭(총선·지선·대선·재보궐·일정), 후보 고르기·등록 창, 개표 결과 화면. 모델(election.js)을 읽어 그리고, 바꿀 때는 모델의 창구를 씀.
// index.html의 공용 도우미(openModal·face·partyColor 등)를 부를 때 씀. 불러올 때는 아무것도 실행하지 않음

// 재·보궐선거의 화면 쪽: 후보 등록(확인 창 포함)과 하루 진행 알림. 모델은 election.js의 ByElection
function byeReg(bye, personId, spendIndex) {
  const quote = byeQuote(bye, personId, spendIndex); if (!quote) return;
  if (!quote.forced) return fileBye(quote);
  const { candidate, forced, label } = quote;
  return openModal({ title: `${FORCED_TXT[forced]}가 필요합니다`,
      html: `<p><b>${escapeHtml(candidate.name)}</b>이(가) ${label} 후보로 등록하면 <b class="bad">즉시 ${forced === 'gov' ? `${region(isGovP(candidate) ? candidate : undefined)?.title || '단체장'}직을 사직</b>하고 권한대행 체제가 됩니다. 단체장 보궐선거는 임기가 1년 이상 남았을 때만 열립니다` : '의원직을 사직</b>합니다. 그 지역구는 보궐선거를 치릅니다'}. 낙선해도 직은 돌아오지 않습니다.</p><p class="small muted">되돌릴 수 없습니다. 실제 법은 보궐선거 후보가 선거일 30일 전까지 사직하는 것이며, 게임에서는 후보 등록 때 사직하는 것으로 단순화했습니다.</p>`,
    // 확인 창이 떠 있는 동안 상태가 바뀔 수 있어 다시 계산
    buttons: [{ t: '취소' }, { t: '등록하고 사직', pri: true, fn: () => { const again = byeQuote(bye, personId, spendIndex); if (again) fileBye(again); } }] });
}

// 등록에 필요한 값. 등록할 수 없으면 null(자금 부족은 알림)
function byeQuote(bye, personId, spendIndex) {
  const candidate = person(personId); if (!candidate || ByElection.mine(bye)) return null;
  const office = OFFICES[bye.kind], spendOption = office.spend(bye.k)[spendIndex], cost = dCost(Logic.deposit(office.law, candidate.age) + spendOption.c), forced = ByElection.forced(bye, candidate), label = ByElection.label(bye);
  if (GameState.current.money < cost) { toast(`자금이 부족합니다 (필요 ${formatWon(cost)}).`, 'bad'); return null; }
  return { bye, candidate, spendIndex, spendOption, cost, forced, label };
}

function fileBye({ bye, candidate, spendIndex, spendOption, cost, forced, label }) {
  spend(cost, '선거', 1); ByElection.file(bye, candidate, cost, spendIndex, spendOption.b);
  addLog(`${label}에 ${candidate.name}을(를) 후보로 등록했습니다 (${formatWon(cost)}).`, 'ok'); Sound.sfx('ok');
  if (forced === 'gov') govOutP(candidate, `${label} 출마 사직`); else if (forced === 'mp') mpOut(candidate, `${label} 출마 사직`);
  renderAll();
}

function byeTick() {
  const { done, opened } = ByElection.tick();
  achToast(done.flatMap(r => r.ach));
  if (opened.length) toast(opened.length === 1 ? `${ByElection.label(opened[0])} D-${opened[0].day - Clock.day} | 선거 탭에서 후보를 낼 수 있습니다.` : `보궐선거 ${opened.length}곳 공천이 시작됐습니다 | 선거 탭에서 후보를 낼 수 있습니다.`, '', '보궐선거');
  byeReport(done);
}

function byeModal(byeId) {
  const bye = Calendar.bye(byeId); if (!bye || ByElection.mine(bye) || Clock.day > ByElection.regDay(bye)) return;
  if (GameState.current.phase !== 'reg') return toast('등록된 정당만 후보자를 추천할 수 있습니다.', 'bad');
  const govBye = byeGov(bye), candidateIds = candIds(), kind = OFFICES[bye.kind].law;
  const pool = poolList().filter(p => eligible(p, kind) && !p.leader && !candidateIds.has(p.id) && !presLike(p) && (govBye ? !isGovP(p) : !isMP(p))).sort((a, b) => Logic.candScore(b) - Logic.candScore(a));
  if (!pool.length) return toast('출마시킬 수 있는 인재가 없습니다.', 'bad');
  const spends = OFFICES[bye.kind].spend(bye.k);
  let personId = pool[0].id, spendIndex = 1;
  const depositOf = a => dCost(Logic.deposit(kind, a));

  openModal({ title: `${ByElection.label(bye)} 후보 등록`, wide: true,
    html: `<p class="small muted">선거일 ${fdate(bye.day)}${bye.with ? ` | ${escapeHtml(ByElection.joint(bye).name)}와 같은 날` : ''} | 후보 등록 마감 ${fdate(ByElection.regDay(bye))}. 기탁금 ${formatWon(depositOf(40))}${govBye ? '' : '(청년 감액)'} + 선거운동비. 득표율 15% 이상이면 전액, 10% 이상이면 절반을 돌려받습니다. 보궐선거는 투표율이 낮아 후보 개인의 힘이 크게 작용합니다.${govBye ? ' 권한대행 체제라 현직 프리미엄은 없습니다.' : ''}</p>
      <fieldset style="border:1px solid var(--border);border-radius:8px"><legend class="small">후보 (후보 점수 순)</legend><div style="max-height:34vh;overflow:auto">${pool.map(p => `<label style="display:block;margin:4px 0;padding:4px 0"><input type="radio" name="byep" value="${p.id}" ${p.id === personId ? 'checked' : ''}> <b>${escapeHtml(p.name)}</b> <span class="small muted">${p.gender === 'F' ? '여' : '남'} ${p.age}세 | 역량 ${Math.round(p.skill)} | 청렴 ${Math.round(p.integ)} | 인지도 ${Math.round(p.fame)} | 점수 ${candPts(p)}${homeOf(p) === bye.k ? ' | 지역 출신(+3%)' : ''}${p.rec.length ? ` | 전과 ${p.rec.length}` : ''}</span>${ByElection.forced(bye, p) ? ` <span class="pill warn">등록 시 ${FORCED_TXT[ByElection.forced(bye, p)]}</span>` : ''}</label>`).join('')}</div></fieldset>
      <fieldset style="border:1px solid var(--border);border-radius:8px;margin-top:10px"><legend class="small">선거운동비</legend>${spends.map((x, i) => `<label style="display:block;margin:4px 0;padding:4px 0"><input type="radio" name="byes" value="${i}" ${i === spendIndex ? 'checked' : ''}> <b>${x.n}</b> <span class="small muted">${formatWon(dCost(x.c))}${x.b ? ` | 득표력 +${Math.round(x.b * 100)}%` : ''}</span></label>`).join('')}</fieldset>`,
    onOpen: m => { m.querySelectorAll('input[name=byep]').forEach(i => i.onchange = () => { personId = +i.value; }); m.querySelectorAll('input[name=byes]').forEach(i => i.onchange = () => { spendIndex = +i.value; }); },
    buttons: [{ t: '취소' }, { t: '등록', pri: true, fn: () => byeReg(bye, personId, spendIndex) }] });
}

const byeSummary = (rs, btn) => `<div class="tblwrap"><table><thead><tr><th>선거</th><th>당선</th><th>우리 후보</th>${btn ? '<th></th>' : ''}</tr></thead><tbody>${rs.map(x => `<tr><td>${escapeHtml(x.label)}</td><td>${escapeHtml(x.winner)}</td><td>${x.mine ? (x.won ? '<b class="ok">당선</b>' : `낙선 (${formatPercent(x.share)})`) : '-'}</td>${btn ? `<td><button class="btn" data-bres="${rs.indexOf(x)}">상세 보기</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`;

function byeReport(rs) {
  if (!rs.length) return;
  Sound.sfx(rs.some(x => x.won) ? 'win' : 'click');
  if (rs.length === 1) return resultModal(rs[0].res);
  openModal({ title: `보궐선거 개표 결과 (${rs.length}곳)`, wide: true, html: `${byeSummary(rs, true)}<p class="small muted">상세 보기를 누르면 후보별 득표를 볼 수 있습니다. 나중에는 '선거' 탭의 지난 선거 결과에서 볼 수 있습니다.</p>`, buttons: [{ t: '확인', pri: true }],
    onOpen: m => m.querySelectorAll('[data-bres]').forEach(b => b.onclick = () => resultModal(rs[+b.dataset.bres].res)) });
}

// ----- 보궐·공석 화면 -----
const byeInfo = (k, sep = ' | ') => [...Calendar.byes().filter(b => b.k === k).map(b => `${byeGov(b) ? '시·도지사 ' : ''}보궐선거 ${fdate(b.day)} (D-${b.day - Clock.day})`), ...GameState.current.vacant.filter(v => v.k === k).map(v => byeGov(v) ? '다음 지선까지 권한대행' : '총선까지 공석')].join(sep);

function vacCard() {
  const n = Math.max(0, assembly.vacancies()), gv = [...Calendar.byes().filter(byeGov), ...GameState.current.vacant.filter(byeGov)].length; if (!n && !gv) return '';
  const rows = [...Calendar.byes().map(b => `<li>${region(b).n}${byeGov(b) ? ' 시·도지사' : ''}${ByElection.suffix(b)} | ${escapeHtml(b.why)} | 보궐선거 ${fdate(b.day)}${byeGov(b) ? ' | 권한대행' : ''}</li>`),
    ...GameState.current.vacant.map(v => `<li>${v.pr ? '비례대표' : region(v).n + (byeGov(v) ? ' 시·도지사' : '')} | ${escapeHtml(v.why)} | ${v.pr ? '명부에 승계할 사람이 없어 총선까지 공석' : byeGov(v) ? '임기 만료 6개월 미만이라 다음 지방선거까지 권한대행(제201조)' : '임기 만료 6개월 미만이라 총선까지 공석(제201조)'}</li>`)];
  return `<div class="card"><h2>공석 ${n ? `<span class="pill bad">국회 ${n}석</span>` : ''}${gv ? ` <span class="pill bad">단체장 ${gv}곳</span>` : ''}</h2><ul style="margin:6px 0;padding-left:18px">${rows.join('') || '<li class="muted">-</li>'}</ul><p class="tip">${n ? `국회 공석은 재적 의석(${LAW.totalSeats - n}석)에서 빠지고 표결 정족수에도 영향을 줍니다. 지역구 의원이 물러나면 보궐선거를 하고, 비례대표는 명부 차순위가 승계합니다. ` : ''}${gv ? '단체장이 물러나면 권한대행 체제가 되고 보궐선거를 치릅니다. ' : ''}</p></div>`;
}

const RESULT_HTML = { nat: r => natResultHTML(r), gov: r => govResultHTML(r), pres: r => presResultHTML(r) }; // 결과 기록 → 개표 요약(직후 팝업과 지난 결과가 같음)

function natResultHTML({ psum, view: v }) {
  const at = Object.fromEntries(psum.map(([id, d, pr]) => [id, d + pr]));
  const rows = psum.map(([id, d, pr, share]) => `<tr><td><span class="legend"><span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))}</span></span></td><td class="r num">${d}</td><td class="r num">${pr}</td><td class="r num"><b>${d + pr}</b></td><td class="r num">${formatNumber(v.prV[id] || 0)}</td><td class="r num">${formatPercent(share)}</td></tr>`).join('');
  const m = v.mine, myPR = psum.find(x => x[0] === 'P')?.[2] || 0;
  const mine = !m ? '' : `<h3 style="margin-top:14px">${escapeHtml(party('P').name)} 성적</h3><p>지역구 ${m.n}곳 출마 → <b>${m.won}곳 당선</b> | 비례대표 ${myPR}석${m.lostPR ? ` <span class="bad">(명부 부족으로 ${m.lostPR}석이 다른 정당에 넘어감 — 비례 후보를 더 등록했어야 합니다)</span>` : ''}</p>
    ${candTable('후보', m.best.map(([n, name, votes, share, winner]) => [n, name, votes, share, winner ? `낙선 (${escapeHtml(partyName(winner))} 당선)` : '<b class="ok">당선</b>']))}`;
  return `${hemicycle(id => at[id] || 0, v.vac)}<div class="tblwrap" style="margin-top:10px"><table><thead><tr><th>정당</th><th class="r">지역구</th><th class="r">비례</th><th class="r">합계</th><th class="r">비례 득표 수</th><th class="r">비례 득표율</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${turnoutLine(v.e, v.t, v.bad, '비례 무효')}
  <p class="small muted">비례대표 46석은 준연동형(공직선거법 제189조)으로 배분: 득표율 3% 이상 또는 지역구 5석 이상 정당만 참여.</p>${mine}${refundNote(v)}`;
}

const formatNumber = n => Math.round(n).toLocaleString();
const turnoutLine = (e, t, bad, badLabel = '무효') => `<p class="small muted">선거인 ${formatNumber(e)}명 | 투표율 ${formatPercent(t)} | ${badLabel} ${formatNumber(bad)}표</p>`;

// 선거 결과의 '우리 후보 성적' 표. rows: [지역, 이름, 득표 수, 득표율, 결과 HTML]
const candTable = (who, rows, style = '') => rows.length ? `<div class="tblwrap"${style}><table><thead><tr><th>지역</th><th>${who}</th><th class="r">득표 수</th><th class="r">득표율</th><th>결과</th></tr></thead><tbody>${rows.map(([k, n, v, sh, res]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(n)}</td><td class="r num">${v != null ? formatNumber(v) : ''}</td><td class="r num">${formatPercent(sh)}</td><td>${res}</td></tr>`).join('')}</tbody></table></div>` : '';
const RES_TIP = kind => `<p class="small muted">${kind === 'nat' ? '지역구' : '시·도'}별 득표 수·득표율은 지난 선거 결과(선거 탭)에서 볼 수 있습니다.</p>`;

// 개표 요약 끝의 반환·보전 안내(등록한 선거만)
const refundNote = v => v.refund > 0 ? `<p class="ok"><b>기탁금 반환·선거비용 보전 예정: ${formatWon(v.refund)}</b></p>` : v.filed ? '<p class="muted">득표율 10% 미만 지역은 기탁금이 국고에 귀속되고 선거비용도 보전되지 않습니다.</p>' : '';

function govResultHTML({ psum, view: v }) {
  // 당선 정당 색으로 칠한 지도 + 우리 후보 성적 표
  const win = v.win, mine = candTable('우리 후보', v.mine.map(m => [region(m).n, m.name, m.votes, m.share, m.win ? '<b class="ok">당선</b>' : `낙선 (${escapeHtml(partyName(win[m.k]))})`]), ' style="margin-top:10px"');
  return `<div class="mapwrap"><div>${ART.map({ fill: k => partyColor(win[k]), label: k => partyName(win[k]), aria: k => `${region(k).n}: ${partyName(win[k])} 당선` })}</div>
  <div><p>${escapeHtml(party('P').name)} 광역단체장: <b>${regionList.filter(r => win[r.k] === 'P').length}곳</b></p><div class="legend">${psum.map(([id, n]) => `<span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))} ${n}</span>`).join('')}</div>
  <p class="small muted">전국 투표율 ${formatPercent(v.to)}</p>
  ${mine}</div></div>${refundNote(v)}`;
}

function presResultHTML({ view: v }) {
  return `<div class="mapwrap"><div>${ART.map({ fill: k => partyColor(v.top[k]), label: k => partyName(v.top[k]), aria: k => `${region(k).n}: ${partyName(v.top[k])} 1위` })}</div><div>` +
    [...v.ids].sort((a, b) => v.votes[b] - v.votes[a]).map(id => { const n = v.face[id].name; return `<div class="who" style="margin:10px 0">${face(v.face[id], partyColor(id), 48)}<div style="flex:1"><div style="display:flex;justify-content:space-between;gap:8px"><span><b>${escapeHtml(n)}</b> <span class="muted">${escapeHtml(partyName(id))}</span> ${id === v.win ? '<b class="ok">당선</b>' : ''}</span><span class="num"><span class="small muted">${formatNumber(v.votes[id])}표</span> <b>${formatPercent(v.v[id])}</b></span></div><div class="bar"><i style="width:${(v.v[id] * 100).toFixed(1)}%;background:${partyColor(id)}"></i></div></div></div>`; }).join('') +
    turnoutLine(LAW.voters, v.to, v.bad) + `
    <p class="small muted">대통령은 단순다수 득표자로 당선되며 결선투표는 없습니다(헌법 제67조). 게임에서는 2년마다 선거를 치르며, 단임이라 한 번 대통령을 지낸 사람은 다시 출마할 수 없습니다.</p></div></div>${refundNote(v)}`;
}

// ===== 선거 탭(리메이크): 선거 스위처 + 4단계 타임라인 + 선거별 워크벤치. 화면 상태는 저장하지 않는 모듈 변수 =====
let evSel = ''; // 'c:<선거 key>' | 'byes' | 'sched'(일정·지난 결과)
const evIc = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
const evLocked = c => !!Election.filing(c) || Clock.day > c.day - LAW.regDeadline[c.type]; // 등록했거나 등록 기간이 지나 더는 못 고침
const evDown = c => pollBanned() || Clock.day >= c.day - LAW.pollBan; // 여론조사 공표 금지 기간: 승산·예상 수치를 숨김

function evViews() {
  const camps = Calendar.camps().sort((a, b) => a.day - b.day), v = camps.map(c => ({ id: 'c:' + c.key, c }));
  if (Calendar.byes().length || GameState.current.vacant.length) v.push({ id: 'byes' });
  v.push({ id: 'sched' });
  return v;
}

function evNav(views) {
  const btn = (v, dot, name, sub) => `<button class="enav-btn" role="tab" data-evview="${v.id}" aria-selected="${evSel === v.id}"><span class="enav-dot ${dot}" aria-hidden="true"></span><span class="enav-meta"><b>${name}</b><span class="num">${sub}</span></span></button>`;
  return `<div class="elec-nav" role="tablist" aria-label="선거 선택">${views.map(v => {
    if (v.c) { const c = v.c, dd = c.day - Clock.day, ban = evDown(c), live = Election.filing(c) && inCampaign(c), dl = c.day - LAW.regDeadline[c.type] - Clock.day;
      return btn(v, ban ? 'ban' : live ? 'live' : !Election.filing(c) && dl >= 0 && GameState.current.phase === 'reg' ? 'hot' : '', escapeHtml(c.name), ban ? `D-${dd} | 공표 금지` : Election.filing(c) ? `D-${dd} | 등록 완료` : dl >= 0 ? `D-${dd} | 등록 마감 ${dl}일 전` : `D-${dd} | 등록 마감`); }
    if (v.id === 'byes') { const open = Calendar.byes().filter(b => b.on && !ByElection.mine(b) && Clock.day <= ByElection.regDay(b)).length;
      return btn(v, open ? 'hot' : Calendar.byes().length ? 'live' : '', '재·보궐선거 | 공석', `보궐 ${Calendar.byes().length}곳${open ? ` (등록 가능 ${open})` : ''}`); }
    return btn(v, '', '선거 일정 | 지난 결과', `${GameState.current.results.length}건 보관`);
  }).join('')}</div>`;
}

// 4단계 타임라인: 공천·등록 → 선거 준비 → 공식 선거운동 → 공표 금지·투개표
function evStepper(c) {
  const dl = LAW.regDeadline[c.type], reg = c.day - dl, cd = LAW.campaignDays[c.type];
  const cur = evDown(c) ? 3 : Clock.day >= campStart(c) ? 2 : Clock.day > reg ? 1 : 0;
  const st = [['공천 | 후보 등록', `마감 ${fdate(reg)} (D-${dl})`], ['선거 준비', '후보 정산 | 온라인 홍보·정책 발표'], ['공식 선거운동', `${fdate(campStart(c))}부터 (${cd}일간 | 행동력 +1)`], ['공표 금지 | 투·개표', `D-${LAW.pollBan} 공표 금지 | ${fdate(c.day)} 투표`]];
  return `<div class="stepper" role="list" aria-label="선거 진행 단계">${st.map(([t, sub], i) => `<div class="step ${i < cur ? 'done' : i === cur ? 'now' : ''}" role="listitem"${i === cur ? ' aria-current="step"' : ''}><span class="step-k"><span>${i + 1}단계</span><span>${i < cur ? '완료' : i === cur ? '진행 중' : '예정'}</span></span><b>${t}</b><small class="num">${sub}</small></div>`).join('')}</div>`;
}

function evSched() {
  const upcoming = SCHED.filter(e => e.day >= Clock.day && !GameState.current.done[e.key]).slice(0, 3), typeLabel = { pres: ['gold', '대선'], nat: ['blue', '총선'], gov: ['violet', '지선'] };
  const road = `<section class="card"><h2>다가오는 정기 선거 로드맵${upcoming[0] ? ` <span class="h2-r"><span class="pill gold">${escapeHtml(upcoming[0].name)} D-${upcoming[0].day - Clock.day}</span></span>` : ''}</h2>
    <p class="small muted" style="margin-bottom:12px">총선, 전국동시지방선거, 대선이 순환하며 열립니다. 선거일 ${LAW.nomDays}일 전부터 공천을 시작할 수 있으니 미리 인재를 영입하고 조직·지지율을 다져 두세요.</p>
    ${upcoming.length ? `<div class="roadmap">${upcoming.map(u => `<div class="tile rm-card"><div style="display:flex;align-items:center;justify-content:space-between"><span class="pill ${typeLabel[u.type][0]}">${typeLabel[u.type][1]}</span><b class="gold num">D-${u.day - Clock.day}</b></div><h4 style="font-size:15.5px;color:var(--ivory)">${escapeHtml(u.name)}</h4><div class="xs muted num">예정일 ${fdate(u.day)} | 공천 개시 ${fdate(u.day - LAW.nomDays)}</div></div>`).join('')}</div>` : '<div class="empty-box">예정된 선거가 없습니다.</div>'}</section>`;
  const cats = [['pres', '대통령선거', 'gold'], ['nat', '국회의원선거', 'blue'], ['gov', '전국동시지방선거', 'violet'], ['bye', '보궐선거', 'warn']];
  const rows = GameState.current.results.filter(r => resOf(r) === resCat).slice().reverse();
  const arch = `<section class="card"><h2>지난 선거 결과 <span class="h2-r"><span class="pill num">${GameState.current.results.length}건</span></span></h2>
    ${GameState.current.results.length ? `<div class="chips" role="group" aria-label="선거 종류" style="margin-bottom:12px">${cats.map(([k, n]) => `<button class="ev-chip" data-rescat="${k}" aria-pressed="${resCat === k}">${n} <span class="num">${GameState.current.results.filter(r => resOf(r) === k).length}</span></button>`).join('')}</div>
    ${rows.length ? `<div class="archive-list">${rows.map(r => `<div class="tile arch-row"><span class="arch-date num">${fdate(r.d)}</span><div class="arch-body"><b>${escapeHtml(r.name || '')}</b><span>${escapeHtml(r.t)}${r.joint ? ` | ${escapeHtml(r.joint)}와 같은 날` : ''}</span></div><button class="btn sm ghost" data-res="${r.id}">개표 상세</button></div>`).join('')}</div>` : '<div class="empty-box">이 종류의 선거는 아직 치르지 않았습니다.</div>'}` : '<div class="empty-box">아직 치른 선거가 없습니다.</div>'}</section>`;
  return vacCard() + road + arch;
}

function pElec() {
  if (GameState.current.phase !== 'reg') return `<div class="ev"><section class="card locked-box"><span class="pill warn">창당준비위원회</span><h3>정식 정당 등록 후 선거에 후보를 추천할 수 있습니다</h3><p>정당 등록을 마치면 총선, 지방선거, 대선, 보궐선거의 공천 화면이 열립니다.</p></section>${evSched()}</div>`;
  const views = evViews();
  if (!views.some(v => v.id === evSel)) evSel = views[0].id;
  const v = views.find(x => x.id === evSel);
  let body;
  if (v.c) body = evStepper(v.c) + evCamp(v.c);
  else if (v.id === 'byes') body = evBye();
  else body = evSched();
  return `<div class="ev">${evNav(views)}${body}</div>`;
}

// 선거별 워크벤치(작업 중: 선거 종류마다 새 화면으로 교체)
function evCamp(c) { return c.type === 'nat' ? evNat(c) : c.type === 'gov' ? evGov(c) : evPres(c); }

// ===== 대선 화면: 정면 대진 스테이지 + 시·도 지지 지도 + TV 토론·캠페인 상황실. 득표 예측은 게임에 없어 '최신 여론 지지율'만 보여 주고 공표 금지 때는 숨김 =====
const evDebates = c => KINDS[c.type].debates.map((d, i) => ({ n: i + 1, day: c.day - d, done: (c.debN || 0) > i }));
const evDebHtml = c => `<div style="display:flex;flex-direction:column;gap:7px">${evDebates(c).map(db => `<div class="tile" style="padding:10px 12px"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b class="small">${KINDS[c.type].debates.length > 1 ? `${db.n}차 ` : ''}TV 토론</b><span class="pill ${db.done ? 'ok' : 'gold'} num">${db.done ? '완료' : `D-${db.day - Clock.day} (${fdate(db.day)})`}</span></div><div class="xs muted" style="margin-top:3px">${db.done ? '토론 결과는 후보 인지도와 지지에 반영됐습니다.' : '선거방송토론위원회 주관 | 후보 역량이 결과를 좌우합니다.'}</div></div>`).join('')}</div>`;
let presMap = 'lead';

function evPres(camp) {
  const registered = !!Election.filing(camp), pollBlackout = evDown(camp), daysLeft = camp.day - Clock.day, deadlineDays = LAW.regDeadline.pres, unifiedId = uniId(camp);
  const { out: draft, err: errors } = registered ? { out: null, err: [] } : buildReg(camp);
  const ourCandidate = registered ? live(Election.presCand(camp)) : alive(PlayerNominator.at(camp, 'pres')?.person) ? PlayerNominator.at(camp, 'pres').person : null, over = !registered && draft.cost > GameState.current.money;
  const partyIds = ['P', ...Object.keys(Election.rivals(camp))].filter(id => id !== unifiedId).sort((a, b) => (b === presidency.party) - (a === presidency.party) || seatTotal(b) - seatTotal(a));
  const shares = pubShares(), k = R_ADM.some(r => r.k === selReg) ? selReg : R_ADM[0].k, area = region(k);

  const cards = partyIds.map((id, i) => {
    const col = party(id).faceColor, ours = id === 'P', x = Election.rivals(camp)[id], p = ours ? ourCandidate : (x && rvOut(x) ? figureById(x.person) : null);
    if (!p) return `<div class="pres-card" style="--pc:${col}"><div style="display:flex;align-items:center;gap:7px"><span class="pres-num">${i + 1}</span><b>${escapeHtml(partyName(id))}</b><span class="pill">${ours ? '후보 미정' : '공천 전'}</span></div><div class="empty-box" style="padding:26px 10px">${ours ? '경선 후보를 고르세요' : '경선 진행 중'}<br><span class="xs">등록 마감(D-${deadlineDays}) 전 발표</span></div>${ours && !evLocked(camp) ? `<button class="btn sm pri" data-evpick="${camp.key}::0">후보 고르기</button>` : ''}</div>`;
    const home = homeOf(p) && region(homeOf(p)) ? region(homeOf(p)).n : '전국', inPool = poolList().some(q => q.id === p.id);
    return `<div class="pres-card ${ours ? 'ours' : ''}" style="--pc:${col}"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span class="pres-num num">${i + 1}번</span><b>${escapeHtml(partyName(id))}</b><span class="score-chip num" style="margin-left:auto" title="후보 점수">${candPts(p)}</span></div>
      <div class="pres-top">${face(p, col, 68)}<div style="min-width:0;flex:1"><div style="font-size:17px;font-weight:900;color:var(--ivory)">${escapeHtml(p.name)}</div><div class="xs muted">${p.gender === 'F' ? '여' : '남'} | ${p.age}세${p.job ? ' | ' + escapeHtml(p.job) : ''}</div><div class="xs muted">${escapeHtml(home)} 출신${!ours && p.pos !== 'cand' ? ' | 현역' : ''}</div></div></div>
      <div class="pres-share"><span class="xs muted">${pollBlackout ? '공표 금지 중' : '최신 여론 지지율'}</span><b class="num" style="color:${ours ? 'var(--party-lt)' : col}">${pollBlackout ? '비공개' : (shares[id] * 100).toFixed(1) + '%'}</b></div>
      ${statBars(p)}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto"><span class="xs ${p.rec?.length ? 'bad' : 'muted'}">${p.rec?.length ? `전과 ${p.rec.length}건` : '전과 없음'}</span>${ours && !evLocked(camp) ? `<button class="btn xs ghost" data-evpick="${camp.key}::0">${evIc('i-swap')}경선 후보 교체</button>` : ours ? (inPool ? `<button class="btn xs ghost" data-pinfo="p${p.id}">상세</button>` : '') : `<button class="btn xs ghost" data-pinfo="f${p.id}">상세 프로필</button>`}</div></div>`;
  }).join('');

  const lead = q => ['P', ...TR_IDS].filter(id => id !== unifiedId).reduce((a, b) => region(q).pub(b) > region(q).pub(a) ? b : a);
  const mapSvg = ART.map({ sel: k, click: true, fill: q => pollBlackout ? '#273345' : presMap === 'sup' ? `color-mix(in srgb,var(--party) ${Math.round(8 + clamp(region(q).pub() / 45, 0, 1) * 82)}%,#273244)` : partyColor(lead(q)), label: q => pollBlackout ? '금지' : region(q).pub().toFixed(0) + '%' });
  const rows = ['P', ...TR_IDS].filter(id => id !== unifiedId).map(id => [id, region(k).pub(id)]).sort((a, b) => b[1] - a[1]), total = sum(rows.map(x => x[1])) || 1;
  const head = `<h2>${escapeHtml(camp.name)} | 대선 후보 공천·대진표 <span class="pill gold num">D-${daysLeft}</span><span class="pill ${registered ? 'ok' : 'warn'}">${registered ? '등록 완료' : `등록 마감 D-${Math.max(0, daysLeft - deadlineDays)}`}</span>${pollBlackout ? `<span class="pill bad">공표 금지 (D-${LAW.pollBan})</span>` : ''}${registered && inCampaign(camp) ? '<span class="pill ok">공식 선거운동 | 행동력 +1</span>' : ''}
    <span class="h2-r">${!registered && GameState.current.phase === 'reg' && Clock.day <= camp.day - deadlineDays ? `<button class="btn sm ghost" data-nomauto="${camp.key}">${evIc('i-bolt')}최적 후보 추천</button><button class="btn sm pri" data-register="${camp.key}">${evIc('i-check')}대선 후보 등록 신청</button>` : registered ? `<span class="xs ok num">등록 완료 | 사용 ${formatWon(Election.filing(camp).cost)}</span>` : '<span class="xs bad">등록 기간 종료</span>'}</span></h2>`;
  const strip = !evLocked(camp) ? `<div class="well nom-strip" style="justify-content:space-between"><div class="ns-item"><span>선거비용</span><b class="num ${over ? 'bad' : 'gold'}">${formatWon(draft.cost)}</b><span class="xs muted num">/ 보유 ${formatWon(GameState.current.money)} (기탁금 ${formatWon(draft.deposits)} + 경선 관리비 5,000만원)</span></div><div class="seg" role="group" aria-label="선거비용">${PRES_SPEND.map((s, i) => `<button data-evsp="${i}" data-camp="${camp.key}" aria-pressed="${PlayerNominator.tier(camp) === i}">${s.n} ${formatWon(dCost(s.c))} (+${Math.round(s.b * 100)}%)</button>`).join('')}</div></div>` : '';
  const alerts = (over && !evLocked(camp) ? `<div class="alert-strip bad">${evIc('i-alert')}<span>예상 비용(${formatWon(draft.cost)})이 보유 자금(${formatWon(GameState.current.money)})을 넘습니다. 선거비용 단계를 낮추세요.</span></div>` : '')
    + (!registered ? errors.filter(e => !/고르세요/.test(e) && !/비용/.test(e)).map(e => `<div class="alert-strip bad">${evIc('i-alert')}<span>${escapeHtml(e)}</span></div>`).join('') : '')
    + (pollBlackout ? `<div class="alert-strip bad">${evIc('i-alert')}<span>공직선거법 제108조에 따라 선거일 ${LAW.pollBan}일 전부터 여론조사 결과 공표가 금지됩니다. 남은 기간 거리 유세와 방송 광고로 막판 결집에 힘쓰세요.</span></div>` : '');
  const mapCard = `<section class="card"><h2>16개 시·도 판세 지도 <span class="h2-r"><span class="pill ${pollBlackout ? 'bad' : 'gold'}">${pollBlackout ? '공표 금지' : '지역 1위 정당 색 | 우리 %'}</span></span></h2><div class="map-box" style="padding:0"><div class="map-stage">${mapSvg}</div>
    <div class="well" style="padding:11px 13px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap"><b>${escapeHtml(area.n)}</b><span class="xs muted">유세 보정 +${Math.round(Election.regFx(camp, 'P', k) * 100)}%</span>${pollBlackout ? '' : `<div class="seg" role="group" aria-label="지도 보기">${[['lead', '1위 정당'], ['sup', '우리 지지']].map(([m, t]) => `<button data-presmap="${m}" aria-selected="${presMap === m}">${t}</button>`).join('')}</div>`}</div>
      ${pollBlackout ? '<p class="xs warn">여론조사 공표 금지 기간에는 지역별 지지율이 숨겨집니다.</p>' : `<div style="display:flex;flex-direction:column;gap:5px">${rows.map(([id, v]) => `<div style="display:flex;align-items:center;gap:8px;font-size:12px"><span style="min-width:68px"><span class="pdot" style="background:${partyColor(id)}"></span>${escapeHtml(partyName(id))}</span><div class="bar" style="flex:1"><i style="width:${(v / total * 100).toFixed(1)}%;background:${partyColor(id)}"></i></div><b class="num" style="min-width:40px;text-align:right">${v.toFixed(1)}%</b></div>`).join('')}</div>`}</div></div></section>`;
  const room = `<section class="card" style="display:flex;flex-direction:column;gap:14px"><h2>TV 토론 | 캠페인 상황실</h2><div><div class="xs muted" style="font-weight:800;margin-bottom:7px">법정 TV 토론 일정 (${KINDS.pres.debates.length}회)</div>${evDebHtml(camp)}</div>
    <div class="well" style="padding:12px 14px;display:flex;flex-direction:column;gap:7px"><b class="small">연대 전략</b><p class="xs muted">${unifiedId ? `${escapeHtml(partyName(unifiedId))}이(가) 후보를 사퇴하고 우리 당 ${ourCandidate ? escapeHtml(ourCandidate.name) + ' ' : ''}후보 지지를 선언했습니다. 지지층 상당수가 결집했습니다.` : '소수정당이 후보 단일화를 제안해 오면 수락해 지지층을 모을 수 있습니다.'}</p></div>
    <div class="well" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center"><div><b class="small">전국 캠페인 누적 보정</b><div class="xs muted">방송 광고, 전국 유세, TV 토론 성과 합산</div></div><b class="ok num" style="font-size:18px">+${Math.round(Election.natFx(camp, 'P') * 100)}%</b></div></section>`;
  return `<section class="card">${head}${strip}${alerts}<div class="pres-stage" style="margin-bottom:0">${cards}</div></section><div class="pres-2col">${mapCard}${room}</div>
    <p class="xs muted">헌법 제67조·제70조: 만 40세 이상, 단임제(전·현직 대통령 출마 불가) | 전국 선거인 약 ${Math.round(LAW.voters / 1e4).toLocaleString()}만명.</p>`;
}

// ===== 지선 화면: 지도 | 시·도별 공천 대진 + 16개 시·도 일람. 지선 승산 계산은 게임에 없어 보여 주지 않음(현직 당·우리 지지·출마 중심) =====
let govTab = 'map', govMapMode = 'run';
const govMine = (c, k) => Election.filing(c) ? live(Election.gov(c, k)) : (PlayerNominator.run(c, k) && alive(PlayerNominator.at(c, k)?.person) ? PlayerNominator.at(c, k).person : null);
const govRun = (c, k) => Election.filing(c) ? !!Election.gov(c, k) : PlayerNominator.run(c, k);

function evGov(camp) {
  const registered = !!Election.filing(camp), deadlineDays = LAW.regDeadline.gov, daysLeft = camp.day - Clock.day, pollBlackout = evDown(camp);
  const { out: draft, err: errors } = registered ? { out: null, err: [] } : buildReg(camp);
  const govCount = registered ? Object.keys(Election.govs(camp)).length : draft.count, money = registered ? Election.filing(camp).cost : draft.cost, over = !registered && draft.cost > GameState.current.money;
  const defending = R_ADM.filter(r => govRun(camp, r.k) && region(r.k).govParty === 'P').length, forced = registered ? [] : regForced(camp, draft);
  let rebelCount = 0, slotCount = 0; for (const r of R_ADM) for (const x of Object.values(Election.slot(camp, r.k) || {})) { slotCount++; if (rvOut(x)) rebelCount++; }

  const strip = `<div class="well nom-strip"><div class="ns-item"><span>출마 시·도</span><b class="num">${govCount}/${R_ADM.length}곳</b>${defending ? `<span class="xs muted">(현직 방어 ${defending}곳 포함)</span>` : ''}</div><span class="ns-sep"></span>
    <div class="ns-item"><span>${registered ? '집행 비용' : '예상 비용'}</span><b class="num ${over ? 'bad' : 'gold'}">${formatWon(money)}</b><span class="xs muted num">/ 보유 ${formatWon(GameState.current.money)} (기탁금 ${formatWon(registered ? Election.filing(camp).deposits : draft.deposits)})</span></div><span class="ns-sep"></span>
    <div class="ns-item"><span>의원 차출</span>${forced.length ? `<span class="pill warn">사직 대상 ${forced.length}명</span>` : '<span class="pill ok">사직 없음</span>'}</div>
    <span class="xs muted num" style="margin-left:auto">타당 공천 발표 ${rebelCount}/${slotCount}</span></div>`;

  const alerts = (over && !evLocked(camp) ? `<div class="alert-strip bad">${evIc('i-alert')}<span>예상 공천 비용(${formatWon(draft.cost)})이 보유 자금(${formatWon(GameState.current.money)})을 넘습니다. 출마 지역이나 선거비용 단계를 줄이거나 자동 배치를 쓰세요.</span></div>` : '')
    + (forced.length ? `<div class="alert-strip warn">${evIc('i-alert')}<span>현직 국회의원 <b>${forced.map(([p]) => escapeHtml(p.name)).join(', ')}</b>이(가) 단체장 후보로 배치돼 있습니다. 등록하면 바로 의원직을 사직하고 지역구 보궐선거가 열립니다.</span></div>` : '')
    + (!registered ? errors.filter(e => !/1명 이상|1곳 이상|고르세요/.test(e) && !/비용/.test(e)).map(e => `<div class="alert-strip bad">${evIc('i-alert')}<span>${escapeHtml(e)}</span></div>`).join('') : '');
  const tabs = `<div class="subtabs" role="tablist">${[['map', '지도 | 시·도별 공천 대진'], ['grid', `16개 시·도 일람 <span class="scnt num">${govCount}/${R_ADM.length}</span>`]].map(([k, t]) => `<button role="tab" data-govtab="${k}" aria-selected="${govTab === k}">${t}</button>`).join('')}</div>`;
  const head = `<h2>${escapeHtml(camp.name)} <span class="pill gold num">D-${daysLeft}</span><span class="pill ${registered ? 'ok' : 'warn'}">${registered ? '등록 완료' : `등록 마감 D-${Math.max(0, daysLeft - deadlineDays)}`}</span>${registered && inCampaign(camp) ? '<span class="pill ok">공식 선거운동 | 행동력 +1</span>' : ''}${pollBlackout ? '<span class="pill bad">공표 금지</span>' : ''}
    <span class="h2-r">${!registered && GameState.current.phase === 'reg' && Clock.day <= camp.day - deadlineDays ? `<button class="btn sm ghost" data-nomauto="${camp.key}">${evIc('i-bolt')}자동 배치</button><button class="btn sm pri" data-register="${camp.key}">${evIc('i-check')}후보자 등록 신청</button>` : registered ? `<span class="xs ok num">등록 ${Election.filing(camp).count}곳 | 사용 ${formatWon(Election.filing(camp).cost)}</span>` : '<span class="xs bad">등록 기간 종료</span>'}</span></h2>`;
  return `<section class="card">${head}${strip}${alerts}${tabs}${govTab === 'grid' ? evGovGrid(camp) : evGovMap(camp)}</section>`;
}

function evGovMap(camp) {
  const k = R_ADM.some(r => r.k === selReg) ? selReg : R_ADM[0].k, area = region(k), registered = !!Election.filing(camp), ourGov = govMine(camp, k), isRunning = govRun(camp, k), planned = PlayerNominator.run(camp, k), tier = PlayerNominator.tier(camp, k), ss = nomSlots(camp), si = ss.findIndex(([, , x]) => x === k);
  const cmap = id => id ? partyColor(id) : '#334155';
  const mapSvg = ART.map({ sel: k, click: true,
    fill: q => govMapMode === 'inc' ? cmap(region(q).govParty) : govMapMode === 'sup' ? `color-mix(in srgb,var(--party) ${Math.round(8 + clamp(region(q).pub() / 45, 0, 1) * 82)}%,#273244)` : govRun(camp, q) ? '#d97706' : '#263142',
    label: q => govMapMode === 'inc' ? (region(q).govParty ? partyName(region(q).govParty).slice(0, 2) : '') : govMapMode === 'sup' ? region(q).pub().toFixed(0) + '%' : govRun(camp, q) ? '출마' : '' });
  const legend = govMapMode === 'run' ? '<span><i style="background:#d97706"></i>우리 출마</span><span><i style="background:#263142"></i>미출마</span>' : govMapMode === 'sup' ? '<span><i style="background:color-mix(in srgb,var(--party) 90%,#273244)"></i>우리 지지 높음</span><span><i style="background:color-mix(in srgb,var(--party) 8%,#273244)"></i>낮음</span>' : partyOrder().filter(id => govCount(id)).map(id => `<span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))} ${govCount(id)}</span>`).join('');
  const ops = area.ops ?? opsBase('P', k);

  const mine = isRunning && ourGov ? `<div class="my-slot" style="padding:12px 14px">${face(ourGov, partyColor('P'), 52)}<div class="cand-info"><div class="cand-name"><b style="font-size:15.5px">${escapeHtml(ourGov.name)}</b><span class="small muted">${ourGov.gender === 'F' ? '여' : '남'} ${ourGov.age}세${ourGov.job ? ' | ' + escapeHtml(ourGov.job) : ''}</span>${!registered && nomTag(ourGov, camp) ? `<span class="pill warn">${escapeHtml(nomTag(ourGov, camp))}</span>` : ''}</div>${statBars(ourGov)}</div>
      <div class="cand-score"><span class="score-chip num">점수 ${candPts(ourGov)}</span>${!evLocked(camp) && si >= 0 ? `<button class="btn sm ghost" data-evpick="${camp.key}:${k}:${si}">${evIc('i-swap')}후보 교체</button>` : poolList().some(x => x.id === ourGov.id) ? `<button class="btn xs ghost" data-pinfo="p${ourGov.id}">상세</button>` : ''}</div></div>`
    : isRunning ? `<div class="my-slot empty" style="padding:16px"><div class="cand-info"><b class="bad">인재 부족 (빈 자리)</b><span class="xs muted">남는 인재가 없습니다. 후보를 고르거나 출마를 취소하세요.</span></div>${!evLocked(camp) && si >= 0 ? `<button class="btn sm pri" data-evpick="${camp.key}:${k}:${si}">후보 고르기</button>` : ''}</div>`
    : `<div class="my-slot empty" style="padding:16px"><div class="cand-info"><b class="muted">${escapeHtml(area.title)} 미출마</b><span class="xs muted">${registered ? '이번 선거에 후보를 내지 않았습니다.' : "출마를 켜면 우리 당 후보를 공천해 출마합니다."}</span></div></div>`;

  return `<div class="ev-split map-wide"><div class="well map-box"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><span class="small muted">지도를 눌러 시·도 선택</span><div class="seg" role="group" aria-label="지도 보기">${[['run', '출마'], ['sup', '우리 지지'], ['inc', '현직 당']].map(([m, t]) => `<button data-govmap="${m}" aria-selected="${govMapMode === m}">${t}</button>`).join('')}</div></div><div class="map-stage">${mapSvg}</div><div class="map-legend">${legend}</div></div>
    <div style="display:flex;flex-direction:column;gap:12px"><div class="well pane-hd" style="margin-bottom:0"><div><h4>${escapeHtml(area.title)} ${area.govParty ? `<span class="pill" style="color:${partyColor(area.govParty)}">현직 ${escapeHtml(partyName(area.govParty))}</span>` : ''}${area.gact ? '<span class="pill warn">권한대행</span>' : ''}</h4><span class="xs muted num">선거인 약 ${Math.round(area.voters * 100)}만명 | 우리 지지 ${area.pub().toFixed(1)}%${govName(k) ? ` | 현직 ${escapeHtml(govName(k))} 행정지지도 ${Math.round(ops)}%` : ''}</span></div>
      ${!registered && GameState.current.phase === 'reg' && Clock.day <= camp.day - LAW.regDeadline.gov ? `<label class="toggle"><input type="checkbox" data-camp="${camp.key}" data-k="${k}" data-f="run" ${planned ? 'checked' : ''}><span class="toggle-track"></span><span>${planned ? '출마 ON' : '미출마'}</span></label>` : ''}</div>
      ${isRunning && !evLocked(camp) ? `<div class="well" style="padding:11px 14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><span class="small muted">선거비용 (상한 ${formatWon(dCost(govLimit(k)))})</span><div class="seg" role="group" aria-label="광역단체장 선거비용">${GOV_SPEND.map((s, i) => `<button data-evsp="${i}" data-camp="${camp.key}" data-k="${k}" aria-pressed="${tier === i}">${s.n} ${formatWon(dCost(govLimit(k) * s.f))}</button>`).join('')}</div></div>` : ''}
      <div><div class="xs muted" style="margin-bottom:6px;font-weight:700">우리 당 후보</div>${mine}</div>
      <div><div class="xs muted" style="margin-bottom:6px;font-weight:700">경쟁 정당 공천 현황 (누르면 프로필)</div><div class="rivals-box">${evRivals(camp, k) || '<div class="empty-box">경쟁 정당 공천 정보가 없습니다.</div>'}</div></div></div></div>`;
}

function evGovGrid(c) {
  const reg = !!Election.filing(c);
  return `<div class="gov-grid">${R_ADM.map(r => { const p = govMine(c, r.k), run = govRun(c, r.k);
    return `<div class="tile gov-card"><div style="display:flex;align-items:center;justify-content:space-between;gap:6px"><b>${escapeHtml(r.n)} <span class="xs muted num">(${r.pub().toFixed(1)}%)</span></b>
      ${!reg && Clock.day <= c.day - LAW.regDeadline.gov ? `<label class="toggle" aria-label="${escapeHtml(r.n)} 출마"><input type="checkbox" data-camp="${c.key}" data-k="${r.k}" data-f="run" ${PlayerNominator.run(c, r.k) ? 'checked' : ''}><span class="toggle-track"></span></label>` : `<span class="pill ${run ? 'ok' : ''}">${run ? '출마' : '불출마'}</span>`}</div>
      <div class="xs muted">${r.govParty ? `현직 ${escapeHtml(partyName(r.govParty))}${govName(r.k) ? ' ' + escapeHtml(govName(r.k)) : ''}` : '현직 없음'}${r.gact ? ' (권한대행)' : ''}</div>
      ${run && p ? `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:7px;background:#141d27">${face(p, partyColor('P'), 30)}<div style="min-width:0;flex:1"><div class="small" style="font-weight:800">${escapeHtml(p.name)} <span class="xs gold num">${candPts(p)}</span></div><div class="xs muted num">${GOV_SPEND[PlayerNominator.tier(c, r.k)]?.n || ''}</div></div><button class="btn xs ghost" data-govfocus="${r.k}">상세</button></div>` : `<div class="xs muted" style="padding:10px 0">${run ? '인재 부족' : '출마하지 않음'}</div>`}</div>`; }).join('')}</div>`;
}

// ===== 재·보궐선거 허브: 왼쪽 목록 + 오른쪽 상세(후보 등록을 화면 안에서). 등록은 byeReg를 그대로 씀 =====
let byeSel = 0, byePick = 0, byeSp = 1;

function evBye() {
  const byes = Calendar.byes().slice().sort((a, b) => a.day - b.day), vacancyCard = vacCard();
  if (!byes.length) return `${vacancyCard}<section class="card"><div class="empty-box">현재 예정된 재·보궐선거가 없습니다. 의원직 상실·사직 또는 광역단체장 궐위 시 여기에서 보궐선거가 열립니다.</div></section>`;
  const bye = byes.find(x => x.id === byeSel) || byes[0], govBye = byeGov(bye), area = region(bye), daysLeft = bye.day - Clock.day;
  const openCnt = byes.filter(x => ByElection.openForMe(x)).length, doneCnt = byes.filter(x => ByElection.mine(x)).length;
  const kind = OFFICES[bye.kind].law, spends = OFFICES[bye.kind].spend(bye.k);
  const candidateIds = candIds(), pool = ByElection.openForMe(bye) ? poolList().filter(p => eligible(p, kind) && !p.leader && !candidateIds.has(p.id) && !presLike(p) && (govBye ? !isGovP(p) : !isMP(p))).sort((x, y) => Logic.candScore(y) - Logic.candScore(x)) : [];
  if (!pool.some(p => p.id === byePick)) byePick = pool[0]?.id ?? 0;
  const spendOption = spends[byeSp] || spends[1], picked = pool.find(p => p.id === byePick), deposit = picked ? dCost(Logic.deposit(kind, picked.age)) : 0, total = picked ? dCost(Logic.deposit(kind, picked.age) + spendOption.c) : 0, forced = picked && ByElection.forced(bye, picked);
  const list = byes.map(x => { const tag = ByElection.mine(x) ? '<span class="pill ok">등록 완료</span>' : Clock.day > ByElection.regDay(x) ? '<span class="pill bad">마감</span>' : x.on ? '<span class="pill warn">등록 필요</span>' : '<span class="pill">공천 전</span>';
    return `<button class="reg-row ${x.id === bye.id ? 'on' : ''}" data-byesel="${x.id}"><div class="reg-row-main"><div class="reg-row-top"><b>${escapeHtml(region(x).n)} ${byeGov(x) ? '시·도지사' : '지역구'}${escapeHtml(ByElection.suffix(x))}</b><span class="pill ${byeGov(x) ? 'violet' : 'blue'}">${byeGov(x) ? '지사' : '국회'}</span></div><div class="reg-row-sub">${ByElection.joint(x) ? `${escapeHtml(ByElection.joint(x).name)}와 같은 날` : '단독 실시'} | ${fdate(x.day)}</div></div><div class="reg-row-r"><b class="xs gold num">D-${x.day - Clock.day}</b>${tag}</div></button>`; }).join('');
  const ourEntry = ByElection.mine(bye), mine = ourEntry ? `<div class="my-slot" style="padding:12px 14px">${ByElection.mineP(bye) ? face(ByElection.mineP(bye), partyColor('P'), 46) : ''}<div class="cand-info"><div class="cand-name"><b>${escapeHtml(ourEntry.name)}</b><span class="pill ok">후보 등록 완료</span></div><div class="xs muted num">집행 비용 ${formatWon(Election.filing(bye).cost)} | 득표율 15% 이상 전액, 10% 이상 절반 반환</div></div></div>` : '';

  const registerHtml = ourEntry ? mine : ByElection.openForMe(bye) ? (pool.length ? `<div class="well" style="padding:13px;display:flex;flex-direction:column;gap:10px"><div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px"><h4 style="font-size:14.5px;color:var(--ivory);margin:0">우리 당 후보 등록</h4><span class="xs muted">후보 점수 상위 ${Math.min(40, pool.length)}명 | 기탁금 ${formatWon(dCost(Logic.deposit(kind, 40)))}${govBye ? '' : '(청년 감액)'}</span></div>
      <div class="bye-pick-list" style="max-height:300px;overflow:auto" role="radiogroup" aria-label="보궐선거 후보">${pool.slice(0, 40).map(p => { const f = ByElection.forced(bye, p); return `<div class="bye-cand-opt ${p.id === byePick ? 'sel' : ''}" role="radio" aria-checked="${p.id === byePick}" tabindex="0" data-byepick="${p.id}">${face(p, partyColor('P'), 34)}<div class="cand-info"><div class="cand-name"><b>${escapeHtml(p.name)}</b><span class="xs muted">${p.gender === 'F' ? '여' : '남'} ${p.age}세</span>${f ? `<span class="pill bad">등록 시 ${escapeHtml(FORCED_TXT[f])}</span>` : ''}${homeOf(p) === bye.k ? '<span class="pill ok">지역 출신</span>' : ''}</div><div class="cand-stats num"><span>인지 ${Math.round(p.fame)}</span><span>역량 ${Math.round(p.skill)}</span><span>청렴 ${Math.round(p.integ)}</span>${p.rec?.length ? `<span class="bad">전과 ${p.rec.length}</span>` : ''}</div></div><span class="score-chip num">${candPts(p)}</span></div>`; }).join('')}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:8px;border-top:1px solid #2b3649"><div class="seg" role="group" aria-label="선거운동비">${spends.map((s, i) => `<button data-byesp="${i}" aria-pressed="${byeSp === i}">${s.n} ${formatWon(dCost(s.c))}</button>`).join('')}</div>
      <div style="display:flex;align-items:center;gap:10px"><span class="small num">총 <b class="${total > GameState.current.money ? 'bad' : 'gold'}">${formatWon(total)}</b> <span class="xs muted">(기탁금 ${formatWon(deposit)})</span></span><button class="btn pri" data-byereg="${bye.id}" ${total > GameState.current.money ? 'disabled' : ''}>${forced ? '사직 확인 후 등록' : '후보 등록 확정'}</button></div></div></div>` : '<div class="empty-box">출마시킬 수 있는 인재가 없습니다.</div>')
    : GameState.current.phase !== 'reg' ? '<div class="empty-box">후보를 내려면 먼저 정당 등록을 마쳐야 합니다.</div>' : Clock.day > ByElection.regDay(bye) ? '<div class="empty-box">후보 등록이 마감됐습니다. 이번에는 후보를 내지 않았습니다.</div>' : `<div class="empty-box">공천은 ${fdate(bye.day - ByElection.nomDays(bye))}부터 시작합니다.</div>`;

  const faceColorOf = id => party(id).faceColor;
  const theirs = ByElection.rivals(bye), rivals = bye.on ? Object.keys(theirs).map(id => { const x = theirs[id], f = x.person && Clock.day >= x.at && figureById(x.person);
    return f ? `<button class="rv-chip" style="--pc:${faceColorOf(id)}" data-pinfo="f${f.id}">${face(f, faceColorOf(id), 28)}<div class="rv-txt"><b>${escapeHtml(f.name)} <span class="xs" style="color:${faceColorOf(id)}">${escapeHtml(party(id).label)}</span>${f.pos === 'cand' ? '' : '<span class="pill">현역</span>'}</b><span>${f.job ? escapeHtml(f.job) + ' | ' : ''}점수 ${candPts(f)}</span></div></button>`
      : `<div class="rv-chip blank" style="--pc:${faceColorOf(id)}"><span class="rv-blank-av" aria-hidden="true">?</span><div class="rv-txt"><b>${escapeHtml(party(id).label)} 후보 미정</b><span>마감 전 발표 예정</span></div></div>`; }).join('') : '<div class="empty-box">공천이 시작되면 타당 후보가 발표됩니다.</div>';
  const stage = ByElection.stage(bye), steps = ['공고', '공천·등록', '선거운동', '투표'];
  const stepper = `<div class="well" style="padding:10px 12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;flex-wrap:wrap;gap:6px"><span class="xs muted" style="font-weight:800">보궐선거 진행 단계</span><span class="xs muted num">선거일 ${fdate(bye.day)}${govBye ? ' | 권한대행 체제' : !ByElection.joint(bye) ? ` | 단독 실시 시 투표율 ${Math.round(KINDS.bye.turnout * 100)}%` : ''}</span></div><div class="stepper" role="list" aria-label="보궐선거 진행 단계">${steps.map((t, i) => `<div class="step ${i < stage ? 'done' : i === stage ? 'now' : ''}" role="listitem"${i === stage ? ' aria-current="step"' : ''} style="padding:6px 9px"><b style="font-size:12px">${i + 1}. ${t}</b></div>`).join('')}</div></div>`;

  return `<div class="ev-split"><section class="card left-pane"><h2>보궐선거 목록<span class="h2-r">${openCnt ? `<span class="pill warn num">등록 ${openCnt}</span>` : ''}<span class="pill ok num">완료 ${doneCnt}</span></span></h2><div class="reg-list">${list}</div></section>
    <section class="card" style="display:flex;flex-direction:column;gap:13px"><h2>${escapeHtml(ByElection.label(bye))}${escapeHtml(ByElection.suffix(bye))}<span class="h2-r"><span class="pill gold num">D-${daysLeft}</span>${ByElection.joint(bye) ? `<span class="pill warn">${escapeHtml(ByElection.joint(bye).name)}와 같은 날</span>` : '<span class="pill">단독 실시</span>'}</span></h2>
      <div class="well nom-strip" style="margin-bottom:0"><div class="ns-item"><span class="pill bad">궐위</span><b>${escapeHtml(bye.why)}</b></div><span class="ns-sep"></span><div class="ns-item"><span>우리 지지</span><b class="num" style="color:var(--party-lt)">${area.pub().toFixed(1)}%</b></div><span class="ns-sep"></span><div class="ns-item"><span>등록 마감</span><b class="num">${fdate(ByElection.regDay(bye))}</b></div></div>
      ${registerHtml}<div><div class="xs muted" style="font-weight:800;margin-bottom:6px">타당 공천 대진</div><div class="rivals-box">${rivals}</div></div>${stepper}</section></div>${vacancyCard ? `<div>${vacancyCard}</div>` : ''}`;
}

// ===== 총선 화면: 지역구 공천·대진 | 비례대표 명부 | 전체 판세 =====
let natTab = 'dist', natMode = 'list', evPrP = '';
const EV_TIER = o => o >= 0.62 ? ['우세', '#4ADE80', 'ok'] : o >= 0.42 ? ['경합', '#FBBF24', 'warn'] : ['열세', '#F87171', 'bad'];
const evLean = d => d.lean >= 0.08 ? '진보 우세' : d.lean <= -0.08 ? '보수 우세' : '중도·접전';
const evOdds = (c, k, p, dt) => p && c.type === 'nat' ? distOdds(c, k, p, dt) : null;

// 타당 후보 칩(발표 전이면 '후보 미정'): 우리 당은 제외
function evRivals(c, key) {
  const s = Election.slot(c, key) || {};
  return [...TR_IDS, 'O'].filter(id => s[id]).map(id => {
    const x = s[id], f = rvOut(x) && figureById(x.person), col = party(id).faceColor;
    return f ? `<button class="rv-chip" style="--pc:${col}" data-pinfo="f${f.id}">${face(f, col, 28)}<div class="rv-txt"><b>${escapeHtml(f.name)} <span class="xs" style="color:${col}">${escapeHtml(party(id).label)}</span>${f.pos === 'cand' ? '' : '<span class="pill">현역</span>'}</b><span>${f.job ? escapeHtml(f.job) + ' | ' : ''}점수 ${candPts(f)}</span></div></button>`
      : `<div class="rv-chip blank" style="--pc:${col}"><span class="rv-blank-av" aria-hidden="true">?</span><div class="rv-txt"><b>${escapeHtml(party(id).label)} 후보 미정</b><span>마감 전 발표 예정</span></div></div>`;
  }).join('');
}

// 우리 후보 칸(총선 지역구·지선·대선 공통). p: 인재, act: 출마 자리 여부, pick: 교체 버튼용 data 값
function evMine(c, p, o) {
  if (!o.act) return `<div class="my-slot empty"><div class="cand-info"><b class="muted">우리 당 미출마 선거구</b><span class="xs muted">${Election.filing(c) ? '이번 선거에 후보를 내지 않은 곳입니다.' : '출마 수를 늘리면 우리 성향이 맞는 선거구부터 후보가 배치됩니다.'}</span></div></div>`;
  if (!p) return `<div class="my-slot empty"><div class="cand-info"><b class="bad">인재 부족 (빈 자리)</b><span class="xs muted">남는 인재가 없습니다. 후보를 고르거나 출마 수를 줄이세요.</span></div>${!evLocked(c) && o.pick != null ? `<button class="btn sm pri" data-evpick="${c.key}:${o.k}:${o.pick}">후보 고르기</button>` : ''}</div>`;
  const tag = !evLocked(c) && nomTag(p, c), d0 = Logic.deposit('nat', 45), d1 = Logic.deposit('nat', p.age), yo = d1 < d0 ? Math.round((1 - d1 / d0) * 100) : 0;
  const inPool = poolList().some(x => x.id === p.id);
  return `<div class="my-slot">${face(p, partyColor('P'), 40)}<div class="cand-info"><div class="cand-name"><b>${escapeHtml(p.name)}</b><span class="xs muted">${p.gender === 'F' ? '여' : '남'} ${p.age}세</span>${tag ? `<span class="pill warn">${escapeHtml(tag)}</span>` : ''}${yo && o.kind === 'nat' ? `<span class="pill ok">청년 기탁금 ${yo}%↓</span>` : ''}</div>
    <div class="cand-stats num"><span>인지 ${Math.round(p.fame)}</span><span>역량 ${Math.round(p.skill)}</span><span>청렴 ${Math.round(p.integ)}</span>${p.rec?.length ? `<span class="bad">전과 ${p.rec.length}</span>` : ''}</div></div>
    <div class="cand-score"><span class="score-chip num" title="후보 점수">${candPts(p)}</span>${!evLocked(c) && o.pick != null ? `<button class="btn xs ghost" data-evpick="${c.key}:${o.k}:${o.pick}">${evIc('i-swap')}교체</button>` : inPool ? `<button class="btn xs ghost" data-pinfo="p${p.id}">상세</button>` : ''}</div></div>`;
}

function evNat(camp) {
  const registered = !!Election.filing(camp), pollBlackout = evDown(camp), deadlineDays = LAW.regDeadline.nat, daysLeft = camp.day - Clock.day, inCamp = registered && inCampaign(camp);
  const { out: draft, err: errors } = registered ? { out: null, err: [] } : buildReg(camp);
  const districtCount = registered ? Election.dists(camp).length : draft.dist.length, prCount = registered ? Election.prs(camp).length : draft.pr.length;
  const money = registered ? Election.filing(camp).cost : draft.cost, over = !registered && draft.cost > GameState.current.money;
  const women = registered ? (() => { const a = Election.dists(camp).map(x => x.gender); return a.length ? a.filter(g => g === 'F').length / a.length : 0; })() : draft.womenRatio;
  let rebelCount = 0, slotCount = 0; for (const s of Election.slots(camp).map(e => e[1])) for (const x of Object.values(s)) { slotCount++; if (rvOut(x)) rebelCount++; }
  const prRecommend = prRec(camp);
  let expD = 0; if (!pollBlackout) for (const r of R_ADM) for (const s of PlayerNominator.regional(camp, r.k)) if (alive(s.person)) expD += distOdds(camp, r.k, s.person, s.district);
  const expP = Math.min(prCount, prRecommend.exp), factionTally = !registered && unityOn() ? nomFacs(draft) : null, forced = registered ? [] : regForced(camp, draft);

  const strip = `<div class="well nom-strip"><div class="ns-item"><span>출마</span><b class="num">지역구 ${districtCount} | 비례 ${prCount}</b><span class="pill ${women >= 0.3 ? 'ok' : ''}">여성 ${Math.round(women * 100)}%</span></div><span class="ns-sep"></span>
    <div class="ns-item"><span>${registered ? '집행 비용' : '예상 비용'}</span><b class="num ${over ? 'bad' : 'gold'}">${formatWon(money)}</b><span class="xs muted num">/ 보유 ${formatWon(GameState.current.money)} (기탁금 ${formatWon(registered ? Election.filing(camp).deposits : draft.deposits)})</span></div>
    ${pollBlackout ? '' : `<span class="ns-sep"></span><div class="ns-item"><span>예상 의석</span><b class="num gold">${Math.round(expD + expP)}석</b><span class="xs muted num">(지역구 ${Math.round(expD)} + 비례 ${expP})</span></div>`}
    ${factionTally ? `<span class="ns-sep"></span><div class="ns-item"><span>계파 | 현역</span><b class="num">비주류 ${formatPercent(factionTally.share, 0)}</b>${factionTally.cut.length ? `<span class="pill warn">현역 배제 ${factionTally.cut.length}명</span>` : '<span class="pill ok">안정</span>'}</div>` : ''}
    <span class="xs muted num" style="margin-left:auto">타당 공천 발표 ${rebelCount}/${slotCount}</span></div>`;

  const alerts = (over && !evLocked(camp) ? `<div class="alert-strip bad">${evIc('i-alert')}<span>예상 공천 비용(${formatWon(draft.cost)})이 보유 자금(${formatWon(GameState.current.money)})을 넘습니다. 출마 수나 선거비용 단계를 낮추거나 자동 배치를 쓰세요.</span></div>` : '')
    + (forced.length ? `<div class="alert-strip warn">${evIc('i-alert')}<span>현직 <b>${forced.map(([p]) => escapeHtml(p.name)).join(', ')}</b>이(가) 후보에 들어 있습니다. 등록하면 바로 사직합니다(광역단체장은 권한대행 체제).</span></div>` : '')
    + (registered ? '' : errors.filter(e => !/1명 이상|1곳 이상|고르세요/.test(e) && !/비용/.test(e)).map(e => `<div class="alert-strip bad">${evIc('i-alert')}<span>${escapeHtml(e)}</span></div>`).join(''));
  const tabs = `<div class="subtabs" role="tablist">${[['dist', `지역구 공천 | 대진 <span class="scnt num">${districtCount}곳</span>`], ['pr', `비례대표 명부 <span class="scnt num">${prCount}/${LAW.prSeats}</span>`], ['ov', '전체 판세 | 선거운동']].map(([k, t]) => `<button role="tab" data-nattab="${k}" aria-selected="${natTab === k}">${t}</button>`).join('')}</div>`;
  const body = natTab === 'pr' ? evNatPr(camp, draft, prRecommend, pollBlackout) : natTab === 'ov' ? evNatOv(camp, expD, expP, pollBlackout) : evNatDist(camp, pollBlackout);
  const head = `<h2>${escapeHtml(camp.name)} <span class="pill gold num">D-${daysLeft}</span><span class="pill ${registered ? 'ok' : 'warn'}">${registered ? '등록 완료' : `등록 마감 D-${Math.max(0, daysLeft - deadlineDays)}`}</span>${inCamp ? '<span class="pill ok">공식 선거운동 | 행동력 +1</span>' : ''}${pollBlackout ? '<span class="pill bad">공표 금지</span>' : ''}
    <span class="h2-r">${!registered && GameState.current.phase === 'reg' && Clock.day <= camp.day - deadlineDays ? `<button class="btn sm ghost" data-nomauto="${camp.key}">${evIc('i-bolt')}자동 배치</button><button class="btn sm pri" data-register="${camp.key}">${evIc('i-check')}후보자 등록 신청</button>` : registered ? `<span class="xs ok num">등록 ${registered ? Election.filing(camp).count : 0}명 | 사용 ${formatWon(Election.filing(camp).cost)}</span>` : '<span class="xs bad">등록 기간 종료</span>'}</span></h2>`;
  return `<section class="card">${head}${strip}${alerts}${tabs}${body}</section>`;
}

function evNatDist(camp, pollBlackout) {
  const k = R_ADM.some(r => r.k === selReg) ? selReg : R_ADM[0].k, area = region(k), tier = PlayerNominator.tier(camp, k), plannedCount = PlayerNominator.n(camp, k), spendOption = NAT_SPEND[tier], registered = !!Election.filing(camp);
  const slots = nomSlots(camp), slotOf = dt => PlayerNominator.at(camp, dt.id), cand = dt => registered ? distCands(camp, k).find(x => x.district === dt) : null;
  let left;

  if (natMode === 'map') {
    left = `<div class="well map-box"><div class="map-stage">${ART.map({ sel: k, click: true, fill: q => { const x = { n: PlayerNominator.n(camp, q) }; return registered ? (distCands(camp, q).length ? 'color-mix(in srgb,var(--party) 55%,#273244)' : '#273244') : x.n ? 'color-mix(in srgb,var(--party) 55%,#273244)' : '#273244'; }, label: q => { const n = registered ? distCands(camp, q).length : PlayerNominator.n(camp, q); return n ? `${n}곳` : ''; } })}</div>
      <div class="map-legend"><span><i style="background:color-mix(in srgb,var(--party) 55%,#273244)"></i>우리 당 출마</span><span><i style="background:#273244"></i>미출마</span></div></div>`;
  } else {
    left = `<div class="reg-list">${R_ADM.map(q => { const n = registered ? distCands(camp, q.k).length : PlayerNominator.n(camp, q.k), win = pollBlackout || registered ? 0 : PlayerNominator.regional(camp, q.k).filter(s => alive(s.person) && distOdds(camp, q.k, s.person, s.district) >= 0.5).length;
      return `<button class="reg-row ${q.k === k ? 'on' : ''}" data-reg="${q.k}"><div class="reg-row-main"><div class="reg-row-top"><b>${q.n}</b><span class="xs muted num">${q.seats}석</span></div><div class="reg-row-sub"><span>지지 <b class="num" style="color:var(--party-lt)">${q.pub().toFixed(1)}%</b></span><span>| ${NAT_SPEND[PlayerNominator.tier(camp, q.k)].n}</span></div></div>
        <div class="reg-row-r"><span class="pill ${n ? 'gold' : ''} num">${n}/${q.seats} 출마</span>${n && !pollBlackout && !registered ? `<span class="xs ${win ? 'ok' : 'muted'} num">유력 ${win}</span>` : ''}</div></button>`; }).join('')}</div>`;
  }

  const order = area.distOrder, PER_PAGE = 6, pageKey = `ev${camp.key}${k}`, pages = Math.ceil(order.length / PER_PAGE), page = Math.min(rvPg[pageKey] || 0, pages - 1);

  const races = order.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map(dt => {
    const s = slotOf(dt), x = cand(dt), act = registered ? !!x : !!s, p = registered ? live(x) : s?.person, o = p && !pollBlackout && act ? evOdds(camp, k, p, dt) : null, t = o != null ? EV_TIER(o) : null;
    const pick = s ? slots.findIndex(([q]) => q === s) : null;
    return `<div class="tile race-card"><div class="race-top"><h5>${escapeHtml(area.n)} ${escapeHtml(dt.name || '')}</h5><span class="pill">${evLean(dt)}</span>${t ? `<span class="race-odds ${t[2]}"><span>당선 가능성 ${t[0]} ${Math.round(o * 100)}%</span><span class="odds-bar"><i style="width:${Math.round(o * 100)}%;background:${t[1]}"></i></span></span>` : act ? `<span class="race-odds muted">${pollBlackout ? '공표 금지 중 | 비공개' : ''}</span>` : '<span class="race-odds muted">미출마</span>'}</div>
      <div class="match-grid">${evMine(camp, p, { act, k, pick, kind: 'nat', add: !s && !registered })}<div class="rivals-box">${evRivals(camp, dt.id)}</div></div></div>`;
  }).join('');

  const shownCount = registered ? distCands(camp, k).length : plannedCount;
  const ctrl = evLocked(camp) ? '' : `<div class="pane-ctrl"><div style="display:flex;align-items:center;gap:6px"><span class="xs muted">출마 수</span><div class="num-step"><button data-evn="-1" data-camp="${camp.key}" data-k="${k}" aria-label="출마 수 줄이기" ${plannedCount <= 0 ? 'disabled' : ''}>−</button><span class="num">${plannedCount}/${area.seats}</span><button data-evn="1" data-camp="${camp.key}" data-k="${k}" aria-label="출마 수 늘리기" ${plannedCount >= area.seats ? 'disabled' : ''}>+</button></div></div>
    <div class="seg" role="group" aria-label="선거비용">${NAT_SPEND.map((s, i) => `<button data-evsp="${i}" data-camp="${camp.key}" data-k="${k}" aria-pressed="${tier === i}">${s.n} ${formatWon(dCost(s.c))}</button>`).join('')}</div></div>`;
  return `<div class="ev-split"><div class="left-pane"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="small muted">16개 시·도 선택</span><div class="seg" role="group" aria-label="보기 방식">${[['list', '목록'], ['map', '한국 지도']].map(([m, t]) => `<button data-natleft="${m}" aria-selected="${natMode === m}">${t}</button>`).join('')}</div></div>${left}</div>
    <div><div class="well pane-hd"><div><h4>${escapeHtml(area.n)} 지역구 <span class="pill gold num">우리 지지 ${area.pub().toFixed(1)}%</span></h4><span class="xs muted num">전체 ${area.seats}석 | 출마 ${shownCount}곳 | 1곳당 비용 ${formatWon(dCost(spendOption.c))} (득표력 +${Math.round(spendOption.b * 100)}%)</span></div>${ctrl}</div>
      <div class="race-list">${races}</div>${pages > 1 ? `<div data-rvpgk="${pageKey}">${pager(page, pages, 'rvpg', '선거구 쪽 이동')}</div>` : ''}</div></div>`;
}

function evNatPr(camp, draft, prRecommend, pollBlackout) {
  rvPr(camp); // 옛 저장의 진행 중 공천에도 타당 비례 명부가 보이게
  const registered = !!Election.filing(camp), list = registered ? Election.prs(camp) : draft.pr, prCount = registered ? list.length : PlayerNominator.prN(camp), mine = registered ? null : new Set(PlayerNominator.picks(camp));

  const rows = Array.from({ length: Math.max(prCount, list.length) }, (_, i) => { const x = list[i], p = registered ? live(x) : x?.person, odd = i % 2 === 0;
    const zone = pollBlackout ? '' : i < prRecommend.exp ? '<span class="pill ok">당선권</span>' : i < prRecommend.exp + 2 ? '<span class="pill warn">경합권</span>' : '<span class="pill">후순위</span>';
    return p ? `<div class="tile pr-slot"><span class="pr-num ${odd ? 'odd' : ''}">${i + 1}<small>${odd ? '여' : ''}</small></span>${face(p, partyColor('P'), 34)}<div class="cand-info"><div class="cand-name"><b>${escapeHtml(p.name)}</b><span class="xs muted">${p.gender === 'F' ? '여' : '남'} ${p.age}세</span>${zone}${registered ? '' : `<span class="pill ${mine.has(p) ? 'gold' : ''}">${mine.has(p) ? '직접 지정' : '자동 채움'}</span>`}</div><div class="cand-stats num"><span>인지 ${Math.round(p.fame)}</span><span>역량 ${Math.round(p.skill)}</span><span>청렴 ${Math.round(p.integ)}</span></div></div><span class="score-chip num">${candPts(p)}</span></div>`
      : `<div class="tile pr-slot"><span class="pr-num ${odd ? 'odd' : ''}">${i + 1}<small>${odd ? '여' : ''}</small></span><div class="cand-info"><b class="bad">인재 부족 (빈 자리)</b><span class="xs muted">${odd ? '홀수 순번은 여성만 들어갑니다.' : '남는 인재가 없습니다.'}</span></div></div>`; }).join('');

  const controls = evLocked(camp) ? '' : `<div class="pane-ctrl"><div class="num-step"><button data-evprn="-1" data-camp="${camp.key}" aria-label="비례 후보 수 줄이기" ${prCount <= 0 ? 'disabled' : ''}>−</button><span class="num">${prCount}명</span><button data-evprn="1" data-camp="${camp.key}" aria-label="비례 후보 수 늘리기" ${prCount >= LAW.prSeats ? 'disabled' : ''}>+</button></div>${pollBlackout ? '' : `<button class="btn sm ghost" data-evprn="rec" data-camp="${camp.key}">추천 ${prRecommend.n}명 적용</button>`}<button class="btn sm" data-evprpick="${camp.key}">명부 상위 인재 지정</button></div>`;
  const partyIds = ['P', ...TR_IDS, 'O'], shares = pubShares();
  const alloc = pollBlackout ? null : Logic.allocatePR(partyIds.map(id => ({ id, votes: prWeight(camp, id, shares), district: id === 'P' || id === 'O' ? 0 : sum(Object.values(party(id).seatRec.d)) })));
  const simulation = pollBlackout ? `<div class="alert-strip warn">${evIc('i-alert')}<span>공표 금지 기간이라 여론조사 기반 비례 의석 예상을 보여 드리지 않습니다.</span></div>`
    : `<div class="well" style="padding:13px"><h4 style="font-size:14px;color:var(--ivory);margin-bottom:8px">준연동형 비례 ${LAW.prSeats}석 예상 (최신 여론 기준)</h4><div class="tblwrap"><table class="etbl"><thead><tr><th>정당</th><th class="r">비례 득표 가중</th><th class="r">예상 비례</th></tr></thead><tbody>${partyIds.slice().sort((a, b) => (alloc[b] || 0) - (alloc[a] || 0)).map(id => `<tr ${id === 'P' ? 'style="background:color-mix(in srgb,var(--party) 12%,transparent)"' : ''}><td><span class="pdot" style="background:${partyColor(id)}"></span><b>${escapeHtml(partyName(id))}</b></td><td class="r num">${(prWeight(camp, id, shares)).toFixed(1)}</td><td class="r num"><b>${alloc[id] || 0}석</b></td></tr>`).join('')}</tbody></table></div><p class="xs muted" style="margin-top:8px">봉쇄조항 3% 미만 정당은 배분에서 빠집니다. 지역구 당선이 많은 정당은 비례를 덜 받는 준연동형(상한 ${LAW.prSeats}석)입니다.</p></div>`;
  const rivalIds = Object.keys(Election.lists(camp)).filter(id => id !== 'P'), rivalPick = rivalIds.includes(evPrP) ? evPrP : rivalIds[0];
  const rival = rivalPick ? `<div class="well" style="padding:13px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><h4 style="font-size:14px;color:var(--ivory)">타당 비례대표 명부</h4><div class="seg" role="group" aria-label="정당 선택">${rivalIds.map(id => `<button data-evprp="${id}" aria-selected="${id === rivalPick}">${escapeHtml(partyName(id))}</button>`).join('')}</div></div><div class="reg-list" style="max-height:440px;overflow:auto">${Election.lists(camp)[rivalPick].map((x, i) => { const f = rvOut(x) && figureById(x.person); return f ? `<button class="rv-chip" style="--pc:${party(rivalPick).faceColor}" data-pinfo="f${f.id}"><span class="pr-num ${i % 2 === 0 ? 'odd' : ''}">${i + 1}</span>${face(f, party(rivalPick).faceColor, 28)}<div class="rv-txt"><b>${escapeHtml(f.name)}</b><span>${f.job ? escapeHtml(f.job) : ''}</span></div></button>` : `<div class="rv-chip blank"><span class="rv-blank-av">?</span><div class="rv-txt"><b>${i + 1}번 미정</b><span>발표 전</span></div></div>`; }).join('')}</div></div>` : '';
  return `<div class="pr-layout"><div><div class="well pane-hd"><div><h4>우리 당 비례대표 명부</h4><span class="xs muted">${pollBlackout ? '' : `지금 여론이면 비례 ${prRecommend.exp}석 예상 | `}${pollBlackout ? '' : `추천 ${prRecommend.n}명 | `}홀수 순번 여성, 기탁금 1인 500만원</span></div>${controls}</div><div class="race-list">${rows || '<div class="empty-box">비례대표 후보 수를 정하면 명부가 만들어집니다.</div>'}</div></div><div style="display:flex;flex-direction:column;gap:12px">${simulation}${rival}</div></div>`;
}

function evNatOv(camp, expD, expP, pollBlackout) {
  const partyIds = seatOrder().slice().sort((a, b) => seatTotal(b) - seatTotal(a)), vacancies = Math.max(0, assembly.vacancies());
  const table = `<div class="well" style="padding:13px"><h4 style="font-size:14px;color:var(--ivory);margin-bottom:8px">현재 국회 의석 (선거 전)</h4><div class="tblwrap"><table class="etbl"><thead><tr><th>정당</th><th class="r">의석</th><th class="r">지위</th></tr></thead><tbody>${partyIds.map(id => { const n = seatTotal(id); return `<tr ${id === 'P' ? 'style="background:color-mix(in srgb,var(--party) 12%,transparent)"' : ''}><td><span class="pdot" style="background:${partyColor(id)}"></span><b>${escapeHtml(partyName(id))}</b></td><td class="r num"><b>${n}석</b></td><td class="r">${n >= 151 ? '<span class="pill ok">과반</span>' : n >= LAW.caucus ? '<span class="pill blue">교섭단체</span>' : '<span class="xs muted">비교섭</span>'}</td></tr>`; }).join('')}</tbody></table></div>${vacancies ? `<p class="xs muted" style="margin-top:6px">공석 ${vacancies}석</p>` : ''}</div>`;
  const rebels = (camp.rebels || []).map(rb => `<div class="tile" style="padding:10px 12px"><div style="display:flex;align-items:center;gap:6px"><span class="pill bad">탈당 출마</span><b class="small">${escapeHtml(rb.name)} (${escapeHtml(partyName(rb.party || 'P'))} → 무소속)</b></div><div class="xs muted" style="margin-top:3px">${escapeHtml(region(rb.k).n)}에서 무소속 출마</div></div>`).join('');

  const side = `<div class="well" style="padding:13px;display:flex;flex-direction:column;gap:9px"><h4 style="font-size:14px;color:var(--ivory);margin:0">선거운동 | 우리 예상</h4>
    <div class="tile" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center"><div><b class="small">전국 캠페인 보정</b><div class="xs muted">방송 광고, 거리 유세 누적</div></div><b class="ok num" style="font-size:16px">+${Math.round(Election.natFx(camp, 'P') * 100)}%</b></div>
    ${pollBlackout ? '<div class="alert-strip warn">공표 금지 기간이라 예상 의석은 비공개입니다.</div>' : `<div class="tile" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center"><div><b class="small">우리 당 예상 의석</b><div class="xs muted">현재 공천안 + 최신 여론조사</div></div><b class="gold num" style="font-size:16px">${Math.round(expD + expP)}석</b></div>`}
    <h4 style="font-size:14px;color:var(--ivory);margin:0">TV 토론</h4>${evDebHtml(camp)}
    ${rebels ? `<h4 style="font-size:14px;color:var(--ivory)">공천 동향 | 무소속 이탈</h4>${rebels}` : ''}
    <div class="tile" style="padding:10px 12px"><b class="small">기탁금 반환 | 선거비용 보전</b><div class="xs muted" style="margin-top:3px">지역구 득표율 15% 이상 전액, 10% 이상 절반 반환. 비례대표는 1석 이상 당선 시 전액 반환.</div></div></div>`;

  return `<div class="hemi-grid" style="margin-bottom:16px"><div class="well hemi-wrap">${hemicycle()}</div>${table}</div>${side}`;
}

// 비례 명부 상위 인재 지정(지역구 후보로 정한 사람은 빠짐). 체크 순서대로 명부 앞쪽에 배치
function prPickModal(c) {
  const draw = m => {
    const ss = nomSlots(c), xs = poolList().filter(p => eligible(p, 'nat') && !ss.some(([o, f]) => o[f] === p));
    m.querySelector('[data-prm]').innerHTML = xs.length ? `<div class="reg-list">${xs.map(p => `<label class="reg-row" style="cursor:pointer"><input type="checkbox" data-prpk="${p.id}" ${PlayerNominator.picks(c).includes(p) ? 'checked' : ''}>${face(p, partyColor('P'), 32)}<div class="reg-row-main"><div class="reg-row-top"><b>${escapeHtml(p.name)}</b><span class="xs muted">${p.gender === 'F' ? '여' : '남'} ${p.age}세</span>${nomTag(p, c) ? `<span class="pill warn">${escapeHtml(nomTag(p, c))}</span>` : ''}</div><div class="reg-row-sub num">인지 ${Math.round(p.fame)} | 역량 ${Math.round(p.skill)} | 청렴 ${Math.round(p.integ)} | 점수 ${candPts(p)}</div></div></label>`).join('')}</div>` : '<div class="empty-box">지정할 수 있는 인재가 없습니다.</div>';
    m.querySelectorAll('[data-prpk]').forEach(b => b.onchange = () => { draftChange({ dataset: { camp: c.key, f: 'prPick' }, value: b.dataset.prpk, checked: b.checked }); draw(m); });
  };
  openModal({ title: '비례대표 명부 상위 인재 지정', wide: true, html: '<p class="small muted">체크한 순서대로 명부 앞쪽에 들어갑니다. 홀수 순번은 여성이 먼저 배치되고, 고르지 않은 순번은 남는 인재로 채웁니다(공직선거법 제47조 제3항).</p><div data-prm style="max-height:56vh;overflow:auto"></div>', buttons: [{ t: '닫기', pri: true, fn: () => renderAll() }], onOpen: draw });
}

// 선거 탭·결과 버튼 연결(탭 화면 전체). bindEv는 그중 후보 초안 편집 부분
function bindElecPanel(panel) {
  bindEv(panel);
  panel.querySelectorAll('[data-evview]').forEach(b => b.onclick = () => { evSel = b.dataset.evview; Sound.sfx('click'); renderAll(); });
  panel.querySelectorAll('[data-res]').forEach(b => b.onclick = () => resultModal(GameState.current.results.find(r => r.id === +b.dataset.res)));
  panel.querySelectorAll('[data-distc]').forEach(b => b.onclick = () => distModal(Calendar.camp(b.dataset.distc), b.dataset.distk));
  panel.querySelectorAll('[data-prc]').forEach(b => b.onclick = () => prModal(Calendar.camp(b.dataset.prc)));
  panel.querySelectorAll('[data-rvreg]').forEach(b => b.onclick = () => { rvReg = b.dataset.rvreg; renderAll(); });
  panel.querySelectorAll('[data-rvpg]').forEach(b => b.onclick = () => { rvPg[b.closest('[data-rvpgk]').dataset.rvpgk] = +b.dataset.rvpg; renderAll(); });
  panel.querySelectorAll('[data-register]').forEach(b => b.onclick = () => registerCands(b.dataset.register));
  panel.querySelectorAll('[data-bye]').forEach(b => b.onclick = () => byeModal(+b.dataset.bye));
  panel.querySelectorAll('[data-nomauto]').forEach(b => b.onclick = () => nomAutoAsk(b.dataset.nomauto));
  panel.querySelectorAll('[data-nomopt]').forEach(b => b.onchange = () => { nomPref[b.dataset.nomopt] = b.checked; Sound.sfx('click'); renderPanel(); });
  panel.querySelectorAll('[data-camp]').forEach(el => el.addEventListener('change', () => { draftChange(el); }));
  panel.querySelectorAll('input[type=number][data-camp], input[type=range][data-camp]').forEach(el => el.addEventListener('input', () => draftChange(el, true)));
}

function bindEv(modal) {
  const camp = b => Calendar.camp(b.dataset.camp);
  modal.querySelectorAll('[data-byesel]').forEach(b => b.onclick = () => { byeSel = +b.dataset.byesel; Sound.sfx('click'); renderAll(); });
  modal.querySelectorAll('[data-byepick]').forEach(b => { b.onclick = () => { byePick = +b.dataset.byepick; renderAll(); }; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); b.click(); } }; });
  modal.querySelectorAll('[data-byesp]').forEach(b => b.onclick = () => { byeSp = +b.dataset.byesp; renderAll(); });
  modal.querySelectorAll('[data-byereg]').forEach(b => b.onclick = () => { const x = Calendar.bye(+b.dataset.byereg); if (x) byeReg(x, byePick, byeSp); });
  modal.querySelectorAll('[data-presmap]').forEach(b => b.onclick = () => { presMap = b.dataset.presmap; renderAll(); });
  modal.querySelectorAll('[data-govtab]').forEach(b => b.onclick = () => { govTab = b.dataset.govtab; renderAll(); });
  modal.querySelectorAll('[data-govmap]').forEach(b => b.onclick = () => { govMapMode = b.dataset.govmap; renderAll(); });
  modal.querySelectorAll('[data-govfocus]').forEach(b => b.onclick = () => { selReg = b.dataset.govfocus; govTab = 'map'; renderAll(); });
  modal.querySelectorAll('[data-nattab]').forEach(b => b.onclick = () => { natTab = b.dataset.nattab; Sound.sfx('click'); renderAll(); });
  modal.querySelectorAll('[data-natleft]').forEach(b => b.onclick = () => { natMode = b.dataset.natleft; renderAll(); });
  modal.querySelectorAll('[data-evprp]').forEach(b => b.onclick = () => { evPrP = b.dataset.evprp; renderAll(); });
  modal.querySelectorAll('[data-evn]').forEach(b => b.onclick = () => { const c = camp(b), k = b.dataset.k; Sound.sfx('click');
    draftChange({ dataset: { camp: c.key, f: 'n', k }, value: String(clamp(PlayerNominator.n(c, k) + (+b.dataset.evn), 0, region(k).seats)) }); });
  modal.querySelectorAll('[data-evsp]').forEach(b => b.onclick = () => { Sound.sfx('click'); draftChange({ dataset: { camp: b.dataset.camp, f: 'spend', k: b.dataset.k }, value: b.dataset.evsp }); });
  modal.querySelectorAll('[data-evprn]').forEach(b => b.onclick = () => { const c = camp(b), v = b.dataset.evprn; Sound.sfx('click');
    draftChange({ dataset: { camp: c.key, f: 'prN' }, value: String(v === 'rec' ? prRec(c).n : clamp(PlayerNominator.prN(c) + (+v), 0, LAW.prSeats)) }); });
  modal.querySelectorAll('[data-evprpick]').forEach(b => b.onclick = () => prPickModal(Calendar.camp(b.dataset.evprpick)));
  modal.querySelectorAll('[data-evpick]').forEach(b => { const [key, k, si] = b.dataset.evpick.split(':'); b.onclick = () => nomPick(Calendar.camp(key), k, +si, true); });
}

let rvReg = 'seoul';
const rvPg = {}; // 쪽 번호: 선거·지역·당별로 기억(저장 안 함)

// 후보 선택지: 후보 점수 높은 순. 다른 자리에 있는 사람을 고르면 두 자리가 맞바뀜
const candPts = p => { const v = Logic.candScore(p); return `${v >= 0 ? '+' : ''}${v.toFixed(2)}`; };

// 총선 지역구·지방선거 시·도지사 후보 목록: 등록했으면 등록 명단, 아니면 지금 배치안. 지역마다 후보 카드(누르면 능력치·전과)
const distWho = c => c.type === 'gov' ? '시·도지사 후보' : c.type === 'pres' ? '대통령 후보' : '지역구 후보';
const distReg = k => region(k).n; // 대선 자리는 지역 ''(전국)
const distRs = (c, has) => (c.type === 'pres' ? [NATION] : R_ADM).filter(r => has(r.k));

function distModal(camp, k) {
  if (!Election.filing(camp)) return distEdit(camp, k);
  const d = camp.type === 'pres' ? { '': [Election.presCand(camp)] } : camp.type === 'gov' ? Object.fromEntries(R_ADM.filter(r => Election.gov(camp, r.k)).map(r => [r.k, [Election.gov(camp, r.k)]])) : Object.fromEntries(R_ADM.map(r => [r.k, distCands(camp, r.k)])), rs = distRs(camp, k => d[k]?.length);

  // 지방선거·대선은 지역(대선은 전국)마다 한 명이라 지역 이름을 카드에 달고 늘 펼쳐 보임(지방선거는 3열). 총선은 지역 칩으로 한 지역만 골라 볼 수 있음
  const isGov = camp.type === 'gov', flat = camp.type !== 'nat', cand = (x, reg) => rcand(x, reg, flat);
  let filterKey = '';

  const draw = m => {
    const shown = filterKey ? rs.filter(r => r.k === filterKey) : rs;
    m.querySelector('[data-dm]').innerHTML = (!flat && rs.length > 1 ? `<div class="filters chips" role="group" aria-label="지역 선택">${[['', '전체', sum(rs.map(r => d[r.k].length))], ...rs.map(r => [r.k, r.n, d[r.k].length])].map(([v, n, N]) => `<button class="btn${v === filterKey ? ' pri' : ''}" data-fk="${v}" aria-pressed="${v === filterKey}">${n} <span class="num">${N}</span></button>`).join('')}</div>` : '')
      + (rs.length ? `<div style="max-height:62vh;overflow:auto">${flat ? `<div class="rcands${isGov ? ' g3' : ''}">${rs.map(r => cand(d[r.k][0], r.n)).join('')}</div>` : shown.map(r => `<section class="rrace"><h3>${r.n} <span class="pill">${d[r.k].length}명</span></h3><div class="rcands">${d[r.k].map(x => cand(x, x.district.name)).join('')}</div></section>`).join('')}</div>` : `<p class="empty">배치된 ${distWho(camp)}가 없습니다.</p>`);
    m.querySelectorAll('[data-fk]').forEach(b => b.onclick = () => { filterKey = b.dataset.fk; draw(m); });
    m.querySelectorAll('.rcand.fixed summary').forEach(x => x.onclick = e => e.preventDefault());
  };

  openModal({ title: `${camp.name} ${distWho(camp)} ${sum(rs.map(r => d[r.k].length))}명`, wide: true, html: `<p class="small muted">등록한 후보입니다.${flat ? '' : ' 후보를 누르면 능력치와 전과를 볼 수 있습니다.'}</p><div data-dm></div>`, buttons: [{ t: '닫기' }], onOpen: draw });
}

// 후보 카드(누르면 능력치·전과). fixed: 늘 펼침
function rcand(x, tag, fixed) {
  const p = live(x);
  return `<details class="rcand${fixed ? ' fixed' : ''}" ${fixed ? 'open' : ''}><summary>${face(p, partyColor('P'), 36)}<span class="rcn"><b>${tag ? `<span class="pill">${tag}</span> ` : ''}${escapeHtml(p.name)}</b><span class="small muted">${p.gender === 'F' ? '여' : '남'} | ${p.age}세${p.job ? ` | ${escapeHtml(p.job)}` : ''} | ${escapeHtml(homeTxt(p))}</span></span><span class="rcv"><b class="num">${candPts(p)}</b><span class="small muted">후보 점수</span></span></summary>
    ${statBars(p)}<p class="small ${p.rec?.length ? 'bad' : 'muted'}" style="margin-top:6px">전과: ${p.rec?.length ? escapeHtml(p.rec.join(', ')) : '없음'}</p></details>`;
}

// 등록한 비례대표 명부: 순번대로 후보 카드
function prModal(c) {
  const pr = Election.prs(c);
  openModal({ title: `${c.name} 비례대표 후보 ${pr.length}명`, wide: true, html: `<p class="small muted">등록한 명부입니다(순번 순). 후보를 누르면 능력치와 전과를 볼 수 있습니다.</p><div style="max-height:62vh;overflow:auto"><div class="rcands">${pr.map((x, i) => rcand(x, `${i + 1}번`)).join('')}</div></div>`, buttons: [{ t: '닫기' }] });
}

// 등록 전: 지역 하나씩 골라 후보 자리를 바꿈(자리마다 select를 한꺼번에 그리면 느려서 팝업·지역 단위로)
function distEdit(camp, k) {
  nomFill(camp);
  const kind = nomKind(camp);

  const draw = modal => {
    // 자리 목록(nomSlots)에서 이 지역 자리만: [값, 전체 자리 번호]
    const slots = nomSlots(camp), pickedAt = rk => slots.flatMap(([o, f, x], i) => x === rk ? [[o[f], i, o.district]] : []);
    const regions = distRs(camp, rk => pickedAt(rk).length); if (!regions.some(r => r.k === k)) k = regions[0]?.k;
    const eligibleSet = new Set(poolList().filter(p => eligible(p, kind)));
    const slot = ([v, si, dt]) => { const p = eligibleSet.has(v) ? v : null, dn = camp.type === 'nat' && dt.name;
      return `<div class="dslot">${p ? face(p, partyColor('P'), 36) : ''}<div>${dn ? `<b class="small">${escapeHtml(dn)}</b>` : ''}<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>${p ? `${escapeHtml(p.name)} <span class="small muted num">(${candPts(p)})</span>` : '<span class="muted">인재 부족</span>'}</b><button class="btn nomb" data-pick="${si}" aria-label="${distReg(k)} ${dn ? escapeHtml(dn) + ' ' : ''}${distWho(camp)} 고르기">${p ? '변경' : '고르기'}</button>${p && nomTag(p, camp) ? `<span class="pill warn">${nomTag(p, camp)}</span>` : ''}</div>${p ? `<span class="small muted">${p.gender === 'F' ? '여' : '남'} | ${p.age}세${p.job ? ` | ${escapeHtml(p.job)}` : ''} | ${escapeHtml(homeTxt(p))}</span>` : ''}</div>${p ? `<div class="dsl-st">${statBars(p)}<span class="small ${p.rec?.length ? 'bad' : 'muted'}">전과 ${p.rec?.length ? escapeHtml(p.rec.join(', ')) : '없음'}${p.ban ? ' | <b>피선거권 없음</b>' : ''}</span></div>` : ''}</div>`; };
    modal.querySelector('[data-dm]').innerHTML = regions.length ? `<div class="filters chips" role="group" aria-label="지역 선택" ${camp.type === 'pres' ? 'hidden' : ''}>${regions.map(r => `<button class="btn${r.k === k ? ' pri' : ''}" data-dk="${r.k}" aria-pressed="${r.k === k}">${r.n} ${pickedAt(r.k).length}</button>`).join('')}</div>
      <div class="dslots">${pickedAt(k).map(slot).join('')}</div>` : `<p class="empty">${camp.type === 'gov' ? '출마할 지역을 고르면' : '출마 지역구 수를 정하면'} 후보가 배치됩니다.</p>`;
    modal.querySelectorAll('[data-dk]').forEach(b => b.onclick = () => { k = b.dataset.dk; draw(modal); });
    modal.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => nomPick(camp, k, +b.dataset.pick));
  };

  openModal({ title: `${camp.name} ${distWho(camp)}`, wide: true, html: `<p class="small muted">지역을 고르고 자리마다 '변경'을 눌러 후보를 고르세요. 다른 자리에 있는 사람을 고르면 두 자리가 맞바뀝니다. 괄호는 후보 점수입니다.</p><div data-dm></div>`, buttons: [{ t: '닫기' }], onOpen: draw });
}

// 후보 고르기 팝업: 인재 카드(프로필)를 보며 고름. 정렬(후보 점수·능력치·나이) + 직책·계파 분류(여러 개 고르면 그중 하나라도 맞는 사람). 다른 자리에 있는 사람이면 두 자리가 맞바뀜
const NP_SORT = [['score', '후보 점수'], ['fame', '인지도'], ['skill', '역량'], ['integ', '청렴'], ['sway', '영향력'], ['loy', '충성'], ['age', '나이']], NP_PER = 12;
let npSort = 'score', npDir = -1, npOn = {}, npFac = {}, npPage = 0; // 이번 실행 동안 기억

function nomPick(camp, k, slotIndex, home) {
  const back = () => home ? closeModal() : distEdit(camp, k); // home: 선거 탭 화면에서 바로 연 경우
  const kind = nomKind(camp), unity = unityOn(); poolList().forEach(facInit);
  if (!unity && (npSort === 'loy' || npSort === 'sway')) npSort = 'score';

  // 지금 자리: id → '서울 종로구' 같은 이름(총선은 선거구, 지선은 시·도, 대선은 대선 후보)
  const slots = nomSlots(camp), pickedAt = new Map();
  slots.forEach(([o, f, rk]) => { if (o[f]) pickedAt.set(o[f], camp.type === 'pres' ? '대선 후보' : camp.type === 'nat' ? `${region(rk).n} ${o.district.name || ''}`.trim() : region(rk).n); });
  const current = slots[slotIndex][0][slots[slotIndex][1]];
  const sortValue = p => npSort === 'score' ? Logic.candScore(p) : npSort === 'sway' ? sway(p) : p[npSort] ?? 0;
  const chips = (lab, xs, on, attr) => `<div class="filters psort chips" role="group" aria-label="${lab}" style="margin-bottom:6px"><span class="small muted" style="align-self:center">${lab}</span>${[['', '전체'], ...xs].map(([v, t]) => { const a = v === '' ? !xs.some(([x]) => on[x]) : !!on[v]; return `<button class="btn${a ? ' pri' : ''}" data-${attr}="${v}" aria-pressed="${a}">${t}</button>`; }).join('')}</div>`;

  const draw = modal => {
    const roles = P_INC.filter(([x]) => npOn[x]), facs = [0, 1, 2].filter(f => unity && npFac[f]);
    const candidates = poolList().filter(p => eligible(p, kind) && (!roles.length || roles.some(([, , f]) => f(p))) && (!facs.length || facs.includes(p.fac))).sort((a, b) => npDir * (sortValue(a) - sortValue(b)));
    const pages = Math.max(1, Math.ceil(candidates.length / NP_PER)); npPage = Math.min(npPage, pages - 1);
    const card = p => { const w = pickedAt.get(p), me = p === current;
      return `<div class="dpi${me ? ' cur' : ''}">${poolCard(p, { extra: `<div class="extra">후보 점수 ${candPts(p)}${nomTag(p, camp) ? ` | ${nomTag(p, camp)}` : ''}</div>`, foot: `<button type="button" class="talk nomb" data-np="${p.id}" ${me ? 'disabled' : ''}>${me ? '지금 후보' : w ? '맞바꾸기' : '선택'}</button>` })}${w && !me ? `<div class="small warn">지금 ${escapeHtml(w)} 후보</div>` : ''}</div>`; };
    modal.querySelector('[data-npm]').innerHTML = `<div class="filters psort chips" role="group" aria-label="정렬" style="margin-bottom:6px"><span class="small muted" style="align-self:center">정렬</span>${NP_SORT.filter(([x]) => unity || (x !== 'loy' && x !== 'sway')).map(([x, t]) => `<button class="btn${npSort === x ? ' pri' : ''}" data-nps="${x}" aria-pressed="${npSort === x}">${t}${npSort === x ? (npDir > 0 ? ' ▲' : ' ▼') : ''}</button>`).join('')}</div>
      ${chips('직책', P_INC.map(([x, t]) => [x, t]), npOn, 'npr')}${unity ? chips('계파', FACS.map((t, f) => [f, t]), npFac, 'npf') : ''}
      <div style="max-height:52vh;overflow:auto;margin-top:8px">${candidates.length ? `<div class="dplist">${candidates.slice(npPage * NP_PER, (npPage + 1) * NP_PER).map(card).join('')}</div>` : '<p class="empty">조건에 맞는 인재가 없습니다. 분류를 전체로 바꿔 보세요.</p>'}</div>${pages > 1 ? pager(npPage, pages, 'npp', '후보 쪽 이동') : ''}`;
    modal.querySelectorAll('[data-nps]').forEach(b => b.onclick = () => { const x = b.dataset.nps; npDir = x === npSort ? -npDir : -1; npSort = x; npPage = 0; draw(modal); });
    modal.querySelectorAll('[data-npr]').forEach(b => b.onclick = () => { const x = b.dataset.npr; if (x) npOn[x] = !npOn[x]; else npOn = {}; npPage = 0; draw(modal); });
    modal.querySelectorAll('[data-npf]').forEach(b => b.onclick = () => { const x = b.dataset.npf; if (x !== '') npFac[x] = !npFac[x]; else npFac = {}; npPage = 0; draw(modal); });
    modal.querySelectorAll('[data-npp]').forEach(b => b.onclick = () => { npPage = +b.dataset.npp; draw(modal); });
    modal.querySelectorAll('[data-np]').forEach(b => b.onclick = () => { Sound.sfx('click'); draftChange({ dataset: { camp: camp.key, f: 'slot', s: slotIndex }, value: b.dataset.np }); back(); });
  };

  const where = camp.type === 'pres' ? '대통령 후보' : camp.type === 'nat' ? `${region(k).n} ${slots[slotIndex][0].district.name || ''}`.trim() : `${region(k).n} 시·도지사 후보`;
  openModal({ title: `${where} 고르기`, wide: true, html: `<p class="small muted">같은 기준을 다시 누르면 순서가 뒤집힙니다. 분류는 여러 개 고를 수 있습니다.</p><div data-npm></div>`, buttons: [{ t: home ? '닫기' : '뒤로', fn: home ? undefined : () => distEdit(camp, k) }], onOpen: draw });
}

// 지난 선거 결과 상세: 선거구마다 후보·정당·득표율(높은 순, 1위 당선)
let resReg = 'all', resMine = false; // 선거 결과 팝업: 지역 필터 | 우리 당 출마 지역만

function resultModal(result, keep) {
  if (!result) return;
  if (!result.races) return openModal({ title: result.name, html: `<p>${escapeHtml(result.t)}</p><p class="tip">이 선거는 선거구별 상세 기록이 남아 있지 않습니다. 상세 기록 기능이 생기기 전에 치른 선거입니다.</p>`, buttons: [{ t: '닫기', pri: true }] });
  const faceColorOf = id => party(id).faceColor;

  // 후보 카드: 얼굴·정당·득표율 막대, 누르면 그때 프로필(능력치·전과)
  // 대선은 첫 칸(전국)이 '당선', 지역은 '1위'
  const cand = ([id, n, v, p, nv], i, top) => `<details class="rcand${i ? '' : ' win'}"><summary>${face({ name: n || '후보', gender: p?.g, age: p?.a }, faceColorOf(id), 36)}<span class="rcn"><b>${escapeHtml(n || '후보')}${i ? '' : ` <span class="pill">${top}</span>`}</b><span class="small muted">${byPill(id)}${p?.j ? ` | ${escapeHtml(p.j)}` : ''}</span></span><span class="rcv"><b class="num">${formatPercent(v)}</b>${nv != null ? `<span class="small muted num">${formatNumber(nv)}표</span>` : ''}<span class="bar"><i style="width:${v * 100}%;background:${faceColorOf(id)}"></i></span></span></summary>
    ${p ? `<div class="small muted" style="margin:6px 0">${p.g === 'F' ? '여' : '남'} | ${p.a}세${p.h && region(p.h) ? ` | ${region(p.h).n} 출신` : ''}${p.j ? ` | 출신 직업: ${escapeHtml(p.j)}` : ''}</div>${statBars({ fame: p.fa, skill: p.sk, integ: p.ig })}<p class="small ${p.rec ? 'bad' : 'muted'}" style="margin-top:6px">전과: ${p.rec ? escapeHtml(p.rec.join(', ')) : '없음'}</p>` : '<p class="small muted">프로필 기록이 없습니다.</p>'}</details>`;
  const head = x => x.e ? turnoutLine(x.e, x.t, x.bad) : '';
  const regionKeyOf = x => x.k ?? regionList.find(q => x.n === q.n || x.n.startsWith(q.n + ' '))?.k, isNational = result.races.some(x => x.k === 'nat'), regs = [...(isNational ? [{ k: 'nat', n: '전국' }] : []), ...R_ADM.filter(q => result.races.some(x => regionKeyOf(x) === q.k && (!resMine || x.c.some(c => c[0] === 'P'))))]; // 토글을 켜면 출마 안 한 시·도 버튼은 숨김. 대선은 맨 앞 '전국'
  if (!keep || !regs.some(q => q.k === resReg)) resReg = regs.length > 1 ? regs[0].k : 'all'; // 전체 보기 없음: 처음엔 첫 지역(대선은 전국)
  const races = result.races.filter(x => (resReg === 'all' || regionKeyOf(x) === resReg) && (!resMine || x.c.some(c => c[0] === 'P')));
  const chip = (k, n) => `<button class="btn${resReg === k ? ' pri' : ''}" data-rreg="${k}" aria-pressed="${resReg === k}">${n}</button>`;
  const sumv = result.view && RESULT_HTML[resOf(result)](result), summaryHtml = sumv ? `<details ${keep ? '' : 'open'} style="margin-bottom:10px"><summary><b>개표 요약</b></summary>${sumv}</details>` : !result.psum ? '' : `<div class="tblwrap" style="margin-bottom:10px"><table><thead><tr><th>정당</th><th class="r">${resOf(result) === 'gov' ? '광역단체장' : '지역구'}</th>${resOf(result) === 'nat' ? '<th class="r">비례</th><th class="r">합계</th><th class="r">비례 득표율</th>' : ''}</tr></thead><tbody>${result.psum.map(([id, a, b, v]) => `<tr><td><span class="legend"><span><i style="background:${faceColorOf(id)}"></i>${escapeHtml(partyName(id))}</span></span></td><td class="r num">${a}</td>${b != null ? `<td class="r num">${b}</td><td class="r num"><b>${a + b}</b></td><td class="r num">${formatPercent(v)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;

  openModal({ title: result.name, wide: true, html: `<p class="small muted">${fdate(result.d)} | 후보를 누르면 출마 당시 프로필을 볼 수 있습니다.</p>${sumv ? '' : summaryHtml}
    ${regs.length > 1 ? `<div class="filters chips" role="group" aria-label="지역 선택">${regs.map(q => chip(q.k, q.n)).join('')}</div>` : ''}
    <label class="small" style="display:flex;align-items:center;gap:6px;margin-bottom:10px"><input type="checkbox" data-rmine ${resMine ? 'checked' : ''}> 우리 당이 출마한 곳만 보기</label>
    <div style="max-height:56vh;overflow:auto">${sumv ? summaryHtml : ''}${races.length ? races.map(x => `<section class="rrace"><h3>${escapeHtml(x.n)}</h3>${head(x)}<div class="rcands">${x.c.map((y, i) => cand(y, i, isNational && x.k !== 'nat' ? '1위' : '당선')).join('')}</div></section>`).join('') : '<p class="empty">조건에 맞는 선거구가 없습니다.</p>'}</div>`, buttons: [{ t: '닫기' }],
    onOpen: m => { m.querySelectorAll('[data-rreg]').forEach(b => b.onclick = () => { resReg = b.dataset.rreg; resultModal(result, 1); });
      m.querySelector('[data-rmine]').onchange = e => { resMine = e.target.checked; resultModal(result, 1); }; } });
}

function nomSummary(camp) {
  const { out: draft, err: errors } = buildReg(camp);
  const lines = [`예상 비용 <b>${formatWon(draft.cost)}</b> (기탁금 ${formatWon(draft.deposits)}) | 보유 ${formatWon(GameState.current.money)}`];
  if (camp.type === 'nat') lines.push(`지역구 후보 ${draft.count - (draft.pr ? draft.pr.length : 0)}명 | 여성 ${formatPercent(draft.womenRatio || 0, 0)} | 비례 ${draft.pr ? draft.pr.length : 0}명`);
  if (camp.type === 'gov') lines.push(`출마 ${draft.count}곳`);
  if (camp.type === 'nat' && unityOn()) { const nf = nomFacs(draft), low = nf.share < nf.base - 0.05;
    lines.push(`비주류·소장파 공천 비율 <b class="${low ? 'bad' : ''}">${formatPercent(nf.share, 0)}</b> (우리 현역 중 ${formatPercent(nf.base, 0)})${nf.cut.length ? ` | <span class="bad">공천에서 빠진 현역 ${nf.cut.length}명: ${nf.cut.slice(0, 4).map(p => escapeHtml(p.name)).join(', ')}${nf.cut.length > 4 ? ' …' : ''}</span>` : ''}${low || nf.cut.length ? '<br><span class="small muted">계파 몫보다 적게 주거나 현역을 빼면 등록할 때 당내 결속이 떨어지고, 빠진 지역구 현역은 무소속으로 출마할 수 있습니다.</span>' : ''}`); }
  if (draft.auto?.length) lines.push(`<span class="small muted">자동 배치: ${draft.auto.map(escapeHtml).join(', ')}</span>`);
  if (camp.type === 'nat' && draft.pr && draft.pr.length) lines.push(`<span class="small muted">비례 명부: ${draft.pr.slice(0, 6).map((p, i) => `${i + 1}.${escapeHtml(p.name)}(${p.gender === 'F' ? '여' : '남'})`).join(' ')}${draft.pr.length > 6 ? ' …' : ''}</span>`);
  const show = errors.filter(e => !/1명 이상|1곳 이상|고르세요/.test(e));
  return `<div class="lawnote" style="margin-top:12px">${lines.join('<br>')}${show.length ? `<br><span class="bad">${show.map(escapeHtml).join('<br>')}</span>` : ''}</div>`;
}

function draftChange(element, light) {
  const camp = Calendar.camp(element.dataset.camp); if (!camp) return;
  const field = element.dataset.f, k = element.dataset.k, plan = camp.plan;

  if (field === 'slot') {
    const ss = nomSlots(camp), [o, of] = ss[+element.dataset.s], v = element.value === '' ? null : person(element.value) ?? null, other = v && ss.find(([o2, f2]) => o2[f2] === v); // 화면 폼은 번호(value)를 쓰고 여기서 Person으로
    if (other) other[0][other[1]] = o[of]; // 다른 자리에 있던 사람이면 맞바꿈
    o[of] = v;
  } else if (field === 'prPick') { const p = person(element.value), rest = PlayerNominator.picks(camp).filter(x => x !== p); if (p) PlayerNominator.setPicks(camp, element.checked ? [...rest, p] : rest); }
  else if (field === 'run') { if (element.checked) plan.run[k] = true; else delete plan.run[k]; }
  else if (field === 'n') plan.n[k] = +element.value;
  else if (field === 'spend') plan.tier[k ?? 'pres'] = +element.value;
  else plan[field] = +element.value;

  if (!light) return renderPanel();
  const summaryEl = $(`#sum-${camp.key}`); if (summaryEl) summaryEl.innerHTML = nomSummary(camp);
}
