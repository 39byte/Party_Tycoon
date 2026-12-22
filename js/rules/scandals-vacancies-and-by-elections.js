'use strict';
// ---------- 사건: 보도 전에 미리 생겨 있음(at = 보도일). 그 사이 교섭 자리에서 새어 나옴 ----------
// S.inc: { id, k 종류, d 내용, person 인물 참조(없으면 그 당 사건), party, at, pid(그 사람이 우리 당에 오면 인재 번호) }
// cats: 이 일을 먼저 알 만한 직업군. 교섭 상대 출신 직업과 맞으면 더 자주, 더 정확히 들음
const INC = GameData.INC.map(t => ({ ...t, h: w => t.h(w, pick) })); // 사건 종류(k·d·cats·pen)는 data.js, 머리기사는 여기서 무작위 뽑기를 줌
const INC_PARTY = { cats: ['pol', 'bcast'], pen: 1.5 }; // 당 차원 사건(내용은 RUMORS)
const incT = x => x.k === 'party' ? INC_PARTY : INC.find(t => t.k === x.k);
// 고발 죄목(사건·루머 풀을 큰 단위로 묶음). inc: 해당하는 숨은 사건 종류 | rum: 해당하는 당 차원 루머
// 막말(모욕)은 친고죄라 피해자 고소 없이 제3자 고발로는 처벌 못 해 뺌(형법 제311조·제312조)
const CHARGES = [
  { k: 'fund', n: '불법 정치자금 수수', law: '정치자금법 제45조', inc: ['money'], rum: /후원금/ },
  { k: 'bribe', n: '뇌물 수수', law: '형법 제129조 | 특정범죄가중처벌법 제2조', inc: ['probe'] },
  { k: 'nom', n: '공천 대가 금품 거래', law: '공직선거법 제47조의2', inc: [], rum: /공천|순번/ },
  { k: 'land', n: '업무상 비밀 이용 땅 투기', law: '이해충돌방지법 제27조', inc: ['land'] },
  { k: 'favor', n: '입시·병역 특혜 청탁', law: '형법 제314조(업무방해) | 병역법 제86조', inc: ['edu', 'mil'] },
  { k: 'abuse', n: '갑질·강요', law: '형법 제324조(강요) | 제260조(폭행)', inc: ['abuse'], rum: /갑질/ },
];
// 여러 죄목을 한 고발장에: 이름·법조문을 잇고 관련 사건·루머를 합침
const chMix = ks => { const cs = CHARGES.filter(c => ks.includes(c.k)); return { k: cs.map(c => c.k), n: cs.map(c => c.n).join('·'), law: cs.map(c => c.law).join(' / '), inc: cs.flatMap(c => c.inc), rum: cs.flatMap(c => c.rum ? [c.rum] : []) }; };
// 들은 얘기(ref)가 가리키는 죄목
const refCharge = r => r && CHARGES.find(c => r.ik === 'party' ? c.rum?.test(r.d) : c.inc.includes(r.ik));
function incNew(o, f, days, party) {
  const t = f ? pick(INC) : { k: 'party', d: pick(RUMORS) };
  o.inc.push({ id: ++o.seq, k: t.k, d: t.d, ...(f && { person: f }), party: f ? f.party : party, at: o.day + Math.round(days) });
}
// 그 사람이 우리 당에 오면 사건도 따라옴: 보도되면 우리 당 악재
// inc.person: 사건의 주인공(명부 Person, 영입하면 같은 인스턴스가 인재풀로 옮겨 오니 참조는 그대로. 파티 루머엔 없음)
const incWho = x => { const me = alive(x.person) && x.person, f = figureById(x.person); return me ? `${party('P').name} ${me.name}` : f ? figWho(f) : x.k === 'party' ? partyName(x.party) : null; };
function incReport() {
  GameState.current.inc = GameState.current.inc.filter(x => {
    if (Clock.day < x.at) return true;
    const me = alive(x.person) && x.person, f = figureById(x.person), w = incWho(x);
    if (!w) return false; // 그 사이 명부에서 빠짐(낙선·은퇴)
    const h = x.k === 'party' ? `[단독] ${w}, ${x.d}는 의혹 보도… 당은 "사실무근"` : incT(x).h(w);
    press.report('scandal', h, { fx: () => {
      if (me) { PlayerStanding.trust -= 2; GameState.current.buzz -= 1; addLog(`[보도] ${h}`, 'bad'); ScreenRequests.toast(`영입하기 전 일이 터졌습니다: ${h}`, 'bad'); }
      else { party(x.party).rw -= incT(x).pen; trustAll(x.party, -incT(x).pen * 0.5); (GameState.current.rhit ??= {})[x.party] = Clock.day; if (f) { f.hit = Clock.day; (f.news ??= []).push({ d: Clock.day, t: h, k: x.k }); } } } });
    const told = talkers().flatMap(p => (p.talk || []).filter(y => y.iid === x.id).map(y => (y.hit = 1, p)));
    if (told.length) { const msg = `${told[0].name}에게 들었던 얘기가 현실이 됐습니다. ${h}`; addLog(msg); ScreenRequests.toast(msg); }
    return false;
  });
}

