// node test.js — 핵심 규칙 자체 점검
const assert = require('assert');
const L = require('./logic.js');

const iso = d => L.dayToDate(d).toISOString().slice(0, 10);
const sch = L.schedule(10);
assert.strictEqual(iso(sch.find(e => e.type === 'nat').day), '2028-04-12');
assert.strictEqual(iso(sch.find(e => e.type === 'pres').day), '2030-03-27');
assert.strictEqual(iso(sch.find(e => e.type === 'gov').day), '2030-06-12'); // 6/5 다음날 현충일 → 다음 주
// 공휴일 규칙 역산: 2022 대선 3/9(3/2 전날 삼일절), 2018 지방선거 6/13(6/6 현충일)
assert.strictEqual(iso(L.electionDay(new Date(Date.UTC(2022, 4, 9)), 70)), '2022-03-09');
assert.strictEqual(iso(L.electionDay(new Date(Date.UTC(2018, 5, 30)), 30)), '2018-06-13');
// 2026 지방선거(6/3)·2024 총선(4/10) 역산 검증
assert.strictEqual(iso(L.electionDay(new Date(Date.UTC(2026, 5, 30)), 30)), '2026-06-03');
assert.strictEqual(iso(L.electionDay(new Date(Date.UTC(2024, 4, 29)), 50)), '2024-04-10');

// 재·보궐선거: 4월 첫 수요일 1회. 준비 기간(50일)이 모자라면 다음 해 4월, 지선·대선 후보 등록 전(34일 전까지)에 사유가 확정되면 그 선거와 같은 날
const dd = (y, m, d) => L.dateToDay(new Date(Date.UTC(y, m - 1, d)));
assert.strictEqual(iso(L.byeDay(dd(2027, 1, 10)).day), '2027-04-07');
assert.strictEqual(iso(L.byeDay(dd(2027, 6, 1)).day), '2028-04-05'); // 10월 보궐은 없음
assert.strictEqual(iso(L.byeDay(dd(2027, 3, 31)).day), '2028-04-05'); // 4/7까지 7일뿐
const gov = sch.find(e => e.type === 'gov'), pres = sch.find(e => e.type === 'pres');
assert.strictEqual(L.byeDay(gov.day - L.JOINT_CUTOFF, sch).with, gov.key);
assert.strictEqual(L.byeDay(gov.day - L.JOINT_CUTOFF, sch).day, gov.day);
assert.strictEqual(L.byeDay(gov.day - L.JOINT_CUTOFF + 1, sch).with, null);
assert.strictEqual(L.byeDay(pres.day - 40, sch).with, pres.key);
assert.strictEqual(L.byeDay(dd(2027, 1, 10), sch).with, null); // 총선·먼 선거와는 동시 아님
// 단체장 보궐선거는 총선·대선과 동시 실시(지선은 임기 만료 선거라 대상 아님)
const nat0 = sch.find(e => e.type === 'nat'), H = ['nat', 'pres'];
assert.strictEqual(L.byeDay(nat0.day - 40, sch, 50, H).with, nat0.key);
assert.strictEqual(L.byeDay(nat0.day - 40, sch).with, null);
assert.strictEqual(L.byeDay(nat0.day - 20, sch, 50, H).with, null);
// 선거 주기: 총선·지선·대선 순환, 인접 간격 약 243일(수요일·공휴일 규칙으로 ±7일), 같은 유형은 약 730일 주기, 모두 수요일
const cad = L.cadence(122, 'pres', 24);
assert.deepStrictEqual(cad.slice(0, 6).map(e => e.type), ['nat', 'gov', 'pres', 'nat', 'gov', 'pres']);
const cd = [{ day: 122 }, ...cad].map(e => e.day);
for (let i = 1; i < cd.length; i++) assert(cd[i] - cd[i - 1] >= 236 && cd[i] - cd[i - 1] <= 257, `간격 ${cd[i] - cd[i - 1]}`);
for (const t0 of ['nat', 'pres', 'gov']) { const ds = cad.filter(e => e.type === t0).map(e => e.day); for (let i = 1; i < ds.length; i++) assert(Math.abs(ds[i] - ds[i - 1] - L.CYCLE) <= 14, t0); }
assert(cad.every(e => L.dayToDate(e.day).getUTCDay() === 3));
assert.strictEqual(cad[0].day, 367); // 새 게임 첫 총선(시작 365일째 이후 첫 수요일)
assert.strictEqual(L.REGIONS.reduce((a, r) => a + r.seats, 0), 254);
assert.strictEqual(Math.round(L.REGIONS.reduce((a, r) => a + r.voters * 1e6, 0)), L.LAW.voters);
for (const r of L.REGIONS) assert.strictEqual(r.dists.length, r.seats, `${r.n} 선거구 수`); // 22대 국회 선거구: 지역마다 의석수만큼
for (const r of L.REGIONS) { // 선거구 성향 편차: ±0.5 안, 선거인 가중 평균 ≈ 0(지역 성향은 그대로)
  assert(r.dists.every(d => Math.abs(d[2]) <= 0.5), `${r.n} 성향 편차 범위`);
  const w = r.dists.reduce((a, d) => a + d[1], 0), m = r.dists.reduce((a, d) => a + d[1] * d[2], 0) / w;
  assert(Math.abs(m) < 0.01, `${r.n} 성향 편차 평균 ${m}`);
}

