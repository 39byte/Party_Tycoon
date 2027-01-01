'use strict';

// ---------- people ----------
function genName(g, age) { // 나이 필수. 성과 이름 첫 글자는 같지 않게(김김민 같은 연속 방지)
  const born = (GameState.current ? thisYear() : 2026) - age, n = NAMES.find(x => born >= x.y), giv = pick(g === 'F' ? n.f : n.m);
  return pick(SUR.filter(c => c !== giv[0])) + giv;
}

// 전과: 청렴이 낮을수록 생기기 쉬움. noBan: 선거에 나갔던 사람이라 피선거권을 잃는 전과는 없음
const genRec = (integ, noBan) => {
  const pool = noBan ? RECORDS.filter(r => !r.ban) : RECORDS, rec = [];
  if (integ < 45 && random() < 0.6) rec.push(pick(pool));
  if (integ < 25 && random() < 0.5) rec.push(pick(pool));
  return { rec: rec.map(r => r.t), ban: rec.some(r => r.ban) };
};

// 영입 전엔 청렴·전과를 모름. 단 현직 의원(mp)과 선거에 나갔거나(후보 등록 때 전과 공개, 공직선거법 제49조) 장관을 지낸(인사청문 때 범죄경력 제출) 인물은 공개
const PUBLIC_RX = /국회의원|장관|광역단체장|지방의원/, EXPOL_RX = /전 국회의원|전 광역단체장|전직 지방의원/;
const recOpen = (p, mp) => mp || (p.kind ? !!outK(p).pub : PUBLIC_RX.test(p.job || ''));

// 전직 선출직의 공개 전과는 마지막 선거 때 기준이라, 아주 드물게 그 뒤 생긴 전과가 영입하고 나서 드러남
function lateRec(p, src, kind) { // kind: 원외 인사 종류(없으면 직업 글자로 판단)
  if (!(kind ? outK({ kind }).expol : EXPOL_RX.test(src)) || random() >= 0.03) return;
  const r = pick(RECORDS); p.rec.push(r.t); if (r.ban) p.ban = true;
  const t = `${p.name}: 마지막 선거 이후 생긴 전과가 드러났습니다 — ${r.t}${r.ban ? ' (피선거권 없음)' : ''}`;
  addLog(t, 'bad'); ScreenRequests.toast(t, 'bad');
}

function genPerson(o = {}) {
  const gender = o.gender || (random() < (GameState.current && GameState.current.up.youth ? 0.5 : 0.36) ? 'F' : 'M');
  const job = pick(JOBS);
  let age = o.age || Math.round(randomBetween(30, 68) - (GameState.current && GameState.current.up.youth && random() < 0.4 ? 10 : 0));
  const integ = Math.round(clamp(gauss() * 18 + 64, 5, 100)), { rec, ban } = genRec(integ);
  const rb = rec.length * 9; // 전과가 있는 사람은 그만큼 세상 물정에 밝고 이름도 알려진 편: 전과 1건당 인지도·역량 평균 +9

  return {
    id: ++GameState.current.seq, name: genName(gender, clamp(age, 18, 80)), gender, age: clamp(age, 18, 80), job: job.n,
    fame: Math.round(clamp(gauss() * 10 + job.f + rb + (o.fameAdd || 0), 1, 95)),
    skill: Math.round(clamp(gauss() * 12 + job.s + rb, 10, 99)), integ, rec, ban, party: 'P', pos: 'pool', home: o.home || homePick(party('P').ideo),
  };
}

// 행정 특기·성향(숨은 값, Logic.aptGen): 처음 필요할 때 만들어 그 사람에게 저장. 다른 당 의원은 명부 인물(fig)에 둠
const aptOf = p => p && (p.apt ? p : Object.assign(p, Logic.aptGen(p.job || p.title, gauss))); // 직업이 없는 원외 인사는 직함(노동계·시민사회 등)으로
const aptKeep = p => (p = aptOf(p)) ? { apt: p.apt, st: p.st } : {}; // 영입·이적 때 특기를 그대로 넘김

// 지역 성향과 당 노선의 궁합(지역 지지 배율 regFacs와 같은 식)
const ideoFit = (i, l) => i === 0 ? 1.05 - 0.4 * Math.abs(l) : Math.max(0.3, 1 + 0.7 * i * l);

// 선거인 × w(지역) 가중 무작위 지역
const wRegion = w => { const ws = regionList.map(r => r.voters * w(r)); return pickWeighted(regionList, ws) || regionList[0]; };

// 우리 인재 출신 지역: 인구 비율 × 노선 궁합(진보 정당이면 진보 성향 지역 출신이 더 많음)
// 선거구 성향 = 이번 게임 지역 성향 + 선거구 편차(logic.js DISTS 셋째 값: 22대 총선 지역구 진보·보수 득표 차가 시·도 평균에서 벗어난 폭)
// 선거구 배율 dFac(당, 선거구): 노선 궁합(ideoFit)을 선거구 선거인 가중 평균이 1이 되게 나눈 값. 지역 지지율 × 배율 = 선거구 지지율이라
// 선거구 지지율을 선거인 가중 평균하면 그 지역 지지율, 지역을 가중 평균하면 전국 지지율. 성향·노선은 게임 내내 그대로라 게임(S)마다 한 번 계산
const DFC = new WeakMap();

