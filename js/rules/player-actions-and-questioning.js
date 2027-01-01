'use strict';

// ---------- 활동 ----------
const UPS = [
// e: 효과 한 줄 | d: 설명
  { k: 'inst', n: '정책연구소', c: 3e8, m: 2e7, e: '정책 발표 효과 +50%', get d() { return difficulty().inst ? '국고보조금 수령 정당의 필수 설치 기관(정당법 제38조). 경상보조금의 30% 이상을 배분합니다(정치자금법 제28조).' : '공약을 다듬는 싱크탱크로 정책 발표의 파급력을 키웁니다.'; } },
  { k: 'digital', n: '온라인 당원 플랫폼', c: 1e8, m: 5e6, e: '자연 입당 2배 | 당비 납부율↑', d: '디지털 입당 절차 간소화로 매달 들어오는 당비가 늘어납니다. 인터넷 선거운동은 상시 허용(공직선거법 제59조).' },
  { k: 'youth', n: '청년·여성위원회', c: 5e7, m: 5e6, e: '영입 인재 청년·여성 비율↑', d: '세대·성별 확장 기반을 마련합니다. 만 16세 이상 입당 가능(정당법 제22조).' },
  { k: 'academy', n: '당원 교육원', c: 1.5e8, m: 1e7, e: '당원 모집 효율 +30% | 탈당 절반', d: '체계적인 당원 연수로 조직 결속과 지역 모집 효율을 높입니다.' },
];

const ACT = {
  recruit: { n: '당원 모집 캠페인', c: () => 1e7, cd: 7, reg: true, d: '해당 지역 당원을 모집합니다. 지역 지지율이 높고 인구가 많을수록 효과적.' },
  volunteer: { n: '지역 봉사활동', c: () => 5e6, cd: 7, reg: true, d: '신뢰 상승 + 소수 당원 확보. 인구가 많을수록 당원이 더 들어옵니다.' },
  chapter: { n: '시·도당 창당대회', c: () => 5e6, cd: 0, reg: true, d: '당원 1,000명 이상이면 시·도당을 창당·등록합니다(정당법 제18조).' },
  rally: { n: '거리 유세', c: () => 2e7, cd: 1, reg: true, camp: true, d: '공식 선거운동기간에만 가능. 해당 지역 득표력 상승(그 지역 신뢰도가 높을수록 효과 큼).' },
  online: { n: '온라인·SNS 홍보', c: () => 1.5e7, cd: 5, s: '인지도를 올립니다. 인터넷 선거운동은 상시 허용됩니다.', d: '인지도 상승. 인터넷·SNS 선거운동은 상시 허용(공직선거법 제59조).' },
  policy: { n: '정책 발표', c: () => 5e6, cd: 14, get s() { return '분야를 골라 공약을 발표합니다. 민심이 쏠린 쟁점을 짚으면 효과가 큽니다.' + (offOn() ? ' 노선 밖 분야를 거듭 내면 역풍.' : ''); }, get d() { return '분야를 골라 정책을 발표합니다. 뉴스로 민심이 쏠린 쟁점을 짚어내면 효과가 큽니다.' + (!offOn() ? '' : difficulty().stray ? ' 이번 주 헤드라인에 없는 분야를 발표하거나, 노선과 맞지 않는 분야를 45일 안에 거듭 발표하면 역풍을 맞아 신뢰가 떨어집니다.' : ' 노선과 맞지 않는 분야를 45일 안에 거듭 발표하면 역풍을 맞아 신뢰가 떨어집니다.'); } },
  media: { n: '언론 인터뷰', c: () => 0, cd: 10, d: '대표 역량에 따라 인지도·신뢰가 오르거나 말실수로 떨어집니다.' },
  accuse: { n: '고발장 제출', c: () => 5e6, cd: 7, d: '교섭에서 들은 의혹을 근거로 검찰에 고발합니다.' },
  talent: { n: '인재 영입 탐색', c: () => 1e7, cd: 2 * TURN, d: '후보 최대 25명 중 원하는 만큼 영입합니다. 청렴도·전과도 미리 볼 수 있습니다.' },
  fund: { n: '후원의 밤', c: () => 0, get cd() { return difficulty().fundCd; }, s: '지지자 소액 후원을 모으는 핵심 수입원. 비용 없이 큰돈이 들어옵니다.', d: '지지자들의 소액 후원을 모으는 합법적인 핵심 수입원입니다. 비용 없이 큰돈이 들어오니 다시 열릴 때마다 챙기세요. 중앙당(창준위)후원회 모금이라 법인·단체 기부는 불가(정치자금법 제31조), 연간 한도 있음(제12조).' },
  tvad: { n: '방송 광고', c: () => Calendar.camps().some(c => c.type === 'pres' && inCampaign(c)) ? 5e8 : 1e8, cd: 5, camp: true, s: '전국 득표력을 올립니다. 선거기간마다 횟수 제한이 있습니다.', d: '선거운동기간 전국 득표력 상승(선거기간마다 횟수 제한). 다른 당도 방송 광고를 합니다.' },
  bill: { n: '법안 발의', c: () => 3e6, cd: 21, seat: true, get d() { return `상임위·본회의를 통과하면 신뢰·인지도가 오릅니다. 민심이 쏠린 쟁점일수록 효과가 크고${offOn() ? ', 노선 밖 분야를 거듭 내면 역풍을 맞습니다.' : '.'}`; } },
  question: { n: '대정부 질문', c: () => 0, cd: 5 * TURN, seat: true, d: '국무총리·장관 한 명을 골라 질문합니다. 의원과 장관의 역량 차이로 성패가 갈리고, 민심이 쏠린 쟁점의 담당 장관을 짚으면 효과가 큽니다.' },
  audit: { n: '국정감사', c: () => 0, cd: 14, seat: true, d: '다른 당 단체장의 행정 실책을 추궁합니다. 상대는 반박하거나 사과하며, 반박은 역량·청렴으로 겨룹니다.' },

  govern: { n: '행정 역점사업', c: () => 0, cd: 7, // 지역×사업별 재사용 대기
    d: '우리 당 단체장이 도 예산으로 사업을 펼칩니다(당 자금 안 듦). 행정 행동력을 씁니다.' },
};

