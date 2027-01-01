'use strict';

// ---------- 공천·후보 등록 ----------
function nomAutoAsk(key) {
  const c = Calendar.camp(key); if (!c || Election.filing(c)) return;
  const opt = (n, v, t, h) => `<label style="display:block;margin:6px 0"><input type="radio" name="${n}" value="${v}" ${nomPref[n] === v ? 'checked' : ''}> <b>${t}</b> <span class="small muted">${h}</span></label>`;
  const fs = (lg, body) => `<fieldset style="border:1px solid var(--border);border-radius:8px;margin-top:10px"><legend class="small">${lg}</legend>${body}</fieldset>`;
  const mode = fs('공천 기준', opt('mode', 'win', '당선 우선', '역량과 상관없이 후보 점수(인지도·청렴·역량·당선 경력)가 가장 높은 사람') + opt('mode', 'abil', '능력 우선', '당선 가능성은 조금 떨어져도 역량·청렴도가 높은 사람. 당선 뒤 논란이 덜 터지고 사업·질의 성공률이 높음(인지도·당선 경력은 적게 반영)'));
  ScreenRequests.openModal({ title: '자동 배치', html: mode + (c.type !== 'nat' ? '' : fs('지역구', opt('spread', 'focus', '가망 없는 선거구 포기', `당선 가능성 ${NOM_HOPE * 100}% 미만인 선거구엔 내지 않고 승산 높은 선거구에 몰아서`) + opt('spread', 'fill', '승산 높은 선거구부터, 남으면 전부', '승산 높은 선거구부터 채우고, 인재가 남으면 가망 낮은 곳에도 냄') + opt('spread', 'even', '최대한 균등하게', '지역마다 한 자리씩 돌아가며 고르게(가망 낮은 곳도 냄)') + '<p class="small muted">판세는 지역 여론조사에 선거구 성향(22대 총선 결과)을 곱해 봅니다. 고른 선거구 안에선 센 후보를 접전 선거구에 보내 당선 기대 수가 가장 많게 맞춥니다.</p>')
      + fs('현직 추천', `<label style="display:block;margin:6px 0"><input type="checkbox" name="incGov" ${nomPref.incGov ? 'checked' : ''}> <b>현직 광역단체장도 추천</b> <span class="small muted">등록하면 단체장직을 사직하고 권한대행 체제가 됩니다(단체장 보궐선거는 임기가 1년 이상 남았을 때만).</span></label>`)
      + fs('인재 우선순위', opt('first', 'pr', '비례 우선', `비례 명부 추천 ${prRec(c).n}명을 먼저 채우고 남는 인재로 지역구`) + opt('first', 'dist', '지역구 우선', '지역구에 먼저 내고 남는 인재로 비례 명부(추천 수까지)'))),
    onOpen: m => { m.querySelectorAll('input[type=radio]').forEach(i => i.onchange = () => { nomPref[i.name] = i.value; }); m.querySelectorAll('input[type=checkbox]').forEach(i => i.onchange = () => { nomPref[i.name] = i.checked; }); },
    buttons: [{ t: '취소' }, { t: '배치', pri: true, fn: () => nomAuto(key) }] });
}

function nomAuto(key) {
  const c = Calendar.camp(key); if (!c || Election.filing(c)) return;
  nomPlace(c); ScreenRequests.sfx('click'); ScreenRequests.renderPanel(); nomAutoToast(c);
}

// 자동 배치 결과를 우상단 알림으로
function nomAutoToast(c) {
  const o = buildReg(c).out, pr = o.pr?.length || 0, fc = regForced(c, o).length;
  if (fc) setTimeout(() => ScreenRequests.toast(`현직 ${fc}명이 후보에 포함됐습니다. 등록하면 해당 직을 사직합니다.`, '', '사직 필요'), 300);
  ScreenRequests.toast(c.type === 'nat' ? `지역구 ${o.count - pr}명 | 비례 ${pr}명을 배치했습니다. 예상 비용 ${formatWon(o.cost)}.` : c.type === 'gov' ? (o.count ? `시·도지사 후보 ${o.count}명을 배치했습니다. 예상 비용 ${formatWon(o.cost)}.` : '출마할 지역에 먼저 체크하세요. 체크한 지역에만 후보를 배치합니다.') : `대통령 후보로 ${PlayerNominator.at(c, 'pres')?.person?.name || '(인재 부족)'}을(를) 배치했습니다.`, 'ok', `${c.name} 자동 배치`);
}

function registerCands(key, sure) {
  const c = Calendar.camp(key); if (!c || Election.filing(c)) return;
  const { out, err } = buildReg(c);
  if (err.length) { ScreenRequests.sfx('bad'); return ScreenRequests.openModal({ title: '후보자 등록 불가', html: `<ul>${err.map(e => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`, buttons: [{ t: '확인', pri: true }] }); }

  // 등록하면 바로 사직해야 하는 현직(단체장→총선·대선, 의원→지선): 확인을 받고 등록 뒤 사직 처리 → 지역구·단체장 자리는 보궐선거
  const fo = regForced(c, out), mps = fo.filter(x => x[1] === 'mp').map(x => x[0]), govs = fo.filter(x => x[1] === 'gov').map(x => x[0]);

  if (fo.length && sure !== true) return ScreenRequests.openModal({ title: '현직이 후보로 등록됩니다',
    html: `<p>${fo.map(([p, f]) => `<b>${escapeHtml(p.name)}</b>(${f === 'gov' ? '광역단체장' : '국회의원'})`).join(', ')}이(가) 등록하면 <b class="bad">즉시 ${mps.length && govs.length ? '의원직·단체장직을' : mps.length ? '의원직을' : '단체장직을'} 사직</b>합니다.</p>
      <ul>${mps.length ? `<li>지역구 의원이 물러나면 그 지역구는 보궐선거를 치르고(우리 당이 다시 이긴다는 보장이 없습니다), 비례대표는 명부 차순위가 승계합니다.</li>` : ''}${govs.length ? `<li>단체장이 물러나면 권한대행 체제가 되고, 임기가 1년 이상 남았으면 단체장 보궐선거를 치릅니다.</li>` : ''}<li>낙선해도 직은 돌아오지 않습니다.</li></ul>
      <p class="small muted">되돌릴 수 없습니다. 실제 법은 총선·대선은 선거일 90일 전, 보궐선거는 30일 전까지 사직하는 것인데, 게임은 공천 기간이 짧아 후보 등록 때 사직하는 것으로 단순화했습니다.</p>`,
    buttons: [{ t: '취소' }, { t: '등록하고 사직', pri: true, fn: () => registerCands(key, true) }] });

  spend(out.cost, '선거', 1);
  const nf = c.type === 'nat' && unityOn() ? nomFacs(out) : null;
  Election.file(c, out);
  if (c.type === 'nat') settlePledges(new Set([...(out.dist || []), ...(out.pr || [])].map(x => x.person)));

  if (nf) { // 공천 탈락 현역·계파 몫 부족만큼 결속 하락. 빠진 지역구 현역은 충성이 낮을수록 탈당해 무소속 출마(같은 선거구에서 우리 표를 나눠 감)
    uniAdd(Math.max(-20, Logic.unityDrift({ seats: 20, cut: nf.cut.length }, difficulty().uni) - 30 * Math.max(0, nf.base - nf.share - 0.05) * difficulty().uni)); // 한 번에 최대 −20
    c.rebels = [];
    for (const p of nf.cut) { const k = p.pos === 'd' ? p.k : undefined;
      if (k && random() < clamp(0.2 + (50 - p.loy) / 100, 0.1, 0.7)) { c.rebels.push({ k, name: p.name }); leaveParty(p, true); addLog(`공천에서 탈락한 ${p.name} 의원이 탈당해 ${region(k).n}에서 무소속으로 출마합니다. 우리 표가 갈립니다.`, 'bad'); } }
  }

  const why = { nat: '총선 출마 사직', gov: '광역단체장 출마 사직', pres: '대선 출마 사직' }[c.type];
  mps.forEach(p => mpOut(p, why)); govs.forEach(p => govOutP(p, why));
  if (out.recs) PlayerStanding.trust = clamp(PlayerStanding.trust - out.recs * 0.7, 0, 100);
  addLog(`${c.name} 후보자 ${out.count}명 등록 (기탁금 ${formatWon(out.deposits)}, 총 ${formatWon(out.cost)})${out.recs ? ` | 전과 ${out.recs}건 공개로 신뢰 하락` : ''}`, 'ok');
  ScreenRequests.sfx('ok'); ScreenRequests.toast('선관위에 후보자 등록을 마쳤습니다.', 'ok', '후보자 등록'); ScreenRequests.renderAll();
}

// ---------- 이벤트 ----------
// 숨긴 일: 매달 드러날 수 있지만 시간이 지날수록 흐려짐(monthly). k: 관련 시·도(단체장 직 상실용)
function addRisk(label, p, days, pen) { GameState.current.risks.push({ label, p, born: Clock.day, until: Clock.day + days, pen }); }

function applyPen(pen) {
  if (pen.money) spend(Math.abs(pen.money), '벌금·추징');
  if (pen.trust) PlayerStanding.trust = clamp(PlayerStanding.trust + pen.trust, 0, 100);
  if (pen.fame) PlayerStanding.fame = clamp(PlayerStanding.fame + pen.fame, 0, 100);
  const who = alive(pen.person) && pen.person; if (who) { who.rec.push(pen.tag); who.integ = clamp(who.integ - 15, 0, 100); who.ban = true; }
  if (pen.gov && region(pen.gov).govParty === 'P') govOutP(poolGov(GameState.current, pen.gov) || null, '유죄 확정', pen.gov);
  let lost = 0;
  for (let i = 0; i < (pen.seat || 0); i++) if (seatVoid('유죄 확정', /당선무효/.test(pen.note || ''))) lost++;
  return lost;
}

// 소속 의원 한 명이 스스로 탈당: 지역구는 무소속으로 직 유지, 비례대표는 퇴직하고 명부 차순위가 승계. 이름 있는 의원이 없으면 무명 의석
function defectOne() {
  const cs = candIds(), ps = poolList().filter(p => isMP(p) && !p.leader && !cs.has(p.id)); // 등록한 후보는 탈당하지 않음
  if (ps.length) leaveParty(pick(ps), true); else loseSeat(true);
}

function loseSeat(prSucceeds) {
  const d = party('P').seatRec.d, ks = Object.keys(d).filter(k => d[k] > 0);
  if (ks.length) { const k = pick(ks); d[k]--; party('O').seatRec.d[k] = (party('O').seatRec.d[k] || 0) + 1; return true; }
  if (party('P').seatRec.pr > 0 && !prSucceeds) { party('P').seatRec.pr--; party('O').seatRec.pr++; return true; }
  return false;
}

const nearElec = () => Calendar.camps().find(c => !inCampaign(c) && Clock.day < c.day);
const natCamp = () => Calendar.camps().find(c => c.type === 'nat' && Clock.day < c.day);
const eventScratch = {}; // 이벤트 사이에 넘길 임시값

// ---------- 여론의 출렁임: 화제가 된 지역 소식 | 소속 정치인의 자율 행동 | '억까' 사건 ----------
// 사소한 지역 소식도 20%는 화제가 됨 → 그 지역 단체장 소속 정당 지지율이 출렁임(sign: +1 호재, −1 악재). 화제가 되면 true
function viral(k, t, sign) {
  if (random() > 0.2) return false;
  const id = region(k).govParty ?? null;
  if (!id || id === 'O') return false;
  const v = sign * randomBetween(0.6, 1.8);
  if (id === 'P') { GameState.current.buzz += v; PlayerStanding.trust += v * 0.3; } else { party(id).rw = Math.max(1, party(id).rw + v); trustAll(id, v * 0.3); }
  wire(`'${t}' 화제… ${partyName(id)} 지지율 ${v > 0 ? '들썩' : '흔들'}`, 'reg');
  return true;
}

// 소속 의원·단체장: 이름이 있는 인재가 없으면(비례 등) 무명 의원으로
function officialPick() {
  const o = poolList().filter(p => !p.leader && (isMP(p) || isGovP(p)));
  if (o.length) return pick(o);
  if (seatTotal('P')) return { name: genName(random() < 0.3 ? 'F' : 'M', randomBetween(40, 65)), pos: 'pr', skill: Math.round(randomBetween(40, 70)), integ: Math.round(randomBetween(40, 80)), temp: true };
  return null;
}

const SELF_GOOD = {
  mp: [{ t: '{p} 의원, 국정감사 송곳 질의 영상 조회 100만 회', b: 3, f: 1 }, { t: '{p} 의원, 보좌진과 수해 복구 자원봉사', b: 2, tr: 1 },
    { t: '{p} 의원, 상대 당과 민생 법안 공동 발의', b: 1.5, tr: 1.5 }, { t: '{p} 의원 "세비 인상분 전액 기부" 선언', b: 2.5 }, { t: '{p} 의원, 지역 전통시장 상인과 밤샘 간담회', b: 1.5, tr: 0.5 }],

  gov: [{ t: '{p}, 새벽 수산시장 찾은 사진 화제', b: 1.5, ops: 2 }, { t: '{p}, 산불 현장 밤샘 지휘에 "믿음직"', b: 2.5, ops: 3 },
    { t: '{p}, 민원인 응대 영상 "공감 행정" 호평', b: 2, ops: 2 }, { t: '{p}, 관사 반납하고 원룸 생활', b: 2, ops: 2 }],
};

const SELF_BAD = {
  mp: ['{p} 의원, 지역 행사에서 "여성 비하" 실언', '{p} 의원 보좌진 갑질 의혹 폭로', '{p} 의원, 상임위 회의 중 코인 거래 포착', '{p} 의원, 재난 와중에 해외 출장 논란',
    '{p} 의원 SNS에 상대 당 조롱 게시물', '{p} 의원, 본회의장에서 조는 모습 카메라에 잡혀', '{p} 의원, 음식점 "갑질 계산" 목격담 확산'],

  gov: ['{p}, 폭우 경보 중 골프 회동 논란', '{p}, 측근을 산하기관장에 낙하산 임명', '{p} 관용차로 자녀 등교 의혹', '{p}, 기자회견서 "그럼 이사 가라" 막말',
    '{p}, 축제 예산으로 해외 연수 논란', '{p}, 재난 문자 늑장 발송 논란'],
};

// 소속 정치인의 자율 행동: 역량·청렴이 높을수록 잘함. 실수하면 상대 당이 공격해 지지율이 크게 빠짐
function selfAct() {
  const p = officialPick(); if (!p) return;
  const gov = isGovP(p), r = gov ? region(p) : null, k = r && region(r).govParty === 'P' ? r.k : null;
  const who = k ? `${region(k).title} ${p.name}(${party('P').name})` : p.name, kind = k ? 'gov' : 'mp';
  if (random() < clamp(0.35 + (p.skill - 50) / 150 + (p.integ - 50) / 200, 0.15, 0.7)) return selfPraise(who, kind, k);
  selfScandal(p, who, kind, k);
}

