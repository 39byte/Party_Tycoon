'use strict';

// 매주 지역 소식 몇 건: 단체장 직무 평가와 일반 지역 뉴스
// ---------- 지역 현안: 뉴스 → 역점사업, 역점사업 → 뉴스 ----------
// 실제 문제(숨김): 소식 객체의 pj(방치하면 그 지역 지사 책임론)·bad(악재, 그 사업 성공률↓)·until. 지정(des)은 소식 객체의 des 칸. 진위는 결과로만 짐작
const fillR = (t, k) => t.replace('{n}', region(k).n).replace('{d}', pick(region(k).towns));
const desOf = k => region(k).news.filter(x => x.des); // 지역의 현안 지정 소식
const realOf = x => isIssue(x) ? x : null; // 지정한 소식이 지금 진행 중인 실제 문제와 이어지면 그 소식(문제의 수요·악재는 소식에 있음)
const allNews = () => regionList.flatMap(r => region(r.k).news); // 모든 지역 소식(지역 객체 순서대로)

function addIssue(k, it, t) {
  if (region(k).news.some(x => isIssue(x) && x.t === t)) return rnews(k, t);
  const here = region(k).local.issues;
  if (here.length >= 3) endIssue(here[0]); // 지역당 3건까지, 오래된 것부터 해결 없이 끝냄
  rnews(k, t, { pj: it.pj, bad: it.bad, until: Clock.day + 35 }, viral(k, t, -1));
}

const pjHit = (r, pj) => !!r && (r.pj === pj || r.pj === PJC[pj]);

// 잘한다던 분야에서 실패했을 때 따라붙는 말(특기 10 이상)
const flopSay = (a, c) => a >= 10 ? ` "${PJ_N[c]}만큼은 자신 있다더니"라는 비아냥까지 나왔습니다.` : '';
const shortT = x => x.t.replace(region(x).n + ' ', '');

// 현안 지정·해제(지역당 3건까지)
const desMax = 3;

// 지역 소식 하나(id로 찾음). 지정·해결·실제 문제 상태는 모두 소식 객체(des·done·pj·bad·until)에 있음. 소식이 밀려나면 이 래퍼도 빈 값
class RegionNews {
  constructor(id) { this.id = id; }
  get item() { return allNews().find(x => x.id === this.id); }
  get des() { return !!this.item?.des; } // 지정돼 있으면 true

  // 현안이 될 수 없는 소식: (옛 저장 파일의) 시·도당 대응에 대한 반응, 선거 당선·임명·지지 선언 같은 인사 소식
  get personnel() { return /시·도당|당선|임명|취임|지지 선언/.test(this.item.t); }

  designate() { // 우리 당 단체장 지역만, 지역당 desMax건까지. 지정했으면 true
    const n = this.item;
    if (!n || !region(n).local.mine || n.done || this.personnel || n.des || desOf(n.k).length >= desMax) return false;
    n.des = 1; return true;
  }

  undesignate() { const n = this.item; if (n) delete n.des; }
  toggle() { if (!this.des) return this.designate(); this.undesignate(); return true; }

  // 행정 사업으로 성공한 현안: 실제 문제가 풀리고 지정에서 빠지며, 그 소식은 다시 지정할 수 없음
  resolve() { const n = this.item; if (!n) return; n.done = 1; endIssue(n); delete n.des; }

  button() { // 지역 소식의 '현안 지정' 버튼(최근 5주 소식만)
    const x = this.id && this.item; if (!x || Clock.day - x.d >= 35 || this.personnel) return '';
    if (x.done) return '<button class="btn desbtn" disabled title="행정 사업으로 이미 성공한 현안입니다">해결됨</button>';
    if (!region(x).local.mine && !this.des) return ''; // 다른 당 지역은 지정 불가. 남아 있는 지정은 해제할 수 있게 버튼을 둠
    const on = !!this.des, full = !on && desOf(x.k).length >= desMax;
    return `<button class="btn desbtn" data-des="${x.id}" aria-pressed="${on}" ${full ? `disabled title="이 지역은 ${desMax}건까지 지정할 수 있습니다"` : ''}>${on ? '지정됨' : '현안 지정'}</button>`;
  }
}

function toggleDes(nid) { if (new RegionNews(nid).toggle()) ScreenRequests.renderAll(); }

