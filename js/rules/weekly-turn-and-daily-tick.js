'use strict';

// ---------- 시간 흐름 ----------
// 지지율 목표치와 그 구성(daily가 쓰고, diagMonth가 세이브에 남김)
function myTarget() {
  const fm = PlayerStanding.fame / 100 * 40, tr = 0.25 + 0.75 * PlayerStanding.trust / 100, seat = seatTotal('P') / 300 * 8, law = Math.min(3, assembly.lawN * 0.3);
  const pr = presidency.party === 'P' ? (presidency.appr - presidency.apprBase('P')) * 0.1 : 0;
  return { t: fm * tr + seat + GameState.current.buzz + pr + law, fm, tr, seat, buzz: GameState.current.buzz, pr, law };
}

function rivTarget(id) {
  // 신뢰도는 우리 당 지지율 식과 같은 비율(신뢰 50이면 그대로, 0이면 0.4배, 100이면 1.6배), 인지도도 비례(refFame일 때 그대로)
  const fm = id === 'O' ? 1 : party(id).fame / party(id).refFame, tr = id === 'O' ? 1 : (0.25 + 0.75 * trAvg(id) / 100) / 0.625;
  const pr = presidency.party === id ? (presidency.appr - presidency.apprBase(id)) * 0.4 : 0; // 국정 지지율이 기준보다 낮으면(레임덕·악재) 여당 지지도 함께 빠짐
  return { t: party(id).base * fm * tr + pr, fm, tr, pr };
}

// 매달 원인 분석 기록을 S.diag.hist에 쌓음(최근 20년). 지지율 변화 = 목표치 쪽으로 끌림 + ev(그달 사건으로 직접 바뀐 몫)
// sup 여론 | w 진짜 지지 | t 목표치 | fm 인지도 배율 | tr 신뢰 배율 | pr 대통령 효과 | loyal·hate 충성·혐오층 평균(혐오가 두꺼우면 잘 안 오름)
function diagMonth() {
  const q = poll(), d = GameState.current.diag, r2 = x => Math.round(x * 100) / 100, tier = id => party(id).tier ? { loyal: r2(sum(regionList.map(r => party(id).tier[r.k][0])) / regionList.length), hate: r2(sum(regionList.map(r => party(id).tier[r.k][4])) / regionList.length) } : {};
  const fix = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)]));
  const row = { d: Clock.day, pres: presidency.party, appr: r2(presidency.appr), U: r2(q.U),
    P: { sup: r2(q.P), w: r2(GameState.current.support), ...fix(myTarget()), fame: r2(PlayerStanding.fame), trust: r2(PlayerStanding.trust), seats: seatTotal('P'), ...tier('P') } };
  for (const id of RW_IDS) row[id] = { sup: r2(q[id]), w: r2(party(id).rw), ...fix(rivTarget(id)), ev: r2(d.ev[id] || 0), fame: r2(party(id).fame ?? 0), trust: r2(id === 'O' ? 0 : trAvg(id)), seats: seatTotal(id), ...tier(id) };
  pushCap(d.hist, row, 240);
  d.ev = {};
}

function daily() {
  swDrift();
  fadeFame();
  fadeRegionTrust();
  shiftTiers();
  GameState.current.buzz *= 0.97;
  // 국정 지지율이 취임 때보다 높으면 여당(우리 당)에 보탬, 낮으면 짐
  presidency.drift();
  movePlayerSupport();
  moveRivalSupport();
}

function fadeFame() {
  GameState.current.fame0 = Math.max(PlayerStanding.fame - PlayerStanding.fame * 0.003, fameFloor('P'));
  for (const id of TR_IDS) party(id).fame = clamp(Math.max(party(id).fame * 0.997, fameFloor(id)), 0, 100); // 다른 당도 같은 식
}

// 지역 신뢰는 매일 조금씩 50으로 돌아감
function fadeRegionTrust() {
  for (const r of regionList) for (const id of ['P', ...TR_IDS]) party(id).regTrust[r.k] += (50 - party(id).regTrust[r.k]) * 0.002;
}

function shiftTiers() {
  for (const id of tierIds()) for (const r of regionList) party(id).tier[r.k] = Logic.tierAnchor(Logic.tierRelax(party(id).tier[r.k]), party(id).regSup(r.k)); // 지지율에 맞게 계층을 끌어당김
  for (const r of regionList) { // 지역 안에서 당끼리 계층을 맞춤
    const ts = Logic.tierCross(Object.fromEntries(tierIds().map(id => [id, party(id).tier[r.k]])), Object.fromEntries(tierIds().map(id => [id, ideoOf(id)])));
    for (const id in ts) party(id).tier[r.k] = ts[id];
  }
}

// 진짜 지지율은 지역마다 움직임: 지역 목표치 = 전국 목표치 × 지역 배율(regFacs, 모든 당 같은 규칙). 신뢰도 낮은 지역은 덜 오르고 더 떨어지며, 높은 지역은 덜 떨어짐
// 지지층: 그 지역 충성층이 두꺼우면 덜 빠지고, 혐오층이 두꺼우면 덜 오름(Logic.tierSup). 다른 당도 같음
function movePlayerSupport() {
  const target = myTarget().t, facs = regFacs('P');
  for (const r of regionList) movePlayerRegion(r.k, target * facs[r.k]);
}

// 밸런스: 목표치로 따라가는 속도를 오를 땐 SUP_UP배, 내릴 땐 SUP_DOWN배. 화제성(buzz)은 매일 식으므로 일시적 호재는 덜 오르고 악재는 더 깊게 반영됨
const SUP_UP = 0.6, SUP_DOWN = 1.5;

// 난이도: 신뢰가 낮아 생기는 둔화·급락만 줄임(높은 신뢰로 덜 빠지는 이점은 그대로)
const easedSlowUp = f => 1 - (1 - f) * difficulty().lowTr;
const easedFastDown = f => f > 1 ? 1 + (f - 1) * difficulty().lowTr : f;

function movePlayerRegion(k, t) {
  const P = party('P'), cur = P.sup[k], up = t > cur;
  const speed = up ? SUP_UP * easedSlowUp(lowTrust(P.regTrust[k])) : SUP_DOWN * easedFastDown(trustFall(P.regTrust[k]));
  P.sup[k] = clamp(cur + (t - cur) * 0.03 * Logic.tierSup(tierFx('P', k), up) * speed, 0.05, 85);
}

function moveRivalSupport() {
  for (const id of RW_IDS) {
    const base = rivTarget(id).t;
    // 출렁임: 전국 공통(sh) + 지역 잡음. 무소속은 지역 배율 없이 고르게
    const F = id === 'O' ? null : regFacs(id), tm = trMap(id), w = party(id).sup, sh = gauss() * 0.12 * (party(id).vol || 1), ti = party(id).tier;
    for (const r of regionList) {
      const k = r.k, f = F ? F[k] : 1, t = base * f, cur = w[k], up = t > cur;
      const tierMul = ti ? Logic.tierSup(ti[k], up) : 1, trustMul = !F ? 1 : up ? lowTrust(tm[k]) : trustFall(tm[k]);
      w[k] = clamp(cur + (t - cur) * 0.01 * tierMul * trustMul + (sh + gauss() * 0.05) * f, 0.3, 80);
    }
  }
}

