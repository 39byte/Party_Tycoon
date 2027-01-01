'use strict';

// ---------- 튜토리얼 ----------
// 새 게임(S.tut 있음)에서만: 조건을 채우기 전엔 탭을 숨기고, 열릴 때 사용법을 짚어 줌. 예전 세이브는 S.tut이 없어 모든 탭이 열려 있음
const LOCK = { elec: () => GameState.current.phase === 'reg', neg: () => GameState.current.phase === 'reg', court: () => GameState.current.phase === 'reg' || GameState.current.cases.length > 0, office: () => seatTotal('P') > 0, pres: () => seatTotal('P') > 0 || presidency.ruling(), admin: () => govCount('P') > 0, cab: () => presidency.ruling() && !presidency.acting, uni: () => unityOn() }; // uni: 계파가 생길 때(20석) 당내 정치 안내 // cab: 탭이 아니라 집권 때 내각 안내만 줄 세움
const tabOk = k => k === 'pres' || !GameState.current?.tut || !LOCK[k] || !!GameState.current.tut.open[k]; // 청와대 탭은 처음부터 열람 가능(활동은 버튼마다 조건). LOCK.pres는 활동 안내 시점

// 한 번 열린 탭은 계속 열림. 열리면 그 탭 안내를 줄 세움
function tutUnlock() {
  if (!GameState.current?.tut) return;
  for (const k in LOCK) if (!GameState.current.tut.open[k] && LOCK[k]()) {
    GameState.current.tut.open[k] = 1;
    GameState.current.tut.q.push(k); // 튜토리얼을 건너뛰었어도 새 탭 안내는 첫 단계에서 볼지 고름
  }
}

// 단계: at = 비출 요소(선택자나 함수, 없으면 화면 가운데), tab = 이 탭으로 옮겨서 보여 줌, tap = 그 요소를 직접 눌러야 넘어감, until = 이 조건이 되면 넘어감
const navTabSelector = k => `#nav [data-tab="${k}"]`, closestOf = (s, c) => () => $(s)?.closest(c);

