// 정당 키우기 — 저장 파일 형식. 형식 감지·칸 모양·직렬화/복원 층. 순수 JSON 함수(게임 전역·DOM 없음): 브라우저와 node(test.js) 양쪽에서 사용.
// 형식 3(현재, doc/save-v3.md): 저장은 항상 o.v = 3. 불러올 때 detect가 3이면 변환 없이 shape → hydrate만 거침.
// 형식 1·2(옛): detect가 1·2를 돌려주면 legacy.js가 형식 3으로 바꾼 뒤 같은 길을 감. 옛 형식의 규칙은 모두 legacy.js에만 있음.
// 저장 파일은 남이 만든 것일 수 있어, 모든 형식에서 칸 모양(배열·숫자)을 여기서 바로잡음.
(function (G) {
  const VERSION = 3, VOTES_MAX = 20, PASSED_MAX = 20, RESULTS_MAX = 8; // RESULTS_MAX: 선거 종류(대선·총선·지선·보궐)마다
  // 저장 파일 모양인지와 형식 번호(1·2 옛 형식, 3 현재. 0이면 저장 파일이 아님). 새 형식 번호가 생기면 여기서 걸러 냄
  const detect = o => o && typeof o === 'object' && (o.v === 3 ? o.parties && typeof o.parties === 'object' : o.party) && (o.v === 1 || o.v === 2 || o.v === 3) ? o.v : 0; // v3는 정당 기록(parties), 옛 형식은 우리 당 정의(party)로 저장 파일인지 봄
  // 선거 결과의 종류: 대통령선거 'pres' | 보궐 'bye' | 국회의원선거 'nat' | 그 밖(지방선거) 'gov'
  const resKind = r => /대통령/.test(r.name) ? 'pres' : r.bye ? 'bye' : /국회의원/.test(r.name) ? 'nat' : 'gov';
  const list = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];
  // 종류마다 뒤에서 max건만 남김(순서는 그대로)
  function trimResults(rs, max = RESULTS_MAX) {
    const n = {}; return rs.slice().reverse().filter(r => (n[resKind(r)] = (n[resKind(r)] || 0) + 1) <= max).reverse();
  }
  // 칸 모양 바로잡기(옛·현재 모두. 여러 번 불러도 결과가 같음). o.seq는 표결·선거 결과 번호를 받는 공용 번호표
  function shape(o) {
    if (!Number.isFinite(o.seq)) o.seq = 0;
    o.results = list(o.results); o.results.forEach(r => r.id ??= ++o.seq);
    o.results = trimResults(o.results);
    if (o.v >= 2) { // 형식 1은 국회 기록이 아직 최상위(legacy.js의 up이 옮김)
      const a = o.assembly && typeof o.assembly === 'object' && !Array.isArray(o.assembly) ? o.assembly : {}; // 제자리에서 고침(hydrate 뒤엔 Assembly 인스턴스이고 나머지 칸은 건드리지 않음)
      a.votes = list(a.votes).slice(-VOTES_MAX); a.passed = list(a.passed).slice(-PASSED_MAX); a.lawN = Number.isFinite(a.lawN) ? a.lawN : 0; o.assembly = a;
    }
    return o;
  }
  // 직렬화·복원 층(형식 3 방향): 메모리 안 도메인 객체가 상태를 직접 들고, 저장 JSON도 그 구조를 따름. 객체끼리의 참조는 JSON에선 uid/키로 쓰고, 불러올 때 hydrate가 객체 참조로 연결.
  // 저장: SF.stringify가 등록된 최상위 키마다 dump(값, S)로 JSON 모양을 만들어 냄(참조는 uid/키로).
  // 복원: register(S 최상위 키, build, link?, dump?)로 등록. hydrate가 1단계로 build(값, S)로 인스턴스를 만들어 끼운 뒤, 2단계로 link(S)에서 uid/키 참조를 객체 참조로 잇는다.
  // 옛 형식(v1·v2)은 이 층을 거치기 전에 legacy.js가 형식 감지 때만 현재 형식으로 변환해 둠. 현재 형식 저장은 변환 없이 곧바로 shape → hydrate.
  const REG = {};
  const register = (key, build, link, dump) => { REG[key] = { build, link, dump }; };
  const stringify = S => JSON.stringify(S, function (k, v) { return this === S && REG[k]?.dump ? REG[k].dump(v, S) : v; });
  const hydrate = o => {
    for (const k in REG) if (k in o) o[k] = REG[k].build(o[k], o);
    for (const k in REG) if (k in o && REG[k].link) REG[k].link(o);
    return o;
  };
  // 인물 저장 모양(v3): 메모리의 인물은 평평한 필드(id·box·pos·k·neg·rel·talk…)를 직접 들고, 저장에서는 uid · 소속 box · 직책 post{kind,k} · 교섭 negotiation{order,rel,talk,talkN,met,loyalty}로 묶어 씀.
  // 순수 함수(게임 전역 없음): 게임의 Person과 legacy.js(옛 → v3)가 같이 씀. 키 순서는 항상 같아 저장 → 불러오기 → 저장이 바이트 단위로 같음
  const NEGOTIATION = { neg: 'order', rel: 'rel', talk: 'talk', talkN: 'talkN', met: 'met', loyalty: 'loyalty' };
  const POSTED = new Set(['id', 'box', 'pos', 'k', ...Object.keys(NEGOTIATION)]);
  // 대화 내역의 출처(talk[].ref.person)는 메모리에선 Person 참조, 저장에선 uid(불러올 때 인물 저장소 link가 다시 이음)
  // live(Person) → 그 사람이 지금 인물 저장소에 있는 같은 객체인지(낡은 참조는 저장에서 빠짐. 안 주면 거르지 않음)
  const talkOut = (ts, live = () => true) => Array.isArray(ts) ? ts.map(t => { if (!(t && t.ref && typeof t.ref.person === 'object' && t.ref.person)) return t; const { person, ...ref } = t.ref; return { ...t, ref: live(person) ? { ...ref, person: person.id } : ref }; }) : ts;
  function personRecord(p, live) {
    const r = { uid: p.id, box: p.box };
    for (const k of Object.keys(p)) if (!POSTED.has(k)) { r[k] = k === 'was' && p.was && typeof p.was === 'object' ? p.was.id : p[k]; if (k === 'was' && live && typeof p.was === 'object' && !live(p.was)) delete r.was; } // was: 원외 인사가 되기 전 명부 인물(메모리 Person 참조, 저장 uid)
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
  const SF = { VERSION, VOTES_MAX, PASSED_MAX, RESULTS_MAX, detect, resKind, trimResults, shape, REG, register, stringify, hydrate, personRecord, personFlat };
  if (typeof module !== 'undefined') module.exports = SF; else G.SF = SF;
})(this);
