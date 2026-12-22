'use strict';
// 지금 진행 중인 게임 판(game)을 쥐는 곳. 판을 바꾸는 길은 GameState.replace() 하나뿐: 새 게임·불러오기·시작·데이터 지우기만 부름.
// 다른 파일은 game이라는 이름으로 읽기만 함(game = …로 바꾸려 하면 오류). 읽을 때마다 지금 판을 따라감.
const GameState = (() => { let current = null; return { get current() { return current; }, replace(g) { current = g; return g; } }; })();
Object.defineProperty(globalThis, 'game', { configurable: true, get: () => GameState.current, set() { throw new Error('game은 GameState.replace()로만 바꿈'); } });
let currentTab = 'home', selReg = 'seoul', modalOpen = false;
