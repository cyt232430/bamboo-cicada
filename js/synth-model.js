// synth-model.js — 纯函数声音模型：把角速度 ω(rad/s) 映射到声音参数。
// 无任何 DOM / Web Audio 依赖，可在 Node 中直接测试。
//
// 物理依据：一片扁平竹片绕中心轴旋转，每转一周其边缘「切割」空气两次，
// 因此叶片通过频率(基频) f = 2 × 转频 = ω/π Hz；转速越高，基频与谐波越高、
// 气动声功率越大(越响)，并带有每转一次的「哇呜」振幅脉动与空气噪声。

export const TWO_PI = Math.PI * 2;

// —— 阈值(rad/s) ——
export const OMEGA_MIN_AUDIBLE = 6;   // 低于此转速几乎无声
export const OMEGA_CHIRP = 80;        // 判定「鸣叫」的转速阈值(用于计分, ≈764 RPM)
export const OMEGA_MAX = 700;         // 归一化用的转速上限(≈6685 RPM)

// 叶片通过频率(基频, Hz)：每转两次切割空气
export function passFrequency(omega) {
  return Math.abs(omega) / Math.PI;
}

// 每转一次的频率(Hz)：驱动「哇呜」振幅脉动
export function revFrequency(omega) {
  return Math.abs(omega) / TWO_PI;
}

// 归一化 0..1
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// 整体感知响度(0..1)：气动声随速度急升，感知上压缩为幂次曲线
export function loudness(omega) {
  const w = Math.abs(omega);
  if (w < OMEGA_MIN_AUDIBLE) return 0;
  return 0.04 + 0.96 * Math.pow(clamp01(w / OMEGA_MAX), 1.15);
}

// 连续「嗡鸣」层增益：低速时叶片通过是离散的「啪嗒」，高速时融合成连续音调
export function buzzGain(omega) {
  const w = Math.abs(omega);
  if (w < 28) return 0;
  return smoothstep(28, 130, w);
}

// 离散「气流脉冲」层增益：低速主导，高速时被嗡鸣层取代
export function puffGain(omega) {
  const w = Math.abs(omega);
  if (w < OMEGA_MIN_AUDIBLE) return 0;
  return 1 - smoothstep(60, 150, w);
}

// 空气呼啸噪声增益(叶片切割空气的宽带噪声)，随速度平方上升
export function airGain(omega) {
  const w = Math.abs(omega);
  if (w < OMEGA_MIN_AUDIBLE) return 0;
  return 0.55 * Math.pow(clamp01(w / OMEGA_MAX), 2.1);
}

// 「哇呜」振幅脉动深度(0..1)：随转速增大而增强并饱和
export function wobbleDepth(omega) {
  return 0.10 + 0.32 * smoothstep(18, 220, Math.abs(omega));
}

// 亮度(Hz)：带通中心频率随转速上移，音色更尖利
export function brightness(omega) {
  return 620 + 950 * clamp01(Math.abs(omega) / OMEGA_MAX);
}

export function isChirping(omega) {
  return Math.abs(omega) >= OMEGA_CHIRP;
}

export function rpm(omega) {
  return Math.abs(omega) * 60 / TWO_PI;
}
