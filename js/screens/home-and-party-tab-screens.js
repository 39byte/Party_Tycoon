'use strict';

function pHome() {
  const ourParty = party('P');
  let top;

  if (GameState.current.phase === 'prep') {
    const ok = chaptersOk(), left = LAW.prepDays - Clock.day;
    top = `<div class="card"><h2>창당 진행 상황</h2>
      <div class="sloganrow">${ourParty.slogan ? `<p class="muted">"${escapeHtml(ourParty.slogan)}"</p>` : ''}<button class="ib" data-partyedit aria-label="당 정보 변경" title="당 정보 변경">${icon('i-pencil')}</button></div>
      <div class="leader">${face(player(), ourParty.color, 64)}<div><b style="font-size:17px">${escapeHtml(player().name)}</b> <span class="pill">창당준비위원장</span><div class="small muted">${escapeHtml(ourParty.name)} | ${IDEO[ourParty.ideo]} | 발기인 ${LAW.founders}명</div></div></div><ul class="check">
      <li><span class="st done">✓</span><div><b>중앙당창당준비위원회 결성 신고</b><div class="small muted">발기인 200명 이상 (정당법 제6조)</div></div></li>
      <li><span class="st ${ok >= 5 ? 'done' : ''}">${ok >= 5 ? '✓' : ok}</span><div><b>시·도당 5곳 이상 창당</b> <span class="pill">${ok}/5</span><div class="small muted">각 시·도당 당원 1,000명 이상 (정당법 제17조·제18조). '조직·지역' 탭에서 당원을 모집하고 창당대회를 여세요.</div></div></li>
      <li><span class="st">3</span><div><b>중앙선관위에 정당 등록 신청</b><div class="small ${left < 45 ? 'bad' : 'muted'}">기한까지 ${Math.max(0, left)}일 (결성신고 후 6개월, 정당법 제8조)</div><button class="btn pri" id="regParty" style="margin-top:6px" ${ok < 5 || GameState.current.over ? 'disabled' : ''}>등록 신청</button></div></li></ul></div>`;
  } else {
    // 본부(시안): 당 이름·지지층 띠 | 지표 5칸 | 오른쪽 당 대표 프로필(두 줄 높이)
    const L_ = player(), ruling = presidency.ruling(), t = GameState.current.pub.tier.nat.P;
    const tile = (k, big, unit, go) => `<${go ? `button data-go="${go}" title="${TABS.find(x => x[0] === go)[1]} 탭으로"` : 'div'} class="ptile"><span class="muted small">${k}</span><b class="big num">${big}${unit ? `<small>${unit}</small>` : ''}</b></${go ? 'button' : 'div'}>`;
    const warn = [GameState.current.grace != null && `시·도당 요건 미달: ${fdate(GameState.current.grace)}까지 회복해야 합니다`, Clock.day - GameState.current.lastPart > 3 * 365 && `등록취소 경고: 최근 4년간 선거 미참여 | ${fdate(GameState.current.lastPart + 4 * 365)}까지 국회의원선거나 지방선거에 후보를 내야 합니다 (정당법 제44조)`].filter(Boolean);

    top = `<div class="card hq" style="--pc:${ourParty.color}"><h2>중앙당 본부<span class="pill blue">${IDEO[ourParty.ideo]}</span><span class="pill ${ruling ? 'ok' : ''}">${ruling ? '집권 여당' : '야당'}</span><span class="hq-hr"><span class="pill">등록일 ${fdate(GameState.current.regDay)}</span><button class="btn sm" data-partyedit>당 정보 변경</button></span></h2>
      <div class="hq-top"><div class="hq-main"><div class="hq-id"><div class="hq-name">${SHIELD}<div><div class="hq-pn"><b>${escapeHtml(ourParty.name)}</b><span class="pill gold">지지율 <b class="num">${GameState.current.pub.P.toFixed(1)}%</b></span></div>${ourParty.slogan ? `<div class="muted">"${escapeHtml(ourParty.slogan)}"</div>` : ''}</div></div></div>
        <div class="ptiles">${tile('인지도', PlayerStanding.fame.toFixed(1))}${tile('신뢰도', PlayerStanding.trust.toFixed(1))}${tile('시·도당', chaptersOk(), '곳')}${tile('국회 의석', seatTotal('P'), '석', 'office')}${tile('광역단체장', govCount('P'), '곳', 'admin')}</div>
        ${t ? `<div class="ppan hq-tier"><div class="pty-row"><span class="muted">우리 당 지지층 (%)</span><span class="hq-tlg small">${Logic.TIERS.map((n, i) => `<span><i style="background:${TIER_PIE[i]}"></i>${n} <b class="num">${Math.round(t[i] * 100)}%</b></span>`).join('')}</span></div>${tierBar('P')}</div>` : ''}
        ${warn.map(w => `<p class="small bad" style="margin:0">${w}</p>`).join('')}</div>
      <div class="ppan hq-lead"><div class="who"><button class="facebtn" data-pinfo="p${L_.id}" aria-label="${escapeHtml(L_.name)} 정보 보기" title="인물 정보">${face(L_, ourParty.color, 88)}</button><div><div class="hq-ln"><b>${escapeHtml(L_.name)}</b><span class="pill gold">당 대표</span></div><div class="small muted">${L_.age}세 | ${escapeHtml(homeTxt(L_))}</div></div></div>
        ${statBars({ ...L_, leader: true, loy: L_.loy ?? 100 }, false, true, sway(L_))}</div></div></div>`; // 계파가 생기기 전 대표 충성은 100으로 봄
  }

  const ups = [...SCHED.filter(e => e.day >= Clock.day && !GameState.current.done[e.key]), ...Calendar.byes().map(b => ({ day: b.day, name: ByElection.label(b) + ByElection.suffix(b), bye: 1 }))].sort((x, y) => x.day - y.day).slice(0, 3);
  const elec = `<div class="card"><h2>다가오는 선거<span class="pill" style="margin-left:auto" title="게임에서는 실제보다 빠르게 총선·지방선거·대선이 각각 2년마다(대선은 단임) 열리고, 세 선거가 약 8개월 간격으로 돌아가며 열립니다. 선거일은 수요일입니다(공직선거법 제34조).">일정</span></h2>
    <ul class="hq-els">${ups.map((e, i) => `<li${i ? '' : ' class="next"'}><div><b>${escapeHtml(e.name)}</b><span class="small muted">${fdate(e.day)}${!e.bye && Calendar.camp(e.key) ? ' | 공천 진행 중' : ''}</span></div><b class="hq-dd num">D-${e.day - Clock.day}</b></li>`).join('')}</ul></div>`;
  const news = `<div class="card"><h2>이번 주 뉴스<button class="btn sm" data-go="log" style="margin-left:auto" title="민심이 어느 쟁점에 쏠렸는지는 헤드라인으로 짐작하세요. 맞힌 분야로 정책을 발표하면 반응이 뜨겁습니다.">언론 보기</button></h2>
    ${press.heads().length ? `<ul class="hq-news">${press.heads().map(n => `<li><span class="pill blue">${escapeHtml(n.s)}</span><b>${escapeHtml(n.h)}</b></li>`).join('')}</ul>` : '<p class="empty">아직 뉴스가 없습니다.</p>'}</div>`;

  // 위: 본부 한 줄 | 아래 왼쪽: 당내 정치(계파가 없으면 뉴스), 오른쪽: 선거·뉴스. 좁은 화면에선 한 줄
  const fac = unityOn();
  return `<div class="grid home hqg">${top}<div class="stack">${fac ? facCard() : news}</div><div class="stack">${elec}${fac ? news : ''}</div></div>`;
}

