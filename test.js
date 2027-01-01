// node test.js — 핵심 규칙 자체 점검
const assert = require('assert');
const L = require('./js/lib/logic.js');

// 옛 저장 입력: save/(git에 없는 실제 옛 저장 162개) + test_saves/(git에 있는 v2 저장, 게임 v2 마지막 커밋을 브라우저로 플레이해 만듦). 폴더마다 하위 폴더 안의 .json
const saveFiles = () => ['save', 'test_saves'].flatMap(r => { const dir = require('path').join(__dirname, r), fs = require('fs'); return fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => fs.statSync(require('path').join(dir, d)).isDirectory()).flatMap(d => fs.readdirSync(require('path').join(dir, d)).filter(f => f.endsWith('.json')).map(f => [dir, d, f])) : []; });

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
{ const us = [L.admU({ p: 0.7, up: 3, dn: 1, dm: 1, a: 0, st: 0, c: 'care' }), L.admU({ p: 0.5, up: 8, dn: 1, dm: 1.15, a: 10, st: 0, c: 'biz' })], n = [0, 0];
  for (let i = 0; i < 1000; i++) n[L.softPick(us, (i + 0.5) / 1000)]++;
  assert(n[1] > n[0] && n[0] > 0);
  assert.strictEqual(L.softPick([1, 1, 1], 0), 0); assert.strictEqual(L.softPick([1, 1, 1], 0.999), 2);
  assert(L.admU({ p: 0.6, up: 7, dn: 3, dm: 1, a: 0, st: 1, c: 'dev' }) > L.admU({ p: 0.6, up: 7, dn: 3, dm: 1, a: 0, st: -1, c: 'dev' })); }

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
  const sh = D.shadow; for (const k of ['fail', 'good', 'bad', 'cost', 'upkeep', 'fundCap', 'vote', 'hate', 'lowTr', 'stray', 'side', 'selfAct', 'inst']) assert.strictEqual(sh[k], 1, k);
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

// 계파 관리: 충성 50이면 상승폭의 40%가 영향력 배율만큼 퍼지고 높을수록 줄어듦 | 수장 쪽으로 따라가되 주류는 절반, 작은 차이도 1씩
{ assert.strictEqual(L.facSpread(10, 1), 4); assert.strictEqual(L.facSpread(10, 2), 8); assert.strictEqual(L.facSpread(10, 2, 90), 2); assert.strictEqual(L.facSpread(10, 2, 100), 0);
  assert.strictEqual(L.facCool(80), 76); assert.strictEqual(L.facCool(52), 50); assert.strictEqual(L.facCool(30), 30);
  assert.strictEqual(L.facFollow(40, 80), 44); assert.strictEqual(L.facFollow(40, 80, true), 41); assert.strictEqual(L.facFollow(65, 80, true), 65); assert.strictEqual(L.facFollow(80, 40, true), 78);
  assert.strictEqual(L.facFollow(52, 50), 51); assert.strictEqual(L.facFollow(50, 50), 50); }

// 전당대회: 결속·충성이 높으면 당원 표는 대표 쪽, 여론 비중을 높이면 인지도 대결에 가까워짐
{ const a = L.convVote({ memW: 0.7, unity: 70, loyH: 60, fameL: 30, fameH: 30 }), b = L.convVote({ memW: 0.7, unity: 20, loyH: 30, fameL: 30, fameH: 30 });
  assert(a > 0.5 && b < a);
  assert(L.convVote({ memW: 0.3, unity: 70, loyH: 60, fameL: 10, fameH: 40 }) < 0.5); }

// 선거 순환: 기본은 총선 → 지선 → 대선, 옛 저장 순서(rot)를 주면 그 순서
{ assert.deepStrictEqual(L.cadence(0, 'nat', 3).map(e => e.type), ['gov', 'pres', 'nat']);
  assert.deepStrictEqual(L.cadence(0, 'nat', 3, ['nat', 'pres', 'gov']).map(e => e.type), ['pres', 'gov', 'nat']); }

// 저장 파일 형식(savefmt.js 감지·칸 모양, legacy.js 옛 형식 1 → 2). 국회 기록은 o.assembly로, 선거 결과엔 id, 두 번 변환해도 같음
{ const SF = require('./js/lib/savefmt.js'), Legacy = require('./js/lib/legacy.js'), fs = require('fs'), path = require('path');
  const v1 = () => ({ v: 1, party: { name: 'x' }, seq: 10, passed2: 1,
    laws: [{ t: 'a', d: 1 }, { t: 'b', d: 2 }, { t: 'c', d: 3 }],
    votes: [{ id: 5, t: 'A법', d: 4, by: 'P', res: '가결' }, { t: 'B법', d: 6, by: 'A', res: '부결' }, { t: 'C법', d: 5, by: 'P', res: '가결' }],
    passed: [{ t: 'A법', d: 4, by: 'P', res: '가결', vid: 5 }, { t: 'C법', d: 5, by: 'P', res: '가결' }],
    results: [{ d: 1, name: '국회의원선거', t: 'r1' }, { d: 2, name: '대통령선거', t: 'r2' }] });
  const o = Legacy.up(v1());
  assert.strictEqual(SF.detect(v1()), 1); assert.strictEqual(SF.detect({ v: 2, party: {} }), 2); assert.strictEqual(SF.detect({ v: 3, parties: {} }), 3); assert.strictEqual(SF.detect({ v: 4, parties: {} }), 4); assert.strictEqual(SF.detect({ v: 3, party: {} }), 0); assert.strictEqual(SF.detect({ v: 4, party: {} }), 0); assert.strictEqual(SF.detect({ v: 3 }), 0); assert.strictEqual(SF.VERSION, 4); assert.strictEqual(SF.detect(null), 0);
  assert.strictEqual(o.v, 2); assert.strictEqual(o.assembly.lawN, 3); // up은 형식 2까지만(3으로 올리는 건 toV3)
  for (const k of ['laws', 'votes', 'passed', 'passed2']) assert(!(k in o), k);
  assert(o.assembly.votes.every(v => v.id != null) && new Set(o.assembly.votes.map(v => v.id)).size === 3);
  const p = o.assembly.passed; assert.strictEqual(p.length, 3);
  assert.strictEqual(p.find(l => l.t === 'C법').vid, o.assembly.votes.find(v => v.t === 'C법').id); // 번호 없던 기록을 제목·날짜로 이음
  const b = p.find(l => l.t === 'B법'); assert.deepStrictEqual(Object.keys(b).sort(), ['by', 'd', 'res', 't', 'vid']); // 옛 부결 표결: 요약 칸만
  assert(p.every((l, i) => !i || p[i - 1].d <= l.d)); // 오래된 순
  assert(o.results.every(r => r.id != null) && new Set(o.results.map(r => r.id)).size === 2);
  const again = JSON.stringify(o); assert.strictEqual(JSON.stringify(Legacy.up(JSON.parse(again))), again); // 한 번 더 변환해도 같음
  assert.strictEqual(Legacy.up({ v: 2, party: {} }).assembly.lawN, 0);
  { const rs = Legacy.up({ ...v1(), results: [...Array.from({ length: 12 }, (_, i) => ({ d: i, name: '국회의원선거' })), { d: 20, name: '대통령선거' }, ...Array.from({ length: 12 }, (_, i) => ({ d: 30 + i, name: '재보궐', bye: 1 }))] }).results;
    assert.strictEqual(rs.filter(r => r.bye).length, SF.RESULTS_MAX); assert.strictEqual(rs.filter(r => r.name === '국회의원선거').length, SF.RESULTS_MAX);
    assert.strictEqual(rs.filter(r => r.name === '대통령선거').length, 1); // 보궐이 많아도 대선 결과는 안 밀려남
    assert.strictEqual(rs.find(r => r.bye).d, 34); } // 종류마다 가장 오래된 것부터 버림
  { const a = Legacy.up({ v: 1, party: {}, passed2: 1, votes: [{ id: 1, t: 'a', d: 5, res: '부결' }, { id: 2, t: 'a', d: 5, res: '가결' }], passed: [{ t: 'a', d: 5, res: '가결' }] }).assembly.passed;
    assert.strictEqual(a.find(l => l.res === '가결').vid, 2); } // 가결·부결이 같은 제목·날짜여도 같은 쪽 표결에 이음
  { for (const bad of [{ votes: null, passed: 5, lawN: 'x' }, null, 'x', { votes: {}, passed: [null, 3] }]) { // 남이 만든 형식 2 저장: 칸 모양을 바로잡음
      const o = Legacy.up({ v: 2, party: {}, results: 'x', assembly: bad }); assert(Array.isArray(o.assembly.votes) && Array.isArray(o.assembly.passed) && o.assembly.lawN === 0 && Array.isArray(o.results)); }
    assert(Legacy.up({ v: 2, party: {}, results: [{ name: 'x' }, { name: 'y' }] }).results.every(r => Number.isFinite(r.id)));
    assert.strictEqual(Legacy.up({ v: 1, party: {}, votes: {}, results: 5, laws: 'q' }).assembly.lawN, 0);
    const big = Array.from({ length: 30000 }, (_, i) => ({ t: 'a' + i, d: i, res: '가결' })), t0 = Date.now(); // 번호 없는 결과 기록이 많아도 오래 걸리지 않음
    Legacy.up({ v: 1, party: {}, passed2: 1, votes: big.map((v, i) => ({ ...v, id: i })), passed: big.map(({ t, d, res }) => ({ t, d, res })) }); assert(Date.now() - t0 < 2000); }
  assert.deepStrictEqual(Legacy.passedFromLog([{ d: 1, t: "한결당 '가' 국회 통과" }, { d: 2, t: "정부 '나' 국회 통과" }, { d: 3, t: "'다' 국회 통과" }], n => n === '한결당' ? 'A' : 'X').map(x => x.by), ['A', 'G', 'P']);
  { const o = SF.shape({ v: 3, party: {}, results: 'x', assembly: { votes: null, passed: 5, lawN: 'x' } }); // 형식 3도 칸 모양은 바로잡음(변환 없이)
    assert(o.v === 3 && Array.isArray(o.results) && Array.isArray(o.assembly.votes) && o.assembly.lawN === 0); }
  // save/ 폴더(git에 없는 실제 옛 저장 파일)가 있으면 전부 변환 점검
  const dir = path.join(__dirname, 'save'); let n = 0;
  for (const [dir, d, f] of saveFiles()) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); if (SF.detect(raw) !== 1) continue;
    const nl = (raw.laws || []).length, nv = Math.min((raw.votes || []).length, 20), r = Legacy.up(raw);
    assert.strictEqual(r.v, 2, f); assert.strictEqual(r.assembly.lawN, nl, f); assert.strictEqual(r.assembly.votes.length, nv, f);
    assert(!('laws' in r) && !('votes' in r) && !('passed' in r), f);
    assert(r.assembly.passed.length <= 20 && r.results.every(x => x.id != null), f);
    assert(r.assembly.passed.every(l => l.vid == null || r.assembly.votes.some(v => v.id === l.vid)), f);
    const s = JSON.stringify(r); assert.strictEqual(JSON.stringify(Legacy.up(JSON.parse(s))), s, f); n++; }
  console.log(`savefmt ok (v1 ${n}개)`); }

