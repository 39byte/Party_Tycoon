'use strict';
const $ = s => document.querySelector(s);
// root 안에서 sel에 맞는 요소마다 처리기를 하나 붙임. fn(요소, 이벤트)
const bindAll = (root, sel, fn, type = 'onclick') => root.querySelectorAll(sel).forEach(el => el[type] = e => fn(el, e));

// 고름 버튼: 누를 data 속성과 켜짐 상태(aria)를 함께 들고 태그 하나를 만듦. look()이 모양, extra는 덧붙일 속성
class Pick {
  constructor(attr, value, label, on, extra = '', state = 'aria-pressed') { Object.assign(this, { attr, value, label, on, extra, state }); }
  look() { return ''; } // 묶음(.seg)이 모양을 정함
  after(attrs) { this.tail = attrs && ' ' + attrs; return this; } // 상태 속성 뒤에 붙일 속성
  toString() { return `<button${this.look()} data-${this.attr}="${this.value}"${this.extra && ' ' + this.extra} ${this.state}="${this.on}"${this.tail || ''}>${this.label}</button>`; } // 출력 문자열은 test_elec.js가 글자 그대로 비교함
}

class Chip extends Pick { // 알약 버튼: 켜지면 강조색
  base = 'btn';
  look() { return ` class="${this.base}${this.on ? ' pri' : ''}"`; }
}

class TabPick extends Pick { // 하위 탭
  constructor(attr, value, label, on, extra = '') { super(attr, value, label, on, extra, 'aria-selected'); }
  look() { return ' role="tab"'; }
}

// 이름표가 앞에 붙은 알약 묶음(공천 후보 고르기의 거르기·정렬 줄)
const labeledChips = (name, items) => pickGroup('filters psort chips', name, [`<span class="small muted" style="align-self:center">${name}</span>`, ...items], 'style="margin-bottom:6px"');

// 고름 버튼 묶음. items는 Pick이나 HTML 조각
const pickGroup = (cls, name, items, extra = '', tag = 'div') => `<${tag} class="${cls}" role="group" aria-label="${name}"${extra && ' ' + extra}>${items.join('')}</${tag}>`;

// UI 템플릿 클래스: toString()이 HTML을 돌려주므로 `${new Bar(..)}`처럼 템플릿 문자열에 그대로 끼워 씀
class Bar { // 가로 막대. pct는 0~100으로 잘리고, null이면 빈 막대
  constructor(pct, color = '', style = '') { this.pct = pct; this.color = color; this.style = style; }
  static rel(r) { return new Bar((r + 100) / 2, r >= 20 ? 'var(--ok)' : r <= -20 ? 'var(--danger)' : 'var(--muted)'); } // 관계도 -100~100
  toString() { return `<div class="bar"${this.style ? ` style="${this.style}"` : ''}>${this.pct == null ? '' : `<i style="width:${clamp(this.pct, 0, 100)}%${this.color ? `;background:${this.color}` : ''}"></i>`}</div>`; }
}

class Meter { constructor(...parts) { this.parts = parts; } toString() { return `<div class="meter">${this.parts.join('')}</div>`; } } // 라벨·막대·수치를 한 줄로

class PersonHeader { // 얼굴 + 이름(title, HTML) + 아랫줄들(subs, HTML). tag: 이름 태그
  constructor(face, title, subs = [], tag = 'h3') { this.face = face; this.title = title; this.subs = subs; this.tag = tag; }
  toString() { return `<div class="who">${this.face}<div><${this.tag}>${this.title}</${this.tag}>${this.subs.map(s => `<div class="small muted">${s}</div>`).join('')}</div></div>`; }
}

const okImg = u => u == null || /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u); // 사진은 업로드로 만든 data URL만