{ const rk = Object.fromEntries(L.REGIONS.map(r => [r.k, r])); // 지역 객체
  assert(L.REGIONS.every(r => r instanceof L.Region && r.title && r.towns.length));
  assert.strictEqual(rk.seoul.area, '서울특별시');
  assert.strictEqual(rk.gyeonggi.area, '경기도');
  assert.strictEqual(rk.jeonnam.area, '전남광주통합특별시');
  assert.strictEqual(rk.seoul.districts[0].full, '서울 종로구');
  assert.strictEqual(rk.jeonnam.districts[0].full, '광주 동구·남구 갑'); // 광주 선거구엔 지역 이름을 덧붙이지 않음
  for (const r of L.REGIONS) assert(Math.abs(r.districts.reduce((a, d) => a + d.electors, 0) - r.electors) <= r.seats, `${r.n} 선거구 선거인 합`);
  assert(L.REGIONS.every(r => r.districts.length === r.seats && r.districts.every((d, i) => d instanceof L.District && d.name === r.dists[i][0])));
  assert(!rk.seoul.allows('응급실 야간 진료 중단') && rk.busan.allows('응급실 야간 진료 중단'));
  assert(!rk.busan.allows('접경지역 주민 불안') && rk.gangwon.allows('접경지역 주민 불안')); }

assert.deepStrictEqual(L.hare(5, [1, 1, 1]), [2, 2, 1]);

// 준연동형: 지역구 없는 소수정당이 비례로 보정받는지
const pr = L.allocatePR([
  { id: 'A', votes: 36, district: 140 },
  { id: 'B', votes: 37, district: 110 },
  { id: 'C', votes: 15, district: 0 },
  { id: 'D', votes: 2, district: 1 },   // 봉쇄조항 미달
  { id: 'E', votes: 10, district: 0 },
]);
assert.strictEqual(Object.values(pr).reduce((a, b) => a + b, 0), 46);
assert.strictEqual(pr.D, 0);
assert(pr.C > pr.A, '연동 효과: 지역구 없는 C가 A보다 비례 의석이 많아야 함');

// 보조금: 합계 1, 교섭단체가 큰 몫
const sub = L.subsidyShares([
  { id: 'A', seats: 170, voteShare: 0.37, participated: true },
  { id: 'B', seats: 110, voteShare: 0.36, participated: true },
  { id: 'C', seats: 12, voteShare: 0.15, participated: true },
  { id: 'P', seats: 0, voteShare: 0.025, participated: true },
  { id: 'N', seats: 0, voteShare: 0, participated: false },
]);
assert(Math.abs(Object.values(sub).reduce((a, b) => a + b, 0) - 1) < 1e-9);
assert.strictEqual(sub.N, 0);
assert(sub.P > 0.02 && sub.C > sub.P);

assert.strictEqual(L.refundRate(0.15), 1);
assert.strictEqual(L.refundRate(0.12), 0.5);
assert.strictEqual(L.refundRate(0.09), 0);
assert.strictEqual(L.deposit('nat', 28), 7_500_000);
assert.strictEqual(L.deposit('pres', 28), 300_000_000);