const TUT = {
  main: [
    { intro: 1, t: '정당 키우기에 오신 것을 환영합니다', get d() { return '당신은 막 창당준비위원회를 꾸린 신생 정당의 대표입니다. 정식 정당 등록 → 선거 승리 → <b>대통령 배출</b>이 최종 목표예요. 화면을 하나씩 짚으며 무엇을 눌러야 하는지 차근차근 알려 드릴게요. 이미 해 본 게임이라면 건너뛰어도 됩니다.' + `<br><br><b>${difficulty().n}</b>: ${difficulty().tip}`; } },
    { at: '#stats', t: '상단 현황판', d: '턴·행동력·날짜·자금·당원·지지율·의석 같은 핵심 숫자가 언제나 여기에 떠 있습니다. 1턴은 1주(7일)예요.' },
    { at: '#stats [data-s=ap]', t: '행동력', d: `매 턴 행동력 ${START_ACTION_POINTS}을 받습니다. 활동·교섭 하나에 1씩 쓰고, <b>남은 행동력은 다음 턴으로 넘어가지 않으니</b> 매 턴 다 쓰는 게 이득이에요. 공식 선거운동기간엔 1을 더 받습니다.` },
    { at: '#stats [data-s=date]', t: '창당 기한', d: `창준위는 ${LAW.prepDays}일(약 ${Math.ceil(LAW.prepDays / TURN)}턴) 안에 정식 정당으로 등록해야 합니다. 기한을 넘기면 해산(게임 오버)! 아래 D-day를 자주 확인하세요.` },
    { at: '#stats [data-s=money]', t: '자금', get d() { return `활동마다 돈이 들고, 매달 사무처 운영비${difficulty().upkeep ? '·시설 유지비' : ''}가 빠져나갑니다. 자금이 마이너스인 채로 ${difficulty().broke}일이 지나면 해산하니 바닥나지 않게 관리하세요.`; } },
    { at: '#nav', t: '메뉴', d: '탭을 눌러 화면을 바꿉니다. 지금은 창당 단계라 <b>쓸 수 있는 탭만</b> 보여요. 정당 등록, 국회의원·단체장 배출 같은 조건을 채우면 선거·교섭·국회 등 새 탭이 열리고, 그때마다 사용법을 다시 알려 드립니다.' },
    { tab: 'home', at: '#main .grid.home .card', t: '본부: 창당 진행 상황', d: '창당까지 할 일이 체크리스트로 나옵니다. ① 결성 신고(완료) ② <b>시·도당 5곳 창당</b>(각 당원 1,000명) ③ 선관위 등록 신청. 지금 목표는 ②예요.' },
    { tab: 'home', at: '#regParty', t: '등록 신청 버튼', d: '시·도당이 5곳이 되면 이 버튼이 켜집니다. 눌러서 정식 정당이 되어야 선거에 후보를 내고 교섭·고발도 할 수 있어요.' },
    { tab: 'home', at: closestOf('#main [data-go="log"]', '.card'), t: '이번 주 뉴스', d: '민심이 쏠린 <b>핵심 쟁점은 숨겨져</b> 있습니다. 헤드라인에 자주 나오는 분야가 곧 쟁점이에요. 쟁점을 맞혀 정책을 발표하면 지지율이 크게 오릅니다.' },
    { at: navTabSelector('org'), tap: 1, t: '조직·지역 탭', d: '시·도당을 만들고 지역 당원을 모으는 곳입니다.', do: '조직·지역 탭을 눌러 보세요.' },
    { tab: 'org', at: '#main .mapbox', t: '전국 지도', d: '색이 진할수록 우리 당 지지가 높은 지역입니다. 별은 창당 본거지, 깃발은 시·도당이에요. 지역을 누르면 그 지역 정보가 나오고, +/− 버튼이나 휠·두 손가락으로 확대할 수 있습니다.' },
    { tab: 'org', at: '#main .mapwrap > .card:nth-child(2)', t: '지역 정보', d: '선택한 지역의 지지율·신뢰도·당원 수입니다. 본거지엔 발기인 200명이 있어요. 당원 1,000명을 채우면 그 지역에 시·도당을 창당할 수 있습니다.' },
    { tab: 'org', at: '#main [data-act="recruit"]', tap: 1, t: '당원 모집 캠페인', get d() { return `당원을 모으는 핵심 활동입니다. 자금 ${formatWon(dCost(ACT.recruit.c()))} 원과 행동력 1을 쓰고, 1턴 뒤에 다시 할 수 있어요. 그 지역 지지율이 높고 인구가 많을수록 많이 모입니다. 이번 튜토리얼에선 <b>행동력 3을 모두</b> 직접 써 볼 거예요. 첫 번째입니다.`; }, do: '실행을 눌러 보세요. 확인 창이 뜨면 한 번 더 실행을 누르면 됩니다.' },
    { tab: 'org', at: closestOf('#main [data-act="chapter"]', '.act'), t: '시·도당 창당대회', d: '그 지역 당원이 1,000명을 넘으면 이 버튼이 켜집니다. 본거지 말고도 지지가 높은 지역 4곳을 골라 당원을 모으세요.' },
    { tab: 'org', at: closestOf('#main [data-act="volunteer"]', '.act'), t: '지역 봉사활동', d: '그 지역 신뢰도를 올리고 당원도 조금 늡니다. 신뢰가 높은 지역일수록 당원 모집과 선거 득표가 잘 됩니다.' },
    { at: navTabSelector('act'), tap: 1, t: '활동 탭', d: '전국 단위 활동과 당 시설이 모여 있습니다.', do: '활동 탭을 눌러 보세요.' },
    { tab: 'act', at: '#main [data-act="online"]', tap: 1, t: '온라인·SNS 홍보', d: '전국 인지도를 올립니다. 인지도가 높아야 당원 모집과 지지율이 따라와요. 두 번째 행동력을 여기에 써 봅시다.', do: '온라인·SNS 홍보의 실행을 눌러 보세요.' },
    { tab: 'act', at: closestOf('#main [data-act="policy"]', '.act'), t: '정책 발표', get d() { return `분야를 골라 정책을 발표합니다. <b>뉴스 헤드라인의 쟁점을 맞히면</b> 지지율이 크게 오릅니다.${!offOn() ? ' 노선과 맞지 않는 분야를 골라도 지지층이 반발하지 않으니 부담 없이 쟁점을 좇으세요.' : difficulty().stray ? ' 헤드라인에 없는 분야나 노선과 맞지 않는 분야를 거듭 내면 역풍을 맞아요.' : ' 노선과 맞지 않는 분야를 거듭 내면 역풍을 맞아요.'}`; } },
    { tab: 'act', at: closestOf('#main [data-act="media"]', '.act'), t: '언론 인터뷰', d: '무료지만 결과는 대표 역량에 달렸습니다. 인지도·신뢰가 오를 수도, 말실수로 떨어질 수도 있어요.' },
    { tab: 'act', at: closestOf('#main [data-act="fund"]', '.act'), t: '후원의 밤', get d() { return `정치자금법에 따른 합법적인 후원 모금으로, 초반 가장 큰 수입원입니다. 비용 없이 돈이 들어오니 다시 열릴 때마다(${difficulty().fundCd}일) 꼭 챙기세요. 연간 한도가 있습니다.`; } },
    { tab: 'act', at: '#main .bell', t: '재사용 알림', d: '종을 켜 두면 재사용 대기가 끝났을 때 메뉴의 \'활동\' 옆에 숫자로 알려 줍니다.' },
    { tab: 'act', at: closestOf('#main .acts.ups', '.card'), t: '당 시설·조직', get d() { return `한 번 설치하면 계속 효과를 내는 시설입니다. ${difficulty().upkeep ? '대신 설치비와 매달 유지비가 드니 자금에 여유가 생기면 고르세요.' : '설치비만 들고 유지비는 없으니 자금에 여유가 생기면 하나씩 갖춰 두세요.'}`; } },
    { at: navTabSelector('people'), tap: 1, t: '인재 탭', d: '선거에 내보낼 인재를 모으고 관리합니다.', do: '인재 탭을 눌러 보세요.' },
    { tab: 'people', at: '#main [data-act="talent"]', tap: 1, t: '인재 영입', get d() { return `탐색비 ${formatWon(dCost(ACT.talent.c()))} 원과 행동력 1로 후보 25명을 불러 원하는 만큼 영입합니다. <b>공천은 인재풀에 있는 사람만</b> 할 수 있어요. 마지막 행동력을 여기에 써 봅시다.`; }, do: '인재 영입을 눌러 보세요. 영입 창에서도 안내가 이어집니다.' },
    { at: '#stats [data-s=ap]', t: '행동력을 다 썼습니다', d: '당원 모집·SNS 홍보·인재 영입으로 이번 턴 행동력 3을 모두 썼어요. 행동력은 다음 턴으로 넘어가지 않으니, 앞으로도 매 턴 이렇게 다 쓰고 넘기는 게 기본입니다. 남은 탭을 마저 둘러볼게요.' },
    { tab: 'party', at: '#main .ptychart', t: '정당 탭: 지지율 추이', d: '매주 여론조사로 나오는 정당별 지지율 추이입니다. 목록에서 고른 정당의 곡선이 강조되고, <b>전체 동일</b>을 누르면 모든 당을 같게 봅니다. 선거일 6일 전부터는 여론조사 공표가 금지돼 우리 당 내부조사만 보입니다.' },
    { tab: 'party', at: closestOf('#main .ptygrid', '.card'), t: '정당별 현황', d: '위에는 국회 의석 분포가, 왼쪽 목록에는 우리 당과 경쟁 정당들의 노선·의석·관계가 나옵니다. 목록에서 정당을 고르면 오른쪽에 여론 분포(긍정·부정)·의석·광역단체장·인지도·신뢰도, 그리고 우리와의 관계(막대: 초록은 우호, 빨강은 적대)가 펼쳐져요. 정식 정당이 되면 다른 당 정보에 교섭 버튼이 생깁니다.' },
    { at: navTabSelector('fin'), t: '재정 탭', d: '자금의 들고 나는 내역, 국고보조금(정식 정당이 되면 분기마다 지급), 후원회 모금 한도, 불법 제안을 받아들여 남은 \'숨긴 일\'을 볼 수 있습니다. 돈이 빠듯할 때 들러 보세요.' },
    { at: navTabSelector('log'), t: '언론 탭', d: '지난 주간 브리핑·뉴스·기록을 모아 봅니다. 쟁점을 추리할 때 유용해요.' },
    { at: navTabSelector('law'), t: '법령 탭', d: '게임 규칙의 바탕이 된 정당법·공직선거법·정치자금법 요약입니다.' },
    { at: navTabSelector('guide'), tap: 1, t: '가이드 탭', d: '막힐 땐 여기로 오세요.', do: '가이드 탭을 눌러 보세요.' },
    { tab: 'guide', at: '#main .card', t: '지금 할 일', d: '현재 상황에 맞춰 할 일이 바뀌어 나옵니다. 오른쪽 버튼을 누르면 그 탭으로 바로 갑니다. 아래 \'게임 방법\'엔 자세한 규칙이 있어요.' },
    { at: '#saveBtn', t: '저장', d: '매 턴 자동 저장됩니다. 여기서 파일 내보내기·불러오기를 합니다. 소리·확인 창 같은 설정은 옆의 톱니 버튼에 있어요.' },
    { at: '#endTurn', tap: 1, until: () => Clock.day > GameState.current.tut.d0, t: '턴 종료', d: `행동력을 다 썼으니 턴 종료(${endKey()})를 누르세요. 7일이 흐르며 여론이 움직이고 사건이 벌어진 뒤, 주간 브리핑으로 결과를 알려 줍니다.`, do: '턴 종료를 눌러 첫 주를 넘겨 보세요.' },
    { t: '튜토리얼 완료!', d: '이제 매 턴 <b>당원 모집 → 시·도당 창당 → 정당 등록</b>을 목표로 움직이세요. 등록하면 선거·교섭·법원 탭이 열리고, 새 기능이 열릴 때마다 다시 안내해 드립니다. 튜토리얼은 가이드 탭에서 다시 볼 수 있어요.' },
  ],

  tal: [
    { modal: 1, at: '#modalRoot .modal > div > p', t: '인재 영입 창', d: '후보 25명이 나왔습니다. 재사용 대기(2턴)가 끝나기 전엔 창을 닫아도 남은 후보를 <b>행동력·탐색비 없이</b> 이어서 영입할 수 있어요.' },
    { modal: 1, at: () => { const b = $('#modalRoot [data-tsort="skill"]'); if (b) b.closest('details').open = true; return b; }, tap: 1, t: '정렬', d: '정렬 목록에서 인지도·역량·청렴·가격 순을 고를 수 있습니다. 같은 기준을 다시 누르면 순서가 뒤집혀요.', do: '목록에서 역량을 눌러 역량이 높은 순으로 정렬해 보세요.' },
    { modal: 1, at: '#modalRoot [data-ci="0"]', t: '후보 카드', d: '이 사람은 튜토리얼용 인재(인지도 10·역량 55·청렴 60)로, <b>무료</b>로 데려올 수 있어요. <b>인지도</b>가 높으면 선거에서 표를 끌고 당 인지도도 올려 줍니다. <b>역량</b>은 토론·의정·교섭 성패를, <b>청렴</b>은 의혹이 터질 위험을 좌우해요. 전과가 있으면 영입비는 싸지만 선거에서 불리하고, 피선거권이 없으면 공천할 수 없습니다.' },
    { modal: 1, at: '#modalRoot [data-i="0"]', tap: 1, t: '영입하기', d: '다른 후보의 영입비는 후보 점수에 비례합니다. 역량 높은 인재는 비싸지만 오래 쓸 수 있어요.', do: '튜토리얼용 인재의 무료 영입 버튼을 눌러 보세요.' },
    { modal: 1, at: '#modalRoot [data-all]', t: '남은 후보 모두 영입', d: '자금이 넉넉하면 한 번에 다 데려올 수 있습니다. 인재풀은 최대 350명이고, 영입한 사람은 인재 탭에서 볼 수 있어요.' },
    { modal: 1, at: '#modalRoot [data-close]', tap: 1, t: '창 닫기', d: '필요한 만큼 영입했으면 닫습니다. 영입한 인재는 선거 때 공천하거나, 집권하면 장관으로 지명할 수 있어요.', do: '닫기를 눌러 보세요.' },
  ],

  elec: [
    { intro: 1, at: navTabSelector('elec'), t: '선거 탭이 열렸습니다', d: '정식 정당이 되어 선거에 후보를 낼 수 있게 됐습니다! 사용법을 안내해 드릴까요?' },
    { tab: 'elec', at: '#main .card', t: '공천과 후보 등록', d: '선거일이 다가오면 여기서 지역구 공천과 비례대표 명부를 짜고 후보를 등록합니다. <b>등록 기한을 넘기면 출마할 수 없어요.</b> 비례 명부는 여성 50%·홀수 순번 여성이 원칙이고, <b>자동 배치</b>로 한 번에 채울 수도 있어요. 당선 가능성이 높은 사람(당선 우선)과 역량·청렴이 높은 사람(능력 우선) 중 기준을 고릅니다.' },
    { tab: 'elec', t: '선거운동', d: '공식 선거운동기간엔 행동력이 1 늘고, 조직·지역 탭의 거리 유세와 활동 탭의 방송 광고가 열립니다. 정해진 날엔 TV 토론도 열려요. 4년간 총선·지방선거에 한 번도 나가지 않으면 등록이 취소되니 주의하세요.' },
  ],

  neg: [
    { intro: 1, at: navTabSelector('neg'), t: '교섭 탭이 열렸습니다', d: '다른 정당·의원·원외 인사와 협상할 수 있습니다. 사용법을 안내해 드릴까요?' },
    { tab: 'party', at: '#main .ptygrid', t: '정당 교섭', d: '다른 정당과의 교섭은 <b>정당 탭</b>에 있습니다. 왼쪽 목록에서 다른 당을 고르면 오른쪽 정보 위쪽에 교섭 버튼이 나와요. 교섭 버튼으로 회동·법안 공조를 제안해요. 행동력 1을 쓰고, 성공률은 대표 역량·노선 차이·관계(막대)에 따라 달라집니다. 옆의 별을 켜면 그 당이 맨 앞으로 오고, 다시 교섭할 수 있게 되면 메뉴의 \'정당\' 옆에 숫자로 알려 줍니다.' },
    { tab: 'neg', at: '#main .split > .card:first-child', t: '정계 인사', d: '교섭 명단에 오른 다른 당 의원들입니다. 위 버튼으로 소속 당을 거르고, 얼굴을 누르면 인물 정보를 봅니다. <b>개인 친분</b>을 쌓으면 법안 협조나 이적을 끌어낼 수 있고, 교섭 자리에서 들은 의혹은 고발의 근거가 돼요. 별을 켠 사람은 맨 위로 올라옵니다.' },
    { tab: 'neg', at: '#main .split > .card:nth-child(2)', t: '재야인사', d: '의석은 없지만 <b>지지 선언</b>을 받으면 인지도와 지역 당원이 늘고, <b>영입</b>하면 선거에 내보낼 인재가 됩니다.' },
    { tab: 'neg', at: '#main [data-dirmgr="mp"]', t: '교섭 인물 추가·제거', d: '인물 명부를 열어 교섭 명단을 고칩니다. 지역구 의원과 재야인사는 이름을 눌러 명단에 넣거나 뺄 수 있어요. 이름·소속·지역으로 검색할 수 있고, 명단에 없는 재야인사는 3턴마다 새 인물로 바뀝니다.' },
  ],

  court: [
    { intro: 1, at: navTabSelector('court'), t: '법원 탭이 열렸습니다', d: '고발과 수사·재판을 다룹니다. 사용법을 안내해 드릴까요?' },
    { tab: 'court', at: closestOf('#main [data-act="accuse"]', '.card'), t: '고발', d: '교섭에서 들은 의혹을 근거로 상대를 고발합니다. 기소·유죄가 나오면 상대 당이 타격을 입지만, 불기소·무죄면 <b>우리 당이 역풍</b>을 맞아요. 우리 쪽 사람이 수사받게 되면 옆 칸에 진행 상황이 나오고 단계마다 대응을 고르게 됩니다.' },
  ],

  office: [
    { intro: 1, at: navTabSelector('office'), t: '국회 탭이 열렸습니다', d: '첫 국회의원을 배출했습니다! 이제 의회에서 싸울 수 있어요. 사용법을 안내해 드릴까요?' },
    { tab: 'office', at: closestOf('#main [data-act="bill"]', 'section'), t: '의회 활동', d: '법안 발의(본회의 과반 통과), 대정부 질문, 선거 사이에 열리는 국정감사에 참여합니다. 민심이 쏠린 쟁점의 법안일수록 통과 효과가 커요.' },
    { tab: 'office', at: '#main .billsplit > section:first-child', t: '법안과 당론', d: '다른 당·정부 법안엔 찬성·반대·자유투표로 당론을 정하고, 표 단속으로 우리 의원 이탈을 막습니다. 예상 찬성 막대가 통과선을 넘는지 보세요.' },
  ],

  pres: [
    { intro: 1, at: navTabSelector('pres'), t: '청와대 활동이 열렸습니다', d: '이제 청와대 탭에서 영수회담 같은 활동을 할 수 있습니다. 사용법을 안내해 드릴까요?' },
    { tab: 'pres', at: '#main .presbox', t: '대통령과 국정 지지율', d: '국정 지지율은 임기 말로 갈수록 떨어지고 여당 지지율에 영향을 줍니다. 야당이면 영수회담을 제안할 수 있고, 집권하면 내각을 지명하고 다른 당 법안의 공포·거부를 고릅니다.' },
  ],

  cab: [
    { intro: 1, at: navTabSelector('pres'), t: '우리 당 대통령이 취임했습니다', d: '정권을 잡았습니다! 이제 청와대에서 <b>내각</b>을 꾸리고 국정을 이끌어야 해요. 내각이 비어 있으면 국정 지지율이 깎이니 먼저 사용법을 안내해 드릴까요?' },
    { tab: 'pres', at: '#main .presbox', t: '국정 지지율', d: '대선 득표율에서 출발해 <b>우리 당 지지율 + 같은 성향 다른 정당 지지율의 80%</b> 언저리로 움직입니다. 임기가 지날수록 레임덕으로 내려가고, 대통령·내각 역량, 신뢰도, 사건에 따라 오르내려요. 국정 지지율이 떨어지면 여당인 우리 당 지지율도 함께 끌려 내려갑니다.' },
    { tab: 'pres', at: closestOf('#main [data-cabpick="pm"]', '.card'), t: '내각 다섯 자리', d: '인재풀 사람을 국무총리·경제부총리·사회부총리·외교안보·법무·행안 장관에 지명합니다. <b>행동력은 들지 않아요.</b> 내각 평균 역량이 국정 지지율에 반영되고, 공석은 역량이 낮은 사람으로 칩니다. 당 대표·시·도지사·선거 후보·피선거권이 없는 사람은 입각할 수 없고, 입각한 뒤 선거에 나가면 물러납니다.' },
    { tab: 'pres', at: closestOf('#main [data-cabpick="pm"]', '.pcard'), t: '국무총리: 국회 임명동의', d: '총리는 국회 재적 과반의 찬성을 받아야 합니다. 지명 창에 후보마다 <b>가결 확률과 예상 찬성 표</b>가 나와요. 부결되면 국정 지지율과 신뢰도가 떨어집니다. 여소야대라 표가 모자라면 다른 당 인사를 세우는 <b>협치 총리</b>로 표를 모을 수 있고, 그 당과 관계도 좋아집니다.' },
    { tab: 'pres', at: closestOf('#main [data-cabpick="econ"]', '.pcard'), t: '장관: 인사청문회와 담당 분야', d: '장관은 인사청문회를 거칩니다. 전과가 있거나 청렴이 낮으면 난항을 겪어 <b>임명 강행</b>(국정 지지율·신뢰도↓)과 <b>지명 철회</b>(국정 지지율 조금↓) 중에서 골라야 해요. 지명 창의 청문회 통과 확률을 보세요. 장관마다 담당 분야가 있어, 민심이 쏠린 쟁점이 그 분야면 담당 장관 역량이 매달 지지율을 움직입니다. 청렴이 낮은 장관은 비위 사건을 일으키기도 합니다.' },
    { tab: 'pres', at: '#main [data-cabauto]', t: '빈자리 자동 임명', d: '역량과 청문 위험을 따져 빈자리를 한 번에 채웁니다. 총리는 우리 인재로 표가 모자라면 협치 총리를 세우고, 청문회가 꼬인 장관 후보는 알아서 철회해요. 누르면 자리마다 지명할 사람의 프로필을 먼저 보여 주고, \'지명\'을 눌러야 임명됩니다. 처음엔 이 버튼으로 채우고 마음에 안 드는 자리만 바꿔도 됩니다.' },
    { tab: 'pres', at: closestOf('#main [data-vetoauto]', 'label'), t: '공포와 거부권', d: '우리 당이 반대 당론을 정한 법안이 국회를 통과하면 공포할지 거부권을 쓸지 고릅니다. 거부하면 국회가 다시 통과시키려면 3분의 2가 필요해요. 매번 고르기 번거로우면 자동 처리를 켜 두세요.' },
    { tab: 'pres', t: '교체·해임과 개각 요구', d: '장관 카드의 교체·해임 버튼으로 언제든 사람을 바꿀 수 있습니다. 입각한 인재는 인지도와 역량이 오르니 다음 선거 후보로 키우기에도 좋아요. 국정 지지율이 취임 때보다 크게 떨어지면 <b>개각 요구</b>가 터지니, 쟁점 담당 장관부터 역량 높은 사람으로 채워 두세요.' },
  ],

  uni: [
    { intro: 1, at: navTabSelector('home'), t: '당내 정치가 시작됐습니다', d: '의석이 교섭단체(20석)를 넘자 당 안에 <b>주류·소장파·비주류</b> 계파가 생겼습니다. 사용법을 안내해 드릴까요?' },
    { tab: 'home', at: '#facCard', t: '당내 결속', d: '당이 얼마나 하나로 뭉쳐 있는지입니다. 당이 클수록, 지지율이 빠질수록, 노선과 동떨어진 정책·법안을 낼수록 매달 내려갑니다. 선거에서 이기면 오릅니다.' },
    { tab: 'home', at: '#facCard .fac-posts', t: '당직 배분', d: '최고위원·사무총장·원내대표를 정합니다. <b>비주류·소장파</b>에게 나눠 주면 매달 결속이 오르고, 사무총장 역량은 후원 모금과 공천 비용에, 원내대표 역량은 법안 협조 교섭에 들어갑니다. 전당대회 뒤엔 다시 정해요.' },
    { tab: 'people', at: '#main .pcards', t: '계파·충성도와 면담', d: '인재 카드에 계파·영향력·충성도가 나옵니다. 계파에서 영향력이 가장 높은 의원이 그 계파 수장입니다. 카드 아래 <b>면담</b> 버튼을 눌러 <b>대화하기</b>·<b>당내 면담</b>(행동력 1)을 하면 충성도가 오르고, 계파 수장이면 결속도 오르고 같은 계파 의원들의 충성도도 함께 오릅니다. 면담에선 당내 분위기·소문·주요 인물 얘기도 들을 수 있습니다.' },
    { tab: 'home', at: '#watchCard', t: '요주의 인물', d: '다른 계파의 수장처럼 늘 지켜봐야 할 사람과, 충성이 낮아 이탈표·탈당이 걱정되는 의원을 위험한 순으로 보여 줍니다. 한 명씩 챙기기보다 계파 수장을 면담하면 효과가 계파 전체에 퍼집니다.' },
    { tab: 'home', t: '결속이 무너지면', get d() { return `결속이 50 아래면 우리 법안 표결에서 이탈표가 나오고 공개 비판으로 신뢰가 깎입니다.${difficulty().split ? ' 30 아래면 집단 탈당 위협이, 15 아래면 <b>분당</b>이 일어나 비주류가 새 당을 만듭니다.' : ''} 총선 60일 뒤엔 전당대회가 열려 대표가 바뀔 수도 있어요. 공천에서 현역을 빼거나 비주류 몫을 적게 주면 결속이 떨어집니다.`; } },
  ],

  admin: [
    { intro: 1, at: navTabSelector('admin'), t: '지방 정부 탭이 열렸습니다', d: '광역단체장을 배출했습니다! 이제 그 지역 살림을 맡아 역점사업을 펼칠 수 있어요. 사용법을 안내해 드릴까요?' },
    { tab: 'admin', at: '#stats [data-s=aap]', t: '행정 행동력', d: '단체장이 있으면 일반 행동력과 따로 <b>행정 행동력</b>을 받습니다. 우리 당 단체장 1명이면 1, 2명마다 1씩 늘고(2~3명 2, 4~5명 3), 한 지역에 몰아 써도 됩니다. 사업비는 도 예산이라 당 자금은 들지 않아요. 일반 행동력처럼 다음 턴으로 넘어가지 않습니다.' },
    { tab: 'admin', at: '#main .admside', t: '지사 목록과 자동화', get d() { return `지사를 고르면 가운데에 그 지역 집무실, 오른쪽에 지역 소식이 나옵니다. 막대는 <b>행정 지지도</b>로, 높을수록 그 지역 지지율과 다음 지방선거 재선 가능성이 오릅니다. <b>자동</b> 스위치를 켜면 턴을 끝낼 때 지사가 알아서 사업을 펼쳐요. 지지도를 올리지도 깎지도 않는 현상 유지용이라, 올리려면 직접 챙겨야 해요.`; } },
    { tab: 'admin', at: '#main .pjds', t: '사업별 공급 현황', d: '주민 요구(최근 지역 소식)와 최근 성공한 사업 6건을 견줘 분야마다 공급이 <b>공백 | 부족 | 보통 | 과잉 | 포화</b> 중 어디인지 보여 줍니다. 공백·부족한 분야에서 성공하면 지지도가 많이 오르고, 보통·과잉으로 갈수록 효과가 줄며, <b>포화면 성공해도 예산 낭비 비판에 오히려 깎입니다.</b> 한 분야만 거듭하지 말고 돌아가며 펼치세요.' },
    { tab: 'admin', at: '#main .admnews', t: '지역 소식과 현안 지정', d: `우리 당 단체장 지역의 소식 날짜 줄에서 <b>현안 지정</b>을 누르면 가운데 '지역 현안'에 담깁니다(지역당 ${desMax}건, 5주 유지). 다만 그 소식이 진짜 지역 문제인지는 알 수 없어요. 진료 대기·사고·대기 명단처럼 주민이 불편을 겪는 소식이 유력합니다. 지정하지 않았더라도 진짜 문제를 5턴 넘게 방치하면 지사가 책임론에 시달립니다.` },
    { tab: 'admin', at: '#main .isswrap', t: '현안에 맞는 사업', d: '지정한 현안이 진짜 문제이고 <b>그에 맞는 세부 사업</b>으로 대응하면 성공률이 15%p 오르고, 효과도 1.25배가 되며 문제가 풀립니다. 응급실 진료 중단엔 공공 의료 확충, 어린이집 대기엔 보육·출산 지원처럼 딱 맞아야 해요. 분야만 같고 세부 사업이 다르거나 헛짚으면 보탬이 없습니다.' },
    { tab: 'admin', at: '#main .dsh [data-act="govern"]', t: '분야별 성격', d: '행정 사업 창에서 네 분야의 세부 사업을 고릅니다. <b>돌봄·복지</b>는 성공률이 높고 꾸준히, <b>안전</b>은 성공률은 높지만 작게, <b>경제·일자리</b>는 반반 확률로 크게 오르고, <b>개발</b>은 크게 오르는 대신 실패하면 크게 깎여요. 같은 지역의 한 분야에선 한 턴에 사업 하나만 할 수 있고, 드러나지 않은 악재가 있으면 성공률이 20%p 떨어집니다.' },
    { tab: 'admin', t: '출신 직업과 숨은 특기', d: '단체장마다 출신 직업에 따라 잘하는 분야와 서툰 분야가 다릅니다. 예를 들어 의사·시민운동가는 돌봄·복지, 장성·검사는 안전, 기업인은 경제·일자리, 지방의원은 개발에 강한 편이에요. 네 분야 실력의 평균이 그 사람의 역량이고, <b>분야 실력 10점마다 성공률이 4%p</b> 달라집니다. 이 실력은 프로필에 나오지 않으니 교섭 자리의 인물평이나 본인과의 대화로 짐작하세요.' },
    { tab: 'admin', t: '실패하면', d: '사업이 실패하면 행정 지지도가 깎입니다(개발이 가장 크고, 돌봄·복지가 다음). <b>특기 분야에서 실패하면</b> 기대가 컸던 만큼 최대 2배로 비판받아요. 밀어붙이는 추진형 지사는 성과도 실패도 크고, 신중형은 오르내림이 작습니다. 실패한 사업은 <b>행정 실책</b>으로 남아 국정감사에서 다른 당의 추궁거리가 되고, 몇 주 뒤 후속 보도로 새 현안이 생기기도 합니다.' },
  ],
};