// 호재: 결정할 게 없으니 창을 띄우지 않고 알림·기록만
function selfPraise(who, kind, k) {
  const g = pick(SELF_GOOD[kind]), t = g.t.replace('{p}', who);
  GameState.current.buzz += g.b; PlayerStanding.fame += g.f || 0.5; if (k) trustAt(k, g.tr || 0); else PlayerStanding.trust += g.tr || 0; if (g.ops && k) opsAdd(k, g.ops);
  wire(t, k ? 'gov' : 'hall');
  addLog(`[소속 정치인 소식] ${t}. 우리 당 지지율에 호재입니다.`, 'ok'); ScreenRequests.toast(t, 'ok', '지지율 호재');
}

function selfScandal(p, who, kind, k) {
  // 다른 당은 우리가 이런 논란을 어떻게 받아쳐 왔는지 보고 맹공·논평·침묵을 고름(atkWho). 아무도 안 나서면 보도만으로 파장 절반
  const t = pick(SELF_BAD[kind]).replace('{p}', who), a = atkWho('self'), att = a?.id, s = a?.s || 0, hit = randomBetween(2.5, 5.5) * (att ? gapHit(att) : 1) * (0.5 + 0.5 * s);
  GameState.current.buzz -= hit; if (k) trustAt(k, -hit * 0.3); else PlayerStanding.trust -= hit * 0.3; if (k && region(k).govParty === 'P') opsAdd(k, -3);
  if (att) { party(att).rw += 0.8 * s; relAdd(att, -3 * s, `${p.name} 논란 공세`); amAtk('self', att, s); }
  wire(`${t}… ${atkSay(a, '"즉각 사퇴하라"', '"진상 밝혀야"')}`, k ? 'gov' : 'hall');

  showEvent({ title: '소속 정치인 논란', side: () => '<h3>논란 당사자</h3>' + evProf(p, party('P').color, [roleText(p), p.age && `${p.gender === 'F' ? '여' : '남'} | ${p.age}세`, p.job && `출신 직업: ${p.job}`], [roleLabel(p)]), body: () => `${escapeHtml(t)}. 당 지도부와 상의 없이 벌어진 일입니다. ${escapeHtml(atkBody(a, '즉각 사퇴를 요구하며 맹공에 나섰고,', '논평으로 진상 규명을 요구했고,'))} 우리 당 지지율이 흔들립니다.${escapeHtml(gapNote(att))}`,
    ch: [{ t: '즉각 사과하고 당직 정지', s: '파장 절반으로', run: () => { GameState.current.buzz += hit * 0.5; PlayerStanding.trust += 0.5; if (!p.temp) p.integ = clamp(p.integ + 10, 0, 100); return '빠른 사과로 불길이 잦아들었습니다.'; } },
      { t: '"왜곡·짜깁기"라며 감싼다', s: `통하면 ${att ? '역공' : '진화'}, 아니면 더 커짐 | 청렴할수록 유리`, run: () => { if (vsLuck(clamp(0.1 + p.integ * 0.007, 0.1, 0.8), att)) { GameState.current.buzz += hit * 0.9; if (!att) return '해명이 받아들여지며 논란이 잦아들었습니다.'; party(att).rw -= s; trustAll(att, -s); amBf('self', att, s); return '사건의 실체가 드러나며 상대 당 공세가 역풍을 맞았습니다.'; } GameState.current.buzz -= hit * 0.6; PlayerStanding.trust -= 1.5; return '감싸기가 "내로남불"로 번지며 파장이 커졌습니다.'; } },
      { t: '윤리위원회 징계 회부', s: `신뢰↑ | 당원 일부 반발${(GameState.current.ethics || []).filter(d => Clock.day - d < ETH_WIN).length >= ETH_MAX ? ' | 잦은 징계로 지지율↓' : ''}`, run: () => { GameState.current.buzz += hit * 0.6; PlayerStanding.trust += 1; for (const r of regionList) region(r).members = Math.round(region(r).members * 0.99);
        // 8주 안에 3번째 회부부터는 "당이 콩가루"라는 인상에 지지율 소폭 하락(넘친 만큼 1씩)
        GameState.current.ethics = [...(GameState.current.ethics || []).filter(d => Clock.day - d < ETH_WIN), Clock.day]; const over = GameState.current.ethics.length - ETH_MAX;
        if (over > 0) GameState.current.buzz -= over;
        return `당 윤리위가 징계에 착수했습니다. 일부 당원은 "너무 가혹하다"며 반발합니다.${over > 0 ? ` 최근 ${ETH_WIN / TURN}주 사이 ${GameState.current.ethics.length}번째 징계 회부라 "당이 내분으로 흔들린다"는 말이 돌며 지지율이 조금 내려갔습니다.` : ''}`; } },
      ...(att ? [{ t: '상대 당 과거 사례로 맞불', s: '인지도↑ | 관계↓', run: () => { PlayerStanding.fame += 1; GameState.current.buzz += hit * 0.2; party(att).rw -= 0.8; relAdd(att, -6, '맞불 폭로'); amBf('self', att, 0.5 * s); return '진흙탕 공방으로 번졌습니다. 양쪽 모두 상처를 입었습니다.'; } }] : [])] });
}

const ETH_WIN = 8 * TURN, ETH_MAX = 2; // 징계 회부는 8주에 2번까지 괜찮음

// '억까' 사건: 근거가 약해도 일단 퍼지면 지지율이 빠짐. 대응에 따라 회복하거나 역풍
const SMEAR = (id, title, body) => ({ id, w: 2.5, cond: () => PlayerStanding.fame > 3, title,
  pre: () => { const a = eventScratch.a = atkWho('smear'); eventScratch.att = a?.id; eventScratch.hit = randomBetween(2, 5) * (a ? gapHit(a.id) : 1) * (0.5 + 0.5 * (a?.s || 0)); eventScratch.title = title; press.report('scandal', `${title}… ${atkSay(a, '공세', '논평으로 거들어')}`, { fx: () => { GameState.current.buzz -= eventScratch.hit; PlayerStanding.trust -= eventScratch.hit * 0.2; if (a) { relAdd(a.id, -2 * a.s, title); amAtk('smear', a.id, a.s); } } }); },
  body: () => `${body()} ${escapeHtml(atkBody(eventScratch.a, '이를 받아 공세에 나섰고,', '논평으로 거들었고,'))} 우리 당 지지율이 출렁입니다.${escapeHtml(gapNote(eventScratch.att))}`,
  ch: [{ t: '팩트체크 자료로 정면 반박', s: '통하면 회복, 아니면 더 번짐', run: () => { if (vsLuck(0.5, eventScratch.att)) { GameState.current.buzz += eventScratch.hit * 0.8; if (!eventScratch.a) return '반박 자료가 퍼지며 논란이 잦아들었습니다.'; party(eventScratch.att).rw -= 0.5 * eventScratch.a.s; trustAll(eventScratch.att, -eventScratch.a.s); amBf('smear', eventScratch.att, eventScratch.a.s); return '반박 자료가 퍼지며 오히려 상대 당이 머쓱해졌습니다.'; } GameState.current.buzz -= eventScratch.hit * 0.4; return '반박이 논란을 더 키웠습니다. "해명이 더 수상하다"는 반응도 나옵니다.'; } },
    { t: '허위사실로 고소한다', s: '비용 1천만 | 결과는 몇 주 뒤', run: () => { spend(1e7, '법률 비용'); court.openSmear(eventScratch.title, eventScratch.hit); return '고소장을 냈습니다. 결과는 몇 주 뒤 나옵니다.'; } },
    { t: '유머로 받아친다', s: '대박 아니면 쪽박', run: () => { if (vsLuck(0.4, eventScratch.att)) { GameState.current.buzz += eventScratch.hit * 1.3; PlayerStanding.fame += 1; return '재치 있는 대응이 밈이 되며 오히려 호감도가 올랐습니다.'; } GameState.current.buzz -= eventScratch.hit * 0.5; PlayerStanding.trust -= 1; return '"상황 파악을 못 한다"는 비판이 쏟아졌습니다.'; } },
    { t: '대응하지 않는다', run: () => '무대응으로 일관했습니다. 논란은 시간이 지나야 잦아들 것 같습니다.' }] });

const SMEARS = [
  SMEAR('cutclip', '짜깁기 영상 확산', () => `${escapeHtml(player().name)} 대표 연설의 앞뒤를 잘라 "서민 비하"처럼 보이게 만든 영상이 퍼지고 있습니다.`),
  SMEAR('oldsns', '10년 전 SNS 발굴', () => '우리 당 대변인이 10년 전 쓴 SNS 글이 발굴됐습니다. 맥락은 빠진 채 캡처만 돌고 있습니다.'),
  SMEAR('samename', '동명이인 오보', () => '한 언론이 음주운전 사고를 낸 동명이인을 우리 당 소속으로 잘못 보도했습니다. 정정 보도 전에 이미 기사가 퍼졌습니다.'),
  SMEAR('fanfight', '지지자 일탈 책임론', () => '우리 당 지지자를 자처한 사람이 집회에서 시민과 몸싸움을 벌였습니다. "당이 책임지라"는 공세가 나옵니다.'),
  SMEAR('photo', '사진 한 장 논란', () => '당 행사 사진 뒤편 현수막 문구가 일부만 잘려 "막말 현수막"으로 퍼졌습니다.'),
  SMEAR('frame', '"세금 폭탄" 프레임 공세', () => '우리 당 정책을 "세금 폭탄"이라 부르는 카드뉴스가 대량으로 퍼지고 있습니다.'),
  SMEAR('pollmirage', '"지지율 폭락" 과장 보도', () => '오차범위 안의 등락을 "지지율 폭락"으로 쓴 기사가 포털 메인에 걸렸습니다.'),
  SMEAR('conspiracy', '유튜버 음모론', () => '구독자 수십만 명의 유튜버가 "당 자금 출처가 수상하다"는 음모론 방송을 내보냈습니다.'),
];

// 청와대 이벤트: 대통령 임기마다 한 번씩. d: 취임 후 최소 일수, c: 추가 조건
const presEv = e => ({ ...e, cond: () => GameState.current.phase === 'reg' && !presidency.acting && Clock.day - presidency.since > e.d && !GameState.current.seen[e.id + presidency.since] && (!e.c || e.c()), pre: () => { GameState.current.seen[e.id + presidency.since] = true; e.pre?.(); } });

// 몇 주 뒤 여론조사로 판정. pop: 정부 입장 찬성, s: 우리 입장(+ 정부 편, − 정부 비판)
const polJudge = (t, s) => later(randomBetween(21, 35), { ev: 'polRes', t, pop: eventScratch.pop, s, pr: presidency.party });

