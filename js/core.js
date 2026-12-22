'use strict';
const { LAW } = Logic;
// ---------- 지역 객체 ----------
// 지리·선거구 같은 고정값은 logic.js Logic.Region. 게임마다 달라지는 상태(당원·시도당·성향·단체장·행정 지지도 …)는 S.regions[k]가 직접 들고 있음:
// Region.fresh가 정적 인스턴스(regionList·regionByKey)를 prototype으로 하는 새 인스턴스를 만들고, 상태는 그 인스턴스의 own 필드. region(k)가 그 인스턴스를 돌려줌(저장 형식은 doc/save-v3.md).
// 정적 인스턴스(regionList·regionByKey)로 상태를 읽고 써도(for (const r of R) r.members) 지금 게임의 S.regions[k]로 이어짐
// members 당원 | chapter 시·도당(창당했으면 true) | leanNow 이번 게임의 지역 성향(새 게임 때 역대 출렁임만큼 흔든 값) | govParty 단체장 당 | chief 단체장 인물(Person 참조, 저장은 uid. 어느 당이든 하나) | ops 행정 지지도(단체장이 있는 지역은 어느 당이든)
// 단체장 인물 chief: 우리 당은 인재풀 사람(box pool)이거나 인재풀 밖 지사(공모 당선·권한대행, box govs), 다른 당·무소속은 명부 사람(box figs) | gact 권한대행 { d0, why } | auto 행정 사업 자동화 | seen 지역 소식을 마지막으로 연 날 | alert 새 소식 알림(1 켬·0 끔·없으면 기본) | fac 최근 성공한 행정 사업 키
// news 지역 소식 배열(소식 객체들, 최대 REGION_NEWS_MAX건)
const REG_FIELDS = ['members', 'chapter', 'leanNow', 'govParty', 'chief', 'ops', 'gact', 'auto', 'seen', 'alert', 'fac', 'news'];
class Region extends Logic.Region {
  static fresh(k, rec = {}) { // 저장 기록(없거나 엉뚱해도 됨)에서 이 지역의 이번 게임 인스턴스를 만듦
    const r = Object.create(regionByKey[k]), obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : undefined, num = x => Number.isFinite(x) ? x : undefined;
    for (const f of REG_FIELDS) r[f] = undefined;
    r.members = num(rec.members) ?? 0; r.leanNow = num(rec.lean) ?? regionByKey[k].lean; r.chapter = rec.chapter ? true : undefined;
    r.govParty = typeof rec.govParty === 'string' ? rec.govParty : undefined; r.chief = num(rec.chief); r.ops = rec.ops === null ? null : num(rec.ops); // chief는 불러오는 동안은 uid(link가 Person으로 이음)
    r.gact = obj(rec.gact); r.auto = rec.auto ? true : undefined; r.seen = num(rec.seen);
    r.alert = rec.alert === 0 || rec.alert === 1 ? rec.alert : undefined; r.fac = Array.isArray(rec.fac) ? rec.fac.filter(x => typeof x === 'string') : undefined;
    r.news = Array.isArray(rec.news) ? rec.news.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
    return r;
  }
  record() { // 저장 기록. 키 순서는 항상 같고 값이 없는 칸은 빠짐
    const r = { members: this.members, chapter: this.chapter ? true : undefined, lean: this.leanNow, govParty: this.govParty, chief: this.chief instanceof Person ? this.chief.id : this.chief, ops: this.ops, gact: this.gact, auto: this.auto ? true : undefined, seen: this.seen, alert: this.alert, fac: this.fac, news: this.news?.length ? this.news : undefined };
    for (const f in r) if (r[f] === undefined) delete r[f];
    return r;
  }
  get distOrder() { return [...this.districts].sort((a, b) => dFac('P', b) - dFac('P', a)); } // 우리 선거구 순서(선거구 객체): 우리 당 배율이 높은 선거구부터. 자동 배치·초안이 n곳 낼 때 앞에서 n곳을 고름
  pub(id = 'P') { return game.pub.reg[this.k][id]; } // 발표된 여론조사 지지율
  get local() { return GOVS[this.k]; } // 지방 정부 객체(지역마다 하나)
  get memCap() { return Math.round(this.voters * 1e6 * party('P').sup[this.k] / 100 * difficulty().memJoin); } // 난이도마다 지지자 중 입당 상한(배후 세력 30%)
  addMembers(n) { const m = this.members || 0; if (n > 0) n *= difficulty().good; this.members = Math.max(m, Math.min(m + Math.round(n), this.memCap)); return this.members - m; } // 당원 늘리기는 모두 여기로. 실제로 늘어난 수를 돌려줌
}
for (const f of REG_FIELDS) Object.defineProperty(Region.prototype, f, { // 정적 인스턴스에서 읽고 쓰면 지금 게임의 지역으로, 게임 인스턴스는 처음 쓸 때 own 필드가 됨
  get() { const v = regionByKey[this.k] === this ? game?.regions?.[this.k]?.[f] : undefined; return f === 'leanNow' ? v ?? this.lean : v; },
  set(v) { if (regionByKey[this.k] === this) game.regions[this.k][f] = v; else Object.defineProperty(this, f, { value: v, writable: true, enumerable: true, configurable: true }); },
});
const regionList = Logic.REGIONS.map(d => new Region(d));
const regionByKey = Object.fromEntries(regionList.map(r => [r.k, r]));
const DIST = Object.fromEntries(regionList.flatMap(r => r.districts.map(d => [d.id, d]))); // 선거구 고유 번호 → 선거구 객체(후보·득표 기록은 자리가 아니라 이 번호로 선거구를 가리킴)
// 지역 값은 덕 타이핑으로 읽음: 타입을 따지지 않고 k(지역 키)가 있으면 그 지역. 지역 키 글자 | Region | 인물·보궐선거·지역 소식·당선 기록 등
// 전국 자리(지역 키 '', 대선): 선거인 수·이름 같은 지역 값을 그대로 읽는 Region 서브클래스. 선거구·의석이 없고 시·도를 도는 regionList·regionByKey에는 넣지 않음(게임 상태도 없음)
class Nation extends Region {
  constructor() { super({ k: '', n: '전국', title: '전국', seats: 0, voters: LAW.voters / 1e6, lean: 0, c: 0, r: 0, to: LAW.turnout.pres, sw: 0, dists: [] }); }
}
const NATION = new Nation();
const region = x => { const k = x?.k ?? x; return k === '' ? NATION : game?.regions?.[k] ?? regionByKey[k]; }; // 게임 중엔 그 지역의 이번 게임 인스턴스
// 지역 키 목록(지역 순서): 우리 당 단체장이 있는 지역 | 다른 당·무소속 단체장이 있는 지역
const opsKs = () => regionList.filter(r => region(r).govParty === 'P').map(r => r.k), rgovKs = () => regionList.filter(r => region(r).govParty && region(r).govParty !== 'P').map(r => r.k);
const regSet = (o, f, m) => { for (const k in o.regions) o.regions[k][f] = m[k]; }; // 지역마다 한 칸을 {지역: 값}으로 통째로 바꿈(없는 지역은 비움)
const BASE_SCHED = Logic.schedule(40);
let SCHED = BASE_SCHED;
// 선거 템포: 실제 법정 주기(총선·지방선거 4년, 대선 5년)보다 빠르게 — 총선·지방선거·대선 모두 2년 주기. 세 선거가 총선 → 지선 → 대선 순으로 돌아가며 약 243일(8개월)마다 하나씩 열림(Logic.cadence). 대선은 단임(헌법 제70조)
// 일정 = 실제 일정(tempoFrom 전) + 이미 치렀거나 공천 중인 선거(o.done·o.elections 키, 날짜 고정) + 기준 선거 o.schedBase 뒤로 이어지는 순환.
// 기준이 저장돼 있어 다시 계산해도 날짜가 흔들리지 않음. 새 게임은 첫 총선이 시작 365일째
const SCHED_NAME = { nat: n => `제${n}대 국회의원선거`, pres: n => `제${n}대 대통령선거`, gov: n => `제${n}회 전국동시지방선거` }, SCHED_N0 = { nat: 23, pres: 23, gov: 9 };
const schedKeys = o => [...new Set([...Object.keys(o.done || {}), ...Object.keys(o.elections || {})])].flatMap(k => { const m = /^(nat|gov|pres)(\d+)$/.exec(k); return m ? [{ type: m[1], day: +m[2] }] : []; });
function rebuildSched(o) {
  const a = o.tempoFrom ?? 0, past = BASE_SCHED.filter(e => e.day < a), have = new Set(past.map(e => e.key)), early = new Set(o.presEarly || []), ev = [...past];
  const add = (type, day) => { const key = type + day; if (day >= a && !have.has(key)) { have.add(key); ev.push({ type, day, key }); } };
  schedKeys(o).forEach(e => add(e.type, e.day));
  early.forEach(d => add('pres', d)); // 대통령 궐위 → 60일 안에 보궐 대선(헌법 제68조)
  Logic.cadence(o.schedBase.day, o.schedBase.type, 24, o.rot).forEach(e => add(e.type, e.day));
  // 궐위 보궐 대선 뒤 1년 안의 정기 대선은 없앰(새 임기가 1년 이상 가도록). 이미 치른 것과 보궐 대선 자체는 둠
  const out = ev.filter(e => !(e.type === 'pres' && !early.has(e.day) && !o.done?.[e.key] && [...early].some(d => e.day > d && e.day < d + 365)));
  out.sort((x, y) => x.day - y.day);
  const n = Object.fromEntries(Logic.ROT.map(t => [t, SCHED_N0[t] + past.filter(e => e.type === t).length]));
  for (const e of out) if (!e.name) e.name = SCHED_NAME[e.type](n[e.type]++) + (e.type === 'pres' && early.has(e.day) ? ' (궐위)' : '');
  SCHED = out;
}
// 옛 일정(총선·지선 2년, 대선 3년)으로 진행 중이던 저장 파일을 세 선거 순환으로 옮김: 마지막으로 치렀거나 공천 중인 선거를 기준으로 하되, 첫 새 선거가 지금부터 공천 기간(nomDays) 뒤가 되게 함
function schedBaseFor(o) {
  const a = o.tempoFrom ?? 0, kept = schedKeys(o).filter(e => e.day >= a).sort((x, y) => x.day - y.day);
  if (!kept.length) return { type: 'pres', day: (o.natDay ?? a + 365) - Math.round(Logic.CYCLE / 3) };
  const rot = o.rot ?? Logic.ROT, last = kept.at(-1), i0 = rot.indexOf(last.type);
  let j = 1; while (Logic.cadence(last.day, last.type, j, rot).at(-1).day < o.day + LAW.nomDays) j++;
  return j === 1 ? { type: last.type, day: last.day } : { type: rot[(i0 + j - 1) % 3], day: last.day + Math.round((j - 1) * Logic.CYCLE / 3) };
}
const SAVE_KEY = 'party-tycoon-save-v4', OLD_SAVE_KEYS = ['party-tycoon-save-v3', 'party-tycoon-save-v2', 'party-tycoon-save-v1'] /* 형식 3·2·1 저장: 읽기만 하고 지우지 않음(옛 버전으로 돌아가도 안전). 새 키가 없을 때만 읽음 */, SET_KEY = 'party-tycoon-settings';
// 게임 데이터(PARTY_DEF·RECORDS·SUR·NAMES·CORPS·OUT_KIND·ADM_FOLLOW·CAB·TALK_KEYS·FIG_JOBS·AP·INC)는 data.js
const { PARTY_DEF, RECORDS, SUR, NAMES, CORPS, OUT_KIND, ADM_FOLLOW, CAB, TALK_KEYS, FIG_JOBS, AP: START_ACTION_POINTS, PCOLORS } = GameData;
const IDEO = { '-1': '보수', '0': '중도', '1': '진보' };
const ISSUES = [
  { k: 'econ', n: '경제·일자리', fit: [1.15, 1.1, 1.0] }, { k: 'house', n: '부동산·주거', fit: [1.0, 1.1, 1.0] },
  { k: 'welfare', n: '복지·돌봄', fit: [0.8, 1.0, 1.25] }, { k: 'security', n: '안보·외교', fit: [1.3, 1.0, 0.8] },
  { k: 'climate', n: '기후·환경', fit: [0.8, 1.0, 1.25] }, { k: 'youth', n: '청년·교육', fit: [1.0, 1.15, 1.1] },
  { k: 'region', n: '지역균형발전', fit: [1.05, 1.1, 1.05] }, { k: 'reform', n: '정치개혁', fit: [0.9, 1.25, 1.05] },
  { k: 'order', n: '법치·치안', fit: [1.25, 1.0, 0.8] }, { k: 'tax', n: '감세·규제혁신', fit: [1.1, 1.05, 0.9] },
]; // 보수·진보 모두 궁합 매우 좋음 2·좋음 3·보통 2·낮음 3
const JOBS = [
  { n: '변호사', f: 18, s: 62 }, { n: '대학교수', f: 15, s: 64 }, { n: '시민운동가', f: 12, s: 55 }, { n: '전직 고위공무원', f: 14, s: 63 },
  { n: '기업인', f: 16, s: 58 }, { n: '언론인', f: 22, s: 60 }, { n: '의사', f: 12, s: 57 }, { n: '청년활동가', f: 8, s: 50 },
  { n: '노동운동가', f: 10, s: 54 }, { n: '예비역 장성', f: 14, s: 58 }, { n: '방송인', f: 35, s: 48 }, { n: '전직 지방의원', f: 10, s: 56 },
];
const FEMALE_NAMES = NAMES.flatMap(n => n.f);
// 주간 뉴스: 핵심 쟁점은 직접 알려주지 않고 헤드라인 빈도로 드러남. {r} 지역, {p} 대통령, {a}{b} 경쟁 정당
const NEWS = {
  econ: ['원·달러 환율 1,450원 돌파… 수입물가 비상', '{r} 산업단지 공장 가동률 역대 최저', '청년 체감실업률 20% 육박, "취업 포기" 늘어', '자영업 폐업 신고 역대 최대… 골목상권 한숨', '반도체 수출 석 달째 감소, 무역적자 확대', '기준금리 동결에도 대출 이자 부담 여전'],
  house: ['서울 아파트 전셋값 52주 연속 상승', '"전세사기 또"… {r} 빌라 세입자 수백 명 발 동동', '청약 경쟁률 수백 대 1, 무주택자 "로또만 바라봐"', '공시가격 인상에 보유세 부담 논란', '{r} 신도시 교통대책 지연에 입주민 반발', '월세 비중 처음으로 전세 추월'],
  welfare: ['간병비 월 400만 원 시대… "가족이 무너진다"', '{r} 소아과 "오픈런"… 진료 대기 3시간', '노인 빈곤율 OECD 1위 불명예 이어져', '맞벌이 부부 "아이 맡길 곳이 없다"', '응급실 찾아 헤매다 환자 숨져… 의료 공백 논란', '기초연금 인상 공방, 재원 마련은 안갯속'],
  security: ['북한, 동해상으로 탄도미사일 발사', '서해 북방한계선 인근 무력 시위… 군 경계태세 격상', '한미 연합훈련 규모 두고 여야 공방', '해외 해킹조직, 국가기관 전산망 공격 시도', '{r} 접경지역 주민들 "불안해서 못 살겠다"', '방위비 분담금 협상 난항… 동맹 부담 커지나'],
  climate: ['{r} 낮 기온 39도… 온열질환자 속출', '기록적 폭우에 {r} 저지대 침수', '탄소국경세 시행 임박, 수출기업 비상', '석탄발전소 폐쇄 일정 두고 지역 갈등', '미세먼지 "매우 나쁨" 일주일째', '산불 사흘째… 축구장 수천 개 면적 잿더미'],
  youth: ['일도 구직도 "그냥 쉬었음" 청년 40만 명', '사교육비 또 역대 최고… 학부모 등골 휜다', '{r} 대학 신입생 미달 속출, 지방대 위기', '청년 고독사 증가… 사회적 고립 경고등', '교권 침해 잇따라, 교사들 거리로', '출생률 0.7명대, 학교 통폐합 가속'],
  region: ['{r} 인구소멸 위험지역 확대', '수도권 쏠림 심화… 인구 절반 이상 수도권에', '{r} 지역 병원 응급실 문 닫아, "아프면 서울로"', '공공기관 지방 이전 2차 계획 또 연기', '{r} 시내버스 노선 축소, 고령층 발 묶여', '지역 청년 유출 가속, "일자리가 없다"'],
  reform: ['국회의원 특권 내려놓기 여론 70% 돌파', '"또 공천 잡음"… 정당 공천 투명성 도마에', '정치 불신 역대 최고, "투표해도 안 바뀐다"', '선거제 개편 논의 또 표류… 양당 기득권 비판', '국회 특수활동비 내역 공개 요구 거세', '정치인 막말 잇따라, 품격 정치 실종'],
  order: ['{r} 도심 흉기 난동… 시민들 "밤길이 무섭다"', '마약 사범 역대 최다, 10대까지 번져', '보이스피싱 피해액 1조 원 돌파', '{r} 스토킹 살인에 "접근금지 있으나 마나"', '흉악범 감형 판결 잇따라, 솜방망이 처벌 논란', '경찰 인력 부족에 112 출동 지연'],
  tax: ['"세금 폭탄" 근로소득세 부담 10년 새 두 배', '{r} 기업들 "규제 때문에 공장 못 짓는다"', '법인세율 OECD 상위권… 해외 이전 기업 늘어', '상속세 부담에 가업 승계 포기 속출', '신산업 규제 샌드박스 신청 1년째 표류', '{r} 소상공인 "인허가 서류만 수십 장"'],
  misc: ['{a}, 차기 지도부 선출 앞두고 계파 신경전', '{b} 원내대표 "민생 법안 처리 협조하라"', '{p} 대통령 해외 순방길 올라', '프로야구 주말 관중 역대 최다', '{r} 지역 축제 성황, 관광객 수십만 명', '여야 원내대표 회동 또 결렬', 'K-콘텐츠 해외 수출 사상 최대', '{p} 대통령 국정 지지율 주간 조사 발표'],
};
// 언론사 6곳의 이름은 SaveFormat.OUTLET_NAMES(savefmt.js)에 있음. 언론사 객체는 S.outlets(Outlet)
const BILLS = {
  econ: ['소상공인 영업중단 보상 기금법', '하도급 기술자료 보호법', '골목상권 대형점 출점 조정법', '플랫폼 노동자 보호법', '업종별 최저임금 차등 시범법'], house: ['깡통전세 세입자 보증금 선지급법', '청년·신혼부부 공공주택 확대법', '월세 세액공제 확대법', '노후 단지 정비 요건 완화법', '빈집 활용 촉진법'],
  welfare: ['간병비 건강보험 적용법', '응급·분만 의료기관 운영 보전법', '아동수당 대상 확대법', '치매 가족 돌봄 부담 경감법', '돌봄 노동자 처우개선법'], security: ['국가 전산망 해킹 대응법', '군 장병 처우개선법', '방위산업 육성 특별법', '예비군 훈련 보상 현실화법', '재외국민 안전 보호법'],
  climate: ['고탄소 업종 일자리 전환법', '폭염 취약계층 보호법', '재생에너지 보급 확대법', '일회용품 사용 규제법', '기후재난 적응 지원법'], youth: ['졸업 후 상환 학자금 이자 면제법', '교사 수업권 보장법', '청년 첫 직장 정착 지원법', '대학 등록금 상한제 강화법', '청년 주거급여 확대법'],
  region: ['인구감소지역 정주 지원법', '농어촌 교통 기본권법', '공공기관 2차 이전 특별법', '지역 거점 대학 육성법', '지방 의료원 지원법'], reform: ['국회의원 불체포특권 폐지법', '정치자금 투명성 강화법', '국회 특수활동비 공개법', '공천 투명화 및 상향식 공천법', '국회의원 겸직 금지 강화법'],
  order: ['스토킹 가해자 전자감독 확대법', '마약 범죄 처벌 강화법', '전화금융사기 은행 배상 책임법', '디지털 성범죄 처벌 강화법', '112 출동 체계 개선법'], tax: ['근로소득세 물가연동제 도입법', '신산업 규제 특례법', '가업 승계 상속세 공제 확대법', '법인세 최고세율 인하법', '소상공인 인허가 간소화법'],
};
// 다른 당·정부가 내는 법안. side: 노선(-1 보수 ~ 1 진보). fx: 통과되면 바뀌는 제도(k: funds 후원금, subsidy 보조금, probe 정당 수사)
const RBILLS = [
  { t: '주식 양도차익 비과세 확대법', issue: 'econ', side: -1 }, { t: '전 국민 지역화폐 바우처 지급법', issue: 'econ', side: 1 },
  { t: '하청 노동자 원청 교섭권 보장법', issue: 'econ', side: 1 }, { t: '산업안전 처벌 소규모 사업장 유예법', issue: 'econ', side: -1 },
  { t: '고가주택 보유세 상한제법', issue: 'house', side: -1 }, { t: '세입자 장기 거주 보장법', issue: 'house', side: 1 },
  { t: '방문간호·재택돌봄 전문인력법', issue: 'welfare', side: 0.5 }, { t: '노인 기본소득 단계 도입법', issue: 'welfare', side: 1 },
  { t: '첨단 전력 증강 특별회계법', issue: 'security', side: -1 }, { t: '접경지역 남북 공동 경제특구법', issue: 'security', side: 1 },
  { t: '소형 모듈 원자로 실증 특례법', issue: 'climate', side: -1 }, { t: '탄소 감축 목표 법정 상향법', issue: 'climate', side: 1 },
  { t: '사립 특목고 자율 선발 보장법', issue: 'youth', side: -1 }, { t: '청년 출발자산 지급법', issue: 'youth', side: 1 },
  { t: '쌀 최저가격 보장법', issue: 'region', side: 1 }, { t: '수도권 공장 총량제 폐지법', issue: 'region', side: -1 },
  { t: '공영방송 이사 추천권 개편법', issue: 'reform', side: 1 }, { t: '수사기관 권한 분산법', issue: 'reform', side: 1, fx: { k: 'probe', m: 0.75, n: '정당 수사 적발률 −25%' } },
  { t: '정치자금 후원 한도 상향법', issue: 'reform', side: 0, fx: { k: 'funds', m: 1.25, n: '후원금 모금 +25%' } },
  { t: '정당 보조금 교섭단체 우대법', issue: 'reform', side: 0, big: true, fx: { k: 'subsidy', m: 0.8, n: '20석 미만 정당 보조금 −20%' } },
  { t: '법인세 인하법', issue: 'econ', side: -1 }, { t: '상속세 완화법', issue: 'econ', side: -1 },
  { t: '노동단체 재정 투명성법', issue: 'econ', side: -1 }, { t: '주 32시간 시범 근무제법', issue: 'econ', side: 1 },
  { t: '첨단 전략산업 투자 세액공제법', issue: 'econ', side: -0.5 }, { t: '정비사업 개발이익 부담금 감면법', issue: 'house', side: -1 },
  { t: '다주택 매도 세금 한시 감면법', issue: 'house', side: -1 }, { t: '공공임대주택 확충 특별법', issue: 'house', side: 1 },
  { t: '아픈 노동자 소득 보전법', issue: 'welfare', side: 1 }, { t: '출산가구 주거 우선 공급법', issue: 'welfare', side: 0 },
  { t: '북한 이탈 주민 인권 기록 보존법', issue: 'security', side: -1 }, { t: '탄소세 도입법', issue: 'climate', side: 1 },
  { t: '대학 등록금 자율화법', issue: 'youth', side: -1 }, { t: '권역 공공 의학전문대학원법', issue: 'region', side: 0.5 },
  { t: '국회의원 세비 동결법', issue: 'reform', side: 0 },
  { t: '중범죄 피의자 얼굴 공개 확대법', issue: 'order', side: -1 }, { t: '경찰 수사 인권 보호법', issue: 'order', side: 1 },
  { t: '종합소득세 최고세율 인하법', issue: 'tax', side: -1 }, { t: '초과이윤 사회기여금 도입법', issue: 'tax', side: 1 },
];
// 통과된 다른 당 법안은 국회 임기(4년)가 지나면 다시 발의될 수 있음(개정·재추진)
const RB_AGAIN = 4 * 365;
// 대통령 정책(행정부). pop: 여론 반응 기댓값. fx는 days 동안, on은 즉시 우리에게 미치는 영향
const GOV_POL = [
  { t: '가계대출 총량 규제 강화', issue: 'house', pop: 0.5 }, { t: '전 국민 긴급재난지원금 지급', issue: 'econ', pop: 0.7 },
  { t: '신규 의사 지역 의무복무제 도입', issue: 'welfare', pop: 0.5 }, { t: '대학 연구비 성과연동제 전면 도입', issue: 'youth', pop: 0.3 },
  { t: '전기·가스 요금 인상', issue: 'econ', pop: 0.25 }, { t: '신규 원전 건설 재개', issue: 'climate', pop: 0.5 },
  { t: '남북 정상회담 추진', issue: 'security', pop: 0.6 }, { t: '대북 강경 대응 기조 선언', issue: 'security', pop: 0.45 },
  { t: '근로시간 연 단위 총량 관리제', issue: 'econ', pop: 0.35 }, { t: '청년 월세 지원 확대', issue: 'youth', pop: 0.7 },
  { t: '공공기관 2차 지방 이전 발표', issue: 'region', pop: 0.55 }, { t: '탄소배출권 할당 강화', issue: 'climate', pop: 0.5 },
  { t: '조직폭력·마약 특별 단속', issue: 'order', pop: 0.65 }, { t: '부담금 정비·규제 일괄 폐지', issue: 'tax', pop: 0.5 },
  { t: '정당 회계 특별 점검 지시', issue: 'reform', pop: 0.6, fx: { k: 'probe', m: 1.5, days: 180, n: '정당 수사 적발률 +50% (6개월)' } },
  { t: '정치후원금 세액공제 축소', issue: 'reform', pop: 0.45, fx: { k: 'funds', m: 0.85, days: 365, n: '후원금 모금 −15% (1년)' } },
  { t: '지방교부세 감액', issue: 'region', pop: 0.4, hit: '우리 당 시·도 행정 지지도 −4', on: () => { for (const k of opsKs()) opsAdd(k, -4); } },
];
// 다른 당 광역단체장 역점사업: [이름, 분야]. 성패는 그 지사의 분야 역량
const RGOV_PROJ = [['신공항 유치', 'dev'], ['광역급행철도 조기 착공', 'dev'], ['메가시티 행정통합', 'dev'], ['대규모 산업단지 조성', 'biz'], ['관광 레저 특구 개발', 'biz'],
  ['청년 기본수당 도입', 'care'], ['공공 산후조리원 확충', 'care'], ['도립 의료원 신설', 'care'], ['무상 버스 시범 운행', 'care']];