function dFac(id, d) {
  if (id === 'O') return 1;
  const k = d.k;
  let t = DFC.get(GameState.current); if (!t || t.ideo !== party('P').ideo) DFC.set(GameState.current, t = { ideo: party('P').ideo });
  return (t[id + k] ??= (() => { const r = region(k), f = r.districts.map(d => ideoFit(ideoOf(id), clamp(r.leanNow + d.lean, -1, 1))), a = sum(f.map((x, j) => x * r.districts[j].weight)) / sum(r.districts.map(d => d.weight)); return f.map(x => x / a); })())[d.i];
}

// myDist = 그 선거구 d에 낸 우리 후보(후보 기록 x.district가 선거구 객체)
const myDist = (c, d) => Election.dists(c).find(x => x.district === d);

// 지역 k의 선거구마다 낸 우리 후보(선거구 순서)
const distCands = (c, k) => Election.dists(c).filter(x => x.district.k === k);
const homePick = ideo => wRegion(r => ideoFit(ideo, r.leanNow)).k;

// 후보 개인 점수는 logic.js(Logic.candScore). 득표력에 exp(점수)배, 모든 당 후보에 같은 식. 이름 없는 자리는 0점
// 다른 당 후보는 난이도 역량 상한까지만 득표력에 반영(배후 세력은 상한 99 = 없음)
const candMul = p => Math.exp(Logic.candScore(p?.party && p.party !== 'P' && p.skill > difficulty().rivCap ? { ...p, skill: difficulty().rivCap } : p));

// ---------- 인물 저장소·목록 창구 ----------
// 인물은 Person 인스턴스 하나가 평생 상태를 직접 듦(소속 box·직책 pos/k·교섭 neg/rel/talk…·능력치). S.people은 uid(p.id) → Person Map 하나뿐이고 번호로 곧바로 찾음(person/fig/who/lookup).
// 목록(우리 인재 pool·명부 figs·원외 인사 outs·다른 당 인재풀)은 box별로 나눠 보는 창구. 다른 당 인재풀의 사람은 box 'fp:당', pos 'fpool'. 만들 때 번호를 받고 의원·장관·후보가 되면 같은 번호로 명부에 옮김. 일반 목록·조회·대화에는 안 들어감
// 풀이 있는 당은 S.pooled에 적음(빈 풀과 풀 없음은 다름)
// 교섭 명단 의원은 따로 목록이 없음: 명부 인물에 친분 rel·대화 talk·talkN·met·교섭 충성 loyalty가 붙고, neg(명단에 올린 순번)가 있으면 명단에 있음.
// 명단에 있는 채 명부에서 빠진 사람은 다음 총선까지 box 'gone'에 남음.
// 저장 모양(doc/save-v3.md): S.people은 인물 기록 배열(uid·box·post{kind,k}·negotiation{order,rel,talk,talkN,met,loyalty}·능력치…, SaveFormat.personRecord). 목록 안 순서는 Map에 담긴 순서.
// 옛 저장을 바꾸는 legacy.js는 자기 상자별 배열로 인물을 다루고 끝에서 인물 기록으로 묶어 내놓음(이 창구는 쓰지 않음. 무작위 채움 함수를 부를 때만 잠시 Map을 만들어 줌)
class Person {
  // 평평한 객체를 그 자리에서 Person으로 바꿈(같은 객체라 참조가 그대로 유지됨)
  static of(p) { return p instanceof Person ? p : Object.setPrototypeOf(p, Person.prototype); }
  static fromRecord(r) { return Person.of(SaveFormat.personFlat(r)); }

  // 우리 당 대표 여부: 대표 자리는 인물이 가진 당직(dpost = { p: 당 id, k: 자리 })에 있음. 예전 leader 칸을 대신함
  get leader() { return this.dpost?.p === 'P' && this.dpost.k === 'lead'; }
  record(people) { return SaveFormat.personRecord(this, people && (q => people.get(q.id) === q)); } // people: 인물 저장소(Map). 주면 낡은 참조(대화 출처·was)는 칸을 뺌
}

const LISTS = new WeakMap(); // S.people Map → 상자별 배열(저장 안 함). 넣고 빼기는 같은 배열을 고치고, 거르기·통째로 바꾸기는 새 배열(예전 배열 때와 같음)

function boxes(o) {
  let c = LISTS.get(o.people);
  if (!c) { c = { pool: [], figs: [], mps: [], outs: [], gone: [] }; for (const p of o.people.values()) (c[p.box] ??= []).push(p); LISTS.set(o.people, c); }
  return c;
}

const listOf = (o, kind) => boxes(o)[kind] ??= [];
const poolList = (o = GameState.current) => listOf(o, 'pool'), figList = (o = GameState.current) => listOf(o, 'figs'), outList = (o = GameState.current) => listOf(o, 'outs');
const mpList = (o = GameState.current) => [...(figList(o) || []), ...(listOf(o, 'gone') || [])].filter(m => m.neg).sort((a, b) => a.neg - b.neg); // 교섭 명단(올린 순서)

function addTo(o, kind, p) {
  const c = boxes(o); Person.of(p);
  const old = o.people.get(p.id); if (old && old !== p) { console.warn('인물 번호 겹침', p.id); p.id = ++o.seq; }
  p.box = kind; o.people.set(p.id, p); (c[kind] ??= []).push(p); // govs는 처음엔 상자가 없음
}

