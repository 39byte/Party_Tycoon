'use strict';
// ---------- state ----------
function newState(form) {
  GameState.replace({
    v: SaveFormat.VERSION, day: 0, diff: form.diff,
    parties: Object.fromEntries(['P', ...CORE_IDS, 'O'].map(id => [id, Party.fresh(id, { ...(id === 'P' ? { name: form.name, color: form.color, ideo: +form.ideo, slogan: form.slogan, home: form.home, fame: 2, unity: 70 } : id === 'O' ? {} : { rel: 0 }), seats: { d: {}, pr: 0 }, lastVote: { A: 0.36, B: 0.37, C: 0.12, D: 0.1, P: 0 }[id] })])),
    phase: 'prep', regDay: null, money: Logic.DIFF[form.diff].money,
    support: 0.3, buzz: 0, rw: { A: 35 + gauss() * 2.5, B: 37 + gauss() * 2.5, C: 8.3 + gauss() * 0.8, D: 8.6 + gauss() * 0.8, O: 3 }, // 게임마다 조금씩 달라서 게임 전 대선 결과가 한쪽으로 쏠리지 않음 rfame: Object.fromEntries(TR_IDS.map(id => [id, party(id).refFame])),
    up: {}, cd: {},
    regions: Object.fromEntries(regionList.map(r => [r.k, Region.fresh(r.k, { members: r.k === form.home ? LAW.founders : 0, lean: +clamp(r.lean + gauss() * r.sw, -1, 1).toFixed(3) })])), // 지역 성향을 게임마다 조금씩 다르게 → 기존 국회·지사·게임 전 대선과 이후 지역 지지율 모두 반영
    presidency: Presidency.from({ party: 'O', name: '', since: -200, appr: 50 }) /* 게임 전 대선 전까지 자리만(인재풀을 내각으로 빼가지 않게) */,
    everNat: false, lastPart: null, people: new Map(), elections: {}, done: {}, results: [], assembly: new Assembly(), hist: [], log: [], risks: [],
    pending: [], queue: [], ach: {}, ap: START_ACTION_POINTS, issue: 'econ', fund: { year: 2026, raised: 0 }, ledger: { cur: {}, last: {} },
    negDays: 0, grace: null, over: null, ended: false, natv: 1, tempov: 1, tempoFrom: 0, // 새 게임: 총선 앞당김 없음, 처음부터 빠른 선거 일정
  });
  syncIds(GameState.current); freshWorld(GameState.current); SaveFormat.hydrate(GameState.current); // 이전 게임의 분당 당은 목록에서 비움
  GameState.current.tut = { seq: 'main', i: 0, open: {}, q: [], off: false }; // 튜토리얼·탭 잠금(새 게임만)
  addTo(GameState.current, 'pool', { id: 0, dpost: { p: 'P', k: 'lead' }, name: form.leader, gender: form.gender, age: +form.age, job: '당 대표', fame: 5, skill: 62, integ: 75, rec: [], ban: false, party: 'P', pos: 'pool', home: form.home }); // 대표는 창당 지역 출신
  // 기존 국회·지자체 구성(가상): 플레이어 없이 한 번 시뮬레이션
  const generalResult = simGeneral(null); OFFICES.mp.seatAll(generalResult);
  setVotes(GameState.current, { ...generalResult.pv, P: 0 });
  regSet(GameState.current, 'govParty', simGov(null).win); rgovSync(GameState.current);
  figSync(GameState.current); // 현직 의원 300명·광역단체장 전원
  const prePresident = prePres(); poolTake(prePresident.win, prePresident.src[prePresident.win]); // 게임 전 대선 당선자가 현 대통령
  presidency.renew({ party: prePresident.win, name: prePresident.src[prePresident.win].name, since: -200, job: prePresident.src[prePresident.win].job, gender: prePresident.src[prePresident.win].gender, age: prePresident.src[prePresident.win].age, fame: prePresident.src[prePresident.win].fame, skill: prePresident.src[prePresident.win].skill, integ: prePresident.src[prePresident.win].integ, ...aptKeep(prePresident.src[prePresident.win]) }); presidency.appr = presidency.a0 = presidency.apprStart(prePresident.win);
  rcabSync(GameState.current); // 그 당 내각
  setRoster(GameState.current, genMPs(GameState.current));
  for (let i = 0; i < 3; i++) addTo(GameState.current, 'pool', genPerson());
  addLog(`${party('P').name} 중앙당창당준비위원회 결성 신고 완료 (발기인 ${LAW.founders}명, 정당법 제6조). 6개월 안에 창당을 마쳐야 합니다.`, 'ok');
  pollTake(); GameState.current.hist.push(snapPoll());
  makeNews();
}
// 새 게임의 뼈대(newState의 S)에서 처음 값이 필요한 칸을 v3 한 판으로 채움(S === o). 옛 저장을 v3로 바꾸는 일은 legacy.js 몫이고, 여기는 빈 상태에서 시작하는 값만 정함
function freshWorld(o) {
  const cell = v => Object.fromEntries(regionList.map(r => [r.k, v]));
  defTrust(o); defFame(o); o.diag = { hist: [], ev: {} };
  for (const [id, t] of Object.entries(seedTier(o))) o.parties[id].tier = t;
  seedReg(o); defSup(o); pollTake(); // 지역 진짜 지지율·지지층 첫 분포, 첫 여론조사
  o.cases = []; SaveFormat.shape(o); // shape가 언론사 기록(outlets)을 빈 채로 만듦
  o.later = []; o.seen = {}; o.presEarly = []; o.relLog = []; o.pacts = {}; o.fx = []; o.polUsed = []; o.briefs = []; o.stand = [];
  o.polOff = []; Object.assign(o.presidency, { a0: 58, gender: 'M', fame: Math.round(randomBetween(40, 70)), skill: Math.round(randomBetween(50, 85)), integ: Math.round(randomBetween(40, 85)) }); // 게임 전 대선 전까지 자리만 채움(곧 prePres 결과로 바뀜)
  o.aap = 0; o.watch = {}; o.alerts = { act: [], neg: [], people: [], office: [], party: [] };
  for (const m of genOuts(o)) { m.neg = 1; addTo(o, 'outs', m); } o.outNeg = 1; outFill(o); // 원래 원외 인사는 교섭 명단에
  o.vacant = []; o.inc = []; o.prList = []; o.pledges = [];
  o.posv = o.rosterv = o.opsv = o.wirev = o.uidv = 1; o.schedBase = schedBaseFor(o); o.schedv = 3;
  return wireUp(o);
}
// 지지층 계층 첫 분포(지역별): 당의 기본 분포(새로 만든 우리 당은 거의 중립, 거대 양당은 충성·혐오가 두꺼운 양극화, 작은 당은 그 사이)에서
// 지역 성향과 당 노선이 맞을수록 충성 쪽, 어긋날수록 혐오 쪽으로 옮김(대구의 한결당은 충성층이 두껍고, 전남광주에선 혐오층이 두꺼움). 옛 저장의 전국 계층(o.tier)이 있으면 모든 지역에 그대로 나눠 줌
function seedTier(o) {
  const seed = (t, d) => { for (let i = 0; i < 4; i++) t = Logic.tierShift(t, d); return t; }; // 한 칸씩 4번 옮겨 양 끝까지 차이가 나게
  const T0 = { P: [0.01, 0.06, 0.78, 0.1, 0.05], A: [0.15, 0.2, 0.3, 0.15, 0.2], B: [0.15, 0.2, 0.3, 0.15, 0.2], C: [0.04, 0.12, 0.6, 0.16, 0.08], D: [0.05, 0.12, 0.55, 0.16, 0.12] };
  return Object.fromEntries(Object.keys(T0).map(id => { const ideo = o.parties[id].ideo;
    return [id, Object.fromEntries(regionList.map(r => [r.k, o.tier?.[id] ? o.tier[id].slice() : seed(T0[id], (o.regions?.[r.k]?.leanNow ?? r.lean) * ideo * 30)]))]; }));
}
// 지역 진짜 지지율(정당 객체의 sup)이 없으면 전국 값(support·rw)을 지역 배율대로 나눠 만듦. regFacs가 S를 읽으므로 S가 o일 때 부름
function seedReg(o) {
  for (const id of RW_IDS) { const F = id === 'O' ? null : regFacs(id, false); o.parties[id].sup = Object.fromEntries(regionList.map(r => [r.k, (o.rw?.[id] ?? o.parties[id].base) * (F ? F[r.k] : 1)])); }
  const FP = regFacs('P', false), P = o.parties.P; for (const r of regionList) P.sup[r.k] ??= (o.support ?? 0.3) * FP[r.k];
  delete o.rsr; delete o.support; delete o.rw;
}
// 신뢰도는 지역별(우리 당 객체의 regTrust)로 관리. S.trust는 지역 평균을 읽고, 값을 바꾸면 그 차이만큼 모든 지역이 똑같이 움직임(전국 사건)
// 저장 파일에는 rtrust만 들어가도록 열거 불가 속성으로 둠
// 밸런스: 사건으로 깎이는 신뢰는 TRUST_DOWN배(잃기는 쉽게), 오르는 신뢰는 20 미만 TRUST_LOW배 | 20~곡선 시작점 TRUST_UP배 | 그 위로는 TRUST_UP배에서 점점 둔화(곡선 시작점: 우리 당 30, 다른 당 40). 평소 50으로 돌아가는 흐름엔 적용 안 함
const TRUST_DOWN = 1.3, TRUST_LOW = 0.5, TRUST_MID = 0.4, TRUST_UP = 0.6;
// 신뢰도가 낮은 구간(50 미만): 0이면 0.5배 ~ 50이면 1배. 지역 지지율 상승을 둔하게 함
const lowTrust = t => t < 50 ? 0.5 + t / 100 : 1;
// 지역 지지율 하락 배율: 신뢰도 0이면 2배 ~ 50이면 1배 ~ 100이면 0.5배
const trustFall = t => t < 50 ? 2 - t / 50 : 1.5 - t / 100;
// 시작점 s를 넘으면 오르는 폭이 e^(−(t−s)/25)배로 줄어 로그 곡선처럼 둔해짐(s+10 → 0.67배, s+20 → 0.45배, s+40 → 0.2배)
// 넘는 몫 r은 적분해서 t = s + K·ln(e^((t0−s)/K) + TRUST_UP·r/K)
const TRUST_SOFT = 40, TRUST_SOFT_P = 30, TRUST_K = 25; // 다른 당 | 우리 당
// d는 배율 적용 전 상승분. 구간마다 그 구간 배율로 써 나감(한 번에 오르든 나눠 오르든 결과 같음)
const trustUp = (d, t, soft) => {
  let x = t;
  for (const [hi, m] of [[20, TRUST_LOW], [soft, TRUST_MID]]) if (x < hi && d > 0) { const u = Math.min(d, (hi - x) / m); x += u * m; d -= u; }
  if (d > 0) x = soft + TRUST_K * Math.log(Math.exp((x - soft) / TRUST_K) + d * TRUST_UP / TRUST_K);
  return x - t;
};
// 지지층 계층은 지역마다(party(당).tier[지역] = [충성, 우호, 중립, 적대, 혐오] 비중). 그 지역 사건 크기를 계층 배율만큼 키우거나 줄이고(L.tierMul), 사건마다 그 지역 계층을 한 칸씩 옮김(Logic.tierShift)
// 진짜 계층은 플레이어에게 안 보이고, 화면엔 매주 여론조사로 발표한 값(S.pub.tier, pollTier)만 나옴. 무소속(O)은 없음
const tierIds = () => ['P', ...TR_IDS]; // 지지층 계층이 있는 당
const tierOf = (id, k) => party(id)?.tier?.[k];
// 우리 당 계층이 효과에 주는 영향: 난이도에 따라 혐오층 몫을 줄여 봄(화면의 지지층 비중은 그대로)
const tierFx = (id, k) => id === 'P' ? Logic.tierSoft(tierOf(id, k), difficulty().hate) : tierOf(id, k);
const tierHit = (id, k, d) => { const t = tierOf(id, k); if (t && d) party(id).tier[k] = Logic.tierShift(t, d); };
const trustScale = (d, t, id = 'P', k) => { const tt = tierFx(id, k); if (tt) d *= Logic.tierMul(tt, d); if (id === 'P') d = Logic.goodBad(d, difficulty()); return d > 0 ? trustUp(d, t, id === 'P' ? TRUST_SOFT_P : TRUST_SOFT) : d * TRUST_DOWN; }; // 우리 당은 난이도의 좋은·나쁜 효과 배율
// 우리 당 인지도: 사건으로 오르면 좋은 효과, 내리면 나쁜 효과 배율(난이도). 평소에 식는 몫은 fame0으로 배율 없이 바꿈. 값은 우리 당 객체(o.parties.P.fameRaw)가 들고, S.fame·S.fame0은 창구(저장 안 함)
function defFame(o) {
  const P = () => o.parties.P;
  Object.defineProperty(o, 'fame0', { configurable: true, enumerable: false, get: () => P().fameRaw, set(n) { P().fameRaw = clamp(n, 0, 100); } });
  Object.defineProperty(o, 'fame', { configurable: true, enumerable: false, get: () => P().fameRaw, set(n) { const v = P().fameRaw; P().fameRaw = clamp(v + Logic.goodBad(n - v, Logic.DIFF[o.diff] || Logic.DIFF.shadow), 0, 100); } });
}
function defTrust(o) {
  Object.defineProperty(o, 'trust', {
    configurable: true, enumerable: false,
    get() { return sum(regionList.map(r => o.parties.P.regTrust[r.k])) / regionList.length; },
    set(v) { const d = v - this.trust, t = o.parties.P.regTrust; for (const r of regionList) { t[r.k] = clamp(t[r.k] + trustScale(d, t[r.k], 'P', r.k), 0, 100); tierHit('P', r.k, d); } },
  });
}
// 다른 당(A·B·C)도 같은 규칙의 지역별 신뢰도 party(당).regTrust[지역]을 가짐. 무소속(O)은 없음
const TR_IDS = ['A', 'B', 'C', 'D'];
// 분당으로 생긴 당: S.parties[id] (from 갈라져 나온 당, refFame 인지도 기준값 …). 몇 개든 생길 수 있음(id는 XIDS에서 차례로)
// syncIds: 기본 4당(A~D) 밖의 id를 당 목록(TR_IDS·RW_IDS·QIDS·PIDS)에서 모두 빼고 o.parties대로 다시 넣음(새 게임·다른 저장 불러오기)
const CORE_IDS = ['A', 'B', 'C', 'D'], XIDS = ['E', 'H', 'I', 'J', 'K', 'L', 'N', 'Q', 'V']; // P 우리 | O 무소속 | U 무당층 | G 정부, 성별 F·M과 겹치는 글자는 쓰지 않음
function syncIds(o) {
  for (const a of [TR_IDS, RW_IDS, QIDS, PIDS]) for (let i = a.length - 1; i >= 0; i--) if (XIDS.includes(a[i])) a.splice(i, 1);
  for (const id of Object.keys(o?.parties || {})) if (XIDS.includes(id)) {
    TR_IDS.push(id);
    for (const a of [RW_IDS, QIDS, PIDS]) a.splice(a.indexOf('O'), 0, id);
  }
}
const setVotes = (o, m) => { for (const id in o.parties) o.parties[id].lastVote = m[id]; }; // 직전 총선 비례 득표율을 {당: 값}으로 통째로 바꿈
// 새 당 창당(분당): from 당 지지층의 share만큼을 떼어 감. 지지층 분포·노선은 from 당에서 물려받음. 더 만들 id가 없으면 null(무소속으로 흩어짐)
const XNAMES = ['새물결당', '한빛연대', '다온당', '이음당', '바른길당', '미래열린당', '새바람당', '늘푸른당', '한마음연대', '열린내일당'];
const XCOLORS = ['#9333EA', '#DB2777', '#65A30D', '#EA580C', '#0F766E', '#A21CAF', '#4D7C0F', '#B45309', '#475569'];
function newParty(from, fame, share) {
  const id = XIDS.find(x => !GameState.current.parties[x]); if (!id) return null;
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), near = (a, b) => sum(rgb(a).map((x, i) => Math.abs(x - rgb(b)[i]))) < 120; // 화면에서 헷갈릴 만큼 비슷한 색
  const rivals = parties(['P', ...TR_IDS]), usedN = rivals.map(p => p.name), usedC = rivals.map(p => p.color);
  const name = pick(XNAMES.filter(n => !usedN.includes(n))) || `${partyName(from)} 신당`, color = pick(XCOLORS.filter(c => !usedC.some(u => near(c, u)))) || pick(XCOLORS);
  const f0 = Math.round(clamp(fame, 30, 80));
  GameState.current.parties[id] = Party.fresh(id, { name, color, ideo: +clamp(ideoOf(from) + (random() < 0.5 ? -0.3 : 0.3), -1, 1).toFixed(1), base: 0, refFame: f0, fame: f0, from });
  syncIds(GameState.current);
  party(id).initState(from, share);
  return id;
}

