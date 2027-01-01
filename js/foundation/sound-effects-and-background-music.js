'use strict';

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
  if (document.hidden && GameState.current) save();
});