const EVENTS = [
  // --- 검은 제안: 받으면 이득, 들킬 수도 묻힐 수도 있음 ---
  { id: 'corp', w: 1, cond: () => true, title: '법인 명의 후원 제안',
    body: () => `${pick(CORPS)} 대표가 "당 발전기금" 명목으로 <b>회사 법인 계좌에서 3억 원</b>을 보내겠다고 합니다. "조용히 처리하면 아무도 모릅니다."`,

    ch: [{ t: '정중히 거절한다', run: () => { PlayerStanding.trust += 2; return '거절했습니다. 원칙을 지켰다는 이야기가 돌며 신뢰가 조금 올랐습니다.'; } },
      { t: '받는다', s: '자금 +3억', run: () => { earn(3e8, '기타'); addRisk('법인 자금 3억 원 수수', 0.012, 7 * 365, { money: -4.5e8, trust: -15, note: '3억 원 몰수·추징과 벌금, 회계책임자 실형' }); return '3억 원이 입금되었습니다. 장부에는 남기지 않았습니다.'; } }] },
  { id: 'split', w: 0.7, cond: () => GameState.current.phase === 'reg', title: '쪼개기 후원 제안',
    body: () => `한 건설사가 임직원 50명 명의로 500만 원씩, 총 <b>2억 5천만 원</b>을 나눠 후원하겠다고 합니다. 돈의 실제 주인은 회사입니다.`,

    ch: [{ t: '거절한다', run: () => { PlayerStanding.trust += 1; return '거절했습니다.'; } },
      { t: '받는다', s: '자금 +2.5억', run: () => { raiseFunds(2.5e8); addRisk('임직원 명의 쪼개기 후원', 0.014, 7 * 365, { money: -3e8, trust: -12, note: '후원금 전액 반환과 벌금' }); return '후원금이 들어왔습니다.'; } }] },
  { id: 'precamp', w: 1.3, cond: () => GameState.current.phase === 'reg' && !!nearElec(), title: '이른 선거운동 제안',
    body: () => `지역 조직책들이 공식 선거운동기간 전부터 유세차와 명함 배포를 시작하자고 건의합니다. "남들도 다 합니다."`,

    ch: [{ t: '기간을 기다린다', s: '온라인 홍보에 집중', run: () => { PlayerStanding.trust += 1; return '공식 선거운동기간까지 기다리기로 했습니다.'; } },
      { t: '강행한다', s: '전국 득표력 상승', run: () => { const c = nearElec(); Election.setNatFx(c, 'P', Election.natFx(c, 'P') + 0.03); addRisk('사전선거운동', 0.03, c.day - Clock.day + 180, { money: -3e7, trust: -6, seat: 1, note: '사전선거운동 유죄, 해당 당선인 당선무효' }); return '유세단이 일찍 움직이기 시작했습니다.'; } }] },
  { id: 'meal', w: 1, cond: () => totalMembers() > 500, title: '경로당 식사 대접', pre: () => (eventScratch.k = pick(regionList).k),
    body: () => `${region(eventScratch).n} 당원협의회장이 경로당 어르신 100명에게 식사를 대접하며 당을 알리자고 합니다. "명절 인사 정도인데요."`,

    ch: [{ t: '거절한다', run: () => '거절했습니다. 대신 봉사활동을 권했습니다.' },
      { t: '진행한다', s: '당원·인지도 상승', run: () => { region(eventScratch).addMembers(300); PlayerStanding.fame += 1; addRisk('경로당 식사 제공', 0.025, 365, { money: -2e7, trust: -6, note: '기부행위 유죄, 식사한 주민들도 과태료' }); return '식사 자리가 성황리에 끝났습니다.'; } }] },
  { id: 'satellite', w: 3, once: true, cond: () => GameState.current.phase === 'reg' && !!natCamp() && !natCamp().sat, title: '위성정당 창당 제안',
    body: () => '비례대표 의석을 더 얻으려면 비례 후보만 내는 "위성정당"을 따로 만들자는 제안이 나왔습니다. 법에 걸리진 않지만 꼼수라는 비판은 각오해야 합니다.',

    ch: [{ t: '원칙대로 간다', run: () => { PlayerStanding.trust += 2; return '위성정당 없이 선거를 치르기로 했습니다.'; } },
      { t: '위성정당을 만든다', s: '비례 득표↑ 신뢰↓', run: () => { natCamp().sat = true; PlayerStanding.trust -= 6; return '위성정당을 창당했습니다. "민의 왜곡"이라는 비판이 쏟아집니다.'; } }] },

  // --- 국회·정부·사법과 얽히는 사건 ---
  // 고발할지는 거대 양당이 우리의 무고 맞고소 기록을 보고 정함(atkWho, 아무도 안 나서면 이 사건이 안 뜸)
  { id: 'accuse', w: 2, cond: () => GameState.current.phase === 'reg' && PlayerStanding.fame > 8 && !!(eventScratch.acc = atkWho('accuse', ['A', 'B'], true)), title: '경쟁 정당의 고발',
    pre: () => { eventScratch.id = eventScratch.acc.id; amAtk('accuse', eventScratch.id, 1); relAdd(eventScratch.id, -6, '우리 당을 검찰에 고발'); eventScratch.real = GameState.current.risks.length && random() < 0.5 ? pick(GameState.current.risks) : null; eventScratch.t = eventScratch.real ? eventScratch.real.label : pick(FAKE_CHARGES); },
    body: () => `${party(eventScratch.id).name}이 <b>'${escapeHtml(eventScratch.t)}'</b> 의혹을 제기하며 우리 당을 검찰에 고발했습니다.`,

    ch: [{ t: '"근거 없는 정치 공세" 반박', run: () => { accuseOpen(); return '정면 반박했습니다. 이제 검찰의 시간입니다.'; } },
      { t: '무고죄로 맞고소한다', s: '이기면 상대가 타격, 지면 역풍', run: () => { accuseOpen(); relAdd(eventScratch.id, -15, '무고죄 맞고소'); court.open({ t: `${party(eventScratch.id).name}의 무고`, guilty: !eventScratch.real, mine: true, target: eventScratch.id, bf: 'accuse' }); return '무고 혐의로 맞고소했습니다.'; } }] },
  { id: 'rivalscandal', w: 3, cond: () => true, title: '경쟁 정당 비리 의혹', pre: () => { eventScratch.id = pick(['A', 'B']); trustAll(eventScratch.id, -2.5); eventScratch.f = pick(figList().filter(f => f.party === eventScratch.id && (f.pos === 'd' || f.pos === 'pr')).sort((a, b) => b.age - a.age).slice(0, 10)) || null; },
    side: () => eventScratch.f ? '<h3>의혹 당사자</h3>' + evProf(eventScratch.f, partyColor(eventScratch.id), [`${partyName(eventScratch.id)} | ${eventScratch.f.pos === 'd' ? `${region(eventScratch.f).n} 지역구` : '비례대표'} 국회의원`, `출신 직업: ${eventScratch.f.job}`], ['국회의원']) + evTalk(eventScratch.f) : '',
    body: () => `${party(eventScratch.id).name} 중진 ${eventScratch.f ? `<b>${escapeHtml(eventScratch.f.name)}</b> ` : ''}의원의 공천헌금 의혹이 터졌습니다.`,

    ch: [{ t: '강력 규탄 성명', s: '인지도↑', run: () => { party(eventScratch.id).rw -= 3 * atkMul(eventScratch.id); PlayerStanding.fame += 3; PlayerStanding.trust -= 1; relAdd(eventScratch.id, -8, '비리 의혹 규탄 성명'); return '규탄 성명이 크게 보도되었습니다.'; } },
      { t: '검찰에 고발한다', s: '수사 결과에 따라 갈림', run: () => { party(eventScratch.id).rw -= 1; PlayerStanding.fame += 1; relAdd(eventScratch.id, -15, '공천헌금 의혹 고발'); court.open({ t: `${party(eventScratch.id).name} 공천헌금`, guilty: random() < 0.6, mine: true, target: eventScratch.id }); return '검찰에 고발장을 냈습니다. 결과는 몇 주 뒤 나옵니다.'; } },
      { t: '정치개혁 법안으로 대응', s: '신뢰↑', run: () => { party(eventScratch.id).rw -= 3 * atkMul(eventScratch.id); PlayerStanding.trust += 2; PlayerStanding.fame += 1; relAdd(eventScratch.id, -3, '비리 의혹을 개혁 법안으로 압박'); return '정책 정당 이미지가 강화되었습니다.'; } }] },
  { id: 'fakenews', w: 3, cond: () => PlayerStanding.fame > 5, title: '가짜뉴스 확산',
    body: () => `${escapeHtml(player().name)} 대표가 해외 원정도박을 했다는 조작 영상이 SNS에 퍼지고 있습니다.`,

    ch: [{ t: '언론중재위원회에 정정보도 청구', s: '비용 1천만 | 성패 갈림', run: () => { spend(1e7, '기타'); PlayerStanding.fame += 1; if (luck(0.65)) { PlayerStanding.trust += 1; return '정정보도가 나가며 사태가 진정되었습니다.'; } PlayerStanding.trust -= 1; return '정정보도가 구석에 작게 실려 소문은 그대로 남았습니다.'; } },
      { t: '유포자를 명예훼손으로 고소', s: '수사 결과는 몇 주 뒤', run: () => { court.open({ t: '조작 영상 유포', guilty: random() < 0.7, mine: true }); return '경찰에 고소장을 냈습니다.'; } },
      { t: '무대응', run: () => { PlayerStanding.trust -= 3; return '소문이 꽤 오래 남았습니다. 신뢰 하락.'; } },
      { t: '상대 진영 의혹으로 맞불', s: '인지도↑ 신뢰↓', run: () => { PlayerStanding.fame += 3; PlayerStanding.trust -= 4; return '진흙탕 싸움으로 이름은 알려졌지만 신뢰를 잃었습니다.'; } }] },
  { id: 'hearing', w: 2, cond: () => seatTotal('P') > 0 && !presidency.ruling(), title: '장관 후보자 인사청문회', pre: () => { eventScratch.flaw = random() < 0.5; eventScratch.m = pick(figList().filter(f => f.pos === 'min')); },
    body: () => `${presidency.titleHtml()}이 지명한 ${eventScratch.m ? `${cabN(eventScratch.m)} 후보자 ${escapeHtml(eventScratch.m.name)}(${escapeHtml(figParty(eventScratch.m))})` : '장관 후보자'}의 인사청문회가 열립니다. 우리 당 의원도 청문위원으로 참여합니다.`,

    ch: [{ t: '도덕성 송곳 검증', s: '한 방이 있으면 대박', run: () => { relAdd(presidency.party, eventScratch.flaw ? -8 : -4, '장관 후보자 도덕성 공세'); if (eventScratch.flaw) { PlayerStanding.fame += 3; presidency.hit(2); return '위장전입·논문 표절을 밝혀냈습니다. 후보자가 자진 사퇴했습니다!'; } PlayerStanding.trust -= 1.5; return '결정적 한 방이 없어 "흠집내기"라는 비판을 받았습니다.'; } },
      { t: '정책 역량 검증', s: '신뢰↑ | "맹탕" 비판 위험', run: () => { if (luck(0.65)) { PlayerStanding.trust += 1.5; return '정책 질의로 품격 있는 청문회라는 평을 들었습니다.'; } PlayerStanding.trust -= 0.5; return '"맹탕 청문회"라는 비판을 받았습니다.'; } }] },
  { id: 'filibuster', w: 1.5, cond: () => seatTotal('P') > 0, title: '무제한 토론(필리버스터)',
    body: () => '쟁점 법안의 강행 처리를 막으려는 무제한 토론이 시작됐습니다. 우리 당 의원도 연단에 설 수 있습니다.',

    ch: [{ t: '밤샘 토론에 참여한다', s: '인지도↑', run: () => { PlayerStanding.fame += 3; GameState.current.buzz += 1; return '12시간 연설이 생중계되며 화제가 됐습니다.'; } },
      { t: '민생 현장을 지킨다', s: '신뢰↑', run: () => { PlayerStanding.trust += 1.5; return '"정쟁보다 민생"이라는 메시지를 냈습니다.'; } }] },
  { id: 'fasttrack', w: 1.5, cond: () => seatTotal('P') > 0, title: '국회 회의장 점거',
    body: () => '국회의원 정수 확대안의 신속처리안건 지정을 막겠다며 한 정당이 회의장을 점거했습니다. 우리 당에도 "함께 막자"는 요청이 왔습니다.',

    ch: [{ t: '표결로 말하자고 한다', s: '신뢰↑', run: () => { PlayerStanding.trust += 2; return '물리적 충돌에 반대하는 입장을 냈습니다.'; } },
      { t: '몸으로라도 막는다', s: '지지층 결집', run: () => { PlayerStanding.fame += 3; for (const r of regionList) region(r).addMembers(region(r).members * 0.03); addRisk('국회 회의 방해', 0.03, 5 * 365, { money: -3e7, trust: -6, seat: 1, note: '회의 방해 유죄, 일부 의원 의원직 상실' }); return '국회가 아수라장이 됐습니다. 지지층은 열광합니다.'; } }] },
  { id: 'immunity', w: 1, once: true, cond: () => seatTotal('P') > 0, title: '불체포특권 포기 서약',
    body: () => '"방탄 국회" 비판 여론이 거셉니다. 소속 의원 전원이 불체포특권 포기 서약을 하자는 의견이 나왔습니다.',

    ch: [{ t: '전원 서약한다', s: '신뢰↑', run: () => { PlayerStanding.trust += 3; return '전원 서약했습니다. 개혁 정당 이미지가 생겼습니다.'; } },
      { t: '헌법상 권리라며 거부', run: () => { PlayerStanding.trust -= 2; return '"특권 지키기"라는 비판을 받았습니다.'; } }] },
  presEv({ id: 'pkin', w: 1.2, d: 120, title: '대통령 측근 의혹', pre: () => { GameState.current.issue = 'reform'; eventScratch.pop = randomBetween(0.2, 0.6); presidency.apprAdd(-2); wire(`${presidency.title()} 측근 이권 개입 의혹 보도`, 'pres'); },
    body: () => `${presidency.titleHtml()}의 대선 캠프 출신 측근들이 공기업 납품 계약에 개입했다는 의혹이 보도됐습니다. 정부는 사실이 아니라고 해명했습니다. 여론의 평가는 몇 주 뒤 드러납니다.`,

    ch: () => presidency.ruling() ? [{ t: '철저한 수사를 지시한다', s: '국정 지지율 조금↓ 신뢰↑', run: () => { presidency.apprAdd(-1); PlayerStanding.trust += 2; return '성역 없는 수사를 지시했습니다. 측근들은 불만이 큽니다.'; } },
      { t: '정치 공세로 일축한다', s: '여론 판정', run: () => { polJudge('측근 의혹 정부 해명', 1); return '근거 없는 정치 공세라고 선을 그었습니다.'; } }]
      : [{ t: '특별검사 도입을 요구한다', s: `${partyName(presidency.party)} 관계↓ | 여론 판정`, run: () => { relAdd(presidency.party, -6, '측근 의혹 특검 요구'); presidency.hit(1); polJudge('측근 의혹 정부 해명', -1); return '특검법을 당론으로 밀어붙이기로 했습니다.'; } },
        { t: '수사를 지켜본다', s: '신뢰 조금↑', run: () => { PlayerStanding.trust += 0.5; return '수사 결과를 지켜보겠다고 밝혔습니다.'; } },
        { t: '"근거 없는 의혹"이라 선을 긋는다', s: `${partyName(presidency.party)} 관계↑ | 여론 판정`, run: () => { relAdd(presidency.party, 4, '측근 의혹 옹호'); polJudge('측근 의혹 정부 해명', 1); return '정쟁을 멈추자고 했습니다.'; } }] }),
  presEv({ id: 'pgaffe', w: 1, d: 60, title: '순방 중 말실수', pre: () => { GameState.current.issue = 'security'; eventScratch.pop = randomBetween(0.25, 0.55); presidency.apprAdd(-1.5); wire(`${presidency.title()} 순방 만찬 건배사 논란`, 'pres'); },
    body: () => `해외 순방 중인 ${presidency.titleHtml()}이 국빈 만찬 건배사에서 상대국의 아픈 역사를 농담처럼 꺼내 외교 논란으로 번졌습니다. 대통령실은 통역이 뉘앙스를 잘못 옮겼다고 주장합니다.`,

    ch: () => presidency.ruling() ? [{ t: '즉시 사과한다', s: '국정 지지율 조금↑ 신뢰↑', run: () => { presidency.apprAdd(1); PlayerStanding.trust += 1; return '대통령이 직접 사과하며 논란을 진화했습니다.'; } },
      { t: '통역 탓이라고 맞선다', s: '여론 판정(영향 큼)', run: () => { polJudge('건배사 통역 탓 해명', 1.5); return '"발언 취지가 왜곡됐다"며 사과를 거부했습니다.'; } }]
      : [{ t: '"국격 실추"라며 맹공한다', s: `${partyName(presidency.party)} 관계↓ | 여론 판정(영향 큼)`, run: () => { relAdd(presidency.party, -5, '순방 건배사 맹공'); polJudge('건배사 통역 탓 해명', -1.5); return '국회 차원의 사과 요구를 꺼냈습니다.'; } },
        { t: '사과를 요구한다', s: '여론 판정', run: () => { presidency.hit(0.5); polJudge('건배사 통역 탓 해명', -1); return '대통령의 사과를 요구하는 논평을 냈습니다.'; } },
        { t: '외교 문제라 말을 아낀다', s: '신뢰 조금↑', run: () => { PlayerStanding.trust += 0.5; relAdd(presidency.party, 1, '순방 건배사 자제'); return '국익을 생각해 말을 아꼈습니다.'; } }] }),
  presEv({ id: 'ppromise', w: 1, d: 365, title: '공약 파기 논란', pre: () => { GameState.current.issue = 'econ'; eventScratch.pop = randomBetween(0.3, 0.6); presidency.apprAdd(-2); wire(`${presidency.title()} 핵심 공약 후퇴 논란`, 'pres'); },
    body: () => `${presidency.titleHtml()}의 핵심 공약이 재정 사정을 이유로 사실상 뒤집혔다는 비판이 나옵니다. 정부는 현실에 맞게 조정했을 뿐이라고 설명합니다.`,

    ch: () => presidency.ruling() ? [{ t: '사과하고 수정안을 낸다', s: '국정 지지율 조금↑ 신뢰↑', run: () => { presidency.apprAdd(1); PlayerStanding.trust += 1; return '공약을 지키지 못한 데 사과하고 수정안을 냈습니다.'; } },
      { t: '재정 여건을 설명한다', s: '여론 판정', run: () => { polJudge('공약 조정 정부 설명', 1); return '국가 재정을 지키는 불가피한 결정이라고 설명했습니다.'; } },
      { t: '원안대로 밀어붙인다', s: '비용 3억 | 국정 지지율↑ 신뢰↑', run: () => { spend(3e8, '활동'); presidency.apprAdd(3); PlayerStanding.trust += 1; return '당의 재원까지 끌어와 약속을 지키겠다고 했습니다.'; } }]
      : [{ t: '"국민 기만"이라 규탄한다', s: `${partyName(presidency.party)} 관계↓ | 여론 판정`, run: () => { relAdd(presidency.party, -4, '공약 파기 규탄'); polJudge('공약 조정 정부 설명', -1); return '공약 이행 점검 기구를 만들자고 요구했습니다.'; } },
        { t: '현실적 대안을 함께 찾자고 한다', s: `신뢰↑ | ${partyName(presidency.party)} 관계↑`, run: () => { PlayerStanding.trust += 1; relAdd(presidency.party, 3, '공약 대안 협의 제안'); return '재원 대책을 함께 논의하자고 제안했습니다.'; } }] }),
  presEv({ id: 'pmove', w: 0.7, d: 30, title: '집무실 지방 분원 논란', pre: () => { eventScratch.pop = randomBetween(0.25, 0.5); presidency.apprAdd(-1); wire(`${presidency.title()}, 대통령 제2집무실 신축 추진 논란`, 'pres'); },
    body: () => `${presidency.titleHtml()}이 지방에 대통령 제2집무실을 새로 짓겠다고 나서면서 수천억 원의 공사비와 "두 집 살림" 국정 공백을 두고 논란이 커졌습니다.`,

    ch: () => presidency.ruling() ? [{ t: '예정대로 짓는다', s: '국정 지지율↓ | 여론 판정', run: () => { presidency.apprAdd(-2); polJudge('제2집무실 신축', 1); return '"균형발전의 상징"이라며 착공을 강행합니다.'; } },
      { t: '계획을 철회한다', s: '국정 지지율 조금↓ 신뢰↑', run: () => { presidency.apprAdd(-0.5); PlayerStanding.trust += 1; return '여론을 받아들여 계획을 거뒀습니다.'; } },
      { t: '공론화 위원회에 맡긴다', s: '비용 1억 | 국정 지지율 조금↑', run: () => { spend(1e8, '활동'); presidency.apprAdd(0.5); return '공론화 위원회를 꾸려 시간을 벌었습니다.'; } }]
      : [{ t: '예산 심사로 막겠다고 한다', s: `${partyName(presidency.party)} 관계↓ | 여론 판정`, run: () => { relAdd(presidency.party, -5, '제2집무실 신축 반대'); polJudge('제2집무실 신축', -1); return '신축 예산을 전액 삭감하겠다고 예고했습니다.'; } },
        { t: '국민 의견 수렴을 요구한다', s: '신뢰↑', run: () => { PlayerStanding.trust += 1; return '서두르지 말고 국민 의견부터 들으라고 했습니다.'; } },
        { t: '대통령의 권한이라 본다', s: `${partyName(presidency.party)} 관계↑ | 여론 판정`, run: () => { relAdd(presidency.party, 4, '제2집무실 신축 용인'); polJudge('제2집무실 신축', 1); return '집무 공간은 대통령이 정할 일이라고 밝혔습니다.'; } }] }),
  presEv({ id: 'preshuffle', w: 1, d: 400, title: '대규모 개각', c: () => !presidency.ruling() || (presidency.appr < presidency.a0 - 3 && CAB.some(c => presidency.member(c.k))), pre: () => { if (!presidency.ruling()) { presidency.apprAdd(2); presidency.rcab = {}; figSync(GameState.current); wire(`${presidency.title()}, 내각 대폭 개편`, 'pres'); } },
    body: () => presidency.ruling() ? `국정 지지율이 ${Math.round(presidency.appr)}%까지 떨어지자 당 안팎에서 내각을 바꾸라는 요구가 터져 나옵니다.` : `${presidency.titleHtml()}이 분위기를 바꾸려 내각을 대폭 개편했습니다. 새 장관 후보자들의 인사청문회가 줄줄이 잡힙니다.`,

    ch: () => presidency.ruling() ? [{ t: '내각을 전면 개편한다', s: '국정 지지율↑ | 내각 전원 사퇴', run: () => { presidency.cab = {}; presidency.apprAdd(6); wire(`${presidency.title()}, 내각 전면 개편`, 'pres'); return '총리와 장관이 모두 물러났습니다. 청와대 탭에서 새 내각을 지명하세요.'; } },
      { t: '역량이 낮은 장관만 바꾼다', s: '국정 지지율 조금↑ | 한 자리 공석', run: () => { const c = CAB.filter(x => presidency.member(x.k)).sort((a, b) => presidency.member(a.k).skill - presidency.member(b.k).skill)[0]; const n = presidency.member(c.k).name; delete presidency.cab[c.k]; presidency.apprAdd(2); wire(`${n} ${c.n} 교체`, 'pres'); return `${n} ${c.n}을(를) 물러나게 했습니다.`; } },
      { t: '흔들리지 않겠다고 거부한다', s: '국정 지지율↓', run: () => { presidency.apprAdd(-3); PlayerStanding.trust -= 0.5; return '내각을 그대로 두겠다고 했습니다. "불통"이라는 비판이 나옵니다.'; } }]
      : [{ t: '송곳 검증을 예고한다', s: `${partyName(presidency.party)} 관계↓`, run: () => { relAdd(presidency.party, -4, '개각 송곳 검증 예고'); return '청문회에서 후보자를 철저히 따지겠다고 했습니다.'; } },
        { t: '협치 내각을 제안한다', s: `신뢰 조금↑ | ${partyName(presidency.party)} 관계↑`, run: () => { PlayerStanding.trust += 0.5; relAdd(presidency.party, 4, '협치 내각 제안'); return '야당 인사도 품는 내각을 만들자고 제안했습니다.'; } },
        { t: '논평하지 않는다', run: () => '별다른 입장을 내지 않았습니다.' }] }),
  { id: 'candle', w: 1, cond: () => !presidency.ruling() && Clock.day - presidency.since > 365 && presidency.appr < 15, title: '광장의 촛불',
    pre: () => presidency.hit(2), body: () => `거듭된 실정과 "밀실 국정" 논란에 분노한 시민 수십만 명이 광장에 모였습니다.`,

    ch: [{ t: '당 깃발을 들고 합류', s: '인지도↑ 신뢰↓', run: () => { PlayerStanding.fame += 3; GameState.current.buzz += 2; PlayerStanding.trust -= 1; presidency.hit(2); return '당 깃발이 광장에 나부꼈습니다. "숟가락 얹기"라는 시선도 있습니다.'; } },
      { t: '깃발 없이 시민으로 참여', s: '신뢰↑', run: () => { PlayerStanding.trust += 2; PlayerStanding.fame += 1; presidency.hit(1); return '당 지도부가 시민들 사이에 조용히 섰습니다.'; } },
      { t: '거리를 둔다', run: () => { PlayerStanding.trust -= 1; return '광장과 거리를 뒀습니다.'; } }] },
  { id: 'impeach', w: 2, cond: () => !presidency.ruling() && !presidency.acting && presidency.appr < 10 && !GameState.current.seen['imp' + presidency.since], title: '대통령 탄핵소추안 발의',
    pre: () => (GameState.current.seen['imp' + presidency.since] = true),
    body: () => `${presidency.titleHtml()}의 직무상 위법 의혹으로 탄핵소추안이 발의됐습니다. 재적의원 3분의 2(${assembly.twoThirds()}명) 이상이 찬성하면 헌법재판소 심판으로 넘어갑니다.`,

    ch: () => !seatTotal('P') ? [{ t: '표결을 지켜본다', s: '우리 당은 국회 의석이 없습니다', run: () => presidency.impeachVote(null) }]
      : [{ t: '찬성한다', run: () => presidency.impeachVote(true) }, { t: '반대한다', run: () => presidency.impeachVote(false) }, { t: '기권한다', run: () => { PlayerStanding.trust -= 1; return presidency.impeachVote(null); } }] },
  { id: 'martial', w: 0.4, once: true, cond: () => !presidency.ruling() && Clock.day > 500, title: '새벽의 비상계엄',
    pre: () => presidency.hit(8), body: () => `새벽 2시, ${presidency.titleHtml()}이 "국정 마비를 끝내겠다"며 비상계엄을 선포했습니다. 경찰 버스가 국회 정문을 막아서고 있습니다. 국회가 재적 과반으로 해제를 요구하면 계엄은 풀립니다.`,

    ch: [{ t: '통제선을 뚫고서라도 국회로 간다', s: '위험을 무릅쓴다', run: () => { PlayerStanding.trust += 6; PlayerStanding.fame += 5; return seatTotal('P') ? '우리 당 의원들이 지하 연결통로로 본회의장에 들어가 해제 요구안에 찬성표를 던졌습니다. 계엄은 몇 시간 만에 해제됐습니다.' : '당원들과 국회 앞을 지켰습니다. 계엄은 몇 시간 만에 해제됐습니다.'; } },
      { t: '상황을 지켜본다', run: () => { PlayerStanding.trust -= 5; return '침묵했다는 비판이 거셉니다. 계엄은 국회 표결로 해제됐습니다.'; } }] },

  // --- 실제 있었던 일들을 닮은 사회 사건 ---
  { id: 'crisis', w: 2, cond: () => true, title: '경제 위기 경보', pre: () => (GameState.current.issue = 'econ'),
    body: () => '환율 급등과 수출 부진으로 경기 침체 우려가 커졌습니다. 시장이 크게 흔들리고 있습니다.',

    ch: [{ t: '긴급 민생대책 발표', s: '비용 3천만 | 호평 또는 "재탕" 혹평', run: () => { spend(3e7, '활동'); PlayerStanding.fame += 2; if (luck(0.6)) { PlayerStanding.trust += 3; return '민생대책이 호평받았습니다.'; } PlayerStanding.trust -= 1; return '"지난 대책 재탕"이라는 혹평을 받았습니다.'; } },
      { t: '관망', run: () => '상황을 지켜보기로 했습니다.' }] },
  { id: 'disaster', w: 2, cond: () => true, title: '집중호우 피해', pre: () => { eventScratch.k = pick(regionList).k; rnews(eventScratch.k, `${region(eventScratch).n} 집중호우로 큰 피해`); wire(`${region(eventScratch).n} 집중호우로 큰 피해`, 'reg'); },
    body: () => `${region(eventScratch).n}에 집중호우로 큰 피해가 발생했습니다.${region(eventScratch).govParty === 'P' ? ' 우리 당 단체장이 있는 지역입니다.' : ''}`,

    ch: () => [...(region(eventScratch).govParty === 'P' ? [{ t: '도지사가 밤새 현장을 지휘한다', s: '행정 지지도↑', run: () => { opsAdd(eventScratch.k, 6); PlayerStanding.trust += 1; return '단체장의 발 빠른 대응이 호평을 받았습니다.'; } }] : []),
      { t: '정쟁 중단, 복구 봉사', s: '비용 2천만 | 진정성 또는 보여주기 논란', run: () => { spend(2e7, '활동'); if (luck(0.7)) { PlayerStanding.trust += 4; return '진정성 있는 대응으로 신뢰가 올랐습니다.'; } PlayerStanding.trust -= 2; return '봉사 현장에서 사진 촬영에만 열중했다는 보도가 나왔습니다.'; } },
      { t: '정부 책임론 제기', s: '인지도↑', run: () => { PlayerStanding.fame += 3; PlayerStanding.trust -= presidency.ruling() ? 6 : 1; return presidency.ruling() ? '여당이 정부를 비판해 혼란만 키웠습니다.' : '책임론이 이슈가 되었습니다.'; } }] },
  { id: 'tragedy', w: 1, cond: () => Clock.day > 180, title: '대형 참사',
    body: () => '대형 시설에서 화재와 붕괴가 겹치며 많은 사상자가 났습니다. 온 나라가 슬픔에 잠겼습니다.',

    ch: [{ t: '정쟁 중단, 애도에 집중', s: '신뢰↑', run: () => { PlayerStanding.trust += 1; return '모든 정치 일정을 멈추고 애도했습니다.'; } },
      { t: '진상규명 국정조사 요구', s: '인지도↑', run: () => { if (presidency.ruling()) { PlayerStanding.trust -= 2; return '여당의 국정조사 요구가 "책임 회피"로 비쳤습니다.'; } PlayerStanding.fame += 1; presidency.hit(1); return '국정조사 요구가 여론의 지지를 받았습니다.'; } }] },
  { id: 'pandemic', w: 1, once: true, cond: () => Clock.day > 300, title: '감염병 대유행', pre: () => (GameState.current.issue = 'welfare'),
    body: () => '신종 감염병이 빠르게 번지며 사회적 거리두기가 시작됐습니다. 자영업자들의 비명이 커집니다.',

    ch: [{ t: '전 국민 재난지원금 주장', s: '인지도↑', run: () => { PlayerStanding.fame += 2; PlayerStanding.trust += party('P').ideo >= 0 ? 2 : -1; return '"보편 지급" 주장이 큰 호응을 얻었습니다.'; } },
      { t: '피해 계층 선별 지원 주장', s: '신뢰↑', run: () => { PlayerStanding.trust += party('P').ideo <= 0 ? 2 : 0.5; return '"두텁게, 필요한 곳에" 메시지를 냈습니다.'; } },
      { t: '방역 봉사 캠페인', s: '비용 2천만 | 성패 갈림', run: () => { spend(2e7, '활동'); if (luck(0.7)) { PlayerStanding.trust += 3; return '당원들이 선별진료소 봉사에 나섰습니다.'; } PlayerStanding.trust -= 2; return '봉사에 나선 당원들 사이에서 집단 감염이 나와 거센 비판을 받았습니다.'; } }] },
  { id: 'landspec', w: 1.5, cond: () => GameState.current.phase === 'reg', title: '공무원 땅투기 사태', pre: () => (GameState.current.issue = 'house'),
    body: () => '지자체 공무원들이 국가산업단지 발표 전에 예정지 땅을 사들인 사실이 드러났습니다. 정치권도 전수조사 압박을 받습니다.',

    ch: [{ t: '우리 당 인사부터 전수조사', s: '비용 1천만', run: () => { spend(1e7, '활동'); const p = poolList().find(x => !x.leader && x.integ < 40 && !candIds().has(x.id)); if (p && random() < 0.5) { evCard = evProf(p, party('P').color, [`${party('P').name} | ${roleLabel(p) || '당원'}`, p.job && `출신 직업: ${p.job}`], [roleLabel(p)]); fireFac(p); leaveParty(p); PlayerStanding.trust += 1; return `${p.name}의 투기 정황이 나와 출당시켰습니다. 아프지만 정직한 대응이라는 평가입니다.`; } PlayerStanding.trust += 3; return '문제없음이 확인됐습니다. "깨끗한 정당" 이미지가 생겼습니다.'; } },
      { t: '정부 책임 공세', s: '인지도↑', run: () => { if (presidency.ruling()) { PlayerStanding.trust -= 2; return '여당이 남 탓을 한다는 비판을 받았습니다.'; } PlayerStanding.fame += 2; presidency.hit(2); return '정부 관리 책임을 강하게 따졌습니다.'; } }] },
  { id: 'admission', w: 1.5, cond: () => !presidency.ruling(), title: '고위 공직자 자녀 채용 의혹', pre: () => (GameState.current.issue = 'youth'),
    body: () => `${presidency.titleHtml()}이 지명한 고위 공직자 자녀가 공기업에 "아빠 찬스"로 특별 채용됐다는 의혹이 불거졌습니다. 청년들의 분노가 커집니다.`,

    ch: [{ t: '"공정" 의제를 선점한다', s: '신뢰↑', run: () => { PlayerStanding.trust += 2; PlayerStanding.fame += 1; presidency.hit(2); return '채용 공정성 제도 개선안을 냈습니다.'; } },
      { t: '청년 간담회를 연다', s: '비용 1천만 | 성패 갈림', run: () => { spend(1e7, '활동'); if (luck(0.6)) { PlayerStanding.trust += 1; region('seoul').addMembers(400); return '청년들의 이야기를 들었습니다. 청년 당원이 늘었습니다.'; } PlayerStanding.trust -= 1; return '"청년을 들러리로 세웠다"는 비판이 나왔습니다.'; } }] },
  { id: 'summit', w: 1.2, cond: () => true, title: '남북 정상회담', pre: () => (GameState.current.issue = 'security'),
    body: () => '남북 정상이 제3국의 중립 도시에서 만나 손을 맞잡았습니다. 평화 기대와 "보여주기" 비판이 엇갈립니다.',

    ch: [{ t: '적극 환영', run: () => { PlayerStanding.fame += 1; PlayerStanding.trust += party('P').ideo >= 0 ? 2 : -1.5; return '환영 논평을 냈습니다.'; } },
      { t: '"실질적 비핵화가 먼저"', run: () => { PlayerStanding.fame += 1.5; PlayerStanding.trust += party('P').ideo <= 0 ? 2 : -1.5; return '신중론을 폈습니다.'; } }] },
  { id: 'japan', w: 1.2, cond: () => true, title: '교역국의 수출 규제', pre: () => (GameState.current.issue = 'econ'),
    body: () => '주요 교역국이 배터리 핵심 광물 수출을 갑자기 막았습니다. 시민들 사이에 그 나라 제품 불매운동이 번집니다.',

    ch: [{ t: '불매운동 지지 선언', s: '인지도↑', run: () => { PlayerStanding.fame += 3; PlayerStanding.trust += party('P').ideo >= 0 ? 1 : -1; return '불매운동 지지를 선언했습니다.'; } },
      { t: '공급망 다변화 지원법 제안', s: '신뢰↑', run: () => { PlayerStanding.trust += 2; return '"감정보다 실력"이라는 메시지를 냈습니다.'; } }] },
  { id: 'medstrike', w: 1.2, cond: () => true, title: '의사 의무복무제 갈등', pre: () => (GameState.current.issue = 'welfare'),
    body: () => '신규 의사를 지역에서 5년간 의무 복무시키겠다는 정부 방침에 반발해 전공의들이 병원을 떠났습니다. 응급실이 마비되고 있습니다.',

    ch: [{ t: '정부 의무복무안 지지', run: () => { PlayerStanding.fame += 1; PlayerStanding.trust += random() < 0.5 ? 1.5 : -1.5; return '의무복무 지지 입장을 냈습니다. 여론이 엇갈립니다.'; } },
      { t: '여야·의료계 중재안 제시', s: '비용 1천만 | 양쪽에서 외면받을 수도', run: () => { spend(1e7, '활동'); if (luck(0.5)) { PlayerStanding.trust += 2.5; return '중재안이 "현실적"이라는 평가를 받았습니다.'; } PlayerStanding.trust -= 1; return '정부와 의료계 양쪽 모두에게 외면받았습니다.'; } },
      { t: '의료계 편에 선다', run: () => { PlayerStanding.fame += 2; PlayerStanding.trust -= 1; return '의료계 지지 입장이 논란이 됐습니다.'; } }] },
  { id: 'water', w: 1, cond: () => true, title: '이웃 나라 핵폐기물 시설', pre: () => (GameState.current.issue = 'climate'),
    body: () => '이웃 나라가 우리 바다와 마주한 해안에 사용후핵연료 저장시설을 짓기 시작했습니다. 수산물 기피로 수산업계가 직격탄을 맞았습니다.',

    ch: [{ t: '건설 반대 장외 집회', s: '인지도↑', run: () => { PlayerStanding.fame += 3; PlayerStanding.trust += party('P').ideo >= 0 ? 1 : -1; return '장외 집회를 열었습니다.'; } },
      { t: '수산업계 지원책 제안', s: '신뢰↑', run: () => { PlayerStanding.trust += 2; return '어민 지원 대책을 냈습니다.'; } }] },
  { id: 'attack', w: 0.6, once: true, cond: () => PlayerStanding.fame > 10, title: '당 대표 피습',
    body: () => `${escapeHtml(player().name)} 대표가 시장 유세 중 군중 속에서 날아든 둔기에 머리를 맞았습니다. 다행히 생명에는 지장이 없습니다.`,

    ch: [{ t: '"증오의 정치를 멈춰 달라"', s: '신뢰↑', run: () => { PlayerStanding.trust += 4; PlayerStanding.fame += 3; return '대표의 호소에 여야 모두 자성의 목소리를 냈습니다.'; } },
      { t: '배후 의혹을 제기한다', s: '인지도↑ 신뢰↓', run: () => { PlayerStanding.fame += 4; PlayerStanding.trust -= 2; return '음모론이 번지며 정국이 얼어붙었습니다.'; } }] },
  { id: 'thirdway', w: 2, cond: () => party('P').ideo === 0 && GameState.current.phase === 'reg' && !!natCamp(), title: '제3지대 바람',
    body: () => '거대 양당에 대한 피로감으로 "제3지대" 바람이 불고 있습니다. 중도층이 새 선택지를 찾습니다.',

    ch: [{ t: '중도 빅텐트를 선언한다', s: '화제성↑', run: () => { GameState.current.buzz += 3; PlayerStanding.fame += 2; return '"양당 기득권 타파" 깃발을 들었습니다.'; } },
      { t: '독자 노선을 지킨다', s: '신뢰↑', run: () => { PlayerStanding.trust += 1.5; return '정책으로 승부하겠다고 밝혔습니다.'; } }] },
  { id: 'young', w: 1.2, cond: () => poolList().length < POOL_MAX, title: '청년 정치인 돌풍', pre: () => { eventScratch.p = genPerson({ age: 33, fameAdd: 25 }); eventScratch.p.skill = Math.max(eventScratch.p.skill, 72); },
    side: () => joinSide(eventScratch.p),
    body: () => `구독자 수십만 명의 청년 시사 유튜버 <b>${escapeHtml(eventScratch.p.name)}</b>이(가) 입당 의사를 타진해 왔습니다.`,

    ch: [{ t: '영입한다', s: '인재풀 추가', run: () => { addTo(GameState.current, 'pool', eventScratch.p); PlayerStanding.fame += 2; return `${eventScratch.p.name} 영입! 청년층 반응이 뜨겁습니다.`; } },
      { t: '아직 이르다', run: () => '정중히 사양했습니다.' }] },
  { id: 'fandom', w: 2, cond: () => totalMembers() > 20000, title: '강성 지지층 문자 폭탄',
    body: () => '당내 소신 발언을 한 의원에게 강성 지지층의 문자 폭탄이 쏟아지고 있습니다.',

    ch: [{ t: '지지층을 끌어안는다', s: '당원↑ 신뢰↓', run: () => { for (const r of regionList) region(r).addMembers(region(r).members * 0.05); PlayerStanding.trust -= 2; return '열성 당원들이 더 늘었습니다. 중도층은 고개를 젓습니다.'; } },
      { t: '선을 긋는다', s: '신뢰↑ 당원↓', run: () => { for (const r of regionList) region(r).members = Math.round(region(r).members * 0.97); PlayerStanding.trust += 2; return '"다른 목소리도 존중해야 한다"고 밝혔습니다.'; } }] },
  { id: 'mpResign', w: 2, cond: () => poolList().some(p => isMP(p) && !p.leader && (p.integ < 45 || p.rec.length)), title: '소속 의원 사퇴 압박',
    pre: () => { eventScratch.p = pick(poolList().filter(p => isMP(p) && !p.leader && (p.integ < 45 || p.rec.length))); },
    body: () => `${escapeHtml(eventScratch.p.name)} 의원을 둘러싼 의혹이 커지며 "책임지고 물러나라"는 요구가 거셉니다. 본인도 사퇴를 고민 중입니다. ${isPR(eventScratch.p) ? '비례대표 의원이 물러나면 명부 차순위가 승계합니다.' : '지역구 의원이 물러나면 그 지역구는 보궐선거를 치릅니다.'}`,

    ch: [{ t: '사퇴를 수용한다', s: '신뢰 조금↑', run: () => { PlayerStanding.trust += 1.5; mpOut(eventScratch.p, '의혹 책임 사퇴'); return `${eventScratch.p.name} 의원이 사퇴했습니다. 선거 탭에서 보궐선거 일정을 확인하세요.`; } },
      { t: '만류한다', s: '비용 3천만, 성공 50%', run: () => { spend(3e7, '활동'); if (succeeds(0.5)) { PlayerStanding.trust -= 0.5; return `${eventScratch.p.name} 의원이 마음을 돌렸습니다. 의혹은 계속 따라붙을 것입니다.`; } PlayerStanding.trust -= 1; mpOut(eventScratch.p, '의혹 책임 사퇴'); return `만류에도 ${eventScratch.p.name} 의원이 사퇴했습니다.`; } }] },
  { id: 'byelect', w: 1, cond: () => GameState.current.phase === 'reg', title: '당선무효 확정',
    pre: () => { [eventScratch.k, eventScratch.from] = pick(regionList.flatMap(r => [...TR_IDS, 'O'].filter(id => (party(id).seatRec.d[r.k] || 0) > 0).map(id => [r.k, id]))); },
    body: () => `${region(eventScratch).n}의 ${party(eventScratch.from).label} 소속 지역구 의원이 선거법 위반으로 당선무효형을 확정받았습니다(공직선거법 제264조). 그 자리는 보궐(재선거)로 채웁니다.`,
    ch: [{ t: '확인', run: () => { const f = figList().find(x => x.pos === 'd' && x.party === eventScratch.from && x.k === eventScratch.k); if (f) figOut(f, '당선무효'); else ByElection.create(eventScratch.k, eventScratch.from, '당선무효'); return '선거 탭에서 보궐선거 일정을 확인하세요. 우리 당도 후보를 낼 수 있습니다.'; } }] },

  // --- 우리 당 단체장이 있을 때 ---
  { id: 'devscandal', w: 1.5, cond: () => opsKs().length > 0, title: '개발사업 특혜 의혹', pre: () => { eventScratch.k = pick(opsKs()); eventScratch.real = GameState.current.risks.find(r => r.pen.gov === eventScratch.k); wire(`${region(eventScratch).n} 도시개발 특혜 의혹 보도`, 'reg'); },
    body: () => `${region(eventScratch).n} 도시개발 사업에서 민간업자가 수천억 원을 챙겼다는 보도가 나왔습니다. 경쟁 정당이 우리 당 도지사를 고발했습니다.`,

    ch: [{ t: '특검이라도 받겠다', s: '결백하면 신뢰↑', run: () => { trustAt(eventScratch.k, eventScratch.real ? 0 : 2); eventScratch.real ? court.exposeRisk(eventScratch.real) : court.open({ t: `${region(eventScratch).n} 개발 특혜`, guilty: false, pen: { money: -5e7, trust: -8, gov: eventScratch.k, note: `${region(eventScratch).title} 직 상실` } }); return '"한 점 부끄럼 없다"며 수사를 자청했습니다.'; } },
      { t: '"정치 공세"라고 반박', run: () => { PlayerStanding.fame += 1; opsAdd(eventScratch.k, -3); eventScratch.real ? court.exposeRisk(eventScratch.real) : court.open({ t: `${region(eventScratch).n} 개발 특혜`, guilty: false, pen: { money: -5e7, trust: -8, gov: eventScratch.k, note: `${region(eventScratch).title} 직 상실` } }); return '의혹을 정면 반박했습니다.'; } }] },
  { id: 'jamboree', w: 1, cond: () => opsKs().length > 0, title: '국제행사 파행', pre: () => { eventScratch.k = pick(opsKs()); wire(`${region(eventScratch).n} 국제 청소년 행사 파행, 책임 공방`, 'reg'); },
    body: () => `${region(eventScratch).n}에서 열린 국제 청소년 행사가 폭염과 준비 부족으로 파행을 빚었습니다. 책임 공방이 시작됐습니다.`,

    ch: [{ t: '도지사가 공식 사과', s: '행정 지지도 소폭↓', run: () => { opsAdd(eventScratch.k, -2); PlayerStanding.trust += 1; return '깔끔한 사과로 불길을 잡았습니다.'; } },
      { t: '중앙정부 책임론', s: '행정 지지도↓', run: () => { opsAdd(eventScratch.k, -5); PlayerStanding.fame += 2; presidency.hit(1); return '책임 떠넘기기 공방이 길어졌습니다.'; } }] },

  // --- 당 운영 ---
  { id: 'celeb', w: 2, cond: () => poolList().length < POOL_MAX, title: '유명인 입당 의사', pre: () => { eventScratch.p = genPerson({ fameAdd: 40 }); },
    side: () => joinSide(eventScratch.p),
    body: () => `${escapeHtml(eventScratch.p.job)} 출신 <b>${escapeHtml(eventScratch.p.name)}</b>이(가) 입당 의사를 밝혔습니다.`,

    ch: [{ t: '영입한다', s: '인재풀 추가', run: () => { addTo(GameState.current, 'pool', eventScratch.p); lateRec(eventScratch.p, eventScratch.p.job); PlayerStanding.fame += 2; return `${eventScratch.p.name} 영입!`; } },
      { t: '정중히 사양', run: () => '입당을 보류했습니다.' }] },
  { id: 'facDemand', w: 4.5, cond: () => unityOn() && !GameState.current.demand && !!(facHead(2) || facHead(1)), title: '비주류의 요구',

    pre: () => { eventScratch.h = facHead(2) || facHead(1); const bs = assembly.bills.filter(b => b.by && !b.lobbied && (b.stance || 0) >= 0);
      eventScratch.np = !GameState.current.pledges?.length && random() < 0.25 ? poolList().filter(p => p.fac === eventScratch.h.fac && !p.leader && !isMP(p) && eligible(p, 'nat')).sort((a, b) => sway(b) - sway(a))[0] || eventScratch.h : null;
      eventScratch.b = !eventScratch.np && bs.length && random() < 0.5 ? pick(bs) : null; eventScratch.i = pick(ISSUES); },

    side: () => eventScratch.b ? billSide(eventScratch.b) : '',
    body: () => `${FACS[eventScratch.h.fac]} 수장 ${escapeHtml(eventScratch.h.name)} 의원이 ${eventScratch.np ? `다음 총선에서 ${escapeHtml(eventScratch.np.name)}을(를) 공천하라` : eventScratch.b ? `'${escapeHtml(eventScratch.b.t)}'에 반대 당론을 정하라` : `두 달 안에 ${eventScratch.i.n} 정책을 발표하라`}고 요구했습니다. 들어주면 계파가 누그러지지만, 노선과 동떨어진 요구라면 지지층 역풍이 쌓입니다.`,

    ch: [{ t: '요구를 받아들인다', s: '결속↑', run: () => { eventScratch.h.loy = clamp(eventScratch.h.loy + 5, 0, 100); uniAdd(eventScratch.b ? 6 : 2); if (eventScratch.np) { pledge(eventScratch.np); return `다음 총선에서 ${eventScratch.np.name}을(를) 공천하기로 약속했습니다. 지키면 결속이 더 오르고, 어기면 크게 떨어집니다.`; } if (eventScratch.b) { eventScratch.b.stance = -1; eventScratch.b.pledge = 1; if (billFit(eventScratch.b.issue) >= 1.05) assembly.billOff = [...(assembly.billOff || []), Clock.day]; return `'${eventScratch.b.t}'에 반대 당론을 정했습니다. 계파가 반깁니다.`; } GameState.current.demand = { i: eventScratch.i.k, until: Clock.day + 60 }; return `두 달 안에 ${eventScratch.i.n} 정책을 발표하기로 약속했습니다. 지키면 결속이 더 오르고, 어기면 떨어집니다.`; } },
      { t: '거절한다', s: '결속↓', run: () => { eventScratch.h.loy = clamp(eventScratch.h.loy - 8, 0, 100); uniAdd(-4); return `${eventScratch.h.name} 의원이 "지도부가 귀를 닫았다"며 불만을 쏟아냈습니다.`; } }] },
  { id: 'faction', w: 3.5, cond: () => unityOn() ? party('P').unity < 75 : totalMembers() > 20000, title: '당내 계파 갈등',
    body: () => '공천 방식을 두고 주류와 비주류가 정면충돌했습니다.',

    ch: [{ t: '통합 워크숍 개최', s: '비용 5천만 | 봉합될 수도, 공개 충돌로 번질 수도', run: () => { spend(5e7, '활동'); if (luck(0.55)) { PlayerStanding.trust += 2; uniAdd(5); return '밤샘 토론 끝에 갈등이 봉합되었습니다.'; } PlayerStanding.trust -= 2; for (const r of regionList) region(r).members = Math.round(region(r).members * 0.97); return '워크숍에서 고성이 오가는 장면이 그대로 보도됐습니다. 갈등이 오히려 커졌습니다.'; } },
      { t: '비주류 징계', s: '당원 -8% | 계파가 있으면 결속↑, 비주류 충성↓', run: () => discipline() }] },
  { id: 'merge', w: 1.5, cond: () => GameState.current.phase === 'reg', title: '합당 제안', pre: () => (eventScratch.n = pick(['미래연합', '시민정치', '희망국민', '정의시민']) + '당'),
    body: () => `원외 소수정당 ${eventScratch.n}이 합당을 제안했습니다.`,

    ch: [{ t: '합당한다', s: '당원·자금 흡수', run: () => { let n = 0; regionList.forEach(r => { n += region(r).addMembers(randomBetween(50, 300)); }); earn(5e7, '기타'); PlayerStanding.fame += 2; PlayerStanding.trust -= 1; return `합당 완료. 당원 ${n.toLocaleString()}명이 합류했습니다.`; } },
      { t: '거절한다', run: () => '독자 노선을 유지합니다.' }] },
  { id: 'youth', w: 2, cond: () => true, title: '청소년 입당 문의 증가',
    body: () => '고등학생들 사이에서 정당 가입 문의가 늘고 있습니다.',

    ch: [{ t: '청소년 당원 프로그램 운영', s: '비용 1천만', run: () => { spend(1e7, '활동'); const k = pick(regionList).k, n = region(k).addMembers(randomBetween(300, 900) * (GameState.current.up.youth ? 1.6 : 1)); return `${region(k).n} 등에서 청소년 당원 ${n}명이 입당했습니다.`; } },
      { t: '보류', run: () => '보류했습니다.' }] },
  ...SMEARS,
  { id: 'defect', w: 3, cond: () => seatTotal('P') > 0 && GameState.current.pub.P < 8, title: '소속 의원 탈당 움직임', // 의원들은 여론조사를 보고 동요
    body: () => '지지율 부진에 실망한 소속 의원이 탈당을 고민 중입니다.', note: '지역구 의원은 탈당해도 의원직을 유지하지만, 비례대표 의원은 스스로 탈당하면 물러나고 다음 순번이 승계합니다.',

    ch: [{ t: '설득한다', s: '비용 3천만, 성공 60%', run: () => { spend(3e7, '활동'); if (succeeds(0.6)) return '설득에 성공했습니다.'; defectOne(); return '설득에 실패해 의원이 탈당했습니다.'; } },
      { t: '붙잡지 않는다', run: () => { defectOne(); PlayerStanding.trust -= 1; return '의원이 탈당했습니다.'; } }] },
];

