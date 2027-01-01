'use strict';

// ---------- 대통령 국정 지지율 ----------
// 내각(우리 당 집권 때). 총리는 국회 임명동의(헌법 제86조), 장관은 인사청문회. is: 담당 분야(핵심 쟁점이면 담당자 역량이 매달 지지율에 반영)
// 청와대: 대통령 직(S.presidency)이 상태를 직접 듦 — 대통령(party·name·appr·person …), 내각(cab·rcab·xpm), 거부권 대기(vetoWait)·자동 처리(vetoAuto), 탄핵 심판(trial). 화면·창은 pPres·cabCard·cabPick·talkModal 등
// 전역 presidency는 지금 게임(S.presidency)을 가리킴. 대통령이 바뀌어도(renew) 같은 인스턴스를 유지(사건의 고발 대상 acc.pres 등이 가리킴)
// 저장 모양(record): person은 uid, cab·rcab·xpm은 인물 uid, vetoWait[].b는 법안 기록, trial {yes, day}. 값이 없는 칸은 빠짐
class Presidency {
  vetoWait = []; // 정부로 이송돼 공포·거부권을 정할 법안 [{ b: Bill, y: 찬성표 }] — S.queue의 { ev: 'veto', id }가 순서를 알림

  // 대통령이 바뀌어도 이어지는 칸: 거부권 자동 처리 설정·대기 법안·진행 중인 탄핵 심판
  static KEEP = ['vetoAuto', 'vetoWait', 'trial'];
  static from(rec) { return Object.assign(new Presidency(), rec); }
  renew(rec) { for (const k of Object.keys(this)) if (!Presidency.KEEP.includes(k)) delete this[k]; return Object.assign(this, rec); }

  record(o) { // 저장 기록(o: 인물 저장소를 가진 저장 대상). 낡은 참조는 칸째 뺌
    const ok = (p, box) => p instanceof Person && refLive(o, p, box), r = {};
    for (const [k, v] of Object.entries(this)) {
      if (v === undefined) continue;
      if (k === 'person') { if (ok(v)) r.person = v.id; } else if (k === 'xpm') { if (ok(v, FIGS)) r.xpm = v.id; }
      else if (k === 'cab' || k === 'rcab') r[k] = Object.fromEntries(Object.entries(v || {}).flatMap(([s, p]) => ok(p, k === 'cab' ? /^pool$/ : FIGS) ? [[s, p.id]] : []));
      else if (k === 'vetoWait') r[k] = v.map(w => ({ b: w.b, y: w.y }));
      else r[k] = v;
    }
    return r;
  }

  ruling() { return presidency.party === 'P'; }
  title() { return `${presidency.name} 대통령${presidency.acting ? ' 권한대행' : ''}`; }
  titleHtml() { return escapeHtml(this.title()); }
  hit(n) { this.apprAdd(-n * 1.5); if (!this.ruling()) party(presidency.party).rw -= n; }

  // 목표치 = 기준(여당 지지율 + 같은 성향(보수·중도·진보) 다른 정당 지지율의 80%) ± 레임덕·신뢰·대통령·내각 역량. 취임 때 대선 득표율(a0)에서 출발해 목표치로 수렴
  // 사건은 presidency.apprAdd로 움직임. 여당 지지는 기준에서 벗어난 만큼 따라 움직이고, 영수회담·총리 인준·개각 요구·퇴임 후 수사는 a0에서 얼마나 떨어졌는지, 촛불(15% 미만)·탄핵소추(10% 미만)는 절대값으로 따짐
  apprBase(id) { const q = poll(), s = Math.sign(ideoOf(id)); return q[id] + 0.8 * sum(PIDS.filter(x => x !== id && party(x).isParty && Math.sign(ideoOf(x)) === s).map(x => q[x])); }
  apprStart(id) { return clamp(this.apprBase(id), 5, 90); }

  apprTarget() {
    const P = presidency, me = alive(P.person) && P.person;
    return this.apprBase(P.party) - 5 * Math.min(1, (Clock.day - P.since) / (Logic.CYCLE * 5 / 3)) + (trAvg(P.party) - 50) * 0.1 + (me ? (me.skill - 60) * 0.1 + (me.integ - 60) * 0.05 : 0)
      + (sum(CAB.map(c => this.skillOf(c.k))) / CAB.length - 60) * 0.15; // 내각 평균 역량
  }