function blockReason(key, k) {
  const a = ACT[key], cdk = key + (k ? ':' + k : '');
  if (GameState.current.over) return '게임 종료';
  if (left) return '턴 진행 중';

  if (key === 'talent' && talOpen()) return ''; // 이번에 뽑은 후보는 재사용 대기 동안 무료로 이어서 영입(행동력 없어도)
  if (key === 'govern') { if (autoOn(k)) return '자동화 중: 턴을 끝낼 때 진행'; if (GameState.current.aap < 1) return '행정 행동력 소진'; }
  else if (GameState.current.ap < 1) return '행동력 소진';

  if (a.camp && !activeCamps().length) return '공식 선거운동기간에만 가능 (사전선거운동 금지, 공직선거법 제254조)';
  if (key === 'tvad' && activeCamps().every(c => (c.tv || 0) >= difficulty().tv)) return `이번 선거기간 방송 광고 ${difficulty().tv}회를 모두 썼습니다`;
  if (a.seat && !seatTotal('P')) return '국회 의석이 있어야 합니다';
  if (key === 'question' && (presidency.acting || !CAB.some(c => presidency.minister(c.k)))) return '질문할 국무위원이 없습니다';
  if (key === 'audit' && !assembly.auditOpen()) return (w => w && w[0] > Clock.day ? `국정감사 기간(${fdate(w[0])}부터 4주)에만 가능` : '국정감사 기간에만 가능')(assembly.auditWindow());
  if (key === 'audit' && !assembly.auditGroups().length) return '따질 행정 실책이 없습니다';
  if (key === 'audit' && !assembly.auditAskers().length) return '이번 국정감사에서 모든 의원이 질의를 마쳤습니다';
  if (key === 'accuse' && GameState.current.phase !== 'reg') return '정식 정당으로 등록한 뒤 가능';
  if (key === 'govern' && region(k).govParty !== 'P') return '우리 당 단체장이 있는 지역만';
  if (key === 'govern' && GOV_PROJ.every(p => govCd(k, p.k))) return '모든 사업이 재사용 대기 중';
  if (key === 'recruit' && region(k).members >= region(k).memCap) return '이 지역 지지층은 이미 거의 다 입당했습니다. 지지율을 올려야 더 모을 수 있습니다';
  if (key === 'chapter') { if (region(k).chapter) return '이미 등록된 시·도당'; if (region(k).members < LAW.chapterMembers) return `당원 ${region(k).members.toLocaleString()} / 1,000명 필요 (정당법 제18조)`; }
  if (key === 'talent' && poolList().length >= POOL_MAX) return `인재풀이 가득 찼습니다 (최대 ${POOL_MAX}명)`;
  if (key === 'fund') { const y = Logic.dayToDate(Clock.day).getUTCFullYear(); if (GameState.current.fund.year === y && GameState.current.fund.raised >= fundCap()) return '연간 모금한도 도달 (정치자금법 제12조)'; }

  if ((GameState.current.cd[cdk] || 0) > Clock.day) return `${Math.ceil((GameState.current.cd[cdk] - Clock.day) / TURN)}턴 후 다시 가능`;
  if (a.c() > 0 && GameState.current.money < dCost(a.c())) return '자금 부족';
  return '';
}