// 행정 사업: 분야(c)마다 현안에 맞춘 세부 사업. 성공률·효과·후속 보도는 분야 단위, 현안 해결은 세부 사업 단위
// ok/no: 결과 문구({n} 지역 이름)
const GOV_PROJ = [
  { k: 'med', c: 'care', n: '공공 의료 확충', ok: '{n} 공공 진료 확충으로 의료 공백이 줄었다는 평가입니다.', no: '{n} 공공 의료 사업이 의료진을 못 구해 개점휴업 상태입니다.' },
  { k: 'child', c: 'care', n: '보육·출산 지원', ok: '{n} 국공립 어린이집·산후조리원 확충에 부모들 호응이 좋습니다.', no: '{n} 보육시설 위탁업체 선정을 두고 특혜 논란이 일었습니다.' },
  { k: 'elder', c: 'care', n: '어르신·장애인 돌봄', ok: '{n} 어르신·장애인 돌봄 확대로 주민 호응이 좋습니다.', no: '{n} 돌봄 사업 예산 집행이 꼬여 "말뿐인 복지"라는 비판을 받았습니다.' },
  { k: 'disaster', c: 'safe', n: '재난 대비 강화', ok: '{n} 재난 대비 훈련과 시설 보강을 마쳤습니다. 꼼꼼한 행정이라는 평가입니다.', no: '{n} 재난 대비를 마친 곳에서 곧바로 피해가 나 "보여주기"라는 비판을 받았습니다.' },
  { k: 'facility', c: 'safe', n: '생활 시설 안전 정비', ok: '{n} 노후 시설·통학로 안전 정비를 마쳤습니다. 꼼꼼한 행정이라는 평가입니다.', no: '점검을 마친 {n} 시설에서 곧바로 사고가 나 "형식적 점검"이라는 비판을 받았습니다.' },
  { k: 'job', c: 'biz', n: '일자리 지원', ok: '{n} 일자리 지원 사업으로 재취업·청년 채용이 크게 늘었습니다.', no: '{n} 일자리 사업이 "단기 알바만 늘렸다"는 비판을 받았습니다.' },
  { k: 'market', c: 'biz', n: '상권·소상공인 지원', ok: '{n} 상권 살리기가 효과를 내 상인들이 반기고 있습니다.', no: '{n} 소상공인 지원금이 엉뚱한 곳으로 새 상인들 원성을 샀습니다.' },
  { k: 'invest', c: 'biz', n: '기업·투자 유치', ok: '{n}에 대기업 공장 유치 성공! 일자리 수천 개가 생깁니다.', no: '{n} 투자 유치 협상이 결렬됐습니다.' },
  { k: 'trans', c: 'dev', n: '교통망 확충', ok: '{n} 교통망 확충 공사가 순조롭게 착공했습니다. 행정 지지도가 크게 올랐습니다.', no: '{n} 교통 사업이 노선 갈등으로 지연되고 있습니다.' },
  { k: 'urban', c: 'dev', n: '도시 재생·신도시', ok: '{n} 도시 재생 사업이 순조롭게 착공했습니다. 행정 지지도가 크게 올랐습니다.', no: '{n} 개발사업이 주민 반발로 지연되고 있습니다.' },
];
const PJC = Object.fromEntries(GOV_PROJ.map(p => [p.k, p.c])); // 세부 사업 → 분야
// 지역별 최근 성공한 행정 사업(지방 정부 탭 '공급'). region(k).fac = 사업 키 배열, 최근 FAC_N건만(오래된 사업은 공급에서 빠져 비중이 다시 움직임)
const FAC_N = 6; // 짧을수록 공급 단계가 빨리 바뀜
const facAdd = (k, pj) => { const a = (region(k).fac ??= []); a.push(pj); a.splice(0, a.length - FAC_N); };
// 분야별 [기본 성공률, 성공 시 행정 지지도 +, 실패 시 −]. 성공 폭은 수요·공급 배율(Logic.demMul, 포화면 음수)을 곱함. 상승분은 예전 값(7 | 3.5 | 8 | 2) ÷ 2.6
const PJ_BASE = { dev: [0.65, 2.7, 3], care: [0.75, 1.35, 2], biz: [0.5, 3.1, 1], safe: [0.7, 0.75, 1] };
// 분야 설명(행정 사업 창)
const PJ_D = { care: '대체로 지지도가 오르지만, 예산 집행이 꼬이면 역풍을 맞습니다.', safe: '작은 성과를 노립니다. "형식적"이라는 비판을 받을 수도 있습니다.', biz: '반반의 확률로 큰 성과를 냅니다.', dev: '성공하면 행정 지지도가 크게 오르지만 실패할 수 있습니다. 개발업자들이 몰려듭니다.' };
// 지역 소식(지방 정부 탭). {n} 지역 이름
const RNEWS = ['{n}, 청년 인구 유출 5년째 이어져', '{n} 전통시장 매출 회복세', '{n} 광역철도 예비타당성조사 통과', '{n} 산업단지 가동률 70%대로 떨어져', '{n} 응급실 의사 부족으로 야간 진료 축소',
  '{n} 지방의회, 내년 예산안 두고 여야 공방', '{n} 관광객 역대 최대 기록', '{n} 농가, 이상기후로 작황 부진', '{n} 소멸 위기 시·군 늘어', '{n} 신축 아파트 미분양 증가', '{n} 시내버스 노선 개편에 주민 반발',
  '{n} 지역 대학 신입생 미달 사태', '{n} 지역 축제에 주말 인파 몰려', '{n}, 이차전지 기업과 투자협약 체결', '{n} 공공기관 이전 유치전 가열', '{n} 출생아 수 반등', '{n} 상수도관 노후로 단수 사고'];
