'use strict';

// ---------- 정치인 명부: 다른 당 현직 의원·광역단체장, 그리고 공천받은 후보 ----------
// S.figs: { id, name, gender, age, party, k, pos('d' 지역구·'pr' 비례·'gov' 광역단체장·'cand' 후보), job(출신 직업), fame, skill, integ, rec, ban, hit(최근 의혹 보도일), news(보도된 의혹) }
// 우리 당 사람은 인재풀(S.pool)에 있어 명부에 없음. 교섭 명단 의원은 명부 인물 그대로(neg), 다른 당 지사는 region.chief가 명부의 그 사람(Person)을 가리킴
const figOf = (o, id) => { if (id == null) return false; const f = id instanceof Person ? (o.people.get(id.id) === id ? id : undefined) : o.people.get(id); return f?.box === 'figs' ? f : undefined; }; // id는 번호 또는 Person 참조(참조는 아직 명부에 있어야 함)
const figureById = id => figOf(GameState.current, id);
const govFig = k => { const p = region(k).chief; return p && figureById(p.id) === p ? p : undefined; }; // 다른 당 지사 인물(명부에 아직 있을 때만)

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
  figList().filter(f => (f.pos === pos || (pos === 'd' && f.pos === 'pr') || (f.pos === 'cand' && mine.has(f.id))) && !won.has(f.id)).forEach(f => figDrop(GameState.current, f));
  for (const w of wins) { const f = figureById(w.person); if (f) { f.pos = pos; f.k = w.k; wonBy(f); } }
  figSync(GameState.current);
}