const trMap = id => party(id).regTrust;
const trAvg = id => party(id).trustAvg;
// 한 지역에서만 생긴 일: 그 지역 신뢰도·계층만 바꿈
const trustAt = (k, d, id = 'P') => { const m = trMap(id); m[k] = clamp(m[k] + trustScale(d, m[k], id, k), 0, 100); tierHit(id, k, d); };
// 전국 사건(우리 당의 S.trust += d와 같음). 무소속은 무시
const trustAll = (id, d) => { if (id === 'P' || TR_IDS.includes(id)) for (const r of regionList) trustAt(r.k, d, id); };
// 신뢰도 차이(우리 − 상대): 해명·반박이 먹힐 확률과 공세 파장에 반영. 우리가 20 높으면 확률 +10%p, 공세 파장 ×0.8
const tGap = id => TR_IDS.includes(id) ? PlayerStanding.trust - trAvg(id) : 0;
const vsLuck = (p, id) => luck(p + clamp(tGap(id) / 200, -0.15, 0.15));
const gapHit = id => clamp(1 - tGap(id) / 100, 0.7, 1.3); // 상대가 우리를 칠 때 파장
const atkMul = id => 2 - gapHit(id); // 우리가 상대를 칠 때 파장
const gapNote = id => { const g = tGap(id); return Math.abs(g) < 5 ? '' : ` 우리 당 신뢰도(${PlayerStanding.trust.toFixed(0)})가 ${partyName(id)}(${trAvg(id).toFixed(0)})보다 ${g > 0 ? '높아 공세가 덜 먹히고 해명이 통하기 쉽습니다' : '낮아 공세가 더 먹히고 해명이 잘 안 통합니다'}.`; };
const okImg = u => u == null || /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u); // 사진은 업로드로 만든 data URL만
// 중앙당 사무처 운영비: 당원 관리·의원 지원 인력이 규모에 따라 늘어남
const officeCost = () => GameState.current.phase === 'prep' ? 5e6 : 1.5e7 + totalMembers() * 800 + seatTotal('P') * 1.5e7;
const seatTotal = id => sum(Object.values(party(id).seatRec.d)) + party(id).seatRec.pr;
const totalMembers = () => sum(regionList.map(r => region(r).members));
const chaptersOk = () => regionList.filter(r => region(r).chapter && region(r).members >= LAW.chapterMembers).length;
const govCount = id => regionList.filter(r => region(r).govParty === id).length;
// 인지도 하한: 의석·광역단체장·대통령이 있으면 그만큼 아래로 안 떨어짐(모든 당 같은 식)
const fameFloor = id => 2 + seatTotal(id) / 4 + govCount(id) * 2 + (presidency.party === id ? 10 : 0);
const rfameAdd = (id, d) => { const p = party(id); if (!p.isPlayer && p.fame != null) p.fame = clamp(p.fame + d, 0, 100); }; // 우리 당 인지도는 별도 규칙이라 다른 당만

