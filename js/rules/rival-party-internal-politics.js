'use strict';

// ---------- 다른 당 당내 정치: 우리와 같은 규칙, 대응은 AI가 '다음 선거 득표'를 기준으로 고름 ----------
// 다른 당(20석 이상)도 결속 party(당).unity가 우리와 같은 식(Logic.unityDrift, 배율 1)으로 흔들리고, 50 아래면 공개 비판으로 지지율이 깎이고 자기 법안에 이탈표가 나옴
// 그 당 의원(명부 fig)에도 계파 f.fac·충성 f.loy가 있음. 당직·대표는 인물의 dpost({ p: 당, k: 자리 })에 있음(party(당).rx는 원외 대표 x.out·대화 등 나머지)
const ffac = f => { if (f && f.fac == null) { f.fac = random() < 0.55 ? 0 : (f.age ?? 55) < 45 && random() < 0.5 ? 1 : 2; f.loy = Math.round(clamp(gauss() * 10 + (f.fac ? 45 : 62), 5, 100)); } return f; };
const rmps = id => figList().filter(f => f.party === id && (f.pos === 'd' || f.pos === 'pr')).map(ffac);
const isMajorRival = id => TR_IDS.includes(id) && seatTotal(id) >= 20;

function rxOf(id) {
  const x = party(id).rx ??= {}, ms = rmps(id);

  // 대표: 소속 의원 중(주류 우선) → 없으면 그 당 단체장·명부 인물 → 그마저 없으면 원외 인사(명부 밖 x.out, 선거 뒤 명부 정리에 안 지워짐)
  let L_ = holderOf(id, 'lead');

  if ((!L_ || L_.pos === 'cand') && !x.out) { // 원외 대표는 의석이 생겨도 전당대회 전까지 유지
    const old = L_;
    L_ = ms.filter(f => !f.fac).sort((a, b) => sway(b) - sway(a))[0] || ms[0] || figList().filter(f => f.party === id && f.pos !== 'cand').sort((a, b) => sway(b) - sway(a))[0];
    unseat(old); // 대표 자리는 한 사람만: 옛 대표(후보 등록 등으로 명부에서 빠진 사람)는 자리를 내놓음
    if (L_) { seat(L_, id, 'lead'); ffac(L_); L_.fac = 0; L_.loy = Math.max(L_.loy, 85); x.out = null; }
    else x.out ??= { ...figSpec('cand', { fame: Math.round(randomBetween(25, 55)), age: Math.round(randomBetween(45, 68)) }), job: `${party(id).name} 대표`, fac: 0, loy: 90 };
  }

  return x;
}

const rLead = id => { const x = rxOf(id); return holderOf(id, 'lead') || x.out; };
const rHead = (id, f) => { const ld = holderOf(id, 'lead'); return rmps(id).filter(m => m.fac === f && m !== ld).sort((a, b) => sway(b) - sway(a))[0]; };

// 다른 당(20석 이상) 의원이 맡은 자리: 대표 | 당직 | 계파 수장(m은 교섭 명단 의원)
function rTitles(m) {
  const f = isMajorRival(m.party) && figureById(figOfTalk(m)); if (!f) return [];
  return [holderOf(m.party, 'lead') === f && '대표', party(m.party).postNameOf(f), ...[1, 2].filter(i => rHead(m.party, i) === f).map(i => `${FACS[i]} 수장`)].filter(Boolean);
}

// 다른 당 의원은 계파가 주류가 아니면 비주류 쪽: 영입(이적)은 쉽고, 법안 협조로 자기 당을 설득하는 힘은 약함(교섭 명단 m은 명부 인물 기준)
const rivFac = m => isMajorRival(m?.party) && (figureById(figOfTalk(m)) ? ffac(figureById(figOfTalk(m))).fac !== 0 : m.loyalty < 50);

// AI 판단: 다음 선거까지 남은 달 동안 결속이 막아 주는 지지율(%p). 결속 50 아래 공개 비판, 30 아래 분당 위험을 손실로 봄
const rLoss = u => Math.max(0, 50 - u) / 50 * 0.3 + (u < 30 ? 0.6 : 0);