  apprAdd(n) { presidency.appr = clamp(presidency.appr + n, 5, 90); }

  // 하루: 국정 지지율이 목표치로 조금씩 수렴
  drift() { const P = presidency; P.appr = clamp(P.appr + (this.apprTarget() - P.appr) * 0.01 + gauss() * 0.12, 5, 90); }

  // 한 달: 내각 | 여론조사 | 다른 당 대통령의 정책 발표
  monthly() {
    if (this.ruling() && !presidency.acting) this.cabMonth();
    else if (!presidency.acting) { const hot = CAB.find(c => c.is.includes(GameState.current.issue)); if (hot) this.apprAdd((this.skillOf(hot.k) - 60) * 0.04); } // 다른 당 집권: 핵심 쟁점 담당 장관 성적도 같은 식
    if (!presidency.acting) { presidency.last = presidency.appr; if (!pollBanned()) wire(`여론조사: ${this.title()} 국정 지지율 ${Math.round(presidency.appr)}%`, 'pres'); }
    // 대통령도 정책을 낸다(우리가 집권하면 우리 몫)
    if (!this.ruling() && random() < 0.4) GameState.current.queue.push({ ev: 'policy' });
  }

  // --- 내각 ---
  member(k) { const p = presidency.cab?.[k]; return alive(p) ? p : undefined; } // 내각 칸은 Person 참조(저장 uid). 떠난 사람은 빈 자리

  // 지금 그 자리 국무위원: 우리 당 집권이면 내각 인재(총리는 다른 당 출신 협치 총리 xpm일 수 있음), 다른 당 집권이면 그 당 인재풀에서 뽑은 장관
  minister(k) { return presidency.party === 'P' ? this.member(k) || (k === 'pm' ? figureById(presidency.xpm) : undefined) : figureById(presidency.rcab?.[k]); }
  skillOf(k) { return this.minister(k)?.skill ?? 45; } // 공석은 45로 침
  postOf(p) { return this.ruling() && CAB.find(c => presidency.cab?.[c.k] === p); }
  canJoin(p) { return !p.leader && !p.ban && !isGovP(p) && !presLike(p) && !this.postOf(p) && !candIds().has(p.id); }

  // 매달: 물러날 사람 정리(지사가 됨·피선거권 상실·선거 출마) | 핵심 쟁점 담당 장관 성적 | 경력 | 비위
  cabMonth() {
    const cab = presidency.cab ??= {}, cs = candIds();
    for (const c of CAB) { const p = cab[c.k]; if (p == null) continue; const on = alive(p);
      if (!on || p.ban || isGovP(p) || cs.has(p.id)) { delete cab[c.k]; if (on) addLog(`${p.name} ${c.n} 사퇴`); } }
    const hot = CAB.find(c => c.is.includes(GameState.current.issue)), m = hot && this.member(hot.k);
    if (hot) this.apprAdd(m ? (m.skill - 60) * 0.04 : -0.5);
    for (const c of CAB) { const p = this.member(c.k); if (!p) continue;
      if (p.skill < 95 && random() < 0.05) p.skill++;
      if (random() < 0.01 + Math.max(0, 60 - p.integ) / 1500 + p.rec.length * 0.005) { GameState.current.queue.push({ ev: 'cabBad', k: c.k }); break; } }
  }

  appoint(k, p) {
    const c = CAB.find(x => x.k === k);
    if (k === 'pm') this.dropCoalition();
    (presidency.cab ??= {})[k] = p; pFame(p, 3); this.apprAdd(0.5);
    wire(`${this.title()}, ${p.name} ${c.n} 임명`, 'pres'); addLog(`${p.name} ${c.n} 임명`, 'ok');
  }

  // 협치 총리 후보: 의석 있는 다른 당마다 그 당 인재풀의 1순위
  coalitionPicks() { return [...TR_IDS].filter(id => seatTotal(id)).map(id => ({ id, p: poolBest(id, 'nat', null) })).filter(x => x.p); }
  dropCoalition() { const f = figureById(presidency.xpm); if (f) figDrop(GameState.current, f); delete presidency.xpm; }