// 객체화 리팩터 안전망: index.html 스크립트를 DOM 가짜(아무 속성·호출이나 받는 Proxy) 위의 vm에 올려 legacy.js(옛 저장 변환)·uidMigrate·packPeople·인물 저장소(Person·S.people Map·poolList·who 등)를 직접 점검.
// 시작(boot) 이후 코드는 자르고 상태(S)는 비워 둠. save/ 옛 저장 전부를 v3로 변환해 불변식을 보고, v3 저장→재로딩(변환 없이) 왕복이 같은 JSON인지 본다. 새 게임도 곧바로 v3인지.
{ const vm = require('vm'), fs = require('fs'), path = require('path'), SF = require('./js/lib/savefmt.js');
  const G_ = require('./game_src.js'), html = G_.src; // 게임 코드(js/*.js)를 index.html의 <script src> 순서대로 이어 붙임
  assert(html.length > 200000, '게임 스크립트 구간');
  { const src = html, i = src.indexOf('// 선거 저장 ↔ 메모리'), j = src.indexOf("SaveFormat.register('stand'"); assert(i > 0 && j > i, '저장 등록 블록');
    const code = (src.slice(0, i) + src.slice(j) + fs.readFileSync(path.join(__dirname, 'js', 'lib', 'election-ui.js'), 'utf8')).replace(/\/\/.*$/gm, '');
    assert(!/(?<![\w.])c\??\.(slates|lists|filings|fx|reg|rv|rvp|rivals|boost|rn|rb|db)\b/.test(code), '선거 안의 값은 election.js의 Election 창구로만 읽고 씀');
    const model = fs.readFileSync(path.join(__dirname, 'js', 'lib', 'election.js'), 'utf8').replace(/\/\/.*$/gm, '');
    assert(!/(?<![\w.])(toast|openModal|checkAch)\(|document\./.test(model), '선거 모델은 화면을 모름(알릴 것은 돌려줌)'); }
  assert(!/!o\.people|o\.people \?|\.fpoolb/.test(html), '일반 게임 코드(index.html)에 o.people 유무 분기·옛 fpool이 남음'); // 옛 형식 지식은 legacy.js 한 곳
  const fake = () => { const f = function () { }; const p = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : p, apply: () => p, construct: () => p, set: () => true }); return p; };
  const ctx = { console, setInterval() { }, setTimeout() { }, clearInterval() { }, clearTimeout() { }, addEventListener() { }, requestAnimationFrame() { },
    localStorage: { getItem: () => null, setItem() { }, removeItem() { } }, location: { hash: '', protocol: 'file:', pathname: '', search: '' },
    document: fake(), navigator: fake(), history: fake(), CSS: fake(), getComputedStyle: fake(), matchMedia: () => ({ matches: false, addEventListener() { } }),
    ResizeObserver: class { observe() { } }, IntersectionObserver: class { observe() { } }, MutationObserver: class { observe() { } }, Audio: class { }, Image: class { }, Blob: class { },
    URL: { createObjectURL() { } }, performance: { now: () => 0 }, crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, innerWidth: 1000, innerHeight: 800, devicePixelRatio: 1 };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext('{ let s = 12345; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }', ctx); // 시드 고정(옛 저장 변환·새 게임이 빈 칸을 무작위로 채우는 곳이 있음)
  G_.loadAll(vm, ctx);
  const G = name => vm.runInContext(name, ctx); // 스크립트의 const·let·function은 전역 객체 속성이 아니라 이 식으로만 보임
  const { uidMigrate, refsToPool, packPeople, unpackPeople } = ctx.Legacy.make(), toV3 = raw => ctx.Legacy.toV3(raw), restore = G('restore');
  const { poolList, figList, outList, mpList, addTo, setList, keepIn, removeFrom, lookup, personOfUid, people } =
    Object.fromEntries('poolList figList outList mpList addTo setList keepIn removeFrom lookup personOfUid people'.split(' ').map(n => [n, G(n)]));
  const withS = (o, f) => { ctx.__o = o; const prev = G('game'); vm.runInContext('GameState.replace(__o)', ctx); try { return f(); } finally { ctx.__p = prev; vm.runInContext('GameState.replace(__p)', ctx); } };
  const clone = o => JSON.parse(JSON.stringify(o)), eq = (x, y, m) => assert.strictEqual(JSON.stringify(x), JSON.stringify(y), m); // vm 안 배열은 prototype이 달라 deepStrictEqual이 거절함

  const Person = G('Person'), VSF = ctx.SaveFormat; // vm 안의 SF(인물 등록이 들어 있음). 위쪽 SF는 등록 없는 순수 층
  const isMap = x => Object.prototype.toString.call(x) === '[object Map]'; // vm 안 Map은 prototype이 달라 instanceof가 거절함
  const mkP = (seq, rows) => ({ seq, people: new Map(rows.map(r => [r.id, Person.of(r)])) }); // 저장소(Map)를 가진 판
  // ---- (c-1) 인물 저장소: Map(uid → Person) 위에서 넣기·빼기·바꾸기·조회 ----
  { const o = mkP(9, [{ id: 0, name: '대표', leader: true, box: 'pool' }, { id: 3, name: 'f', box: 'figs' }, { id: 5, name: 'o', box: 'outs', neg: 2 }, { id: 6, name: 'g', box: 'gone', neg: 1 }, { id: 7, name: 'fp', box: 'fp:A', party: 'A', pos: 'fpool' }]);
    eq(poolList(o).map(p => p.id), [0]); eq(figList(o).map(p => p.id), [3]); eq(outList(o).map(p => p.id), [5]);
    assert([...o.people.values()].every(p => p instanceof Person));
    eq(mpList(o).map(p => p.id), [6]); // 교섭 명단: 명부·gone 중 neg 있는 사람(순번 순). 원외(outs)는 안 들어감
    o.people.get(3).neg = 4; eq(mpList(o).map(p => p.id), [6, 3]);
    const raw = { id: 10, name: 'n' }; addTo(o, 'figs', raw); assert.strictEqual(o.people.get(10), raw); assert(raw instanceof Person && raw.box === 'figs'); eq(figList(o).map(p => p.id), [3, 10]); // 같은 객체가 그 자리에서 Person이 됨
    removeFrom(o, 'figs', raw); assert(!o.people.has(10) && figList(o).length === 1);
    { const dup = { id: 3, name: 'dup' }, w = console.warn; console.warn = () => {}; try { addTo(o, 'figs', dup); } finally { console.warn = w; } assert(dup.id !== 3 && o.people.get(3).name === 'f' && o.people.get(dup.id) === dup); removeFrom(o, 'figs', dup); } // 번호가 겹치면 기존 사람을 덮지 않고 새 번호
    keepIn(o, 'figs', () => false); assert.strictEqual(figList(o).length, 0); assert(![...o.people.values()].some(p => p.box === 'figs') && o.people.size === 4); // 거르기는 새 배열, 저장소에선 그 상자만 빠짐
    setList(o, 'outs', [{ id: 11, name: 'x' }, o.people.get(5)]); eq(outList(o).map(p => p.id), [11, 5]); assert([...o.people.values()].filter(p => p.box === 'outs').length === 2);
    eq([...o.people.values()].filter(p => p.box === 'outs').map(p => p.id), [11, 5]); // 목록 안 순서는 저장소 순서와 같음
    // legacy.js의 인물 채움(genFig·figSync·outFill·genMPs·setRoster·pgovSync)은 게임 함수 없이 legacy.js가 직접 함: 변환기에 넘기는 묶음엔 없고, 게임(index.html) 없이 require한 legacy.js만으로 돌아감
    { const lsrc = fs.readFileSync(path.join(__dirname, 'js', 'lib', 'legacy.js'), 'utf8'); // 변환기는 게임 쪽에서 아무것도 받지 않음: 데이터는 data.js, 순수 규칙은 logic.js에서 직접 읽음. 옛 저장 변환은 게임 안 쪽 값이 바뀌어도 따라가는 일이 없도록 자체 사본을 씀
      assert(!/\bg\.(withS|sched)\b|TR_IDS|RW_IDS|\bsyncIds\b|\bviaGame\b|\bdef(Sup|Trust|Fame)\b|legacyCtx|SF.REG/.test(lsrc), 'legacy.js가 게임 함수·창구를 부르지 않음');
      assert(!/\bS\b\s*[.?[]/.test(lsrc.replace(/\/\/.*$/gm, '')), 'legacy.js가 게임 상태 S를 읽지 않음');
      assert(!/legacyCtx|Legacy\.(toV3\([^)]*,|make\([^)])/.test(html), 'index.html은 legacy.js에 게임 함수·상수를 주입하지 않음'); assert.strictEqual(require('./js/lib/legacy.js').make.length, 0); assert.strictEqual(require('./js/lib/legacy.js').toV3.length, 1); }
    { const Lg = require('./js/lib/logic.js'), kinds = ['exMP', 'localOpp', 'exMin', 'exGov', 'civil', 'minorParty', 'labor', 'tuber'];
      const M = require('./js/lib/legacy.js').make(), seat = d => ({ seatRec: { d, pr: 2 }, ideo: 0.5, rel: 0 });
      const o = { day: 100, seq: 10, parties: { A: seat({ seoul: 3 }), B: seat({ busan: 2 }), C: seat({}), D: seat({}), O: seat({}), P: {} }, regions: Object.fromEntries(Lg.REGIONS.map(r => [r.k, { k: r.k, lean: 0 }])), president: { party: 'A' }, pool: [], figs: [], inc: [] };
      o.regions.seoul.govParty = 'B'; o.regions.busan.govParty = 'P';
      const cnt = (b, p, pos) => o[b].filter(f => f.party === p && f.pos === pos).length;
      M.figSync(o); const ids = () => [...o.figs, ...Object.values(o.fpool).flat(), ...(o.outs || []), ...(o.gone || [])].map(f => f.id);
      assert.strictEqual(cnt('figs', 'A', 'd'), 3); assert.strictEqual(cnt('figs', 'B', 'd'), 2); assert.strictEqual(cnt('figs', 'C', 'pr'), 2); assert.strictEqual(cnt('figs', 'B', 'gov'), 1); assert.strictEqual(o.regions.seoul.chief, o.figs.find(f => f.pos === 'gov').id); // 의석·지사 수만큼
      assert.strictEqual(cnt('figs', 'A', 'min'), 5); eq(Object.keys(o.president.rcab), ['pm', 'econ', 'soc', 'sec', 'law']); assert(Object.values(o.president.rcab).every(i => o.figs.some(f => f.id === i && f.pos === 'min'))); // 다른 당 대통령이면 내각 다섯 자리
      for (const id of ['A', 'B', 'C', 'D']) assert.strictEqual(o.fpool[id].length, 400 - o.figs.filter(f => f.party === id && f.pos !== 'cand').length, id); // 인재풀은 400명까지
      const before = JSON.stringify([o.figs, o.fpool]); M.figSync(o); assert.strictEqual(JSON.stringify([o.figs, o.fpool]), before); assert.strictEqual(new Set(ids()).size, ids().length); // 두 번 불러도 그대로, 번호는 하나뿐
      o.outs = []; M.outFill(o); assert.strictEqual(o.outs.length, 24);
      M.setRoster(o, M.genMPs(o)); const mps = o.figs.filter(f => f.neg); eq([mps.filter(f => f.party === 'A').length, mps.filter(f => f.party === 'B').length], [3, 2]); assert.strictEqual(new Set(mps.map(f => f.neg)).size, 5);
      M.pgovSync(o); assert.strictEqual(o.govs.length, 1); assert.strictEqual(o.regions.busan.chief, o.govs[0]); o.regions.busan.govParty = 'A'; M.pgovSync(o); assert.strictEqual(o.govs.length, 0); } // 우리 당 지사: 인재풀 밖 지사를 만들고, 당이 바뀌면 치움
    // who/lookup/person/fig: 번호만으로 pool·figs·outs에서 찾음(gone·인재풀 사람은 못 찾음). 빈칸·null·글자는 대표(0)로 잘못 읽히지 않음
    withS(o, () => {
      assert.strictEqual(personOfUid(0).name, '대표'); assert.strictEqual(personOfUid('0').name, '대표'); assert.strictEqual(lookup(0)[0], 'pool');
      assert.strictEqual(lookup(11)[0], 'out'); assert.strictEqual(personOfUid(6), undefined); assert.strictEqual(personOfUid(7), undefined); assert.strictEqual(personOfUid(99), undefined);
      for (const bad of ['', null, undefined, 'x', NaN]) assert.strictEqual(personOfUid(bad), undefined, String(bad));
      const f = { id: 20, name: 'new' }; addTo(o, 'figs', f); assert.strictEqual(personOfUid(20), f); assert.strictEqual(G('figureById')(20), f); assert.strictEqual(G('person')(20), undefined); assert.strictEqual(G('person')(0).name, '대표');
      removeFrom(o, 'figs', f); assert.strictEqual(personOfUid(20), undefined); assert(!G('figureById')(20));
      // 명부에서 빠진 낡은 인물을 가리키는 caseFinal은 조용히 끝남(box는 'figs'로 남아 있어도 참조 동일성으로 거름)
      { const st = Object.assign(f, { pos: 'd', rec: ['t'] }); assert.strictEqual(st.box, 'figs'); assert.strictEqual(G('XEV').caseFinal({ person: st, tag: 't', ch: 'c', n: 'n' }), undefined); eq(st.rec, ['t']); assert(!st.ban); }
      eq(people({ kind: 'out' }).map(p => p.id), [11, 5]); eq(people({ kind: 'pool', party: 'P' }).map(p => p.id), [0]); eq(people({ kind: 'pool', party: 'A' }), []);
    }); }

  // ---- (c-1b) 저장 모양(SF.personRecord ↔ personFlat): uid·box·post{kind,k}·negotiation{order,…}로 묶고, 다시 평평하게. 저장 → 복원 → 저장이 같음 ----
  { const flat = { id: 4, box: 'figs', name: 'f', party: 'A', k: 'seoul', pos: 'd', rel: 10, talk: [{ d: 1, t: 'x' }], neg: 2, loyalty: 60, age: 50 };
    const r = SF.personRecord(flat);
    eq(Object.keys(r), ['uid', 'box', 'name', 'party', 'age', 'post', 'negotiation']); eq(r.post, { kind: 'd', k: 'seoul' }); eq(r.negotiation, { order: 2, rel: 10, talk: [{ d: 1, t: 'x' }], loyalty: 60 });
    const back = SF.personFlat(JSON.parse(JSON.stringify(r))); eq(back, { id: 4, box: 'figs', name: 'f', party: 'A', age: 50, pos: 'd', k: 'seoul', neg: 2, rel: 10, talk: [{ d: 1, t: 'x' }], loyalty: 60 });
    eq(SF.personRecord(back), r); // 평평한 필드 순서가 달라도 같은 기록
    eq(SF.personRecord({ id: 1, box: 'pool' }), { uid: 1, box: 'pool' }); // 직책·교섭이 없으면 칸도 없음
    eq(SF.personRecord({ id: 2, box: 'outs', pos: 'out', k: undefined }), { uid: 2, box: 'outs', post: { kind: 'out' } });
    eq(SF.personFlat({ uid: 3, box: 'pool', post: 5, negotiation: 'x' }), { id: 3, box: 'pool' }); // 남이 만든 파일의 엉뚱한 칸 모양은 무시
    // hydrate: 기록 배열 → Map<uid, Person>, 번호가 없거나 겹치는 기록·객체가 아닌 칸은 안전하게
    const h = VSF.hydrate({ seq: 50, people: [r, { uid: 4, box: 'pool', name: 'dup' }, null, 7, { box: 'outs', name: 'nouid' }, { uid: 0, box: 'pool', leader: true }] });
    assert(isMap(h.people) && h.people.size === 4); assert(h.people.get(4) instanceof Person && h.people.get(4).neg === 2 && h.people.get(4).pos === 'd');
    assert.strictEqual(h.people.get(51).name, 'dup'); assert.strictEqual(h.people.get(52).name, 'nouid'); assert.strictEqual(h.seq, 52);
    eq(JSON.parse(VSF.stringify(VSF.hydrate({ people: [r], x: 1 }))), { people: [r], x: 1 }); } // 저장은 Map을 기록 배열로 되돌림

  // ---- (c-1c) 인물을 가리키는 칸(pledges·prList): 저장에선 uid, 메모리에선 Person 참조(저장소에 없거나 인재풀 밖은 버림). 낡은 참조는 저장에서 빠짐 ----
  { const o = VSF.hydrate({ seq: 9, people: [{ uid: 0, box: 'pool', leader: true }, { uid: 1, box: 'pool' }, { uid: 2, box: 'figs' }], pledges: [1, 2, 99], prList: ['1', 0, 2, null, ''] });
    assert(o.pledges.length === 1 && o.pledges[0] === o.people.get(1) && o.pledges[0] instanceof Person); // 명부(figs)·없는 번호는 버림
    assert(o.prList.length === 2 && o.prList[0] === o.people.get(1) && o.prList[1] === o.people.get(0)); // 글자 번호도 잇고, null·빈 칸은 대표(0)로 잘못 읽히지 않음
    eq(JSON.parse(VSF.stringify(o)).pledges, [1]); eq(JSON.parse(VSF.stringify(o)).prList, [1, 0]);
    o.people.delete(1); eq(JSON.parse(VSF.stringify(o)).pledges, []); eq(JSON.parse(VSF.stringify(o)).prList, [0]); // 떠난 사람의 참조는 낡은 것
    const h = withS(o, () => G('alive')); withS(o, () => { assert(!h(o.pledges[0]) && h(o.people.get(0)) && !h(undefined)); }); }

  // ---- (c-1d) 지역 기록: 저장 ↔ Region 인스턴스. 모든 지역이 있고, 엉뚱한 칸 모양은 버림. 정적 인스턴스(R)는 이번 게임의 값을 비춤 ----
  { const Region = G('Region'), RK = G('regionByKey'), ks = G('regionList').map(r => r.k);
    const o = VSF.hydrate({ seq: 0, people: [], regions: { seoul: { members: 'x', lean: 0.3, ops: 'a', rgov: [1], pgov: 5, gact: 'q', govParty: 5, fac: [1, 'a'], alert: 7, seen: NaN, auto: 1, chapter: 1 }, busan: { members: 7, ops: null, alert: 0, govParty: 'P', chapter: 0 }, bogus: { members: 1 } } });
    eq(Object.keys(o.regions), ks); const s = o.regions.seoul, b = o.regions.busan; assert(ks.every(k => o.regions[k] instanceof Region && o.regions[k] !== RK[k]));
    assert(s.members === 0 && s.leanNow === 0.3 && s.ops === undefined && s.rgov === undefined && s.pgov === undefined && s.gact === undefined && s.govParty === undefined && s.alert === undefined && s.seen === undefined && s.auto === true && s.chapter === true);
    eq(s.fac, ['a']); assert(b.members === 7 && b.ops === null && b.alert === 0 && b.govParty === 'P' && !b.chapter && b.leanNow === RK.busan.lean); // 행정 지지도가 null이어도 지사 지역(있음 판정은 undefined인지)
    eq(JSON.parse(VSF.stringify(o)).regions.seoul, { members: 0, chapter: true, lean: 0.3, auto: true, fac: ['a'] }); // 키 순서 고정, 빈 칸은 빠짐
    eq(JSON.parse(VSF.stringify(o)).regions.busan, { members: 7, lean: RK.busan.lean, govParty: 'P', ops: null, alert: 0 });
    assert.strictEqual(VSF.stringify(VSF.hydrate(JSON.parse(VSF.stringify(o)))), VSF.stringify(o)); // 저장 → 복원 → 저장
    assert.strictEqual(VSF.hydrate({ seq: 0, people: [] }).regions?.seoul, undefined); // 칸이 없는 판은 만들지 않음(hydrate는 있는 키만)
    // 게임 인스턴스와 정적 인스턴스: 정적 쪽에 쓰면 이번 게임의 지역으로, 두 게임이 서로 섞이지 않음
    const p = G('regionList')[0], g1 = o.regions[p.k], o2 = VSF.hydrate({ seq: 0, people: [], regions: { [p.k]: { members: 99 } } });
    withS(o, () => { assert.strictEqual(p.members, g1.members); p.members = 5; assert.strictEqual(g1.members, 5); assert.strictEqual(o2.regions[p.k].members, 99); assert.strictEqual(G('region')(p.k), g1); });
    withS(o2, () => { assert.strictEqual(p.members, 99); assert.strictEqual(G('totalMembers')(), 99); });
    assert.strictEqual(RK[p.k].members, undefined); // 게임 밖에선 값이 없음(throw 하지 않음)
    assert.strictEqual(RK.seoul.leanNow, RK.seoul.lean); }

  // ---- (c-2) unpack ↔ pack: 상자별 순서·내용 그대로, 인재풀은 fpool ↔ pooled+fp:당. 옛(평평한) 인물 배열 → v3 기록 ----
  { const mk = () => ({ seq: 20, pooled: { A: 1, B: 1 }, people: [{ id: 0, box: 'pool' }, { id: 1, box: 'figs', pos: 'd', k: 'seoul', neg: 3, rel: 5 }, { id: 2, box: 'pool' }, { id: 3, box: 'fp:A', party: 'A', pos: 'fpool' }, { id: 4, box: 'outs' }, { id: 5, box: 'fp:A', party: 'A', pos: 'fpool' }, { id: 6, box: 'gone' }] });
    const o = mk(); unpackPeople(o);
    assert(!o.people && !o.pooled && o.pool.length === 2 && o.figs.length === 1 && o.outs.length === 1 && o.gone.length === 1);
    eq(o.fpool.A.map(p => p.id), [3, 5]); eq(o.fpool.B, []); // 빈 풀과 풀 없음은 다름
    packPeople(o); const by = k => o.people.filter(p => p.box === k).map(p => p.uid);
    eq([by('pool'), by('figs'), by('outs'), by('gone'), by('fp:A')], [[0, 2], [1], [4], [6], [3, 5]]);
    assert(o.pooled.A === 1 && o.pooled.B === 1 && !o.fpool && !o.pool && !o.figs && !o.outs && !o.gone && !o.mps);
    assert.strictEqual(o.people.length, 7); assert.strictEqual(o.seq, 20); // 번호 있는 사람은 번호표를 안 씀
    eq(o.people.find(p => p.uid === 1), { uid: 1, box: 'figs', post: { kind: 'd', k: 'seoul' }, negotiation: { order: 3, rel: 5 } }); // 직책·교섭은 묶여서
    assert(o.people.every(p => !('id' in p) && !('pos' in p) && !('neg' in p)));
    const q = { seq: 20, pool: [{ id: 0 }], fpool: { A: [{ name: 'a' }, { name: 'b', id: 4 }] } }; packPeople(q); // 옛 저장의 인재풀 사람은 번호를 받음
    eq(q.people.filter(p => p.box === 'fp:A').map(p => p.uid), [21, 4]); assert.strictEqual(q.seq, 21);
    assert(q.people.filter(p => p.box === 'fp:A').every(p => p.party === 'A' && p.post.kind === 'fpool')); }

  // ---- (c-3) uidMigrate: 옛 인재 번호(1부터)를 S.seq 새 번호로, 번호를 담은 필드 전부 치환. 대표 0·빈 칸·문자열 모양 유지. 두 번째는 아무것도 안 함 ----
  { const mk = () => ({ seq: 100, pool: [{ id: 0, leader: true }, { id: 1 }, { id: 2, talk: [{ ref: { pid: 1 } }] }], outs: [{ id: 55 }], figs: [{ id: 56 }], gone: [], tal: { cands: [{ id: 3 }] },
      posts: { sup: 1, sec: '2', flr: '' }, pledges: [1, 2], prList: [2, 1], president: { pid: 2, cab: { a: 1, b: '' } }, byes: [{ mine: { pid: 1 } }], inc: [{ pid: 2 }, { fid: 56 }],
      cases: [{ acc: { pid: 1, key: 'p2' }, pen: { pid: 2 } }], queue: [{ pid: 1 }], later: [{ q: { pid: 2 } }], nid: 4,
      camps: { c: { reg: { dist: { x: [{ id: 1 }] }, gov: { y: { id: 2 } }, pr: [{ id: 1 }], cand: { id: 0 } }, draft: { reg: { z: { ids: [1, 2], cand: 2, strat: 1 }, w: { strat: 2 } }, prIds: [2], cand: 1 } } } });
    const o = mk(); uidMigrate(o);
    const [p1, p2, p3] = [o.pool[1].id, o.pool[2].id, o.tal.cands[0].id];
    eq([p1, p2, p3, o.seq], [101, 102, 103, 103]); assert.strictEqual(o.pool[0].id, 0); assert(o.uidv === 1 && !('nid' in o));
    eq(o.posts, { sup: p1, sec: String(p2), flr: '' }); eq(o.pledges, [p1, p2]); eq(o.prList, [p2, p1]);
    assert.strictEqual(o.president.pid, p2); eq(o.president.cab, { a: p1, b: '' }); assert.strictEqual(o.byes[0].mine.pid, p1);
    assert.strictEqual(o.inc[0].pid, p2); assert.strictEqual(o.inc[1].fid, 56); // 명부(fid)·원외·명부 번호는 안 바뀜
    eq(o.cases[0], { acc: { pid: p1, key: 'p' + p2 }, pen: { pid: p2 } }); assert.strictEqual(o.queue[0].pid, p1); assert.strictEqual(o.later[0].q.pid, p2);
    assert.strictEqual(o.pool[2].talk[0].ref.pid, p1);
    const c = o.camps.c; assert.strictEqual(c.reg.dist.x[0].id, p1); assert.strictEqual(c.reg.gov.y.id, p2); assert.strictEqual(c.reg.pr[0].id, p1); assert.strictEqual(c.reg.cand.id, 0);
    eq(c.draft.reg.z, { ids: [p1, p2], cand: p2 }); eq(c.draft.reg.w, { ids: [p2] }); eq(c.draft.prIds, [p2]); assert.strictEqual(c.draft.cand, p1);
    const s = JSON.stringify(o); uidMigrate(o); assert.strictEqual(JSON.stringify(o), s); } // 한 번 더 해도 같음

  // ---- (c-3a) inflateRefs: 대통령 pid·사건 벌금 pen.pid·예약 이벤트 fid/pid → person(인물 기록에 있는 번호만), 내각은 우리 인재풀만. hydrate는 Person 참조로 잇고 저장은 uid ----
  { const o = { people: [{ uid: 0, box: 'pool' }, { uid: 1, box: 'pool' }, { uid: 2, box: 'figs' }, { uid: 3, box: 'gone' }], president: { pid: 1, cab: { a: 1, b: 2, c: 99 } }, cases: [{ pen: { pid: 1 } }, { pen: { pid: 77 } }, {}],
      queue: [{ ev: 'scandal', pid: 1 }, { ev: 'x', pid: 99 }], later: [{ d: 1, q: { ev: 'caseFinal', fid: 2, pid: null } }, { d: 2, q: { ev: 'caseFinal', fid: null, pid: 1 } }, { d: 3, q: { ev: 'exPres', pid: null } }, { d: 4, q: { ev: 'caseFinal', fid: 3 } }] };
    ctx.Legacy.make().inflateRefs(o);
    eq(o.president, { cab: { a: 1 }, person: 1 }); eq(o.cases.map(c => c.pen), [{ person: 1 }, {}, undefined]);
    eq(o.queue, [{ ev: 'scandal', person: 1 }, { ev: 'x' }]); eq(o.later.map(x => x.q.person), [2, 1, undefined, 3]); assert(o.later.every(x => !('fid' in x.q) && !('pid' in x.q)));
    ctx.Legacy.make().foldPowers(o); assert(!('president' in o) && o.presidency.person === 1 && Array.isArray(o.presidency.vetoWait));
    const h = VSF.hydrate(JSON.parse(JSON.stringify(o))), p1 = h.people.get(1);
    assert(h.presidency instanceof G('Presidency') && h.assembly instanceof G('Assembly') && h.presidency.person === p1 && h.presidency.cab.a === p1 && h.queue[0].person === p1 && h.cases[0].pen.person === p1 && h.later[0].q.person === h.people.get(2) && h.later[3].q.person === h.people.get(3));
    h.people.delete(2); const j = JSON.parse(VSF.stringify(h)); assert(!('person' in j.later[0].q) && j.later[1].q.person === 1 && j.presidency.person === 1 && j.queue[0].person === 1); // 떠난 사람의 참조는 저장에서 빠짐
  }

  // ---- (c-3b) refsToPool: 공약·비례 명부는 우리 인재풀 번호만 숫자로 남김 ----
  { const o = { pool: [{ id: 0 }, { id: 5 }], pledges: [5, '5', 9, ''], prList: ['5', null, 0] }; refsToPool(o); eq(o.pledges, [5, 5]); eq(o.prList, [5, 0]); const e = { pool: [] }; refsToPool(e); assert(!('pledges' in e)); }

  // ---- (a)(b)(c-4) save/의 옛 저장 전부: 불러오기 → 불변식 → 직렬화 왕복 ----
  const dir = path.join(__dirname, 'save'); let n = 0, extra = 0; const cov = { cases: {}, bills: {}, accP: 0, sp: 0, veto: 0, vb: 0, rv: 0, dist: 0, accO: 0, accY: 0, accG: 0 };
    for (const [dir, d, f] of saveFiles()) {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); if (!SF.detect(raw)) continue;
    const o = SF.detect(raw) >= 3 ? SF.shape(raw) : toV3(raw), P = o.people, ids = new Map(); // 게임이 새로 쓴 v3 저장은 변환 없이 같은 불변식만 봄
    for (const c of Object.values(o.camps || {})) if (c.type === 'nat' && c.rv) assert(c.rvp, '옛 저장의 비례 명부(rvp)를 legacy.js가 채움');
    // 인물: v3 기록 한 배열(people)에만 있고 옛 상자 배열은 남지 않음, 번호(uid)는 유한수·유일, 상자 이름은 정해진 것
    assert(Array.isArray(P) && !o.pool && !o.figs && !o.outs && !o.gone && !o.mps && !o.fpool && !o.nid && o.uidv === 1 && o.v >= 3, f);
    for (const p of P) { assert(Number.isFinite(p.uid), `${f} 번호 ${p.uid}`); assert(!ids.has(p.uid), `${f} 번호 겹침 ${p.uid}`); ids.set(p.uid, p); assert(/^(pool|figs|outs|gone|govs|fp:.+)$/.test(p.box), `${f} 상자 ${p.box}`);
      assert(!('id' in p) && !('pos' in p) && !('neg' in p) && !('rel' in p) && !('talk' in p), `${f} 평평한 칸이 남음 ${p.uid}`); // 직책은 post, 교섭은 negotiation으로 묶임
      assert(!p.post || typeof p.post.kind === 'string', `${f} post ${p.uid}`); assert(!p.negotiation || typeof p.negotiation === 'object', f); }
    assert(P.some(p => p.uid === 0 && p.dpost?.k === 'lead' && p.dpost.p === 'P' && p.box === 'pool'), `${f} 대표`); assert.strictEqual(P.filter(p => p.uid === 0).length, 1, f);
    for (const p of P) if (p.box.startsWith('fp:')) assert(p.box === 'fp:' + p.party && p.post.kind === 'fpool' && o.pooled?.[p.party], `${f} 인재풀 사람`);
    for (const id in o.pooled || {}) assert.strictEqual(o.pooled[id], 1, f);
    // 지역: 지역마다 기록 하나(R 순서), 옛 지역 맵 열두 개는 남지 않음. 값 모양은 Region.fresh가 보장
    assert(Object.keys(o.regions).join() === G('regionList').map(r => r.k).join(), `${f} 지역 기록`);
    for (const m of ['members', 'chapters', 'lean', 'gov', 'ops', 'rgov', 'pgov', 'gact', 'autoK', 'rseen', 'ralert', 'fac']) assert(!(m in o), `${f} 옛 지역 맵 ${m}`);
    // 정당: 정당마다 기록 하나(우리 당·기본 4당·무소속은 항상), 옛 정당별 맵은 남지 않음
    for (const m of ['party', 'fame', 'seats', 'rel', 'lastVotes', 'rfame', 'rtr', 'rwr', 'rtier', 'rx', 'xp', 'rtrust', 'rsup']) assert(!Object.keys(o).includes(m), `${f} 옛 정당 맵 ${m}`);
    for (const id of ['P', 'A', 'B', 'C', 'D', 'O']) assert(o.parties[id], `${f} 정당 ${id}`);
    for (const id in o.parties) { const p = o.parties[id]; assert(typeof p.name === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color), `${f} ${id} 이름·색`); assert(id === 'O' || Object.keys(p.trust).length === G('regionList').length, `${f} ${id} 신뢰도`); assert(Object.keys(p.sup).length === G('regionList').length, `${f} ${id} 지지율`); }
    for (const k in o.regions) { const r = o.regions[k]; assert(Number.isFinite(r.members) && Number.isFinite(r.lean), `${f} ${k} 당원·성향`); assert(!('chapter' in r) || r.chapter === true, f); assert(!('auto' in r) || r.auto === true, f);
      assert(!('rgov' in r) && !('pgov' in r) && !('lgName' in r) && !('lgPgov' in r), `${f} ${k} 옛 지사 칸이 남음`);
      assert(r.govParty ? (r.ops === null || Number.isFinite(r.ops)) : !('ops' in r), `${f} ${k} 행정 지지도는 단체장이 있는 지역만(어느 당이든)`);
      if (r.govParty === 'P') assert(r.chief !== undefined, `${f} ${k} 우리 당 지사 인물`);
      if (r.chief !== undefined) { const c = ids.get(r.chief); assert(c && r.govParty, `${f} ${k} chief는 인물 기록 uid`); assert(r.govParty === 'P' ? (c.box === 'pool' || c.box === 'govs') && c.post?.kind === 'gov' && c.post.k === k : c.box === 'figs' && c.party === r.govParty, `${f} ${k} chief 상자·당`); } }
    // 번호표: S.seq는 인물·표결·선거 결과·법안·고발 번호 어느 것보다 작지 않음(작으면 새로 받는 번호가 기존 것과 겹침)
    const mx = Math.max(...P.map(p => p.uid), ...o.assembly.votes.map(v => v.id), ...o.results.map(r => r.id), ...o.assembly.bills.map(x => x.id), ...o.cases.map(x => x.id));
    assert(Number.isFinite(o.seq) && o.seq >= mx, `${f} seq ${o.seq} < ${mx}`);
    // 참조 번호: 당직·공약·대통령·내각·재보선·고발·예약 이벤트가 가리키는 우리 인재는 살아 있음(빈 칸 ''·null은 비어 있는 자리)
    const pool = new Set(P.filter(p => p.box === 'pool').map(p => p.uid)), ok = (v, set, what) => { if (v === '' || v == null) return; assert(set.has(+v), `${f} ${what} ${v}`); };
    for (const r of P) if (r.dpost?.p === 'P' && r.dpost.k !== 'lead' && r.dpost.k !== 'adv') ok(r.uid, pool, '당직 ' + r.dpost.k); // 당직은 인물이 가짐(우리 인재풀 사람만)
    for (const v of o.pledges || []) ok(v, pool, '공약'); for (const v of o.prList || []) assert(Number.isInteger(v) && pool.has(v), `${f} prList ${v}`); // 공약·비례 명부는 우리 인재풀 번호만(숫자)
    for (const v of o.assembly.audQ || []) assert(Number.isInteger(v) && pool.has(v), `${f} audQ ${v}`);
    for (const k of ['bills', 'rdone', 'blun', 'audW', 'audQ', 'audT', 'billOff', 'billSide', 'voteOff', 'billNew', 'president', 'vetoAuto']) assert(!(k in o), `${f} 최상위에 옛 칸 ${k}`); // 국회·청와대 상태는 o.assembly·o.presidency 안으로
    assert(!('pid' in o.presidency), `${f} 대통령 pid 칸이 남음`); ok(o.presidency.person, ids, '대통령 번호'); for (const k in o.presidency.cab || {}) { assert(pool.has(o.presidency.cab[k]), `${f} 내각 ${k}`); }
    for (const k in o.presidency.rcab || {}) assert(ids.get(o.presidency.rcab[k])?.box === 'figs', `${f} 다른 당 내각 ${k}`); ok(o.presidency.xpm, ids, '협치 총리'); assert(o.presidency.xpm == null || ids.get(o.presidency.xpm).box === 'figs', f);
    assert(Array.isArray(o.presidency.vetoWait) && !o.queue.some(q => q.ev === 'veto' && 'b' in q) && !(o.later || []).some(x => "yes" in x.q), f);
    const evs = [...(o.queue || []), ...(o.later || []).map(x => x.q)]; for (const q of evs) { assert(!('pid' in q) && !('fid' in q), `${f} 예약 이벤트에 옛 번호 칸 ${q.ev}`); ok(q.person, ids, '예약 이벤트'); }
    for (const c of o.cases) { assert(!c.pen || !('pid' in c.pen), `${f} 사건 pen.pid`); ok(c.pen?.person, ids, '사건 벌금 대상'); }
    for (const x of o.inc || []) { assert(!('pid' in x) && !('fid' in x), `${f} 사건에 옛 번호 칸`); if ('person' in x) { assert(/^(figs|pool)$/.test(ids.get(x.person)?.box), `${f} 사건 주인공 ${x.person}`); cov.inc = (cov.inc || 0) + 1; } }
    for (const r of P) { assert(!('fid' in r), `${f} 인물 기록에 옛 fid ${r.uid}`); if ('was' in r) { assert(ids.has(r.was) && r.was !== r.uid, `${f} was ${r.was}`); cov.was = (cov.was || 0) + 1; } }
    for (const r of P) for (const t of r.negotiation?.talk || []) if (t.ref) { assert(!('pid' in t.ref) && !('fid' in t.ref), `${f} 대화 출처에 옛 번호 칸`); if ('person' in t.ref) { assert(ids.has(t.ref.person), `${f} 대화 출처 ${t.ref.person}`); cov.tref = (cov.tref || 0) + 1; } }
    for (const b of o.byes || []) if (b.mine) { assert(!('pid' in b.mine), `${f} 보궐 mine.pid`); ok(b.mine.person, pool, '보궐 우리 후보'); }
    // 다른 당 공천 자리(rv·rvp·rivals·보궐 b.c): 옛 fid 칸이 없고, 사람(person)은 인물 기록 명부(figs)의 번호
    const slotsOf = x => [...Object.values(x.rv || {}).flatMap(sl => Object.values(sl)), ...Object.values(x.rvp || {}).flat(), ...Object.values(x.rivals || {}), ...Object.values(x.c || {})];
    for (const x of [...Object.values(o.camps || {}), ...(o.byes || [])]) for (const sl of slotsOf(x)) { assert(!('fid' in sl), `${f} 공천 자리에 옛 fid`); if ('person' in sl) { assert(Number.isInteger(sl.person) && ids.get(sl.person)?.box === 'figs', `${f} 공천 자리 person ${sl.person}`); cov.slot = (cov.slot || 0) + 1; } }
    // 저장소: hydrate하면 uid → Person Map. who는 pool·figs·outs 사람을 같은 객체로 돌려주고, gone·인재풀은 못 찾음. 상자별 목록은 그 Map의 부분
    const h = VSF.hydrate(SF.up4(clone(o)));
    assert(isMap(h.people) && h.people.size === P.length, f);
    withS(h, () => {
      for (const k in o.regions) { const g = h.regions[k], RK = G('regionByKey'); assert(g instanceof G('Region') && g !== RK[k] && Object.getPrototypeOf(g) === RK[k] && G('region')(k) === g, `${f} 지역 인스턴스 ${k}`);
        assert.strictEqual(RK[k].members, g.members, f); assert.strictEqual(RK[k].leanNow, g.leanNow, f); } // 정적 인스턴스(R)에서 읽어도 이번 게임의 값
      for (const r of P) { const p = h.people.get(r.uid); assert(p instanceof Person && p.id === r.uid && p.box === r.box, `${f} Person ${r.uid}`);
        if (/^(pool|figs|outs)$/.test(p.box)) assert.strictEqual(personOfUid(p.id), p, `${f} personOfUid ${p.id}`); else assert.strictEqual(personOfUid(p.id), undefined, `${f} personOfUid(${p.box}) ${p.id}`); }
      assert.strictEqual(poolList().length + figList().length + outList().length + P.filter(p => /^(gone|fp:)/.test(p.box)).length, P.length, f);
      assert(mpList().every(m => m.neg && /^(figs|gone)$/.test(m.box)), f);
      for (const p of poolList()) assert.strictEqual(G('person')(p.id), p, f); for (const p of figList()) assert.strictEqual(G('figureById')(p.id), p, f);
      for (const x of Object.values(h.elections)) for (const sl of x.slates ? [...Object.values(x.slates).flatMap(m => Object.entries(m)), ...Object.entries(x.lists || {}).flatMap(([id, a]) => a.map(y => [id, y]))].filter(e => e[0] !== 'P').map(e => e[1]) : slotsOf(x)) if ('person' in sl) assert(sl.person instanceof Person && G('figureById')(sl.person) === sl.person, `${f} 공천 자리 참조`); // 같은 객체(명부 소속은 참조 동일성)
      for (const p of h.people.values()) for (const t of p.talk || []) if ('ab' in t) { assert(typeof t.ab === 'string' || (t.ab instanceof Person && h.people.get(t.ab.id) === t.ab), `${f} 인물평 대상 참조`); cov.ab = (cov.ab || 0) + 1; } // 대통령 직 키는 문자열, 사람은 같은 객체
      for (const x of h.stand || []) { assert(!('fid' in x), `${f} 입장 대기에 옛 fid`); if ('person' in x) { assert(x.person instanceof Person && h.people.get(x.person.id) === x.person && x.person.box === 'figs', `${f} 입장 대기 발표자 참조`); cov.st = (cov.st || 0) + 1; } }

      // 인물 칸은 Person 참조(같은 객체)
      const hp = h.presidency; if ('person' in o.presidency) assert.strictEqual(hp.person, h.people.get(o.presidency.person), `${f} 대통령 참조`); else assert(!hp.person, f);
      for (const k in o.presidency.cab || {}) assert.strictEqual(hp.cab[k], h.people.get(o.presidency.cab[k]), `${f} 내각 참조 ${k}`);
      { const mins = h.people.size && [...h.people.values()].filter(p => p.box === 'figs' && p.pos === 'min'); if (hp.party !== 'P') assert.strictEqual(mins.length, Object.keys(o.presidency.rcab || {}).length, `${f} 다른 당 장관은 내각 자리만큼(옛 장관을 두고 새로 뽑지 않음)`); }
      for (const k in o.presidency.rcab || {}) assert.strictEqual(hp.rcab[k], h.people.get(o.presidency.rcab[k]), `${f} 다른 당 내각 참조 ${k}`); assert.strictEqual(hp.xpm, o.presidency.xpm == null ? undefined : h.people.get(o.presidency.xpm), f);
      [...h.queue, ...h.later.map(x => x.q)].forEach((q, i) => { const r = evs[i]; if ('person' in r) assert.strictEqual(q.person, h.people.get(r.person), `${f} 예약 이벤트 참조`); else assert(!('person' in q), f); });
      for (const r of P) if (r.dpost) assert.strictEqual(JSON.stringify(h.people.get(r.uid).dpost), JSON.stringify(r.dpost), `${f} 당직 칸 ${r.uid}`); // 당직 칸은 인물 기록을 그대로 따라감(같은 객체)
      for (const id in o.parties) assert(!('posts' in (o.parties[id].rx || {})) && !('lead' in (o.parties[id].rx || {})), `${f} 옛 당직 칸(rx.posts·rx.lead)이 남음 ${id}`);
      h.assembly.audQ.forEach((p, i) => assert.strictEqual(p, h.people.get(o.assembly.audQ[i]), `${f} audQ 참조`));
    });
    // 공천: 선거구는 자리 색인이 아니라 번호(District.id). 총선 rv·db는 선거구 번호 키, 지방선거는 지역 키, 등록한 지역구 후보는 district 번호를 가진 목록
    { const DIST = G('DIST'), RK = G('regionByKey');
      for (const [ck, c] of Object.entries(o.camps || {})) {
        if (c.rv && c.type !== 'pres') { const ks = Object.keys(c.rv); assert(ks.length === (c.type === 'nat' ? 254 : 16) && ks.every(x => c.type === 'nat' ? DIST[x] : RK[x]) && Object.values(c.rv).every(s => s && !Array.isArray(s) && s.A && s.B), `${f} ${ck} 공천 자리`); cov.rv++; }
        for (const x of Object.keys(c.db || {})) assert(/^\d+$/.test(x) ? c.type === 'nat' && DIST[x] : c.type === 'gov' ? RK[x] : x === 'pres', `${f} ${ck} 득표력 자리 ${x}`);
        if (c.type === 'nat' && c.draft) for (const [k, x] of Object.entries(c.draft.reg)) { const hx = h.elections[ck]; // 저장은 선거구 번호, hydrate하면 선거구 객체
          assert(!('ids' in x) && x.slots.every(s => Number.isInteger(s.district) && DIST[s.district].k === k && (s.person === null || Number.isInteger(s.person)) && !('id' in s)) && new Set(x.slots.map(s => s.district)).size === x.slots.length, `${f} ${ck} 초안 ${k} 자리`);
          assert(hx.plan.n[k] === x.n && hx.plan.tier[k] === x.spend && !('draft' in hx), `${f} ${ck} 초안 ${k} 계획`);
          if (!hx.filings.P) assert(x.slots.every(s => { const y = hx.slates[s.district].P; return y.state === 'draft' && y.district === DIST[s.district] && (s.person === null || (y.person instanceof Person && y.person.id === s.person && h.people.get(s.person) === y.person && y.person.box === 'pool')); }), `${f} ${ck} 초안 ${k} 선거구·인물 참조`);
          cov.slots = (cov.slots || 0) + x.slots.length; }
        if (c.reg) { const uids = new Set(P.map(p => p.uid)), ents = r => [...(r.dist || []), ...Object.values(r.gov || {}), ...(r.pr || []), ...(r.cand ? [r.cand] : [])], hr = G('Election').mine(h.elections[ck]); // 등록 후보 기록: 옛 id 없음, person은 인물 기록의 번호(변환 출력)·같은 Person(hydrate)
          ents(c.reg).forEach((x, i) => { assert(!('id' in x) && (!('person' in x) || uids.has(x.person)), `${f} ${ck} 등록 후보 기록`); const y = hr[i]; assert(('person' in x) === ('person' in y) && (!('person' in x) || (y.person instanceof Person && y.person.id === x.person && h.people.get(x.person) === y.person)), `${f} ${ck} 등록 후보 참조`); cov.regP = (cov.regP || 0) + ('person' in x ? 1 : 0); }); }
        if (c.draft) { const hx = h.elections[ck], filed = !!hx.filings.P, pool = p => p instanceof Person && h.people.get(p.id) === p && p.box === 'pool'; // 초안의 사람 칸은 번호(저장)·우리 인재풀 Person 참조(hydrate), 빈 자리 null
          const same = (key, id) => { assert(id === null || Number.isInteger(id), `${f} ${ck} 초안 ${key} 후보`); if (!filed) { const y = hx.slates[key].P; assert(y.state === 'draft' && (y.person === null || pool(y.person)), `${f} ${ck} 초안 ${key} 후보 참조`); } };
          if (c.type === 'nat') { assert(!('prIds' in c.draft) && c.draft.pr.every(Number.isInteger) && (hx.lists.P || []).every(y => filed || pool(y.person)), `${f} ${ck} 초안 비례 명부`); cov.draftPr = (cov.draftPr || 0) + (filed ? c.draft.pr.length : (hx.lists.P || []).length); }
          else if (c.type === 'gov') for (const [k, x] of Object.entries(c.draft.reg)) { assert(!!hx.plan.run[k] === !!x.run, `${f} ${ck} 초안 ${k} 출마`); if (x.run) same(k, x.cand); }
          else same('pres', c.draft.cand); }
        if (c.reg && 'dist' in c.reg) { assert(Array.isArray(c.reg.dist) && c.reg.dist.every(x => typeof x.district === 'number'), `${f} ${ck} 변환 출력의 선거구는 번호 그대로(객체 아님)`); const dd = JSON.parse(JSON.stringify(c.reg.dist)); assert(Array.isArray(dd) && dd.every(x => Number.isInteger(x.district) && DIST[x.district]) && new Set(dd.map(x => x.district)).size === dd.length, `${f} ${ck} 지역구 후보`); cov.dist += dd.length; } // 선거구 객체는 JSON에서 번호로
      } }
    // 사건·법안: v3 기록은 kind를 갖고 옛 번호 칸(acc.fid·acc.pid)이 없음. 고발 대상 acc.person·발의 의원 sponsor는 인물 기록(uid)을 가리킴. 거부권 대기 큐의 법안도 같음
    const CK = { acc: 'AccCase', smear: 'SmearCase', suit: 'SuitCase', probe: 'ProbeCase' }, BK = { our: 'OurBill', rival: 'RivalBill' }, qb = o.presidency.vetoWait.map(w => w.b);
    for (const c of o.cases) { assert(CK[c.kind], `${f} 사건 종류 ${c.kind}`); assert.strictEqual(c.kind === 'acc', !!c.acc, f); if (c.acc) { assert(!('fid' in c.acc) && !('pid' in c.acc), `${f} 고발 대상 옛 번호`); assert(!('key' in c.acc), `${f} 고발 창 대상 키가 남음`); if ('person' in c.acc) assert(ids.has(c.acc.person), `${f} 고발 대상 ${c.acc.person}`); if ('party' in c.acc) { assert(o.parties[c.acc.party] && c.acc.party !== 'P' && !('person' in c.acc), `${f} 고발 대상 정당`); cov.accY++; } cov.accO += +(ids.get(c.acc.person)?.box === 'outs'); cov.accG += +(ids.get(c.acc.person)?.box === 'govs'); } cov.cases[c.kind] = (cov.cases[c.kind] || 0) + 1; cov.accP += +!!c.acc?.person; }
    for (const b of [...o.assembly.bills, ...qb]) { assert(BK[b.kind], `${f} 법안 종류 ${b.kind}`); assert.strictEqual(b.kind === 'rival', !!b.by, f); if ('sponsor' in b) { assert(b.kind === 'rival' && ids.has(b.sponsor) && ids.get(b.sponsor).name === b.mp, `${f} 발의 의원 ${b.sponsor}`); cov.sp++; } cov.bills[b.kind] = (cov.bills[b.kind] || 0) + 1; }
    cov.veto += qb.length; for (const v of o.assembly.votes) if ('bill' in v) { assert([...o.assembly.bills, ...qb].some(b => b.id === v.bill), `${f} 표결 기록의 법안 ${v.bill}`); cov.vb++; }
    withS(h, () => { for (const c of Object.values(h.elections)) assert(G('Election').dists(c).every(x => x.district === G('DIST')[x.district.id]), `${f} 지역구 후보의 선거구 객체`); }); // hydrate: 후보의 선거구 번호 → 선거구 객체
    withS(h, () => { // hydrate: 종류마다 클래스, 참조는 같은 객체
      h.cases.forEach((c, i) => { assert(c instanceof G(CK[o.cases[i].kind]) && !Object.hasOwn(c, 'kind') && c.id === o.cases[i].id, `${f} 사건 인스턴스`); if ('person' in (o.cases[i].acc || {})) assert.strictEqual(c.acc.person, h.people.get(o.cases[i].acc.person), `${f} 고발 대상 참조`); });
      const hq = h.presidency.vetoWait.map(w => w.b), hb = [...h.assembly.bills, ...hq];
      [...o.assembly.bills, ...qb].forEach((b, i) => { assert(hb[i] instanceof G(BK[b.kind]), `${f} 법안 인스턴스`); if ('sponsor' in b) assert.strictEqual(hb[i].sponsor, h.people.get(b.sponsor), `${f} 발의 의원 참조`); else assert(!('sponsor' in hb[i]), f); });
      h.assembly.votes.forEach((v, i) => { if ('bill' in o.assembly.votes[i]) assert(hb.includes(v.bill) && v.bill.id === o.assembly.votes[i].bill, `${f} 표결 기록의 법안 참조`); else assert(!('bill' in v), f); });
    });
    // 변환한 v3를 저장(JSON.stringify) → 불러오기는 변환 없이 곧바로(v3): 같은 JSON이 그대로 돌아옴
    // 옛 최상위 결속 칸(unity·runi·splitT·다른 당 rx.thr)은 첫 불러오기에서 당 기록으로 옮겨짐 → 옮긴 뒤의 저장이 같은 JSON으로 돌아오는지 봄
    const s1 = VSF.stringify(restore(JSON.parse(JSON.stringify(o)))), s2 = VSF.stringify(restore(JSON.parse(s1))); assert.strictEqual(s2, s1, `${f} v3 왕복이 같지 않음`); extra++;
    // pack ↔ unpack 왕복(상자별 순서)
    // (v3 기록을 평평한 옛 모양으로 되돌려 풀었다 묶어도 상자별 순서·내용이 같음)
    const o3 = clone(o), by = (x, k) => x.people.filter(p => p.box === k).map(p => p.uid); o3.people = o3.people.map(SF.personFlat); unpackPeople(o3); packPeople(o3);
    for (const k of new Set(P.map(p => p.box))) eq(by(o3, k), by(o, k), `${f} ${k} 순서`);
    // 게임이 쓴 v3 저장은 상자끼리 섞여 있을 수 있어(새로 들어온 인물이 끝에 붙음) 전체 순서 대신 상자별 기록을 비교
    for (const k of new Set(P.map(p => p.box))) eq(o3.people.filter(p => p.box === k), o.people.filter(p => p.box === k), `${f} ${k} 풀었다 묶음`);
    eq(o3.people.length, o.people.length, `${f} 풀었다 묶음 수`); n++; }
  // ---- 선거 칸 형식 3 → 4(up4): 옛 표시·b 없는 보궐·여러 번 불러도 같음·모르는 칸 보존 ----
  { const o = { camps: { pres1: { key: 'pres1', type: 'pres', unified: true, unifyAsked: true, extra: 1, boost: { nat: 0.1, reg: {} }, rn: { C: 0.02 }, db: { pres: { P: 0.01 } } } }, byes: [{ id: 7, kind: 'mp', k: 'seoul', on: 1, c: { A: { at: 1 } }, mine: { person: 0, name: 'x', dep: 1, cost: 2, idx: 1 } }] };
    const v = SF.up4(clone(o)), c = v.elections.pres1, b = v.elections.bye7;
    assert(!('camps' in v) && !('byes' in v) && v.v === 4 && c.unified === 'C' && c.extra === 1); assert.deepStrictEqual(c.uniAsk, ['C']); assert.deepStrictEqual(c.fx, { P: { nat: 0.1, region: {}, race: { pres: 0.01 } }, C: { nat: 0.02 } });
    assert.deepStrictEqual(b, { type: 'bye', id: 7, kind: 'mp', k: 'seoul', on: 1, slates: { seoul: { A: { at: 1 }, P: { person: 0, name: 'x', dep: 1, tier: 1 } } }, filings: { P: { cost: 2 } } }); assert.deepStrictEqual(SF.up4(clone(v)), v); }
  { const o = { v: 4, elections: { g: { key: 'g', type: 'gov', slates: { seoul: { A: { person: 1 } } }, lists: {}, filings: {}, draft: { reg: { seoul: { run: true, cand: 7, spend: 2 }, busan: { run: false, cand: null, spend: 0 } } } }, n: { key: 'n', type: 'nat', slates: {}, lists: {}, filings: { P: { races: [] } }, draft: { reg: { seoul: { n: 1, spend: 2, slots: [{ district: 3, person: 7 }] } }, prN: 4, pr: [7] } } } };
    const v = SF.up4(clone(o)), { g, n } = v.elections;
    assert(!('draft' in g) && !('draft' in n)); assert.deepStrictEqual(g.plan, { tier: { seoul: 2, busan: 0 }, run: { seoul: true } }); assert.deepStrictEqual(g.slates.seoul, { A: { person: 1 }, P: { state: 'draft', person: 7 } });
    assert.deepStrictEqual(n.plan, { n: { seoul: 1 }, tier: { seoul: 2 }, prN: 4 }); assert.deepStrictEqual([n.slates, n.lists], [{}, {}], '등록한 선거는 계획만'); assert.deepStrictEqual(SF.up4(clone(v)), v); }
  // v3 모양(slates 없음) 본선거가 elections에만 있어도 변환하고, 보궐(slates 없음)·v4 선거는 그대로 둠
  { const o = { v: 3, elections: { pres9: { key: 'pres9', type: 'pres', unified: true, rv: undefined, rivals: { C: { at: 1 } } }, bye3: { type: 'bye', id: 3, kind: 'mp', k: 'seoul' }, nat1: { key: 'nat1', type: 'nat', slates: { 5: { A: { at: 1 } } }, lists: {}, filings: {}, fx: { P: { nat: 0, region: {} } } } } };
    const v = SF.up4(clone(o)), { pres9, bye3, nat1 } = v.elections;
    assert.strictEqual(v.v, 4); assert.deepStrictEqual(pres9.slates, { pres: { C: { at: 1 } } }); assert.strictEqual(pres9.unified, 'C'); assert('fx' in pres9);
    assert.deepStrictEqual(bye3, o.elections.bye3, '보궐은 그대로'); assert.deepStrictEqual(nat1, o.elections.nat1, 'v4 선거는 그대로'); assert.deepStrictEqual(SF.up4(clone(v)), v); }
  // ---- 직렬화·복원 층: 등록한 클래스가 있어도 저장 JSON은 그대로(왕복), hydrate는 등록된 키만 바꿈 ----
  { const raw = { v: 2, party: {}, pledges: [1, 2], probe: { sup: 1 }, x: 1 }, s0 = JSON.stringify(raw);
    assert.strictEqual(SF.hydrate(clone(raw)).pledges.length, 2); assert.strictEqual(SF.stringify(SF.hydrate(clone(raw))), s0); // 등록 없음: 아무 일도 안 함
    class Posts { constructor(o) { Object.assign(this, o); } toJSON() { return { ...this }; } }
    let linked = 0; SF.register('probe', v => new Posts(v), S => { linked++; assert(S.probe instanceof Posts); }); // link는 build가 모두 끝난 뒤 한 번
    try { const h = SF.hydrate(clone(raw)); assert(h.probe instanceof Posts && !(h.pledges instanceof Posts) && linked === 1); assert.strictEqual(SF.stringify(h), s0);
      assert.strictEqual(SF.stringify(SF.hydrate(JSON.parse(SF.stringify(h)))), s0); // 인스턴스 → 저장 → 복원 → 저장이 같음
      const no = clone(raw); delete no.probe; assert(!('probe' in SF.hydrate(no))); // 없는 키는 안 만듦
    } finally { delete SF.REG.probe; } }
  // restore(옛 형식이면 변환 + wire + hydrate)와 SF.stringify를 save/ 전체에 대해: 옛 저장 → v3 → 저장 → 다시 불러오기가 같은 JSON. 그 불러오기(v3)는 legacy.js를 안 거침
  { let m = 0, solo0 = 0; const T = ctx.Legacy.toV3, noLegacy = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
    try {
      for (const [dir, d, f] of saveFiles()) {
        const raw = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')), v = SF.detect(raw); if (!v) continue;
        if (v >= 3) { ctx.Legacy.toV3 = noLegacy; const a = VSF.stringify(restore(clone(raw))), b = VSF.stringify(restore(JSON.parse(a))); ctx.Legacy.toV3 = T; assert.strictEqual(b, a, `${f} v3 저장 재로딩`); continue; } // 현재 형식 저장: legacy.js 없이 읽고 왕복이 같음
        const h0 = restore(clone(raw)), s1 = VSF.stringify(h0); assert.strictEqual(JSON.parse(s1).v, 4, f); // 옛 형식은 변환기(v3)와 up4를 거쳐 v4로
        // JSON 직렬화 없이 곧바로 읽은 지역구 후보 수 == 저장 JSON의 수 (변환 결과의 선거구 참조가 hydrate에서 버려지지 않음)
        for (const [ck, c] of Object.entries(h0.elections)) if (c.type === 'nat' && c.filings.P) assert.strictEqual(G('Election').dists(c).length, JSON.parse(s1).elections[ck].filings.P.races.length, `${f} ${ck} 불러온 지역구 후보 수`);
        ctx.Legacy.toV3 = noLegacy; const s2 = VSF.stringify(restore(JSON.parse(s1))), s3 = VSF.stringify(restore(JSON.parse(s2))); ctx.Legacy.toV3 = T; // v3는 곧바로
        assert.strictEqual(s2, s1, `${f} v3 재로딩`); assert.strictEqual(s3, s1, `${f} v3 재로딩 두 번째`);
        // 게임(index.html) 없이 node에서 require한 legacy.js만으로 바꾼 v3 == 게임 불러오기 경로(restore)가 바꾼 v3. 난수는 같은 순서로 나오게 하나로 맞춤
        { let q = 99; const rng = () => (q = (q * 1664525 + 1013904223) % 4294967296) / 4294967296, M0 = Math.random; ctx.__rng = rng;
          try { q = 99; vm.runInContext('Math.random = __rng', ctx); const g1 = VSF.stringify(restore(clone(raw))); // 게임 경로
            q = 99; Math.random = rng; const solo = require('./js/lib/legacy.js').toV3(clone(raw)); assert.strictEqual(solo.v, 4, `${f} 단독 변환`); const g2 = VSF.stringify(restore(solo)); // 단독 변환 뒤 게임이 v3로 읽음
            assert.strictEqual(g2, g1, `${f} 단독 변환 == 게임 경로`); solo0++; } finally { Math.random = M0; } }
        m++; }
      // 새 게임: 곧바로 v3(옛 형식 변환 흔적 없음). 저장 → 재로딩이 같음
      ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
      vm.runInContext('newState(__f)', ctx); const ns = VSF.stringify(G('game')), nj = JSON.parse(ns); vm.runInContext('GameState.replace(null)', ctx);
      assert(nj.v === 4 && SF.detect(nj) === 4 && Array.isArray(nj.people) && nj.people.every(p => p.uid != null && p.box) && !nj.pool && !nj.figs && !nj.outs && nj.uidv === 1 && nj.rosterv === 1, '새 게임 v3');
      ctx.Legacy.toV3 = noLegacy; assert.strictEqual(VSF.stringify(restore(JSON.parse(ns))), ns, '새 게임 재로딩'); ctx.Legacy.toV3 = T;
      assert.strictEqual(solo0, m); console.log(`직렬화·복원 층 ok (save/·test_saves/ ${m}개 + 새 게임, 게임 없이 단독 변환 ${solo0}개 같음)`);
    } finally { ctx.Legacy.toV3 = T; } }
  // 거부권 대기 법안(저장 폴더엔 없음). 옛 → v3 변환: 종류·발의 의원·표결 기록의 법안 번호
  { const o = { people: [{ uid: 5, box: 'figs', party: 'A', name: '가의원' }, { uid: 6, box: 'pool', party: 'P', name: '나의원' }, { uid: 8, box: 'outs', name: '원외' }, { uid: 9, box: 'govs', party: 'P', name: '지사' }], regions: { seoul: { chief: 9 } }, parties: { A: {}, P: {} },
      cases: [{ id: 1, acc: { fid: 5, name: 'x', key: 'f5' } }, { id: 2, mine: true, smear: {} }, { id: 3, mine: true }, { id: 4, acc: { pid: 99, key: 'p99' } }, { id: 7 }, { id: 11, acc: { key: 'o8', name: 'o' } }, { id: 12, acc: { key: 'yA', name: 'A당' } }, { id: 13, acc: { key: 'gseoul', name: '지사' } }, { id: 14, acc: { key: 'pres', pres: true } }],
      bills: [{ id: 1, by: 'A', mp: '가의원' }, { id: 2 }, { id: 8, by: 'A', gov: true, mp: '가의원' }], queue: [{ ev: 'veto', b: { id: 3, by: 'A', mp: '가의원', vid: 9 }, y: 1 }], assembly: { votes: [{ id: 9 }, { id: 10 }] } };
    const L = G('Legacy').make(); L.inflateCases(o); L.inflateBills(o);
    eq(o.cases.map(c => c.kind), ['acc', 'smear', 'suit', 'acc', 'probe', 'acc', 'acc', 'acc', 'acc']); eq(o.cases[0].acc, { name: 'x', person: 5 }); eq(o.cases[3].acc, {}); // 명부에 없는 대상은 스냅숏만, 고발 창의 대상 키(acc.key)는 없어짐
    eq(o.cases[5].acc, { name: 'o', person: 8 }); eq(o.cases[6].acc, { name: 'A당', party: 'A' }); eq(o.cases[7].acc, { name: '지사', person: 9 }); eq(o.cases[8].acc, { pres: true }); // 키 → 인물·정당·대통령 참조
    eq(o.bills.map(b => b.kind), ['rival', 'our', 'rival']); assert.strictEqual(o.bills[0].sponsor, 5); assert(!('sponsor' in o.bills[2]) && !('sponsor' in o.bills[1])); // 정부 법안·우리 법안엔 발의 의원 없음
    assert.strictEqual(o.queue[0].b.kind, 'rival'); assert.strictEqual(o.queue[0].b.sponsor, 5); assert.strictEqual(o.assembly.votes[0].bill, 3); assert(!('bill' in o.assembly.votes[1])); }
  // v3에서 거부권 대기 법안: 큐 안 법안도 인스턴스, 그 표결 기록은 같은 법안 객체를 가리키고, 저장 → 재로딩이 같음. 끝난 법안(큐에서 빠진 뒤)의 표결 기록은 저장에서 법안 참조를 뗌
  { const T0 = ctx.Legacy.toV3, f0 = saveFiles().map(([dir, d, f]) => path.join(dir, d, f)).find(f => JSON.parse(fs.readFileSync(f, 'utf8')).bills?.some(b => b.by && !b.gov && b.mp));
    const j0 = JSON.parse(VSF.stringify(restore(JSON.parse(fs.readFileSync(f0, 'utf8'))))), b = j0.assembly.bills.find(b => b.by && !b.gov && b.mp); j0.assembly.bills = j0.assembly.bills.filter(x => x !== b);
    b.id = ++j0.seq; b.vid = ++j0.seq; j0.assembly.votes.push({ id: b.vid, t: b.t, d: j0.day, by: b.by, gp: 'A', res: '가결', bill: b.id, need: 151, lines: {}, roll: [] }); j0.presidency.vetoWait.push({ b, y: 170 }); j0.queue.push({ ev: 'veto', id: b.id });
    ctx.Legacy.toV3 = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
    try { const h = restore(JSON.parse(JSON.stringify(j0))), q = h.presidency.vetoWait[0], v = h.assembly.votes.at(-1);
      assert(q.b instanceof G('RivalBill') && v.bill === q.b && (!('sponsor' in b) || q.b.sponsor instanceof G('Person')), '거부권 대기 법안');
      const s1 = VSF.stringify(h), j = JSON.parse(s1); assert.strictEqual(j.presidency.vetoWait[0].b.kind, 'rival'); assert.deepStrictEqual(j.queue.find(x => x.ev === 'veto'), { ev: 'veto', id: q.b.id }); assert.strictEqual(j.assembly.votes.at(-1).bill, q.b.id);
      assert.strictEqual(VSF.stringify(restore(JSON.parse(s1))), s1, '거부권 대기 재로딩');
      h.presidency.vetoWait = []; assert(!('bill' in JSON.parse(VSF.stringify(h)).assembly.votes.at(-1)), '끝난 법안의 표결 기록은 법안 참조를 뗌');
    } finally { ctx.Legacy.toV3 = T0; } }
  console.log(`사건·법안 ok (사건 ${JSON.stringify(cov.cases)} 고발 대상 ${cov.accP}, 법안 ${JSON.stringify(cov.bills)} 발의 의원 ${cov.sp}, 거부권 대기 ${cov.veto}, 표결→법안 ${cov.vb}, 공천 자리 ${cov.rv}건 인물 참조 ${cov.slot || 0}건(사건 ${cov.inc || 0}·대화 출처 ${cov.tref || 0}·원외 was ${cov.was || 0}) 지역구 후보 ${cov.dist}명, 초안 자리 ${cov.slots || 0}곳(비례 명부 ${cov.draftPr || 0}명), 등록 후보 인물 참조 ${cov.regP || 0}건, 인물평 대상 ${cov.ab || 0}·입장 대기 발표자 ${cov.st || 0}, 고발 대상 원외 ${cov.accO}·정당 ${cov.accY}·인재풀 밖 지사 ${cov.accG})`);
  // 개발 중간 v3(president·bills가 최상위)도 불러와짐
  { const j = VSF.stringify(restore(JSON.parse(fs.readFileSync(path.join(__dirname, 'test_saves', 'v3', '1_draft.json'), 'utf8')))), mid = JSON.parse(j), { vetoWait, ...president } = mid.presidency;
    mid.v = 3; mid.president = president; delete mid.presidency; mid.bills = mid.assembly.bills; delete mid.assembly.bills;
    const h = JSON.parse(VSF.stringify(restore(mid))); assert.strictEqual(h.presidency.party, president.party); assert.deepStrictEqual(h.assembly.bills, JSON.parse(j).assembly.bills); assert(!('president' in h) && !('bills' in h));
    console.log('개발 중간 v3 ok'); }
  // 저장 공간이 모자라면 옛 키를 지우고 새 키에 씀(안 그러면 다음에 옛 저장으로 되돌아감)
  assert.strictEqual(vm.runInContext(`(() => { const real = localStorage, m = new Map([[OLD_SAVE_KEYS[0], 'x'.repeat(10)], [OLD_SAVE_KEYS.at(-1), 'x'.repeat(10)]]), cur = GameState.current, str = SaveFormat.stringify;
    globalThis.localStorage = { getItem: k => m.get(k) ?? null, removeItem: k => { m.delete(k); }, setItem: (k, v) => { if ([...m].reduce((n, [q, x]) => n + (q === k ? 0 : x.length), v.length) > 25) throw new Error('quota'); m.set(k, v); } };
    SaveFormat.stringify = () => 'y'.repeat(20); GameState.replace({});
    try { save(); return [...m.keys()].join() === SAVE_KEY; } finally { globalThis.localStorage = real; SaveFormat.stringify = str; GameState.replace(cur); } })()`, ctx), true);
  // 옛 키를 다 지워도 못 쓰면 옛 저장을 되돌려 둠
  assert.strictEqual(vm.runInContext(`(() => { const real = localStorage, m = new Map(OLD_SAVE_KEYS.map(k => [k, k])), cur = GameState.current, str = SaveFormat.stringify, t = globalThis.toast;
    globalThis.localStorage = { getItem: k => m.get(k) ?? null, removeItem: k => { m.delete(k); }, setItem: (k, v) => { if (k === SAVE_KEY) throw new Error('quota'); m.set(k, v); } };
    SaveFormat.stringify = () => 'y'; globalThis.toast = () => {}; GameState.replace({});
    try { save(); return OLD_SAVE_KEYS.every(k => m.get(k) === k); } finally { globalThis.localStorage = real; SaveFormat.stringify = str; globalThis.toast = t; GameState.replace(cur); } })()`, ctx), true);
  // 지사 상자(govs)가 아직 없는 판에서 첫 인재풀 밖 지사를 만들어도 됨
  assert.strictEqual(vm.runInContext("(() => { const o = { people: new Map(), seq: 0 }; addTo(o, 'govs', { id: 1 }); return listOf(o, 'govs').length; })()", ctx), 1);
  // ---- 국회·청와대 상태 소유: S.assembly·S.presidency 인스턴스가 국감·법안·거부권 대기·내각·탄핵 심판을 직접 듦 ----
  { const R = c => vm.runInContext(c, ctx), src = html, TV = ctx.Legacy.toV3;
    assert(!/\bS\.(president|bills|rdone|billOff|billSide|voteOff|billNew|blun|audW|audQ|audT|vetoAuto)\b|\bET\.vote\b|\bo\.president\b/.test(src), '국회·청와대 상태는 assembly·presidency 필드(옛 game.* 전역·eventScratch 임시값이 남음)');
    // 옛 → v3: 최상위에 흩어진 칸이 국회·청와대 안으로. 거부권 대기는 청와대로, 큐에는 번호만. 진행 중 탄핵 심판은 trial로
    { const o = { assembly: { votes: [], passed: [], lawN: 2 }, bills: [{ id: 5 }], rdone: [{ t: 'x', d: 1 }], blun: [{ id: 9 }], audW: [10, 38], audQ: [3], audT: ['seoul'], billOff: [4], billNew: 1, vetoAuto: true, president: { party: 'A', cab: {} },
        queue: [{ ev: 'veto', b: { id: 7 }, y: 160 }, { ev: 'x' }], later: [{ d: 50, q: { ev: 'court', yes: false } }] };
      ctx.Legacy.make().foldPowers(o);
      eq(Object.keys(o.assembly), ['votes', 'passed', 'lawN', 'bills', 'rdone', 'blun', 'audW', 'audQ', 'audT', 'billOff', 'billSide', 'voteOff', 'billNew']);
      eq(o.assembly.audQ, [3]); assert(o.assembly.billNew === 1 && !('bills' in o) && !('president' in o) && !('vetoAuto' in o));
      eq(o.presidency, { vetoWait: [{ b: { id: 7 }, y: 160 }], party: 'A', cab: {}, vetoAuto: true, trial: { yes: false, day: 50 } }); eq(o.queue, [{ ev: 'veto', id: 7 }, { ev: 'x' }]); eq(o.later, [{ d: 50, q: { ev: 'court' } }]);
      }
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    assert(R('game.presidency instanceof Presidency && game.assembly instanceof Assembly && presidency === game.presidency && assembly === game.assembly'), '전역 창구는 지금 게임의 인스턴스');
    assert(R('presidency.vetoWait.length === 0 && assembly.bills.length === 0 && assembly.audQ.length === 0'));
    // 영수회담 의제는 데이터(클로저 없음): JSON으로 왕복해도 같음
    { const T = G('presidency.agendas()'); eq(Object.keys(T), ['bill', 'coop', 'demand']); assert(Object.values(T).every(x => typeof x.t === 'string' && typeof x.d === 'string' && Object.keys(x).every(k => typeof x[k] !== 'function'))); eq(T, clone(T)); }
    // 진행 중 상태를 채우고 저장 → 복원 → 저장이 같음: 거부권 대기(법안 인스턴스)·탄핵 심판·국감 기간·질의자(Person 참조)·다른 당 내각(Person 참조)
    R(`(() => { const b = Object.assign(new RivalBill(), { id: ++game.seq, t: '시험법', issue: 'econ', side: 0, by: 'A', gov: false, mp: '가', pop: 0.5, poll: 50, stance: 0, stage: 1, tries: 0, next: game.day + 7, lobbied: 0 });
      presidency.vetoAuto = true; presidency.vetoWait.push({ b, y: 170 }); game.queue.push({ ev: 'veto', id: b.id }); presidency.trial = { yes: true, day: game.day + 70 };
      assembly.audW = [game.day, game.day + 28]; assembly.audQ.push(poolList()[0]); assembly.audT.push('seoul'); assembly.billOff.push(game.day); assembly.billNew = 1; })()`);
    assert(Object.keys(R('presidency.rcab')).length === 5 && R('Object.values(presidency.rcab).every(f => f instanceof Person && f.box === "figs")'), '다른 당 내각은 Person 참조');
    const s1 = VSF.stringify(G('game')), j = JSON.parse(s1);
    assert.strictEqual(j.presidency.vetoWait[0].b.kind, 'rival'); eq(j.presidency.trial.yes, true); assert(j.presidency.vetoAuto === true && Object.values(j.presidency.rcab).every(id => Number.isInteger(id)));
    eq(j.assembly.audQ, [0]); eq(j.assembly.audW[1] - j.assembly.audW[0], 28); eq(j.assembly.audT, ['seoul']); eq(j.queue.at(-1), { ev: 'veto', id: j.presidency.vetoWait[0].b.id });
    ctx.Legacy.toV3 = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
    try { const h = restore(clone(j)); assert.strictEqual(VSF.stringify(h), s1, '국회·청와대 상태 재로딩');
      assert(h.assembly.audQ[0] === h.people.get(0) && h.presidency.vetoWait[0].b instanceof G('RivalBill') && h.presidency.trial.yes === true && Object.values(h.presidency.rcab).every(f => h.people.get(f.id) === f)); } finally { ctx.Legacy.toV3 = TV; }
    // 대통령이 바뀌어도 같은 인스턴스, 거부권 설정·대기·탄핵 심판은 이어짐
    R('globalThis.__p0 = presidency; presidency.renew({ party: "B", name: "갑", appr: 40, a0: 40, cab: {} })');
    assert(R('presidency === __p0 && presidency.vetoAuto === true && presidency.vetoWait.length === 1 && presidency.trial.yes === true && presidency.party === "B" && !("rcab" in presidency)'));
    // 거부권 대기 이벤트: 번호로 대기 법안을 꺼냄(창을 띄움), 없으면 조용히 무시
    R('XEV.veto({ id: presidency.vetoWait[0].b.id })'); assert.strictEqual(R('presidency.vetoWait.length'), 0); R('XEV.veto({ id: -1 })');
    // 헌재 탄핵 심판: 심판 상태를 청와대가 비움
    R('presidency.trial = { yes: false, day: game.day }; presidency.ruleImpeach()'); assert(!R('"trial" in presidency'));
    vm.runInContext('GameState.replace(null)', ctx); }
  // 번호 칸 → Person 참조(대표 rx.lead·사건 inc·보궐 byes·공천 자리 rv/rvp/rivals·대화 출처 talk.ref·원외 was): 진행 중 상태를 채워 저장 → 변환 없이 재로딩 → 같은 JSON, 참조는 같은 객체. 인물이 명부에서 빠지면 칸이 사라지고 낡은 Person은 fig()·alive()를 통과 못 함
  { const R = c => vm.runInContext(c, ctx), TV = ctx.Legacy.toV3;
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    R(`(() => { const f = figList().find(x => x.party === 'A' && x.pos === 'd'), g = figList().find(x => x.party === 'B' && x.pos === 'd'), p = poolList()[0]; globalThis.__f = f; globalThis.__g = g; rxOf('A');
      game.inc.push({ id: ++game.seq, k: 'money', d: '시험', person: f, party: 'A', at: game.day + 10 }, { id: ++game.seq, k: 'money', d: '시험', person: g, party: 'B', at: game.day + 10 }, { id: ++game.seq, k: 'party', d: '루머', party: 'A', at: game.day + 10 });
      Calendar.addBye({ type: 'bye', id: ++game.seq, kind: 'mp', k: 'seoul', from: 'A', blockReason: 'x', d0: game.day, day: game.day + 60, on: 1, slates: { seoul: { A: { at: game.day, person: f }, P: { person: p, name: p.name, dep: 1, tier: 0, spendB: 0 } } }, filings: { P: { cost: 1 } } });
      game.elections.t = { key: 't', type: 'gov', day: game.day + 200, planned: true, slates: { seoul: { A: { at: game.day, person: f } }, pres: { B: { name: 'x', at: game.day, person: f } } }, lists: { A: [{ at: game.day, person: f }] } };
      (f.talk ??= []).push({ id: ++game.seq, d: game.day, k: 'x', t: 'x', ref: { person: g, party: 'B', ik: 'money', d: '시험' } }); f.talkN = 1;
      addTo(game, 'outs', { id: ++game.seq, was: g, ...outShape(game, g, 'exMP') }); })()`);
    const lead = R('holderOf("A", "lead")'); assert(lead instanceof G('Person') && lead.box === 'figs', '대표는 Person 참조');
    const s1 = VSF.stringify(G('game')), j = JSON.parse(s1), fid = R('__f.id'), gid = R('__g.id');
    assert(j.people.find(r => r.uid === lead.id).dpost?.k === 'lead' && j.people.find(r => r.uid === lead.id).dpost.p === 'A', '대표 자리는 인물 기록의 dpost');
    eq(j.inc.slice(-3).map(x => x.person), [fid, gid, undefined]); const jb = Object.entries(j.elections).find(([k]) => k.startsWith('bye'))[1]; assert(!('byes' in j)); eq([jb.slates.seoul.A.person, jb.slates.seoul.P.person], [fid, R('poolList()[0].id')]);
    eq([j.elections.t.slates.seoul.A.person, j.elections.t.lists.A[0].person, j.elections.t.slates.pres.B.person], [fid, fid, fid]);
    assert(j.people.find(r => r.uid === fid).negotiation.talk[0].ref.person === gid && j.people.find(r => r.was === gid), '대화 출처·원외 was는 uid');
    ctx.Legacy.toV3 = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
    try { const h = restore(clone(j)); assert.strictEqual(VSF.stringify(h), s1, '번호 칸 재로딩');
      const F = h.people.get(fid), Gp = h.people.get(gid);
      const I = h.inc.slice(-3); assert(I[0].person === F && I[1].person === Gp && !('person' in I[2]) && Object.values(h.elections).find(e => e.type === 'bye').slates.seoul.A.person === F && Object.values(h.elections).find(e => e.type === 'bye').slates.seoul.P.person === h.people.get(R('poolList()[0].id')), '사건·보궐 참조는 같은 객체');
      assert(h.elections.t.slates.seoul.A.person === F && h.elections.t.lists.A[0].person === F && h.elections.t.slates.pres.B.person === F && F.talk[0].ref.person === Gp && withS(h, () => G('holderOf')('A', 'lead')) === h.people.get(lead.id), '공천 자리·대화 출처·대표 참조는 같은 객체');
      assert([...h.people.values()].some(r => r.was === Gp), '원외 was는 같은 객체');
      // 인물이 명부에서 빠지면 저장에서 칸이 사라지고, 낡은 Person은 fig()·alive()를 통과 못 함(참조 동일성). 사건은 같은 인스턴스를 가리켜 그대로 따라감
      withS(h, () => { const f = h.people.get(fid); G('figDrop')(h, f); assert.strictEqual(G('figureById')(f), undefined); assert.strictEqual(G('alive')(f), false);
        assert(!h.inc.some(x => x.person === f), '빠진 사람의 사건은 사라짐');
        const g2 = h.people.get(gid), seq0 = h.seq; G('joinPool')(g2, { job: 'x', pos: 'pool' });
        // 영입은 같은 인스턴스를 인재풀로 옮김: 번호·객체 그대로, 사건·대화 출처·원외 was 참조가 같은 객체를 계속 가리킴
        assert(h.people.get(gid) === g2 && g2.box === 'pool' && g2.party === 'P' && g2.id === gid && h.seq === seq0 && !('neg' in g2) && !('loyalty' in g2), '영입은 같은 인스턴스');
        assert(G('alive')(g2) && !G('figureById')(g2) && h.inc.some(x => x.person === g2) && G('incWho')(h.inc.find(x => x.person === g2)).includes(g2.name), '영입해도 사건이 같은 인물을 가리킴');
        assert(F.talk[0].ref.person === g2 && [...h.people.values()].some(r => r.was === g2), '대화 출처·was도 같은 객체'); });
      { const j3 = JSON.parse(VSF.stringify(h)); assert(j3.people.find(r => r.uid === gid).box === 'pool'); }
      const j2 = JSON.parse(VSF.stringify(h)); assert(!JSON.stringify(j2.elections.t).includes('"person"') && !('person' in Object.entries(j2.elections).find(([k]) => k.startsWith('bye'))[1].slates.seoul.A) && j2.inc.every(x => x.person !== fid), '낡은 참조는 저장에서 빠짐');
      { let l; withS(h, () => { l = G('holderOf')('A', 'lead'); G('figDrop')(h, l); }); { const rec = JSON.parse(VSF.stringify(h)).people.find(r => r.uid === l.id); assert(!rec || !('dpost' in rec), '빠진 대표는 저장에서 자리가 사라짐'); } } }
    finally { ctx.Legacy.toV3 = TV; vm.runInContext('GameState.replace(null)', ctx); } }
  // 상자 이동은 같은 Person 인스턴스: 명부 → 원외(figDrop)·원외 → 인재풀(영입)·다른 당 인재풀 → 명부(genFig)에서 객체·번호·그 사람을 가리키던 참조가 그대로
  { const R = c => vm.runInContext(c, ctx);
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    R(`(() => { const f = figList().find(x => x.party === 'A' && x.pos === 'd'); globalThis.__f = f; game.inc.push({ id: ++game.seq, k: 'money', d: '시험', person: f, party: 'A', at: game.day + 10 }); f.met = 1; f.rel = 5; f.talk = []; f.talkN = 0; mpOf(game, f);
      globalThis.__id = f.id; figDrop(game, f); })()`);
    assert(R('game.people.get(__id) === __f && __f.box === "outs" && __f.pos === "out" && __f.rel === 5 && outList().includes(__f) && !figList().includes(__f)'), '원외로 옮겨도 같은 인스턴스');
    R(`(() => { game.inc.length = 0; globalThis.__seq = game.seq; joinPool(__f, { job: __f.title, home: __f.k, ...talkKeep(__f) }, [40, 68]); })()`);
    assert(R('game.people.get(__id) === __f && __f.box === "pool" && __f.party === "P" && poolList().includes(__f) && !outList().includes(__f) && game.seq === __seq && __f.rel === 5 && !("neg" in __f) && !("kind" in __f)'), '영입해도 같은 인스턴스');
    R(`(() => { fpoolInit(game); fpoolAdd(game, 'A', { ...figSpec('cand'), home: 'seoul' }); const b = poolBest('A', 'nat', null); globalThis.__b = b; globalThis.__bid = b.id; poolTake('A', b); globalThis.__g = genFig(game, 'A', 'seoul', 'cand', b); })()`);
    assert(R('__g === __b && game.people.get(__bid) === __b && __b.box === "figs" && __b.party === "A" && __b.pos === "cand" && figList().includes(__b)'), '인재풀 → 명부도 같은 인스턴스');
    // 우리 인재가 당을 떠남(leaveParty): 지역구 의원 → 다른 당 명부, 직 없는 교섭 상대 → 원외. 같은 인스턴스·번호, 가리키던 참조(대화 출처·보궐·공천 자리)는 같은 객체, 우리 당 때 사건은 보도되지 않음
    R(`(() => { const p = poolList().find(x => !x.leader), o = poolList().find(x => !x.leader && x !== p), g = figList().find(x => x.party === 'B' && x.pos === 'd');
      setPos(p, 'd', 'seoul'); party('P').seatRec.d.seoul = (party('P').seatRec.d.seoul || 0) + 1; p.met = 1; p.rel = 7; p.talk = [{ id: ++game.seq, d: game.day, k: 'x', t: 'x' }]; p.talkN = 1;
      (g.talk ??= []).push({ id: ++game.seq, d: game.day, k: 'x', t: 'x', ref: { person: p, party: 'P', ik: 'money', d: '시험' } });
      game.elections.t = { key: 't', type: 'gov', day: game.day + 200, lists: { P: [{ at: game.day, person: p }] } };
      game.inc.push({ id: ++game.seq, k: 'money', d: '시험', person: p, party: 'P', at: game.day + 1 });
      Object.assign(globalThis, { __p: p, __pid: p.id, __o: o, __oid: o.id, __g: g, __seq: game.seq, __sd: party('P').seatRec.d.seoul }); p.fame = 33; leaveParty(p); })()`);
    assert(R('game.people.get(__pid) === __p && __p.id === __pid && __p.box === "figs" && __p.party === "O" && __p.pos === "d" && __p.k === "seoul" && figList().includes(__p) && !poolList().includes(__p) && __p.fame === 33 && __p.rel === 7 && __p.talk.length === 1 && __p.neg > 0'), '탈당해도 같은 인스턴스(지역구 의원)');
    assert(R('__g.talk[__g.talk.length - 1].ref.person === __p && game.elections.t.lists.P[0].person === __p && game.inc.every(x => x.person !== __p) && party("P").seatRec.d.seoul === __sd - 1'), '가리키던 참조는 같은 객체, 우리 당 사건은 사라짐');
    assert(R('(() => { const o = __o; o.met = 1; o.rel = 3; o.talk = []; o.talkN = 0; leaveParty(o); return game.people.get(__oid) === o && o.box === "outs" && o.pos === "out" && o.kind === "exOurs" && o.rel === 3 && outList().includes(o) && !poolList().includes(o); })()'), '직 없는 교섭 상대는 같은 인스턴스가 원외로');
    vm.runInContext('GameState.replace(null)', ctx); }
  // 선거 초안: 후보 자리가 순번이 아니라 선거구(District)에 묶임. 자리 맞바꿈·출마 수 조정·왕복·등록·총선 개표 결과 화면(natResultHTML)까지
  { const R = c => vm.runInContext(c, ctx), TV = ctx.Legacy.toV3;
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    R(`(() => { game.elections.t = newCamp({ key: 't', type: 'nat', day: game.day + 150, name: '총선' }); const n = game.elections.t.plan.n; n.seoul = 3; n.busan = 2; nomFill(game.elections.t); })()`);
    const sl = k => R(`PlayerNominator.regional(game.elections.t, '${k}')`), top = k => R(`regionByKey.${k}.distOrder`);
    assert(R('regionByKey.seoul.distOrder.every(d => d === DIST[d.id]) && new Set(regionByKey.seoul.distOrder).size === regionByKey.seoul.districts.length'), 'distOrder는 선거구 객체');
    eq(sl('seoul').map(s => s.district), top('seoul').slice(0, 3)); eq(sl('busan').map(s => s.district), top('busan').slice(0, 2));
    // 자리 맞바꿈: 후보만 바뀌고 선거구는 그대로
    const ids0 = sl('seoul').map(s => s.person?.id), ds0 = sl('seoul').map(s => s.district);
    assert(ids0[0] != null && ids0[1] != null && ids0[0] !== ids0[1], '새 게임 인재풀로 초안이 채워짐');
    { R(`draftChange({ dataset: { camp: 't', f: 'slot', s: 0 }, value: ${ids0[1]} }, true)`);
      eq(sl('seoul').map(s => s.person.id).slice(0, 2), [ids0[1], ids0[0]]); eq(sl('seoul').map(s => s.district), ds0); }
    // 출마 수를 줄였다 늘려도 앞 자리의 후보·선거구는 그대로(새 자리는 다음 선거구)
    const keep = sl('seoul')[0]; R('game.elections.t.plan.n.seoul = 1; nomFill(game.elections.t)');
    assert(sl('seoul').length === 1 && sl('seoul')[0] === keep); R('game.elections.t.plan.n.seoul = 3; nomFill(game.elections.t)');
    eq(sl('seoul').map(s => s.district), top('seoul').slice(0, 3)); assert(sl('seoul')[0] === keep);
    // 이념이 바뀌어 distOrder(성향 순서)가 달라져도 이미 정한 후보는 사라지지 않음(자리는 선거구에 묶여 보존)
    { const before = new Set(sl('seoul').map(s => s.person)), oldTop = top('seoul').slice(0, 3);
      let moved = false; for (const ideo of [0.95, -0.95, 0.5, -0.5]) { R(`party('P').ideo = ${ideo}`); if (top('seoul').slice(0, 3).some((d, i) => d !== oldTop[i]) && top('seoul').slice(0, 3).some(d => !oldTop.includes(d))) { moved = true; break; } }
      assert(moved, '이념을 바꾸면 앞 3곳이 달라짐(검사 전제)'); R(`(() => { const x = PlayerNominator.regional(game.elections.t, 'seoul'), nt = regionByKey.seoul.distOrder.slice(0, 3), s = x.find(s => !nt.includes(s.district)), p = poolList()[0]; for (const t of x) if (t.person === p) t.person = null; s.person = p; globalThis.__who = p; globalThis.__dist = s.district; nomFill(game.elections.t); })()`);
      assert.strictEqual(sl('seoul').length, 3); assert(!top('seoul').slice(0, 3).includes(G('__dist')), '앞 3곳 밖(이념이 바뀌어 밀려난 선거구)');
      assert.strictEqual(sl('seoul').find(s => s.district === G('__dist'))?.person, G('__who'), '앞 3곳 밖으로 밀린 선거구의 후보도 남음');
      eq(sl('seoul').map(s => s.district), [...sl('seoul').map(s => s.district)].sort((a, b) => top('seoul').indexOf(a) - top('seoul').indexOf(b)));
      // 후보가 인재풀을 떠나면(낡은 참조) 그 자리는 새 사람으로 채워짐: 낡은 Person은 자리에 남지 않음
      R(`(() => { const p = PlayerNominator.regional(game.elections.t, 'seoul').find(s => s.person).person; globalThis.__gone = p; removeFrom(game, 'pool', p); nomFill(game.elections.t); })()`);
      assert(sl('seoul').every(s => !s.person || R('alive')(s.person)) && !sl('seoul').some(s => s.person === G('__gone')), '낡은 참조는 자리에 남지 않음'); R('party("P").ideo = 0.2'); R('nomFill(game.elections.t)'); }
    // 저장은 선거구 번호, 재로딩하면 같은 객체·같은 JSON
    const s1 = VSF.stringify(G('game')), j = JSON.parse(s1);
    const seoul = x => R('regionByKey.seoul.districts').map(d => x.elections.t.slates[d.id]?.P).filter(Boolean);
    assert(seoul(j).length === 3 && seoul(j).every(s => s.state === 'draft' && Number.isInteger(s.district) && (s.person === null || Number.isInteger(s.person))) && !('draft' in j.elections.t), '초안 저장 모양');
    ctx.Legacy.toV3 = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
    try { const h = restore(clone(j)); assert.strictEqual(VSF.stringify(h), s1, '초안 재로딩');
      assert(seoul(h).length === 3 && seoul(h).every(s => top('seoul').slice(0, 3).includes(s.district))); } finally { ctx.Legacy.toV3 = TV; }
    // 인물 칸(talk[].ab 인물평 대상·stand[].person·초안 자리): 저장은 uid, 불러오면 같은 Person, 명부·인재풀에서 빠진 낡은 참조는 저장에서 칸째 빠짐
    { R(`(() => { const fs = figList(); globalThis.__m = fs[0]; globalThis.__f = fs[1]; __m.talk = [{ id: 1, d: 1, k: 'apt', t: 't', ab: __f }, { id: 2, d: 1, k: 'apt', t: 't', ab: 'pres:0:x' }]; game.stand.push({ kind: 'rgov', k: 'seoul', id: 'A', t: 't', gn: 'g', person: __f, o: 1, at: 1, turn: 1 }); })()`);
      const tk = j => j.people.find(p => p.uid === G('__m').id).negotiation.talk, sj = JSON.parse(VSF.stringify(G('game'))), fid = G('__f').id;
      assert.strictEqual(tk(sj)[0].ab, fid); assert.strictEqual(tk(sj)[1].ab, 'pres:0:x'); assert.strictEqual(sj.stand.at(-1).person, fid);
      ctx.Legacy.toV3 = () => { throw new Error('v3 저장이 legacy.js를 거침'); };
      try { const h = restore(clone(sj)), m = h.people.get(G('__m').id), f = h.people.get(fid); assert(m.talk[0].ab === f && m.talk[1].ab === 'pres:0:x' && h.stand.at(-1).person === f, 'ab·stand 참조는 같은 Person'); } finally { ctx.Legacy.toV3 = TV; }
      R('removeFrom(game, "figs", __f)'); const sj2 = JSON.parse(VSF.stringify(G('game')));
      assert(!('ab' in tk(sj2)[0]) && tk(sj2)[1].ab === 'pres:0:x' && !('person' in sj2.stand.at(-1)) && sj2.stand.at(-1).gn === 'g', '낡은 참조는 저장에서 빠짐'); R('game.stand.pop()'); }
    // 등록 기록(buildReg): 후보는 자리의 선거구로, 총선 개표·결과 화면이 그 후보를 그 선거구에서 찾음
    R(`(() => { const c = game.elections.t, { out } = buildReg(c); Election.file(c, out); globalThis.__out = out; globalThis.__c = c; })()`);
    const out = G('__out'), c = G('__c'); assert(out.dist.length >= 1);
    for (const x of out.dist) { const s = sl(x.district.k).find(s => s.district === x.district); assert(s && (!s.person || s.person === x.person), '후보는 자리의 선거구로'); }
    for (const s of ['seoul', 'busan']) for (const e of sl(s)) if (e.person) assert(out.dist.some(x => x.district === e.district && x.person === e.person), `${s} ${e.district.name} 후보 등록`);
    R('globalThis.__g = simGeneral(__c); OFFICES.mp.seatAll(__g)'); const g = G('__g');
    assert.strictEqual(g.pDist.length, out.dist.length); for (const d of g.pDist) { const x = out.dist.find(x => x.district.full === d.n); assert(x && x.person === d.person && x.person instanceof Person && x.name === d.name, `개표 ${d.n} 우리 후보`); }
    const html2 = R("natResultHTML({ psum: partyOrder().map(id => [id, sum(Object.values(party(id).seatRec.d)), party(id).seatRec.pr, __g.pv[id] || 0]), view: natView(__g, __c) })"); assert(typeof html2 === 'string' && html2.includes('지역구 ' + g.pDist.length + '곳 출마'), '총선 결과 화면');
    for (const d of [...g.pDist].sort((a, b) => b.share - a.share).slice(0, 8)) assert(html2.includes(d.n) && html2.includes(d.name), `결과 화면에 ${d.n} ${d.name}`);
    assert(!/undefined|NaN/.test(html2), '결과 화면에 undefined·NaN');
    vm.runInContext('GameState.replace(null)', ctx); }
  // 등록 전 초안은 개표·후보 번호·우리 후보 목록에 안 섞임
  { const R = c => vm.runInContext(c, ctx);
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    for (const [type, set] of [['gov', '__c.plan.run.seoul = __c.plan.run.busan = true'], ['pres', '0']]) {
      R(`globalThis.__c = Calendar.open({ key: '${type}9999', type: '${type}', day: game.day + 100, name: 't' }); { ${set}; } nomFill(__c); rvPlan(__c); rvFill(__c);`);
      assert(R('nomSlots(__c).some(([o, f]) => o[f])'), `${type} 초안 후보`);
      assert(R('Election.mine(__c).length === 0 && !Election.filing(__c) && candIds().size === 0'), `${type} 초안은 우리 후보가 아님`);
      assert(R(type === 'gov' ? 'simGov(__c).mine.length === 0' : '!simPres(__c).ids.includes("P")'), `${type} 초안은 개표에 안 나감`);
      R('Calendar.close(__c.key)');
    }
    vm.runInContext('GameState.replace(null)', ctx); }
  // 상대 당 결속(rivUnity): 의석 20 이상인 상대가 있는 판에서 ReferenceError 없이 돈다(새 게임 + save/·test_saves/ 중 의석 20 이상 상대가 있는 저장)
  { const R = c => vm.runInContext(c, ctx);
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)'); R(`(() => { for (const id of TR_IDS) party(id).seatRec.pr = Math.max(party(id).seatRec.pr, 25); globalThis.__n = TR_IDS.filter(isMajorRival).length; for (let i = 0; i < 40; i++) { game.day += 1; rivUnity(); } })()`);
    assert(G('__n') >= 1, '의석 20 이상 상대 당이 있음(검사 전제)'); assert(R('TR_IDS.every(id => party(id).unity >= 0 && party(id).unity <= 100)'), 'rivUnity 결속 범위');
    let big = 0; for (const [dir, d, f] of saveFiles()) { const h = restore(clone(JSON.parse(require('fs').readFileSync(require('path').join(dir, d, f), 'utf8'))));
      withS(h, () => { if (!R('TR_IDS.some(isMajorRival)')) return; big++; for (let i = 0; i < 3; i++) R('rivUnity()'); }); }
    assert(big >= 1, '의석 20 이상 상대가 있는 저장이 있음'); vm.runInContext('GameState.replace(null)', ctx);
    console.log(`상대 당 결속 ok (새 게임 + 저장 ${big}개)`); }
  // 옛 저장(형식 1·2)의 최상위 결속(unity)은 변환 뒤에도 우리 당의 결속으로 남음(변환 중 70으로 돌아가지 않음)
  { let n = 0; for (const [dir, d, f] of saveFiles()) { const raw = JSON.parse(require('fs').readFileSync(require('path').join(dir, d, f), 'utf8')); if (!Number.isFinite(raw.unity)) continue;
      const o = restore(clone(raw)); assert.strictEqual(o.parties.P.unity, raw.unity, `${d}/${f} 결속 ${raw.unity} → ${o.parties.P.unity}`); n++; }
    assert(n >= 1, '결속 값이 있는 옛 저장이 있음'); console.log(`옛 저장 결속 보존 ok (${n}개)`); }
  // 전당대회로 대표가 바뀌면 능력·이름·얼굴을 쓰는 player()도 새 대표를 따라감(예전 leader() 동작). 옛 대표는 상임고문(dpost adv)으로 남음
  { const R = c => vm.runInContext(c, ctx);
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)'); R(`(() => { const h = genPerson(); addTo(game, 'pool', h); setPos(h, 'd', 'seoul'); h.fac = 2; h.loy = 90; globalThis.__h = h.id; leaderSwap(h); })()`);
    assert.strictEqual(R('player().id'), G('__h'), '대표가 바뀐 뒤 player()는 새 대표'); assert.strictEqual(R('leader().id'), G('__h'));
    assert.strictEqual(R('person(0).dpost.k'), 'adv', '옛 대표는 상임고문'); vm.runInContext('GameState.replace(null)', ctx);
    console.log('대표 교체 player() ok'); }
  // 먼저 제안하기: 계파 수장에게만 되고, 행동력 1·면담 대기를 쓰며, 빈 당직이 없거나 이미 약속이 있으면 막힘
  { const R = c => vm.runInContext(c, ctx);
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)'); R(`(() => { party('P').seatRec.pr = 25; game.ap = 3; const h = genPerson(); addTo(game, 'pool', h); setPos(h, 'd', 'seoul'); h.fac = 2; h.loy = 60; globalThis.__h = h.id; facOffer(h.id, 'post'); })()`);
    assert.strictEqual(R('game.ap'), 2); assert.strictEqual(R('person(__h).dpost.k'), 'sup'); assert(R('person(__h).mcd > Clock.day'), '면담 대기를 같이 씀');
    R(`(() => { person(__h).mcd = 0; facOffer(__h, 'pledge'); })()`); assert.strictEqual(R('game.ap'), 2, '반년 안에는 다시 제안할 수 없음');
    R(`(() => { game.cd.offer = 0; game.demand = { i: 'econ', until: Clock.day + 60 }; facOffer(__h, 'policy'); })()`); assert.strictEqual(R('game.ap'), 2, '이미 약속이 있으면 행동력을 쓰지 않음');
    vm.runInContext('GameState.replace(null)', ctx); console.log('먼저 제안하기 ok'); }
  // 언론 객체화: 언론사 객체(S.outlets)가 분류별 소식을 직접 들고, press가 소식을 내고 모아 봄. 뉴스 객체는 효과를 한 번만 적용하고 저장→불러오기에서 하위 클래스가 유지됨
  { const R = c => vm.runInContext(c, ctx), CATS = ['hall', 'pres', 'gov', 'reg', 'scandal'];
    ctx.__f = { diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 40 };
    R('newState(__f)');
    const Outlet = G('Outlet'), News = G('News'), Stance = G('StanceNews'), Scandal = G('ScandalNews');
    assert.strictEqual(R('game.outlets.length'), 6, '언론사는 6곳'); assert(R('game.outlets.every(o => o instanceof Outlet)') && !R("'wire' in game || 'news' in game"), '언론사 객체가 소식을 들고 옛 game.wire·game.news는 없음');
    eq(R('game.outlets.map(o => o.name)'), [...SF.OUTLET_NAMES], '기본 언론사 6곳이 순서대로');
    const h0 = R('press.heads().length'); assert(h0 >= 5 && h0 <= 6, `새 게임 헤드라인 ${h0}건`);
    assert(R('press.heads().every(n => typeof n.s === "string" && typeof n.h === "string")'), '헤드라인 보기 {s, h}');
    // report: 문구로 언론사를 정함(난수 안 씀), 소식은 그 언론사의 분류 배열에 들어감
    R(`globalThis.__n1 = press.report('hall', '국회 소식 시험', { ref: 77 })`);
    assert(R('__n1 instanceof News') && R('__n1.c') === 'hall' && R('press.outlet("국회 소식 시험").hall.includes(__n1)') && R('__n1.ref') === 77, 'report → 언론사 hall 배열');
    assert.strictEqual(R('press.find(__n1.id) === __n1'), true, 'find');
    assert.strictEqual(R('press.items().includes(__n1) && press.list("hall").includes(__n1) && !press.list("pres").includes(__n1)'), true, 'items·list');
    // 효과 apply: 한 번만
    R(`globalThis.__fx = 0; globalThis.__n2 = press.report('scandal', '논란 시험', { fx: () => { __fx++; } })`);
    assert.strictEqual(R('__fx'), 1, '효과는 소식이 나올 때 한 번'); R('__n2.apply(); __n2.apply()'); assert.strictEqual(R('__fx'), 1, 'apply를 또 불러도 한 번만');
    assert(R('__n2 instanceof ScandalNews') && R('press.outlet("논란 시험").scandal.includes(__n2)'), 'scandal은 ScandalNews');
    R(`globalThis.__n3 = press.report('hall', '방침 시험', { stance: 1 })`); // 입장 표명(StanceNews)
    assert(R('!press.items().includes(__n3) && !press.list("hall").includes(__n3) && press.all().includes(__n3) && press.find(__n3.id) === __n3'), '기조 뉴스(StanceNews)는 탭·브리핑 목록(items·list)엔 없고 all·find엔 있음(인물 대화는 all을 씀)');
    // 저장 → 불러오기: 하위 클래스·ref 유지, 효과는 되풀이되지 않음, 저장 JSON은 다시 저장해도 같음
    const j = JSON.parse(VSF.stringify(G('game'))); assert(!('wire' in j) && !('news' in j) && Array.isArray(j.outlets) && j.outlets.length === 6, '저장은 outlets');
    const sv = j.outlets.flatMap(u => CATS.flatMap(c => u[c])), ids = [...j.outlets.flatMap(u => [...CATS, 'head'].flatMap(c => u[c].map(x => x.id)))];
    assert.strictEqual(new Set(ids).size, ids.length, '소식 번호는 겹치지 않음'); assert(j.seq >= Math.max(...ids), 'seq가 소식 번호 이상');
    assert.strictEqual(sv.find(x => x.t === '방침 시험').kind, 'stance'); assert(!('fx' in sv.find(x => x.t === '논란 시험')) && !('c' in sv[0]), '효과(fx)·분류(c)는 저장 안 함');
    const fresh = restore(JSON.parse(JSON.stringify(j)));
    assert.strictEqual(R('__fx'), 1, '불러오기는 효과를 다시 적용하지 않음');
    assert(fresh.outlets.every(u => u instanceof Outlet));
    const by = t => fresh.outlets.flatMap(u => CATS.flatMap(c => u[c])).find(x => x.t === t);
    assert(by('방침 시험') instanceof Stance && by('논란 시험') instanceof Scandal && by('국회 소식 시험') instanceof News && !(by('국회 소식 시험') instanceof Stance) && by('국회 소식 시험').ref === 77, '하위 클래스·ref 유지');
    assert(by('논란 시험').c === 'scandal' && by('국회 소식 시험').c === 'hall', '분류 c는 배열에서 정해짐');
    assert.strictEqual(VSF.stringify(fresh), JSON.stringify(j), '저장 → 불러오기 → 저장이 같음');
    // 옛 저장의 기조 소식(kind 없음)은 문구로 알아보고, 저장하면 kind가 붙어 같은 JSON으로 돌아옴
    { const o2 = JSON.parse(JSON.stringify(j)); o2.outlets[0].hall.push({ id: o2.seq + 1, d: 1, t: '한결당, 선거 총력 체제 돌입' }, { id: o2.seq + 2, d: 1, t: '선거 총력 체제 돌입을 고민' }); o2.seq += 2;
      const h2 = restore(o2), st = h2.outlets[0].hall.filter(x => x instanceof Stance).map(x => x.t); eq(st, ['한결당, 선거 총력 체제 돌입']); const j2 = VSF.stringify(h2); assert.strictEqual(VSF.stringify(restore(JSON.parse(j2))), j2, '기조 소식 표시 뒤 왕복'); }
    // 지역 소식은 지역 객체 안(region(k).news)에 들고 현안·지정이 그 소식 객체에 있음. 번호는 같은 번호표
    const s0 = R('game.seq'); R(`globalThis.__rn = rnews('busan', '부산 시험', { pj: 'med', until: 99 }, 1)`);
    assert(R('region("busan").news.includes(__rn)') && R('__rn.r') === 1 && R('__rn.pj') === 'med' && R('__rn.v') === 1 && R('__rn.id') === s0 + 1, 'rnews → press.report("local") → 지역 소식 객체');
    assert.strictEqual(R('press.find(__rn.id) === __rn'), true, 'find는 지역 소식도 찾음');
    // 법안 소식: 법안 번호(ref)를 달아 국회 소식으로. 법안이 끝나 사라져도 소식은 남음
    R(`(() => { const b = Object.assign(new OurBill(), { id: ++game.seq, t: '시험법', issue: 'econ', stage: 0, tries: 0, next: game.day, appeal: 0 }); globalThis.__bid = b.id; assembly.news(b, "'시험법' 본회의 부결"); })()`);
    assert(R('press.list("hall").some(x => x.ref === __bid && x.t.includes("부결"))'), '법안 소식에 법안 번호 ref');
    vm.runInContext('GameState.replace(null)', ctx);
    console.log('언론 객체화(언론사 객체·press·뉴스 효과·저장 왕복) ok'); }
  // 옛 저장(wire·news·briefs[].news·notes) → 언론사 객체. 번호는 번호표에서, 옛 칸은 지워지고, 여러 번 shape해도 같음
  { const o = { v: 3, seq: 100, day: 21, parties: {}, briefs: [{ d: 7, dm: 1, news: [{ s: '한빛일보', h: 'A', i: 'econ', a: ['region'] }, { s: '없는신문', h: 'B' }], notes: ["'법안' 상임위원회 통과"] }, { d: 14, news: [{ s: 'KBC 뉴스', h: 'C' }], notes: [] }],
      news: [{ s: 'KBC 뉴스', h: 'C' }], wire: [{ d: 3, t: '가', c: 'hall' }, { d: 4, t: '나', c: 'pres' }, { d: 5, t: '다', c: 'zzz' }] };
    SF.shape(o);
    assert(!('wire' in o) && !('news' in o) && o.briefs.every(b => !('news' in b) && !('notes' in b)) && o.briefs[0].dm === 1, '옛 칸 지움');
    assert.deepStrictEqual(o.outlets.map(u => u.name), [...SF.OUTLET_NAMES, '없는신문'], '기본 6곳 뒤에 모르는 언론사');
    const all = c => o.outlets.flatMap(u => u[c]), allN = [...all('hall'), ...all('pres'), ...all('gov'), ...all('reg'), ...all('scandal'), ...all('head')];
    assert.strictEqual(all('head').length, 3, '헤드라인 A·B·C(마지막 브리핑과 같은 이번 주 헤드라인은 두 번 안 올림)');
    assert.deepStrictEqual(all('head').map(x => [x.t, x.d]).sort(), [['A', 7], ['B', 7], ['C', 14]], '헤드라인 날짜는 브리핑 날짜');
    assert.deepStrictEqual(o.outlets.find(u => u.name === '없는신문').head.map(x => x.t), ['B']); assert.deepStrictEqual(all('head').find(x => x.t === 'A'), { id: all('head').find(x => x.t === 'A').id, d: 7, t: 'A', i: 'econ', a: ['region'] });
    assert.strictEqual(all('hall').length, 3, '국회: 소식 가·다(모르는 분류 zzz) + 법안 진행 문장'); assert.strictEqual(all('pres').length, 1);
    const ids = allN.map(x => x.id); assert(new Set(ids).size === ids.length && ids.every(i => i > 100) && o.seq === Math.max(...ids), '번호는 번호표(seq)에서 겹치지 않게');
    const once = JSON.stringify(o); SF.shape(o); assert.strictEqual(JSON.stringify(o), once, '다시 shape해도 같음');
    const p = { v: 3, seq: 5, day: 30, parties: {}, briefs: [{ d: 14, news: [{ s: 'KBC 뉴스', h: 'C' }] }], news: [{ s: 'KBC 뉴스', h: 'D' }], wire: [] }; SF.shape(p);
    assert.deepStrictEqual(p.outlets.flatMap(u => u.head).map(x => [x.t, x.d]).sort(), [['C', 14], ['D', 28]], '이번 주 헤드라인이 다르면 그 턴 시작 날짜로 올림');
    console.log('언론사 객체 이관 ok'); }
  console.log(`객체화 안전망 ok (save/·test_saves/ ${n}개, v3 왕복 ${extra}개)`); }

