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

// 후보로 낼 수 있는 인재 전원(수동 선택용) / 자동 배치·빈 자리 채움이 쓰는 인재(사직이 필요한 현직은 옵션을 켠 경우만)
const nomAll = c => { const kind = nomKind(c); return poolList().filter(p => eligible(p, kind) && (kind === 'pres' || !p.leader && !presLike(p)) && !Calendar.byes().some(b => b.mine?.person === p)); };
const nomPool = c => nomAll(c).filter(p => { const f = nomForced(p, c); return !(f === 'mp' && !nomPref.incMP) && !(f === 'gov' && !nomPref.incGov); });
// 후보 자리: [초안 후보 칸, 'person', 지역] (총선 지역구 각 자리 | 지선 출마 지역 | 대선 1자리)
const nomSlots = c => c.type === 'nat' ? R.flatMap(r => PlayerNominator.regional(c, r.k).map(s => [s, 'person', r.k])) : c.type === 'gov' ? R.filter(r => PlayerNominator.run(c, r.k)).map(r => [PlayerNominator.entry(c, r.k), 'person', r.k]) : [[PlayerNominator.entry(c, 'pres'), 'person', '']];
// 빈 자리는 남는 인재로 무작위로 채움(인재가 모자랄 때만 빈 자리). 지역구로 정한 사람은 비례 명부에서 빠짐. 등록한 뒤에는 바꾸지 않음
function nomFill(c) {
  if (Election.filing(c)) return;
  if (c.type === 'nat') for (const r of R) {
    // 자리는 선거구(District)에 묶여 보존됨: 후보가 있는 자리는 우리 당 성향 순서(distOrder, 이념이 바뀌면 달라짐)가 바뀌어 n곳 밖으로 밀려도 그대로 두고,
    // 후보 없는 자리는 앞 n곳만 둠. n보다 많으면 빈 자리 → 성향 맞는 순서가 낮은 자리부터 줄이고, 모자라면 앞에서부터 빈 자리를 더함. 자리는 늘 distOrder 순으로 나열
    const n = clamp(PlayerNominator.n(c, r.k), 0, r.seats), ord = r.distOrder, rank = dt => ord.indexOf(dt);
    const ss = PlayerNominator.regional(c, r.k).filter(s => alive(s.person) || rank(s.district) < n);
    while (ss.length > n) { const e = ss.filter(s => !alive(s.person)), from = e.length ? e : ss; ss.splice(ss.indexOf(from.reduce((a, b) => rank(b.district) > rank(a.district) ? b : a)), 1); }
    for (const dt of ord) if (ss.length < n && !ss.some(s => s.district === dt)) ss.push(PlayerNominator.entry(c, dt.id, dt));
    for (const dt of ord) if (PlayerNominator.at(c, dt.id) && !ss.includes(PlayerNominator.at(c, dt.id))) PlayerNominator.drop(c, dt.id);
  }
  if (c.type === 'gov') for (const r of R) if (!PlayerNominator.run(c, r.k)) PlayerNominator.drop(c, r.k);
  const ss = nomSlots(c);
  for (const [o, f] of ss) if (!alive(o[f])) o[f] = null; // 인재풀을 떠난 낡은 참조는 빈 자리
  const used = new Set(ss.map(([o, f]) => o[f]).filter(Boolean));
  if (c.type === 'nat') PlayerNominator.setPicks(c, PlayerNominator.picks(c).filter(p => !used.has(p) && alive(p)));
  const pr = new Set(c.type === 'nat' ? PlayerNominator.picks(c).slice(0, PlayerNominator.prN(c)) : []);
  const free = shuffle(nomPool(c).filter(p => !used.has(p) && !pr.has(p)));
  for (const [o, f] of ss) if (!o[f]) o[f] = free.pop() ?? null;
}
// 자동 배치: 후보 점수(L.candScore: 득표 배율의 지수) 높은 인재부터 우리 지지가 높은 자리에. 총선은 비례 몫(홀수 순번 여성)을 점수 낮은 쪽에서 먼저 떼어 두고,
// 출마 선거구는 선거구 성향까지 넣은 판세(distOdds)로 고른 뒤 기대 당선 수가 가장 많아지게 후보끼리 자리를 맞바꿈(센 후보는 접전 선거구로)
// 비례 후보 수 추천: 지금 여론대로면 받을 비례 의석(우리 지역구 당선은 0으로 쳐 넉넉히) × 1.3 + 1로 여론 변동 대비.
// 비례 득표율이 국고보조금 배분 기준이라 최소 2명. 홀수 순번 여성·인재 수 안에서
function prRec(c) {
  // 비례 예상 의석도 발표된 여론조사로
  const ns = pubShares(), ids = ['P', ...TR_IDS, 'O'];
  const exp = L.allocatePR(ids.map(id => ({ id, votes: prWeight(c, id, ns), district: id === 'P' || id === 'O' ? 0 : sum(Object.values(party(id).seatRec.d)) }))).P;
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
function nomPlace(c) {
  nomFill(c);
  const abil = nomPref.mode === 'abil', ss = nomSlots(c), sc = p => abil ? L.abilScore(p) : L.candScore(p); // 누구를 낼지 고르는 점수
  const fb = c.type === 'nat' && unityOn() ? 0.05 : 0; // 계파가 있으면 비슷한 점수끼리는 비주류·소장파를 조금 앞세워 계파를 섞음
  const scAt = p => sc(p) + (p.fac ? fb : 0), vote = p => L.candScore(p) + (p.fac ? fb : 0); // vote: 지역구·비례 맞바꿈은 득표력으로
  const bestAt = (xs, k) => xs.reduce((a, b) => scAt(b, k) > scAt(a, k) ? b : a);
  let ps = nomPool(c).sort((a, b) => sc(b) - sc(a));
  if (c.type === 'nat') {
    // 총선은 비례 후보 수와 출마 지역구 수도 정함(nomPref: 지역구 몰기·몰고 남으면 전부·고르게 / 비례·지역구 우선)
    const rec = prRec(c).n, isF = p => p.gender === 'F', focus = nomPref.spread !== 'even', cut = nomPref.spread === 'focus';
    // 비례 몫: 후보 점수 낮은 쪽부터(비례 득표는 후보 점수와 무관), 홀수 순번 여성을 먼저 확보
    const prPick = (xs, n) => { const F = xs.filter(isF); n = Math.min(n, 2 * F.length, xs.length); const f = F.slice(F.length - Math.ceil(n / 2)), o = xs.filter(p => !f.includes(p)); return [...f, ...o.slice(o.length - (n - f.length))]; };
    // 자리 순서: 승산 높은 선거구부터(몰기) 또는 지역마다 한 자리씩 돌아가며(고르게). 지역 안에선 늘 우리 당 성향이 맞는 선거구부터 채움(distOrder)
    const rs = [...R].sort((a, b) => distOdds(c, b.k) - distOdds(c, a.k));
    const seats = focus ? R.flatMap(r => r.districts.map((_, j) => [r, distOdds(c, r.k, null, r.distOrder[j])])).sort((a, b) => b[1] - a[1]).map(x => x[0]) : Array.from({ length: Math.max(...R.map(r => r.seats)) }, (_, j) => rs.filter(r => r.seats > j)).flat();
    // 능력 우선이면 비례도 당선 뒤 일할 사람이라 능력 높은 쪽에서 뗌(prPick은 목록 끝에서 뗌)
    const prFrom = xs => abil ? [...xs].reverse() : xs;
    let pr = nomPref.first === 'pr' ? prPick(prFrom(ps), rec) : [];
    // 자리마다 남은 인재 중 점수가 가장 높은 사람
    const dist = [], left = ps.filter(p => !pr.includes(p));
    const nk = {}; // 지역마다 이미 채운 자리 수(다음 자리 = 그만큼 덜 유리한 선거구)
    for (const r of seats) { if (!left.length) break; const p = bestAt(left, r.k); if (cut && distOdds(c, r.k, p, r.distOrder[nk[r.k] || 0]) < NOM_HOPE) continue; nk[r.k] = (nk[r.k] || 0) + 1; dist.push([r, p]); left.splice(left.indexOf(p), 1); }
    if (nomPref.first === 'dist') pr = prPick(prFrom(ps.filter(p => !dist.some(x => x[1] === p))), rec);
    for (const r of R) for (const dt of r.districts) PlayerNominator.drop(c, dt.id);
    const nth = {}; for (const [r, p] of dist) { const dt = r.distOrder[nth[r.k] || 0]; nth[r.k] = (nth[r.k] || 0) + 1; PlayerNominator.entry(c, dt.id, dt).person = p; } // 지역 안에선 앞 선거구부터 채움
    for (const r of R) c.plan.n[r.k] = nth[r.k] || 0;
    c.plan.prN = pr.length;
    // 돈이 모자라면 나중에 배치한(승산 낮은) 지역구 후보부터 뺌
    PlayerNominator.setPicks(c, pr);
    for (let i = dist.length - 1; i >= 0 && buildReg(c).out.cost > S.money; i--) { const k = dist[i][0].k, s = PlayerNominator.regional(c, k).find(s => s.person === dist[i][1]); PlayerNominator.drop(c, s.district.id); c.plan.n[k]--; }
    pr = PlayerNominator.picks(c);
    // 비례 득표는 정당 지지율로만 정해지니, 비례에 그 지역구 후보보다 센 인재가 있으면 맞바꿈(비례 여성 수가 줄지 않을 때만). 바꿀 때마다 지역구 점수 합이 늘어 끝남
    for (let moved = true; moved;) {
      moved = false;
      for (const r of R) PlayerNominator.regional(c, r.k).forEach(s => {
        const q = s.person, j = pr.findIndex(p => (!isF(p) || isF(q)) && vote(p) > vote(q));
        if (j >= 0) { [s.person, pr[j]] = [pr[j], q]; PlayerNominator.setPicks(c, pr); moved = true; }
      });
    }
    // 지역구 후보끼리 자리 맞바꾸기: 기대 당선 수(선거구 판세 distOdds의 합)가 늘면 바꿈. 센 후보는 이미 이기는 곳보다 접전 선거구로 감. 바꿀 때마다 합이 늘어 끝남
    const at = R.flatMap(r => PlayerNominator.regional(c, r.k).map(s => [r.k, s])), od = new Map(), odds = (k, s, p) => { const key = `${s.district.id}:${p.id}`; if (!od.has(key)) od.set(key, distOdds(c, k, p, s.district)); return od.get(key); };
    for (let moved = true; moved;) {
      moved = false;
      for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) {
        const [ka, sa] = at[a], [kb, sb] = at[b], p = sa.person, q = sb.person;
        if (odds(ka, sa, q) + odds(kb, sb, p) > odds(ka, sa, p) + odds(kb, sb, q) + 1e-9) { sa.person = q; sb.person = p; moved = true; }
      }
    }
    return nomFill(c);
  }
  const order = c.type === 'pres' ? ss : [...ss].sort((a, b) => region(b[2]).pub() - region(a[2]).pub());
  order.forEach(([o, f, k]) => { const p = ps.length ? bestAt(ps, k) : null; o[f] = p ?? null; if (p) ps.splice(ps.indexOf(p), 1); });
  nomFill(c);
}
function buildReg(c) {
  nomFill(c);
  const err = [];
  if (S.phase !== 'reg') err.push('등록된 정당만 후보자를 추천할 수 있습니다.');
  const used = new Map();
  const use = (p, where) => { if (used.has(p.id)) err.push(`${p.name}: ${used.get(p.id)}와(과) ${where} 중복 입후보 불가`); used.set(p.id, where); };
  const out = { cost: 0, deposits: 0 };
  const recCount = { n: 0 };
  // 빈 자리(비례 명부 나머지 등)는 자리에 안 들어간 인재 중 후보 점수 높은 사람부터 채움. 후보는 인재풀에서만 나오고, 모자라면 등록 불가
  const picked = new Set(c.type === 'pres' ? [] : [...nomSlots(c).map(([o, f]) => o[f]), ...(c.type === 'nat' ? PlayerNominator.picks(c).slice(0, PlayerNominator.prN(c)) : [])]);
  const auto = c.type === 'pres' ? [] : nomPool(c).filter(p => !picked.has(p)).sort((a, b) => L.candScore(b) - L.candScore(a));
  out.auto = []; let short = 0;
  const take = (where, ok = () => true) => { const i = auto.findIndex(ok); if (i < 0) return null; const p = auto.splice(i, 1)[0]; use(p, where); out.auto.push(`${where} ${p.name}`); return p; };
  const mk = (p, kind, spendC, spendB) => {
    const dep = L.deposit(kind, p.age);
    out.cost += dep + spendC; out.deposits += dep; recCount.n += p.rec ? p.rec.length : 0;
    return { person: p, name: p.name, gender: p.gender, age: p.age, fame: p.fame, skill: p.skill, integ: p.integ, rec: p.rec || [], dep, spend: spendC, spendB };
  };
  if (c.type === 'nat') {
    out.dist = []; let women = 0, total = 0; // 지역구 후보: 후보 기록마다 district(선거구 객체). 후보는 초안 자리(slots)의 선거구에 묶여 나감
    for (const r of R) {
      const sp = NAT_SPEND[PlayerNominator.tier(c, r.k)], list = [];
      for (const s of PlayerNominator.regional(c, r.k)) { let p = alive(s.person) ? s.person : null; if (p && !eligible(p, 'nat')) { err.push(`${p.name}: 피선거권 요건 미충족`); p = null; } else if (p) use(p, `${r.n} 지역구`); list.push([s.district, p]); }
      for (const e of list) if (!e[1]) { const p = take(`${r.n} 지역구`); if (p) e[1] = p; else short++; } // 빈 자리는 남는 인재로(선거구는 그대로)
      list.forEach(([dt, p]) => p && out.dist.push({ district: dt, ...mk(p, 'nat', sp.c, sp.b) }));
      const ps = list.map(e => e[1]).filter(Boolean); women += ps.filter(p => p.gender === 'F').length; total += ps.length;
    }
    out.womenRatio = total ? women / total : 0;
    // 비례대표: 여성 50% 이상, 홀수 순번 여성 (공직선거법 제47조 제3항)
    const prN = clamp(PlayerNominator.prN(c), 0, LAW.prSeats);
    const picks = PlayerNominator.picks(c).filter(alive).slice(0, prN);
    picks.forEach(p => { if (!eligible(p, 'nat')) err.push(`${p.name}: 피선거권 요건 미충족`); else use(p, '비례대표'); });
    const F = picks.filter(p => p.gender === 'F'), M = picks.filter(p => p.gender === 'M'), list = [];
    const isF = p => p.gender === 'F';
    for (let i = 1; i <= prN; i++) {
      const p = i % 2 ? (F.shift() || take('비례대표', isF)) : (M.shift() || F.shift() || take('비례대표', p => !isF(p)) || take('비례대표'));
      if (!p) { short += prN - i + 1; break; } // 홀수 순번에 여성이 없으면 그 뒤 순번도 못 채움
      list.push(p);
    }
    if (M.length) err.push(`비례대표 명부에 남성 인재가 너무 많습니다 (짝수 순번에만 배치 가능)`);
    const before = out.cost;
    out.pr = list.map(p => mk(p, 'pr', 0, 0));
    out.prCost = out.cost - before;
    if (!total && !prN) err.push('지역구 또는 비례대표 후보를 1명 이상 추천하세요.');
    out.count = total + prN;
  } else if (c.type === 'gov') {
    out.gov = {}; let women = 0, total = 0;
    for (const r of R) {
      if (!PlayerNominator.run(c, r.k)) continue;
      const cand = PlayerNominator.at(c, r.k)?.person, p = alive(cand) ? cand : take(`${r.n} 시·도지사`);
      if (!p) { short++; continue; }
      if (alive(cand)) { if (!eligible(p, 'gov')) { err.push(`${p ? p.name : '?'}: 피선거권 요건 미충족`); continue; } use(p, `${r.n} 시·도지사`); }
      const sp = OFFICES.gov.spend(r.k)[PlayerNominator.tier(c, r.k)];
      out.gov[r.k] = mk(p, 'gov', sp.c, sp.b);
      total++; if (p.gender === 'F') women++;
    }
    out.womenRatio = total ? women / total : 0;
    if (!total) err.push('출마할 지역을 1곳 이상 고르세요.');
    out.count = total;
  } else {
    const cand = PlayerNominator.at(c, 'pres')?.person, p = alive(cand) ? cand : null;
    if (!p) err.push('대통령 후보를 고르세요 (당내 경선 결과).');
    else if (!eligible(p, 'pres')) err.push(`${p.name}: 대통령 피선거권은 만 40세 이상·5년 이상 국내 거주 (헌법 제67조·공직선거법 제16조)${p.wasPres || presLike(p) ? ', 대통령은 단임이라 현직·전직은 다시 출마할 수 없음' : ''}`);
    else { const sp = PRES_SPEND[PlayerNominator.tier(c)]; out.cand = mk(p, 'pres', sp.c, sp.b); out.cost += 5e7; } // 당내경선 관리비
    out.count = 1;
  }
  out.recs = recCount.n;
  const sd = 2 - postMul('sec', 400); // 사무총장 역량이 60보다 높으면 공천 비용을 아낌(반환·보전도 같은 배율)
  out.cost = Math.round(dCost(out.cost) * sd); out.deposits = Math.round(dCost(out.deposits) * sd); out.cm = DF().cost * sd; // 난이도 비용 배율(후보별 금액은 원래 값이라 반환·보전도 같은 배율로 줄임)
  if (short) err.push(`출마시킬 인재가 ${short}명 모자랍니다. 출마 수를 줄이거나 인재를 영입하세요.${c.type === 'nat' ? ' (비례 홀수 순번은 여성)' : ''}`);
  if (out.cost > S.money) err.push(`비용 ${won(out.cost)}이(가) 보유 자금 ${won(S.money)}보다 많습니다.`);
  if (S.day > c.day - LAW.regDeadline[c.type]) err.push('후보자 등록 기간이 지났습니다.');
  return { out, err };
}
// 등록한 후보 중 등록 즉시 직을 내려놓아야 하는 현직: [[인재, 'gov'|'mp']]
const regForced = (c, out) => (c.type === 'nat' ? [...(out.dist || []), ...(out.pr || [])] : c.type === 'gov' ? Object.values(out.gov || {}) : out.cand ? [out.cand] : []).map(regPerson).filter(Boolean).map(p => [p, nomImmediate(p, c)]).filter(x => x[1]);

