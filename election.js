'use strict';
// 선거 모델: 선거를 담는 모양(S.elections·S.byes, 선거 안의 자리·비례 명부·등록·선거운동 효과. 모양은 savefmt.js의 선거 칸 설명)은 여기만 앎.
// 이 파일이 쓰는 S·R·L 같은 게임 값은 index.html 것(부를 때 있으면 됨)
const Calendar = {
  camps: () => Object.values(S.elections), // 공천이 열린 본선거
  camp: key => S.elections[key],
  open: e => S.elections[e.key] = newCamp(e),
  close: key => { delete S.elections[key]; },
  campaigning: () => Calendar.camps().filter(inCampaign),
  byes: () => S.byes,
  bye: id => S.byes.find(b => b.id === id),
  addBye: b => { S.byes.push(b); },
  dropByes: test => { S.byes = S.byes.filter(b => !test(b)); },
};

// 선거 하나(c)의 속을 읽고 쓰는 창구. c가 없어도 됨(게임 전 선거·공천 전 예측)
const others = s => Object.fromEntries(Object.entries(s || {}).filter(([id]) => id !== 'P')); // 우리 당을 뺀 당별 칸(당 순서 유지)
const fxOf = (c, id) => (c.fx ??= {})[id] ??= {};
const Election = {
  // 우리 당 등록: 정산 값(cost·deposits·cm·womenRatio·count·recs·prCost·auto·races). 있으면 등록한 것
  filing: c => c?.filings?.P,
  file: (c, out) => SF.fileInto(c, out, x => x.district.id),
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
// 직위: law = 기탁금·피선거권 표(L.deposit·LAW.age)의 키 | spend(지역) = 선거비용 단계 [{ n 이름, c 비용, b 득표력 }]
const OFFICES = {
  mp: { law: 'nat', spend: () => NAT_SPEND },
  pr: { law: 'pr', spend: () => [] },
  gov: { law: 'gov', spend: k => GOV_SPEND.map(x => ({ n: x.n, c: govLimit(k) * x.f, b: x.b })) },
  pres: { law: 'pres', spend: () => PRES_SPEND },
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

// ---------- 공천이 열릴 때·게임 전 대선 ----------
// ---------- 다른 당 공천: 공천이 열리면 자리(지역·당)와 발표일(at)만 정하고, 사람은 발표일에 정함 ----------
// c.slates: { 자리: { 당: { at, person } } } 자리 = 총선은 선거구 번호(District.id), 지방선거는 지역 키(지역마다 한 자리), 대선은 'pres'. 등록 마감까지 모두 발표
const raceReg = (c, key) => c.type === 'nat' ? DIST[key].k : key; // 자리 키 → 지역 키
function newCamp(e) {
  const c = { key: e.key, type: e.type, day: e.day, name: e.name, slates: {}, lists: {}, filings: {}, fx: { P: { nat: 0, region: {} } }, unified: false };
  const each = v => Object.fromEntries(R.map(r => [r.k, v]));
  if (e.type === 'nat') c.plan = { n: each(0), tier: each(1), prN: 0 };
  if (e.type === 'gov') c.plan = { run: {}, tier: each(1) };
  if (e.type === 'pres') {
    c.plan = { tier: { pres: 1 } };
    const rivals = c.slates.pres = {};
    for (const id of [...TR_IDS]) if (presRun(id)) {
      const b = presBest(id); // 대선 후보도 그 당 인재풀·현직 의원에서(경선을 거치며 알려져 인지도는 오름)
      rivals[id] = b && b.pos !== 'fpool' ? presMP(b, presFame(id)) : b ? rowCopy(poolTake(id, b), Math.max(b.fame, presFame(id))) : bestCand(Array.from({ length: RV_HOPE }, () => figSpec('cand', { fame: presFame(id), skill: Math.round(rr(50, 85)), age: Math.round(rr(52, 70)) })));
    }
  }
  return c;
}
// 게임 전 대선(기록 안 함): 지금 지지율로 각 당 인재풀 1순위끼리 겨룸. 현직은 내보내지 않아 사직·보궐 같은 뒤탈이 없음. { win, src: 당별 인재풀 원본 }
function prePres() {
  const c = { type: 'pres', slates: { pres: {} } }, src = {};
  for (const id of [...TR_IDS]) if (id === 'A' || id === 'B' || rnd() < 0.7) {
    const b = poolBest(id, 'pres', null); if (!b) continue;
    src[id] = b; c.slates.pres[id] = rowCopy(b, Math.max(b.fame, presFame(id)));
  }
  return { win: simPres(c).win, src };
}
// 대선 후보 인지도: 경선을 거치며 알려짐(작은 당은 덜)
const presFame = id => { const lo = party(id).base < 10 ? 35 : 55; return Math.round(rr(lo, lo + (lo < 40 ? 25 : 30))); };
function rvPlan(c) {
  if (c.planned) return;
  c.planned = true;
  if (c.type === 'pres') { const rivals = Election.rivals(c); for (const id in rivals) { const x = rivals[id]; x.at ??= Math.round(rr(S.day, c.day - LAW.regDeadline.pres)); x.person ??= genFig(S, id, figHome(id), 'cand', x.src ? Object.assign(x.src, { fame: x.fame }) : { age: Math.round(rr(52, 70)), ...x }); delete x.uid; /* 인재풀 번호는 genFig가 받아 인물에 넘김 */ } return; }
  const end = c.day - LAW.regDeadline[c.type], at = () => Math.round(rr(S.day, end)), nat = c.type === 'nat', q = nat ? 0.35 : 0.3, runs = rvEntry(c, q);
  const mine = c.slates; c.slates = {}; // 자리 순서는 늘 지역 순(초안을 먼저 만들었어도)
  for (const r of R) for (const x of nat ? r.districts : [r]) {
    const key = nat ? x.id : r.k, s = { A: { at: at() }, B: { at: at() } };
    for (const id of TR_IDS.slice(2)) if (runs[id] ? runs[id].has(key) : rnd() < q) s[id] = { at: at() };
    if (rnd() < (nat ? 0.5 : 0.3)) s.O = { at: at() };
    c.slates[key] = { ...s, ...mine[key] }; // 우리 초안·등록 후보는 남김
  }
  rvPr(c);
}
// 총선 비례대표 명부(c.lists: { 당: [{ at, person }] }): 지역구에 후보를 낸 당만. 지역구 공천과 같이 발표일에 사람을 정함
function rvPr(c) {
  if (c.type !== 'nat' || !c.planned || Object.keys(Election.lists(c)).length) return;
  const end = c.day - LAW.regDeadline.nat, slates = Object.values(c.slates);
  for (const id of [...TR_IDS]) if (slates.some(s => s[id])) c.lists[id] = Array.from({ length: Math.round(id < 'C' ? rr(16, 24) : rr(6, 10)) }, () => ({ at: Math.round(rr(S.day, end)) }));
}
const rvFids = c => [...Election.slots(c).flatMap(([, s]) => Object.values(s)), ...Object.values(Election.lists(c)).flat(), ...Object.values(Election.rivals(c) || {})].map(x => x.person?.id).filter(Boolean); // 자리에 앉은 인물 번호들(이미 쓴 사람 거르기용)
function rvFill(c) {
  if (!c.planned) return;
  const used = new Set(rvFids(c));
  for (const [key, s] of Election.slots(c)) for (const id in s) if (!s[id].person && S.day >= s[id].at) s[id].person = rvPick(c, raceReg(c, key), id, used);
  const lists = Election.lists(c);
  for (const id in lists) lists[id].forEach((s, i) => { if (!s.person && S.day >= s.at) s.person = rvPick(c, '', id, used, 1, i % 2 ? null : 'F'); });
}
const rvOut = x => x.person && S.day >= (x.at ?? 0); // 발표된 자리(교섭 자리에서 미리 정해진 사람도 발표일 전엔 안 보임)
