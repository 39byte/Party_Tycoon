'use strict';

// ---------- 여론 ----------
// 진짜 민심(플레이어에겐 안 보임): 시·도마다 우리 당 지지율 party('P').sup[지역]과 다른 당 지지 무게 party(당).sup[지역]이 원본.
// 지역 여론 = 우리 당 | 무당층(그 지역 우리 당 지지율로 정함) | 나머지를 다른 당 무게대로. 전국 = 모든 유권자를 조사한 값(지역을 선거인 수로 가중 평균)
const RW_IDS = ['A', 'B', 'C', 'D', 'O'], QIDS = ['P', ...RW_IDS, 'U'];

function regPoll(k) {
  const p = party('P').sup[k], U = clamp(24 - p * 0.3, 8, 30), rest = Math.max(0, 100 - p - U), ws = sum(RW_IDS.map(id => party(id).sup[k]));
  return { P: p, U, ...Object.fromEntries(RW_IDS.map(id => [id, rest * party(id).sup[k] / ws])) };
}

const vAvg = f => sum(regionList.map(r => f(r.k) * r.voters)) / VSUM;
function poll() { const qs = Object.fromEntries(regionList.map(r => [r.k, regPoll(r.k)])); return Object.fromEntries(QIDS.map(id => [id, vAvg(k => qs[k][id])])); }

// S.support는 전국 값을 읽는 창구(저장 안 함). 다른 당의 전국 지지 무게는 RivalParty.rw(당 객체가 소유)
function defSup(o) {
  Object.defineProperty(o, 'support', { configurable: true, enumerable: false, get: () => vAvg(k => o.parties.P.sup[k]) });
}

// 발표 여론조사(플레이어가 보는 값): 매주 진짜 민심에서 2,500명(주간 정당 지지율 조사 규모 근사)을 시·도 선거인 비례로 뽑아 물음(무작위 표본 → 표본오차).
// 전국 = 이번 주 지역 표본을 선거인 비중으로 가중, 지역 = 최근 4주 표본을 합친 값(실제 조사의 월간 통합처럼. 그래도 작은 시·도는 크게 출렁임)
const POLL_N = 2500, POLL_POOL = 4;

function pollTake() {
  const wk = Object.fromEntries(regionList.map(r => {
    const q = regPoll(r.k), c = Object.fromEntries(QIDS.map(id => [id, 0]));
    for (let i = Math.max(1, Math.round(POLL_N * r.voters / VSUM)); i > 0; i--) { let x = random() * 100; c[QIDS.find(id => (x -= q[id]) < 0) ?? 'U']++; }
    return [r.k, c];
  }));

  GameState.current.pubs = [...(GameState.current.pubs || []), wk].slice(-POLL_POOL);
  const pct = c => { const n = sum(QIDS.map(id => c[id])); return Object.fromEntries([...QIDS.map(id => [id, c[id] / n * 100]), ['n', n]]); };
  const now = Object.fromEntries(regionList.map(r => [r.k, pct(wk[r.k])]));
  GameState.current.pub = { d: Clock.day, ...Object.fromEntries(QIDS.map(id => [id, vAvg(k => now[k][id])])),
    reg: Object.fromEntries(regionList.map(r => [r.k, pct(Object.fromEntries(QIDS.map(id => [id, sum(GameState.current.pubs.map(w => w[r.k][id]))])))])) };
  pollTier();
}

// 지지층 조사: 같은 표본에게 각 당에 대한 태도(충성~혐오)를 물음. 지지율처럼 전국 = 이번 주 지역 표본을 선거인 비중으로 가중(지역 계층의 합산),
// 지역 = 최근 4주 표본을 합친 값(작은 시·도는 표본이 적어 크게 출렁임)
function pollTier() {
  const ids = tierIds(), frac = c => { const n = sum(c); return c.map(x => x / n); };
  const draw = t => { let x = random(); const i = t.findIndex(p => (x -= p) < 0); return i < 0 ? 4 : i; };
  const wk = Object.fromEntries(regionList.map(r => { const n = Math.max(1, Math.round(POLL_N * r.voters / VSUM));
    return [r.k, Object.fromEntries(ids.map(id => { const c = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) c[draw(party(id).tier[r.k])]++; return [id, c]; }))]; }));
  GameState.current.tpubs = [...(GameState.current.tpubs || []), wk].slice(-POLL_POOL);
  GameState.current.pub.tier = {
    nat: Object.fromEntries(ids.map(id => [id, Logic.TIERS.map((_, i) => vAvg(k => frac(wk[k][id])[i]))])),
    reg: Object.fromEntries(regionList.map(r => [r.k, Object.fromEntries(ids.map(id => [id, frac(Logic.TIERS.map((_, i) => sum(GameState.current.tpubs.map(w => w[r.k][id][i]))))]))])),
  };
}

