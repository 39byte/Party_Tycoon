// 테스트용: index.html의 <script src> 순서가 스크립트 목록의 단일 출처. 게임 코드(js/*.js, 시작 파일 main.js 제외)를 이어 붙인 문자열과 vm에 올릴 파일 목록을 줌
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'); // 윈도우 체크아웃(CRLF)에서도 같게
const SCRIPTS = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const BOOT = 'js/game-startup.js'; // 화면을 그리고 타이머를 켜는 시작 코드: DOM 가짜 위에선 올리지 않음
const LIBS = ['logic', 'data', 'savefmt', 'legacy', 'art', 'election', 'election-ui'].map(n => `js/lib/${n}.js`); // 게임 상태 없이 node에서도 읽히는 파일(게임 전역 검사 대상 아님)
const GAME = SCRIPTS.filter(f => f.startsWith('js/') && f !== BOOT && !LIBS.includes(f));
const src = GAME.map(f => read(f).replace(/^'use strict';\n/, '')).join('');
if (!SCRIPTS.includes(BOOT) || GAME.length < 20 || src.length < 200000) throw new Error('index.html 스크립트 목록을 못 읽음');

module.exports = { SCRIPTS, GAME, BOOT, src, loadAll: (vm, ctx) => { for (const f of SCRIPTS) if (f !== BOOT) vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
    // 테스트가 R('game.day')처럼 읽는 편의 별칭(읽기 전용). 게임 코드는 GameState.current를 씀
    vm.runInContext("Object.defineProperty(globalThis, 'game', { get: () => GameState.current })", ctx); } };
