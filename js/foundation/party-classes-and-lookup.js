'use strict';

// 정당 객체: 게임마다 S.parties[id]가 상태를 직접 들고 있음(저장 형식은 doc/save-v3.md). party(id)가 그 인스턴스를 돌려줌(게임 밖에선 기본 정의)
// 우리 당·다른 당·무소속은 같은 인터페이스를 다르게 구현(다형성). 필드(괄호는 저장 기록의 칸 이름):
// name·color·ideo | 우리 당만 slogan·home·img | 다른 당만 base 기본 지지 무게·vol 출렁임 배율·refFame 인지도 기준값·from 분당 전 당·rel 우리 당과의 관계도·unity 당내 결속·splitT 분당 타이머·rx 원외 대표 등 나머지(대표·당직은 인물 dpost)
// fame 인지도(우리 당은 fameRaw, S.fame이 난이도 배율을 곱해 씀) | seatRec(seats) 의석 { d 지역구별, pr 비례 } | lastVote 직전 총선 비례 득표율 | regTrust(trust) 지역별 신뢰도 | sup 지역별 지지율(우리 당)·지지 무게(다른 당) | tier 지역별 지지층 계층 [충성·우호·중립·적대·혐오] | 다른 당만 amem(공세 성적 [공세 수, 역풍 수])·plan(이번 주 방침 {k, d})
class Party {
  constructor(id) { this.id = id; }

  static fresh(id, rec = {}) { // 저장 기록(없거나 엉뚱해도 됨)에서 이번 게임의 정당 인스턴스를 만듦. 칸이 없으면 기본 정의·빈 값
    const p = new (id === 'P' ? PlayerParty : id === 'O' ? Independent : RivalParty)(id), d = PARTY_DEF[id] ?? {};
    const num = x => Number.isFinite(x) ? x : undefined, str = x => typeof x === 'string' ? x : undefined, obj = objOrNone;
    const map = (m, ok) => { m = obj(m); return m && Object.fromEntries(regionList.filter(r => ok(m[r.k])).map(r => [r.k, m[r.k]])); }; // 지역 키 맵: 지역 순서로, 모양이 맞는 칸만
    p.name = str(rec.name) ?? d.name ?? id; p.ideo = num(rec.ideo) ?? d.ideo ?? 0;
    p.color = /^#[0-9a-fA-F]{6}$/.test(rec.color) ? rec.color : d.color ?? PCOLORS[0][1]; // 색은 HTML 속성에 그대로 들어가서 형식만 허용
    if (id === 'P') { p.slogan = str(rec.slogan); p.home = str(rec.home); p.img = str(rec.img); p.fameRaw = num(rec.fame) ?? 0; }
    else { p.base = num(rec.base) ?? d.base ?? 0; p.vol = num(rec.vol) ?? d.vol; p.refFame = num(rec.refFame) ?? d.fame; p.from = str(rec.from); p.rel = num(rec.rel); p.rx = obj(rec.rx); p.fame = num(rec.fame) ?? p.refFame; }
    const sr = obj(rec.seats); p.seatRec = sr && { d: Object.fromEntries(Object.entries(obj(sr.d) ?? {}).filter(([, n]) => Number.isFinite(n))), pr: num(sr.pr) ?? 0 };
    p.lastVote = num(rec.lastVote); p.sup = map(rec.sup, Number.isFinite) ?? {};
    p.regTrust = id === 'O' ? undefined : map(rec.trust, Number.isFinite) ?? byRegion(50);
    p.tier = id === 'O' ? undefined : map(rec.tier, t => Array.isArray(t) && t.length === 5 && t.every(Number.isFinite));
    if (id !== 'O') { p.unity = num(rec.unity); p.splitT = num(rec.splitT); } // 당내 결속·분당 타이머는 당 객체가 소유(값 없으면 undefined: 결속 시작 전)

    if (id !== 'P' && id !== 'O') { // 다른 당: 공세 성적 [공세 수, 역풍 수](없으면 undefined → 쓸 때 [0,0])과 이번 주 방침 {k, d}(없으면 undefined)
      const pair = x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite), pl = obj(rec.plan);
      p.amem = pair(rec.amem) ? [...rec.amem] : undefined;
      p.plan = pl && Logic.POSTURES.includes(pl.k) && Number.isFinite(pl.d) ? { k: pl.k, d: pl.d } : undefined;
    }

