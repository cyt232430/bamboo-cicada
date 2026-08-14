// physics.js — 竹片旋转物理(纯函数，无 DOM / THREE 依赖，可 Node 测试)。
//
// 模型：搓动给一个驱动力矩(角加速度)，之后受空气阻力衰减。
//   角动力学 ODE：  dω/dt = a_drive − kDrag·ω·|ω| − kFric·ω
//   - kDrag·ω·|ω| 为气动阻力(叶片线速度∝ω，阻力∝v² → 力矩∝ω²)，高速时主导 → 先快后慢地衰减；
//   - kFric·ω 为轴承/线性摩擦，低速时主导 → 最终平稳停下。

export const PhysicsParams = {
  maxOmega: 700,       // 转速上限(rad/s)，约 6685 RPM
  maxDrive: 1600,      // 最大驱动角加速度(rad/s²)，对应大力搓动(稳速约 750 rad/s)
  kDrag: 0.0021,       // 二次气动阻力系数(1/rad)
  kFric: 0.55,         // 线性摩擦系数(1/s)
  stopEpsilon: 0.03,   // 低于此转速直接归零，避免无穷微转
};

export function createState() {
  return { theta: 0, omega: 0 };
}

// 施加驱动角加速度 accel(rad/s²)，持续 dt 秒。accel 符号 = 搓动方向。
export function applyDrive(state, accel, dt, p = PhysicsParams) {
  const a = Math.max(-p.maxDrive, Math.min(p.maxDrive, accel));
  state.omega += a * dt;
  // 转速上限：高速叶片抖动/失稳，物理上不会无限加速
  if (state.omega > p.maxOmega) state.omega = p.maxOmega;
  if (state.omega < -p.maxOmega) state.omega = -p.maxOmega;
  return state;
}

// 积分一步(无驱动时自然衰减)。
export function step(state, dt, p = PhysicsParams) {
  const w = state.omega;
  const drag = -p.kDrag * w * Math.abs(w);
  const fric = -p.kFric * w;
  let omega = w + (drag + fric) * dt;
  if (Math.abs(omega) < p.stopEpsilon) omega = 0;
  state.omega = omega;
  state.theta += omega * dt;
  return state;
}