function rUnityVal(id, du) {
  const ne = nextElection(), T = clamp(Math.round(((ne?.day ?? Clock.day + 365) - Clock.day) / 30), 1, 24), u = party(id).unity, drift = Logic.unityDrift({ seats: seatTotal(id) }, 1);
  let v = 0; for (let m = 1; m <= T; m++) v += rLoss(clamp(u + drift * m, 0, 100)) - rLoss(clamp(u + du + drift * m, 0, 100));
  return v;
}

const rNews = (id, t) => wire(`[${partyName(id)}] ${t}`);

// 한 달에 한 번 고르는 대응(우리 행동력처럼 한 가지): 수장 면담 | 당직을 비주류·소장파에 | 비주류 징계 | 비주류 요구 수용. 효용 = 결속 가치 − 지금 지지율 손해
// 영향력(swMul)도 따짐: 영향력 큰 수장일수록 면담·당직으로 달랠 가치가 크고, 징계는 그만큼 부담
function rivAct(id) {
  const x = rxOf(id), L_ = rLead(id), sk = (L_?.skill ?? 60) / 100, opts = [];
  for (const f of [1, 2]) { const h = rHead(id, f); if (h && (h.mcd ?? -1) <= Clock.day) { const du = (1 + 3 * sk) * (1 - h.loy / 100); opts.push({ u: rUnityVal(id, du) * swMul(h), go: () => { const g = Math.round(4 + 8 * sk); h.mcd = Clock.day + 14; h.loy = clamp(h.loy + g, 0, 100); facRally(h, g, rmps(id).filter(m => m !== rLead(id))); party(id).unity += du; if (random() < 0.3) rNews(id, `${L_?.name ?? '대표'} 대표, ${FACS[h.fac]} 수장 ${h.name} 의원과 회동`); } }); } }
  const h2 = rHead(id, 2) || rHead(id, 1), slot = ['sup', 'sec', 'flr'].find(k => { const f = holderOf(id, k); return !f || !f.fac; });

  if (h2 && slot && !['sup', 'sec', 'flr'].includes(h2.dpost?.k) && (slot !== 'flr' || h2.pos === 'd' || h2.pos === 'pr')) {
    const cur = holderOf(id, slot), cost = cur ? Math.max(0, cur.skill - h2.skill) / 100 : 0; // 유능한 주류 당직자를 내보내는 손해
    opts.push({ u: rUnityVal(id, 3 + 0.5 * 6) * swMul(h2) - cost, go: () => { unseat(cur); seat(h2, id, slot); h2.loy = clamp(h2.loy + 10, 0, 100); party(id).unity += 3; rNews(id, `${FACS[h2.fac]} ${h2.name} 의원 ${POSTS.find(p => p[0] === slot)[1]} 기용… "당내 화합"`); } });
  }

  if (rHead(id, 2)) opts.push({ u: rUnityVal(id, 8) - party(id).rw * 0.03 - 0.2 * swMul(rHead(id, 2)), go: () => { party(id).rw *= 0.97; party(id).unity += 8; rmps(id).forEach(f => { if (f.fac === 2) f.loy = clamp(f.loy - 12, 0, 100); }); rNews(id, '지도부, 비주류 의원 징계… "해당 행위 용납 못 해"'); } });
  if (x.dem) { const d = x.dem; opts.push({ u: rUnityVal(id, 6) - (d.off ? 0.4 : 0), go: () => { party(id).unity += 6; if (d.off) party(id).rw -= 0.4; rNews(id, `지도부, 비주류 요구 수용… ${d.t}`); x.dem = null; } }); }
  const best = opts.sort((a, b) => b.u - a.u)[0];
  if (best && best.u > 0.05) best.go();
  if (x.dem && Clock.day > x.dem.until) { party(id).unity -= 4; x.dem = null; } // 받아 주지 않은 요구
  party(id).unity = clamp(party(id).unity, 0, 100);
}