// 매 턴 지역 소식: 현안처럼 보이는 소식(65%만 실제 문제) | 동네 소식 | 지역 일반 | 단체장 평가. 5주 넘게 방치된 실제 문제는 그 지역 지사 책임론
function regionNews() {
  for (const r of regionList) for (const x of region(r.k).news.filter(isIssue)) { // 진행 중인 실제 문제: 대응되면 끝, 만료되면 방치 책임론
    const gov = region(x).local;
    if (x.pj && gov.tackle(x)) { endIssue(x); continue; } // 다른 당 지사도 실제 문제에 대응함
    if (x.until > Clock.day) continue;
    if (x.pj) gov.neglect(x);
    endIssue(x);
  }

  // 지정은 5주가 지나거나, 이어진 실제 문제가 끝났으면(옛 연결이 끊긴 지정) 정리
  for (const x of allNews()) if (x.des && (Clock.day - x.d >= 35 || (x.r && !isIssue(x)))) delete x.des;

  for (let i = 0; i < 7; i++) {
    const r = pick(regionList), k = r.k, x = random();
    if (x < 0.45) { const it = pick(RISSUE); if (!r.allows(it.t)) continue; const t = fillR(it.t, k); if (random() < 0.65) addIssue(k, it, t); else rnews(k, t, 0, viral(k, t, -1)); }
    else if (x < 0.75) { const t = fillR(pick(RMICRO), k); rnews(k, t, 0, viral(k, t, 1)); }
    else if (x < 0.88) { const t = pick(RNEWS); if (r.allows(t)) rnews(k, fillR(t, k)); }
    else if (region(k).govParty === 'P') wire(`${govWho(k)} 직무 긍정 평가 ${Math.round(region(k).ops)}%`, 'gov');
    else if (region(k).govParty) wire(`${govWho(k)} 직무 긍정 평가 ${Math.round(region(k).ops)}%`, 'gov');
    else rnews(k, fillR(pick(RMICRO), k));
  }
}

function randomEvent() {
  const pool = EVENTS.filter(e => !(e.once && GameState.current.seen[e.id]) && e.cond());
  const w = sum(pool.map(e => e.w));
  let x = random() * w;
  const e = pool.find(e => (x -= e.w) < 0);
  if (e) showEvent(e);
}

// 이벤트 창 안 발표자 프로필. 누르는 버튼은 두지 않음(인물 정보 창을 열면 이벤트 창이 닫혀 입장을 못 고름). 청렴은 '?'
// 그 인물(명부 id)에 대해 교섭 자리에서 들은 인물평, 최근 것부터
const abTalk = ab => ab == null ? [] : talkers().flatMap(m => (m.talk || []).filter(x => x.ab === ab).map(x => ({ ...x, who: m.name }))).sort((a, b) => b.d - a.d);
const evTalk = ab => { const xs = abTalk(ab); return `<h3 style="margin-top:14px">들은 인물평</h3>${xs.length ? `<ul class="log">${xs.map(x => `<li><time>${fdate(x.d)}</time><span>${escapeHtml(x.t)} <span class="small muted">${escapeHtml(x.who)}</span></span></li>`).join('')}</ul>` : '<p class="small muted">아직 들은 인물평이 없습니다. 교섭 탭 친분 쌓기 자리에서 들을 수 있습니다.</p>'}`; };
const evProf = (p, col, aff, roles = []) => dosCard(p, { c: col, info: p.age ? basicInfo(p) : [], roles, rec: p.rec }) + `<p class="small muted">${aff.filter(Boolean).map(escapeHtml).join(' | ')}</p>`;
const FIT_N = f => f >= 1.2 ? '매우 좋음' : f >= 1.05 ? '좋음' : f >= 1 ? '보통' : '낮음';

const billSide = b => `<h3>문제의 법안</h3>${b.pill} <b>${escapeHtml(b.t)}</b><ul class="small" style="margin:8px 0 0;padding-left:18px;line-height:1.7">
  <li>${b.sponsorText(' 발의')}</li><li>${ISSUES.find(i => i.k === b.issue).n} 분야 | 우리 노선 궁합 ${FIT_N(billFit(b.issue))}</li>
  <li>여론 찬성 ${b.poll}% | ${STAGE_N[b.stage]}</li><li>지금 당론: ${b.stance > 0 ? '찬성' : '자유투표'} | 예상 찬성 ${Math.round(assembly.expectedYes(b))} / ${assembly.passNeed()}표</li>${b.fx ? `<li><b>통과 시 ${escapeHtml(b.fx.n)}</b></li>` : ''}</ul>`;

const joinSide = p => '<h3>입당 희망자</h3>' + evProf(p, '#64748B', [`전과: ${p.rec.length ? p.rec.join(', ') : '없음'}`]);
let evCard = ''; // 선택 결과 창에 덧붙일 인물 프로필(run이 채움)