function setList(o, kind, list) {
  const c = boxes(o); c[kind] = list;
  for (const p of [...o.people.values()]) if (p.box === kind) o.people.delete(p.id); // Map은 넣은 순서라 그 상자만 뒤로 가서 다시 들어감
  for (const p of list) { Person.of(p).box = kind; o.people.set(p.id, p); }
}

const keepIn = (o, kind, keep) => setList(o, kind, (listOf(o, kind) || []).filter(keep));

function removeFrom(o, kind, p) {
  const a = listOf(o, kind) || [], i = a.indexOf(p); if (i < 0) return;
  a.splice(i, 1); if (o.people.get(p.id) === p) o.people.delete(p.id);
}

// 인물을 상자 사이로 옮김: 새 사람을 만들어 필드를 복사하지 않고 같은 Person 인스턴스를 그대로 둠. 번호(id)와 그 사람을 가리키던 참조(직책·사건·교섭·보궐·공천 자리…)는 이어지고,
// 소속(box)과 하위 필드만 shape(옮겨 간 자리의 모양)로 바뀜. shape는 옮기기 전 필드를 읽어 미리 만들어 둠(옛 필드는 여기서 모두 지워짐)
function recast(o, p, kind, shape) {
  const id = p.id; if (p.box) removeFrom(o, p.box, p);
  for (const k of Object.keys(p)) delete p[k];
  addTo(o, kind, Object.assign(p, { id }, shape)); return p;
}

// 다른 당 인재풀: box 'fp:당'(풀이 있는 당은 o.pooled에 적음)
const fpoolRows = (id, o = GameState.current) => o.pooled?.[id] ? listOf(o, 'fp:' + id) : undefined;
const hasPool = id => fpoolRows(id) !== undefined;
const fpoolInit = o => { o.pooled ??= {}; };

function fpoolTrim(o, id, n) { // 풀을 만들고(없으면) 뒤에서부터 n명까지 줄임
  (o.pooled ??= {})[id] = 1;
  const a = fpoolRows(id, o);
  while (a.length > n) removeFrom(o, 'fp:' + id, a[a.length - 1]);
}

function fpoolAdd(o, id, row) {
  row.id ??= ++o.seq; row.party = id; row.pos = 'fpool';
  addTo(o, 'fp:' + id, row);
}

const fpoolRemove = (o, id, row) => removeFrom(o, 'fp:' + id, row);

// 인재풀 사람의 사본(대선 경선 후보 자료): 당적·직책은 빼고 번호는 uid로 들고 감(명부에 올릴 때 그 번호를 씀)
// src는 저장하지 않는 비열거 칸: 인재풀에서 떼어 낸 같은 Person(명부에 올릴 때 genFig가 그대로 씀. 다시 불러온 뒤엔 없고 uid로 새로 만듦)
const rowCopy = (p, fame) => { const { id, party, pos, box, ...x } = p; return Object.defineProperty({ ...x, uid: id, fame }, 'src', { value: p }); };

// 번호(uid)로 인물 찾기. 빈칸·null·글자는 못 찾음(대표 0으로 잘못 읽히지 않게)
const uidOf = x => x === '' || x == null || !Number.isFinite(+x) ? undefined : +x;
const alive = p => !!p && p.box === 'pool' && GameState.current.people.get(p.id) === p; // 인물 참조가 아직 우리 인재풀에 있는지(떠난 사람의 참조는 낡은 것)
const person = id => { const p = GameState.current.people.get(+id); return p?.box === 'pool' ? p : undefined; };

// 대표의 능력·이름·얼굴을 쓰는 자리(교섭·인터뷰 성공률, '○○ 대표' 표시). 전당대회에서 대표가 바뀌면 새 대표를 따라감(예전 leader()와 같은 동작). 캐릭터 id 0을 따로 세우려면 여기만 바꿈
const player = () => leader() ?? person(0);
const leader = () => poolList().find(p => p.leader);

// 우리 인재의 직책(pos): 'pool' 자리 없음 | 'd' 지역구 의원(k 지역) | 'pr' 비례 의원 | 'gov' 광역단체장(k 지역) | 'pres' 현직 대통령. 'expres' 전직 대통령. wasPres는 대통령을 지낸 적이 있다는 기록(전직 뒤 다른 자리를 맡았다 내려와도 남음, 대선 재출마만 막음)
const setPos = (p, pos, k) => { p.pos = pos; if (k == null) delete p.k; else p.k = k; };
const isMP = p => p.pos === 'd' || p.pos === 'pr', isPR = p => p.pos === 'pr', isGovP = p => p?.pos === 'gov', isPres = p => p.pos === 'pres';
const exPres = p => p.pos === 'expres', presLike = p => p.pos === 'pres' || p.pos === 'expres'; // presLike: 지금 직책이 현직·전직 대통령(둘 다 다른 자리에 못 나감)

