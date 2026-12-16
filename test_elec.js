// node test_elec.js — 선거 기준 결과. test_saves/v3 저장을 시드 고정으로 선거일까지 돌려 test_saves/elec_expected.json과 비교
// --gen: 저장 5개를 새로 만듦(게임을 처음부터 진행) | --update: 기준 결과를 지금 코드로 다시 씀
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
  for (const f of ['logic.js', 'data.js', 'savefmt.js', 'legacy.js', 'art.js', 'election.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  vm.runInContext(html.slice(a + 8, b), ctx, { filename: 'index.html' });
  return c => vm.runInContext(c, ctx);
}

const NAMES = ['1_draft', '2_filed', '3_joint_bye', '4_bye', '5_unified'];

function gen() {
  const R = game(777), save = n => fs.writeFileSync(path.join(DIR, n + '.json'), R('SF.stringify(S)'));
  const until = (cond, max = 800) => { for (let i = 0; !R(cond); i++) { assert(i < max && !R('S.over'), '도달 실패: ' + cond + ' day=' + R('S.day') + ' over=' + R('JSON.stringify(S.over)')); R('tick()'); } };
  const camp = t => `Object.values(S.camps).find(c => c.type === '${t}')`;
  const fileBye = k => { R(`ByeElection.create('${k}', TR_IDS.find(id => party(id).seatRec.d['${k}'] > 0), '사직', '', 'mp')`); // 그 지역에 의석이 있는 당의 궐원 until(`S.byes.some(b => b.k === '${k}' && b.on)`);
    R(`{ const b = S.byes.find(b => b.k === '${k}'); b.reg(nomPool({ type: 'nat' }).filter(p => !isMP(p) && !candIds().has(p.id))[0].id, 1, true); assert_(b.mine); }`); };
  fs.mkdirSync(DIR, { recursive: true });
  R(`globalThis.assert_ = x => { if (!x) throw new Error('준비 실패: ' + new Error().stack.split('\\n').slice(1,3).join(' ') + ' | ' + (S.log || []).slice(-5).map(l => l.t).join(' / ')); };
    newState({ diff: 'shadow', name: '테스트당', color: '#F97316', ideo: 0.2, slogan: 's', home: 'seoul', leader: '홍길동', gender: 'M', age: 45 });
    S.phase = 'reg'; S.regDay = S.lastPart = 0; S.money = 1e13; for (const r of R) { region(r).members = 5000; region(r).chapter = true; S.parties.P.sup[r.k] = 40; } for (let i = 0; i < 150; i++) addTo(S, 'pool', genPerson());`);
  until(camp('nat'));
  R(`nomPref.spread = 'even'; nomAuto(${camp('nat')}.key); assert_(Object.values(${camp('nat')}.draft.reg).some(x => x.slots.length));`); save('1_draft');
  R(`{ const c = ${camp('nat')}; registerCands(c.key, true); if (!c.reg) console.log(buildReg(c).err.slice(0, 5)); assert_(c.reg); }`); save('2_filed');
  until(`!${camp('nat')}`);
  // 지선과 같은 날 의원 보궐
  until(camp('gov'));
  R(`{ const c = ${camp('gov')}; for (const k of ['seoul', 'busan', 'gyeonggi']) c.draft.reg[k].run = true; nomAuto(c.key); registerCands(c.key, true); assert_(c.reg); }`);
  fileBye('daegu'); assert.strictEqual(R(`S.byes.find(b => b.k === 'daegu').wt`), 'gov'); save('3_joint_bye');
  until(`!${camp('gov')}`);
  // 대선: 단일화까지
  until(camp('pres'));
  R(`{ const c = ${camp('pres')}; nomAuto(c.key); registerCands(c.key, true); assert_(c.reg); if (!c.rivals.C) c.rivals.C = rowCopy(presBest('C'), 60); c.unified = 'C'; c.uniAsk = ['C']; }`); save('5_unified');
  until(`!${camp('pres')}`);
  // 단독 보궐(공천 전 일정이 다른 선거와 겹치지 않을 때)
  const t = R('S.day'); until(`(r => r.with === null && !ByeElection.skip(r.day, 'mp'))(L.byeDay(S.day, SCHED, 50, ByeElection.hosts('mp')))`, 1500);
  fileBye('incheon'); assert.strictEqual(R(`S.byes.find(b => b.k === 'incheon').with`), null, `${t}`); save('4_bye');
}

// 저장 하나를 그 시점의 선거가 모두 끝날 때까지 돌림
function run(name) {
  const R = game(4242), raw = fs.readFileSync(path.join(DIR, name + '.json'), 'utf8');
  R(`globalThis.__raw = ${JSON.stringify(raw)}; S = restore(JSON.parse(__raw)); S.money = Math.max(S.money, 1e12);`);
  const sha = () => require('crypto').createHash('sha1').update(R('SF.stringify(S)')).digest('hex');
  const loaded = sha();
  const end = R(`Math.max(...Object.values(S.camps).map(c => c.day), ...S.byes.map(b => b.day))`);
  // 우리 당 지지율을 높게 붙들어 당선·환급·보조금 경로까지 지나감
  while (R('S.day') < end) { assert(!R('S.over'), name); R('for (const r of R) S.parties.P.sup[r.k] = 40; tick()'); }
  return { loaded, after: sha(), out: JSON.parse(R(`JSON.stringify({ day: S.day, money: Math.round(S.money),
    seats: Object.fromEntries(Object.entries(S.parties).map(([k, p]) => [k, p.seatRec])), gov: Object.fromEntries(Object.entries(S.regions).map(([k, r]) => [k, r.govParty])),
    pres: presidency.party, presName: presidency.name, pending: S.pending, results: S.results.filter(r => r.d > 0), fx: S.log.filter(l => /개표|당선|결과|공천|후보/.test(l.t)).length })`)) };
}

if (process.argv.includes('--gen')) gen();
const got = Object.fromEntries(NAMES.map(n => [n, run(n)]));
if (process.argv.includes('--update') || process.argv.includes('--gen')) fs.writeFileSync(EXP, JSON.stringify(got, null, 1));
const want = JSON.parse(fs.readFileSync(EXP, 'utf8'));
for (const n of NAMES) {
  assert.deepStrictEqual(got[n].out, want[n].out, `${n}: 선거 결과가 기준과 다름`);
  assert.strictEqual(got[n].loaded, want[n].loaded, `${n}: 불러온 저장의 직렬화가 다름`);
  assert.strictEqual(got[n].after, want[n].after, `${n}: 선거 뒤 직렬화가 다름`);
}
assert(!/NaN/.test(JSON.stringify(got)), '기준 결과에 NaN');
console.log(`선거 기준 결과 ok (${NAMES.length}개)`);