// 출신 지역: 우리 인재는 home, 다른 당 인물은 지역구·출마 지역(k)
const homeOf = p => p?.home ?? p?.k;
const homeTxt = p => homeOf(p) && region(homeOf(p)) ? `${region(homeOf(p)).n} 출신` : '';
const keyOf = e => e.key.length === 1 ? e.key.toLowerCase() : e.key; // 단축키 비교용(글자는 소문자)
// 교섭 거래 버튼 줄. why: 못 하는 사유가 있으면 모두 잠금 | odds: 거래별 성공 전망
const dealButtons = (deals, why, odds) => `<div class="choices">${deals.map((x, i) => `<button class="btn" data-deal="${i}" ${why || GameState.current.money < dCost(x.c) ? 'disabled' : ''}>${x.t} | ${formatWon(dCost(x.c))}<small>${x.d}<br>${oddsHTML(odds(x))}</small></button>`).join('')}</div>`;
// (i) 버튼과 설명 풍선
const tipBox = (id, html) => `<span class="tipw"><button type="button" class="info" aria-label="설명 보기" aria-describedby="${id}">i</button><span class="tipbox" role="tooltip" id="${id}">${html}</span></span>`;
// 인물 목록의 한 줄: 얼굴 | 이름·딸린 설명 | 덧붙임
const dirRow = (attrs, face, name, note, tail = '', cls = '') => `<button class="dirp${cls}" ${attrs}>${face}<span><b>${name}</b><span class="small muted">${note}</span></span>${tail}</button>`;
const icon = id => `<svg class="ic" aria-hidden="true"><use href="#${id}"/></svg>`;

// 인물 초상: 성별·나이가 없는 인물(의원·원외 인사)은 이름으로 짐작
// 당 대표는 사용자가 올린 사진(party('P').img)이 있으면 그걸 씀. 복사본(후보 등)도 id 0 + 이름으로 알아봄
const face = (p, c, s = 44) => {
  const src = party('P')?.img && p.id === 0 ? party('P').img : p.img && okImg(p.img) ? p.img : '';
  if (src) return `<img class="face" src="${src}" width="${s}" height="${s}" alt="" style="box-shadow:0 0 0 1.5px ${c},0 2px 6px rgba(2,6,23,.22)">`;
  return ART.face({ name: p.name, gender: p.gender || (genderByName(p.name)), age: p.age }, c, s);
};

let itipN = 0;
const infoTip = html => tipBox(`itip${++itipN}`, html);
// 능력치 줄(이름 | 막대 | 숫자). 값이 null이면 '?'. tone: 숫자에 붙일 색 클래스
const statRows = (stats, tone = () => '') => stats.map(([n, v, col]) => `<span>${n}</span>${new Bar(v, col)}<b class="num${tone(v)}">${v == null ? '?' : Math.round(v)}</b>`).join('');
const statBars = (p, hide, loy, sw) => `<div class="pstat">${statRows([['인지도', p.fame, 'var(--accent)'], ['역량', p.skill, 'var(--primary2)'], ['청렴', hide ? null : p.integ, 'var(--ok)'], ...(sw != null ? [['영향력', sw, '#A78BFA']] : []), ...(loy && p.loy != null ? [[loyAvgOf(p) ? '계파 충성' : '충성', loyShow(p), 'var(--loyal)']] : [])])}</div>`; // hide: 청렴을 '?'로 | sw: 당내 영향력 지수(청렴 아래, 충성 위)
const RISK = 35, LOY_WARN = 45; // 충성 35 미만 이탈표·탈당 위험(본부 요주의 인물과 같은 기준) | 45 미만 충성 주의
const grade = v => v == null ? '' : v >= 80 ? ' g-hi' : v <= 40 ? ' g-lo' : ''; // 능력치 숫자 색: 80↑ 초록, 40↓ 빨강

// 인물 서류철 카드(asset/remake 시안): 왼쪽 사진·이름·당직·계파 | 오른쪽 기본 정보·당직 외 직책·능력치·버튼
// 뒤 건물: 내각·대통령은 청와대 | 국회의원은 국회 | 단체장은 시청 | 나머지는 당사
const BD_BY_POS = { min: 'blue', pres: 'blue', d: 'na', pr: 'na', gov: 'city' };
const bdOf = p => BD_BY_POS[p.pos] || 'hq';