// 직책 글자: 지역구 의원 '국회의원(서울)' | 비례 '비례대표 국회의원' | 지사 '서울 시·도지사' | '대통령' | '전직 대통령'. temp: 이름 없는 비례 의원(officialPick)
const roleText = p => p.pos === 'd' ? `국회의원(${region(p).n})` : p.pos === 'pr' ? (p.temp ? '국회의원(비례)' : '비례대표 국회의원') : p.pos === 'gov' ? `${region(p).n} 시·도지사` : p.pos === 'pres' ? '대통령' : exPres(p) ? '전직 대통령' : '';
const roleLabel = p => p.pos === 'gov' ? region(p).title : roleText(p); // 인재 카드에는 지사를 '서울특별시장'처럼

// 당내 정치: 계파 p.fac(0 주류 | 1 소장파 | 2 비주류)·충성도 p.loy(0~100)·당내 결속 party('P').unity(0~100). 의석이 교섭단체(20석) 이상일 때만 움직임(신인 인사는 없음)
const FACS = ['주류', '소장파', '비주류'];

// 처음 볼 때 정함: 대표는 늘 주류, 다른 당에서 넘어온 의원은 비주류(충성 35 안팎), 40세 미만은 대개 소장파, 나머지는 주류·비주류 반반쯤(충성 50 안팎)
function facInit(p) {
  if (p.fac != null) return;
  const mov = p.mov || /^전 .*당 의원$/.test(p.job); // mov: 다른 당에서 넘어온 사람('전 국회의원' 같은 직업만으로는 아님)
  p.fac = p.leader ? 0 : mov ? 2 : p.age < 40 && random() < 0.7 ? 1 : random() < 0.55 ? 0 : 2;
  p.loy = Math.round(clamp(gauss() * 8 + (p.leader ? 90 : mov ? 35 : 50), 5, 100));
}

const unityOn = () => difficulty().uni > 0 && seatTotal('P') >= 20;

// 당내 영향력 지수 p.sw(0~100): 그 당 국면(swPhase)의 기준으로 낸 목표치(swAim)를 향해 매일 2%씩 다가감(swDrift). 국면이 바뀌어도 알리지 않고 천천히 바뀜
// 국면별 비중은 logic.js(Logic.swayAim). 그 계파 의원 중 영향력이 가장 높은 사람이 수장(주류 수장은 대표)
const SW_POST = { sup: 50, sec: 70, flr: 70 }; // 당직 점수: 대표 100, 최고위원 50, 사무총장·원내대표 70, 그 밖 0
const isRivP = p => p.party && p.party !== 'P';

function postPts(p) { // 자리의 주인이 이 사람일 때만(당직은 인물이 가진 dpost로 찾음. 다른 당은 rxOf를 부르지 않음: rxOf가 sway를 씀)
  const d = p.dpost; if (!d) return 0;
  if (d.k === 'lead') return holderOf(d.p, 'lead') === p ? 100 : 0;
  if (!SW_POST[d.k]) return 0;
  return (d.p === 'P' ? postOf(d.k) : holderOf(d.p, d.k)) === p ? SW_POST[d.k] : 0;
}

function swPhase(id) {
  const ne = nextElection();
  if (ne && ne.type !== 'gov' && ne.day - Clock.day <= 90) return 'elec';
  const u = id === 'P' ? (unityOn() ? party('P').unity : 50) : isMajorRival(id) ? party(id).unity ?? 50 : 50;
  if (u < 30 || Clock.day < (GameState.current.crisis?.[id] ?? -1)) return 'crisis'; // 분당 위기거나 총선 참패(의석 20% 넘게 잃음) 뒤 전당대회까지: 비대위 국면
  return (id === 'P' ? GameState.current.conv : GameState.current.rconv) != null ? 'conv' : 'calm';
}

const swAim = (p, ph) => Logic.swayAim(p, postPts(p), ph);
const sway = p => p.sw ?? swAim(p, swPhase(isRivP(p) ? p.party : 'P'));

function swDrift() {
  const ph = {}, go = (p, id) => { const a = swAim(p, ph[id] ??= swPhase(id)); p.sw = p.sw == null ? +a.toFixed(2) : +(p.sw + (a - p.sw) * 0.02).toFixed(2); };
  poolList().forEach(p => go(p, 'P'));
  figList().forEach(f => f.party && go(f, f.party));
}

const rivSw = f => f && f.party && f.party !== 'P' && f.party !== 'O' ? sway(f) : null; // 다른 당 사람 영향력(무소속은 없음)

// 영향력 배율: 25면 1배, 0이면 0.5배, 75 이상 2배. 다른 당 의원이 자기 당 의원을 움직이는 힘·빼 갔을 때 그 당의 불쾌감·AI 판단에 씀
const swMul = f => f ? clamp(0.5 + sway(f) / 50, 0.5, 2) : 1;
const wonBy = p => { if (p) p.wins = (p.wins || 0) + 1; };
const avgLoy = (xs, h) => xs.length ? sum(xs.map(x => x.loy ?? 50)) / xs.length : h.loy; // 전당대회 당원 표: 도전 계파 의원들의 평균 충성도
const facHead = f => f ? poolList().filter(p => p.fac === f && isMP(p)).sort(bySway)[0] : leader();

// 계파 수장 면담의 파급: 같은 계파 의원은 상승폭 일부를 같이 얻고, 다른 비주류 계파는 서운해함(주류는 영향 없음). mps = 그 당 의원
function facRally(h, gain, mps) { // 돌려주는 것: 같은 계파 의원의 평균 상승폭
  const own = [];
  for (const p of mps) {
    if (p === h || p.leader || p.fac == null) continue;
    const d = p.fac === h.fac ? Logic.facSpread(gain, swMul(h), p.loy) : p.fac ? -Logic.FAC.cost : 0;
    bump(p, 'loy', d);
    if (p.fac === h.fac) own.push(d);
  }
  return own.length ? Math.round(sum(own) / own.length) : 0;
}