// 당내 결속 매달 정산: 몸집·지지율 하락·노선 밖 정책·법안(최근 30일)만큼 내려감. 50 미만이면 공개 비판으로 신뢰가 조금씩 깎임
function unityMonth() {
  rivUnity();
  poolList().forEach(facInit);
  const pub = GameState.current.pub?.P ?? 0, d = pub - (GameState.current.pubM ?? pub); GameState.current.pubM = pub;
  if (!unityOn()) return;
  expireFactionDemand();
  const before = party('P').unity;
  facDrift(poolList().filter(isMP), [leader(), facHead(1), facHead(2)]);
  driftUnity(d);
  if (party('P').unity < 50) sufferDisunity();
  queueConvention();
  checkSplit();
  if (before >= 50 && party('P').unity < 50) ScreenRequests.toast('당내 결속이 50 아래로 떨어졌습니다. 우리 법안 표결에서 이탈표가 나올 수 있습니다.', 'bad', '당내 결속');
}

function expireFactionDemand() {
  const demand = GameState.current.demand;
  if (!demand || Clock.day <= demand.until) return;
  uniAdd(-6); addLog('계파에 약속한 정책 발표를 미뤄 "약속을 저버렸다"는 반발이 나왔습니다.', 'bad'); GameState.current.demand = null;
}

function driftUnity(dPub) {
  const off = [...(GameState.current.polOff || []), ...(assembly.billOff || [])].filter(x => Clock.day - x < 30).length;
  const share = POSTS.filter(([k]) => postOf(k)?.fac).length; // 당직을 나눠 받은 비주류·소장파 자리 수
  POSTS.forEach(([k]) => { const p = postOf(k); if (p) p.loy = clamp(p.loy + 1, 0, 100); });
  party('P').unity = clamp(party('P').unity + Logic.unityDrift({ seats: seatTotal('P'), dPub, off }, difficulty().uni) + 0.5 * share, 0, 100);
}

function sufferDisunity() {
  PlayerStanding.trust -= (50 - party('P').unity) / 50 * 0.6;
  const h = facHead(2) || facHead(1);
  if (h && random() < 0.5) addLog(`${h.name} 의원이 "당이 한쪽 목소리만 듣는다"며 지도부를 공개 비판했습니다.`, 'bad');
}

function queueConvention() {
  if (GameState.current.conv != null && Clock.day >= GameState.current.conv && !convWait()) { GameState.current.conv = null; GameState.current.queue.push({ ev: 'conv' }); }
}

function checkSplit() {
  if (!difficulty().split) return;
  const P = party('P');
  if (P.unity < 15) splitParty();
  else if (P.unity < 30 && Clock.day - (P.splitT ?? -999) > 180 && facHead(2)) { P.splitT = Clock.day; GameState.current.queue.push({ ev: 'splitThreat' }); }
}

function monthly(date) {
  diagMonth();
  retireExposedFigures();
  GameState.current.ledger.last = GameState.current.ledger.cur; GameState.current.ledger.cur = {};
  driftMembers();
  settleMonthlyMoney();
  if (date.getUTCMonth() === 0) poolList().forEach(p => p.age++);
  exposeRisks();

  // 정당 관계는 시간이 지나면 조금씩 옅어짐(앙금도 호의도)
  for (const id of TR_IDS) party(id).rel *= 0.97;
  unityMonth();
  driftContacts();
  fameDrift();
  driftOpsRatings();
  GameState.current.fx = GameState.current.fx.filter(f => f.until > Clock.day);
  presidency.monthly();

  // 원외 인사도 조금씩 바뀜(은퇴·새 인물). 영입으로 줄면 새 인물이 채움
  // 국회 일정: 12월 예산안(국정감사는 선거 사이 일정을 따라 tick에서)
  if (seatTotal('P') > 0 && date.getUTCMonth() === 11) GameState.current.queue.push({ ev: 'budget' });
  stirScandals();
  warnElectionAbsence();
  ScreenRequests.checkAch();
}

// 의혹이 보도된 다른 당 의원은 가끔 책임지고 사퇴함(청렴이 낮을수록 잘)
function retireExposedFigures() {
  for (const f of [...figList()]) if ((f.pos === 'd' || f.pos === 'pr') && Clock.day - (f.hit ?? -999) < 120 && random() < 0.01 * (1 + (60 - f.integ) / 100)) figOut(f, '의혹 책임 사퇴');
}

function driftMembers() {
  for (const r of regionList) {
    let m = region(r).members || 0;
    m -= m * (GameState.current.up.academy ? 0.006 : 0.012);
    m += r.voters * 1e6 * regSupport(r.k) / 100 * 0.00006 * (GameState.current.up.digital ? 2 : 1) * randomBetween(0.6, 1.4);
    const cap = region(r).memCap; if (m > cap) m -= (m - cap) * 0.5; // 지지율이 빠져 상한을 넘은 몫은 달마다 절반씩 탈당
    region(r).members = Math.round(m);
  }
}

function settleMonthlyMoney() {
  earn(duesM(), '당비');
  raiseFunds(PlayerStanding.fame * PlayerStanding.fame * 1.5e4);
  spend(officeCost(), '운영비');
  const upm = sum(UPS.filter(u => GameState.current.up[u.k]).map(u => u.m));
  if (upm) spend(upm, '시설', difficulty().upkeep); // 유지비는 난이도의 시설 유지비 배율(신인 인사는 없음)
}

// 숨긴 일: 시간이 지날수록 증거가 흐려지고, 당이 클수록 눈이 많아짐. 평생 적발 확률 대략 20~45%
function exposeRisks() {
  const mul = difficulty().fail;
  GameState.current.risks = GameState.current.risks.filter(k => {
    if (Clock.day > k.until) { addLog(`'${k.label}' 공소시효가 지났습니다.`); return false; }
    if (random() < k.p * mul * fxMul('probe') * (0.5 + PlayerStanding.fame / 40) * 0.95 ** ((Clock.day - k.born) / 30)) { court.open({ t: k.label, guilty: true, pen: k.pen }); return false; }
    return true;
  });
}

// 개인 친분(교섭 명단·원외 인사·명단에서 뺀 의원): 매달 '그 사람 소속 당과 우리 당 관계의 절반' 쪽으로 10%씩 다가감
// 안 만나면 옅어지고, 당끼리 사이가 좋으면 개인 사이도 따뜻해지고 나쁘면 식음. 무소속·무당적은 0 쪽으로
function driftContacts() {
  for (const m of talkers()) { const r = m.rel ?? 0; m.rel = r + ((party(m.party).rel ?? 0) * 0.5 - r) * 0.1; } // 인재풀 사람은 rel이 없을 수 있음
}

// 행정 지지도는 가만두면 그 지역 소속 정당 지지율로 수렴
function driftOpsRatings() {
  for (const k of opsKs()) region(k).ops += (opsBase('P', k) - region(k).ops) * 0.05;
  rgovSync(GameState.current);
  for (const k of rgovKs()) region(k).ops = clamp(region(k).ops + (opsBase(region(k).govParty, k) - region(k).ops) * 0.05, 5, 95);
  if (rgovKs().length && random() < 0.5) GameState.current.queue.push({ ev: 'rgov' }); // 다른 당 지사도 행정을 편다
}

function stirScandals() {
  // 다른 당 정치인·정당에 새 사건(보도는 몇 주~몇 달 뒤)
  for (let i = 0; i < 2; i++) { const f = pick(figList()); if (f && random() < (100 - f.integ) / 100) incNew(GameState.current, f, randomBetween(21, 150)); }
  if (random() < 0.4) incNew(GameState.current, null, randomBetween(21, 90), pick([...TR_IDS]));
  figSync(GameState.current);
  // 인재 스캔들
  poolList().forEach(p => { if (!p.leader && dHit((100 - p.integ) / 100 * 0.012)) GameState.current.queue.push({ ev: 'scandal', person: p }); });
}

