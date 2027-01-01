'use strict';

// 선거 모델: 선거를 담는 모양(S.elections, 선거 안의 자리·비례 명부·등록·선거운동 효과. 모양은 savefmt.js의 선거 칸 설명)은 여기만 앎.
// 이 파일이 쓰는 S·R·L 같은 게임 값은 index.html 것(부를 때 있으면 됨)
const Calendar = {
  camps: () => Object.values(GameState.current.elections).filter(c => c.type !== 'bye'), // 공천이 열린 본선거
  camp: key => GameState.current.elections[key],
  open: e => GameState.current.elections[e.key] = newCamp(e),
  close: key => { delete GameState.current.elections[key]; },
  campaigning: () => Calendar.camps().filter(inCampaign),

  // 재·보궐선거(type 'bye', 키 'bye'+id). camps()는 본선거만
  byes: () => Object.values(GameState.current.elections).filter(c => c.type === 'bye'),
  bye: id => GameState.current.elections['bye' + id],
  addBye: b => { GameState.current.elections['bye' + b.id] = b; },
  dropByes: test => { for (const b of Calendar.byes()) if (test(b)) delete GameState.current.elections['bye' + b.id]; },
};

// 선거 하나(c)의 속을 읽고 쓰는 창구. c가 없어도 됨(게임 전 선거·공천 전 예측)
const others = s => Object.fromEntries(Object.entries(s || {}).filter(([id]) => id !== 'P')); // 우리 당을 뺀 당별 칸(당 순서 유지)
const fxOf = (c, id) => (c.fx ??= {})[id] ??= {};

const Election = {
  // 우리 당 등록: 정산 값(cost·deposits·cm·womenRatio·count·recs·prCost·auto·races). 있으면 등록한 것
  filing: c => c?.filings?.P,
  file: (c, out) => SaveFormat.fileInto(c, out, x => x.district.id),

  // 우리 당 등록 후보. 모두 등록한 자리(filings.P.races)를 거쳐 읽음: 등록 전 후보 칸은 밖에 안 보임
  filed: c => (c?.filings?.P?.races || []).map(k => c.slates[k].P),
  filedAt: (c, k) => c?.filings?.P?.races?.includes(k) ? c.slates[k].P : undefined,
  dists: c => c?.type === 'nat' ? Election.filed(c) : [],
  gov: (c, k) => c?.type === 'gov' ? Election.filedAt(c, k) : undefined,
  govs: c => c?.type === 'gov' ? Object.fromEntries((c.filings?.P?.races || []).map(k => [k, c.slates[k].P])) : {},
  prs: c => c?.filings?.P && c.lists?.P || [],
  presCand: c => c?.type === 'pres' ? Election.filedAt(c, 'pres') : undefined,
  mine: c => [...Election.dists(c), ...Object.values(Election.govs(c)), ...Election.prs(c), Election.presCand(c)].filter(Boolean),

  // 다른 당: 자리(slot) { 당: { at, person } } | 비례 명부 { 당: [자리] } | 대선 { 당: 자리 }. planned = 상대 당 공천 계획이 선 것
  planned: c => !!c?.planned,
  slot: (c, key) => { if (!c?.planned || c.type === 'pres') return; const s = others(c.slates?.[key]); return Object.keys(s).length ? s : undefined; },
  slots: c => c?.planned && c.type !== 'pres' ? Object.keys(c.slates).flatMap(k => { const s = Election.slot(c, k); return s ? [[k, s]] : []; }) : [],
  lists: c => others(c?.lists),
  rivals: c => c?.type === 'pres' ? others(c.slates?.pres) : undefined,

  // 선거운동 효과: 전국(방송 광고) | 지역(거리 유세·네거티브) | 선거구(TV 토론)
  natFx: (c, id) => c?.fx?.[id]?.nat || 0,
  regFx: (c, id, k) => c?.fx?.[id]?.region?.[k] || 0,
  raceFx: (c, id, race) => c?.fx?.[id]?.race?.[race] || 0,
  setNatFx: (c, id, v) => { fxOf(c, id).nat = v; },
  setRegFx: (c, id, k, v) => { (fxOf(c, id).region ??= {})[k] = v; },
  addRaceFx: (c, id, race, v) => { const d = fxOf(c, id).race ??= {}; d[race] = (d[race] || 0) + v; },
};

// ---------- 선거 종류·직위 표 ----------
const NAT_SPEND = [{ n: '최소', c: 3e7, b: 0 }, { n: '보통', c: 1e8, b: 0.06 }, { n: '최대', c: 2e8, b: 0.12 }];
const GOV_SPEND = [{ n: '최소', f: 0.1, b: 0 }, { n: '보통', f: 0.35, b: 0.06 }, { n: '최대', f: 1, b: 0.12 }];
const PRES_SPEND = [{ n: '최소', c: 3e9, b: 0 }, { n: '보통', c: 1.5e10, b: 0.05 }, { n: '최대', c: 4e10, b: 0.1 }];
const govLimit = k => 3e8 + region(k).voters * 4e8; // 시·도지사 선거비용제한액 근사

// 직위: law = 기탁금·피선거권 표(Logic.deposit·LAW.age)의 키 | spend(지역) = 선거비용 단계 [{ n 이름, c 비용, b 득표력 }]
// 나머지는 자리 넣고 빼기. 선거 코드는 의석·직위를 이것으로만 바꿈(보관 위치는 Party.seatRec·Region·presidency·인물의 pos)
// seat 자리를 당에 줌 | vacate 자리를 뺌 | sit 인물이 앉음 | retire 임기가 끝나 우리 인재가 물러남
const OFFICES = {
  mp: {
    law: 'nat', spend: () => NAT_SPEND,
    seat: (id, k) => { party(id).seatRec.d[k] = (party(id).seatRec.d[k] || 0) + 1; },
    vacate: (id, k) => { party(id).seatRec.d[k]--; },
    seatAll: g => { for (const id in g.seatsD) party(id).seatRec = { d: g.seatsD[id], pr: g.pr[id] || 0 }; }, // 총선: 당별 지역구·비례 의석을 통째로
    sit: (p, k) => setPos(p, 'd', k),
    retire: () => poolList().forEach(p => { if (isMP(p)) setPos(p, 'pool'); }), // 비례의원 포함
  },

  pr: { law: 'pr', spend: () => [], sit: p => setPos(p, 'pr') },

  gov: {
    law: 'gov', spend: k => GOV_SPEND.map(x => ({ n: x.n, c: govLimit(k) * x.f, b: x.b })),
    seat: (id, k, chief, ops) => Object.assign(region(k), { govParty: id, chief, ops, gact: undefined }),
    sit: (p, k) => { setPos(p, 'gov', k); region(k).chief = p; },
    anon: (k, x) => { region(k).chief = govAnon(GameState.current, k, x); }, // 인재풀에 없는 우리 당 지사
    retire: k => poolList().forEach(p => { if (isGovP(p) && (k == null || p.k === k)) setPos(p, 'pool'); }),
  },

  pres: {
    law: 'pres', spend: () => PRES_SPEND,
    seat: x => presidency.renew(x),
    sit: p => { presSeatLost(p); setPos(p, 'pres'); p.wasPres = 1; }, // 우리 당 당선인은 의원직을 잃음
    sitRival: f => { if (f && (f.pos === 'd' || f.pos === 'pr')) figPresSeat(f); },
    retire: () => poolList().forEach(p => { if (isPres(p)) { setPos(p, 'expres'); p.wasPres = 1; } }),
  },
};

// 선거 종류: office = 뽑는 직위 | debates = TV 토론일(선거일 전) | forced(p) = 후보로 내면 포기해야 하는 직('gov' 단체장 | 'mp' 의원) | onWin = 그중 당선돼야 잃는 직
// 총선·대선은 단체장직(선거일 90일 전 사직), 지선은 의원직(30일 전). 총선의 현직 의원은 재출마라 해당 없음. 대선의 현직 의원은 사직 없이 나가지만 당선되면 의원직을 잃음
// 보궐(bye)은 직위가 kind(mp·gov)라 직위별 규칙은 nat·gov 것을 씀. 단독 실시 일정: 공천 시작·후보 등록 마감(선거일 전), 투표율은 총선의 약 65%(최근 재보선 35~45%). 동시 실시는 그 선거의 일정·투표율
const KINDS = {
  nat: { office: 'mp', debates: [14], forced: p => isGovP(p) ? 'gov' : null },
  gov: { office: 'gov', debates: [14], forced: p => isMP(p) ? 'mp' : null },
  pres: { office: 'pres', debates: [21, 14, 8], forced: p => isGovP(p) ? 'gov' : isMP(p) ? 'mp' : null, onWin: 'mp' },
  bye: { nomDays: 45, regDays: 20, turnout: 0.65 },
};

const FORCED_TXT = { gov: '단체장직 사직', mp: '의원직 사직' };

// 대통령은 5년 단임(헌법 제70조): 현직·전직 대통령(wasPres)은 대선에 다시 못 나감
const eligible = (p, kind) => p && !p.ban && p.age >= LAW.age[kind] && !(presLike(p) || kind === 'pres' && p.wasPres);

// 공천에 내보낼 수 있는 인재의 피선거권 종류
const nomKind = c => OFFICES[KINDS[c.type].office].law;
const nomForced = (p, c) => KINDS[c.type].forced(p);
const nomImmediate = (p, c) => { const f = nomForced(p, c); return f && f !== KINDS[c.type].onWin ? f : null; }; // 등록하면 바로 사직하는 경우
const nomTag = (p, c) => { const f = nomForced(p, c); return f ? (nomImmediate(p, c) ? `등록 시 ${FORCED_TXT[f]}` : '당선 시 의원직 상실') : ''; };

// ---------- 우리 당 공천 초안 ----------
// 초안 후보는 선거의 자리(slates[자리].P = { state: 'draft', district?, person })·비례 명부(lists.P)에, 고른 값은 c.plan에 둠
// plan: { n: 지역별 지역구 출마 수(총선) | run: 출마 지역(지선) | tier: 지역(대선은 'pres')별 선거비용 단계 | prN: 비례 후보 수 }. 사람은 우리 인재풀 Person 참조, 빈 자리는 null
// 등록하면 초안 후보는 등록 기록으로 바뀌고 plan은 남음
const PlayerNominator = {
  n: (c, k) => +c.plan.n?.[k] || 0,
  run: (c, k) => !!c.plan.run?.[k],
  tier: (c, k = 'pres') => c.plan?.tier?.[k] ?? 1,
  prN: c => +c.plan.prN || 0,

  // 비례 명부에 직접 지정한 순서
  picks: c => (c.lists.P || []).map(x => x.person),
  setPicks: (c, ps) => { c.lists.P = ps.map(person => ({ state: 'draft', person })); },

  // 자리의 우리 후보 칸. entry는 없으면 만듦
  at: (c, key) => c.slates[key]?.P,
  entry: (c, key, district) => (c.slates[key] ??= {}).P ??= { state: 'draft', ...(district && { district }), person: null },
  drop: (c, key) => { if (c.slates[key]) delete c.slates[key].P; },

  // 지역 k의 총선 후보 칸(우리 당 성향이 맞는 선거구 순)
  regional: (c, k) => region(k).distOrder.map(d => c.slates[d.id]?.P).filter(Boolean),
};

