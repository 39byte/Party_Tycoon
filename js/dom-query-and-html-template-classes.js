'use strict';
const $ = s => document.querySelector(s);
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