function warnElectionAbsence() {
  if (GameState.current.phase === 'reg' && Clock.day - GameState.current.lastPart > 3.5 * 365) ScreenRequests.toast(`선거 미참여 경고: ${fdate(GameState.current.lastPart + 4 * 365)}까지 선거에 참여하지 않으면 등록이 취소됩니다.`, 'bad');
}

function quarterly() {
  const sh = subsidyFrac();
  if (sh <= 0) return;
  const amt = LAW.voters * LAW.subsidyUnit / 4 * sh * (seatTotal('P') < 20 ? fxMul('subsidy') : 1);
  earn(amt, '보조금');

  // 정치자금법 제28조 용도 지정: 정책연구소 30%, 여성정치발전 10%, 청년정치발전 5% 이상
  const inst = difficulty().inst; // 신인 인사는 정책연구소 30% 배분 의무가 없음(여성·청년정치발전 15%만)
  spend(amt * (inst ? 0.45 : 0.15), '보조금 용도지정');
  PlayerStanding.trust = clamp(PlayerStanding.trust + 0.5, 0, 100);
  addLog(`경상보조금 ${formatWon(amt)} 수령 (배분율 ${formatPercent(sh, 2)}, 정치자금법 제25조·제27조). ${inst ? '45%는 정책연구소·여성·청년정치발전에' : '15%는 여성·청년정치발전에'} 의무 배정.`, 'ok');
  if (inst && !GameState.current.up.inst && !GameState.current.instWarn) { GameState.current.instWarn = true; GameState.current.queue.push({ ev: 'inst' }); }
}

function checkGameOver() {
  if (GameState.current.over) return;
  if (GameState.current.phase === 'prep' && Clock.day > LAW.prepDays) return gameOver('창당준비위원회 소멸', '결성신고일부터 6개월 안에 중앙당 등록을 신청하지 못해 창당준비위원회가 소멸되었습니다. (정당법 제8조)');

  if (GameState.current.phase === 'reg') {
    if (chaptersOk() < LAW.minChapters) {
      if (GameState.current.grace == null) { GameState.current.grace = Clock.day + 90; GameState.current.queue.push({ ev: 'grace' }); }
      else if (Clock.day > GameState.current.grace) return gameOver('정당 등록취소', '법정 시·도당 수(5개) 또는 시·도당별 당원 1,000명 요건을 유예기간 안에 회복하지 못했습니다. (정당법 제17조·제18조·제44조)');
    } else if (GameState.current.grace != null) { GameState.current.grace = null; addLog('정당 등록요건을 회복했습니다.', 'ok'); }
    if (Clock.day - GameState.current.lastPart > 4 * 365) return gameOver('정당 등록취소', '최근 4년간 임기만료에 의한 국회의원선거·지방선거에 참여하지 않아 등록이 취소되었습니다. (정당법 제44조 제1항 제2호)');
  }

  GameState.current.negDays = GameState.current.money < 0 ? GameState.current.negDays + 1 : 0;
  if (GameState.current.negDays === 30) ScreenRequests.toast(`${difficulty().broke - 30}일 안에 회복하지 못하면 당이 해산합니다.`, 'bad', '자금 고갈');
  if (GameState.current.negDays > difficulty().broke) gameOver('재정 파탄', '부채를 감당하지 못해 당 운영이 중단되었습니다.');
}

function tick() {
  if (GameState.current.over) return;
  Clock.day++;
  const dt = Logic.dayToDate(Clock.day);
  daily(); incReport();

  GameState.current.pending = GameState.current.pending.filter(p => { if (Clock.day >= p.d) { earn(p.amt, '보전·반환'); addLog(`${p.t} ${formatWon(p.amt)} 입금`, 'ok'); ScreenRequests.sfx('cash'); return false; } return true; });
  GameState.current.later = GameState.current.later.filter(x => Clock.day < x.d || (GameState.current.queue.push(x.q), false));
  timeline();

  if (dt.getUTCDate() === 1) monthly(dt);
  if ([1, 4, 7, 10].includes(dt.getUTCMonth()) && dt.getUTCDate() === 15) quarterly();
  checkGameOver(); if (GameState.current.over) return; // 끝난 게임 위에서 남은 일과가 돌지 않게

  const aw = assembly.auditWindow();
  if (aw && Clock.day === aw[0] && assembly.audW?.[0] !== aw[0]) { assembly.audW = aw; assembly.audQ = []; assembly.audT = []; if (seatTotal('P') > 0) GameState.current.queue.push({ ev: 'audit' }); } // 시작한 국감 기간은 고정

  if (Clock.day % TURN === 0) { rivalWeek(); assembly.auditByRivals(); }
  if (!modalOpen && !GameState.current.queue.length && random() < 1 / 12) randomEvent(); // 평균 12일에 한 번
  const nOff = seatTotal('P') + govCount('P') * 3; // 소속 의원·단체장이 스스로 움직임
  if (nOff && difficulty().selfAct && dHit(Math.min(0.08, 0.01 + nOff * 0.003))) GameState.current.queue.push({ ev: 'selfAct' }); // 신인 인사는 돌출 행동 없음
  while (!modalOpen && GameState.current.queue.length) processQueue(); // 창 안 띄우는 이벤트(후속 보도 등)가 하루 한 칸씩 막아 큰 알림이 몇 주씩 밀리지 않게
  ScreenRequests.renderTop();
}

// ---------- 다른 당의 한 주 ----------
// 우리처럼 봉사활동(지역 신뢰↑)을 하고, 선거운동기간엔 거리 유세(그 당 지역 신뢰도만큼 효과). 한 주 3번, 교섭단체는 4번. 가끔 정책 발표 등으로 신뢰를 얻고, 말실수로 잃음
// 선거 때는 접전 지역에 유세를 몰고, 우리 당이 따라붙거나 앞선 지역엔 네거티브 공세(그 지역 우리 유세 효과·화제성↓)
const RIV_GOOD = ['민생 정책 패키지 발표에 호평', '지도부 수해 현장 복구 봉사', '청년 공약 발표에 "참신하다" 평가', '정치개혁안 선제 발표', '소속 의원 세비 인상분 기부 선언'];
const RIV_GAFFE = ['대변인 논평 "막말" 논란', '지도부 회의 중 내분 고성 생중계', '당직자 음주운전 적발', '청년 비하 발언 녹취 공개', '공천 잡음… 탈당 행렬'];

// 지역 몫(운 빼고): 전국 득표 × 지역 배율
// 다른 당 선거운동 판단은 발표된 여론조사(지역은 최근 4주 통합)로. 비율로만 쓰므로 지역 지지율 그대로
const rivShare = (id, k) => region(k).pub(id);

// 접전도: 그 당 몫과 그 지역에서 가장 센 다른 당 몫이 비슷할수록 1
const rivClose = (id, k) => { const me = rivShare(id, k), op = Math.max(...['P', ...TR_IDS].filter(x => x !== id).map(x => rivShare(x, k))); return me > 0 && op > 0 ? Math.exp(-Math.abs(Math.log(me / op)) / 0.3) : 0; };

