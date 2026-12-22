'use strict';
// ---------- 설정 ----------
// 화면 설정 적용: 라이트/다크 테마, PC 화면 비율 고정(남는 곳은 검은 여백)
const RATIOS = [['full', '전체 화면'], ['16/9', '16:9'], ['16/10', '16:10'], ['4/3', '4:3']];
function applyView() {
  const h = document.documentElement, s = Sound.set;
  h.dataset.theme = s.theme === 'light' ? 'light' : 'dark';
  if (s.ratio === 'full') { delete h.dataset.ratio; h.style.removeProperty('--ratio'); } else { h.dataset.ratio = s.ratio; h.style.setProperty('--ratio', s.ratio); }
}
applyView(); // 첫 화면 전에 테마 적용(스크립트를 나누기 전엔 region-objects-and-schedule-data.js의 Sound 바로 뒤에서 불렀음)
const SET_TABS = [['gfx', '그래픽'], ['snd', '사운드'], ['play', '게임플레이'], ['key', '단축키']];
const KEY_ROWS = [['end', '턴 종료', '행동력을 다 쓴 뒤 다음 주로 넘깁니다.'], ['c1', '선택지 1', '팝업의 첫 번째 선택지'], ['c2', '선택지 2', '두 번째 선택지'], ['c3', '선택지 3', '세 번째 선택지'], ['c4', '선택지 4', '네 번째 선택지']];
const KEY_BAD = ['F11', 'Escape', 'Tab', 'Enter', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Process', 'Dead', 'Unidentified', 'HangulMode', 'HanjaMode'];
let setTab = 'gfx';
// saveOnly: 상단바 저장 버튼. 칸은 모두 그려 두고(아래 연결 코드 공용) 보일 것만 고름
function settingsModal(saveOnly) {
  Sound.sfx('click');
  const settings = Sound.set, cur = saveOnly ? 'save' : setTab;
  const seg = (id, opts, cur) => `<div class="chips seg" role="radiogroup" id="${id}">${opts.map(([v, n]) => `<button class="btn ${v === cur ? 'pri' : ''}" role="radio" aria-checked="${v === cur}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const pane = (k, h) => `<div class="spane" role="tabpanel" id="sp-${k}" aria-labelledby="st-${k}" ${k === cur ? '' : 'hidden'}>${h}</div>`;
  openModal({
    title: saveOnly ? '저장' : '설정', html: `
      <div class="stabs" role="tablist" aria-label="설정 분류" ${saveOnly ? 'hidden' : ''}>${SET_TABS.map(([k, n]) => `<button role="tab" id="st-${k}" aria-controls="sp-${k}" aria-selected="${k === setTab}" tabindex="${k === setTab ? 0 : -1}" data-st="${k}">${n}</button>`).join('')}</div>
      ${pane('gfx', `<h3>화면 비율</h3><p class="small muted">PC에서 게임 화면을 고른 비율로 가운데에 고정하고 남는 곳은 검게 둡니다. 휴대폰·좁은 창에서는 늘 전체 화면입니다.</p>
      ${seg('sRatio', RATIOS, settings.ratio)}
      <h3 style="margin-top:16px">밝기</h3><p class="small muted">상단 상황판과 메뉴는 두 모드 모두 어두운 색입니다.</p>
      ${seg('sTheme', [['dark', '다크'], ['light', '라이트']], settings.theme)}`)}
      ${pane('snd', `<h3>소리</h3><p class="small muted">소리는 게임 진행에 필요하지 않습니다. 모든 정보는 화면에 표시됩니다.</p>
      <div class="keys">
        <div class="krow snd"><label><input type="checkbox" id="sBgm" ${settings.bgm ? 'checked' : ''}> <b>배경음악</b></label><select id="sSong" aria-label="배경음악 곡">${[[0, '게임 메뉴'], [6, '그림자']].map(([i, n]) => `<option value="${i}" ${(Sound.FILES[settings.song] ? settings.song : 0) == i ? 'selected' : ''}>${n}</option>`).join('')}</select><input type="range" id="sBgmVol" min="0" max="1" step="0.05" value="${settings.bgmVol}" aria-label="배경음악 음량"></div>
        <div class="krow snd"><label><input type="checkbox" id="sSfx" ${settings.sfx ? 'checked' : ''}> <b>효과음</b></label><input type="range" id="sSfxVol" min="0" max="1" step="0.05" value="${settings.sfxVol}" aria-label="효과음 음량"></div>
      </div>`)}
      ${pane('play', `${GameState.current ? `<h3>난이도</h3><p class="small muted">게임 중에도 바꿀 수 있습니다. 바꾼 뒤부터 비용·성공률·효과·규칙이 새 난이도를 따르고, 시작 자금은 다시 주지 않습니다.</p>
      <fieldset class="diffpick" id="sDiff"><legend class="sr">난이도</legend>${diffCards(GameState.current.diff)}</fieldset>
      <h3 style="margin-top:16px">턴 종료 확인</h3>` : '<h3>턴 종료 확인</h3>'}<p class="small muted">행동력이 남은 채 턴을 종료하려 하면 한 번 더 묻습니다.</p>
      <div class="row"><label class="small"><input type="checkbox" id="sConfAp" ${settings.confAp ? 'checked' : ''}> 행동력(의회·당 활동)이 남았을 때</label><label class="small"><input type="checkbox" id="sConfAap" ${settings.confAap ? 'checked' : ''}> 행정 행동력이 남았을 때</label></div>
      <h3 style="margin-top:16px">실행 확인</h3><p class="small muted">활동·인재 영입·표 단속 등을 누르면 비용과 행동력을 한 번 더 보여 줍니다.</p>
      <div class="row"><label class="small"><input type="checkbox" id="sCost" ${settings.skipCost ? '' : 'checked'}> 비용·행동력 확인 창 보기</label></div>`)}
      ${pane('key', `<h3>단축키</h3><p class="small muted">바꿀 칸을 누른 뒤 새 키를 누르세요(Esc는 취소). 이미 쓰는 키를 고르면 두 칸의 키가 서로 바뀝니다. 선택지 키는 팝업 버튼 앞에 번호로 표시됩니다.</p>
      <div class="keys">${KEY_ROWS.map(([k, n, d]) => `<div class="krow"><div><b>${n}</b><span class="small muted">${d}</span></div><button class="btn kbind" data-kb="${k}">${escapeHtml(keyName(settings.keys[k]))}</button></div>`).join('')}</div>
      <div class="btns" style="margin-top:12px"><button class="btn" id="sKeyReset">기본값으로</button></div>`)}
      ${pane('save', `<p class="small muted">매 턴이 끝날 때, 창을 닫거나 내릴 때 이 브라우저에 자동 저장됩니다. 브라우저 데이터를 지우면 사라지므로 가끔 파일로 내보내 두세요.</p>
      <div class="btns"><button class="btn" id="sExp">파일로 내보내기</button><button class="btn" id="sImp">파일 불러오기</button><button class="btn" id="sQr">QR로 보내기</button><button class="btn" id="sQrIn">링크로 받기</button><button class="btn danger" id="sNew">새 게임</button><button class="btn danger" id="sWipe">게임 데이터 지우기</button></div>
      <p class="small muted" style="margin-top:8px">${SLOTS ? `이 브라우저는 폴더를 직접 고를 수 없어, 매 턴 브라우저 안에 세이브를 새로 만들고 정당마다 최근 ${SAVE_MAX}개만 남깁니다. 목록에서 불러오거나 '파일' 앱 등으로 내보낼 수 있습니다.` : !window.showDirectoryPicker ? '이 브라우저는 폴더 자동 저장을 지원하지 않습니다.' : saveDir ? `폴더 자동 저장 중: <b>${escapeHtml(saveDir.name)}</b>/${escapeHtml(fsSafe(party('P').name))}/정당키우기_${escapeHtml(party('P').name)}_날짜_시각.json (정당마다 하위 폴더, 매 턴 새 파일, 정당마다 최근 ${SAVE_MAX}개만 남김, 불러오기는 '파일 불러오기'로)` : '폴더를 고르면 그 안의 save 폴더에 정당별로 나눠 매 턴 자동 저장합니다.'}</p>
      ${window.showDirectoryPicker ? `<div class="btns"><button class="btn" id="sDir">${saveDir ? '저장 폴더 바꾸기' : '저장 폴더 고르기'}</button></div>` : SLOTS ? '<div class="btns"><button class="btn" id="sSlots">자동 저장 목록</button></div>' : ''}`)}`,
    buttons: [{ t: '닫기', pri: true }],
    onOpen: modal => {
      const tabs = [...modal.querySelectorAll('[data-st]')];
      const pick = (t, focus) => { setTab = t.dataset.st; tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; modal.querySelector('#sp-' + x.dataset.st).hidden = !on; }); if (focus) t.focus(); };
      tabs.forEach((t, i) => { t.onclick = () => { Sound.sfx('click'); pick(t); }; t.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } }; });
      const segOn = (id, key) => modal.querySelectorAll(`#${id} [data-v]`).forEach(b => b.onclick = () => { settings[key] = b.dataset.v; Sound.saveSet(); applyView(); Sound.sfx('click'); modal.querySelectorAll(`#${id} [data-v]`).forEach(x => { x.classList.toggle('pri', x === b); x.setAttribute('aria-checked', x === b); }); });
      segOn('sRatio', 'ratio'); segOn('sTheme', 'theme');
      const keyLabels = () => { modal.querySelectorAll('[data-kb]').forEach(b => b.textContent = keyName(settings.keys[b.dataset.kb])); const et = $('#endTurn'); if (et) { et.title = `턴 종료 (${endKey()})`; et.setAttribute('aria-keyshortcuts', endKey()); } };
      modal.querySelectorAll('[data-kb]').forEach(b => b.onclick = () => {
        if (b.classList.contains('wait')) return;
        b.classList.add('wait'); b.textContent = '키를 누르세요';
        const on = e => {
          if (!b.isConnected) return document.removeEventListener('keydown', on, true); // 기다리는 중에 창을 닫음
          if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; // 조합키만 눌렀으면 계속 기다림
          e.preventDefault(); e.stopImmediatePropagation();
          document.removeEventListener('keydown', on, true); b.classList.remove('wait');
          if (e.key === 'Escape') return keyLabels();
          if (KEY_BAD.includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) { keyLabels(); return toast('F11·Esc·Tab·Enter와 조합키(Ctrl 등)는 단축키로 쓸 수 없습니다.', 'bad', '단축키'); }
          const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, me = b.dataset.kb, other = Object.keys(settings.keys).find(x => x !== me && settings.keys[x].toLowerCase() === k);
          if (other) settings.keys[other] = settings.keys[me];
          settings.keys[me] = k; Sound.saveSet(); keyLabels();
        };
        document.addEventListener('keydown', on, true);
      });
      modal.querySelector('#sKeyReset').onclick = () => { settings.keys = { ...KEYS0 }; Sound.saveSet(); keyLabels(); };
      modal.querySelector('#sBgm').onchange = e => { settings.bgm = e.target.checked; Sound.saveSet(); Sound.bgm(settings.bgm); };
      modal.querySelector('#sSong').onchange = e => { settings.song = +e.target.value; Sound.saveSet(); if (settings.bgm) Sound.bgm(true); };
      modal.querySelector('#sSfx').onchange = e => { settings.sfx = e.target.checked; Sound.saveSet(); Sound.sfx('click'); };
      modal.querySelector('#sBgmVol').oninput = e => Sound.vol('bgmVol', +e.target.value);
      modal.querySelector('#sSfxVol').oninput = e => Sound.vol('sfxVol', +e.target.value);
      modal.querySelector('#sSfxVol').onchange = () => Sound.sfx('click');
      modal.querySelector('#sConfAp').onchange = e => { settings.confAp = e.target.checked; Sound.saveSet(); };
      modal.querySelector('#sConfAap').onchange = e => { settings.confAap = e.target.checked; Sound.saveSet(); };
      modal.querySelector('#sCost').onchange = e => { settings.skipCost = !e.target.checked; Sound.saveSet(); };
      modal.querySelector('#sDiff')?.addEventListener('change', e => { // 게임 중 난이도 변경: 바로 적용하고 기록에 남김
        if (GameState.current) setDiff(e.target.value);
      });
      modal.querySelector('#sExp').onclick = exportSave;
      modal.querySelector('#sImp').onclick = () => $('#importFile').click();
      modal.querySelector('#sQr').onclick = qrSend;
      modal.querySelector('#sQrIn').onclick = () => openModal({ title: '링크로 받기', html: '<p class="small muted">다른 기기에서 ‘QR로 보내기’로 만든 링크를 붙여 넣으세요.</p><input type="text" id="qrIn" style="width:100%" placeholder="https://…#qr=…" autocomplete="off">', buttons: [{ t: '취소' }, { t: '받기', pri: true, fn: () => qrRecv(qrInV) }], onOpen: m2 => { const i = m2.querySelector('#qrIn'); i.oninput = () => qrInV = i.value; qrInV = ''; } });
      if (modal.querySelector('#sDir')) modal.querySelector('#sDir').onclick = pickSaveDir;
      if (modal.querySelector('#sSlots')) modal.querySelector('#sSlots').onclick = slotsModal;
      modal.querySelector('#sNew').onclick = () => openModal({ title: '새 게임', html: '<p>현재 진행 상황을 지우고 새로 시작할까요? 필요하면 먼저 파일로 내보내세요.</p>', buttons: [{ t: '취소' }, { t: '새로 시작', pri: true, fn: newGameModal }] });
      modal.querySelector('#sWipe').onclick = () => openModal({ title: '게임 데이터 지우기', html: '<p>이 브라우저에 저장된 진행 중인 게임, 자동 저장 목록, 설정을 모두 지우고 처음 화면으로 돌아갑니다. <b>되돌릴 수 없습니다.</b> 남길 세이브는 먼저 파일로 내보내세요.</p><p class="small muted">폴더에 저장된 세이브 파일과 같은 주소의 다른 사이트 데이터는 지우지 않습니다.</p>', buttons: [{ t: '취소' }, { t: '모두 지우기', pri: true, fn: wipeData }] });
    },
  });
}
function newGameModal() {
  left = 0; turnStart = null;
  openModal({
    title: '정당 창당', dismiss: false, wide: true, html: `
    <p class="muted small">발기인 200명과 함께 중앙당창당준비위원회를 결성합니다. 6개월 안에 5개 이상 시·도당(각 당원 1,000명)을 만들어 선관위에 등록하세요.</p>
    <form id="ng" style="display:flex;flex-direction:column;gap:12px">
      <div class="split2 ngcols">
        <div class="ngf">
          <label class="f">정당 이름 *<input type="text" name="name" maxlength="12" required value="새미래당" autocomplete="off"><span class="h" id="ngErr" role="alert"></span></label>
          <div class="f">정당 색<div class="swatches">${PCOLORS.map(([n, c], i) => `<label><input type="radio" name="color" value="${c}" ${i ? '' : 'checked'}><span style="background:${c}" title="${n}"></span><b class="sr">${n}</b></label>`).join('')}</div></div>
          <div class="row">
            <label class="f">노선<select name="ideo"><option value="1">진보</option><option value="0" selected>중도</option><option value="-1">보수</option></select></label>
            <label class="f">창당 본거지<select name="home">${regionList.map(r => `<option value="${r.k}" ${r.k === 'seoul' ? 'selected' : ''}>${r.n}</option>`).join('')}</select></label>
          </div>
          <div class="row ngwho">
            <label class="f">당 대표 이름 *<input type="text" name="leader" maxlength="${NAME_MAX}" required value="${genName('M', 45)}"></label>
            <label class="f">나이<input type="number" name="age" min="18" max="85" value="45"><span class="h">대선 출마는 40세 이상</span></label>
            <label class="f">성별<select name="gender"><option value="M">남</option><option value="F">여</option></select></label>
          </div>
          <label class="f">슬로건<input type="text" name="slogan" maxlength="30" placeholder="선택 사항"></label>
        </div>
        <fieldset class="diffpick"><legend>난이도</legend>${diffCards('veteran')}</fieldset>
      </div>
      <button class="btn pri" type="submit">창당준비위원회 결성 신고</button>
      <button class="btn" type="button" id="ldFile">저장 파일 불러오기</button>
    </form>`,
    onOpen: m => {
      m.querySelector('#ldFile').onclick = () => $('#importFile').click();
      const f = m.querySelector('#ng');
      f.onsubmit = e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        v.name = v.name.trim(); v.leader = v.leader.trim();
        const err = partyNameErr(v.name) || (!v.leader ? '대표 이름을 입력하세요.' : nameErr(v.leader));
        if (err) { m.querySelector('#ngErr').textContent = err; m.querySelector('#ngErr').className = 'h bad'; Sound.sfx('bad'); return; }
        v.age = clamp(+v.age || 45, 18, 85);
        newState(v); save(); closeModal(); currentTab = 'home'; selReg = v.home; tutKey = ''; renderAll(); Sound.sfx('ok'); // 안내는 튜토리얼이 맡음(건너뛰면 그때 알림)
      };
    },
  });
}

