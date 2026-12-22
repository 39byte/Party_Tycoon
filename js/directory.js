'use strict';
// ---------- 교섭: 결과 = 대표 역량 + 상대 진영(노선 차이) + 그동안의 관계 ----------
const REL_N = r => r >= 50 ? '동맹' : r >= 20 ? '우호' : r > -20 ? '보통' : r > -50 ? '냉랭' : '적대';
function relAdd(id, v, t) {
  if (party(id)?.rel === undefined) return;
  party(id).rel = clamp(party(id).rel + v, -100, 100);
  pushCap(game.relLog, { d: game.day, id, t, v }, 80);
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

// ---------- 정치인 명부: 다른 당 현직 의원·광역단체장, 그리고 공천받은 후보 ----------
// S.figs: { id, name, gender, age, party, k, pos('d' 지역구·'pr' 비례·'gov' 광역단체장·'cand' 후보), job(출신 직업), fame, skill, integ, rec, ban, hit(최근 의혹 보도일), news(보도된 의혹) }
// 우리 당 사람은 인재풀(S.pool)에 있어 명부에 없음. 교섭 명단 의원은 명부 인물 그대로(neg), 다른 당 지사는 region.chief가 명부의 그 사람(Person)을 가리킴
const figOf = (o, id) => { if (id == null) return false; const f = id instanceof Person ? (o.people.get(id.id) === id ? id : undefined) : o.people.get(id); return f?.box === 'figs' ? f : undefined; }; // id는 번호 또는 Person 참조(참조는 아직 명부에 있어야 함)
const figureById = id => figOf(game, id);
const govFig = k => { const p = region(k).chief; return p && figureById(p.id) === p ? p : undefined; }; // 다른 당 지사 인물(명부에 아직 있을 때만)
// ---------- 인물 조회 창구 ----------
// 인물 번호(uid)는 게임 전체에서 하나뿐이라 접두사 없이 어느 목록에 있든 S.people에서 곧바로 찾음
const KIND_OF = { pool: 'pool', figs: 'fig', outs: 'out' };
const lookup = uid => { // [어느 목록, 인물] | undefined. gone·인재풀 사람은 못 찾음. 빈칸·null은 대표(0)로 잘못 읽히지 않게 막음
  const p = game.people.get(uidOf(uid)); if (p && KIND_OF[p.box]) return [KIND_OF[p.box], p];
};
const personOfUid = uid => lookup(uid)?.[1];
// 조건(어느 목록 kind, 소속 party, 직책 pos)에 맞는 인물. 우리 인재(pool)의 소속은 'P'
const people = ({ kind, party: pt, pos } = {}) => Object.entries(KIND_OF).filter(([, k]) => !kind || k === kind).flatMap(([box, k]) => (listOf(game, box) || []).filter(p => (pt == null || (k === 'pool' ? 'P' : p.party) === pt) && (pos == null || p.pos === pos)));
// 저장 ↔ 메모리: 인물 기록 배열 ↔ uid → Person Map(남이 만든 파일이라 번호가 없거나 겹치면 새 번호)
SaveFormat.register('people', (rows, o) => {
  if (rows instanceof Map) return rows;
  const m = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const p = Person.fromRecord(r);
    if (!Number.isFinite(p.id) || m.has(p.id)) p.id = ++o.seq;
    m.set(p.id, p);
  }
  return m;
}, o => { // 대화 내역의 출처 ref.person(uid)을 Person 참조로 이음. 저장소에 없는 번호는 칸을 버림(party·ik·d만 남음)
  for (const p of o.people.values()) if ('was' in p) { const q = refOf(o, p.was); if (q) p.was = q; else delete p.was; } // 원외 인사가 되기 전 명부 인물(was): 저장소에 없으면 칸을 버림
  for (const p of o.people.values()) for (const t of Array.isArray(p.talk) ? p.talk : []) if (t?.ref && typeof t.ref === 'object' && 'person' in t.ref) { const q = refOf(o, t.ref.person); if (q) t.ref.person = q; else delete t.ref.person; }
  for (const p of o.people.values()) for (const t of Array.isArray(p.talk) ? p.talk : []) if (t && typeof t.ab === 'number') { const q = refOf(o, t.ab); if (q) t.ab = q; else delete t.ab; } // 인물평 대상 ab: 번호 → Person(저장소에 없으면 칸을 버림), 대통령 직 키(문자열)는 그대로
}, m => [...m.values()].map(p => p.record(m)));
// 진행 중 사건 S.inc[].person: 사건의 주인공(명부 또는 우리 인재풀 Person 참조, 저장 uid). 파티 루머엔 칸 없음. 저장소에 없거나 그 두 상자 밖이면 칸을 버림(보도일에 incReport가 조용히 치움)
SaveFormat.register('inc', v => Array.isArray(v) ? v : [], o => { for (const x of o.inc) if (x && typeof x === 'object' && 'person' in x) { const p = refOf(o, x.person); if (/^(figs|pool)$/.test(p?.box)) x.person = p; else delete x.person; } }, (v, o) => v.map(x => refOut(o, x, 'person', /^(figs|pool)$/)));
// 저장 ↔ 메모리: 지역 기록 { 지역: {…} } ↔ 지역 인스턴스 { 지역: Region }. 단체장 chief는 저장에선 uid, 메모리에선 Person(link가 잇고, 저장소에 없는 번호는 버려 figSync·pgovSync가 새로 채움). 지역마다 하나씩 항상 만듦(남이 만든 파일에 없어도)
SaveFormat.register('regions', (rec, o) => rec?.[regionList[0].k] instanceof Region ? rec : Object.fromEntries(regionList.map(r => [r.k, Region.fresh(r.k, rec?.[r.k] && typeof rec[r.k] === 'object' ? rec[r.k] : {})])), o => { for (const r of Object.values(o.regions)) { const p = r.chief == null ? undefined : toPerson(o, r.chief); r.chief = /^(pool|figs|govs)$/.test(p?.box) ? p : undefined; } }, m => Object.fromEntries(Object.keys(m).map(k => [k, m[k].record()])));
// 저장 ↔ 메모리: 정당 기록 { 당: {…} } ↔ 정당 인스턴스 { 당: Party }. 우리 당·기본 4당·무소속은 항상 만듦(남이 만든 파일에 없어도), 분당 신당은 기록에 있는 것만
SaveFormat.register('parties', rec => rec?.P instanceof Party ? rec : Object.fromEntries([...['P', ...CORE_IDS, 'O'], ...Object.keys(rec || {}).filter(id => XIDS.includes(id))].map(id => [id, Party.fresh(id, rec?.[id] && typeof rec[id] === 'object' ? rec[id] : {})])), undefined, (m, o) => Object.fromEntries(Object.keys(m).map(id => [id, m[id].record(o)])));
// 인물을 가리키는 칸은 메모리에선 Person 참조, 저장에선 uid(불러올 때 link가 이음. 저장소에 없거나 우리 인재풀을 떠난 번호는 버림)
for (const key of ['pledges', 'prList']) SaveFormat.register(key, v => v, o => { o[key] = (Array.isArray(o[key]) ? o[key] : []).map(id => id == null || id === '' ? undefined : o.people.get(+id)).filter(p => p?.box === 'pool'); }, (v, o) => (v || []).filter(p => o.people.get(p.id) === p && p.box === 'pool').map(p => p.id));
// 저장 ↔ 메모리: 사건·법안 기록 ↔ 종류별 인스턴스(kind로 클래스를 고름). 거부권 대기 큐 안의 법안도 같음. 사건의 고발 대상(acc.person)·법안의 발의 의원(sponsor)은 메모리에선 Person 참조, 저장에선 uid(저장소에 없으면 버림)
const recs = v => (Array.isArray(v) ? v : []).filter(r => r && typeof r === 'object');
const billsIn = o => [...o.assembly.bills, ...o.presidency.vetoWait.map(w => w.b)]; // 계류 법안 + 거부권 대기 법안
// 인물 칸(필드 이름 person) 도우미: 저장 uid ↔ Person 참조. 저장소에 없는 번호는 칸째 버림. refOut은 저장소 안 사람만 uid로 내고 낡은 참조는 칸째 뺌
const refOf = (o, id) => { const p = id instanceof Person ? id : o.people.get(uidOf(id)); return p instanceof Person ? p : undefined; };
const refIn = (o, x, key = 'person') => { if (x && typeof x === 'object' && key in x) { const p = refOf(o, x[key]); if (p) x[key] = p; else delete x[key]; } };
// 저장할 때 참조는 그 사람이 저장소에 있는 같은 객체이고 자리에 맞는 상자(box)에 있을 때만 남김(같은 인스턴스가 다른 상자로 옮겨 가면 그 자리의 참조는 낡은 것)
const FIGS = /^figs$/;
const refLive = (o, p, box) => o.people.get(p.id) === p && (!box || box.test(p.box));
const refOut = (o, x, key = 'person', box) => x && typeof x === 'object' && x[key] instanceof Person ? { ...x, [key]: refLive(o, x[key], box) ? x[key].id : undefined } : x;
const toPerson = (o, id) => { const p = id instanceof Person ? id : o.people.get(+id); return p instanceof Person ? p : undefined; };
SaveFormat.register('cases', rows => recs(rows).map(r => r instanceof Case ? r : Case.from(r)), o => { for (const c of o.cases) { refIn(o, c.pen); if (c.acc && typeof c.acc === 'object') { const a = c.acc;
  if ('person' in a) { const p = toPerson(o, a.person); if (p) a.person = p; else delete a.person; }
  if ('party' in a) { const p = o.parties[a.party]; if (p && a.party !== 'P') a.party = p; else delete a.party; }
  if ('pres' in a) a.pres = a.pres ? presidency : false; } } });