// ?dev&dumb=AB: 그 당들은 선거 예측 없이 예전 식으로 움직임(새 AI와 겨뤄 보는 밸런스 비교용, 개발 도구가 도중에 바꿀 수 있게 let)
let DUMB = /[?&]dev\b/.test(location.search) ? location.search.match(/[?&]dumb=([A-Z]+)/)?.[1] || '' : '';
const smart = id => !DUMB.includes(id);

// ---------- 다른 당 선거 예측(선거 승리 목표): 발표 여론조사와 지금 선거운동 상태로 다음 선거를 내다봄 ----------
// 결과 { type, c, V 기대 성과(총선 의석 | 지선 단체장 수 | 대선 당선 확률 × PRES_V), el {지역: 그 지역 지지가 (로그로) 1 오를 때 V 증가},
//   thr {상대 당: 승패 직전 경기에서 가장 센 상대였던 무게}, thrK {지역: {상대 당: 무게}}, play 걸린 몫(0~1쯤), thrP 우리 당 위협 비율 }
// 공천 전(planned 아님)엔 거대 양당 + 군소 정당 모두 + (정식 등록한) 우리 당이 나온다고 봄. 매주 rivalWeek에서 새로 계산(forecastCache, 저장 안 함)
const PRES_V = 30, PLAY_REF = { nat: 200, gov: 7, pres: 110 }, forecastCache = {}; // PLAY_REF: 거대 양당이 접전일 때 play ≈ 1
const fcIds = () => [...TR_IDS, ...(GameState.current.phase === 'reg' ? ['P'] : [])];
const pubW = k => Object.fromEntries(['P', ...TR_IDS, 'O'].map(x => [x, Math.max(0.1, region(k).pub(x))]));

// 한 경기 무게: 지역 발표 지지(총선 지역구 i면 × 선거구 배율) × 배율 + 불출마 당에서 넘어온 몫
const fcRace = (k, ids, mods, d) => { const b = pubW(k); if (d != null) for (const x in b) b[x] *= dFac(x, d); const add = Logic.absentShift(b, ideoMap(), ids); return Object.fromEntries(ids.map(x => [x, b[x] * (mods[x] || 1) + (add[x] || 0)])); };

function forecast(id) {
  const e = nextElection(); if (!e) return null;
  const c = Calendar.camp(e.key), el = Object.fromEntries(regionList.map(r => [r.k, 0])), thrK = Object.fromEntries(regionList.map(r => [r.k, {}])), thr = {};
  let V = 0;
  const add = (k, o, seat) => { V += o.p * seat; el[k] += o.piv * seat; if (o.opp && party(o.opp).isParty) { thr[o.opp] = (thr[o.opp] || 0) + o.piv * seat; thrK[k][o.opp] = (thrK[k][o.opp] || 0) + o.piv * seat; } };

  if (e.type === 'pres') {
    const ids = Election.rivals(c) ? [...Object.keys(Election.rivals(c)).filter(x => x !== uniId(c)), ...(Election.presCand(c) ? ['P'] : [])] : fcIds();
    if (!ids.includes(id)) return { type: e.type, c, V: 0, el, thr, thrK, play: 0, thrP: 0 };
    const wk = Object.fromEntries(regionList.map(r => { const b = pubW(r.k), a = Logic.absentShift(b, ideoMap(), ids); return [r.k, Object.fromEntries(ids.map(x => [x, (b[x] * campMul(c, x, r.k, 'pres') + (a[x] || 0)) * r.voters]))]; }));
    const W = Object.fromEntries(ids.map(x => [x, sum(regionList.map(r => wk[r.k][x]))])), o = Logic.raceOdds(W, Logic.PRES_SD)[id];
    V = o.p * PRES_V;
    for (const r of regionList) { el[r.k] = o.piv * PRES_V * wk[r.k][id] / W[id]; if (o.opp) thrK[r.k][o.opp] = el[r.k]; }
    if (o.opp) thr[o.opp] = o.piv * PRES_V;
  } else for (const r of regionList) for (const d of e.type === 'nat' ? r.districts : [null]) {
    const slot = Election.slot(c, d ? d.id : r.k), ids = slot ? Object.keys(slot) : fcIds();
    if (!ids.includes(id)) continue;
    const mods = d ? natMods(c, r, d, slot, ids) : govMods(c, r, slot, ids);
    add(r.k, Logic.raceOdds(fcRace(r.k, ids, mods, d))[id], 1);
  }

  if (e.type === 'nat') { // 비례(준연동형, Logic.allocatePR): 발표 지지 몫으로 배분해 보고, 득표가 ±10% 달라질 때의 차로 탄력성. 다른 당 지역구 의석은 지금 의석으로 어림
    const vs = Object.fromEntries(PIDS.map(x => [x, sum(regionList.map(r => r.voters * r.pub(x)))])), dS = x => x === id ? V : x === 'O' ? 0 : sum(Object.values(party(x).seatRec?.d || {}));
    const pr = m => Logic.allocatePR(PIDS.map(x => ({ id: x, votes: vs[x] * (x === id ? m : 1), district: dS(x) })))[id], dp = (pr(1.1) - pr(1 / 1.1)) / (2 * Math.log(1.1));
    V += pr(1);
    if (vs[id] > 0) for (const r of regionList) el[r.k] += dp * r.voters * r.pub(id) / vs[id];
  }

  const tt = sum(Object.values(thr));
  return { type: e.type, c, V, el, thr, thrK, play: sum(Object.values(el)) / PLAY_REF[e.type], thrP: tt ? (thr.P || 0) / tt : 0 };
}

const fcOf = id => forecastCache[id] ??= forecast(id);

// 유세·봉사 지역 고르기. 예전 식(dumb): 선거운동기간엔 (선거인 × 접전도), 평소엔 (선거인 × 그 당 지역 강세 × 신뢰 낮은 곳 다지기)
// 새 식: 선거운동기간엔 방문 한 번이 늘리는 기대 성과(탄력성 × 유세 효과 증가분 ÷ 지금 배율), 평소엔 다음 선거 탄력성(최대 1로 맞춤) × 신뢰 다지기 여지
const wPick = w => { const ws = regionList.map(w); let x = random() * sum(ws); return regionList.find((r, i) => (x -= ws[i]) < 0) || regionList[0]; };

function rivPick(id, camp) {
  const f = smart(id) && fcOf(id);
  if (!f) return wRegion(r => camp ? rivClose(id, r.k) + 0.02 : ideoFit(ideoOf(id), r.leanNow) * (1.5 - party(id).regTrust[r.k] / 100));
  const m = Math.max(1e-9, ...Object.values(f.el)), c = f.c;
  return wPick(r => { const k = r.k, e = f.el[k] / m;
    if (camp && c) { const b = Election.regFx(c, id, k); return e * (0.1 * (0.5 + party(id).regTrust[k] / 100) * (1 - b / 0.3) + 0.002) / campMul(c, id, k, k) + 0.002; }
    return (1.5 - party(id).regTrust[k] / 100) * (0.15 + e); });
}

// 그 선거에 우리 후보가 그 지역에 나왔는지
const myRun = (c, k) => Election.filing(c) && (c.type === 'pres' || (c.type === 'nat' ? distCands(c, k).length > 0 : !!Election.gov(c, k)));