// 발표 여론조사의 결정층 몫(무당층 뺀 비율). natShares()의 발표판
const pubShares = () => { const t = sum(PIDS.map(id => party(id).poll)); return Object.fromEntries(PIDS.map(id => [id, party(id).poll / t])); };

// 95% 신뢰수준 표본오차(%p)
const pubErr = (p, n) => 196 * Math.sqrt(Math.max(p, 1) / 100 * (1 - p / 100) / n);
function natShares() { const q = poll(), s = sum(PIDS.map(id => q[id])); return Object.fromEntries(PIDS.map(id => [id, q[id] / s])); }
const snapPoll = () => { const q = GameState.current.pub; return { d: Clock.day, P: +q.P.toFixed(1), A: +q.A.toFixed(1), B: +q.B.toFixed(1), C: +q.C.toFixed(1), D: +q.D.toFixed(1), ...Object.fromEntries(TR_IDS.slice(4).filter(id => q[id] != null).map(id => [id, +q[id].toFixed(1)])), pa: presidency.acting ? null : +presidency.appr.toFixed(1), ps: presidency.since }; };
const ideoOf = id => party(id).ideo;
const natSup = id => poll()[id];
const VSUM = sum(regionList.map(r => r.voters));

// 당원 모집 인구 배율: 선거인 수의 거듭제곱으로, 가장 큰 지역이 가장 작은 지역의 3배가 되게 압축(평균 1)
const POPX = Math.log(3) / Math.log(Math.max(...regionList.map(r => r.voters)) / Math.min(...regionList.map(r => r.voters)));
const POPAVG = sum(regionList.map(r => r.voters ** POPX)) / regionList.length, popMul = k => region(k).voters ** POPX / POPAVG;

// 지역 당원 상한: 그 지역 우리 당 지지자(선거인 × 진짜 지지율) 가운데 입당할 만큼 열성인 사람(난이도별 difficulty().memJoin, 배후 세력은 지지자 10명 중 3명)까지만. 지지율 30%인 서울 전체가 입당하는 일은 없음
// 당원 늘리기는 모두 여기로: 상한을 넘는 몫은 들어오지 않음(이미 넘어 있으면 그대로 둠). 실제로 늘어난 수를 돌려줌
// 지역 배율 표(모든 당 같은 식): 지역 성향 궁합 + 당원 조직·시·도당(당원 데이터는 우리 당만 있음) × 지역 신뢰
// gov면 현직 지사 효과(+0.15 + (행정 지지도 − 기준값)/200, 권한대행 중엔 없음)를 더함
// 선거인 가중 평균이 1이 되게 나눠서, 지역 지지율을 평균하면 전국 지지율과 같음
function regFacs(id, gov = true) {
  const ta = 0.25 + 0.75 * trAvg(id) / 100, tm = trMap(id);
  const norm = o => { const a = sum(regionList.map(r => o[r.k] * r.voters)) / VSUM; for (const k in o) o[k] /= a; return o; };

  const f0 = norm(Object.fromEntries(regionList.map(r => {
    let f = ideoFit(ideoOf(id), r.leanNow);
    if (id === 'P') { f += Math.min(0.5, (region(r).members || 0) / (r.voters * 1e6) * 250); if (region(r).chapter) f += 0.05; }
    return [r.k, f * (0.25 + 0.75 * tm[r.k] / 100) / ta];
  })));

  if (!gov) return f0;
  const nat = natSup(id);

  return norm(Object.fromEntries(regionList.map(r => {
    const k = r.k; let f = f0[k];
    if (region(k).govParty === id && !region(k).gact) { const b = clamp(nat * f0[k], 5, 95), o = region(k).local.ops; f += 0.15 + ((o ?? b) - b) / 200; }
    return [k, f];
  })));
}

// 행정 지지도 기준값 = 그 지역 소속 정당 지지율(지사 효과 제외). 새 단체장은 득표율에서 시작하고, 가만두면 여기로 돌아감. 무소속은 정당 지지율이 없어 50
const opsBase = (id, k) => id === 'O' ? 50 : clamp(natSup(id) * regFacs(id, false)[k], 5, 95);