// 지금 위치: 팝업 안내(sub)가 있으면 그쪽, 없으면 본 안내(seq). 진행 중인 안내가 없으면 줄 선 새 탭 안내를 꺼냄
const tutAt = () => GameState.current.tut.sub ? ['sub', 'si'] : ['seq', 'i'];

function tutCur() {
  const s = GameState.current?.tut; if (!s) return null;
  if (s.sub) return TUT[s.sub][s.si];
  if (s.off && s.seq === 'main') return null;
  if (s.seq == null && s.q.length) { s.seq = s.q.shift(); s.i = 0; }
  return TUT[s.seq]?.[s.i] || null;
}

// 팝업을 처음 열 때 한 번(튜토리얼을 건너뛰었으면 안 함)
function tutOpen(k) {
  const s = GameState.current.tut; if (!s || s.off || s.seen?.[k]) return;
  (s.seen ??= {})[k] = 1; s.sub = k; s.si = 0; save();
}

// 화면 갱신은 0.15초 주기에 맡김(누른 버튼의 원래 동작이 먼저 돌게)
function tutStep(d) {
  const s = GameState.current.tut, [a, b] = tutAt();
  s[b] = Math.max(0, s[b] + d);
  if (s[b] >= TUT[s[a]].length) { s[a] = null; if (a === 'seq' && !s.q.length) Sound.sfx('ok'); }
  save();
}

