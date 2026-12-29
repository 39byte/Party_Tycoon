'use strict';
// 행정: 우리 당 단체장 | 다른 당 단체장 | 지역별 소식
let admSel = null, admSide = 'P'; // 고른 지사 지역(집무실·지역 소식) | 왼쪽 목록 분류(P 우리 당, O 다른 당)
// ---------- 지방 행정 최상위 객체 ----------
// 지역별 지방 정부(region(x).local) 위에서 하는 일: 지역 정렬 | 목록 | 지방 정부 탭 화면·광역단체장 지도 | 턴 처리(우리 당 행정 자동화·다른 당 사업)
const localAdmin = {
  get regions() { return R_ADM; }, // 행정구역 표준 순서
  get ours() { return this.regions.filter(r => r.govParty === 'P').map(r => r.k); }, // 우리 당 단체장 지역
  get others() { return this.regions.filter(r => r.govParty && r.govParty !== 'P').map(r => r.k); }, // 다른 당·무소속 단체장 지역
  // 행정 사업 자동화(턴을 끝낼 때): 순회 순서는 지역 순서
  autoRun() {
    const govs = opsKs().filter(autoOn), out = [], recent = k => region(k).local.recentNews();
    for (const k of govs) {
      const c = 0.4 + region(k).local.skill / 200; // 판단이 맞을 확률: 역량 40 → 60%, 80 → 80%. 맞으면 진짜 문제는 짚고 헛짚을 소식은 거름
      for (const x of recent(k).reverse()) {
        if (desOf(k).length >= desMax) break;
        if (x.aj || x.done || x.des || !issueHint(x)?.pj) continue;
        x.aj = 1; // 한 소식은 한 번만 판단
        if ((random() < c) === !!x.r) new RegionNews(x.id).designate();
      }
    }
    const bads = {}; for (const k of govs) bads[k] = recent(k).map(y => issueHint(y)?.bad).filter(Boolean);
    for (const x of allNews().filter(y => y.des)) {
      if (!autoOn(x.k)) continue; // 자동화를 끈 지역의 현안은 사용자가 직접 지정한 것
      const pj = issueHint(x)?.pj;
      if (GameState.current.aap >= 1 && region(x).govParty === 'P' && pj && !govCd(x.k, pj) && !bads[x.k].includes(PJC[pj])) out.push(region(x).local.run(pj, true));
    }
    // 남는 행정 행동력: 행정 지지도 낮은 지역부터, 효용으로 고른 분야(지역마다 분야당 한 턴에 한 건, 그 분야 첫 세부 사업)
    const catCd = (k, c) => GOV_PROJ.some(p => p.c === c && govCd(k, p.k));
    // 분야 효용: 다른 당 지사와 같은 Jeff 가중치(L.admJ, 없으면 Logic.admU). 특징은 그 분야 첫 세부 사업의 성공률 | 수요·공급 | 지사 특기·성향
    const govU = (k, c) => { const g = region(k).local, ap = g.apt, x = { c, p: clamp(PJ_BASE[c][0] + g.pjAdj(GOV_PROJ.find(p => p.c === c).k), 0.05, 0.95), up: PJ_BASE[c][1], dn: PJ_BASE[c][2], dm: demMulK(k, c), a: ap?.apt?.[c] || 0, st: ap?.st || 0 };
      return Logic.admJ(x) ?? Logic.admU(x.p, x.up, x.dn, x.dm, x.a, x.st, c); };
    const autoCat = k => { const cs = Logic.PJ_CATS.filter(c => !catCd(k, c) && !bads[k].includes(c)); return cs.length ? cs[Logic.softPick(cs.map(c => govU(k, c)), random())] : null; };
    while (GameState.current.aap >= 1) {
      const c = govs.map(k => [k, autoCat(k)]).filter(c => c[1]).map(([k, c]) => [k, GOV_PROJ.find(p => p.c === c).k]).sort((a, b) => region(a[0]).ops - region(b[0]).ops)[0];
      if (!c) break;
      out.push(region(c[0]).local.run(c[1], true));
    }
    PlayerStanding.trust = clamp(PlayerStanding.trust, 0, 100); PlayerStanding.fame = clamp(PlayerStanding.fame, 0, 100);
    out.forEach(r => addLog(`[${region(r).n} 행정·자동] ${r.msg}`, r.ok ? 'ok' : 'bad'));
    if (out.length) toast(`${out.length}건 중 ${out.filter(r => r.ok).length}건 성공`, out.every(r => r.ok) ? 'ok' : out.some(r => r.ok) ? '' : 'bad', "행정 사업 자동 진행 결과");
  },
  // 다른 당 지사: 턴마다 40% 확률로 사업 한 건
  rivalRun() { for (const k of rgovKs()) if (random() < 0.4) region(k).local.autoRun(); },
  // 지방 정부 탭 맨 위 토글: 시·도마다 단체장 당 색으로 칠한 지도
  map() {
    const col = k => region(k).govParty ? (region(k).govParty === 'O' ? '#64748B' : partyColor(region(k).govParty)) : 'var(--land)', name = k => region(k).govParty ? partyName(region(k).govParty) : '공석';
    const legend = ['P', ...TR_IDS, 'O'].filter(id => govCount(id)).map(id => `<span><i style="background:${party(id).faceColor}"></i>${escapeHtml(partyName(id))} <b class="num">${govCount(id)}</b>곳</span>`).join('');
    // 토글을 펼쳤을 때만 지도를 그림(접혀 있으면 빈 칸)
    return `<details class="card seatd" data-gmapd style="margin-bottom:14px" ${gmapOpen ? 'open' : ''}><summary><h2>광역단체장 지도</h2></summary>${gmapOpen ? `<div class="gmap">${ART.map({ fill: col, aria: k => `${region(k).n}: ${name(k)}` })}</div><div class="legend" style="justify-content:center;margin-top:10px">${legend}</div>` : ''}</details>`;
  },
  // 지방 정부 탭 화면
  tab() {
    const govs = this.ours, others = this.others;
    const meter = (o, c) => new Meter('<span class="small">행정 지지도</span>', new Bar(o, c), `<b class="small num">${Math.round(o)}</b>`);
    if (admSide === 'P' ? !govs.length : !others.length) admSide = govs.length ? 'P' : 'O';
    const sel = admSel && region(admSel).govParty ? admSel : govs[0] || others[0] || this.regions[0].k;
    // 왼쪽: 지사 목록(우리 당 | 다른 당 분류), 누르면 가운데에 그 지역
    const dot = x => rUnread(x) ? ' <i class="dot" aria-hidden="true"></i><span class="sr">(새 소식)</span>' : '';
    const tile = (x, inner, extra = '') => `<li><button class="admtile${x === sel ? ' on' : ''}${x !== sel && rUnread(x) ? ' new' : ''}" data-admsel="${x}" aria-pressed="${x === sel}">${inner}</button>${extra}</li>`;
    const faceButton = (key, p, c, n) => p ? `<button class="facebtn admface" data-pinfo="${key}" aria-label="${escapeHtml(n)} 정보 보기" title="인물 정보">${face(p, c, 40)}</button>` : `<span class="admface">${face({ name: n }, c, 40)}</span>`;
    const pTile = x => tile(x, `<span class="who"><span class="facesp"></span><span class="gt"><span class="small muted">${region(x).title}${desOf(x).length ? ` | 현안 ${desOf(x).length}` : ''}</span><b>${escapeHtml(govName(x))}${dot(x)}</b></span></span>${meter(region(x).ops)}`,
      faceButton(`g${x}`, region(x).chief, party('P').color, govName(x)) + `<label class="sw admauto admk">자동<input type="checkbox" role="switch" data-autok="${x}" aria-label="${escapeHtml(govName(x))} 행정 자동화" ${autoOn(x) ? 'checked' : ''}></label>`);
    const oTile = x => { const g = region(x), n = govName(x); return tile(x, `<span class="who"><span class="facesp"></span><span class="gt"><span class="small muted">${region(x).title} | ${escapeHtml(partyName(g.govParty))}</span><b>${escapeHtml(n)}${dot(x)}</b></span></span>${meter(g.ops, partyColor(g.govParty))}`, faceButton(`f${g.chief?.id}`, govFig(x), partyColor(g.govParty), n)); };
    const side = `<div class="card admside"><div class="filters chips" role="group" aria-label="광역단체장 분류">${[['P', '우리 당', govs.length], ['O', '다른 당', others.length]].map(([x, n, c]) => `<button class="btn${admSide === x ? ' pri' : ''}" data-admside="${x}" aria-pressed="${admSide === x}" ${c ? '' : 'disabled'}>${n} ${c}</button>`).join('')}${govs.length ? `<label class="sw small admauto">전체 자동화<input type="checkbox" role="switch" data-autogov ${govs.every(autoOn) ? 'checked' : ''}></label>` : ''}</div>
      ${(admSide === 'P' ? govs : others).length ? `<ul class="admlist follow">${admSide === 'P' ? govs.map(pTile).join('') : others.map(oTile).join('')}</ul>` : '<p class="small muted">광역단체장이 없습니다.</p>'}<button class="admnew" data-admnew hidden aria-label="새 소식이 나온 지역으로 스크롤" title="새 소식이 나온 지역 보기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12l7 7 7-7"/></svg></button></div>`;
    // 가운데: 고른 지역의 집무실(단체장·행정 지지도·행동) + 우리 당 지역 정보 + 사업별 수요·공급 + 그 지역 현안
    const mineK = region(sel).govParty === 'P', col = mineK ? party('P').color : region(sel).govParty ? partyColor(region(sel).govParty) : 'var(--other)';
    const blockedReason = mineK && blockReason('govern', sel);
    const info = `<p class="small admfac">우리 당 지역 지지율 <b class="num">${region(sel).pub().toFixed(1)}%</b> | 당원 <b class="num">${region(sel).members.toLocaleString()}</b>명${region(sel).gact ? ' | <b class="warn">권한대행 체제</b>' : ''}</p>`;
    // 분야(대분류)별 수요·공급: 수치 없이 5단계만(dsLv)
    const demandSupplyHtml = `<h3 class="dsh">사업별 수요·공급${mineK ? `<button class="btn pri sm nowrap" data-act="govern" data-k="${sel}" title="역점사업 | 행정 행동력 1" ${blockedReason ? 'disabled' : ''}>행정 사업</button>` : ''}</h3>${blockedReason ? `<p class="small warn" style="margin:4px 0 0">${escapeHtml(blockedReason)}</p>` : ''}<div class="pjds">${Object.keys(PJ_D).map(c => `<div><span>${PJ_N[c]}</span><b class="dsc ds${dsLv(sel, c)}">${Logic.DS_LV[dsLv(sel, c)]}</b></div>`).join('')}</div>`;
    const iss = desOf(sel).sort((a, b) => b.d - a.d);
    const issBtns = x => `${mineK ? `<button class="btn" data-act="govern" data-k="${x.k}" title="역점사업 | 행정 행동력 1" ${blockedReason ? 'disabled' : ''}>행정 사업</button>` : ''}<button class="btn" data-des="${x.id}">해제</button>`;
    const center = `<div class="card admcity"><h2>${region(sel).n} <span class="small muted">${region(sel).title}</span></h2>${info}${demandSupplyHtml}
      <h3 style="margin-top:18px">지역 현안 <span class="pill">${iss.length}/${desMax}건</span></h3>
      <div class="isswrap">${iss.length ? `<ul class="log">${iss.map(x => `<li><span style="flex:1">${escapeHtml(shortT(x))}<div class="small muted">${fdate(x.d)} 보도 | ${Math.max(1, Math.ceil((x.d + 35 - Clock.day) / TURN))}턴 남음</div></span><span class="negcell">${issBtns(x)}</span></li>`).join('')}</ul>` : `<p class="small muted">지정한 현안이 없습니다. ${mineK ? `지역 소식에서 '현안 지정'을 눌러 담으세요(지역당 ${desMax}건).` : '현안 지정은 우리 당 단체장이 있는 지역에서만 할 수 있습니다.'}</p>`}</div></div>`;
    if (rOpen?.k !== sel) { if (rOpen) region(rOpen.k).news.forEach(x => delete x.n); rOpen = { k: sel }; } // 다른 지역으로 옮기면 앞 지역의 NEW를 끔(열어 둔 동안은 유지)
    region(sel).seen = Clock.day; // 지역 소식을 열면 읽음
    const items = region(sel).local.news.slice(-20).reverse();
    // 좌: 지사 목록 | 가운데: 고른 지역 | 우: 지역 소식. 좁으면 위아래로 쌓임
    return `${this.map()}<div class="admgrid">${side}${center}<div class="card follow admnews"><h2>${region(sel).n} 지역 소식<span class="h2r"><button class="btn sm" data-ralert>알림 설정</button></span></h2>
      ${items.length ? `<ul class="log rnlog">${items.map(x => `<li><div class="rnh"><time>${fdate(x.d)}</time>${new RegionNews(x.id).button()}</div><span>${rNew(x) ? '<span class="pill ok">NEW</span> ' : ''}${escapeHtml(x.t)}${x.v ? ' <span class="pill warn">화제</span>' : ''}</span></li>`).join('')}</ul>` : '<p class="empty">아직 이 지역 소식이 없습니다. 턴이 지나면 쌓입니다.</p>'}</div></div>`;
  },
};
// 교섭: 정당 | 원내 의원 | 원외 인사
const pNeg = () => negCard();
let gmapOpen = false; // 광역단체장 지도를 펼쳤는지
// 큰 일정은 화면 맨 위 띠로: [꼬리표, 내용, 이동할 탭, 강조]
function bannerItems() {
  const out = [], ne = nextElection(), camps = Calendar.camps();
  for (const c of camps) if (inCampaign(c)) out.push(['선거', `${c.name} 공식 선거운동기간 | 투표일 D-${c.day - Clock.day}`, 'elec', 'hot']);
  if (ne && !out.length && ne.day - Clock.day <= 30) out.push(['선거', `${ne.name} D-${ne.day - Clock.day}`, 'elec', 'hot']);
  if (GameState.current.phase === 'reg') {
    for (const c of camps) { const dl = c.day - LAW.regDeadline[c.type] - Clock.day; if (!Election.filing(c) && dl >= 0) out.push(['공천', `${c.name} 공천 기간 | 후보 등록 마감 D-${dl}`, 'elec', dl <= 14 ? 'warn' : '']); }
    for (const e of SCHED) { const st = e.day - LAW.nomDays - Clock.day; if (st > 0 && st <= 14 && !GameState.current.done[e.key]) out.push(['공천', `${e.name} 공천 시작 D-${st}`, 'elec', '']); }
  }
  const regs = Calendar.byes().filter(ByElection.openForMe), soon = Calendar.byes().filter(b => !b.on && b.day - ByElection.nomDays(b) - Clock.day <= 14), vote = Calendar.byes().filter(b => !b.with && b.on && Clock.day > ByElection.regDay(b) && b.day - Clock.day <= 30);
  const bn = xs => xs.length === 1 ? ByElection.label(xs[0]).replace(' 보궐선거', '') + ' ' : '', cnt = xs => xs.length > 1 ? `${xs.length}곳 ` : '';
  if (regs.length) { const dl = Math.min(...regs.map(b => ByElection.regDay(b) - Clock.day)); out.push(['보궐', `${bn(regs)}보궐선거 ${cnt(regs)}후보 등록 마감 D-${dl}${regs.length > 1 ? '(가장 빠른 곳)' : ''}`, 'elec', dl <= 14 ? 'warn' : '']); }
  if (soon.length) out.push(['보궐', `${bn(soon)}보궐선거 ${cnt(soon)}공천 시작 D-${Math.min(...soon.map(b => b.day - ByElection.nomDays(b) - Clock.day))}`, 'elec', '']);
  if (vote.length) out.push(['보궐', `${bn(vote)}보궐선거 ${cnt(vote)}투표일 D-${Math.min(...vote.map(b => b.day - Clock.day))}`, 'elec', '']);
  if (presidency.ruling() && !presidency.acting && CAB.some(c => !presidency.member(c.k))) out.push(['내각', `내각 공석 ${CAB.filter(c => !presidency.member(c.k)).length}자리 | 청와대 탭에서 지명하세요`, 'pres', 'warn']);
  if (presidency.trial) out.push(['탄핵', '헌법재판소 대통령 탄핵심판 진행 중', 'office', 'warn']);
  else if (presidency.acting) out.push(['정국', `${presidency.title()} 체제 | 조기 대선 국면`, 'elec', 'warn']);
  if (seatTotal('P') && assembly.auditOpen()) out.push(['국회', `국정감사 기간 | ${fdate(assembly.auditWindow()[1] - 1)}까지`, 'office', '']);
  if (GameState.current.phase === 'prep' && LAW.prepDays - Clock.day <= 45) out.push(['창당', `창당 기한 D-${Math.max(0, LAW.prepDays - Clock.day)}`, 'home', 'warn']);
  return out;
}
function renderBanner() {
  const h = bannerItems().map(([tag, t, go, cls, fo]) => `<button class="bn ${cls}" data-bgo="${go}"${fo ? ` data-bfo="${fo}"` : ''}><b>${tag}</b><span>${escapeHtml(t)}</span></button>`).join('');
  const el = $('#banner'); if (el.bannerHtml === h) return; // 매 틱 다시 그리지 않음(클릭 씹힘 방지)
  el.bannerHtml = h; el.innerHTML = h; el.hidden = !h;
  el.querySelectorAll('[data-bgo]').forEach(b => b.onclick = () => { currentTab = b.dataset.bgo; Sound.sfx('click'); renderAll();
    const f = b.dataset.bfo && $(`main ${b.dataset.bfo}`); if (f) { f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); } }); // 이슈 배너: 현장 방문 버튼으로
}
const LAWS = [
  ['헌법 제49조', '국회는 헌법 또는 법률에 특별한 규정이 없는 한 재적의원 과반수의 출석과 출석의원 과반수의 찬성으로 의결한다.'],
  ['헌법 제53조', '대통령이 재의를 요구한 법률안은 재적의원 과반수의 출석과 출석의원 3분의 2 이상의 찬성으로 다시 의결하면 법률로 확정된다.'],
  ['헌법 제65조', '대통령 탄핵소추는 재적의원 과반수의 발의와 재적의원 3분의 2 이상의 찬성이 있어야 한다.'],
  ['헌법 제8조', '정당 설립은 자유이며 복수정당제는 보장된다. 목적·활동이 민주적 기본질서에 위배되면 헌법재판소 심판으로 해산된다.'],
  ['정당법 제6조', '창당준비위원회는 중앙당 200명 이상, 시·도당 100명 이상의 발기인으로 구성한다.'],
  ['정당법 제8조', '창당준비위원회는 결성신고일부터 6개월 안에 등록신청을 해야 하며, 하지 않으면 소멸한 것으로 본다.'],
  ['정당법 제17조·제18조', '정당은 5개 이상의 시·도당을 가져야 하고, 시·도당은 1,000명 이상의 당원을 가져야 한다.'],
  ['정당법 제22조·제23조', '만 16세 이상 국민은 당원이 될 수 있다(18세 미만은 법정대리인 동의). 공무원·교원 등 일부는 제외.'],
  ['정당법 제41조', '이미 등록된 정당의 명칭과 뚜렷이 구별되지 않는 명칭은 쓸 수 없다.'],
  ['정당법 제42조', '누구든지 두 개 이상 정당의 당원이 될 수 없다.'],
  ['정당법 제44조', '법정 요건을 갖추지 못하거나, 최근 4년간 임기만료에 의한 국회의원선거·지방선거 등에 참여하지 않으면 등록이 취소된다. (득표율 2% 미만 취소 조항은 2014년 위헌 결정)'],
  ['정당법 제38조', '보조금 배분 대상 정당은 정책연구소를 설치·운영해야 한다.'],
  ['정치자금법 제11조·제12조', '후원인은 연간 2,000만원까지 기부할 수 있다. 중앙당후원회 연간 모금한도는 50억원, 후보를 추천한 선거가 있는 해에는 2배(제13조).'],
  ['정치자금법 제25조~제28조', '경상보조금 총액은 선거권자 수 × 보조금 계상단가이며 분기별로 지급한다. 교섭단체 정당 50% 균등, 5석 이상 5%, 득표율 2% 이상 2%, 나머지는 의석·득표 비율. 선거가 있는 해에는 같은 금액의 선거보조금을 추가로 준다. 지역구 여성 30% 이상 추천 정당에는 여성추천보조금. 경상보조금 중 정책연구소 30%·시·도당 10%·여성정치발전 10%·청년정치발전 5% 이상을 배분해야 한다(제28조).'],
  ['정치자금법 제31조·제45조', '외국인, 국내외 법인·단체는 정치자금을 기부할 수 없다. 위반 시 형사처벌.'],
  ['공직선거법 제16조', '대통령 피선거권: 만 40세 이상, 5년 이상 국내 거주. 국회의원·지방선거: 만 18세 이상.'],
  ['공직선거법 제34조', '선거일: 대통령 임기만료 전 70일, 국회의원 50일, 지방선거 30일 이후 첫 번째 수요일.'],
  ['공직선거법 제33조·제59조', '선거기간은 대통령선거 23일, 국회의원·지방선거 14일. 선거운동은 선거기간에만 가능하나 인터넷·문자 등은 상시 허용.'],
  ['공직선거법 제53조 | 헌법 제83조 | 국회법 제29조', '현직 국회의원은 의원직을 유지한 채 총선·대선에 나갈 수 있습니다(사직 의무는 지방자치단체장 선거 출마에만 있음). 낙선하면 의원직 그대로, 대통령에 당선되면 겸직 금지로 의원직을 잃고 비례대표는 명부 차순위가 승계합니다. 반대로 광역단체장이 총선·대선·보궐선거에 나가려면 사직해야 합니다(총선·대선 선거일 90일 전, 보궐 30일 전. 게임은 후보 등록 때 사직으로 단순화). 단체장이 물러나면 권한대행 체제가 되고 보궐선거를 치릅니다.'],
  ['공직선거법 제35조·제201조·제203조', '지역구 의원직이 비면 그 자리는 공석이 되고 보궐선거를 4월 첫 수요일에 치릅니다. 지방선거·대선의 후보 등록 전에 사유가 확정되면 그 선거와 같은 날 치르고(투표율도 그 선거 수준), 임기 만료까지 6개월 미만이면 하지 않을 수 있어 총선까지 공석입니다. 단독 실시 보궐선거는 투표율이 낮습니다(최근 35~45%).'],
  ['공직선거법 제192조·제200조', '의원직 상실 사유는 형 확정(피선거권 상실)·사퇴·비례대표의 스스로 탈당 등입니다. 제명은 퇴직 사유가 아닙니다. 비례대표 궐원은 명부 차순위가 승계하지만 선거범죄 당선무효는 승계되지 않습니다.'],
  ['공직선거법 제47조·제52조', '비례대표 후보의 50% 이상을 여성으로, 홀수 순번은 여성으로 추천해야 하며 위반 시 등록무효. 지역구는 여성 30% 이상 추천 노력.'],
  ['공직선거법 제56조·제57조', '기탁금: 대통령 3억, 지역구 국회의원 1,500만, 비례 500만, 시·도지사 5,000만(청년 후보 감액). 득표율 15% 이상 전액, 10% 이상 절반 반환.'],
  ['공직선거법 제122조의2', '선거비용 보전: 득표율 15% 이상 전액, 10~15% 절반. 비례대표는 당선인이 있으면 전액.'],
  ['공직선거법 제108조', '선거일 전 6일부터 투표 마감 시각까지 여론조사 결과 공표 금지.'],
  ['공직선거법 제113조·제254조', '후보자·정당의 기부행위 금지, 선거운동기간 전 선거운동(사전선거운동) 금지.'],
  ['공직선거법 제189조', '비례대표 46석은 준연동형으로 배분: 득표율 3% 이상 또는 지역구 5석 이상 정당이 대상. 연동배분의석 = ((300 − 무소속 등 당선인 수) × 득표비율 − 지역구 당선인 수) ÷ 2.'],
  ['공직선거법 제264조·제268조', '당선인이 선거범죄로 징역 또는 100만원 이상 벌금형을 받으면 당선무효. 선거범죄 공소시효는 선거일 후 6개월.'],
  ['정당법 제33조', '정당이 소속 국회의원을 제명하려면 당헌이 정하는 절차를 거치는 것 외에 소속 국회의원 전원의 2분의 1 이상이 찬성해야 한다.'],
  ['공직선거법 제192조 제4항', '비례대표국회의원·비례대표시·도의원이 소속 정당의 합당·해산 또는 제명 외의 사유로 당적을 이탈·변경하거나 둘 이상의 당적을 가지면 퇴직된다. 제명은 퇴직 사유가 아니며, 지역구 의원과 단체장은 당적이 바뀌어도 직을 유지한다.'],
  ['국회법 제33조', '20명 이상의 소속 의원을 가진 정당은 교섭단체가 된다.'],
];
// 법령집: 법률별 편(헌법·정당법…)으로 묶고 조문 번호 순. 왼쪽 목차, 오른쪽 책 지면
function pLaw() {
  const chs = [];
  for (const [t, d] of LAWS) {
    const name = t.slice(0, t.indexOf(' 제')), no = t.slice(name.length + 1);
    let ch = chs.find(c => c.name === name); if (!ch) chs.push(ch = { name, arts: [] });
    ch.arts.push({ no, d, n: parseInt(no.slice(1)) });
  }
  chs.forEach(c => c.arts.sort((a, b) => a.n - b.n));
  return `<div class="lawbook">
    <div class="lawtoc" role="navigation" aria-label="법령 목차"><b>목차</b><ol>${chs.map((c, i) => `<li><a href="#lawch-${i}">${c.name}<span class="num">${c.arts.length}</span></a></li>`).join('')}</ol></div>
    <article class="lawpage">
      <header class="lawhead"><div class="lawkicker">정당 키우기 | 법령집</div><h2>게임에 반영된 법령</h2>
        <p>2026년 기준 현행법을 게임용으로 요약했습니다. 일부 수치(선거권자 수, 보조금 계상단가, 선거비용제한액, 지역 성향)는 근사치이며 실제 조문과 다를 수 있습니다.</p></header>
      ${chs.map((c, i) => `<section class="lawch" id="lawch-${i}"><h3><span>제${i + 1}편</span>${c.name}</h3>
        ${c.arts.map(a => `<div class="art"><div class="artno">${a.no}</div><p>${a.d}</p></div>`).join('')}</section>`).join('')}
      <footer class="lawfoot">끝</footer>
    </article></div>`;
}
// 소식: 턴별로 브리핑·헤드라인·국회·청와대·지방 정부 동향·우리 당 기록을 모아 봄
let feedF = 'all', feedN = 12;
const FEED_F = [['all', '전체'], ['news', '헤드라인'], ['local', '지역별 소식'], ...Object.entries(WIRE_C), ['mine', '우리 당 기록']];
// 지역별 소식: 모든 지역의 소식을 지방 정부 탭과 같은 기본 지역 순서(R_ADM)로, 지역마다 묶어 최근 20건씩
function localNewsFeed() {
  const secs = R_ADM.filter(r => r.local.news.length).map(r => `<section class="card" style="margin-top:14px"><h2>${r.n} <span class="small muted">${r.title}</span></h2><ul class="log rnlog">${[...r.local.news].slice(-20).reverse().map(x => `<li><div class="rnh"><time>${fdate(x.d)}</time>${new RegionNews(x.id).button()}</div><span>${rNew(x) ? '<span class="pill ok">NEW</span> ' : ''}${escapeHtml(x.t)}${x.v ? ' <span class="pill warn">화제</span>' : ''}</span></li>`).join('')}</ul></section>`);
  return secs.join('') || '<div class="card" style="margin-top:14px"><p class="empty">아직 지역 소식이 없습니다.</p></div>';
}
function pLog() {
  const wk = d => Math.floor(d / TURN) + 1, cur = turnNo(), W = {}, get = k => (W[k] ??= { k, logs: [], wire: [] });
  get(cur);
  for (const b of GameState.current.briefs) get(wk(b.d)).b = b;
  for (const l of GameState.current.log) get(wk(l.d)).logs.push(l);
  for (const x of press.items()) get(wk(x.d)).wire.push(x);
  for (const [k, hs] of Object.entries(press.headWeeks(wk))) get(+k).news = hs;
  const on = f => feedF === 'all' || feedF === f, timed = (ls, cls) => `<ul class="log">${[...ls].reverse().map(l => `<li class="${cls ? l.c : ''}"><time>${fdate(l.d)}</time><span>${escapeHtml(l.t)}</span></li>`).join('')}</ul>`;
  const card = w => {
    const b = w.b, news = w.news || [], parts = [];
    if (feedF === 'all' && b) parts.push(briefPills(b));
    if (on('news') && news.length) parts.push(`<h3 style="margin-top:12px">헤드라인</h3>${newsList(news)}`);
    for (const [c, n] of Object.entries(WIRE_C)) { // 법안 진행(ref 있는 국회 소식)이 먼저
      const all = w.wire.filter(x => x.c === c), ns = c === 'hall' ? all.filter(x => x.ref != null).map(x => x.t) : [], ws = c === 'hall' ? all.filter(x => x.ref == null) : all;
      if (on(c) && (ws.length || ns.length)) parts.push(`<h3 style="margin-top:12px">${n} 소식</h3>${ns.length ? noteList(ns) : ''}${ws.length ? timed(ws) : ''}`);
    }
    if (on('mine') && w.logs.length) parts.push(`<h3 style="margin-top:12px">우리 당 기록</h3>${timed(w.logs, true)}`);
    return parts.length ? `<section class="card" style="margin-top:14px"><h2>${w.k}턴 <span class="small muted">${fdate((w.k - 1) * TURN)}</span>${w.k === cur ? ' <span class="pill">이번 턴</span>' : ''}</h2>${parts.join('')}</section>` : '';
  };
  const cards = Object.values(W).sort((a, b) => b.k - a.k).map(card).filter(Boolean);
  const cnt = { news: GameState.current.outlets.reduce((a, o) => a + o.head.length, 0), local: allNews().length, mine: GameState.current.log.length, ...Object.fromEntries(Object.keys(WIRE_C).map(c => [c, press.list(c).length])) }; // 분류 칩의 개수 배지(언론사에 남아 있는 소식 수)
  return `<div class="card"><h2>소식</h2><p class="tip">턴마다 브리핑, 헤드라인, 국회·청와대·지방 정부·지역·논란·의혹 소식, 우리 당 기록을 모았습니다. 지방 정부에는 직접·자동화로 펼친 행정 사업과 후속 보도, 단체장 직무 평가가, 지역 소식에는 지역에서 터진 사고·의혹과 화제가 된 소식이 모입니다. 지난 헤드라인을 이어 보면 민심의 흐름이 보입니다.</p>
    <div class="filters chips" role="group" aria-label="언론 분류">${FEED_F.map(([k, n]) => `<button class="btn${feedF === k ? ' pri' : ''}" data-feed="${k}" aria-pressed="${feedF === k}">${n}${cnt[k] != null ? ` <b class="num">${cnt[k]}</b>` : ''}</button>`).join('')}</div></div>
    ${GameState.current.stand.length ? `<section class="card" style="margin-top:14px"><h2>입장 대기 <span class="small muted">${GameState.current.stand.length}건</span></h2><p class="tip">미뤄 둔 발표입니다. 기한 턴이 끝날 때까지 입장을 안 내면 '입장 없음'으로 처리됩니다.</p><ul class="log">${GameState.current.stand.map((x, i) => `<li><time>${fdate(x.turn ? (x.turn - 1) * TURN : Clock.day)}</time><span>${x.kind === 'pol' ? '대통령 정책 발표' : `${region(x).n} 지사 역점사업`}: <b>${escapeHtml(x.t)}</b> <span class="small muted">${x.turn + STAND_TURNS - 1}턴까지</span></span> <button class="btn pri" data-stand="${i}">입장 정하기</button></li>`).join('')}</ul></section>` : ''}
    ${feedF === 'local' ? localNewsFeed() : cards.slice(0, feedN).join('') || '<div class="card" style="margin-top:14px"><p class="empty">아직 소식이 없습니다.</p></div>'}
    ${feedF !== 'local' && cards.length > feedN ?`<button class="btn" data-feedmore="1" style="margin-top:14px;width:100%">이전 소식 더 보기 (${cards.length - feedN}턴 남음)</button>` : ''}`;
}
// 원내 의원·원외 인사 교섭 창: 대상 소개(intro) 아래 제안 목록. reason이 있으면 모두 막힘
function dealModal(target, title, intro, deals, reason) {
  ScreenRequests.openModal({
    title, wide: true,
    html: `${intro}
      <p class="small muted">협상가: ${escapeHtml(player().name)} 대표 (역량 ${player().skill})</p>
      ${reason ? `<p class="warn small">${reason}</p>` : ''}
      <div class="choices">${deals.map((x, i) => `<button class="btn" data-deal="${i}" ${reason || GameState.current.money < dCost(x.c) ? 'disabled' : ''}>${x.t} | ${formatWon(dCost(x.c))}<small>${x.d}<br>${oddsHTML(negOdds(x.k, target.party, target))}</small></button>`).join('')}</div>`,
    buttons: [{ t: '닫기' }],
    onOpen: el => el.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => { const x = deals[+b.dataset.deal]; negotiate('neg:' + target.id, x.c, negOdds(x.k, target.party, target), x.win, x.lose, target); }),
  });
}
// t: 발표된 계층 비중(생략하면 그 당 전국 조사)
const tierBar = (id, t = GameState.current.pub.tier.nat[id]) => { const txt = Logic.TIERS.map((n, i) => `${n} ${Math.round(t[i] * 100)}`).join(' | ');
  return `<div class="tierw"><div class="tierbar" role="img" tabindex="0" aria-label="지지층 ${txt}">${t.map((x, i) => `<i style="width:${x * 100}%;background:${TIER_C[i]}"></i>`).join('')}</div><span class="tipbox" aria-hidden="true">${txt}</span></div>`; };