// 후보 점수(doc/candidate_facts.md): 당락 비중 인지도 40 > 청렴(전과 포함) 25 > 역량 20 > 승리 횟수 15. 정당 지지율이 인지도보다 조금 큼
const B0 = { skill: 60, integ: 60, fame: 30, rec: [] }, swing = (k, lo, hi) => L.candScore({ ...B0, [k]: hi }) - L.candScore({ ...B0, [k]: lo });
const sw = { party: Math.log(0.4 / 0.05), fame: swing('fame', 0, 100), integ: swing('integ', 0, 100) + L.candScore(B0) - L.candScore({ ...B0, rec: [1, 2, 3, 4] }), skill: swing('skill', 0, 100), wins: swing('wins', 0, 9) };
const tot = sw.fame + sw.integ + sw.skill + sw.wins, near = (x, y) => Math.abs(x - y) < 1e-9;
assert(near(sw.fame / tot, 0.40) && near(sw.integ / tot, 0.25) && near(sw.skill / tot, 0.20) && near(sw.wins / tot, 0.15), JSON.stringify(sw));
assert(sw.party > sw.fame, JSON.stringify(sw));
assert.strictEqual(L.candScore(B0), 0);
// 능력 우선 점수: 역량·청렴 높은 무명 인사가 유명하지만 역량·청렴 낮은 인사보다 앞서고, 후보 점수로는 반대
const able = { skill: 90, integ: 90, fame: 20, rec: [] }, star = { skill: 45, integ: 45, fame: 80, rec: [], wins: 3 };
assert(L.abilScore(able) > L.abilScore(star) && L.candScore(star) > L.candScore(able));
assert.strictEqual(L.abilScore(B0), 0);
// 영향력 목표치: 선거 직전은 후보 점수 80% + 당직 20%(후보 점수 0~100), 그 밖 국면은 비중표대로
const top = { fame: 100, integ: 100, skill: 100, rec: [], wins: 5 }, low = { fame: 0, integ: 0, skill: 0, rec: [1, 2, 3], wins: 0 };
assert(near(L.candPct(top), 100) && near(L.candPct(low), 0));
assert(near(L.swayAim(top, 0, 'elec'), 80) && near(L.swayAim(low, 100, 'elec'), 20));
assert(near(L.swayAim({ fame: 0, integ: 0, skill: 0, wins: 0 }, 100, 'calm'), 45) && near(L.swayAim({ fame: 0, integ: 100, skill: 0, wins: 0 }, 0, 'crisis'), 35));
for (const k in L.SW_W) assert.strictEqual(L.SW_W[k].reduce((a, b) => a + b), 100, k);
const bad = Math.log(0.6) + L.candScore({ skill: 25, integ: 20, fame: 5, rec: ['a', 'b'] }), avg = Math.log(0.25);
assert(bad < avg, '지지율 60% 당의 형편없는 후보가 25% 당의 평범한 후보에게 져야 함');
// 인재 영입 조건: 약한 당은 역량 상한 70·고능력자 0명, 최강 당은 99·0.62명(예전 평균 0.31의 2배). 영입비는 점수 1.5에 약 100억
const tw = L.talentCap(0, 0, 40), ts = L.talentCap(100, 100, 100);
assert(tw.skill === 70 && tw.hi === 0 && ts.skill === 99 && Math.abs(ts.hi - 0.62) < 1e-9, JSON.stringify({ tw, ts }));
assert(Math.abs(L.talentFee(1.5) / 1e10 - 1) < 0.05 && Math.abs(L.talentFee(0.3) - 3e7 * Math.exp(0.3)) < 1, '영입비 곡선');

// 지지층 계층: 비중 합 유지, 악재는 혐오층을, 호재는 충성층을 두껍게. 충성층 두꺼우면 악재 배율↓, 혐오층 두꺼우면 호재 배율↓
const T0 = [0.05, 0.15, 0.6, 0.15, 0.05], tsum = t => t.reduce((a, b) => a + b, 0);
const tb = L.tierShift(T0, -5), tg = L.tierShift(T0, 5);
assert(Math.abs(tsum(tb) - 1) < 1e-9 && Math.abs(tsum(tg) - 1) < 1e-9 && Math.abs(tsum(L.tierRelax(tb)) - 1) < 1e-9);
assert(tb[4] > T0[4] && tb[0] < T0[0] && tg[0] > T0[0] && tg[4] < T0[4]);
assert(Math.abs(L.tierMul(T0, -1) - 1) < 1e-9 && Math.abs(L.tierMul(T0, 1) - 1) < 1e-9);
assert(L.tierMul([0.4, 0.2, 0.3, 0.05, 0.05], -1) < 1 && L.tierMul([0.05, 0.05, 0.3, 0.2, 0.4], 1) < 1);
assert(L.tierSup([0.3, 0.2, 0.4, 0.05, 0.05], false) < L.tierSup(T0, false));
// 지지율에 맞춤: 지지율 3%인데 충성 15%·혐오 1%면 오래 지나 충성은 지지율 안으로, 혐오는 충성보다 두껍게
let ta = [0.15, 0.2, 0.5, 0.14, 0.01]; for (let i = 0; i < 365; i++) ta = L.tierAnchor(ta, 3);
assert(Math.abs(tsum(ta) - 1) < 1e-9 && ta[0] < 0.03 && ta[4] > ta[0]);
assert.deepStrictEqual(L.tierAnchor(T0, 40), T0); // 지지율 높으면 그대로
// 당끼리: 반대 진영 호감층 합 ≤ 1, 충성층 합 ≤ 1, 반대 진영 충성층은 상대 당을 싫어하게. 같은 진영은 함께 좋아해도 됨
let tc = { A: [0.5, 0.2, 0.2, 0.05, 0.05], B: [0.3, 0.2, 0.4, 0.05, 0.05], C: [0.3, 0.3, 0.3, 0.05, 0.05] };
const IDEO = { A: -1, B: 1, C: 0.5 }, like = t => t[0] + t[1];
for (let i = 0; i < 365; i++) tc = L.tierCross(tc, IDEO);
for (const id in tc) assert(Math.abs(tsum(tc[id]) - 1) < 1e-9 && Math.min(...tc[id]) >= 0);
assert(like(tc.A) + like(tc.B) <= 1 + 1e-9 && like(tc.A) + like(tc.C) <= 1 + 1e-9 && tc.A[0] + tc.B[0] + tc.C[0] <= 1 + 1e-9);
assert(tc.A[3] + tc.A[4] >= tc.B[0] + tc.C[0] - 0.01 && tc.B[3] + tc.B[4] >= tc.A[0] - 0.01);
const same = { B: [0.3, 0.3, 0.3, 0.05, 0.05], C: [0.3, 0.3, 0.3, 0.05, 0.05] };
assert.deepStrictEqual(L.tierCross(same, IDEO), same); // 같은 진영끼리는 그대로