// o: c 당 색 | bd 뒤 건물(없으면 bdOf) | info 기본 정보(HTML 조각들) | roles 당직 외 직책 | post 당직(없으면 계파가 그 자리까지 차지) | fac 계파 | key 사진을 누르면 여는 인물 정보 | rec 전과(null이면 비공개) | hide 청렴 '?' | loy 충성 | sw 영향력 | extra·edit·foot HTML
// 우리 당 색(PCOLORS 4가지)이면 생성 배경 asset/bd/색-건물.webp, 다른 정당 색은 기존 노을+건물 SVG
const BD_CLR = { '#F97316': 'orange', '#7C3AED': 'purple', '#0D9488': 'teal', '#DB2777': 'pink', '#D03A3A': 'crimson', '#2563EB': 'royal', '#CA8A04': 'gold', '#0891B2': 'cyan' }; // 우리 당 선택색 4 + 다른 당 A~D 색. 분당 신당·무소속은 없음 → 기존 SVG 배경
const bdImg = (c, b) => BD_CLR[c] ? `asset/bd/${BD_CLR[c]}-${b}.webp` : '';
const dosFace = (p, c) => face(p, c, 512).replace(/asset\/portrait\/(portrait-[\w-]+)\.png/, 'asset/portrait/cut-$1.webp'); // 기본 초상은 배경을 지운 그림을 돔 배경 위에 올림

function dosCard(p, o) {
  const stats = [['인지도', p.fame, '#4aa8f0'], ['역량', p.skill, '#34d399'], ['청렴', o.hide ? null : p.integ, '#f5c242'], ...(o.loy && p.loy != null ? [[loyAvgOf(p) ? '계파 충성' : '충성도', loyShow(p), loyShow(p) < RISK ? '#f87171' : '#8b9cf4']] : []), ...(o.sw != null ? [['영향력', o.sw, '#c084fc']] : [])];
  const rec = o.rec?.length ? `전과: ${o.rec.join(', ')}${p.ban ? ' | 피선거권 없음' : ''}` : '';
  const bd = o.bd || bdOf(p), img = bdImg(o.c, bd);
  return `<div class="dp${o.cls ? ` ${o.cls}` : ''}"><div class="in"><div class="l"><div class="frame"><${o.key ? `button type="button" data-pinfo="${o.key}" aria-label="${escapeHtml(p.name)} 정보 보기"` : 'div'} class="photo bd bd-${bd}${img ? ' bdi' : ''}" style="--pc:${o.c}${img ? `;--img:url(${img})` : ''}">${dosFace(p, o.c)}</${o.key ? 'button' : 'div'}>${rec ? `<button type="button" class="rec" aria-label="${escapeHtml(rec)}">${icon('i-law')}</button><span class="rectip" aria-hidden="true">${escapeHtml(rec)}</span>` : ''}</div>
    <h3 class="nm">${escapeHtml(p.name)}</h3>${o.post || o.fac ? `<div class="tags">${o.post ? `<span class="post">${escapeHtml(o.post)}</span>` : ''}${o.fac ? `<span class="fac">${escapeHtml(o.fac)}</span>` : ''}</div>` : ''}</div>
    <div class="r"><div class="dhd">${o.edit || ''}${o.badge || ''}<div class="bio">${o.info.filter(Boolean).join(' | ')}</div></div>
      <div class="roles">${o.roles.filter(Boolean).map(r => `<span>${escapeHtml(r)}</span>`).join('') || '<span class="none">공직 없음</span>'}</div>${o.extra || ''}
      <div class="abil">${statRows(stats, grade)}</div>${o.foot ? `<div class="acts2">${o.foot}</div>` : ''}</div></div></div>`;
}

const basicInfo = p => [p.gender && (sexName(p.gender)), p.age && `${p.age}세`, p.job && !(p.leader && p.job === '당 대표') && escapeHtml(p.job), escapeHtml(homeTxt(p))];