  // 총리 임명동의: 우리 당·후보 소속 당은 찬성, 다른 당은 (후보 소속 당과의) 노선·관계·후보 역량·국정 지지율로 판단. 다른 당 인사를 총리로 세우면(협치 총리) 명분이 붙음
  cabYes(id, p, flaw, cp = 'P') { return id === 'P' || id === cp ? 0.98 : clamp(0.3 + (cp !== 'P' ? 0.15 : 0) - 0.2 * Math.abs(ideoOf(id) - ideoOf(cp)) + (party(id).rel || 0) / 200 + (p.skill - 60) / 150 + (this.appr - this.a0) / 150 - (flaw ? 0.2 : 0), 0.02, 0.95); }
  pmExp(p, cp = 'P') { return Math.round(sum(PIDS.map(id => seatTotal(id) * this.cabYes(id, p, false, cp)))); }

  // 총리 가결 확률: 의원별 찬성(ayes)을 그대로 합성곱해 정확히 계산, 도덕성 공방(flaw) 유무를 가중 평균
  pmPass(p, cp = 'P') { const f = cabFlawP(p), need = assembly.passNeed(), q = flaw => { let d = [1];
    for (const id of PIDS) { const pr = this.cabYes(id, p, flaw, cp); for (let i = seatTotal(id); i--;) { const e = new Array(d.length + 1).fill(0); d.forEach((v, k) => { e[k] += v * (1 - pr); e[k + 1] += v * pr; }); d = e; } }
    return sum(d.slice(need)); }; return (1 - f) * q(false) + f * q(true); }

  // 총리 표결. 부결이면 정권 타격. { ok: 가결 여부, t: 결과 문구 }
  pmVote(p, cp = 'P') {
    const flaw = random() < cabFlawP(p), yes = sum(PIDS.map(id => ayes(seatTotal(id), this.cabYes(id, p, flaw, cp))));
    if (yes < assembly.passNeed()) { this.apprAdd(-3); PlayerStanding.trust -= 1; wire(`${p.name} 국무총리 임명동의안 부결`, 'pres'); return { ok: false, t: `${p.name} 총리 후보자 임명동의안이 찬성 ${yes}표로 부결됐습니다(필요 ${assembly.passNeed()}표). 정권에 타격입니다.` }; }
    if (cp === 'P') this.appoint('pm', p);
    else {
      delete presidency.cab?.pm; this.dropCoalition(); poolTake(cp, p);
      const f = genFig(GameState.current, cp, p.home || figHome(cp), 'min', p); f.cab = 'pm'; presidency.xpm = f; this.apprAdd(0.5); relAdd(cp, 8, '협치 총리 입각');
      wire(`${this.title()}, ${partyName(cp)} ${p.name} 협치 총리 임명`, 'pres'); addLog(`${partyName(cp)} ${p.name} 국무총리 임명(협치)`, 'ok');
    }
    return { ok: true, t: `${p.name} 국무총리 임명동의안이 찬성 ${yes}표로 가결됐습니다(필요 ${assembly.passNeed()}표).${flaw ? ' 도덕성 공방이 있었지만 넘어섰습니다.' : ''}` };
  }