const accuseOpen = () => eventScratch.real ? court.exposeRisk(eventScratch.real) : court.open({ t: eventScratch.t, guilty: false, pen: { money: -3e7, trust: -6, note: '벌금형' } });

// 입장 대기(S.stand): 대통령 정책 발표 | 다른 당 지사 역점사업. 팝업에서 미루면 언론 탭에서 고름. 나온 턴 포함 2턴 안에 안 고르면 3턴째 시작에 '입장 없음'
// 결과 날짜(at)는 발표 때 정해 둠 → 늦게 골라도 판정 시기는 그대로
const STAND_TURNS = 2;
function standAdd(x) { x.turn = turnNo(); GameState.current.stand.push(x); showEvent(standEv(x)); }

function standRes(x, s) {
  GameState.current.stand = GameState.current.stand.filter(y => y !== x);
  const d = Math.max(1, x.at - Clock.day);
  if (x.kind === 'pol') later(d, { ev: 'polRes', t: x.t, pop: x.pop, s, pr: x.pr });
  else later(d, { ev: 'rgovRes', k: x.k, id: x.id, t: x.t, ok: x.ok, s });
}

// 턴 시작: 기한 넘긴 입장 대기는 입장 없음으로
function standExpire() {
  GameState.current.stand.filter(x => turnNo() >= x.turn + STAND_TURNS).forEach(x => { standRes(x, 0); addLog(`[입장 대기] '${x.t}'에 기한 안에 입장을 내지 않았습니다.`); });
}

