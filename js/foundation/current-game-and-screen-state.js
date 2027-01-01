'use strict';

// 지금 진행 중인 게임 판을 쥐는 곳. 다른 파일은 GameState.current로 읽고(game이라는 전역 이름은 없음), 판을 바꾸는 길은 GameState.replace() 하나뿐: 새 게임·불러오기·시작·데이터 지우기만 부름.
const GameState = (() => { let current = null; return { get current() { return current; }, replace(g) { current = g; return g; } }; })();
let currentTab = 'home', selReg = 'seoul', modalOpen = false;
let shownTab = null, fresh = []; // 이번에 들어온 탭에서 방금 확인한 알림(카드에 '다시 가능' 표시)