const convWait = () => assembly.auditOpen() || Calendar.camps().some(inCampaign); // 선거운동기간·국감 중이면 전당대회는 다음 정산으로

function rivUnity() {
  GameState.current.rpubM ??= {};

  for (const id of TR_IDS) {
    const n = seatTotal(id), pub = GameState.current.pub?.[id] ?? 0, d = pub - (GameState.current.rpubM[id] ?? pub); GameState.current.rpubM[id] = pub;
    if (n < 20) { party(id).unity = 70; continue; }
    const x = rxOf(id), share = ['sup', 'sec', 'flr'].filter(k => holderOf(id, k)?.fac).length;
    facDrift(rmps(id).filter(m => m !== rLead(id)), [rLead(id), rHead(id, 1), rHead(id, 2)]);
    ['sup', 'sec', 'flr'].forEach(k => { const f = holderOf(id, k); if (f) f.loy = clamp(f.loy + 1, 0, 100); });
    party(id).unity = clamp((party(id).unity ?? 70) + Logic.unityDrift({ seats: n, dPub: d }, 1) + 0.5 * share, 0, 100);
    if (party(id).unity < 50) { party(id).rw -= (50 - party(id).unity) / 50 * 0.3; const h = rHead(id, 2) || rHead(id, 1); if (h && random() < 0.3) rNews(id, `${h.name} 의원 "지도부가 한쪽 목소리만 듣는다" 공개 비판`); }
    if (!x.dem && random() < 0.25) { const h = rHead(id, 2) || rHead(id, 1), i = pick(ISSUES); if (h) x.dem = { t: `${i.n} 정책 전환`, off: i.fit[Math.round(party(id).ideo) + 1] < 1, until: Clock.day + 60 }; }
    rivAct(id);
    if (party(id).unity < 15) { party(id).unity = 60; GameState.current.queue.push({ ev: 'rivSplit', id }); } // 우리처럼 15 아래면 분당
    else if (party(id).unity < 30 && Clock.day - (party(id).splitT ?? -999) > 180 && rHead(id, 2)) { party(id).splitT = Clock.day; rivThreat(id); }
  }

  if (GameState.current.rconv != null && Clock.day >= GameState.current.rconv && !convWait()) { GameState.current.rconv = null; TR_IDS.filter(isMajorRival).forEach(rivConv); }
}

// 집단 탈당 위협(결속 30 아래): 우리와 같은 세 갈래를 AI가 득표 기준으로 고름. 놓아주면 의석·지지층 일부를 잃고 결속은 60으로
function rivThreat(id) {
  const h = rHead(id, 2), x = rxOf(id), u = party(id).unity, go_ = rmps(id).filter(f => f.fac === 2 && f.loy < 60), n = go_.length, nw = sum(go_.map(swMul)); // nw: 나갈 의원 수를 영향력으로 잰 값
  rNews(id, `비주류 ${h.name} 의원, 의원 ${n}명과 집단 탈당 예고`);

  const opts = [
    { u: holderOf(id, 'sup') === h ? -1 : rUnityVal(id, 10), go: () => { const cur = holderOf(id, 'sup'); if (cur) cur.loy = clamp(cur.loy - 10, 0, 100); unseat(cur); seat(h, id, 'sup'); h.loy = clamp(h.loy + 15, 0, 100); party(id).unity += 10; rNews(id, `${h.name} 의원 최고위원 기용으로 탈당 사태 봉합`); } },
    { u: rUnityVal(id, 12) - 0.3, go: () => { party(id).rw -= 0.3; party(id).unity += 12; rNews(id, '지역 사업비·활동비 약속으로 비주류 달래기… 탈당 보류'); } },
    { u: rUnityVal(id, 8) - 0.15, go: () => { h.pledge = 1; party(id).unity += 8; rNews(id, `지도부, ${h.name} 의원에게 다음 총선 공천 약속… 탈당 보류`); } },
    { u: rUnityVal(id, 60 - u) - party(id).rw * 0.15 - nw * 0.05, go: () => { party(id).unity = 60; GameState.current.queue.push({ ev: 'rivSplit', id }); } },
  ];

  opts.sort((a, b) => b.u - a.u)[0].go();
  party(id).unity = clamp(party(id).unity, 0, 100);
}