// 후보로 낼 수 있는 인재 전원(수동 선택용) / 자동 배치·빈 자리 채움이 쓰는 인재(사직이 필요한 현직은 옵션을 켠 경우만)
const nomAll = c => { const kind = nomKind(c); return poolList().filter(p => eligible(p, kind) && (kind === 'pres' || !p.leader && !presLike(p)) && !Calendar.byes().some(b => ByElection.mine(b)?.person === p)); };
const nomPool = c => nomAll(c).filter(p => { const f = nomForced(p, c); return !(f === 'mp' && !nomPref.incMP) && !(f === 'gov' && !nomPref.incGov); });

// 후보 자리: [초안 후보 칸, 'person', 지역] (총선 지역구 각 자리 | 지선 출마 지역 | 대선 1자리)
const nomSlots = c => c.type === 'nat' ? regionList.flatMap(r => PlayerNominator.regional(c, r.k).map(s => [s, 'person', r.k])) : c.type === 'gov' ? regionList.filter(r => PlayerNominator.run(c, r.k)).map(r => [PlayerNominator.entry(c, r.k), 'person', r.k]) : [[PlayerNominator.entry(c, 'pres'), 'person', '']];

// 빈 자리는 남는 인재로 무작위로 채움(인재가 모자랄 때만 빈 자리). 지역구로 정한 사람은 비례 명부에서 빠짐. 등록한 뒤에는 바꾸지 않음
function nomFill(camp) {
  if (Election.filing(camp)) return;

  if (camp.type === 'nat') for (const r of regionList) {
    // 자리는 선거구(District)에 묶여 보존됨: 후보가 있는 자리는 우리 당 성향 순서(distOrder, 이념이 바뀌면 달라짐)가 바뀌어 n곳 밖으로 밀려도 그대로 두고,
    // 후보 없는 자리는 앞 n곳만 둠. n보다 많으면 빈 자리 → 성향 맞는 순서가 낮은 자리부터 줄이고, 모자라면 앞에서부터 빈 자리를 더함. 자리는 늘 distOrder 순으로 나열
    const n = clamp(PlayerNominator.n(camp, r.k), 0, r.seats), ord = r.distOrder, rank = dt => ord.indexOf(dt);
    const ss = PlayerNominator.regional(camp, r.k).filter(s => alive(s.person) || rank(s.district) < n);
    while (ss.length > n) { const e = ss.filter(s => !alive(s.person)), from = e.length ? e : ss; ss.splice(ss.indexOf(from.reduce((a, b) => rank(b.district) > rank(a.district) ? b : a)), 1); }
    for (const dt of ord) if (ss.length < n && !ss.some(s => s.district === dt)) ss.push(PlayerNominator.entry(camp, dt.id, dt));
    for (const dt of ord) if (PlayerNominator.at(camp, dt.id) && !ss.includes(PlayerNominator.at(camp, dt.id))) PlayerNominator.drop(camp, dt.id);
  }

  if (camp.type === 'gov') for (const r of regionList) if (!PlayerNominator.run(camp, r.k)) PlayerNominator.drop(camp, r.k);
  const slots = nomSlots(camp);
  for (const [o, f] of slots) if (!alive(o[f])) o[f] = null; // 인재풀을 떠난 낡은 참조는 빈 자리
  const used = new Set(slots.map(([o, f]) => o[f]).filter(Boolean));
  if (camp.type === 'nat') PlayerNominator.setPicks(camp, PlayerNominator.picks(camp).filter(p => !used.has(p) && alive(p)));
  const prPicks = new Set(camp.type === 'nat' ? PlayerNominator.picks(camp).slice(0, PlayerNominator.prN(camp)) : []);
  const free = shuffle(nomPool(camp).filter(p => !used.has(p) && !prPicks.has(p)));
  for (const [o, f] of slots) if (!o[f]) o[f] = free.pop() ?? null;
}

// 자동 배치: 후보 점수(Logic.candScore: 득표 배율의 지수) 높은 인재부터 우리 지지가 높은 자리에. 총선은 비례 몫(홀수 순번 여성)을 점수 낮은 쪽에서 먼저 떼어 두고,
// 출마 선거구는 선거구 성향까지 넣은 판세(distOdds)로 고른 뒤 기대 당선 수가 가장 많아지게 후보끼리 자리를 맞바꿈(센 후보는 접전 선거구로)
// 비례 후보 수 추천: 지금 여론대로면 받을 비례 의석(우리 지역구 당선은 0으로 쳐 넉넉히) × 1.3 + 1로 여론 변동 대비.
// 비례 득표율이 국고보조금 배분 기준이라 최소 2명. 홀수 순번 여성·인재 수 안에서
function prRec(c) {
  // 비례 예상 의석도 발표된 여론조사로
  const ns = pubShares(), ids = ['P', ...TR_IDS, 'O'];
  const exp = Logic.allocatePR(ids.map(id => ({ id, votes: prWeight(c, id, ns), district: id === 'P' || id === 'O' ? 0 : sum(Object.values(party(id).seatRec.d)) }))).P;
  const ps = nomPool(c);
  return { exp, n: Math.min(LAW.prSeats, 2 * ps.filter(p => p.gender === 'F').length, ps.length, Math.max(2, Math.ceil(exp * 1.3) + 1)) };
}

// 지역구 당선 가능성(대략): 우리 후보 vs 그 지역 A·B 중 강한 쪽(상대 후보 점수는 RV_TYP로 가정). 득표 잡음 σ 0.22 둘의 차 ≈ 0.31, 정규분포를 로지스틱으로 근사
// ponytail: C·무소속·다른 당 유세는 뺌. 크게 어긋나면 shareRace를 몇 번 돌려 세는 식으로
const RV_TYP = 0.3, NOM_HOPE = 0.1;

// 판세는 발표된 여론조사(지역은 최근 4주 통합)에 선거구 성향(우리 자리 선거구 i의 dFac)을 곱해 가늠함. 진짜 민심과 어긋날 수 있음
const distOdds = (c, k, p, i = region(k).distOrder[0]) => { const me = region(k).pub() * dFac('P', i) * candMul(p) * campMul(c, 'P', k) * (1 + (NAT_SPEND[PlayerNominator.tier(c, k)]?.b || 0)), op = Math.max(region(k).pub('A') * dFac('A', i), region(k).pub('B') * dFac('B', i)) * Math.exp(RV_TYP); return me > 0 ? 1 / (1 + Math.exp(-1.7 * Math.log(me / op) / 0.31)) : 0; };
let nomPref = { mode: 'win', spread: 'focus', first: 'pr', incMP: false, incGov: false }; // 자동 배치 기준(당선·능력 우선)·총선 배치 방식·자동 추천에 현직 의원/단체장 포함 여부(이번 실행 동안 기억)

// 자동 배치(화면 없음): nomPref 기준으로 초안을 채움
function nomPlace(camp) {
  nomFill(camp);
  const abil = nomPref.mode === 'abil', slots = nomSlots(camp), score = p => abil ? Logic.abilScore(p) : Logic.candScore(p); // 누구를 낼지 고르는 점수
  const outsiderBias = camp.type === 'nat' && unityOn() ? 0.05 : 0; // 계파가 있으면 비슷한 점수끼리는 비주류·소장파를 조금 앞세워 계파를 섞음
  const scAt = p => score(p) + (p.fac ? outsiderBias : 0), vote = p => Logic.candScore(p) + (p.fac ? outsiderBias : 0); // vote: 지역구·비례 맞바꿈은 득표력으로
  const bestAt = (xs, k) => xs.reduce((a, b) => scAt(b, k) > scAt(a, k) ? b : a);
  const ranked = nomPool(camp).sort((a, b) => score(b) - score(a));
  if (camp.type === 'nat') return placeNat(camp, { abil, ranked, bestAt, vote });
  const order = camp.type === 'pres' ? slots : [...slots].sort((a, b) => region(b[2]).pub() - region(a[2]).pub());
  order.forEach(([o, f, k]) => { const p = ranked.length ? bestAt(ranked, k) : null; o[f] = p ?? null; if (p) ranked.splice(ranked.indexOf(p), 1); });
  nomFill(camp);
}

// 총선 배치: 지역구·비례 고르기 → 명부에 적기(돈이 모자라면 빼기) → 비례·지역구 맞바꿈 → 지역구끼리 맞바꿈
function placeNat(camp, ctx) {
  const chosen = chooseNat(camp, ctx);
  writeNat(camp, chosen);
  swapDistWithList(camp, ctx.vote);
  swapDistSeats(camp);
  return nomFill(camp);
}

// { dist: [[지역, 후보]] 지역구, prPicks: 비례 순번 }. 총선은 비례 후보 수와 출마 지역구 수도 정함(nomPref: 지역구 몰기·몰고 남으면 전부·고르게 / 비례·지역구 우선)
function chooseNat(camp, { abil, ranked, bestAt }) {
  const prCount = prRec(camp).n, focus = nomPref.spread !== 'even', concentrate = nomPref.spread === 'focus';

  // 비례 몫: 후보 점수 낮은 쪽부터(비례 득표는 후보 점수와 무관), 홀수 순번 여성을 먼저 확보
  const prPick = (xs, n) => { const F = xs.filter(isFemaleP); n = Math.min(n, 2 * F.length, xs.length); const f = F.slice(F.length - Math.ceil(n / 2)), o = xs.filter(p => !f.includes(p)); return [...f, ...o.slice(o.length - (n - f.length))]; };

  // 자리 순서: 승산 높은 선거구부터(몰기) 또는 지역마다 한 자리씩 돌아가며(고르게). 지역 안에선 늘 우리 당 성향이 맞는 선거구부터 채움(distOrder)
  const regionsByOdds = [...regionList].sort((a, b) => distOdds(camp, b.k) - distOdds(camp, a.k));
  const seats = focus ? regionList.flatMap(r => r.districts.map((_, j) => [r, distOdds(camp, r.k, null, r.distOrder[j])])).sort((a, b) => b[1] - a[1]).map(x => x[0]) : Array.from({ length: Math.max(...regionList.map(r => r.seats)) }, (_, j) => regionsByOdds.filter(r => r.seats > j)).flat();

  // 능력 우선이면 비례도 당선 뒤 일할 사람이라 능력 높은 쪽에서 뗌(prPick은 목록 끝에서 뗌)
  const prFrom = xs => abil ? [...xs].reverse() : xs;
  let prPicks = nomPref.first === 'pr' ? prPick(prFrom(ranked), prCount) : [];

  // 자리마다 남은 인재 중 점수가 가장 높은 사람
  const dist = [], left = ranked.filter(p => !prPicks.includes(p));
  const placedPerRegion = {}; // 지역마다 이미 채운 자리 수(다음 자리 = 그만큼 덜 유리한 선거구)
  for (const r of seats) { if (!left.length) break; const p = bestAt(left, r.k); if (concentrate && distOdds(camp, r.k, p, r.distOrder[placedPerRegion[r.k] || 0]) < NOM_HOPE) continue; placedPerRegion[r.k] = (placedPerRegion[r.k] || 0) + 1; dist.push([r, p]); left.splice(left.indexOf(p), 1); }
  if (nomPref.first === 'dist') prPicks = prPick(prFrom(ranked.filter(p => !dist.some(x => x[1] === p))), prCount);
  return { dist, prPicks };
}