    return p;
  }

  record(o) { // 저장 기록. 키 순서는 항상 같고 값이 없는 칸은 빠짐. o: 인물 저장소를 가진 저장 대상(당직 Person 참조를 uid로)
    const r = { name: this.name, color: this.color, ideo: this.ideo, slogan: this.slogan, home: this.home, img: this.img, base: this.base, vol: this.vol, refFame: this.refFame, from: this.from,
      fame: this.id === 'P' ? this.fameRaw : this.fame, seats: this.seatRec, rel: this.rel, lastVote: this.lastVote, trust: this.regTrust, sup: this.sup, tier: this.tier, unity: this.unity, splitT: this.splitT, rx: this.rx, amem: this.amem, plan: this.plan };
    for (const k in r) if (r[k] === undefined) delete r[k];
    return r;
  }

  get isPlayer() { return false; }
  get isParty() { return true; } // 무소속(Independent)만 false
  get faceColor() { return this.color; } get label() { return this.name; } // 인물 얼굴 테두리색·소속 표기
  get seats() { return seatTotal(this.id); } // 지역구 + 비례 의석
  get poll() { return GameState.current.pub[this.id]; } set poll(v) { GameState.current.pub[this.id] = v; } // 발표된 여론조사 지지율
  regSup(k) { return this.sup[k]; } scaleSup(k, f) { this.sup[k] *= f; }

  // 인재풀·대표·당직(슬롯 → 인물 id)·당직 이름: 저장 위치가 당마다 달라서 정당 객체가 숨김
  get pool() { return []; } get leader() { return null; }
  postNameOf(p) { return POSTS.find(([k]) => p.dpost?.p === this.id && p.dpost.k === k)?.[1]; } // 최고위원·사무총장·원내대표
}

class PlayerParty extends Party { // 우리 당 'P'
  get isPlayer() { return true; }
  get fame() { return this.fameRaw; } set fame(v) { PlayerStanding.fame = v; } // S.fame이 난이도의 좋은·나쁜 효과 배율을 곱해 fameRaw에 씀
  get pool() { return poolList(); } get leader() { return leader(); }
  get trustAvg() { return PlayerStanding.trust; } // 전국 평균
}

class RivalParty extends Party { // 다른 당(A~D·분당 신당)
  get pool() { return fpoolRows(this.id) ?? []; } get leader() { return rLead(this.id); } // 인재풀은 능력치만 있는 후보 목록
  get trustAvg() { return sum(regionList.map(r => this.regTrust[r.k])) / regionList.length; }

  // 전국 지지 무게(창구·저장 안 함). 값을 바꾸면(전국 사건) 모든 지역이 같은 비율로 움직임. 바뀐 몫은 diag.ev에 쌓음
  get rw() { return vAvg(k => this.sup[k]); }
  set rw(v) { const was = this.rw, m = Math.max(0.5, v) / was; for (const r of regionList) this.sup[r.k] *= m; if (GameState.current.diag) GameState.current.diag.ev[this.id] = (GameState.current.diag.ev[this.id] || 0) + this.rw - was; }

  // 분당: from 당 지지층의 share만큼을 떼어 이 당의 상태를 만듦(S.parties[id]는 호출 전에 만들어져 있고 syncIds도 끝나 있어야 함)
  initState(from, share) {
    const id = this.id, src = party(from);
    this.seatRec = { d: {}, pr: 0 }; this.rel = from === 'P' ? -40 : 0; this.lastVote = 0;
    this.regTrust = byRegion(50); this.tier = structuredClone(src.tier);
    this.sup = Object.fromEntries(regionList.map(r => [r.k, src.regSup(r.k) * share]));
    for (const r of regionList) src.scaleSup(r.k, 1 - share);
    for (const w of GameState.current.pubs || []) for (const k in w) w[k][id] ??= 0;
    for (const w of GameState.current.tpubs || []) for (const k in w) w[k][id] ??= [...(w[k][from] || [0, 0, 1, 0, 0])]; // 지지층 조사 기록도 출신 당 값으로 채움
    if (GameState.current.pub?.tier) { GameState.current.pub.tier.nat[id] = [...GameState.current.pub.tier.nat[from]]; for (const k in GameState.current.pub.tier.reg) GameState.current.pub.tier.reg[k][id] = [...GameState.current.pub.tier.reg[k][from]]; }
    defSup(GameState.current); this.base = +party(id).rw.toFixed(1);
    this.poll = 0; for (const k in GameState.current.pub.reg || {}) GameState.current.pub.reg[k][id] ??= 0;
  }
}

class Independent extends RivalParty { // 무소속·기타 'O': 정당이 아니라 신뢰도·인지도·계층이 없음
  get isParty() { return false; }
  get pool() { return []; } get leader() { return null; } // 무소속엔 인재풀·대표·당직이 없음
  get faceColor() { return '#64748B'; } get label() { return '무소속'; }
}

