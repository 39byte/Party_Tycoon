'use strict';
// 선거 모델: 선거를 담는 모양(S.camps·S.byes, 선거 안의 우리 당 등록·상대 자리·선거운동 효과)은 여기만 앎.
// 이 파일이 쓰는 S·R·L 같은 게임 값은 index.html 것(부를 때 있으면 됨)
const Calendar = {
  camps: () => Object.values(S.camps), // 공천이 열린 본선거
  camp: key => S.camps[key],
  open: e => S.camps[e.key] = newCamp(e),
  close: key => { delete S.camps[key]; },
  campaigning: () => Calendar.camps().filter(inCampaign),
  byes: () => S.byes,
  bye: id => S.byes.find(b => b.id === id),
  addBye: b => { S.byes.push(b); },
  dropByes: test => { S.byes = S.byes.filter(b => !test(b)); },
};

// 선거 하나(c)의 속을 읽고 쓰는 창구. c가 없어도 됨(게임 전 선거·공천 전 예측)
const Election = {
  // 우리 당 등록: 정산 값(cost·deposits·cm·womenRatio·count·recs·prCost·auto). 있으면 등록한 것
  filing: c => c?.reg,
  file: (c, out) => { c.reg = out; },
  // 우리 당 등록 후보
  dists: c => c?.reg?.dist || [],
  gov: (c, k) => c?.reg?.gov?.[k],
  govs: c => c?.reg?.gov || {},
  prs: c => c?.reg?.pr || [],
  presCand: c => c?.reg?.cand,
  mine: c => [...Election.dists(c), ...Object.values(Election.govs(c)), ...Election.prs(c), Election.presCand(c)].filter(Boolean),
  // 다른 당: 자리(slot) { 당: { at, person } } | 비례 명부 { 당: [자리] } | 대선 { 당: 자리 }
  planned: c => !!c?.rv,
  slot: (c, key) => c?.rv?.[key],
  slots: c => Object.entries(c?.rv || {}),
  lists: c => c?.rvp || {},
  rivals: c => c?.rivals,
  // 선거운동 효과: 전국(방송 광고) | 지역(거리 유세·네거티브) | 선거구(TV 토론)
  natFx: (c, id) => (id === 'P' ? c?.boost?.nat : c?.rn?.[id]) || 0,
  regFx: (c, id, k) => (id === 'P' ? c?.boost?.reg?.[k] : c?.rb?.[id]?.[k]) || 0,
  raceFx: (c, id, race) => c?.db?.[race]?.[id] || 0,
  setNatFx: (c, id, v) => { if (id === 'P') c.boost.nat = v; else (c.rn ??= {})[id] = v; },
  setRegFx: (c, id, k, v) => { if (id === 'P') c.boost.reg[k] = v; else ((c.rb ??= {})[id] ??= {})[k] = v; },
  addRaceFx: (c, id, race, v) => { const d = ((c.db ??= {})[race] ??= {}); d[id] = (d[id] || 0) + v; },
};