// 정당 탭: 정당별 현황·지지율 추이 한 카드. 위 의석 분포 띠 | 좌 정당 목록 | 우 고른 정당 상세(지표 4칸, 여론 분포, 고른 당을 강조한 지지율 추이). 인물 명부는 교섭 탭 아래
const TIER_PIE = TIER_C.map((c, i) => i === 2 ? 'var(--border)' : c); // 중립은 빈칸 대신 회색

// 여론 분포: 5계층 도넛(가운데 긍정·부정 중 우세한 쪽) + 계층별 막대
const tierDist = id => { const t = GameState.current.pub.tier.nat[id]; if (!t) return '<p class="empty">여론 조사 결과가 아직 없습니다.</p>';
  const p = x => Math.round(x * 100), pos = p(t[0] + t[1]), neg = p(t[3] + t[4]), ng = neg > pos, mx = Math.max(...t);
  let a = 0; const stops = t.map((x, i) => `${TIER_PIE[i]} ${(a * 100).toFixed(1)}% ${((a += x) * 100).toFixed(1)}%`).join(',');
  return `<div class="tdist"><div class="donut" role="img" aria-label="지지층 ${Logic.TIERS.map((n, i) => `${n} ${p(t[i])}%`).join(', ')}" style="background:conic-gradient(${stops})"><span><b class="${ng ? 'neg' : 'pos'}">${ng ? '부정' : '긍정'} 우세</b><b class="num dv ${ng ? 'neg' : 'pos'}">${ng ? neg : pos}%</b><b class="${ng ? 'pos' : 'neg'}">${ng ? '긍정' : '부정'} ${ng ? pos : neg}%</b></span></div>
    <ul class="tlist" aria-hidden="true">${t.map((x, i) => `<li><span><i style="background:${TIER_PIE[i]}"></i>${Logic.TIERS[i]}</span>${new Bar(x / mx * 90, TIER_PIE[i])}<b class="num">${p(x)}%</b></li>`).join('')}</ul></div>`; };

const SHIELD = '<svg class="shield" viewBox="0 0 20 22" aria-hidden="true"><path d="M2 2h16v10c0 5-4 8-8 9-4-1-8-4-8-9z"/></svg>';
const IDEO_C = { '진보': 'var(--accent)', '보수': 'var(--danger)', '중도': 'var(--muted)' };
const ideoN = id => IDEO[id === 'P' ? party('P').ideo : Math.round(party(id).ideo)];

// 국회 의석 분포 띠: 목록 순서대로, 과반선 표시
const seatStrip = ids => { const n = assembly.size(); if (!n) return '';
  const all = [...ids, 'O'].filter(id => GameState.current.parties[id] && seatTotal(id) > 0), need = assembly.passNeed();
  return `<div class="seatstrip"><div class="pty-row"><span class="small">국회 의석 분포 <b class="num">총 ${n}석</b> | 과반 ${need}석</span><span class="sslg small">${all.map(id => `<span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))} <b class="num">${seatTotal(id)}</b></span>`).join('')}</span></div>
    <div class="ssbar" role="img" aria-label="국회 의석 ${all.map(id => `${partyName(id)} ${seatTotal(id)}석`).join(', ')}, 과반 ${need}석">${all.map(id => `<i style="flex:${seatTotal(id)};background:${partyColor(id)}"></i>`).join('')}<b style="left:${need / n * 100}%"></b></div></div>`; };

