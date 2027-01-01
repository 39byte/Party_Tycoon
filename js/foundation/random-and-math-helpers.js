'use strict';

// 난수·수학 도우미: 게임 상태(game)를 읽지 않는 순수 함수만
const random = Math.random, randomBetween = (a, b) => a + random() * (b - a), pick = a => a[Math.floor(random() * a.length)];
const pickWeighted = (items, ws) => { let x = random() * sum(ws); return pickAt(items, ws, x); }; // 가중치에 비례해 하나. random()을 한 번 씀
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// o[k]에 d를 더하고 범위(기본 0~100) 안으로 자름. 신뢰도·인지도·충성·결속·청렴·관계 수치 공통
const bump = (o, k, d, lo = 0, hi = 100) => o[k] = clamp(o[k] + d, lo, hi);

// 기록 목록 공통: 뒤에 붙이고 칸 수(n)를 넘으면 가장 오래된 것을 버림. 넣은 것을 돌려줌. 넣을 때 따로 거르는 목록(blun)과 slice·splice로 자르는 목록(fac·pubs·tpubs)은 쓰지 않음
const pushCap = (arr, x, n) => { arr.push(x); if (arr.length > n) arr.shift(); return x; }, TALK_N = 20; // TALK_N: 인물별 대화 내역 칸 수
const gauss = () => { let u = 0, v = 0; while (!u) u = random(); while (!v) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const sum = a => a.reduce((x, y) => x + y, 0);

function pickAt(items, ws, x) { return items.find((_, i) => (x -= ws[i]) < 0); } // 0~합 사이 x가 떨어진 칸