function tutSkip() {
  const s = GameState.current.tut, [a] = tutAt();
  if (s.seq === 'main' && a === 'seq') { s.off = true; s.q = [];
    if (!poolList().some(p => p.name === '한지원')) { const p = Object.assign(genPerson({}), tutTalent()); addTo(GameState.current, 'pool', p); addLog('한지원(연구자) 영입 완료', 'ok'); renderAll(); }
    toast(`매 턴(1주) 행동력 ${START_ACTION_POINTS}만큼 활동하고 '턴 종료'(${endKey()})를 누르세요. 막히면 '가이드' 탭을 보세요.`, 'sys', '게임 시작'); }
  s[a] = null; save(); tutTick();
}

let tutKey = '', tutTgt = null;

// ponytail: 0.15초마다 위치를 다시 잼(탭을 다시 그리면 요소가 바뀌어서). 느려지면 ResizeObserver로
function tutTick() {
  const box = $('#tut'), step = tutCur();
  if (GameState.current?.tut?.sub && !modalOpen) { GameState.current.tut.sub = null; save(); return tutTick(); } // 팝업 안내 도중 창을 닫으면 그 안내는 끝
  if (!step || !!step.modal !== modalOpen || left || turnStart || GameState.current.over) { box.hidden = true; tutTgt = null; return; }
  const tutState = GameState.current.tut, [stageKey, indexKey] = tutAt(), name = tutState[stageKey], idx = tutState[indexKey], steps = TUT[name], first = tutKey.split('|')[0] !== name + idx;
  if (first) { tutState.d0 = Clock.day; if (step.tab && currentTab !== step.tab) { currentTab = step.tab; renderAll(); } }
  if (step.until?.()) { tutStep(1); return tutTick(); }
  const target = typeof step.at === 'function' ? step.at() : step.at ? $(step.at) : null, tap = !!(step.tap && target && !target.disabled), key = `${name + idx}|${tap}`;
  tutTgt = target; box.hidden = false;
  const hole = box.querySelector('.tut-hole'), bub = box.querySelector('.tut-bub');

  if (key !== tutKey) {
    tutKey = key;
    fillTutBubble(bub, step, { name, idx, total: steps.length, tap });
    hole.classList.toggle('tap', tap);
    if (first) { target?.scrollIntoView({ block: 'center', inline: 'center' }); (tap ? target : bub.querySelector('[data-tut="1"]'))?.focus({ preventScroll: true }); }
  }

  const targetRect = target?.getBoundingClientRect();
  placeTutHole(hole, targetRect);
  const [x, y] = tutBubbleSpot(targetRect, bub.offsetWidth, bub.offsetHeight);
  bub.style.left = x + 'px'; bub.style.top = y + 'px';
}