function pParty() {
  const support = GameState.current.pub, pollBlackout = pollBanned(), isRegPhase = GameState.current.phase === 'reg', star = k => GameState.current.watch[k] ? 0 : 1;
  const ids = ['P', ...[...TR_IDS].sort((x, y) => star('neg:' + x) - star('neg:' + y))], sel = ids.includes(ptySel) ? ptySel : 'P'; // 우리 당 먼저, 별 켠 당이 앞으로
  const seen = id => !pollBlackout || id === 'P', maxSupport = Math.max(...ids.filter(seen).map(x => support[x])) * 1.25; // 공표 금지 기간엔 다른 당 지지율 숨김

  const tile = id => { const me = id === 'P', on = id === sel, gov = presidency.party === id, pact = !me && GameState.current.pacts[id] > Clock.day, r = me ? 0 : party(id).rel;
    return `<li><button class="ptytile${on ? ' on' : ''}${me ? ' me' : ''}${gov ? ' ruling' : pact ? ' allied' : ''}" data-ptysel="${id}" aria-pressed="${on}" style="--pc:${partyColor(id)}">
      <span class="pt1">${SHIELD}<b>${escapeHtml(partyName(id))}</b>${GameState.current.watch['neg:' + id] ? ' <span class="gold" title="관심 정당">★</span>' : ''}<b class="num pq">${seen(id) ? support[id].toFixed(1) + '%' : '-'}</b></span>
      <span class="pt2"><span class="muted">${ideoN(id)} | 의석 ${seatTotal(id)}</span>${me ? (gov ? '<b class="gold">집권 여당</b>' : '') : `<b class="${r >= 20 ? 'pos-ok' : r <= -20 ? 'neg' : ''}">${REL_N(r)}</b>`}</span>
      ${new Bar(seen(id) ? support[id] / maxSupport * 100 : null, partyColor(id))}</button></li>`; };

  const detail = id => { const me = id === 'P', gov = presidency.party === id, pact = !me && GameState.current.pacts[id] > Clock.day, ideo = ideoN(id);
    const fame = me ? PlayerStanding.fame : party(id).fame, tr = trAvg(id), r = me ? 0 : party(id).rel, un = !me && isMajorRival(id) ? Math.round(party(id).unity ?? 70) : null;
    const n = assembly.size(), st = seatTotal(id), gc = govCount(id), sRank = 1 + ['P', ...TR_IDS].filter(x => seatTotal(x) > st).length;
    const prev = GameState.current.hist.at(-2)?.[id], dq = seen(id) && prev != null ? +(+support[id].toFixed(1) - prev).toFixed(1) : null, qRank = 1 + ['P', ...TR_IDS].filter(x => support[x] > support[id]).length;

    // go: 누르면 그 탭으로(의석 → 국회, 광역단체장 → 지방 정부)
    const box = (k, right, big, sub, cls = '', go = '') => `<${go ? `button data-go="${go}" title="${TABS.find(t => t[0] === go)[1]} 탭으로"` : 'div'} class="ptile${cls}"><div class="pty-row"><span class="muted">${k}</span>${right}</div><b class="big num">${big}</b>${sub}</${go ? 'button' : 'div'}>`;
    const lead = me ? player() : rLead(id), hl = ptyHl && seen(id) ? id : '';

    // 대표 인물 정보 키: 우리 당 인재 p | 다른 당 인물 f | 원외 o (명부에 없으면 이름만)
    const lk = !lead ? '' : lead.box === 'pool' ? 'p' + lead.id : figureById(lead) ? 'f' + lead.id : outList().some(x => x.id === lead.id) ? 'o' + lead.id : '';

    return `<div class="pty" style="--pc:${partyColor(id)}">
      <div class="pdh">${SHIELD}<div><span class="pname"><b>${escapeHtml(partyName(id))}</b><span class="pill ideo" style="--ic:${IDEO_C[ideo]}">${ideo}</span>${me ? '<span class="pill">우리 당</span>' : ''}${gov ? '<span class="pill">여당</span>' : ''}${pact ? '<span class="pill">법안 공조 중</span>' : ''}${!me && Calendar.camps().some(c => c.ally === id) ? '<span class="pill">선거 연대</span>' : ''}${!me && isRegPhase ? favBtn('neg:' + id, partyName(id)) : ''}</span>
        <span class="muted">${me && gov ? '<b class="gold">집권 여당</b> | ' : ''}대표 ${lk ? `<button class="lnk" data-pinfo="${lk}" title="인물 정보">${escapeHtml(lead.name)}</button>` : `<b style="color:var(--fg)">${escapeHtml(lead?.name || '-')}</b>`}${me || lead?.pos ? '' : ' (원외)'} | ${st ? `원내 제${sRank}당 (의석 비중 <b class="num" style="color:var(--fg)">${(st / n * 100).toFixed(1)}%</b>)` : '원내 의석 없음'}</span></div>${!me && isRegPhase ? negBtn(`data-neg="${id}"`, 'neg:' + id, partyName(id), { pillOut: true, noFav: true }) : ''}</div>
      <div class="ptiles">
        ${box('현재 지지율', dq ? `<b class="num ${dq > 0 ? 'pos-ok' : 'neg'}">${dq > 0 ? '+' : ''}${dq}%p</b>` : '', seen(id) ? `${support[id].toFixed(1)}<small>%</small>` : '-', `<span class="small muted">${!seen(id) ? '여론조사 공표 금지 기간' : pollBlackout ? '우리 당 내부조사' : `지지율 ${qRank}위 (무당층 ${support.U.toFixed(1)}%)`}</span>`)}
        ${box('국회 의석', `<span class="small muted">${n}석 중</span>`, `${st}<small>석</small>`, `<span class="small muted">${st >= 20 ? '교섭단체' : '비교섭단체'}</span>`, '', 'office')}
        ${box('광역단체장', `<span class="small muted">${regionList.length}곳 중</span>`, `${gc}<small>곳</small>`, `<span class="small muted">지방 권력 점유 ${(gc / regionList.length * 100).toFixed(1)}%</span>`, '', 'admin')}
        ${me ? box('당원', '', `${formatNumber(totalMembers())}<small>명</small>`, `<span class="small muted">국고보조금은 재정 탭</span>`)
          : box('우리와 관계', un != null ? `<span class="pill small${un < 50 ? ' bad' : ''}">당내 결속 ${un}</span>` : '', `<span class="${r >= 20 ? 'pos-ok' : r <= -20 ? 'neg' : ''}">${REL_N(r)}</span>`, Bar.rel(r), r >= 20 ? ' good' : r <= -20 ? ' bad' : '')}
      </div>
      <div class="pdpan">
        <section class="ppan"><div class="pty-row"><b>${escapeHtml(partyName(id))} 여론 분포</b>${GameState.current.pub.tier.nat[id] ? `<span class="small"><b class="pos">긍정 <span class="num">${Math.round((GameState.current.pub.tier.nat[id][0] + GameState.current.pub.tier.nat[id][1]) * 100)}%</span></b> | <b class="neg">부정 <span class="num">${Math.round((GameState.current.pub.tier.nat[id][3] + GameState.current.pub.tier.nat[id][4]) * 100)}%</span></b></span>` : ''}</div>${tierDist(id)}
          <div class="pty-ft"><div><div class="pty-row"><span class="muted">인지도</span><b class="num">${fame.toFixed(1)}</b></div>${new Bar(fame, 'var(--accent)')}</div><div><div class="pty-row"><span class="muted">신뢰도</span><b class="num">${tr.toFixed(1)}</b></div>${new Bar(tr, 'var(--warn)')}</div></div></section>
        <section class="ppan ptychart"><div class="pty-row"><b>정당 지지율 추이 (주별)</b>${seen(id) ? `<span class="seg" role="group" aria-label="곡선 강조"><button data-ptyhl="1" aria-pressed="${ptyHl}">${escapeHtml(partyName(id))} 강조</button><button data-ptyhl="" aria-pressed="${!ptyHl}">전체 동일</button></span>` : ''}</div>
          ${pollBlackout ? '<p class="small warn" style="margin:0">선거일 전 6일부터 여론조사 공표 금지 기간입니다(공직선거법 제108조). 우리 당 내부조사만 표시합니다.</p>' : ''}
          <div data-zc="poll" data-ban="${pollBlackout ? 1 : ''}" data-hl="${hl}" title="휠·두 손가락으로 확대·축소 | 끌어서 이동 | 두 번 눌러 처음으로">${pollChart(pollBlackout, hl)}</div>
          <div class="plg small">${['P', ...TR_IDS].filter(seen).map(x => `<span${x === id ? ' style="font-weight:800"' : ''}><i style="background:${partyColor(x)}"></i>${escapeHtml(partyName(x))} <b class="num">${support[x].toFixed(1)}%</b></span>`).join('')}${pollBlackout ? '' : `<span class="muted">무당 ${support.U.toFixed(1)}%</span>`}<span class="muted">매주 ${formatNumber(POLL_N)}명 | ±${pubErr(50, POLL_N).toFixed(1)}%p</span></div></section>
      </div></div>`; };

  return `<div class="stack">
    <div class="card ptycard"><h2 style="display:flex;align-items:center;flex-wrap:wrap;gap:8px">정당별 현황 · 지지율 추이 <span class="small muted" style="font-weight:500">정당을 고르면 상세 지표와 지지율 곡선이 함께 강조됩니다</span><span class="tlg small" aria-hidden="true">${Logic.TIERS.map((n, i) => `<span><i style="background:${TIER_PIE[i]}"></i>${n}</span>`).join('')}</span></h2>${isRegPhase && (left || GameState.current.ap < 1) ? `<p class="small warn">${left ? '턴 진행 중에는' : '행동력이 남지 않아 이번 턴에는'} 교섭할 수 없습니다.</p>` : ''}${seatStrip(ids)}
      <div class="ptygrid"><ul class="ptylist" aria-label="정당 목록">${ids.map(tile).join('')}</ul>
      ${detail(sel)}</div>
      <p class="tip">왼쪽 목록에서 정당을 고르면 오른쪽에 자세한 정보가 나옵니다. ${isRegPhase ? `교섭 버튼으로 회동·법안 공조를 제안합니다(협상가: ${escapeHtml(player().name)} 대표, 역량 ${player().skill}). 결과는 대표 역량, 노선 차이, 그동안의 관계에 따라 달라집니다. 별을 켠 정당은 앞으로 오고, 다시 교섭할 수 있게 되면 메뉴의 '정당' 옆에 숫자로 알려 줍니다.` : '정식 정당으로 등록하면 다른 정당과 교섭할 수 있습니다.'}</p></div>
  </div>`;
}