// 매달 비주류 쪽 수장의 충성이 조금 식고, 의원 충성도는 계파 수장(주류는 대표) 쪽으로 이동. heads = [대표, 소장파 수장, 비주류 수장]
function facDrift(mps, heads) {
  for (const h of heads.slice(1)) if (h?.loy != null) h.loy = Logic.facCool(h.loy);
  for (const p of mps) { const h = heads[p.fac]; if (h && h !== p && !p.leader && h.loy != null) p.loy = Logic.facFollow(p.loy, h.loy, !p.fac); }
}

// 공천 기간: 총선 공천이 열렸고 아직 후보를 등록하지 않음(이때 떨어진 의원은 결속과 상관없이 충성도에 따라 탈당)
const nomSeason = () => Calendar.camps().some(c => c.type === 'nat' && !Election.filing(c) && Clock.day <= c.day - LAW.regDeadline.nat);

// 이탈 위험(긴급): 충성이 낮은 우리 의원이면서 지금 탈이 날 수 있을 때. 그 밖의 낮은 충성은 '불만'
const loyRisk = p => unityOn() && isMP(p) && !p.leader && p.loy < RISK && (party('P').unity < 50 || nomSeason());

// 화면에 보이는 우리 사람 충성도: 본부 토글이 '계파 평균'이면 그 계파 의원 평균(대표는 본인 값)
const loyAvgOf = p => Sound.set.loyAvg && !p.leader && p.fac != null && !isRivP(p); // 이 사람 충성도를 계파 평균으로 보여 주는지

const loyShow = p => {
  if (!loyAvgOf(p)) return p.loy;
  const xs = poolList().filter(x => !x.leader && x.fac === p.fac && isMP(x));
  return xs.length ? Math.round(sum(xs.map(x => x.loy)) / xs.length) : p.loy;
};

// 이탈표: 결속 50 미만이면 충성도 낮은 우리 의원일수록 우리 법안에 반대표(결속 0·충성 0이면 60%)
const rebel = p => unityOn() && party('P').unity < 50 ? (50 - party('P').unity) / 50 * (1 - (p.loy ?? 50) / 100) * 0.6 : 0;
const uniAdd = v => { if (unityOn()) bump(party('P'), 'unity', v); };

// 총선 공천의 계파 몫: cut 공천에서 떨어진 우리 현역 | share 공천자 중 비주류·소장파 비율 | base 우리 현역 중 비주류·소장파 비율
function nomFacs(out) {
  const ids = new Set(natEntries(out).map(x => x.id)), mps = poolList().filter(p => isMP(p) && !p.leader), noms = poolList().filter(p => ids.has(p.id) && !p.leader);
  const r = xs => xs.length ? xs.filter(p => p.fac).length / xs.length : 0;
  return { cut: mps.filter(p => !ids.has(p.id)), share: r(noms), base: r(mps) };
}

// 공천 약속(S.pledges: 인재 Person 참조, 저장에선 uid): 다음 총선 후보 등록에서 정산. 총선에 후보를 안 내도 어긴 것. 당을 떠난 사람 몫은 사라짐
const pledge = p => { if (!(GameState.current.pledges ??= []).includes(p)) GameState.current.pledges.push(p); };

function settlePledges(ids) {
  for (const p of GameState.current.pledges || []) {
    if (!alive(p) || p.ban || p.leader) continue; // 당을 떠났거나 피선거권을 잃었거나 대표가 된 사람 몫은 따지지 않음
    const kept = ids.has(p);
    uniAdd(kept ? 6 : -8); p.loy = clamp((p.loy ?? 50) + (kept ? 10 : -20), 0, 100);
    addLog(kept ? `약속대로 ${p.name}을(를) 공천해 당내 결속이 올랐습니다.` : `${p.name} 공천 약속을 어겨 당내 결속이 떨어졌습니다.`, kept ? 'ok' : 'bad');
  }
  GameState.current.pledges = [];
}

// 당직 3자리(인물의 dpost에 있음). 비주류·소장파를 앉히면 매달 결속이 오름. 사무총장 역량은 후원 모금, 원내대표 역량은 법안 공조·협조 교섭에 들어감
const POSTS = [['sup', '최고위원', '앉힌 사람이 비주류·소장파면 매달 결속이 오릅니다.'], ['sec', '사무총장', '역량이 후원의 밤 모금액과 공천 비용에 들어갑니다.'], ['flr', '원내대표', '역량이 법안 공조·법안 협조 교섭 성공률에 들어갑니다. 현직 의원만 맡을 수 있습니다.']];

