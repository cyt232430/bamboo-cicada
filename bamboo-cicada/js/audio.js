// audio.js — 用 Web Audio API 实时合成竹知了蝉鸣声(无任何预录音频)。
//
// 三层合成，全部由转速 ω(rad/s) 实时驱动：
//   1) 嗡鸣层：双失谐锯齿波(基频 = 叶片通过频率 ω/π) → 软削波加谐波 → 低通(随转速变亮)
//      → 峰化(木质感共振) → 增益，并用「每转一次」的正弦 LFO 做振幅调制，产生「哇呜」脉动；
//   2) 气流脉冲层：每半圈(叶片边缘切过空气)触发一次短噪声「噗」声，低速时是清晰的
//      「啪嗒啪嗒」，高速时被嗡鸣层融合；
//   3) 空气呼啸层：循环噪声经低通，强度随转速平方上升，模拟切割空气的宽频噪声。
// 整体经压缩器与电平表输出，响度随转速单调上升、转速归零时自然衰减消失。

import * as SM from './synth-model.js';

function makeTanhCurve(n = 128) {
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(2.2 * x);
  }
  return curve;
}

function makeNoiseBuffer(ctx, seconds) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

export class CicadaAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this._lastPass = 0;
    this._accAngle = 0;
    this._lastTheta = null;
    this._levelData = null;

    this.master = null;
    this.comp = null;
    this.analyser = null;
    this.buzzGainNode = null;
    this.buzzLowpass = null;
    this.buzzPeak = null;
    this.shaper = null;
    this.osc1 = null;
    this.osc2 = null;
    this.amLfo = null;
    this.amDepth = null;
    this.airGainNode = null;
    this.airFilter = null;
    this.puffBus = null;
    this.puffFilter = null;
    this._noiseBuf = null;
  }

  async init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('当前浏览器不支持 Web Audio API');
    const ctx = new AC();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.knee.value = 16;
    this.comp.ratio.value = 7;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.22;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.55;
    this._levelData = new Uint8Array(this.analyser.frequencyBinCount);

    this.master.connect(this.comp);
    this.comp.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // ---- 嗡鸣层 ----
    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = makeTanhCurve();
    this.shaper.oversample = '2x';

    this.buzzLowpass = ctx.createBiquadFilter();
    this.buzzLowpass.type = 'lowpass';
    this.buzzLowpass.frequency.value = 2600;
    this.buzzLowpass.Q.value = 0.4;

    this.buzzPeak = ctx.createBiquadFilter();
    this.buzzPeak.type = 'peaking';
    this.buzzPeak.frequency.value = 1050;
    this.buzzPeak.Q.value = 1.1;
    this.buzzPeak.gain.value = 5;

    this.buzzGainNode = ctx.createGain();
    this.buzzGainNode.gain.value = 0;

    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 90;
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'sawtooth';
    this.osc2.frequency.value = 90;
    this.osc2.detune.value = 6;

    this.osc1.connect(this.shaper);
    this.osc2.connect(this.shaper);
    this.shaper.connect(this.buzzLowpass);
    this.buzzLowpass.connect(this.buzzPeak);
    this.buzzPeak.connect(this.buzzGainNode);
    this.buzzGainNode.connect(this.master);

    // 每转一次的「哇呜」振幅脉动
    this.amLfo = ctx.createOscillator();
    this.amLfo.type = 'sine';
    this.amLfo.frequency.value = 2;
    this.amDepth = ctx.createGain();
    this.amDepth.gain.value = 0;
    this.amLfo.connect(this.amDepth);
    this.amDepth.connect(this.buzzGainNode.gain);

    this.osc1.start();
    this.osc2.start();
    this.amLfo.start();

    // ---- 空气呼啸层 ----
    this._noiseBuf = makeNoiseBuffer(ctx, 2.0);
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this._noiseBuf;
    airSrc.loop = true;
    this.airFilter = ctx.createBiquadFilter();
    this.airFilter.type = 'lowpass';
    this.airFilter.frequency.value = 1400;
    this.airFilter.Q.value = 0.5;
    this.airGainNode = ctx.createGain();
    this.airGainNode.gain.value = 0;
    airSrc.connect(this.airFilter);
    this.airFilter.connect(this.airGainNode);
    this.airGainNode.connect(this.master);
    airSrc.start();

    // ---- 气流脉冲层 ----
    this.puffFilter = ctx.createBiquadFilter();
    this.puffFilter.type = 'bandpass';
    this.puffFilter.frequency.value = 820;
    this.puffFilter.Q.value = 1.5;
    this.puffBus = ctx.createGain();
    this.puffBus.gain.value = 1.0;
    this.puffFilter.connect(this.puffBus);
    this.puffBus.connect(this.master);

    this.ready = true;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
  }

  // 每帧调用：把当前转速/角度同步到音频参数。
  update(omega, theta, dt) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    const w = Math.abs(omega);
    const level = SM.loudness(w);

    // 基频 = 叶片通过频率，随转速连续变化
    const fp = Math.max(0.1, SM.passFrequency(w));
    this.osc1.frequency.setTargetAtTime(fp, t, 0.035);
    this.osc2.frequency.setTargetAtTime(fp, t, 0.035);

    // 低通截止随转速变亮(慢=闷、快=亮)
    const cutoff = 1500 + 2200 * Math.min(w / SM.OMEGA_MAX, 1);
    this.buzzLowpass.frequency.setTargetAtTime(cutoff, t, 0.06);

    // 嗡鸣增益：离散→连续融合曲线 × 全局响度
    const base = SM.buzzGain(w) * level * 0.5;
    this.buzzGainNode.gain.setTargetAtTime(base, t, 0.05);
    // 「哇呜」脉动深度
    this.amDepth.gain.setTargetAtTime(base * SM.wobbleDepth(w), t, 0.05);
    this.amLfo.frequency.setTargetAtTime(Math.max(0.05, SM.revFrequency(w)), t, 0.05);

    // 空气呼啸
    this.airGainNode.gain.setTargetAtTime(SM.airGain(w) * level * 0.7, t, 0.05);
    this.airFilter.frequency.setTargetAtTime(700 + 1800 * Math.min(w / SM.OMEGA_MAX, 1), t, 0.06);

    // 脉冲层带通中心随亮度上移
    this.puffFilter.frequency.setTargetAtTime(SM.brightness(w), t, 0.06);

    // 触发气流脉冲(每半圈一次，按累计转角计数，正反转均有效)
    if (this._lastTheta !== null) this._accAngle += Math.abs(theta - this._lastTheta);
    this._lastTheta = theta;
    this._schedulePuffs(w);
  }

  _schedulePuffs(w) {
    const pass = Math.floor(this._accAngle / Math.PI);
    const step = pass - this._lastPass;
    this._lastPass = pass;
    if (step <= 0 || step > 64) return;
    const puffLevel = SM.puffGain(w) * SM.loudness(w) * 0.85;
    if (puffLevel < 0.006 || this.muted) return;
    const n = Math.min(step, 3);
    for (let i = 0; i < n; i++) this._firePuff(puffLevel);
  }

  _firePuff(level) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.7;
    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(level, now + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    src.connect(env);
    env.connect(this.puffFilter);
    src.start(now);
    src.stop(now + 0.16);
  }

  // 0..1 的即时电平(用于声压计)
  getLevel() {
    if (!this.ready || !this.analyser) return 0;
    this.analyser.getByteTimeDomainData(this._levelData);
    let sum = 0;
    const n = this._levelData.length;
    for (let i = 0; i < n; i++) {
      const v = (this._levelData[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / n);
    return Math.min(1, rms * 1.6);
  }

  dispose() {
    if (this.ctx) { this.ctx.close(); this.ctx = null; this.ready = false; }
  }
}