// 공세 기억: 기록이 없으면 사전값, 되받아친 기록이 쌓일수록 역풍 확률↑
assert.strictEqual(L.bfRate(undefined, 0.3), 0.3);
assert(L.bfRate([3, 3], 0.3) > 0.7 && L.bfRate([3, 0], 0.3) < 0.15);
// 사건 공세 효용 [침묵, 논평, 맹공]: 침묵은 0, 역풍 확률이 낮으면 맹공, 애매하면 논평, 높으면 침묵이 최선. 충성층이 두꺼우면 공세 효용↑
const TA = [0.15, 0.2, 0.3, 0.15, 0.2], TC = [0.04, 0.12, 0.6, 0.16, 0.08], best = u => u.indexOf(Math.max(...u));
assert.strictEqual(L.atkU(1.2, 1.5, 0.2, TA)[0], 0);
assert.strictEqual(best(L.atkU(1.2, 1.5, 0.2, TA)), 2);
assert.strictEqual(best(L.atkU(1.2, 1.5, 0.45, TA)), 1);
assert.strictEqual(best(L.atkU(1.2, 1.5, 0.75, TA)), 0);
assert(L.atkU(1.2, 1.5, 0.3, TA)[2] > L.atkU(1.2, 1.5, 0.3, TC)[2]);
// 다른 당 주간 방침: 확률 합 1 | 선거 2주 전이면 먼 때보다 유세↑ 정책↓ | 공세가 역풍을 맞아 왔으면 공세↓ 몸 낮추기↑ | 뒤질수록 공세↑
const rc = o => ({ wk: 40, camp: 0, seats: 120, gap: -3, pres: 0, appr: 40, hit: 99, bf: 0.3, tg: 0, t: TA, ...o });
const pi = k => L.POSTURES.indexOf(k), pol = o => L.rivalPolicy(rc(o));
const pNear = pol({ wk: 2, camp: 1 }), pFar = pol({}), pBf = pol({ bf: 0.8 }), pBehind = pol({ gap: -10 });
assert(Math.abs(pNear.reduce((a, b) => a + b) - 1) < 1e-9);
assert(pNear[pi('campaign')] > pFar[pi('campaign')] && pFar[pi('policy')] > pNear[pi('policy')]);
assert(pBf[pi('attack')] < pFar[pi('attack')] / 2 && pBf[pi('lowkey')] > pFar[pi('lowkey')]);
assert(pBehind[pi('attack')] > pFar[pi('attack')]);
// 선거 예측이 있으면: 걸린 경기가 많을수록 선거 직전 총력·공세↑ | 우리 당이 위협이 아니면 우리를 친 역풍 기억은 덜 걸림
const pPlay = pol({ wk: 3, camp: 1, play: 1, thrP: 0.5 }), pQuiet = pol({ wk: 3, camp: 1, play: 0.1, thrP: 0.5 });
assert(pPlay[pi('campaign')] + pPlay[pi('attack')] > pQuiet[pi('campaign')] + pQuiet[pi('attack')]);
assert(pol({ play: 0.5, thrP: 0, bf: 0.8 })[pi('attack')] > pol({ play: 0.5, thrP: 1, bf: 0.8 })[pi('attack')]);