// 다른 당 지사 프로필 칸(능력치·출신·들은 인물평)
const govSide = (k, id, gn, who, o, h = '발표자') => { const gf = figureById(who); return `<h3>${h}</h3>` + evProf(gf || { name: gn }, party(id).faceColor, [`${region(k).title} | ${party(id).label}`, gf?.job && `출신 직업: ${gf.job}`, `행정 지지도 ${Math.round(o)}`], [region(k).title]) + evTalk(who); };

function standEv(x) {
  const res = s => standRes(x, s), last = x.turn + STAND_TURNS - 1;
  const wait = { t: '나중에 정한다', s: `언론 탭에서 ${last}턴 끝까지 고를 수 있음 | 지나면 입장 없음`, run: () => `'${x.t}' 입장을 미뤘습니다. ${last}턴이 끝나기 전에 언론 탭에서 정하세요.` };

  if (x.kind === 'pol') {
    const { pr, t } = x, pf = figList().find(f => f.name === x.nm && f.party === pr); // 대선에 나왔던 명부 인물이면 능력치도
    return { title: '대통령 정책 발표', side: () => '<h3>발표자</h3>' + evProf(pf || { name: x.nm, ...x.pst }, partyColor(pr), [`${partyName(pr)} | 대통령${x.act ? ' 권한대행' : ''}`, (pf?.job || x.job) && `출신 직업: ${pf?.job || x.job}`, `국정 지지율 ${Math.round(x.ap)}%`], [`대통령${x.act ? ' 권한대행' : ''}`]) + evTalk(x.ab ?? pf), body: () => `${escapeHtml(x.nm)} 대통령${x.act ? ' 권한대행' : ''}이 <b>${escapeHtml(t)}</b> 방침을 발표했습니다.${x.fx ? ` 우리 당에도 영향이 있습니다: <b>${escapeHtml(x.fx)}</b>.` : ''} 여론의 평가는 몇 주 뒤 여론조사로 드러납니다. 어떤 입장을 낼까요?`,
      ch: [{ t: '환영 논평을 낸다', s: `${partyName(pr)} 관계↑`, run: () => { relAdd(pr, 5, `'${t}' 환영`); res(1); return '정부 정책에 힘을 실었습니다.'; } },
        { t: '비판 논평을 낸다', s: `${partyName(pr)} 관계↓`, run: () => { relAdd(pr, -4, `'${t}' 비판`); PlayerStanding.fame += 0.5; res(-1); return '정책의 문제점을 조목조목 짚었습니다.'; } },
        { t: '장외 집회로 맞선다', s: '비용 3천만 | 인지도↑ | 관계 크게↓ | 여론 판정 영향 큼', run: () => { spend(3e7, '활동'); relAdd(pr, -10, `'${t}' 규탄 집회`); PlayerStanding.fame += 2; GameState.current.buzz += 0.5; res(-1.6); return '광장에서 규탄 집회를 열었습니다. 언론의 주목을 받았습니다.'; } },
        { t: '입장을 내지 않는다', run: () => { res(0); return '지켜보기로 했습니다.'; } }, wait] };
  }

  const { k, id, t } = x, n = region(k).n, who = `${region(k).title} ${escapeHtml(x.gn)}(${escapeHtml(partyName(id))})`;

  return { title: `${n} 지사 역점사업 발표`, side: () => govSide(k, id, x.gn, x.person, x.o), body: () => `${who}가 <b>${escapeHtml(t)}</b>을(를) 행정 역점사업으로 발표했습니다. 성과가 나면 다음 지방선거에서 그 당이 유리해집니다. 우리 ${n} 시·도당은 어떤 입장을 낼까요?`,
    ch: [{ t: '협조한다', s: `${partyName(id)} 관계↑ | 성공하면 함께 평가받음`, run: () => { relAdd(id, 4, `${n} '${t}' 협조`); res(1); return '지역 발전에 여야가 없다며 협조를 약속했습니다.'; } },
      { t: '견제한다', s: '예산 낭비·졸속 추진 지적 | 실패하면 반사이익', run: () => { relAdd(id, -4, `${n} '${t}' 견제`); PlayerStanding.fame += 0.5; res(-1); return '예산 낭비라며 재검토를 요구했습니다.'; } },
      { t: '지켜본다', run: () => { res(0); return '입장을 유보했습니다.'; } }, wait] };
}