// 팝업에서 이어지는 활동: 고르기 전에는 비용을 쓰지 않음
const ACT_POPUPS = ['policy', 'accuse', 'bill', 'question', 'audit'];

function doAct(key, k) {
  if (blockReason(key, k)) return;
  if (ACT_POPUPS.includes(key)) return ScreenRequests.activityModal(key);
  if (key === 'govern') return govModal(k);
  if (key === 'talent') return openTalentSearch();
  payActivity(key, k);
  const { msg = '', failed = false } = ACT_EFFECTS[key]?.(k) ?? {};
  ScreenRequests.sfx(failed ? 'bad' : 'ok'); ScreenRequests.toast(msg, failed ? 'bad' : 'ok'); addLog(msg, failed ? 'bad' : '');
  ScreenRequests.checkAch(); ScreenRequests.renderAll();
}

function payActivity(key, k) {
  const action = ACT[key];
  spend(action.c(), '활동'); GameState.current.ap--;
  GameState.current.cd[key + (k ? ':' + k : '')] = Clock.day + action.cd;
}

function openTalentSearch() {
  if (!talOpen()) { spend(ACT.talent.c(), '활동'); GameState.current.cd.talent = Clock.day + ACT.talent.cd; GameState.current.ap--; GameState.current.tal = { until: GameState.current.cd.talent, got: [], cands: talentBatch() }; }
  return ScreenRequests.activityModal('talent');
}

// 팝업 없이 바로 끝나는 활동의 효과. { msg 알림 문구, failed 실패로 알릴지 }
const ACT_EFFECTS = {
  recruit(k) {
    const n = Math.round((200 + 150 * random()) * popMul(k) * (1 + regSupport(k) / 5) * (GameState.current.up.academy ? 1.3 : 1) * (k === party('P').home ? 1.2 : 1));
    const got = region(k).addMembers(n);
    return { msg: `${region(k).n}에서 당원 ${got.toLocaleString()}명이 입당했습니다.${got < n ? ' 이 지역 지지층은 이제 거의 다 입당했습니다. 더 모으려면 지지율을 올려야 합니다.' : ''}` };
  },

  volunteer(k) {
    const n = region(k).addMembers(randomBetween(40, 140) * popMul(k)); trustAt(k, 0.8); PlayerStanding.fame += 0.3;
    return { msg: `${region(k).n} 봉사활동: 신뢰 상승, 당원 ${n}명 입당.` };
  },

  chapter(k) {
    region(k).chapter = true;
    return { msg: `${region(k).n}도당(시당) 창당대회 개최, 선관위 등록 완료. (${regionList.filter(r => region(r).chapter).length}/5)` };
  },

  rally(k) {
    // 지역 신뢰도에 따라 효과 ×0.5(신뢰 0) ~ ×1(50) ~ ×1.5(100)
    const m = 0.5 + party('P').regTrust[k] / 100;
    activeCamps().forEach(c => rallyRegion(c, k, m));
    PlayerStanding.fame += 0.3;
    return { msg: `${region(k).n} 거리 유세: 지역 득표력 상승 (지역 신뢰도 ${Math.round(party('P').regTrust[k])}, 효과 ×${m.toFixed(2)}).` };
  },

  online() {
    const g = 2.5 * (1 - PlayerStanding.fame / 100) ** 2 * randomBetween(0.7, 1.3) * (GameState.current.up.digital ? 1.3 : 1), f0 = PlayerStanding.fame; PlayerStanding.fame += g;
    return { msg: `온라인 홍보: 인지도 +${(PlayerStanding.fame - f0).toFixed(1)}` };
  },

  media() {
    if (succeeds(player().skill / 100 * 0.6 + 0.3)) { PlayerStanding.fame += 3 * (1 - PlayerStanding.fame / 100); PlayerStanding.trust = clamp(PlayerStanding.trust + 1, 0, 100); leadFame(3); return { msg: '인터뷰 호평! 인지도·신뢰 상승.' }; }
    PlayerStanding.trust = clamp(PlayerStanding.trust - 2.5, 0, 100); PlayerStanding.fame += 1; leadFame(1);
    return { msg: '인터뷰 중 말실수가 화제가 되었습니다. 신뢰 하락.', failed: true };
  },

  fund() {
    const got = raiseFunds((3e7 + totalMembers() * 2000 + PlayerStanding.fame * PlayerStanding.fame * 3e5) * randomBetween(0.7, 1.3) * difficulty().good * postMul('sec', 400)); // 사무총장 역량 60이면 그대로
    return { msg: `후원의 밤: ${formatWon(got)} 모금 (올해 ${formatWon(GameState.current.fund.raised)} / 한도 ${formatWon(fundCap())})` };
  },

  tvad() {
    activeCamps().forEach(airAd);
    return { msg: '방송 광고 송출: 전국 득표력 상승.' };
  },
};