// ---------- 공천이 열릴 때·게임 전 대선 ----------
// ---------- 다른 당 공천: 공천이 열리면 자리(지역·당)와 발표일(at)만 정하고, 사람은 발표일에 정함 ----------
// c.rv: { 자리: { 당: { at, person } } } 자리 = 총선은 선거구 번호(District.id), 지방선거는 지역 키(지역마다 한 자리). 등록 마감까지 모두 발표. 대선은 c.rivals[당].person(명부 Person 참조, 저장 uid)
const raceReg = (c, key) => c.type === 'nat' ? DIST[key].k : key; // rv·db 자리 키 → 지역 키
function newCamp(e) {
  const c = { key: e.key, type: e.type, day: e.day, name: e.name, reg: null, boost: { nat: 0, reg: {} }, unified: false };
  if (e.type === 'nat') c.draft = { reg: Object.fromEntries(R.map(r => [r.k, { n: 0, slots: [], spend: 1 }])), prN: 0, pr: [] }; // 초안의 사람 칸(slots[].person·pr[]·cand)은 우리 인재풀 Person 참조, 빈 자리는 null
  if (e.type === 'gov') c.draft = { reg: Object.fromEntries(R.map(r => [r.k, { run: false, cand: null, spend: 1 }])) };
  if (e.type === 'pres') {
    c.draft = { cand: null, spend: 1 };
    c.rivals = {};
    for (const id of [...TR_IDS]) if (presRun(id)) {
      const b = presBest(id); // 대선 후보도 그 당 인재풀·현직 의원에서(경선을 거치며 알려져 인지도는 오름)
      c.rivals[id] = b && b.pos !== 'fpool' ? presMP(b, presFame(id)) : b ? rowCopy(poolTake(id, b), Math.max(b.fame, presFame(id))) : bestCand(Array.from({ length: RV_HOPE }, () => figSpec('cand', { fame: presFame(id), skill: Math.round(rr(50, 85)), age: Math.round(rr(52, 70)) })));
    }
  }
  return c;
}
// 게임 전 대선(기록 안 함): 지금 지지율로 각 당 인재풀 1순위끼리 겨룸. 현직은 내보내지 않아 사직·보궐 같은 뒤탈이 없음. { win, src: 당별 인재풀 원본 }
function prePres() {
  const c = { rivals: {}, boost: { nat: 0, reg: {} } }, src = {};
  for (const id of [...TR_IDS]) if (id === 'A' || id === 'B' || rnd() < 0.7) {
    const b = poolBest(id, 'pres', null); if (!b) continue;
    src[id] = b; c.rivals[id] = rowCopy(b, Math.max(b.fame, presFame(id)));
  }
  return { win: simPres(c).win, src };
}
// 대선 후보 인지도: 경선을 거치며 알려짐(작은 당은 덜)
const presFame = id => { const lo = party(id).base < 10 ? 35 : 55; return Math.round(rr(lo, lo + (lo < 40 ? 25 : 30))); };
function rvPlan(c) {
  if (c.rv) return;
  if (c.type === 'pres') { for (const id in c.rivals) { const x = c.rivals[id]; x.at ??= Math.round(rr(S.day, c.day - LAW.regDeadline.pres)); x.person ??= genFig(S, id, figHome(id), 'cand', x.src ? Object.assign(x.src, { fame: x.fame }) : { age: Math.round(rr(52, 70)), ...x }); delete x.uid; /* 인재풀 번호는 genFig가 받아 인물에 넘김 */ } c.rv = {}; return; }
  const end = c.day - LAW.regDeadline[c.type], at = () => Math.round(rr(S.day, end)), nat = c.type === 'nat', q = nat ? 0.35 : 0.3, runs = rvEntry(c, q);
  c.rv = Object.fromEntries(R.flatMap(r => (nat ? r.districts : [r]).map(x => {
    const key = nat ? x.id : r.k, s = { A: { at: at() }, B: { at: at() } };
    for (const id of TR_IDS.slice(2)) if (runs[id] ? runs[id].has(key) : rnd() < q) s[id] = { at: at() };
    if (rnd() < (nat ? 0.5 : 0.3)) s.O = { at: at() };
    return [key, s];
  })));
  rvPr(c);
}
// 총선 비례대표 명부(c.rvp: { 당: [{ at, person }] }): 지역구에 후보를 낸 당만. 지역구 공천과 같이 발표일에 사람을 정함
function rvPr(c) {
  if (c.type !== 'nat' || c.rvp || !c.rv) return;
  const end = c.day - LAW.regDeadline.nat;
  c.rvp = {};
  for (const id of [...TR_IDS]) if (Object.values(c.rv).some(s => s[id])) c.rvp[id] = Array.from({ length: Math.round(id < 'C' ? rr(16, 24) : rr(6, 10)) }, () => ({ at: Math.round(rr(S.day, end)) }));
}
const rvFids = c => [...Object.values(c.rv || {}).flatMap(s => Object.values(s).map(x => x.person?.id)), ...Object.values(c.rvp || {}).flat().map(x => x.person?.id), ...Object.values(c.rivals || {}).map(x => x.person?.id)].filter(Boolean); // 자리에 앉은 인물 번호들(이미 쓴 사람 거르기용)
function rvFill(c) {
  if (!c.rv) return;
  const used = new Set(rvFids(c));
  for (const [key, s] of Object.entries(c.rv)) for (const id in s) if (!s[id].person && S.day >= s[id].at) s[id].person = rvPick(c, raceReg(c, key), id, used);
  for (const id in c.rvp || {}) c.rvp[id].forEach((s, i) => { if (!s.person && S.day >= s.at) s.person = rvPick(c, '', id, used, 1, i % 2 ? null : 'F'); });
}
const rvOut = x => x.person && S.day >= (x.at ?? 0); // 발표된 자리(교섭 자리에서 미리 정해진 사람도 발표일 전엔 안 보임)
