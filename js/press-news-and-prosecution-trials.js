'use strict';
// ---------- 언론: 언론사 객체가 분류별 소식 배열을 직접 듦 ----------
// 정치 동향(언론 탭·주간 브리핑). c: hall 국회·정당 | pres 청와대 | gov 지방 정부(단체장·행정 사업) | reg 지역 소식(지역에서 터진 일·화제) | scandal 논란·의혹 대응(보도·고발·맞고소)
const WIRE_C = { hall: '국회', pres: '청와대', gov: '지방 정부', reg: '지역', scandal: '논란·의혹' };
const NEWS_CAP = 140, HEAD_CAP = 110; // 언론사마다 분류별로 남기는 소식 수(옛 전체 800건·브리핑 104턴을 언론사 6곳에 나눈 몫)
// 뉴스 객체: S.outlets[].분류 배열의 원소. 저장 모양 { id, d, t, kind?, ref?, i?, a? }. 소속 분류 c는 배열이 정해 주고 저장하지 않음
//  ref: 이 소식이 다룬 법안 번호(법안이 끝나 사라져도 소식 문구가 결과를 담음) | i·a: 헤드라인의 분야·보조 분야
//  apply(): 소식이 나올 때 딸린 효과(fx)를 한 번만 실행. fx는 저장하지 않고 불러오기는 apply를 부르지 않으므로 저장→불러오기에서 효과가 되풀이되지 않음
class News {
  constructor(r, c) { const { kind, ...x } = r; Object.assign(this, x); Object.defineProperty(this, 'c', { value: c, writable: true, configurable: true }); }
  apply() { const f = this.fx; if (f) { delete this.fx; f(); } return this; }
  toJSON() { const { id, d, t, ref, i, a } = this, kind = this.constructor.KIND; return { id, d, t, ...(kind && { kind }), ...(ref != null && { ref }), ...(i && { i }), ...(a && { a }) }; }
}
class ScandalNews extends News { } // 논란·의혹 대응(분류 scandal)
class StanceNews extends News { static KIND = 'stance'; } // 다른 당 방침·입장 표명(탭에는 안 나옴)
// 옛 저장의 기조 소식은 kind가 없어 문구('당, 선거 총력 체제 돌입' 같은 POST_WIRE)로 알아봄. 저장하면 kind가 붙음
const isStance = x => x.kind === 'stance' || (!x.kind && Object.values(POST_WIRE).some(p => x.t.endsWith(`, ${p}`)));
const newsOf = (x, c) => x instanceof News ? x : new (c === 'scandal' ? ScandalNews : c === 'hall' && isStance(x) ? StanceNews : News)(x, c);
// 언론사 객체: 이름과 분류별 소식 배열(hall·pres·gov·reg·scandal)·헤드라인(head). 지역 소식은 지역 객체(region(k).news)에 있고 press가 함께 다룸
class Outlet {
  constructor(name) { this.name = name; for (const c of [...SaveFormat.PRESS_C, 'head']) this[c] = []; }
  static from(r) {
    const o = new Outlet(r.name);
    for (const c of [...SaveFormat.PRESS_C, 'head']) for (const x of Array.isArray(r[c]) ? r[c] : []) if (x && typeof x === 'object' && Number.isFinite(x.id) && Number.isFinite(x.d) && typeof x.t === 'string') o[c].push(newsOf(x, c));
    return o;
  }
  toJSON() { const { name, hall, pres, gov, reg, scandal, head } = this; return { name, hall, pres, gov, reg, scandal, head }; }
}
// 언론 래퍼: 소식을 내고(report) 모아 보고(list·items·find·heads·headWeeks) 호출부는 이것만 앎. 언론사는 문구로 정해(난수를 안 씀) 소식 한 건이 난수 흐름을 바꾸지 않음
const press = {
  outlet(t) { return GameState.current.outlets[SaveFormat.outletIdx(t)]; },
  // c: hall | pres | gov | reg | scandal | head(헤드라인, x.outlet 필수) | local(지역 소식: x.k 지역, x.iss 실제 문제, x.v 화제). x.ref 법안 번호, x.fx 딸린 효과(나올 때 한 번)
  report(c, t, x = {}) {
    if (c === 'local') { // 지역 소식은 지역 객체 안(region(k).news)에 둠. 현안 지정·해결 상태가 그 소식 객체에 있음
      const { k, iss, v } = x, n = { id: ++GameState.current.seq, d: Clock.day, k, t, n: 1 };
      if (iss) { n.r = 1; n.until = iss.until; if (iss.pj) n.pj = iss.pj; if (iss.bad) n.bad = iss.bad; }
      if (v) n.v = 1;
      pushRegionNews(k, n); return n;
    }
    const n = newsOf({ id: ++GameState.current.seq, d: Clock.day, t, ...(x.stance && { kind: 'stance' }), ...(x.ref != null && { ref: x.ref }), ...(x.i && { i: x.i }), ...(x.a && { a: x.a }) }, c);
    if (x.fx) Object.defineProperty(n, 'fx', { value: x.fx, configurable: true });
    n.apply();
    const box = (x.outlet || press.outlet(t))[c];
    box.push(n); while (box.length > (c === 'head' ? HEAD_CAP : NEWS_CAP)) box.shift();
    return n;
  },
  list(c) { return GameState.current.outlets.flatMap(o => o[c]).filter(n => !(n instanceof StanceNews)).sort((p, q) => p.d - q.d || p.id - q.id); }, // 분류 하나(날짜·번호 순, 기조 뉴스 제외)
  all() { return GameState.current.outlets.flatMap(o => SaveFormat.PRESS_C.flatMap(c => o[c])).sort((p, q) => p.d - q.d || p.id - q.id); }, // 헤드라인을 뺀 모든 소식(기조 뉴스 포함)
  items() { return press.all().filter(n => !(n instanceof StanceNews)); }, // 탭·브리핑에 나오는 소식(기조 뉴스는 안 나옴)
  find(id) { for (const o of GameState.current.outlets) for (const c of [...SaveFormat.PRESS_C, 'head']) { const n = o[c].find(x => x.id === id); if (n) return n; } return allNews().find(x => x.id === id); }, // 언론사 소식 → 지역 소식 순
  // 헤드라인 {s 언론사, h 제목, i?, a?}: 날짜 d의 것(안 주면 가장 최근 것 = 이번 주). 만든 순서대로
  heads(d) {
    const hs = GameState.current.outlets.flatMap(o => o.head.map(n => [o, n])), day = d ?? Math.max(-1, ...hs.map(([, n]) => n.d));
    return hs.filter(([, n]) => n.d === day).sort((p, q) => p[1].id - q[1].id).map(([o, n]) => ({ s: o.name, h: n.t, ...(n.i && { i: n.i }), ...(n.a && { a: n.a }) }));
  },
  headWeeks(wk) { const W = {}; for (const d of new Set(GameState.current.outlets.flatMap(o => o.head.map(n => n.d)))) (W[wk(d)] ??= []).push(...press.heads(d)); return W; }, // 턴 번호 → 그 턴의 헤드라인
};
const wire = (t, c = 'hall') => { press.report(c, t); };