// 게시판식 쪽 선택: « 처음 ‹ 이전 [10쪽 묶음] 다음 › 마지막 ». p는 0부터
function pager(p, n, at = 'ppage', aria = '인재 쪽 이동') {
  const g = Math.floor(p / 10) * 10, b = (i, t, lab, off) => `<button class="btn${i === p && !lab ? ' pri' : ''}" data-${at}="${i}" ${lab ? `aria-label="${lab}"` : i === p ? 'aria-current="page"' : ''} ${off ? 'disabled' : ''}>${t}</button>`;
  return `<div class="filters chips pager" role="navigation" aria-label="${aria}">${b(0, '«', '처음 쪽', p === 0)}${b(Math.max(0, g - 1), '‹', '이전 묶음', g === 0)}${Array.from({ length: Math.min(10, n - g) }, (_, i) => b(g + i, g + i + 1)).join('')}${b(Math.min(n - 1, g + 10), '›', '다음 묶음', g + 10 >= n)}${b(n - 1, '»', '마지막 쪽', p === n - 1)}</div>`;
}

const faceBtn = (key, m, c, size = 40, cls = '', name = m.name) => `<button class="facebtn${cls}" data-pinfo="${key}" aria-label="${escapeHtml(name)} 정보 보기" title="인물 정보">${face(m, c, size)}</button>`;

// 범례·표의 정당 표기(색점 + 이름)
const partyMark = (id, color = partyColor(id)) => `<i style="background:${color}"></i>${escapeHtml(partyName(id))}`;
const partyDot = id => `<span class="pdot" style="background:${partyColor(id)}"></span>${escapeHtml(partyName(id))}`;

// 비율대로 나눈 가로 막대. parts: [크기, 색] | tail: 막대 위에 얹을 표시
const stackBar = (label, parts, tail = '') => `<div class="ssbar" role="img" aria-label="${label}">${parts.map(([v, c]) => `<i style="flex:${v};background:${c}"></i>`).join('')}${tail}</div>`;

// 지지층 띠: 충성(파랑) | 우호(옅은 파랑) | 중립 | 적대(옅은 빨강) | 혐오(빨강). 당과 상관없이 같은 색
const TIER_C = ['var(--loyal)', 'var(--friend)', 'transparent', 'color-mix(in srgb,var(--danger) 40%,transparent)', 'var(--danger)'];

function mapValues(o, f) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])); }
function between(list, a, b) { return list.filter(x => x.d >= a && x.d <= b); } // 날짜(d)가 기간 안인 것
function faceOf(p) { return { name: p.name, gender: p.gender, age: p.age }; } // 얼굴 그림에 쓰는 값
function liList(texts) { return texts.map(x => `<li>${escapeHtml(x)}</li>`).join(''); }
function bindTyped(input, go) { input.oninput = e => { if (!e.isComposing) go(); }; input.addEventListener('compositionend', go); } // 한글 조합이 끝난 뒤 검색
function dotNames(xs) { return xs.map(x => x.n).join('·'); }
function genderByName(name) { return FEMALE_NAMES.includes(name.slice(1)) ? 'F' : 'M'; }
function lerpStep(a, b, i, n) { return a + (b - a) * i / (n - 1); } // a~b를 n칸으로 나눈 i번째
function ddayLabel(e) { return `${e.name} D-${e.day - Clock.day}`; }
function dotDate(t) { return `${t.getUTCMonth() + 1}.${t.getUTCDate()}`; }
function clickClose() { ScreenRequests.sfx('click'); ScreenRequests.closeModal(); }
function jobTail(p) { return p.job ? ' | ' + escapeHtml(p.job) : ''; }
function unwatchedFirst(k) { return GameState.current.watch[k] ? 0 : 1; } // 관심 표시한 것 먼저
function negotiatorNote() { return `<p class="small muted">협상가: ${escapeHtml(player().name)} 대표 (역량 ${player().skill})</p>`; }