// 정해진 날 큐로 들어오는 국회·사법 일정
const XEV = {
  risk: q => court.exposeRisk(q.risk), // 숨긴 일 폭로 예약

  exPres: q => {
    const id = q.party, me = id === 'P' && alive(q.person) && q.person, n = partyName(id), what = q.sus.length ? `재임 때 확인된 ${q.sus.join(', ')} 혐의` : '재임 중 비리 의혹';
    if (id === 'P' && !me) return;
    wire(`검찰, ${q.name} 전 대통령 ${what} 수사 착수`, 'pres');

    if (me) { // 정권이 바뀌면 임기 중 숨긴 일이 함께 드러날 수 있음
      if (q.changed) GameState.current.risks.filter(k => k.born >= q.since && random() < 0.35).forEach(k => court.exposeRisk(k));
      court.open({ t: `${q.name} 전 대통령 ${what}`, guilty: q.guilty, pen: { money: -3e8, trust: -12, person: me, tag: '전직 대통령 재임 중 비리(유죄)', note: '전직 대통령 유죄, 피선거권 상실' } });
      return;
    }

    party(id).rw -= 2; trustAll(id, -2);
    const verdict = st => later(randomBetween(60, 120), { ev: 'exPresEnd', name: q.name, party: id, guilty: q.guilty, st });

    showEvent({ title: '전직 대통령 수사', body: () => `검찰이 <b>${escapeHtml(q.name)} 전 대통령</b>(${escapeHtml(n)})의 ${escapeHtml(what)}로 수사에 착수했습니다.${q.fallen ? ' 파면된 뒤라 수사의 칼끝이 매섭습니다.' : ''} 판결까지 몇 달이 걸립니다. 어떤 입장을 낼까요?`,
      ch: [{ t: '엄정 수사를 촉구한다', s: `인지도↑ | ${n} 관계↓ | 유죄면 신뢰↑, 무죄면 역풍${presidency.ruling() ? ' | "정치 보복" 논란으로 국정 지지율↓' : ''}`, run: () => { relAdd(id, -8, '전직 대통령 수사 촉구'); PlayerStanding.fame += 1; if (presidency.ruling()) presidency.apprAdd(-1.5); verdict(1); return '성역 없는 수사를 촉구했습니다.'; } },
        { t: '사법부 판단을 지켜본다', s: '신뢰 조금↑', run: () => { PlayerStanding.trust += 0.5; verdict(0); return '수사와 재판 결과를 지켜보겠다고 밝혔습니다.'; } },
        ...(presidency.ruling() ? [] : [{ t: '"정치 보복"이라 비판한다', s: `${n} 관계↑ | 무죄면 신뢰↑, 유죄면 역풍`, run: () => { relAdd(id, 6, '전직 대통령 수사 비판'); verdict(-1); return '전임 정권을 겨냥한 표적 수사라고 비판했습니다.'; } }])] });
  },

  exPresEnd: q => {
    const bad = random() < (q.guilty ? 0.85 : 0.15), d = q.st * (bad ? 2 : -2);
    if (bad) { party(q.party).rw -= 3; trustAll(q.party, -3); } else party(q.party).rw += 1.5;
    PlayerStanding.trust += d;
    wire(`법원, ${q.name} 전 대통령 ${bad ? '유죄' : '무죄'}`, 'pres');
    info(`전직 대통령 ${bad ? '유죄' : '무죄'}`, `법원이 ${q.name} 전 대통령에게 ${bad ? '유죄' : '무죄'}를 선고했습니다. ${partyName(q.party)}${bad ? '에 큰 타격입니다' : '은 한숨 돌렸습니다'}.${q.st ? ` 우리 당 입장은 판결과 ${d > 0 ? '맞아떨어졌습니다' : '엇갈렸습니다'}.` : ''}`, d < 0);
  },

  cabBad: ({ k }) => {
    const c = CAB.find(x => x.k === k), p = presidency.member(k); if (!p) return;
    const what = pick(['부동산 투기 의혹', '자녀 특혜 의혹', '업무추진비 유용 의혹', '갑질 폭로', '이해충돌 의혹']);
    wire(`${p.name} ${c.n} ${what}`, 'pres');
    showEvent({ title: `${c.n} ${what}`, body: () => `<b>${escapeHtml(p.name)}</b> ${c.n}의 ${what} 보도가 나왔습니다. 야당이 경질을 요구합니다.`,
      ch: [{ t: '경질한다', s: '국정 지지율 조금↓ 신뢰↑ | 자리 공석', run: () => { delete presidency.cab[k]; presidency.apprAdd(-1); PlayerStanding.trust += 1; return `${p.name} ${c.n}을(를) 경질했습니다.`; } },
        { t: '해명을 믿고 유임한다', s: '국정 지지율↓ 신뢰↓', run: () => { presidency.apprAdd(-4); PlayerStanding.trust -= 2; return '유임을 결정했습니다. "제 식구 감싸기"라는 비판이 거셉니다.'; } }] });
  },

  veto: ({ id }) => {
    const i = presidency.vetoWait.findIndex(w => w.b.id === id); if (i < 0) return;
    const { b, y } = presidency.vetoWait.splice(i, 1)[0];
    const opp = (b.stance || 0) < 0, need = assembly.twoThirds();
    showEvent({ title: '법안 공포 또는 거부권', body: () => `${escapeHtml(partyName(b.by))}이 낸 <b>${escapeHtml(b.t)}</b>이 찬성 ${Math.round(y)}표로 국회를 넘어 정부로 왔습니다.${opp ? ' 우리 당은 반대 당론이었습니다.' : ''} 여론 찬성은 ${b.poll ?? Math.round(b.pop * 100)}%입니다.`,
      note: `거부권을 행사하면 국회가 재의결합니다. 찬성 ${need}표 이상이면 법률이 되고 정권이 큰 타격을 받습니다. 청와대 탭에서 거부권을 자동으로 처리하도록 바꿀 수 있습니다.`,
      ch: [{ t: '거부권을 행사한다', s: `${escapeHtml(partyName(b.by))} 관계↓ | 여론이 원하는 법안일수록 국정 지지율↓`, run: () => presidency.demandReview(b) },
        { t: '법률로 공포한다', s: `${escapeHtml(partyName(b.by))} 관계↑${opp ? ' | 지지층 실망' : ''}`, run: () => presidency.promulgate(b, y, opp) }] });
  },

  case: q => court.run(q.id),

  // 유죄 판결 뒤 상급심: 확정되면 피선거권을 잃어 의원직 상실(공직선거법 제19조·제192조 — 조문 원문은 확인하지 못함), 아니면 전과 표기만 지움
  caseFinal: q => {
    const f = figureById(q.person), p = alive(q.person) && q.person, x = f || p; if (!x) return; // 명부에서 빠진 낡은 참조는 fig()가 거른다
    const i = x.rec.indexOf(q.tag), mp = f ? (f.pos === 'd' || f.pos === 'pr') : isMP(p), own = !f;

    if (own ? dHit(0.8) : random() < 0.8) { // 우리 당 사람이면 난이도 악재 확률
      if (i >= 0) x.rec[i] = `${q.ch}(유죄 확정)`; x.ban = true;
      wire(`대법원, ${q.n} '${q.ch}' 유죄 확정${mp ? '… 의원직 상실' : ''}`);
      if (mp) { if (f) figOut(f, '유죄 확정'); else mpOut(p, '유죄 확정'); }
      if (own) PlayerStanding.trust -= 1;
      return info('유죄 확정', `대법원이 ${q.n}의 '${q.ch}' 혐의 유죄를 확정했습니다. 피선거권을 잃어${mp ? ' 의원직을 상실합니다.' : ' 다음 선거에 나올 수 없습니다.'}`, own);
    }

    if (i >= 0) x.rec.splice(i, 1);
    wire(`대법원, ${q.n} '${q.ch}' 항소심 무죄 취지 파기`);
    return info('상급심 무죄', `상급심이 ${q.n}의 '${q.ch}' 유죄 판단을 뒤집었습니다. 의원직은 유지됩니다.`, !own);
  },

  scandal: q => scandalEv(q.person),
  court: () => presidency.ruleImpeach(),

  audit: () => {
    if (!assembly.auditOpen()) return; // 대기열에 밀려 국감이 끝난 뒤면 알리지 않음
    GameState.current.risks.filter(() => random() < 0.1).forEach(k => court.exposeRisk(k)); // 상대 당도 우리 의혹을 판다
    const gov = opsKs();
    gov.forEach(k => opsAdd(k, randomBetween(-4, 2))); // 우리 시·도도 피감기관
    const n = assembly.auditTargets().length;
    info('국정감사 시작', `국회 국정감사가 시작됐습니다. 4주 동안 국회 탭 의회 활동에서 다른 당 단체장의 행정 실책을 추궁할 수 있습니다${n ? `(따질 거리 ${n}건)` : ''}. 다른 당도 우리 단체장의 행정 실책을 파고들 테니, 반박할지 사과할지 정해야 합니다.${gov.length ? ` 우리 당 단체장이 있는 ${gov.map(k => region(k).n).join('·')}도 피감기관이라 진땀을 뺐습니다.` : ''}`, false);
  },

  // 다른 당이 우리 단체장의 행정 실책을 추궁: 반박(역량·청렴 vs 상대 질의자 역량) 또는 사과
  auditHit: q => {
    const b = assembly.blun.find(x => x.id === q.bid);
    if (!b || b.used || region(b).govParty !== 'P' || !assembly.auditOpen()) return; // 국감이 끝난 뒤 늦게 꺼낸 추궁은 버림
    const atk = assembly.pickAuditor(q.id);
    if (!atk) return;
    const gp = region(b.k).chief ?? null, def = audDef(gp), odds = audOdds(atk.skill, def), who = [region(b).title, gp?.name].filter(Boolean).join(' '), by = `${partyName(q.id)} ${atk.name} 의원`;

    showEvent({ title: '국정감사: 행정 실책 추궁', body: () => `${escapeHtml(by)}(역량 ${atk.skill})이 국정감사에서 우리 당 ${escapeHtml(who)}의 행정 실책을 따졌습니다.<br><span class="small muted">"${escapeHtml(b.t)}" (${fdate(b.d)})</span><br>반박하면 ${escapeHtml(gp?.name || '단체장')}의 역량·청렴(방어력 ${Math.round(def)})으로 맞섭니다.`,
      ch: [{ t: '반박한다', s: `성공 ${Math.round(odds * 100)}% | 실패하면 신뢰도 크게↓`, run: () => {
        const r = assembly.resolveAudit(b, q.id, atk.skill, def, true);
        if (r === 'fail') { PlayerStanding.fame += 0.5; return `반박이 오히려 역풍을 불렀습니다. "${b.t.slice(0, 20)}…" 책임론이 커지며 신뢰도가 크게 떨어졌습니다.`; }
        if (r === 'back') { if (gp?.fame != null) pFame(gp, 2); PlayerStanding.fame += 1.5; wire(`[국정감사] ${who}, ${by} 질의에 역공… "준비 안 된 국감"`, 'hall'); return `${who}의 조목조목 반박에 ${by}이(가) 역공을 당했습니다. ${partyName(q.id)} 신뢰도가 떨어졌습니다.`; }
        return `${who}이(가) 차분히 해명해 공세를 막아냈습니다.`; } },
        { t: '사과한다', s: '신뢰도 소폭↓', run: () => { assembly.resolveAudit(b, q.id, atk.skill, def, false); return `${who}이(가) 행정 실책을 인정하고 사과했습니다. 신뢰도가 조금 떨어졌습니다.`; } }] });
  },

  conv: () => {
    if (!unityOn()) return;
    const L_ = leader(), h = facHead(2) || facHead(1);
    if (!h) { clearPosts('P'); PlayerStanding.fame += 1; return info('전당대회', `${L_.name} 대표가 단독 출마해 재신임됐습니다. 당직을 새로 정하세요(본부 탭).`); }

    const run = memW => {
      const share = clamp(Logic.convVote({ memW, unity: party('P').unity, loyH: avgLoy(poolList().filter(p => p.fac === h.fac && isMP(p)), h), fameL: L_.fame, fameH: h.fame }) + gauss() * 0.04, 0.05, 0.95), mud = party('P').unity < 40, close = Math.abs(share - 0.5) < 0.12 && party('P').unity >= 50;
      if (memW > 0.5) uniAdd(-5); // 주류에 유리한 규칙 강행
      if (close) PlayerStanding.fame += 3; if (mud) PlayerStanding.trust -= 3;
      const tone = mud ? '서로 헐뜯는 진흙탕 경선이 이어져 신뢰가 떨어졌습니다.' : close ? '팽팽한 경선이 흥행해 당 인지도가 올랐습니다.' : '';
      if (share >= 0.5) { clearPosts('P'); uniAdd(close ? 3 : 0); return `${L_.name} 대표가 ${formatPercent(share)}로 ${h.name} 의원을 꺾고 연임했습니다. ${tone} 당직을 새로 정하세요(본부 탭).`; }
      leaderSwap(h);
      return `${h.name} 의원이 ${formatPercent(1 - share)}로 이겨 새 대표가 됐습니다. ${L_.name} 전 대표는 상임고문으로 물러납니다. 계파 구도가 뒤바뀌어 옛 주류가 비주류가 됐습니다. ${tone} 새 대표의 역량이 교섭·인터뷰 성공률에 그대로 들어갑니다.`;
    };

    showEvent({ title: '전당대회', body: () => `총선이 끝나고 당 대표를 다시 뽑습니다. ${escapeHtml(L_.name)} 대표(인지도 ${Math.round(L_.fame)})에 맞서 ${FACS[h.fac]} 수장 ${escapeHtml(h.name)} 의원(인지도 ${Math.round(h.fame)}, ${loyAvgOf(h) ? '계파 충성' : '충성'} ${loyShow(h)})이 도전합니다. 당내 결속은 ${Math.round(party('P').unity)}입니다. 경선 규칙을 정하세요.`,
      ch: [{ t: '당원 투표 비중을 높인다', s: '당원 70% | 주류에 유리하지만 결속↓', run: () => run(0.7) },
        { t: '여론조사 비중을 높인다', s: '여론 70% | 인지도 대결', run: () => run(0.3) }] });
  },

  rivSplit: q => {
    const id = q.id, ld = rxOf(id).lead, fs = shuffle(figList().filter(f => f.party === id && f.pos === 'd' && f !== ld)).sort((a, b) => (ffac(b).fac === 2) - (ffac(a).fac === 2)).slice(0, clamp(Math.round(seatTotal(id) * 0.12), 2, 8));
    if (!fs.length) return;

    // 탈당파가 새 당을 만듦(지지층을 탈당 비율의 1.5배쯤 떼어 감). 더 만들 수 없으면 무소속
    const nm = party(id).name, to = newParty(id, sum(fs.map(f => f.fame || 30)) / fs.length, clamp(fs.length / seatTotal(id) * 1.5, 0.1, 0.35)) || 'O', tn = to === 'O' ? '무소속' : party(to).name;
    for (const f of fs) { party(id).seatRec.d[f.k]--; party(to).seatRec.d[f.k] = (party(to).seatRec.d[f.k] || 0) + 1; f.party = to; }
    wire(`${nm} 비주류 의원 ${fs.length}명 집단 탈당… ${to === 'O' ? '내분 끝에 분당 수순' : `신당 ${tn} 창당`}`);

    showEvent({ title: `${nm} 분당`, body: () => `${escapeHtml(nm)}이 계파 갈등 끝에 쪼개졌습니다. 비주류 의원 ${fs.length}명(${fs.map(f => escapeHtml(f.name)).join(', ')})이 ${to === 'O' ? '무소속이' : `새 당 ${escapeHtml(tn)}을(를) 만들었습니다. 아직 자리를 못 잡은 지금이`} 됐습니다. 우리 당으로 데려올까요?`,
      ch: [{ t: '흡수한다', s: `비용 ${fs.length}억 | 절반쯤 입당 | ${nm}와 관계 악화`, run: () => {
        spend(fs.length * 1e8, '교섭'); relAdd(id, -20, `${nm} 탈당파 흡수`);
        const got = fs.filter(() => random() < 0.5);
        for (const f of got) {
          party(to).seatRec.d[f.k]--; party('P').seatRec.d[f.k] = (party('P').seatRec.d[f.k] || 0) + 1; if (f.neg) dropTalk(f); // 교섭 명단 의원은 새 인재로 들어옴(명단에서 뺀 보관분만 있으면 원외 기록이 남음: 예전과 같음)
          joinPool(f, { job: `전 ${nm} 의원`, mov: 1, pos: 'd', k: f.k, home: f.k, ...talkKeep(f), ...aptKeep(f) }); // 교섭 명단 밖이어도 대화 내역이 있으면 같은 인스턴스가 이어 감(원외 사본 없음)
        }
        ScreenRequests.checkAch(); return got.length ? `${got.map(f => f.name).join(', ')} 의원이 우리 당에 들어왔습니다. 의석이 ${got.length}석 늘었습니다(비주류로 시작).` : '아무도 오지 않았습니다. 돈만 썼습니다.'; } },
        { t: '지켜본다', run: () => `${nm}의 내분을 지켜보기로 했습니다.` }] });
  },

  splitThreat: () => {
    const h = facHead(2); if (!h || !unityOn()) return;
    const n = poolList().filter(p => p.fac === 2 && isMP(p) && p.loy < 60).length;
    showEvent({ title: '집단 탈당 위협', body: () => `비주류 수장 ${escapeHtml(h.name)} 의원이 의원 ${n}명과 함께 집단 탈당을 예고했습니다. 붙잡지 못하면 당이 쪼개집니다.`,
      ch: [{ t: '자금으로 붙잡는다', s: '비용 3억 | 결속↑', run: () => { spend(3e8, '활동'); uniAdd(12); return '지역 사업비와 활동비를 약속해 탈당을 막았습니다.'; } },
        { t: '최고위원 자리를 내준다', s: '수장이 최고위원 | 결속↑', run: () => { const cur = postOf('sup'); if (cur) cur.loy = clamp(cur.loy - 10, 0, 100); unseat(postOf('sup')); seat(h, 'P', 'sup'); h.loy = clamp(h.loy + 15, 0, 100); uniAdd(10); return `${h.name} 의원을 최고위원에 앉혀 탈당을 막았습니다.`; } },
        { t: '총선 공천을 약속한다', s: '결속↑ | 다음 총선에서 공천해야 함', run: () => { pledge(h); h.loy = clamp(h.loy + 10, 0, 100); uniAdd(8); return `${h.name} 의원에게 다음 총선 공천을 약속해 탈당을 막았습니다. 어기면 결속이 다시 떨어집니다.`; } },
        { t: '놓아준다', s: '분당', run: () => { splitParty(); return '비주류가 당을 떠났습니다. 남은 의원들은 다시 뭉쳤습니다.'; } }] });
  },

  budget: () => showEvent({ title: '새해 예산안 심사', body: () => `법정 처리시한을 앞두고 예산 협상이 한창입니다. 우리 당 의석은 ${seatTotal('P')}석입니다.`,
    ch: [{ t: '지역 예산을 챙긴다', s: '지역 당원↑', run: () => { const ks = Object.keys(party('P').seatRec.d).filter(k => party('P').seatRec.d[k] > 0), k = ks.length ? pick(ks) : party('P').home; region(k).addMembers(randomBetween(500, 1500)); PlayerStanding.trust += 0.5; return `${region(k).n} 숙원사업 예산을 따냈습니다.`; } },
      { t: '복지 예산 증액 요구', s: '성공하면 신뢰↑', run: () => { if (luck(0.6)) { PlayerStanding.trust += 2; return '돌봄 예산 증액을 따냈습니다.'; } PlayerStanding.trust -= 0.5; return '증액 요구가 막판 협상에서 무산됐습니다.'; } },
      { t: '예산안 처리를 거부한다', s: '선명성↑ 신뢰↓', run: () => { PlayerStanding.fame += 2; PlayerStanding.trust -= 2; [...TR_IDS].forEach(id => relAdd(id, -3, '예산안 처리 거부')); return '"준예산 사태" 우려 속에 결국 예산안은 처리됐습니다.'; } }] }),

  // 대통령 정책 발표 → 우리 입장 선택 → 몇 주 뒤 여론조사로 판정
  policy: () => {
    if (presidency.ruling()) return;
    const pool = GOV_POL.filter(p => !GameState.current.polUsed.includes(p.t)), p = pick(pool.length ? pool : GOV_POL), pr = presidency.party;
    pushCap(GameState.current.polUsed, p.t, 8);
    GameState.current.issue = p.issue; // 이후 뉴스가 이 쟁점으로 쏠림
    const pop = clamp(p.pop + gauss() * 0.1, 0.1, 0.9), fx = p.fx ? p.fx.n : p.hit;
    if (p.on) p.on();
    if (p.fx) GameState.current.fx.push({ ...p.fx, t: p.t, until: Clock.day + p.fx.days });
    wire(`${presidency.title()}, '${p.t}' 발표${fx ? ` (${fx})` : ''}`, 'pres');
    standAdd({ kind: 'pol', t: p.t, pop, pr, fx, nm: presidency.name, act: presidency.acting, ap: presidency.appr, job: presidency.job, pst: { gender: presidency.gender, fame: presidency.fame, skill: presidency.skill, integ: presidency.integ }, ab: presAb(), at: Clock.day + randomBetween(21, 35) });
  },

  polRes: q => {
    const v = Math.round(q.pop * 100), d = q.s * (q.pop - 0.5) * 8;
    if (presidency.party === q.pr) { presidency.apprAdd((q.pop - 0.5) * 15); if (q.pr !== 'P') party(q.pr).rw += (q.pop - 0.5) * 8; }
    wire(`여론조사: '${q.t}' 찬성 ${v}%, 반대 ${100 - v}%`, 'pres');
    PlayerStanding.trust += d;
    info(`여론조사: ${q.t}`, `'${q.t}'에 찬성 ${v}%, 반대 ${100 - v}%. ${q.pop >= 0.5 ? '정부가 점수를 땄습니다.' : '정부가 역풍을 맞았습니다.'}${q.s ? ` 우리 당 입장은 ${d >= 0 ? '여론과 맞아떨어졌습니다' : '여론과 엇갈렸습니다'} (신뢰 ${d >= 0 ? '+' : ''}${d.toFixed(1)}).` : ''}`, d < 0);
  },

  // 다른 당 지사의 행정: 역점사업(우리 입장 → 몇 주 뒤 성패) | 협치 제안 | 측근 비리
  rgov: () => {
    rgovSync(GameState.current);
    const ks = rgovKs(); if (!ks.length) return;
    const k = pick(ks), g = region(k), id = g.govParty, gn = govName(k), n = g.n, who = `${region(k).title} ${escapeHtml(gn)}(${escapeHtml(partyName(id))})`, mine = opsKs(), roll = random();
    const w = govWho(k), wr = t => wire(t, 'gov');

    if (mine.length && roll < 0.2) {
      const m = pick(mine);
      wr(`${w}, 우리 당 ${region(m).n} 행정에 공동사업 제안`);
      return showEvent({ title: `${n} 지사의 협치 제안`, side: () => govSide(k, id, gn, g.chief, g.ops, '제안자'), body: () => `${who}가 우리 당 ${region(m).n} 행정에 <b>광역 교통망·관광 벨트 공동 추진</b>을 제안했습니다.`,
        ch: [{ t: '손잡는다', s: `두 지역 행정 지지도↑ | ${partyName(id)} 관계↑`, run: () => { opsAdd(m, 3); rgovAdd(k, 3); relAdd(id, 6, `${n}·${region(m).n} 공동사업`); return '두 시·도가 업무협약을 맺었습니다. "당을 넘은 협치"라는 평입니다.'; } },
          { t: '거절한다', s: '독자 노선', run: () => { relAdd(id, -3, `${n} 협치 제안 거절`); return '독자적으로 추진하겠다며 제안을 거절했습니다.'; } }] });
    }

    if (roll < 0.4) {
      rgovAdd(k, -4); wr(`${w} 측근 인허가 개입 의혹 보도`);
      return showEvent({ title: `${n} 지사 측근 비리 의혹`, body: () => `${who}의 측근이 산하기관 인사와 인허가에 개입했다는 의혹이 보도됐습니다.`,
        ch: [{ t: '검찰에 고발한다', s: `${partyName(id)} 관계 크게↓`, run: () => { court.open({ t: `${region(k).title} 측근 인허가 개입`, guilty: random() < 0.5, mine: true, target: id }); relAdd(id, -12, `${region(k).title} 측근 고발`); PlayerStanding.fame += 1; return '시·도당 명의로 고발장을 냈습니다. 수사 결과는 몇 주 뒤 나옵니다.'; } },
          { t: '진상 규명을 촉구한다', s: '행정 지지도↓', run: () => { rgovAdd(k, -3); relAdd(id, -4, `${region(k).title} 의혹 공세`); PlayerStanding.fame += 0.5; return '도의회 행정사무조사를 요구했습니다.'; } },
          { t: '정치 공세는 자제한다', run: () => { PlayerStanding.trust += 0.5; return '수사를 지켜보겠다는 입장만 냈습니다.'; } }] });
    }

    const rg = region(k).local, tc = rg.pick([...new Set(RGOV_PROJ.map(x => x[1]))]), [t] = pick(RGOV_PROJ.filter(x => x[1] === tc)), ok = random() < 0.55 + (rg.area(tc) - 50) / 250;
    wr(`${w}, '${t}' 역점사업 발표`);
    if (!region(k).chapter) return; // 입장을 낼 우리 시·도당이 없으면 소식만
    standAdd({ kind: 'rgov', k, id, t, ok, gn, person: g.chief, o: g.ops, at: Clock.day + randomBetween(28, 56) });
  },

  rgovRes: q => {
    const n = region(q).n, d = q.s * (q.ok ? 1 : -1);
    if (region(q).govParty === q.id) rgovAdd(q.k, q.ok ? 7 : -5);
    wire(`${n} '${q.t}' ${q.ok ? '첫 성과' : '좌초 위기'}`, 'gov');
    PlayerStanding.trust += d * 1.5;
    if (d > 0 && region(q).members) region(q).addMembers(randomBetween(100, 400));
    info(`${n} '${q.t}' ${q.ok ? '성과' : '좌초'}`, `${n} '${q.t}' 사업이 ${q.ok ? '첫 성과를 내며 지사 평가가 올랐습니다' : '지연·예산 초과로 좌초 위기입니다. 지사 책임론이 나옵니다'}.${q.s ? ` 우리 당 입장은 ${d > 0 ? '옳았다는 평을 받았습니다' : '빗나갔다는 비판을 받았습니다'} (신뢰 ${d > 0 ? '+' : ''}${(d * 1.5).toFixed(1)}).` : ''}`, d < 0);
  },

  // 교섭 자리에서 들은 얘기가 현실로: 다른 당 스캔들(지지 −1.5) | 그 당 법안 표 단속(찬성↑) | 선거 지역 집중 공략(그 당 지지 +0.5)
  talkReal: q => {
    let t;
    if (q.kind === 'scandal') { party(q.id).rw -= 1.5; trustAll(q.id, -2); t = `[단독] ${partyName(q.id)}, ${q.r}는 의혹 보도… 당은 "사실무근"`; }
    else if (q.kind === 'whip') { const b = assembly.bills.find(x => x.id === q.bid); if (!b) return; assembly.whip(b, q.id); t = `${partyName(q.id)}, '${b.t}' 통과 위해 표 단속 돌입`; }
    else { if (GameState.current.done[q.ek]) return; // 그 선거가 이미 끝났으면 없던 일로
      party(q.id).rw += 0.5; t = `${partyName(q.id)} 지도부 ${region(q).n} 총출동… 집중 공략 나서`; }
    press.report(q.kind === 'scandal' ? 'scandal' : 'hall', t);
    const x = talkers().flatMap(p => p.talk || []).find(x => x.id === q.tid); if (x) x.hit = 1;
    const msg = `${q.who}에게 들었던 얘기가 현실이 됐습니다. ${t}`; addLog(msg); ScreenRequests.toast(msg);
  },

  // 역점사업 후속 보도: 지지도·당원이 조금 움직이고, 새 현안·악재가 생기기도 함
  admFollow: q => {
    const f = pick(ADM_FOLLOW[q.pj][q.ok ? 'ok' : 'no']), t = fillR(f.t, q.k);
    if (f.need || f.bad) addIssue(q.k, { pj: f.need, bad: f.bad }, t); else { wire(t, 'gov'); if (!q.ai) viral(q.k, t, (f.ops || 0) < 0 ? -1 : 1); } // 새 현안이 되는 보도만 지역 소식. 지사 AI 사업의 후속은 화제·지지도 효과 없음
    const gov = region(q).local;
    if (q.ai) return;
    if (f.ops && gov.person) gov.addOps(f.ops);
    if (f.mem && region(q).govParty === 'P') { if (f.mem > 0) region(q).addMembers(f.mem); else region(q).members += f.mem; }
  },

  selfAct: () => selfAct(),

  // 우리가 근거 없이 고발했던 상대의 맞고소: 일부러 허위 고발했는지가 쟁점이라 유죄는 드묾
  mugo: q => { press.report('scandal', `${q.name} 측, ${party('P').name} 지도부 무고 혐의로 맞고소`, { fx: () => { if (party(q.party)?.rel !== undefined) relAdd(q.party, -5, '무고 맞고소'); } }); court.open({ t: `${q.name} 측 무고 맞고소(형법 제156조)`, guilty: random() < 0.3, pen: { money: -2e7, trust: -4, note: '무고죄 벌금형' } }); },

  smearCourt: q => { if (luck(0.6)) { GameState.current.buzz += q.hit * 0.7; PlayerStanding.trust += 1; info('법원 판단', `'${q.t}' 유포자에게 허위사실 명예훼손 유죄가 나왔습니다. 정정 보도가 이어지며 지지율이 회복됐습니다.`, false); }
    else info('법원 판단', `'${q.t}' 고소가 무혐의로 끝났습니다. "괜히 키웠다"는 말이 나옵니다.`, true); },

  inst: () => ScreenRequests.openModal({ title: '정책연구소 설치 안내', html: `<p>국고보조금 배분 대상 정당이 되었습니다. 보조금을 받는 정당은 정책연구소를 두어야 하고, 경상보조금의 30% 이상을 정책연구소에 배분해야 합니다. 활동 탭에서 정책연구소를 설립하세요.</p>`, buttons: [{ t: '확인', pri: true }] }),
  grace: () => { ScreenRequests.sfx('bad'); ScreenRequests.openModal({ title: '정당 등록요건 미달', html: `<p>법정 요건(시·도당 5개, 각 당원 1,000명 이상)을 충족하지 못하고 있습니다. <b>${fdate(GameState.current.grace)}</b>까지 회복하지 못하면 등록이 취소됩니다.</p>`, buttons: [{ t: '확인', pri: true }] }); },

  unify: q => {
    const c = Calendar.camp(q.key), id = q.id || 'C'; if (!c || !Election.filing(c) || uniId(c) || !Election.rivals(c)[id]) return; // 그 사이 다른 당과 단일화했으면 없던 일로
    showEvent({ title: '후보 단일화 제안', body: () => `${party(id).name} ${escapeHtml(Election.rivals(c)[id].name)} 후보 측이 여론조사 방식의 후보 단일화를 제안했습니다. 현재 우리 후보가 앞서 있습니다.`,
      ch: [{ t: '단일화한다', s: '상대 지지층 상당수 흡수', run: () => { c.unified = id; PlayerStanding.trust -= 1; relAdd(id, 15, '대선 후보 단일화'); return '단일화 합의! 상대 후보가 사퇴했습니다.'; } },
        { t: '완주한다', run: () => { relAdd(id, -5, '단일화 제안 거절'); return '독자 완주를 선언했습니다.'; } }] });
  },
};