// 당직 자리는 인물 객체가 가짐(dpost = { p: 당 id, k: 자리 }). 자리의 주인은 그 당 상자(우리 인재풀 | 다른 당 명부)에서 찾음. 떠난 사람은 상자 밖이라 자리가 자동으로 빔
const partyBox = id => id === 'P' ? poolList() : figList();
const holderOf = (id, k) => partyBox(id).find(p => holdsPost(p, id) && p.dpost.k === k);
const seat = (p, id, k) => { if (p) p.dpost = { p: id, k }; };
const unseat = p => { if (p) delete p.dpost; };
const clearPosts = id => { for (const p of partyBox(id)) if (holdsPost(p, id) && ['sup', 'sec', 'flr'].includes(p.dpost.k)) delete p.dpost; }; // 당직 3자리만(대표·상임고문은 그대로)
const postOf = k => { const p = holderOf('P', k); return p && (k !== 'flr' || isMP(p)) ? p : null; };
const postOk = (k, p) => !p.leader && (k !== 'flr' || isMP(p)) && !topPost(p); // 상임고문은 최고위원 등 자리에 앉을 수 있음(상임고문 표시는 덮어씀)

function postSet(k, id) {
  if (GameState.current.over || left || !unityOn()) return;
  const p = person(id), cur = postOf(k);

  if (cur) { // 해임: 비주류·소장파를 내치면 반발
    unseat(cur); bump(cur, 'loy', -15);
    if (cur.fac) uniAdd(-5);
    addLog(`${cur.name}을(를) ${postDef(k)[1]}에서 물러나게 했습니다.${cur.fac ? ' 계파 반발로 당내 결속이 떨어졌습니다.' : ''}`, cur.fac ? 'bad' : '');
  } else if (p && postOk(k, p)) {
    seat(p, 'P', k); bump(p, 'loy', 10);
    if (p.fac) uniAdd(3);
    addLog(`${p.name}을(를) ${postDef(k)[1]}에 임명했습니다.`, 'ok');
  }

  ScreenRequests.renderAll();
}

const postMul = (k, w) => { const p = unityOn() && postOf(k); return p ? 1 + (p.skill - 60) / w : 1; };

// 비주류 징계: 결속은 당장 오르지만 당원이 줄고 비주류 충성이 떨어지며, 숨긴 일이 제보될 수 있음
function discipline() {
  for (const r of regionList) region(r).members = Math.round(region(r).members * 0.92);
  PlayerStanding.trust -= 2; uniAdd(8); poolList().forEach(sulk);
  if (riskStrikes()) { court.exposeRisk(); return '비주류 일부가 탈당하며 당의 숨긴 일을 검찰에 제보했습니다.'; }
  return '비주류 일부가 탈당했습니다.';
}

const DISC_CD = 90;
const discWhy = () => !poolList().some(p => p.fac === 2 && !p.leader) ? '징계할 비주류가 없습니다.' : (GameState.current.dcd || 0) > Clock.day ? `${Math.ceil((GameState.current.dcd - Clock.day) / TURN)}턴 후 다시 할 수 있습니다.` : GameState.current.ap < 1 ? '행동력이 부족합니다.' : '';

function discModal() {
  if (GameState.current.over || left || !unityOn() || discWhy()) return;
  ScreenRequests.openModal({ title: '비주류 징계', html: '<p>해당 행위를 이유로 비주류를 징계할까요? 결속은 바로 오르지만 당원 8%가 빠지고 신뢰와 비주류 충성도가 떨어집니다. 당이 숨긴 일이 제보될 수도 있습니다.</p>', buttons: [{ t: '취소' }, { t: '징계', pri: true, fn: () => {
    GameState.current.ap--; GameState.current.dcd = Clock.day + DISC_CD; const t = discipline(); addLog(`비주류 징계: ${t}`, 'bad'); ScreenRequests.toast(t, 'bad', '비주류 징계'); ScreenRequests.renderAll(); } }] });
}

// 당내 면담(행동력 1, 같은 사람은 14일에 한 번): 충성도가 오르고, 계파 수장이면 결속도 오름. 대표 역량이 높을수록 잘 먹힘
// 결속이 바닥(15 미만)이거나 충성이 아주 낮은 비주류 수장은 면담을 거절하기도 함
const meetWhy = p => !unityOn() || p.leader ? '당내 면담은 계파가 생긴 뒤(의석 20석 이상)에 할 수 있습니다.' : GameState.current.ap < 1 ? '행동력이 부족합니다.' : (p.mcd || 0) > Clock.day ? `${Math.ceil((p.mcd - Clock.day) / TURN)}턴 후 다시 면담할 수 있습니다.` : '';
const meetRefused = p => (party('P').unity < 15 || p.loy < 20) && random() < 0.6;

function poolMeet(id) {
  const p = person(id); if (!p || meetWhy(p) || GameState.current.over || left) return;
  GameState.current.ap--; p.mcd = Clock.day + 14;
  const head = isFacHead(p), sk = player().skill / 100;
  if (head && meetRefused(p)) { ScreenRequests.closeModal(); info('면담 거절', `${p.name} 의원이 "이제 와서 무슨 얘기를 하겠느냐"며 면담을 거절했습니다.`, true); return; }
  const g = Math.round((4 + 8 * sk) * (party('P').unity < 30 ? 0.5 : 1)) || 1;
  bump(p, 'loy', g);
  const u = head ? +(facPull(sk, p) * (party('P').unity < 30 ? 0.4 : 1)).toFixed(1) : 0; uniAdd(u); // 이미 충성스러운 수장과는 만나도 더 뭉칠 게 적음
  const up = head ? facRally(p, g, poolList().filter(isMP)) : 0;
  const ripple = head ? ` | ${FACS[p.fac]} 의원들 충성 평균 +${up}, 다른 비주류 계파 −${Logic.FAC.cost}` : '';
  ScreenRequests.closeModal(); info(`${p.name}와(과) 면담`, `${p.name}이(가) 당 운영에 대한 생각을 털어놓았습니다. 충성도 +${g}${u ? ` | ${FACS[p.fac]} 수장이라 당내 결속 +${u}` : ''}${ripple}${meetSay(p)}`);
}