// 다른 당 전당대회(총선 60일 뒤): 지도부(AI)가 경선 규칙을 고름. 영향력 큰 대표를 뽑을 기대치 − 당원 규칙 강행의 결속 비용
function rivConv(id) {
  const x = rxOf(id), L_ = rLead(id), h = rHead(id, 2) || rHead(id, 1); clearPosts(id);
  if (!L_ || !h) return rNews(id, `전당대회… ${L_?.name ?? '대표'} 대표 단독 출마로 재신임`);
  const u = party(id).unity, loyH = avgLoy(rmps(id).filter(m => m.fac === h.fac), h), sh = w => Logic.convVote({ memW: w, unity: u, loyH, fameL: L_.fame, fameH: h.fame });
  const sL = holderOf(id, 'lead') ? sway(L_) : Logic.swayAim(L_, 100, 'conv'), sH = sway(h); // 원외 대표(x.out)는 명부 밖이라 대표 당직만 얹어 바로 계산
  const ev = w => (sh(w) * sL + (1 - sh(w)) * sH) * 0.05 - (w > 0.5 ? rUnityVal(id, 5) : 0); // 대표 영향력 1 ≈ 지지율 0.05%p
  const w = ev(0.7) >= ev(0.3) ? 0.7 : 0.3;
  if (w > 0.5) party(id).unity -= 5;
  const share = clamp(sh(w) + gauss() * 0.04, 0.05, 0.95), mud = party(id).unity < 40, close = Math.abs(share - 0.5) < 0.12 && party(id).unity >= 50;
  if (close) party(id).fame += 3; if (mud) party(id).rw -= 1;
  const tone = mud ? ' 진흙탕 경선 비판' : close ? ' 접전 끝 흥행' : '';
  if (share >= 0.5) { rNews(id, `전당대회 ${w > 0.5 ? '당원 투표' : '여론조사'} 중심 경선… ${L_.name} 대표 ${formatPercent(share)}로 연임.${tone}`); party(id).unity = clamp(party(id).unity + (close ? 3 : 0), 0, 100); return; }

  // 대표 교체: 이긴 계파가 주류, 옛 주류는 비주류. 새 대표 인지도가 당 인지도에 반영
  const hf = h.fac;
  rmps(id).forEach(f => { if (f.fac === 0) f.fac = 2; else if (f.fac === hf) f.fac = 0; });
  L_.loy = 30; h.fac = 0; h.loy = 90; unseat(L_); seat(h, id, 'lead'); x.out = null;
  party(id).fame = clamp(party(id).fame + (h.fame - L_.fame) * 0.3, 5, 95); party(id).unity = Math.max(party(id).unity, 60);
  rNews(id, `전당대회 이변… ${FACS[hf]} ${h.name} 의원 ${formatPercent(1 - share)}로 새 대표 선출, ${L_.name} 대표 낙선.${tone}`);
}

// 분당: 비주류 의원 중 충성이 낮은 쪽(대개 다수)이 수장과 함께 탈당. 지역구는 무소속으로 직 유지, 비례는 물러나고 승계. 남은 당은 다시 뭉침
function splitParty() {
  const h = facHead(2); if (!h) return;
  const xs = poolList().filter(p => p.fac === 2 && isMP(p) && (p === h || p.loy < 60));
  // 우리에게서 갈라져 나온 당이 원내에 남아 있으면 그 당으로 합류, 없으면 새 당(못 만들면 무소속)
  let to = TR_IDS.find(id => party(id).from === 'P' && seatTotal(id) > 0) || null; const fresh = !to;
  if (fresh) to = newParty('P', h.fame, 0.3);
  xs.forEach(p => { p.met = 1; leaveParty(p, true, to || 'O'); });
  party('P').unity = 60; party('P').splitT = Clock.day;
  const t = `분당: ${h.name} 의원 등 비주류 ${xs.length}명이 탈당해 ${!to ? '무소속이 됐습니다' : fresh ? `새 당 ${party(to).name}을(를) 만들었습니다` : `${party(to).name}에 합류했습니다`}.`;
  addLog(t, 'bad'); ScreenRequests.toast(t, 'bad', '분당'); PlayerStanding.trust -= 3; PlayerStanding.fame += 2;
}