// 대선 후보 고르기: 인재풀 사람과 현직 국회의원·광역단체장 중 점수가 가장 높은 사람. 현직 의원은 사직 없이 대선에 나올 수 있음(공직선거법 제53조: 의원의 사직 의무는 지방자치단체장 선거 출마에만 있음). 단체장은 사직하고 나옴
const presBest = id => {
  const b = poolBest(id, 'pres', null), m = figList().filter(f => f.party === id && (f.pos === 'd' || f.pos === 'pr' || (f.pos === 'gov' && !region(f).gact)) && !f.ban && f.age >= LAW.age.pres).reduce((a, f) => !a || slotScore(f, null) > slotScore(a, null) ? f : a, null);
  return !m ? b : !b || slotScore(m, null) > slotScore(b, null) ? m : b;
};
const presMP = (f, fame) => { if (f.pos === 'gov') figRun(f, f.k, '대선 출마 사직'); f.fame = Math.max(f.fame, fame); return { name: f.name, gender: f.gender, age: f.age, job: f.job, fame: f.fame, skill: f.skill, integ: f.integ, rec: f.rec, ban: f.ban, home: homeOf(f), person: f }; };
// ---------- 의원직이 비는 경로: 대통령 당선 | 유죄 확정 | 사퇴 | 비례 탈당 ----------
// 지역구 궐원은 보궐선거(election.js의 ByElection.create), 비례대표 궐원은 명부 차순위 승계(공직선거법 제200조 제2항)라 의석은 그 당 몫으로 남음
// 제명은 퇴직 사유가 아니라 무소속으로 직을 유지함(제192조 제4항). 비례대표가 스스로 탈당하면 퇴직
// '~로/~으로' 고르기(끝의 괄호 설명은 무시)
const withRoParticle = w => { const x = w.replace(/\([^)]*\)$/, '').trim(), c = x.charCodeAt(x.length - 1) - 0xAC00; return w + (c >= 0 && c <= 11171 && (c % 28 === 0 || c % 28 === 8) ? '로' : '으로'); };
// 우리 비례 의원이 물러나면 명부(S.prList: Person 참조 순서)의 다음 순번이 승계. 선거범죄 당선무효(noSucc)는 승계 불가(제200조 제2항 단서, 조문 원문은 확인하지 못함)
function prSucceed(p, why, noSucc) {
  const n = noSucc ? null : (GameState.current.prList || []).find(q => alive(q) && q !== p && !q.ban && !isMP(q) && !presLike(q));
  setPos(p, 'pool');
  if (n) { setPos(n, 'pr'); addLog(`${p.name} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위 ${n.name}이(가) 의원직을 승계했습니다.`, 'ok'); return n; }
  if (party('P').seatRec.pr > 0) { party('P').seatRec.pr--; GameState.current.vacant.push({ id: ++GameState.current.seq, pr: 1, from: 'P', why, d0: Clock.day }); addLog(`${p.name} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. ${noSucc ? '당선무효라 승계할 수 없어' : '승계할 후순위 후보가 없어'} 비례 의석이 비었습니다.`, 'bad'); }
  return null;
}
// 우리 인재 의원이 의원직을 잃음
function mpOut(p, why, noSucc) {
  const dk = p.pos === 'd' ? p.k : undefined;
  if (dk && party('P').seatRec.d[dk] > 0) { setPos(p, 'pool'); ByElection.create(dk, 'P', why, `${p.name} 의원`); }
  else if (isPR(p)) prSucceed(p, why, noSucc);
}
// 유죄 확정 등으로 우리 의석 하나가 사라짐(의원 인재 → 없으면 무명 의석). 잃었으면 true
function seatVoid(why, noSucc) {
  const ps = poolList().filter(p => p.pos === 'd'), pr = poolList().filter(isPR), p = ps.length ? pick(ps) : pr.length ? pick(pr) : null;
  if (p) { mpOut(p, why, noSucc); return true; }
  const ks = Object.keys(party('P').seatRec.d).filter(k => party('P').seatRec.d[k] > 0);
  if (ks.length) { ByElection.create(pick(ks), 'P', why); return true; }
  if (party('P').seatRec.pr > 0) { party('P').seatRec.pr--; GameState.current.vacant.push({ id: ++GameState.current.seq, pr: 1, from: 'P', why, d0: Clock.day }); return true; }
  return false;
}
// 우리 당 의원 사퇴 후 당선: 대통령에 당선된 현직 의원은 의원직을 잃음 — 헌법 제83조·국회법 제29조(의원은 국무총리·국무위원 외의 직을 겸할 수 없음). 낙선하면 의원직 그대로
const presSeatLost = p => mpOut(p, '대통령 당선(겸직 금지)');
// 다른 당 현직 의원이 의원직을 떠남(명부·교섭 명단에서 뺌)
function figLeave(f) { figDrop(GameState.current, f); keepIn(GameState.current, 'gone', m => m.id !== f.id); }
function figOut(f, why) {
  const d = f.pos === 'd', k = f.k, id = f.party, nm = `${figParty(f)} ${f.name} 의원`;
  figLeave(f);
  if (d) ByElection.create(k, id, why, nm);
  else { addLog(`${nm}이(가) ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위가 승계합니다.`); figSync(GameState.current); }
}
const figPresSeat = f => figOut(f, '대통령 당선(겸직 금지)');
// 현직이 다른 선거의 후보가 되어 직을 내려놓음. 의원이 지선(단체장)에 나가거나 단체장이 총선·대선에 나가면 선거일 30일·90일 전까지 사직해야 함(2026년 선관위 안내·공직선거법 제53조 — 조문 원문은 확인하지 못함)
// 게임은 공천 기간이 짧아 후보가 발표(등록)될 때 사직한 것으로 단순화. 그 사람은 후보 명부로 옮기고 직은 비움
function figRun(f, k, why) {
  const pos = f.pos, id = f.party, hk = f.k, nm = `${figParty(f)} ${f.name}`;
  f.home ??= f.k; f.pos = 'cand'; f.k = k;
  if (pos === 'd') ByElection.create(hk, id, why, `${nm} 의원`);
  else if (pos === 'gov') govVacate(hk, id, why, nm);
  else { addLog(`${nm} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위가 승계합니다.`); figSync(GameState.current); }
}
// 단체장이 물러남: 그 자리는 권한대행 체제가 되고(region.gact) 단체장 보궐선거를 치름(임기 6개월 미만이면 다음 지선까지 권한대행)
function govVacate(k, id, why, who) {
  if (id !== 'P') region(k).chief = undefined; // figSync가 권한대행 인물을 새로 채움(같은 이름의 중복 인물 방지)
  region(k).gact = { d0: Clock.day, why };
  ByElection.create(k, id, why, who, 'gov');
}
// 우리 당 단체장(인재)이 물러남. p가 없으면 이름 없는 단체장(공모 당선)
function govOutP(p, why, kk) {
  const k = kk ?? (isGovP(p) ? p.k : undefined);
  if (!k || region(k).govParty !== 'P') return;
  if (p) setPos(p, 'pool');
  pgovSync(GameState.current); // 이름 없는 권한대행
  govVacate(k, 'P', why, p ? p.name : '');
}
// ---------- 재·보궐선거 ----------
// 국회의원(지역구)·광역단체장 자리가 비면 그 자리만 따로 선거를 함. 일정은 Logic.byeDay(4월 첫 수요일, 사유가 일찍 확정되면 다른 선거와 같은 날: 의원 보궐은 지선·대선, 단체장 보궐은 총선·대선).
// 사유가 확정되고 임기 만료까지 6개월 미만이면 하지 않음(공직선거법 제201조): 의원은 다음 총선까지 공석, 단체장은 다음 지선까지 권한대행. 총선·지선이 열리면 남은 보궐·공석은 정리됨
const slotScore = p => Logic.candScore(p);
const poolBest = (id, kind, k, need, o = GameState.current) => (fpoolRows(id, o) || []).reduce((b, p) => p.ban || p.age < LAW.age[kind] || (need && p.gender !== need) || (b && slotScore(b, k) >= slotScore(p, k)) ? b : p, null);
function poolTake(id, b, o = GameState.current) { fpoolRemove(o, id, b); return b; }
// 다른 당 총선 지역구 공천에서 현역을 빼는 값: 결속 −3이 다음 선거까지 막아 줄 지지율(후보 점수로 0.1배). 계파가 없는 당은 0
const rCutCost = (c, id, pr) => c.type === 'nat' && !pr && isMajorRival(id) && party(id).unity != null ? Math.max(0.01, rUnityVal(id, 3) * 0.1) : 0;
function rivCut(c, id, k, f) {
  ffac(f); const cut = (c.rcut ??= {})[id] ?? 0, d = Math.min(3, 20 - cut); c.rcut[id] = cut + d; party(id).unity = clamp(party(id).unity - d, 0, 100); // 우리처럼 총선 한 번에 최대 −20
  if (random() >= clamp(0.2 + (50 - f.loy) / 100 + (sway(f) - 25) / 200, 0.1, 0.7)) { // 충성이 낮고 영향력이 클수록 탈당
    if (rTitles({ party: id, id: f.id }).length) rNews(id, `공천 탈락 ${f.name} 의원 "결과 수용"`); // 수용 입장은 대표·당직·계파 수장만 기사로
    return;
  }
  if (f.pos === 'd' && party(id).seatRec.d[f.k] > 0) { party(id).seatRec.d[f.k]--; party('O').seatRec.d[f.k] = (party('O').seatRec.d[f.k] || 0) + 1; f.party = 'O'; }
  (c.rebels ??= []).push({ k, name: f.name, party: id });
  rNews(id, `공천 탈락 ${f.name} 의원 탈당… ${region(k).n}에서 무소속 출마`);
}
const NEG_BASE = { meet: 0.7, pact: 0.4, mpMeet: 0.75, mpBill: 0.55, mpJoin: 0.12, outMeet: 0.8, outBack: 0.45, outJoin: 0.3 };
// 성공 확률과 근거(근거는 부호만 보여 줌)
// id: 상대 당(무당적 원외 인사면 null), mp: 상대 인물(의원·원외 인사)
function negOdds(kind, id, mp) {
  const f = [], add = (n, v) => (f.push([n, v]), v), join = /Join/.test(kind);
  const dist = Math.abs((mp && mp.ideo != null ? mp.ideo : party(id).ideo) - party('P').ideo);
  let p = NEG_BASE[kind];
  p += add('대표 역량', (player().skill - 55) / 150);
  if ((kind === 'pact' || kind === 'mpBill') && unityOn() && postOf('flr')) p += add('원내대표 역량', (postOf('flr').skill - 60) / 300);
  p += add('노선 차이', -dist * (join ? 0.2 : 0.12));
  if (party(id)?.rel !== undefined) p += add('당 관계', party(id).rel / (mp ? 400 : 250));
  if (mp) {
    p += add('개인 친분', mp.rel / 200);
    if (kind === 'mpBill' && rivFac(mp)) p += add('비주류라 당내 설득력 약함', -0.08);
    if (kind === 'mpJoin' && rivFac(mp)) p += add('비주류라 이적에 열려 있음', 0.1);
    if (join && id && (party(id).unity ?? 70) < 50) p += add('그 당 내분', (50 - party(id).unity) / 200);
    if (join && id) { p += add('당 충성도', -(mp.loyalty - 50) / 200); p += add('지지율 격차', clamp((GameState.current.pub.P - party(id).poll) / 100, -0.2, 0.2)); }
    if (kind === 'outBack' || kind === 'outJoin') p += add('상대 체급', -(mp.fame - 25) / 250);
  } else {
    p += add('체급 차이', clamp((seatTotal('P') - seatTotal(id)) / 300, -0.25, 0.1));
    if (presidency.party === id && !presidency.ruling()) p += add('여야 관계', -0.08);
  }
  return { p: Logic.okP(clamp(p, 0.02, 0.95), difficulty().fail), f: f.filter(x => Math.abs(x[1]) >= 0.02) }; // 난이도: 실패 몫을 줄임(화면의 성공 가능성도 같은 값)
}
const oddsHTML = o => `성공 가능성 <b>${o.p >= 0.7 ? '높음' : o.p >= 0.45 ? '보통' : o.p >= 0.2 ? '낮음' : '희박'}</b>${o.f.length ? ` | ${o.f.map(([n, v]) => `${n} ${v > 0 ? '▲' : '▼'}`).join(' ')}` : ''}`;
function negWhy(cdk) {
  if (GameState.current.over) return '게임 종료';
  if (left) return '턴 진행 중';
  if (GameState.current.ap < 1) return '행동력 소진';
  if ((GameState.current.cd[cdk] || 0) > Clock.day) return `${Math.ceil((GameState.current.cd[cdk] - Clock.day) / TURN)}턴 후 다시 가능`;
  return '';
}
// 교섭 실행: 비용·행동력 차감 → 판정 → 성공 시 대표 역량 성장
function negotiate(cdk, cost, odds, win, lose, who) {
  if (negWhy(cdk) || GameState.current.money < dCost(cost)) return;
  if (who) who.met = 1; // 교섭한 사람: 이후 친분·대화 내역을 지우지 않음
  spend(cost, '교섭'); GameState.current.ap--; GameState.current.cd[cdk] = Clock.day + 14;
  const ok = random() < odds.p, L_ = player();
  if (ok && L_.skill < 95 && random() < 0.15) L_.skill++; // 협상 경험
  leadFame(ok ? 1 : 0.3);
  ScreenRequests.closeModal(); info(ok ? '교섭 성공' : '교섭 결렬', ok ? win() : lose(), !ok);
}
const ctxHTML = id => { const l = GameState.current.relLog.filter(x => x.id === id).slice(-5).reverse(); return l.length ? `<ul class="log">${l.map(x => `<li><time>${fdate(x.d)}</time><span>${escapeHtml(x.t)} <b class="${x.v >= 0 ? 'ok' : 'bad'} num">${x.v > 0 ? '+' : ''}${x.v}</b></span></li>`).join('')}</ul>` : '<p class="small muted">아직 주고받은 일이 없습니다.</p>'; };
function negModal(id) {
  const n = party(id).name;
  const deals = [
    { k: 'meet', t: '대표 회동', d: '관계를 다집니다.', c: 5e6,
      win: () => { relAdd(id, 8, '대표 회동'); PlayerStanding.fame += 0.5; return `${n} 대표와 회동했습니다. 분위기가 좋았습니다.`; },
      lose: () => { relAdd(id, -3, '회동 결렬'); return `${n} 대표와의 회동이 냉랭하게 끝났습니다.`; } },
    ...(seatTotal('P') && !(GameState.current.pacts[id] > Clock.day) ? [{ k: 'pact', t: '법안 공조 협약 (6개월)', d: `${n} 의원들이 우리 법안에 훨씬 우호적이 됩니다.`, c: 1e7,
      win: () => { GameState.current.pacts[id] = Clock.day + 182; relAdd(id, 5, '법안 공조 협약'); return `${n}과(와) 법안 공조 협약을 맺었습니다. ${fdate(GameState.current.pacts[id])}까지 유효합니다.`; },
      lose: () => { relAdd(id, -3, '공조 협상 결렬'); return `${n}이(가) 공조 제안을 거절했습니다.`; } }] : []),
  ];
  const w = negWhy('neg:' + id);
  ScreenRequests.openModal({
    title: `${n}과(와) 교섭`, wide: true,
    html: `<p class="small">${n} | ${seatTotal(id)}석 | ${IDEO[Math.round(party(id).ideo)]} | 관계 <b>${REL_N(party(id).rel)} (${Math.round(party(id).rel)})</b>${GameState.current.pacts[id] > Clock.day ? ` | <b class="ok">공조 협약 중 (~${fdate(GameState.current.pacts[id])})</b>` : ''}</p>
      <p class="small muted">협상가: ${escapeHtml(player().name)} 대표 (역량 ${player().skill})</p>
      <h3 style="margin-top:10px">그동안의 일</h3>${ctxHTML(id)}
      ${w ? `<p class="warn small">${w}</p>` : ''}
      <div class="choices">${deals.map((x, i) => { const o = negOdds(x.k, id); return `<button class="btn" data-deal="${i}" ${w || GameState.current.money < dCost(x.c) ? 'disabled' : ''}>${x.t} | ${formatWon(dCost(x.c))}<small>${x.d}<br>${oddsHTML(o)}</small></button>`; }).join('')}</div>`,
    buttons: [{ t: '닫기' }],
    onOpen: m => m.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => { const x = deals[+b.dataset.deal]; negotiate('neg:' + id, x.c, negOdds(x.k, id), x.win, x.lose); }),
  });
}
// 친분 쌓기 자리에서 듣는 정치 얘기. 게임 상태(숨긴 일·계류 법안·선거 일정)에서 뽑으니 귀띔은 대체로 맞음
// 친분이 두터우면(우호 이상) 속 얘기도 해 줌: 우리 당 의혹이 새고 있다는 귀띔, 우리 법안에 대한 그 당 표심
const RUMORS = ['사무총장이 공천 대가로 돈을 받았다', '지도부가 비례대표 순번을 두고 뒷거래를 했다', '대표 측근이 기업 후원금을 쪼개 받았다', '중진 의원 몇이 탈당을 저울질한다', '불리한 여론조사 결과를 지도부가 덮었다', '당직자 갑질 제보가 내부에서 묵살됐다'];
// 들어맞을 확률: 친분 0 → 20%, 50 → 55%, 100 → 90%
const talkTrue = m => clamp(0.2 + m.rel * 0.007, 0.1, 0.9);
// 얘기 셋째 칸(q)은 몇 주 뒤 실제로 벌어질 일(talkReal). 기조·의견은 친분만큼 맞는 말을 하고, 아니면 엇나간 말을 함
// 교섭 상대가 주로 듣는 얘기: 정치인(의원·당협위원장 등)이면 출신 직업, 아니면 지금 직업으로 갈림
const talkJob = m => m.title && !outK(m).pol ? m.title : m.job || '정치인';
const JOB_CAT = [[/검사|판사|변호사/, 'law'], [/언론/, 'press'], [/방송|유튜버/, 'bcast'], [/기업/, 'biz'], [/고위공무원|장관/, 'admin'], [/시민|노동|청년|원로/, 'civic'], [/교수/, 'edu'], [/장성/, 'mil'], [/의사/, 'med']];
const jobCat = m => (JOB_CAT.find(([rx]) => rx.test(talkJob(m))) || [0, 'pol'])[1];
// 직업군별로 자주 꺼내는 얘기(배율, 없으면 1). inc 의혹·사건 | warn 우리 당 의혹 | whip 표 단속 | stance 법안 기조 | opinion 사건 의견 | camp 선거 공략 | mood 지역 민심 | nom 공천 내정 | apt 인물평
const CAT_W = {
  law: { inc: 3, warn: 2, opinion: 0.6 }, press: { inc: 2.5, warn: 2, opinion: 1.5, apt: 1.2 }, bcast: { inc: 2.5, opinion: 1.5, stance: 0.4 },
  biz: { inc: 2, camp: 1.3, opinion: 0.6 }, admin: { inc: 1.3, stance: 2, whip: 2, apt: 2 }, civic: { mood: 3, opinion: 2, inc: 0.6 },
  edu: { opinion: 2.5, stance: 1.5, inc: 0.6 }, mil: { opinion: 1.5, inc: 0.8 }, med: { opinion: 1.5, mood: 1.5, inc: 0.6 }, pol: { nom: 3, camp: 2, whip: 1.5, mood: 1.5, apt: 1.5 },
};
// 어디서 들은 얘기인지(말투)와 대화 내역 꼬리표
const SRC = { law: '검찰 쪽 아는 사람 말로는', press: '기자들 말로는', bcast: '제보 들어온 건데,', biz: '업계에선', admin: '관가에선', civic: '현장에선', edu: '학교 쪽에선', mil: '군 선후배들 사이에선', med: '병원 쪽에선', pol: '여의도에선' };
const TAG = { law: '수사 정보', press: '취재 정보', bcast: '루머', biz: '업계 소문', admin: '관가 소식', civic: '현장 얘기', mil: '군 소식', pol: '의혹' };
// 사건 귀띔: 아직 보도 안 된 사건 하나. 그 사건을 알 만한 직업이면 더 자주·정확히 들음. 틀리면 엉뚱한 사람 얘기(현실이 되지 않음)
function incSay(m, cat, tp) {
  const xs = GameState.current.inc.filter(x => x.person !== (figOfTalk(m) ?? m) && incWho(x)), wt = x => incT(x).cats.includes(cat) ? 3 : cat === 'press' ? 1.5 : 0.4;
  if (!xs.length) return null;
  let r = random() * sum(xs.map(wt)), x = xs[0];
  for (const y of xs) if ((r -= wt(y)) < 0) { x = y; break; }
  const ok = random() < clamp(tp + (incT(x).cats.includes(cat) ? 0.15 : 0) + (cat === 'press' ? 0.1 : 0) - (cat === 'bcast' ? 0.2 : 0), 0.05, 0.95);
  const say = (w, d, party) => party ? `${SRC[cat]} ${w} 쪽에서 ${d}는 얘기가 있어요.` : `${SRC[cat]} ${w}의 ${d} 건이 곧 문제가 될 거래요.`;
  const when = cat === 'press' ? (x.at - Clock.day <= 21 ? ' 기사가 곧 나올 것 같아요.' : ' 기사로 나오려면 아직 좀 걸린대요.') : '';
  if (ok) return [TAG[cat] || '소문', say(incWho(x), x.d, x.k === 'party') + when, null, 'inc', x.id, { person: x.person, party: x.party, ik: x.k, d: x.d }];
  const f = pick(figList().filter(y => y !== figOfTalk(m))), fk = pick(INC); // 헛소문(고발해 봐야 틀린 걸 앎)
  return f && [TAG[cat] || '소문', say(figWho(f), fk.d) + when, null, 'inc', null, { person: f, party: f.party, ik: fk.k }];
}
// 공천 내정: 상대 당이 아직 발표 안 한 자리 하나를 미리 정해 두고 귀띔(친분만큼 맞음)
function nomSay(own, tp) {
  const c = Calendar.camps().find(c => Election.planned(c) && c.type !== 'pres' && Clock.day <= c.day - LAW.regDeadline[c.type]); if (!c || !own) return null;
  const by = {}; for (const [key, s] of Election.slots(c)) if (s[own] && !rvOut(s[own])) (by[raceReg(c, key)] ??= []).push(s); // 지역별로 아직 발표 안 한 자리
  const ks = regionList.filter(r => by[r.k]); if (!ks.length) return null;
  const k = pick(ks).k, x = pick(by[k])[own];
  x.person ??= rvPick(c, k, own, new Set(rvFids(c)));
  const f = figureById(x.person), right = random() < tp, name = right ? f.name : genName(f.gender, f.age), job = right ? f.job : pick(FIG_JOBS);
  return ['공천 정보', `${c.name} ${region(k).n} 공천은 ${job} 출신 ${name} 씨로 정해졌대요. 발표는 ${fdate(x.at)}쯤이고요.`, null, 'nom'];
}
// 인물평 한마디: 숨은 특기(가장 강한·약한 분야, 고르면 '두루') 또는 행정 성향(30%). who 없으면 본인 얘기. ok가 아니면 엇나간 말(약한 분야를 강하다고 함)
const STY = ['일단 밀어붙이는', '무리하지 않고 무난하게 가는', '돌다리도 두들겨 보고 건너는'];
function aptLine(p, who, ok) {
  const cs = Logic.PJ_CATS.slice().sort((a, b) => p.apt[b] - p.apt[a]), si = p.st > 0.3 ? 0 : p.st < -0.3 ? 2 : 1;
  if (random() < 0.3) { const i = ok ? si : pick([0, 1, 2].filter(j => j !== si)); return who ? `${who} 말이에요, ${STY[i]} 스타일이에요.` : `저는 ${STY[i]} 편이에요.`; }
  if (ok && p.apt[cs[0]] - p.apt[cs[3]] < 6) return who ? `${who} 말이에요, 딱히 튀는 분야 없이 고르게 해요.` : '저는 어느 한 분야보다는 두루 하는 편이에요.';
  const [st, wk] = ok ? [cs[0], cs[3]] : [cs[3], pick(cs.slice(0, 3))];
  return who ? `${who} 말이에요, ${PJ_N[st]} 쪽엔 밝은데 ${PJ_N[wk]} 쪽은 영 서툴러요.` : `저야 원래 ${PJ_N[st]} 쪽이 전문이죠. ${PJ_N[wk]} 쪽은 솔직히 잘 몰라요.`;
}
// 교섭 자리의 인물평: 다른 당 대통령 25%, 아니면 다른 당 지사 50% | 대화 상대 본인 30% | 교섭 명단의 다른 의원 20%. 친분만큼 맞음(tp)
// presAb: 대통령 인물평의 대상 키(임기·이름별, 권한대행은 따로)
const presAb = () => `pres:${presidency.since}:${presidency.name}`;
function aptSay(m, tp) {
  const P = presidency; if (P?.name && P.party !== 'P' && random() < 0.25) return aptOf(P) && ['인물평', aptLine(P, `${partyName(P.party)} ${P.name} 대통령${P.acting ? ' 권한대행' : ''}`, random() < tp), null, 'apt', null, null, presAb()];
  const r = random(), me = figOfTalk(m) != null ? figureById(figOfTalk(m)) : m, gs = rgovKs().filter(k => govFig(k) && govFig(k) !== me), ms = mpList().filter(x => x !== m && figureById(x.id));
  const [p, who] = r < 0.5 && gs.length ? (k => [govFig(k), govWho(k)])(pick(gs)) : r < 0.8 || !ms.length ? [me, null] : (x => [figureById(x.id), `${party(x.party).label} ${x.name} 의원`])(pick(ms));
  return aptOf(p) && ['인물평', aptLine(p, who, random() < tp), null, 'apt', null, null, figList().includes(p) ? p : null]; // 끝: 누구 얘기인지(명부 Person 참조, 입장 고르는 창에 모아 봄. 대통령은 직 키 문자열)
}
// 우리 당 인물과 대화(행동력 1, 같은 사람은 4턴에 한 번): 본인이 말하는 자기 강점·성향. 청렴이 낮을수록 약한 분야를 강하다고 자랑함(맞을 확률 청렴 0 → 30%, 100 → 90%)
const ptalkWhy = p => GameState.current.ap < 1 ? '행동력이 부족합니다.' : (p.tcd || 0) > Clock.day ? `${Math.ceil((p.tcd - Clock.day) / TURN)}턴 후 다시 대화할 수 있습니다.` : '';
function poolTalk(id) {
  const p = aptOf(person(id)); if (!p || p.leader || ptalkWhy(p)) return;
  GameState.current.ap--; p.tcd = Clock.day + 4 * TURN;
  const t = aptLine(p, null, random() < 0.3 + (p.integ ?? 60) * 0.006);
  pushCap(p.talk ??= [], { id: ++GameState.current.seq, d: Clock.day, k: '인물평', t }, TALK_N);
  ScreenRequests.closeModal(); info(`${p.name}와(과) 대화`, `"${t}"`);
}
// 친분 쌓기 자리에서 듣는 얘기. 게임 상태(숨은 사건·계류 법안·선거 일정·지역 민심)에서 뽑으니 귀띔은 대체로 맞음
function gossip(member) {
  const own = [...TR_IDS].includes(member.party) ? member.party : null, near = member.rel >= 20, upcoming = nextElection(), truth = talkTrue(member), cat = jobCat(member);
  const others = [...TR_IDS].filter(id => id !== own), mine = assembly.ourBills(), theirs = own ? assembly.rivalBills().filter(b => b.by === own) : [];
  // 인물 대화의 사건 의견 후보: 법안 진행 소식(ref)은 옛 S.wire에 없었으므로 뺌(옛 동작 유지)
  const news = press.all().filter(x => x.c !== 'gov' && x.ref == null && Clock.day - x.d < 21), STANCE = ['찬성 쪽으로 기울었어요', '의원들 생각이 갈려 있어요. 설득하면 넘어올 사람도 있고요', '반대 기류가 강해요'];
  // 그 당(20석 이상) 대표·당직자·계파 수장은 당내 분위기도 말함
  const inner = rTitles(member).length > 0, rivalExtra = inner && rxOf(own);
  const uni = party(own).unity ?? 70, unityLevel = uni >= 70 ? 0 : uni >= 50 ? 1 : uni >= 30 ? 2 : 3;
  const INNER = ['저희 당은 요즘 분위기 좋아요. 지도부 중심으로 잘 뭉쳐 있어요.', '저희 당이 겉으론 조용한데 물밑에선 불만이 조금씩 쌓이고 있어요.', '저희 당 의원들 불만이 커요. 표결 때 이탈표가 나와도 이상하지 않아요.', '저희 당 분위기 심각해요. 따로 살림 차리자는 얘기까지 나와요.'];
  const says = [
    inner && ['당내 분위기', INNER[random() < truth ? unityLevel : pick([0, 1, 2, 3].filter(j => j !== unityLevel))], null, 'inner'],
    inner && rivalExtra.dem && ['당내 분위기', `저희 당에서 '${rivalExtra.dem.t}' 요구가 나와서 지도부가 고민이 많아요.`, null, 'inner'],
    near && GameState.current.risks.length && ['의혹', `${SRC[cat]} ${party('P').name} '${pick(GameState.current.risks).label}' 얘기가 돈대요. 조심하시는 게 좋겠어요.`, null, 'warn'],
    incSay(member, cat, truth), incSay(member, cat, truth),
    nomSay(own, truth),
    aptSay(member, truth),
    theirs.length && (b => ['예정 활동', `저희 당은 '${b.t}'을(를) 이번에 꼭 통과시키려고 표 단속에 들어갈 거예요.`, { kind: 'whip', id: own, bid: b.id }, 'whip'])(pick(theirs)),
    near && own && mine.length && (b => { const a = billAgree(b, own), i = a >= 0.6 ? 0 : a <= 0.35 ? 2 : 1; return ['예상 기조', `${party('P').name}의 '${b.t}' 말인데, 저희 당은 ${STANCE[random() < truth ? i : pick([0, 1, 2].filter(j => j !== i))]}.`, null, 'stance']; })(pick(mine)),
    news.length && ['사건 의견', `'${pick(news).t}' 보셨어요? ${pick(['여의도는 온통 그 얘기예요.', '오래 갈 것 같아요.', '일주일이면 잊힐 거예요.', '다들 표정 관리 중이에요.'])}`, null, 'opinion'],
    upcoming && (id => (r => ['예정 활동', `${upcoming.name}(D-${upcoming.day - Clock.day}) 앞두고 ${own ? '저희 당은' : `${partyName(id)} 쪽은`} ${r.n}에 공을 많이 들일 거래요.`, { kind: 'camp', id, k: r.k, ek: upcoming.key }, 'camp'])(pick(regionList)))(own || pick(others)),
    // 지역 민심: 그 지역 우리 지지가 전국보다 높은지(친분만큼 맞게 말함)
    (r => { const up = (regSupport(r.k) >= GameState.current.support) === (random() < truth); return ['지역 민심', `요즘 ${r.n} 민심이 ${party('P').name}에 ${up ? '나쁘지 않대요. 해볼 만하다고들 해요' : '싸늘하대요. 공을 더 들이셔야겠어요'}.`, null, 'mood']; })(pick(regionList)),
  ].filter(Boolean);
  const seen = (member.talk || []).slice(-3).map(x => x.t), pool = says.filter(x => !seen.includes(x[1])), candidates = pool.length ? pool : says; // 최근 3번 한 얘기는 되풀이하지 않음
  const weightOf = x => x[3] === 'inner' ? 3 : CAT_W[cat]?.[x[3]] ?? 1; // 당내 사정은 맡은 자리가 있으면 자주 꺼냄
  let roll = random() * sum(candidates.map(weightOf)), pickd = candidates[0];
  for (const x of candidates) if ((roll -= weightOf(x)) < 0) { pickd = x; break; }
  const [k, text, quality, , iid, ref, ability] = pickd, talkId = ++GameState.current.seq;
  const who = ref?.person ? (ref.person.box === 'pool' ? 'p' : 'f') + ref.person.id : typeof ability === 'string' ? 'pres' : ability ? 'f' + ability.id : null;
  infoWho = who && who !== 'f' + figOfTalk(member)?.id ? who : null; // 대화 상대 본인 얘기면 안 띄움
  member.talkN = (member.talkN ?? member.talk?.length ?? 0) + 1; pushCap(member.talk ??= [], { id: talkId, d: Clock.day, k, t: text, ...(iid ? { iid } : {}), ...(ref ? { ref } : {}), ...(ability != null ? { ab: ability } : {}) }, TALK_N);
  if (quality && random() < truth) later(randomBetween(14, 49), { ev: 'talkReal', tid: talkId, who: member.name, ...quality });
  return ` 식사 자리에서 이런 얘기를 들었습니다.\n\n"${text}"`;
}
// own: 우리 당 사람(친분 대신 대화하기로 들은 말)
const talkHTML = (m, own) => `<h3 style="margin-top:14px">${own ? '들은 말' : `대화 내역 ${infoTip(`<p class="tip">친분이 두터운 사람의 말일수록 들어맞습니다. 루머·의혹·예정 활동은 몇 주 뒤 실제로 벌어지기도 합니다(지금 친분이면 ${Math.round(talkTrue(m) * 100)}%).</p>`)}`}</h3>${m.talk?.length ? `<ul class="log">${[...m.talk].reverse().map(x => `<li><time>${fdate(x.d)}</time><span>${escapeHtml(x.t)} <span class="pill">${x.k}</span>${x.hit ? ' <span class="pill ok">현실이 됨</span>' : ''}</span></li>`).join('')}</ul>` : `<p class="small muted">${own ? '대화하기·당내 면담으로 들은 이야기가 여기에 모입니다.' : '친분 쌓기 자리에서 들은 이야기가 여기에 모입니다.'}</p>`}`;
// 교섭 인물 정보: m12 원내 의원 | o5 원외 인사
// 우리 당 광역단체장(인재풀 사람, 없으면 옛 저장 파일의 이름만 남은 기록)
function govInfo(k) {
  const p = region(k).chief; if (!p) return;
  const q = { ...p, fame: p.fame ?? 0, skill: p.skill ?? 50, home: p.home };
  ScreenRequests.openModal({ title: p.name, html: p.id != null && person(p.id) ? poolCard(person(p.id), { extra: `<div class="extra">행정 지지도 ${Math.round(region(k).ops ?? 50)}</div>` })
    : dosCard(q, { c: party('P').color, bd: 'city', info: [escapeHtml(party('P').name), ...basicInfo(p)], roles: [region(k).title], rec: p.rec, hide: p.integ == null, extra: `<div class="extra">행정 지지도 ${Math.round(region(k).ops ?? 50)}</div>` }), buttons: [{ t: '닫기' }] });
}
// 우리 당 인재 프로필
function poolInfo(id) {
  const p = poolList().find(x => x.id === id); if (!p) return;
  const w = !p.leader && ptalkWhy(p);
  ScreenRequests.openModal({ title: p.name, wide: !p.leader, html: `${p.leader ? '' : `<div class="pi2"><div class="pi2t">${talkHTML(p, 1)}</div><div>`}${poolCard(p)}
      ${p.leader ? '' : `<div class="choices${unityOn() ? ' g2' : ''}"><button class="btn" data-pchat ${w ? 'disabled' : ''}>대화하기<small>본인이 말하는 잘하는 분야·성향${w ? `<br><span class="warn">${escapeHtml(w)}</span>` : ''}</small></button>${unityOn() ? `<button class="btn" data-pmeet ${meetWhy(p) ? 'disabled' : ''}>당내 면담<small>충성도↑, 당내 소문${p.fac && facHead(p.fac) === p ? ', 계파 수장이라 결속↑' : ''}${meetWhy(p) ? `<br><span class="warn">${escapeHtml(meetWhy(p))}</span>` : ''}</small></button>` : ''}</div></div></div>`}`,
    buttons: [{ t: '닫기', pri: true }], onOpen: m => { m.querySelector('[data-pchat]')?.addEventListener('click', () => { ScreenRequests.sfx('click'); poolTalk(p.id); }); m.querySelector('[data-pmeet]')?.addEventListener('click', () => { ScreenRequests.sfx('click'); poolMeet(p.id); }); } });
}
const figPos = f => ({ d: `${region(f).n} 지역구 국회의원`, pr: '비례대표 국회의원', gov: region(f).title, min: cabN(f), cand: `${region(f).n} 후보` })[f.pos];
function figInfo(id) {
  const f = figureById(id); if (!f) return;
  const pos = figPos(f);
  ScreenRequests.openModal({ title: f.name, html: `${dosCard(f, { c: party(f.party).faceColor, info: [escapeHtml(figParty(f)), ...basicInfo(f)], roles: [pos], rec: f.rec, sw: rivSw(f), ...figTags(f) })}
      <p class="tip">공직선거 후보와 당선인은 전과 기록이 공개됩니다(공직선거법 제49조).</p>
      ${f.news?.length ? `<h3 style="margin-top:14px">보도된 의혹</h3><ul class="log">${[...f.news].reverse().map(x => `<li><time>${fdate(x.d)}</time><span>${escapeHtml(x.t)}</span></li>`).join('')}</ul>` : ''}
      ${f.pos === 'd' ? '' : '<p class="tip">교섭 명단에는 지역구 국회의원만 넣을 수 있습니다.</p>'}`,
    buttons: [...(f.pos === 'd' ? [{ t: '교섭 명단에 추가', fn: () => { mpOf(GameState.current, f); ScreenRequests.toast(`${f.name} 의원(${figParty(f)} | ${region(f).n}) | 교섭 탭에서 만날 수 있습니다.`, '', '교섭 명단 추가'); ScreenRequests.renderAll(); } }] : []), { t: '닫기', pri: true }] });
}
function personInfo(key) {
  if (key[0] === 'f') return figInfo(+key.slice(1));
  if (key[0] === 'p') return poolInfo(+key.slice(1));
  if (key[0] === 'g') return govInfo(key.slice(1));
  const mp = key[0] === 'm', m = (mp ? mpList() : outList()).find(x => x.id === +key.slice(1)); if (!m) return;
  const c = mp ? partyColor(m.party) : m.party ? partyColor(m.party) : '#64748B', open = recOpen(m, mp);
  ScreenRequests.openModal({ title: m.name, wide: true, html: `<div class="pi2"><div class="pi2t">${talkHTML(m)}</div><div>${dosCard(m, { c, bd: mp ? 'na' : 'hq', info: [escapeHtml(mp ? party(m.party).label : m.party ? party(m.party).name : '무당적'), ...basicInfo({ ...m, job: mp || outK(m).pol ? talkJob(m) : '', home: undefined, k: undefined }), mp ? '' : `${region(m).n} 기반`], roles: [mp ? `${region(m).n} 지역구 국회의원` : m.title], rec: open ? m.rec : null, hide: !open, sw: rivSw(figureById(figOfTalk(m))), extra: `<div class="extra">개인 친분 ${REL_N(m.rel)} (${Math.round(m.rel)})</div>`, ...(mp ? figTags(figureById(figOfTalk(m))) : {}) })}
      ${open ? `<p class="tip">${mp ? '현직 국회의원이라 전과 기록이 공개돼 있습니다(공직선거법 제49조)' : m.kind === 'exMin' ? '장관 인사청문 때 범죄경력이 제출돼 공개돼 있습니다(인사청문회법)' : '선거에 나갔던 인물이라 전과 기록이 공개돼 있습니다(공직선거법 제49조)'}.</p>`
        : '<p class="tip" style="margin-top:10px">청렴도와 전과는 영입한 뒤에 알 수 있습니다.</p>'}</div></div>`,
    buttons: [...(mp ? [{ t: '교섭 명단에서 빼기', fn: () => { if (figureById(m.id)) delete m.neg; else removeFrom(GameState.current, 'gone', m); ScreenRequests.toast(`${m.name} 의원 | 다시 넣으면 그동안의 친분이 이어집니다.`, '', '교섭 명단 제외'); ScreenRequests.renderAll(); } }]
      : [{ t: m.neg ? '교섭 명단에서 빼기' : '교섭 명단에 추가', fn: () => { m.neg = m.neg ? 0 : 1; ScreenRequests.toast(m.neg ? `${m.name} ${m.title} | 교섭 탭에서 만날 수 있습니다.` : `${m.name} ${m.title} | ${talked(m) ? '교섭한 적이 있어 명부에 계속 남고 친분·대화 내역도 그대로입니다.' : '명단에 없으면 3턴마다 명부에서 새 인물로 바뀝니다.'}`, '', m.neg ? '교섭 명단 추가' : '교섭 명단 제외'); ScreenRequests.renderAll(); } }]), { t: '닫기', pri: true }] });
}
function negMpModal(mid) {
  const member = mpList().find(x => x.id === mid); if (!member) return;
  const pn_ = member.party === 'O' ? '무소속' : party(member.party).name, who = `${member.name} 의원(${pn_}·${region(member).n})`;
  const deals = [
    { k: 'mpMeet', t: '친분 쌓기', d: '식사하며 개인적 신뢰를 쌓고 정치권 이야기를 듣습니다.', c: 3e6,
      win: () => { member.rel = clamp(member.rel + 12, -100, 100); relAdd(member.party, 1, `${member.name} 의원과 회동`); return `${who}과(와) 가까워졌습니다.${gossip(member)}`; },
      lose: () => { member.rel -= 3; return `${who}이(가) 바쁘다며 자리를 피했습니다.`; } },
    ...(assembly.ourBills().length ? [{ k: 'mpBill', t: '법안 협조 요청', d: `계류 중인 우리 법안 전체에 ${pn_} 의원들의 찬성을 끌어옵니다. 그 의원의 당내 영향력이 클수록 많이 움직입니다.`, c: 5e6,
      win: () => { assembly.ourBills().forEach(b => { b.plob ??= {}; b.plob[member.party] = (b.plob[member.party] || 0) + (rivFac(member) ? 0.04 : 0.08) * swMul(figureById(member.id)); /* 주류가, 영향력이 큰 의원이 나설수록 당을 더 크게 움직임 */ }); member.rel += 3; return `${who}이(가) 같은 당 의원들을 설득해 주기로 했습니다.`; },
      lose: () => { member.rel -= 2; return `${who}이(가) "당론을 거스를 수 없다"며 거절했습니다.`; } }] : []),
    { k: 'mpJoin', t: '입당(이적) 제안', d: '성공하면 그 지역구 의석이 우리 당으로 넘어옵니다. 상대 당이 불쾌해하고, 그 의원의 당내 영향력이 클수록 더 크게 반발합니다.', c: 3e7,
      win: () => {
        party(member.party).seatRec.d[member.k]--; party('P').seatRec.d[member.k] = (party('P').seatRec.d[member.k] || 0) + 1;
        const fg = figureById(member.id); delete member.neg; relAdd(member.party, -Math.round(15 * swMul(fg)), `${member.name} 의원 빼가기`);
        joinPool(member, { job: `전 ${pn_} 의원`, mov: 1, pos: 'd', k: member.k, home: member.k, ...talkKeep(member), ...aptKeep(fg || member) }, undefined, { ...member, age: fg?.age || member.age, wins: fg?.wins }); // 같은 인물이 인재풀로(사건·참조는 그대로)
        ScreenRequests.checkAch(); return `${who}이(가) 우리 당에 입당했습니다! 의석이 1석 늘었습니다.`;
      },
      lose: () => { member.rel -= 8; if (random() < 0.5) { relAdd(member.party, -Math.round(6 * swMul(figureById(member.id))), `${member.name} 의원 영입 시도`); return `${who}이(가) 거절했고, 영입 시도가 언론에 새어 나갔습니다.`; } return `${who}이(가) 정중히 거절했습니다.`; } },
  ];
  const reason = negWhy('neg:' + member.id), titles = rTitles(member);
  ScreenRequests.openModal({
    title: `${member.name} 의원과 교섭`, wide: true,
    html: `<p class="small">${pn_} | ${region(member).n} 지역구 | 역량 ${member.skill} | 당 충성도 ${member.loyalty >= 70 ? '높음' : member.loyalty >= 45 ? '보통' : '낮음'}${titles.map(t => ` | <b>${t}</b>`).join('')}${rivFac(member) && !titles.some(t => t.endsWith('수장')) ? ' | 비주류' : ''} | 개인 친분 <b>${REL_N(member.rel)} (${Math.round(member.rel)})</b>${member.party in GameState.current.parties ?` | ${pn_}과의 관계 ${REL_N(party(member.party).rel)}` : ''}</p>
      <p class="small muted">협상가: ${escapeHtml(player().name)} 대표 (역량 ${player().skill})</p>
      ${reason ? `<p class="warn small">${reason}</p>` : ''}
      <div class="choices">${deals.map((x, i) => `<button class="btn" data-deal="${i}" ${reason || GameState.current.money < dCost(x.c) ? 'disabled' : ''}>${x.t} | ${formatWon(dCost(x.c))}<small>${x.d}<br>${oddsHTML(negOdds(x.k, member.party, member))}</small></button>`).join('')}</div>`,
    buttons: [{ t: '닫기' }],
    onOpen: el => el.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => { const x = deals[+b.dataset.deal]; negotiate('neg:' + member.id, x.c, negOdds(x.k, member.party, member), x.win, x.lose, member); }),
  });
}
// 원외 인사: 지지 선언·영입. 의석은 없지만 이름값과 지역 기반이 있음
function negOutModal(oid) {
  const outsider = outList().find(x => x.id === oid); if (!outsider) return;
  const aff = outsider.party ? `${party(outsider.party).name} 소속` : '무당적', who = `${outsider.name} ${outsider.title}`;
  const deals = [
    { k: 'outMeet', t: '친분 쌓기', d: '만나서 조언을 구하고 신뢰를 쌓으며 정치권 이야기를 듣습니다.', c: 3e6,
      win: () => { outsider.rel = clamp(outsider.rel + 12, -100, 100); return `${who}과(와) 가까워졌습니다.${gossip(outsider)}`; },
      lose: () => { outsider.rel -= 3; return `${who}이(가) 일정을 이유로 만남을 미뤘습니다.`; } },
    { k: 'outBack', t: '지지 선언 요청', d: `이름값만큼 인지도가 오르고 ${region(outsider).n} 당원이 늡니다.${outsider.party ? ` ${party(outsider.party).name}은 불쾌해합니다.` : ''}`, c: 1e7,
      win: () => { PlayerStanding.fame += outsider.fame / 15; region(outsider).addMembers(outsider.fame * 15); PlayerStanding.trust += 0.5; outsider.rel += 5; if (outsider.party) relAdd(outsider.party, -3, `${outsider.name} ${outsider.title} 지지 선언`); rnews(outsider.k, `${outsider.name} ${outsider.title}, ${party('P').name} 지지 선언`); return `${who}이(가) 우리 당 지지를 선언했습니다.`; },
      lose: () => { outsider.rel -= 3; return `${who}이(가) "아직은 때가 아니다"라며 거절했습니다.`; } },
    { k: 'outJoin', t: '영입 제안', d: '성공하면 인재로 합류합니다. 다음 선거 후보로 쓸 수 있습니다.', c: 2e7,
      win: () => {
        keepIn(GameState.current, 'outs', x => x !== outsider); addTo(GameState.current, 'outs', genOut(GameState.current)); if (outsider.party) relAdd(outsider.party, -Math.round(8 * swMul({ ...outsider, id: -1 })), `${outsider.name} ${outsider.title} 영입`); // 원외 인사도 그 당 영향력만큼(당직은 없다고 봄) S.fame += 1; // 영입한 만큼 새 인사로 채움
        const tt = outsider.title, kd = outsider.kind; joinPool(outsider, { job: tt, ...(outsider.party && { mov: 1 }), home: outsider.k, ...talkKeep(outsider), ...aptKeep(outsider) }, [40, 68]);
        lateRec(outsider, tt, kd);
        return `${who}이(가) 우리 당에 합류했습니다! 인재 탭에서 볼 수 있습니다.`;
      },
      lose: () => { outsider.rel -= 6; return `${who}이(가) 영입 제안을 거절했습니다.`; } },
  ];
  const reason = negWhy('neg:' + outsider.id);
  ScreenRequests.openModal({
    title: `${outsider.name} ${outsider.title}과(와) 교섭`, wide: true,
    html: `<p class="small">${aff} | ${region(outsider).n} 기반 | 인지도 ${Math.round(outsider.fame)} | 역량 ${outsider.skill} | 개인 친분 <b>${REL_N(outsider.rel)} (${Math.round(outsider.rel)})</b></p>
      <p class="small muted">협상가: ${escapeHtml(player().name)} 대표 (역량 ${player().skill})</p>
      ${reason ? `<p class="warn small">${reason}</p>` : ''}
      <div class="choices">${deals.map((x, i) => `<button class="btn" data-deal="${i}" ${reason || GameState.current.money < dCost(x.c) ? 'disabled' : ''}>${x.t} | ${formatWon(dCost(x.c))}<small>${x.d}<br>${oddsHTML(negOdds(x.k, outsider.party, outsider))}</small></button>`).join('')}</div>`,
    buttons: [{ t: '닫기' }],
    onOpen: el => el.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => { const x = deals[+b.dataset.deal]; negotiate('neg:' + outsider.id, x.c, negOdds(x.k, outsider.party, outsider), x.win, x.lose, outsider); }),
  });
}
// 지지층 띠: 충성(파랑) | 우호(옅은 파랑) | 중립 | 적대(옅은 빨강) | 혐오(빨강). 당과 상관없이 같은 색
const TIER_C = ['var(--loyal)', 'var(--friend)', 'transparent', 'color-mix(in srgb,var(--danger) 40%,transparent)', 'var(--danger)'];
// t: 발표된 계층 비중(생략하면 그 당 전국 조사)
const tierBar = (id, t = GameState.current.pub.tier.nat[id]) => { const txt = Logic.TIERS.map((n, i) => `${n} ${Math.round(t[i] * 100)}`).join(' | ');
  return `<div class="tierw"><div class="tierbar" role="img" tabindex="0" aria-label="지지층 ${txt}">${t.map((x, i) => `<i style="width:${x * 100}%;background:${TIER_C[i]}"></i>`).join('')}</div><span class="tipbox" aria-hidden="true">${txt}</span></div>`; };