  nominate(k, pid, cp = 'P') {
    const c = CAB.find(x => x.k === k), p = cp === 'P' ? person(pid) : this.coalitionPicks().find(x => x.id === cp)?.p; if (!p) return;
    ScreenRequests.closeModal(); ScreenRequests.sfx('click');
    if (k === 'pm') { const r = this.pmVote(p, cp); info(r.ok ? '임명동의안 가결' : '임명동의안 부결', r.t, !r.ok); return ScreenRequests.renderAll(); }
    if (random() >= cabFlawP(p)) { this.appoint(k, p); info('인사청문회 통과', `${p.name} ${c.n} 후보자가 큰 흠 없이 청문회를 넘었습니다. 임명장을 줬습니다.`, false); return ScreenRequests.renderAll(); }
    showEvent({ title: '인사청문회 난항', body: () => `<b>${escapeHtml(p.name)}</b> ${c.n} 후보자의 ${p.rec.length ? `전과(${escapeHtml(p.rec.join(', '))})` : '도덕성 의혹'}이 도마에 올라 청문보고서 채택이 불발됐습니다. 대통령은 그래도 임명할 수 있습니다.`,
      ch: [{ t: '임명을 강행한다', s: '국정 지지율↓ 신뢰↓', run: () => { this.appoint(k, p); this.apprAdd(-3.5); PlayerStanding.trust -= 1; return `${p.name} ${c.n} 임명을 강행했습니다. "불통 인사"라는 비판이 나옵니다.`; } },
        { t: '지명을 철회한다', s: '국정 지지율 조금↓', run: () => { this.apprAdd(-1); wire(`${p.name} ${c.n} 후보자 지명 철회`, 'pres'); return '지명을 철회했습니다. 인사 검증 부실이라는 지적을 받았습니다.'; } }] });
    ScreenRequests.renderAll();
  }

  // 빈자리마다 누구를 지명할지 정함(같은 사람이 두 자리에 들어가지 않게). [{ c, p, cp(협치 총리면 그 당) }]
  autoPlan() {
    const plan = [], used = new Set(), score = p => p.skill - cabFlawP(p) * 60;

    for (const c of CAB) {
      if (this.minister(c.k)) continue;
      const p = poolList().filter(p => this.canJoin(p) && !used.has(p.id)).sort((a, b) => score(b) - score(a))[0];
      if (c.k === 'pm') {
        const x = this.coalitionPicks().sort((a, b) => this.pmExp(b.p, b.id) - this.pmExp(a.p, a.id))[0];
        if (!p && !x) { plan.push({ c }); continue; }
        const own = p && (!x || this.pmExp(p) >= assembly.passNeed() + 10 || this.pmExp(p) >= this.pmExp(x.p, x.id));
        plan.push(own ? { c, p, cp: 'P' } : { c, p: x.p, cp: x.id });
      } else plan.push({ c, p, cp: 'P' });
      if (plan.at(-1).cp === 'P' && p) used.add(p.id);
    }

    return plan;
  }

  appointPlan(plan) {
    const out = [];
    for (const { c, p, cp } of plan) {
      if (!p) { out.push(`${c.n}: 지명할 수 있는 인재가 없습니다.`); continue; }
      if (c.k === 'pm') { out.push(this.pmVote(p, cp).t); continue; }
      if (random() >= cabFlawP(p)) { this.appoint(c.k, p); out.push(`${p.name} ${c.n} 임명(청문회 통과).`); }
      else { this.apprAdd(-1); wire(`${p.name} ${c.n} 후보자 지명 철회`, 'pres'); out.push(`${p.name} ${c.n} 후보자는 청문회 난항으로 지명을 철회했습니다.`); }
    }
    info('내각 자동 임명', out.join(' '), false); ScreenRequests.renderAll();
  }

  // 해임: 협치 총리를 내보내면 그 당과 관계가 나빠짐
  dismiss(k) {
    const c = CAB.find(x => x.k === k), p = this.minister(k); if (!p) return;
    if (this.member(k)) delete presidency.cab[k]; else { this.dropCoalition(); relAdd(p.party, -5, '협치 총리 해임'); }
    this.apprAdd(-1); wire(`${p.name} ${c.n} 해임`, 'pres'); addLog(`${p.name} ${c.n} 해임`); ScreenRequests.renderAll();
  }

  // --- 거부권 ---
  // 우리 대통령에게 오는 법안: 정부 발의가 아니고 가결된 것
  vetoable(b, y) { return presidency.party === 'P' && !b.gov && y >= assembly.passNeed(); }

  // 직접 처리면 반대 당론·노선과 어긋나는 법안마다 물어봄 | 자동이면 반대 당론 법안이 3분의 2 미만일 때 바로 행사
  asksVeto(b, y, s) { return this.vetoable(b, y) && !presidency.vetoAuto && (s < 0 || (!s && billLean(b, 'P') < 0.45)); }
  autoVetoes(b, y, s) { return this.vetoable(b, y) && presidency.vetoAuto && s < 0 && y < assembly.twoThirds(); }
  setAutoVeto(on) { presidency.vetoAuto = on; ScreenRequests.save(); }

