'use strict';

// ---------- 저장 ----------
// 불러오기 공통 끝단(localStorage·옛 키·파일·QR·슬롯 모두 loadSave/loadText를 거쳐 여기로 옴): 형식 감지 → (옛 형식(v1·v2)일 때만 legacy.js가 v3로 변환) → shape → hydrate → wire. v3는 변환 없이 곧바로 shape → hydrate → wire(doc/save-v3.md)
function restore(o) { return wireUp(SaveFormat.hydrate(SaveFormat.shape(upgrade(o)))); }

// 어느 형식이든 현재 형식(v4)으로 올림. 버전별 변환 순서를 아는 곳은 여기뿐: 새 형식이 나오면 끝에 한 줄 추가, 옛 형식 지원을 끊으면 첫 줄과 legacy.js를 지움
function upgrade(o) {
  o = SaveFormat.detect(o) < 3 ? Legacy.toV3(o) : Legacy.midV3(o); // v1·v2 → v3 | 개발 중간 v3 바로잡기
  return SaveFormat.up4(o); // v3 → v4(이미 v4면 그대로)
}

// 불러온 v3(변환을 거쳤든 아니든)를 게임이 쓰는 모양으로 잇기: 저장 안 하는 것(당 목록 TR_IDS 등·값 창구·선거 일정)을 다시 세우고, 남이 만든 저장 파일을 막음
function wireUp(o) {
  syncIds(o); defTrust(o); defFame(o); defSup(o); rebuildSched(o); SaveFormat.shape(o);
  // 저장 파일은 남이 만든 것일 수 있음: HTML 속성에 그대로 들어가는 사진·색은 형식만 허용
  if (!okImg(o.parties.P.img)) o.parties.P.img = undefined; // 색 형식은 Party.fresh가 이미 막음
  for (const p of poolList(o) || []) if (!okImg(p.img)) delete p.img;
  return o;
}

function save() {
  if (!GameState.current) return;
  const data = SaveFormat.stringify(GameState.current), put = () => { try { localStorage.setItem(SAVE_KEY, data); return true; } catch (e) { return false; } };
  if (put()) return;

  // 저장 공간이 모자라면(사파리 약 5MB) 옛 형식 키를 오래된 것부터 지우고 다시. 못 쓰면 다음에 옛 저장으로 되돌아가 버림
  const gone = [];

  for (const k of [...OLD_SAVE_KEYS].reverse()) {
    try { const v = localStorage.getItem(k); if (v === null) continue; localStorage.removeItem(k); gone.push([k, v]); } catch (e) { continue; }
    if (put()) return;
  }

  for (const [k, v] of gone) { try { localStorage.setItem(k, v); } catch (e) { } } // 그래도 못 쓰면 옛 저장은 되돌려 둠
  ScreenRequests.toast('브라우저 저장소를 쓸 수 없습니다. 저장 창에서 파일로 내보내세요.', 'sys', '자동 저장 실패');
}

function loadSave() {
  try {
    const t = [SAVE_KEY, ...OLD_SAVE_KEYS].map(k => localStorage.getItem(k)).find(Boolean), o = t && JSON.parse(t); // 새 키가 없으면 옛 형식(2·1) 저장을 읽어 변환(저장하면 새 키에 씀)
    return SaveFormat.detect(o) ? restore(o) : null;
  } catch (e) { console.error('저장 불러오기 실패', e); return null; }
}

function exportSave() {
  save();
  downloadFile(new Blob([SaveFormat.stringify(GameState.current)], { type: 'application/json' }), `정당키우기_${party('P').name}_${fdate(Clock.day).slice(0, 10)}.json`);
}

function downloadFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#importFile').onchange = ev => {
  const f = ev.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => loadText(rd.result);
  rd.readAsText(f); ev.target.value = '';
};

function loadText(t) {
  try { const o = JSON.parse(t); if (!SaveFormat.detect(o)) throw 0; GameState.replace(restore(o)); stopTurn(); save(); ScreenRequests.closeModal(); ScreenRequests.renderAll(); ScreenRequests.toast('저장 파일을 불러왔습니다.', 'sys', '불러오기'); diffCheck(); }
  catch (e) { ScreenRequests.toast('올바른 저장 파일이 아닙니다.', 'sys', '불러오기 실패'); }
}

// 난이도 바꾸기(설정 창·불러오기 확인): 바로 적용하고 기록에 남김
function setDiff(k) {
  if (GameState.current.diff === k) return;
  const was = difficulty().n; GameState.current.diff = k;
  addLog(`난이도를 ${was}에서 ${withRoParticle(difficulty().n)} 바꿨습니다.`); ScreenRequests.toast(`${withRoParticle(difficulty().n)} 바꿨습니다.`, 'sys', '난이도 변경');
  save(); ScreenRequests.renderAll();
}

