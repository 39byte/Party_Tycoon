'use strict';
// 선거 모음 조회 창구: 본선거(S.camps)와 재·보궐선거(S.byes)를 담는 모양은 여기만 앎. DOM 없음.
// S·newCamp·inCampaign은 index.html 것(부를 때 있으면 됨)
const Calendar = {
  camps: () => Object.values(S.camps), // 공천이 열린 본선거
  camp: key => S.camps[key],
  open: e => S.camps[e.key] = newCamp(e),
  close: key => { delete S.camps[key]; },
  campaigning: () => Calendar.camps().filter(inCampaign),
  byes: () => S.byes,
  bye: id => S.byes.find(b => b.id === id),
  addBye: b => { S.byes.push(b); },
  dropByes: test => { S.byes = S.byes.filter(b => !test(b)); },
};