const PSTATIC = {}; // 게임 밖(S가 없을 때)에서 보는 기본 정의 인스턴스
const party = id => GameState.current?.parties?.[id] ?? (id === 'P' || PARTY_DEF[id] ? PSTATIC[id] ??= Party.fresh(id) : PSTATIC.O ??= Party.fresh('O')); // 모르는 id(null 등)는 빈 무소속 객체: 값이 없어 ?? 로 거름
const parties = (ids = PIDS) => ids.map(party);
const partyName = id => party(id).name;
const partyColor = id => party(id).color;

// ---------- 내각 ----------
const PIDS = ['P', 'A', 'B', 'C', 'D', 'O'];

// 다른 당(A·B·C)도 같은 규칙의 지역별 신뢰도 party(당).regTrust[지역]을 가짐. 무소속(O)은 없음
const TR_IDS = ['A', 'B', 'C', 'D'];
const seatTotal = id => distSeats(id) + party(id).seatRec.pr;
const distSeats = id => sum(Object.values(party(id).seatRec.d)); // 지역구 의석

// ---------- 여러 파일이 같이 쓰는 판단(규칙이 바뀌면 여기만 고침). 쓰는 때에 불리므로 뒤 파일의 전역을 참조해도 됨 ----------
const runners = out => ['P', ...TR_IDS].filter(id => id !== out); // out(단일화로 빠진 당 등)을 뺀 주요 정당
const figMPs = id => figList().filter(f => f.party === id && isMP(f)); // 그 당 국회의원(인물 명부)

const cabOf = k => CAB.find(c => c.k === k); // 국무위원 자리
const issueOf = k => ISSUES.find(i => i.k === k);
const postDef = k => POSTS.find(x => x[0] === k); // 당직 [키, 이름, 설명]
const ownedUps = () => UPS.filter(u => GameState.current.up[u.k]); // 갖춘 당 시설

const thisYear = () => Logic.dayToDate(Clock.day).getUTCFullYear();
const upsCost = () => sum(ownedUps().map(u => u.m)); // 갖춘 시설의 월 유지비(난이도 배율 전)
const addSeat = (id, k) => { party(id).seatRec.d[k] = (party(id).seatRec.d[k] || 0) + 1; }; // 지역구 의석 1석
const moveSeat = (from, to, k) => { party(from).seatRec.d[k]--; addSeat(to, k); };
const vacatePr = why => { party('P').seatRec.pr--; GameState.current.vacant.push({ id: ++GameState.current.seq, pr: 1, from: 'P', why, d0: Clock.day }); }; // 우리 비례 1석이 빔(승계 대기)
const electionYear = y => SCHED.some(e => Logic.dayToDate(e.day).getUTCFullYear() === y);
const partDeadline = () => GameState.current.lastPart + 4 * 365; // 이날까지 선거에 안 나가면 등록 취소(정당법 제44조)
const capAap = () => { GameState.current.aap = Math.min(GameState.current.aap, aapMax()); };
const admRegion = () => R_ADM.some(r => r.k === selReg) ? selReg : R_ADM[0].k; // 선거 화면에서 고른 시·도
const isPoolMember = p => poolList().some(q => q.id === p.id);
const titlesOf = p => [p.leader && '당 대표', p.dpost?.k === 'adv' && '상임고문', postName(p)].filter(Boolean).join(' | '); // 당 대표 · 고문 · 당직
const toDissent = hf => f => { if (f.fac === 0) f.fac = 2; else if (f.fac === hf) f.fac = 0; }; // 지도부가 뒤집히면 주류 → 비주류, 새 수장 계파(hf) → 주류
const ourDistricts = () => Object.keys(party('P').seatRec.d).filter(k => party('P').seatRec.d[k] > 0); // 우리 지역구 의석이 있는 시·도

const hotCab = () => CAB.find(c => c.is.includes(GameState.current.issue)); // 지금 쟁점 담당 장관
const activeFx = () => GameState.current.fx.filter(f => f.until > Clock.day);
const recentEthics = () => (GameState.current.ethics || []).filter(d => Clock.day - d < ETH_WIN);
const fundRaised = y => GameState.current.fund.year === y ? GameState.current.fund.raised : 0; // 그 해에 모은 후원금
const talentMax = () => Logic.talentCap(PlayerStanding.fame, PlayerStanding.trust, player()?.skill ?? 60, difficulty().tal);
const powerScore = () => seatTotal('P') + govCount('P') + (presidency.party === 'P' ? 10 : 0); // 의석 + 단체장 + 대통령 가점

