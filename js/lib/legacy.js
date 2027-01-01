// 옛 저장 형식(v1·v2) → 현재 형식(v3) 변환. 형식 감지(SF.detect)가 v3보다 낮다고 할 때만 불러옴: v3 저장은 이 모듈을 거치지 않고 곧바로 SaveFormat.hydrate.
// 브라우저(<script>)와 node(test.js) 양쪽에서 쓰는 모듈: index.html이나 게임 전역·게임 함수를 쓰지 않고, 데이터(data.js)·순수 규칙(logic.js)만 읽음. 그래서 node에서 require만으로 옛 저장을 바꿈(필요한 규칙은 이 파일의 자체 사본).
// 변환 규칙의 목록은 doc/save-v3.md. 새 형식이 바뀔 때마다 여기에 옛 → 새 규칙만 더하고, 일반 불러오기 경로엔 변환 코드를 두지 않음.
(function (globalScope) {
  const node = typeof module !== 'undefined', SaveFormat = node ? require('./savefmt.js') : globalScope.SaveFormat, Logic = node ? require('./logic.js') : globalScope.Logic, gameData = node ? require('./data.js') : globalScope.GameData;
  const { ADM_FOLLOW, AP: START_ACTION_POINTS, CAB: CABINET_POSTS, FIG_JOBS, INC: INCIDENT_KINDS, NAMES, OUT_KIND, PARTY_DEF, PCOLORS, RECORDS, SUR: SURNAMES, TALK_KEYS } = gameData, REGIONS = Logic.REGIONS, FEMALE_NAMES = NAMES.flatMap(n => n.f);
  const list = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [];

  // 형식 1 → 2: 국회 기록은 o.assembly = { votes, passed, lawN }, 선거 결과(o.results)는 결과마다 id가 있고 종류별로 최근 RESULTS_MAX건만 남음.
  // 형식 1(옛): o.laws[{t,d}]·o.passed·o.votes가 최상위, 선거 결과에 id 없음, 옛 표결 기록엔 id도 없음. up()이 한 번에 형식 2로 바꿈. 형식 2 이상은 칸 모양만 바로잡음(SaveFormat.shape).
  // 옛 저장 파일: 당 기록의 '… 국회 통과' 줄에서 모든 당의 통과 법안을 되살림. partyId: 당 이름 → 당 번호
  const passedFromLog = (log, partyId = () => 'P') => list(log).flatMap(x => {
    const m = /^(?:(.+?) )?'(.+)' 국회 통과/.exec(x.t);
    return m ? [{ t: m[2], d: x.d, by: !m[1] ? 'P' : m[1] === '정부' ? 'G' : partyId(m[1]) }] : [];
  }).slice(-SaveFormat.PASSED_MAX);

  const PASSED_PATTERN = /가결/;

  // 여러 번 불러도 결과가 같음. o.seq는 표결·선거 결과 번호를 받는 공용 번호표
  function up(save, context = {}) {
    SaveFormat.shape(save);
    if (save.v >= 2) return save;
    const votes = list(save.votes), laws = Array.isArray(save.laws) ? save.laws.length : 0;
    votes.forEach(v => v.id ??= ++save.seq); // 옛 표결 기록엔 id가 없음
    let passed = list(save.passed);
    if (!save.passed2) { const rebuilt = passedFromLog(save.log, context.partyId); if (rebuilt.length) passed = rebuilt; } // passed2 전 저장은 우리 당 법안만 있었음
    const titleDateToVote = new Map(); // 제목·날짜 → 표결 번호(결과 기록 중 번호 없는 것을 한 번만 이어 둠. 가결과 부결이 겹치면 같은 쪽끼리)
    for (const v of votes) { const k = `${v.t}|${v.d}|${PASSED_PATTERN.test(v.res)}`; if (!titleDateToVote.has(k)) titleDateToVote.set(k, v.id); }
    for (const l of passed) if (l.vid == null) { const id = titleDateToVote.get(`${l.t}|${l.d}|${PASSED_PATTERN.test(l.res)}`); if (id != null) l.vid = id; }
    const seen = new Set(passed.map(l => l.vid).filter(x => x != null));

    for (const v of votes) if (!PASSED_PATTERN.test(v.res) && !seen.has(v.id)) { // 옛 저장: 부결·폐기 표결은 결과 기록에 없었음 → 요약 여섯 칸만 옮김
      const l = { t: v.t, d: v.d, by: v.by, gp: v.gp, res: v.res, vid: v.id }; for (const k in l) if (l[k] === undefined) delete l[k];
      passed.push(l);
    }

    save.assembly = { votes: votes.slice(-SaveFormat.VOTES_MAX), passed: passed.sort((a, b) => a.d - b.d).slice(-SaveFormat.PASSED_MAX), lawN: laws }; // 법률은 개수만 씀
    delete save.laws; delete save.votes; delete save.passed; delete save.passed2;
    save.v = 2;
    return save;
  }

  // 형식 2 → 3(그리고 형식 1을 거쳐): 변환 함수 한 벌을 만듦. 이 단계에선 v3 내용이 v2와 같고 o.v만 올림(doc/save-v3.md)
  function make() {
  // ---- 게임 함수 없이 옛 저장을 바꾸는 데 쓰는 자체 사본. 게임 쪽 규칙·값이 바뀌어도 옛 저장 변환은 따라가지 않음(의도). 게임 전역(S)·게임 함수·창구(S.trust 등)를 읽지 않고 변환 중인 저장 o만 읽음 ----
  const sum = a => a.reduce((x, y) => x + y, 0), VSUM = sum(REGIONS.map(r => r.voters)), XIDS = ['E', 'H', 'I', 'J', 'K', 'L', 'N', 'Q', 'V']; // XIDS: 분당 신당 id

  // ---- 지역·정당: 변환 중엔 칸 이름이 게임 인스턴스와 같은 보통 객체로 다루고(Region.fresh·Party.fresh와 같은 칸 규칙의 자체 사본), 끝에서 저장 기록으로 바꿈. 게임 클래스(index.html)를 쓰지 않음 ----
  const asObject = x => x && typeof x === 'object' && !Array.isArray(x) ? x : undefined, asNumber = x => Number.isFinite(x) ? x : undefined, asString = x => typeof x === 'string' ? x : undefined;
  const CORE_IDS = ['A', 'B', 'C', 'D'];

  function regFresh(k, rec = {}) { // 지역 기록 → 변환용 지역 객체(선거구·이름 같은 고정값은 logic.js의 지역이 프로토타입)
    const r = Object.create(REGIONS.find(x => x.k === k));
    r.members = asNumber(rec.members) ?? 0; r.leanNow = asNumber(rec.lean) ?? REGIONS.find(x => x.k === k).lean; r.chapter = rec.chapter ? true : undefined;
    r.govParty = typeof rec.govParty === 'string' ? rec.govParty : undefined; r.chief = asNumber(rec.chief); r.ops = rec.ops === null ? null : asNumber(rec.ops);
    r.gact = asObject(rec.gact); r.auto = rec.auto ? true : undefined; r.seen = asNumber(rec.seen);
    r.alert = rec.alert === 0 || rec.alert === 1 ? rec.alert : undefined; r.fac = Array.isArray(rec.fac) ? rec.fac.filter(x => typeof x === 'string') : undefined;
    return r;
  }

  function regRecord(r) { // 변환용 지역 객체 → 저장 기록(값이 없는 칸은 뺌)
    const x = { members: r.members, chapter: r.chapter ? true : undefined, lean: r.leanNow, govParty: r.govParty, chief: r.chief, ops: r.ops, gact: r.gact, auto: r.auto, seen: r.seen, alert: r.alert, fac: r.fac };
    for (const f in x) if (x[f] === undefined) delete x[f];
    return x;
  }

  function partyFresh(id, record = {}) { // 정당 기록 → 변환용 정당 객체. 칸이 없으면 기본 정의·빈 값
    const party = { id }, definition = PARTY_DEF[id] ?? {};
    const pickByRegion = (m, ok) => { m = asObject(m); return m && Object.fromEntries(REGIONS.filter(r => ok(m[r.k])).map(r => [r.k, m[r.k]])); }; // 지역 키 맵: 지역 순서로, 모양이 맞는 칸만
    party.name = asString(record.name) ?? definition.name ?? id; party.ideo = asNumber(record.ideo) ?? definition.ideo ?? 0;
    party.color = /^#[0-9a-fA-F]{6}$/.test(record.color) ? record.color : definition.color ?? PCOLORS[0][1];
    if (id === 'P') { party.slogan = asString(record.slogan); party.home = asString(record.home); party.img = asString(record.img); party.fameRaw = asNumber(record.fame) ?? 0; }
    else { party.base = asNumber(record.base) ?? definition.base ?? 0; party.vol = asNumber(record.vol) ?? definition.vol; party.refFame = asNumber(record.refFame) ?? definition.fame; party.from = asString(record.from); party.rel = asNumber(record.rel); party.rx = asObject(record.rx); party.fame = asNumber(record.fame) ?? party.refFame; }
    const seatRecord = asObject(record.seats); party.seatRec = seatRecord && { d: Object.fromEntries(Object.entries(asObject(seatRecord.d) ?? {}).filter(([, n]) => Number.isFinite(n))), pr: asNumber(seatRecord.pr) ?? 0 };
    party.lastVote = asNumber(record.lastVote); party.sup = pickByRegion(record.sup, Number.isFinite) ?? {};
    party.regTrust = id === 'O' ? undefined : pickByRegion(record.trust, Number.isFinite) ?? Object.fromEntries(REGIONS.map(r => [r.k, 50]));
    party.tier = id === 'O' ? undefined : pickByRegion(record.tier, t => Array.isArray(t) && t.length === 5 && t.every(Number.isFinite));
    if (id !== 'P' && id !== 'O') { const pair = x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite), pl = asObject(record.plan); party.amem = pair(record.amem) ? [...record.amem] : undefined; party.plan = pl && typeof pl.k === 'string' && Number.isFinite(pl.d) ? { k: pl.k, d: pl.d } : undefined; } // 다른 당의 공세 성적·이번 주 방침(게임 쪽 Party와 같은 칸. 검증은 게임 쪽 Party.fresh가 함)
    return party;
  }

  const partyRecord = p => { // 변환용 정당 객체 → 저장 기록(키 순서는 항상 같고 값이 없는 칸은 뺌). 당직(rx.posts·rx.lead)은 이 단계에선 번호 그대로
    const r = { name: p.name, color: p.color, ideo: p.ideo, slogan: p.slogan, home: p.home, img: p.img, base: p.base, vol: p.vol, refFame: p.refFame, from: p.from,
      fame: p.id === 'P' ? p.fameRaw : p.fame, seats: p.seatRec, rel: p.rel, lastVote: p.lastVote, trust: p.regTrust, sup: p.sup, tier: p.tier, unity: p.unity, splitT: p.splitT, rx: p.rx, amem: p.amem, plan: p.plan }; // unity·splitT(결속·분당 타이머)를 빼면 옛 저장의 결속이 변환 중 사라져 70으로 돌아감
    for (const k in r) if (r[k] === undefined) delete r[k];
    return r;
  };

  const regsBuild = rec => Object.fromEntries(REGIONS.map(r => [r.k, regFresh(r.k, asObject(rec?.[r.k]) ?? {})]));
  const partiesBuild = rec => Object.fromEntries([...['P', ...CORE_IDS, 'O'], ...Object.keys(rec || {}).filter(id => XIDS.includes(id))].map(id => [id, partyFresh(id, asObject(rec?.[id]) ?? {})]));
  const dumpAll = (m, f) => Object.fromEntries(Object.keys(m).map(k => [k, f(m[k])]));
  const trIds = o => ['A', 'B', 'C', 'D', ...Object.keys(o.parties || {}).filter(id => XIDS.includes(id))], rwIds = o => [...trIds(o), 'O'], qIds = o => ['P', ...rwIds(o), 'U']; // 다른 당 | 지지율 조사 대상 | 여론조사 선택지
  const okImg = u => u == null || /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u); // 사진은 업로드로 만든 data URL만
  const talked = m => !!(m && (m.met || m.talk?.length)), outK = m => OUT_KIND[m?.kind] || {};
  const negParty = (o, k) => trIds(o).includes(/^neg:(\w+)$/.exec(k)?.[1]); // 정당 교섭 알림 키(neg:당 id)
  const tplRx = (t, k) => new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{n\\}', REGIONS.find(r => r.k === k)?.n ?? '').replace('\\{d\\}', '.+') + '$');

  const genRec = (integ, noBan) => { // 전과: 청렴이 낮을수록 생기기 쉬움
    const pool = noBan ? RECORDS.filter(r => !r.ban) : RECORDS, rec = [];
    if (integ < 45 && random() < 0.6) rec.push(pick(pool));
    if (integ < 25 && random() < 0.5) rec.push(pick(pool));
    return { rec: rec.map(r => r.t), ban: rec.some(r => r.ban) };
  };

  function facInit(p) { // 계파·충성도(처음 볼 때 정함)
    if (p.fac != null) return;
    const mov = p.mov || /^전 .*당 의원$/.test(p.job);
    p.fac = p.leader ? 0 : mov ? 2 : p.age < 40 && random() < 0.7 ? 1 : random() < 0.55 ? 0 : 2;
    p.loy = Math.round(clamp(gauss() * 8 + (p.leader ? 90 : mov ? 35 : 50), 5, 100));
  }

  // 우리 인재 출신 지역: 인구 비율 × 노선 궁합. 지역 성향은 변환 중인 저장의 값(o.regions[k].leanNow)
  const homePick = (o, ideo) => { const ws = REGIONS.map(r => r.voters * ideoFit(ideo, o.regions[r.k]?.leanNow ?? r.lean)); let x = random() * sum(ws); return (REGIONS.find((r, i) => (x -= ws[i]) < 0) || REGIONS[0]).k; };

  // 선거구 배율에 따른 우리 당 선거구 순서(선거구 객체): 배율이 높은 선거구부터. 옛 공천 기록의 자리 순서를 풀 때 씀
  const distOrder = (o, k) => {
    const r = o.regions[k], P = o.parties.P.ideo, f = r.districts.map(d => ideoFit(P, clamp((r.leanNow ?? r.lean) + d.lean, -1, 1))), a = sum(f.map((x, j) => x * r.districts[j].weight)) / sum(r.districts.map(d => d.weight)), fac = f.map(x => x / a);
    return [...r.districts].sort((x, y) => fac[y.i] - fac[x.i]);
  };

  // 지역 진짜 지지율·신뢰 → 지역 배율(regFacs의 gov=false 판)·전국 지지율·행정 지지도 기준값
  const regPoll = (o, k) => { const p = o.parties.P.sup[k], U = clamp(24 - p * 0.3, 8, 30), rest = Math.max(0, 100 - p - U), ids = rwIds(o), ws = sum(ids.map(id => o.parties[id].sup[k])); return { P: p, U, ...Object.fromEntries(ids.map(id => [id, rest * o.parties[id].sup[k] / ws])) }; };
  const vAvg = f => sum(REGIONS.map(r => f(r.k) * r.voters)) / VSUM;
  const natSup = (o, id) => { const qs = Object.fromEntries(REGIONS.map(r => [r.k, regPoll(o, r.k)])); return vAvg(k => qs[k][id]); };

  function regFacs(o, id) {
    const tm = o.parties[id].regTrust, ta = 0.25 + 0.75 * (sum(REGIONS.map(r => tm[r.k])) / REGIONS.length) / 100, reg = o.regions;
    const f0 = Object.fromEntries(REGIONS.map(r => {
      let f = ideoFit(o.parties[id].ideo, reg[r.k].leanNow ?? r.lean);
      if (id === 'P') { f += Math.min(0.5, (reg[r.k].members || 0) / (r.voters * 1e6) * 250); if (reg[r.k].chapter) f += 0.05; }
      return [r.k, f * (0.25 + 0.75 * tm[r.k] / 100) / ta];
    }));
    const a = sum(REGIONS.map(r => f0[r.k] * r.voters)) / VSUM; for (const k in f0) f0[k] /= a;
    return f0;
  }

  const opsBase = (o, id, k) => id === 'O' ? 50 : clamp(natSup(o, id) * regFacs(o, id)[k], 5, 95);

  const seedTier = o => { // 지지층 계층 첫 분포(지역별)
    const seed = (t, d) => { for (let i = 0; i < 4; i++) t = Logic.tierShift(t, d); return t; };
    const T0 = { P: [0.01, 0.06, 0.78, 0.1, 0.05], A: [0.15, 0.2, 0.3, 0.15, 0.2], B: [0.15, 0.2, 0.3, 0.15, 0.2], C: [0.04, 0.12, 0.6, 0.16, 0.08], D: [0.05, 0.12, 0.55, 0.16, 0.12] };
    return Object.fromEntries(Object.keys(T0).map(id => { const ideo = o.parties[id].ideo;
      return [id, Object.fromEntries(REGIONS.map(r => [r.k, o.tier?.[id] ? o.tier[id].slice() : seed(T0[id], (o.regions?.[r.k]?.leanNow ?? r.lean) * ideo * 30)]))]; }));
  };

  function seedReg(o) { // 지역 진짜 지지율이 없으면 전국 값(support·rw)을 지역 배율대로 나눠 만듦
    for (const id of rwIds(o)) { const F = id === 'O' ? null : regFacs(o, id); o.parties[id].sup = Object.fromEntries(REGIONS.map(r => [r.k, (o.rw?.[id] ?? o.parties[id].base) * (F ? F[r.k] : 1)])); }
    const FP = regFacs(o, 'P'), P = o.parties.P; for (const r of REGIONS) P.sup[r.k] ??= (o.support ?? 0.3) * FP[r.k];
    delete o.rsr;
  }

  // 발표 여론조사(지지율·지지층): 지역 표본 2,500명. 난수 쓰는 순서는 게임이 쓰던 때 그대로
  const POLL_N = 2500, POLL_POOL = 4;

  function pollTier(o) {
    const ids = ['P', ...trIds(o)], frac = c => { const n = sum(c); return c.map(x => x / n); };
    const draw = t => { let x = random(); const i = t.findIndex(p => (x -= p) < 0); return i < 0 ? 4 : i; };
    const wk = Object.fromEntries(REGIONS.map(r => { const n = Math.max(1, Math.round(POLL_N * r.voters / VSUM));
      return [r.k, Object.fromEntries(ids.map(id => { const c = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) c[draw(o.parties[id].tier[r.k])]++; return [id, c]; }))]; }));
    o.tpubs = [...(o.tpubs || []), wk].slice(-POLL_POOL);
    o.pub.tier = {
      nat: Object.fromEntries(ids.map(id => [id, Logic.TIERS.map((_, i) => vAvg(k => frac(wk[k][id])[i]))])),
      reg: Object.fromEntries(REGIONS.map(r => [r.k, Object.fromEntries(ids.map(id => [id, frac(Logic.TIERS.map((_, i) => sum(o.tpubs.map(w => w[r.k][id][i]))))]))])),
    };
  }

  function pollTake(save) {
    const pollPartyIds = qIds(save), weekCounts = Object.fromEntries(REGIONS.map(r => {
      const q = regPoll(save, r.k), c = Object.fromEntries(pollPartyIds.map(id => [id, 0]));
      for (let i = Math.max(1, Math.round(POLL_N * r.voters / VSUM)); i > 0; i--) { let x = random() * 100; c[pollPartyIds.find(id => (x -= q[id]) < 0) ?? 'U']++; }
      return [r.k, c];
    }));

    save.pubs = [...(save.pubs || []), weekCounts].slice(-POLL_POOL);
    const percentages = c => { const n = sum(pollPartyIds.map(id => c[id])); return Object.fromEntries([...pollPartyIds.map(id => [id, c[id] / n * 100]), ['n', n]]); };
    const currentShare = Object.fromEntries(REGIONS.map(r => [r.k, percentages(weekCounts[r.k])]));
    save.pub = { d: save.day, ...Object.fromEntries(pollPartyIds.map(id => [id, vAvg(k => currentShare[k][id])])),
      reg: Object.fromEntries(REGIONS.map(r => [r.k, percentages(Object.fromEntries(pollPartyIds.map(id => [id, sum(save.pubs.map(w => w[r.k][id]))])))])) };
    pollTier(save);
  }

  // 선거 일정: 실제 일정(tempoFrom 전) + 이미 치렀거나 공천 중인 선거 + 기준 선거 o.schedBase 뒤로 이어지는 순환. 배열을 돌려줌(게임 전역 SCHED는 건드리지 않음)
  const SCHED_NAME = { nat: n => `제${n}대 국회의원선거`, pres: n => `제${n}대 대통령선거`, gov: n => `제${n}회 전국동시지방선거` }, SCHED_N0 = { nat: 23, pres: 23, gov: 9 };
  const schedKeys = o => [...new Set([...Object.keys(o.done || {}), ...Object.keys(o.camps || {})])].flatMap(k => { const m = /^(nat|gov|pres)(\d+)$/.exec(k); return m ? [{ type: m[1], day: +m[2] }] : []; });

  function buildSched(save) {
    const BASE = Logic.schedule(40), fromDay = save.tempoFrom ?? 0, past = BASE.filter(e => e.day < fromDay), have = new Set(past.map(e => e.key)), early = new Set(save.presEarly || []), events = [...past];
    const addEvent = (type, day) => { const key = type + day; if (day >= fromDay && !have.has(key)) { have.add(key); events.push({ type, day, key }); } };
    schedKeys(save).forEach(e => addEvent(e.type, e.day));
    early.forEach(d => addEvent('pres', d));
    Logic.cadence(save.schedBase.day, save.schedBase.type, 24, save.rot).forEach(e => addEvent(e.type, e.day));
    const kept = events.filter(e => !(e.type === 'pres' && !early.has(e.day) && !save.done?.[e.key] && [...early].some(d => e.day > d && e.day < d + 365)));
    kept.sort((x, y) => x.day - y.day);
    const counts = Object.fromEntries(Logic.ROT.map(t => [t, SCHED_N0[t] + past.filter(e => e.type === t).length]));
    for (const e of kept) if (!e.name) e.name = SCHED_NAME[e.type](counts[e.type]++) + (e.type === 'pres' && early.has(e.day) ? ' (궐위)' : '');
    return kept;
  }

  function schedBaseFor(o) { // 옛 일정(총선·지선 2년, 대선 3년) 저장을 세 선거 순환으로
    const a = o.tempoFrom ?? 0, kept = schedKeys(o).filter(e => e.day >= a).sort((x, y) => x.day - y.day);
    if (!kept.length) return { type: 'pres', day: (o.natDay ?? a + 365) - Math.round(Logic.CYCLE / 3) };
    const rot = o.rot ?? Logic.ROT, last = kept.at(-1), i0 = rot.indexOf(last.type);
    let j = 1; while (Logic.cadence(last.day, last.type, j, rot).at(-1).day < o.day + Logic.LAW.nomDays) j++;
    return j === 1 ? { type: last.type, day: last.day } : { type: rot[(i0 + j - 1) % 3], day: last.day + Math.round((j - 1) * Logic.CYCLE / 3) };
  }

  function rvPr(o, c) { // 옛 저장: 비례 명부(rvp)가 없던 공천
    if (c.type !== 'nat' || c.rvp || !c.rv) return;
    const end = c.day - Logic.LAW.regDeadline.nat;
    c.rvp = {};
    for (const id of trIds(o)) if (Object.values(c.rv).some(s => s[id])) c.rvp[id] = Array.from({ length: Math.round(id < 'C' ? randomBetween(16, 24) : randomBetween(6, 10)) }, () => ({ at: Math.round(randomBetween(o.day, end)) }));
  }

  // 다른 당 단체장 명부 맞춤(게임의 rgovSync 판): 당이 바뀐 곳은 인물·행정 지지도를 비우고, 지지도가 없으면 50. 인물 번호는 명부·교섭 명단 밖·원외·다른 당 인재풀의 번호와 맞춰 봄
  function rgovSync(save) {
    const known = new Map(); for (const [k, rows] of [['figs', save.figs], ['gone', save.gone], ['outs', save.outs], ...Object.values(save.fpool || {}).map(rows => ['fpool', rows])]) for (const p of rows || []) if (p.id != null) known.set(p.id, [k, p]);
    const regionStates = Object.values(save.regions || {});
    for (const r of regionStates) if (typeof r.chief === 'number' && !known.has(r.chief)) r.chief = undefined; // 명부 상자에 없는 번호는 비움
    const president = save.president && typeof save.president === 'object' && save.president; // 다른 당 내각 rcab·xpm도 명부 상자에 있는 번호만
    if (president) { for (const k in president.rcab || {}) if (!known.has(president.rcab[k])) delete president.rcab[k]; if (president.xpm == null || !known.has(president.xpm)) delete president.xpm; }

    for (const r of regionStates) {
      if (!r.govParty || r.govParty === 'P') continue;
      if (typeof r.chief === 'number') { const [box, p] = known.get(r.chief); if (!(box === 'figs' && p.party === r.govParty)) { r.chief = undefined; r.ops = undefined; } }
      r.ops ??= 50;
    }
  }

  // 저장 파일 호환: 나중에 추가된 필드 채우기
  // 50에서 시작해 매달 45 쪽으로 5%씩만 다가간 값 = 사건·사업으로 한 번도 움직이지 않은 지지도
  const untouched = v => { for (let m = 0, x = 50; m < 600; m++, x += (45 - x) * 0.05) if (Math.abs(v - x) < 1e-6) return true; return false; };

  // 2026.7.1 광주·전남 통합(전남광주통합특별시): 예전 저장 파일의 광주를 전남광주(jeonnam)로 합침
  // 당원·의석은 더하고, 단체장·시·도당 등은 전남 쪽을 이어받음(광주 단체장은 물러남). 지역 이름이 '전남'→'전남광주'로 바뀌어 직책 문자열도 고침
  function mergeGJ(save) {
    if (!save.members || save.members.gwangju == null) return;
    const GWANGJU = 'gwangju', JEONNAM = 'jeonnam', mergeSum = x => { if (x && GWANGJU in x) { x[JEONNAM] = (x[JEONNAM] || 0) + x[GWANGJU]; delete x[GWANGJU]; } }, keep = x => { if (x && GWANGJU in x) { if (!(JEONNAM in x)) x[JEONNAM] = x[GWANGJU]; delete x[GWANGJU]; } };

    mergeSum(save.members); for (const id in save.seats) mergeSum(save.seats[id].d);
    keep(save.chapters); keep(save.rseen);
    for (const x of [save.gov, save.rgov, save.ops, save.pgov]) if (x) delete x[GWANGJU];
    for (const c of Object.values(save.camps || {})) { if (c.draft?.reg) delete c.draft.reg[GWANGJU]; if (c.reg?.dist) delete c.reg.dist[GWANGJU]; if (c.reg?.gov) delete c.reg.gov[GWANGJU]; }
    for (const k in save.cd || {}) if (k.includes(':' + GWANGJU)) delete save.cd[k];

    const fixKey = x => { if (x && x.k === GWANGJU) x.k = JEONNAM; };
    for (const a of [save.mps, save.outs, save.rnews, save.rcur, save.rdes, save.queue]) a?.forEach(fixKey);
    save.later?.forEach(x => fixKey(x.q));
    if (save.party?.home === GWANGJU) save.party.home = JEONNAM;

    const RENAMES = { '국회의원(광주)': '국회의원(전남광주)', '국회의원(전남)': '국회의원(전남광주)', '광주 시·도지사': '', '전남 시·도지사': '전남광주 시·도지사' };
    save.pool?.forEach(p => { if (p.role in RENAMES) p.role = RENAMES[p.role]; });
    save.log?.push({ d: save.day, t: '광주광역시와 전라남도가 전남광주통합특별시로 통합되었습니다(2026.7.1 출범). 두 지역의 당원·의석을 합쳤고, 단체장·시·도당은 전남 쪽을 이어받았습니다.', c: '' });
  }

  // 옛 저장(직책을 글자 role로 저장) → party/pos/k. 원외 인사는 role → kind·title. 한 번만(o.posv). 광주·전남 통합 이름 바꿈(mergeGJ) 뒤에 부름
  function posMigrate(save) {
    if (save.posv) return;
    const regionKeyByName = n => REGIONS.find(r => r.n === n)?.k, kindByTitle = Object.fromEntries(Object.entries(OUT_KIND).filter(([, v]) => v.title).map(([k, v]) => [v.title, k]));

    for (const p of new Set([...(save.pool || []), ...(save.tal?.cands || [])])) {
      const r = p.role || '', m1 = /^국회의원\((.+)\)$/.exec(r), m2 = /^(.+) 시·도지사$/.exec(r); delete p.role;
      p.party = 'P'; delete p.k;
      if (r === '') p.pos = 'pool';
      else if (r === '대통령') { p.pos = 'pres'; p.wasPres = 1; }
      else if (r === '전직 대통령') { p.pos = 'expres'; p.wasPres = 1; }
      else if (/비례/.test(r)) p.pos = 'pr';
      else if (m1 && regionKeyByName(m1[1])) { p.pos = 'd'; p.k = regionKeyByName(m1[1]); }
      else if (m2 && regionKeyByName(m2[1])) { p.pos = 'gov'; p.k = regionKeyByName(m2[1]); }
      else { p.pos = 'pool'; console.warn('알 수 없는 직책', r); }
    }

    for (const m of save.outs || []) { const r = m.role || ''; delete m.role; m.pos = 'out'; m.title = r; m.kind = kindByTitle[r] || (/^전 .+ 인사$/.test(r) ? 'exOurs' : 'civil'); }
    save.posv = 1;
  }

  function migrate(save) {
    unpackPeople(save);
    if (save.rosterv) delete save.mps;
    if (save.eParty) { (save.xp ??= {}).E ??= { ...save.eParty, from: 'P' }; delete save.eParty; } // 옛 저장(분당 당 하나)
    for (const k in save.members) save.members[k] = Math.round(save.members[k]); // 옛 저장 파일의 소수점 당원 수 정리
    if ('autoGov' in save) { if (save.autoGov) save.autoK = Object.fromEntries(Object.keys(save.ops || {}).map(k => [k, 1])); delete save.autoGov; } // 옛 저장: 전체 자동화 → 지사별
    mergeGJ(save); inflateRegions(save); const hadTier = !!save.rtier, noSup = !save.rwr; inflateParties(save); // 지역 상태(당원·성향·단체장·행정 지지도 …)는 여기서 지역 인스턴스 o.regions로 묶음. 이 아래부터는 게임 함수가 지역을 읽을 수 있음
    if (!Logic.DIFF[save.diff]) save.diff = save.diff === 'easy' ? 'veteran' : 'shadow'; // 옛 저장: 쉬움은 노련한 인사, 보통·어려움·난이도 없음은 배후 세력
    delete save.fame0; // 옛 저장의 우리 당 인지도 창구 값(게임 쪽 창구가 대신함)
    save.diag ??= { hist: [], ev: {} }; // 지지율 원인 분석 기록(diagMonth)
    if (!hadTier) for (const [id, t] of Object.entries(seedTier(save))) save.parties[id].tier = t; // 지지층 계층 첫 분포(지역별). 옛 저장(전국 계층 하나)은 모든 지역에 그대로 나눠 줌
    if (noSup) seedReg(save); // 지역 진짜 지지율이 없으면(옛 저장) 전국 값(support·rw)을 지역 배율대로 나눠 만듦
    delete save.rw; delete save.support; // 전국 값 창구는 게임이 다시 만듦(저장 안 함)
    if (!save.pub) pollTake(save);
    if (!save.pub.tier) pollTier(save); // 옛 저장: 지지층 조사가 없던 발표

    // 옛 저장 파일: 예전 등록 마감(대선·총선 23일, 지선 19일 전)으로 이미 정산한 공천은 다시 정산하지 않음
    for (const c of Object.values(save.camps || {})) c.settled ??= c.day - save.day < { pres: 23, nat: 23, gov: 19 }[c.type] - 1;
    save.ap ??= START_ACTION_POINTS; save.news ??= []; save.cases ??= []; save.bills ??= [];
    up(save, { partyId: n => Object.keys(save.parties).find(id => save.parties[id].name === n) || 'P' }); // 옛 저장(형식 1): 국회 기록을 o.assembly로, 선거 결과에 번호
    save.later ??= []; save.seen ??= {}; save.seq ??= 0;
    save.presEarly ??= []; save.relLog ??= []; save.pacts ??= {}; save.fx ??= []; save.rdone = (save.rdone || []).map(x => typeof x === 'string' ? { t: x, d: 0 } : x) /* 옛 저장: 통과 날짜 모름 → 게임 시작일로 */; save.polUsed ??= []; posMigrate(save); rgovSync(save); save.briefs ??= []; save.wire ??= []; save.stand ??= [];
    save.polOff ??= []; save.billOff ??= []; save.unity ??= 70; save.posts ??= {}; save.pool.forEach(facInit); save.president.appr ??= 50; save.president.a0 ??= 58;

    // 옛 세이브: 대통령 성별·능력치가 없던 때 → 채우고 입장 대기 중 정책 발표에도 반영(권한대행의 null은 의도라 그대로)
    if (!('skill' in save.president)) { const P = save.president; P.gender ??= FEMALE_NAMES.includes(P.name.slice(1)) ? 'F' : 'M'; P.fame = Math.round(randomBetween(40, 70)); P.skill = Math.round(randomBetween(50, 85)); P.integ = Math.round(randomBetween(40, 85)); (save.stand || []).forEach(x => { if (x.kind === 'pol' && x.nm === P.name && !x.pst?.gender) x.pst = { gender: P.gender, fame: P.fame, skill: P.skill, integ: P.integ }; }); } save.aap ??= 0; delete save.agenda; delete save.agUsed; save.rnews ??= []; save.watch ??= {}; save.rcur ??= []; save.rdes ??= []; save.blun ??= []; save.alerts ??= { act: [], neg: [] }; save.alerts.people ??= []; save.alerts.office ??= []; save.alerts.party ??= save.alerts.neg.filter(k => negParty(save, k)); save.alerts.neg = save.alerts.neg.filter(k => !negParty(save, k)); /* 정당 교섭 알림은 정당 탭으로 */ save.alerts.act = save.alerts.act.filter(k => k !== 'talent'); save.outs ??= genOuts(save); if (!save.outNeg) { save.outs.forEach(m => m.neg = 1); save.outNeg = 1; outFill(save); } /* 원래 원외 인사는 교섭 명단에 */
    for (const m of [...save.mps || [], ...save.outs]) { m.fame ??= Math.round(randomBetween(20, 45)); m.integ ??= Math.round(randomBetween(40, 80)); if (!m.rec) Object.assign(m, genRec(m.integ, !m.kind || !m.title || !!outK(m).pub)); } // 옛 저장: 인지도·청렴·전과가 없던 인물
    save.figs ??= []; save.inc ??= []; save.byes ??= []; save.vacant ??= []; save.prList ??= []; save.byes.forEach(b => b.kind ??= 'mp'); save.vacant.forEach(v => v.kind ??= 'mp');
    for (const m of save.outs) if (outK(m).pol) m.job ??= pick(FIG_JOBS);
    const oldRoster = !save.rosterv, hadMps = !!save.mps, shortMps = hadMps && !save.mpv; // 옛 저장: 교섭 명단이 없거나 주요 의원 8명뿐
    if (oldRoster) foldRoster(save);

    if (save.parties.A.seatRec) { // 다른 당 지사 중 명부 인물이 없는 곳은 옛 기록의 이름으로 인물을 만들고 나서 명부를 맞춤
      for (const r of Object.values(save.regions)) if (r.lgName != null && r.govParty && r.govParty !== 'P' && !r.chief) r.chief = genFig(save, r.govParty, r.k, 'gov', { name: r.lgName }).id;
      figSync(save);
    }

    if (oldRoster && save.parties.A.seatRec && (!hadMps || shortMps)) setRoster(save, genMPs(save, hadMps ? mpList(save) : []));
    save.rosterv = 1; delete save.mpv;
    if (!save.opsv && save.parties.A.seatRec) {
      for (const r of Object.values(save.regions)) if (r.ops !== undefined && untouched(r.ops)) r.ops = opsBase(save, 'P', r.k);
    }
    save.opsv = 1;

    // 진행 중이던 옛 저장 파일만: 다음 국회의원선거를 불러온 날부터 140일 뒤로(한 번만). 새 게임은 natv가 이미 있어 정기 일정 그대로
    if (!save.natv) { save.natFrom = save.day; save.natDay = save.day + 140; save.natv = 1; }
    if (!save.tempov) { save.tempoFrom = save.day; save.tempov = 1; } // 옛 저장 파일: 불러온 날부터 빠른 선거 일정

    // 2년 순환(8개월 간격). schedv 2 저장은 총선 → 대선 → 지선 순서로 기준(schedBase)을 잡았으니 그 순서(o.rot)를 그대로 이어 감(같은 날 두 선거·짧아진 대선 임기 방지)
    if (!save.schedv) { save.schedBase = schedBaseFor(save); save.schedv = 3; } else if (save.schedv === 2) { save.rot = ['nat', 'pres', 'gov']; save.schedv = 3; }
    for (const p of save.pool) p.home ??= p.leader ? save.parties.P.home : homePick(save, save.parties.P.ideo); // 옛 저장: 출신 지역
    const sched = buildSched(save);
    for (const k in save.camps || {}) if (!sched.some(e => e.key === k)) delete save.camps[k]; // 옛 날짜로 열린 공천은 취소
    for (const q of Array.isArray(save.queue) ? save.queue : []) if (q?.risk && !q.ev) q.ev = 'risk'; // 옛 저장: 폭로 예약
    for (const r of save.risks || []) if (r.born == null) { r.born = save.day; r.p /= 5; }

    // 옛 저장 파일(한 번만): 국회·정부 소식을 국회·청와대·지방 정부로 나누고, 지역 소식에 섞여 있던 행정 소식은 지방 정부 소식으로 옮김
    if (!save.wirev) {
      const gt = new RegExp(`^(${REGIONS.map(r => r.title).join('|')}) |지사|화제…|' (첫 성과|좌초 위기)$`);
      for (const x of save.wire) x.c ??= gt.test(x.t) ? 'gov' : /대통령( 권한대행)?, '|^여론조사: '.+' 찬성/.test(x.t) ? 'pres' : 'hall';
      const gov = save.rnews.filter(isGovNews);
      save.rnews = save.rnews.filter(x => !gov.includes(x));
      save.wire = [...save.wire, ...gov.map(x => ({ d: x.d, t: x.t, c: 'gov' }))].sort((a, b) => a.d - b.d).slice(-800);
      save.wirev = 1;
    }

    // 저장 파일은 남이 만든 것일 수 있음: HTML 속성에 그대로 들어가는 사진·색은 형식만 허용
    if (!okImg(save.parties.P.img)) save.parties.P.img = undefined; // 색 형식은 Party.fresh가 이미 막음
    for (const p of save.pool) if (!okImg(p.img)) delete p.img;
    for (const m of [...save.outs || [], ...save.pool, ...save.figs || [], ...save.gone || []]) if (Number.isNaN(m.rel)) m.rel = 0; // 친분 NaN 오염 복구
    uidMigrate(save); refsToPool(save);
    inflateGov(save);
    packPeople(save);
    inflateCases(save); inflateBills(save); inflateCamps(save); inflateRefs(save);
    save.parties = dumpAll(save.parties, partyRecord);
    save.regions = dumpAll(save.regions, regRecord); // 지역 인스턴스 → 저장 기록(hydrate가 다시 인스턴스로)
    foldPowers(save);
    return save;
  }

  // 옛 저장은 지역 값이 {지역 키: 값} 맵 열두 개(members·chapters·lean·gov·ops·rgov·pgov·gact·autoK·rseen·ralert·fac)로 흩어져 있었음 → v3의 지역 기록 o.regions[k](doc/save-v3.md).
  // 광주·전남 통합(mergeGJ)이 끝난 뒤(R에 없는 지역 키는 버려짐)에 부름. 지역 객체 만들기(regsBuild)가 칸 모양을 바로잡음
  // 단체장: 옛 다른 당 지사 기록 rgov { p, n, fid, o }는 단체장 당과 같을 때만 → chief(명부 번호 fid)·ops(o). 이름 n은 명부에 인물이 없을 때 만들 인물의 이름으로 lgName에 잠시 둠.
  // 옛 우리 당 지사 중 인재풀 밖 지사 pgov { n, g, a, s }는 lgPgov에 잠시 둠(inflateGov가 인물로). 둘 다 변환이 끝나면 지워짐
  function inflateRegions(o) {
    const M = ['members', 'chapters', 'lean', 'gov', 'ops', 'rgov', 'pgov', 'gact', 'autoK', 'rseen', 'ralert', 'fac'], at = (n, k) => o[n]?.[k], rgov = k => { const x = at('rgov', k); return x && typeof x === 'object' && x.p === at('gov', k) && at('gov', k) !== 'P' ? x : undefined; };
    o.regions = regsBuild(Object.fromEntries(REGIONS.map(r => [r.k, { members: at('members', r.k), chapter: at('chapters', r.k), lean: at('lean', r.k), govParty: at('gov', r.k), chief: rgov(r.k)?.fid ?? rgov(r.k)?.person, ops: rgov(r.k) ? rgov(r.k).o : at('ops', r.k),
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
  // 정당 인스턴스 o.parties[id]로 묶고 옛 맵은 지움. 분당 신당(옛 xp)의 정의도 여기서 합침.
  function inflateParties(save) {
    if (save.eParty) { (save.xp ??= {}).E ??= { ...save.eParty, from: 'P' }; delete save.eParty; } // 옛 저장(분당 당 하나)
    if (save.seats?.A) save.seats.D ??= { d: {}, pr: 0 }; if (save.lastVotes) save.lastVotes.D ??= 0; if (save.rw) save.rw.D ??= PARTY_DEF.D.base; // 옛 저장: 반석당은 원외로 시작
    const baseTrust = save.trust ?? 50, MOVED_KEYS = ['party', 'fame', 'seats', 'rel', 'lastVotes', 'rfame', 'rtr', 'rwr', 'rtier', 'rx', 'xp', 'rtrust', 'rsup', 'trust'], valueAt = (n, id) => save[n]?.[id];
    const record = { P: { ...save.party, fame: save.fame, seats: valueAt('seats', 'P'), lastVote: valueAt('lastVotes', 'P'), trust: save.rtrust ?? Object.fromEntries(REGIONS.map(r => [r.k, baseTrust])), sup: save.rsup, tier: valueAt('rtier', 'P') } };

    for (const id of ['A', 'B', 'C', 'D', ...Object.keys(save.xp || {}), 'O']) {
      const x = save.xp?.[id];
      record[id] = { ...(x && { name: x.name, color: x.color, ideo: x.ideo, base: x.base, refFame: x.fame, from: x.from }), seats: valueAt('seats', id), lastVote: valueAt('lastVotes', id), sup: valueAt('rwr', id), ...(id !== 'O' && { rel: valueAt('rel', id) ?? 0, fame: valueAt('rfame', id), trust: valueAt('rtr', id), tier: valueAt('rtier', id), rx: valueAt('rx', id) }) };
    }

    save.parties = partiesBuild(record);
    for (const n of MOVED_KEYS) delete save[n];
  }

  // 인물 번호(uid) 통일: 예전엔 우리 인재가 S.nid, 명부·교섭 의원·원외 인사가 S.seq로 따로 번호를 매겨 서로 겹쳤음(대표 0번은 그대로).
  // 옛 저장은 우리 인재마다 S.seq에서 새 번호를 받고, 옛 번호를 담은 저장 필드(당직·공천·고발·이벤트·대화 출처 등)를 모두 새 번호로 바꿈
  function uidMigrate(save) {
    if (save.uidv) return;
    const poolUids = [...new Set([...save.pool, ...(save.tal?.cands || [])])], uidMap = new Map(); // 옛 번호 → 새 번호. 뽑지 않은 인재 후보(tal.cands)도 번호를 가짐
    for (const p of poolUids) if (p.id !== 0 && !uidMap.has(p.id)) uidMap.set(p.id, ++save.seq);
    const remapId = x => { if (x === '' || x == null) return x; const u = uidMap.get(+x); return u == null ? x : typeof x === 'string' ? String(u) : u; }; // 빈 슬롯('')·옛 문자열 번호도 그 모양 그대로
    const each = (xs, f) => { for (const x of xs || []) if (x) f(x); };
    for (const p of poolUids) p.id = remapId(p.id);
    for (const k in save.posts || {}) save.posts[k] = remapId(save.posts[k]); // 당직
    save.pledges = (save.pledges || []).map(remapId); save.prList = (save.prList || []).map(remapId); if (save.audQ) save.audQ = save.audQ.map(remapId);
    if (save.president) { if (save.president.pid != null) save.president.pid = remapId(save.president.pid); for (const k in save.president.cab || {}) save.president.cab[k] = remapId(save.president.cab[k]); }
    each(save.byes, b => { if (b.mine) b.mine.pid = remapId(b.mine.pid); });
    each(save.inc, x => { if (x.pid != null) x.pid = remapId(x.pid); });

    for (const c of Object.values(save.camps || {})) { // 공천: 등록한 후보와 작성 중인 초안
      const r = c.reg, d = c.draft;
      if (r) { for (const a of Object.values(r.dist || {})) each(a, x => { x.id = remapId(x.id); }); for (const x of Object.values(r.gov || {})) if (x) x.id = remapId(x.id); each(r.pr, x => { x.id = remapId(x.id); }); if (r.cand) r.cand.id = remapId(r.cand.id); }
      if (d) { for (const x of Object.values(d.reg || {})) { if (x.ids) x.ids = x.ids.map(remapId); if (x.cand != null) x.cand = remapId(x.cand); if (x.strat != null) x.strat = remapId(x.strat); if (!x.ids) x.ids = x.strat ? [+x.strat] : []; delete x.strat; /* 옛 저장: 전략공천 1명 */ } if (d.prIds) d.prIds = d.prIds.map(remapId); if (d.cand != null) d.cand = remapId(d.cand); }
    }

    each(save.cases, c => { // 고발·재판: 대상 번호와 'p<번호>' 문자열 키
      if (c.acc) { if (c.acc.pid != null) c.acc.pid = remapId(c.acc.pid); const m = /^p(\d+)$/.exec(c.acc.key || ''); if (m) c.acc.key = 'p' + remapId(+m[1]); }
      if (c.pen && c.pen.pid != null) c.pen.pid = remapId(c.pen.pid);
    });

    each([...(save.queue || []), ...(save.later || []).map(x => x.q)], q => { if (q.pid != null) q.pid = remapId(q.pid); }); // 예약·대기 이벤트
    for (const m of [...save.pool, ...(save.outs || []), ...(save.figs || []), ...(save.gone || [])]) each(m.talk, t => { if (t.ref?.pid != null) t.ref.pid = remapId(t.ref.pid); }); // 대화 내역의 '이 사건의 우리 인재' 출처
    save.uidv = 1; delete save.nid;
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
  function inflateRefs(save) {
    const boxOf = new Map((save.people || []).map(p => [p.uid, p.box])), remapField = (x, ...ks) => { if (!x || typeof x !== 'object') return; const id = ks.map(k => x[k]).find(v => v != null); for (const k of ks) delete x[k]; if (boxOf.has(id)) x.person = id; }; // 인물 기록에 없는 번호는 버림(읽을 때도 버려짐)
    remapField(save.president, 'pid');
    if (save.president?.cab) for (const k of Object.keys(save.president.cab)) if (boxOf.get(save.president.cab[k]) !== 'pool') delete save.president.cab[k]; // 내각은 우리 인재풀 사람만
    for (const c of save.cases || []) remapField(c.pen, 'pid');
    for (const q of [...(Array.isArray(save.queue) ? save.queue : []), ...(Array.isArray(save.later) ? save.later : []).map(x => x?.q)]) remapField(q, 'fid', 'pid');

    // 진행 중 사건 inc[]와 대화 내역 talk[].ref의 명부 번호 fid·우리 인재 번호 pid → person 하나(우리 당으로 옮겨 간 사건·대화는 pid가 우선: 옛 게임도 pid를 먼저 읽음). 인물 기록에 없거나 상자가 안 맞으면 칸을 버림
    const personIdOf = x => { const cur = x.person && typeof x.person === 'object' ? x.person.id : x.person, id = /^(figs|pool)$/.test(boxOf.get(cur)) ? cur : boxOf.get(x.pid) === 'pool' ? x.pid : boxOf.get(x.fid) === 'figs' ? x.fid : undefined; delete x.pid; delete x.fid; delete x.person; if (id != null) x.person = id; }; // 변환 중 게임 함수(incNew)가 이미 person(인물)으로 쓴 사건도 번호로
    for (const x of Array.isArray(save.inc) ? save.inc : []) if (x && typeof x === 'object') personIdOf(x);
    for (const r of save.people || []) if ('fid' in r) { const id = r.fid; delete r.fid; if (boxOf.has(id) && id !== r.uid) r.was = id; } // 원외 인사의 옛 명부 번호 fid → was(인물 기록에 있는 번호만. 떠난 사람이면 칸을 버림)
    for (const p of save.people || []) for (const t of Array.isArray(p.negotiation?.talk) ? p.negotiation.talk : []) if (t?.ref && typeof t.ref === 'object') personIdOf(t.ref);

    // 다른 당 공천 자리(camps의 rv·rvp·rivals, 보궐 byes[].c)의 명부 번호 fid → person(명부 인물만. 떠난 사람이면 칸을 비워 발표일이 지난 자리는 게임이 새 사람으로 채움). 대선 후보의 인재풀 번호 uid는 인물이 정해지면 필요 없어 버림
    const slot = x => { if (!x || typeof x !== 'object') return; const id = x.fid; delete x.fid; if (boxOf.get(id) === 'figs') { x.person = id; delete x.uid; } };

    for (const c of Object.values(save.camps || {})) {
      for (const sl of Object.values(c?.rv || {})) for (const x of Object.values(sl || {})) slot(x);
      for (const a of Object.values(c?.rvp || {})) if (Array.isArray(a)) a.forEach(slot);
      for (const x of Object.values(c?.rivals || {})) slot(x);
    }

    for (const x of Array.isArray(save.stand) ? save.stand : []) if (x && typeof x === 'object') { const id = x.fid; delete x.fid; if (boxOf.get(id) === 'figs') x.person = id; } // 입장 대기 지사 역점사업의 발표자 fid → person(명부 인물만)
    for (const p of save.people || []) for (const t of Array.isArray(p.negotiation?.talk) ? p.negotiation.talk : []) if (t && typeof t.ab === 'number' && !boxOf.has(t.ab)) delete t.ab; // 인물평 대상 ab(번호): 인물 기록에 없으면 버림. 대통령 직 키(문자열)는 그대로
    for (const b of Array.isArray(save.byes) ? save.byes : []) for (const x of Object.values(b?.c || {})) slot(x);
    for (const b of Array.isArray(save.byes) ? save.byes : []) if (b?.mine && typeof b.mine === 'object') { const id = b.mine.pid; delete b.mine.pid; if (boxOf.get(id) === 'pool') b.mine.person = id; } // 보궐 우리 후보 mine.pid → person(우리 인재풀 인물만, 떠났으면 이름 스냅숏만 남음)
  }

  // 옛 저장의 공천 기록은 선거구를 자리 순서로 가리켰음 → 선거구 번호(District.id, doc/save-v3.md)로:
  // rv { 지역: [의석별 슬롯] } → { 선거구 번호: 슬롯 } (지방선거는 { 지역: 슬롯 }), db { '지역:의석': … } → { 선거구 번호: … },
  // reg.dist { 지역: [후보…] } → 후보 목록 [{ district, ...후보 }] (후보 순서는 그때 우리 당 성향이 맞는 선거구부터(Region.distOrder)였으니 지금 값으로 풀어 줌). 초안 draft.reg[지역].ids도 같은 순서라 slots [{ district, id }]로.
  // 비례 명부(rvp)가 없던 공천은 여기서 채움. uidMigrate 뒤에 부름(후보 번호가 바뀐 뒤)
  function inflateCamps(save) {
    const regionKeys = REGIONS.map(r => r.k), DIST_AT = (k, i) => REGIONS.find(r => r.k === k)?.districts[i];
    const known = new Set((save.people || []).map(p => p.uid)), entry = x => { if (!x || typeof x !== 'object' || !('id' in x)) return x; const { id, ...r } = x; return known.has(+id) && id !== '' && id != null ? { person: +id, ...r } : r; };
    const pool = new Set((save.people || []).filter(p => p.box === 'pool').map(p => p.uid)), validId = id => id !== '' && id != null && pool.has(+id) ? +id : null; // 초안의 사람 칸: 우리 인재풀 번호만(없으면 null)

    {
      for (const camp of Object.values(save.camps || {})) {
        if (camp.rv && camp.type !== 'pres') camp.rv = Object.fromEntries(Object.entries(camp.rv).flatMap(([k, ss]) => !Array.isArray(ss) || !regionKeys.includes(k) ? [] : camp.type === 'gov' ? (ss[0] ? [[k, ss[0]]] : []) : ss.flatMap((s, i) => DIST_AT(k, i) ? [[DIST_AT(k, i).id, s]] : [])));
        if (camp.db) camp.db = Object.fromEntries(Object.entries(camp.db).map(([key, v]) => { const m = /^([a-z]+):(\d+)$/.exec(key); return [m && DIST_AT(m[1], +m[2]) ? DIST_AT(m[1], +m[2]).id : key, v]; }));
        if (camp.reg && camp.reg.dist && !Array.isArray(camp.reg.dist)) camp.reg.dist = regionKeys.flatMap(k => { const ord = distOrder(save, k); return (Array.isArray(camp.reg.dist[k]) ? camp.reg.dist[k] : []).flatMap((x, j) => ord[j] == null ? [] : [{ district: ord[j].id, ...x }]); });

        // 등록한 후보 기록의 번호 id → person(인물 기록에 있는 번호만, 없으면 이름·능력치 스냅숏만 남음)
        if (camp.reg && typeof camp.reg === 'object') { const r = camp.reg; if (Array.isArray(r.dist)) r.dist = r.dist.map(entry); if (r.gov && typeof r.gov === 'object') for (const k of Object.keys(r.gov)) r.gov[k] = entry(r.gov[k]); if (Array.isArray(r.pr)) r.pr = r.pr.map(entry); if (r.cand) r.cand = entry(r.cand); }

        // 작성 중인 초안 draft.reg[지역].ids(자리 순서의 후보 번호) → slots [{ district, id }]
        if (camp.type === 'nat' && camp.draft?.reg) for (const k of regionKeys) { const x = camp.draft.reg[k]; if (!x || typeof x !== 'object') continue; const ord = distOrder(save, k); x.slots = (Array.isArray(x.ids) ? x.ids : []).flatMap((id, j) => ord[j] == null ? [] : [{ district: ord[j].id, person: validId(id) }]); delete x.ids; }

        // 초안의 나머지 사람 칸도 v3 모양으로: 비례 명부 prIds → pr(번호 배열), 빈 칸 ''는 null (index.html의 draftIn이 Person으로 이음)
        const draft = camp.draft; if (draft && typeof draft === 'object') {
          if (camp.type === 'nat') { draft.pr = (Array.isArray(draft.prIds) ? draft.prIds : Array.isArray(draft.pr) ? draft.pr : []).filter(id => validId(id) != null); delete draft.prIds; }
          else if (camp.type === 'gov') for (const x of Object.values(draft.reg || {})) { if (x && typeof x === 'object') x.cand = validId(x.cand); }
          else draft.cand = validId(draft.cand);
        }

        rvPr(save, camp); // 옛 저장: 비례 명부(rvp)가 없던 공천
      }
    }
  }

  // 옛 저장의 법안 JSON(종류 필드 없음)은 v3 법안 기록으로: 종류 kind(our | rival), 다른 당 법안의 발의 의원 이름(mp) → 같은 이름·같은 당의 의원 명부 인물을 sponsor(uid)로 이음(이름 스냅숏은 그대로).
  // 거부권 대기 큐 안의 법안도 같음. 그 표결 기록(votes[].id === 법안 vid)에는 법안 번호(bill)를 이어 둠(법안이 아직 살아 있을 때만 의미)
  function inflateBills(save) {
    const bill = b => {
      if (!b || typeof b !== 'object') return b;
      const m = b.by && !b.gov && typeof b.mp === 'string' ? (save.people || []).find(p => /^(figs|gone)$/.test(p.box) && p.party === b.by && p.name === b.mp) : null;
      return { kind: b.by ? 'rival' : 'our', ...b, ...(m && { sponsor: m.uid }) };
    };

    save.bills = (Array.isArray(save.bills) ? save.bills : []).filter(b => b && typeof b === 'object').map(bill);

    for (const q of Array.isArray(save.queue) ? save.queue : []) if (q && q.ev === 'veto' && q.b) {
      q.b = bill(q.b);
      const v = q.b.vid != null && (save.assembly?.votes || []).find(v => v && v.id === q.b.vid); if (v) v.bill = q.b.id;
    }
  }

  // 옛 저장은 국회·청와대 상태가 최상위에 흩어져 있었음 → v3의 o.assembly(국회)·o.presidency(청와대):
  // bills·rdone·blun·audW·audQ·audT·billOff·billSide·voteOff·billNew는 국회 안으로, president는 이름만 presidency로, 거부권 대기(queue의 { ev:'veto', b, y })는 presidency.vetoWait로(큐엔 { ev:'veto', id }만 남음),
  // 거부권 자동 처리 vetoAuto는 presidency로, 진행 중인 탄핵 심판(later의 { ev:'court', yes })은 presidency.trial { yes, day }로. inflateBills·inflateRefs 뒤에 부름
  function foldPowers(save) {
    const oldAssembly = save.assembly && typeof save.assembly === 'object' ? save.assembly : {}, valueOf = k => save[k] !== undefined ? save[k] : oldAssembly[k]; // 칸 순서·빈 칸 채움은 게임의 Assembly.record와 같음(저장 → 불러오기 → 저장이 바이트 단위로 같게)
    save.assembly = { votes: oldAssembly.votes ?? [], passed: oldAssembly.passed ?? [], lawN: oldAssembly.lawN ?? 0, bills: valueOf('bills') ?? [], rdone: valueOf('rdone') ?? [], blun: valueOf('blun') ?? [], ...(valueOf('audW') !== undefined && { audW: valueOf('audW') }), audQ: valueOf('audQ') ?? [], audT: valueOf('audT') ?? [],
      billOff: valueOf('billOff') ?? [], billSide: valueOf('billSide') ?? [], voteOff: valueOf('voteOff') ?? [], billNew: valueOf('billNew') ? 1 : 0 };
    for (const k of ['bills', 'rdone', 'blun', 'audW', 'audQ', 'audT', 'billOff', 'billSide', 'voteOff', 'billNew']) delete save[k];
    const vetoWait = [];
    save.queue = (Array.isArray(save.queue) ? save.queue : []).map(q => { if (q?.ev !== 'veto' || !q.b || typeof q.b !== 'object') return q; vetoWait.push({ b: q.b, y: q.y }); return { ev: 'veto', id: q.b.id }; });
    const presidency = save.presidency = { vetoWait, ...(save.president && typeof save.president === 'object' ? save.president : {}) }; delete save.president;
    if (save.vetoAuto) presidency.vetoAuto = true; delete save.vetoAuto;
    const court = (Array.isArray(save.later) ? save.later : []).find(x => x?.q?.ev === 'court');
    if (court) { presidency.trial = { yes: court.q.yes, day: court.d }; delete court.q.yes; }
  }

  // 옛 저장에 모자란 인물을 채우는 규칙(명부·교섭 명단·원외·다른 당 인재풀·단체장). 변환 중 인물은 옛 상자별 배열(o.pool·o.figs·o.outs·o.gone·o.fpool·o.govs)로 다루고, 게임의 인물 저장소(S.people Map)와 게임 함수는 쓰지 않음.
  // 번호는 o.seq에서 받고, 지사(r.chief)는 명부 인물의 번호(govAnon·인재풀 지사는 변환 끝에서 번호로 바뀜). 무작위 값의 범위·순서는 게임이 이 인물들을 만들던 때 그대로(그래서 같은 난수면 같은 결과).
  const MP_N = { A: 6, B: 6, C: 3, D: 3, O: 2 }, FPOOL = 400, OUT_MAX = 24; // 교섭 명단 정당별 인원 | 다른 당 인재풀 크기 | 원외 인사 명부 한 쪽
  const random = () => Math.random(), randomBetween = (a, b) => a + random() * (b - a), pick = a => a[Math.floor(random() * a.length)], clamp = (x, a, b) => Math.max(a, Math.min(b, x)), shuffle = a => a.map(x => [random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  const gauss = () => { let u = 0, v = 0; while (!u) u = random(); while (!v) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const mpList = o => [...(o.figs || []), ...(o.gone || [])].filter(m => m.neg).sort((a, b) => a.neg - b.neg); // 교섭 명단(올린 순서)

  const genName = (o, gd, age) => { // 나이로 출생 연도를 구해 그 세대 이름을 고름. 성과 이름 첫 글자는 같지 않게
    const n = NAMES.find(x => Logic.dayToDate(o.day).getUTCFullYear() - age >= x.y), giv = pick(gd === 'F' ? n.f : n.m);
    return pick(SURNAMES.filter(c => c !== giv[0])) + giv;
  };

  const ideoFit = (i, l) => i === 0 ? 1.05 - 0.4 * Math.abs(l) : Math.max(0.3, 1 + 0.7 * i * l);
  const figHome = (o, id) => { const ws = REGIONS.map(r => r.voters * ideoFit(o.parties[id].ideo, o.regions[r.k]?.leanNow ?? r.lean)); let x = random() * ws.reduce((a, b) => a + b, 0); return (REGIONS.find((r, i) => (x -= ws[i]) < 0) || REGIONS[0]).k; }; // 인구 × 그 당 강세 지역

  const figSpec = (o, pos, x = {}) => { // 무작위 인물(명부에 넣기 전 능력치만). x에 준 값은 그대로 씀
    const gender = x.gender || (x.name ? (FEMALE_NAMES.includes(x.name.slice(1)) ? 'F' : 'M') : random() < 0.22 ? 'F' : 'M'), integ = x.integ ?? Math.round(clamp(gauss() * 15 + 60, 10, 95));
    const age = x.age || Math.round(randomBetween(40, 70)), wins = x.wins ?? (/^(d|pr|gov)$/.test(pos) ? clamp(Math.round((age - 40) / 8), 1, 4) : 0);
    return { name: x.name || genName(o, gender, age), gender, age, job: x.job || pick(FIG_JOBS), ...(wins && { wins }),
      fame: x.fame ?? Math.round(randomBetween(pos === 'cand' ? 8 : 20, pos === 'gov' ? 60 : 45)), skill: x.skill ?? Math.round(randomBetween(40, 85)), integ, ...(x.rec ? { rec: x.rec, ban: !!x.ban } : genRec(integ, true)) };
  };

  const madeRows = new WeakSet(); // 이 변환에서 새로 만든 인재풀 사람(명부로 올릴 때 새 인물을 만들지 않고 같은 객체를 옮김)

  function genFig(o, party, k, pos, x = {}) {
    const uid = x.pos === 'fpool' ? x.id : x.uid, spec = { ...figSpec(o, pos, x), ...(x.home && { home: x.home }), party, k, pos }, figs = o.figs ??= [];
    let f;
    if (madeRows.has(x) && x.pos === 'fpool') { const id = x.id; for (const key of Object.keys(x)) delete x[key]; f = Object.assign(x, { id }, spec); }
    else f = { id: uid != null && !figs.some(p => p.id === uid) ? uid : ++o.seq, ...spec };
    figs.push(f);
    if (random() < (100 - f.integ) / 100 * (pos === 'cand' ? 0.1 : 0.25)) { // 청렴이 낮을수록 언젠가 터질 일을 안고 있음
      const days = randomBetween(20, 540), t = pick(INCIDENT_KINDS); (o.inc ??= []).push({ id: ++o.seq, k: t.k, d: t.d, person: f, party: f.party, at: o.day + Math.round(days) });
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
    for (const id of trIds(o)) {
      const room = Math.max(0, FPOOL - o.figs.filter(f => f.party === id && f.pos !== 'cand').length), a = o.fpool[id] ??= [];
      while (a.length > room) a.pop();
      while (a.length < room) { const row = { ...figSpec(o, 'cand'), home: figHome(o, id) }; row.id ??= ++o.seq; row.party = id; row.pos = 'fpool'; madeRows.add(row); a.push(row); }
    }
  }

  function rcabSync(o) { // 다른 당이 집권하면 총리·장관 다섯 자리도 그 당 인재풀에서(후보 점수가 높은 사람부터)
    const pr = o.president, id = pr.party, on = id !== 'P' && !!fpoolRows(o, id), cab = on ? (pr.rcab ??= {}) : (pr.rcab = {});
    o.figs.filter(f => f.pos === 'min' && !(on && f.party === id && cab[f.cab] === f.id) && !(id === 'P' && pr.xpm === f.id)).forEach(f => figDrop(o, f));
    if (on) for (const c of CABINET_POSTS) if (!o.figs.some(f => f.id === cab[c.k])) {
      const rows = fpoolRows(o, id), b = rows.reduce((m, p) => p.ban || p.age < Logic.LAW.age.nat || (m && Logic.candScore(m) >= Logic.candScore(p)) ? m : p, null);
      if (b) { rows.splice(rows.indexOf(b), 1); const f = genFig(o, id, b.home || figHome(o, id), 'min', b); f.cab = c.k; cab[c.k] = f.id; }
    }
  }

  function figSync(save) { // 의석·지사 수에 맞춰 명부를 채우거나 줄임. 교섭 명단 의원은 끝까지 남김
    save.figs ??= []; save.inc ??= [];
    const busy = new Set(mpList(save).map(m => m.id)); // 줄일 때는 교섭 명단 의원을 맨 뒤로 미룸

    for (const id of [...trIds(save), 'O']) {
      for (const r of REGIONS) {
        const n = save.parties[id].seatRec.d[r.k] || 0, has = save.figs.filter(f => f.pos === 'd' && f.party === id && f.k === r.k).sort((a, b) => busy.has(a.id) - busy.has(b.id));
        has.slice(0, Math.max(0, has.length - n)).forEach(f => figDrop(save, f));
        for (let i = has.length; i < n; i++) genFig(save, id, r.k, 'd');
      }
      const prs = save.figs.filter(f => f.pos === 'pr' && f.party === id), n = save.parties[id].seatRec.pr || 0;
      prs.slice(n).forEach(f => figDrop(save, f));
      for (let i = prs.length; i < n; i++) genFig(save, id, figHome(save, id), 'pr');
    }

    save.figs.filter(f => f.pos === 'gov' && save.regions[f.k].chief !== f.id).forEach(f => figDrop(save, f));
    for (const r of Object.values(save.regions)) if (r.govParty && r.govParty !== 'P' && !(r.chief != null && save.figs.some(f => f.id === r.chief))) r.chief = genFig(save, r.govParty, r.k, 'gov').id;
    fpoolSync(save); rcabSync(save);
  }

  // 교섭 명단: 당별 정원까지 그 당 현직 의원 중에서 무작위로(keep은 남은 사람). 빠진 사람의 친분·대화 내역은 그 사람에게 남음
  function genMPs(save, keep = []) {
    const result = [...keep];

    for (const id of [...trIds(save), 'O']) {
      const fs = shuffle(save.figs.filter(f => f.pos === 'd' && f.party === id && !result.includes(f)));
      for (const f of fs.slice(0, Math.max(0, (MP_N[id] ?? 3) - result.filter(m => m.party === id).length))) {
        const n = ++save.seq;
        if (f.rel == null) { f.loyalty = Math.round(randomBetween(30, 90)); f.rel = save.parties?.[f.party]?.rel ?? 0; }
        f.neg = n; result.push(f);
      }
    }

    return result;
  }

  function setRoster(o, list) { for (const m of mpList(o)) if (!list.includes(m)) delete m.neg; o.gone = (o.gone ?? []).filter(m => m.neg); }

  function genOut(o) { // 원외 인사: 당적이 있으면 그 당 노선, 없으면 제각각
    const gender = random() < 0.3 ? 'F' : 'M', age = Math.round(randomBetween(40, 70)), [kind, f] = pick(OUT_ROLES), party = OUT_KIND[kind].indep ? null : pick(['A', 'A', 'B', 'B', 'C', 'D']), integ = Math.round(clamp(gauss() * 18 + 62, 10, 95));
    return { ...genRec(integ, !!OUT_KIND[kind].pub), id: ++o.seq, name: genName(o, gender, age), gender, age, pos: 'out', kind, title: OUT_KIND[kind].title, ...(OUT_KIND[kind].pol ? { job: pick(FIG_JOBS) } : {}), party, ideo: party ? o.parties[party]?.ideo : pick([-1, -0.5, 0, 0.5, 1]), k: pick(REGIONS).k,
      fame: Math.round(clamp(f + gauss() * 8, 5, 70)), skill: Math.round(randomBetween(40, 85)), integ, loyalty: Math.round(randomBetween(20, 80)), rel: o.parties?.[party]?.rel ?? 0 }; // 처음 친분은 소속 당과 우리 당의 관계(무당적은 0)
  }

  const OUT_ROLES = ['exMP', 'localOpp', 'exMin', 'exGov', 'civil', 'minorParty', 'labor', 'tuber'].map(k => [k, OUT_KIND[k].fame]);
  const genOuts = o => Array.from({ length: 8 }, () => genOut(o));

  function outFill(o) { // 원외 인사 명부를 OUT_MAX명까지 채움(교섭 명단·교섭한 사람은 그대로 둠)
    o.outs = (o.outs ?? []).filter(m => m.neg || talked(m) || random() >= 0);
    while (o.outs.length > OUT_MAX) { const m = o.outs.find(m => !m.neg && !talked(m)); if (!m) break; o.outs.splice(o.outs.indexOf(m), 1); }
    while (o.outs.length < OUT_MAX) o.outs.push(genOut(o));
  }

  // 우리 당 단체장: 인재풀 사람(pos gov)이 있으면 그 사람, 아니면 인재풀 밖 지사(o.govs: 공모 후보로 당선·권한대행). 둘 다 없으면 이름 없는 지사를 새로 만듦. 아무도 가리키지 않는 인재풀 밖 지사는 치움
  const poolGov = (o, k) => (o.pool || []).find(p => p.pos === 'gov' && p.k === k);
  function govAnon(o, k, x = {}) { const gd = random() < 0.2 ? 'F' : 'M', a = Math.round(randomBetween(45, 68)), p = { id: ++o.seq, name: genName(o, gd, a), gender: gd, age: a, skill: Math.round(randomBetween(40, 80)), ...x, party: 'P', pos: 'gov', k }; (o.govs ??= []).push(p); return p; }

  function pgovSync(o) {
    o.govs ??= [];
    for (const r of Object.values(o.regions)) {
      if (r.govParty !== 'P') continue;
      const gv = poolGov(o, r.k);
      if (gv) r.chief = gv; else if (!o.govs.includes(r.chief)) r.chief = govAnon(o, r.k);
    }
    o.govs = o.govs.filter(p => Object.values(o.regions).some(r => r.chief === p && r.govParty === 'P'));
  }

  // 옛 저장 파일의 지역 소식 중 행정 소식(사업 결과·후속 보도·직무 평가·책임론·단체장 동정 등)인지. migrate에서만 씀
  const isGovNews = x => new RegExp(`^(${REGIONS.map(r => r.title).join('|')}) | 지사\\(|' (해결 나서… 주민 호평|대응책 발표|첫 성과|좌초 위기)$| 책임론$|개발사업이 (순조롭게|주민 반발)|돌봄센터 (확충으로|위탁업체)|공장 유치 성공|투자 유치 협상이 결렬|재난·안전 점검을 마쳤|"형식적 점검"|도시개발 특혜 의혹|국제 청소년 행사 파행`).test(x.t)
    || Object.values(ADM_FOLLOW).some(v => [...v.ok, ...v.no].some(f => !f.need && !f.bad && tplRx(f.t, x.k).test(x.t)));

  // 옛 저장(교섭 명단이 따로 있던 때): 명단 의원(mps)과 보관분(f.mp)을 명부 인물에 합치고, 알림·대기 키 'neg:m번호'·'neg:o번호'를 'neg:번호'로
  function foldRoster(save) {
    const keys = {}, take = (f, m) => { for (const k of TALK_KEYS) if (m[k] !== undefined) f[k] = m[k]; };

    for (const m of save.mps || []) {
      if (m.fid == null && (save.parties[m.party]?.seatRec?.d[m.k] || 0) > 0) { const f = genFig(save, m.party, m.k, 'd', m); m.fid = f.id; m.job ??= f.job; }
      const id = m.fid ?? m.id, f = (save.figs || []).find(x => x.id === id), g = f || (save.gone || []).find(x => x.id === id);
      keys['neg:m' + m.id] = 'neg:' + id;
      if (g?.neg) { if (talked(m) && !talked(g)) take(g, m); continue; } // 같은 사람이 두 번 올라 있던 경우
      if (f) { take(f, m); f.neg = ++save.seq; } else { const { fid, ...x } = m; (save.gone ??= []).push({ ...x, id, neg: ++save.seq }); }
    }

    for (const f of save.figs || []) {
      const m = f.mp; if (!m) continue; delete f.mp;
      keys['neg:m' + m.id] = 'neg:' + f.id;
      if (!f.neg || (talked(m) && !talked(f))) take(f, m);
    }

    // 원외 인사 키는 번호 그대로, 명단·보관분에 없는 'neg:m번호'는 이미 떠난 상대라 버림
    const newKey = k => keys[k] ?? (/^neg:o\d+$/.test(k) ? 'neg:' + k.slice(5) : /^neg:m\d+$/.test(k) ? null : k);
    for (const t of [save.cd, save.watch]) for (const k of Object.keys(t || {})) { const n = newKey(k); if (n === k) continue; if (n) t[n] = t[k]; delete t[k]; }
    if (save.alerts?.neg) save.alerts.neg = save.alerts.neg.map(newKey).filter(Boolean);
    delete save.mps;
  }

  // 인물: 옛 저장은 평평한 인물 배열(o.people, 각 인물에 box·pos·k·neg·rel…)이거나 더 옛 상자별 배열(o.pool·o.figs·o.outs·o.gone·o.mps·o.fpool).
  // 변환 중엔 상자별 배열로 풀어 예전 모양 그대로 손보고(unpackPeople), 끝에서 v3 인물 기록(uid·box·post·negotiation, SaveFormat.personRecord)으로 묶음(packPeople)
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
    o.people = all.map(SaveFormat.personRecord);
  }

    return { migrate, genFig, figSync, genMPs, setRoster, outFill, genOuts, pgovSync, govAnon, foldPowers, inflateCases, inflateBills, inflateCamps, inflateRefs, inflateRegions, inflateGov, inflateParties, uidMigrate, refsToPool, posMigrate, packPeople, unpackPeople, foldRoster, mergeGJ };
  }

  const toV3 = o => { const r = make().migrate(o); r.v = SaveFormat.VERSION; return SaveFormat.shape(r); }; // 옛 칸(leader·posts·rx.posts 등)을 현재 칸 모양으로(게임 불러오기와 같은 shape)

  // 개발 중간에 잠깐 쓰인 v3(국회·청와대 상태가 아직 최상위). 배포한 적은 없지만 그때 만든 저장 파일이 남아 있음. 다른 v3는 그대로
  const midV3 = o => { if (o.president && !o.presidency) { const r = make(); r.inflateBills(o); r.foldPowers(o); } return o; };
  const Legacy = { up, passedFromLog, make, toV3, midV3 };
  if (typeof module !== 'undefined') module.exports = Legacy; else globalScope.Legacy = Legacy;
})(this);
