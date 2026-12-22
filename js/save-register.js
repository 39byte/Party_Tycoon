'use strict';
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
