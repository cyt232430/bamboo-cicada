// verify.mjs — 无浏览器环境的自验脚本：
//   1) 物理模型仿真：搓动加速、空气阻力自然衰减、无 NaN/负值、转速上限；
//   2) 声音模型：频率/响度随转速单调连续变化、输出有界；
//   3) 棘轮式搓动：来回搓动能持续积累转速(证明交互模型可行)。
// 运行：node verify.mjs

import { createState, applyDrive, step, PhysicsParams } from './js/physics.js';
import * as SM from './js/synth-model.js';

let failures = 0;
const ok = (cond, msg) => {
  if (cond) console.log(`  ✔ ${msg}`);
  else { console.error(`  ✘ ${msg}`); failures++; }
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

console.log('=== 1. 物理模型仿真 ===');
{
  // 1.1 大力搓动能加速，且不超上限
  const s = createState();
  const dt = 1 / 240;
  let t5000 = null;
  for (let i = 0; i < 240 * 3; i++) { // 搓 3 秒
    applyDrive(s, PhysicsParams.maxDrive, dt);
    step(s, dt);
    if (t5000 === null && s.omega >= 524) t5000 = i * dt; // 5000 RPM ≈ 524 rad/s
  }
  console.log(`  搓动 3 秒后 ω = ${s.omega.toFixed(1)} rad/s (${SM.rpm(s.omega).toFixed(0)} RPM)，冲到 5000 RPM 用时 ${t5000?.toFixed(2)}s`);
  ok(s.omega > 600, '持续大力搓动能把转速推过 600 rad/s');
  ok(s.omega <= PhysicsParams.maxOmega + 1e-6, `转速不超过上限 ${PhysicsParams.maxOmega}`);
  ok(Number.isFinite(s.omega), '转速为有限值(无 NaN/Infinity)');
  ok(t5000 !== null && t5000 > 0.3 && t5000 < 3, '冲到 5000 RPM 需要 0.3~3s 持续搓动(有发力感而非瞬满)');

  // 1.2 松手后自然衰减：单调下降并最终归零
  const peak = s.omega;
  let prev = s.omega;
  let monotonic = true;
  let chirpExitT = null;
  let silenceT = null;
  let stopT = null;
  const t0 = 3;
  for (let i = 0; i < 240 * 20; i++) { // 再观察 20 秒
    step(s, dt);
    const t = t0 + i * dt;
    if (s.omega > prev + 1e-6) monotonic = false; // 允许极小浮点回弹
    prev = s.omega;
    if (chirpExitT === null && s.omega < SM.OMEGA_CHIRP) chirpExitT = t - t0;
    if (silenceT === null && s.omega < SM.OMEGA_MIN_AUDIBLE) silenceT = t - t0;
    if (stopT === null && s.omega === 0) stopT = t - t0;
    if (s.omega === 0 && i > 10) break;
  }
  console.log(`  峰值 ${peak.toFixed(1)} → 降到鸣叫线(${SM.OMEGA_CHIRP} rad/s)用时 ${chirpExitT?.toFixed(2)}s，声音消失(<${SM.OMEGA_MIN_AUDIBLE} rad/s)用时 ${silenceT?.toFixed(2)}s，完全停止 ${stopT?.toFixed(2)}s`);
  ok(monotonic, '松手后转速单调衰减(无回弹)');
  ok(s.omega === 0, '最终平稳归零');
  ok(chirpExitT > 0.3 && chirpExitT < 8, '从峰值衰减到鸣叫线的时长在合理区间(0.3~8s)');
  ok(silenceT > 0.5 && silenceT < 10, '声音自然消失时长在合理区间(0.5~10s)');
  ok(stopT > 1 && stopT < 25, '完全停止时长在合理区间(1~25s)');
}

console.log('=== 2. 棘轮式搓动(来回搓也持续加速) ===');
{
  const s = createState();
  const dt = 1 / 240;
  let rub = 0.9;
  for (let i = 0; i < 240 * 4; i++) { // 4 秒内来回换向搓
    if (i % 30 === 0) rub = -rub;       // 每 0.125s 换向
    const dir = Math.abs(s.omega) > 3 ? Math.sign(s.omega) : Math.sign(rub) || 1;
    applyDrive(s, dir * Math.abs(rub) * PhysicsParams.maxDrive, dt);
    step(s, dt);
  }
  console.log(`  来回搓 4 秒后 ω = ${s.omega.toFixed(1)} rad/s (${SM.rpm(s.omega).toFixed(0)} RPM)`);
  ok(Math.abs(s.omega) > 500, '来回换向搓动仍能把转速推高(棘轮生效)');
}

console.log('=== 3. 声音模型(频率/响度随转速单调连续变化) ===');
{
  const omegas = [0, 5, 20, 80, 150, 300, 500, 700];
  let fPrev = -1, lPrev = -1;
  let fMono = true, lMono = true;
  const rows = [];
  for (const w of omegas) {
    const f = SM.passFrequency(w);
    const l = SM.loudness(w);
    if (f < fPrev - 1e-9) fMono = false;
    if (l < lPrev - 1e-9) lMono = false;
    fPrev = f; lPrev = l;
    rows.push(`${String(w).padStart(4)} rad/s → 基频 ${f.toFixed(1).padStart(6)} Hz | 响度 ${l.toFixed(3)} | ${SM.rpm(w).toFixed(0).padStart(5)} RPM`);
  }
  rows.forEach((r) => console.log('   ' + r));
  ok(fMono, '基频随转速严格单调递增(音调随转速升高)');
  ok(lMono, '响度随转速严格单调递增(越快越响)');
  ok(near(SM.passFrequency(700), 700 / Math.PI), '基频 = ω/π(每转两次切割空气)');
  ok(SM.loudness(0) === 0 && SM.loudness(700) === 1, '响度 0→1 有界，静止时无声');
  ok(SM.buzzGain(80) >= 0 && SM.buzzGain(80) <= 1, '嗡鸣层增益有界 [0,1]');
  ok(SM.puffGain(80) >= 0 && SM.puffGain(80) <= 1, '脉冲层增益有界 [0,1]');
  ok(SM.airGain(700) <= 0.55 + 1e-9, '空气噪声增益有界');
  ok(SM.isChirping(80) && !SM.isChirping(79), '鸣叫判定阈值在 80 rad/s');
  ok(near(SM.rpm(700), 700 * 60 / (2 * Math.PI), 0.5), 'RPM 换算正确(700 rad/s ≈ 6685 RPM)');
}

console.log(failures === 0 ? '\n✅ 全部自验通过' : `\n❌ ${failures} 项未通过`);
process.exit(failures === 0 ? 0 : 1);