const relBar = r => new Meter(Bar.rel(r), `<span class="small">${REL_N(r)}</span>`);
let negF = 'all', outF = 'all', mpPage = 0, outPage = 0;
const NEG_PER = 5; // 교섭 탭 인물 한 쪽에 5명
// 한 쪽 분량만 잘라 주고 쪽 번호가 범위를 넘으면 마지막 쪽으로
const negPage = (xs, p) => { const n = Math.max(1, Math.ceil(xs.length / NEG_PER)), q = Math.min(p, n - 1); return [xs.slice(q * NEG_PER, (q + 1) * NEG_PER), q, n]; };
// 교섭 버튼: 턴 진행 중·행동력 소진·재교섭 대기면 비활성. 대기 중이면 남은 턴을 버튼에 표시
// 별: 목록 맨 앞으로 올리고, 이 상대와 다시 교섭할 수 있게 되면 주간 브리핑에서 알림
const freshPill = cdk => fresh.includes(cdk) ? ' <span class="pill ok">다시 가능</span>' : '';
const favBtn = (cdk, who) => { const on = !!GameState.current.watch[cdk]; return `<button class="ib fav" data-watch="${cdk}" aria-pressed="${on}" aria-label="${escapeHtml(who)} 관심 목록" title="${on ? '관심 목록에서 빼기' : '관심 목록에 담기(교섭 재개 알림)'}">${icon('i-star')}</button>`; };
// noFav: 별(관심 목록)은 따로 둠(정당 탭은 당 이름 옆)
const negBtn = (attr, cdk, who, pillOut, noFav) => { const w = negWhy(cdk);
  return `<div class="negcell">${pillOut ? '' : freshPill(cdk).trim()}<button class="btn" ${attr} ${w ? `disabled title="${w}"` : ''}>${/턴 후/.test(w) ? w.replace(' 다시 가능', '') : '교섭'}</button>${noFav ? '' : favBtn(cdk, who)}</div>`; };