const OUT_ROLES = ['exMP', 'localOpp', 'exMin', 'exGov', 'civil', 'minorParty', 'labor', 'tuber'].map(k => [k, OUT_KIND[k].fame]);
const outK = m => OUT_KIND[m?.kind] || {};
// 지역 현안: pj 맞는 세부 사업(대응하면 성공률·효과↑, 방치하면 지사 책임론), bad 그 분야 사업에 악재(성공률↓). m 동네(미시) 사건
const RISSUE = [
  { pj: 'med', m: 1, t: '{n} {d} 소아과 "오픈런"… 진료 대기 3시간' }, { pj: 'child', m: 1, t: '{n} {d} 맘카페 "어린이집 대기만 1년" 글에 공감 수천 개' },
  { pj: 'elder', m: 1, t: '{n} {d} 홀몸 어르신 고독사, 3주 만에 발견' }, { pj: 'elder', m: 1, t: '{n} {d} 장애인 활동지원 시간 축소에 가족들 1인 시위' },
  { pj: 'child', m: 1, t: '{n} {d} 공공 산후조리원 예약 3분 만에 마감' }, { pj: 'med', t: '{n} 지역 응급실 야간 진료 중단 잇따라' },
  { pj: 'elder', t: '{n} 노인 인구 25% 넘어 초고령사회 진입' }, { pj: 'med', t: '{n} 출생아 수 역대 최저… 분만 병원 문 닫아' },
  { pj: 'disaster', m: 1, t: '{n} {d} 전통시장 화재, 점포 12곳 잿더미' }, { pj: 'facility', m: 1, t: '{n} {d} 초등학교 앞 스쿨존 교통사고' },
  { pj: 'facility', m: 1, t: '{n} {d} 노후 아파트 외벽 균열… 주민 대피' }, { pj: 'facility', m: 1, t: '{n} {d} 도로 한복판 싱크홀, 차량 빠져' },
  { pj: 'disaster', m: 1, t: '{n} {d} 지하차도 침수 차단 시설 없어 "언제든 사고"' }, { pj: 'facility', m: 1, t: '{n} {d} 축대 붕괴 위험 판정 받은 주택가 방치' },
  { pj: 'disaster', t: '{n} 집중호우 예보에 하천변 저지대 비상' }, { pj: 'disaster', t: '{n} 산불 위험 경보 "심각" 격상' },
  { pj: 'job', m: 1, t: '{n} {d} 공장 폐쇄로 근로자 800명 실직 위기' }, { pj: 'market', m: 1, t: '{n} {d} 상가 공실률 30%… "문 닫는 게 일상"' },
  { pj: 'market', m: 1, t: '{n} {d} 전통시장 상인회 "손님 절반으로 줄어"' }, { pj: 'market', m: 1, t: '{n} {d} 협력업체 대금 못 받아 연쇄 부도 우려' },
  { pj: 'job', t: '{n} 청년 고용률 전국 최하위권' }, { pj: 'invest', t: '{n} 산업단지 가동률 70%대로 추락' }, { pj: 'invest', t: '{n} 대기업 새 공장 입지 경쟁 가열' },
  { pj: 'trans', m: 1, t: '{n} {d} 출퇴근 버스 배차 1시간에 "교통 오지"' }, { pj: 'urban', m: 1, t: '{n} {d} 낡은 도심 재개발 요구 주민 집회' },
  { pj: 'trans', m: 1, t: '{n} {d} 다리 하나 없어 30분 돌아가는 주민들' }, { pj: 'trans', t: '{n} 광역철도 연장 요구 서명 10만 명 돌파' },
  { pj: 'urban', t: '{n} 인구 유출 가속… 신도시 조성 요구 커져' },
  { bad: 'dev', t: '{n} 신축 아파트 미분양 1만 가구 육박' }, { bad: 'dev', m: 1, t: '{n} {d} 개발 예정지 땅 투기 의혹 제기' },
  { bad: 'dev', t: '{n} 건설 자재값 급등에 공사 중단 속출' }, { bad: 'biz', t: '{n} 대기업 투자 계획 줄줄이 보류' },
  { bad: 'care', t: '{n} 복지 예산 집행률 저조, 감사 지적' }, { bad: 'safe', m: 1, t: '{n} {d} 안전 점검 업체 서류 조작 적발' },
];
// 동네 소식(현안 없음)
const RMICRO = ['{n} {d} 주민 마라톤에 3천 명 참가', '{n} {d} 동네 빵집, 전국 맛집 순위 올라', '{n} {d} 폐교가 청년 창업 공간으로', '{n} {d} 골목 벽화마을에 주말 나들이객 북적',
  '{n} {d} 버스 기사, 쓰러진 승객 살려 화제', '{n} {d} 70대 만학도, 고교 졸업장 받아', '{n} {d} 주민센터 "나눔 냉장고" 운영 1년', '{n} {d} 야시장 개장 첫 주 5만 명 방문',
  '{n} {d} 반려견 놀이터 놓고 주민 찬반 갈려', '{n} {d} 마을버스 노선 폐지 앞두고 주민 반발', '{n} {d} 고등학생들이 만든 앱, 지역 축제 길잡이로', '{n} {d} 오래된 목욕탕, 동네 문화공간으로',
  '{n} {d} 공원 맨발길에 어르신들 "좋다"', '{n} {d} 학교 급식 노동자 처우 개선 요구', '{n} {d} 주차난에 이웃 간 다툼 잦아', '{n} {d} 30년 된 동네 서점 문 닫아',
  '{n} {d} 외국인 주민 위한 한국어 교실 북적', '{n} {d} 하천 산책로 벚꽃 개화, 상춘객 몰려', '{n} {d} 청년 농부들 스마트팜 첫 수확', '{n} {d} 층간소음 갈등 중재 센터 문 열어'];