// ---- 다른 당의 공세 성적[공세 수, 역풍 수]·이번 주 방침은 당 기록이 가짐. 옛 최상위 rplan·amem의 당 키를 옮기고, 사건 키(self·smear·accuse)는 최상위 amem에 남김 ----
{ const SF = require('./js/lib/savefmt.js');
  const o = SF.shape({ v: 3, parties: { A: { name: 'a' }, E: {}, P: {} }, rplan: { A: { k: 'attack', d: 5 }, Z: { k: 'policy', d: 1 } }, amem: { A: [2, 1], self: [3, 0], E: [1, 1], Z: [9, 9] } });
  assert.deepStrictEqual(o.parties.A.amem, [2, 1], '당 키 공세 성적은 당 기록으로');
  assert.deepStrictEqual(o.parties.A.plan, { k: 'attack', d: 5 }, '방침은 당 기록으로');
  assert.deepStrictEqual(o.parties.E.amem, [1, 1]); assert(!('rplan' in o), '최상위 rplan은 사라짐');
  assert.deepStrictEqual(o.amem, { self: [3, 0], Z: [9, 9] }, '사건 키와 당 id가 없는 키는 최상위에 남음');
  assert.deepStrictEqual(SF.shape(JSON.parse(JSON.stringify(o))), o, '두 번 불러도 같음');
  const m = SF.shape({ v: 3, parties: { A: { amem: [1, 1], plan: { k: 'policy', d: 2 } }, P: {} }, rplan: { A: { k: 'attack', d: 9 } }, amem: { A: [5, 5], P: [7, 7] } });
  assert.deepStrictEqual(m.parties.A.amem, [1, 1], '당 기록이 이미 있으면 그 값 유지'); assert.deepStrictEqual(m.parties.A.plan, { k: 'policy', d: 2 });
  assert.deepStrictEqual(m.amem, { A: [5, 5], P: [7, 7] }, '옮기지 못한 옛 값은 최상위에 남음(데이터 잃지 않음). P는 당 기록을 안 씀');
  console.log('당별 공세 성적·방침 이동 ok'); }

