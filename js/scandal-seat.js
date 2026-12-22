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
  game.inc = game.inc.filter(x => {
    if (game.day < x.at) return true;
    const me = alive(x.person) && x.person, f = figureById(x.person), w = incWho(x);
    if (!w) return false; // 그 사이 명부에서 빠짐(낙선·은퇴)
    const h = x.k === 'party' ? `[단독] ${w}, ${x.d}는 의혹 보도… 당은 "사실무근"` : incT(x).h(w);
    press.report('scandal', h, { fx: () => {
      if (me) { game.trust -= 2; game.buzz -= 1; addLog(`[보도] ${h}`, 'bad'); toast(`영입하기 전 일이 터졌습니다: ${h}`, 'bad'); }
      else { party(x.party).rw -= incT(x).pen; trustAll(x.party, -incT(x).pen * 0.5); (game.rhit ??= {})[x.party] = game.day; if (f) { f.hit = game.day; (f.news ??= []).push({ d: game.day, t: h, k: x.k }); } } } });
    const told = talkers().flatMap(p => (p.talk || []).filter(y => y.iid === x.id).map(y => (y.hit = 1, p)));
    if (told.length) { const msg = `${told[0].name}에게 들었던 얘기가 현실이 됐습니다. ${h}`; addLog(msg); toast(msg); }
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
  const n = noSucc ? null : (game.prList || []).find(q => alive(q) && q !== p && !q.ban && !isMP(q) && !presLike(q));
  setPos(p, 'pool');
  if (n) { setPos(n, 'pr'); addLog(`${p.name} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위 ${n.name}이(가) 의원직을 승계했습니다.`, 'ok'); return n; }
  if (party('P').seatRec.pr > 0) { party('P').seatRec.pr--; game.vacant.push({ id: ++game.seq, pr: 1, from: 'P', why, d0: game.day }); addLog(`${p.name} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. ${noSucc ? '당선무효라 승계할 수 없어' : '승계할 후순위 후보가 없어'} 비례 의석이 비었습니다.`, 'bad'); }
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
  if (party('P').seatRec.pr > 0) { party('P').seatRec.pr--; game.vacant.push({ id: ++game.seq, pr: 1, from: 'P', why, d0: game.day }); return true; }
  return false;
}
// 우리 당 의원 사퇴 후 당선: 대통령에 당선된 현직 의원은 의원직을 잃음 — 헌법 제83조·국회법 제29조(의원은 국무총리·국무위원 외의 직을 겸할 수 없음). 낙선하면 의원직 그대로
const presSeatLost = p => mpOut(p, '대통령 당선(겸직 금지)');
// 다른 당 현직 의원이 의원직을 떠남(명부·교섭 명단에서 뺌)
function figLeave(f) { figDrop(game, f); keepIn(game, 'gone', m => m.id !== f.id); }
function figOut(f, why) {
  const d = f.pos === 'd', k = f.k, id = f.party, nm = `${figParty(f)} ${f.name} 의원`;
  figLeave(f);
  if (d) ByElection.create(k, id, why, nm);
  else { addLog(`${nm}이(가) ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위가 승계합니다.`); figSync(game); }
}
const figPresSeat = f => figOut(f, '대통령 당선(겸직 금지)');
// 현직이 다른 선거의 후보가 되어 직을 내려놓음. 의원이 지선(단체장)에 나가거나 단체장이 총선·대선에 나가면 선거일 30일·90일 전까지 사직해야 함(2026년 선관위 안내·공직선거법 제53조 — 조문 원문은 확인하지 못함)
// 게임은 공천 기간이 짧아 후보가 발표(등록)될 때 사직한 것으로 단순화. 그 사람은 후보 명부로 옮기고 직은 비움
function figRun(f, k, why) {
  const pos = f.pos, id = f.party, hk = f.k, nm = `${figParty(f)} ${f.name}`;
  f.home ??= f.k; f.pos = 'cand'; f.k = k;
  if (pos === 'd') ByElection.create(hk, id, why, `${nm} 의원`);
  else if (pos === 'gov') govVacate(hk, id, why, nm);
  else { addLog(`${nm} 의원이 ${withRoParticle(why)} 의원직을 잃었습니다. 비례 명부 차순위가 승계합니다.`); figSync(game); }
}
// 단체장이 물러남: 그 자리는 권한대행 체제가 되고(region.gact) 단체장 보궐선거를 치름(임기 6개월 미만이면 다음 지선까지 권한대행)
function govVacate(k, id, why, who) {
  if (id !== 'P') region(k).chief = undefined; // figSync가 권한대행 인물을 새로 채움(같은 이름의 중복 인물 방지)
  region(k).gact = { d0: game.day, why };
  ByElection.create(k, id, why, who, 'gov');
}
// 우리 당 단체장(인재)이 물러남. p가 없으면 이름 없는 단체장(공모 당선)
function govOutP(p, why, kk) {
  const k = kk ?? (isGovP(p) ? p.k : undefined);
  if (!k || region(k).govParty !== 'P') return;
  if (p) setPos(p, 'pool');
  pgovSync(game); // 이름 없는 권한대행
  govVacate(k, 'P', why, p ? p.name : '');
}