const isFemaleP = p => p.gender === 'F';

// 고른 결과를 초안에 적음
function writeNat(camp, { dist, prPicks }) {
  for (const r of regionList) for (const dt of r.districts) PlayerNominator.drop(camp, dt.id);
  const districtsTaken = {}; for (const [r, p] of dist) { const dt = r.distOrder[districtsTaken[r.k] || 0]; districtsTaken[r.k] = (districtsTaken[r.k] || 0) + 1; PlayerNominator.entry(camp, dt.id, dt).person = p; } // 지역 안에선 앞 선거구부터 채움
  for (const r of regionList) camp.plan.n[r.k] = districtsTaken[r.k] || 0;
  camp.plan.prN = prPicks.length;
  // 돈이 모자라면 나중에 배치한(승산 낮은) 지역구 후보부터 뺌
  PlayerNominator.setPicks(camp, prPicks);
  for (let i = dist.length - 1; i >= 0 && buildReg(camp).out.cost > GameState.current.money; i--) { const k = dist[i][0].k, s = PlayerNominator.regional(camp, k).find(s => s.person === dist[i][1]); PlayerNominator.drop(camp, s.district.id); camp.plan.n[k]--; }
}

// 비례 득표는 정당 지지율로만 정해지니, 비례에 그 지역구 후보보다 센 인재가 있으면 맞바꿈(비례 여성 수가 줄지 않을 때만). 바꿀 때마다 지역구 점수 합이 늘어 끝남
function swapDistWithList(camp, vote) {
  const prPicks = PlayerNominator.picks(camp);
  for (let moved = true; moved;) {
    moved = false;
    for (const r of regionList) PlayerNominator.regional(camp, r.k).forEach(s => {
      const q = s.person, j = prPicks.findIndex(p => (!isFemaleP(p) || isFemaleP(q)) && vote(p) > vote(q));
      if (j >= 0) { [s.person, prPicks[j]] = [prPicks[j], q]; PlayerNominator.setPicks(camp, prPicks); moved = true; }
    });
  }
}

// 지역구 후보끼리 자리 맞바꾸기: 기대 당선 수(선거구 판세 distOdds의 합)가 늘면 바꿈. 센 후보는 이미 이기는 곳보다 접전 선거구로 감. 바꿀 때마다 합이 늘어 끝남
function swapDistSeats(camp) {
  const regionSlots = regionList.flatMap(r => PlayerNominator.regional(camp, r.k).map(s => [r.k, s])), oddsCache = new Map(), odds = (k, s, p) => { const key = `${s.district.id}:${p.id}`; if (!oddsCache.has(key)) oddsCache.set(key, distOdds(camp, k, p, s.district)); return oddsCache.get(key); };
  for (let moved = true; moved;) {
    moved = false;
    for (let a = 0; a < regionSlots.length; a++) for (let b = a + 1; b < regionSlots.length; b++) {
      const [ka, sa] = regionSlots[a], [kb, sb] = regionSlots[b], p = sa.person, q = sb.person;
      if (odds(ka, sa, q) + odds(kb, sb, p) > odds(ka, sa, p) + odds(kb, sb, q) + 1e-9) { sa.person = q; sb.person = p; moved = true; }
    }
  }
}

function buildReg(camp) {
  nomFill(camp);
  const draft = regDraft(camp);
  ({ nat: fileNat, gov: fileGov, pres: filePres })[camp.type](draft);
  settleFilingCost(draft);
  return { out: draft.filing, err: draft.errors };
}

// 등록 정산에 쓰는 도구: filing 결과, errors 막는 사유, claim 중복 입후보 검사, take 빈 자리 채우기, makeEntry 후보 기록(비용·기탁금 누적)
function regDraft(camp) {
  const errors = [], used = new Map(), filing = { cost: 0, deposits: 0 };
  let recs = 0;
  if (GameState.current.phase !== 'reg') errors.push('등록된 정당만 후보자를 추천할 수 있습니다.');
  const claim = (p, where) => { if (used.has(p.id)) errors.push(`${p.name}: ${used.get(p.id)}와(과) ${where} 중복 입후보 불가`); used.set(p.id, where); };

  // 빈 자리(비례 명부 나머지 등)는 자리에 안 들어간 인재 중 후보 점수 높은 사람부터 채움. 후보는 인재풀에서만 나오고, 모자라면 등록 불가
  const picked = new Set(camp.type === 'pres' ? [] : [...nomSlots(camp).map(([o, f]) => o[f]), ...(camp.type === 'nat' ? PlayerNominator.picks(camp).slice(0, PlayerNominator.prN(camp)) : [])]);
  const auto = camp.type === 'pres' ? [] : nomPool(camp).filter(p => !picked.has(p)).sort((a, b) => Logic.candScore(b) - Logic.candScore(a));
  filing.auto = [];
  const take = (where, ok = () => true) => { const i = auto.findIndex(ok); if (i < 0) return null; const p = auto.splice(i, 1)[0]; claim(p, where); filing.auto.push(`${where} ${p.name}`); return p; };

  const makeEntry = (p, kind, spendC, spendB) => {
    const dep = Logic.deposit(kind, p.age);
    filing.cost += dep + spendC; filing.deposits += dep; recs += p.rec ? p.rec.length : 0;
    return { person: p, name: p.name, gender: p.gender, age: p.age, fame: p.fame, skill: p.skill, integ: p.integ, rec: p.rec || [], dep, spend: spendC, spendB };
  };

  return { camp, filing, errors, short: 0, claim, take, makeEntry, recs: () => recs };
}

// 총선: 지역구 → 비례대표 순(빈 자리를 채우는 순서가 결과를 바꿈)
function fileNat(draft) {
  const total = fileNatDistricts(draft), prCount = fileNatList(draft, total);
  if (!total && !prCount) draft.errors.push('지역구 또는 비례대표 후보를 1명 이상 추천하세요.');
  draft.filing.count = total + prCount;
}

// 지역구 후보: 후보 기록마다 district(선거구 객체). 후보는 초안 자리(slots)의 선거구에 묶여 나감. 돌려주는 것: 지역구 후보 수
function fileNatDistricts(draft) {
  const { camp, filing, errors, claim, take, makeEntry } = draft;
  filing.dist = []; let women = 0, total = 0;

  for (const r of regionList) {
    const sp = NAT_SPEND[PlayerNominator.tier(camp, r.k)], list = [];
    for (const s of PlayerNominator.regional(camp, r.k)) { let p = alive(s.person) ? s.person : null; if (p && !eligible(p, 'nat')) { errors.push(`${p.name}: 피선거권 요건 미충족`); p = null; } else if (p) claim(p, `${r.n} 지역구`); list.push([s.district, p]); }
    for (const e of list) if (!e[1]) { const p = take(`${r.n} 지역구`); if (p) e[1] = p; else draft.short++; } // 빈 자리는 남는 인재로(선거구는 그대로)
    list.forEach(([dt, p]) => p && filing.dist.push({ district: dt, ...makeEntry(p, 'nat', sp.c, sp.b) }));
    const ps = list.map(e => e[1]).filter(Boolean); women += ps.filter(p => p.gender === 'F').length; total += ps.length;
  }

  filing.womenRatio = total ? women / total : 0;
  return total;
}

// 비례대표: 여성 50% 이상, 홀수 순번 여성 (공직선거법 제47조 제3항). 돌려주는 것: 낼 비례 순번 수
function fileNatList(draft) {
  const { camp, filing, errors, claim, take, makeEntry } = draft;
  const prCount = clamp(PlayerNominator.prN(camp), 0, LAW.prSeats);
  const picks = PlayerNominator.picks(camp).filter(alive).slice(0, prCount);
  picks.forEach(p => { if (!eligible(p, 'nat')) errors.push(`${p.name}: 피선거권 요건 미충족`); else claim(p, '비례대표'); });
  const femalePicks = picks.filter(p => p.gender === 'F'), malePicks = picks.filter(p => p.gender === 'M'), list = [];
  const isFemale = p => p.gender === 'F';

  for (let i = 1; i <= prCount; i++) {
    const p = i % 2 ? (femalePicks.shift() || take('비례대표', isFemale)) : (malePicks.shift() || femalePicks.shift() || take('비례대표', p => !isFemale(p)) || take('비례대표'));
    if (!p) { draft.short += prCount - i + 1; break; } // 홀수 순번에 여성이 없으면 그 뒤 순번도 못 채움
    list.push(p);
  }

  if (malePicks.length) errors.push(`비례대표 명부에 남성 인재가 너무 많습니다 (짝수 순번에만 배치 가능)`);
  const before = filing.cost;
  filing.pr = list.map(p => makeEntry(p, 'pr', 0, 0));
  filing.prCost = filing.cost - before;
  return prCount;
}

function fileGov(draft) {
  const { camp, filing, errors, claim, take, makeEntry } = draft;
  filing.gov = {}; let women = 0, total = 0;

  for (const r of regionList) {
    if (!PlayerNominator.run(camp, r.k)) continue;
    const cand = PlayerNominator.at(camp, r.k)?.person, p = alive(cand) ? cand : take(`${r.n} 시·도지사`);
    if (!p) { draft.short++; continue; }
    if (alive(cand)) { if (!eligible(p, 'gov')) { errors.push(`${p ? p.name : '?'}: 피선거권 요건 미충족`); continue; } claim(p, `${r.n} 시·도지사`); }
    const sp = OFFICES.gov.spend(r.k)[PlayerNominator.tier(camp, r.k)];
    filing.gov[r.k] = makeEntry(p, 'gov', sp.c, sp.b);
    total++; if (p.gender === 'F') women++;
  }

  filing.womenRatio = total ? women / total : 0;
  if (!total) errors.push('출마할 지역을 1곳 이상 고르세요.');
  filing.count = total;
}

function filePres(draft) {
  const { camp, filing, errors, makeEntry } = draft;
  const cand = PlayerNominator.at(camp, 'pres')?.person, p = alive(cand) ? cand : null;
  if (!p) errors.push('대통령 후보를 고르세요 (당내 경선 결과).');
  else if (!eligible(p, 'pres')) errors.push(`${p.name}: 대통령 피선거권은 만 40세 이상·5년 이상 국내 거주 (헌법 제67조·공직선거법 제16조)${p.wasPres || presLike(p) ? ', 대통령은 단임이라 현직·전직은 다시 출마할 수 없음' : ''}`);
  else { const sp = PRES_SPEND[PlayerNominator.tier(camp)]; filing.cand = makeEntry(p, 'pres', sp.c, sp.b); filing.cost += 5e7; } // 당내경선 관리비
  filing.count = 1;
}

