'use strict';
// 게임 규칙 코드(턴·의회·선거·이벤트 등)가 화면에 부탁하는 일(토스트·팝업·다시 그리기)의 창구.
// 규칙 파일은 toast·openModal·renderAll 같은 화면 함수를 직접 부르지 않고 ScreenRequests.toast(...)처럼 부름.
// 화면 쪽(screen-shell-top-bar-nav-and-map.js 끝)이 connect()로 실제 함수를 이어 줌. 이어지기 전(화면 없이 규칙만 돌릴 때)에는 부탁이 조용히 무시됨.
const ScreenRequests = {
  screen: null,
  connect(screen) { this.screen = screen; },
  toast(...args) { return this.screen?.toast(...args); },
  openModal(...args) { return this.screen?.openModal(...args); },
  closeModal(...args) { return this.screen?.closeModal(...args); },
  renderAll() { return this.screen?.renderAll(); },
  renderTop() { return this.screen?.renderTop(); },
  renderPanel() { return this.screen?.renderPanel(); },
};