function supportShare(id, k) {
  if (id === 'O') return 1;
  const nat = natSup(id);
  return nat > 0 ? regSupport(k, id) / nat : 1;
}

const regSupport = (k, id = 'P') => regPoll(k)[id];

// 행정 지지도 상승 억제: 시작점 = 90 − OPS_CORE_K × 그 지역에서 단체장 당과 노선이 반대인 정당의 코어층(충성층) 비율(%, 유권자 대비 = 지지율 × 충성 비중). 넘는 몫은 신뢰도와 같은 로그 곡선(TRUST_K). 무소속·중도 단체장은 40
// 다른 당 지사는 시작점 +5(조금 덜 억제). 오르내리는 폭은 단체장 당의 그 지역 지지층 계층이 정함(opsUp, 지역 지지율과 같은 Logic.tierSup: 충성층이 두꺼우면 덜 빠지고 혐오층이 두꺼우면 덜 오름)
const OPS_CORE_K = 9, OPS_CAP_MIN = 10; // 반대 노선 코어층 1%p당 시작점 −9(양극화된 지역일수록 크게 낮음, 하한 10)

const opsSoft = (id, k) => {
  const g = id === 'P' ? party('P').ideo : party(id)?.ideo ?? 0, ids = ['P', ...TR_IDS, 'O'], ns = natShares();
  const sh = Object.fromEntries(ids.map(x => [x, ns[x] * supportShare(x, k)])), tot = sum(ids.map(x => sh[x]));
  const ideo = ideoOf;
  if (!g) return 40;
  return Math.max(OPS_CAP_MIN, 90 - OPS_CORE_K * sum(ids.filter(x => ideo(x) * g < 0).map(x => sh[x] * party(x).tier[k][0])) / tot * 100);
};

const opsUp = (id, k, x, d) => {
  const tt = tierFx(id, k); if (tt) d *= Logic.tierSup(tt, d > 0); // 단체장 당의 그 지역 지지층(무소속은 계층 없음). 충성층이 두꺼우면 덜 빠짐
  if (d <= 0) return x + d;
  const s = opsSoft(id, k) + (id === 'P' ? 0 : 5), u =Math.max(0, Math.min(d, s - x)); x += u; d -= u;
  return d > 0 ? s + TRUST_K * Math.log(Math.exp((x - s) / TRUST_K) + d / TRUST_K) : x;
};

const opsAdd = (k, d) => (region(k).ops = clamp(opsUp('P', k, region(k).ops, Logic.goodBad(d, difficulty())), 5, 95));
const rgovAdd = (k, d) => { const r = region(k); r.ops = clamp(opsUp(r.govParty, k, r.ops, d), 5, 95); };

// ---------- 선거 일정 ----------
const campStart = c => c.day - (LAW.campaignDays[c.type] - 1);
const inCampaign = c => Clock.day >= campStart(c) && Clock.day < c.day;
const pollBanned = () => Calendar.camps().some(c => Clock.day >= c.day - LAW.pollBan);
const activeCamps = () => Calendar.camps().filter(c => Election.filing(c) && inCampaign(c));
function nextElection() { return SCHED.find(e => e.day >= Clock.day && !GameState.current.done[e.key]); }

function timeline() {
  byeTick();
  for (const e of SCHED) advanceElection(e);
}

// 선거 일정 하루 치: 공천 시작 → 타당 공천·채우기 → 후보 등록 마감 정산 → 선거운동·토론 → 개표
function advanceElection(e) {
  const dd = e.day - Clock.day;
  if (dd > LAW.nomDays || dd < 0) return;
  if (!Calendar.camp(e.key) && !GameState.current.done[e.key]) openNomination(e, dd);
  const c = Calendar.camp(e.key);
  if (!c) return;
  rvPlan(c); rvFill(c);
  if (!c.settled && dd <= LAW.regDeadline[e.type] - 1) { c.settled = true; regDeadline(c); } // 마감일 다음 날 정산
  if (Election.filing(c) && Clock.day === campStart(c)) announceCampaignStart(c);
  if (dd > 0) debate(c);
  if (dd === 0) resolveElection(c);
}