// 다른 당 주간 방침(L.POSTURES): 매주 Logic.rivalPolicy(선거 일정·격차·공세 기억·지지층) 확률로 고르되 절반은 지난 방침 유지. 방침은 아래 행동 확률만 바꾸고 효과 식은 그대로
// RIV_MIX: 0이면 방침이 행동에 영향 없음, 1이면 POST_FX 그대로. POST_FX 배율: [선거운동 비중, 방송 광고, 네거티브 공세, 호재 보도, 실언]
const RIV_MIX = +(/[?&]dev\b/.test(location.search) && location.search.match(/[?&]mix=([\d.]+)/)?.[1] || 0.6); // ?dev&mix=0: 밸런스 비교용
const POST_FX = { campaign: [1.15, 1.25, 1, 1, 1], policy: [0.6, 0.8, 0.6, 1.4, 1], attack: [1, 1, 1.7, 0.8, 1.3], coalition: [0.9, 1, 0.4, 1.1, 1], lowkey: [0.8, 0.7, 0.4, 0.9, 0.5] };
const POST_WIRE = { campaign: '선거 총력 체제 돌입', policy: '민생 정책 행보에 집중', attack: '공세 수위 끌어올려', coalition: '연대·협력 행보 강화', lowkey: '몸 낮추기… 당분간 말 아껴' };
const postFx = (id, i) => 1 + RIV_MIX * ((POST_FX[party(id).plan?.k]?.[i] ?? 1) - 1);

// 다른 당 공세 기억(Logic.bfRate): S.amem[사건 종류] = 우리가 그 사건에서 공세를 얼마나 되받아쳤나(모든 당이 봄). 당별 공세 성적은 당 객체 party(id).amem = [공세 수, 역풍 수], 매주 0.96배로 옅어짐
const AM_DECAY = 0.96;
const amem = k => ((GameState.current.amem ??= {})[k] ??= [0, 0]);
const pmem = id => id === 'P' || id === 'O' ? [0, 0] : (party(id).amem ??= [0, 0]); // 우리 당·무소속엔 공세 성적이 없음(읽는 곳도 없어 버리는 배열)
const amAtk = (ev, id, s) => { amem(ev)[0] += s; pmem(id)[0] += s; };
const amBf = (ev, id, s) => { amem(ev)[1] += s; pmem(id)[1] += s; };
const amP0 = id => clamp(0.3 + tGap(id) / 100, 0.05, 0.8); // 사전 역풍 확률: 우리 신뢰가 그 당보다 높을수록 큼
const rivBf = id => Logic.bfRate(party(id).amem, amP0(id));
const tierNat = id => { const ts = regionList.map(r => party(id).tier[r.k]); return ts[0].map((_, i) => sum(ts.map(t => t[i])) / ts.length); };

// 사건 공세 [이득, 역풍 손해](지지율 %p쯤): 소속 정치인 논란, 억까, 검찰 고발. 방침 보정: 공세 방침이면 더 나서고 몸 낮추기면 덜
const ATK_EV = { self: [1.2, 1.5], smear: [1, 1.2], accuse: [1.5, 2] }, POST_X = { attack: 0.3, policy: -0.1, lowkey: -0.4 };

// 이번 사건에 누가 얼마나 세게 나설지: 당마다 Logic.atkU(역풍 확률은 우리가 그 사건에서 되받아친 기록)를 따져 가장 이득인 당이 나서고, 세기는 softmax.
// 관계가 나쁠수록 더 나섬. full이면 맹공·침묵만(고발). 아무도 안 나서면 null, 나서면 { id, s: 0.5 논평 | 1 맹공 }
function atkWho(ev, ids = TR_IDS, full = false) {
  const [g, b] = ATK_EV[ev];
  // 새 AI: 우리 당이 그 당의 승패 직전 경기에서 위협일수록, 선거가 가까울수록 이득이 큼(×0.68~1.25)
  const gOf = id => { const f = smart(id) && fcOf(id); if (!f) return g; const wk = (nextElection()?.day - Clock.day) / 7 || 52; return g * (0.85 + 0.4 * f.thrP) * (0.8 + 0.2 * (1 - Math.min(wk, 52) / 52)); };
  const cs = ids.map(id => { const u = Logic.atkU(gOf(id), b, Logic.bfRate(GameState.current.amem?.[ev], amP0(id)), tierNat(id), (POST_X[party(id).plan?.k] || 0) - (party(id).rel || 0) / 200);
    return { id, u: full ? [u[0], u[2]] : u, z: Math.max(...u) + randomBetween(-0.1, 0.1) }; });
  const c = cs.sort((x, y) => y.z - x.z)[0], i = Logic.softPick(c.u, random(), 0.2), s = full ? i : i / 2;
  return s ? { id: c.id, s } : null;
}

// 사건 소식·본문의 공세 문구: 맹공 | 논평 | 침묵
const atkSay = (a, hard, soft) => !a ? '다른 당들은 말 아껴' : `${partyName(a.id)} ${a.s < 1 ? soft : hard}`;
const atkBody = (a, hard, soft) => !a ? '다른 당들은 아직 말을 아끼지만 보도가 이어지며' : `${partyName(a.id)}이(가) ${a.s < 1 ? soft : hard}`;

const rivCtx = id => {
  const e = nextElection();
  return { wk: e ? (e.day - Clock.day) / 7 : 52, camp: Calendar.camps().some(inCampaign) ? 1 : 0, seats: seatTotal(id), gap: party(id).poll - Math.max(...['P', ...TR_IDS].filter(x => x !== id).map(x => party(x).poll)),
    pres: presidency.party === id ? 1 : 0, appr: presidency.appr, hit: (Clock.day - (GameState.current.rhit?.[id] ?? -999)) / 7, bf: rivBf(id), tg: tGap(id), t: tierNat(id), ...(smart(id) && fcOf(id) ? { play: fcOf(id).play, thrP: fcOf(id).thrP } : {}) };
};

function rivPlan(id) {
  const p = Logic.rivalPolicy(rivCtx(id)), P = party(id);
  if (!(P.plan && random() < 0.5)) {
    let x = random(); const k = Logic.POSTURES.find((_, i) => (x -= p[i]) < 0) || Logic.POSTURES[0];
    if (P.plan && P.plan.k !== k) press.report('hall', `${partyName(id)}, ${POST_WIRE[k]}`, { stance: 1 }); // 기조 뉴스: 탭·브리핑엔 안 나옴(효과는 아래 방침 값이 줌)
    P.plan = { k, d: Clock.day };
  }
}

function rivalWeek() {
  const camps = Calendar.campaigning();
  fadeAttackMemory();
  for (const id of TR_IDS) rivalTurn(id, camps);
}

function fadeAttackMemory() {
  for (const k in GameState.current.amem || {}) GameState.current.amem[k] = GameState.current.amem[k].map(x => x * AM_DECAY);
  for (const id in GameState.current.parties) { const P = GameState.current.parties[id]; if (P.amem) P.amem = P.amem.map(x => x * AM_DECAY); }
}

function rivalTurn(id, camps) {
  forecastCache[id] = forecast(id); // 이번 주 선거 예측(방침·유세·광고·네거티브·사건 공세가 같이 씀)
  rivPlan(id);
  if (!seatTotal(id) && random() < 0.25) return; // 원외 정당은 가끔 쉼
  rivalCanvass(id, camps);
  const forecastNow = smart(id) && forecastCache[id];
  rivalAds(id, camps, forecastNow);
  for (const c of camps) rivalSmear(id, c, forecastNow);
  rivalNews(id);
}