// 저장 ↔ 메모리: 공천 기록. 등록한 지역구 후보(reg.dist[])와 작성 중인 초안 자리(draft.reg[지역].slots[])의 district는 저장에선 선거구 번호(District.toJSON), 메모리에선 선거구 객체. 모르는 번호의 후보는 버림
// 다른 당 공천 자리(c.slates[자리][당]·c.lists[당][], 보궐 포함)의 사람: 메모리에선 명부 Person 참조(person), 저장에선 uid. 저장소에 없거나 명부 밖이면 칸을 비워 발표일이 지난 자리는 새 사람으로 채움(rvFill·byeFill)
const slotIn = (o, x) => { if (x && typeof x === 'object' && 'person' in x) { const f = refOf(o, x.person); if (f?.box === 'figs') x.person = f; else delete x.person; } };
const mapV = (m, f) => m && typeof m === 'object' ? Object.fromEntries(Object.entries(m).map(([k, v]) => [k, f(v)])) : m;
const listV = (a, f) => Array.isArray(a) ? a.map(f) : a;
// 초안 후보(state 'draft')의 사람: 메모리 Person 참조(우리 인재풀) / 저장 uid(빈 자리 null). 저장소에 없거나 인재풀 밖이면 자리는 null(nomFill이 새 사람으로 채움), 비례 지정에선 빠짐
const poolRef = (o, id) => { const p = refOf(o, id); return p?.box === 'pool' ? p : null; };
const objs = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
const refId = (o, p) => p instanceof Person && refLive(o, p, /^pool$/) ? p.id : null;
// 선거 저장 ↔ 메모리(S.elections: 본선거와 보궐 bye<id>. 같은 모양, 칸 설명은 savefmt.js).
// 자리·명부의 사람: 우리 당(P) 기록은 person(저장소에 없으면 칸을 버려 스냅숏만 남음), 다른 당은 명부 인물. 낡은 참조는 저장에서 칸째 뺌
const eachParty = (m, f) => mapV(m, s => s && Object.fromEntries(Object.entries(s).map(([id, x]) => [id, f(id, x)])));
const campOut = (o, c) => {
  if (!c || typeof c !== 'object') return c;
  const r = { ...c }, ref = (id, x) => x?.state === 'draft' ? { ...x, person: refId(o, x.person) } : refOut(o, x, 'person', id !== 'P' ? FIGS : c.type === 'bye' ? /^pool$/ : undefined);
  if (r.slates) r.slates = eachParty(r.slates, ref);
  if (r.lists) r.lists = Object.fromEntries(Object.entries(r.lists).map(([id, a]) => [id, listV(a, x => ref(id, x))?.filter(x => x?.state !== 'draft' || x.person != null)]));
  return r;
};
SaveFormat.register('elections', v => v && typeof v === 'object' ? v : {}, o => {
  for (const c of Object.values(o.elections)) {
    if (!c) continue;
    for (const s of Object.values(c.slates || {})) for (const [id, x] of Object.entries(s || {})) if (id !== 'P') slotIn(o, x);
    for (const [id, a] of Object.entries(c.lists || {})) if (Array.isArray(a)) {
      if (id !== 'P') { a.forEach(x => slotIn(o, x)); continue; }
      c.lists.P = objs(a).filter(x => x.state !== 'draft' || (x.person = poolRef(o, x.person)));
      for (const x of c.lists.P) if (x.state !== 'draft') refIn(o, x);
    }
    for (const s of Object.values(c.slates || {})) { // 초안 후보: 모르는 선거구의 칸은 버림
      const x = s?.P; if (x?.state !== 'draft') continue;
      if (c.type === 'nat') { if (!DIST[x.district]) { delete s.P; continue; } x.district = DIST[x.district]; }
      x.person = poolRef(o, x.person);
    }
    if (c.type === 'bye') { const x = c.slates?.[c.k]?.P; if (x && 'person' in x) { const p = refOf(o, x.person); if (p?.box === 'pool') x.person = p; else delete x.person; } continue; }
    const f = c.filings?.P; if (!f) continue;
    f.races = (Array.isArray(f.races) ? f.races : []).filter(k => { // 모르는 선거구의 후보 기록은 버림
      const x = c.slates?.[k]?.P; if (!x || typeof x !== 'object') return false;
      if (c.type === 'nat') { if (!DIST[x.district]) { delete c.slates[k].P; return false; } x.district = DIST[x.district]; }
      refIn(o, x); return true;
    });
  }
}, (v, o) => mapV(v, c => campOut(o, c)));
// 입장 대기 S.stand[]: 다른 당 지사 역점사업(kind 'rgov')의 발표자 person(명부 Person 참조, 저장 uid. 옛 fid). 저장소에 없거나 명부 밖이면 칸을 버려 이름 스냅숏 gn만 남음
SaveFormat.register('stand', v => Array.isArray(v) ? v : [], o => { for (const x of o.stand) if (x && typeof x === 'object' && 'person' in x) { const f = refOf(o, x.person); if (f?.box === 'figs') x.person = f; else delete x.person; } }, (v, o) => v.map(x => refOut(o, x, 'person', FIGS)));
// 저장 ↔ 메모리: 언론사 기록 [{ name, hall, pres, gov, reg, scandal, head }] ↔ Outlet 인스턴스(소식은 News 하위 클래스). 기본 언론사 6곳은 항상 이 순서로 앞에 만듦(남이 만든 파일에 없어도. press.outlet이 번호로 고름), 모르는 이름은 뒤에 그대로
SaveFormat.register('outlets', rec => { const rs = (Array.isArray(rec) ? rec : []).filter(r => r && typeof r === 'object' && typeof r.name === 'string'), has = n => rs.find(r => r.name === n && r), mk = r => r instanceof Outlet ? r : Outlet.from(r);
  return [...SaveFormat.OUTLET_NAMES.map(n => mk(has(n) || { name: n })), ...rs.filter(r => !SaveFormat.OUTLET_NAMES.includes(r.name)).map(mk)]; });