// 비용·기탁금 배율을 곱하고, 인재·자금·마감 사유를 덧붙임
function settleFilingCost(draft) {
  const { camp, filing, errors, short } = draft;
  filing.recs = draft.recs();
  const secretaryDiscount = 2 - postMul('sec', 400); // 사무총장 역량이 60보다 높으면 공천 비용을 아낌(반환·보전도 같은 배율)
  filing.cost = Math.round(dCost(filing.cost) * secretaryDiscount); filing.deposits = Math.round(dCost(filing.deposits) * secretaryDiscount); filing.cm = difficulty().cost * secretaryDiscount; // 난이도 비용 배율(후보별 금액은 원래 값이라 반환·보전도 같은 배율로 줄임)
  if (short) errors.push(`출마시킬 인재가 ${short}명 모자랍니다. 출마 수를 줄이거나 인재를 영입하세요.${camp.type === 'nat' ? ' (비례 홀수 순번은 여성)' : ''}`);
  if (filing.cost > GameState.current.money) errors.push(`비용 ${formatWon(filing.cost)}이(가) 보유 자금 ${formatWon(GameState.current.money)}보다 많습니다.`);
  if (Clock.day > camp.day - LAW.regDeadline[camp.type]) errors.push('후보자 등록 기간이 지났습니다.');
}

// 등록한 후보 중 등록 즉시 직을 내려놓아야 하는 현직: [[인재, 'gov'|'mp']]
const regForced = (c, out) => (c.type === 'nat' ? [...(out.dist || []), ...(out.pr || [])] : c.type === 'gov' ? Object.values(out.gov || {}) : out.cand ? [out.cand] : []).map(regPerson).filter(Boolean).map(p => [p, nomImmediate(p, c)]).filter(x => x[1]);

// ---------- 다른 당(AI) 공천 ----------
// 다른 당 공천: 출마 희망자 RV_HOPE명(+그 자리 현역) 중 후보 점수(Logic.candScore)가 가장 높은 사람
const RV_HOPE = 3;

// 군소 정당 공천 전략(새 AI): 자리마다 점수 = 당선 확률 − 표 분산 피해 × 0.5(나오면 반대 진영 당선 확률이 오르는 만큼, Logic.absentShift. 자기 의석보다는 덜 따짐).
// 출마 수는 예전(자리의 q)과 비슷하게 두고 점수 높은 자리부터 채움. 점수가 음수(표만 가르는 자리)는 빼고, 당선 확률 10% 넘는 자리는 늘 나감. 총선은 선거구 성향(dFac)까지 따져 자리마다 매김
const entryScore = (k, id, ids, d) => {
  const io = ideoMap(), g = -Math.sign(io[id]), o1 = Logic.raceOdds(fcRace(k, ids, {}, d)), o0 = Logic.raceOdds(fcRace(k, ids.filter(x => x !== id), {}, d));
  return { p: o1[id].p, sc: o1[id].p - 0.5 * (Logic.campWin(o1, io, g) - Logic.campWin(o0, io, g)) };
};

function rvEntry(c, q) {
  const out = {}, nat = c.type === 'nat';
  for (const id of TR_IDS.slice(2)) {
    if (!smart(id)) continue;
    const xs = regionList.flatMap(r => (nat ? r.districts : [null]).map(d => { const e = entryScore(r.k, id, ['A', 'B', id, ...(GameState.current.phase === 'reg' ? ['P'] : [])], d); return { key: d ? d.id : r.k, p: e.p, sc: e.sc + randomBetween(0, 0.02) }; }));
    const n = Math.round(xs.length * q);
    out[id] = new Set(xs.sort((a, b) => b.sc - a.sc).filter((x, i) => (i < n && x.sc > -0.02) || x.p > 0.1).map(x => x.key));
  }
  return out;
}

// 대선 출마(군소 정당): 예전엔 70% 무작위. 새 AI는 나와 봐야 같은 진영 표만 가르는 판(당선 5% 미만 & 반대 진영 당선 확률 +10%p 이상)이면 대개 접음
function presRun(id) {
  if (id === 'A' || id === 'B') return true;
  if (!smart(id)) return random() < 0.7;
  const io = ideoMap(), g = -Math.sign(io[id]), ids = ['A', 'B', id, ...(GameState.current.phase === 'reg' ? ['P'] : [])];
  const nat = xs => Logic.raceOdds(Object.fromEntries(xs.map(x => [x, sum(regionList.map(r => fcRace(r.k, xs, {})[x] * r.voters))])), Logic.PRES_SD);
  const o1 = nat(ids), spoil = Logic.campWin(o1, io, g) - Logic.campWin(nat(ids.filter(x => x !== id)), io, g);
  return random() < (o1[id].p < 0.05 && spoil > 0.1 ? 0.2 : 0.85);
}

// 한 자리 사람 정하기(우리 자동 배치와 같은 방식): 그 당 인재풀에서 피선거권 있는 사람 중 후보 점수가 가장 높은 사람. 그 자리 현역이 있으면 현역 프리미엄을 얹어 겨룸. 무소속은 풀이 없어 무작위 희망자 RV_HOPE명
// pr: 비례 명부 자리(현역 비례의원 또는 인재풀) | need: 필요한 성별(비례 홀수 순번은 여성, 공직선거법 제47조)
const INCUMB = 0.3;

function rvPick(c, k, id, used, pr, need) {
  const cur = figList().find(f => f.party === id && (pr ? f.pos === 'pr' : f.k === k && f.pos === (c.type === 'nat' ? 'd' : 'gov')) && !used.has(f.id) && !f.ban && (!need || f.gender === need));
  const kd = nomKind(c), sk = pr ? null : k;
  let b = hasPool(id) ? poolBest(id, kd, sk, need) : bestCand([...(cur ? [cur] : []), ...Array.from({ length: RV_HOPE }, () => figSpec('cand'))]);
  if (!b) b = cur || figSpec('cand', need ? { gender: need } : undefined); // 풀이 바닥났을 때만
  else if (cur && b !== cur && slotScore(cur, sk) + INCUMB + rCutCost(c, id, pr) * swMul(cur) + (c.type === 'nat' && cur.pledge ? 0.3 : 0) >= slotScore(b, sk)) b = cur;
  if (cur && b !== cur && rCutCost(c, id, pr)) { used.add(cur.id); rivCut(c, id, k, cur); } // 같은 지역 다음 선거구에서 다시 잡히지 않게
  if (cur && c.type === 'nat' && cur.pledge) { if (b !== cur && isMajorRival(id)) { party(id).unity = clamp(party(id).unity - 8, 0, 100); cur.loy = clamp((cur.loy ?? 50) - 20, 0, 100); rNews(id, `지도부, ${cur.name} 의원 공천 약속 파기`); } delete cur.pledge; } // 같은 지역 다음 선거구에서 다시 잡히지 않게

  // 다른 당 현직 의원·광역단체장은 서로의 자리에 사직하고 나오지 않음(보궐선거가 너무 잦지 않게). 대선만 예외(presMP)
  poolTake(id, b);
  const f = b === cur ? cur : genFig(GameState.current, id, pr ? b.home || figHome(id) : k, 'cand', b); used.add(f.id); return f;
}

// ---------- 선거 시뮬레이션 ----------
// ponytail: 지역 성향×전국 지지율×로그정규 잡음의 단순 모델. 세대·이슈별 유권자 모델은 필요해지면 추가
// 노선 표(우리 당 포함): 불출마 당 지지층 이동(Logic.absentShift)과 진영 계산에 씀
const ideoMap = () => ({ P: party('P').ideo, ...Object.fromEntries(TR_IDS.map(id => [id, party(id).ideo])) });

// 한 경기 득표: 그 지역 몫(총선 지역구 d면 선거구 배율 dFac까지) × 배율(mods) + 안 나온 같은 진영 당에서 넘어온 몫(Logic.absentShift), 후보마다 로그정규 잡음
const Tally = {};

// 최다 득표(총선 지역구·지선·보궐)
Tally.plurality = function (k, ids, mods, d) {
  const ns = natShares(), v = {}, b = Object.fromEntries(['P', ...TR_IDS].map(id => [id, ns[id] * supportShare(id, k) * (d == null ? 1 : dFac(id, d))])), add = Logic.absentShift(b, ideoMap(), ids);
  let tot = 0;

  for (const id of ids) {
    let x = ((id === 'O' ? ns.O : b[id]) * (mods[id] || 1) + (add[id] || 0)) * Math.exp(gauss() * 0.22);
    if (id === 'O' && random() < 0.03) x *= 6; // 유력 무소속
    v[id] = x; tot += x;
  }

  let win = ids[0];
  for (const id of ids) { v[id] /= tot; if (v[id] > v[win]) win = id; }
  return { v, win };
};

// 투표율(0~1): 지역마다 '그 선거 최근 20년 평균 + 지역 편차(21대 대선 지역 투표율 − 전국) + 선거 분위기(모든 지역 공통) + 지역 잡음'
// 전국 투표율은 따로 뽑지 않고 지역 투표율의 선거인 가중 평균(전국 투표수 ÷ 선거인)
function turnouts(type) {
  const T = LAW.turnout, mood = gauss() * 3.5;
  return Object.fromEntries(regionList.map(r => [r.k, clamp(T[type] + r.to - T.last + mood + gauss() * 1.5, 30, 95) / 100]));
}

// 개표: 선거인 e × 투표율 t = 투표수. 무효표를 빼고 유효표를 득표 몫 v대로 정수 배분
function ballots(e, t, v, inv) {
  const cast = Math.round(e * t), bad = Math.round(cast * inv * Math.exp(gauss() * 0.2)), ids = Object.keys(v), n = Logic.hare(cast - bad, ids.map(id => v[id]));
  return { e, t, cast, bad, v: Object.fromEntries(ids.map((id, i) => [id, n[i]])) };
}

// 우리 후보는 등록 때 복사본 대신 인재풀의 지금 능력치(인재풀에 없으면 복사본)
const live = x => x && (alive(x.person) ? x.person : x); // 등록 후보 기록(x.person: 인물 참조)의 지금 인물. 우리 인재풀을 떠났거나 참조가 없으면 등록 때 스냅숏 그대로
const regPerson = x => alive(x?.person) ? x.person : undefined;

// 선거운동 배율: 1 + 전국 효과(TV 광고) + 그 지역 거리 유세(유세할 때 지역 신뢰도만큼, 우리 당은 네거티브 피해도) + 그 선거구 TV 토론
const campMul = (c, id, k, race) => (id === 'P' ? difficulty().vote : 1) * (!c ? 1 : 1 + (Election.natFx(c, id) + Election.regFx(c, id, k)) + Election.raceFx(c, id, race)); // 우리 당은 난이도 기본 득표력 배율

