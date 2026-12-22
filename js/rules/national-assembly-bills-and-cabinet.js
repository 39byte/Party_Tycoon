'use strict';
// ---------- 의회: 법안 발의 → 상임위 → 본회의 → 정부 이송(거부권) ----------
// 법안·정책으로 바뀐 제도의 배율(후원금·보조금·수사)
const fxMul = k => GameState.current.fx.filter(f => f.k === k && f.until > Clock.day).reduce((m, f) => m * f.m, 1);
// 의원 한 명의 [찬성, 기권] 확률(나머지는 반대). 당론이 있으면 90%는 당론을 따르고 나머지는 자기 판단(billLean)대로 = 이탈표. 표 단속(b.whip)이 따르는 비율을 올림
// 기권: 자기 판단이 당론과 어긋나면 절반은 반대표 대신 기권으로 피하고, 판단이 애매할수록(billLean 0.5 근처) 최대 15%가 기권
// 당론: 발의 당은 찬성 | 우리 당은 stance | 다른 당은 본회의 상정 때 정한 b.lines(없으면 자유투표) | 우리 법안엔 우리 당 전원 찬성
// 법안 객체: assembly.bills 원소가 상태(id·t·issue·stage·tries·next·appeal·stance·lines·whip·plob·vid …)를 직접 듦. 우리 법안(OurBill)·다른 당·정부 법안(RivalBill)이 같은 인터페이스를 다르게 구현
// 종류는 저장에 kind로 남고(our·rival) 불러올 때 Bill.from이 클래스를 고름. 다른 당 법안의 발의 의원 sponsor는 메모리에선 Person 참조, 저장에선 uid(이름 스냅숏 mp는 병행 보존)
// 당론: 발의 당은 찬성 | 우리 당은 stance | 다른 당은 본회의 상정 때 정한 b.lines(없으면 자유투표) | 우리 법안엔 우리 당 전원 찬성
class Bill {
  static from(rec) { const { kind, ...r } = rec; return build(Object.hasOwn(BILL_KINDS, kind) ? BILL_KINDS[kind] : r.by ? RivalBill : OurBill, r); }
  get actor() { return this.gov ? 'G' : this.by || 'P'; } // 기록용 발의 주체: 정부 'G' | 발의 당 | 우리 'P'
  get pill() { return byPill(this.actor); }
  record(res) { return { t: this.t, d: Clock.day, by: this.actor, gp: presidency.party, res }; } // 최근 법안·표결 기록의 공통 부분
  toJSON() { const r = { kind: this.kind, ...this }; if (this.sponsor instanceof Person) r.sponsor = this.sponsor.id; return r; }
  // 의원 한 명의 [찬성, 기권] 확률(나머지는 반대). 당론이 있으면 90%는 당론을 따르고 나머지는 자기 판단(lean)대로 = 이탈표. 표 단속(whip)이 따르는 비율을 올림
  // 기권: 자기 판단이 당론과 어긋나면 절반은 반대표 대신 기권으로 피하고, 판단이 애매할수록(lean 0.5 근처) 최대 15%가 기권
  voteProb(id) {
    const a = this.lean(id), line = this.line(id), q = 0.15 * (1 - Math.abs(2 * a - 1));
    if (line == null) return [a * (1 - q), q];
    const d = 1 - Math.min(1, 0.9 + (this.whip?.[id] || 0));
    return line ? [1 - d + d * a * (1 - q), d * (a * q + (1 - a) / 2)] : [d * a / 2, d * (a / 2 + (1 - a) * q)];
  }
}
class OurBill extends Bill { // 우리 당 발의
  get kind() { return 'our'; } get mine() { return true; } get stanceable() { return false; } // 우리 법안엔 당론 버튼이 없음
  line(id) { return id === 'P' ? 1 : this.lines?.[id] ?? null; } // 1 찬성 | 0 반대 | null 자유투표
  voteProb(id) { return id === 'P' ? [1, 0] : super.voteProb(id); }
  lean(id) {
    const b = this, lob = b.plob?.[id] || 0; // plob: 교섭 탭 '법안 협조 요청'으로 그 의원의 당에만 붙는 찬성
    if (id === 'O') return clamp(0.45 + b.appeal + lob, 0.03, 0.95);
    const ide = ideoOf(id), fit = ISSUES.find(i => i.k === b.issue).fit[Math.round(ide) + 1];
    let a = 0.55 - 0.3 * Math.abs(ide - party('P').ideo) + 0.8 * (fit - 1) + b.appeal + lob + party(id).rel / 500 + (GameState.current.pacts[id] > Clock.day ? 0.2 : 0);
    if (presidency.party === id) a -= 0.12; // 여당은 다른 당 법안에 소극적
    return clamp(a, 0.03, 0.95);
  }
  sub() { return ''; }
}
class RivalBill extends Bill { // 다른 당·정부 발의
  get kind() { return 'rival'; } get mine() { return false; } get stanceable() { return true; }
  get who() { return this.gov ? '정부' : partyName(this.by); }
  sponsorText(tail = '') { return this.gov ? '정부 제출' : `${escapeHtml(partyName(this.by))} ${escapeHtml(this.mp)} 의원${tail}`; } // 이름은 발의 당시 스냅숏 mp
  line(id) { return id === 'P' ? (this.stance ? +(this.stance > 0) : null) : id === this.by ? 1 : this.lines?.[id] ?? null; }
  lean(id) { // 노선·여론·여야 구도
    const b = this, ide = ideoOf(id);
    let a = 0.6 - 0.35 * Math.abs(ide - b.side) + (b.pop - 0.5) * 0.6;
    if (id !== b.by) { if (b.gov) a -= 0.1; else if (presidency.party === id) a -= 0.12; }
    return clamp(a, 0.03, 0.95);
  }
  sub() { return `${this.sponsorText()} | 여론 찬성 ${this.poll}% | `; }
}
const BILL_KINDS = { our: OurBill, rival: RivalBill };
// 국회: 의석·정족수, 법안(발의·심사·표결·법률 확정·표 단속·당론), 대정부 질문, 국정감사. 상태(S.assembly)를 직접 듦(화면·창은 pOffice·billModal 등). 전역 assembly는 지금 게임의 S.assembly
// 대통령의 거부권 판단·처리, 탄핵, 영수회담은 청와대(presidency) 몫
// 저장 모양(record): votes(표결 기록, 법안 번호 참조) · passed(결과 기록) · lawN · bills(계류 법안) · rdone(다른 당 법안이 법률이 된 때) · blun(행정 실책 장부, 국정감사 거리)
//   · audW(이번 국감 기간 [시작, 끝]) · audQ(이번 국감에 질의한 의원 Person, 저장 uid) · audT(이번 국감에 추궁한 단체장 지역 키) · billOff·billSide·voteOff(노선 역풍 집계) · billNew(국회 탭 빨간 점)
class Assembly {
  votes = []; passed = []; lawN = 0; bills = []; rdone = []; blun = []; audW; audQ = []; audT = []; billOff = []; billSide = []; voteOff = []; billNew = 0;
  static from(r) { // 저장 기록 → 인스턴스(남이 만든 파일의 칸 모양을 바로잡음). 인물·법안 참조는 hydrate의 link가 이음
    const a = new Assembly(), L_ = x => Array.isArray(x) ? x.filter(e => e && typeof e === 'object') : [], N_ = x => Array.isArray(x) ? x.filter(Number.isFinite) : [];
    if (r instanceof Assembly) return r;
    Object.assign(a, { votes: L_(r?.votes), passed: L_(r?.passed), lawN: Number.isFinite(r?.lawN) ? r.lawN : 0, bills: L_(r?.bills).map(b => b instanceof Bill ? b : Bill.from(b)), rdone: L_(r?.rdone), blun: L_(r?.blun),
      audW: Array.isArray(r?.audW) && r.audW.length === 2 && r.audW.every(Number.isFinite) ? r.audW : undefined, audQ: Array.isArray(r?.audQ) ? r.audQ : [], audT: Array.isArray(r?.audT) ? r.audT.filter(x => typeof x === 'string') : [],
      billOff: N_(r?.billOff), billSide: L_(r?.billSide), voteOff: N_(r?.voteOff), billNew: r?.billNew ? 1 : 0 });
    return a;
  }
  ourBills() { return assembly.bills.filter(b => !b.by); }
  rivalBills() { return assembly.bills.filter(b => b.by); }
  // 다른 당 당론: 상임위 통과(본회의 상정) 때 그 당 성향에 약간의 운을 더해 정함. 0.5 이상 찬성 | 0.3 이하 반대 | 그 사이(애매한 법안)는 자유투표
  partyLines(b) { return Object.fromEntries([...TR_IDS].filter(id => id !== b.by).map(id => { const a = billLean(b, id) + gauss() * 0.05; return [id, a >= 0.5 ? 1 : a <= 0.3 ? 0 : null]; })); }
  // 의결 정족수는 정원(300)이 아니라 재적의원(지금 의석을 가진 의원 수) 기준. 표결엔 모두 출석한다고 봄
  // 일반 의결: 재적 과반 출석·출석 과반 찬성(헌법 제49조) | 거부권 재의결: 출석 3분의 2 이상(제53조④) | 대통령 탄핵소추: 재적 3분의 2 이상(제65조②)
  size() { return sum(Object.keys(GameState.current.parties).map(seatTotal)); }
  passNeed() { return Math.floor(this.size() / 2) + 1; }
  twoThirds() { return Math.ceil(this.size() * 2 / 3); }
  expectedYes(b) { return sum(['P', ...TR_IDS, 'O'].map(id => seatTotal(id) * billAgree(b, id))); }
  countYes(b) { return sum(['P', ...TR_IDS, 'O'].map(id => ayes(seatTotal(id), billAgree(b, id)))); }
  rollCall(b) {
    return ['P', ...TR_IDS, 'O'].flatMap(id => {
      const n = seatTotal(id), [p, q] = voteProb(b, id);
      const ms = (id === 'P' ? poolList().filter(isMP) : figList().filter(f => f.party === id && (f.pos === 'd' || f.pos === 'pr'))).slice(0, n);
      return Array.from({ length: n }, (_, i) => { const r = random(), pi = id === 'P' && !b.by && ms[i] ? p - rebel(ms[i]) : id === b.by && isMajorRival(id) ? p - ((party(id).unity ?? 70) < 50 ? (50 - party(id).unity) / 50 * 0.2 : 0) + ((holderOf(id, 'flr')?.skill ?? 60) - 60) / 600 : p; return [ms[i]?.name || '이름 미상', ms[i] ? mpArea(ms[i]) : '', id, r < pi ? 1 : r < pi + q ? -1 : 0]; });
    });
  }
  // 본회의 표결 기록: 최근 20건(최근 통과 법안 상세 보기·본회의 표결 기록). 이름은 표결 당시 그대로 저장
  logVote(b, roll, res) { b.vid = ++GameState.current.seq; pushCap(assembly.votes, { id: b.vid, ...b.record(res), bill: b, need: this.passNeed(), lines: Object.fromEntries(['P', ...TR_IDS, 'O'].map(id => [id, billLine(b, id)])), roll }, SaveFormat.VOTES_MAX); }
  // 법안 진행 소식: 언론 국회 소식으로 내고(ref는 그 법안 번호) 문구가 결과를 담음. 법안이 끝나 사라져도 소식은 남음
  news(b, t) { press.report('hall', t, { ref: b.id }); }
  step() {
    assembly.bills = assembly.bills.filter(b => {
      if (Clock.day < b.next) return true;
      const roll = b.stage === 1 && this.rollCall(b), y = roll ? tally(roll, 1) : this.countYes(b);
      if (b.stage === 0) {
        if (random() < clamp((y / this.size() * 300 - 110) / 100, 0.05, 0.9)) { b.stage = 1; b.next = Clock.day + 14; b.lines = this.partyLines(b); this.news(b, `'${b.t}' 상임위원회 통과${b.by && seatTotal('P') ? ' | 2주 뒤 본회의, 당론을 정하세요' : ''}`); return true; }
        if (++b.tries >= 3) { if (b.issue === GameState.current.issue) PlayerStanding.trust -= 1; this.logResult(b, '상임위 폐기'); this.news(b, `'${b.t}' 상임위에서 끝내 계류, 사실상 폐기`); return false; }
        b.next = Clock.day + 28; this.news(b, `'${b.t}' 상임위 계류, 다음 달 재논의`); return true;
      }
      if (b.by) return this.voteRival(b, y, roll), false;
      if (y < this.passNeed()) { PlayerStanding.trust -= 0.5 + (b.issue === GameState.current.issue ? 1 : 0); this.logVote(b, roll, '부결'); this.logResult(b, '부결'); this.news(b, `'${b.t}' 본회의 부결 (찬성 ${y}표)`); return false; }
      let res = '가결';
      if (presidency.vetoesOurs(b)) {
        if (y < this.twoThirds()) { PlayerStanding.fame += 1; this.logVote(b, roll, '거부권 폐기'); this.logResult(b, '거부권 폐기'); this.news(b, `'${b.t}' 본회의 통과했으나 대통령 재의요구(거부권)로 폐기`); return false; }
        res = '재의결 가결'; this.news(b, `'${b.t}' 대통령 거부권 행사 → 국회 재의결 성립`);
      }
      this.logVote(b, roll, res);
      const hot = (b.issue === GameState.current.issue ? 1.6 : 1) * billFit(b.issue) / 1.3; // 밸런스: 궁합 최고(1.3)로 쟁점을 맞혀야 예전 쟁점 효과 1.6
      assembly.lawN++; this.logResult(b, res); PlayerStanding.trust += 1.5 * hot; PlayerStanding.fame += 1 * hot; GameState.current.buzz += 0.8 * hot;
      this.news(b, `'${b.t}' 본회의 통과, 법률 공포 (찬성 ${Math.round(y)}표)`); addLog(`'${b.t}' 국회 통과`, 'ok');
      return false;
    });
    this.submitRival();
    PlayerStanding.trust = clamp(PlayerStanding.trust, 0, 100); PlayerStanding.fame = clamp(PlayerStanding.fame, 0, 100);
    ScreenRequests.checkAch();
  }
  // 법안 발의: 비용·재사용 대기 → 노선 역풍 → 공동발의 서명 → 상임위 회부
  propose(issue, t) {
    const f = billFit(issue), hotI = issue === GameState.current.issue;
    spend(ACT.bill.c(), '활동'); GameState.current.cd.bill = Clock.day + ACT.bill.cd; GameState.current.ap--;
    // 역풍(정책 발표보다 느슨): 노선 밖 분야는 90일 안에 3번째부터, 헤드라인에 없는 분야는 조금만
    assembly.billOff = (assembly.billOff || []).filter(d => Clock.day - d < BILL_OFF_DAYS);
    if (f < 1) assembly.billOff.push(Clock.day);
    const nOff = f < 1 ? assembly.billOff.length : 0, stray = press.heads().some(n => n.i) && !press.heads().some(n => n.i === issue || n.a?.includes(issue)), bad = [];
    const o3 = 3 + difficulty().offPlus; // 난이도: 역풍이 늦게 옴(신인 인사는 없음)
    if (nOff >= o3) { PlayerStanding.trust = clamp(PlayerStanding.trust - Math.min(4, nOff - o3 + 1), 0, 100); bad.push('노선과 동떨어진 법안만 낸다는 지지층 반발이 나왔습니다.'); }
    // 중도 정당: 90일 안에 한쪽 노선 법안이 반대쪽보다 3건 이상 많아지면 역풍(반대쪽 법안을 내면 상쇄)
    const ln = party('P').ideo === 0 && difficulty().side ? issueSide(issue) : 0; // 신인·노련한 인사는 중도 쏠림 역풍 없음
    assembly.billSide = (assembly.billSide || []).filter(x => Clock.day - x.d < BILL_OFF_DAYS);
    if (ln) assembly.billSide.push({ d: Clock.day, s: ln });
    const nSide = ln ? sum(assembly.billSide.map(x => x.s * ln)) : 0;
    if (nSide >= 3) { PlayerStanding.trust = clamp(PlayerStanding.trust - Math.min(4, nSide - 2), 0, 100); bad.push(`중도를 내세우면서 ${ln > 0 ? '진보' : '보수'} 쪽 법안만 낸다는 비판이 나왔습니다.`); }
    if (stray && difficulty().stray) { PlayerStanding.trust = clamp(PlayerStanding.trust - 0.75, 0, 100); bad.push('지금 여론과 동떨어진 법안이라는 비판이 나왔습니다.'); }
    if (seatTotal('P') < 10 && random() < difficulty().cosign) return info('법안 발의 무산', `공동발의 서명 10명을 채우지 못해 '${t}' 발의가 무산됐습니다.`, true);
    const mine = Object.assign(new OurBill(), { id: ++GameState.current.seq, t, issue, stage: 0, tries: 0, next: Clock.day + 21, appeal: randomBetween(-0.1, 0.25) + (hotI ? 0.05 : 0) });
    assembly.bills.push(mine); this.news(mine, `${party('P').name}, '${t}' 대표발의`);
    PlayerStanding.fame += 0.5;
    info('법안 발의', `'${t}'을(를) 대표 발의했습니다. 상임위원회에 회부됩니다.${bad.length ? ' ' + bad.join(' ') : hotI ? ' 민심이 쏠린 쟁점이라 반응이 뜨겁습니다.' : ''}`, !!bad.length);
  }
  // 다른 당 의원·정부도 법안을 낸다
  // who를 주면(개원 직후 몰아서 발의) 확률·상한 없이 그 당이 냄
  submitRival(who) {
    if (!who && (this.rivalBills().length >= 4 || random() > 0.45)) return;
    const gov = !who && !presidency.ruling() && random() < 0.3, ids = [...TR_IDS], w = ids.map(id => seatTotal(id) + 2);
    let x = random() * sum(w);
    const by = who || (gov ? presidency.party : ids.find((id, i) => (x -= w[i]) < 0));
    const pool = RBILLS.filter(r => Math.abs(r.side - party(by).ideo) <= 1 && !(r.big && seatTotal(by) < 20) && !assembly.bills.some(b => b.t === r.t) && !presidency.vetoWait.some(w => w.b.t === r.t) && !assembly.rdone.some(x => x.t === r.t && Clock.day - x.d < RB_AGAIN));
    if (!pool.length) return;
    // 우리처럼 노선 궁합으로 고름: 궁합 높은 분야·노선 가까운 법안 위주, 궁합 낮은(<1) 분야는 드물게. 이번 주 헤드라인에 자주 나온 분야일수록 더(한 건당 +30%)
    const ide = party(by).ideo, hs = press.heads(), ws = pool.map(r => { const f = ISSUES.find(i => i.k === r.issue).fit[Math.round(ide) + 1]; return f ** 4 * (f < 1 ? 0.3 : 1) * (1.2 - Math.abs(r.side - ide)) * (1 + 0.3 * hs.filter(n => n.i === r.issue).length); });
    let y = random() * sum(ws);
    const r = pool.find((_, i) => (y -= ws[i]) < 0) || pool[0], mp = mpList().find(m => m.party === by && (party(by).seatRec.d[m.k] || 0) > 0);
    const pop = clamp(0.5 + (r.issue === GameState.current.issue ? 0.05 : 0) + gauss() * 0.15, 0.15, 0.85), poll = Math.round(clamp(pop + gauss() * 0.05, 0.05, 0.95) * 100);
    const b = Object.assign(new RivalBill(), { id: ++GameState.current.seq, t: r.t, issue: r.issue, side: r.side, fx: r.fx, by, gov, mp: mp ? mp.name : genName('M', mp?.age ?? randomBetween(40, 65)), ...(mp && { sponsor: mp }), pop, poll, stance: 0, stage: 0, tries: 0, next: Clock.day + 21, lobbied: 0 });
    assembly.bills.push(b); assembly.billNew = 1; // 국회 탭 빨간 점
    this.news(b, `${gov ? '정부' : `${partyName(by)} ${b.mp} 의원`}, '${r.t}' ${gov ? '국회 제출' : '대표발의'} (여론조사 찬성 ${poll}%)`);
  }
  // 국회 탭 '최근 법안'용: 어느 당이든 본회의·상임위 결과 최근 20건(res: 가결·재의결 가결·부결·거부권 폐기·상임위 폐기)
  logResult(b, res = '가결') { pushCap(assembly.passed, { ...b.record(res), vid: b.vid }, SaveFormat.PASSED_MAX); }
  // 다른 당 법안이 법률이 됨. 알림 문구를 돌려줌
  enact(b, y) {
    const who = b.who;
    party(b.by).rw += 0.5 + (b.pop - 0.5) * 4; rfameAdd(b.by, 1); assembly.rdone = [...assembly.rdone.filter(x => x.t !== b.t), { t: b.t, d: Clock.day }]; this.logResult(b);
    if (b.fx && !GameState.current.fx.some(f => f.t === b.t)) GameState.current.fx.push({ ...b.fx, t: b.t, until: 1e9 });
    addLog(`${who} '${b.t}' 국회 통과${b.fx ? ` (${b.fx.n})` : ''}`);
    return `${who} '${b.t}' 본회의 통과 (찬성 ${Math.round(y)}표)${b.fx ? ` → ${b.fx.n}` : ''}`;
  }
  // 다른 당·정부 법안 본회의: 우리 당론은 신뢰(여론과 맞는지)와 발의 당과의 관계에, 통과되면 제도가 바뀜
  voteRival(b, y, roll) {
    const seats = seatTotal('P'), s = seats ? b.stance : 0, who = b.who;
    // 우리 대통령: 자동이면 반대 당론 법안이 3분의 2 미만일 때 행사, 직접이면 반대 당론·노선과 어긋나는 법안마다 물어봄
    const ask = presidency.asksVeto(b, y, s);
    let pass = y >= this.passNeed();
    if (ask) { this.logVote(b, roll, '가결'); presidency.vetoWait.push({ b, y }); GameState.current.queue.push({ ev: 'veto', id: b.id }); this.news(b, `${who} '${b.t}' 본회의 통과 (찬성 ${Math.round(y)}표) | 정부 이송, 공포 또는 거부권을 결정하세요`); }
    else if (presidency.autoVetoes(b, y, s)) { this.logVote(b, roll, '가결'); this.news(b, presidency.veto(b)); pass = false; }
    else if (pass && presidency.vetoesRival(b, y)) {
      pass = false; this.logVote(b, roll, '거부권 폐기'); this.logResult(b, '거부권 폐기'); this.news(b, `${who} '${b.t}' 본회의 통과했으나 대통령이 거부권 행사로 폐기`);
    } else { this.logVote(b, roll, pass ? '가결' : '부결'); if (!pass) this.logResult(b, '부결'); }
    if (pass && !ask) this.news(b, this.enact(b, y));
    else if (y < this.passNeed()) { party(b.by).rw -= 0.3; this.news(b, `${who} '${b.t}' 본회의 부결 (찬성 ${Math.round(y)}표)`); }
    if (!s) return; // 자유투표: 신뢰·관계·지지층 효과 없음
    PlayerStanding.trust += s * (b.pop - 0.5) * 6;
    // 지지층: 여론과 맞는 당론은 적대·혐오층을 끌어오고, 노선과 맞는 당론은 충성·우호층과 함께 적대·혐오층도 굳힘(Logic.tierVote)
    const dist = Math.abs(party('P').ideo - b.side), op = clamp(s * (b.pop - 0.5) * 2, 0, 1), ln = clamp(s * (1 - dist), 0, 1);
    for (const r of regionList) { const t = tierOf('P', r.k); if (t) party('P').tier[r.k] = Logic.tierVote(t, op, ln); }
    // 노선이 다른 법안에 90일 안에 3번째 찬성부터 지지층 비판(법안 발의 역풍과 같은 규칙)
    if (s > 0 && dist >= 1) {
      assembly.voteOff = (assembly.voteOff || []).filter(d => Clock.day - d < BILL_OFF_DAYS); assembly.voteOff.push(Clock.day);
      const nOff = assembly.voteOff.length;
      const o3 = 3 + difficulty().offPlus;
      if (nOff >= o3) { PlayerStanding.trust = clamp(PlayerStanding.trust - Math.min(4, nOff - o3 + 1), 0, 100); this.news(b, `'${b.t}' 찬성 당론에 노선이 다른 법안만 밀어준다는 지지층 비판이 나왔습니다`); }
    }
    relAdd(b.by, s * 6, `'${b.t}' ${s > 0 ? '찬성' : '반대'} 당론`);
    if (Math.abs(y - this.passNeed()) < seats) { PlayerStanding.fame += 1; this.news(b, `우리 당 ${seats}석이 '${b.t}' 표결의 캐스팅보트였습니다`); }
  }
  // 본회의 표결 기록 한 건(id): 당별 찬성·반대·기권·이탈 집계와 의원별 표결(당론과 다르게 던진 표는 빨간 글씨)
  voteOf(id) { return id != null && assembly.votes.find(v => v.id === id); }
  // 최근 법안 10건: 결과 기록(assembly.passed, 오래된 순)을 최신순으로. 옛 저장 파일의 부결·폐기 표결은 불러올 때 이미 합쳐 둠(savefmt.js)
  recentBills() { return assembly.passed.slice().sort((a, b) => b.d - a.d).slice(0, 10).map(l => [l, this.voteOf(l.vid)]); }
  setStance(id, s) {
    const b = assembly.bills.find(x => x.id === id);
    if (!b || GameState.current.over || left || b.lobbied) return;
    if (b.pledge && s !== -1) { // 계파에 약속한 반대 당론을 뒤집음
      delete b.pledge; uniAdd(-10);
      const h = facHead(2) || facHead(1); if (h) h.loy = clamp(h.loy - 10, 0, 100);
      ScreenRequests.toast('계파에 약속한 반대 당론을 뒤집어 당내 결속이 떨어졌습니다.', 'bad', '약속 파기');
    }
    b.stance = s; ScreenRequests.renderAll();
  }
  // 표 단속(다른 당 법안): 당론을 정한 뒤 법안마다 한 번, 우리 의원의 당론 이탈을 줄임(따르는 비율 90% → 98%)
  whip(b, id) { b.whip ??= {}; b.whip[id] = (b.whip[id] || 0) + 0.08; }
  canLobby(b) { return b.by && b.stance && !b.lobbied && !left && GameState.current.ap >= 1 && GameState.current.money >= dCost(1e7); }
  lobby(id) {
    const b = assembly.bills.find(x => x.id === id);
    if (!b || !this.canLobby(b)) return;
    spend(1e7, '활동'); GameState.current.ap--; b.lobbied++; this.whip(b, 'P');
    const msg = `'${b.t}' 표 단속: 우리 당 의원들에게 ${b.stance > 0 ? '찬성' : '반대'} 당론을 지키라고 단속했습니다. (예상 찬성 ${Math.round(this.expectedYes(b))}표)`;
    ScreenRequests.toast(msg); addLog(msg); ScreenRequests.sfx('ok'); ScreenRequests.renderAll();
  }
  vacancies() { return LAW.totalSeats - sum(['P', ...TR_IDS, 'O'].map(seatTotal)); } // 국회 공석(보궐 대기 포함)
  question(k, mp) {
    const c = CAB.find(x => x.k === k), m = presidency.minister(k), opp = !presidency.ruling(), mul = c.is.includes(GameState.current.issue) ? 1.5 : 1, pp = presidency.party;
    if (!m) return;
    ScreenRequests.closeModal(); GameState.current.ap--; GameState.current.cd.question = Clock.day + ACT.question.cd;
    const who = `${c.n} ${m.name}`;
    let msg, ok = random() < qOdds(mp, m);
    if (ok) {
      PlayerStanding.fame = clamp(PlayerStanding.fame + 1.5 * mul, 0, 100); pFame(mp, 2 * mul);
      if (opp) {
        PlayerStanding.trust = clamp(PlayerStanding.trust + 0.5 * mul, 0, 100); party(pp).rw = Math.max(1, party(pp).rw - 1.5 * mul); presidency.apprAdd(-1.5 * mul);
        msg = `${mp.name} 의원의 송곳 질문에 ${who}이(가) 진땀을 뺐습니다. 영상이 화제입니다.`;
        if (m.skill < 55 && random() < 0.2 * mul) { figDrop(GameState.current, m); delete presidency.rcab[k]; rcabSync(GameState.current); presidency.apprAdd(-1); msg += ` 결국 ${m.name}은(는) 경질됐습니다.`; wire(`${who} 경질… 대정부 질문 후폭풍`, 'pres'); }
      } else { PlayerStanding.trust = clamp(PlayerStanding.trust + 1 * mul, 0, 100); presidency.apprAdd(0.5 * mul); msg = `${mp.name} 의원이 ${who}에게 정책을 날카롭게 따져 물어 "건강한 여당"이라는 평을 들었습니다.`; }
    } else {
      PlayerStanding.trust = clamp(PlayerStanding.trust - 1, 0, 100); pFame(mp, 0.5);
      if (opp) { presidency.apprAdd(0.5); msg = `${mp.name} 의원이 준비 부족으로 ${who}에게 역공을 당했습니다.`; }
      else { presidency.apprAdd(-0.5); msg = `${mp.name} 의원과 ${who}이(가) 엇박자를 냈습니다. "여당 내 혼선"이라는 지적이 나옵니다.`; }
    }
    ScreenRequests.sfx(ok ? 'ok' : 'bad'); ScreenRequests.toast(msg, ok ? 'ok' : 'bad'); addLog(msg, ok ? '' : 'bad');
    ScreenRequests.checkAch(); ScreenRequests.renderAll();
  }
  auditWindow() {
    const prev = SCHED.filter(e => e.day <= Clock.day).at(-1)?.day ?? 0, next = SCHED.find(e => e.day > Clock.day)?.day;
    if (assembly.audW?.[0] > prev) return assembly.audW; // 이번 선거 사이에 이미 열린 국감: 일정이 바뀌어도(궐위 대선 등) 다시 열리지 않음
    if (next == null || next - prev < 180) return null; // 선거 간격이 짧으면(궐위 대선 등) 국감 건너뜀 — 직전 국감과 연달아·선거철과 겹치지 않게
    const a = prev + Math.round((next - prev) * 0.6 - AUDIT_DAYS / 2);
    return [a, a + AUDIT_DAYS];
  }
  auditOpen() { const w = this.auditWindow(); return !!w && Clock.day >= w[0] && Clock.day < w[1]; }
  auditTargets() { return assembly.blun.filter(b => !b.used && b.p !== 'P' && region(b).govParty === b.p); }
  // 국정감사: 행정 실책을 짚으면 방어 측은 반박 또는 사과. 반박은 질의자 역량 vs 방어자 역량·청렴(65:35)
  // 사과: 방어 측 신뢰도 −1·행정 지지도 −1 / 반박 성공: 공격 측 신뢰도 −0.5(방어자가 15 이상 앞서면 15%로 역공: −2) / 반박 실패: 방어 측 신뢰도 −3·행정 지지도 −3
  resolveAudit(b, atk, att, def, rebut) {
    const tr = (id, d) => id === 'P' ? (PlayerStanding.trust = clamp(PlayerStanding.trust + d, 0, 100)) : trustAll(id, d);
    const ops = d => region(b).govParty === b.p && (b.p === 'P' ? opsAdd : rgovAdd)(b.k, d);
    b.used = 1;
    if (!rebut) { tr(b.p, -1); ops(-1); return 'sorry'; }
    const o = audOdds(att, def); // 우리 쪽이 방어하면 dOk(선택지의 '성공 n%'를 costTxt가 같은 식으로 보정해 보여 줌)
    if (b.p === 'P' ? succeeds(o) : random() < audRebP(atk, o)) { if (def - att >= 15 && random() < 0.15) { tr(atk, -2); return 'back'; } tr(atk, -0.5); return 'ok'; }
    tr(b.p, -3); ops(-3); return 'fail';
  }
  auditAskers() { return qAskers().filter(p => !assembly.audQ?.includes(p)); } // 질의자는 국감 한 번에 한 번씩만
  // 우리가 추궁할 단체장별 묶음: 실책 1건 늘 때마다 방어력 −5. 이번 국감에 이미 추궁한 단체장(assembly.audT)은 빠짐
  auditGroups() {
    const m = {};
    this.auditTargets().filter(b => !assembly.audT?.includes(b.k)).forEach(b => (m[b.k] ||= []).push(b));
    return Object.entries(m).map(([k, bs]) => ({ k, bs: bs.reverse(), def: Math.max(0, audDef(audDp(bs[0])) - 5 * (bs.length - 1)) })).sort((a, b) => a.def - b.def); // 방어력 낮을수록 공세 성공률 높음
  }
  // 우리가 추궁: 상대 단체장(AI)은 audPick 확률로 반박을 고름(공세 성공 상한은 난이도별 atkCap)
  audit(k, mp) {
    const g = this.auditGroups().find(x => x.k === k); if (!g) return;
    const b = g.bs[0], def = g.def, d = audDp(b);
    ScreenRequests.closeModal(); GameState.current.ap--; GameState.current.cd.audit = Clock.day + ACT.audit.cd; (assembly.audQ ||= []).push(mp); (assembly.audT ||= []).push(k);
    const odds = audOdds(mp.skill, def), who = `${region(k).title} ${govName(k)}(${partyName(b.p)})`;
    const r = this.resolveAudit(b, 'P', mp.skill, def, random() < audPick(odds));
    g.bs.forEach(x => x.used = 1); // 그 단체장의 실책은 한꺼번에 따짐
    let msg;
    if (r === 'sorry') { PlayerStanding.fame = clamp(PlayerStanding.fame + 1, 0, 100); pFame(mp, 1.5); msg = `${mp.name} 의원의 국감 질의에 ${who}이(가) 행정 실책을 인정하고 사과했습니다.`; }
    else if (r === 'fail') { PlayerStanding.fame = clamp(PlayerStanding.fame + 2, 0, 100); PlayerStanding.trust = clamp(PlayerStanding.trust + 0.5, 0, 100); pFame(mp, 2.5); msg = `${mp.name} 의원의 송곳 질의에 ${who}의 반박이 무너졌습니다. 그 당 신뢰도가 크게 흔들립니다.`; }
    else if (r === 'back') { if (d) pFame(d, 2); msg = `${who}이(가) 조목조목 반박하며 ${mp.name} 의원의 준비 부족을 꼬집었습니다. 역공을 당해 우리 당 신뢰도가 떨어졌습니다.`; }
    else msg = `${who}이(가) 차분히 반박해 ${mp.name} 의원의 질의가 힘을 잃었습니다.`;
    const good = r === 'sorry' || r === 'fail';
    wire(`[국정감사] ${msg}`, 'hall'); ScreenRequests.sfx(good ? 'ok' : 'bad'); ScreenRequests.toast(msg, good ? 'ok' : 'bad'); addLog(msg, good ? '' : 'bad');
    ScreenRequests.checkAch(); ScreenRequests.renderAll();
  }
  // 국감 질의자: 그 당 의원 중 역량 상위 15명 중 무작위(의원이 없으면 null)
  pickAuditor(id) { const top = figList().filter(f => f.party === id && (f.pos === 'd' || f.pos === 'pr')).sort((a, b) => b.skill - a.skill).slice(0, 15); return top.length ? pick(top) : null; }
  auditParties() { return TR_IDS.filter(id => figList().some(f => f.party === id && (f.pos === 'd' || f.pos === 'pr'))); }
  // 다른 당의 추궁: 국정감사 기간 턴마다 ① 우리 행정 실책이 있으면 50%로 한 건(우리가 반박/사과 선택) ② 다른 당끼리도 50%로 한 건(AI끼리 결판, 소식으로만)
  auditByRivals() {
    if (!this.auditOpen()) return;
    const bs = assembly.blun.filter(b => !b.used && b.p === 'P' && region(b).govParty === 'P'), b = bs.length && pick(bs), ids = this.auditParties();
    if (b && ids.length && random() < 0.5) GameState.current.queue.push({ ev: 'auditHit', bid: b.id, id: pick(ids) });
    if (random() < 0.5) this.auditAmongRivals();
  }
  // 다른 당끼리: 실책 낸 당이 아닌 의석 있는 당이 추궁, 방어 단체장(AI)은 audPick 확률로 반박(공세 성공 상한 80%)
  auditAmongRivals() {
    const ids = this.auditParties(), xs = this.auditTargets().filter(x => ids.some(id => id !== x.p)); if (!xs.length) return;
    const b = pick(xs), id = pick(ids.filter(i => i !== b.p)), atk = this.pickAuditor(id), d = audDp(b), def = audDef(d);
    const who = `${region(b).title} ${govName(b.k)}(${partyName(b.p)})`, by = `${partyName(id)} ${atk.name} 의원`, r = this.resolveAudit(b, id, atk.skill, def, random() < audPick(audOdds(atk.skill, def)));
    if (r === 'sorry' || r === 'fail') pFame(atk, r === 'fail' ? 2.5 : 1.5); else if (r === 'back' && d) pFame(d, 2);
    wire(`[국정감사] ${{ sorry: `${by} 추궁에 ${who} 행정 실책 사과`, fail: `${by} 송곳 질의… ${who} 반박 무너져`, back: `${who}, ${by}에 역공… "준비 안 된 국감"`, ok: `${who}, ${by} 추궁에 차분히 반박` }[r]}`, 'hall');
  }
}
Object.defineProperty(globalThis, 'assembly', { configurable: true, get: () => GameState.current.assembly }); // 지금 게임의 국회
const billLine = (b, id) => b.line(id), voteProb = (b, id) => b.voteProb(id), billLean = (b, id) => b.lean(id);
const billAgree = (b, id) => voteProb(b, id)[0];
const LINE_N = l => l == null ? '자유투표' : l ? '찬성' : '반대';
// 표결은 의원 한 명씩 찬반을 정해 더함(같은 당 의원은 노선·여론·관계·로비 등 같은 요인으로 찬성 확률이 정해짐). assembly.expectedYes는 화면용 기댓값
const ayes = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (random() < p) k++; return k; };
// 본회의 기명 표결: [이름, 지역(비례), 당, 찬성 1·반대 0·기권 -1]. 우리 당은 인재 중 현직 의원, 다른 당은 인물 명부. 명부가 의석보다 적으면 '이름 미상'으로 채움
// 기권도 출석이라 가결엔 여전히 재적 과반 찬성이 필요(헌법 제49조)
const mpArea = x => x.pos === 'pr' ? '비례' : region(x).n;
const VOTE_N = { 1: '찬성', 0: '반대', '-1': '기권' };
const tally = (xs, s) => xs.filter(x => x[3] === s).length;
const STAGE_N = ['상임위 심사 중', '본회의 상정 대기'];
const resPill = r => { const ok = /가결/.test(r); return `<span class="pill" style="border-color:var(--${ok ? 'ok' : 'danger'});color:var(--${ok ? 'ok' : 'danger'})">${ok ? '통과' : escapeHtml(r)}</span>`; };
const byPill = (by, gp) => { const c = partyColor(by === 'G' ? gp || presidency.party : by); return `<span class="pill" style="border-color:${c};color:${c}">${by === 'G' ? '정부' : escapeHtml(partyName(by))}</span>`; }; // 정부 발의는 여당(대통령 당) 색
// ---------- 영수회담: 야당 대표가 대통령에게 제안 ----------
function talkModal() {
  const T = presidency.agendas();
  ScreenRequests.openModal({ title: '영수회담 제안', img: '', html: `<p>${presidency.titleHtml()}에게 회담을 제안합니다. 행동력 1을 쓰고, 수락 가능성은 <b class="num">${Math.round(presidency.talkOdds() * 100)}%</b>입니다. 어떤 의제로 만날까요?</p><div class="choices">${Object.keys(T).map(k => `<button class="btn" data-talk="${k}" ${T[k].off ? 'disabled' : ''}>${T[k].t}<small>${escapeHtml(T[k].d)}</small></button>`).join('')}</div>`,
    buttons: [{ t: '취소' }], onOpen: m => m.querySelectorAll('[data-talk]').forEach(b => b.onclick = () => presidency.talk(b.dataset.talk)) });
}
// ---------- 내각 ----------
const PIDS = ['P', 'A', 'B', 'C', 'D', 'O'];
const cabFlawP = p => clamp(0.05 + (p.rec?.length || 0) * 0.35 + Math.max(0, 60 - p.integ) / 50, 0.05, 0.95);
const pctT = x => `${Math.round(x * 100)}%`;
// 자동 임명: 빈자리마다 (역량 − 청문 난항 위험) 1순위를 지명하고, 장관 청문이 난항이면 철회. 총리는 우리 인재로 넉넉히(+10표) 가결될 것 같지 않으면 표가 더 나올 협치 총리를 세움
// 지명 후보 카드에 붙는 총리 가결 / 장관 청문 통과 확률
const expT = (p, cp) => { const e = presidency.pmExp(p, cp), r = presidency.pmPass(p, cp); return `<div class="small ${r < 0.5 ? 'bad' : 'muted'}">가결 확률 ${pctT(r)} | 예상 찬성 ${e}표 / 필요 ${assembly.passNeed()}표</div>`; };
const hearT = p => { const r = 1 - cabFlawP(p); return `<div class="small ${r < 0.5 ? 'bad' : 'muted'}">청문회 통과 확률 ${pctT(r)}</div>`; };
// 자동 임명: 지명할 사람을 프로필로 먼저 보여 주고, 확인하면 진행
// 다른 당 인사 서류철(협치 총리 후보): 청렴은 가림
const otherCard = (p, id, foot) => dosCard(p, { c: partyColor(id), info: [escapeHtml(partyName(id)), ...basicInfo(p)], roles: [], rec: p.rec, hide: true, foot });
function cabAuto() {
  if (GameState.current.over || left) return;
  const plan = presidency.autoPlan();
  if (!plan.length) return info('내각 자동 임명', '빈자리가 없습니다.', false);
  const card = ({ c, p, cp }) => `<div class="dpi"><h3>${c.n}</h3>${!p ? '<p class="empty">지명할 수 있는 인재가 없습니다.</p>' : (cp === 'P' ? poolCard(p) : otherCard(p, cp)) + (c.k === 'pm' ? expT(p, cp) : hearT(p))}</div>`;
  ScreenRequests.openModal({ title: '내각 자동 임명', wide: true, html: `<p>아래 사람들을 지명합니다. 총리는 국회 임명동의를, 장관은 인사청문회를 거치고, 청문회가 난항이면 지명을 철회합니다. 바꾸고 싶은 자리는 취소하고 그 자리의 '지명'으로 직접 고르세요.</p><div class="dplist">${plan.map(card).join('')}</div>`,
    buttons: [{ t: '취소' }, { t: '지명', pri: true, fn: () => presidency.appointPlan(plan) }] });
}
function cabPick(k) {
  const c = CAB.find(x => x.k === k), xs = poolList().filter(p => presidency.canJoin(p)).sort((a, b) => b.skill - a.skill).slice(0, 30), pm = k === 'pm', xc = pm ? presidency.coalitionPicks() : [];
  ScreenRequests.openModal({ title: `${c.n} 지명`, wide: true, html: `<p>행동력은 들지 않습니다. ${pm ? '국회 임명동의(재적 과반)를 받아야 합니다. 의석이 모자라면 다른 당 인사를 총리로 세우는 <b>협치 총리</b>로 표를 모을 수 있습니다(그 당과 관계↑).' : '인사청문회를 거칩니다. 전과가 있거나 청렴이 낮으면 난항을 겪습니다.'}${c.is.length ? ` 담당: ${c.is.map(i => ISSUES.find(x => x.k === i).n).join(', ')}` : ''}</p>
    ${xc.length ? `<h3>협치 총리 (다른 당 인사)</h3><div class="dplist">${xc.map(({ id, p }) => `<div class="dpi">${otherCard(p, id, `<button type="button" class="talk" data-xpm="${id}">지명</button>`)}${expT(p, id)}</div>`).join('')}</div><h3>우리 당 인재</h3>` : ''}
    ${xs.length ? `<div class="dplist">${xs.map(p => `<div class="dpi">${poolCard(p, { foot: `<button type="button" class="talk" data-cabnom="${p.id}">지명</button>` })}${pm ? expT(p, 'P') : hearT(p)}</div>`).join('')}</div>` : '<p class="empty">지명할 수 있는 인재가 없습니다. 당 대표, 시·도지사, 선거 후보, 피선거권이 없는 사람과 이미 입각한 사람은 빠집니다.</p>'}`,
    buttons: [{ t: '취소' }], onOpen: m => { m.querySelectorAll('[data-cabnom]').forEach(b => b.onclick = () => presidency.nominate(k, +b.dataset.cabnom)); m.querySelectorAll('[data-xpm]').forEach(b => b.onclick = () => presidency.nominate(k, null, b.dataset.xpm)); } });
}
// 내각 카드: 우리 당 집권이면 지명·해임·자동 임명, 다른 당 집권이면 그 당 내각을 보여 줌
// 역량·청렴 막대 두 칸(대통령·국무위원 공통)
const cstats = (sk, ig) => `<div class="cstats">${[['역량', sk, 'var(--ok)'], ['청렴', ig, 'var(--warn)']].map(([n, v, c]) => `<div class="cstat"><span>${n}</span><b class="num">${Math.round(v)}</b>${new Bar(v, c)}</div>`).join('')}</div>`;
// 내각 카드(시안): 총리는 한 줄 전체, 장관은 2열. 민심이 쏠린 쟁점 담당 칸은 '핵심 쟁점'. 우리 당 집권이면 교체·해임·지명·자동 임명
function cabCard() {
  const mine = presidency.ruling(), n = CAB.filter(c => presidency.minister(c.k)).length, avg = Math.round(sum(CAB.map(c => presidency.skillOf(c.k))) / CAB.length); // 공석은 45로 치는 국정 지지율 식 그대로
  const slot = c => {
    const p = presidency.minister(c.k), f = !!p && !presidency.member(c.k), col = f ? partyColor(p.party) : party('P').color, pm = c.k === 'pm', hot = c.is.includes(GameState.current.issue);
    const hd = `<div class="pty-row"><b>${c.n}${pm && f && mine ? `<span class="pill blue">협치 총리 | ${escapeHtml(partyName(p.party))}</span>` : ''}</b>${hot ? '<span class="pill gold">핵심 쟁점</span>' : `<span class="small muted">${c.is.length ? c.is.map(i => ISSUES.find(x => x.k === i).n).join(' · ') : '내각 총괄 | 국회 임명동의'}</span>`}</div>`;
    if (!p) return `<div class="cabs${pm ? ' pm' : ''}${hot ? ' hot' : ''}">${hd}<div class="cabnone"><b>공석</b><span class="small muted">공석은 내각 평균 역량을 낮춥니다</span>${mine ? `<button class="btn pri sm" data-cabpick="${c.k}">${pm ? '총리' : '장관'} 지명</button>` : ''}</div></div>`;
    const bx = [`<button class="btn sm" data-cabpick="${c.k}">교체</button>`, `<button class="btn sm danger" data-cabfire="${c.k}">해임</button>`], btns = mine ? `<div class="btns cabb">${(pm ? bx : bx.reverse()).join('')}</div>` : ''; // 장관은 이름 오른쪽에 해임·교체 세로, 총리는 줄 끝에 교체·해임
    const bio = [f && !(pm && mine) && escapeHtml(partyName(p.party)), ...basicInfo(p).slice(0, 3), p.rec?.length ? `<span class="bad">전과 ${escapeHtml(p.rec.join(', '))}</span>` : '전과 없음'].filter(Boolean).join(' | ');
    return `<div class="cabs${pm ? ' pm' : ''}${hot ? ' hot' : ''}">${hd}<div class="cabw"><div class="who"><button class="facebtn" data-pinfo="${(f ? 'f' : 'p') + p.id}" aria-label="${escapeHtml(p.name)} 정보 보기" title="인물 정보">${face(p, col, 56)}</button><div><b class="cabn">${escapeHtml(p.name)}</b><div class="small muted">${bio}</div></div>${pm ? '' : btns}</div>
      ${cstats(p.skill, p.integ)}${pm ? btns : ''}</div></div>`;
  };
  return `<div class="card"><h2 class="rgh">내각 <span class="pill gold">${n} / ${CAB.length} 임명</span><span class="pill" style="margin-left:auto">평균 역량 <b class="num">${avg}</b></span>${mine && !GameState.current.over && n < CAB.length ? '<button class="btn pri sm" data-cabauto title="역량·청문 위험을 따져 지명하고, 총리는 표가 모자라면 협치 총리를 세웁니다">빈자리 자동 임명</button>' : ''}</h2>
    <div class="cabg">${CAB.map(slot).join('')}</div></div>`;
}
function cabFire(k) {
  const c = CAB.find(x => x.k === k), p = presidency.minister(k); if (!p) return;
  ScreenRequests.openModal({ title: `${c.n} 해임`, html: `<p>${escapeHtml(p.name)} ${c.n}을(를) 해임할까요? 국정 지지율이 조금 떨어집니다.</p>`, buttons: [{ t: '취소' }, { t: '해임', pri: true, fn: () => presidency.dismiss(k) }] });
}
const voteSum = v => `찬성 ${tally(v.roll, 1)} | 반대 ${tally(v.roll, 0)} | 기권 ${tally(v.roll, -1)}`;
// 국회 탭 법안 목록 한 줄: [{t, d, by}, 표결 기록(없으면 옛 기록이라 상세 보기 없음)]
const voteList = xs => `<ul class="log">${xs.map(([l, v]) => `<li><time>${fdate(l.d)}</time><span style="flex:1;display:flex;align-items:center;flex-wrap:wrap;gap:4px">${resPill(l.res || v?.res || '가결')}${byPill(l.by, l.gp || v?.gp)} ${escapeHtml(l.t)}${v ? `<button class="btn" style="min-height:0;padding:1px 8px;font-size:12px;margin-left:auto" data-roll="${v.id}">상세 보기</button>` : ''}</span></li>`).join('')}</ul>`;
function rollModal(vid) {
  const v = assembly.voteOf(vid); if (!v) return;
  const ids = ['P', ...TR_IDS, 'O'].filter(id => v.roll.some(x => x[2] === id)), of = id => v.roll.filter(x => x[2] === id);
  const off = (x, l) => l != null && x[3] !== l, nm = x => `${escapeHtml(x[0])}${x[1] ? `<span class="muted">·${escapeHtml(x[1])}</span>` : ''}`;
  const rows = ids.map(id => { const xs = of(id), l = v.lines[id];
    return `<tr><th style="color:${partyColor(id)}">${escapeHtml(partyName(id))}</th><td>${LINE_N(l)}</td>${[1, 0, -1].map(s => `<td class="num r">${tally(xs, s)}</td>`).join('')}<td class="num r">${l == null ? '-' : xs.filter(x => off(x, l)).length}</td></tr>`; }).join('');
  const names = ids.map(id => { const xs = of(id), l = v.lines[id], grp = s => { const g = xs.filter(x => x[3] === s); return g.length ? `<p class="small"><b>${VOTE_N[s]} ${g.length}</b><br>${g.map(x => off(x, l) ? `<b class="bad">${nm(x)}</b>` : nm(x)).join(', ')}</p>` : ''; };
    return `<h3 style="margin-top:14px;color:${partyColor(id)}">${escapeHtml(partyName(id))} <span class="pill">${xs.length}명</span></h3>${grp(1)}${grp(0)}${grp(-1)}`; }).join('');
  ScreenRequests.openModal({ title: `본회의 표결: ${v.t}`, html: `<div class="tblwrap" style="margin-bottom:12px"><table style="table-layout:fixed"><tbody>${[
      [['결과', `<b class="${/가결/.test(v.res) ? 'ok' : 'bad'}">${v.res}</b>`], ['재적 인원', `<span class="num">${v.roll.length}명</span>`]],
      [['날짜', fdate(v.d)], ['필요 표', `<span class="num">${v.need}표</span>`]],
      [['발의한 당', byPill(v.by, v.gp)], null]
    ].map(r => `<tr>${r.map(c => `<td>${c ? `<span class="small muted" style="display:inline-block;width:5em">${c[0]}</span>${c[1]}` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="tblwrap"><table><thead><tr><th>정당</th><th>당론</th><th class="r">찬성</th><th class="r">반대</th><th class="r">기권</th><th class="r">이탈</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><th>합계</th><td></td>${[1, 0, -1].map(s => `<th class="num r">${tally(v.roll, s)}</th>`).join('')}<td></td></tr></tfoot></table></div>
    <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">의원별 표결 명단</summary>${names}</details><p class="tip">빨간 이름은 당론과 다르게 표결한 의원(이탈표)입니다. 기권도 출석으로 쳐서 가결엔 재적 과반의 찬성이 필요합니다. 무소속과 자유투표한 당은 이탈이 없습니다.</p>`, buttons: [{ t: '닫기', pri: true }] });
}
const BILL_OFF_DAYS = 90; // 법안은 노선 밖 연속 발의를 보는 기간이 정책 발표(45일)보다 김
const billFit = k => ISSUES.find(x => x.k === k).fit[party('P').ideo + 1];
// 분야의 노선 쏠림(issueSide): 진보 궁합 − 보수 궁합이 0.15 이상이면 진보(1), −0.15 이하면 보수(−1), 아니면 0
const issueSide = k => { const f = ISSUES.find(x => x.k === k).fit, d = f[2] - f[0]; return d >= 0.15 ? 1 : d <= -0.15 ? -1 : 0; };
function billModal() {
  const fit = i => billFit(i.k);
  ScreenRequests.openModal({
    title: '법안 발의', html: `<p class="small muted">상임위 심사(3주)와 본회의(2주)를 거칩니다. 재적의원 ${assembly.size()}명의 과반인 찬성 ${assembly.passNeed()}표가 필요하고, 다른 당 의원들은 노선과 법안 성격에 따라 찬반을 정합니다. 민심이 쏠린 쟁점의 법안은 반응이 ${!offOn() ? '큽니다.' : `크고, ${difficulty().stray ? '이번 주 헤드라인에 없는 분야나 ' : ''}노선과 먼 분야를 거듭 발의하면 역풍을 맞습니다.`}${party('P').ideo === 0 && difficulty().side ? ' 중도 정당은 한쪽 노선 법안만 거듭 내도 역풍을 맞습니다.' : ''}${seatTotal('P') < 10 && difficulty().cosign ? ' 우리 당 의원이 10명 미만이라 다른 당 의원의 공동발의 서명을 받아야 합니다.' : ''}</p>
      <div class="split2 pol bill"><div><h3>이번 주 헤드라인</h3>${newsList()}</div><div><h3>발의할 법안</h3>${[...ISSUES].sort((x, y) => fit(y) - fit(x)).map(i => `<details style="margin-bottom:8px"><summary style="cursor:pointer;font-weight:700;padding:6px 0">${i.n} <small class="muted">노선 궁합 ${FIT_N(fit(i))}</small></summary><div class="choices g2">${BILLS[i.k].map(t => `<button class="btn" data-bill="${i.k}|${escapeHtml(t)}" ${assembly.bills.some(x => x.t === t) ? 'disabled' : ''}>${escapeHtml(t)}${assembly.bills.some(x => x.t === t) ? '<small>계류 중</small>' : ''}</button>`).join('')}</div></details>`).join('')}</div></div>`, wide: true,
    buttons: [{ t: '취소' }],
    onOpen: m => (m.classList.add('polm'), m).querySelectorAll('[data-bill]').forEach(b => b.onclick = () => {
      const [issue, t] = b.dataset.bill.split('|');
      ScreenRequests.closeModal(); assembly.propose(issue, t);
    }),
  });
}