// 먼저 제안하기: 비주류·소장파 수장에게 면담 대신 약속을 꺼냄(행동력·대기는 면담과 같이 씀). 수장 충성이 올라 계파에 퍼지고, 결속은 약속을 지켜야 오름
const OFFER_LOY = 5, OFFER_CD = 180; // OFFER_CD: 당 전체에서 한 번 제안하면 다음 제안까지의 날(지킨 약속의 결속 보상을 되풀이해 쌓지 못하게)
const offerWhy = h => meetWhy(h) || ((GameState.current.cd.offer || 0) > Clock.day ? `${Math.ceil((GameState.current.cd.offer - Clock.day) / TURN)}턴 후 다시 제안할 수 있습니다.` : '');
const offerable = p => unityOn() && p.fac > 0 && facHead(p.fac) === p;
const pledgeTarget = h => poolList().filter(p => p.fac === h.fac && !p.leader && !isMP(p) && eligible(p, 'nat')).sort(bySway)[0] || (eligible(h, 'nat') ? h : null);
const freePost = h => POSTS.find(([k]) => !postOf(k) && postOk(k, h));

function offerOpts(h) {
  const np = pledgeTarget(h), post = freePost(h);
  return [
    { k: 'policy', t: '정책 발표를 약속', s: '두 달 안에 수장이 고른 분야', why: GameState.current.demand ? '이미 약속한 정책이 있습니다.' : '' },
    { k: 'pledge', t: np ? `${np.name} 공천을 약속` : '공천을 약속', s: '다음 총선에서 지켜야 함', why: GameState.current.pledges?.length ? '이미 공천을 약속했습니다.' : np ? '' : '공천을 약속할 사람이 없습니다.' },
    { k: 'post', t: post ? `${post[1]} 자리를 제안` : '당직을 제안', s: '바로 임명', why: post ? '' : '맡길 수 있는 빈 당직이 없습니다.' }];
}

function offerModal(id) {
  const h = offerTarget(id); if (!h) return;
  ScreenRequests.openModal({ title: `${h.name} 의원에게 제안`, html: `<p>무엇을 먼저 제안할까요? 행동력 1을 쓰고, 면담과 대기 시간을 함께 씁니다. 제안은 당 전체에서 반년에 한 번 할 수 있습니다.</p><div class="choices">${offerOpts(h).map(o => `<button class="btn" data-offer="${o.k}" ${o.why ? 'disabled' : ''}>${escapeHtml(o.t)}<small>${o.s}${o.why ? `<br><span class="warn">${o.why}</span>` : ''}</small></button>`).join('')}</div>`,
    buttons: [{ t: '닫기' }], onOpen: m => bindAll(m, '[data-offer]', b => { ScreenRequests.sfx('click'); facOffer(id, b.dataset.offer); }) });
}

function facOffer(id, k) {
  const h = offerTarget(id); if (!h) return;
  const o = offerOpts(h).find(x => x.k === k); if (!o || o.why) return;
  GameState.current.ap--; h.mcd = Clock.day + 14; GameState.current.cd.offer = Clock.day + OFFER_CD;
  ScreenRequests.closeModal();
  if (meetRefused(h)) { info('제안 거절', `${h.name} 의원이 "말뿐인 약속은 듣지 않겠다"며 제안을 돌려보냈습니다.`, true); ScreenRequests.renderAll(); return; }
  let t;
  if (k === 'policy') { const i = pick(ISSUES); GameState.current.demand = { i: i.k, until: Clock.day + 60 }; t = `두 달 안에 ${i.n} 정책을 발표하기로 약속했습니다.`; }
  else if (k === 'pledge') { const np = pledgeTarget(h); pledge(np); t = `다음 총선에서 ${np.name}을(를) 공천하기로 약속했습니다.`; }
  else { const [post, n] = freePost(h); postSet(post, h.id); t = `${n}에 임명했습니다.`; }
  bump(h, 'loy', OFFER_LOY);
  const up = facRally(h, OFFER_LOY, poolList().filter(isMP));
  info(`${h.name}에게 제안`, `${t} ${FACS[h.fac]} 의원들 충성 평균 +${up}, 다른 비주류 계파 −${Logic.FAC.cost}`);
  ScreenRequests.renderAll();
}

