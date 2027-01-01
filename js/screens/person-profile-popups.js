'use strict';

// 우리 당 사람. 계파는 교섭단체 전에도 '조회'만 됨(수장 표시·충성도·면담은 unityOn일 때)
function poolCard(p, o = {}) {
  facInit(p);
  const uni = unityOn(), cab = presidency.postOf(p);
  return dosCard(p, { c: party('P').color, bd: cab ? 'blue' : undefined, info: basicInfo(p), roles: [roleLabel(p), cab?.n], post: [p.leader && '당 대표', p.dpost?.k === 'adv' && '상임고문', postName(p)].filter(Boolean).join(' | '),
    fac: difficulty().uni > 0 ? `${FACS[p.fac]}${uni && p.fac && facHead(p.fac) === p ? ' 수장' : ''}` : '', rec: p.rec, loy: uni, sw: sway(p), ...o });
}

// 다른 당 의원·인물(명부 fig)의 당직·계파
function figTags(f) {
  if (!f || !TR_IDS.includes(f.party)) return {};
  const lead = party(f.party)?.rx?.lead === f, mp = f.pos === 'd' || f.pos === 'pr';
  if (mp && difficulty().uni > 0) ffac(f);
  return { post: [lead && '대표', party(f.party).postNameOf(f)].filter(Boolean).join(' | '),
    fac: mp && difficulty().uni > 0 ? `${FACS[f.fac]}${isMajorRival(f.party) && f.fac && rHead(f.party, f.fac) === f ? ' 수장' : ''}` : '' };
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
      ${p.leader ? '' : `<div class="choices${unityOn() ? ' g2' : ''}"><button class="btn" data-pchat ${w ? 'disabled' : ''}>대화하기<small>본인이 말하는 잘하는 분야·성향${w ? `<br><span class="warn">${escapeHtml(w)}</span>` : ''}</small></button>${unityOn() ? `<button class="btn" data-pmeet ${meetWhy(p) ? 'disabled' : ''}>당내 면담<small>충성도↑, 당내 소문${p.fac && facHead(p.fac) === p ? ', 계파 수장이라 결속↑ | 같은 계파 충성↑ | 다른 비주류 계파↓' : ''}${meetWhy(p) ? `<br><span class="warn">${escapeHtml(meetWhy(p))}</span>` : ''}</small></button>` : ''}${offerable(p) ? `<button class="btn" data-poffer ${offerWhy(p) ? 'disabled' : ''}>먼저 제안하기<small>정책·공천·당직 약속 | 반년에 한 번${offerWhy(p) && !meetWhy(p) ? `<br><span class="warn">${escapeHtml(offerWhy(p))}</span>` : ''}</small></button>` : ''}</div></div></div>`}`,
    buttons: [{ t: '닫기', pri: true }], onOpen: m => { m.querySelector('[data-pchat]')?.addEventListener('click', () => { ScreenRequests.sfx('click'); poolTalk(p.id); }); m.querySelector('[data-pmeet]')?.addEventListener('click', () => { ScreenRequests.sfx('click'); poolMeet(p.id); }); m.querySelector('[data-poffer]')?.addEventListener('click', () => { ScreenRequests.sfx('click'); offerModal(p.id); }); } });
}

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