// 한 경기 예측: 비기면 반반, 앞서면 당선 확률↑·승패 직전 정도(piv)↓, 가장 센 상대 표시, 확률 합 1
const ro = L.raceOdds({ A: 30, B: 30 }), ro2 = L.raceOdds({ A: 40, B: 30, C: 10 });
assert(Math.abs(ro.A.p - 0.5) < 1e-6 && ro.A.opp === 'B');
assert(ro2.A.p > 0.75 && ro2.A.piv < ro.A.piv && ro2.C.opp === 'A');
assert(Math.abs(ro2.A.p + ro2.B.p + ro2.C.p - 1) < 1e-9);
assert(Math.abs(L.ncdf(1.96) - 0.975) < 1e-4);
// 불출마 당 지지층: 같은 진영 출마 당에 몫 비례로 TRANSFER만큼(D 보수 → A), 같은 진영 후보가 없거나 중도면 안 감
const IDM = { P: 0, A: -1, B: 1, C: 0.5, D: -0.6 };
assert.deepStrictEqual(L.absentShift({ A: 30, B: 30, C: 10, D: 10, P: 2 }, IDM, ['A', 'B', 'C']), { A: 5, B: 0, C: 0 });
const sh = L.absentShift({ A: 30, B: 30, C: 10, D: 10 }, IDM, ['A', 'D']);
assert(sh.B === undefined && Math.abs(sh.A - 0) < 1e-9 && sh.D === 0); // 진보 당은 같은 진영 후보가 없어 흩어짐
const sh2 = L.absentShift({ A: 30, B: 20, C: 10 }, { A: -1, B: 1, C: 0.5, P: 0.5 }, ['A', 'B', 'P']);
assert(Math.abs(sh2.B + sh2.P - 5) < 1e-9 && sh2.B > sh2.P); // 같은 진영 여럿이면 큰 당이 더 받음(P 무게 없음 → 0)
// 진영 당선 확률: 군소 진보 당이 나오면 표가 갈려 보수 진영 당선 확률이 오름
const ab = { A: 38, B: 32, C: 10, D: 2 }, oc1 = L.raceOdds((w => ({ A: w.A + L.absentShift(w, IDM, ['A', 'B', 'C']).A, B: w.B, C: w.C }))(ab));
const oc0 = L.raceOdds((w => { const a = L.absentShift(w, IDM, ['A', 'B']); return { A: w.A + a.A, B: w.B + a.B }; })(ab));
assert(L.campWin(oc1, IDM, -1) > L.campWin(oc0, IDM, -1) + 0.1);