function showEvent(e) {
  if (e.pre) e.pre();
  if (e.id) GameState.current.seen[e.id] = true;
  const ch = typeof e.ch === 'function' ? e.ch() : e.ch;
  ScreenRequests.sfx('event');
  const side = e.side?.();

  ScreenRequests.openModal({
    title: e.title, dismiss: false, wide: !!side,
    html: (cs => `<p>${e.body()}</p>${e.html ? e.html() : ''}${e.note ? `<div class="lawnote">${e.note}</div>` : ''}${side ? `<div class="split2"><div>${side}</div><div><h3>입장</h3>${cs}</div></div>` : cs}`)(`<div class="choices">${ch.map((c, i) => `<button class="btn" data-c="${i}">${c.t}${c.s ? `<small>${costTxt(c.s)}</small>` : ''}</button>`).join('')}</div>`), // side: 1열(프로필 등) | 2열 선택지
    onOpen: m => m.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      evCard = ''; const msg = ch[+b.dataset.c].run(), card = evCard; evCard = '';
      PlayerStanding.trust = clamp(PlayerStanding.trust, 0, 100); PlayerStanding.fame = clamp(PlayerStanding.fame, 0, 100);
      addLog(`[${e.title}] ${msg}`); ScreenRequests.sfx('click');
      ScreenRequests.openModal({ title: e.title, img: '', html: `<p>${escapeHtml(msg)}</p>${card}`, buttons: [{ t: '확인', pri: true }] });
      ScreenRequests.renderAll();
    }),
  });
}

function scandalEv(p) {
  if (!alive(p)) return;
  const what = pick(['음주운전 적발', '부동산 투기 의혹', '갑질 폭로', '논문 표절 의혹', '막말 녹취 공개', '성비위 폭로']);
  showEvent({ title: `${p.name} ${what}`, body: () => `영입 인재 <b>${escapeHtml(p.name)}</b>(${escapeHtml([roleLabel(p), presidency.postOf(p)?.n].filter(Boolean).join(' | ') || p.job)})의 ${what} 보도가 나왔습니다.`,
    side: () => `<h3>의혹 당사자</h3><div class="pcard">${new PersonHeader(face(p, party('P').color, 56), escapeHtml(p.name) + (roleLabel(p) ? ` <span class="pill ok">${escapeHtml(roleLabel(p))}</span>` : '') + (presidency.postOf(p) ? ` <span class="pill ok">${presidency.postOf(p).n}</span>` : ''), [`${p.gender === 'F' ? '여' : '남'} | ${p.age}세 | ${escapeHtml(p.job)} | ${escapeHtml(homeTxt(p))}`])}
      ${statBars(p)}<div class="foot"><span class="${p.rec.length ? 'bad' : 'muted'}">전과 ${p.rec.length ? escapeHtml(p.rec.join(', ')) : '없음'}${p.ban ? ' | <b>피선거권 없음</b>' : ''}</span></div></div>`, // 제명할지 판단하도록 그 사람 프로필
    note: isPR(p) ? '비례대표 의원을 제명하면 무소속으로 의원직을 유지해 당은 의석을 잃습니다.' : '',
    ch: [...(candIds().has(p.id) ? [] : [{ t: '제명(출당)한다', s: '신뢰 회복, 인재 상실', run: () => { fireFac(p); leaveParty(p); PlayerStanding.trust += 1; return `${p.name}을(를) 제명했습니다.`; } }]), // 등록한 후보는 제명 불가
      { t: '사과하고 당직 정지', s: '신뢰 소폭 하락', run: () => { PlayerStanding.trust -= 2; p.integ = clamp(p.integ + 15, 0, 100); return '공개 사과했습니다.'; } },
      { t: '감싼다', s: '신뢰 크게 하락', run: () => { PlayerStanding.trust -= 6; return '"정치 공작"이라며 감쌌지만 여론이 싸늘합니다.'; } }] });
}

function processQueue() {
  const q = GameState.current.queue.shift();
  if (!q) return;
  XEV[q.ev]?.(q);
}

function gameOver(title, text) {
  GameState.current.over = { title, text }; stopTurn(); ScreenRequests.save(); ScreenRequests.sfx('bad');
  addLog(`게임 종료: ${title}`, 'bad');
  ScreenRequests.openModal({ title, img: 'game_over', dismiss: false, html: `<p>${escapeHtml(text)}</p><p class="muted small">${fdate(Clock.day)} | 지난 소식과 기록은 '언론' 탭에서 볼 수 있습니다.</p>`, buttons: [{ t: '새 게임', pri: true, fn: () => ScreenRequests.newGameModal() }, { t: '언론 보기', fn: () => { currentTab = 'log'; ScreenRequests.renderAll(); } }] });
}

function ending() {
  GameState.current.ended = true; ScreenRequests.save();
  ScreenRequests.openModal({ title: '집권 성공!', img: 'ending_victory', html: `<p><b>${escapeHtml(party('P').name)}</b>이(가) 창당 ${Math.floor(Clock.day / 365)}년 ${Math.floor(Clock.day % 365 / 30)}개월 만에 대통령을 배출했습니다.</p><p>국회 ${seatTotal('P')}석 | 광역단체장 ${govCount('P')}곳 | 당원 ${totalMembers().toLocaleString()}명</p><p class="muted">계속 플레이하며 과반 의석과 재집권에 도전할 수 있습니다.</p>`, buttons: [{ t: '계속하기', pri: true }] });
}