// ---------- 뉴스 ----------
const shuffle = a => a.map(x => [random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
// 보조 분야: 헤드라인 원문 → 함께 맞는 분야. 정책·법안의 '여론과 동떨어짐'(stray) 판정만 피하고 쟁점 보너스는 없음
const ALSO = {
  '{r} 신도시 교통대책 지연에 입주민 반발': ['region'], '{r} 대학 신입생 미달 속출, 지방대 위기': ['region'], '출생률 0.7명대, 학교 통폐합 가속': ['region', 'welfare'],
  '{r} 산업단지 공장 가동률 역대 최저': ['region'], '{r} 접경지역 주민들 "불안해서 못 살겠다"': ['region'], '석탄발전소 폐쇄 일정 두고 지역 갈등': ['region'],
  '응급실 찾아 헤매다 환자 숨져… 의료 공백 논란': ['region'], '{r} 기업들 "규제 때문에 공장 못 짓는다"': ['region'],
  '청년 체감실업률 20% 육박, "취업 포기" 늘어': ['youth'], '일도 구직도 "그냥 쉬었음" 청년 40만 명': ['econ'], '지역 청년 유출 가속, "일자리가 없다"': ['youth', 'econ'],
  '맞벌이 부부 "아이 맡길 곳이 없다"': ['youth'], '공시가격 인상에 보유세 부담 논란': ['tax'], '상속세 부담에 가업 승계 포기 속출': ['econ'],
  '법인세율 OECD 상위권… 해외 이전 기업 늘어': ['econ'], '신산업 규제 샌드박스 신청 1년째 표류': ['econ'], '탄소국경세 시행 임박, 수출기업 비상': ['econ', 'tax'],
  '해외 해킹조직, 국가기관 전산망 공격 시도': ['order'], '마약 사범 역대 최다, 10대까지 번져': ['youth'],
};
function makeNews() {
  // 특정 지역 헤드라인({r} 자리 지역, 또는 지역 이름으로 시작)은 지방 정부 탭 지역 소식에도 올림
  const fill = h => { let k = null;
    const t = h.replace(/\{r\}/g, () => { const r = pick(regionList.filter(x => x.allows(h))); k = r.k; return r.n; }).replace(/\{p\} 대통령/g, presidency.title()).replace(/\{a\}/g, party('A').name).replace(/\{b\}/g, party('B').name);
    return { t, k: k || (regionList.find(r => t.startsWith(r.n + ' ')) || {}).k }; };
  const hot = shuffle(NEWS[GameState.current.issue]).slice(0, random() < 0.4 ? 3 : 2).map(h => [h, GameState.current.issue]);
  const cold = shuffle(ISSUES.filter(i => i.k !== GameState.current.issue)).slice(0, 2).map(i => [pick(NEWS[i.k]), i.k]);
  // i: 헤드라인 분야(정책 발표 '뜬금없음' 판정)
  for (const [h, i] of shuffle([...hot, ...cold, [pick(NEWS.misc)]])) { const { t, k } = fill(h), o = pick(GameState.current.outlets); if (k) rnews(k, `${t} (${o.name})`); press.report('head', t, { outlet: o, i, a: ALSO[h] }); }
}
const newsList = (ns = press.heads()) => ns.length ? `<ul class="news">${ns.map(n => `<li><span>${escapeHtml(n.s)}</span>${escapeHtml(n.h)}</li>`).join('')}</ul>` : '<p class="empty">아직 뉴스가 없습니다.</p>';

// ---------- 수사·재판 (검찰 → 법원) ----------
const later = (days, q) => GameState.current.later.push({ d: Clock.day + Math.round(days), q });
// 저장 기록 → 클래스 인스턴스(남이 만든 파일이 getter·메서드 이름 칸을 갖고 있어도 덮어쓰지 않음)
const build = (cls, r) => Object.assign(new cls(), Object.fromEntries(Object.entries(r).filter(([k]) => !(k in cls.prototype))));
// 사건 객체: S.cases 원소가 상태(id·d·t·guilty·pen·mine·target·acc·stage·ev …)를 직접 듦. 종류마다 step(한 단계 진행)이 다름
// 종류는 저장에 kind로 남고(acc·smear·suit·probe) 불러올 때 Case.from이 클래스를 고름: 우리가 고발(AccCase) | 허위사실 고소(SmearCase) | 그 밖에 우리가 고소(SuitCase) | 피고발(ProbeCase)
// 고발 대상: acc.person(Person 참조, 저장은 uid) | acc.party(정당 참조, 저장은 정당 번호) | acc.pres(대통령이면 presidency, 저장은 true). 이름·직책 스냅숏 name·role은 병행 보존. 같은 대상인지는 subject로 봄
class Case {
  static from(rec) { const { kind, ...r } = rec; return build(Object.hasOwn(CASE_KINDS, kind) ? CASE_KINDS[kind] : r.acc ? AccCase : r.smear ? SmearCase : r.mine ? SuitCase : ProbeCase, r); }
  get label() { return '고소'; } // 법원 탭 구분(종결 내역에도 남음)
  get steps() { return ['고소 접수', '검찰 수사 중', '기소 여부 결정']; } // 법원 탭 진행 단계. cur: 지금 단계 번호
  get cur() { return 1; }
  close() { GameState.current.cases = GameState.current.cases.filter(x => x !== this); }
  wait(a, b) { later(randomBetween(a, b), { ev: 'case', id: this.id }); } // a~b일 뒤 다음 단계
  get subject() { const a = this.acc; return a && (a.person ?? a.party ?? (a.pres ? presidency : undefined)); } // 고발 대상(인물 | 정당 | 대통령 자리)
  toJSON() {
    const r = { kind: this.kind, ...this }, a = this.acc; // 참조는 저장에서 uid·정당 번호·true로
    if (r.pen?.person instanceof Person) r.pen = { ...r.pen, person: r.pen.person.id };
    if (a && typeof a === 'object') r.acc = { ...a, ...(a.person instanceof Person && { person: a.person.id }), ...(a.party instanceof Party && { party: a.party.id }), ...('pres' in a && { pres: !!a.pres }) };
    return r;
  }
}
class SuitCase extends Case { // 우리가 낸 고소·고발
  get kind() { return 'suit'; }
  step() {
    const c = this;
    this.close();
    const ok = succeeds(c.ev); // 우리가 낸 고소·고발: 난이도 성공 판정
    if (ok) { PlayerStanding.trust += 1; PlayerStanding.fame += 1; if (c.target) { party(c.target).rw -= 4; trustAll(c.target, -3); if (c.bf) amBf(c.bf, c.target, 1); } }
    else if (c.target) PlayerStanding.trust -= 1.5;
    return info(ok ? '고소·고발 사건 기소' : '고소·고발 사건 불기소', ok ? `검찰이 '${c.t}' 사건 피고소인을 재판에 넘겼습니다.` : `검찰이 '${c.t}' 사건을 증거 불충분으로 불기소했습니다.${c.target ? ' 무리한 고발이었다는 비판이 나옵니다.' : ''}`, !ok);
  }
}
class SmearCase extends SuitCase { // 허위사실 고소: 법원 탭에 '재판 중'으로 보이다 판결
  get kind() { return 'smear'; }
  get steps() { return ['고소 접수', '재판 중', '판결']; }
  step() { this.close(); return XEV.smearCourt(this.smear); }
}
class AccCase extends Case { // 고발장으로 연 사건
  get kind() { return 'acc'; } get label() { return '고발'; }
  get steps() { return ['고발 접수', this.stage ? '검찰 기소' : '검찰 수사 중', '재판 중', '최종 선고']; }
  get cur() { return this.stage ? 2 : 1; }
  // 결과에 따른 여론: 상대 당이면 신뢰 격차만큼 세기가 달라짐(atkMul·gapHit). 우리 당 사람이면 자정 노력과 의혹 확인이 엇갈림
  step() {
    const thisCase = this;
    const accusation = thisCase.acc, targetId = thisCase.target, riv = TR_IDS.includes(targetId), own = targetId === 'P', attackFactor = riv ? atkMul(targetId) : 1, accusedPerson = accusation.person instanceof Person ? accusation.person : null, accusedFigure = accusedPerson?.box === 'figs' ? accusedPerson : null, chargeMix = chMix([accusation.ch].flat()), who = `${accusation.role} ${accusation.name}`;
    const govK = accusedFigure && accusedFigure.pos === 'gov' && region(accusedFigure).chief === accusedFigure ? accusedFigure.k : null;
    const hit = (tr, rw) => { if (riv) { trustAll(targetId, tr * attackFactor); party(targetId).rw += rw * attackFactor; } if (govK) rgovAdd(govK, tr * 2); };
    if (!thisCase.stage) {
      if (own ? random() >= thisCase.ev : !succeeds(thisCase.ev)) { // 다른 사람을 고발했으면 난이도 성공 판정
        this.close();
        if (own) PlayerStanding.trust -= 1; else { PlayerStanding.trust -= 1.5 * (riv ? gapHit(targetId) : 1); GameState.current.buzz -= 0.5; hit(1, 0.5); }
        // 근거 없는 고발이었으면 상대가 무고로 맞고소할 수 있음(형법 제156조)
        if (!thisCase.guilty && !own && random() < 0.3) later(randomBetween(4, 10), { ev: 'mugo', name: accusation.name, party: targetId });
        return info('고발 사건 불기소', `검찰이 ${who}의 '${chargeMix.n}' 혐의를 ${thisCase.guilty ? '증거 불충분으로' : '혐의 없음으로'} 불기소했습니다. ${own ? '"내부 총질"이었다는 말이 나옵니다.' : '"무리한 정치 고발"이라는 비판이 나옵니다.'}`, true);
      }
      if (accusedFigure) { accusedFigure.hit = Clock.day; (accusedFigure.news ??= []).push({ d: Clock.day, t: `${accusation.name}, ${chargeMix.n} 혐의 ${accusation.pres ? '수사 결과 발표' : '기소'}`, k: chargeMix.inc[0] }); }
      wire(`검찰, ${who} '${chargeMix.n}' 혐의 ${accusation.pres ? '수사 결과 발표… 재직 중이라 기소는 임기 뒤로' : '기소'}`);
      if (accusation.pres) { // 헌법 제84조: 대통령은 내란·외환 말고는 재직 중 형사 소추를 받지 않음 → 수사 결과만 공개되고 퇴임 뒤로(presidency.end)
        this.close();
        if (presidency.name === accusation.name) (presidency.sus ??= []).push(chargeMix.n);
        if (own) { PlayerStanding.trust -= 3; GameState.current.buzz -= 2; } else { hit(-3, -2.5); PlayerStanding.trust += 1; GameState.current.buzz += 1; }
        return info('대통령 수사 결과 발표', `검찰이 ${who}의 '${chargeMix.n}' 혐의를 상당 부분 확인했다고 발표했습니다. 대통령은 재직 중 형사 소추를 받지 않아(헌법 제84조) 기소는 임기 뒤로 미뤄졌지만, ${own ? '우리 당 정부에 큰 타격입니다' : `${partyName(targetId)}에 큰 타격입니다`}.`, own);
      }
      thisCase.stage = 1; this.wait(10, 21);
      if (own) { PlayerStanding.trust -= 1.5; GameState.current.buzz -= 1.5; } else { hit(-2.5, -1.5); PlayerStanding.trust += 1; PlayerStanding.fame += 1; GameState.current.buzz += 1; }
      return info('고발 사건 기소', `검찰이 ${who}을(를) '${chargeMix.n}' 혐의로 재판에 넘겼습니다(${chargeMix.law}). 선고까지 몇 주 걸립니다.${own ? ' 우리 당 사람이라 타격이 있지만 "제 식구 감싸기는 안 한다"는 평도 나옵니다.' : ''}`, own);
    }
    this.close(); // ponytail: 한 번의 재판으로 끝. 확정 전엔 무죄추정(헌법 제27조 제4항)이라 직은 유지. 항소·당선무효가 필요해지면 stage를 늘릴 것
    if ((own ? random() < (thisCase.guilty ? 0.8 : 0.2) : succeeds(thisCase.guilty ? 0.8 : 0.2))) {
      const tag = `${chargeMix.n}(유죄, 항소 중)`, p = accusedPerson?.box === 'pool' ? accusedPerson : null;
      if (accusedFigure) accusedFigure.rec.push(tag);
      if (p) { p.rec.push(tag); p.integ = clamp(p.integ - 15, 0, 100); }
      if (own) { PlayerStanding.trust -= 2; GameState.current.buzz -= 2; } else { hit(-4, -2.5); PlayerStanding.trust += 1.5; GameState.current.buzz += 1; }
      wire(`법원, ${who} '${chargeMix.n}' 유죄`);
      const mpF = accusedFigure && (accusedFigure.pos === 'd' || accusedFigure.pos === 'pr'), mpP = p && isMP(p);
      if (mpF || mpP) later(randomBetween(120, 240), { ev: 'caseFinal', ...(mpF && { person: accusedFigure }), ...(mpP && { person: p }), n: accusation.name, ch: chargeMix.n, tag }); // 항소·상고 끝에 확정
      return info('판결: 유죄', `법원이 ${who}의 '${chargeMix.n}' 혐의를 유죄로 판단했습니다. 판결이 확정되기 전까지는 직을 유지합니다.`, own);
    }
    if (own) PlayerStanding.trust -= 1; else { PlayerStanding.trust -= 2 * (riv ? gapHit(targetId) : 1); hit(1.5, 0.5); }
    wire(`법원, ${who} '${chargeMix.n}' 무죄`);
    return info('판결: 무죄', `법원이 ${who}의 '${chargeMix.n}' 혐의에 무죄를 선고했습니다. ${own ? '당이 제 사람을 무리하게 몰아세웠다는 비판이 나옵니다.' : '고발한 우리 당이 역풍을 맞았습니다.'}`, true);
  }
}
class ProbeCase extends Case { // 우리가 고발당함: 수사 착수 → 처분 → 판결
  get kind() { return 'probe'; } get label() { return '당 수사'; }
  get steps() { return [this.stage ? '수사 착수' : '수사 착수 대기', this.stage === 1 ? '검찰 수사 중' : '검찰 수사', this.stage === 2 ? '재판 중' : '기소·재판', '최종 선고']; }
  get cur() { return this.stage; }
  step() {
    const c = this;
    if (c.stage === 0) {
      PlayerStanding.trust -= 2; PlayerStanding.fame += 1; c.stage = 1; this.wait(7, 14);
      return showEvent({ title: '검찰 수사 착수', body: () => `검찰이 <b>${escapeHtml(c.t)}</b> 의혹으로 ${pick(['당사를 압수수색했습니다', '당직자들을 줄소환했습니다', '당 계좌 추적에 나섰습니다'])}. 몇 주 안에 기소 여부가 결정됩니다.`,
        ch: [{ t: '성실히 조사받는다', s: '협조하면 형량이 줄어듭니다', run: () => { c.ev += c.guilty ? 0.05 : -0.12; c.coop = true; return '검찰 조사에 성실히 응하겠다고 밝혔습니다.'; } },
          { t: '대형 로펌 변호인단을 꾸린다', s: '비용 1억', run: () => { spend(1e8, '법률 비용'); c.ev -= 0.15; return '검사 출신 변호사들로 변호인단을 꾸렸습니다.'; } },
          { t: '"정치 탄압"이라며 맞선다', s: '지지층 결집', run: () => { PlayerStanding.fame += 2; PlayerStanding.trust += presidency.party === 'P' ? -4 : 0.5; return presidency.party === 'P' ? '여당이 탄압을 외치자 여론이 싸늘합니다.' : '지지층은 결집했지만 중도층 시선은 차갑습니다.'; } },
          { t: '관련 자료를 정리한다', s: '하드디스크 교체, 장부 파쇄', run: () => { if (dHit(0.35)) { c.ev += 0.25; PlayerStanding.trust -= 6; c.pen = { ...c.pen, money: (c.pen.money || 0) * 1.3 }; return '증거인멸 정황이 포착됐습니다. 수사가 더 거세졌습니다.'; } c.ev -= 0.3; return '흔적이 깨끗이 사라졌습니다.'; } }] });
    }
    if (c.stage === 1) {
      if (!dHit(c.ev)) { this.close(); if (!c.guilty) PlayerStanding.trust += 2; return info('검찰 처분: 불기소', c.guilty ? `'${c.t}' 사건이 증거 불충분으로 불기소 처분됐습니다.` : `'${c.t}' 의혹에 무혐의 처분이 나왔습니다. 결백이 확인됐습니다.`, false); }
      PlayerStanding.trust -= 3; c.stage = 2; this.wait(10, 21);
      return showEvent({ title: '검찰, 기소 결정', body: () => `검찰이 <b>${escapeHtml(c.t)}</b> 혐의로 관계자들을 재판에 넘겼습니다. 선고까지 몇 주가 걸립니다.`,
        ch: [{ t: '무죄를 다툰다', run: () => '법정에서 끝까지 다투기로 했습니다.' },
          { t: '혐의를 인정하고 선처를 구한다', s: '유죄는 확정, 형량은 절반', run: () => { c.ev = 1; c.plea = true; PlayerStanding.trust += 1; return '혐의를 인정하고 국민께 사과했습니다.'; } },
          { t: '변호인단을 보강한다', s: '비용 1억', run: () => { spend(1e8, '법률 비용'); c.ev -= 0.12; return '변호인단을 보강했습니다.'; } }] });
    }
    this.close(); // ponytail: 한 번의 재판으로 확정. 항소·상고가 필요해지면 stage를 늘릴 것
    if (c.plea || dHit(c.ev)) { // 혐의를 인정했으면 유죄 확정(c.ev = 1)
      const m = (c.coop ? 0.7 : 1) * (c.plea ? 0.5 : 1), pen = { ...c.pen, money: (c.pen.money || 0) * m * difficulty().bad, trust: (c.pen.trust || 0) * m };
      const lost = applyPen(pen);
      return info('판결: 유죄', `법원이 '${c.t}' 혐의를 유죄로 판단했습니다. ${c.pen.note}.${lost ? ` 의석 ${lost}석 상실.` : ''} (벌금·추징 ${formatWon(Math.abs(pen.money))}, 신뢰 ${pen.trust.toFixed(1)})`, true);
    }
    PlayerStanding.trust += 3; PlayerStanding.fame += 1;
    return info('판결: 무죄', `법원이 '${c.t}' 혐의에 무죄를 선고했습니다.`, false);
  }
}
const CASE_KINDS = { acc: AccCase, smear: SmearCase, suit: SuitCase, probe: ProbeCase };
// 법원: 수사·재판 사건(S.cases)과 고발. 상태는 S에 그대로 두고 여기선 다루기만 함(화면·창은 pCourt·accuseModal)
// 저장에 남는 예약 이벤트 이름(case·caseFinal·mugo)은 그대로. 헌법재판소 탄핵 결정(XEV.court)은 청와대(presidency.ruleImpeach)
const dirPerson = t => t.ref instanceof Person ? t.ref : t.grp === 'pres' ? presidency.person : undefined; // 고발 창 한 줄(t)이 가리키는 인물(명부·우리 인재·대통령 본인). 정당·단체장(인재풀 밖)·원외 줄은 없음
class Court {
  // guilty: 실제로 한 일인지. mine: 우리가 고소·고발한 사건
  open({ t, guilty, pen, mine, target, acc, bf }) { // bf: 다른 당 공세를 되받아친 사건이면 그 공세 종류(기소되면 공세 기억에 역풍으로 남음)
    const c = Object.assign(new (acc ? AccCase : mine ? SuitCase : ProbeCase)(), { id: ++GameState.current.seq, d: Clock.day, t, guilty, pen, mine, target, acc, bf, stage: 0, ev: mine ? (guilty ? randomBetween(0.4, 0.75) : randomBetween(0.03, 0.12)) : guilty ? randomBetween(0.55, 0.85) : randomBetween(0.08, 0.3) });
    GameState.current.cases.push(c);
    if (mine) c.wait(7, 14); else GameState.current.queue.push({ ev: 'case', id: c.id });
    return c;
  }
  // 허위사실 고소(조작·비방 대응): 처음부터 재판 단계, 30~60일 뒤 판결
  openSmear(title, hit) {
    const c = Object.assign(new SmearCase(), { id: ++GameState.current.seq, d: Clock.day, t: `'${title}' 허위사실 고소`, mine: true, stage: 1, smear: { hit, t: title } });
    GameState.current.cases.push(c); c.wait(30, 60);
  }
  // 사건 한 단계 진행. 끝난 사건(불기소·판결)은 법원 탭 수사 내역에 남김(최근 30건)
  run(id) {
    const c = GameState.current.cases.find(x => x.id === id); if (!c) return;
    c.ev = clamp(c.ev, 0.02, 1);
    infoT = null; const r = c.step();
    if (!GameState.current.cases.includes(c)) { pushCap(GameState.current.caseLog ??= [], { t: c.t, k: c.label, d: c.d, end: Clock.day, res: infoT?.title || '종결', bad: !!infoT?.bad }, 30); }
    return r;
  }
  // 대상: 현직 국회의원·광역단체장(모든 당) | 대통령 | 원외 인사 | 등록을 마친 이번 선거 후보(사퇴·단일화로 내려오면 '후보'로는 못 고름)
  // t: { key, name, party, role, grp, fid | pid, integ }
  targets() {
    const out = [], candF = new Map(), candP = new Map();
    for (const c of Calendar.camps()) {
      if (Clock.day <= c.day - LAW.regDeadline[c.type] || Clock.day >= c.day) continue; // 후보자 등록 마감 뒤 ~ 선거일 전
      for (const [key, s] of Election.slots(c)) for (const id in s) {
        if (!rvOut(s[id])) continue;
        candF.set(s[id].person?.id, `${c.name} ${region(raceReg(c, key)).n} 후보`);
      }
      for (const [id, x] of Object.entries(Election.rivals(c) || {})) if (x.person && id !== uniId(c)) candF.set(x.person.id, `${c.name} 후보`);
      for (const a of Object.values(Election.lists(c))) a.forEach(s => { if (rvOut(s)) candF.set(s.person?.id, `${c.name} 비례 후보`); });
      for (const x of Election.mine(c)) candP.set(x.person?.id, `${c.name} 후보`);
    }
    for (const f of figList()) {
      const cr = candF.get(f.id), role = f.pos === 'gov' ? region(f).title : f.pos === 'pr' ? '비례대표 국회의원' : f.pos === 'd' ? `${region(f).n} 지역구 국회의원` : '';
      if (role || cr) out.push({ key: 'f' + f.id, name: f.name, party: f.party, role: [role, cr].filter(Boolean).join(' | '), grp: cr ? 'cand' : f.pos === 'gov' ? 'gov' : 'mp', ref: f, integ: f.integ });
    }
    for (const p of poolList()) {
      const cr = candP.get(p.id), role = isMP(p) || isGovP(p) ? roleText(p) : '';
      if (role || cr) out.push({ key: 'p' + p.id, name: p.name, party: 'P', role: [role, cr].filter(Boolean).join(' | '), grp: cr ? 'cand' : isGovP(p) ? 'gov' : 'mp', ref: p, integ: p.integ });
    }
    for (const r of regionList) { const g = region(r).chief; if (g?.box === 'govs') out.push({ key: 'g' + r.k, name: g.name, party: 'P', role: r.title, grp: 'gov', ref: g }); } // 인재풀 밖 우리 당 지사
    const P = presidency; if (P.name) out.push({ key: 'pres', name: P.name, party: P.party, role: P.acting ? '대통령 권한대행' : '대통령', grp: 'pres', person: P.person, ref: presidency });
    for (const id of TR_IDS) out.push({ key: 'y' + id, name: partyName(id), party: id, role: '정당', grp: 'pty', ref: party(id) }); // 당 차원 소문은 정당 자체를 고발
    for (const m of outList()) out.push({ key: 'o' + m.id, name: m.name, party: m.party || 'O', role: m.title, grp: 'out', ref: m, integ: m.integ });
    return out;
  }
  // 이미 고발한 얘기(x.acc)는 빼고 보여 줌
  // 이미 터졌거나(현실이 됨) 처리돼 S.inc에서 사라진 사건 얘기도 뺌
  hints(t) {
    return talkers().flatMap(m => (m.talk || []).filter(x => x.ref && !x.acc && !x.hit && (x.iid == null || GameState.current.inc.some(i => i.id === x.iid)) && ((
      dirPerson(t) && x.ref.person === dirPerson(t)
    ) || (x.ref.ik === 'party' && t.grp === 'pty' && x.ref.party === t.party))).map(x => ({ ...x, who: m.name, wm: m, pty: x.ref.ik === 'party' }))); // pty: 그 사람 얘기가 아닌 당 소문
  }
  isOpen(t) { return GameState.current.cases.some(c => c.acc && c.subject === t.ref); } // 같은 대상(인물·정당·대통령)을 이미 수사 중인지
  accuse(t, ks) {
    const ch = chMix(ks);
    spend(ACT.accuse.c(), '법률 비용'); GameState.current.ap--; GameState.current.cd.accuse = Clock.day + ACT.accuse.cd;
    // 진위: 아직 보도 안 된 그 사람 사건 | 이미 보도된 그 사람 의혹 | 그 당 차원 루머(현역 의원이면 40% 연루) | 그 밖엔 청렴도만큼
    const f = figureById(t.ref), inc = GameState.current.inc.find(x => ch.inc.includes(x.k) && dirPerson(t) && x.person === dirPerson(t));
    const pinc = ch.rum.length && t.grp === 'pty' && GameState.current.inc.find(x => x.k === 'party' && x.party === t.party && ch.rum.some(r => r.test(x.d)));
    const real = !!inc || !!pinc || !!f?.news?.some(n => ch.inc.includes(n.k)) || random() < (100 - (t.integ ?? 55)) / 100 * 0.2;
    GameState.current.inc = GameState.current.inc.filter(x => x !== inc && x !== pinc); // 고발로 드러났으니 따로 보도되지 않음
    for (const h of this.hints(t)) if (ch.k.includes(refCharge(h.ref)?.k)) talkers().flatMap(m => m.talk || []).forEach(x => { if (x.id === h.id) x.acc = 1; }); // 이 죄목으로 고발한 얘기(그 사람 얘기·당 차원 소문)는 다시 추천하지 않음
    const pres = t.grp === 'pres', c = this.open({ t: `${t.name} ${ch.n}`, guilty: real, mine: true, target: t.party, acc: { name: t.name, role: t.role, ch: ch.k, ...(t.ref instanceof Person ? { person: t.ref } : { ...(alive(t.person) && { person: t.person }), ...(t.ref instanceof Party && { party: t.ref }) }), pres: pres && presidency } });
    if (pres) c.ev *= 0.7; // 살아 있는 권력 수사는 더 조심스러움
    press.report('scandal', `${party('P').name}, ${t.role} ${t.name} '${ch.n}' 혐의로 검찰 고발`, { fx: () => { if (party(t.party)?.rel !== undefined) relAdd(t.party, -10, `${t.name} 고발`); } });
    const msg = `${t.grp === 'pty' ? t.name : (!t.party || party(t.party).label + ' 소속') + ` ${t.role} ${t.name}`}을(를) '${ch.n}' 혐의로 고발했습니다. 검찰 처분은 몇 주 뒤 나옵니다.`;
    addLog(msg); ScreenRequests.toast(msg); ScreenRequests.sfx('ok'); ScreenRequests.renderAll();
  }
  // 숨긴 일 하나를 수사로 넘김(국정감사·내부 제보·고발)
  exposeRisk(k = pick(GameState.current.risks)) { if (!k) return null; GameState.current.risks = GameState.current.risks.filter(x => x !== k); return this.open({ t: k.label, guilty: true, pen: k.pen }); }
}
const court = new Court();
let infoWho = null; // 다음 info 창에 프로필을 같이 띄울 인물('p'+id 우리 당 | 'f'+id 명부 | 'pres' 대통령). 대화 내역엔 안 남김
// 대화 중 언급된 인물의 간단 프로필(얼굴을 누르면 전체 프로필)
function whoCard(key) {
  const pres = key === 'pres', own = key[0] === 'p' && !pres, p = pres ? presidency : own ? person(key.slice(1)) : figureById(+key.slice(1)); if (!p?.name) return '';
  const c = own ? party('P').color : party(p.party).faceColor;
  const aff = pres ? `${partyName(p.party)} | 대통령${p.acting ? ' 권한대행' : ''}` : own ? [party('P').name, p.leader ? '당 대표' : roleLabel(p), unityOn() && p.fac != null && FACS[p.fac]].filter(Boolean).join(' | ') : `${figParty(p)} | ${figPos(p)}`;
  return `<div class="card" style="margin-top:14px;padding:12px"><div class="who" style="margin-bottom:10px">${pres ? face(p, c) : faceBtn(key, p, c)}<div><b>${escapeHtml(p.name)}</b><div class="small muted">${escapeHtml(aff)}</div></div></div>${statBars(p, false, own, own ? sway(p) : rivSw(p))}</div>`;
}
let infoT = null; // 마지막 info 제목·좋고 나쁨(사건 결과를 수사 내역에 남기는 데 씀)
function info(title, text, bad) {
  infoT = { title, bad };
  PlayerStanding.trust = clamp(PlayerStanding.trust, 0, 100); PlayerStanding.fame = clamp(PlayerStanding.fame, 0, 100);
  addLog(`[${title}] ${text}`, bad ? 'bad' : 'ok'); ScreenRequests.sfx(bad ? 'bad' : 'ok');
  const who = infoWho && whoCard(infoWho); infoWho = null;
  ScreenRequests.openModal({ title, img: '', html: text.split('\n\n').map((t, i) => `<p${i ? ' style="margin-top:12px"' : ''}>${escapeHtml(t)}</p>`).join('') + (who || ''), buttons: [{ t: '확인', pri: true }],
    onOpen: m => m.querySelectorAll('[data-pinfo]').forEach(b => b.onclick = () => { ScreenRequests.sfx('click'); personInfo(b.dataset.pinfo); }) }); // 빈 줄(\n\n)은 문단 나눔
}

// ---------- 퇴임 후 수사 ----------
// ---------- 고발: 누구든지 범죄가 있다고 생각하면 고발할 수 있음(형사소송법 제234조) ----------
// 그 사람에 대해 교섭 자리에서 들은 얘기(맞는지는 친분만큼). 그 당 차원 루머는 그 당 의원 몫으로도 보여 줌
// 대화를 나눈 사람들(교섭 명단에서 뺀 의원 포함)
const talkers = () => [...mpList(), ...outList(), ...poolList(), ...figList().filter(f => !f.neg && f.rel != null)];
// 영입해도 친분·대화 내역은 이어짐
// 교섭한 사람(교섭을 해 봤거나 대화 내역이 있는 사람)은 어떤 경우에도 친분·대화 내역을 지우거나 처음으로 되돌리지 않음
const talked = m => !!(m && (m.met || m.talk?.length));
// 인물 능력치 묶음: 인재풀 사람·명부 인물(fig)·교섭 의원(mp)·원외 인사 어느 모양에서든 같은 필드를 뽑음. 나이가 없으면 ageRange 안에서 무작위
const statBlock = (s, ageRange = [45, 65]) => ({ name: s.name, gender: s.gender || 'M', age: s.age || Math.round(randomBetween(...ageRange)), job: s.job, fame: s.fame, skill: s.skill, integ: s.integ, rec: [...(s.rec || [])], ban: !!s.ban, ...(s.wins && { wins: s.wins }) });
// 다른 당·원외 인물을 우리 인재풀 사람으로: 같은 Person 인스턴스를 인재풀로 옮김(번호·사건·교섭 참조 그대로). src: 능력치를 읽을 곳(기본은 그 사람). 이전 소속의 필드(교섭 neg·loyalty 등)는 지워지고 extra만 이어 감
const joinPool = (p, extra, ageRange, src = p) => recast(GameState.current, p, 'pool', { ...statBlock(src, ageRange), party: 'P', pos: 'pool', ...extra });
const talkKeep = m => talked(m) ? { rel: m.rel ?? 0, talk: m.talk || [], talkN: m.talkN ?? m.talk?.length ?? 0, met: 1 } : {};
// 직을 잃은 교섭 상대 → 원외 인사('전 ○○', 교섭 명단에). 친분·대화 내역은 그대로
const outShape = (o, m, kind) => ({ name: m.name, gender: m.gender, k: m.k, job: m.job, fame: m.fame, skill: m.skill, integ: m.integ, rec: m.rec, ban: m.ban, ...Object.fromEntries(TALK_KEYS.filter(k => m[k] !== undefined).map(k => [k, m[k]])),
  pos: 'out', kind, title: OUT_KIND[kind].title, neg: 1, party: m.party === 'O' ? null : m.party, ideo: m.party && m.party !== 'O' ? party(m.party).ideo : 0, act: o.day });
// 고발 대상·죄목 고르기. 대상마다 교섭 자리에서 들은 얘기를 보여 주고, 들은 얘기가 가리키는 죄목을 먼저 골라 둠
let accSt = null; // 발언자 정보를 보고 돌아와도 고르던 대상·죄목을 이어 감
const accKey = m => outList().includes(m) ? 'o' + m.id : poolList().includes(m) ? 'p' + m.id : (m.neg ? 'm' : 'f') + m.id;
function accuseModal(keep) {
  const targets = court.targets(), GROUP_LABELS = [['mp', '국회의원'], ['gov', '광역단체장'], ['pres', '대통령'], ['out', '원외 인사'], ['pty', '정당'], ['cand', '등록 후보']], viewState = keep && accSt ? accSt : { g: 'mp', key: '', ch: null }; accSt = viewState;
  ScreenRequests.openModal({ title: '고발장 제출', wide: 'x', html: '<div data-acc></div>',
    onOpen: modal => {
      modal.querySelector('h2').insertAdjacentHTML('beforeend', '<span class="pill">형사소송법 제234조</span>');
      const box = modal.querySelector('[data-acc]');
      const draw = () => {
        const list = targets.filter(t => t.grp === viewState.g).map(t => { const hs = court.hints(t); return { ...t, hs, n: hs.length }; }).sort((x, y) => y.n - x.n || x.party.localeCompare(y.party));
        if (!list.some(t => t.key === viewState.key)) { viewState.key = list[0]?.key || ''; viewState.ch = null; }
        const entry = list.find(x => x.key === viewState.key), heads = entry?.hs || [];
        viewState.ch ??= (ks => ks.length ? ks : [CHARGES[0].k])([...new Set(heads.map(h => refCharge(h.ref)?.k).filter(Boolean))]); // 들은 얘기가 가리키는 죄목을 모두 골라 둠
        const busy = entry && court.isOpen(entry);
        const who = x => figureById(x.ref) || (alive(x.ref) && x.ref) || (alive(x.person) && x.person) || outList().find(o => 'o' + o.id === x.key) || x;
        const prof = x => `<button class="dirp${x.key === viewState.key ? ' on' : ''}" data-t="${x.key}" aria-pressed="${x.key === viewState.key}">${face(who(x), party(x.party).faceColor, 40)}<span><b>${escapeHtml(x.name)}</b><span class="small muted">${escapeHtml(party(x.party).label)} | ${escapeHtml(x.role)}</span></span>${x.n ? `<span class="pill gold">제보 ${x.n}</span>` : ''}</button>`;
        const sec = (title, xs, cls = '') => xs.length ? `<h3 class="${cls}"><span>${title}</span><span>${xs.length}명</span></h3>${xs.map(prof).join('')}` : '';
        const wpOf = h => h.wm.party || (outList().includes(h.wm) ? 'O' : null), wpN = wp => wp === 'O' ? '무소속' : wp ? partyName(wp) : party('P').name;
        const hint = h => { const wp = wpOf(h), rc = refCharge(h.ref); return `<li><button class="dirp" data-hi="${accKey(h.wm)}" aria-label="${escapeHtml(h.who)} 정보 보기">${face(h.wm, wp === 'O' ? '#64748B' : wp ? partyColor(wp) : party('P').color, 40)}<span><b>${escapeHtml(h.who)}</b><span class="small muted">${escapeHtml(wpN(wp))}</span></span></button>
          <div><div class="acctags"><span class="cdate num">${shortDate(h.d)}</span>${rc ? `<span class="pill blue">${escapeHtml(rc.n)}</span>` : ''}${h.pty ? '<span class="pill">당 차원 소문</span>' : ''}</div><p>"${escapeHtml(h.t)}"</p></div></li>`; };
        const warn = (busy && '이미 수사 중인 대상입니다.') || (!viewState.ch.length && '죄목을 고르세요.') || blockReason('accuse');
        box.innerHTML = `<div class="accm"><div class="filters chips" role="group" aria-label="대상 구분">${GROUP_LABELS.map(([k, n]) => `<button class="btn${viewState.g === k ? ' pri' : ''}" data-g="${k}" aria-pressed="${viewState.g === k}">${n} <span class="num">${targets.filter(x => x.grp === k).length}</span></button>`).join('')}</div>
          <div class="accb"><section class="accl">${sec('의심 목록 (제보 확보)', list.filter(x => x.n), 'gold')}${sec('전체 목록 (제보 없음)', list.filter(x => !x.n))}${list.length ? '' : '<p class="empty">이 구분에 고발할 수 있는 사람이 없습니다.</p>'}</section>
          <section class="accr">${entry ? `<div class="accbox acchd">${face(who(entry), party(entry.party).faceColor, 64)}<div><b>${escapeHtml(entry.name)}</b> <span class="pill"><i style="background:${partyColor(entry.party)}"></i>${escapeHtml(party(entry.party).label)}</span><div class="muted">${escapeHtml(entry.role)}</div></div>${heads.length ? `<span class="pill gold">관련 제보 ${heads.length}건</span>` : ''}</div>
            <div class="accbox"><div class="pty-row"><b>적용 죄목 선택</b><span class="small muted">복수 선택 가능 | 제보 관련 죄목 자동 선택됨</span></div>
              <div class="filters chips" role="group" aria-label="죄목">${CHARGES.map(x => `<button class="btn${viewState.ch.includes(x.k) ? ' pri' : ''}" data-ch="${x.k}" aria-pressed="${viewState.ch.includes(x.k)}" title="${x.law}">${x.n}</button>`).join('')}</div>
              ${viewState.ch.length ? `<p class="acclaw"><b>적용 법조:</b> ${escapeHtml(chMix(viewState.ch).law)}</p>` : ''}</div>
            <div class="accbox"><div class="pty-row"><b>${escapeHtml(entry.name)}에 대해 들은 얘기 (입수 제보)</b><span class="small muted">친분이 두터울수록 신빙성↑</span></div>
              ${heads.length ? `<ul class="acchs">${heads.map(hint).join('')}</ul>` : '<p class="small muted" style="margin:0">들은 얘기가 없습니다. 근거 없이 고발하면 불기소될 가능성이 높습니다.</p>'}</div>` : ''}</section></div>
          <div class="accf"><div><div class="acctags"><span class="pill gold">비용 ${formatWon(dCost(ACT.accuse.c()))}</span><span class="pill ok">행동력 1</span><span class="pill">재사용 ${Math.ceil(ACT.accuse.cd / TURN)}턴</span></div>
            <p class="small ${warn ? 'warnt' : 'muted'}">${escapeHtml(warn || `불기소·무죄 시 역풍 | 근거 없는 고발 시 무고 맞고소(형법 제156조) 위험 | 상대 당보다 신뢰가 높을수록 기소·유죄의 파장이 큼${viewState.g === 'pres' ? ' | 대통령은 재직 중 기소되지 않아(헌법 제84조) 수사 결과 발표로 끝남' : ''}`)}</p></div>
            <div class="btns"><button class="btn" data-cancel>취소</button><button class="btn pri" data-go ${!entry || busy || !viewState.ch.length || blockReason('accuse') ? 'disabled' : ''}>고발장 제출</button></div></div></div>`;
        box.querySelector('[data-cancel]').onclick = () => { ScreenRequests.sfx('click'); ScreenRequests.closeModal(); };
        box.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { viewState.g = b.dataset.g; viewState.key = ''; draw(); });
        box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { viewState.key = b.dataset.t; viewState.ch = null; draw(); });
        box.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { const k = b.dataset.ch; viewState.ch = viewState.ch.includes(k) ? viewState.ch.filter(x => x !== k) : [...viewState.ch, k]; draw(); });
        box.querySelectorAll('[data-hi]').forEach(b => b.onclick = () => { if (!b.dataset.hi) return; personInfo(b.dataset.hi); const cl = ScreenRequests.query('#modalRoot .btns .btn:last-child'); if (cl) cl.addEventListener('click', () => setTimeout(() => accuseModal(1))); });
        box.querySelector('[data-go]').onclick = () => { ScreenRequests.closeModal(); court.accuse(entry, viewState.ch); };
      };
      draw();
    } });
}

