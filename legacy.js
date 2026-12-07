// 옛 저장 형식(v1·v2) → 현재 형식(v3) 변환. 형식 감지(SF.detect)가 v3보다 낮다고 할 때만 불러옴: v3 저장은 이 모듈을 거치지 않고 곧바로 SF.hydrate.
// 브라우저(<script>)와 node(test.js) 양쪽에서 쓰는 모듈: 게임 전역을 직접 읽지 않고, 필요한 게임 함수·상수는 make(g)의 g(index.html의 legacyCtx)로 주입받음.
// 변환 규칙의 목록은 doc/save-v3.md. 새 형식이 바뀔 때마다 여기에 옛 → 새 규칙만 더하고, 일반 불러오기 경로엔 변환 코드를 두지 않음.
(function (G) {
  const SF = typeof module !== 'undefined' ? require('./savefmt.js') : G.SF;
  const list = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];
  // 형식 1 → 2: 국회 기록은 o.assembly = { votes, passed, lawN }, 선거 결과(o.results)는 결과마다 id가 있고 종류별로 최근 RESULTS_MAX건만 남음.
  // 형식 1(옛): o.laws[{t,d}]·o.passed·o.votes가 최상위, 선거 결과에 id 없음, 옛 표결 기록엔 id도 없음. up()이 한 번에 형식 2로 바꿈. 형식 2 이상은 칸 모양만 바로잡음(SF.shape).
  // 옛 저장 파일: 당 기록의 '… 국회 통과' 줄에서 모든 당의 통과 법안을 되살림. partyId: 당 이름 → 당 번호
  const passedFromLog = (log, partyId = () => 'P') => list(log).flatMap(x => {
    const m = /^(?:(.+?) )?'(.+)' 국회 통과/.exec(x.t);
    return m ? [{ t: m[2], d: x.d, by: !m[1] ? 'P' : m[1] === '정부' ? 'G' : partyId(m[1]) }] : [];
  }).slice(-SF.PASSED_MAX);
  const win = /가결/;
  // 여러 번 불러도 결과가 같음. o.seq는 표결·선거 결과 번호를 받는 공용 번호표
  function up(o, ctx = {}) {
    SF.shape(o);
    if (o.v >= 2) return o;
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
    o.assembly = { votes: votes.slice(-SF.VOTES_MAX), passed: passed.sort((a, b) => a.d - b.d).slice(-SF.PASSED_MAX), lawN: laws }; // 법률은 개수만 씀
    delete o.laws; delete o.votes; delete o.passed; delete o.passed2;
    o.v = 2;
    return o;
  }
  // 형식 2 → 3(그리고 형식 1을 거쳐): 게임의 도메인 함수를 g로 받아 한 벌을 만듦. 이 단계에선 v3 내용이 v2와 같고 o.v만 올림(doc/save-v3.md)
  function make(g) {
    const { ADM_FOLLOW, AP, CAB, FIG_JOBS, GF, INC, L, NAMES, OUT_KIND, PARTY_DEF, PCOLORS, R, RW_IDS, SUR, TALK_KEYS, TR_IDS, defFame, defSup, defTrust, facInit, genRec, homePick, negParty, okImg, opsBase, outK, pollTake, pollTier, rebuildSched, regFacs, rgovSync, rvPr, schedBaseFor, seedReg, seedTier, talked, tplRx, syncIds } = g;
  // 저장 파일 호환: 나중에 추가된 필드 채우기
  // 50에서 시작해 매달 45 쪽으로 5%씩만 다가간 값 = 사건·사업으로 한 번도 움직이지 않은 지지도
  const untouched = v => { for (let m = 0, x = 50; m < 600; m++, x += (45 - x) * 0.05) if (Math.abs(v - x) < 1e-6) return true; return false; };
  // 2026.7.1 광주·전남 통합(전남광주통합특별시): 예전 저장 파일의 광주를 전남광주(jeonnam)로 합침
  // 당원·의석은 더하고, 단체장·시·도당 등은 전남 쪽을 이어받음(광주 단체장은 물러남). 지역 이름이 '전남'→'전남광주'로 바뀌어 직책 문자열도 고침
  function mergeGJ(o) {
    if (!o.members || o.members.gwangju == null) return;
    const G = 'gwangju', J = 'jeonnam', sum = x => { if (x && G in x) { x[J] = (x[J] || 0) + x[G]; delete x[G]; } }, keep = x => { if (x && G in x) { if (!(J in x)) x[J] = x[G]; delete x[G]; } };
    sum(o.members); for (const id in o.seats) sum(o.seats[id].d);
    keep(o.chapters); keep(o.rseen);
    for (const x of [o.gov, o.rgov, o.ops, o.pgov]) if (x) delete x[G];
    for (const c of Object.values(o.camps || {})) { if (c.draft?.reg) delete c.draft.reg[G]; if (c.reg?.dist) delete c.reg.dist[G]; if (c.reg?.gov) delete c.reg.gov[G]; }
    for (const k in o.cd || {}) if (k.includes(':' + G)) delete o.cd[k];
    const fix = x => { if (x && x.k === G) x.k = J; };
    for (const a of [o.mps, o.outs, o.rnews, o.rcur, o.rdes, o.queue]) a?.forEach(fix);
    o.later?.forEach(x => fix(x.q));
    if (o.party?.home === G) o.party.home = J;
    const RN = { '국회의원(광주)': '국회의원(전남광주)', '국회의원(전남)': '국회의원(전남광주)', '광주 시·도지사': '', '전남 시·도지사': '전남광주 시·도지사' };
    o.pool?.forEach(p => { if (p.role in RN) p.role = RN[p.role]; });
    o.log?.push({ d: o.day, t: '광주광역시와 전라남도가 전남광주통합특별시로 통합되었습니다(2026.7.1 출범). 두 지역의 당원·의석을 합쳤고, 단체장·시·도당은 전남 쪽을 이어받았습니다.', c: '' });
  }
  // 옛 저장(직책을 글자 role로 저장) → party/pos/k. 원외 인사는 role → kind·title. 한 번만(o.posv). 광주·전남 통합 이름 바꿈(mergeGJ) 뒤에 부름
  function posMigrate(o) {
    if (o.posv) return;
    const rk = n => R.find(r => r.n === n)?.k, kt = Object.fromEntries(Object.entries(OUT_KIND).filter(([, v]) => v.title).map(([k, v]) => [v.title, k]));
    for (const p of new Set([...(o.pool || []), ...(o.tal?.cands || [])])) {
      const r = p.role || '', m1 = /^국회의원\((.+)\)$/.exec(r), m2 = /^(.+) 시·도지사$/.exec(r); delete p.role;
      p.party = 'P'; delete p.k;
      if (r === '') p.pos = 'pool';
      else if (r === '대통령') { p.pos = 'pres'; p.wasPres = 1; }
      else if (r === '전직 대통령') { p.pos = 'expres'; p.wasPres = 1; }
      else if (/비례/.test(r)) p.pos = 'pr';
      else if (m1 && rk(m1[1])) { p.pos = 'd'; p.k = rk(m1[1]); }
      else if (m2 && rk(m2[1])) { p.pos = 'gov'; p.k = rk(m2[1]); }
      else { p.pos = 'pool'; console.warn('알 수 없는 직책', r); }
    }
    for (const m of o.outs || []) { const r = m.role || ''; delete m.role; m.pos = 'out'; m.title = r; m.kind = kt[r] || (/^전 .+ 인사$/.test(r) ? 'exOurs' : 'civil'); }
    o.posv = 1;
  }
  function migrate(o) {
    unpackPeople(o);
    if (o.rosterv) delete o.mps;
    if (o.eParty) { (o.xp ??= {}).E ??= { ...o.eParty, from: 'P' }; delete o.eParty; } // 옛 저장(분당 당 하나)
    for (const k in o.members) o.members[k] = Math.round(o.members[k]); // 옛 저장 파일의 소수점 당원 수 정리
    if ('autoGov' in o) { if (o.autoGov) o.autoK = Object.fromEntries(Object.keys(o.ops || {}).map(k => [k, 1])); delete o.autoGov; } // 옛 저장: 전체 자동화 → 지사별
    mergeGJ(o); inflateRegions(o); const hadTier = !!o.rtier, noSup = !o.rwr; inflateParties(o); // 지역 상태(당원·성향·단체장·행정 지지도 …)는 여기서 지역 인스턴스 o.regions로 묶음. 이 아래부터는 게임 함수가 지역을 읽을 수 있음
    if (!L.DIFF[o.diff]) o.diff = o.diff === 'easy' ? 'veteran' : 'shadow'; // 옛 저장: 쉬움은 노련한 인사, 보통·어려움·난이도 없음은 배후 세력
    defTrust(o); defFame(o);
    o.diag ??= { hist: [], ev: {} }; // 지지율 원인 분석 기록(diagMonth)
    if (!hadTier) for (const [id, t] of Object.entries(seedTier(o))) o.parties[id].tier = t; // 지지층 계층 첫 분포(지역별). 옛 저장(전국 계층 하나)은 모든 지역에 그대로 나눠 줌
    if (noSup || !o.pub) { // 지역 진짜 지지율이 없으면(옛 저장·새 게임) 전국 값(support·rw)을 지역 배율대로 나눠 만듦
      g.withS(o, () => { // regFacs가 S를 읽으므로 잠시 바꿔 끼움
        if (noSup) seedReg(o);
        defSup(o); if (!o.pub) pollTake();
      });
    } else defSup(o);
    if (!o.pub.tier) g.withS(o, pollTier); // 옛 저장: 지지층 조사가 없던 발표
    // 옛 저장 파일: 예전 등록 마감(대선·총선 23일, 지선 19일 전)으로 이미 정산한 공천은 다시 정산하지 않음
    for (const c of Object.values(o.camps || {})) c.settled ??= c.day - o.day < { pres: 23, nat: 23, gov: 19 }[c.type] - 1;
    o.ap ??= AP; o.news ??= []; o.cases ??= []; o.bills ??= [];
    up(o, { partyId: n => Object.keys(o.parties).find(id => o.parties[id].name === n) || 'P' }); // 옛 저장(형식 1): 국회 기록을 o.assembly로, 선거 결과에 번호
    o.later ??= []; o.seen ??= {}; o.seq ??= 0;
    o.presEarly ??= []; o.relLog ??= []; o.pacts ??= {}; o.fx ??= []; o.rdone = (o.rdone || []).map(x => typeof x === 'string' ? { t: x, d: 0 } : x) /* 옛 저장: 통과 날짜 모름 → 게임 시작일로 */; o.polUsed ??= []; posMigrate(o); viaGame(o, () => rgovSync(o)); o.briefs ??= []; o.wire ??= []; o.stand ??= [];
    o.polOff ??= []; o.billOff ??= []; o.unity ??= 70; o.posts ??= {}; o.pool.forEach(facInit); o.president.appr ??= 50; o.president.a0 ??= 58;
    // 옛 세이브: 대통령 성별·능력치가 없던 때 → 채우고 입장 대기 중 정책 발표에도 반영(권한대행의 null은 의도라 그대로)
    if (!('skill' in o.president)) { const P = o.president; P.gender ??= GF.includes(P.name.slice(1)) ? 'F' : 'M'; P.fame = Math.round(rr(40, 70)); P.skill = Math.round(rr(50, 85)); P.integ = Math.round(rr(40, 85)); (o.stand || []).forEach(x => { if (x.kind === 'pol' && x.nm === P.name && !x.pst?.gender) x.pst = { gender: P.gender, fame: P.fame, skill: P.skill, integ: P.integ }; }); } o.aap ??= 0; delete o.agenda; delete o.agUsed; o.rnews ??= []; o.watch ??= {}; o.rcur ??= []; o.rdes ??= []; o.blun ??= []; o.alerts ??= { act: [], neg: [] }; o.alerts.people ??= []; o.alerts.office ??= []; o.alerts.party ??= o.alerts.neg.filter(negParty); o.alerts.neg = o.alerts.neg.filter(k => !negParty(k)); /* 정당 교섭 알림은 정당 탭으로 */ o.alerts.act = o.alerts.act.filter(k => k !== 'talent'); o.outs ??= genOuts(o); if (!o.outNeg) { o.outs.forEach(m => m.neg = 1); o.outNeg = 1; outFill(o); } /* 원래 원외 인사는 교섭 명단에 */
    for (const m of [...o.mps || [], ...o.outs]) { m.fame ??= Math.round(rr(20, 45)); m.integ ??= Math.round(rr(40, 80)); if (!m.rec) Object.assign(m, genRec(m.integ, !m.kind || !m.title || !!outK(m).pub)); } // 옛 저장: 인지도·청렴·전과가 없던 인물
    o.figs ??= []; o.inc ??= []; o.byes ??= []; o.vacant ??= []; o.prList ??= []; o.byes.forEach(b => b.kind ??= 'mp'); o.vacant.forEach(v => v.kind ??= 'mp');
    for (const m of o.outs) if (outK(m).pol) m.job ??= pick(FIG_JOBS);
    const oldRoster = !o.rosterv, hadMps = !!o.mps, shortMps = hadMps && !o.mpv; // 옛 저장: 교섭 명단이 없거나 주요 의원 8명뿐
    if (oldRoster) foldRoster(o);
    if (o.parties.A.seatRec) { // 다른 당 지사 중 명부 인물이 없는 곳은 옛 기록의 이름으로 인물을 만들고 나서 명부를 맞춤
      for (const r of Object.values(o.regions)) if (r.lgName != null && r.govParty && r.govParty !== 'P' && !r.chief) r.chief = genFig(o, r.govParty, r.k, 'gov', { name: r.lgName }).id;
      figSync(o);
    }
    if (oldRoster && o.parties.A.seatRec && (!hadMps || shortMps)) setRoster(o, genMPs(o, hadMps ? mpList(o) : []));
    o.rosterv = 1; delete o.mpv;
    if (!o.opsv && o.parties.A.seatRec) {
      const rs = Object.values(o.regions);
      g.withS(o, () => { for (const r of rs) if (r.ops !== undefined && untouched(r.ops)) r.ops = opsBase('P', r.k); for (const r of rs) if (r.rgov && untouched(r.rgov.o)) r.rgov.o = opsBase(r.rgov.p, r.k); }); // opsBase가 S를 읽으므로 잠시 바꿔 끼움
    }
    o.opsv = 1;
    // 진행 중이던 옛 저장 파일만: 다음 국회의원선거를 불러온 날부터 140일 뒤로(한 번만). 새 게임은 natv가 이미 있어 정기 일정 그대로
    if (!o.natv) { o.natFrom = o.day; o.natDay = o.day + 140; o.natv = 1; }
    if (!o.tempov) { o.tempoFrom = o.day; o.tempov = 1; } // 옛 저장 파일: 불러온 날부터 빠른 선거 일정
    // 2년 순환(8개월 간격). schedv 2 저장은 총선 → 대선 → 지선 순서로 기준(schedBase)을 잡았으니 그 순서(o.rot)를 그대로 이어 감(같은 날 두 선거·짧아진 대선 임기 방지)
    if (!o.schedv) { o.schedBase = schedBaseFor(o); o.schedv = 3; } else if (o.schedv === 2) { o.rot = ['nat', 'pres', 'gov']; o.schedv = 3; }
    for (const p of o.pool) p.home ??= p.leader ? o.parties.P.home : homePick(o.parties.P.ideo); // 옛 저장: 출신 지역
    rebuildSched(o);
    for (const k in o.camps || {}) if (!g.sched().some(e => e.key === k)) delete o.camps[k]; // 옛 날짜로 열린 공천은 취소
    for (const q of Array.isArray(o.queue) ? o.queue : []) if (q?.risk && !q.ev) q.ev = 'risk'; // 옛 저장: 폭로 예약
    for (const r of o.risks || []) if (r.born == null) { r.born = o.day; r.p /= 5; }
    // 옛 저장 파일(한 번만): 국회·정부 소식을 국회·청와대·지방 정부로 나누고, 지역 소식에 섞여 있던 행정 소식은 지방 정부 소식으로 옮김
    if (!o.wirev) {
      const gt = new RegExp(`^(${R.map(r => r.title).join('|')}) |지사|화제…|' (첫 성과|좌초 위기)$`);
      for (const x of o.wire) x.c ??= gt.test(x.t) ? 'gov' : /대통령( 권한대행)?, '|^여론조사: '.+' 찬성/.test(x.t) ? 'pres' : 'hall';
      const gov = o.rnews.filter(isGovNews);
      o.rnews = o.rnews.filter(x => !gov.includes(x));
      o.wire = [...o.wire, ...gov.map(x => ({ d: x.d, t: x.t, c: 'gov' }))].sort((a, b) => a.d - b.d).slice(-800);
      o.wirev = 1;
    }
    // 저장 파일은 남이 만든 것일 수 있음: HTML 속성에 그대로 들어가는 사진·색은 형식만 허용
    if (!okImg(o.parties.P.img)) o.parties.P.img = undefined; // 색 형식은 Party.fresh가 이미 막음
    for (const p of o.pool) if (!okImg(p.img)) delete p.img;
    for (const m of [...o.outs || [], ...o.pool, ...o.figs || [], ...o.gone || []]) if (Number.isNaN(m.rel)) m.rel = 0; // 친분 NaN 오염 복구
    uidMigrate(o); refsToPool(o);
    inflateGov(o);
    packPeople(o);
    inflateCases(o); inflateBills(o); inflateCamps(o); inflateRefs(o);
    o.parties = SF.REG.parties.dump(o.parties, o);
    o.regions = SF.REG.regions.dump(o.regions, o); // 지역 인스턴스 → 저장 기록(hydrate가 다시 인스턴스로)
    foldPowers(o);
    return o;
  }
  // 옛 저장은 지역 값이 {지역 키: 값} 맵 열두 개(members·chapters·lean·gov·ops·rgov·pgov·gact·autoK·rseen·ralert·fac)로 흩어져 있었음 → v3의 지역 기록 o.regions[k](doc/save-v3.md).
  // 광주·전남 통합(mergeGJ)이 끝난 뒤(R에 없는 지역 키는 버려짐)에 부름. 게임의 지역 인스턴스 만들기(SF.REG.regions.build)가 칸 모양을 바로잡음
  // 단체장: 옛 다른 당 지사 기록 rgov { p, n, fid, o }는 단체장 당과 같을 때만 → chief(명부 번호 fid)·ops(o). 이름 n은 명부에 인물이 없을 때 만들 인물의 이름으로 lgName에 잠시 둠.
  // 옛 우리 당 지사 중 인재풀 밖 지사 pgov { n, g, a, s }는 lgPgov에 잠시 둠(inflateGov가 인물로). 둘 다 변환이 끝나면 지워짐
  function inflateRegions(o) {
    const M = ['members', 'chapters', 'lean', 'gov', 'ops', 'rgov', 'pgov', 'gact', 'autoK', 'rseen', 'ralert', 'fac'], at = (n, k) => o[n]?.[k], rgov = k => { const x = at('rgov', k); return x && typeof x === 'object' && x.p === at('gov', k) && at('gov', k) !== 'P' ? x : undefined; };
    o.regions = SF.REG.regions.build(Object.fromEntries(R.map(r => [r.k, { members: at('members', r.k), chapter: at('chapters', r.k), lean: at('lean', r.k), govParty: at('gov', r.k), chief: rgov(r.k)?.fid ?? rgov(r.k)?.person, ops: rgov(r.k) ? rgov(r.k).o : at('ops', r.k),
      gact: at('gact', r.k), auto: at('autoK', r.k), seen: at('rseen', r.k), alert: at('ralert', r.k), fac: at('fac', r.k) }])), o);
    for (const r of Object.values(o.regions)) { const x = rgov(r.k), g = at('pgov', r.k); if (x && typeof x.n === 'string') r.lgName = x.n; if (g && typeof g === 'object' && at('gov', r.k) === 'P') r.lgPgov = g; }
    for (const n of M) delete o[n];
  }
  // 우리 당 단체장 인물: 인재풀 사람이 지사면 그 사람, 아니면 옛 pgov 기록(없으면 새로)의 인재풀 밖 지사(box govs). uidMigrate 뒤(인재풀 번호가 다른 상자와 겹치지 않을 때)에 부름
  function inflateGov(o) {
    const rs = Object.values(o.regions);
    for (const r of rs) { const x = r.lgPgov; if (r.govParty === 'P' && x && !poolGov(o, r.k)) r.chief = govAnon(o, r.k, Object.fromEntries(Object.entries({ name: x.n, gender: x.g, age: x.a, skill: x.s ?? 50 }).filter(([, v]) => v != null))); }
    pgovSync(o);
    for (const r of rs) { delete r.lgName; delete r.lgPgov; if (r.chief && typeof r.chief === 'object') r.chief = r.chief.id; }
  }
  // 옛 저장은 정당별 값이 우리 당 정의(party)·인지도(fame)·신뢰(rtrust)·지지율(rsup)·의석(seats)·관계(rel)·득표(lastVotes) 등 정당 id를 키로 하는 맵 열두 개.
  // 정당 인스턴스 o.parties[id]로 묶고 옛 맵은 지움. 분당 신당(옛 xp)의 정의도 여기서 합침. 게임의 정당 객체가 읽도록 syncIds까지 부름
  function inflateParties(o) {
    if (o.eParty) { (o.xp ??= {}).E ??= { ...o.eParty, from: 'P' }; delete o.eParty; } // 옛 저장(분당 당 하나)
    if (o.seats?.A) o.seats.D ??= { d: {}, pr: 0 }; if (o.lastVotes) o.lastVotes.D ??= 0; if (o.rw) o.rw.D ??= PARTY_DEF.D.base; // 옛 저장: 반석당은 원외로 시작
    const t0 = o.trust ?? 50, M = ['party', 'fame', 'seats', 'rel', 'lastVotes', 'rfame', 'rtr', 'rwr', 'rtier', 'rx', 'xp', 'rtrust', 'rsup', 'trust'], at = (n, id) => o[n]?.[id];
    const rec = { P: { ...o.party, fame: o.fame, seats: at('seats', 'P'), lastVote: at('lastVotes', 'P'), trust: o.rtrust ?? Object.fromEntries(R.map(r => [r.k, t0])), sup: o.rsup, tier: at('rtier', 'P') } };
    for (const id of ['A', 'B', 'C', 'D', ...Object.keys(o.xp || {}), 'O']) {
      const x = o.xp?.[id];
      rec[id] = { ...(x && { name: x.name, color: x.color, ideo: x.ideo, base: x.base, refFame: x.fame, from: x.from }), seats: at('seats', id), lastVote: at('lastVotes', id), sup: at('rwr', id), ...(id !== 'O' && { rel: at('rel', id) ?? 0, fame: at('rfame', id), trust: at('rtr', id), tier: at('rtier', id), rx: at('rx', id) }) };
    }
    o.parties = SF.REG.parties.build(rec, o);
    for (const n of M) delete o[n];
    syncIds(o);
  }
  // 인물 번호(uid) 통일: 예전엔 우리 인재가 S.nid, 명부·교섭 의원·원외 인사가 S.seq로 따로 번호를 매겨 서로 겹쳤음(대표 0번은 그대로).
  // 옛 저장은 우리 인재마다 S.seq에서 새 번호를 받고, 옛 번호를 담은 저장 필드(당직·공천·고발·이벤트·대화 출처 등)를 모두 새 번호로 바꿈
  function uidMigrate(o) {
    if (o.uidv) return;
    const ps = [...new Set([...o.pool, ...(o.tal?.cands || [])])], map = new Map(); // 옛 번호 → 새 번호. 뽑지 않은 인재 후보(tal.cands)도 번호를 가짐
    for (const p of ps) if (p.id !== 0 && !map.has(p.id)) map.set(p.id, ++o.seq);
    const rid = x => { if (x === '' || x == null) return x; const u = map.get(+x); return u == null ? x : typeof x === 'string' ? String(u) : u; }; // 빈 슬롯('')·옛 문자열 번호도 그 모양 그대로
    const each = (xs, f) => { for (const x of xs || []) if (x) f(x); };
    for (const p of ps) p.id = rid(p.id);
    for (const k in o.posts || {}) o.posts[k] = rid(o.posts[k]); // 당직
    o.pledges = (o.pledges || []).map(rid); o.prList = (o.prList || []).map(rid); if (o.audQ) o.audQ = o.audQ.map(rid);
    if (o.president) { if (o.president.pid != null) o.president.pid = rid(o.president.pid); for (const k in o.president.cab || {}) o.president.cab[k] = rid(o.president.cab[k]); }
    each(o.byes, b => { if (b.mine) b.mine.pid = rid(b.mine.pid); });
    each(o.inc, x => { if (x.pid != null) x.pid = rid(x.pid); });
    for (const c of Object.values(o.camps || {})) { // 공천: 등록한 후보와 작성 중인 초안
      const r = c.reg, d = c.draft;
      if (r) { for (const a of Object.values(r.dist || {})) each(a, x => { x.id = rid(x.id); }); for (const x of Object.values(r.gov || {})) if (x) x.id = rid(x.id); each(r.pr, x => { x.id = rid(x.id); }); if (r.cand) r.cand.id = rid(r.cand.id); }
      if (d) { for (const x of Object.values(d.reg || {})) { if (x.ids) x.ids = x.ids.map(rid); if (x.cand != null) x.cand = rid(x.cand); if (x.strat != null) x.strat = rid(x.strat); if (!x.ids) x.ids = x.strat ? [+x.strat] : []; delete x.strat; /* 옛 저장: 전략공천 1명 */ } if (d.prIds) d.prIds = d.prIds.map(rid); if (d.cand != null) d.cand = rid(d.cand); }
    }
    each(o.cases, c => { // 고발·재판: 대상 번호와 'p<번호>' 문자열 키
      if (c.acc) { if (c.acc.pid != null) c.acc.pid = rid(c.acc.pid); const m = /^p(\d+)$/.exec(c.acc.key || ''); if (m) c.acc.key = 'p' + rid(+m[1]); }
      if (c.pen && c.pen.pid != null) c.pen.pid = rid(c.pen.pid);
    });
    each([...(o.queue || []), ...(o.later || []).map(x => x.q)], q => { if (q.pid != null) q.pid = rid(q.pid); }); // 예약·대기 이벤트
    for (const m of [...o.pool, ...(o.outs || []), ...(o.figs || []), ...(o.gone || [])]) each(m.talk, t => { if (t.ref?.pid != null) t.ref.pid = rid(t.ref.pid); }); // 대화 내역의 '이 사건의 우리 인재' 출처
    o.uidv = 1; delete o.nid;
  }
  // 옛 저장의 사건 JSON(종류 필드 없음)은 v3 사건 기록으로: 종류 kind(acc 고발 | smear 허위사실 고소 | suit 그 밖의 고소 | probe 피고발), 고발 대상은 acc.fid·acc.pid 번호 둘 → acc.person 하나(인물 번호 uid)
  // 인물 번호는 이제 게임 전체에서 하나뿐이라 fid·pid 중 있는 쪽이 곧 그 사람. 이름·직책 스냅숏(name·role)은 그대로. 먼저 uidMigrate로 번호가 바뀐 뒤에 부름
  function inflateCases(o) {
    o.cases = (Array.isArray(o.cases) ? o.cases : []).filter(c => c && typeof c === 'object').map(c => {
      const { acc, ...r } = c, kind = acc ? 'acc' : c.smear ? 'smear' : c.mine ? 'suit' : 'probe';
      if (!acc || typeof acc !== 'object') return { kind, ...c };
      const { fid, pid, key, ...a } = acc, has = id => (o.people || []).some(p => p.uid === id), at = (re, f) => { const m = re.exec(key || ''); return m && f(m[1]); };
      // 고발 대상: 번호(fid·pid) 또는 고발 창의 대상 키(o원외 번호 | y정당 | g지역의 인재풀 밖 지사) → 인물·정당 참조. 이미 명부에서 사라진 사람이면 이름·직책 스냅숏만 남김
      const person = [fid ?? pid, at(/^o(\d+)$/, x => +x), at(/^g(.+)$/, k => { const c = o.regions?.[k]?.chief; return typeof c === 'object' ? c?.id : c; })].find(id => id != null && has(id));
      const party = person == null ? at(/^y(.+)$/, id => o.parties?.[id] && id !== 'P' ? id : undefined) : undefined;
      return { kind, ...r, acc: { ...a, ...(person != null && { person }), ...(party && { party }) } };
    });
  }
  // 옛 저장의 인물 번호 칸 이름을 person 하나로 통일(번호는 그대로 uid): 대통령 pid, 사건 벌금 pen.pid, 예약·대기 이벤트(queue·later[].q)의 fid·pid(둘 중 있는 쪽 = 그 사람. 번호는 이제 게임 전체에서 유일).
  // 대통령 내각 cab은 이름 그대로(값이 uid). uidMigrate 뒤에 부름
  function inflateRefs(o) {
    const box = new Map((o.people || []).map(p => [p.uid, p.box])), one = (x, ...ks) => { if (!x || typeof x !== 'object') return; const id = ks.map(k => x[k]).find(v => v != null); for (const k of ks) delete x[k]; if (box.has(id)) x.person = id; }; // 인물 기록에 없는 번호는 버림(읽을 때도 버려짐)
    one(o.president, 'pid');
    if (o.president?.cab) for (const k of Object.keys(o.president.cab)) if (box.get(o.president.cab[k]) !== 'pool') delete o.president.cab[k]; // 내각은 우리 인재풀 사람만
    for (const c of o.cases || []) one(c.pen, 'pid');
    for (const q of [...(Array.isArray(o.queue) ? o.queue : []), ...(Array.isArray(o.later) ? o.later : []).map(x => x?.q)]) one(q, 'fid', 'pid');
    // 진행 중 사건 inc[]와 대화 내역 talk[].ref의 명부 번호 fid·우리 인재 번호 pid → person 하나(우리 당으로 옮겨 간 사건·대화는 pid가 우선: 옛 게임도 pid를 먼저 읽음). 인물 기록에 없거나 상자가 안 맞으면 칸을 버림
    const who = x => { const cur = x.person && typeof x.person === 'object' ? x.person.id : x.person, id = /^(figs|pool)$/.test(box.get(cur)) ? cur : box.get(x.pid) === 'pool' ? x.pid : box.get(x.fid) === 'figs' ? x.fid : undefined; delete x.pid; delete x.fid; delete x.person; if (id != null) x.person = id; }; // 변환 중 게임 함수(incNew)가 이미 person(인물)으로 쓴 사건도 번호로
    for (const x of Array.isArray(o.inc) ? o.inc : []) if (x && typeof x === 'object') who(x);
    for (const r of o.people || []) if ('fid' in r) { const id = r.fid; delete r.fid; if (box.has(id) && id !== r.uid) r.was = id; } // 원외 인사의 옛 명부 번호 fid → was(인물 기록에 있는 번호만. 떠난 사람이면 칸을 버림)
    for (const p of o.people || []) for (const t of Array.isArray(p.negotiation?.talk) ? p.negotiation.talk : []) if (t?.ref && typeof t.ref === 'object') who(t.ref);
    // 다른 당 공천 자리(camps의 rv·rvp·rivals, 보궐 byes[].c)의 명부 번호 fid → person(명부 인물만. 떠난 사람이면 칸을 비워 발표일이 지난 자리는 게임이 새 사람으로 채움). 대선 후보의 인재풀 번호 uid는 인물이 정해지면 필요 없어 버림
    const slot = x => { if (!x || typeof x !== 'object') return; const id = x.fid; delete x.fid; if (box.get(id) === 'figs') { x.person = id; delete x.uid; } };
    for (const c of Object.values(o.camps || {})) {
      for (const sl of Object.values(c?.rv || {})) for (const x of Object.values(sl || {})) slot(x);
      for (const a of Object.values(c?.rvp || {})) if (Array.isArray(a)) a.forEach(slot);
      for (const x of Object.values(c?.rivals || {})) slot(x);
    }
    for (const b of Array.isArray(o.byes) ? o.byes : []) for (const x of Object.values(b?.c || {})) slot(x);
    for (const b of Array.isArray(o.byes) ? o.byes : []) if (b?.mine && typeof b.mine === 'object') { const id = b.mine.pid; delete b.mine.pid; if (box.get(id) === 'pool') b.mine.person = id; } // 보궐 우리 후보 mine.pid → person(우리 인재풀 인물만, 떠났으면 이름 스냅숏만 남음)
  }
  // 옛 저장의 공천 기록은 선거구를 자리 순서로 가리켰음 → 선거구 번호(District.id, doc/save-v3.md)로:
  // rv { 지역: [의석별 슬롯] } → { 선거구 번호: 슬롯 } (지방선거는 { 지역: 슬롯 }), db { '지역:의석': … } → { 선거구 번호: … },
  // reg.dist { 지역: [후보…] } → 후보 목록 [{ district, ...후보 }] (후보 순서는 그때 우리 당 성향이 맞는 선거구부터(Region.distOrder)였으니 지금 값으로 풀어 줌). 초안 draft.reg[지역].ids도 같은 순서라 slots [{ district, id }]로.
  // 비례 명부(rvp)가 없던 공천은 여기서 채움. uidMigrate 뒤에 부름(후보 번호가 바뀐 뒤)
  function inflateCamps(o) {
    const rs = R.map(r => r.k), DIST_AT = (k, i) => R.find(r => r.k === k)?.districts[i];
    g.withS(o, () => {
      for (const c of Object.values(o.camps || {})) {
        if (c.rv && c.type !== 'pres') c.rv = Object.fromEntries(Object.entries(c.rv).flatMap(([k, ss]) => !Array.isArray(ss) || !rs.includes(k) ? [] : c.type === 'gov' ? (ss[0] ? [[k, ss[0]]] : []) : ss.flatMap((s, i) => DIST_AT(k, i) ? [[DIST_AT(k, i).id, s]] : [])));
        if (c.db) c.db = Object.fromEntries(Object.entries(c.db).map(([key, v]) => { const m = /^([a-z]+):(\d+)$/.exec(key); return [m && DIST_AT(m[1], +m[2]) ? DIST_AT(m[1], +m[2]).id : key, v]; }));
        if (c.reg && c.reg.dist && !Array.isArray(c.reg.dist)) c.reg.dist = rs.flatMap(k => { const ord = o.regions[k].distOrder; return (Array.isArray(c.reg.dist[k]) ? c.reg.dist[k] : []).flatMap((x, j) => ord[j] == null ? [] : [{ district: ord[j].id, ...x }]); });
        // 작성 중인 초안 draft.reg[지역].ids(자리 순서의 후보 번호) → slots [{ district, id }]
        if (c.type === 'nat' && c.draft?.reg) for (const k of rs) { const x = c.draft.reg[k]; if (!x || typeof x !== 'object') continue; const ord = o.regions[k].distOrder; x.slots = (Array.isArray(x.ids) ? x.ids : []).flatMap((id, j) => ord[j] == null ? [] : [{ district: ord[j].id, id }]); delete x.ids; }
        rvPr(c); // 옛 저장: 비례 명부(rvp)가 없던 공천(withS 안이라 S를 읽음)
      }
    });
  }
  // 옛 저장의 법안 JSON(종류 필드 없음)은 v3 법안 기록으로: 종류 kind(our | rival), 다른 당 법안의 발의 의원 이름(mp) → 같은 이름·같은 당의 의원 명부 인물을 sponsor(uid)로 이음(이름 스냅숏은 그대로).
  // 거부권 대기 큐 안의 법안도 같음. 그 표결 기록(votes[].id === 법안 vid)에는 법안 번호(bill)를 이어 둠(법안이 아직 살아 있을 때만 의미)
  function inflateBills(o) {
    const bill = b => {
      if (!b || typeof b !== 'object') return b;
      const m = b.by && !b.gov && typeof b.mp === 'string' ? (o.people || []).find(p => /^(figs|gone)$/.test(p.box) && p.party === b.by && p.name === b.mp) : null;
      return { kind: b.by ? 'rival' : 'our', ...b, ...(m && { sponsor: m.uid }) };
    };
    o.bills = (Array.isArray(o.bills) ? o.bills : []).filter(b => b && typeof b === 'object').map(bill);
    for (const q of Array.isArray(o.queue) ? o.queue : []) if (q && q.ev === 'veto' && q.b) {
      q.b = bill(q.b);
      const v = q.b.vid != null && (o.assembly?.votes || []).find(v => v && v.id === q.b.vid); if (v) v.bill = q.b.id;
    }
  }
  // 옛 저장은 국회·청와대 상태가 최상위에 흩어져 있었음 → v3의 o.assembly(국회)·o.presidency(청와대):
  // bills·rdone·blun·audW·audQ·audT·billOff·billSide·voteOff·billNew는 국회 안으로, president는 이름만 presidency로, 거부권 대기(queue의 { ev:'veto', b, y })는 presidency.vetoWait로(큐엔 { ev:'veto', id }만 남음),
  // 거부권 자동 처리 vetoAuto는 presidency로, 진행 중인 탄핵 심판(later의 { ev:'court', yes })은 presidency.trial { yes, day }로. inflateBills·inflateRefs 뒤에 부름
  function foldPowers(o) {
    const old = o.assembly && typeof o.assembly === 'object' ? o.assembly : {}, at = k => o[k] !== undefined ? o[k] : old[k]; // 칸 순서·빈 칸 채움은 게임의 Assembly.record와 같음(저장 → 불러오기 → 저장이 바이트 단위로 같게)
    o.assembly = { votes: old.votes ?? [], passed: old.passed ?? [], lawN: old.lawN ?? 0, bills: at('bills') ?? [], rdone: at('rdone') ?? [], blun: at('blun') ?? [], ...(at('audW') !== undefined && { audW: at('audW') }), audQ: at('audQ') ?? [], audT: at('audT') ?? [],
      billOff: at('billOff') ?? [], billSide: at('billSide') ?? [], voteOff: at('voteOff') ?? [], billNew: at('billNew') ? 1 : 0 };
    for (const k of ['bills', 'rdone', 'blun', 'audW', 'audQ', 'audT', 'billOff', 'billSide', 'voteOff', 'billNew']) delete o[k];
    const vetoWait = [];
    o.queue = (Array.isArray(o.queue) ? o.queue : []).map(q => { if (q?.ev !== 'veto' || !q.b || typeof q.b !== 'object') return q; vetoWait.push({ b: q.b, y: q.y }); return { ev: 'veto', id: q.b.id }; });
    const P = o.presidency = { vetoWait, ...(o.president && typeof o.president === 'object' ? o.president : {}) }; delete o.president;
    if (o.vetoAuto) P.vetoAuto = true; delete o.vetoAuto;
    const c = (Array.isArray(o.later) ? o.later : []).find(x => x?.q?.ev === 'court');
    if (c) { P.trial = { yes: c.q.yes, day: c.d }; delete c.q.yes; }
  }
  // 옛 저장에 모자란 인물을 채우는 규칙(명부·교섭 명단·원외·다른 당 인재풀·단체장). 변환 중 인물은 옛 상자별 배열(o.pool·o.figs·o.outs·o.gone·o.fpool·o.govs)로 다루고, 게임의 인물 저장소(S.people Map)와 게임 함수는 쓰지 않음.
  // 번호는 o.seq에서 받고, 지사(r.chief)는 명부 인물의 번호(govAnon·인재풀 지사는 변환 끝에서 번호로 바뀜). 무작위 값의 범위·순서는 게임이 이 인물들을 만들던 때 그대로(그래서 같은 난수면 같은 결과).
  const MP_N = { A: 6, B: 6, C: 3, D: 3, O: 2 }, FPOOL = 400, OUT_MAX = 24; // 교섭 명단 정당별 인원 | 다른 당 인재풀 크기 | 원외 인사 명부 한 쪽
  const rnd = () => Math.random(), rr = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)], clamp = (x, a, b) => Math.max(a, Math.min(b, x)), shuffle = a => a.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const mpList = o => [...(o.figs || []), ...(o.gone || [])].filter(m => m.neg).sort((a, b) => a.neg - b.neg); // 교섭 명단(올린 순서)
  const genName = (o, gd, age) => { // 나이로 출생 연도를 구해 그 세대 이름을 고름. 성과 이름 첫 글자는 같지 않게
    const n = NAMES.find(x => L.dayToDate(o.day).getUTCFullYear() - age >= x.y), giv = pick(gd === 'F' ? n.f : n.m);
    return pick(SUR.filter(c => c !== giv[0])) + giv;
  };
  const ideoFit = (i, l) => i === 0 ? 1.05 - 0.4 * Math.abs(l) : Math.max(0.3, 1 + 0.7 * i * l);
  const figHome = (o, id) => { const ws = R.map(r => r.voters * ideoFit(o.parties[id].ideo, o.regions[r.k]?.leanNow ?? r.lean)); let x = rnd() * ws.reduce((a, b) => a + b, 0); return (R.find((r, i) => (x -= ws[i]) < 0) || R[0]).k; }; // 인구 × 그 당 강세 지역
  const figSpec = (o, pos, x = {}) => { // 무작위 인물(명부에 넣기 전 능력치만). x에 준 값은 그대로 씀
    const gender = x.gender || (x.name ? (GF.includes(x.name.slice(1)) ? 'F' : 'M') : rnd() < 0.22 ? 'F' : 'M'), integ = x.integ ?? Math.round(clamp(gauss() * 15 + 60, 10, 95));
    const age = x.age || Math.round(rr(40, 70)), wins = x.wins ?? (/^(d|pr|gov)$/.test(pos) ? clamp(Math.round((age - 40) / 8), 1, 4) : 0);
    return { name: x.name || genName(o, gender, age), gender, age, job: x.job || pick(FIG_JOBS), ...(wins && { wins }),
      fame: x.fame ?? Math.round(rr(pos === 'cand' ? 8 : 20, pos === 'gov' ? 60 : 45)), skill: x.skill ?? Math.round(rr(40, 85)), integ, ...(x.rec ? { rec: x.rec, ban: !!x.ban } : genRec(integ, true)) };
  };
  const madeRows = new WeakSet(); // 이 변환에서 새로 만든 인재풀 사람(명부로 올릴 때 새 인물을 만들지 않고 같은 객체를 옮김)
  function genFig(o, party, k, pos, x = {}) {
    const uid = x.pos === 'fpool' ? x.id : x.uid, spec = { ...figSpec(o, pos, x), ...(x.home && { home: x.home }), party, k, pos }, figs = o.figs ??= [];
    let f;
    if (madeRows.has(x) && x.pos === 'fpool') { const id = x.id; for (const key of Object.keys(x)) delete x[key]; f = Object.assign(x, { id }, spec); }
    else f = { id: uid != null && !figs.some(p => p.id === uid) ? uid : ++o.seq, ...spec };
    figs.push(f);
    if (rnd() < (100 - f.integ) / 100 * (pos === 'cand' ? 0.1 : 0.25)) { // 청렴이 낮을수록 언젠가 터질 일을 안고 있음
      const days = rr(20, 540), t = pick(INC); (o.inc ??= []).push({ id: ++o.seq, k: t.k, d: t.d, person: f, party: f.party, at: o.day + Math.round(days) });
    }
    return f;
  }
  const outShape = (o, m, kind) => ({ name: m.name, gender: m.gender, k: m.k, job: m.job, fame: m.fame, skill: m.skill, integ: m.integ, rec: m.rec, ban: m.ban, ...Object.fromEntries(TALK_KEYS.filter(k => m[k] !== undefined).map(k => [k, m[k]])),
    pos: 'out', kind, title: OUT_KIND[kind].title, neg: 1, party: m.party === 'O' ? null : m.party, ideo: m.party && m.party !== 'O' ? o.parties[m.party].ideo : 0, act: o.day });
  function figDrop(o, f) { // 명부에서 뺌. 교섭한 적이 있는 전 의원·단체장은 같은 인스턴스가 원외 인사로, 교섭 명단 의원은 다음 총선까지 gone에
    if (!f) return;
    const was = { d: 'exMP', pr: 'exMP', gov: 'exGov' }[f.pos], live = o.figs.includes(f), out = live && was && talked(f);
    if (out) { const id = f.id, shape = outShape(o, f, was); o.figs = o.figs.filter(x => x !== f); for (const key of Object.keys(f)) delete f[key]; (o.outs ??= []).push(Object.assign(f, { id }, shape)); }
    else o.figs = o.figs.filter(x => x !== f);
    if (live && !out && f.neg) (o.gone ??= []).push(f);
    o.inc = (o.inc ?? []).filter(x => x.person !== f);
  }
  const fpoolRows = (o, id) => o.fpool?.[id];
  function fpoolSync(o) { // 당마다 현직 의원·단체장을 포함해 FPOOL명으로 채움
    o.fpool ??= {};
    for (const id of TR_IDS) {
      const room = Math.max(0, FPOOL - o.figs.filter(f => f.party === id && f.pos !== 'cand').length), a = o.fpool[id] ??= [];
      while (a.length > room) a.pop();
      while (a.length < room) { const row = { ...figSpec(o, 'cand'), home: figHome(o, id) }; row.id ??= ++o.seq; row.party = id; row.pos = 'fpool'; madeRows.add(row); a.push(row); }
    }
  }
  function rcabSync(o) { // 다른 당이 집권하면 총리·장관 다섯 자리도 그 당 인재풀에서(후보 점수가 높은 사람부터)
    const pr = o.president, id = pr.party, on = id !== 'P' && !!fpoolRows(o, id), cab = on ? (pr.rcab ??= {}) : (pr.rcab = {});
    o.figs.filter(f => f.pos === 'min' && !(on && f.party === id && cab[f.cab] === f.id) && !(id === 'P' && pr.xpm === f.id)).forEach(f => figDrop(o, f));
    if (on) for (const c of CAB) if (!o.figs.some(f => f.id === cab[c.k])) {
      const rows = fpoolRows(o, id), b = rows.reduce((m, p) => p.ban || p.age < L.LAW.age.nat || (m && L.candScore(m) >= L.candScore(p)) ? m : p, null);
      if (b) { rows.splice(rows.indexOf(b), 1); const f = genFig(o, id, b.home || figHome(o, id), 'min', b); f.cab = c.k; cab[c.k] = f.id; }
    }
  }
  function figSync(o) { // 의석·지사 수에 맞춰 명부를 채우거나 줄임. 교섭 명단 의원은 끝까지 남김
    o.figs ??= []; o.inc ??= [];
    const busy = new Set(mpList(o).map(m => m.id)); // 줄일 때는 교섭 명단 의원을 맨 뒤로 미룸
    for (const id of [...TR_IDS, 'O']) {
      for (const r of R) {
        const n = o.parties[id].seatRec.d[r.k] || 0, has = o.figs.filter(f => f.pos === 'd' && f.party === id && f.k === r.k).sort((a, b) => busy.has(a.id) - busy.has(b.id));
        has.slice(0, Math.max(0, has.length - n)).forEach(f => figDrop(o, f));
        for (let i = has.length; i < n; i++) genFig(o, id, r.k, 'd');
      }
      const prs = o.figs.filter(f => f.pos === 'pr' && f.party === id), n = o.parties[id].seatRec.pr || 0;
      prs.slice(n).forEach(f => figDrop(o, f));
      for (let i = prs.length; i < n; i++) genFig(o, id, figHome(o, id), 'pr');
    }
    o.figs.filter(f => f.pos === 'gov' && o.regions[f.k].chief !== f.id).forEach(f => figDrop(o, f));
    for (const r of Object.values(o.regions)) if (r.govParty && r.govParty !== 'P' && !(r.chief != null && o.figs.some(f => f.id === r.chief))) r.chief = genFig(o, r.govParty, r.k, 'gov').id;
    fpoolSync(o); rcabSync(o);
  }
  // 교섭 명단: 당별 정원까지 그 당 현직 의원 중에서 무작위로(keep은 남은 사람). 빠진 사람의 친분·대화 내역은 그 사람에게 남음
  function genMPs(o, keep = []) {
    const out = [...keep];
    for (const id of [...TR_IDS, 'O']) {
      const fs = shuffle(o.figs.filter(f => f.pos === 'd' && f.party === id && !out.includes(f)));
      for (const f of fs.slice(0, Math.max(0, (MP_N[id] ?? 3) - out.filter(m => m.party === id).length))) {
        const n = ++o.seq;
        if (f.rel == null) { f.loyalty = Math.round(rr(30, 90)); f.rel = o.parties?.[f.party]?.rel ?? 0; }
        f.neg = n; out.push(f);
      }
    }
    return out;
  }
  function setRoster(o, list) { for (const m of mpList(o)) if (!list.includes(m)) delete m.neg; o.gone = (o.gone ?? []).filter(m => m.neg); }
  function genOut(o) { // 원외 인사: 당적이 있으면 그 당 노선, 없으면 제각각
    const gender = rnd() < 0.3 ? 'F' : 'M', age = Math.round(rr(40, 70)), [kind, f] = pick(OUT_ROLES), party = OUT_KIND[kind].indep ? null : pick(['A', 'A', 'B', 'B', 'C', 'D']), integ = Math.round(clamp(gauss() * 18 + 62, 10, 95));
    return { ...genRec(integ, !!OUT_KIND[kind].pub), id: ++o.seq, name: genName(o, gender, age), gender, age, pos: 'out', kind, title: OUT_KIND[kind].title, ...(OUT_KIND[kind].pol ? { job: pick(FIG_JOBS) } : {}), party, ideo: party ? o.parties[party]?.ideo : pick([-1, -0.5, 0, 0.5, 1]), k: pick(R).k,
      fame: Math.round(clamp(f + gauss() * 8, 5, 70)), skill: Math.round(rr(40, 85)), integ, loyalty: Math.round(rr(20, 80)), rel: o.parties?.[party]?.rel ?? 0 }; // 처음 친분은 소속 당과 우리 당의 관계(무당적은 0)
  }
  const OUT_ROLES = ['exMP', 'localOpp', 'exMin', 'exGov', 'civil', 'minorParty', 'labor', 'tuber'].map(k => [k, OUT_KIND[k].fame]);
  const genOuts = o => Array.from({ length: 8 }, () => genOut(o));
  function outFill(o) { // 원외 인사 명부를 OUT_MAX명까지 채움(교섭 명단·교섭한 사람은 그대로 둠)
    o.outs = (o.outs ?? []).filter(m => m.neg || talked(m) || rnd() >= 0);
    while (o.outs.length > OUT_MAX) { const m = o.outs.find(m => !m.neg && !talked(m)); if (!m) break; o.outs.splice(o.outs.indexOf(m), 1); }
    while (o.outs.length < OUT_MAX) o.outs.push(genOut(o));
  }
  // 우리 당 단체장: 인재풀 사람(pos gov)이 있으면 그 사람, 아니면 인재풀 밖 지사(o.govs: 공모 후보로 당선·권한대행). 둘 다 없으면 이름 없는 지사를 새로 만듦. 아무도 가리키지 않는 인재풀 밖 지사는 치움
  const poolGov = (o, k) => (o.pool || []).find(p => p.pos === 'gov' && p.k === k);
  function govAnon(o, k, x = {}) { const gd = rnd() < 0.2 ? 'F' : 'M', a = Math.round(rr(45, 68)), p = { id: ++o.seq, name: genName(o, gd, a), gender: gd, age: a, skill: Math.round(rr(40, 80)), ...x, party: 'P', pos: 'gov', k }; (o.govs ??= []).push(p); return p; }
  function pgovSync(o) {
    o.govs ??= [];
    for (const r of Object.values(o.regions)) {
      if (r.govParty !== 'P') continue;
      const gv = poolGov(o, r.k);
      if (gv) r.chief = gv; else if (!o.govs.includes(r.chief)) r.chief = govAnon(o, r.k);
    }
    o.govs = o.govs.filter(p => Object.values(o.regions).some(r => r.chief === p && r.govParty === 'P'));
  }
  // 게임의 rgovSync(다른 당 지사 명부 맞춤)는 게임의 인물 저장소 위에서 돌아서, 부를 때만 명부·원외·탈락·다른 당 인재풀 상자를 잠시 Map(o.people)으로 만들어 주고(우리 인재 pool·옛 mps는 옛 번호가 겹칠 수 있어 뺌)
  // 끝나면 같은 객체 그대로 상자별 배열로 되돌림. 결과엔 o.people이 남지 않음
  const GAME_BOXES = ['figs', 'gone', 'outs'];
  function viaGame(o, fn) {
    const boxes = GAME_BOXES, fp = o.fpool || {}, m = new Map(), tmp = new Set(); // tmp: 옛 인재풀 사람은 번호가 아직 없음 → 이 동안만 음수 번호(packPeople이 진짜 번호를 줌)
    const sets = { ...Object.fromEntries(boxes.map(k => [k, o[k] || []])), ...Object.fromEntries(Object.entries(fp).map(([id, rows]) => ['fp:' + id, rows])) };
    for (const [k, rows] of Object.entries(sets)) for (const p of rows) { p.box = k; if (p.id == null) { p.id = -m.size - 1; tmp.add(p); } if (m.has(p.id)) throw new Error('인물 번호 겹침 ' + p.id); m.set(p.id, p); }
    const rg = Object.values(o.regions || {}); // 지사 chief 번호를 이 동안만 Person 참조로(명부에 없으면 비움)
    for (const r of rg) if (typeof r.chief === 'number') r.chief = m.get(r.chief);
    const pr = o.president && typeof o.president === 'object' && o.president; // 청와대 칸(옛 이름 president)을 게임 함수가 o.presidency로 읽음 · 다른 당 내각 rcab·xpm 번호를 이 동안만 Person 참조로
    if (pr) { o.presidency = pr; for (const k in pr.rcab || {}) pr.rcab[k] = m.get(pr.rcab[k]); if (pr.xpm != null) pr.xpm = m.get(pr.xpm); }
    o.people = m; if (o.fpool) o.pooled = Object.fromEntries(Object.keys(o.fpool).map(id => [id, 1]));
    try { return fn(); } finally {
      const by = {}; for (const p of m.values()) (by[p.box] ??= []).push(p);
      for (const k of boxes) { if (o[k] || by[k]) o[k] = by[k] || []; }
      if (o.pooled) o.fpool = Object.fromEntries(Object.keys(o.pooled).map(id => [id, by['fp:' + id] || []]));
      for (const p of m.values()) { delete p.box; if (tmp.has(p) && p.id < 0) delete p.id; }
      for (const r of rg) r.chief = r.chief?.id;
      if (pr) { for (const k in pr.rcab || {}) { if (pr.rcab[k]) pr.rcab[k] = pr.rcab[k].id; else delete pr.rcab[k]; } if (pr.xpm) pr.xpm = pr.xpm.id; else delete pr.xpm; delete o.presidency; }
      delete o.people; delete o.pooled;
    }
  }
  // 옛 저장 파일의 지역 소식 중 행정 소식(사업 결과·후속 보도·직무 평가·책임론·단체장 동정 등)인지. migrate에서만 씀
  const isGovNews = x => new RegExp(`^(${R.map(r => r.title).join('|')}) | 지사\\(|' (해결 나서… 주민 호평|대응책 발표|첫 성과|좌초 위기)$| 책임론$|개발사업이 (순조롭게|주민 반발)|돌봄센터 (확충으로|위탁업체)|공장 유치 성공|투자 유치 협상이 결렬|재난·안전 점검을 마쳤|"형식적 점검"|도시개발 특혜 의혹|국제 청소년 행사 파행`).test(x.t)
    || Object.values(ADM_FOLLOW).some(v => [...v.ok, ...v.no].some(f => !f.need && !f.bad && tplRx(f.t, x.k).test(x.t)));
  // 옛 저장(교섭 명단이 따로 있던 때): 명단 의원(mps)과 보관분(f.mp)을 명부 인물에 합치고, 알림·대기 키 'neg:m번호'·'neg:o번호'를 'neg:번호'로
  function foldRoster(o) {
    const keys = {}, take = (f, m) => { for (const k of TALK_KEYS) if (m[k] !== undefined) f[k] = m[k]; };
    for (const m of o.mps || []) {
      if (m.fid == null && (o.parties[m.party]?.seatRec?.d[m.k] || 0) > 0) { const f = genFig(o, m.party, m.k, 'd', m); m.fid = f.id; m.job ??= f.job; }
      const id = m.fid ?? m.id, f = (o.figs || []).find(x => x.id === id), g = f || (o.gone || []).find(x => x.id === id);
      keys['neg:m' + m.id] = 'neg:' + id;
      if (g?.neg) { if (talked(m) && !talked(g)) take(g, m); continue; } // 같은 사람이 두 번 올라 있던 경우
      if (f) { take(f, m); f.neg = ++o.seq; } else { const { fid, ...x } = m; (o.gone ??= []).push({ ...x, id, neg: ++o.seq }); }
    }
    for (const f of o.figs || []) {
      const m = f.mp; if (!m) continue; delete f.mp;
      keys['neg:m' + m.id] = 'neg:' + f.id;
      if (!f.neg || (talked(m) && !talked(f))) take(f, m);
    }
    // 원외 인사 키는 번호 그대로, 명단·보관분에 없는 'neg:m번호'는 이미 떠난 상대라 버림
    const nk = k => keys[k] ?? (/^neg:o\d+$/.test(k) ? 'neg:' + k.slice(5) : /^neg:m\d+$/.test(k) ? null : k);
    for (const t of [o.cd, o.watch]) for (const k of Object.keys(t || {})) { const n = nk(k); if (n === k) continue; if (n) t[n] = t[k]; delete t[k]; }
    if (o.alerts?.neg) o.alerts.neg = o.alerts.neg.map(nk).filter(Boolean);
    delete o.mps;
  }
  // 인물: 옛 저장은 평평한 인물 배열(o.people, 각 인물에 box·pos·k·neg·rel…)이거나 더 옛 상자별 배열(o.pool·o.figs·o.outs·o.gone·o.mps·o.fpool).
  // 변환 중엔 상자별 배열로 풀어 예전 모양 그대로 손보고(unpackPeople), 끝에서 v3 인물 기록(uid·box·post·negotiation, SF.personRecord)으로 묶음(packPeople)
  // v3: 공약(pledges)·비례 명부(prList)는 우리 인재풀 인물의 참조(저장에선 uid 배열). 풀에 없는 번호·빈 칸(떠난 사람·옛 번호)은 변환에서 버리고 번호는 숫자로 고침 — 읽을 때 어차피 건너뛰던 칸
  function refsToPool(o) {
    const ok = new Set((o.pool || []).map(p => p.id));
    if (o.posts && typeof o.posts === 'object') for (const k of Object.keys(o.posts)) { const v = o.posts[k]; if (v === '' || v == null || !ok.has(+v)) delete o.posts[k]; else o.posts[k] = +v; } // 당직도 우리 인재풀 번호만(숫자)
    const fk = new Set((o.figs || []).map(p => p.id)); // 다른 당 당직(최고위원 등)도 명부 안의 사람만: 옛 저장엔 떠난 의원이 자리에 남은 경우가 있어(옛 게임은 읽을 때 건너뜀) 변환에서 비움
    for (const x of Object.values(o.parties || {})) if (x.rx?.posts && typeof x.rx.posts === 'object') for (const k of Object.keys(x.rx.posts)) if (!fk.has(+x.rx.posts[k])) delete x.rx.posts[k];
    for (const x of Object.values(o.parties || {})) if (x.rx && 'lead' in x.rx && !fk.has(+x.rx.lead)) delete x.rx.lead; // 다른 당 대표 rx.lead도 명부 안의 사람만(떠난 사람이면 비움 → 게임이 새로 뽑음)
    for (const k of ['pledges', 'prList']) if (o[k]) o[k] = (Array.isArray(o[k]) ? o[k] : []).filter(v => v !== '' && v != null && ok.has(+v)).map(Number);
  }
  const BOXES = ['pool', 'figs', 'mps', 'outs', 'gone', 'govs']; // mps는 옛 저장을 풀 때만
  function unpackPeople(o) {
    if (!o.people) return;
    const c = { pool: [], figs: [], mps: [], outs: [], gone: [], govs: [] };
    for (const p of o.people) (c[p.box] ??= []).push(p);
    for (const k of BOXES) o[k] = c[k];
    if (o.pooled) { o.fpool = Object.fromEntries(Object.keys(o.pooled).map(id => [id, c['fp:' + id] || []])); delete o.pooled; }
    delete o.people;
  }
  function packPeople(o) {
    const all = [];
    for (const k of BOXES) { for (const p of o[k] || []) { p.box = k; all.push(p); } delete o[k]; }
    if (o.fpool) { // 옛 저장의 인재풀 사람은 여기서 번호를 받음
      o.pooled = {};
      for (const [id, rows] of Object.entries(o.fpool)) { o.pooled[id] = 1; for (const r of rows) { r.id ??= ++o.seq; r.party = id; r.pos = 'fpool'; r.box = 'fp:' + id; all.push(r); } }
      delete o.fpool;
    }
    o.people = all.map(SF.personRecord);
  }
    return { migrate, viaGame, genFig, figSync, genMPs, setRoster, outFill, genOuts, pgovSync, govAnon, foldPowers, inflateCases, inflateBills, inflateCamps, inflateRefs, inflateRegions, inflateGov, inflateParties, uidMigrate, refsToPool, posMigrate, packPeople, unpackPeople, foldRoster, mergeGJ };
  }
  const toV3 = (o, g) => { const r = make(g).migrate(o); r.v = SF.VERSION; return r; };
  const Legacy = { up, passedFromLog, make, toV3 };
  if (typeof module !== 'undefined') module.exports = Legacy; else G.Legacy = Legacy;
})(this);
