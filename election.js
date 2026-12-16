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

// ---------- 공천이 열릴 때·게임 전 대선 ----------
// ---------- 다른 당 공천: 공천이 열리면 자리(지역·당)와 발표일(at)만 정하고, 사람은 발표일에 정함 ----------
// c.slates: { 자리: { 당: { at, person } } } 자리 = 총선은 선거구 번호(District.id), 지방선거는 지역 키(지역마다 한 자리), 대선은 'pres'. 등록 마감까지 모두 발표
const raceReg = (c, key) => c.type === 'nat' ? DIST[key].k : key; // 자리 키 → 지역 키
function newCamp(e) {
  const c = { key: e.key, type: e.type, day: e.day, name: e.name, slates: {}, lists: {}, filings: {}, fx: { P: { nat: 0, region: {} } }, unified: false };
  if (e.type === 'nat') c.draft = { reg: Object.fromEntries(R.map(r => [r.k, { n: 0, slots: [], spend: 1 }])), prN: 0, pr: [] }; // 초안의 사람 칸(slots[].person·pr[]·cand)은 우리 인재풀 Person 참조, 빈 자리는 null
  if (e.type === 'gov') c.draft = { reg: Object.fromEntries(R.map(r => [r.k, { run: false, cand: null, spend: 1 }])) };
  if (e.type === 'pres') {
    c.draft = { cand: null, spend: 1 };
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
  for (const r of R) for (const x of nat ? r.districts : [r]) {
    const key = nat ? x.id : r.k, s = { A: { at: at() }, B: { at: at() } };
    for (const id of TR_IDS.slice(2)) if (runs[id] ? runs[id].has(key) : rnd() < q) s[id] = { at: at() };
    if (rnd() < (nat ? 0.5 : 0.3)) s.O = { at: at() };
    c.slates[key] = { ...s, ...c.slates[key] }; // 옛 저장: 공천 계획 전에 등록한 우리 후보는 남김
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