// ---------- 다른 당(AI) 공천 ----------
// 다른 당 공천: 출마 희망자 RV_HOPE명(+그 자리 현역) 중 후보 점수(L.candScore)가 가장 높은 사람
const RV_HOPE = 3;
// 군소 정당 공천 전략(새 AI): 자리마다 점수 = 당선 확률 − 표 분산 피해 × 0.5(나오면 반대 진영 당선 확률이 오르는 만큼, L.absentShift. 자기 의석보다는 덜 따짐).
// 출마 수는 예전(자리의 q)과 비슷하게 두고 점수 높은 자리부터 채움. 점수가 음수(표만 가르는 자리)는 빼고, 당선 확률 10% 넘는 자리는 늘 나감. 총선은 선거구 성향(dFac)까지 따져 자리마다 매김
const entryScore = (k, id, ids, d) => {
  const io = ideoMap(), g = -Math.sign(io[id]), o1 = L.raceOdds(fcRace(k, ids, {}, d)), o0 = L.raceOdds(fcRace(k, ids.filter(x => x !== id), {}, d));
  return { p: o1[id].p, sc: o1[id].p - 0.5 * (L.campWin(o1, io, g) - L.campWin(o0, io, g)) };
};
function rvEntry(c, q) {
  const out = {}, nat = c.type === 'nat';
  for (const id of TR_IDS.slice(2)) {
    if (!smart(id)) continue;
    const xs = R.flatMap(r => (nat ? r.districts : [null]).map(d => { const e = entryScore(r.k, id, ['A', 'B', id, ...(S.phase === 'reg' ? ['P'] : [])], d); return { key: d ? d.id : r.k, p: e.p, sc: e.sc + rr(0, 0.02) }; }));
    const n = Math.round(xs.length * q);
    out[id] = new Set(xs.sort((a, b) => b.sc - a.sc).filter((x, i) => (i < n && x.sc > -0.02) || x.p > 0.1).map(x => x.key));
  }
  return out;
}
// 대선 출마(군소 정당): 예전엔 70% 무작위. 새 AI는 나와 봐야 같은 진영 표만 가르는 판(당선 5% 미만 & 반대 진영 당선 확률 +10%p 이상)이면 대개 접음
function presRun(id) {
  if (id === 'A' || id === 'B') return true;
  if (!smart(id)) return rnd() < 0.7;
  const io = ideoMap(), g = -Math.sign(io[id]), ids = ['A', 'B', id, ...(S.phase === 'reg' ? ['P'] : [])];
  const nat = xs => L.raceOdds(Object.fromEntries(xs.map(x => [x, sum(R.map(r => fcRace(r.k, xs, {})[x] * r.voters))])), L.PRES_SD);
  const o1 = nat(ids), spoil = L.campWin(o1, io, g) - L.campWin(nat(ids.filter(x => x !== id)), io, g);
  return rnd() < (o1[id].p < 0.05 && spoil > 0.1 ? 0.2 : 0.85);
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
  if (cur && c.type === 'nat' && cur.pledge) { if (b !== cur && rOn(id)) { party(id).unity = clamp(party(id).unity - 8, 0, 100); cur.loy = clamp((cur.loy ?? 50) - 20, 0, 100); rNews(id, `지도부, ${cur.name} 의원 공천 약속 파기`); } delete cur.pledge; } // 같은 지역 다음 선거구에서 다시 잡히지 않게
  // 다른 당 현직 의원·광역단체장은 서로의 자리에 사직하고 나오지 않음(보궐선거가 너무 잦지 않게). 대선만 예외(presMP)
  poolTake(id, b);
  const f = b === cur ? cur : genFig(S, id, pr ? b.home || figHome(id) : k, 'cand', b); used.add(f.id); return f;
}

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