function openNomination(e, dd) {
  Calendar.open(e);
  addLog(`${e.name}(${fdate(e.day)}) 공천 일정이 시작되었습니다. 후보자 등록 마감: 선거일 ${LAW.regDeadline[e.type]}일 전.`, 'ok');
  ScreenRequests.toast(`${e.name} D-${dd} | 선거 탭에서 공천을 준비하세요.`, '', '공천 시작');
}

function announceCampaignStart(c) {
  addLog(`${c.name} 공식 선거운동 시작 (선거기간 ${LAW.campaignDays[c.type]}일).`, 'ok');
  if (!turnStart) return ScreenRequests.toast('거리 유세·방송 광고가 가능합니다.', '', '공식 선거운동 시작');
  queueTurnPopup({ title: '공식 선거운동 시작', html: `<p><b>${escapeHtml(c.name)}</b> 공식 선거운동이 시작되었습니다(선거기간 ${LAW.campaignDays[c.type]}일, 투표일 ${fdate(c.day)}). 거리 유세·방송 광고를 할 수 있고, 이 기간엔 매 턴 행동력을 1 더 받습니다. TV 토론은 선거방송토론위원회가 정한 날(${KINDS[c.type].debates.map(d => fdate(c.day - d)).join(', ')}) 모든 후보가 함께 나옵니다.</p>` });
}

function regDeadline(c) {
  if (!Election.filing(c)) { addLog(`${c.name}: 후보자를 등록하지 않아 불참합니다.`, 'bad'); return; }

  // 선거보조금(정치자금법 제25조): 후보자를 추천한 정당에 경상보조금과 같은 총액을 배분
  const sh = subsidyFrac(), amt = LAW.voters * LAW.subsidyUnit * sh;
  if (amt > 0) { earn(amt, '보조금'); addLog(`선거보조금 ${formatWon(amt)} 수령 (정치자금법 제25조·제27조).`, 'ok'); }

  if (c.type !== 'pres' && Election.filing(c).womenRatio >= 0.3) {
    // 여성추천보조금(정치자금법 제26조): 지역구 여성 30% 이상 추천 정당 간 의석·득표 비율로 배분(가정: 푸른내일당도 충족)
    const sP = seatTotal('P'), sC = seatTotal('C'), vP = party('P').lastVote || 0, vC = party('C').lastVote || 0;
    const share = 0.5 * (sP + sC ? sP / (sP + sC) : 0) + 0.5 * (vP + vC ? vP / (vP + vC) : 0);
    const w = LAW.voters * LAW.womenSubsidyUnit * share;
    if (w > 0) { earn(w, '보조금'); addLog(`여성추천보조금 ${formatWon(w)} 수령 (지역구 여성 후보 ${formatPercent(Election.filing(c).womenRatio, 0)}, 정치자금법 제26조).`, 'ok'); }
  }
}

const resOf = SaveFormat.resKind;
function addResult(r) { r.id = ++GameState.current.seq; GameState.current.results.push(r); GameState.current.results = SaveFormat.trimResults(GameState.current.results); return r; } // 선거 종류마다 최근 RESULTS_MAX건만. 번호(id)로 찾으니 오래된 결과를 지워도 안전

function resolveElection(c) {
  if (c.type === 'nat') GameState.current.conv = GameState.current.rconv = Clock.day + 60; // 총선 뒤 60일쯤 전당대회(계파가 있는 당만 열림, 다른 당도)
  const won0 = seatTotal('P') + govCount('P') + (presidency.party === 'P' ? 10 : 0);
  const jr = Calendar.byes().filter(b => b.with === c.key).map(b => ByElection.resolve(b)); // 같은 날 치르는 보궐선거도 함께 개표
  const g = COUNT[c.type](c), x = { c, g, out: APPLY[c.type](c, g), won0 };
  for (const f of AFTER) f(x);
  ScreenRequests.achToast([...jr.flatMap(r => r.ach), ...x.ach]);
  let html = RESULT_HTML[c.type](x.rec) + RES_TIP(c.type);
  ScreenRequests.sfx('win');
  const presWin = c.type === 'pres' && presidency.party === 'P';
  if (jr.length) html += `<h3 style="margin-top:14px">같은 날 치른 보궐선거 <span class="pill">${jr.length}곳</span></h3>${byeSummary(jr)}<p class="small muted">후보별 득표는 '선거' 탭의 지난 선거 결과에서 볼 수 있습니다.</p>`;
  ScreenRequests.openModal({ title: `${c.name} 개표 결과`, html, wide: true, buttons: [{ t: '확인', pri: true, fn: () => { if (presWin && !GameState.current.ended) ending(); } }] });
}