// 지역 소식(지방 정부 탭)
// c: 현안 소식이면 1
// 지역 소식 객체(region(k).news 배열 안에만 있음): { id, d, k, t, n?, r?, v?, des?, done?, aj?, pj|bad?, until? }
// n: 새 소식(지역을 열기 전까지 NEW) | r: 실제 문제에서 나온 소식 | v: 화제 | des: 플레이어가 '현안'으로 지정 | done: 행정 사업으로 해결 | aj: 자동 판단 끝
// pj·bad·until: 지금 진행 중인 실제 문제(until이 있을 때만 진행 중, 만료 시점은 소식 날짜 + 35일)
const REGION_NEWS_MAX = 50; // 지역별 소식 상한(옛 전체 800건을 지역 16곳에 나눈 몫)
const isIssue = x => x.until !== undefined; // 지금 진행 중인 실제 문제(숨김)
const endIssue = x => { delete x.pj; delete x.bad; delete x.until; }; // 실제 문제 종료(지정 표시는 건드리지 않음)

// 상한을 넘으면 가장 오래된 평범한 소식부터 뺌. 지정했거나 진행 중인 실제 문제는 남김
function pushRegionNews(k, x) { const arr = region(k).news; arr.push(x); while (arr.length > REGION_NEWS_MAX) { const i = arr.findIndex(y => !y.des && !isIssue(y)); if (i < 0) break; arr.splice(i, 1); } }