const ACHS = [
  ['found', '간판 달았다', () => GameState.current.phase === 'reg', '창당준비위원회를 마치고 선관위에 정당으로 등록하세요.'], ['m10k', '동네 한 바퀴', () => totalMembers() >= 1e4, '전국 당원 수를 1만 명 넘게 늘리세요.'],
  ['seat1', '여의도 입성', () => seatTotal('P') > 0, '국회의원 선거에서 처음으로 의석을 얻으세요.'], ['caucus', '목소리 좀 낸다', () => seatTotal('P') >= 20, '의석 20석 이상을 확보하세요.'],
  ['gov1', '우리 동네 대장', () => govCount('P') > 0, '시·도지사 선거에서 처음으로 당선자를 내세요.'], ['m100k', '인산인해', () => totalMembers() >= 1e5, '전국 당원 수를 10만 명 넘게 늘리세요.'],
  ['first', '1등 먹었다', () => [...TR_IDS, 'O'].every(id => seatTotal('P') > seatTotal(id)), '다른 모든 정당보다 의석을 많이 차지하세요.'],
  ['law1', '펜이 칼보다 세다', () => assembly.lawN > 0, '우리 당 법안을 국회에서 통과시켜 법률로 만드세요.'], ['major', '저희 뜻대로', () => seatTotal('P') >= assembly.passNeed(), '혼자서 재적 과반 의석을 차지하세요.'], ['pres', '청와대 이사 가는 날', () => presidency.party === 'P', '우리 당 후보를 대통령에 당선시키세요.'],
  // 기상천외 업적: 새 저장 필드 없이 기존 상태만 봄
  ['debt', '외상이오', () => GameState.current.money < 0, '당 자금을 0원 아래로 떨어뜨려 보세요.'], ['debt60', '배 째라', () => GameState.current.negDays >= 60, '자금이 마이너스인 채로 60일을 버티세요.'], ['rich', '돈이 썩어난다', () => GameState.current.money >= 1e11, '보유 자금을 1,000억 원 넘게 모으세요.'],
  ['chaos', '가족회의 폭발', () => unityOn() && party('P').unity <= 10, '당내 결속을 10 이하까지 무너뜨려 보세요.'], ['one', '원 팀', () => unityOn() && party('P').unity >= 98, '당내 결속을 98 이상으로 끌어올리세요.'],
  ['rec3', '화려한 이력서', () => people({ kind: 'pool' }).filter(p => p.rec?.length).length >= 3, '전과 기록이 있는 인재를 3명 이상 데리고 계세요.'], ['zero', '믿고 거르는 당', () => PlayerStanding.trust <= 0, '국민 신뢰를 바닥까지 떨어뜨려 보세요.'], ['hero', '국민 짝사랑', () => PlayerStanding.trust >= 100, '국민 신뢰를 100까지 끌어올리세요.'],
  ['face', '전국구 얼굴', () => PlayerStanding.fame >= 95, '당 인지도를 95 이상으로 올리세요.'], ['nobody', '누구세요?', () => presidency.party === 'P' && PlayerStanding.fame < 30, '인지도 30 미만인 채로 대통령을 배출하세요.'], ['nozero', '맨손의 기적', () => presidency.party === 'P' && seatTotal('P') === 0, '국회 의석이 하나도 없는 채로 대통령을 배출하세요.'],
  ['fast', '벼락출세', () => presidency.party === 'P' && Clock.day < 365 * 5, '창당 5년 안에 대통령을 배출하세요.'], ['seat200', '못 바꾸는 게 없다', () => seatTotal('P') >= 200, '의석 200석(3분의 2) 이상을 차지하세요.'],
  ['laws10', '도장 공장', () => assembly.lawN >= 10, '법률을 10건 통과시키세요.'], ['govall', '전국 지도 염색', () => govCount('P') > 0 && govCount('P') === regionList.filter(r => region(r).govParty).length, '모든 시·도지사 자리를 우리 당이 차지하세요.'],
  ['logfull', '기록광', () => GameState.current.log.length >= 400, '소식 기록을 400건까지 쌓으세요.'],
];

// achNew: 새로 달성한 업적을 기록하고 이름을 돌려줌(화면 없음, 선거 모델이 씀) | checkAch: 기록하고 바로 알림
function achNew() { const got = []; for (const [k, n, f] of ACHS) if (!GameState.current.ach[k] && f()) { GameState.current.ach[k] = Clock.day; addLog(`업적 달성: ${n}`, 'ok'); got.push(n); } return got; }
const achToast = names => names.forEach(n => ScreenRequests.toast(`업적 달성: ${n}`, 'ok'));
function checkAch() { ScreenRequests.achToast(achNew()); }