const relBar = r => new Meter(Bar.rel(r), `<span class="small">${REL_N(r)}</span>`);
let negF = 'all', outF = 'all', mpPage = 0, outPage = 0;
const NEG_PER = 5; // 교섭 탭 인물 한 쪽에 5명
// 한 쪽 분량만 잘라 주고 쪽 번호가 범위를 넘으면 마지막 쪽으로
const negPage = (xs, p) => { const n = Math.max(1, Math.ceil(xs.length / NEG_PER)), q = Math.min(p, n - 1); return [xs.slice(q * NEG_PER, (q + 1) * NEG_PER), q, n]; };
// 교섭 버튼: 턴 진행 중·행동력 소진·재교섭 대기면 비활성. 대기 중이면 남은 턴을 버튼에 표시
// 별: 목록 맨 앞으로 올리고, 이 상대와 다시 교섭할 수 있게 되면 주간 브리핑에서 알림
const freshPill = cdk => fresh.includes(cdk) ? ' <span class="pill ok">다시 가능</span>' : '';
const favBtn = (cdk, who) => { const on = !!GameState.current.watch[cdk]; return `<button class="ib fav" data-watch="${cdk}" aria-pressed="${on}" aria-label="${escapeHtml(who)} 관심 목록" title="${on ? '관심 목록에서 빼기' : '관심 목록에 담기(교섭 재개 알림)'}">${icon('i-star')}</button>`; };
// noFav: 별(관심 목록)은 따로 둠(정당 탭은 당 이름 옆)
const negBtn = (attr, cdk, who, pillOut, noFav) => { const w = negWhy(cdk);
  return `<div class="negcell">${pillOut ? '' : freshPill(cdk).trim()}<button class="btn" ${attr} ${w ? `disabled title="${w}"` : ''}>${/턴 후/.test(w) ? w.replace(' 다시 가능', '') : '교섭'}</button>${noFav ? '' : favBtn(cdk, who)}</div>`; };