// 인물 명부: 프로필이 있는 다른 사람들(다른 당 의원·광역단체장·공천 후보·원외 인사). 누르면 인물 정보
let dirCat = 'mp', dirMode = 'mp', dirPar = '', dirPage = 0, dirQ = '', resCat = 'pres';
const DIR_CAT = [['mp', '국회의원'], ['gov', '광역단체장'], ['min', '장관'], ['cand', '공천 후보'], ['out', '재야인사']], DIR_PER = 24;

// 명단 관리 팝업: 필터·쪽 넘김은 팝업 안에서 다시 그림
function openDir() {
  openModal({ title: '교섭 인물 추가·제거', wide: true, html: `<div class="dircard">${dirCard()}</div>`, buttons: [{ t: '닫기', pri: true }], onOpen: m => {
    const again = () => { Sound.sfx('click'); openDir(); };
    m.querySelectorAll('[data-dircat]').forEach(b => b.onclick = () => { dirCat = b.dataset.dircat; dirPage = 0; again(); });
    m.querySelectorAll('[data-dirpar]').forEach(b => b.onclick = () => { dirPar = b.dataset.dirpar; dirPage = 0; again(); });
    const bind = () => { m.querySelectorAll('[data-dpage]').forEach(b => b.onclick = () => { dirPage = +b.dataset.dpage; again(); });
      m.querySelectorAll('[data-pinfo]').forEach(b => b.onclick = () => { Sound.sfx('click'); personInfo(b.dataset.pinfo); }); };
    bind();

    // 검색: 결과 부분만 다시 그려 입력창(한글 조합 중)을 건드리지 않음
    const qi = m.querySelector('[data-dirq]'), go = () => { dirQ = qi.value; dirPage = 0; const [xs, html] = dirRes(); m.querySelector('.dirres').innerHTML = html; m.querySelector('.dircnt').textContent = `${xs.length}명`; bind(); };
    qi.oninput = e => { if (!e.isComposing) go(); }; qi.addEventListener('compositionend', go);
    if (dirQ) { qi.focus(); qi.setSelectionRange(dirQ.length, dirQ.length); }
  } });
}

// 검색어가 있으면 분류와 상관없이 이 쪽(정계 인사/재야인사) 전체에서 이름·소속·지역으로 찾음
function dirRes() {
  const ri = k => regionList.findIndex(r => r.k === k), po = [...TR_IDS, 'O'], cats = DIR_CAT.filter(([k]) => (k === 'out') === (dirMode === 'out')), q = dirQ.trim();

  const rows = c => c === 'out' ? outList().map(m => ({ key: 'o' + m.id, p: m, party: m.party || 'O', k: m.k, sub: `${m.party ? party(m.party).name : '무당적'} | ${m.title}`, neg: !!m.neg }))
    : [...figList().filter(f => c === 'mp' ? f.pos === 'd' || f.pos === 'pr' : f.pos === c).map(f => {
      const mp = !!f.neg; // 교섭 명단 의원이면 친분·대화 내역까지
      return { key: (mp ? 'm' : 'f') + f.id, p: f, party: f.party, k: f.k, sub: `${figParty(f)} | ${f.pos === 'pr' ? '비례대표' : f.pos === 'gov' ? region(f).title : f.pos === 'min' ? cabN(f) : region(f).n}`, neg: !!mp };
    })];

  const xs = (q ? cats.flatMap(([c]) => rows(c)) : rows(dirCat)).filter(x => (!dirPar || x.party === dirPar) && (!q || x.p.name.includes(q) || x.sub.includes(q)))
    .sort((a, b) => !!b.neg - !!a.neg || po.indexOf(a.party) - po.indexOf(b.party) || ri(a.k) - ri(b.k)); // 교섭 명단 먼저
  const pages = Math.max(1, Math.ceil(xs.length / DIR_PER)); dirPage = Math.min(dirPage, pages - 1);
  return [xs, xs.length ? `<div class="dirl">${xs.slice(dirPage * DIR_PER, (dirPage + 1) * DIR_PER).map(x => `<button class="dirp" data-pinfo="${x.key}">${face(x.p, party(x.party).faceColor, 36)}<span><b>${escapeHtml(x.p.name)}${x.neg ? ' <span class="pill">교섭</span>' : ''}</b><span class="small muted">${escapeHtml(x.sub)}</span></span></button>`).join('')}</div>
      ${pages > 1 ? pager(dirPage, pages, 'dpage', '명부 쪽 이동') : ''}` : `<p class="empty">${q ? `'${escapeHtml(q)}'에 맞는 인물이 없습니다.` : dirCat === 'cand' ? '지금은 공천 기간이 아니거나 아직 발표된 후보가 없습니다.' : '해당하는 인물이 없습니다.'}</p>`];
}