// 대표 교체: 이긴 수장이 대표, 그 계파가 주류가 되고 옛 주류는 비주류로. 옛 대표는 상임고문으로 인재풀에 남음. 당직은 새로 정함
function leaderSwap(h) {
  const old = leader(), hf = h.fac;
  poolList().forEach(p => { if (p.fac === 0) p.fac = 2; else if (p.fac === hf) p.fac = 0; });
  unseat(old); seat(old, 'P', 'adv'); if (old.job === '당 대표') old.job = '전 당 대표'; old.loy = 30; seat(h, 'P', 'lead'); h.fac = 0; h.loy = 90;
  clearPosts('P'); party('P').unity = Math.max(party('P').unity, 60);
}

// 본부 '당내 정치 · 지도부 & 당직' 카드(시안): 결속 | 계파 분포·수장 → 주요 당직 3칸 → 요주의 인물 → 계파와 약속
const FAC_C = ['var(--primary2)', 'var(--ok)', 'var(--warn)']; // 주류 | 소장파 | 비주류
const loyBar = p => `<div class="fac-loy"><span>${loyAvgOf(p) ? '계파 충성' : '충성'}</span>${new Bar(loyShow(p), 'var(--loyal)')}<b class="num">${loyShow(p)}</b></div>`;
const loySeg = () => `<span class="seg" role="group" aria-label="충성도 표시 방식">${[[0, '개인 충성'], [1, '계파 평균']].map(([v, t]) => `<button type="button" data-loyavg="${v}" aria-pressed="${!!Sound.set.loyAvg === !!v}">${t}</button>`).join('')}</span>`;
const hqFace = (p, n) => `<button class="facebtn" data-pinfo="p${p.id}" aria-label="${escapeHtml(p.name)} 정보 보기" title="인물 정보">${face(p, party('P').color, n)}</button>`;