// 비례 득표 가중(운 빼고). 비례 후보 수 추천에도 씀
const prWeight = (c, id, ns) => id === 'P' ? ns.P * 1.15 * campMul(c, 'P', '') * (c?.sat ? 1.3 : 1) : ns[id] * (id === 'C' || id === 'D' ? 1.3 : id === 'O' ? 0.8 : 1);

// 득표 요인: 목록 차례대로 곱함(순서를 바꾸면 실수 끝자리가 달라져 같은 시드의 결과가 바뀜). 새 요인은 여기 한 줄 — 개표와 예측(forecast)에 함께 반영됨
// x = { c 선거, r 지역, d 선거구(총선만), race 토론 자리, id 당, p 그 당 후보, cand 우리 등록 후보 기록 }
const MODIFIERS = {
  rival: [
    x => x.d && (x.id === 'A' || x.id === 'B') ? 1 + 0.12 * ((party(x.id).seatRec.d[x.r.k] || 0) / x.r.seats) : 1, // 총선 거대 양당 현역 프리미엄
    x => Clock.day - (x.p?.hit ?? -999) < 120 ? 0.88 : 1, // 최근 의혹 보도된 후보
    x => campMul(x.c, x.id, x.r.k, x.race), // 선거운동
    x => candMul(x.p), // 후보 개인
  ],

  mine: [
    x => candMul(x.p),
    x => campMul(x.c, 'P', x.r.k, x.race),
    x => 1 + x.cand.spendB, // 선거운동비
    x => !x.d && region(x.r).govParty === 'P' ? 1 + ((region(x.r).ops ?? opsBase('P', x.r.k)) - opsBase('P', x.r.k)) / 100 : 1, // 지선: 우리 단체장의 행정 지지도
  ],
};

// 보궐은 곱하는 묶음이 본선거와 달라 따로 둠(합치면 실수 끝자리가 달라짐). 선거운동 효과 없음
MODIFIERS.byeRival = [
  x => x.d === 'mp' && (x.id === 'A' || x.id === 'B') ? 1 + 0.12 * ((party(x.id).seatRec.d[x.r.k] || 0) / x.r.seats) : 1,
  x => candMul(x.p),
  x => Clock.day - (x.p?.hit ?? -999) < 120 ? 0.88 : 1, // 최근 악재
];

MODIFIERS.byeMine = [
  x => candMul(x.p),
  x => 1 + (x.cand.spendB ?? NAT_SPEND[x.cand.tier].b),
  x => x.d === 'gov' && region(x.r).govParty === 'P' && !region(x.r).gact ? 1 + ((region(x.r).ops ?? opsBase('P', x.r.k)) - opsBase('P', x.r.k)) / 100 : 1,
];

const mulMods = (list, x) => list.reduce((m, f) => m * f(x), 1);

// 한 자리의 당별 배율. 우리 후보가 있으면 ids에 'P'를 넣음. 총선은 후보 없는 'P'(계획 전 예측)에도 다른 당 요인을 적용
function raceMods(c, r, d, slot, ids, cand) {
  const race = d ? d.id : r.k, mods = {};
  for (const id of ids) if (d || id !== 'P') mods[id] = mulMods(MODIFIERS.rival, { c, r, d, race, id, p: figureById(slot?.[id]?.person) });
  if (cand) { if (!ids.includes('P')) ids.push('P'); mods.P = mulMods(MODIFIERS.mine, { c, r, d, race, id: 'P', p: live(cand), cand }); }
  return mods;
}

const natMods = (c, r, d, slot, ids) => raceMods(c, r, d, slot, ids, myDist(c, d));
const govMods = (c, r, slot, ids) => raceMods(c, r, null, slot, ids, Election.gov(c, r.k));

// 준연동형 비례 배분. votes: 비례 득표 | district: 당별 지역구 의석 | listN: 우리 비례 후보 수(미등록이면 null)
Tally.mmp = (pv, votes, district, listN) => {
  const pr = Logic.allocatePR(Object.keys(pv).map(id => ({ id, votes: votes[id], district: district[id] })));
  let lostPR = 0;
  if (listN != null && pr.P > listN) {
    lostPR = pr.P - listN; pr.P = listN;
    // 명부가 모자라 못 채운 비례 의석은 공석으로 두지 않고, 비례 의석을 받은 다른 정당에 득표 비율대로 넘김(국회 300석 유지)
    const ids = Object.keys(pr).filter(id => id !== 'P' && pr[id] > 0);
    if (ids.length) Logic.hare(lostPR, ids.map(id => pv[id])).forEach((n, i) => pr[ids[i]] += n);
  }
  return { pr, lostPR };
};

function simGeneral(camp) {
  const filing = Election.filing(camp), seatsD = Object.fromEntries(PIDS.map(id => [id, {}])), pDist = [], wins = [], races = [], turnout = turnouts('nat'), rebelCounts = {};
  for (const x of camp?.rebels || []) { const key = `${x.party || 'P'}:${x.k}`; rebelCounts[key] = (rebelCounts[key] || 0) + 1; } // 당:지역 → 무소속으로 나온 그 당 탈락 현역 수

  for (const region of regionList) {
    for (const d of region.districts) {
      const e = d.electors, slot = Election.slot(camp, d.id), ids = slot ? Object.keys(slot) : ['A', 'B'];
      if (!slot) { if (random() < 0.35) ids.push('C'); if (random() < 0.35) ids.push('D'); if (random() < 0.5) ids.push('O'); }
      const cand = myDist(camp, d); // 탈락 현역은 그 당 후보가 있는 그 지역 첫 선거구에 무소속 출마해 그 당 표를 28% 나눠 감
      const rbs = Object.keys(rebelCounts).filter(key => rebelCounts[key] > 0 && key.endsWith(':' + region.k)).map(key => key.split(':')[0]).filter(id => id === 'P' ? !!cand : ids.includes(id));
      rbs.forEach(id => rebelCounts[`${id}:${region.k}`]--);
      if (rbs.length && !ids.includes('O')) ids.push('O');
      const mods = natMods(camp, region, d, slot, ids);
      if (rbs.length) { const ns = natShares(); for (const id of rbs) { mods[id] = (mods[id] || 1) * 0.72; mods.O = (mods.O || 1) * (1 + 0.28 * ns[id] * supportShare(id, region.k) / Math.max(ns.O, 0.005)); } }
      const { v, win } = Tally.plurality(region.k, ids, mods, d), b = ballots(e, turnout[region.k], v, LAW.invalid.nat);
      seatsD[win][region.k] = (seatsD[win][region.k] || 0) + 1; races.push({ k: region.k, n: d.full, e, t: turnout[region.k], bad: b.bad, c: raceRow(ids, v, slot, cand, b) });
      if (win !== 'P') wins.push({ k: region.k, person: slot?.[win]?.person });
      if (cand) pDist.push({ k: region.k, n: d.full, name: cand.name, person: cand.person, share: v.P, votes: b.v.P, win: win === 'P', winner: win, cost: cand.dep + cand.spend });
    }
  }

  const natShare = natShares(), rawVotes = {};
  for (const id of [...TR_IDS, 'O']) rawVotes[id] = prWeight(camp, id, natShare) * Math.exp(gauss() * 0.05);
  rawVotes.P = filing && Election.prs(camp).length ? prWeight(camp, 'P', natShare) * Math.exp(gauss() * 0.05) : 0;
  const rawTotal = sum(Object.values(rawVotes)), partyVotes = {};
  for (const id in rawVotes) partyVotes[id] = rawVotes[id] / rawTotal;

  // 비례대표 개표: 같은 유권자가 한 장 더(투표수는 지역 투표율 합), 무효표가 지역구보다 많음
  const prBallots = ballots(LAW.voters, sum(regionList.map(r => r.electors * turnout[r.k])) / LAW.voters, partyVotes, LAW.invalid.pr);
  const dist = id => sum(Object.values(seatsD[id]));
  const { pr: prSeats, lostPR } = Tally.mmp(partyVotes, prBallots.v, Object.fromEntries(Object.keys(partyVotes).map(id => [id, id === 'O' ? 0 : sum(Object.values(seatsD[id]))])), filing ? Election.prs(camp).length : null);
  return { seatsD, pr: prSeats, pv: partyVotes, prB: prBallots, pDist, lostPR, wins, races };
}

// 지난 선거 팝업용: 한 선거구의 후보별 [정당, 이름, 득표율, 그때 프로필, 득표 수]. 낙선자는 명부에서 빠지므로 프로필을 같이 남김
const raceProf = p => p && { g: p.gender, a: p.age, j: p.job || poolList().find(x => x.id === p.id)?.job, h: homeOf(p), fa: Math.round(p.fame), sk: Math.round(p.skill), ig: Math.round(p.integ), rec: p.rec?.length ? [...p.rec] : undefined };

// b(개표 결과)가 있으면 득표율은 유효표 대비
const raceRow = (ids, v, slot, cand, b) => { const valid = b && sum(Object.values(b.v));
  return ids.map(id => { const p = id === 'P' ? live(cand) : figureById(slot?.[id]?.person); return [id, p?.name || '', Math.round((b ? b.v[id] / valid : v[id]) * 1000) / 1000, raceProf(p), b?.v[id]]; }).sort((x, y) => y[2] - x[2]); };

function simGov(c) {
  const win = {}, mine = [], wins = [], races = [], to = turnouts('gov');

  for (const r of regionList) {
    const slot = Election.slot(c, r.k), ids = slot ? Object.keys(slot) : ['A', 'B'];
    if (!slot) { if (random() < 0.3) ids.push('C'); if (random() < 0.3) ids.push('D'); if (random() < 0.3) ids.push('O'); }
    const cand = Election.gov(c, r.k), lp = live(cand), mods = govMods(c, r, slot, ids);
    const res = Tally.plurality(r.k, ids, mods), b = ballots(r.electors, to[r.k], res.v, LAW.invalid.gov);
    win[r.k] = res.win; wins.push({ k: r.k, id: res.win, person: slot?.[res.win]?.person, sh: clamp(res.v[res.win] * 100, 5, 95) }); races.push({ k: r.k, n: r.n, e: b.e, t: to[r.k], bad: b.bad, c: raceRow(ids, res.v, slot, cand, b) });
    if (cand) mine.push({ k: r.k, name: cand.name, person: cand.person, g: cand.gender, age: cand.age, sk: lp.skill, share: res.v.P, votes: b.v.P, win: res.win === 'P', winner: res.win, cost: cand.dep + cand.spend });
  }

  return { win, mine, wins, races, to: sum(regionList.map(r => r.electors * to[r.k])) / LAW.voters };
}

// 대선 후보 단일화한 당(푸른내일당·반석당). 옛 저장의 true는 푸른내일당
const uniId = c => c.unified || null;

