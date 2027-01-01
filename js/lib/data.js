// 게임 데이터(이름·직함·문구 목록 등 순수 값). 브라우저(<script>)와 node(test.js·legacy.js) 양쪽에서 읽음: index.html과 옛 저장을 바꾸는 legacy.js가 같은 값을 씀.
(function (globalScope) {
  // 다른 당의 기본 정의(새 게임의 시작값). 게임 중엔 정당 객체 S.parties[id]가 값을 들고 있음(분당 신당도 거기)
  const PARTY_DEF = {
    A: { name: '한결당', color: '#D03A3A', ideo: -1, base: 35, fame: 80 },
    B: { name: '새길당', color: '#2563EB', ideo: 1, base: 37, fame: 80 },
    C: { name: '푸른내일당', color: '#CA8A04', ideo: 0.5, base: 10, fame: 65 },
    D: { name: '반석당', color: '#0891B2', ideo: -0.6, base: 10.5, vol: 2.5, fame: 65 }, // 작은 보수 정당: 푸른내일당과 7% 안팎에서 경쟁(조금 높지만 출렁임(vol)이 큼)
    O: { name: '기타·무소속', color: '#94A3B8', ideo: 0, base: 3 },
  };

  const RECORDS = [
    { t: '음주운전(벌금 500만원)' }, { t: '도로교통법 위반(벌금 50만원)' }, { t: '집시법 위반(벌금 100만원)' },
    { t: '사기(징역형 집행유예, 형 실효)' }, { t: '공직선거법 위반(벌금 150만원, 5년 미경과)', ban: true },
  ];

  const SURNAMES = '김이박최정강조윤장임한오서신권황안송류홍전고문양손배백허유남심노하곽성차주우구민진'.split('');

  // 출생 연도대별 흔한 이름(2글자). 나이로 출생 연도를 구해 그 세대 이름을 고름. 남녀 이름은 겹치지 않아야 함(성별 판별에 씀)
  const NAMES = [ // [이 해 이후 출생, 남, 여]
    [2000, '민준 서준 지호 현우 도현 건우 준서 승우 시우 민재 승현', '서연 지우 민서 수빈 하은 예린 지민 다은 서현 유나'],
    [1990, '민수 지훈 준영 동혁 성민 재원 태윤 승민 현준 지성', '지현 은지 예진 하나 서영 혜린 지은 소희 다혜 가영'],
    [1980, '동현 성호 민석 준혁 재훈 상민 정우 종민 지환 철민', '지혜 지영 소연 민정 유진 보라 은혜 은영 혜영 미래'],
    [1970, '정훈 상철 진우 태현 기범 정민 준호 상우 성진 재혁', '은정 혜진 수진 미선 경아 소영 선영 현정 정아 지숙'],
    [1960, '성수 재철 영철 기영 대환 승호 광호 병철 종석 기태', '미영 정숙 은숙 미경 현숙 혜숙 영애 경희 명진 미자'],
    [0, '영수 영호 영길 광수 종수 용석 춘식 순철 일수 동수', '영희 순자 정희 영숙 순희 경자 옥순 춘자 명숙 복순'],
  ].map(([y, m, f]) => ({ y, m: m.split(' '), f: f.split(' ') }));

  const CORPS = ['한빛건설', '대명산업', '태성개발', '동양물산', '세진기공', '신우토건'];

  // 원외 인사: [직함, 기본 인지도]
  // 원외 인사 종류(kind): title 표시 직함 | fame 처음 인지도 | pol 정치인(출신 직업을 따로 가짐) | pub 청렴·전과 공개 | expol 전직 선출직(영입 뒤 새 전과가 드러날 수 있음) | ret 물러난 사람('전 ○○') | g 현역 인지도 상승 | indep 무당적
  const OUT_KIND = {
    exMP: { title: '전 국회의원', fame: 30, pol: 1, pub: 1, expol: 1, ret: 1 }, localOpp: { title: '원외 당협위원장', fame: 12, pol: 1, g: 0.5 }, exMin: { title: '전 장관', fame: 35, pub: 1, ret: 1 },
    exGov: { title: '전 광역단체장', fame: 40, pol: 1, pub: 1, expol: 1, ret: 1 }, civil: { title: '시민사회 원로', fame: 25, indep: 1 }, minorParty: { title: '원외정당 대표', fame: 15, pol: 1, g: 0.5, indep: 1 },
    labor: { title: '노동계 지도자', fame: 20, indep: 1 }, tuber: { title: '정치 유튜버', fame: 22, indep: 1 }, exOurs: { ret: 1 } }; // exOurs: 우리 당에서 나간 사람('전 ○○당 인사', 직함은 만들 때 당 이름으로)

  // 역점사업 몇 주 뒤 후속 보도(분야별): ops 행정 지지도, mem 당원, need 새 현안(세부 사업), bad 새 악재(분야)
  const ADM_FOLLOW = {
    dev: { ok: [{ t: '{n} {d} 개발 현장 공정률 30% 돌파', ops: 1 }, { t: '{n} {d} 공사장 소음·분진 민원 잇따라', ops: -1, need: 'facility' }, { t: '{n} {d} 개발 기대에 땅값 들썩… 투기 우려', bad: 'dev' }, { t: '{n} {d} 새 도로 개통 앞두고 상권 기대감', ops: 1, mem: 150 }],
      no: [{ t: '{n} 개발사업 표류에 주민들 "희망고문"', ops: -1 }, { t: '{n} {d} 공사 멈춘 현장, 흉물로 방치', ops: -1, need: 'facility' }] },
    care: { ok: [{ t: '{n} {d} 돌봄센터 대기 줄어… 맞벌이 부부 "숨통"', ops: 1, mem: 100 }, { t: '{n} {d} 어르신 돌봄 이용자 만족도 92%', ops: 1 }, { t: '{n} 돌봄 예산 늘자 다른 사업 삭감 논란', ops: -1, need: 'job' }],
      no: [{ t: '{n} {d} 돌봄센터 인력난에 운영 시간 단축', ops: -1, need: 'elder' }, { t: '{n} {d} 돌봄 교사 처우 논란, 집단 사직', ops: -1 }] },
    biz: { ok: [{ t: '{n} 유치 기업 첫 채용 박람회 북적', ops: 1, mem: 200 }, { t: '{n} {d} 원룸 공실 줄고 식당가 활기', ops: 1 }, { t: '{n} {d} 공장 부지 주민 "환경 피해 대책부터"', ops: -1, need: 'facility' }],
      no: [{ t: '{n} 투자 무산 여파, 협력업체 줄도산 우려', ops: -1, need: 'market' }, { t: '{n} {d} 공장 터 비워 둔 채 "유령 단지"', ops: -1 }] },
    safe: { ok: [{ t: '{n} 점검 덕에 {d} 노후 축대 붕괴 막았다', ops: 2 }, { t: '{n} {d} 스쿨존 사고 0건, 학부모 "안심"', ops: 1 }],
      no: [{ t: '{n} {d} 점검 마친 다리에서 균열 발견', ops: -1, need: 'facility' }, { t: '{n} 안전 점검 "서류만 확인" 내부 고발', ops: -2 }] },
  };

  const CABINET_POSTS = [{ k: 'pm', n: '국무총리', is: [] }, { k: 'econ', n: '경제부총리', is: ['econ', 'house', 'tax'] }, { k: 'soc', n: '사회부총리', is: ['welfare', 'youth', 'climate'] },
    { k: 'sec', n: '외교안보 장관', is: ['security'] }, { k: 'law', n: '법무·행안 장관', is: ['order', 'reform', 'region'] }];
  const TALK_KEYS = ['rel', 'talk', 'talkN', 'met', 'loyalty'];
  const FIG_JOBS = ['변호사', '검사 출신 변호사', '판사 출신 변호사', '언론인', '방송인', '대학교수', '기업인', '전직 고위공무원', '보좌관', '당직자', '전직 지방의원', '시민운동가', '노동운동가', '의사', '예비역 장성'];

  const INCIDENT_KINDS = [
    { k: 'money', d: '불법 정치자금', h: (w, pick) => `${w}, ${pick(CORPS)}에서 불법 정치자금 받은 의혹`, cats: ['biz', 'law'], pen: 1 },
    { k: 'land', d: '개발 예정지 땅 투기', h: (w, pick) => `${w}, 개발 예정지 땅 투기 의혹… 가족 명의로 사들여`, cats: ['biz', 'admin'], pen: 0.8 },
    { k: 'probe', d: '뇌물 수사', h: (w, pick) => `검찰, ${w} 사무실 압수수색… 뇌물 혐의`, cats: ['law'], pen: 1.2 },
    { k: 'abuse', d: '보좌진 갑질', h: (w, pick) => `${w}, 보좌진 상습 갑질 의혹… 녹취 공개`, cats: ['civic', 'pol'], pen: 0.6 },
    { k: 'edu', d: '자녀 입시 특혜', h: (w, pick) => `${w} 자녀 입시 특혜 의혹`, cats: ['edu'], pen: 0.8 },
    { k: 'mil', d: '아들 병역 특혜', h: (w, pick) => `${w} 아들 병역 특혜 의혹`, cats: ['mil', 'med'], pen: 0.6 },
    { k: 'gaffe', d: '비공개 자리 막말', h: (w, pick) => `${w}, 비공개 자리 막말 녹취 공개`, cats: ['bcast', 'pol'], pen: 0.5 },
  ];

  const PCOLORS = [['주황', '#F97316'], ['보라', '#7C3AED'], ['청록', '#0D9488'], ['분홍', '#DB2777']];
  const START_ACTION_POINTS = 3; // 새 게임이 시작할 때 행동력
  const GameData = { PARTY_DEF, RECORDS, SUR: SURNAMES, NAMES, CORPS, OUT_KIND, ADM_FOLLOW, CAB: CABINET_POSTS, TALK_KEYS, FIG_JOBS, AP: START_ACTION_POINTS, PCOLORS, INC: INCIDENT_KINDS };
  if (typeof module !== 'undefined') module.exports = GameData; else globalScope.GameData = GameData;
})(this);
