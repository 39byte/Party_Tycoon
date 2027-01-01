'use strict';

// ---------- 교섭: 결과 = 대표 역량 + 상대 진영(노선 차이) + 그동안의 관계 ----------
const REL_N = r => r >= 50 ? '동맹' : r >= 20 ? '우호' : r > -20 ? '보통' : r > -50 ? '냉랭' : '적대';

function relAdd(id, v, t) {
  if (party(id)?.rel === undefined) return;
  party(id).rel = clamp(party(id).rel + v, -100, 100);
  pushCap(GameState.current.relLog, { d: Clock.day, id, t, v }, 80);
}

// 경쟁 정당의 주요 지역구 의원(교섭·영입 대상)
// 교섭할 수 있는 다른 당 원내 의원 명단. keep(남은 인물)을 두고 당별 정원까지 채움
const MP_N = { A: 6, B: 6, C: 3, D: 3, O: 2 }; // 그 밖의 당(분당으로 생긴 당)은 3명

const mpOf = (o, f) => { // 교섭 명단에 올림. 예전에 교섭한 기록이 있으면 그대로 이어지고 처음이면 새로 만듦
  const n = ++o.seq;
  if (f.rel == null) { f.loyalty = Math.round(randomBetween(30, 90)); f.rel = o.parties?.[f.party]?.rel ?? 0; }
  f.neg = n; return f;
};

const dropTalk = f => { for (const k of ['neg', ...TALK_KEYS]) delete f[k]; };

// 교섭 명단을 list로 맞춤. 빠진 사람의 친분·대화 내역은 그 사람에게 남음
function setRoster(o, list) {
  for (const m of mpList(o)) if (!list.includes(m)) delete m.neg;
  keepIn(o, 'gone', m => m.neg);
}

const figOfTalk = m => m.pos === 'out' || m.party === 'P' ? m.was : m; // 대화 상대의 명부 인물(교섭 의원은 자기 자신, 원외 인사는 그 전 명부 인물 was. 떠났으면 낡은 참조라 fig()가 거름)

function genMPs(o, keep = []) {
  const out = [...keep];
  for (const id of [...TR_IDS, 'O']) {
    const fs = shuffle(figList(o).filter(f => f.pos === 'd' && f.party === id && !out.includes(f)));
    for (const f of fs.slice(0, Math.max(0, (MP_N[id] ?? 3) - out.filter(m => m.party === id).length)))
      out.push(mpOf(o, f));
  }
  return out;
}

// 원외 인사: 당적이 있으면 그 당 노선, 없으면 제각각
function genOut(o) {
  const gender = random() < 0.3 ? 'F' : 'M', age = Math.round(randomBetween(40, 70)), [kind, f] = pick(OUT_ROLES), party = OUT_KIND[kind].indep ? null : pick(['A', 'A', 'B', 'B', 'C', 'D']), integ = Math.round(clamp(gauss() * 18 + 62, 10, 95));
  return { ...genRec(integ, !!OUT_KIND[kind].pub), id: ++o.seq, name: genName(gender, age), gender, age, pos: 'out', kind, title: OUT_KIND[kind].title, ...(OUT_KIND[kind].pol ? { job: pick(FIG_JOBS) } : {}), party, ideo: party ? o.parties[party]?.ideo : pick([-1, -0.5, 0, 0.5, 1]), k: pick(regionList).k,
    fame: Math.round(clamp(f + gauss() * 8, 5, 70)), skill: Math.round(randomBetween(40, 85)), integ, loyalty: Math.round(randomBetween(20, 80)), rel: o.parties?.[party]?.rel ?? 0 }; // 처음 친분은 소속 당과 우리 당의 관계(무당적은 0)
}

const genOuts = o => Array.from({ length: 8 }, () => genOut(o));

// 원외 인사 명부는 한 쪽(24명)까지. 교섭 명단(neg)에 없는 사람은 3턴마다 새 인물로 바뀜
const OUT_MAX = 24;

function outFill(o, churn = 0) {
  keepIn(o, 'outs', m => m.neg || talked(m) || random() >= churn); // 교섭한 사람은 명단에서 빼도 바뀌지 않음
  while (outList(o).length > OUT_MAX) { const m = outList(o).find(m => !m.neg && !talked(m)); if (!m) break; removeFrom(o, 'outs', m); } // 교섭 명단·교섭한 사람만 남으면 한 쪽을 넘겨도 둠
  while (outList(o).length < OUT_MAX) addTo(o, 'outs', genOut(o));
}

// 다른 당·무소속 광역단체장(region.chief는 명부 인물, figSync가 채움): 당이 바뀐 곳은 인물·행정 지지도를 새로, 지지도가 없으면 기본값
function rgovSync(o) {
  for (const r of Object.values(o.regions)) {
    if (!r.govParty || r.govParty === 'P') continue;
    if (r.chief && !(figOf(o, r.chief.id) === r.chief && r.chief.party === r.govParty)) { r.chief = undefined; r.ops = undefined; }
    r.ops ??= opsBase(r.govParty, r.k);
  }
}

// 우리 당 단체장: 인재풀 사람(pos gov)이 있으면 그 사람, 없으면 인재풀 밖 지사(box govs: 공모 후보로 당선·권한대행). 둘 다 없으면 이름 없는 지사를 새로 만듦. 아무도 가리키지 않는 인재풀 밖 지사는 치움
const poolGov = (o, k) => poolList(o).find(p => p.pos === 'gov' && p.k === k);
const govAnon = (o, k, x = {}) => { const g = random() < 0.2 ? 'F' : 'M', a = Math.round(randomBetween(45, 68)), p = { id: ++o.seq, name: genName(g, a), gender: g, age: a, skill: Math.round(randomBetween(40, 80)), ...x, party: 'P', pos: 'gov', k }; addTo(o, 'govs', p); return p; };

function pgovSync(o) {
  for (const r of Object.values(o.regions)) {
    if (r.govParty !== 'P') continue;
    const g = poolGov(o, r.k);
    if (g) r.chief = g; else if (!(r.chief?.box === 'govs' && o.people.get(r.chief.id) === r.chief)) r.chief = govAnon(o, r.k);
  }
  for (const p of [...listOf(o, 'govs')]) if (!Object.values(o.regions).some(r => r.chief === p && r.govParty === 'P')) removeFrom(o, 'govs', p);
}

const liveMPs = () => mpList().filter(m => figureById(m.id)?.pos === 'd');