function facCard() {
  poolList().forEach(facInit); // 방금 들어온 의원(분당 흡수 등)은 달 정산 전까지 계파가 없어 'undefined'로 보이므로 먼저 정함
  const mps = poolList().filter(isMP), cnt = f => mps.filter(p => p.fac === f).length, tot = Math.max(1, mps.length), u = Math.round(party('P').unity);
  const [st, sc, sub, th] = u >= 50 ? ['안정', 'ok', '이탈표 위험 낮음', '50↑'] : u >= 30 ? ['이탈표 위험', 'warn', '우리 법안 표결에 이탈표', '30~49'] : [difficulty().split ? '분당 위험' : '크게 흔들림', 'bad', difficulty().split ? (u < 15 ? '분당 임박' : '집단 탈당 위협') : '공개 비판 잇따름', '30↓'];
  const opt = k => poolList().filter(p => postOk(k, p)).sort((a, b) => b.skill - a.skill).map(p => `<option value="${p.id}">${escapeHtml(p.name)} | ${FACS[p.fac]} | 역량 ${p.skill}</option>`).join('');
  const heads = [leader(), facHead(1), facHead(2)].filter(Boolean), posts = POSTS.filter(([k]) => postOf(k));

  const post = ([k, n, d]) => { const p = postOf(k), o = !p && opt(k), on = k === 'sup' && p?.fac;
    const tag = !p ? '<span class="pill gold">공석</span>' : k === 'sup' ? (on ? '<span class="pill ok">결속↑ 적용</span>' : '<span class="pill">주류 배정</span>') : `<span class="pill">역량 <b class="num">${p.skill}</b></span>`;
    return `<div class="hq-post${p ? '' : ' vacant'}"><div class="pty-row"><b>${n}</b>${tag}</div><div class="hq-pb">${p
      ? `<div class="who">${hqFace(p, 64)}<div><b class="hq-nm">${escapeHtml(p.name)}</b><div class="small muted">${FACS[p.fac]} | 역량 ${p.skill}</div></div></div>${loyBar(p)}<div class="hq-note${on ? ' on' : ''}">${on ? `${FACS[p.fac]} 배정 중 | 매달 결속 상승` : d}</div><button class="btn danger" data-post="${k}">해임</button>`
      : `<select data-postsel="${k}" aria-label="${n}에 앉힐 사람">${o || '<option value="">맡길 사람 없음</option>'}</select><div class="hq-note">${d}</div><button class="btn pri" data-post="${k}" ${o ? '' : 'disabled'}>${n} 임명</button>`}</div></div>`; };

  const promise = t => `<div class="hq-pledge"><b>${t}</b><span class="pill gold">이행 대기</span></div>`;

  return `<div class="card" id="facCard"><h2>당내 정치 · 지도부 & 당직<span class="pill ${sc}">결속 ${st}</span><span class="hq-hr">${loySeg()}<span class="pill">의원 <b class="num">${mps.length}</b>명</span><button class="btn sm danger" data-disc ${discWhy() ? 'disabled' : ''} title="결속↑ | 당원·충성↓${discWhy() ? ` (${discWhy()})` : ''}">비주류 징계</button></span></h2>
    <div class="hq-fac"><div class="ppan hq-uni"><div class="pty-row"><span class="muted">당내 결속</span><b class="${sc}">${th} ${st}</b></div><div class="hq-uv"><b class="num ${sc}">${u}</b><span class="muted">/ 100 | ${sub}</span></div>${new Bar(u, u >= 50 ? 'var(--ok)' : u >= 30 ? 'var(--accent)' : 'var(--danger)')}</div>
      <div class="ppan hq-dist"><div class="pty-row"><span class="muted">계파 분포 · 수장 (면담하면 계파에 퍼짐)</span><span class="small">${FACS.map((n, f) => `${n} <b class="num">${cnt(f)}</b>`).join(' | ')}</span></div>
        <div class="fac-dist" role="img" aria-label="${FACS.map((n, f) => `${n} ${cnt(f)}명`).join(', ')}">${[0, 1, 2].map(f => `<i style="width:${cnt(f) / tot * 100}%;background:${FAC_C[f]}"></i>`).join('')}</div>
        <div class="hq-heads">${heads.map(p => `<button class="hq-head" data-pinfo="p${p.id}" title="인물 정보 | 당내 면담">${face(p, party('P').color, 36)}<span><b>${escapeHtml(p.name)}</b><span class="small muted">${FACS[p.fac]} | ${loyAvgOf(p) ? '계파 충성' : '충성'} ${loyShow(p)}</span></span></button>`).join('')}</div></div></div>
    <div class="hq-sh"><b>주요 당직 (${posts.length} / ${POSTS.length} 임명)</b><span class="small muted">비주류·소장파와 당직을 나누면 매달 결속이 오릅니다</span></div>
    <div class="hq-posts fac-posts">${POSTS.map(post).join('')}</div>
    ${watchCard()}
    ${(GameState.current.pledges || []).filter(alive).map(p => promise(`계파와 약속 | 다음 총선에서 ${escapeHtml(p.name)} 공천 보장`)).join('')}
    ${GameState.current.demand ? promise(`계파와 약속 | ${fdate(GameState.current.demand.until)}까지 ${ISSUES.find(i => i.k === GameState.current.demand.i).n} 정책 발표`) : ''}</div>`;
}