function rivalCanvass(id, camps) {
  for (let i = 0, n = seatTotal(id) >= LAW.caucus ? 4 : 3; i < n; i++) {
    const camp = camps.length && random() < Math.min(0.95, 0.8 * postFx(id, 0)), k = rivPick(id, camp).k;
    rfameAdd(id, 0.3); // 우리 봉사활동·거리 유세와 같음
    if (camp) {
      const m = 0.5 + party(id).regTrust[k] / 100; // 우리 거리 유세와 같은 식
      for (const c of camps) { const b = Election.regFx(c, id, k); Election.setRegFx(c, id, k, Math.min(0.3, b + 0.1 * m * (1 - b / 0.3) + 0.002)); }
    } else trustAt(k, 0.8, id);
  }
}

// 방송 광고: 우리와 같은 식(최대 +9%). 교섭단체는 거의 매주, 작은 당은 가끔. 대선에 후보가 없으면 안 함
// 새 AI는 걸린 경기가 많을수록 광고를 더 함(광고는 비용이 없어 줄일 이유는 없음)
function rivalAds(id, camps, forecastNow) {
  const adMul = forecastNow ? clamp(0.8 + forecastNow.play, 1, 1.3) : 1;
  for (const c of camps) if ((c.type !== 'pres' || (Election.rivals(c)[id] && uniId(c) !== id)) && random() < (seatTotal(id) >= LAW.caucus ? 0.8 : 0.4) * postFx(id, 1) * adMul) { const n = Election.natFx(c, id); Election.setNatFx(c, id, Math.min(0.09, n + 0.025 * (1 - n / 0.09) + 0.001)); }
}

const SAME_CAMP_NEG = 0.25;

// 네거티브 공세. 예전 식(dumb): 우리 후보가 나온 지역 중 우리 몫이 그 당의 0.8배 이상인 곳의 우리 당
// 새 식: 승패 직전 경기에서 가장 센 상대(우리 당이든 다른 당이든)를 그 무게대로 골라 침. 우리 당을 칠 땐 역풍 기억이 걸림
function rivalSmear(id, c, forecastNow) {
  const [r, tg] = smearTarget(id, c, forecastNow);
  if (!r) return;
  const io = ideoMap(), same = forecastNow && io[id] * io[tg] > 0; // 같은 진영끼리는 표를 나눠 먹는 사이라 공세를 자제(새 식만)
  if (random() >= 0.5 * postFx(id, 2) * (tg === 'P' ? clamp(1.3 - rivBf(id), 0.3, 1.2) * difficulty().fail : 1) * (same ? SAME_CAMP_NEG : 1)) return; // 공세가 역풍을 맞아 온 당은 우리 당을 덜 침
  if (tg === 'P') smearPlayer(id, c, r); else smearRival(id, c, r, tg);
}

// [지역, 노릴 당]. 노릴 곳이 없으면 []
function smearTarget(id, c, forecastNow) {
  if (forecastNow && forecastNow.c === c) {
    const xs = regionList.flatMap(x => Object.entries(forecastNow.thrK[x.k]).filter(([o]) => o !== 'P' || myRun(c, x.k)).map(([o, w]) => [x, o, w]));
    if (!xs.length) return [];
    let y = random() * sum(xs.map(x => x[2]));
    return xs.find(x => (y -= x[2]) < 0) || xs[0];
  }
  const hot = regionList.filter(x => myRun(c, x.k) && rivShare('P', x.k) >= 0.8 * rivShare(id, x.k));
  return hot.length ? [pick(hot), 'P'] : [];
}

const smearRegion = (c, partyId, k) => Election.setRegFx(c, partyId, k, Math.max(-0.15, Election.regFx(c, partyId, k) - 0.04));

function smearPlayer(id, c, r) {
  smearRegion(c, 'P', r.k); GameState.current.buzz -= 0.5; // 우리 유세가 없으면 마이너스까지
  press.report('hall', `${partyName(id)}, ${r.n}서 ${party('P').name} 겨냥 네거티브 공세`, { fx: () => relAdd(id, -1, `${r.n} 네거티브 공세`) });
}

// 다른 당끼리: 그 지역 유세 효과 −0.04, 전국 지지 −0.2(다른 당 지지는 하루 1%씩만 회복해, 하루 3%씩 식는 우리 당 화제성 −0.5와 누적 피해가 비슷)
function smearRival(id, c, r, tg) {
  press.report('hall', `${partyName(id)}, ${r.n}서 ${partyName(tg)} 겨냥 네거티브 공세`, { fx: () => { smearRegion(c, tg, r.k); party(tg).rw = Math.max(1, party(tg).rw - 0.2); } });
}

function rivalNews(id) {
  const vol = party(id).vol || 1;
  if (random() < 0.3 * postFx(id, 3)) rivalGoodNews(id, vol);
  if (random() < 0.06 * postFx(id, 4)) rivalGaffe(id, vol);
}

function rivalGoodNews(id, vol) {
  press.report('hall', `${partyName(id)} ${pick(RIV_GOOD)}`, { fx: () => { trustAll(id, 1.5); rfameAdd(id, 1); party(id).rw += 0.3 * vol; } });
}

function rivalGaffe(id, vol) {
  const hit = randomBetween(2.5, 5.5);
  press.report('hall', `${partyName(id)} ${pick(RIV_GAFFE)}`, { fx: () => { party(id).rw = Math.max(1, party(id).rw - hit * 0.5 * vol); trustAll(id, -hit * 0.3); (GameState.current.rhit ??= {})[id] = Clock.day; } });
}

// ---------- TV 토론: 선거방송토론위원회 주관(공직선거법 제82조의2). 정해진 날 모든 후보가 함께 나옴 ----------
// 대선은 초청 토론회 3회(선거일 21·14·8일 전), 지방선거는 시·도마다·총선은 지역구마다 1회(14일 전)
// 초청 대상: 국회 5석 이상 정당·직전 비례 득표 3% 이상 정당·여론조사 5% 이상(무소속은 초청 외). 초청 외 후보는 첫 토론일 '초청 외 토론회'에 한 번(시청자가 적어 효과 절반)
const DEB_UP = 0.035, DEB_DOWN = -0.02;
const DEB_OUT = '<p class="tip">우리 후보는 초청 대상(국회 5석·직전 비례 3%·여론조사 5% 중 하나)이 아니라 초청 외 토론회에만 나갔습니다.</p>';
const debInvited = id => id !== 'O' && (seatTotal(id) >= 5 || (party(id).lastVote || 0) >= 0.03 || party(id).poll >= 5); // 초청 기준은 발표된 여론조사

// 토론 자리: [자리 키(득표 계산의 race와 같음), [[당, 후보]…]]
function debRaces(c) {
  if (c.type === 'pres') return [['pres', [...Object.keys(Election.rivals(c)).filter(id => id !== uniId(c)).map(id => [id, figureById(Election.rivals(c)[id].person) || Election.rivals(c)[id]]), ...(Election.presCand(c) ? [['P', live(Election.presCand(c))]] : [])]]];
  return regionList.flatMap(r => (c.type === 'gov' ? [r] : r.districts).map(d => { // 자리 키: 지방선거는 지역 키, 총선은 선거구 번호
    const key = c.type === 'gov' ? r.k : d.id, slot = Election.slot(c, key) || {}, p = c.type === 'gov' ? Election.gov(c, r.k) : myDist(c, d);
    return [key, [...Object.keys(slot).filter(id => rvOut(slot[id])).map(id => [id, figureById(slot[id].person)]).filter(x => x[1]), ...(p ? [['P', live(p)]] : [])], r.k];
  }));
}