const faceBtn = (key, m, c) => `<button class="facebtn" data-pinfo="${key}" aria-label="${escapeHtml(m.name)} 정보 보기" title="인물 정보">${face(m, c, 40)}</button>`;
const talkCnt = m => { const n = m.talkN ?? m.talk?.length ?? 0; return n ? `<span class="tcnt" title="나눈 대화 ${n}번">${n}</span>` : ''; };
const mpRow = m => `<tr><td>${new PersonHeader(faceBtn('m' + m.id, m, partyColor(m.party)), escapeHtml(m.name) + talkCnt(m) + freshPill('neg:' + m.id), [`${escapeHtml(party(m.party).label)} | ${region(m).n}`], 'b')}</td><td class="rel">${relBar(m.rel)}</td><td>${negBtn(`data-negmp="${m.id}"`, 'neg:' + m.id, m.name + ' 의원', true)}</td></tr>`;
const outRow = m => `<tr><td><div class="who">${faceBtn('o' + m.id, m, m.party ? partyColor(m.party) : '#64748B')}<div><b>${escapeHtml(m.name)}</b>${talkCnt(m)}${freshPill('neg:' + m.id)}<div class="small muted" title="인지도 ${Math.round(m.fame)}">${m.party ? escapeHtml(party(m.party).name) : '무당적'} | ${escapeHtml(m.title)} | ${region(m).n}</div></div></div></td><td class="rel">${relBar(m.rel)}</td><td>${negBtn(`data-negout="${m.id}"`, 'neg:' + m.id, m.name + ' ' + m.title, true)}</td></tr>`;
const personTbl = (rows, empty) => rows.length ? `<div class="tblwrap ppl"><table><thead><tr><th>인물</th><th>개인 친분</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : `<p class="empty">${empty}</p>`;
function negCard() {
  if (GameState.current.phase !== 'reg') return `<div class="card"><h2>교섭</h2><p class="small muted">정식 정당으로 등록하면 다른 정당·의원·원외 인사와 교섭할 수 있습니다.</p></div>`;
  // 별(관심)을 켠 정당은 맨 왼쪽, 인물은 맨 위로. 같은 묶음 안에선 원래 순서
  const live = liveMPs(), star = k => GameState.current.watch[k] ? 0 : 1, byStar = (a, key) => [...a].sort((x, y) => star(key(x)) - star(key(y)));
  // 인물: 별 켠 사람 먼저(원래 순서), 나머지는 친분 높은 순 → 대화 많은 순
  const tn = m => m.talkN ?? m.talk?.length ?? 0, byStarP = (a, key) => [...a].sort((x, y) => star(key(x)) - star(key(y)) || y.rel - x.rel || tn(y) - tn(x));
  const mps = byStarP(live.filter(m => negF === 'all' || m.party === negF).sort((a, b) => a.party.localeCompare(b.party)), m => 'neg:' + m.id), outs = byStarP(outList().filter(m => m.neg && (outF === 'all' || (m.party || 'O') === outF)), m => 'neg:' + m.id);
  const ff = [['all', '전체'], ['A', party('A').name], ['B', party('B').name], ['C', party('C').name], ['D', party('D').name], ['O', '무소속']];
  // 맨 위: (i) 설명 | 교섭 불가 사유 한 줄(별도 카드 없이 그림 띠 바로 아래)
  const head = `<div class="negbar"><span class="small muted">교섭 안내</span>
    ${infoTip(`<p class="tip">협상가: ${escapeHtml(player().name)} 대표(역량 ${player().skill})</p><p class="tip">결과는 대표 역량, 상대와의 노선 차이, 그동안의 관계에 따라 달라집니다. 별 버튼을 켠 인물은 맨 위로 올라오고, 다시 교섭할 수 있게 되면 메뉴의 '교섭' 옆에 숫자로 알려 줍니다. 다른 정당과의 교섭은 '정당' 탭에 있습니다.</p>`)}
    ${left || GameState.current.ap < 1 ? `<span class="small warn">${left ? '턴 진행 중에는' : '행동력이 남지 않아 이번 턴에는'} 교섭할 수 없습니다.</span>` : ''}</div>`;
  const [mpShow, mq, mn] = negPage(mps, mpPage), [outShow, oq, on] = negPage(outs, outPage); mpPage = mq; outPage = oq;
  const chips = (at, cur, xs, mgr) => `<div class="filters chips" role="group" aria-label="소속 필터">${xs.map(([k, n]) => `<button class="btn${cur === k ? ' pri' : ''}" data-${at}="${k}" aria-pressed="${cur === k}">${escapeHtml(n)}</button>`).join('')}<button class="btn" data-dirmgr="${mgr}" style="margin-left:auto">교섭 인물 추가·제거</button></div>`;
  // 좌: 원내 의원 / 우: 원외 인사. 폭이 좁으면 위아래로 쌓임. 같은 틀(필터·5줄 표·쪽 넘김)이라 인원과 상관없이 높이가 같음
  return `<div class="stack">${head}<div class="split">
    <div class="card"><h2>정계 인사 <span class="pill">${mps.length}명</span></h2>
      ${chips('negf', negF, ff, 'mp')}
      <div class="negl">${personTbl(mpShow.map(mpRow), '해당 소속 의원이 없습니다.')}</div>${pager(mq, mn, 'mppage', '정계 인사 쪽 이동')}</div>
    <div class="card"><h2>재야인사 <span class="pill">${outs.length}명</span></h2>
      ${chips('outf', outF, [...ff.slice(0, -1), ['O', '무당적']], 'out')}
      <div class="negl">${personTbl(outShow.map(outRow), '교섭 명단에 넣은 재야인사가 없습니다. 아래 인물 명부에서 재야인사를 눌러 넣을 수 있습니다.')}</div>${pager(oq, on, 'outpage', '재야인사 쪽 이동')}
      <p class="tip">재야인사는 의석이 없지만, 지지 선언을 받으면 인지도와 지역 당원이 늘고 영입하면 선거에 내보낼 인재가 됩니다. 아래 인물 명부에서 재야인사를 눌러 교섭 명단에 넣을 수 있습니다.</p></div>
  </div></div>`;
}