SaveFormat.register('queue', q => Array.isArray(q) ? q : [], o => { for (const q of o.queue) refIn(o, q); }, (v, o) => v.map(q => refOut(o, q)));
// 대통령(person·cab 내각)과 예약 이벤트(later[].q)의 인물 칸도 같음. 인물이 인재풀을 떠난 뒤의 낡은 참조는 읽는 쪽이 alive로 거름
SaveFormat.register('presidency', r => r instanceof Presidency ? r : Presidency.from({ ...r, vetoWait: (Array.isArray(r?.vetoWait) ? r.vetoWait : []).filter(w => w?.b && typeof w.b === 'object').map(w => ({ b: w.b instanceof Bill ? w.b : Bill.from(w.b), y: Number.isFinite(w.y) ? w.y : 0 })) }), o => {
  const P = o.presidency; refIn(o, P); if (P.xpm !== undefined) { const f = refOf(o, P.xpm); if (f?.box === 'figs') P.xpm = f; else delete P.xpm; }
  for (const [key, box] of [['cab', 'pool'], ['rcab', 'figs']]) if (key in P) { const c = P[key] && typeof P[key] === 'object' ? P[key] : {}; for (const k in c) { const p = refOf(o, c[k]); if (p?.box === box) c[k] = p; else delete c[k]; } P[key] = c; }
}, (P, o) => P.record(o));
SaveFormat.register('later', l => Array.isArray(l) ? l : [], o => { for (const x of o.later) if (x?.q && typeof x.q === 'object') refIn(o, x.q); }, (v, o) => v.map(x => x?.q ? { ...x, q: refOut(o, x.q) } : x));
// 국회 기록: 표결 기록의 법안 참조(bill)는 법안이 아직 계류 중이거나 거부권 대기 중일 때만 이음(끝난 법안은 제목·표결 스냅숏만 남음)
SaveFormat.register('assembly', Assembly.from, o => {
  const a = o.assembly;
  for (const b of billsIn(o)) if ('sponsor' in b) { const p = toPerson(o, b.sponsor); if (p) b.sponsor = p; else delete b.sponsor; }
  for (const v of a.votes) if ('bill' in v) { const b = v.bill instanceof Bill ? v.bill : billsIn(o).find(x => x.id === v.bill); if (b) v.bill = b; else delete v.bill; }
  a.audQ = a.audQ.map(id => id == null || id === '' ? undefined : toPerson(o, id)).filter(p => p?.box === 'pool');
}, (a, o) => ({ votes: a.votes.map(v => !('bill' in v) ? v : Object.fromEntries(Object.entries(v).flatMap(([k, x]) => k !== 'bill' ? [[k, x]] : billsIn(o).includes(x) ? [[k, x.id]] : []))), passed: a.passed, lawN: a.lawN, bills: a.bills, rdone: a.rdone, blun: a.blun, audW: a.audW,
  audQ: a.audQ.filter(p => o.people.get(p.id) === p && p.box === 'pool').map(p => p.id), audT: a.audT, billOff: a.billOff, billSide: a.billSide, voteOff: a.voteOff, billNew: a.billNew }));