  // 다른 당 대통령의 거부권(확률 판정): 다른 당·정부 법안 | 우리 법안(여당과 관계가 좋을수록 덜 함)
  vetoesRival(b, y) { const pr = presidency.party; return pr !== 'P' && !b.gov && y < assembly.twoThirds() && pr !== b.by && billAgree(b, pr) < 0.45 && random() < 0.6; }
  vetoesOurs(b) { const pr = presidency.party; return pr !== 'P' && billAgree(b, pr) < 0.45 && random() < clamp(0.7 - party(pr).rel / 250, 0.2, 0.9); }

  // 우리 대통령의 거부권: 여론이 원하는 법안일수록 지지율이 깎임. 국회가 3분의 2로 재의결하면 법률이 되고 타격이 더 큼(헌법 제53조④)
  veto(b) {
    const again = assembly.countYes(b), v = assembly.voteOf(b.vid), pop = b.pop - 0.5;
    this.apprAdd(-0.5 - pop * 8); PlayerStanding.trust -= pop * 3; relAdd(b.by, -6, `'${b.t}' 거부권 행사`);

    if (again >= assembly.twoThirds()) {
      this.apprAdd(-5); PlayerStanding.trust -= 2; if (v) v.res = '재의결 가결';
      assembly.enact(b, again); assembly.passed.at(-1).res = '재의결 가결';
      return `'${b.t}' 거부권을 행사했지만 국회가 찬성 ${again}표로 재의결했습니다. 정권에 큰 타격입니다.`;
    }

    if (v) v.res = '거부권 폐기';
    assembly.logResult(b, '거부권 폐기');
    return `'${b.t}' 거부권 행사. 재의결에서 찬성 ${again}표로 ${assembly.twoThirds()}표에 못 미쳐 폐기됐습니다.`;
  }

  // 창에서 고른 거부권(재의요구)
  demandReview(b) { const m = this.veto(b); wire(`${this.title()}, '${b.t}' 재의요구`, 'pres'); return m; }

  // 우리 대통령의 공포: 발의 당과 가까워지고 여론에 따라 지지율이 오르내림
  promulgate(b, y, opp) {
    const m = assembly.enact(b, y); relAdd(b.by, 3, `'${b.t}' 공포`); this.apprAdd((b.pop - 0.5) * 4); if (opp) PlayerStanding.trust -= 1; wire(`${this.title()}, '${b.t}' 공포`, 'pres'); return m;
  }

  // --- 탄핵 ---
  impeachVote(yes) {
    const pr = presidency.party, mine = seatTotal('P');
    const others = sum([...TR_IDS, 'O'].map(id => ayes(seatTotal(id), id === pr ? 0.08 : 0.85)));
    const v = others + (yes ? mine : 0);
    if (yes) { relAdd(pr, -25, '대통령 탄핵소추 찬성'); [...TR_IDS].filter(id => id !== pr).forEach(id => relAdd(id, 4, '탄핵 공조')); }
    else if (yes === false) relAdd(pr, 12, '대통령 탄핵소추 반대');
    if (yes) { PlayerStanding.fame += 2; PlayerStanding.trust += 1; } else if (yes === false) { PlayerStanding.fame += 1; PlayerStanding.trust -= 2; }
    if (v < assembly.twoThirds()) return `탄핵소추안이 찬성 ${v}표로 부결됐습니다(필요 ${assembly.twoThirds()}표).`;
    const wait = Math.round(randomBetween(60, 100)); this.trial = { yes, day: Clock.day + wait }; later(wait, { ev: 'court' }); // 심판 상태는 청와대가 듦, 예약은 때만 알림
    this.hit(3);
    return `탄핵소추안이 찬성 ${v}표로 가결됐습니다. 대통령 직무가 정지되고 헌법재판소 심판이 시작됩니다.`;
  }