function dirCard() {
  const po = [...TR_IDS, 'O'], cats = DIR_CAT.filter(([k]) => (k === 'out') === (dirMode === 'out')); // 정계 인사 쪽은 재야인사를, 재야인사 쪽은 그 밖을 뺌
  if (!cats.some(([k]) => k === dirCat)) dirCat = cats[0][0];
  const [xs, res] = dirRes(), chip = (at, v, n, on) => `<button class="btn${on ? ' pri' : ''}" data-${at}="${v}" aria-pressed="${on}">${n}</button>`;
  return `<h2>인물 명부 <span class="pill dircnt">${xs.length}명</span></h2>
    <label class="psearch" style="margin-bottom:8px">인물 검색 <input type="search" data-dirq value="${escapeHtml(dirQ)}" placeholder="이름·소속·지역" autocomplete="off"></label>
    ${cats.length > 1 ? `<div class="filters chips" role="group" aria-label="인물 분류">${cats.map(([k, n]) => chip('dircat', k, n, dirCat === k)).join('')}</div>` : ''}
    <div class="filters chips" role="group" aria-label="정당">${chip('dirpar', '', '전체', !dirPar)}${po.map(id => chip('dirpar', id, id === 'O' ? (dirCat === 'out' ? '무소속·무당적' : '무소속') : escapeHtml(partyName(id)), dirPar === id)).join('')}</div>
    <div class="dirres">${res}</div>
    <p class="tip">이름을 누르면 출신·능력치·전과·보도된 의혹을 볼 수 있습니다. 지역구 의원과 원외 인사는 그 창에서 교섭 명단에 넣을 수 있고, 명단에 없는 원외 인사는 3턴마다 새 인물로 바뀝니다. 검색어를 넣으면 분류와 상관없이 찾습니다. 우리 당 사람은 '인재' 탭에 있습니다.</p>`;
}

// 지지율 추이 그래프(정당·국정): 휠·두 손가락으로 확대·축소, 끌어서 이동, 두 번 눌러 처음(최근 12개월)으로. 보는 구간 [a, b](날짜)는 그래프별로 기억
const chartZoom = {}, chartRedraw = { poll: el => el.innerHTML = pollChart(!!el.dataset.ban, el.dataset.hl), appr: () => fitAppr() };
const cvClamp = (a, b, lo, hi) => { const s = Math.min(hi - lo, Math.max(28, b - a)); a = Math.max(lo, Math.min(a, hi - s)); return [a, a + s]; }; // 최소 4주

function cvView(key, lo, hi) { // 맨 오른쪽(최신)을 보던 중이면 새 주가 와도 따라감
  let v = chartZoom[key]; if (!v) return [Math.max(lo, hi - 365), hi];
  if (v[1] >= hi - 7) v = [v[0] + hi - v[1], hi];
  return cvClamp(v[0], v[1], lo, hi);
}

const cvAttr = (key, a, b, lo, hi, pl, pw, H) => [`data-a="${a}" data-b="${b}" data-lo="${lo}" data-hi="${hi}" data-pl="${pl}" data-pw="${pw}"`, `<defs><clipPath id="cv-${key}"><rect x="${pl}" y="0" width="${pw}" height="${H}"/></clipPath></defs>`];
const cvXl = (a, b, X, H, n = 2, fs = 11) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)).map((d, i) => { const t = Logic.dayToDate(Math.round(d)); return `<text x="${X(d)}" y="${H - 6}" text-anchor="${!i ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="${fs}" fill="var(--muted)">${b - a > 120 ? `${t.getUTCFullYear()}.${t.getUTCMonth() + 1}` : `${t.getUTCMonth() + 1}.${t.getUTCDate()}`}</text>`; }).join('');

// 선거일 세로 점선 + '제23대 총선' 같은 짧은 이름. 이름끼리 겹칠 만큼 가까우면(축소했을 때) 이름은 빼고 선만
const ELEC_SHORT = { nat: '총선', gov: '지선', pres: '대선' };

function cvElec(a, b, X, y0, y1, xr, box) { // box: 시안식 금색 점선 + 금색 테두리 이름표
  let last = -1e9;
  return SCHED.filter(e => e.day >= a && e.day <= b).map(e => {
    const x = X(e.day), end = x + 64 > xr, show = x - last >= 64; if (show) last = x;
    const nm = `${(/제\d+[대회]/.exec(e.name) || [''])[0]} ${ELEC_SHORT[e.type]}`;
    const cx = Math.min(Math.max(x, 36), xr - 34);
    if (box) return `<line x1="${x}" x2="${x}" y1="${y0}" y2="${y1}" stroke="var(--warn)" stroke-dasharray="4 3" opacity=".8"/>${show ? `<rect x="${cx - 34}" y="${y0 - 16}" width="68" height="18" rx="4" fill="#1a1708" stroke="var(--warn)"/><text x="${cx}" y="${y0 - 3}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--warn)">${nm}</text>` : ''}`;
    return `<line x1="${x}" x2="${x}" y1="${y0}" y2="${y1}" stroke="var(--muted)" stroke-dasharray="3 3" opacity=".7"/>${show ?`<text x="${end ? x - 3 : x + 3}" y="${y0 + 10}" text-anchor="${end ? 'end' : 'start'}" font-size="10" font-weight="700" fill="var(--muted)" paint-order="stroke" stroke="var(--surface)" stroke-width="3">${(/제\d+[대회]/.exec(e.name) || [''])[0]} ${ELEC_SHORT[e.type]}</text>` : ''}`;
  }).join('');
}