// 무작위 인물(명부에 넣기 전 능력치만). x에 준 값은 그대로 씀
function figSpec(pos, x = {}) {
  const gender = x.gender || (x.name ? (FEMALE_NAMES.includes(x.name.slice(1)) ? 'F' : 'M') : random() < 0.22 ? 'F' : 'M'), integ = x.integ ?? Math.round(clamp(gauss() * 15 + 60, 10, 95));
  const age = x.age || Math.round(randomBetween(40, 70)), wins = x.wins ?? (/^(d|pr|gov)$/.test(pos) ? clamp(Math.round((age - 40) / 8), 1, 4) : 0); // 처음부터 자리에 있던 사람은 나이만큼 당선 경력(1~4번)
  return { name: x.name || genName(gender, age), gender, age, job: x.job || pick(FIG_JOBS), ...(wins && { wins }),
    fame: x.fame ?? Math.round(randomBetween(pos === 'cand' ? 8 : 20, pos === 'gov' ? 60 : 45)), skill: x.skill ?? Math.round(randomBetween(40, 85)), integ, ...(x.rec ? { rec: x.rec, ban: !!x.ban } : genRec(integ, true)) };
}
const bestCand = xs => xs.reduce((a, b) => Logic.candScore(b) > Logic.candScore(a) ? b : a);
// 지역구가 없는 인물(비례·대선 후보)의 출신 지역(k): 인구 × 그 당 강세 지역
const figHome = id => wRegion(r => ideoFit(party(id).ideo, r.leanNow)).k;
function genFig(o, party, k, pos, x = {}, from) { // from: 명부로 옮길 같은 Person(능력치는 x에서 읽음). 없으면 새로 만들거나 인재풀에서 떼어 낸 x를 옮김
  const uid = x.pos === 'fpool' ? x.id : x.uid; // 인재풀에 있던 사람은 번호 그대로(그 번호가 이미 명부에 있으면 새로)
  const spec = { ...figSpec(pos, x), ...(x.home && { home: x.home }), party, k, pos };
  // 인재풀에서 떼어 낸 같은 사람(Person)이면 새로 만들지 않고 그 인스턴스를 명부로 옮김
  let f;
  const mv = from || (x instanceof Person && x.pos === 'fpool' ? x : null);
  if (mv) f = recast(o, mv, 'figs', spec);
  else { f = { id: uid != null && !figOf(o, uid) ? uid : ++o.seq, ...spec }; addTo(o, 'figs', f); }
  // 청렴이 낮을수록 언젠가 터질 일을 안고 있음(후보는 낙선하면 명부에서 빠지니 덜 만듦)
  if (random() < (100 - f.integ) / 100 * (pos === 'cand' ? 0.1 : 0.25)) incNew(o, f, randomBetween(20, 540));
  return f;
}
// 명부에서 뺌. 그 사람 사건도 지움(우리 당으로 온 사람 몫은 남김)
function figDrop(o, f) {
  if (!f) return;
  // 이 사람과 교섭한 적이 있으면(교섭 명단·명단에서 뺀 보관분) 원외 인사로 옮겨 친분·대화 내역을 이어 감
  const was = { d: 'exMP', pr: 'exMP', gov: 'exGov' }[f.pos];
  const live = figList(o).includes(f), out = live && was && talked(f);
  if (out) recast(o, f, 'outs', outShape(o, f, was)); // 같은 인스턴스가 원외 인사로(참조는 그대로, 명부 칸의 참조는 fig()가 거름)
  else keepIn(o, 'figs', x => x !== f);
  if (live && !out && f.neg) addTo(o, 'gone', f); // 교섭 명단에 있던 사람은 다음 총선까지 명단에 남음
  o.inc = o.inc.filter(x => x.person !== f); // 그 사람의 사건은 보도 전에 사라짐(우리 당으로 옮겨 간 사건은 같은 인스턴스를 그대로 가리킴)
}
// 의석·지사 수에 맞춰 명부를 채우거나 줄임. 교섭 명단 의원은 끝까지 남김
function figSync(o) {
  if (!figList(o)) setList(o, 'figs', []);
  o.inc ??= [];
  // 줄일 때는 교섭 명단 의원을 맨 뒤로 미뤄 남김(busy)
  const busy = new Set(mpList(o).map(m => m.id));
  for (const id of [...TR_IDS, 'O']) {
    for (const r of regionList) {
      const n = o.parties[id].seatRec.d[r.k] || 0, has = figList(o).filter(f => f.pos === 'd' && f.party === id && f.k === r.k).sort((a, b) => busy.has(a.id) - busy.has(b.id));
      has.slice(0, Math.max(0, has.length - n)).forEach(f => figDrop(o, f));
      for (let i = has.length; i < n; i++) genFig(o, id, r.k, 'd');
    }
    const prs = figList(o).filter(f => f.pos === 'pr' && f.party === id), n = o.parties[id].seatRec.pr || 0;
    prs.slice(n).forEach(f => figDrop(o, f));
    for (let i = prs.length; i < n; i++) genFig(o, id, figHome(id), 'pr');
  }
  figList(o).filter(f => f.pos === 'gov' && o.regions[f.k].chief !== f).forEach(f => figDrop(o, f));
  for (const r of Object.values(o.regions)) if (r.govParty && r.govParty !== 'P' && !(r.chief && figOf(o, r.chief.id) === r.chief)) r.chief = genFig(o, r.govParty, r.k, 'gov');
  poolSync(o); rcabSync(o);
}
// 다른 당 인재풀(창구 fpoolRows(당)): 당마다 현직 의원·단체장을 포함해 400명. 비례 공천은 이 풀에서 뽑고, 풀은 늘 400명으로 채움
const FPOOL = 400;
// 다른 당이 집권하면 총리·장관 다섯 자리도 그 당 인재풀에서(후보 점수가 높은 사람부터). 내각이 바뀌면(presidency.rcab 비움) 새로 뽑음
const cabN = f => CAB.find(c => c.k === f.cab)?.n || '장관';
function rcabSync(o) {
  const pr = o.presidency, id = pr.party, on = id !== 'P' && fpoolRows(id, o), cab = on ? (pr.rcab ??= {}) : (pr.rcab = {});
  figList(o).filter(f => f.pos === 'min' && !(on && f.party === id && cab[f.cab] === f) && !(id === 'P' && pr.xpm === f)).forEach(f => figDrop(o, f));
  if (on) for (const c of CAB) if (!figOf(o, cab[c.k])) { const b = poolBest(id, 'nat', null, null, o); if (b) { poolTake(id, b, o); const f = genFig(o, id, b.home || figHome(id), 'min', b); f.cab = c.k; cab[c.k] = f; } }
}
function poolSync(o) {
  fpoolInit(o);
  for (const id of [...TR_IDS]) {
    const room = Math.max(0, FPOOL - figList(o).filter(f => f.party === id && f.pos !== 'cand').length);
    fpoolTrim(o, id, room);
    while (fpoolRows(id, o).length < room) fpoolAdd(o, id, { ...figSpec('cand'), home: figHome(id) });
  }
}
const figParty = f => party(f.party).label;
const figWho = f => f.pos === 'gov' ? `${region(f).title} ${f.name}(${figParty(f)})` : f.pos === 'min' ? `${cabN(f)} ${f.name}(${figParty(f)})` : `${figParty(f)} ${f.name} ${f.pos === 'cand' ? '후보' : '의원'}`;
// 선거 뒤: 이긴 후보는 현직(pos)으로, 진 후보·물러난 현직은 명부에서 뺌. 비례는 새 임기마다 새 명부
function figElect(c, pos, wins) {
  const won = new Set(wins.map(w => w.person?.id).filter(Boolean)), mine = new Set(rvFids(c));
  figList().filter(f => (f.pos === pos || (pos === 'd' && f.pos === 'pr') || (f.pos === 'cand' && mine.has(f.id))) && !won.has(f.id)).forEach(f => figDrop(game, f));
  for (const w of wins) { const f = figureById(w.person); if (f) { f.pos = pos; f.k = w.k; wonBy(f); } }
  figSync(game);
}