  // 헌법재판소 탄핵 심판: 인용하면 파면 → 총리 권한대행 → 조기 대선
  ruleImpeach() {
    const yes = this.trial?.yes; delete this.trial;
    const ok = random() < 0.65;
    if (ok) this.hit(8); else if (!this.ruling()) party(presidency.party).rw += 3;
    if (yes != null) PlayerStanding.trust += (ok === yes ? 2 : -2);
    if (!ok) return info('헌법재판소: 탄핵 기각', `헌법재판소가 탄핵소추를 기각했습니다. ${this.title()}이 직무에 복귀합니다.`, false);

    const fallen = this.title();
    this.end(true);
    let day = Clock.day + 53; while (Logic.dayToDate(day).getUTCDay() !== 3) day++; // 60일 안의 수요일
    GameState.current.presEarly.push(day); rebuildSched(GameState.current);
    for (const c of Calendar.camps()) if (!SCHED.some(e => e.key === c.key)) Calendar.close(c.key); // 밀려난 정기 대선 공천은 취소

    const pm = this.minister('pm'), vg = random() < 0.3 ? 'F' : 'M', va = Math.round(randomBetween(55, 70)); // 권한대행은 내각 총리(없으면 가상 인물 vg·va). 능력치·특기도 총리 것
    const ex = alive(presidency.person) && presidency.person; if (ex) { setPos(ex, 'expres'); ex.wasPres = 1; } // 파면된 우리 당 대통령
    Object.assign(presidency, { person: undefined, sus: [], name: pm?.name ?? genName(vg, va), acting: true, job: pm?.job ?? '전직 고위공무원', gender: pm?.gender ?? (pm ? null : vg), age: pm?.age ?? (pm ? null : va), fame: pm?.fame ?? null, skill: pm?.skill ?? null, integ: pm?.integ ?? null, ...(pm ? aptKeep(pm) : { apt: null, st: null }) });
    info('헌법재판소: 탄핵 인용', `헌법재판소가 재판관 전원 일치로 ${fallen} 파면을 결정했습니다. ${this.title()}이 국정을 맡고, ${fdate(day)}에 조기 대선이 치러집니다. 공천 기간이 짧으니 서둘러 후보를 정하세요.`, false);
  }

  // --- 영수회담 ---
  // 수락: 관계가 좋을수록, 국정 지지율이 낮을수록, 우리 의석이 많을수록, 대표 역량이 높을수록. 재신청은 90일 뒤
  talkOdds() { return clamp(0.3 + (party(presidency.party).rel || 0) / 150 + (presidency.a0 - presidency.appr) / 100 + seatTotal('P') / 300 * 0.6 + (player().skill - 60) / 200, 0.05, 0.9); }
  talkWhy() { return !seatTotal('P') ? '원내 의석이 있어야 제안할 수 있습니다' : GameState.current.ap < 1 ? '행동력이 없습니다' : (GameState.current.cd.yeongsu || 0) > Clock.day ? `${GameState.current.cd.yeongsu - Clock.day}일 뒤에 다시 제안할 수 있습니다` : ''; }

  // 영수회담 의제(데이터만): t·d 창에 보일 글 | off: 고를 수 없음. 회담 결과는 agendaFx(키, 합의 여부)가 문구를 돌려줌
  agendas() {
    const mine = assembly.ourBills();
    return {
      bill: { t: '우리 법안 협조를 요청한다', d: mine.length ? `'${mine[mine.length - 1].t}'에 여당 표를 끌어옵니다.` : '계류 중인 우리 법안이 없습니다.', off: !mine.length },
      coop: { t: '민생 협치를 논의한다', d: '여당과 관계가 좋아지고 신뢰가 오릅니다. 대통령에게도 점수가 됩니다.' },
      demand: { t: '국정 쇄신을 요구한다', d: '인지도가 오르고 대통령에게 타격을 주지만 여당과 사이가 나빠집니다.' },
    };
  }