// 밸런스: 지역당 최대 +12%(난이도 좋은 효과 배율). 난이도를 올려 상한이 낮아져도 이미 쌓인 값은 안 깎음
function rallyRegion(c, k, trustMul) {
  const cap = 0.12 * difficulty().good, b = Election.regFx(c, 'P', k);
  Election.setRegFx(c, 'P', k, Math.max(b, Math.min(cap, b + 0.035 * difficulty().good * trustMul * Math.max(0, 1 - b / cap) + 0.001)));
}

// 밸런스: 전국 최대 +9%
function airAd(c) {
  const cap = 0.09 * difficulty().good;
  c.tv = (c.tv || 0) + 1;
  const n = Election.natFx(c, 'P'); Election.setNatFx(c, 'P', Math.max(n, Math.min(cap, n + 0.025 * difficulty().good * Math.max(0, 1 - n / cap) + 0.001)));
}

// 대정부 질문: 질문자는 우리 당 의원 중에서 고름(기본 최고 역량, 의원이 없으면 대표). 성공률은 질문자와 장관의 역량 차이. 핵심 쟁점 담당 장관이면 효과 1.5배
const qAskers = () => { const xs = poolList().filter(isMP).sort((a, b) => b.skill - a.skill); return xs.length ? xs : [leader()]; };

// 우리 공세 최종 성공 상한: 1 − 0.2×난이도 실패 배수 → 신인 90% | 노련 86% | 원로 83% | 배후 80%
const atkCap = () => 1 - 0.2 * difficulty().fail;
const qOdds = (mp, m) => Math.min(atkCap(), Logic.okP(clamp(0.55 + (mp.skill - m.skill) / 80, 0.15, 0.8), difficulty().fail)); // 우리 당만 씀: 난이도 성공 판정(화면 확률도 같은 값)

// 국정감사: 앞 선거와 다음 선거 사이 3:2 지점을 가운데로 4주(선거철과 겹치지 않게). 선거 간격이 180일 미만이면 없음. [시작일, 끝날 다음 날]
const AUDIT_DAYS = 28;
const audDef = p => 0.65 * (p?.skill ?? 50) + 0.35 * (p?.integ ?? 60);
const audOdds = (att, def) => clamp(0.5 + (def - att) / 80, 0.2, 0.8); // 방어 측 반박 성공률(20~80%)