// 대선: 시·도마다 득표 몫을 내 개표하고, 전국 득표는 지역 득표 수의 합
// 지역 몫 = 전국 지지 × 지역 배율 pf(지역 성향·지역 지지·신뢰도·지사 행정 지지도) × 후보 × 선거운동(전국·그 지역) × 운(후보별 전국 공통 + 지역)
function simPres(camp) {
  const natShare = natShares(), candidateIds = ['A', 'B'], unifiedId = uniId(camp), turnout = turnouts('pres');
  for (const id of TR_IDS.slice(2)) if (Election.rivals(camp)[id] && unifiedId !== id) candidateIds.push(id);
  const cand = Election.presCand(camp);
  if (cand) candidateIds.push('P');
  const candidateOf = id => id === 'P' ? live(cand) : figureById(Election.rivals(camp)[id].person) || Election.rivals(camp)[id];
  const luck = Object.fromEntries(candidateIds.map(id => [id, Math.exp(gauss() * 0.07)])), votes = Object.fromEntries(candidateIds.map(id => [id, 0])), regs = {};

  for (const r of regionList) {
    const x = {}, bw = Object.fromEntries(['P', ...TR_IDS].filter(id => id !== unifiedId).map(id => [id, natShare[id] * supportShare(id, r.k)])), add = Logic.absentShift(bw, ideoMap(), candidateIds); // 단일화한 당은 아래 따로

    for (const id of candidateIds) {
      const p = candidateOf(id);
      x[id] = (natShare[id] * supportShare(id, r.k) * candMul(p) * campMul(camp, id, r.k, 'pres') * (id === 'P' ? 1 + cand.spendB : 1) + (add[id] || 0)) * luck[id] * Math.exp(gauss() * 0.05);
      if (id === 'P' && unifiedId) x[id] += natShare[unifiedId] * supportShare(unifiedId, r.k) * 0.6; // 단일화: 사퇴한 후보 지지층 일부 흡수
    }

    const t = sum(Object.values(x));
    for (const id of candidateIds) x[id] /= t;
    const b = regs[r.k] = ballots(r.electors, turnout[r.k], x, LAW.invalid.pres);
    for (const id of candidateIds) votes[id] += b.v[id];
  }

  const valid = sum(Object.values(votes)), tally = {}, cast = sum(Object.values(regs).map(b => b.cast));
  let winner = candidateIds[0];
  for (const id of candidateIds) { tally[id] = votes[id] / valid; if (tally[id] > tally[winner]) winner = id; }
  return { v: tally, win: winner, ids: candidateIds, votes, regs, cast, bad: cast - valid, to: cast / LAW.voters };
}


// ---------- 결과 화면에 남기는 값 ----------
// 개표 직후의 게임 상태에서만 알 수 있는 것을 기록(results[].view)에 옮김. 정당별 의석·득표율은 psum, 후보별 득표는 races
function natView(g, c) {
  const best = [...g.pDist].sort((a, b) => b.share - a.share).slice(0, 8).map(d => [d.n, d.name, d.votes, d.share, d.win ? null : d.winner]);
  return { prV: g.prB.v, e: g.prB.e, t: g.prB.t, bad: g.prB.bad, vac: Math.max(0, assembly.vacancies()), ...(Election.filing(c) && { mine: { n: g.pDist.length, won: g.pDist.filter(d => d.win).length, lostPR: g.lostPR, best } }) };
}

const govView = g => ({ win: g.win, to: g.to, mine: g.mine.map(m => ({ k: m.k, name: m.name, votes: m.votes, share: m.share, win: m.win })) });

function presView(g, c) {
  const face = id => { if (id !== 'P') return { name: Election.rivals(c)[id].name, age: 60 }; const p = Election.presCand(c); return { name: p.name, gender: p.gender, age: p.age }; };
  return { ids: g.ids, win: g.win, votes: g.votes, v: g.v, to: g.to, bad: g.bad, top: Object.fromEntries(regionList.map(r => [r.k, g.ids.reduce((a, b) => g.regs[r.k].v[b] > g.regs[r.k].v[a] ? b : a)])), face: Object.fromEntries(g.ids.map(id => [id, face(id)])) };
}

// ---------- 개표 반영 ----------
// count(c): 난수를 써서 결과(Outcome)만 만듦 | apply(c, outcome): 의석·직위에 반영하고 { refund 반환 예정액(비용 배율 전), psum 정당별 요약, races 기록, line 로그 문장 }
const COUNT = { nat: c => simGeneral(c), gov: c => { ByElection.clearGov(); return simGov(c); }, pres: c => simPres(c) };

// 참패한 당은 전당대회까지 비대위 국면(영향력 기준만 바뀜)
function markCrisis(seatsBefore) {
  GameState.current.crisis = {};
  for (const id in seatsBefore) if (seatsBefore[id] >= 10 && seatTotal(id) < seatsBefore[id] * 0.8) GameState.current.crisis[id] = GameState.current.conv;
}

// 총선 뒤 교섭 명단 갈이: 남길 재선 의원을 고르고, 빠진 사람의 일부는 원외 인사로, 빈 자리는 새로 채움
function reshuffleMPs() {
  // 재선 의원: 교섭한 사람은 명단에 남기고, 나머지는 60%만. 명단에서 빠진 재선 의원의 친분은 그 사람에게 남음(다시 명단에 오르면 그대로 이어짐)
  // 낙선·불출마한 교섭 상대는 figElect(figDrop)에서 이미 원외 '전 국회의원'으로 옮겨짐
  const keep = mpList().filter(m => figureById(m.id)?.pos === 'd' && (talked(m) || random() < 0.6));
  const dropped = mpList().filter(m => !keep.includes(m) && figureById(m.id)?.pos !== 'd'); // 지역구를 잃은 교섭 의원

  // 교섭한 적 없는 낙선·불출마 의원도 일부는 원외 인사로 남음
  const toOut = dropped.filter(m => m.party !== 'O' && random() < 0.5).slice(0, 3);
  toOut.forEach(m => { if (!figureById(m.id)) recast(GameState.current, m, 'outs', outShape(GameState.current, m, 'exMP')); }); // 명단에서 빠진 보관분이면 그 인스턴스가 원외로. 명부에 아직 자리가 있는 사람(비례로 남음)은 같은 인스턴스가 명부에 남아 친분·대화 내역을 이어 감(원외 사본 없음)
  dropped.forEach(m => { if (figureById(m.id)) { if (toOut.includes(m)) delete m.neg; else dropTalk(m); } });
  outFill(GameState.current);
  setRoster(GameState.current, genMPs(GameState.current, keep));
}

// 우리 당 당선자를 의석에 앉힘. 돌려주는 것: 선거비용 보전·기탁금 반환액(비용 배율 전)
function seatOurWinners(camp, outcome) {
  let refund = 0;
  GameState.current.everNat = true; GameState.current.lastPart = Clock.day;
  outcome.pDist.forEach(d => { refund += d.cost * Logic.refundRate(d.share); if (d.win && d.person) { const p = regPerson(d); if (p) { OFFICES.mp.sit(p, d.k); wonBy(p); } } });
  if (outcome.pr.P > 0) { refund += Election.filing(camp).prCost; Election.prs(camp).slice(0, outcome.pr.P).forEach(x => { const p = regPerson(x); if (p) { OFFICES.pr.sit(p); wonBy(p); } }); }
  return refund;
}

const APPLY = {
  nat(camp, outcome) {
    let refund = 0, psum;
    if (!Election.filing(camp)) settlePledges(new Set());

    const before = seatTotal('P'), seatsBefore = Object.fromEntries(['P', ...TR_IDS].map(id => [id, seatTotal(id)]));
    OFFICES.mp.seatAll(outcome); setVotes(GameState.current, outcome.pv); ByElection.clear(camp);
    markCrisis(seatsBefore);
    figElect(camp, 'd', outcome.wins);
    reshuffleMPs();
    OFFICES.mp.retire();
    if (assembly.bills.length) addLog(`국회 임기 만료로 계류 법안 ${assembly.bills.length}건이 자동 폐기되었습니다.`);
    assembly.bills = [];
    if (Election.filing(camp)) refund = seatOurWinners(camp, outcome);

    const seatsNow = seatTotal('P');
    GameState.current.buzz += (seatsNow - before) / 8;
    psum = partyOrder().map(id => [id, sum(Object.values(party(id).seatRec.d)), party(id).seatRec.pr, outcome.pv[id] || 0]);
    return { refund, psum, races: outcome.races, view: natView(outcome, camp), line: `${camp.name} 결과: ${party('P').name} ${seatsNow}석 (지역구 ${seatsNow - party('P').seatRec.pr}, 비례 ${party('P').seatRec.pr}) | 비례 득표 ${formatPercent(outcome.pv.P)}` };
  },

  gov(camp, outcome) {
    let refund = 0, psum;

    // 당선자가 새 지사(같은 사람이 다시 되면 행정 지지도 유지, 우리 당은 우리 당 지사였을 때만 유지, 아니면 득표율에서 시작)
    for (const w of outcome.wins) { const r = region(w), f = w.id !== 'P' && figureById(w.person); OFFICES.gov.seat(w.id, w.k, f || undefined, w.id === 'P' ? (r.govParty === 'P' ? r.ops : undefined) ?? w.sh : f && r.chief === f ? r.ops : w.sh); }
    figElect(camp, 'gov', outcome.wins);
    GameState.current.aap = Math.min(GameState.current.aap, aapMax());
    OFFICES.gov.retire();

    if (Election.filing(camp)) {
      GameState.current.lastPart = Clock.day;
      outcome.mine.forEach(d => { refund += d.cost * Logic.refundRate(d.share); if (d.win && d.person) { const p = regPerson(d); if (p) { OFFICES.gov.sit(p, d.k); wonBy(p); } } });
    }

    if (Election.filing(camp)) for (const d of outcome.mine) if (d.win && !d.person) OFFICES.gov.anon(d.k, { name: d.name, gender: d.g, age: d.age, skill: d.sk }); // 공모 당선
    pgovSync(GameState.current); // 인재풀 사람이 당선된 곳은 그 사람을 단체장으로
    psum = partyOrder().map(id => [id, regionList.filter(r => outcome.win[r.k] === id).length]).filter(x => x[1]);
    regionList.forEach(r => rnews(r.k, `${r.n} 시·도지사 선거: ${govName(r.k) || '우리 당 후보'}(${partyName(region(r).govParty)}) 당선`));
    return { refund, psum, races: outcome.races, view: govView(outcome), line: `${camp.name} 결과: ${party('P').name} 광역단체장 ${govCount('P')}곳` };
  },

  pres(camp, outcome) {
    let refund = 0;
    const winName = outcome.win === 'P' ? Election.presCand(camp).name : Election.rivals(camp)[outcome.win].name;
    const candidateOf = id => id === 'P' ? live(Election.presCand(camp)) : figureById(Election.rivals(camp)[id].person) || Election.rivals(camp)[id];

    // 기록: 맨 앞 전국(k 'nat'), 이어서 시·도별 개표
    const listRow = b => { const valid = sum(Object.values(b.v)); return outcome.ids.map(id => [id, candidateOf(id).name, Math.round(b.v[id] / valid * 1000) / 1000, raceProf(candidateOf(id)), b.v[id]]).sort((x, y) => y[2] - x[2]); };
    const races = [{ k: 'nat', n: '전국', e: LAW.voters, t: outcome.to, bad: outcome.bad, c: listRow({ v: outcome.votes }) }, ...regionList.map(r => ({ k: r.k, n: r.n, e: outcome.regs[r.k].e, t: outcome.regs[r.k].t, bad: outcome.regs[r.k].bad, c: listRow(outcome.regs[r.k]) }))];
    const winnerPerson = candidateOf(outcome.win), winnerTraits = { job: winnerPerson?.job, gender: winnerPerson?.gender, age: winnerPerson?.age, fame: winnerPerson?.fame, skill: winnerPerson?.skill, integ: winnerPerson?.integ, ...aptKeep(winnerPerson) }; // 당선인의 출신·숨은 특기는 명부에서 빠지기 전에 받아 둠
    rvFids(camp).forEach(id => { const f = figureById(id); if (f?.pos === 'cand') figDrop(GameState.current, f); });
    if (!presidency.acting) presidency.end(false, outcome.win); // 파면된 대통령은 파면 때 이미 판단함
    const initialApproval = clamp(outcome.v[outcome.win] * 100, 5, 90); // 취임 직후 국정 지지율 = 대선 득표율
    OFFICES.pres.seat({ party: outcome.win, name: winName, since: Clock.day, ...(outcome.win === 'P' && { person: regPerson(Election.presCand(camp)) }), appr: initialApproval, a0: initialApproval, ...winnerTraits });
    OFFICES.pres.retire();
    if (outcome.win === 'P') { const p = regPerson(Election.presCand(camp)); if (p) { OFFICES.pres.sit(p); wonBy(p); } }
    else { const wf = figureById(Election.rivals(camp)[outcome.win]?.person); wonBy(wf); OFFICES.pres.sitRival(wf); }
    if (Election.filing(camp)) refund += (Election.presCand(camp).dep + Election.presCand(camp).spend) * Logic.refundRate(outcome.v.P);
    return { refund, races, view: presView(outcome, camp), line: `${camp.name} 결과: ${winName}(${partyName(outcome.win)}) 당선` + (Election.filing(camp) ? ` | ${party('P').name} 후보 ${formatPercent(outcome.v.P)}` : '') };
    },
};