// 후보마다 역량만큼 선전(+3.5%)·고전(−2%). 그 선거구 득표력(c.db)에 쌓이고, 나온 사람은 이름이 알려짐
function debate(c) {
  const days = KINDS[c.type].debates;
  c.debN ??= 0;
  while (c.debN < days.length && Clock.day >= c.day - days[c.debN]) holdDebate(c, ++c.debN);
}

function holdDebate(c, n) {
  const inv = Object.fromEntries(['P', ...TR_IDS, 'O'].map(id => [id, debInvited(id)]));
  const seen = judgeDebate(c, n, inv);
  if (c.type === 'pres') presDebateReport(c, n, seen);
  else if (seen.length) raceDebateReport(c, seen, inv);
}

// 후보마다 선전·고전을 판정해 득표력·인지도에 반영. 돌려주는 것: 나온 후보 [{ id, p, ok, inv 초청 여부, rk 지역 }]
function judgeDebate(c, n, inv) {
  const seen = [];
  for (const [race, cs, rk] of debRaces(c)) for (const [id, p] of cs) {
    if (!inv[id] && n > 1) continue; // 초청 외 후보는 첫 토론일 한 번만
    const ok = random() < p.skill / 100 * 0.7 + 0.15, w = inv[id] ? 1 : 0.5;
    Election.addRaceFx(c, id, race, (ok ? DEB_UP : DEB_DOWN) * w);
    pFame(p, (ok ? 3 : 1) * w);
    seen.push({ id, p, ok, inv: inv[id], rk });
  }
  return seen;
}

function presDebateReport(c, n, out) {
  const line = x => `${x.p.name}(${partyName(x.id)}) ${x.ok ? '선전' : '고전'}${x.inv ? '' : ' | 초청 외 토론회'}`;
  wire(`${c.name} ${n}차 TV 토론: ${out.map(line).join(', ')}`);
  if (!out.length) return;
  const me = out.find(x => x.id === 'P'), t = `${c.name} ${n}차 TV 토론회가 열렸습니다. ${out.map(line).join(' | ')}`;
  addLog(t, !me || me.ok ? 'ok' : 'bad');
  queueTurnPopup({ title: `대선 TV 토론 ${n}차`, html: `<p>${escapeHtml(t)}</p>${me && !me.inv ? DEB_OUT : ''}` });
}

// 총선·지방선거: 당별 선전·고전 수, 우리 후보는 지역별 이름까지
function raceDebateReport(c, seen, inv) {
  const mine = [0, 0], tally = {}, byReg = {};
  for (const { id, p, ok, rk } of seen) {
    (tally[id] ??= [0, 0])[ok ? 0 : 1]++;
    if (id === 'P') { mine[ok ? 0 : 1]++; ((byReg[rk] ??= [[], []])[ok ? 0 : 1]).push(p.name); }
  }
  if (mine[0] + mine[1]) addLog(`${c.name} 후보자 TV 토론회: 우리 후보 ${mine[0]}곳 선전 | ${mine[1]}곳 고전`, mine[0] >= mine[1] ? 'ok' : 'bad');
  const note = mine[0] + mine[1] && !inv.P ? DEB_OUT : '';
  queueTurnPopup({ title: `${c.name} TV 토론회 결과`, wide: true, html: `<div class="tblwrap"><table><thead><tr><th>정당</th><th class="r">선전</th><th class="r">고전</th></tr></thead><tbody>${debPartyRows(tally)}</tbody></table></div>
        ${debOurList(byReg)}${note}` });
}

const debPartyRows = tally => ['P', ...TR_IDS, 'O'].filter(id => tally[id]).map(id => `<tr><td>${byPill(id)}</td><td class="r num">${tally[id][0]}</td><td class="r num">${tally[id][1]}</td></tr>`).join('');

function debOurList(byReg) {
  const tag = (xs, i) => xs.length ? `<span class="${i ? 'bad' : 'ok'}">${i ? '고전' : '선전'}</span> ${escapeHtml(xs.join(', '))}` : '';
  const names = R_ADM.filter(r => byReg[r.k]).map(r => `<li><b style="flex:none;min-width:64px">${r.n}</b><span>${byReg[r.k].map(tag).filter(Boolean).join(' | ')}</span></li>`).join('');
  return names ? `<h3 style="margin-top:14px">우리 후보</h3><ul class="log" style="max-height:40vh;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--border) transparent">${names}</ul>` : '<p class="small muted" style="margin-top:10px">이번 선거에 우리 당 후보는 나가지 않았습니다.</p>';
}

// 턴이 진행 중일 때만: 턴이 끝난 뒤 차례로 띄울 팝업
function queueTurnPopup(popup) { if (turnStart) (turnStart.pops ??= []).push(popup); }

// ---------- 턴: 1턴 = 1주. 행동력을 쓰고 '턴 종료'하면 7일이 하루씩 흐름 ----------
const TURN = 7;
const apMax = () => START_ACTION_POINTS + (activeCamps().length ? 1 : 0); // 선거운동기간엔 +1

// 행정 행동력은 따로: 우리 당 광역단체장 1명이면 1, 2명마다 1씩 더(1→1, 2~3→2, 4~5→3 …)
const aapMax = () => { const n = govCount('P'); return n ? 1 + Math.floor(n / 2) : 0; };
const turnNo = () => Math.floor(Clock.day / TURN) + 1;
let left = 0, turnTimer = null, turnStart = null;
const stopTurn = () => { left = 0; turnStart = null; }; // 턴 진행을 끝냄(게임 오버·불러오기·새 게임)

function endTurn(sure) {
  if (!GameState.current || GameState.current.over || left || turnStart || modalOpen) return;

  // 행동력이 남았으면 한 번 더 묻기. 첫 버튼(계속)에 포커스가 가서 Space 연타로 넘어가지 않음
  // 설정에서 끈 쪽은 남아 있어도 묻지 않음
  const ap = Sound.set.confAp ? GameState.current.ap : 0, aap = Sound.set.confAap && !anyAuto() ? GameState.current.aap : 0; // 자동화한 지사가 있으면 남은 행정 행동력은 자동화 몫
  if (sure !== true && (ap > 0 || aap > 0)) return ScreenRequests.openModal({ title: '턴을 종료할까요?',
    html: `<p>${[ap ? `행동력 <b>${ap}</b>` : '', aap ? `행정 행동력 <b>${aap}</b>` : ''].filter(Boolean).join(', ')}이(가) 남아 있습니다. 남은 행동력은 다음 턴으로 넘어가지 않습니다.</p><p class="small muted">이 확인은 설정에서 끌 수 있습니다.</p>`,
    buttons: [{ t: '계속 행동하기', pri: true }, { t: '턴 종료', fn: () => endTurn(true) }] });
  ScreenRequests.sfx('click');

  // 권한 요청은 사용자 입력 중에만 됨. 이미 허용됐으면 창 없이 넘어감
  if (saveDir) saveDir.requestPermission({ mode: 'readwrite' }).catch(() => { });
  turnStart = { day: Clock.day, money: GameState.current.money, mem: totalMembers(), sup: GameState.current.pub.P };
  for (const x of allNews()) if (x.n && x.d <= Clock.day - TURN) delete x.n; // NEW는 지난 턴 안에 나온 소식까지
  if (anyAuto()) localAdmin.autoRun();
  left = TURN; runTurn();
}