// 지역 소식 이관: 옛 최상위 rnews·rcur·rdes → regions[k].news. 옛 칸은 지워지고, 현안·지정이 소식 객체에 붙음. 여러 번 shape해도 같음
{ const SF = require('./js/lib/savefmt.js'); const o = { v: 3, seq: 50, parties: {}, regions: {},
    rnews: [{ id: 10, d: 1, k: 'seoul', t: 'a', r: 7 }, { id: 11, d: 2, k: 'seoul', t: 'b', v: 1 }, { id: 12, d: 3, k: 'busan', t: 'c' }],
    rcur: [{ id: 7, k: 'seoul', pj: 'care', t: 'a', d: 1, until: 36 }, { id: 8, k: 'busan', bad: 'x', t: 'z', d: 2, until: 37 }],
    rdes: [{ nid: 11, k: 'seoul', t: 'b', d: 2, rid: 0 }, { nid: 99, k: 'busan', t: 'q', d: 4, rid: 8 }] };
  SF.shape(o);
  assert(!('rnews' in o) && !('rcur' in o) && !('rdes' in o), '옛 최상위 지역 소식 칸 지움');
  assert.deepStrictEqual(o.regions.seoul.news.map(x => x.id), [10, 11], '서울 소식(번호순)');
  assert.deepStrictEqual(o.regions.busan.news.map(x => x.id), [12, 99], '부산 소식: 지정 소식 99는 현안 8과 붙어 한 건');
  const [s10, s11] = o.regions.seoul.news, b99 = o.regions.busan.news.find(x => x.id === 99);
  assert(s10.r === 1 && s10.pj === 'care' && s10.until === 36 && !('bad' in s10), '옛 연결 소식에 현안이 붙음');
  assert(s11.des === 1 && !s11.r && s11.v === 1, '지정만 된 소식(현안 없음)은 des만 가짐');
  assert(b99.des === 1 && b99.r === 1 && b99.bad === 'x' && b99.until === 37, '지정 소식이 현안을 가짐');
  const once = JSON.stringify(o); SF.shape(o); assert.strictEqual(JSON.stringify(o), once, '이관 뒤 다시 shape해도 같음');
  console.log('지역 소식 이관 ok'); }