function fillTutBubble(bub, step, { name, idx, total, tap }) {
  const steps = TUT[name];
  const last = idx === total - 1, main = name === 'main';
  bub.innerHTML = `<div class="tut-n">${main ? '튜토리얼' : name === 'tal' ? '인재 영입 안내' : '새 기능 안내'} | ${idx + 1}/${total}</div><h3 id="tutT">${step.t}</h3><p>${step.d}</p>${tap ? `<p class="tut-do">▶ ${step.do}</p>` : ''}
      <div class="btns">${last && main ? '' : `<button class="btn tut-skip" data-tut="skip">${main ? '튜토리얼 건너뛰기' : step.intro ? '건너뛰기' : '이 안내 닫기'}</button>`}${idx && !step.intro && !steps[idx - 1].intro ? '<button class="btn" data-tut="-1">이전</button>' : ''}${tap ? '' : `<button class="btn pri" data-tut="1">${step.intro ? (main ? '튜토리얼 시작' : '안내 보기') : last ? '완료' : '다음'}</button>`}</div>`;
}

function placeTutHole(hole, targetRect) {
  const viewWidth = innerWidth, viewHeight = innerHeight;
  hole.classList.toggle('none', !targetRect);
  Object.assign(hole.style, targetRect ? { left: targetRect.left - 6 + 'px', top: targetRect.top - 6 + 'px', width: targetRect.width + 12 + 'px', height: targetRect.height + 12 + 'px' } : { left: viewWidth / 2 + 'px', top: viewHeight / 2 + 'px', width: 0, height: 0 });
}

