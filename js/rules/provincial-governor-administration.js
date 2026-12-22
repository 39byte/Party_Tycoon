'use strict';
// ---------- 행정: 우리 당 광역단체장 ----------
// 역점사업 재사용 대기: 지역마다 분야(대분류)별로 — 한 분야에서 한 사업을 하면 그 분야 사업은 모두 대기
const govCdEnd = (k, pj) => Math.max(0, ...GOV_PROJ.filter(p => p.c === PJC[pj]).map(p => GameState.current.cd[`govern:${k}:${p.k}`] || 0));
const govCd = (k, pj) => govCdEnd(k, pj) > Clock.day;
function govModal(k) {
  if (GameState.current.over) return;
  ScreenRequests.openModal({
    title: `${region(k).area} 행정 사업`, wide: true,
    tip: '<p class="tip">행정 지지도가 높으면 이 지역 지지율과 다음 지방선거 재선 가능성이 오릅니다.</p><p class="tip">단체장 역량이 높을수록 모든 사업의 성공률이 오릅니다. 단체장마다 출신에 따라 잘하는 분야와 서툰 분야가 있지만 겉으로 드러나지 않습니다. 같은 지역에서 여러 사업을 펼칠 수 있지만, 한 분야에서는 한 턴에 사업 하나만 할 수 있습니다. 지정한 현안이 진짜 지역 문제이고 세부 사업이 맞으면 성공률과 효과가 오르고 문제가 풀립니다. 같은 분야라도 세부 사업이 다르면 보탬이 없습니다. 헛짚으면 보탬이 없습니다. 드러나지 않은 악재가 성공률을 깎기도 합니다.</p>',
    html: `<p class="small muted">행정 지지도 <b class="num">${Math.round(region(k).ops)}</b> | 단체장 역량 <b class="num">${region(k).local.skill}</b> | 남은 행정 행동력 <b class="num">${GameState.current.aap}</b></p>
      ${desOf(k).length ? `<h3>지정한 ${region(k).n} 현안</h3><ul class="log">${desOf(k).map(x => `<li><span>${escapeHtml(shortT(x))}</span></li>`).join('')}</ul>` : `<p class="small muted">이 지역에 지정한 현안이 없습니다. 지방 정부 탭 지역 소식에서 '현안 지정'을 눌러 담을 수 있습니다.</p>`}
      <div class="pjgrid" style="--n:${2 + Math.max(...Object.keys(PJ_D).map(c => GOV_PROJ.filter(p => p.c === c).length))}">${Object.keys(PJ_D).map(cat => `<div><h3>${PJ_N[cat]} <span class="pill dsc ds${dsLv(k, cat)}">공급 ${Logic.DS_LV[dsLv(k, cat)]}</span></h3><p class="small muted">${PJ_D[cat]}</p><div class="choices">${GOV_PROJ.filter(p => p.c === cat).map(p => { const c = govCd(k, p.k);
        return `<button class="btn" data-pj="${p.k}" ${c ? 'disabled' : ''}>${p.n}${c ? `<small><b>${Math.ceil((govCdEnd(k, p.k) - Clock.day) / TURN)}턴 후 다시 가능</b></small>` : ''}</button>`; }).join('')}</div></div>`).join('')}</div>`,
    buttons: [{ t: '취소' }],
    onOpen: m => m.querySelectorAll('[data-pj]').forEach(b => b.onclick = () => {
      const pj = b.dataset.pj;
      if (GameState.current.aap < 1 || govCd(k, pj)) return;
      const r = region(k).local.run(pj); ScreenRequests.closeModal(); info(`${region(k).n} 행정`, r.msg, !r.ok);
    }),
  });
}
// 자동화 행정 실책: 단체장에게 맡긴 사업이 엇나감(행정 지지도 −2~5). 역량이 높아도 26%는 남음
const GOV_FLOP = [
  k => `보고서만 보고 결재한 ${govWho(k)}의 사업이 현장과 동떨어져 '탁상행정' 뭇매를 맞았습니다.`,
  k => `${region(k).n} 사업 예산이 엉뚱한 곳에 집행돼 감사에서 지적받았습니다.`,
  k => `${region(k).n} 사업 공고가 담당 공무원 실수로 두 번이나 정정돼 "준비가 덜 됐다"는 비판이 나옵니다.`,
  k => `사업 현장을 찾은 ${govWho(k)}의 발언이 실언 논란으로 번졌습니다.`,
  k => `${region(k).n}에서 주민 설명회 없이 밀어붙인 사업에 주민들이 반발했습니다.`,
  k => `${region(k).n} 사업이 업체 선정 잡음으로 첫 삽도 못 뜨고 멈췄습니다.`,
];
// 행정 실책 장부 assembly.blun [{ id, k, p, t, d, used }]: 국정감사에서 추궁할 거리. 1년·40건까지
const blunAdd = (k, p, t) => { assembly.blun = assembly.blun.filter(x => Clock.day - x.d < 365).slice(-39); assembly.blun.push({ id: ++GameState.current.seq, k, p, t, d: Clock.day }); };
// ---------- 지방 정부 객체 ----------
// 지역마다 객체 하나(GOVS, region(k).local). 지역 상태(단체장 당·행정 지지도·지사 기록·권한대행)는 region(k)가 들고, 여기선 값을 담지 않은 채 그때그때 읽음(지역 소식·현안은 region(k).news 안에 있음)
// 단체장 당(govParty)이 우리 당이면(mine) 우리 규칙, 아니면(다른 당·무소속·공석) 다른 당 규칙. 집권당이 바뀌어도 객체는 그대로
// 다른 당 지사의 역점사업(autoRun)은 턴마다 40% 확률로 한 건. Jeff가 운영해 자동화 감점은 없고 성공률·실책은 RG_PR·RG_BLUN(역량 높으면 오르고 낮으면 깎임). 그 지역 악재(rcur bad)가 걸린 사업은 피함
// RG_PR | RG_BLUN: 다른 당 지사의 성공률 보정 | 행정 실책 확률 [기준, 역량 1당 감소, 하한, 상한]. Jeff 가중치로 3년 평균 약 51(시간이 갈수록 60대까지 오름)
const RG_PR = 0.05, RG_BLUN = [0.1, 1 / 400, 0, 0.1];
class LocalGov {
  constructor(k) { this.k = k; }
  get mine() { return region(this).govParty === 'P'; }
  // 단체장 person: 어느 당이든 region.chief 인물 하나(우리 당은 인재풀 사람이거나 인재풀 밖 지사, 다른 당은 명부 사람). 특기·성향(apt)도 그 인물에 저장됨
  get person() { return region(this).chief; }
  get apt() { return aptOf(this.person); }
  // 행정 지지도: region.ops(우리 당·다른 당 같은 칸)
  get ops() { return region(this).ops; }
  addOps(d) { (this.mine ? opsAdd : rgovAdd)(this.k, d); }
  get name() { return region(this).n; }
  get title() { return region(this).title; }
  get designated() { return desOf(this.k); } // 지정한 현안
  get who() { const g = this.person; return g ? `${this.title}${region(this).gact ? ' 권한대행' : ''} ${g.name}(${party(region(this).govParty).label})` : this.title; } // 소식용 단체장 표기
  get news() { return region(this.k).news; } // 지역 소식 배열은 지역 객체 안에 있음(소식 객체들)
  recentNews() { return this.news.filter(x => Clock.day - x.d < 35); } // 최근 5주
  get issues() { return this.news.filter(isIssue); } // 지금 진행 중인 실제 지역 문제(화면엔 안 보임)
  get skill() { return this.person?.skill ?? 50; }
  area(c) { return Logic.areaSkill(this.skill, this.apt?.apt, c); } // 분야 역량(역량 + 숨은 특기)
  // 실제 문제 대응: 다른 당 지사만 턴마다 30%. 우리 지사의 대응은 행정 사업으로 직접
  tackle(x) { if (this.mine || !this.person || random() >= 0.3) return false; this.addOps(0.5); wire(`${this.who}, '${shortT(x)}' 대응책 발표`, 'gov'); return true; }
  // 방치 책임론: 우리 당 감점은 난이도·지지층 보정(opsAdd)을 거치고, 다른 당은 1 그대로
  neglect(x) {
    if (this.mine) { this.addOps(-1); return wire(`${this.name} '${shortT(x)}' 대응 지지부진… ${this.who} 책임론`, 'gov'); }
    if (!this.person) return; region(this).ops = clamp(this.ops - 1, 5, 95); wire(`${this.name} '${shortT(x)}' 장기화… ${this.who} 책임론`, 'gov');
  }
  // ---- 우리 당 역점사업 ----
  // 역점사업 보정(pj 세부 사업): 지정한 현안이 진짜 문제이고 세부 사업이 맞으면 +15%p씩(못 맞히면 0). 악재는 지정과 상관없이 −20%p씩. 그달 전국 쟁점과 맞물리면 +5%p
  // 그 지역 단체장 역량: 50 기준 ±(역량−50)/250(역량 80이면 +12%p, 30이면 −8%p)
  // 옛 저장 파일의 현안은 pj가 분야(care 등)라 그 분야의 세부 사업 어느 것이든 맞음
  pjAdj(pj) { return sum(this.designated.map(x => pjHit(realOf(x), pj) ? 0.15 : 0)) + sum(this.issues.map(x => x.bad === PJC[pj] ? -0.2 : 0)) + (PJ_ISSUE[PJC[pj]] === GameState.current.issue ? 0.05 : 0) + (this.area(PJC[pj]) - 50) / 250; }
  // 역점사업 한 건 실행(행정 행동력 1). 창에서 고르든 자동화든 여기로
  // 자동화(auto)는 현상 유지용: 지지도 변화를 기대값 0으로 옮기고 절반으로 줄임(Logic.autoD). 성공 부수 효과(당원·신뢰·인지도)·실책 기록 없음, 후속 보도는 소식만(효과 없음)
  run(pj, auto) {
    if (!this.mine) return;
    const k = this.k, n = this.name;
    GameState.current.cd[`govern:${k}:${pj}`] = Clock.day + ACT.govern.cd; GameState.current.aap--;
    const pj_ = this.pjAdj(pj), pr = x => clamp(x + pj_, 0.05, 0.95), before = region(k).ops, need = this.designated.filter(x => pjHit(realOf(x), pj));
    const P = GOV_PROJ.find(p => p.k === pj), c = P.c, say = t => t.replace('{n}', n), [p0, up, dn] = PJ_BASE[c], dm = demMulK(k, c), ap = this.apt, ak = ap?.apt?.[c] || 0;
    const pB = pr(p0), pOk = Logic.okP(c === 'care' || c === 'safe' ? clamp(pB + (player().skill - 55) / 200, 0.1, 0.92) : pB, difficulty().fail); // 돌봄·안전은 대표 역량 운(luck)을 탐
    const gain = up * dm * Logic.styleMul(ap?.st) * (need.length ? 1.25 : 1), loss = dn * Logic.flopMul(ak, ap?.st), ok = random() < pOk; // 맞는 현안을 풀면 효과 1.25배
    let msg;
    if (ok) {
      msg = say(P.ok) + (dm >= 1.1 ? ' 주민들이 기다리던 사업이라 반응이 뜨겁습니다.' : dm < 0 ? ' 그런데 비슷한 사업이 넘쳐 예산 낭비라는 비판이 쏟아졌습니다.' : dm <= 0.6 ? ' 이미 비슷한 사업이 많아 주민 반응은 미지근합니다.' : '');
      if (!auto) { if (c === 'dev') region(k).addMembers(randomBetween(200, 600)); else if (c === 'care') PlayerStanding.trust += 0.5; else if (c === 'biz') PlayerStanding.fame += 1; else PlayerStanding.trust += 1; }
    } else msg = say(P.no) + flopSay(ak, c);
    // 현안은 해결(성공했을 때)
    if (ok && need.length) { msg += ` 지정한 현안(${need.map(shortT).join(', ')})을 제대로 짚어 호평이 더 컸습니다.`;
      need.forEach(x => { new RegionNews(x.id).resolve(); wire(`${this.who}, '${shortT(x)}' 해결 나서… 주민 호평`, 'gov'); }); }
    region(k).ops = clamp(auto ? before + Logic.autoD(ok ? gain : -loss, pOk * gain - (1 - pOk) * loss) : opsUp('P', k, before, ok ? gain : -loss), 5, 95); wire(`${auto ? '[자동] ' : ''}${msg}`, 'gov');
    later(randomBetween(14, 42), { ev: 'admFollow', k, pj: c, ok, ai: auto ? 1 : undefined }); // 몇 주 뒤 후속 보도(분야별). 자동화는 지지도·당원·화제 효과 없이 소식만
    if (ok) facAdd(k, pj); else if (!auto) blunAdd(k, 'P', msg);
    return { k, msg, ok };
  }
  // ---- 다른 당 지사의 역점사업 ----
  // 분야 성공률(분야 역량, RG_PR 보정, 악재 −20%p, 전국 쟁점 +5%p)과 효용(Jeff 가중치, 없으면 Logic.admU), 효용으로 고르기
  pr(c) { return clamp(PJ_BASE[c][0] + (this.area(c) - 50) / 250 + RG_PR - (this.issues.some(x => x.bad === c) ? 0.2 : 0) + (PJ_ISSUE[c] === GameState.current.issue ? 0.05 : 0), 0.05, 0.95); }
  x(c) { const ap = this.apt; return { c, p: this.pr(c), up: PJ_BASE[c][1], dn: PJ_BASE[c][2], dm: demMulK(this.k, c), a: ap?.apt?.[c] || 0, st: ap?.st || 0 }; }
  u(c) { const x = this.x(c); return Logic.admJ(x) ?? Logic.admU(x.p, x.up, x.dn, x.dm, x.a, x.st, c); } // Jeff 가중치가 있으면 그걸로
  pick(cs) {
    const k = this.k, c = cs[Logic.softPick(cs.map(c => this.u(c)), random())];
    if (JADM && cs.length > 1) JADM.push({ k, o: region(k).ops, xs: cs.map(c => ({ ...this.x(c), lv: dsLv(k, c), f: Logic.admFeat(this.x(c)) })), pick: c });
    return c;
  }
  autoRun() {
    if (this.mine) return;
    const k = this.k, w = this.who;
    const sk = this.skill, n = this.name, before = this.ops, bad = this.issues.map(x => x.bad);
    const pjs = Logic.PJ_CATS.filter(c => !bad.includes(c)), pj = pjs.length ? this.pick(pjs) : 'safe'; // 다른 당 지사는 분야 단위, 효용으로 고름
    const [, up, dn] = PJ_BASE[pj], T = { dev: [`${w}, ${n} 개발사업 순조롭게 착공`, `${n} 개발사업 주민 반발로 지연… ${w} 곤혹`], care: [`${w}, 돌봄센터 확충에 주민 호응`, `${n} 돌봄센터 위탁업체 특혜 논란`],
      biz: [`${w}, ${n}에 대기업 공장 유치 성공`, `${n} 투자 유치 협상 결렬`], safe: [`${w}, 재난·안전 점검 마쳐… "꼼꼼한 행정"`, `${n} 점검 시설서 사고… ${w} "형식적 점검" 비판`] }[pj];
    let d, t, ok = false;
    const bl = clamp(RG_BLUN[0] - sk * RG_BLUN[1], RG_BLUN[2], RG_BLUN[3]), p = this.pr(pj), g = up * demMulK(k, pj) * Logic.styleMul(this.apt?.st), l = dn * Logic.flopMul(this.apt?.apt?.[pj], this.apt?.st);
    if (random() < bl) { d = -randomBetween(2, 5); t = pick(GOV_FLOP)(k); }
    else if ((ok = random() < p)) [d, t] = [g, T[0]];
    else [d, t] = [-l, T[1]];
    region(k).ops = clamp(before + Logic.autoD(d, -bl * 3.5 + (1 - bl) * (p * g - (1 - p) * l)), 5, 95); // 지사 AI의 사업은 지지율에 중립(변화량 기대값 0) wire(t, 'gov'); if (ok) facAdd(k, pick(GOV_PROJ.filter(p => p.c === pj)).k); else blunAdd(k, region(k).govParty, t);
    later(randomBetween(14, 42), { ev: 'admFollow', k, pj, ok, ai: 1 }); // 몇 주 뒤 후속 보도(분야별). 효과 없이 소식만
  }
}
const GOVS = Object.fromEntries(regionList.map(r => [r.k, new LocalGov(r.k)]));
// ?dev: 분야 고르는 상황을 쌓아 tools/jeff/collect_adm.py가 가져감(Jeff 라벨용)
const JADM = /[?&]dev\b/.test(location.search) ? [] : null;
// 행정 사업 자동화(region.auto, 지사마다 따로 켬): 턴을 끝낼 때 남은 행정 행동력으로 ① 우리 당 지사 지역의 최근 소식 중 현안처럼 보이는 것 지정
// ② 지정한 현안에 맞는 사업 ③ 남으면 행정 지지도 낮은 곳부터, 지사가 자기 특기·성향과 수요·공급을 보고 고른 분야. 악재 소식이 보이는 사업은 피함
// 현안처럼 보이는 소식(RISSUE 문구와 맞춰 봄)이 진짜 문제인지는 그 지역 단체장 역량만큼 가려냄
const tplRx = (t, k) => new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{n\\}', region(k).n).replace('\\{d\\}', '.+') + '$');
const issueHint = x => RISSUE.find(it => tplRx(it.t, x.k).test(x.t));
// 분야별 수요(최근 5주 해결 안 된 지역 소식에서 짐작되는 주민 요구 건수) | 공급(최근 성공한 사업 건수). 지방 정부 탭 5단계 표시와 수요·공급 배율이 같은 집계를 씀
function demSup(k) {
  const dem = {}, sup = {};
  region(k).local.recentNews().filter(x => !x.done).forEach(x => { const c = PJC[issueHint(x)?.pj]; if (c) dem[c] = (dem[c] || 0) + 1; });
  (region(k).fac || []).slice(-FAC_N).forEach(f => sup[PJC[f]] = (sup[PJC[f]] || 0) + 1);
  return { dem, sup };
}
const demMulK = (k, c) => { const { dem, sup } = demSup(k); return Logic.demMul(dem, sup, c); };
const dsLv = (k, c) => { const { dem, sup } = demSup(k); return Logic.demLvl(Logic.demGap(dem, sup, c)); }; // 0 공백 ~ 4 포화(Logic.DS_LV)
const autoOn = k => !!region(k).auto && region(k).govParty === 'P', anyAuto = () => opsKs().some(autoOn);