// 저장 파일을 불러온 뒤 난이도 한 번 확인(그대로 두거나 바꿈)
function diffCheck() {
  let k = GameState.current.diff;
  ScreenRequests.openModal({ title: '난이도 확인', dismiss: false, html: `<p class="small muted">이 저장 파일의 난이도는 <b>${escapeHtml(difficulty().n)}</b>입니다. 바꾸면 이제부터 새 난이도를 따르고, 시작 자금은 다시 주지 않습니다.</p><fieldset class="diffpick"><legend class="sr">난이도</legend>${diffCards(GameState.current.diff)}</fieldset>`,
    buttons: [{ t: '확인', pri: true, fn: () => setDiff(k) }], onOpen: m => m.querySelector('.diffpick').onchange = e => k = e.target.value });
}

// QR로 기기 간 옮기기: 세이브를 gzip → AES-GCM 암호화해 ntfy.sh 첨부(약 3시간 뒤 자동 삭제)에 올리고, 링크 #qr=파일ID.열쇠 를 QR로 보여 줌
// 열쇠는 # 뒤라 서버로 안 가므로 서버엔 암호문만 남음. 받는 쪽은 그 링크를 열거나(카메라) 설정에 붙여 넣음
const b64u = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipeBytes = (b, ts) => new Response(new Blob([b]).stream().pipeThrough(ts)).arrayBuffer();

async function qrSend() {
  save();
  ScreenRequests.openModal({ title: 'QR로 보내기', html: '<p class="muted">세이브를 올리는 중…</p>' });

  try {
    const raw = crypto.getRandomValues(new Uint8Array(16));
    const id = await uploadCipher(await encryptSave(raw));
    const base = location.protocol.startsWith('http') ? location.origin + location.pathname : 'https://39byte.github.io/Party_Tycoon/';
    const link = `${base}#qr=${id}.${b64u(raw)}`;
    await loadQrScript();
    showQrLink(link);
  } catch (e) { ScreenRequests.closeModal(); ScreenRequests.toast('올리지 못했습니다. 인터넷 연결을 확인하고 다시 해 보세요.', 'sys', 'QR로 보내기 실패'); }
}

// [초기화 벡터, 암호문]: 세이브를 gzip으로 줄이고 열쇠 raw로 AES-GCM 암호화
async function encryptSave(raw) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await pipeBytes(SaveFormat.stringify(GameState.current), new CompressionStream('gzip')));
  return [iv, enc];
}

// 올린 파일의 id
async function uploadCipher(parts) {
  const res = await fetch('https://ntfy.sh/pt' + b64u(crypto.getRandomValues(new Uint8Array(18))), { method: 'PUT', body: new Blob(parts), headers: { Filename: 's.bin' } });
  return (await res.json()).attachment.url.split('/file/')[1];
}

async function loadQrScript() {
  if (window.qrcode) return;
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
}

function showQrLink(link) {
  const q = qrcode(0, 'M'); q.addData(link); q.make();
  ScreenRequests.openModal({ title: 'QR로 보내기', html: `<p>받을 기기의 카메라로 QR을 찍어 링크를 여세요. 컴퓨터나 홈 화면 앱으로 받을 때는 아래 링크를 그 기기의 설정 → '링크로 받기'에 붙여 넣으세요.</p>
      <div style="background:#fff;padding:12px;border-radius:8px;width:min(260px,100%);margin:12px auto">${q.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}</div>
      <div class="row"><input type="text" id="qrLink" readonly value="${escapeHtml(link)}" style="flex:1;min-width:0"><button class="btn" id="qrCopy">복사</button></div>
      <p class="small muted" style="margin-top:8px">약 3시간 뒤 서버에서 지워집니다. 세이브는 암호화되어 올라가며, 풀 열쇠는 이 링크에만 있으니 다른 사람에게 보여 주지 마세요.</p>`,
    buttons: [{ t: '닫기', pri: true }],
    onOpen: m => m.querySelector('#qrCopy').onclick = () => { navigator.clipboard?.writeText(link); m.querySelector('#qrLink').select(); ScreenRequests.toast('링크를 복사했습니다.', 'sys', 'QR로 보내기'); } });
}

let qrInV = '';