  agendaFx(key, win) {
    const pr = presidency.party;

    if (key === 'bill') {
      if (win) { const b = assembly.ourBills().at(-1); (b.plob ??= {})[pr] = (b.plob[pr] || 0) + 0.25; relAdd(pr, 4, '영수회담 법안 합의'); PlayerStanding.trust += 1; return `대통령이 '${b.t}' 협조를 약속했습니다. 여당 표가 늘어납니다.`; }
      relAdd(pr, -3, '영수회담 법안 결렬'); return '법안 합의에 실패했습니다. 서로 책임을 떠넘깁니다.';
    }

    if (key === 'coop') {
      if (win) { relAdd(pr, 10, '영수회담 협치 합의'); PlayerStanding.trust += 1.5; PlayerStanding.fame += 1; this.apprAdd(1); return '민생 협의체를 만들기로 합의했습니다. 환영 여론이 큽니다.'; }
      relAdd(pr, -3, '영수회담 협치 결렬'); PlayerStanding.trust -= 0.5; return '합의문 없이 헤어졌습니다. "빈손 회담"이라는 평이 나옵니다.';
    }

    relAdd(pr, -6, '영수회담 쇄신 요구'); PlayerStanding.fame += 2;
    if (win) { GameState.current.buzz += 0.5; PlayerStanding.trust += 2; this.hit(2.5); return '대통령이 일부 요구를 받아들였습니다. 야당 대표의 존재감이 커졌습니다.'; }
    PlayerStanding.trust -= 1; this.hit(1); return '설전만 벌이다 끝났습니다. 화제는 됐지만 "보여 주기"라는 비판도 있습니다.';
  }

  // 영수회담 제안: 행동력·재신청 대기 → 수락 여부 → 합의 여부
  talk(key) {
    const pr = presidency.party;
    if (!this.agendas()[key] || this.agendas()[key].off) return;
    GameState.current.ap--; GameState.current.cd.yeongsu = Clock.day + 90; ScreenRequests.closeModal();
    if (random() >= this.talkOdds()) { relAdd(pr, -2, '영수회담 거부'); PlayerStanding.trust += 0.5; PlayerStanding.fame += 0.5; wire(`${this.title()}, ${party('P').name} 영수회담 제안 거부`, 'pres'); info('영수회담 거부', `${this.title()}이 회담을 거절했습니다. "불통"이라는 비판이 나와 우리 당이 손해 볼 일은 아닙니다.`, false); return ScreenRequests.renderAll(); }
    const ok = random() < clamp(0.4 + (player().skill - 60) / 100 + (party(pr).rel || 0) / 200, 0.1, 0.9);
    leadFame(ok ? 2 : 1); wire(`${this.title()}, ${player().name} ${party('P').name} 대표와 영수회담`, 'pres');
    info(ok ? '영수회담 합의' : '영수회담 결렬', this.agendaFx(key, ok), !ok); ScreenRequests.renderAll();
  }

  // --- 퇴임 ---
  // 퇴임·파면 때 수사 여부를 정하고 몇 달 뒤 착수. 파면, 정권 교체, 재직 중 확인된 혐의(P.sus), 낮은 지지율일수록 잘 일어남
  // 우리 당 대통령은 청렴과 임기 중 숨긴 일도 따짐. 대통령을 낸 당이 그 사람을 잃었으면(제명 등) 우리 일이 아님
  end(fallen, winnerParty) {
    const P = presidency, me = alive(P.person) && P.person, sus = P.sus || [];
    if (P.party === 'P' && !me) return;
    const hid = me ? GameState.current.risks.filter(k => k.born >= P.since).length : 0, changed = P.party !== winnerParty;
    const p = 0.08 + (fallen ? 0.5 : 0) + (changed ? 0.22 : 0) + sus.length * 0.25 + Math.max(0, P.a0 - 8 - P.appr) / 100 + (me ? Math.max(0, 60 - me.integ) / 100 + hid * 0.1 : 0);
    if (random() >= p) return;
    const guilty = sus.length > 0 || random() < (me ? clamp((80 - me.integ) / 60 + hid * 0.2, 0.1, 0.95) : fallen ? 0.8 : 0.5);
    later(randomBetween(60, 150), { ev: 'exPres', name: P.name, party: P.party, person: P.person, since: P.since, sus, fallen, changed, guilty });
  }
}

Object.defineProperty(globalThis, 'presidency', { configurable: true, get: () => GameState.current.presidency }); // 지금 게임의 청와대(S가 바뀌면 따라감)