const talkCnt = m => { const n = m.talkN ?? m.talk?.length ?? 0; return n ? `<span class="tcnt" title="나눈 대화 ${n}번">${n}</span>` : ''; };
const mpRow = m => `<tr><td>${new PersonHeader(faceBtn('m' + m.id, m, partyColor(m.party)), escapeHtml(m.name) + talkCnt(m) + freshPill('neg:' + m.id), [`${escapeHtml(party(m.party).label)} | ${region(m).n}`], 'b')}</td><td class="rel">${relBar(m.rel)}</td><td>${negBtn(`data-negmp="${m.id}"`, 'neg:' + m.id, m.name + ' 의원', true)}</td></tr>`;
const outRow = m => `<tr><td><div class="who">${faceBtn('o' + m.id, m, m.party ? partyColor(m.party) : '#64748B')}<div><b>${escapeHtml(m.name)}</b>${talkCnt(m)}${freshPill('neg:' + m.id)}<div class="small muted" title="인지도 ${Math.round(m.fame)}">${m.party ? escapeHtml(party(m.party).name) : '무당적'} | ${escapeHtml(m.title)} | ${region(m).n}</div></div></div></td><td class="rel">${relBar(m.rel)}</td><td>${negBtn(`data-negout="${m.id}"`, 'neg:' + m.id, m.name + ' ' + m.title, true)}</td></tr>`;
const personTbl = (rows, empty) => rows.length ? `<div class="tblwrap ppl"><table><thead><tr><th>인물</th><th>개인 친분</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<p class="empty">${empty}</p>`;
function negCard() {
  if (GameState.current.phase !== 'reg') return `<div class="card"><h2>교섭</h2><p class="small muted">정식 정당으로 등록하면 다른 정당·의원·원외 인사와 교섭할 수 있습니다.</p></div>`;
  // 별(관심)을 켠 정당은 맨 왼쪽, 인물은 맨 위로. 같은 묶음 안에선 원래 순서
  const live = liveMPs(), star = k => GameState.current.watch[k] ? 0 : 1;
  // 인물: 별 켠 사람 먼저(원래 순서), 나머지는 친분 높은 순 → 대화 많은 순
  const tn = m => m.talkN ?? m.talk?.length ?? 0, byStarP = (a, key) => [...a].sort((x, y) => star(key(x)) - star(key(y)) || y.rel - x.rel || tn(y) - tn(x));
  const mps = byStarP(live.filter(m => negF === 'all' || m.party === negF).sort((a, b) => a.party.localeCompare(b.party)), m => 'neg:' + m.id), outs = byStarP(outList().filter(m => m.neg && (outF === 'all' || (m.party || 'O') === outF)), m => 'neg:' + m.id);
  const ff = [['all', '전체'], ['A', party('A').name], ['B', party('B').name], ['C', party('C').name], ['D', party('D').name], ['O', '무소속']];
  // 맨 위: (i) 설명 | 교섭 불가 사유 한 줄(별도 카드 없이 그림 띠 바로 아래)
  const head = `<div class="negbar"><span class="small muted">교섭 안내</span>
    ${infoTip(`<p class="tip">협상가: ${escapeHtml(player().name)} 대표(역량 ${player().skill})</p><p class="tip">결과는 대표 역량, 상대와의 노선 차이, 그동안의 관계에 따라 달라집니다. 별 버튼을 켠 인물은 맨 위로 올라오고, 다시 교섭할 수 있게 되면 메뉴의 '교섭' 옆에 숫자로 알려 줍니다. 다른 정당과의 교섭은 '정당' 탭에 있습니다.</p>`)}
    ${left || GameState.current.ap < 1 ? `<span class="small warn">${left ? '턴 진행 중에는' : '행동력이 남지 않아 이번 턴에는'} 교섭할 수 없습니다.</span>` : ''}</div>`;
  const [mpShow, mq, mn] = negPage(mps, mpPage), [outShow, oq, on] = negPage(outs, outPage); mpPage = mq; outPage = oq;
  const chips = (at, cur, xs, mgr) => `<div class="filters chips" role="group" aria-label="소속 필터">${xs.map(([k, n]) => `<button class="btn${cur === k ? ' pri' : ''}" data-${at}="${k}" aria-pressed="${cur === k}">${escapeHtml(n)}</button>`).join('')}<button class="btn" data-dirmgr="${mgr}" style="margin-left:auto">교섭 인물 추가·제거</button></div>`;
  // 좌: 원내 의원 / 우: 원외 인사. 폭이 좁으면 위아래로 쌓임. 같은 틀(필터·5줄 표·쪽 넘김)이라 인원과 상관없이 높이가 같음
  return `<div class="stack">${head}<div class="split">
    <div class="card"><h2>정계 인사 <span class="pill">${mps.length}명</span></h2>
      ${chips('negf', negF, ff, 'mp')}
      <div class="negl">${personTbl(mpShow.map(mpRow), '해당 소속 의원이 없습니다.')}</div>${pager(mq, mn, 'mppage', '정계 인사 쪽 이동')}</div>
    <div class="card"><h2>재야인사 <span class="pill">${outs.length}명</span></h2>
      ${chips('outf', outF, [...ff.slice(0, -1), ['O', '무당적']], 'out')}
      <div class="negl">${personTbl(outShow.map(outRow), '교섭 명단에 넣은 재야인사가 없습니다. 아래 인물 명부에서 재야인사를 눌러 넣을 수 있습니다.')}</div>${pager(oq, on, 'outpage', '재야인사 쪽 이동')}
      <p class="tip">재야인사는 의석이 없지만, 지지 선언을 받으면 인지도와 지역 당원이 늘고 영입하면 선거에 내보낼 인재가 됩니다. 아래 인물 명부에서 재야인사를 눌러 교섭 명단에 넣을 수 있습니다.</p></div>
  </div></div>`;
}
Object.assign(TAB_PAGES, { admin: () => localAdmin.tab(), neg: pNeg, law: pLaw, log: pLog });
PANEL_BINDERS.push(panel => {
  panel.querySelectorAll('[data-feed]').forEach(b => b.onclick = () => { feedF = b.dataset.feed; feedN = 12; renderAll(); });
  panel.querySelectorAll('[data-feedmore]').forEach(b => b.onclick = () => { feedN += 12; renderAll(); });
  panel.querySelector('[data-gmapd]')?.addEventListener('toggle', e => { if (gmapOpen !== e.target.open) { gmapOpen = e.target.open; renderPanel(); } });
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
});