// 면담에서 듣는 당내 분위기·소문·주요 인물 얘기. 게임 상태에서 뽑고, 충성이 높을수록 사실대로 말함(충성 0 → 40%, 100 → 100%)
function meetSay(p) {
  const tp = 0.4 + p.loy * 0.006, tell = (i, n) => random() < tp ? i : pick([...Array(n).keys()].filter(j => j !== i));
  const mps = poolList().filter(x => x !== p && !x.leader && isMP(x) && x.fac != null), ch = facHead(2) || facHead(1);
  const MOOD = ['요즘 당 분위기 좋아요. 다들 대표님 믿고 가자는 쪽이에요.', '겉으론 조용한데 물밑에선 불만이 조금씩 쌓이고 있어요.', '의원들 불만이 커요. 표결 때 이탈표가 나와도 이상하지 않아요.', '분위기 심각해요. 따로 살림 차리자는 얘기까지 나와요.'];
  const LOY = ['대표님 편이에요. 걱정 안 하셔도 돼요', '아직 간을 보는 중이에요. 공을 좀 들이셔야 할 거예요', '대표님 흉을 대놓고 보고 다녀요'];

  const says = [
    ['당내 분위기', MOOD[tell(party('P').unity >= 70 ? 0 : party('P').unity >= 50 ? 1 : party('P').unity >= 30 ? 2 : 3, 4)]],
    GameState.current.risks.length && random() < tp && ['당내 소문', `당 안에서도 '${pick(GameState.current.risks).label}' 얘기가 새고 있어요. 입단속 하셔야겠어요.`],
    GameState.current.conv != null && ch && ch !== p && (w => ['당내 소문', `전당대회에 ${w.name} 의원이 나온다는 얘기가 돌아요.`, w])(random() < tp ? ch : pick(mps) || ch),
    ...[1, 2].map(f => facHead(f)).filter(h => h && h !== p).map(h => ['인물 이야기', `${FACS[h.fac]} ${h.name} 의원은 ${LOY[tell(h.loy >= 60 ? 0 : h.loy >= 35 ? 1 : 2, 3)]}.`, h]),
    (x => x && (w => ['인물 이야기', `${w.name} 의원이 요즘 탈당 얘기를 흘리고 다닌대요.`, w])(random() < tp ? x : pick(mps)))(mps.filter(x => x.loy < 35).sort((a, b) => a.loy - b.loy)[0]),
  ].filter(Boolean);

  const pool = freshSays(p, says), [k, t, w] = pick(pool.length ? pool : says); // 최근 3번 한 얘기는 되풀이하지 않음
  infoWho = w ? 'p' + w.id : null;
  pushCap(p.talk ??= [], { id: ++GameState.current.seq, d: Clock.day, k, t }, TALK_N);
  return `\n\n면담 중에 이런 얘기를 들었습니다.\n\n"${t}"`;
}

// ---------- 인물 조회 창구 ----------
// 인물 번호(uid)는 게임 전체에서 하나뿐이라 접두사 없이 어느 목록에 있든 S.people에서 곧바로 찾음
const KIND_OF = { pool: 'pool', figs: 'fig', outs: 'out' };

const lookup = uid => { // [어느 목록, 인물] | undefined. gone·인재풀 사람은 못 찾음. 빈칸·null은 대표(0)로 잘못 읽히지 않게 막음
  const p = GameState.current.people.get(uidOf(uid)); if (p && KIND_OF[p.box]) return [KIND_OF[p.box], p];
};

const personOfUid = uid => lookup(uid)?.[1];

// 조건(어느 목록 kind, 소속 party, 직책 pos)에 맞는 인물. 우리 인재(pool)의 소속은 'P'
const people = ({ kind, party: pt, pos } = {}) => Object.entries(KIND_OF).filter(([, k]) => !kind || k === kind).flatMap(([box, k]) => (listOf(GameState.current, box) || []).filter(p => (pt == null || (k === 'pool' ? 'P' : p.party) === pt) && (pos == null || p.pos === pos)));
const POOL_MAX = 350;

// 저장할 때 참조는 그 사람이 저장소에 있는 같은 객체이고 자리에 맞는 상자(box)에 있을 때만 남김(같은 인스턴스가 다른 상자로 옮겨 가면 그 자리의 참조는 낡은 것)
const FIGS = /^figs$/;
const refLive = (o, p, box) => o.people.get(p.id) === p && (!box || box.test(p.box));

function offerTarget(id) { const h = person(id); return !h || !offerable(h) || offerWhy(h) || GameState.current.over || left ? null : h; } // 지금 제안할 수 있는 의원
function freshSays(p, says) { const seen = (p.talk || []).slice(-3).map(x => x.t); return says.filter(x => !seen.includes(x[1])); } // 최근 3번 한 얘기는 되풀이하지 않음
function recordedPool() { return people({ kind: 'pool' }).filter(p => p.rec?.length); } // 전과 있는 인재
function sulk(p) { if (p.fac === 2) bump(p, 'loy', -12); } // 비주류는 불만이 쌓임
function headMark(uni, p) { return uni && p.fac && facHead(p.fac) === p ? ' 수장' : ''; }
function holdsPost(p, id) { return p.party === id && p.dpost?.p === id; } // 그 당에서 당직을 맡음
function topPost(p) { return ['sup', 'sec', 'flr'].includes(p.dpost?.k); } // 최고위원·사무총장·원내대표
function facPull(sk, p) { return (1 + 3 * sk) * (1 - p.loy / 100); } // 역량이 크고 충성이 낮을수록 큼
function servingIn(id) { return f => f.party === id && f.pos !== 'cand'; }
function riskStrikes() { return GameState.current.risks.length && random() < 0.5; }
function allTalk() { return talkers().flatMap(m => m.talk || []); }
function poolById(id) { return poolList().find(x => x.id === id); }