const PJ_N = { dev: '개발', care: '돌봄·복지', biz: '경제·일자리', safe: '안전' };
const PJ_ISSUE = { dev: 'region', care: 'welfare', biz: 'econ', safe: 'climate' }; // 전국 쟁점과 맞물리면 조금 유리
const FAKE_CHARGES = ['당 대표 허위사실 공표', '당 회계 부정', '당원 명부 불법 활용', '후원금 유용'];

// ---------- utils ----------
const $ = s => document.querySelector(s);
const random = Math.random, randomBetween = (a, b) => a + random() * (b - a), pick = a => a[Math.floor(random() * a.length)];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// 기록 목록 공통: 뒤에 붙이고 칸 수(n)를 넘으면 가장 오래된 것을 버림. 넣은 것을 돌려줌. 넣을 때 따로 거르는 목록(blun)과 slice·splice로 자르는 목록(fac·pubs·tpubs)은 쓰지 않음
const pushCap = (arr, x, n) => { arr.push(x); if (arr.length > n) arr.shift(); return x; }, TALK_N = 20; // TALK_N: 인물별 대화 내역 칸 수
const gauss = () => { let u = 0, v = 0; while (!u) u = random(); while (!v) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
const sum = a => a.reduce((x, y) => x + y, 0);
const formatPercent = (x, d = 1) => (x * 100).toFixed(d) + '%';
function formatWon(n) {
  const s = n < 0 ? '-' : '', a = Math.abs(n);
  if (a >= 99995000) return s + (+(a / 1e8).toFixed(a >= 1e10 ? 0 : a >= 1e9 ? 1 : 2)).toLocaleString() + '억'; // 9,999.5만부터는 '10,000만' 대신 1억
  if (a >= 1e4) return s + Math.round(a / 1e4).toLocaleString() + '만';
  return s + Math.round(a) + '원';
}
const WEEKDAYS = '일월화수목금토';
function fdate(d) { const t = Logic.dayToDate(d); return `${t.getUTCFullYear()}.${String(t.getUTCMonth() + 1).padStart(2, '0')}.${String(t.getUTCDate()).padStart(2, '0')} (${WEEKDAYS[t.getUTCDay()]})`; }
// 정당 객체: 게임마다 S.parties[id]가 상태를 직접 들고 있음(저장 형식은 doc/save-v3.md). party(id)가 그 인스턴스를 돌려줌(게임 밖에선 기본 정의)
// 우리 당·다른 당·무소속은 같은 인터페이스를 다르게 구현(다형성). 필드(괄호는 저장 기록의 칸 이름):
// name·color·ideo | 우리 당만 slogan·home·img | 다른 당만 base 기본 지지 무게·vol 출렁임 배율·refFame 인지도 기준값·from 분당 전 당·rel 우리 당과의 관계도·unity 당내 결속·splitT 분당 타이머·rx 원외 대표 등 나머지(대표·당직은 인물 dpost)
// fame 인지도(우리 당은 fameRaw, S.fame이 난이도 배율을 곱해 씀) | seatRec(seats) 의석 { d 지역구별, pr 비례 } | lastVote 직전 총선 비례 득표율 | regTrust(trust) 지역별 신뢰도 | sup 지역별 지지율(우리 당)·지지 무게(다른 당) | tier 지역별 지지층 계층 [충성·우호·중립·적대·혐오] | 다른 당만 amem(공세 성적 [공세 수, 역풍 수])·plan(이번 주 방침 {k, d})
class Party {
  constructor(id) { this.id = id; }
  static fresh(id, rec = {}) { // 저장 기록(없거나 엉뚱해도 됨)에서 이번 게임의 정당 인스턴스를 만듦. 칸이 없으면 기본 정의·빈 값
    const p = new (id === 'P' ? PlayerParty : id === 'O' ? Independent : RivalParty)(id), d = PARTY_DEF[id] ?? {};
    const num = x => Number.isFinite(x) ? x : undefined, str = x => typeof x === 'string' ? x : undefined, obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : undefined;
    const map = (m, ok) => { m = obj(m); return m && Object.fromEntries(regionList.filter(r => ok(m[r.k])).map(r => [r.k, m[r.k]])); }; // 지역 키 맵: 지역 순서로, 모양이 맞는 칸만
    p.name = str(rec.name) ?? d.name ?? id; p.ideo = num(rec.ideo) ?? d.ideo ?? 0;
    p.color = /^#[0-9a-fA-F]{6}$/.test(rec.color) ? rec.color : d.color ?? PCOLORS[0][1]; // 색은 HTML 속성에 그대로 들어가서 형식만 허용
    if (id === 'P') { p.slogan = str(rec.slogan); p.home = str(rec.home); p.img = str(rec.img); p.fameRaw = num(rec.fame) ?? 0; }
    else { p.base = num(rec.base) ?? d.base ?? 0; p.vol = num(rec.vol) ?? d.vol; p.refFame = num(rec.refFame) ?? d.fame; p.from = str(rec.from); p.rel = num(rec.rel); p.rx = obj(rec.rx); p.fame = num(rec.fame) ?? p.refFame; }
    const sr = obj(rec.seats); p.seatRec = sr && { d: Object.fromEntries(Object.entries(obj(sr.d) ?? {}).filter(([, n]) => Number.isFinite(n))), pr: num(sr.pr) ?? 0 };
    p.lastVote = num(rec.lastVote); p.sup = map(rec.sup, Number.isFinite) ?? {};
    p.regTrust = id === 'O' ? undefined : map(rec.trust, Number.isFinite) ?? Object.fromEntries(regionList.map(r => [r.k, 50]));
    p.tier = id === 'O' ? undefined : map(rec.tier, t => Array.isArray(t) && t.length === 5 && t.every(Number.isFinite));
    if (id !== 'O') { p.unity = num(rec.unity); p.splitT = num(rec.splitT); } // 당내 결속·분당 타이머는 당 객체가 소유(값 없으면 undefined: 결속 시작 전)
    if (id !== 'P' && id !== 'O') { // 다른 당: 공세 성적 [공세 수, 역풍 수](없으면 undefined → 쓸 때 [0,0])과 이번 주 방침 {k, d}(없으면 undefined)
      const pair = x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite), pl = obj(rec.plan);
      p.amem = pair(rec.amem) ? [...rec.amem] : undefined;
      p.plan = pl && Logic.POSTURES.includes(pl.k) && Number.isFinite(pl.d) ? { k: pl.k, d: pl.d } : undefined;
    }
    return p;
  }
  record(o) { // 저장 기록. 키 순서는 항상 같고 값이 없는 칸은 빠짐. o: 인물 저장소를 가진 저장 대상(당직 Person 참조를 uid로)
    const r = { name: this.name, color: this.color, ideo: this.ideo, slogan: this.slogan, home: this.home, img: this.img, base: this.base, vol: this.vol, refFame: this.refFame, from: this.from,
      fame: this.id === 'P' ? this.fameRaw : this.fame, seats: this.seatRec, rel: this.rel, lastVote: this.lastVote, trust: this.regTrust, sup: this.sup, tier: this.tier, unity: this.unity, splitT: this.splitT, rx: this.rx, amem: this.amem, plan: this.plan };
    for (const k in r) if (r[k] === undefined) delete r[k];
    return r;
  }
  get isPlayer() { return false; }
  get isParty() { return true; } // 무소속(Independent)만 false
  get faceColor() { return this.color; } get label() { return this.name; } // 인물 얼굴 테두리색·소속 표기
  get seats() { return seatTotal(this.id); } // 지역구 + 비례 의석
  get poll() { return game.pub[this.id]; } set poll(v) { game.pub[this.id] = v; } // 발표된 여론조사 지지율
  regSup(k) { return this.sup[k]; } scaleSup(k, f) { this.sup[k] *= f; }
  // 인재풀·대표·당직(슬롯 → 인물 id)·당직 이름: 저장 위치가 당마다 달라서 정당 객체가 숨김
  get pool() { return []; } get leader() { return null; }
  postNameOf(p) { return POSTS.find(([k]) => p.dpost?.p === this.id && p.dpost.k === k)?.[1]; } // 최고위원·사무총장·원내대표
}
class PlayerParty extends Party { // 우리 당 'P'
  get isPlayer() { return true; }
  get fame() { return this.fameRaw; } set fame(v) { game.fame = v; } // S.fame이 난이도의 좋은·나쁜 효과 배율을 곱해 fameRaw에 씀
  get pool() { return poolList(); } get leader() { return leader(); }
  get trustAvg() { return game.trust; } // 전국 평균
}
class RivalParty extends Party { // 다른 당(A~D·분당 신당)
  get pool() { return fpoolRows(this.id) ?? []; } get leader() { return rLead(this.id); } // 인재풀은 능력치만 있는 후보 목록
  get trustAvg() { return sum(regionList.map(r => this.regTrust[r.k])) / regionList.length; }
  // 전국 지지 무게(창구·저장 안 함). 값을 바꾸면(전국 사건) 모든 지역이 같은 비율로 움직임. 바뀐 몫은 diag.ev에 쌓음
  get rw() { return vAvg(k => this.sup[k]); }
  set rw(v) { const was = this.rw, m = Math.max(0.5, v) / was; for (const r of regionList) this.sup[r.k] *= m; if (game.diag) game.diag.ev[this.id] = (game.diag.ev[this.id] || 0) + this.rw - was; }
  // 분당: from 당 지지층의 share만큼을 떼어 이 당의 상태를 만듦(S.parties[id]는 호출 전에 만들어져 있고 syncIds도 끝나 있어야 함)
  initState(from, share) {
    const id = this.id, src = party(from);
    this.seatRec = { d: {}, pr: 0 }; this.rel = from === 'P' ? -40 : 0; this.lastVote = 0;
    this.regTrust = Object.fromEntries(regionList.map(r => [r.k, 50])); this.tier = structuredClone(src.tier);
    this.sup = Object.fromEntries(regionList.map(r => [r.k, src.regSup(r.k) * share]));
    for (const r of regionList) src.scaleSup(r.k, 1 - share);
    for (const w of game.pubs || []) for (const k in w) w[k][id] ??= 0;
    for (const w of game.tpubs || []) for (const k in w) w[k][id] ??= [...(w[k][from] || [0, 0, 1, 0, 0])]; // 지지층 조사 기록도 출신 당 값으로 채움
    if (game.pub?.tier) { game.pub.tier.nat[id] = [...game.pub.tier.nat[from]]; for (const k in game.pub.tier.reg) game.pub.tier.reg[k][id] = [...game.pub.tier.reg[k][from]]; }
    defSup(game); this.base = +party(id).rw.toFixed(1);
    this.poll = 0; for (const k in game.pub.reg || {}) game.pub.reg[k][id] ??= 0;
  }
}
class Independent extends RivalParty { // 무소속·기타 'O': 정당이 아니라 신뢰도·인지도·계층이 없음
  get isParty() { return false; }
  get pool() { return []; } get leader() { return null; } // 무소속엔 인재풀·대표·당직이 없음
  get faceColor() { return '#64748B'; } get label() { return '무소속'; }
}
const PSTATIC = {}; // 게임 밖(S가 없을 때)에서 보는 기본 정의 인스턴스
const party = id => game?.parties?.[id] ?? (id === 'P' || PARTY_DEF[id] ? PSTATIC[id] ??= Party.fresh(id) : PSTATIC.O ??= Party.fresh('O')); // 모르는 id(null 등)는 빈 무소속 객체: 값이 없어 ?? 로 거름
const parties = (ids = PIDS) => ids.map(party);
const partyName = id => party(id).name;
const partyColor = id => party(id).color;

