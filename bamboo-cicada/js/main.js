// main.js — 入口：串联场景 / 物理 / 声音 / 输入 / 手势 / 计分。

import { CicadaScene, setThree } from './scene.js';
import { loadThree } from './three-loader.js';
import { CicadaAudio } from './audio.js';
import { createState, applyDrive, step, PhysicsParams } from './physics.js';
import { InputController } from './input.js';
import { GestureController } from './gesture.js';
import { Game } from './game.js';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

const stage = $('stage');
const scene = new CicadaScene(stage);
const audio = new CicadaAudio();
const state = createState();

let input = null;
let gesture = null;
let started = false;
let audioOn = true;
let camOn = false;

let lastT = performance.now();

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

function showFatal(msg) {
  const el = $('fatal');
  const m = $('fatal-msg');
  if (m) m.textContent = msg;
  if (el) el.hidden = false;
}

function setCamButton(on) {
  const b = $('btn-cam');
  b.classList.toggle('on', on);
  b.classList.toggle('off', !on);
  $('cam-panel').hidden = !on;
}

function setSoundButton() {
  const b = $('btn-sound');
  b.classList.toggle('on', audioOn);
  b.classList.toggle('off', !audioOn);
}

// —— 主循环 ——
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - lastT) / 1000;
  lastT = now;
  dt = Math.min(dt, 0.05);

  // 搓动信号：指针 + 手势，摇一摇为附加冲量
  let rub = 0;
  if (input) rub += input.rubVelocity(dt);
  if (gesture && gesture.active) rub += gesture.rubVelocity();
  rub = clamp(rub, -1.4, 1.4);
  const shake = input ? input.shake(dt) : 0;
  const mag = Math.abs(rub) + shake;

  if (mag > 0.004) {
    // 「棘轮」式搓动：一旦转起来，任意方向搓动都给它加能量(方向 = 当前转向)；
    // 停转时方向跟随搓动方向，保证跟手。
    const dir = Math.abs(state.omega) > 3 ? Math.sign(state.omega) : (Math.sign(rub) || 1);
    applyDrive(state, dir * mag * PhysicsParams.maxDrive, dt);
  }
  step(state, dt);

  scene.setState(state.omega, state.theta, dt);
  audio.update(state.omega, state.theta, dt);
  game.onTick(dt, state.omega, audio.getLevel());
  scene.render();
}

const game = new Game({ onToast: showToast });

// —— 初始化 ——
function init() {
  try {
    scene.init();
  } catch (err) {
    showFatal('3D 场景初始化失败：' + (err && err.message ? err.message : err));
    return;
  }
  input = new InputController(stage, {
    onOrbit: (dx, dy) => scene.orbit(dx, dy),
    onZoom: (d) => scene.dolly(d),
  });

  gesture = new GestureController({
    video: $('cam-video'),
    canvas: $('cam-canvas'),
    onStatus: (s) => { $('cam-status').textContent = s; },
  });

  window.addEventListener('resize', () => scene.resize());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.suspend();
    else if (started && audioOn) audio.resume();
  });

  // 按钮
  $('btn-start').addEventListener('click', onStart);
  $('btn-sound').addEventListener('click', onToggleSound);
  $('btn-cam').addEventListener('click', onToggleCam);
  $('btn-cam-close').addEventListener('click', stopCam);
  $('btn-reset').addEventListener('click', () => scene.resetView());
  $('btn-help').addEventListener('click', () => { $('help-overlay').hidden = false; });
  $('btn-close-help').addEventListener('click', () => { $('help-overlay').hidden = true; });

  setSoundButton();
  requestAnimationFrame(loop);

  // 第一次交互后淡出提示
  const fadeHint = () => { $('hint').classList.add('faded'); window.removeEventListener('pointerdown', fadeHint); };
  window.addEventListener('pointerdown', fadeHint);
  setTimeout(() => $('hint').classList.add('faded'), 6000);
}

async function onStart() {
  try {
    if (!audio.ready) await audio.init();
    audio.resume();
  } catch (err) {
    showToast('⚠️ 无法启用声音：' + err.message);
  }
  started = true;
  input.attachShake().catch(() => {});
  $('start-overlay').hidden = true;
}

function onToggleSound() {
  audioOn = !audioOn;
  audio.setMuted(!audioOn);
  if (audioOn) audio.resume();
  setSoundButton();
}

async function onToggleCam() {
  if (camOn) { stopCam(); return; }
  setCamButton(true);
  try {
    await gesture.start();
    camOn = true;
  } catch (err) {
    camOn = false;
    setCamButton(false);
    const msg = err && err.name === 'NotAllowedError'
      ? '摄像头权限被拒绝，请允许后重试'
      : (err && err.name === 'NotFoundError' ? '未找到摄像头' : '手势启动失败，请检查网络');
    showToast('⚠️ ' + msg);
  }
}

function stopCam() {
  camOn = false;
  gesture.stop();
  setCamButton(false);
}

// 未捕获错误也要可见，避免「按钮点了没反应」却无从排查
window.addEventListener('error', (e) => {
  const m = e && e.message ? e.message : '';
  if (m) showToast('⚠️ ' + m);
});
window.addEventListener('unhandledrejection', (e) => {
  const m = (e && e.reason && e.reason.message) || (e && e.reason) || '';
  if (m) showToast('⚠️ ' + String(m));
});

// 启动：先多 CDN 加载 Three.js，成功后再初始化场景
(async () => {
  try {
    const THREE = await loadThree();
    setThree(THREE);
    init();
  } catch (err) {
    showFatal('3D 引擎(Three.js)加载失败：' + (err && err.message ? err.message : err) +
      '\n\n请检查网络，或换一个网络环境后点击「重试」。');
  }
})();