// 행정 특기: 4분야 합 ≈ 0(분야 역량 평균 = 역량), ±20 안, 직업 경향(의사는 돌봄, 장성은 안전이 평균적으로 가장 높음), 성향 −1~1
{ let s = 7; const u = () => (s = (s * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const avg = (job, c) => { let t = 0; for (let i = 0; i < 300; i++) t += L.aptGen(job, g).apt[c]; return t / 300; };
  for (let i = 0; i < 300; i++) {
    const { apt, st } = L.aptGen(['의사', '기업인', '예비역 장성', '', undefined][i % 5], g), v = Object.values(apt);
    assert(Math.abs(v.reduce((a, b) => a + b, 0)) < 0.5 && v.every(x => x >= -20 && x <= 20) && st >= -1 && st <= 1);
  }
  for (const [job, c] of [['의사', 'care'], ['예비역 장성', 'safe'], ['기업인', 'biz'], ['전직 지방의원', 'dev']])
    assert(L.PJ_CATS.every(o => o === c || avg(job, c) > avg(job, o)), job);
  assert.strictEqual(L.areaSkill(60, { dev: 8 }, 'dev'), 68);
  assert.strictEqual(L.areaSkill(60, null, 'dev'), 60);
}
// 수요·공급 5단계와 언덕 배율: 부족 한가운데 1, 공백이 가장 크지만 1.15까지, 비면 보통(1보다 작음), 과잉·포화 경계에서 0, 포화는 언제나 음수, 바닥 −1
{ const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.strictEqual(L.demLvl(L.demGap({}, {}, 'dev')), 2);
  assert(L.demMul({}, {}, 'dev') < 0.8 && L.demMul({}, {}, 'dev') > 0.7);
  assert(near(L.demGap({ dev: 9, care: 11 }, {}, 'dev'), -0.2) && near(L.demMul({ dev: 9, care: 11 }, {}, 'dev'), 1));
  assert.strictEqual(L.demLvl(-0.2), 1);
  assert.strictEqual(L.demLvl(L.demGap({ care: 1 }, {}, 'care')), 0);
  assert(L.demMul({ care: 1 }, {}, 'care') > 1 && L.demMul({ care: 99 }, {}, 'care') === 1.15);
  assert.strictEqual(L.demLvl(L.demGap({}, { dev: 1 }, 'dev')), 3); // 빈 지역은 첫 성공 한 번에 과잉(포화는 아님)
  assert.strictEqual(L.demLvl(L.demGap({ care: 1 }, { dev: 6 }, 'dev')), 4);
  assert(L.demMul({ care: 1 }, { dev: 6 }, 'dev') < 0);
  const m = n => L.demMul({ care: 1, dev: 1 }, { dev: n }, 'dev'); // 개발 공급을 늘려 가며
  for (let n = 0; n < 6; n++) assert(m(n + 1) < m(n)); // 공백→포화로 갈수록 줄어듦
  const lo = L.demMul({ care: 9 }, { dev: 6 }, 'dev'); assert(lo < -0.6 && lo >= -1); // 최근 6건을 한 분야로 채우면 기본 상승분의 60% 넘게 깎임
  for (let n = 0; n <= 6; n++) { const d = { care: 1 }, u = { dev: n }; assert((L.demLvl(L.demGap(d, u, 'dev')) === 4) === (L.demMul(d, u, 'dev') < 0)); } } // 포화면 반드시 음수, 그 밖엔 음수가 아님
// 성향·역효과: 추진형 1.25배·신중형 0.75배, 약점 분야 실패는 그대로, 특기 20 분야 실패는 2배
{ assert.strictEqual(L.styleMul(1), 1.25); assert.strictEqual(L.styleMul(-1), 0.75); assert.strictEqual(L.styleMul(), 1);
  assert.strictEqual(L.flopMul(-10, 0), 1); assert.strictEqual(L.flopMul(20, 0), 2); assert.strictEqual(L.flopMul(20, 1), 2.5); }
// 분야 선택: 효용이 높은 분야를 더 자주 고르되 독점하지 않음, 추진형은 개발을 신중형보다 높게 침
{ const us = [L.admU(0.7, 3, 1, 1, 0, 0, 'care'), L.admU(0.5, 8, 1, 1.15, 10, 0, 'biz')], n = [0, 0];
  for (let i = 0; i < 1000; i++) n[L.softPick(us, (i + 0.5) / 1000)]++;
  assert(n[1] > n[0] && n[0] > 0);
  assert.strictEqual(L.softPick([1, 1, 1], 0), 0); assert.strictEqual(L.softPick([1, 1, 1], 0.999), 2);
  assert(L.admU(0.6, 7, 3, 1, 0, 1, 'dev') > L.admU(0.6, 7, 3, 1, 0, -1, 'dev')); }

// Jeff 분야 고르기: 가중치가 없으면 null(→ admU), 있으면 특징 내적. 득(성공 기대치)에 + 가중치면 득이 큰 분야가 효용도 큼
{ const x = { c: 'dev', p: 0.6, up: 2.7, dn: 3, dm: 1, a: 0, st: 0 };
  assert.strictEqual(L.admJ(x, null), null);
  assert.strictEqual(L.admFeat(x).length, 9);
  const W = [0, 1, -1, 0, 0, 0, 0, 0, 0]; assert(L.admJ({ ...x, dm: 1.15 }, W) > L.admJ({ ...x, dm: 0.3 }, W)); }
console.log('ok');

// 법안 당론 지지층: 여론 맞음 → 적대·혐오가 줄고, 노선 맞음 → 충성·혐오가 늘고, 둘 다 0이면 그대로. 합은 1 유지
{ const t0 = [0.1, 0.2, 0.4, 0.2, 0.1], s = t => t.reduce((a, b) => a + b, 0);
  const p = L.tierVote(t0, 1, 0), q = L.tierVote(t0, 0, 1);
  assert(p[4] < t0[4] && p[3] + p[4] < t0[3] + t0[4] && Math.abs(s(p) - 1) < 1e-9);
  assert(q[0] > t0[0] && q[4] > t0[4] && Math.abs(s(q) - 1) < 1e-9);
  assert.deepStrictEqual(L.tierVote(t0, 0, 0), t0); }
// 난이도: 배후 세력은 지금 규칙 그대로(배율 1), 쉬울수록 자금·좋은 효과는 크고 실패·나쁜 효과·비용은 작음
{ const D = L.DIFF, ks = ['rookie', 'veteran', 'elder', 'shadow'];
  assert.deepStrictEqual(Object.keys(D), ks);
  const sh = D.shadow; for (const k of ['fail', 'good', 'bad', 'cost', 'upkeep', 'fundCap', 'vote', 'hate', 'lowTr', 'stray', 'side', 'selfAct', 'autoFlop', 'inst']) assert.strictEqual(sh[k], 1, k);
  assert(sh.money === 6e8 && sh.offPlus === 0 && sh.cosign === 0.3 && sh.memJoin === 0.3 && sh.tv === 2 && sh.broke === 120 && sh.fundCd === 30 && sh.tal === 0);
  for (let i = 1; i < ks.length; i++) { const e = D[ks[i - 1]], h = D[ks[i]];
    assert(e.money > h.money && e.fail < h.fail && e.good > h.good && e.bad < h.bad && e.cost < h.cost && e.broke > h.broke && e.fundCd < h.fundCd, ks[i]); }
  assert.strictEqual(L.okP(0.6, 1), 0.6); assert(Math.abs(L.okP(0.6, 0.5) - 0.8) < 1e-12);
  assert.strictEqual(L.goodBad(2, sh), 2); assert.strictEqual(L.goodBad(-2, sh), -2);
  assert.strictEqual(L.goodBad(2, D.rookie), 3); assert.strictEqual(L.goodBad(-2, D.rookie), -1);
  const t = [0.1, 0.2, 0.3, 0.2, 0.2], z = L.tierSoft(t, 0);
  assert.strictEqual(L.tierSoft(t, 1), t); assert.strictEqual(z[4], 0); assert(Math.abs(z.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert(L.tierMul(z, 1) > L.tierMul(t, 1) && L.tierSup(z, true) > L.tierSup(t, true)); // 혐오층을 덜어내면 호재가 더 잘 먹힘
  assert(L.talentCap(30, 50, 60, D.rookie.tal).g > L.talentCap(30, 50, 60).g); }
// 당내 결속 이달 변화: 20석·변화 없음이면 0, 150석이면 −2, 지지율이 오르면 깎이지 않음, 배율이 곱해짐
{ assert.strictEqual(-L.unityDrift({ seats: 20 }), 0);
  assert.strictEqual(L.unityDrift({ seats: 150 }), -2);
  assert.strictEqual(L.unityDrift({ seats: 20, dPub: 3 }), -0);
  assert.strictEqual(L.unityDrift({ seats: 150, dPub: -1, cut: 1, off: 2 }, 0.5), -4.5);
  assert.strictEqual(L.DIFF.rookie.uni, 0); }
// 전당대회: 결속·충성이 높으면 당원 표는 대표 쪽, 여론 비중을 높이면 인지도 대결에 가까워짐
{ const a = L.convVote({ memW: 0.7, unity: 70, loyH: 60, fameL: 30, fameH: 30 }), b = L.convVote({ memW: 0.7, unity: 20, loyH: 30, fameL: 30, fameH: 30 });
  assert(a > 0.5 && b < a);
  assert(L.convVote({ memW: 0.3, unity: 70, loyH: 60, fameL: 10, fameH: 40 }) < 0.5); }
// 선거 순환: 기본은 총선 → 지선 → 대선, 옛 저장 순서(rot)를 주면 그 순서
{ assert.deepStrictEqual(L.cadence(0, 'nat', 3).map(e => e.type), ['gov', 'pres', 'nat']);
  assert.deepStrictEqual(L.cadence(0, 'nat', 3, ['nat', 'pres', 'gov']).map(e => e.type), ['pres', 'gov', 'nat']); }

// 저장 파일 형식(savefmt.js): 옛 형식 1 → 2. 국회 기록은 o.assembly로, 선거 결과엔 id, 두 번 변환해도 같음
{ const SF = require('./savefmt.js'), fs = require('fs'), path = require('path');
  const v1 = () => ({ v: 1, party: { name: 'x' }, seq: 10, passed2: 1,
    laws: [{ t: 'a', d: 1 }, { t: 'b', d: 2 }, { t: 'c', d: 3 }],
    votes: [{ id: 5, t: 'A법', d: 4, by: 'P', res: '가결' }, { t: 'B법', d: 6, by: 'A', res: '부결' }, { t: 'C법', d: 5, by: 'P', res: '가결' }],
    passed: [{ t: 'A법', d: 4, by: 'P', res: '가결', vid: 5 }, { t: 'C법', d: 5, by: 'P', res: '가결' }],
    results: [{ d: 1, name: '국회의원선거', t: 'r1' }, { d: 2, name: '대통령선거', t: 'r2' }] });
  const o = SF.up(v1());
  assert.strictEqual(SF.detect(v1()), 1); assert.strictEqual(SF.detect({ v: 3, party: {} }), 0); assert.strictEqual(SF.detect(null), 0);
  assert.strictEqual(o.v, 2); assert.strictEqual(o.assembly.lawN, 3);
  for (const k of ['laws', 'votes', 'passed', 'passed2']) assert(!(k in o), k);
  assert(o.assembly.votes.every(v => v.id != null) && new Set(o.assembly.votes.map(v => v.id)).size === 3);
  const p = o.assembly.passed; assert.strictEqual(p.length, 3);
  assert.strictEqual(p.find(l => l.t === 'C법').vid, o.assembly.votes.find(v => v.t === 'C법').id); // 번호 없던 기록을 제목·날짜로 이음
  const b = p.find(l => l.t === 'B법'); assert.deepStrictEqual(Object.keys(b).sort(), ['by', 'd', 'res', 't', 'vid']); // 옛 부결 표결: 요약 칸만
  assert(p.every((l, i) => !i || p[i - 1].d <= l.d)); // 오래된 순
  assert(o.results.every(r => r.id != null) && new Set(o.results.map(r => r.id)).size === 2);
  const again = JSON.stringify(o); assert.strictEqual(JSON.stringify(SF.up(JSON.parse(again))), again); // 한 번 더 변환해도 같음
  assert.strictEqual(SF.up({ v: 2, party: {} }).assembly.lawN, 0);
  { const rs = SF.up({ ...v1(), results: [...Array.from({ length: 12 }, (_, i) => ({ d: i, name: '국회의원선거' })), { d: 20, name: '대통령선거' }, ...Array.from({ length: 12 }, (_, i) => ({ d: 30 + i, name: '재보궐', bye: 1 }))] }).results;
    assert.strictEqual(rs.filter(r => r.bye).length, SF.RESULTS_MAX); assert.strictEqual(rs.filter(r => r.name === '국회의원선거').length, SF.RESULTS_MAX);
    assert.strictEqual(rs.filter(r => r.name === '대통령선거').length, 1); // 보궐이 많아도 대선 결과는 안 밀려남
    assert.strictEqual(rs.find(r => r.bye).d, 34); } // 종류마다 가장 오래된 것부터 버림
  { const a = SF.up({ v: 1, party: {}, passed2: 1, votes: [{ id: 1, t: 'a', d: 5, res: '부결' }, { id: 2, t: 'a', d: 5, res: '가결' }], passed: [{ t: 'a', d: 5, res: '가결' }] }).assembly.passed;
    assert.strictEqual(a.find(l => l.res === '가결').vid, 2); } // 가결·부결이 같은 제목·날짜여도 같은 쪽 표결에 이음
  { for (const bad of [{ votes: null, passed: 5, lawN: 'x' }, null, 'x', { votes: {}, passed: [null, 3] }]) { // 남이 만든 형식 2 저장: 칸 모양을 바로잡음
      const o = SF.up({ v: 2, party: {}, results: 'x', assembly: bad }); assert(Array.isArray(o.assembly.votes) && Array.isArray(o.assembly.passed) && o.assembly.lawN === 0 && Array.isArray(o.results)); }
    assert(SF.up({ v: 2, party: {}, results: [{ name: 'x' }, { name: 'y' }] }).results.every(r => Number.isFinite(r.id)));
    assert.strictEqual(SF.up({ v: 1, party: {}, votes: {}, results: 5, laws: 'q' }).assembly.lawN, 0);
    const big = Array.from({ length: 30000 }, (_, i) => ({ t: 'a' + i, d: i, res: '가결' })), t0 = Date.now(); // 번호 없는 결과 기록이 많아도 오래 걸리지 않음
    SF.up({ v: 1, party: {}, passed2: 1, votes: big.map((v, i) => ({ ...v, id: i })), passed: big.map(({ t, d, res }) => ({ t, d, res })) }); assert(Date.now() - t0 < 2000); }
  assert.deepStrictEqual(SF.passedFromLog([{ d: 1, t: "한결당 '가' 국회 통과" }, { d: 2, t: "정부 '나' 국회 통과" }, { d: 3, t: "'다' 국회 통과" }], n => n === '한결당' ? 'A' : 'X').map(x => x.by), ['A', 'G', 'P']);
  // save/ 폴더(git에 없는 실제 옛 저장 파일)가 있으면 전부 변환 점검
  const dir = path.join(__dirname, 'save'); let n = 0;
  if (fs.existsSync(dir)) for (const d of fs.readdirSync(dir).filter(d => fs.statSync(path.join(dir, d)).isDirectory())) for (const f of fs.readdirSync(path.join(dir, d)).filter(f => f.endsWith('.json'))) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); if (SF.detect(raw) !== 1) continue;
    const nl = (raw.laws || []).length, nv = Math.min((raw.votes || []).length, 20), r = SF.up(raw);
    assert.strictEqual(r.v, 2, f); assert.strictEqual(r.assembly.lawN, nl, f); assert.strictEqual(r.assembly.votes.length, nv, f);
    assert(!('laws' in r) && !('votes' in r) && !('passed' in r), f);
    assert(r.assembly.passed.length <= 20 && r.results.every(x => x.id != null), f);
    assert(r.assembly.passed.every(l => l.vid == null || r.assembly.votes.some(v => v.id === l.vid)), f);
    const s = JSON.stringify(r); assert.strictEqual(JSON.stringify(SF.up(JSON.parse(s))), s, f); n++; }
  console.log(`savefmt ok (save/ ${n}개)`); }