// 말풍선: 아래 → 위 → 오른쪽 → 왼쪽, 다 안 되면 화면 아래. 돌려주는 것 [x, y]
function tutBubbleSpot(targetRect, bubbleWidth, bubbleHeight) {
  const viewWidth = innerWidth, viewHeight = innerHeight, gap = 14;
  let x = (viewWidth - bubbleWidth) / 2, y = (viewHeight - bubbleHeight) / 2;
  if (targetRect) {
    if (targetRect.bottom + gap + bubbleHeight < viewHeight - 8) y = targetRect.bottom + gap; else if (targetRect.top - gap - bubbleHeight > 8) y = targetRect.top - gap - bubbleHeight; else y = null;
    if (y != null) x = clamp(targetRect.left + targetRect.width / 2 - bubbleWidth / 2, 8, viewWidth - bubbleWidth - 8);
    else { y = clamp(targetRect.top, 8, viewHeight - bubbleHeight - 8); x = targetRect.right + gap + bubbleWidth < viewWidth - 8 ? targetRect.right + gap : targetRect.left - gap - bubbleWidth > 8 ? targetRect.left - gap - bubbleWidth : (y = viewHeight - bubbleHeight - 8, (viewWidth - bubbleWidth) / 2); }
  }
  return [x, y];
}