async function qrRecv(s) {
  const m = /qr=([\w.-]+)\.([\w-]{22})/.exec(s || '');
  if (!m) return ScreenRequests.toast('QR 링크가 올바르지 않습니다.', 'sys', '링크로 받기 실패');

  try {
    const res = await fetch('https://ntfy.sh/file/' + m[1]); if (!res.ok) throw 0;
    const b = new Uint8Array(await res.arrayBuffer());
    const key = await crypto.subtle.importKey('raw', unb64u(m[2]), 'AES-GCM', false, ['decrypt']);
    const t = new TextDecoder().decode(await pipeBytes(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)), new DecompressionStream('gzip')));
    const o = JSON.parse(t);
    const go = () => loadText(t);
    if (!GameState.current) return go();
    ScreenRequests.openModal({ title: 'QR로 받기', dismiss: false, html: `<p><b>${escapeHtml(o.parties?.P?.name ?? o.party?.name ?? '')}</b> | ${o.day != null ? fdate(o.day) : ''} 세이브를 받았습니다. 지금 하던 <b>${escapeHtml(party('P').name)}</b> 대신 불러올까요?</p>`, buttons: [{ t: '취소' }, { t: '불러오기', pri: true, fn: go }] });
  } catch (e) { ScreenRequests.toast('세이브를 받지 못했습니다. 3시간이 지났거나 링크가 잘렸을 수 있습니다.', 'sys', '링크로 받기 실패'); }
}

window.addEventListener('beforeunload', save);

// 폴더 자동 저장(크롬·엣지 File System Access API): 고른 폴더의 save/정당이름/에 매 턴 새 JSON을 만들고 정당마다 최근 SAVE_MAX개만 남김
// 폴더 핸들은 IndexedDB에 둬서 다음에 열면 권한만 다시 받음(턴 종료 누를 때)
let saveDir = null;
const SAVE_MAX = 20;