// 본부 '요주의 인물': 계파 수장은 늘(당이 흔들릴 때 판을 쥔 사람), 그 밖엔 지금 손보지 않으면 탈이 날 의원. 위험한 순으로 최대 6명
function watchCard() {
  const posts = POSTS.map(([k]) => postOf(k)).filter(Boolean), ch = facHead(2) || facHead(1), mps = poolList().filter(p => !p.leader && isMP(p) && p.fac != null);
  const big = [...mps].sort((a, b) => sway(b) - sway(a))[Math.floor(mps.length / 4)]; // 영향력 상위 25% 기준

  const xs = mps.map(p => {
    const head = p.fac && facHead(p.fac) === p, why = [];
    if (head) why.push(`${FACS[p.fac]} 수장`);
    if (p === ch && GameState.current.conv != null) why.push('전당대회 도전 예상');
    const risk = loyRisk(p);
    if (risk) why.push('이탈표·탈당 위험');
    else if (p.loy < RISK) why.push('불만');
    else if (p.fac && p.loy < 50 && big && sway(p) >= sway(big)) why.push('영향력 큰 불만 세력');
    if (posts.includes(p) && p.loy < 45) why.push('당직자 불만');
    return { p, why, head, risk, r: (head ? 60 : 0) + 100 - p.loy + p.fame * 0.3 };
  }).filter(x => x.why.length).sort((a, b) => b.r - a.r).slice(0, 6);

  return `<section id="watchCard"><div class="hq-sh"><b>요주의 인물 (${xs.length}명)</b><span class="small muted">얼굴을 누르면 프로필에서 당내 면담을 진행할 수 있습니다</span></div>${xs.length
    ? `<ul class="hq-watch">${xs.map(({ p, why, risk }) => `<li${risk ? ' class="bad"' : ''}><div class="who">${hqFace(p, 44)}<div><b>${escapeHtml(p.name)}</b><div class="small muted">${FACS[p.fac]} | ${loyAvgOf(p) ? '계파 충성' : '충성'} <b class="num${risk ? ' bad' : ''}">${loyShow(p)}</b></div></div></div><div class="hq-tags">${why.map(w => `<span class="pill ${/위험/.test(w) ? 'bad' : 'gold'}">${w}</span>`).join('')}</div></li>`).join('')}</ul>`
    : '<p class="empty">아직 계파를 이끄는 수장이나 불만 세력이 없습니다.</p>'}</section>`;
}

// 무난해 보이는 대안도 늘 통하진 않음. 대표 역량이 높을수록 잘 풀림
const luck = p => random() < Logic.okP(clamp(p + (player().skill - 55) / 200, 0.1, 0.92), difficulty().fail);

// 정계 활동으로 개인 인지도가 오름(높을수록 덜 오름). act = 마지막 활동일(반년 넘게 없으면 fameDrift가 깎음)
const pFame = (p, g) => { p.fame = clamp(p.fame + g * (1 - p.fame / 100), 0, 100); p.act = Clock.day; };

// 당 대표가 직접 나선 활동: 대표 개인 인지도도 오름
const leadFame = g => pFame(player(), g);

// 매달: 직책·출마 중인 사람은 g만큼 오르고, 활동 없이 180일이 지나면 매달 3%씩 잊힘(최저 1)
const FAME_POS = { gov: 1.5, min: 1, d: 1, pr: 1, cand: 2 };
const roleG = p => p.pos === 'pres' ? 4 : p.pos === 'gov' ? 1.5 : isMP(p) ? 1 : 0; // 전직 대통령은 0
const candIds = () => new Set(Calendar.camps().flatMap(c => Election.mine(c)).concat(Calendar.byes().map(b => ByElection.mine(b)).filter(Boolean)).filter(Boolean).map(x => x.person?.id).filter(id => id != null));

function fameDrift() {
  const cand = candIds();
  const step = (p, g) => { if (g) pFame(p, g); else if (Clock.day - (p.act ??= Clock.day) > 180) p.fame = Math.max(1, p.fame * 0.97); };
  for (const p of poolList()) step(p, Math.max(roleG(p), p.leader ? 1 : 0, cand.has(p.id) || presidency.postOf(p) ? 2 : 0));
  for (const f of figList()) step(f, FAME_POS[f.pos] || 0);
  for (const m of outList()) if (outK(m).ret || outK(m).g) step(m, outK(m).ret ? 0 : outK(m).g); // '전 ○○'은 물러난 사람. 시민사회·노동계·유튜버는 정계 밖 이름값이라 그대로
}

