// game.js — 挑战玩法与计分：连续鸣叫计时 + 最高转速冲刺，最好成绩存 localStorage。

import * as SM from './synth-model.js';

const GOAL_STREAK = 20;   // 挑战目标：连续鸣叫 20 秒
const GOAL_RPM = 5000;    // 挑战目标：冲上 5000 RPM
const GAUGE_MAX_RPM = 7000;
const RING_C = 326.73;    // 2π×52

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 1) => n.toFixed(d);

export class Game {
  constructor({ onToast } = {}) {
    this.onToast = onToast || (() => {});
    this.streak = 0;          // 当前连续鸣叫秒数
    this.streakSession = 0;   // 本次最长连续鸣叫
    this.peakRpm = 0;         // 本次峰值转速
    this.totalChirp = 0;      // 累计鸣叫秒数
    this.score = 0;
    this.best = this._load();
    this._goals = {};
  }

  _load() {
    try {
      const raw = localStorage.getItem('bamboo-cicada-best');
      if (raw) return Object.assign({ streak: 0, rpm: 0, score: 0 }, JSON.parse(raw));
    } catch (_) {}
    return { streak: 0, rpm: 0, score: 0 };
  }

  _save() {
    try { localStorage.setItem('bamboo-cicada-best', JSON.stringify(this.best)); } catch (_) {}
  }

  onTick(dt, omega, level) {
    const rpm = SM.rpm(omega);
    const chirping = SM.isChirping(omega);

    if (chirping) {
      this.streak += dt;
      this.totalChirp += dt;
      if (this.streak > this.streakSession) this.streakSession = this.streak;
      if (this.streak > this.best.streak) { this.best.streak = this.streak; this._save(); }
    } else {
      this.streak = 0;
    }

    if (rpm > this.peakRpm) {
      this.peakRpm = rpm;
      if (rpm > this.best.rpm) { this.best.rpm = rpm; this._save(); }
    }

    this.score = Math.floor(this.totalChirp * 10 + this.peakRpm / 10);
    if (this.score > this.best.score) { this.best.score = this.score; this._save(); }

    const goalStreak = Math.min(1, this.streak / GOAL_STREAK);
    const goalRpm = Math.min(1, rpm / GOAL_RPM);
    if (goalStreak >= 1 && !this._goals.streak) {
      this._goals.streak = true;
      this.onToast('🎉 蝉鸣大师！连续鸣叫 20 秒达成');
    }
    if (goalRpm >= 1 && !this._goals.rpm) {
      this._goals.rpm = true;
      this.onToast('🚀 极速飞蝉！冲上 5000 RPM');
    }

    this._render(rpm, chirping, level, goalStreak, goalRpm);
  }

  _render(rpm, chirping, level, goalStreak, goalRpm) {
    $('rpm-num').textContent = String(Math.round(rpm));
    const ring = $('rpm-ring');
    if (ring) ring.setAttribute('stroke-dashoffset', String(RING_C * (1 - Math.min(1, rpm / GAUGE_MAX_RPM))));

    $('peak-cur').textContent = String(Math.round(this.peakRpm));
    $('peak-best').textContent = String(Math.round(this.best.rpm));
    $('goal-rpm-bar').style.width = `${Math.round(goalRpm * 100)}%`;
    $('goal-rpm-text').textContent = `${Math.round(goalRpm * 100)}%`;

    const streakEl = $('streak-cur');
    streakEl.textContent = fmt(this.streak, 1);
    streakEl.classList.toggle('lit', chirping);
    $('streak-session').textContent = fmt(this.streakSession, 1);
    $('streak-best').textContent = fmt(this.best.streak, 1);
    $('goal-streak-bar').style.width = `${Math.round(goalStreak * 100)}%`;
    $('goal-streak-text').textContent = `${Math.round(goalStreak * 100)}%`;

    const pct = Math.round(Math.min(1, level) * 100);
    $('level-meter').firstElementChild.style.height = `${pct}%`;
    $('level-tag').textContent = level < 0.01 ? '静音' : level < 0.12 ? '微弱' : level < 0.35 ? '响亮' : '震耳';

    $('score-cur').textContent = String(this.score);
    $('score-best').textContent = String(this.best.score);
  }
}