// 개표·반영 뒤에 차례로 도는 일. x = { c, g, out, won0 }
const AFTER = [
  x => { // 기탁금 반환·선거비용 보전 예약: 낸 비용과 같은 배율(등록 때 난이도 기준. 옛 저장은 지금 난이도)
    x.refund = x.out.refund * (Election.filing(x.c)?.cm ?? difficulty().cost);
    if (x.refund > 0) GameState.current.pending.push({ d: Clock.day + 30, amt: x.refund, t: `${x.c.name} 기탁금 반환·선거비용 보전` });
  },
  x => { // 결과 기록: 결과 화면은 이 기록만 읽음(view가 없는 옛 기록은 간이 화면)
    addLog(x.out.line, 'ok');
    const view = { ...x.out.view, refund: x.refund, ...(Election.filing(x.c) && { filed: true }) };
    x.rec = addResult({ d: Clock.day, name: x.c.name, kind: x.c.type, key: x.c.key, t: x.out.line, races: x.out.races, psum: x.out.psum, view });
  },
  x => { if (seatTotal('P') + govCount('P') + (presidency.party === 'P' ? 10 : 0) > x.won0) uniAdd(6); }, // 선거에서 자리가 늘면 당이 뭉침
  x => { GameState.current.done[x.c.key] = true; Calendar.close(x.c.key); x.ach = achNew(); }, // 업적 알림은 부른 쪽에서
];

// ---------- 재·보궐선거 ----------
// 한 건(S.elections['bye'+id]) = { type: 'bye', id, kind('mp'|'gov'), k 지역, from 궐원 정당, why 사유, d0 사유일, day 선거일, with 동시 선거 key, wt 그 유형, on 공천 시작,
//   slates: { [k]: { 당: { at, person }, P: { person, name, dep, tier 지출 단계, spendB } } }, filings: { P: { cost } } }. 공석(S.vacant)은 선거를 안 하므로 단순 기록
const byeGov = b => b.kind === 'gov';

const ByElection = {
  // 우리 당 후보 | 그 사람(아직 우리 인재풀에 있을 때만) | 다른 당 자리
  mine: b => b.slates?.[b.k]?.P,
  mineP: b => { const p = ByElection.mine(b)?.person; return alive(p) ? p : undefined; },
  rivals: b => others(b.slates?.[b.k]),
  file: (b, p, cost, tier, spendB) => { ((b.slates ??= {})[b.k] ??= {}).P = { person: p, name: p.name, dep: cost, tier, spendB }; b.filings = { P: { cost } }; },
  label: b => `${region(b).n}${byeGov(b) ? ' 시·도지사' : ''} 보궐선거`,
  suffix: b => { const same = Calendar.byes().filter(x => x.k === b.k && x.kind === b.kind); return same.length > 1 ? ` (${same.indexOf(b) + 1})` : ''; },
  joint: b => b.with && SCHED.find(e => e.key === b.with), // 같은 날 치르는 본선거 일정
  nomDays: b => b.wt ? LAW.nomDays : KINDS.bye.nomDays,
  regDay: b => b.day - (b.wt ? LAW.regDeadline[b.wt] : KINDS.bye.regDays),
  stage: b => Clock.day >= b.day ? 3 : Clock.day > ByElection.regDay(b) ? 2 : b.on ? 1 : 0, // 0 공고 | 1 공천·등록 | 2 선거운동 | 3 투표
  openForMe: b => GameState.current.phase === 'reg' && b.on && !ByElection.mine(b) && Clock.day <= ByElection.regDay(b),

  // 후보가 되면 내려놓아야 하는 직: 의원 보궐은 단체장직(의원은 의석 둘을 못 가져 후보 목록에서 뺌), 단체장 보궐은 의원직
  forced: (b, p) => KINDS[byeGov(b) ? 'gov' : 'nat'].forced(p),
  set: (b, r) => { b.day = r.day; b.with = r.with; b.wt = r.with ? SCHED.find(e => e.key === r.with)?.type : null; },
  hosts: kind => kind === 'gov' ? ['nat', 'pres'] : ['gov', 'pres'],

  // 임기 만료일은 총선일 약 50일 뒤(5월 29일)·지선일 약 30일 뒤(6월 30일)라 그만큼을 더해 6개월 미만을 가림
  skip(day, kind) {
    const e = SCHED.find(x => x.type === (kind === 'gov' ? 'gov' : 'nat') && x.day > Clock.day);
    return !!e && e.day + (kind === 'gov' ? 30 : 50) - day < 183;
  },

  create(k, from, why, who, kind = 'mp') {
    const gov = kind === 'gov', r = Logic.byeDay(Clock.day, SCHED, 50, ByElection.hosts(kind)), post = gov ? region(k).title : `${region(k).n} 지역구`;
    if (!gov) OFFICES.mp.vacate(from, k); // 궐원
    const t = `${post} ${who ? who + ' ' : ''}${withRoParticle(why)} ${gov ? '자리가 비었습니다(권한대행 체제)' : '의석이 비었습니다'}`;
    if (ByElection.skip(r.day, kind)) { GameState.current.vacant.push({ id: ++GameState.current.seq, kind, k, from, why, d0: Clock.day }); addLog(`${t}. 임기 만료까지 6개월 미만이라 보궐선거를 하지 않습니다(공직선거법 제201조). ${gov ? '다음 지방선거까지 권한대행입니다' : '총선까지 공석입니다'}.`, 'bad'); }
    else { const b = { type: 'bye', id: ++GameState.current.seq, kind, k, from, why, d0: Clock.day }; ByElection.set(b, r); Calendar.addBye(b); addLog(`${t}. 보궐선거는 ${fdate(b.day)}${b.with ? ` (${ByElection.joint(b).name}와 같은 날)` : ''}입니다.${gov ? '' : ' 그때까지 공석입니다.'}`, 'bad'); }
    figSync(GameState.current);
  },

  // 총선이 열리면 의원 보궐·공석 정리(낙선 후보 명부 포함). prList: 이번 임기 우리 비례 명부(승계용). 단체장 보궐은 그대로
  clear(c) {
    ByElection.dropRivalFigures(b => !byeGov(b));
    Calendar.dropByes(b => !byeGov(b)); GameState.current.vacant = GameState.current.vacant.filter(byeGov);
    GameState.current.prList = Election.prs(c).map(regPerson).filter(Boolean); // 비례 명부(승계 순서): 인물 참조
  },

  // 치르지 않게 된 보궐의 다른 당 후보를 명부에서 뺌
  dropRivalFigures(test) {
    for (const b of Calendar.byes()) if (test(b)) for (const x of Object.values(ByElection.rivals(b))) { const f = figureById(x.person); if (f?.pos === 'cand') figDrop(GameState.current, f); }
  },

  // 지선이 열리면 단체장 보궐·권한대행 정리
  clearGov() {
    ByElection.dropRivalFigures(byeGov);
    Calendar.dropByes(byeGov); GameState.current.vacant = GameState.current.vacant.filter(v => !byeGov(v)); regSet(GameState.current, 'gact', {});
  },

  // 하루 진행. 알림은 부른 쪽에서: done 개표한 것 | opened 오늘 공천이 열린 것
  tick() {
    const done = [], opened = [];

    for (const b of [...Calendar.byes()]) {
      if (!b.on) { // 열리기 전엔 일정이 바뀔 수 있어(궐위 보궐 대선 등) 사유일 기준으로 다시 계산
        ByElection.set(b, Logic.byeDay(b.d0, SCHED, 50, ByElection.hosts(b.kind)));
        if (ByElection.skip(b.day, b.kind)) { Calendar.dropByes(x => x === b); GameState.current.vacant.push({ id: ++GameState.current.seq, kind: b.kind, k: b.k, from: b.from, why: b.why, d0: b.d0 }); addLog(`${ByElection.label(b)}는 임기 만료까지 6개월 미만이 되어 하지 않습니다(공직선거법 제201조).`, 'bad'); continue; }
      }
      const dd = b.day - Clock.day;
      if (!b.on && dd <= ByElection.nomDays(b)) { ByElection.start(b); opened.push(b); }
      if (b.on) Clock.day >= ByElection.regDay(b) ? ByElection.fillAll(b) : ByElection.fillDue(b); // 등록 마감까지 모두 발표
      if (dd < 0 || (dd === 0 && !b.with)) done.push(ByElection.resolve(b)); // 동시 실시는 본선거 개표(resolveElection) 때 함께
    }

    return { done, opened };
  },

  // 공천 시작: 다른 당 자리와 발표일
  start(b) {
    b.on = 1;
    const end = ByElection.regDay(b), at = () => Math.round(randomBetween(Clock.day, end - 1));
    const c = (b.slates ??= {})[b.k] = { A: { at: at() }, B: { at: at() } };
    for (const [id, p] of [['C', 0.3], ['D', 0.3], ['O', byeGov(b) ? 0.3 : 0.4]]) if (random() < p) c[id] = { at: at() };
    addLog(`${ByElection.label(b)} 공천이 시작되었습니다. 후보자 등록 마감 ${fdate(end)}.`, 'ok');
  },

  // 발표일이 된 자리에 사람을 정함(인재풀에서). 지금 현직 의원·단체장은 후보로 안 냄
  fillDue(b) { ByElection.fillWhere(b, x => Clock.day >= x.at); },
  fillAll(b) { ByElection.fillWhere(b, () => true); },

  fillWhere(b, ready) {
    const busy = new Set([...figList().filter(f => f.pos !== 'cand').map(f => f.id), ...Calendar.byes().flatMap(x => Object.values(ByElection.rivals(x)).map(y => y.person?.id)).filter(Boolean)]);
    for (const [id, x] of Object.entries(ByElection.rivals(b))) { if (!x.person && ready(x)) x.person = rvPick({ type: byeGov(b) ? 'gov' : 'nat' }, b.k, id, busy); }
  },

  // 개표. 결과 화면은 byeReport/byeSummary가 따로 띄움(같은 날 여러 건은 한 화면으로)
  resolve(bye) {
    ByElection.fillAll(bye);
    const govBye = byeGov(bye), area = region(bye), slots = ByElection.rivals(bye), partyIds = Object.keys(slots), mods = {}, ourEntry = ByElection.mine(bye), ourPerson = ByElection.mineP(bye), label = ByElection.label(bye), x = { r: area, d: bye.kind };
    for (const id of partyIds) mods[id] = mulMods(MODIFIERS.byeRival, { ...x, id, p: figureById(slots[id].person) });
    if (ourPerson) { partyIds.push('P'); mods.P = mulMods(MODIFIERS.byeMine, { ...x, id: 'P', p: ourPerson, cand: ourEntry }); }
    const turnoutType = govBye ? 'gov' : 'nat', { v: votes, win: winnerId } = Tally.plurality(bye.k, partyIds, mods), electors = govBye ? area.electors : Math.round(area.electors / area.seats), turnout = bye.wt ? turnouts(bye.wt)[bye.k] : turnouts(turnoutType)[bye.k] * KINDS.bye.turnout, ballotResult = ballots(electors, turnout, votes, LAW.invalid[turnoutType]);
    const ourRow = raceRow(partyIds, votes, slots, ourEntry && { person: ourEntry.person }, ballotResult), winnerFigure = winnerId !== 'P' && figureById(slots[winnerId].person);

    for (const id of partyIds) { // 당선자는 현직으로, 낙선한 다른 당 후보는 명부에서 뺌
      const f = id !== 'P' && figureById(slots[id].person); if (!f) continue;
      if (id === winnerId) { OFFICES[bye.kind].sit(f, bye.k); wonBy(f); } else figDrop(GameState.current, f);
    }

    if (govBye) { // 단체장 자리: 새 단체장(권한대행 끝)
      OFFICES.gov.retire(bye.k);
      OFFICES.gov.seat(winnerId, bye.k, winnerFigure || undefined, clamp(votes[winnerId] * 100, 5, 95)); // 명부 인물이 없으면 figSync가 채움
      if (winnerId === 'P') OFFICES.gov.sit(ourPerson, bye.k);
      rgovSync(GameState.current); pgovSync(GameState.current); GameState.current.aap = Math.min(GameState.current.aap, aapMax());
    } else OFFICES.mp.seat(winnerId, bye.k);

    const winner = winnerId === 'P' ? `${party('P').name} ${ourPerson.name}` : `${party(winnerId).label} ${winnerFigure?.name || ''}`;
    let message = `${label}: ${winner} 당선`;

    if (ourPerson) {
      if (winnerId === 'P') { if (!govBye) OFFICES.mp.sit(ourPerson, bye.k); wonBy(ourPerson); PlayerStanding.fame += 2; PlayerStanding.trust += 1; if (!bye.with) uniAdd(3); }
      const refund = bye.filings.P.cost * Logic.refundRate(votes.P);
      if (refund > 0) GameState.current.pending.push({ d: Clock.day + 30, amt: refund, t: `${label} 기탁금 반환·선거비용 보전` });
      message += ` | 우리 후보 득표율 ${formatPercent(votes.P)}${refund > 0 ? `, 기탁금·선거비용 ${formatWon(refund)} 30일 후 반환` : ''}`;
    }

    if (govBye) rnews(bye.k, `${label}: ${winner} 당선`);
    Calendar.dropByes(y => y === bye);
    addLog(message, winnerId === 'P' ? 'ok' : '');
    const result = addResult({ d: Clock.day, name: label, kind: 'bye', key: 'bye' + bye.id, t: message, bye: 1, joint: ByElection.joint(bye)?.name, races: [{ k: bye.k, n: label, e: electors, t: turnout, bad: ballotResult.bad, c: ourRow }] });
    figSync(GameState.current);
    return { res: result, k: bye.k, label, winner, mine: !!ourPerson, won: winnerId === 'P', share: votes.P, ach: achNew() };
  },
};