// 공세 성공 = 사과 or 반박 실패 = 1 − 반박 고를 확률 × 반박 성공률. 고를 확률은 audOdds+10%p에서 o×고를 확률 ≥ 20%가 되게 올림(o ≥ 0.2라 1을 넘지 않음)
// → 다른 당끼리는 상한 80%, 우리가 칠 땐 반박 성공률에 난이도 배수가 붙어 상한 atkCap()
const audRebP = (atk, o) => atk === 'P' ? o * difficulty().fail : o; // 반박 성공률(우리가 칠 땐 난이도 dHit 보정, 방어가 우리면 assembly.resolveAudit가 dOk로 따로 판정)
const audPick = o => Math.min(1, Math.max(o + 0.1, 0.2 / o)); // AI 단체장이 반박을 고를 확률

// 우리가 추궁할 때 실제 공세 성공률(assembly.audit·assembly.resolveAudit와 같은 식)
const audAtkP = (att, def) => { const o = audOdds(att, def); return 1 - audPick(o) * audRebP('P', o); };
const audDp = b => govFig(b);
const POL_OFF_DAYS = 45;

// 인재 영입 후보 S.tal = { until 재사용 대기 끝, cands 후보, got 영입한 번호 }. 대기가 끝나기 전엔 창을 닫아도 남은 후보를 이어서 영입
// 후보 25명: 당 등급(L.talentCap)의 역량 상한으로 자르고, 점수 Logic.TAL_HI 이상 고능력자는 정확히 n명(기대값 cap.hi를 무작위 반올림)
function talentBatch() {
  const cap = Logic.talentCap(PlayerStanding.fame, PlayerStanding.trust, player()?.skill ?? 60, difficulty().tal), n = Math.floor(cap.hi + random()), hi = p => Logic.candScore(p) >= Logic.TAL_HI;
  const cs = Array.from({ length: 25 }, () => genPerson({ fameAdd: random() < 0.2 ? 25 : 0 }));
  for (const p of cs) p.skill = Math.min(p.skill, cap.skill);
  const his = cs.filter(hi).sort((a, b) => Logic.candScore(b) - Logic.candScore(a));
  for (const p of his.slice(n)) while (hi(p)) p.fame > 20 ? p.fame-- : p.skill--; // 넘치는 고능력자는 인지도(20까지)부터 낮춤

  // 모자라면 점수 높은 순으로 역량(상한까지)·청렴·인지도를 올려 채움. 전과자는 제외
  for (const p of cs.filter(p => !hi(p) && !p.rec.length).sort((a, b) => Logic.candScore(b) - Logic.candScore(a)).slice(0, Math.max(0, n - his.length))) {
    while (!hi(p) && p.skill < cap.skill) p.skill++;
    while (!hi(p) && p.integ < 100) p.integ++;
    while (!hi(p) && p.fame < 95) p.fame++;
  }

  return cs;
}

const talOpen = () =>GameState.current.tal && GameState.current.tal.until > Clock.day && GameState.current.tal.got.length < GameState.current.tal.cands.length;

function buyUp(k) {
  const u = UPS.find(x => x.k === k);
  if (GameState.current.over || left || turnStart || GameState.current.up[k] || GameState.current.money < dCost(u.c)) return;
  spend(u.c, '시설'); GameState.current.up[k] = true; addLog(`${u.n} 설립`, 'ok'); ScreenRequests.toast(u.n, 'ok', '시설 설립'); ScreenRequests.sfx('ok'); ScreenRequests.renderAll();
}

function registerParty() {
  if (GameState.current.over || GameState.current.phase !== 'prep' || chaptersOk() < LAW.minChapters) return;
  GameState.current.phase = 'reg'; GameState.current.regDay = Clock.day; GameState.current.lastPart = Clock.day; PlayerStanding.fame += 3;
  addLog(`중앙선거관리위원회에 정당 등록 완료! ${party('P').name}이(가) 정식 정당이 되었습니다. (정당법 제4조·제17조)`, 'ok');
  ScreenRequests.sfx('win'); ScreenRequests.checkAch();
  ScreenRequests.openModal({ title: '정당 등록 완료', html: `<p><b>${escapeHtml(party('P').name)}</b>이(가) 중앙선거관리위원회에 등록되었습니다.</p><div class="lawnote">이제 공직선거 후보를 추천할 수 있고, 국회의원선거에서 득표율 2% 이상을 얻거나 의석을 확보하면 국고보조금을 받습니다. 최근 4년간 국회의원선거·지방선거에 한 번도 참여하지 않으면 등록이 취소됩니다(정당법 제44조).</div>`, buttons: [{ t: '확인', pri: true }] });
}