require('./test_elec.js'); // 선거 기준 결과(test_saves/v3 저장을 선거일까지 돌려 비교)

// 배포 목록 일치: index.html이 부르는 스크립트·스타일은 오프라인(sw.js FILES)과 exe(desktop/package.json files)에 모두 있어야 함(빠지면 오프라인·exe만 조용히 깨짐)
{ const fs = require('fs'), path = require('path'), html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const used = [...html.matchAll(/<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1] || m[2]);
  assert(used.length >= 8 && used.includes('style.css'), '스크립트·스타일 목록을 읽음');
  const sw = new Function(fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8').match(/const FILES = (\[.*?\]);/)[1].replace(/^/, 'return '))();
  const filt = JSON.parse(fs.readFileSync(path.join(__dirname, 'desktop', 'package.json'), 'utf8')).build.files.find(f => f.from).filter;
  const inFilter = f => filt.some(g => g === f || (g.includes('*') && new RegExp('^' + g.replace(/[.]/g, '\\.').replace('**/', '\u0000').replace('*', '[^/]*').replace('\u0000', '(.*/)?') + '$').test(f)));
  for (const f of used) { assert(sw.includes(f), `sw.js FILES에 ${f} 없음`); assert(inFilter(f), `desktop/package.json files에 ${f} 없음`); assert(fs.existsSync(path.join(__dirname, f)), `${f} 파일 없음`); }
  console.log(`배포 목록 ok (${used.length}개)`); }

// 순수 도우미 파일은 게임 상태(game)와 화면(document)을 몰라야 함(공용 바닥이 상태에 묶이지 않게)
{ const fs = require('fs'), path = require('path');
  for (const f of ['random-and-math-helpers', 'text-number-and-date-formatting']) {
    const code = fs.readFileSync(path.join(__dirname, 'js', 'foundation', `${f}.js`), 'utf8').replace(/\/\/.*$/gm, '');
    assert(code.length > 300 && !/\bgame\b|\bdocument\b|\bwindow\b/.test(code), `${f}.js가 game·document를 읽음`); }
  console.log('순수 도우미 ok'); }

// 게임 규칙 파일은 화면 함수(toast·openModal·closeModal·renderAll·renderTop·renderPanel·checkAch·achToast·save·$·Sound.sfx·document)를 직접 부르지 않고 ScreenRequests로만 부탁함
{ const fs = require('fs'), path = require('path');
  const RULES = 'scandals-vacancies-and-by-elections national-assembly-bills-and-cabinet player-actions-and-questioning nomination-random-events-and-opinion-swings weekly-turn-and-daily-tick regional-issues-and-local-news press-news-and-prosecution-trials person-generation-and-people-store polls-election-calendar-and-subsidy provincial-governor-administration presidency-and-approval-rating rival-party-internal-politics'.split(' ');
  for (const f of RULES) {
    const code = fs.readFileSync(path.join(__dirname, 'js', 'rules', `${f}.js`), 'utf8').replace(/\/\/.*$/gm, '');
    const bad = code.match(/(?<![\w.$])(?<!function )(toast|openModal|closeModal|renderAll|renderTop|renderPanel|checkAch|achToast|save|\$)\(/) || code.match(/(Sound)\.sfx\(/) || code.match(/(document)\./);
    assert(!bad, `${f}.js가 화면 함수 ${bad && bad[1]}()를 직접 부름(ScreenRequests로 부탁할 것)`); }
  console.log(`규칙 파일 화면 호출 ok (${RULES.length}개)`); }

// 계층: 규칙 파일은 화면 파일에 정의한 이름을 직접 부르지 않음(화면이 규칙을 부르는 한 방향). 알려진 예외는 localAdmin(행정 자동화 규칙이 아직 화면 객체 안에 있음)
{ const fs = require('fs'), path = require('path'), dir = d => path.join(__dirname, 'js', d), read = (d, f) => fs.readFileSync(path.join(dir(d), f), 'utf8').replace(/\/\/.*$/gm, '');
  const names = fs.readdirSync(dir('screens')).flatMap(f => [...read('screens', f).matchAll(/^(?:async )?(?:function|const|let|class) (\w+)/gm)].map(m => m[1])).filter(n => n !== 'localAdmin');
  assert(names.length > 60, '화면 파일의 이름 목록');
  const call = new RegExp(`(?<![\\w.$])(?<!function )(${names.join('|')})(?![\\w$])\\s*[(.\\[]`);
  for (const f of fs.readdirSync(dir('rules'))) { const bad = read('rules', f).match(call); assert(!bad, `${f}가 화면의 ${bad && bad[1]}를 직접 부름(ScreenRequests로 부탁할 것)`); }
  console.log(`계층 방향 ok (화면 이름 ${names.length}개)`); }

// game이라는 전역 이름은 없음: 게임 코드는 GameState.current로 읽고 GameState.replace()로만 판을 바꿈
{ const fs = require('fs'), path = require('path'), G_ = require('./game_src.js');
  for (const f of G_.SCRIPTS) { if (!f.startsWith('js/') || f.endsWith('qrcode.min.js')) continue; const code = fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert(!/(?<![\w.$])game(?!\w)/.test(code.replace(/\bgame:/g, '')), `${f}에 game 이름이 남음(GameState.current 사용)`); }
  const vm = require('vm'), ctx = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, 'js', 'foundation', 'current-game-and-screen-state.js'), 'utf8'), ctx);
  assert.strictEqual(vm.runInContext('GameState.current', ctx), null); vm.runInContext('GameState.replace({ v: 1 })', ctx); assert.strictEqual(vm.runInContext('GameState.current.v', ctx), 1);
  assert.strictEqual(vm.runInContext('typeof game', ctx), 'undefined'); console.log('GameState ok'); }