const kvStore = (mode, fn) => new Promise((ok, no) => {
  const r = indexedDB.open('party-tycoon', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => no(r.error);
  r.onsuccess = () => { const db = r.result, tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv')); tx.oncomplete = tx.onabort = () => db.close(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }; // 연결을 닫아 둬야 데이터 지우기(deleteDatabase)가 막히지 않음
});

if (window.indexedDB) kvStore('readonly', s => s.get('saveDir')).then(h => saveDir = h || null).catch(() => { });

async function pickSaveDir() {
  try {
    let d = await showDirectoryPicker({ id: 'save', mode: 'readwrite' });
    if (d.name !== 'save') d = await d.getDirectoryHandle('save', { create: true });
    saveDir = d; await kvStore('readwrite', s => s.put(d, 'saveDir')); await saveToDir();
    ScreenRequests.toast(`'${d.name}' 폴더에 매 턴 자동 저장합니다.`, 'sys', '저장 폴더 지정'); ScreenRequests.settingsModal(true);
  } catch (e) { if (e.name !== 'AbortError') ScreenRequests.toast('그 폴더에는 저장할 수 없습니다.', 'sys', '저장 폴더 실패'); }
}

async function saveToDir() {
  if (!saveDir || !GameState.current) return;
  try {
    if (await saveDir.queryPermission({ mode: 'readwrite' }) !== 'granted') return ScreenRequests.toast('폴더 쓰기 권한이 없어 저장하지 못했습니다. 저장 창에서 폴더를 다시 고르세요.', 'sys', '폴더 자동 저장 실패');
    const dir = await saveDir.getDirectoryHandle(fsSafe(party('P').name), { create: true }); // 정당별 하위 폴더
    await writeSaveFile(dir, saveName(new Date().toISOString()));
    await pruneSaveDir(dir);
  } catch (e) { ScreenRequests.toast('저장 창에서 폴더를 다시 고르세요.', 'sys', '폴더 자동 저장 실패'); }
}

async function writeSaveFile(dir, name) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(SaveFormat.stringify(GameState.current)); await w.close();
}

// 세이브 파일은 정당마다 최대 SAVE_MAX개, 넘치면 가장 오래된 것부터 삭제
async function pruneSaveDir(dir) {
  const files = [];
  for await (const [n, h] of dir.entries()) if (h.kind === 'file' && n.startsWith('정당키우기_') && n.endsWith('.json')) files.push({ n, t: (await h.getFile()).lastModified });
  files.sort((a, b) => a.t - b.t);
  for (const f of files.slice(0, Math.max(0, files.length - SAVE_MAX))) await dir.removeEntry(f.n);
}

// 이 브라우저의 게임 데이터(진행 중 세이브·설정·자동 저장 목록·저장 폴더 지정)만 지우고 새로고침. 오프라인용 게임 파일 캐시, 같은 주소의 다른 사이트 데이터, 폴더에 저장된 파일은 그대로
function wipeData() {
  GameState.replace(null); // 새로고침·창 내림 때 다시 저장되지 않게
  [SAVE_KEY, ...OLD_SAVE_KEYS, SET_KEY].forEach(k => { try { localStorage.removeItem(k); } catch (e) { } });
  if (!window.indexedDB) return location.reload();
  const r = indexedDB.deleteDatabase('party-tycoon'); r.onsuccess = r.onerror = r.onblocked = () => location.reload();
}

const fsSafe = n => n.replace(/[\\/:*?"<>|]/g, '_');
const saveName = iso => fsSafe(`정당키우기_${party('P').name}_${fdate(Clock.day).slice(0, 10)}_${iso.replace(/[:.]/g, '-')}.json`);

// 자동 저장 세이브의 정당 이름(옛 세이브는 파일 이름에서 읽음)
const slotParty = x => x.party ?? /^정당키우기_(.*)_\d{4}\.\d\d\.\d\d_/.exec(x.name)?.[1] ?? '';

// 사파리 등 폴더를 고를 수 없는 브라우저: 같은 방식(매 턴 새 세이브, 정당마다 최근 SAVE_MAX개)으로 브라우저 안(IndexedDB 'slot:시각' 키)에 저장
const SLOTS = window.indexedDB && !window.showDirectoryPicker ? IDBKeyRange.bound('slot:', 'slot;') : null;

async function saveToSlots() {
  if (!SLOTS || !GameState.current) return;
  try {
    const k = 'slot:' + new Date().toISOString();
    await kvStore('readwrite', s => s.put({ k, name: saveName(k.slice(5)), party: party('P').name, data: SaveFormat.stringify(GameState.current) }, k));
    // ponytail: 정리할 때 세이브를 전부 읽음(정당 수 × SAVE_MAX개). 느려지면 정당 이름을 키에 넣어 범위로 읽기
    const ks = (await kvStore('readonly', s => s.getAll(SLOTS))).filter(x => slotParty(x) === party('P').name).map(x => x.k); // 키가 시각순으로 정렬됨
    for (const old of ks.slice(0, Math.max(0, ks.length - SAVE_MAX))) await kvStore('readwrite', s => s.delete(old));
  } catch (e) { ScreenRequests.toast('브라우저 저장 공간이 부족할 수 있습니다. 파일로 내보내 두세요.', 'sys', '자동 저장 실패'); }
}

// 정당별 접이식 묶음(지금 정당이 맨 위). data-ld·data-sh는 list 안의 번호
function slotGroupsHtml(list) {
  const parties = [...new Set(list.map(slotParty))].sort((a, b) => GameState.current ? (b === party('P').name) - (a === party('P').name) : 0);
  return parties.map((pty, gi) => {
    const xs = list.map((x, i) => [x, i]).filter(([x]) => slotParty(x) === pty);
    return `<details class="slotg" ${gi ? '' : 'open'}><summary><b>${escapeHtml(pty || '이름 없음')}</b> <span class="pill">${xs.length}개</span></summary>${xs.map(([x, i]) => slotRowHtml(x, i, pty)).join('')}</details>`;
  }).join('');
}

const slotRowHtml = (x, i, pty) => `<div class="row" style="justify-content:space-between;align-items:center;gap:8px;margin-top:8px"><span class="small" style="word-break:break-all">${escapeHtml(x.name.replace(/^정당키우기_|\.json$/g, '').replace(fsSafe(pty) + '_', ''))}</span><span class="btns"><button class="btn" data-ld="${i}">불러오기</button><button class="btn" data-sh="${i}">내보내기</button></span></div>`;

function shareSlot(x) {
  const f = new File([x.data], x.name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => { });
  downloadFile(f, x.name);
}

// 세이브 목록. 내보내기는 공유 시트(iOS '파일에 저장'으로 원하는 폴더) → 안 되면 다운로드
// 정당별로 묶어 보여 줌(지금 정당이 맨 위, 나머지는 최근에 저장한 순). ponytail: 열 때 세이브를 전부 읽음. 공유는 클릭 직후 동기로 불러야 사파리가 막지 않아서
async function slotsModal() {
  let list = [];
  try { list = (await kvStore('readonly', s => s.getAll(SLOTS))).reverse(); } catch (e) { }

  ScreenRequests.openModal({
    title: '자동 저장 목록', wide: true,
    html: list.length ? `<p class="small muted">정당마다 최신순, 최근 ${SAVE_MAX}개. 불러오면 지금 진행 상황은 이 세이브로 바뀝니다.</p>${slotGroupsHtml(list)}` : '<p>아직 자동 저장된 세이브가 없습니다. 턴을 종료하면 저장됩니다.</p>',
    buttons: [{ t: '닫기', pri: true }],
    onOpen: m => {
      m.querySelectorAll('[data-ld]').forEach(b => b.onclick = () => loadText(list[b.dataset.ld].data));
      m.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => shareSlot(list[b.dataset.sh]));
    },
  });
}