// 이벤트 모달이 뜨면 멈추고, 닫히면 closeModal이 다시 이어감. 7일이 끝나면 주간 브리핑
function runTurn() {
  clearTimeout(turnTimer);
  if (GameState.current.over) return stopTurn();
  if (modalOpen) return;

  if (left) {
    tick(); if (GameState.current.over) return stopTurn(); // gameOver가 이미 저장·정리함
    left--;

    if (!left) {
      GameState.current.ap = apMax(); GameState.current.aap = aapMax(); assembly.step();
      pollTake(); pushCap(GameState.current.hist, snapPoll(), 260); // 지지율 추이: 매주(옛 저장 파일은 그 전까지 월별)
      if (turnNo() % 3 === 0) outFill(GameState.current, 1); // 교섭 명단 밖 원외 인사는 3턴마다 새 얼굴로
      if (turnNo() % 2 === 0) GameState.current.issue = pick(ISSUES.filter(i => i.k !== GameState.current.issue)).k; // 쟁점은 2턴마다 반드시 다른 분야로. 플레이어에겐 뉴스로만 드러남
      turnStart.pactEnd = Object.keys(GameState.current.pacts).filter(id => GameState.current.pacts[id] <= Clock.day); turnStart.pactEnd.forEach(id => delete GameState.current.pacts[id]); makeNews(); regionNews(); localAdmin.rivalRun(); standExpire();
      const ready = readyWatched(turnStart.day); addAlerts(ready); ScreenRequests.save(); saveToDir(); saveToSlots(); ScreenRequests.renderAll();
      // 배지는 그 탭을 보고 있으면 바로 사라지므로, 어느 탭에 있든 보이게 토스트로도 알림
      if (ready.length) ScreenRequests.toast(ready.map(k => isNeg(k) ? negLabel(k) : ACT[k].n).join(', '), '', '턴 회복');
    }

    return (turnTimer = setTimeout(runTurn, 90));
  }

  if (turnStart) {
    const t = turnStart, pops = t.pops || []; turnStart = null;
    // 법안 공조 협약 만료
    if (t.pactEnd?.length) { const ns = t.pactEnd.map(partyName).join('·'); addLog(`${ns}과(와)의 법안 공조 협약이 끝났습니다.`);
      pops.push({ title: '법안 공조 협약 종료', html: `<p>${escapeHtml(ns)}과(와)의 법안 공조 협약 기간이 끝났습니다. 이제 그 당 의원들은 우리 법안에 예전처럼 판단합니다. 정당 탭에서 협약을 다시 맺을 수 있습니다.</p>` }); }
    // 턴 시작 팝업을 차례로 띄우고, 마지막 확인 뒤 주간 브리핑
    const next = () => { const x = pops.shift(); if (!x) return brief(t); ScreenRequests.openModal({ ...x, dismiss: false, buttons: [{ t: '확인', pri: true, fn: next }] }); };
    next();
  }
}

const briefPills = r => { const d = (n, f) => (n >= 0 ? '+' : '') + f(n); return `<div class="legend"><span class="pill">자금 ${d(r.dm, formatWon)}</span><span class="pill">당원 ${d(r.dmem, n => n.toLocaleString())}</span><span class="pill">지지율 ${d(r.dsup, n => n.toFixed(1) + '%p')}</span></div>`; };
const noteList = ns => `<ul class="log">${ns.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`;

// 재사용 알림: 지정한 활동 중 이번 턴 사이에 재사용 대기가 끝났고 지금 할 수 있는 것
// 교섭 알림 키: neg:A(정당) | neg:12(원내 의원·원외 인사의 인물 번호). 상대가 사라졌으면 null
function negLabel(k) {
  const x = k.slice(4);
  if (GameState.current.parties[x]) return `${party(x).name}`;
  if (!/^\d+$/.test(x)) return null;
  const mp = liveMPs().find(y => y.id === +x); if (mp) return `${mp.name} 의원`;
  const m = outList().find(y => y.id === +x); return m ? `${m.name} ${m.title}` : null;
}

const isNeg = k => k.startsWith('neg:');
const canNow = k => isNeg(k) ? negLabel(k) && !negWhy(k) && GameState.current.phase === 'reg' : ACT[k] && !blockReason(k);

const readyWatched = d0 => {
  for (const k in GameState.current.watch) if (isNeg(k) && !negLabel(k)) delete GameState.current.watch[k]; // 떠난 상대의 알림은 정리
  return Object.keys(GameState.current.watch).filter(k => GameState.current.watch[k] && (GameState.current.cd[k] || 0) > d0 && GameState.current.cd[k] <= Clock.day && canNow(k));
};

// 다시 할 수 있게 된 알림은 탭 이름 옆 숫자로: 활동(act) | 교섭(neg). 그 탭에 들어가면 사라짐
const negParty = k => TR_IDS.includes(/^neg:(\w+)$/.exec(k)?.[1]); // 정당 교섭 알림 키(neg:당 id). 분당으로 생긴 당도 포함
const addAlerts = ks => { for (const k of ks) { const a = GameState.current.alerts[negParty(k) ? 'party' : isNeg(k) ? 'neg' : k === 'talent' ? 'people' : k === 'bill' || k === 'question' || k === 'audit' ? 'office' : 'act']; if (!a.includes(k)) a.push(k); } };

// 브리핑은 언론 탭에서 다시 볼 수 있게 남겨 둠(최근 2년)
function brief(t) {
  const r = { d: Clock.day, dm: GameState.current.money - t.money, dmem: totalMembers() - t.mem, dsup: GameState.current.pub.P - t.sup }; // 헤드라인·법안 소식은 언론사 객체가 가짐
  pushCap(GameState.current.briefs, r, 104); ScreenRequests.save();
  const wk = press.items().filter(x => x.d > Clock.day - TURN);

  // 브리핑엔 국회·청와대 주요 소식만 분야별 최근 4건(국회는 이번 주 법안 진행이 먼저). 지방 정부·지역과 나머지는 언론 탭에서
  let more = 0;
  const pol = ['hall', 'pres'].map(c => { const ws = wk.filter(x => x.c === c || (c === 'hall' && x.c === 'scandal')), ls = [...(c === 'hall' ? ws.filter(x => x.ref != null).map(x => x.t) : []), ...ws.filter(x => c !== 'hall' || x.ref == null).map(x => x.t).reverse()];
    more += Math.max(0, ls.length - 4);
    return ls.length ? `<div><h4>${WIRE_C[c]}</h4>${noteList(ls.slice(0, 4))}</div>` : ''; }).join('');
  more += wk.filter(x => x.c === 'gov' || x.c === 'reg').length;

  ScreenRequests.openModal({
    title: `${turnNo()}턴 | 주간 브리핑`, wide: true,
    html: `<p class="small muted" style="margin-top:-6px">${fdate(Clock.day)}</p>${briefPills(r)}
      <div class="bsplit"><section><h3>헤드라인 뉴스</h3>${newsList()}</section><section><h3>정치 뉴스</h3>${pol ? `<div class="bpol">${pol}</div>` : '<p class="empty">이번 주 주요 정치 소식이 없습니다.</p>'}${more ? `<p class="small muted">지방 정부·지역 등 소식 ${more}건 더 — 언론 탭에서 볼 수 있습니다.</p>` : ''}</section></div>`,
    buttons: [{ t: '확인', pri: true }, { t: '언론 보기', fn: () => { currentTab = 'log'; ScreenRequests.renderAll(); } }],
  });
}

const duesM = () => totalMembers() * (GameState.current.up.digital ? 0.35 : 0.25) * 1000; // 월 당비(매월 1일)
