// 정당 키우기 — 저장 파일 형식. 옛 형식 감지와 현재 형식으로 변환. 순수 JSON 함수(게임 전역·DOM 없음): 브라우저와 node(test.js) 양쪽에서 사용.
// 형식 2(현재): 국회 기록은 S.assembly = { votes, passed, lawN }, 선거 결과(S.results)는 결과마다 id가 있고 종류별로 최근 RESULTS_MAX건만 남음.
// 형식 1(옛): S.laws[{t,d}]·S.passed·S.votes가 최상위, 선거 결과에 id 없음, 옛 표결 기록엔 id도 없음. up()이 한 번에 형식 2로 바꿈.
// 저장 파일은 남이 만든 것일 수 있어, 두 형식 모두 칸 모양(배열·숫자)을 여기서 바로잡음.
(function (G) {
  const VERSION = 2, VOTES_MAX = 20, PASSED_MAX = 20, RESULTS_MAX = 8; // RESULTS_MAX: 선거 종류(대선·총선·지선·보궐)마다
  // 저장 파일 모양인지와 형식 번호(0이면 저장 파일이 아님). 새 형식 번호가 생기면 여기서 걸러 냄
  const detect = o => o && typeof o === 'object' && o.party && (o.v === 1 || o.v === 2) ? o.v : 0;
  // 선거 결과의 종류: 대통령선거 'pres' | 보궐 'bye' | 국회의원선거 'nat' | 그 밖(지방선거) 'gov'
  const resKind = r => /대통령/.test(r.name) ? 'pres' : r.bye ? 'bye' : /국회의원/.test(r.name) ? 'nat' : 'gov';
  const list = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];
  // 종류마다 뒤에서 max건만 남김(순서는 그대로)
  function trimResults(rs, max = RESULTS_MAX) {
    const n = {}; return rs.slice().reverse().filter(r => (n[resKind(r)] = (n[resKind(r)] || 0) + 1) <= max).reverse();
  }
  // 옛 저장 파일: 당 기록의 '… 국회 통과' 줄에서 모든 당의 통과 법안을 되살림. partyId: 당 이름 → 당 번호
  const passedFromLog = (log, partyId = () => 'P') => list(log).flatMap(x => {
    const m = /^(?:(.+?) )?'(.+)' 국회 통과/.exec(x.t);
    return m ? [{ t: m[2], d: x.d, by: !m[1] ? 'P' : m[1] === '정부' ? 'G' : partyId(m[1]) }] : [];
  }).slice(-PASSED_MAX);
  const win = /가결/;
  // 형식 1 → 2(형식 2는 칸 모양만 바로잡음). 여러 번 불러도 결과가 같음. o.seq는 표결·선거 결과 번호를 받는 공용 번호표
  function up(o, ctx = {}) {
    if (!Number.isFinite(o.seq)) o.seq = 0;
    o.results = list(o.results); o.results.forEach(r => r.id ??= ++o.seq);
    o.results = trimResults(o.results);
    if (o.v >= VERSION) {
      const a = o.assembly && typeof o.assembly === 'object' ? o.assembly : {};
      o.assembly = { votes: list(a.votes).slice(-VOTES_MAX), passed: list(a.passed).slice(-PASSED_MAX), lawN: Number.isFinite(a.lawN) ? a.lawN : 0 };
      return o;
    }
    const votes = list(o.votes), laws = Array.isArray(o.laws) ? o.laws.length : 0;
    votes.forEach(v => v.id ??= ++o.seq); // 옛 표결 기록엔 id가 없음
    let passed = list(o.passed);
    if (!o.passed2) { const rebuilt = passedFromLog(o.log, ctx.partyId); if (rebuilt.length) passed = rebuilt; } // passed2 전 저장은 우리 당 법안만 있었음
    const at = new Map(); // 제목·날짜 → 표결 번호(결과 기록 중 번호 없는 것을 한 번만 이어 둠. 가결과 부결이 겹치면 같은 쪽끼리)
    for (const v of votes) { const k = `${v.t}|${v.d}|${win.test(v.res)}`; if (!at.has(k)) at.set(k, v.id); }
    for (const l of passed) if (l.vid == null) { const id = at.get(`${l.t}|${l.d}|${win.test(l.res)}`); if (id != null) l.vid = id; }
    const seen = new Set(passed.map(l => l.vid).filter(x => x != null));
    for (const v of votes) if (!win.test(v.res) && !seen.has(v.id)) { // 옛 저장: 부결·폐기 표결은 결과 기록에 없었음 → 요약 여섯 칸만 옮김
      const l = { t: v.t, d: v.d, by: v.by, gp: v.gp, res: v.res, vid: v.id }; for (const k in l) if (l[k] === undefined) delete l[k];
      passed.push(l);
    }
    o.assembly = { votes: votes.slice(-VOTES_MAX), passed: passed.sort((a, b) => a.d - b.d).slice(-PASSED_MAX), lawN: laws }; // 법률은 개수만 씀
    delete o.laws; delete o.votes; delete o.passed; delete o.passed2;
    o.v = VERSION;
    return o;
  }
  const SF = { VERSION, VOTES_MAX, PASSED_MAX, RESULTS_MAX, detect, resKind, trimResults, up, passedFromLog };
  if (typeof module !== 'undefined') module.exports = SF; else G.SF = SF;
})(this);
