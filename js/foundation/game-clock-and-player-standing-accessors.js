'use strict';

// game.day(오늘 날짜 번호)·game.trust(우리 당 전국 신뢰도)·game.fame(우리 당 인지도 원값)를 읽고 쓰는 창구.
// 다른 파일은 game.day 같은 칸을 직접 만지지 않고 Clock.day, PlayerStanding.trust처럼 씀. 읽을 때마다 지금의 game을 따라가므로 불러오기·새 게임으로 game이 바뀌어도 안전함.
// 속성이라 `PlayerStanding.trust += 1`처럼 그대로 쓸 수 있음(값 범위 처리·변경 기록을 한 곳에 더하고 싶을 때 여기만 고치면 됨)
const Clock = { get day() { return GameState.current.day; }, set day(v) { GameState.current.day = v; } };

const PlayerStanding = {
  get trust() { return GameState.current.trust; }, set trust(v) { GameState.current.trust = v; },
  get fame() { return GameState.current.fame; }, set fame(v) { GameState.current.fame = v; },
};