(() => {
  const ps = new Map(); let g0 = null; // 누르고 있는 손가락(포인터)별 시작 위치, 제스처 시작 때 구간
  const info = el => { const s = el.querySelector('svg[data-a]'); if (!s) return null; const r = s.getBoundingClientRect(), d = s.dataset; return { el, r, k: s.viewBox.baseVal.width / r.width, a: +d.a, b: +d.b, pl: +d.pl, pw: +d.pw, lo: +d.lo, hi: +d.hi }; };
  const u = (g, cx) => ((cx - g.r.left) * g.k - g.pl) / g.pw; // 그래프 안 가로 위치(0~1)
  const set = (g, a, b) => { chartZoom[g.el.dataset.zc] = cvClamp(a, b, g.lo, g.hi); chartRedraw[g.el.dataset.zc](g.el); };
  const rebase = el => { g0 = el && info(el); if (g0) g0.pts = [...ps].map(([id, x]) => ({ id, d: g0.a + u(g0, x) * (g0.b - g0.a) })); };

  addEventListener('wheel', e => {
    const el = e.target.closest?.('[data-zc]'), g = el && info(el); if (!g) return; e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const dx = e.deltaX * g.k / g.pw * (g.b - g.a); return set(g, g.a + dx, g.b + dx); }
    const f = Math.exp(e.deltaY * 0.002), c = g.a + u(g, e.clientX) * (g.b - g.a); set(g, c - (c - g.a) * f, c + (g.b - c) * f);
  }, { passive: false });

  addEventListener('pointerdown', e => { const el = e.target.closest?.('[data-zc]'); if (!el || e.button || !info(el)) return; el.setPointerCapture(e.pointerId); ps.set(e.pointerId, e.clientX); rebase(el); });

  addEventListener('pointermove', e => { // 손가락이 누른 날짜를 계속 그 손가락 밑에 둠(1개 = 이동, 2개 = 확대·축소)
    if (!g0 || !ps.has(e.pointerId)) return; ps.set(e.pointerId, e.clientX);
    const [p, q] = g0.pts, up = u(g0, ps.get(p.id)), uq = q && u(g0, ps.get(q.id));
    const s = q && Math.abs(uq - up) > 0.02 ? (q.d - p.d) / (uq - up) : g0.b - g0.a; if (s > 0) set(g0, p.d - up * s, p.d + (1 - up) * s);
  });

  const end = e => { if (!ps.delete(e.pointerId)) return; rebase(ps.size ? g0.el : null); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('dblclick', e => { const el = e.target.closest?.('[data-zc]'); if (el) { delete chartZoom[el.dataset.zc]; chartRedraw[el.dataset.zc](el); } });
})();

function pollChart(ban, hl) { // hl: 강조할 당(그 곡선만 굵게·밑 영역 채움, 나머지는 흐리게)
  const h = GameState.current.hist; // 주별 기록(옛 기록은 월별이라 가로축은 날짜 기준)
  if (h.length < 2) return '<p class="empty">한 주 이상 지나면 추이가 표시됩니다.</p>';
  const ids = ban ? ['P'] : ['B', 'A', ...TR_IDS.slice(2), 'P'];
  if (!ids.includes(hl)) hl = '';

  // 시안: 강조 모드는 글자를 키우고(좁은 viewBox) 오른쪽 이름표 대신 강조 당 끝값만 말풍선으로
  const W = hl ? 480 : 600, H = hl ? 230 : 200, pl = 36, pr = hl ? 58 : 100, pt = hl ? 26 : 10, pb = 24, pw = W - pl - pr, fs = hl ? 12 : 11;
  const lo = h[0].d, hi = h.at(-1).d, [a, b] = cvView('poll', lo, hi), vis = h.filter(x => x.d >= a && x.d <= b), end = vis.at(-1) || h.at(-1);
  const raw = Math.max(10, ...vis.flatMap(x => ids.map(id => x[id] || 0))) * 1.1, step = raw > 40 ? 20 : raw > 20 ? 10 : 5, max = Math.ceil(raw / step) * step;
  const X = d => pl + pw * (d - a) / Math.max(1, b - a), Y = v => pt + (H - pt - pb) * (1 - v / max);
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const grid = ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--border)"${hl ? ' opacity=".5"' : ''}/><text x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="${fs}" fill="var(--muted)">${t}%</text>`).join('');

  // 오른쪽 이름표는 보는 구간 끝 값 순으로 13px 이상 띄움(작은 당끼리 겹치지 않게). 옛 기록에 없는 당(반석당)은 그 구간을 건너뜀
  const ly = {}; ids.filter(id => end[id] != null).sort((a, b) => end[b] - end[a]).forEach((id, i, a) => ly[id] = Math.max(Y(end[id]) + 4, i ? ly[a[i - 1]] + 13 : 0));

  const lines =[...ids].sort((x, y) => (x === hl) - (y === hl)).map(id => { const hs = h.filter(x => x[id] != null), pts = hs.map(x => `${X(x.d).toFixed(1)},${Y(x[id]).toFixed(1)}`).join(' ');
    return (id === hl ? `<polygon fill="${partyColor(id)}" opacity=".18" points="${X(hs[0].d).toFixed(1)},${Y(0)} ${pts} ${X(hs.at(-1).d).toFixed(1)},${Y(0)}"/>` : '')
      + `<polyline fill="none" stroke="${partyColor(id)}" stroke-width="${hl ? (id === hl ? 3 : 1.5) : id === 'P' ? 3 : 2}"${hl && id !== hl ? ' opacity=".4"' : ''} points="${pts}"/>`; }).join('')
    + (hl && end[hl] != null ? `<circle cx="${X(end.d)}" cy="${Y(end[hl])}" r="4.5" fill="${partyColor(hl)}" stroke="var(--surface)" stroke-width="2"/>` : '');

  const ty = hl && end[hl] != null ? Math.max(2, Y(end[hl]) - 22) : 0;
  const tags = hl ? (end[hl] != null ? `<rect x="${W - pr + 6}" y="${ty}" width="${pr - 8}" height="18" rx="4" fill="#1a1219" stroke="${partyColor(hl)}"/><text x="${W - pr + 6 + (pr - 8) / 2}" y="${ty + 13}" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">${end[hl]}%</text>` : '') : ids.filter(id => end[id] != null).map(id => `<text x="${W - pr + 6}" y="${ly[id]}" font-size="12" font-weight="700" fill="${partyColor(id)}"${hl && id !== hl ? ' opacity=".5"' : ''}>${escapeHtml(partyName(id).slice(0, 5))} ${end[id]}%</text>`).join('');
  const [at, clip] = cvAttr('poll', a, b, lo, hi, pl, pw, H);
  return `<svg viewBox="0 0 ${W} ${H}" ${at} role="img" aria-label="정당 지지율 주별 추이" style="width:100%;height:auto">${clip}${grid}${cvXl(a, b, X, H, hl ? 4 : 2, fs)}${cvElec(a, b, X, pt, H - pb, W - pr, !!hl)}<g clip-path="url(#cv-poll)">${lines}</g>${tags}</svg>`;
}