// ---------- 공천이 열릴 때·게임 전 대선 ----------
// ---------- 다른 당 공천: 공천이 열리면 자리(지역·당)와 발표일(at)만 정하고, 사람은 발표일에 정함 ----------
// c.slates: { 자리: { 당: { at, person } } } 자리 = 총선은 선거구 번호(District.id), 지방선거는 지역 키(지역마다 한 자리), 대선은 'pres'. 등록 마감까지 모두 발표
const raceReg = (c, key) => c.type === 'nat' ? DIST[key].k : key; // 자리 키 → 지역 키

function newCamp(spec) {
  const camp = { key: spec.key, type: spec.type, day: spec.day, name: spec.name, slates: {}, lists: {}, filings: {}, fx: { P: { nat: 0, region: {} } }, unified: false };
  const each = v => Object.fromEntries(regionList.map(r => [r.k, v]));
  if (spec.type === 'nat') camp.plan = { n: each(0), tier: each(1), prN: 0 };
  if (spec.type === 'gov') camp.plan = { run: {}, tier: each(1) };

  if (spec.type === 'pres') {
    camp.plan = { tier: { pres: 1 } };
    const rivals = camp.slates.pres = {};
    for (const id of [...TR_IDS]) if (presRun(id)) {
      const b = presBest(id); // 대선 후보도 그 당 인재풀·현직 의원에서(경선을 거치며 알려져 인지도는 오름)
      rivals[id] = b && b.pos !== 'fpool' ? presMP(b, presFame(id)) : b ? rowCopy(poolTake(id, b), Math.max(b.fame, presFame(id))) : bestCand(Array.from({ length: RV_HOPE }, () => figSpec('cand', { fame: presFame(id), skill: Math.round(randomBetween(50, 85)), age: Math.round(randomBetween(52, 70)) })));
    }
  }

  return camp;
}

// 게임 전 대선(기록 안 함): 지금 지지율로 각 당 인재풀 1순위끼리 겨룸. 현직은 내보내지 않아 사직·보궐 같은 뒤탈이 없음. { win, src: 당별 인재풀 원본 }
function prePres() {
  const c = { type: 'pres', slates: { pres: {} } }, src = {};
  for (const id of [...TR_IDS]) if (id === 'A' || id === 'B' || random() < 0.7) {
    const b = poolBest(id, 'pres', null); if (!b) continue;
    src[id] = b; c.slates.pres[id] = rowCopy(b, Math.max(b.fame, presFame(id)));
  }
  return { win: simPres(c).win, src };
}

// 대선 후보 인지도: 경선을 거치며 알려짐(작은 당은 덜)
const presFame = id => { const lo = party(id).base < 10 ? 35 : 55; return Math.round(randomBetween(lo, lo + (lo < 40 ? 25 : 30))); };

function rvPlan(c) {
  if (c.planned) return;
  c.planned = true;
  if (c.type === 'pres') { const rivals = Election.rivals(c); for (const id in rivals) { const x = rivals[id]; x.at ??= Math.round(randomBetween(Clock.day, c.day - LAW.regDeadline.pres)); x.person ??= genFig(GameState.current, id, figHome(id), 'cand', x.src ? Object.assign(x.src, { fame: x.fame }) : { age: Math.round(randomBetween(52, 70)), ...x }); delete x.uid; /* 인재풀 번호는 genFig가 받아 인물에 넘김 */ } return; }
  const end = c.day - LAW.regDeadline[c.type], at = () => Math.round(randomBetween(Clock.day, end)), nat = c.type === 'nat', q = nat ? 0.35 : 0.3, runs = rvEntry(c, q);
  const mine = c.slates; c.slates = {}; // 자리 순서는 늘 지역 순(초안을 먼저 만들었어도)

  for (const r of regionList) for (const x of nat ? r.districts : [r]) {
    const key = nat ? x.id : r.k, s = { A: { at: at() }, B: { at: at() } };
    for (const id of TR_IDS.slice(2)) if (runs[id] ? runs[id].has(key) : random() < q) s[id] = { at: at() };
    if (random() < (nat ? 0.5 : 0.3)) s.O = { at: at() };
    c.slates[key] = { ...s, ...mine[key] }; // 우리 초안·등록 후보는 남김
  }

  rvPr(c);
}

// 총선 비례대표 명부(c.lists: { 당: [{ at, person }] }): 지역구에 후보를 낸 당만. 지역구 공천과 같이 발표일에 사람을 정함
function rvPr(c) {
  if (c.type !== 'nat' || !c.planned || Object.keys(Election.lists(c)).length) return;
  const end = c.day - LAW.regDeadline.nat, slates = Object.values(c.slates);
  for (const id of [...TR_IDS]) if (slates.some(s => s[id])) c.lists[id] = Array.from({ length: Math.round(id < 'C' ? randomBetween(16, 24) : randomBetween(6, 10)) }, () => ({ at: Math.round(randomBetween(Clock.day, end)) }));
}

const rvFids = c => [...Election.slots(c).flatMap(([, s]) => Object.values(s)), ...Object.values(Election.lists(c)).flat(), ...Object.values(Election.rivals(c) || {})].map(x => x.person?.id).filter(Boolean); // 자리에 앉은 인물 번호들(이미 쓴 사람 거르기용)

function rvFill(c) {
  if (!c.planned) return;
  const used = new Set(rvFids(c));
  for (const [key, s] of Election.slots(c)) for (const id in s) if (!s[id].person && Clock.day >= s[id].at) s[id].person = rvPick(c, raceReg(c, key), id, used);
  const lists = Election.lists(c);
  for (const id in lists) lists[id].forEach((s, i) => { if (!s.person && Clock.day >= s.at) s.person = rvPick(c, '', id, used, 1, i % 2 ? null : 'F'); });
}

const rvOut = x => x.person && Clock.day >= (x.at ?? 0); // 발표된 자리(교섭 자리에서 미리 정해진 사람도 발표일 전엔 안 보임)