// iss: 실제 문제 { pj | bad, until }. 있으면 소식이 실제 문제에서 나온 것(r)이고 진행 중인 문제를 함께 가짐
const rnews = (k, t, iss, v) => press.report('local', t, { k, iss, v });

// 안 읽은 지역 소식: 최근 2턴 안에 나왔고, 그 지역 소식을 마지막으로 연 뒤에 나온 것
// 새 소식 알림(지역 버튼 점·탭 배지): 직접 켜고 끈 값(region.alert, 1/0)이 없으면 우리 당 단체장이 있는 지역만 켬
const rAlert = k => !!(region(k).alert ?? region(k).govParty === 'P');
const rUnread = k => rAlert(k) && region(k).local.news.some(x => x.d > Clock.day - 2 * TURN && x.d > (region(k).seen ?? -1));

// NEW 표시: 마지막으로 끝난 턴(턴 진행 중이면 그 직전 턴)에 나왔고 아직 안 읽은 것. 지금 연 지역은 열기 전 읽음 시점 기준
let rOpen = null;
const rNew = x => !!x.n && x.d > (turnStart ? turnStart.day : Clock.day) - TURN; // 소식 객체의 n 칸 + 옛 시간 창(직전 한 턴). 다른 지역으로 옮기면 앞 지역의 n을 끔

// 지방 정부 탭 지역 순서: 특별시 → 광역시 → 특별자치시 → 도(행정구역 표준 순서)
const R_ADM = ['seoul', 'busan', 'daegu', 'incheon', 'daejeon', 'ulsan', 'sejong', 'gyeonggi', 'gangwon', 'chungbuk', 'chungnam', 'jeonbuk', 'jeonnam', 'gyeongbuk', 'gyeongnam', 'jeju'].map(region);

// 인재의 직책 표시: 내부 값 'OO 시·도지사'는 실제 직명으로
const govName = k => region(k).chief?.name || ''; // 단체장 이름(공석이면 빈 글자)

// 소식용 단체장 표기: "서울특별시장 홍길동(○○당)"
const govWho = k => region(k).local.who;