setInterval(tutTick, 150);
addEventListener('scroll', () => GameState.current && tutTick(), true);

// 튜토리얼 중엔 말풍선·팝업·비춘 요소(눌러야 하는 단계만) 말고는 누를 수 없음
document.addEventListener('click', e => {
  if ($('#tut').hidden) return;
  if (e.target.closest('#tut')) { const b = e.target.closest('[data-tut]'); if (b) { if (b.dataset.tut === 'skip') tutSkip(); else { tutStep(+b.dataset.tut); tutTick(); } } return; }
  const st = tutCur();
  if (st?.tap && tutTgt?.contains(e.target)) { if (!st.until) tutStep(1); return; }
  e.preventDefault(); e.stopPropagation();
}, true);

document.addEventListener('keydown', e => { if ((keyOf(e)) === Sound.set.keys.end && !$('#tut').hidden && !e.target.closest?.('#tut') && tutCur()?.at !== '#endTurn') { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener('click', e => { if (e.target.closest?.('[data-tutre]') && GameState.current?.tut) { Object.assign(GameState.current.tut, { off: false, seq: 'main', i: 1, seen: {} }); tutKey = ''; save(); tutTick(); } });

document.addEventListener('click', e => e.target.isConnected && document.querySelectorAll('details.dd[open]').forEach(d => d.contains(e.target) || d.removeAttribute('open'))); // 정렬 목록: 밖을 누르면 닫힘
// 튜토리얼에서 첫 영입 후보로 나오는 사람(매번 새 객체)
function tutTalent() { return { name: '한지원', gender: 'M', age: 21, job: '연구자', home: 'gyeonggi', fame: 10, skill: 55, integ: 60, rec: [], ban: false, free: 1 }; }
