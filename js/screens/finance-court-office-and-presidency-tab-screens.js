'use strict';
// 지표 타일(재정·당 화면)
const statTile = (k, big, sub) => `<div class="ptile"><span class="muted small">${k}</span><b class="big num">${big}</b><span class="small muted">${sub}</span></div>`;
const duesM = () => totalMembers() * (GameState.current.up.digital ? 0.35 : 0.25) * 1000; // 월 당비(매월 1일)
// 장부 항목: 수입 여부 | 성격 태그. '기타'처럼 양쪽에 다 쓰는 항목은 두 달 합의 부호로 가름
const FIN_CAT = { '당비': [1, '고정'], '보조금': [1, '정기'], '후원금': [1, '변동'], '보전·반환': [1, '일시'], '운영비': [0, '고정'], '시설': [0, '고정'], '교섭': [0, '변동'], '활동': [0, '변동'], '법률 비용': [0, '변동'], '보조금 용도지정': [0, '일시'], '벌금·추징': [0, '일시'] };
const sgnWon = n => (n > 0 ? '+' : '') + formatWon(n);
const bigWon = (n, unit = '') => formatWon(n).replace(/^(-?[\d,.]+)(.*)$/, `$1<small>$2${unit}</small>`);
function nextSubsidy() { // 다음 2·5·8·11월 15일(오늘 지급분은 이미 들어온 것으로 봄)
  const t = Logic.dayToDate(Clock.day);
  for (let i = 0; i < 4; i++) { const d = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + i, 15)); if (d.getUTCMonth() % 3 === 1 && Logic.dateToDay(d) > Clock.day) return Logic.dateToDay(d); }
}
const CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function pFin() {
  const last = GameState.current.ledger.last, cur = GameState.current.ledger.cur, monthDay = d => { const t = Logic.dayToDate(d); return `${t.getUTCMonth() + 1}.${t.getUTCDate()}`; };
  const subsidyShare = subsidyFrac(), quarterSubsidy = LAW.voters * LAW.subsidyUnit / 4 * subsidyShare, nextDue = nextSubsidy();
  const year = Logic.dayToDate(Clock.day).getUTCFullYear(), raised = GameState.current.fund.year === year ? GameState.current.fund.raised : 0, cap = fundCap(), elecY = SCHED.some(e => Logic.dayToDate(e.day).getUTCFullYear() === year);
  const office = dCost(officeCost()), fac = sum(UPS.filter(u => GameState.current.up[u.k]).map(u => u.m)) * difficulty().upkeep, monthlyOut = office + fac, dues = duesM(), inM = dues + quarterSubsidy / 3;
  const seats = seatTotal('P');
  // 보유 자금
  const months = monthlyOut > 0 && GameState.current.money > 0 ? Math.floor(GameState.current.money / monthlyOut) : null;
  const cash = `<div class="card"><h2>보유 자금 · 재정 건전성${GameState.current.money < 0 ? `<span class="pill bad">적자 ${GameState.current.negDays}일째</span>` : months != null ? `<span class="pill ok">약 ${months}개월 유지</span>` : ''}</h2>
    <div class="fhead"><b class="num ${GameState.current.money < 0 ? 'neg' : 'gold'}">${bigWon(GameState.current.money)}</b><span class="pill ${inM >= monthlyOut ? 'warn' : 'bad'}">${inM >= monthlyOut ? '흑자' : '적자'} 기조</span></div>
    ${GameState.current.money < 0 ? `<p class="small neg" style="margin:0">적자가 ${difficulty().broke}일을 넘기면 해산합니다.</p>` : ''}
    <div class="fpair"><div class="fbox"><span class="small muted">월 고정 지출</span><b class="num neg">${sgnWon(-monthlyOut)}</b><span class="small muted">사무처 ${formatWon(office)} | 시설 ${formatWon(fac)}</span></div>
      <div class="fbox"><span class="small muted">월 고정 수입 (추정)</span><b class="num pos">${sgnWon(inM)}</b><span class="small muted">당비 ${formatWon(dues)} | 국고 월환산 ${formatWon(quarterSubsidy / 3)}</span></div></div>
    <p class="tip">고정 지출은 중앙당 사무처·시설 비용으로 매월 1일 나갑니다. 사무처 비용은 당원·의석 수에 비례해 늘어납니다. 유지 개월 수는 다른 수입 없이 고정 지출만 나갈 때 버티는 기간입니다.</p></div>`;
  // 국고보조금
  const subPill = GameState.current.phase !== 'reg' ? '<span class="pill">등록 전</span>' : !GameState.current.everNat ? '<span class="pill">총선 미참여</span>' : seats >= 20 ? '<span class="pill blue">교섭단체 적용</span>' : seats >= 5 ? '<span class="pill blue">5석 이상 적용</span>' : '';
  const sub = `<div class="card"><h2>국고보조금${subPill}</h2>
    <div class="fhead"><b class="num">${bigWon(quarterSubsidy, '/분기')}</b>${quarterSubsidy > 0 && nextDue ? `<span class="pill warn">다음 지급 D-${nextDue - Clock.day}</span>` : ''}</div>
    <div class="fbox"><div class="pty-row"><span>전체 보조금 배분율</span><b class="num">${formatPercent(subsidyShare, 2)}</b></div>${new Bar(subsidyShare * 100, 'var(--accent)')}
      <div class="pty-row small muted"><span>지급일: 2·5·8·11월 15일</span><span>월 환산 약 ${formatWon(quarterSubsidy / 3)}</span></div></div>
    <p class="tip">교섭단체(20석) 정당이 50%를 균등 분배하고, 5석 이상 정당 5%, 득표율 2% 이상 정당 2%, 나머지는 의석·득표 비율(정치자금법 제27조). 받은 금액 일부는 정책연구소·여성·청년정치발전 용도로 묶입니다(제28조).${GameState.current.phase !== 'reg' ? ' 등록 전 정당은 받을 수 없습니다.' : !GameState.current.everNat ? ' 아직 국회의원선거에 참여하지 않아 0입니다.' : ''}</p></div>`;
  // 후원회 모금
  const fund = `<div class="card"><h2>후원회 모금 (${year}년)${elecY ? '<span class="pill warn">선거 해 2배 한도</span>' : GameState.current.phase === 'prep' ? '<span class="pill">준비위 절반 한도</span>' : ''}</h2>
    <div class="fhead"><b class="num">${bigWon(raised, ` / ${formatWon(cap)}`)}</b><span class="pill ok">${formatPercent(raised / cap)}</span></div>
    <div class="fbox"><div class="pty-row"><span>올해 남은 모금 여력</span><b class="num pos">+${formatWon(cap - raised)} 가능</b></div>${new Bar(raised / cap * 100, 'var(--ok)')}
      <div class="pty-row small muted"><span>활동 탭 '후원의 밤'으로 모금</span><span>연 ${formatWon(cap)} 상한</span></div></div>
    <p class="tip">지지자들의 합법적인 소액 후원으로, 활동 탭 '후원의 밤'을 열 때마다 들어옵니다. ${GameState.current.phase === 'prep' ? '창당준비위원회 후원회는 중앙당 한도의 절반' : '중앙당후원회 연 50억, 후보를 추천한 선거가 있는 해 2배(제13조)'}(정치자금법 제12조). 개인 1인 연 2천만원 한도(제11조).</p></div>`;
  // 월별 장부
  const cats = [...new Set([...Object.keys(FIN_CAT), ...Object.keys(last), ...Object.keys(cur)])].filter(k => k in last || k in cur);
  const isIn = k => FIN_CAT[k] ? FIN_CAT[k][0] : (last[k] || 0) + (cur[k] || 0) >= 0;
  const tot = (o, f) => sum(Object.values(o).filter(f)), inc = o => tot(o, v => v > 0), exp = o => -tot(o, v => v < 0);
  const maxAmount = Math.max(1, inc(last), exp(last), inc(cur), exp(cur));
  const sumBox = (t, o, now) => `<div class="fbox${now ? ' now' : ''}"><div class="pty-row"><b style="font-size:15px">${t}</b><b class="num ${sum(Object.values(o)) < 0 ? 'neg' : 'pos'}">${sgnWon(sum(Object.values(o)))}</b></div>
    <div class="fbar"><span class="muted">수입</span>${new Bar(inc(o) / maxAmount * 100, 'var(--ok)')}<b class="num pos">+${formatWon(inc(o))}</b></div><div class="fbar"><span class="muted">지출</span>${new Bar(exp(o) / maxAmount * 100, 'var(--danger)')}<b class="num neg">${formatWon(-exp(o))}</b></div></div>`;
  const cell = v => `<td class="r num ${v ? (v > 0 ? 'pos' : 'neg') : 'z'}">${v ? formatWon(v) : '0원'}</td>`;
  const diff = (a, b, tag = 'td') => { const d = b - a; return `<${tag} class="r num ${Math.abs(d) < 1 ? 'z' : d > 0 ? 'pos' : 'neg'}">${Math.abs(d) < 1 ? '동일' : sgnWon(d)}</${tag}>`; };
  const row = k => `<tr><td><i style="background:var(${isIn(k) ? '--ok' : '--danger'})"></i>${escapeHtml(k)}${FIN_CAT[k] ? ` <span class="pill">${FIN_CAT[k][1]}</span>` : ''}</td>${cell(last[k] || 0)}${cell(cur[k] || 0)}${diff(last[k] || 0, cur[k] || 0)}</tr>`;
  const grp = (t, ks) => ks.length ? `<tr><th colspan="4">${t}</th></tr>${ks.map(row).join('')}` : '';
  const lastTotal = sum(Object.values(last)), currentTotal = sum(Object.values(cur));
  const book = `<div class="card"><h2>월별 현금 흐름 · 상세 장부<span class="pill">지난달 vs 이번 달</span></h2>
    ${cats.length ? `<div class="fsum">${sumBox('지난달 결산', last)}${sumBox('이번 달 (진행 중)', cur, 1)}</div>
    <div class="tblwrap"><table class="ftbl"><thead><tr><th>항목</th><th class="r">지난달</th><th class="r">이번 달(진행 중)</th><th class="r">전월 대비</th></tr></thead>
      <tbody>${grp('수입 항목', cats.filter(isIn))}${grp('지출 항목', cats.filter(k => !isIn(k)))}</tbody>
      <tfoot><tr><th>월간 순수지 합계</th><th class="r num ${lastTotal < 0 ? 'neg' : 'pos'}">${sgnWon(lastTotal)}</th><th class="r num ${currentTotal < 0 ? 'neg' : 'pos'}">${sgnWon(currentTotal)}</th>${diff(lastTotal, currentTotal, 'th')}</tr></tfoot></table></div>` : '<p class="empty">아직 기록이 없습니다.</p>'}</div>`;
  // 예정 일정 · 숨긴 일
  const item = (chip, t, s, amt, cls = '') => `<li class="${cls}"><span class="fchip${chip.gold ? ' gold' : ''}">${chip.t}</span><div><b>${t}</b><span class="small muted">${s}</span></div><b class="num ${amt == null ? 'muted' : amt < 0 ? 'neg' : 'pos'}">${amt == null ? '—' : sgnWon(amt)}</b></li>`;
  const sched = [quarterSubsidy > 0 && nextDue ? item({ t: monthDay(nextDue), gold: 1 }, `${(Logic.dayToDate(nextDue).getUTCMonth() + 2) / 3}분기 국고보조금 지급`, `정기 배분 (${formatPercent(subsidyShare, 2)})`, quarterSubsidy) : '',
    item({ t: '매월 1일' }, '고정 운영비 정산', `사무처 ${formatWon(office)} + 시설 ${formatWon(fac)}`, -monthlyOut),
    ...(GameState.current.pending.length ? GameState.current.pending.map(p => item({ t: monthDay(p.d), gold: 1 }, escapeHtml(p.t), '입금 예정', p.amt)) : [item({ t: '입금 예정' }, '선거 보전·반환금 없음', '추가 입금 대기 항목 0건', null, 'dash')])].join('');
  const left = d => { const m = Math.max(0, Math.round((d - Clock.day) / 30.44)); return `${m >= 12 ? `${Math.floor(m / 12)}년 ` : ''}${m % 12}개월 남음`; };
  const hid = k => { const sharp = 0.95 ** ((Clock.day - k.born) / 30) > 0.5, c = sharp ? 'var(--danger)' : 'var(--warn)';
    return `<div class="fhid" style="--rc:${c}"><div class="pty-row"><b>${escapeHtml(k.label)}</b><span class="pill ${sharp ? 'bad' : 'warn'}">${sharp ? '증거 뚜렷' : '흐려지는 중'}</span></div>
      <div class="pty-row small"><span class="muted">공소시효 ${fdate(k.until)}</span><b class="${sharp ? 'neg' : 'gold'}">${left(k.until)}</b></div>${new Bar((k.until - Clock.day) / Math.max(1, k.until - k.born) * 100, c)}</div>`; };
  const riskCount = GameState.current.risks.length;
  const risk = riskCount ? `<div class="frisk" style="--fc:var(--danger)"><div class="pty-row"><b><span class="fico">!</span>숨긴 일 · 적발 위험</b><span class="pill bad">${riskCount}건 잔존</span></div>
      ${GameState.current.risks.map(hid).join('')}<p class="small muted" style="margin:0">시간이 지날수록 증거가 흐려지지만, 당이 커질수록 보는 눈이 많아지며 국정감사·고발·탈당자 제보로 드러날 수 있습니다.</p></div>`
    : `<div class="frisk" style="--fc:var(--ok)"><div class="pty-row"><b>숨긴 일 · 회계 투명성</b><span class="pill ok">청렴 (0건)</span></div>
      <div class="fok"><span class="fico">${CHECK_SVG}</span><div><b>적발 위험 없음 · 깨끗합니다</b><p class="small muted" style="margin:4px 0 0">불법 자금이나 비밀 거래 기록이 없습니다. 국정감사·내부 제보로 드러날 일이 없습니다.</p></div></div></div>`;
  const plan = `<div class="card"><h2>예정 일정 · 리스크 감찰${riskCount ? `<span class="pill bad">주의 ${riskCount}건</span>` : ''}</h2>
    <div class="pty-row"><b>다가오는 자금 흐름</b><span class="small muted">정기 · 예정</span></div><ul class="fsch">${sched}</ul>${risk}</div>`;
  return `<div class="fin"><div class="grid">${cash}${sub}${fund}</div><div class="grid fbot">${book}${plan}</div></div>`;
}
// 법원: 수사·재판
let courtF = 'all'; // 종결 내역 필터: all | ok(우리 당 유리) | bad(불리)
const CASE_K = { '우리가 고발': '고발', '우리가 고소': '고소', '피고발': '당 수사' }; // 예전 저장의 구분 이름
const shortDate = d => fdate(d).slice(0, 10);
function pCourt() {
  const cases = GameState.current.cases, own = cases.filter(c => c.mine).length;
  const acc = `<div class="card"><h2>고발<span class="cpills"><span class="pill">사법 대응</span></span></h2><div class="acts">${actBtn('accuse')}</div>
    <p class="ctip"><b>기소·유죄</b>가 나오면 해당 정당의 신뢰와 지지율이 크게 하락합니다. 반대로 <b>불기소·무죄</b>가 나오면 무리한 고발로 우리 당이 역풍을 맞습니다.</p></div>`;
  const note = c => { const st = c.steps[c.cur], q = GameState.current.later.find(x => x.q.ev === 'case' && x.q.id === c.id), near = q && q.d - Clock.day <= 7;
    return !q ? '수사 착수 임박' : /재판|판결/.test(st) ? (near ? '선고 임박' : '재판 진행 중') : near ? '처분 임박' : '기소 여부 검토 중'; };
  const side = c => c.acc ? (c.acc.pres ? '대통령 대상' : c.target === 'P' ? '우리 당 대상' : '상대 당 대상') : c.mine ? '우리가 고소' : '우리 당 피수사';
  const card = c => `<li class="ccase${c.mine ? '' : ' probe'}"><div class="pty-row"><b><span class="pill ${c.mine ? 'blue' : 'bad'}">${c.mine ? c.label : '검찰 수사'}</span>${escapeHtml(c.t)}</b><span class="pill ${c.mine ? 'ok' : 'bad'}">${side(c)}</span></div>
    <ol class="csteps" style="--n:${c.steps.length}">${c.steps.map((s, i) => `<li class="${i < c.cur ? 'done' : i === c.cur ? 'now' : ''}"${i === c.cur ? ' aria-current="step"' : ''}><span>${i + 1}. ${s}</span>${i < c.cur ? CHECK_SVG : i === c.cur ? '<i></i>' : ''}</li>`).join('')}</ol>
    <span class="small muted">${shortDate(c.d)} 접수 | 경과 ${Math.round((Clock.day - c.d) / 7)}주 | ${note(c)}</span></li>`;
  const live = `<div class="card"><h2>진행 중인 수사·재판<span class="pill warn">${cases.length}건</span><span class="cpills"><span class="pill ok">공세 ${own}</span><span class="pill bad">피수사 ${cases.length - own}</span></span></h2>
    ${cases.length ? `${own < cases.length ? `<ul class="ccases">${cases.filter(c => !c.mine).map(card).join('')}</ul>` : ''}${own ? `<ul class="ccases cscroll">${cases.filter(c => c.mine).map(card).join('')}</ul>` : ''}` : '<p class="small muted">진행 중인 사건이 없습니다.</p>'}</div>`; // 우리가 수사받는 사건은 스크롤 밖 맨 위에 고정
  const log = [...(GameState.current.caseLog || [])].reverse(), nOk = log.filter(x => !x.bad).length, shown = log.filter(x => courtF === 'all' || (courtF === 'bad') === x.bad);
  const fb = (k, t) => `<button class="btn sm${courtF === k ? ' pri' : ''}" data-courtf="${k}" aria-pressed="${courtF === k}">${t}</button>`;
  const res = x => { const k = CASE_K[x.k] ?? x.k, core = x.res.replace(/^(판결|검찰 처분): /, '').replace(/^(고발|고소·고발) 사건 /, '');
    return `${escapeHtml(core)} | ${x.bad ? (k === '당 수사' ? '우리 당 타격' : '역풍') : k === '당 수사' ? '방어 성공' : '상대 타격'}`; };
  const row = x => { const k = CASE_K[x.k] ?? x.k; return `<tr><td><span class="cdate num">${shortDate(x.end)}</span></td><td><b>${escapeHtml(x.t)}</b></td><td><span class="pill ${k === '당 수사' ? 'warn' : 'blue'}">${k}</span></td>
    <td class="small muted num">${x.d != null ? `${shortDate(x.d)} 접수 | ${Math.max(1, Math.round((x.end - x.d) / 7))}주 소요` : '-'}</td><td class="r"><span class="pill ${x.bad ? 'bad' : 'ok'}">${res(x)}</span></td></tr>`; };
  const done = `<div class="card"><h2>수사·재판 종결 내역<span class="pill">최근 ${log.length}건</span>${log.length ? `<span class="cpills" role="group" aria-label="결과 필터">${fb('all', `전체 ${log.length}`)}${fb('ok', `우리 당 유리 ${nOk}`)}${fb('bad', `우리 당 불리 ${log.length - nOk}`)}</span>` : ''}</h2>
    ${log.length ? `<div class="tblwrap"><table class="ctbl"><thead><tr><th>종결일</th><th>사건명 | 대상</th><th>구분</th><th>접수 | 소요 기간</th><th class="r">판결 | 처분 결과</th></tr></thead><tbody>${shown.map(row).join('') || '<tr><td colspan="5" class="small muted">해당하는 사건이 없습니다.</td></tr>'}</tbody></table></div>
    <p class="tip">최근 끝난 사건 30건입니다. 결과 색은 우리 당에 좋은 일(초록)인지 나쁜 일(빨강)인지를 나타냅니다.</p>` : '<p class="small muted">아직 끝난 사건이 없습니다. 불기소 처분이나 판결이 나오면 여기에 남습니다.</p>'}</div>`;
  return `<div class="court"><div class="grid ctop">${acc}${live}</div>${done}</div>`;
}
// 의회: 교섭 | 법안·대정부 질문 | 다른 당/정부 동향
let seatOpen = false, ptySel = 'P', ptyHl = true; // 의석 분포 펼침 | 정당 탭에서 고른 정당·그 당 지지율 곡선 강조(다시 그려도 유지)
function pOffice() {
  const seats = seatTotal('P');
  // 법안 한 건: 제목·정보 / 예상 찬성 막대 / 당론·협상 버튼을 위아래로(반쪽 폭에도 들어가게)
  const bill = b => { const y = assembly.expectedYes(b), st = (s, t) => `<button class="btn${b.stance === s ? ' pri' : ''}" data-stance="${b.id}|${s}" aria-pressed="${b.stance === s}" ${left || b.lobbied ? 'disabled' : ''}>${t}</button>`;
    // 다른 당 법안: 당론 버튼 왼쪽, 표 단속은 오른쪽 끝
    const lob = `<button class="btn" data-lobby="${b.id}" ${assembly.canLobby(b) ? '' : 'disabled'} data-n="표 단속">표 단속${b.lobbied ? ' 완료' : ''}</button>`;
    return `<li><div class="billh"><div>${b.pill} <b>${escapeHtml(b.t)}</b><div class="small muted">${b.sub()}${ISSUES.find(i => i.k === b.issue).n} | ${STAGE_N[b.stage]}${b.tries ? ` (계류 ${b.tries}회)` : ''}${b.fx ? ` | <b>통과 시 ${escapeHtml(b.fx.n)}</b>` : ''}</div></div></div>
    ${new Meter('<span class="small muted">예상 찬성</span>', new Bar(y / assembly.size() * 100, y >= assembly.passNeed() ? 'var(--ok)' : 'var(--warn)'), `<span class="small num">${Math.round(y)} / ${assembly.passNeed()}표</span>`)}
    ${seats && b.stanceable ? `<div class="btns">${st(1, '찬성') + st(-1, '반대') + st(0, '자유투표')}<span class="push"></span>${lob}</div>` : ''}</li>`; };
  const list = bs => `<ul class="bills">${bs.map(bill).join('')}</ul>`;
  const mine = assembly.ourBills().reverse(), theirs = assembly.rivalBills().reverse(), fxs = GameState.current.fx.filter(f => f.until > Clock.day);
  // 맨 위: 법안 한 영역, 왼쪽 우리 법안·다른 당·정부 법안(위아래) / 오른쪽 의회 활동·최근 통과 법안(좁으면 위아래)
  const bills = `<div class="card"><h2>법안 <span class="pill">계류 ${assembly.bills.length}건</span></h2><div class="split billsplit">
    <section><h3>우리 법안</h3>${!seats ? '<p class="empty">국회의원을 배출하면 법안을 발의할 수 있습니다.</p>' : mine.length ? `${list(mine)}
      <p class="tip">예상 찬성은 각 당의 노선과 법안 성격으로 추정한 값입니다. 다른 당은 상임위를 통과해 본회의에 오를 때 당론을 정하니, 법안 협조 요청은 그 전에 해 두는 게 좋습니다. 통과엔 재적의원 ${assembly.size()}명의 과반인 ${assembly.passNeed()}표가 필요합니다. ${presidency.ruling() ? '' : `대통령 쪽 당이 반대하는 법안은 거부권에 막힐 수 있습니다(재의결엔 3분의 2인 ${assembly.twoThirds()}표).`}</p>` : '<p class="small muted">계류 중인 법안이 없습니다.</p>'}

    <h3 style="margin-top:32px">다른 당·정부 법안</h3>${theirs.length ? list(theirs) + `<p class="tip">${seats ? '당론을 정하지 않으면 우리 의원들이 각자 판단해 표결합니다(자유투표). 여론과 맞는 당론은 신뢰를 올리고 적대·혐오층을 끌어오며, 노선과 맞는 당론은 충성·우호층을 굳히지만 적대·혐오층도 굳힙니다. 노선이 다른 법안에 거듭 찬성하면 지지층 비판이 나옵니다. 발의한 당과의 관계는 찬반에 따라 오르내립니다. 당론을 정해도 노선·여론과 어긋나는 법안이면 우리 의원 일부가 이탈표를 던질 수 있고, 표 단속(법안마다 한 번)으로 이탈을 줄일 수 있습니다.' : '국회 의석이 생기면 당론을 정해 표결에 참여할 수 있습니다.'}</p>` : '<p class="small muted">계류 중인 법안이 없습니다.</p>'}
      <p class="tip">${presidency.ruling() ? `우리 당이 집권 중입니다. 반대 당론 법안이 통과되면 공포와 거부권 중에서 고릅니다. 재의결선은 ${assembly.twoThirds()}표이고, 청와대 탭에서 자동 처리를 켤 수 있습니다.` : `${presidency.titleHtml()}도 수시로 정책을 발표합니다. 입장을 정하면 몇 주 뒤 여론조사로 성패가 갈립니다.`}</p>
</section>
    <section><h3>의회 활동${seats ? ` <span class="pill">${seats}석</span>` : ''}</h3>${seats ? `<div class="acts" style="margin-top:12px">${assembly.auditOpen() ? `<div class="audrow">${actBtn('audit', undefined, true)}</div>` : ''}${actBtn('bill', undefined, true)}${actBtn('question', undefined, true)}</div>
      <p class="tip">선거와 선거 사이(앞 선거에서 5분의 3쯤 지난 때) 4주간 열리는 국정감사에선 다른 당 단체장의 행정 실책을 추궁하고, 우리 단체장도 추궁받습니다. 12월엔 예산안 심사가 열립니다.</p>` : '<p class="empty">국회의원을 배출하면 법안 발의, 대정부 질문, 국정감사에 참여할 수 있습니다.</p>'}
    <h3 style="margin:28px 0 10px">최근 법안</h3>${(xs => xs.length ? voteList(xs) : '<p class="small muted">아직 표결된 법안이 없습니다.</p>')(assembly.recentBills())}</section></div></div>`;
  const rules = `<div class="card"><h2>바뀐 제도</h2>${fxs.length ? `<ul class="log">${fxs.map(f => `<li><span><b>${escapeHtml(f.n)}</b><div class="small muted">${escapeHtml(f.t)}${f.until < 1e9 ? ` | ${fdate(f.until)}까지` : ''}</div></span></li>`).join('')}</ul>` : '<p class="small muted">아직 바뀐 제도가 없습니다.</p>'}</div>`;
  // 법안 아래에 바뀐 제도
  // 맨 위: 의석 분포(접고 펼치기, 상태는 탭을 다시 그려도 유지)
  const seatd = `<details class="card seatd" data-seatd ${seatOpen ? 'open' : ''}><summary><h2>국회 의석 분포 (재적 ${LAW.totalSeats - Math.max(0, assembly.vacancies())}석${assembly.vacancies() > 0 ? ` | 공석 ${assembly.vacancies()}` : ''})</h2></summary>${hemicycle()}<p class="tip">의장석에서 바라본 배치입니다. 의석은 국회의장이 교섭단체와 협의해 정하며(국회법 제3조), 관례대로 원내 제1당은 가운데, 제2당은 오른쪽, 20석 미만 정당과 무소속은 왼쪽에 앉습니다.</p></details>`;
  return `<div class="stack">${seatd}${bills}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;align-items:start">${rules}</div></div>`;
}
// 청와대: 대통령 정보·국정 지지율 | 집권 시 거부권 처리 방식
function pPres() {
  const P = presidency, me = alive(P.person) && P.person, ne = SCHED.find(e => e.type === 'pres' && e.day >= Clock.day && !GameState.current.done[e.key]), days = Clock.day - P.since, col = partyColor(P.party), ruling = P.ruling();
  const sk = me ? me.skill : P.skill, ig = me ? me.integ : P.integ, seats = seatTotal(P.party), dl = P.last != null ? P.appr - P.last : null;
  // 국정 지지율 형편: 15% 미만 위기(촛불·탄핵 위험) | 취임 때(a0)보다 낮으면 하락세(여당 지지율도 깎임) | 아니면 안정권
  const [st, sc] = P.appr < 15 ? ['위기권', 'var(--danger)'] : P.appr < (P.a0 ?? 0) ? ['하락세', 'var(--warn)'] : ['안정권', 'var(--ok)'];
  const hero = `<div class="presbox ppan">${face(me || { name: P.name, age: 62 }, col, 112)}<div class="presinfo"><div class="small prest">${P.acting ? '대통령 권한대행' : '대한민국 대통령'}</div>
    <div class="presname">${escapeHtml(P.name)}<span class="pill"><i style="background:${col}"></i>${escapeHtml(partyName(P.party))}</span></div>
    <div class="small muted">${[!P.acting && `취임일 ${fdate(P.since)}`, P.sus?.length ? `<b class="warn">확인된 혐의: ${escapeHtml(P.sus.join(', '))}</b> (재직 중 소추 불가, 퇴임 뒤 수사 대상)` : '확인된 혐의 없음'].filter(Boolean).join(' | ')}</div>
    ${sk != null ? cstats(sk, ig) : ''}</div></div>`;
  const tiles = `<div class="ptiles">${P.acting ? '' : statTile('국정 지지율', `<span style="color:${sc}">${Math.round(P.appr)}</span><small>%</small>`, dl == null ? '지난달 조사 없음' : `<span class="${dl >= 0 ? 'ok' : 'bad'}">전월 대비 ${dl >= 0 ? '+' : ''}${dl.toFixed(1)}%p</span>`)}
    ${statTile(ruling ? '여당 의석' : `여당(${escapeHtml(partyName(P.party))}) 의석`, `${seats}<small>/ ${LAW.totalSeats}</small>`, `원내 비중 ${(seats / LAW.totalSeats * 100).toFixed(1)}%`)}
    ${statTile('다음 대선', ne ? `D-${(ne.day - Clock.day).toLocaleString()}` : '-', ne ? `${escapeHtml(ne.name)} | ${fdate(ne.day)}` : '')}</div>`;
  const chart = P.acting ? '' : `<section class="ppan apprw"><div class="pty-row"><b>국정 지지율 추이 (주별)</b><span class="small">${P.a0 != null ? `<span class="warn">┄ 취임 때 ${P.a0.toFixed(1)}%</span> | ` : ''}<b style="color:${sc}">${st} ${P.appr.toFixed(1)}%</b></span></div><div class="apprc" data-zc="appr" title="휠·두 손가락으로 확대·축소 | 끌어서 이동 | 두 번 눌러 처음으로">${apprChart()}</div></section>`;
  const foot = ruling ? `<label class="ppan presft"><span><input type="checkbox" data-vetoauto ${P.vetoAuto ? 'checked' : ''}><b>거부권 자동 처리</b></span><span class="small muted">반대 당론 법안이 3분의 2 미만으로 통과되면 즉시 행사</span></label>`
    : P.acting ? '' : `<div class="ppan presft"><span><b>영수회담</b><span class="small muted">${P.talkWhy() || '행동력 1 | 90일에 한 번'}</span></span><button class="btn sm" data-yeongsu ${P.talkWhy() ? 'disabled' : ''}>영수회담 제안</button></div>`;
  const tag = P.acting ? '<span class="pill warn">조기 대선 국면</span>' : ruling ? '<span class="pill ok">우리 당 집권</span>' : `<span class="pill"><i style="background:${col}"></i>${escapeHtml(partyName(P.party))} 집권</span>`;
  return `<div class="presgrid"><div class="card"><h2 class="rgh">대통령 ${tag}${P.acting ? '' : `<span class="pill" style="margin-left:auto">재임 <b class="num">${days.toLocaleString()}</b>일</span>`}</h2>${hero}${tiles}${chart}${foot}</div>${!P.acting ? cabCard() : ''}</div>`;
}
function fitAppr() {
  const c = document.querySelector('.apprc'); if (!c || !c.clientWidth || !c.clientHeight) return;
  const h = apprChart(Math.round(c.clientWidth), Math.round(c.clientHeight));
  if (h.startsWith('<svg')) c.innerHTML = h;
}
addEventListener('resize', () => fitAppr());
function apprChart(W = 400, H = 180) {
  const h = GameState.current.hist.filter(x => x.pa != null && x.ps === presidency.since); // 대통령이 바뀌면(since 다름) 그래프를 끊음
  if (h.length < 2) return '<p class="empty">한 주 이상 지나면 추이가 표시됩니다.</p>';
  const P = presidency, c = partyColor(P.party), pl = 40, pr = 14, pt = 30, pb = 24, pw = W - pl - pr, lo = h[0].d, hi = h.at(-1).d, [a, b] = cvView('appr', lo, hi), vis = h.filter(x => x.d >= a && x.d <= b);
  // 세로축은 20%p(낮으면 10%p) 눈금에 맞춰 올림. 취임 때 지지율(a0) 점선도 들어가게
  const top = Math.max(10, P.a0 ?? 0, ...vis.map(x => x.pa)) * 1.1, step = top <= 40 ? 10 : 20, max = Math.min(100, Math.ceil(top / step) * step);
  const X = d => pl + pw * (d - a) / Math.max(1, b - a), Y = v => pt + (H - pt - pb) * (1 - v / max);
  const grid = Array.from({ length: max / step + 1 }, (_, i) => i * step).map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--border)"/><text x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${t}%</text>`).join('');
  const [at, clip] = cvAttr('appr', a, b, lo, hi, pl, pw, H), e = h.at(-1), pts = h.map(x => `${X(x.d).toFixed(1)},${Y(x.pa).toFixed(1)}`).join(' ');
  const ref = P.a0 != null ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(P.a0)}" y2="${Y(P.a0)}" stroke="var(--warn)" stroke-dasharray="5 4" opacity=".7"/>` : '';
  const ex = X(e.d), ey = Y(e.pa), lx = clamp(ex - 26, pl, W - pr - 52); // 끝점 값 꼬리표(52px)는 그림 안에 머묾
  const end = e.d >= a && e.d <= b ? `<circle cx="${ex}" cy="${ey}" r="5" fill="${c}" stroke="var(--surface)" stroke-width="2"/><rect x="${lx}" y="${ey - 30}" width="52" height="20" rx="5" fill="var(--surface2)" stroke="${c}"/><text x="${lx + 26}" y="${ey - 16}" text-anchor="middle" font-size="12" font-weight="700" fill="${c}">${e.pa.toFixed(1)}%</text>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" ${at} role="img" aria-label="국정 지지율 주별 추이">${clip}<defs><linearGradient id="apg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>${grid}${cvXl(a, b, X, H)}${cvElec(a, b, X, pt, H - pb, W - pr)}${ref}
    <g clip-path="url(#cv-appr)"><polygon fill="url(#apg)" points="${X(h[0].d).toFixed(1)},${Y(0)} ${pts} ${X(e.d).toFixed(1)},${Y(0)}"/><polyline fill="none" stroke="${c}" stroke-width="3" points="${pts}"/></g>${end}</svg>`;
}