let game = null, currentTab = 'home', selReg = 'seoul', modalOpen = false;
// 단축키 기본값: 턴 종료, 팝업 선택지 1~4번. 설정 '단축키' 탭에서 바꿈(Sound.set.keys)
const KEYS0 = { end: ' ', c1: '1', c2: '2', c3: '3', c4: '4' };
const keyName = k => k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
const endKey = () => keyName(Sound.set.keys.end);

// ---------- sound (효과음·배경음악 파일 재생, 꺼도 게임 진행에 영향 없음) ----------
const Sound = {
  set: (() => { const d = { bgm: false, song: 0, sfx: false, bgmVol: 0.5, sfxVol: 0.5, confAp: true, confAap: true, skipCost: false, theme: 'dark', ratio: 'full' }; d.keys = { ...KEYS0 }; try { const o = JSON.parse(localStorage.getItem(SET_KEY) || '{}'); Object.assign(d, o, { keys: { ...KEYS0, ...o.keys } }); } catch (e) { } return d; })(),
  el: null,
  saveSet() { try { localStorage.setItem(SET_KEY, JSON.stringify(this.set)); } catch (e) { } },
  // 효과음: asset/sfx/<name>.mp3 (Lokif GUI Sound Effects, CC0에서 잘라 씀)
  sfx(name) {
    if (!this.set.sfx) return;
    const a = new Audio(`asset/sfx/${name}.mp3`); a.volume = this.set.sfxVol; a.play().catch(() => { });
  },
  // 배경음악: 설정의 곡 번호 → 파일 (옛 저장의 1~5번 합성 곡은 기본 곡으로)
  FILES: { 0: 'asset/bgm/menu.mp3', 6: 'asset/bgm/shadow.mp3' },
  bgm(on) {
    if (this.el) this.el.pause();
    if (!on) return;
    const src = this.FILES[this.set.song] || this.FILES[0];
    if (!this.el || !this.el.src.endsWith(src)) { this.el = new Audio(src); this.el.loop = true; }
    this.applyVol(); this.el.play().catch(() => { });
  },
  applyVol() { if (this.el) this.el.volume = this.set.bgmVol; },
  vol(k, v) { this.set[k] = v; this.applyVol(); this.saveSet(); },
};
document.addEventListener('pointerdown', () => { if (Sound.set.bgm) Sound.bgm(true); }, { once: true });
document.addEventListener('visibilitychange', () => {
  if (Sound.el) document.hidden ? Sound.el.pause() : Sound.set.bgm && Sound.el.play().catch(() => { }); // 창을 숨기면 멈춤
  if (document.hidden && game) save();
});

