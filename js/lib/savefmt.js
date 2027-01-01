// 정당 키우기 — 저장 파일 형식. 형식 감지·칸 모양·직렬화/복원 층. 순수 JSON 함수(게임 전역·DOM 없음): 브라우저와 node(test.js) 양쪽에서 사용.
// 형식 4(현재): 저장은 항상 o.v = 4. 선거는 o.elections 하나(본선거 키 nat·gov·pres + 보궐 bye<id>). 형식 3은 up4가 선거 칸만 바꾸고, 그 밖의 칸은 같음(doc/save-v3.md).
// 형식 1·2(옛): detect가 1·2를 돌려주면 legacy.js가 형식 3으로 바꾼 뒤 up4를 거쳐 같은 길을 감. 옛 형식의 규칙은 모두 legacy.js에만 있음.
// 저장 파일은 남이 만든 것일 수 있어, 모든 형식에서 칸 모양(배열·숫자)을 여기서 바로잡음.
(function (globalScope) {
  const VERSION = 4, VOTES_MAX = 20, PASSED_MAX = 20, RESULTS_MAX = 8; // RESULTS_MAX: 선거 종류(대선·총선·지선·보궐)마다

  // 저장 파일 모양인지와 형식 번호(1·2 옛 형식, 3 현재. 0이면 저장 파일이 아님). 새 형식 번호가 생기면 여기서 걸러 냄
  const detect = o => o && typeof o === 'object' && (o.v >= 3 ? o.parties && typeof o.parties === 'object' : o.party) && [1, 2, 3, 4].includes(o.v) ? o.v : 0; // v3·v4는 정당 기록(parties), 옛 형식은 우리 당 정의(party)로 저장 파일인지 봄

  // 선거 결과의 종류: 대통령선거 'pres' | 보궐 'bye' | 국회의원선거 'nat' | 그 밖(지방선거) 'gov'
  const resKind = r => r.kind || (/대통령/.test(r.name) ? 'pres' : r.bye ? 'bye' : /국회의원/.test(r.name) ? 'nat' : 'gov');
  const list = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];

  // 지역 소식 이관(옛 최상위 rnews·rcur·rdes → regions[k].news). 옛 칸이 있을 때만 하고 옮긴 뒤 그 칸을 지워 여러 번 불러도 같음
  //  · 현안(rcur)은 소식의 옛 연결 번호(r)로 찾아 pj·bad·until을 소식에 붙임. 짝이 없으면 소식 한 건으로 살림
  //  · 지정(rdes)은 소식의 des 표시. 밀려나 없는 소식이면 같은 번호로 소식 한 건을 만들어 살림
  //  · r는 옛 연결 번호였고, 이제는 '실제 문제에서 나온 소식' 표시(1 또는 없음)
  function moveNews(save) {
    if (!('rnews' in save) && !('rcur' in save) && !('rdes' in save)) return;
    const items = list(save.rnews).map(x => ({ ...x })), cur = list(save.rcur), des = list(save.rdes);
    const byRegion = new Map(), byId = new Map(), linked = new Set();
    for (const x of items) { if (x.r) byRegion.set(x.r, x); byId.set(x.id, x); }
    const issue = c => { const v = { until: c.until }; if (c.pj) v.pj = c.pj; if (c.bad) v.bad = c.bad; return v; };
    for (const c of cur) { const x = byRegion.get(c.id); if (x) { linked.add(c.id); Object.assign(x, issue(c)); } }

    for (const d of des) { // 지정한 소식 표시. 연결된 현안이 아직 짝 없이 남아 있으면 이 소식에 붙임
      let x = byId.get(d.nid);
      if (!x) { x = { id: d.nid, d: d.d, k: d.k, t: d.t }; items.push(x); byId.set(d.nid, x); }
      x.des = 1; if (d.rid) x.r = 1;
      const c = d.rid && cur.find(q => q.id === d.rid);
      if (c && !linked.has(c.id) && !x.until) { linked.add(c.id); Object.assign(x, issue(c)); }
    }

    for (const c of cur) if (!linked.has(c.id)) items.push({ id: c.id, d: c.d, k: c.k, t: c.t, r: 1, ...issue(c) }); // 소식이 이미 밀려난 현안
    for (const x of items) { if (x.r) x.r = 1; else delete x.r; }

    for (const x of items.sort((a, b) => a.id - b.id)) {
      if (typeof x.k !== 'string') continue;
      const rec = save.regions && typeof save.regions === 'object' ? save.regions : (save.regions = {});
      const r = rec[x.k] && typeof rec[x.k] === 'object' ? rec[x.k] : (rec[x.k] = {});
      (r.news ??= []).push(x);
    }

    delete save.rnews; delete save.rcur; delete save.rdes;
  }

  // 언론 객체화: 옛 최상위 wire(국회·청와대·지방 정부·지역 소식)·news(이번 주 헤드라인)·briefs[].news·briefs[].notes(법안 진행 문장)를 언론사 기록 outlets로 옮김.
  // 옛 칸이 있을 때만 하고 옮긴 뒤 그 칸을 지워 여러 번 불러도 같음. 언론사 기록: { name, hall, pres, gov, reg, scandal, head } (분류별 소식 배열). 소식: { id, d, t, kind?, ref?, i?, a? }
  //  · 헤드라인(head)은 언론사(옛 s)를 따라가고 제목은 t로, 날짜 d는 브리핑 날짜. 이번 주 헤드라인(옛 news)은 마지막 브리핑과 같으면 건너뜀(같은 소식을 두 번 올리지 않음)
  //  · 옛 wire 소식은 언론사가 없었으므로 문구로 언론사를 정함(outletIdx. 난수 안 씀). 분류 c가 모르는 값이면 국회(hall)
  //  · 옛 브리핑의 법안 진행 문장(notes)은 그 브리핑 날짜의 국회 소식으로
  const OUTLET_NAMES = ['한빛일보', '새아침신문', 'KBC 뉴스', '연합통신', '경제매일', '시사인사이트'];
  const PRESS_C = ['hall', 'pres', 'gov', 'reg', 'scandal'], WEEK = 7;
  const outletIdx = t => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % OUTLET_NAMES.length; };
  const blankOutlet = name => ({ name, hall: [], pres: [], gov: [], reg: [], scandal: [], head: [] });

  function moveOutlets(save) {
    if (!Array.isArray(save.outlets)) save.outlets = OUTLET_NAMES.map(blankOutlet);
    const briefs = Array.isArray(save.briefs) ? save.briefs.filter(b => b && typeof b === 'object') : [];
    if (!('wire' in save) && !('news' in save) && !briefs.some(b => 'news' in b || 'notes' in b)) return;

    const validOutlets = save.outlets.filter(x => x && typeof x === 'object' && typeof x.name === 'string');
    const outlet = name => validOutlets.find(x => x.name === name) || (validOutlets.push(blankOutlet(name)), validOutlets.at(-1));
    for (const n of OUTLET_NAMES) outlet(n);

    const items = []; let order = 0; // 날짜 → 종류(헤드라인 0 < 법안 진행 1 < 소식 2) → 원래 순서로 정렬해 번호를 매김
    const addItem = (d, kind, box, arr, x) => items.push({ d, kind, ord: order++, box, arr, x });

    const byText = t => outlet(OUTLET_NAMES[outletIdx(t)]), day0 = d => Number.isFinite(d) ? d : 0;
    const heads = (d, ns) => { for (const n of list(ns)) if (typeof n.h === 'string') addItem(d, 0, outlet(typeof n.s === 'string' ? n.s : OUTLET_NAMES[0]), 'head', { t: n.h, ...(n.i && { i: n.i }), ...(Array.isArray(n.a) && n.a.length && { a: n.a }) }); };
    const signature = ns => JSON.stringify(list(ns).map(n => [n.s, n.h])), lastSig = briefs.length ? signature(briefs.at(-1).news) : null; // 지우기 전의 마지막 브리핑 헤드라인
    for (const b of briefs) { heads(day0(b.d), b.news); for (const t of Array.isArray(b.notes) ? b.notes : []) if (typeof t === 'string') addItem(day0(b.d), 1, byText(t), 'hall', { t }); delete b.news; delete b.notes; }
    if (Array.isArray(save.news) && signature(save.news) !== lastSig) heads(Math.floor(day0(save.day) / WEEK) * WEEK, save.news); // 이번 주 헤드라인(마지막 브리핑과 같으면 이미 담김)
    for (const x of list(save.wire)) if (typeof x.t === 'string') addItem(day0(x.d), 2, byText(x.t), PRESS_C.includes(x.c) ? x.c : 'hall', { t: x.t });

    items.sort((p, q) => p.d - q.d || p.kind - q.kind || p.ord - q.ord);
    for (const e of items) e.box[e.arr].push({ id: ++save.seq, d: e.d, ...e.x });
    save.outlets = validOutlets; delete save.wire; delete save.news;
  }

  // 종류마다 뒤에서 max건만 남김(순서는 그대로)
  function trimResults(rs, max = RESULTS_MAX) {
    const n = {}; return rs.slice().reverse().filter(r => (n[resKind(r)] = (n[resKind(r)] || 0) + 1) <= max).reverse();
  }

  // 칸 모양 바로잡기(옛·현재 모두. 여러 번 불러도 결과가 같음). o.seq는 표결·선거 결과 번호를 받는 공용 번호표
  function shape(save) {
    moveNews(save);
    if (!Number.isFinite(save.seq)) save.seq = 0;
    moveOutlets(save);
    save.results = list(save.results); save.results.forEach(r => r.id ??= ++save.seq);
    save.results = trimResults(save.results);
    moveUnityToParties(save);
    movePostsToPeople(save);
    trimAssembly(save);
    return save;
  }

  // 결속·분당 타이머는 당 기록이 가짐. 옛 저장의 최상위 unity·runi·splitT, 다른 당 rx.thr을 옮김
  function moveUnityToParties(save) {
    if (!save.parties || typeof save.parties !== 'object') return;
    const setDefault = (id, key, v) => { if (save.parties[id] && typeof save.parties[id] === 'object' && v !== undefined) save.parties[id][key] ??= v; };
    if ('unity' in save) { setDefault('P', 'unity', save.unity); delete save.unity; }
    if (save.runi && typeof save.runi === 'object') for (const id in save.runi) setDefault(id, 'unity', save.runi[id]);
    delete save.runi;
    if ('splitT' in save) { setDefault('P', 'splitT', save.splitT); delete save.splitT; }
    for (const id in save.parties) { const x = save.parties[id]; if (x && typeof x.rx === 'object' && x.rx && 'thr' in x.rx) { setDefault(id, 'splitT', x.rx.thr); delete x.rx.thr; } }

    // 다른 당(P·O 제외)의 이번 주 방침(옛 최상위 rplan)·공세 성적(옛 최상위 amem의 당 키)은 당 기록이 가짐.
    // 옮긴 키만 지움. 당 기록에 이미 그 칸이 있으면 최상위 값은 그대로 둠(데이터 잃지 않음). rplan은 당이 없는 키를 버림(읽는 곳 없음).
    // amem의 사건 키(self·smear·accuse)는 당 id가 아니므로 최상위 amem에 남음.
    const other = id => id !== 'P' && id !== 'O' && save.parties[id] && typeof save.parties[id] === 'object';

    if (save.rplan && typeof save.rplan === 'object') {
      for (const id in save.rplan) if (other(id) && save.parties[id].plan === undefined) { setDefault(id, 'plan', save.rplan[id]); delete save.rplan[id]; } else if (!other(id)) delete save.rplan[id];
      if (!Object.keys(save.rplan).length) delete save.rplan;
    }

    if (save.amem && typeof save.amem === 'object') for (const id in save.amem) if (other(id) && save.parties[id].amem === undefined) { setDefault(id, 'amem', save.amem[id]); delete save.amem[id]; }
  }

  // 당직·대표 자리는 인물 기록이 가짐(dpost = { p: 당 id, k: 자리 }). 옛 저장: 최상위 posts(우리 당 자리 → 인물 uid), 다른 당 rx.posts·rx.lead(uid), 인물 기록의 leader 칸
  function movePostsToPeople(save) {
    if (!Array.isArray(save.people)) return;
    const byUid = new Map(save.people.filter(r => r && typeof r === 'object').map(r => [+r.uid, r]));
    const seatOld = (uid, id, k, box) => { const r = byUid.get(+uid); if (r && r.box === box && !r.dpost) r.dpost = { p: id, k }; };
    for (const r of byUid.values()) if ('leader' in r) { if (r.leader && r.box === 'pool' && !r.dpost) r.dpost = { p: 'P', k: 'lead' }; delete r.leader; }
    if (save.posts && typeof save.posts === 'object') for (const k of Object.keys(save.posts)) seatOld(save.posts[k], 'P', k, 'pool');
    for (const r of byUid.values()) if (r.dpost && !(r.dpost.p === 'P' ? r.box === 'pool' : r.box === 'figs')) delete r.dpost; // 제 상자를 떠난 사람의 낡은 자리는 버림(저장과 같은 규칙)
    delete save.posts;

    if (save.parties && typeof save.parties === 'object') for (const id in save.parties) { const x = save.parties[id]?.rx; if (!x || typeof x !== 'object') continue;
      if (x.posts && typeof x.posts === 'object') for (const k of Object.keys(x.posts)) seatOld(x.posts[k], id, k, 'figs');
      if ('lead' in x) seatOld(x.lead, id, 'lead', 'figs');
      delete x.posts; delete x.lead; }

    for (const r of byUid.values()) canonDpost(r); // 키 순서를 저장 순서로(옛 칸에서 온 자리도 같은 순서)
  }

  // 형식 1은 국회 기록이 아직 최상위(legacy.js의 up이 옮김)
  function trimAssembly(save) {
    if (!(save.v >= 2)) return;
    const a = save.assembly && typeof save.assembly === 'object' && !Array.isArray(save.assembly) ? save.assembly : {}; // 제자리에서 고침(hydrate 뒤엔 Assembly 인스턴스이고 나머지 칸은 건드리지 않음)
    a.votes = list(a.votes).slice(-VOTES_MAX); a.passed = list(a.passed).slice(-PASSED_MAX); a.lawN = Number.isFinite(a.lawN) ? a.lawN : 0; save.assembly = a;
  }

  // ---- 선거 칸 (형식 4) ----
  // 선거 하나: { key, type, day, name, planned, slates: { 자리: { 당: 후보 } }, lists: { 당: [비례 후보] }, filings: { 당: 등록 정산 + races(등록한 자리 순서) }, fx: { 당: { nat, region, race } }, … }
  // 자리 키: 총선 = 선거구 번호 | 지선·보궐 = 지역 키 | 대선 = 'pres'. 우리 당(P)의 후보가 slates에 있으면 등록한 것
  // 정산(buildReg의 out)을 선거에 넣음: 후보 기록은 자리(slates)·비례 명부(lists)로, 나머지 값은 filings.P로. raceOf: 총선 후보 기록 → 자리 키
  function fileInto(c, out, raceOf) {
    for (const s of Object.values(c.slates ??= {})) delete s.P; // 초안 후보는 등록 기록으로 바뀜
    if (c.lists) delete c.lists.P;
    const { dist, gov, pr, cand, ...fil } = out, put = (k, x) => { ((c.slates ??= {})[k] ??= {}).P = x; return k; };
    fil.races = dist ? list(dist).map(x => put(raceOf(x), x)) : gov ? Object.entries(gov).map(([k, x]) => put(k, x)) : cand ? [put('pres', cand)] : [];
    if (pr) (c.lists ??= {}).P = pr;
    (c.filings ??= {}).P = fil;
  }

  // 형식 3 본선거 기록 → 형식 4. 이미 4면 그대로
  // 우리 당 초안(옛 c.draft) → plan(출마 수·출마 여부·지출 단계·비례 수) + 자리·명부의 state 'draft' 후보. 등록한 선거는 plan만 남김
  function draftUp(election) {
    const draft = election.draft; delete election.draft;
    if (!draft || typeof draft !== 'object') return election;
    const filed = !!election.filings?.P, plan = election.plan = {}, putSlate = (k, x) => { (election.slates[k] ??= {}).P = { state: 'draft', ...x }; };

    if (election.type === 'nat') {
      plan.n = {}; plan.tier = {}; plan.prN = draft.prN;
      for (const [k, x] of Object.entries(draft.reg || {})) { plan.n[k] = x.n; plan.tier[k] = x.spend; if (!filed) for (const s of list(x.slots)) putSlate(s.district, { district: s.district, person: s.person }); }
      if (!filed && draft.pr?.length) (election.lists ??= {}).P = draft.pr.map(person => ({ state: 'draft', person }));
    } else if (election.type === 'gov') {
      plan.run = {}; plan.tier = {};
      for (const [k, x] of Object.entries(draft.reg || {})) { plan.tier[k] = x.spend; if (x.run) { plan.run[k] = true; if (!filed) putSlate(k, { person: x.cand }); } }
    } else { plan.tier = { pres: draft.spend }; if (!filed) putSlate('pres', { person: draft.cand }); }

    return election;
  }

  function campUp(camp) {
    if (!camp || typeof camp !== 'object') return camp;
    if (camp.slates) return camp.draft ? draftUp({ ...camp, slates: { ...camp.slates } }) : camp;
    const { reg, rv, rvp, rivals, boost, rn, rb, db, unifyAsked, ...e } = camp;

    const effects = { P: { nat: boost?.nat || 0, region: { ...boost?.reg } } }, effectsOf = id => effects[id] ??= {};
    for (const id in rn || {}) effectsOf(id).nat = rn[id];
    for (const id in rb || {}) effectsOf(id).region = { ...rb[id] };
    for (const race in db || {}) for (const id in db[race]) (effectsOf(id).race ??= {})[race] = db[race][id];

    if (rv) e.planned = true;
    e.slates = {}; e.lists = { ...rvp }; e.filings = {}; e.fx = effects;
    for (const k in rv || {}) e.slates[k] = { ...rv[k] };
    if (rivals) e.slates.pres = { ...rivals };
    if (e.unified === true) e.unified = 'C'; // 옛 단일화 표시: 상대는 늘 푸른내일당
    if (unifyAsked && !e.uniAsk) e.uniAsk = ['C'];
    if (reg && typeof reg === 'object') fileInto(e, reg, x => x.district);
    return draftUp(e);
  }

  // 형식 3의 보궐선거 기록(c·mine) → 형식 4
  function byeToV4(b) {
    const { c, mine, ...r } = b, e = { type: 'bye', ...r, slates: {} };
    if (c) e.slates[b.k] = { ...c };
    if (mine) { const { cost, idx, b: spendB, ...m } = mine; (e.slates[b.k] ??= {}).P = { ...m, tier: idx, ...(spendB !== undefined && { spendB }) }; e.filings = { P: { cost } }; }
    return e;
  }

  // 형식 3 → 4: camps·byes를 elections 하나로. 칸 모양으로 판단하므로 여러 번 불러도 같음(legacy.js 결과는 v 번호가 4여도 선거 칸은 3)
  // 변환할 때: 본선거는 slates가 없으면 옛 모양, 초안(draft)이 남았으면 초안만 옮김. 보궐은 slates 없이 만들어질 수 있어(공천 전) 모양으로 가리지 않음
  // camps[k]와 elections[k]가 같은 키로 함께 있으면 elections가 이김(정상 저장에선 둘이 함께 있지 않음)
  function up4(o) {
    if (o.camps || o.byes || !o.elections || Object.values(o.elections).some(c => c?.draft || (c && c.type !== 'bye' && !c.slates))) {
      const els = { ...o.elections };
      for (const [k, c] of Object.entries(o.camps || {})) els[k] = campUp(c);
      for (const [k, c] of Object.entries(o.elections || {})) if (c?.type !== 'bye') els[k] = campUp(c);
      for (const b of list(o.byes)) els['bye' + b.id] = byeToV4(b);
      o.elections = els; delete o.camps; delete o.byes;
    }
    o.v = VERSION;
    return o;
  }

  // 직렬화·복원 층(현재 형식 방향): 메모리 안 도메인 객체가 상태를 직접 들고, 저장 JSON도 그 구조를 따름. 객체끼리의 참조는 JSON에선 uid/키로 쓰고, 불러올 때 hydrate가 객체 참조로 연결.
  // 저장: SaveFormat.stringify가 등록된 최상위 키마다 dump(값, S)로 JSON 모양을 만들어 냄(참조는 uid/키로).
  // 복원: register(S 최상위 키, build, link?, dump?)로 등록. hydrate가 1단계로 build(값, S)로 인스턴스를 만들어 끼운 뒤, 2단계로 link(S)에서 uid/키 참조를 객체 참조로 잇는다.
  // 옛 형식(v1·v2)은 이 층을 거치기 전에 legacy.js가 형식 감지 때만 현재 형식으로 변환해 둠. 현재 형식 저장은 변환 없이 곧바로 shape → hydrate.
  const REGISTRY = {};
  const register = (key, build, link, dump) => { REGISTRY[key] = { build, link, dump }; };
  const stringify = S => JSON.stringify(Object.fromEntries(Object.entries(S).map(([k, v]) => [k, REGISTRY[k]?.dump ? REGISTRY[k].dump(v, S) : v]))); // replacer를 쓰면 값마다 함수를 불러 몇 배 느려짐

  const hydrate = o => {
    for (const k in REGISTRY) if (k in o) o[k] = REGISTRY[k].build(o[k], o);
    for (const k in REGISTRY) if (k in o && REGISTRY[k].link) REGISTRY[k].link(o);
    return o;
  };

  // 인물 저장 모양(v3): 메모리의 인물은 평평한 필드(id·box·pos·k·neg·rel·talk…)를 직접 들고, 저장에서는 uid · 소속 box · 직책 post{kind,k} · 교섭 negotiation{order,rel,talk,talkN,met,loyalty}로 묶어 씀.
  // 순수 함수(게임 전역 없음): 게임의 Person과 legacy.js(옛 → v3)가 같이 씀. 키 순서는 항상 같아 저장 → 불러오기 → 저장이 바이트 단위로 같음
  const NEGOTIATION = { neg: 'order', rel: 'rel', talk: 'talk', talkN: 'talkN', met: 'met', loyalty: 'loyalty' };
  const POSTED = new Set(['id', 'box', 'pos', 'k', ...Object.keys(NEGOTIATION)]);

  // 대화 내역의 출처(talk[].ref.person)·인물평 대상(talk[].ab)은 메모리에선 Person 참조, 저장에선 uid(불러올 때 인물 저장소 link가 다시 이음)
  // live(Person) → 그 사람이 지금 인물 저장소에 있는 같은 객체인지(낡은 참조는 저장에서 빠짐. 안 주면 거르지 않음)
  const talkOut = (ts, live = () => true) => Array.isArray(ts) ? ts.map(t => {
    if (t && t.ref && typeof t.ref.person === 'object' && t.ref.person) { const { person, ...ref } = t.ref; t = { ...t, ref: live(person) ? { ...ref, person: person.id } : ref }; }
    if (t && typeof t.ab === 'object' && t.ab) { const { ab, ...rest } = t; t = live(ab) ? { ...t, ab: ab.id } : rest; } // ab: 인물평의 대상(메모리 Person 참조, 저장 uid. 대통령 직 키는 문자열 그대로)
    return t; }) : ts;

  const dpostLive = p => !!p.dpost && (p.dpost.p === 'P' ? p.box === 'pool' : p.box === 'figs'); // 당직은 제 상자에 있을 때만 남음

  // 불러온 기록의 키 순서를 저장 순서(uid·box·dpost·나머지)로 맞춤
  function canonDpost(r) { if (!r.dpost) return r; const o = { uid: r.uid, box: r.box, dpost: r.dpost }; for (const k of Object.keys(r)) if (!(k in o)) o[k] = r[k]; for (const k of Object.keys(r)) delete r[k]; return Object.assign(r, o); }

  function personRecord(p, live) {
    const r = { uid: p.id, box: p.box };
    if (dpostLive(p)) r.dpost = { p: p.dpost.p, k: p.dpost.k }; // 당직(dpost)은 uid 바로 뒤에 둠(키 순서 고정). 떠난 사람의 낡은 자리는 안 씀
    for (const k of Object.keys(p)) if (!POSTED.has(k) && k !== 'dpost') { r[k] = k === 'was' && p.was && typeof p.was === 'object' ? p.was.id : p[k]; if (k === 'was' && live && typeof p.was === 'object' && !live(p.was)) delete r.was; } // was: 원외 인사가 되기 전 명부 인물(메모리 Person 참조, 저장 uid)
    if ('pos' in p) { r.post = { kind: p.pos }; if (p.k !== undefined) r.post.k = p.k; } else if (p.k !== undefined) r.k = p.k;
    const n = {}; for (const k in NEGOTIATION) if (p[k] !== undefined) n[NEGOTIATION[k]] = k === 'talk' ? talkOut(p[k], live) : p[k];
    if (Object.keys(n).length) r.negotiation = n;
    return r;
  }

  function personFlat(r) {
    const p = { id: r.uid, box: r.box };
    for (const k of Object.keys(r)) if (k !== 'uid' && k !== 'box' && k !== 'post' && k !== 'negotiation') p[k] = r[k];
    if (r.post && typeof r.post === 'object') { p.pos = r.post.kind; if (r.post.k !== undefined) p.k = r.post.k; }
    if (r.negotiation && typeof r.negotiation === 'object') for (const k in NEGOTIATION) if (r.negotiation[NEGOTIATION[k]] !== undefined) p[k] = r.negotiation[NEGOTIATION[k]];
    return p;
  }

  const SaveFormat = { up4, fileInto, byeToV4, OUTLET_NAMES, PRESS_C, outletIdx, VERSION, VOTES_MAX, PASSED_MAX, RESULTS_MAX, detect, resKind, trimResults, shape, REG: REGISTRY, register, stringify, hydrate, personRecord, personFlat };
  if (typeof module !== 'undefined') module.exports = SaveFormat; else globalScope.SaveFormat = SaveFormat;
})(this);