function pOrg() {
  const area = region(selReg), hasCamps = activeCamps().length > 0, ourColor = party('P').color;
  const legendMin = 0, legendMax = 45; // 범례 고정: 0%(옅음) ~ 45%+(진함)

  // 지도: 우리 당 지지가 높을수록 당 색이 진함. 깃발 = 시·도당, 별 = 창당 본거지
  const kmap = ART.map({
    sel: selReg, click: true, vb: mapVB, cls: 'zoom' + (mapVB ? ' zoomed' : ''),
    fill: k => `color-mix(in srgb,${ourColor} ${Math.round(3 + clamp((region(k).pub() - legendMin) / (legendMax - legendMin), 0, 1) * 97)}%,var(--land))`,
    label: k => region(k).pub().toFixed(0) + '%',
    aria: k => `${region(k).n} 지지 ${region(k).pub().toFixed(1)}% | 당원 ${region(k).members.toLocaleString()}명${region(k).chapter ? ' | 시·도당' : ''}${byeInfo(k) ? ' | ' + byeInfo(k) : ''}`,
    mark: k => (region(k).chapter ? `<path class="mk" d="M-3 -80v26M-3 -80h20l-5 6 5 6h-20z" style="fill:${ourColor}"/>` : '') + (byeInfo(k) ? '<path class="mk" d="M24 -80l7 7-7 7-7-7z" style="fill:var(--warn)"/>' : '') + (k === party('P').home ? `<path class="mk" d="M-30 -74l3.5 7 7.6 1.1-5.5 5.4 1.3 7.6-6.9-3.6-6.9 3.6 1.3-7.6-5.5-5.4 7.6-1.1z" style="fill:var(--gold)"/>` : ''),
  });

  const lean = area.leanNow, leanTxt = lean > 0.4 ? '진보 강세' : lean > 0.08 ? '진보 우세' : lean < -0.4 ? '보수 강세' : lean < -0.08 ? '보수 우세' : '경합';
  const sIds = partyOrder().filter(id => party(id).seatRec.d[area.k]), seatsInRegion = sIds.reduce((a, id) => a + party(id).seatRec.d[area.k], 0);
  const seatRows = sIds.map(id => `<span><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))} <b class="num">${party(id).seatRec.d[area.k]}</b></span>`).join('');

  // 지역 정보(시안): 지표 4칸 | 정당별 지지율 막대 · 지역구 의원 분포 띠 + 우리 당 지지층 띠(계층별 %)
  const supportRanking = ['P', ...TR_IDS].map(id => [id, area.pub(id)]).sort((a, b) => b[1] - a[1]), qMax = supportRanking[0][1] || 1, rank = 1 + supportRanking.findIndex(x => x[0] === 'P');
  const tierShares = GameState.current.pub.tier.reg[area.k]?.P, toPercent = x => Math.round(x * 100), tTop = tierShares && tierShares.indexOf(Math.max(...tierShares)), gov = region(area).govParty, myS = party('P').seatRec.d[area.k] || 0;

  return `<div class="mapwrap">
    <div class="card"><h2 style="display:flex;align-items:center;gap:8px">전국 지도 <span class="pill gold" style="margin-left:auto">선택: ${area.n} <b class="num">${area.pub().toFixed(1)}%</b></span></h2><div class="mapbox">${kmap}<div class="mapctl" role="group" aria-label="지도 보기"><button class="ib" data-zoom="in" aria-label="확대" title="확대">+</button><button class="ib" data-zoom="out" aria-label="축소" title="축소">−</button><button class="ib" data-zoom="reset" title="전체 보기">전체</button></div>
      <div class="maplg small"><span>우리 당 지지율</span><b class="num">${legendMin}% → ${legendMax}%+</b><i style="background:linear-gradient(90deg,color-mix(in srgb,${ourColor} 3%,var(--land)),${ourColor})"></i></div></div><p class="tip mapnote"><span><svg width="14" height="16" viewBox="-4 -81 22 28" aria-hidden="true"><path d="M-3 -80v26M-3 -80h20l-5 6 5 6h-20z" style="fill:${ourColor}"/></svg> 시·도당</span><span><span style="color:var(--gold)">★</span> 창당 본거지</span><span><svg width="14" height="14" viewBox="22 -82 18 18" aria-hidden="true"><path d="M24 -80l7 7-7 7-7-7z" style="fill:var(--warn)"/></svg> 공석·보궐선거</span></p><p class="tip">지역을 누르면 오른쪽에 자세히 나옵니다. 휠·버튼으로 확대하고, 확대한 뒤엔 끌어서 옮깁니다(휴대폰은 두 손가락으로도 확대).</p></div>
    <div class="card"><h2 class="rgh">${area.n} <span class="pill ideo" style="--ic:${lean > 0.08 ? 'var(--accent)' : lean < -0.08 ? 'var(--danger)' : 'var(--muted)'}">${leanTxt}</span>${region(area).chapter ? '<span class="pill ideo" style="--ic:var(--ok)">시·도당 등록됨</span>' : '<span class="pill">시·도당 미창당</span>'}${area.k === party('P').home ? '<span class="pill gold">창당 본거지</span>' : ''}
        <span class="pill rgov"><i style="background:${gov ? partyColor(gov) : 'var(--muted)'}"></i>시·도지사 ${gov ? escapeHtml(partyName(gov)) : '-'}${region(area).gact ? ' (권한대행)' : ''}</span></h2>
      ${!region(area).chapter ? `<div style="margin:0 0 10px"><div class="small" style="display:flex;justify-content:space-between"><span>시·도당 창당 요건</span><span class="num">${region(area).members.toLocaleString()} / 1,000</span></div>${new Bar(region(area).members / 10)}</div>` : ''}
      <div class="acts n2" style="margin:4px 0 14px">${actBtn('recruit', area.k)}${actBtn('volunteer', area.k)}${hasCamps ? actBtn('rally', area.k) : ''}${region(area).chapter ? '' : actBtn('chapter', area.k)}</div>
      <div class="ptiles">
        ${statTile('우리 당 지지율', `<span style="color:${ourColor}">${area.pub().toFixed(1)}</span><small>%</small>`, `±${pubErr(area.pub(), GameState.current.pub.reg[area.k].n).toFixed(1)}%p | 지역 ${rank}위`)}
        ${statTile('지역 신뢰도', party('P').regTrust[area.k].toFixed(1), `전국 평균 ${PlayerStanding.trust.toFixed(1)}`)}
        ${statTile('당원 수', `${region(area).members.toLocaleString()}<small>명</small>`, region(area).chapter && region(area).members < 1000 ? '<b class="bad">법정 당원 미달</b>' : region(area).members >= region(area).memCap * 0.9 ? '지지층 대부분이 이미 입당함' : `선거인 약 ${formatNumber(Math.round(area.voters * 100))}만 명`)}
        ${statTile('지역구 의석', `${area.seats}<small>석</small>`, `우리 당 ${myS}석 확보`)}
      </div>
      ${byeInfo(area.k) ? `<p class="small warn" style="margin:10px 0 0"><b>공석·보궐:</b> ${byeInfo(area.k)}</p>` : ''}
      <div class="rgpan">
        <section class="ppan"><div class="pty-row"><b>${area.n} 정당별 지지율</b><span class="small muted">우리 당 포함 비교</span></div>
          <ul class="rgq">${supportRanking.map(([id, v]) => `<li><span style="color:${id === 'P' ? ourColor : 'var(--fg)'}"><i style="background:${partyColor(id)}"></i>${escapeHtml(partyName(id))}</span>${new Bar(v / qMax * 100, partyColor(id))}<b class="num" style="color:${id === 'P' ? ourColor : 'var(--fg)'}">${v.toFixed(1)}%</b></li>`).join('')}</ul></section>
        <section class="ppan"><div class="pty-row"><b>지역구 의원 분포</b><span class="small muted">총 ${area.seats}석</span></div>
          ${seatsInRegion ? `<div class="ssbar" role="img" aria-label="지역구 의원 ${sIds.map(id => `${partyName(id)} ${party(id).seatRec.d[area.k]}석`).join(', ')}">${sIds.map(id => `<i style="flex:${party(id).seatRec.d[area.k]};background:${partyColor(id)}"></i>`).join('')}</div><div class="sslg small" style="justify-content:flex-start">${seatRows}</div>` : '<p class="small muted" style="margin:0">지역구 의원이 아직 없습니다.</p>'}
          <div class="pty-row rgsub"><b>우리 당 지지층 (%)</b>${tierShares ? `<b class="small" style="color:${TIER_PIE[tTop]}">${Logic.TIERS[tTop]} 우세</b>` : ''}</div>
          ${tierShares ? `<div class="ssbar" role="img" aria-label="지지층 ${Logic.TIERS.map((n, i) => `${n} ${toPercent(tierShares[i])}%`).join(', ')}">${tierShares.map((x, i) => `<i style="flex:${x};background:${TIER_PIE[i]}"></i>`).join('')}</div>
          <div class="rgtl small" aria-hidden="true">${tierShares.map((x, i) => `<span><span style="color:${i === 2 ? 'var(--muted)' : i === 3 ? 'color-mix(in srgb,var(--danger) 55%,#fff)' : TIER_PIE[i]}">${Logic.TIERS[i]}</span><b class="num">${toPercent(x)}%</b></span>`).join('')}</div>` : '<p class="empty">여론 조사 결과가 아직 없습니다.</p>'}</section>
      </div>
      <details class="rgdist"><summary class="small">선거구별 지지율 추정 (${area.seats}곳)</summary><div class="rgdd"><p class="small muted" style="margin-top:0">지역 지지율에 선거구 성향(22대 총선 결과)을 곱한 값입니다. 선거인 수로 가중 평균하면 지역 지지율과 같습니다.</p>
        <div class="small" style="columns:2;column-gap:24px">${area.districts.map(d => [d.name, area.pub() * dFac('P', d)]).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid var(--border);break-inside:avoid"><span>${escapeHtml(n)}</span><b class="num">${v.toFixed(v < 5 ? 2 : 1)}%</b></div>`).join('')}</div></div></details>
    </div></div>`;
}

// 당 시설·조직 카드(시안): 위 그림 띠에 상태 배지·이름 | 효과 한 줄·설명 | 아래 유지비(미설립은 설립비도)·버튼
const upkeepText = u => difficulty().upkeep ? `월 ${formatWon(u.m * difficulty().upkeep)}` : '유지비 없음';

function upCard(u) {
  const on = GameState.current.up[u.k], poor = GameState.current.money < dCost(u.c);
  return `<div class="upc${on ? ' on' : poor ? ' poor' : ''}"><div class="upc-img">${ART.act(u.k)}<span class="upc-st">${on ? '운영 중 ✓' : poor ? '자금 부족' : '설립 가능'}</span><h3>${u.n}</h3></div>
    <div class="upc-bd"><b class="upc-ef">${u.e}</b><p>${u.d}</p>
      <div class="upc-ft"><span>${on ? (difficulty().upkeep ? `유지비 ${upkeepText(u)}` : '유지비 없음') : `설립 ${formatWon(dCost(u.c))} | ${upkeepText(u)}`}</span><button class="btn sm${on ? '' : ' pri'}" data-up="${u.k}" ${GameState.current.over || on || poor ? 'disabled' : ''}>${on ? '가동 중' : poor ? '자금 부족' : '설립'}</button></div></div></div>`;
}

Object.assign(TAB_PAGES, { home: pHome, party: pParty, org: pOrg });

PANEL_BINDERS.push(panel => {
  panel.querySelectorAll('[data-rescat]').forEach(b => b.onclick = () => { resCat = b.dataset.rescat; renderAll(); });
  panel.querySelectorAll('[data-dirmgr]').forEach(b => b.onclick = () => { Sound.sfx('click'); dirMode = dirCat = b.dataset.dirmgr; dirPage = 0; openDir(); });
  panel.querySelectorAll('[data-dircat]').forEach(b => b.onclick = () => { dirCat = b.dataset.dircat; dirPage = 0; renderAll(); });
  panel.querySelectorAll('[data-dirpar]').forEach(b => b.onclick = () => { dirPar = b.dataset.dirpar; dirPage = 0; renderAll(); });
  panel.querySelectorAll('[data-dpage]').forEach(b => b.onclick = () => { dirPage = +b.dataset.dpage; renderAll(); panel.querySelector('.dircard')?.scrollIntoView({ block: 'nearest' }); });
});