function addLog(text, type = '') { pushCap(GameState.current.log, { d: Clock.day, t: text, c: type }, 400); }
function earn(n, cat) { GameState.current.money += n; GameState.current.ledger.cur[cat] = (GameState.current.ledger.cur[cat] || 0) + n; }
// 난이도(Logic.DIFF): 배후 세력이 기준. 지출은 모두 소모 비용 배율을 받음(벌금·추징은 판결 쪽에서 나쁜 효과 배율, 보조금 용도지정은 법정 배분이라 그대로)
const difficulty = () => Logic.DIFF[GameState.current?.diff] || Logic.DIFF.shadow;
const SPEND_RAW = new Set(['벌금·추징', '보조금 용도지정']);
const offOn = () => difficulty().offPlus !== Infinity; // 노선 역풍이 있는 난이도
// 난이도 카드(창당 창·설정 창): 고른 카드만 설명이 펼쳐짐
const diffCards = cur => Object.entries(Logic.DIFF).map(([k, d]) => `<label><input type="radio" name="diff" value="${k}" ${k === cur ? 'checked' : ''}><span class="dn"><b>${d.n}</b><span class="num">시작 자금 ${formatWon(d.money)}</span></span><span class="dd">${d.d}</span></label>`).join('');
// 가이드 '난이도' 항목: 이 난이도에서 알아 둘 규칙(배율 수치 대신 실제로 달라지는 일만)
function diffRules() {
  const f = difficulty(), o = [`후원의 밤은 ${f.fundCd}일마다 열 수 있고, 연간 모금 한도는 ${formatWon(LAW.fundCap * f.fundCap)}입니다(창당 준비 중엔 절반, 선거가 있는 해는 두 배).`, `자금이 마이너스인 채로 ${f.broke}일이 지나면 당이 해산합니다.`];
  if (!f.upkeep) o.push('시설은 설립비만 들고 유지비가 없습니다.');
  if (!offOn()) o.push('노선과 동떨어진 정책·법안·당론을 내도 지지층이 반발하지 않습니다.');
  else if (f.offPlus) o.push('노선과 동떨어진 정책·법안·당론을 거듭 내도 지지층이 한동안은 참아 줍니다.');
  if (offOn() && !f.stray) o.push('이번 주 헤드라인에 없는 분야를 골라도 비판받지 않습니다.');
  if (offOn() && !f.side) o.push('중도 정당이 한쪽 노선 법안을 거듭 내도 역풍이 없습니다.');
  if (!f.cosign) o.push('의원이 10명 미만이어도 공동발의 서명이 모자라 법안이 무산되는 일이 없습니다.');
  if (!f.selfAct) o.push('당내 인사의 돌출 행동이 일어나지 않습니다.');
  if (!f.uni) o.push('당 안에 계파가 생기지 않아 당내 결속을 신경 쓰지 않아도 됩니다.');
  else if (f.uni < 1) o.push('당이 커져도 당내 결속이 천천히 흔들립니다.');
  if (!f.inst) o.push('보조금을 받아도 정책연구소를 둘 의무가 없습니다.');
  if (f.tv > 2) o.push(`선거기간마다 방송 광고를 ${f.tv}번까지 낼 수 있습니다.`);
  if (!f.hate) o.push('우리 당을 혐오하는 층이 두꺼워도 지지율이 오르는 데 지장이 없습니다.');
  else if (f.hate < 1) o.push('우리 당을 혐오하는 층의 반감이 덜해 지지율이 비교적 잘 오릅니다.');
  if (!f.lowTr) o.push('신뢰도가 낮아도 지지율이 덜 오르거나 더 빠지지 않습니다.');
  else if (f.lowTr < 1) o.push('신뢰도가 낮을 때 지지율이 덜 오르고 더 빠지는 정도가 덜합니다.');
  return o;
}
const dCost = n => n * difficulty().cost; // 화면에 보이는 비용(spend가 실제로 빼는 값과 같음)
const costTxt = t => t.replace(/비용 (\d+)(천만|억)/g, (_, n, u) => '비용 ' + formatWon(dCost(n * (u === '억' ? 1e8 : 1e7)))).replace(/성공 (\d+)%/g, (_, n) => `성공 ${Math.round(Logic.okP(n / 100, difficulty().fail) * 100)}%`); // 이벤트 선택지 문구의 비용·성공률(dOk와 같은 값)
const succeeds = p => random() < Logic.okP(p, difficulty().fail); // 우리 쪽 성공 판정: 실패 몫만 줄임
const dHit = p => random() < p * difficulty().fail; // 우리 당에 악재가 터질 확률
function spend(n, cat, m = SPEND_RAW.has(cat) ? 1 : difficulty().cost) { n *= m; GameState.current.money -= n; GameState.current.ledger.cur[cat] = (GameState.current.ledger.cur[cat] || 0) - n; }

