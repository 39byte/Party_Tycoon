// node test_elec.js — 선거 기준 결과. test_saves/v3 저장을 시드 고정으로 선거일까지 돌려 test_saves/elec_expected.json과 비교
// 저장은 고정 입력(v3 게임을 처음부터 진행해 만든 것, d4f3133·bb0c1cc) | --update: 기준 결과를 지금 코드로 다시 씀 | --dump 폴더: 선거 뒤 저장 전문과 화면 문자열을 씀(저장 형식을 바꿀 때 대조용)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, 'test_saves', 'v3'), EXP = path.join(__dirname, 'test_saves', 'elec_expected.json');

function game(seed) {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
  const a = html.indexOf("<script>\n'use strict'"), b = html.indexOf('// ---------- 시작 ----------');
  const fake = () => { const f = function () { }; const p = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : p, apply: () => p, construct: () => p, set: () => true }); return p; };
  const ctx = { console, setInterval() { }, setTimeout() { }, clearInterval() { }, clearTimeout() { }, addEventListener() { }, requestAnimationFrame() { },
    localStorage: { getItem: () => null, setItem() { }, removeItem() { } }, location: { hash: '', protocol: 'file:', pathname: '', search: '' },
    document: fake(), navigator: fake(), history: fake(), CSS: fake(), getComputedStyle: fake(), matchMedia: () => ({ matches: false, addEventListener() { } }),
    ResizeObserver: class { observe() { } }, IntersectionObserver: class { observe() { } }, MutationObserver: class { observe() { } }, Audio: class { }, Image: class { }, Blob: class { },
    URL: { createObjectURL() { } }, performance: { now: () => 0 }, crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, innerWidth: 1000, innerHeight: 800, devicePixelRatio: 1 };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(`{ let s = ${seed}; Math.random = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }`, ctx);
  for (const f of ['logic.js', 'data.js', 'savefmt.js', 'legacy.js', 'art.js', 'election.js', 'election-ui.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  vm.runInContext(html.slice(a + 8, b), ctx, { filename: 'index.html' });
  return c => vm.runInContext(c, ctx);
}

// [이름, 저장 파일, 선거일까지 붙들 우리 당 지지율]
const CASES = [['1_draft'], ['8_draft_file', '1_draft', 40, 1], ['2_filed'], ['3_joint_bye'], ['4_bye'], ['5_unified'], ['6_gov_bye'], ['7_pres_win', '5_unified', 95]];

const hash = t => require('crypto').createHash('sha1').update(t).digest('hex');
const load = file => {
  const R = game(4242), raw = fs.readFileSync(path.join(DIR, file + '.json'), 'utf8');
  R(`globalThis.__raw = ${JSON.stringify(raw)}; game = restore(JSON.parse(__raw)); game.money = Math.max(game.money, 1e12);`);
  return R;
};
// 선거 화면 문자열. 화면을 그리면 초안 채우기·난수가 돌아갈 수 있어 결과 계산과 다른 게임에서 부름
const ui = R => R(`JSON.stringify([Calendar.camps().map(c => [c.key, evCamp(c)]), evBye(), evSched(), bannerItems(), nextSteps()])`);

// 저장 하나를 그 시점의 선거가 모두 끝날 때까지 돌림
function run([name, file = name, sup = 40, fileDraft]) {
  const R = load(file);
  if (fileDraft) R(`for (const c of Calendar.camps()) { registerCands(c.key, true); if (!Election.filing(c)) throw new Error('초안 등록 실패: ' + buildReg(c).err.join(' | ')); }`);
  const sha = () => hash(R('SaveFormat.stringify(game)'));
  const loaded = sha(), ui0 = ui(load(file));
  // 개표 결과 창(총선·지선·대선·보궐)도 모음
  R('globalThis.__m = []; openModal = (orig => a => { __m.push([a.title, a.html]); return orig(a); })(openModal);');
  const end = R(`Math.max(...Calendar.camps().map(c => c.day), ...Calendar.byes().map(b => b.day))`);
  // 우리 당 지지율을 붙들어 당선·환급·보조금 경로까지 지나감
  while (R('game.day') < end) { assert(!R('game.over'), name); R(`for (const r of regionList) game.parties.P.sup[r.k] = ${sup}; tick()`); }
  const text = R('SaveFormat.stringify(game)'), modals = R('JSON.stringify(__m.filter(m => /개표|선거 결과|보궐/.test(m[0])))');
  const out = JSON.parse(R(`JSON.stringify({ day: game.day, money: Math.round(game.money),
    seats: Object.fromEntries(Object.entries(game.parties).map(([k, p]) => [k, p.seatRec])), gov: Object.fromEntries(Object.entries(game.regions).map(([k, r]) => [k, r.govParty])),
    pres: presidency.party, presName: presidency.name, pending: game.pending, results: game.results.filter(r => r.d > 0), fx: game.log.filter(l => /개표|당선|결과|공천|후보/.test(l.t)).length })`));
  const screens = [ui0, modals, ui(R)];
  const dump = process.argv.indexOf('--dump');
  if (dump > 0) { const d = process.argv[dump + 1]; fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name + '.after.json'), text); fs.writeFileSync(path.join(d, name + '.ui.json'), JSON.stringify(screens)); }
  return { loaded, after: hash(text), ui: screens.map(hash), out };
}

// v3 저장은 up4 검사의 고정 입력(지금 코드로 다시 만들면 v3가 아님)
if (process.argv.includes('--gen')) throw new Error('test_saves/v3는 고정 입력입니다. 다시 만들지 않습니다.');
const got = Object.fromEntries(CASES.map(c => [c[0], run(c)]));
if (process.argv.includes('--update')) fs.writeFileSync(EXP, JSON.stringify(got, null, 1));
const want = JSON.parse(fs.readFileSync(EXP, 'utf8'));
for (const [n] of CASES) {
  assert.deepStrictEqual(got[n].out, want[n].out, `${n}: 선거 결과가 기준과 다름`);
  assert.strictEqual(got[n].loaded, want[n].loaded, `${n}: 불러온 저장의 직렬화가 다름`);
  assert.strictEqual(got[n].after, want[n].after, `${n}: 선거 뒤 직렬화가 다름`);
  assert.deepStrictEqual(got[n].ui, want[n].ui, `${n}: 선거 화면(불러온 직후 | 개표 창 | 개표 뒤)이 다름`);
}
assert(!/NaN/.test(JSON.stringify(got)), '기준 결과에 NaN');
console.log(`선거 기준 결과 ok (${CASES.length}개)`);