// 선거 계산과 화면이 같이 쓰는 식
const allocPR = (c, ids, ns) => Logic.allocatePR(ids.map(id => ({ id, votes: prWeight(c, id, ns), district: id === 'P' || id === 'O' ? 0 : distSeats(id) }))); // 비례 의석 배분
const rivalIds = c => Object.keys(Election.rivals(c)).filter(id => id !== uniId(c)); // 단일화 상대를 뺀 대선 상대
const turnoutAll = t => sum(regionList.map(r => r.electors * t[r.k])) / LAW.voters; // 전국 투표율
const opsMul = r => 1 + ((region(r).ops ?? opsBase('P', r.k)) - opsBase('P', r.k)) / 100; // 단체장 직무 평가 배율
const incumbMul = (id, r) => 1 + 0.12 * (distWon(id, r.k) / r.seats); // 총선 거대 양당 현역 프리미엄
const hitMul = p => Clock.day - (p?.hit ?? -999) < 120 ? 0.88 : 1; // 피습 등 타격 뒤 120일 감점

const tierText = (t, pct) => Logic.TIERS.map((n, i) => `${n} ${pct(t[i])}%`).join(', '); // 지지층 분포 읽어주기
const supportFill = q => `color-mix(in srgb,var(--party) ${Math.round(8 + clamp(region(q).pub() / 45, 0, 1) * 82)}%,#273244)`; // 지도: 우리 지지 농도
const prepLeft = () => LAW.prepDays - Clock.day; // 창당 등록 기한까지 남은 날
const isAhead = e => e.day >= Clock.day && !GameState.current.done[e.key]; // 아직 치르지 않은 일정
const regClose = c => c.day - LAW.regDeadline[c.type]; // 후보 등록 마감일
const onCooldown = k => (GameState.current.cd[k] || 0) > Clock.day;
const cdTurns = k => Math.ceil((GameState.current.cd[k] - Clock.day) / TURN); // 다시 할 수 있기까지 남은 턴

const pactOn = id => GameState.current.pacts[id] > Clock.day; // 법안 공조 중
const natEntries = out => [...(out.dist || []), ...(out.pr || [])]; // 총선 등록 후보(지역구 + 비례)
const talkTotal = m => m.talkN ?? m.talk?.length ?? 0; // 면담 횟수

const bySway = (a, b) => sway(b) - sway(a); // 당내 영향력 높은 순
const byCandScore = (a, b) => Logic.candScore(b) - Logic.candScore(a); // 후보 점수 높은 순
const isFacHead = p => p.fac && facHead(p.fac) === p; // 계파 수장
const rDissident = id => rHead(id, 2) || rHead(id, 1); // 다른 당의 비주류 대표(없으면 소장파 대표)

// 난이도(Logic.DIFF): 배후 세력이 기준. 지출은 모두 소모 비용 배율을 받음(벌금·추징은 판결 쪽에서 나쁜 효과 배율, 보조금 용도지정은 법정 배분이라 그대로)
const difficulty = () => Logic.DIFF[GameState.current?.diff] || Logic.DIFF.shadow;

function distWon(id, k) { return party(id).seatRec.d[k] || 0; } // 그 당이 그 시·도에서 가진 지역구 의석
function pubPct(k) { return region(k).pub().toFixed(0) + '%'; } // 그 지역의 우리 지지율 표시
function byRegion(v) { return Object.fromEntries(regionList.map(r => [r.k, v])); } // 시·도마다 같은 값
function regionNames(ks) { return ks.map(k => region(k).n).join('·'); }
function skillOdds(p) { return clamp(p + (player().skill - 55) / 200, 0.1, 0.92); } // 대표 역량 55 기준 성공 확률 보정
function partLapsed() { return Clock.day - GameState.current.lastPart > 3 * 365; } // 3년 넘게 선거에 안 나감
function ourTitle(p) { return `${party('P').name} ${p.name}`; }
function chiefIsFig(o, r) { return figOf(o, r.chief.id) === r.chief; }
function affName(m) { return m.party ? party(m.party).name : '무당적'; }
function clampStanding() { bump(PlayerStanding, 'trust', 0); bump(PlayerStanding, 'fame', 0); } // 신뢰·인지도를 0~100으로
function seatsOf(p) { return { dk: p.pos === 'd' ? p.k : undefined, pr: isPR(p), gk: isGovP(p) ? p.k : undefined }; } // 지역구 | 비례 | 단체장 자리