// ---------- 결과 화면 ----------
function partyOrder() {
  const i = party('P').ideo, base = ['B', 'C', 'O', 'D', 'A'];
  const pos = i === 1 ? 1 : i === 0 ? 2 : 4;
  base.splice(pos, 0, 'P');
  for (const id of TR_IDS.slice(4)) { const i = base.indexOf(party(id).from); base.splice(i < 0 ? base.length : i + 1, 0, id); } // 갈라진 당은 원래 당 옆
  return base;
}

// 본회의장 자리(의장석에서 본 왼쪽→오른쪽). 국회법 제3조는 의장이 교섭단체와 협의해 정한다고만 하고,
// 관행은 제1당 가운데 | 제2당 오른쪽 | 비교섭단체(20석 미만)·무소속 왼쪽. 정당 순서는 이념이 아니라 의석 수
function seatOrder(n = seatTotal) {
  const by = (a, b) => n(b) - n(a);
  const big = ['P', ...TR_IDS].filter(id => n(id) >= 20).sort(by), small = ['P', ...TR_IDS].filter(id => !big.includes(id)).sort(by);
  return [...small, 'O', ...big.slice(2), ...big.slice(0, 2)];
}

function hemicycle(seats = seatTotal, vac = Math.max(0, assembly.vacancies())) {
  const total = LAW.totalSeats, rows = 8, INNER_RADIUS = 42, OUTER_RADIUS = 100, pts = [];
  const radii = [...Array(rows)].map((_, i) => INNER_RADIUS + (OUTER_RADIUS - INNER_RADIUS) * i / (rows - 1)), sr = sum(radii);
  const per = radii.map(r => Math.round(total * r / sr));
  per[rows - 1] += total - sum(per);
  radii.forEach((r, i) => { for (let j = 0; j < per[i]; j++) { const a = Math.PI * (1 - j / (per[i] - 1)); pts.push({ x: 110 + r * Math.cos(a), y: 106 - r * Math.sin(a), a }); } });
  pts.sort((p, q) => q.a - p.a);
  const cols = [];
  const order = seatOrder(seats);
  order.forEach(id => { for (let n = seats(id); n > 0; n--) cols.push(partyColor(id)); });
  const dots = pts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.7" fill="${cols[i] || 'none'}" stroke="${cols[i] ? 'none' : 'var(--border)'}"/>`).join('');
  const label = order.map(id => `${partyName(id)} ${seats(id)}석`).join(', ') + (vac ? `, 공석 ${vac}석` : '');
  return `<svg viewBox="0 0 220 112" role="img" aria-label="국회 의석 분포: ${escapeHtml(label)}" style="width:100%;max-width:440px;display:block;margin:0 auto">${dots}<text x="110" y="100" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">${sum(order.map(seats))}석</text></svg>
  <div class="legend" style="justify-content:center;margin-top:6px">${order.map(id => `<span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))} <b class="num">${seats(id)}</b></span>`).join('')}${vac ? `<span><i style="background:none;border:1px solid var(--border)"></i>공석 <b class="num">${vac}</b></span>` : ''}</div>`;
}

// ---------- 보조금 ----------
function subsidyFrac() {
  if (GameState.current.phase !== 'reg') return 0;
  const parties = ['P', ...TR_IDS].map(id => ({ id, seats: seatTotal(id), voteShare: party(id).lastVote || 0, participated: id !== 'P' || GameState.current.everNat }));
  return Logic.subsidyShares(parties).P;
}

const fundCap = () => {
  const y = Logic.dayToDate(Clock.day).getUTCFullYear();
  const elecYear = SCHED.some(e => Logic.dayToDate(e.day).getUTCFullYear() === y);
  return LAW.fundCap * (GameState.current.phase === 'prep' ? 0.5 : 1) * (elecYear ? 2 : 1) * difficulty().fundCap;
};

function raiseFunds(n) {
  n *= fxMul('funds');
  const y = Logic.dayToDate(Clock.day).getUTCFullYear();
  if (GameState.current.fund.year !== y) GameState.current.fund = { year: y, raised: 0 };
  const got = Math.max(0, Math.min(n, fundCap() - GameState.current.fund.raised));
  GameState.current.fund.raised += got; earn(got, '후원금');
  return got;
}

