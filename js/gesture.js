// gesture.js — MediaPipe Hands 手势识别：手掌来回搓动驱动竹片旋转。
// 模型库按需懒加载(网络不可用时不阻塞主玩法)，摄像头失败时优雅降级。

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
// 多 CDN 回退(国内网络 jsdelivr 常不可达)，库与 wasm 用同一来源配对
const CDN_BASES = [
  'https://registry.npmmirror.com/@mediapipe/tasks-vision/0.10.14/files',
  'https://unpkg.com/@mediapipe/tasks-vision@0.10.14',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
];

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class GestureController {
  constructor({ video, canvas, onStatus }) {
    this.video = video;
    this.canvas = canvas;
    this.onStatus = onStatus || (() => {});
    this.landmarker = null;
    this.running = false;
    this.drive = 0;
    this._stream = null;
    this._px = null;
    this._pvx = 0;
    this._lastT = 0;
    this._lastVideoTime = -1;
    this._raf = 0;
    this._rubActive = false;
  }

  get active() { return this.running; }

  // 搓动速度(-1..1)
  rubVelocity() { return this.drive; }

  async start() {
    if (this.running) return;
    try {
      this.onStatus('加载手势模型…');
      const { vision, wasmBase } = await this._loadVision();

      const visionFs = await vision.FilesetResolver.forVisionTasks(wasmBase + '/wasm');
      let landmarker;
      try {
        landmarker = await vision.HandLandmarker.createFromOptions(visionFs, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      } catch (_) {
        landmarker = await vision.HandLandmarker.createFromOptions(visionFs, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
        });
      }
      this.landmarker = landmarker;

      this.onStatus('请求摄像头…');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false,
      });
      this._stream = stream;
      this.video.srcObject = stream;
      await this.video.play();

      this.running = true;
      this.onStatus('手势就绪 · 手掌来回搓动');
      this._loop();
    } catch (err) {
      this.running = false;
      this.landmarker = null;
      throw err;
    }
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    if (this._stream) {
      this._stream.getTracks().forEach((t) => t.stop());
      this._stream = null;
    }
    if (this.video.srcObject) this.video.srcObject = null;
    if (this.landmarker) { try { this.landmarker.close(); } catch (_) {} this.landmarker = null; }
    this.drive = 0;
    const ctx = this.canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  async _loadVision() {
    if (window.FilesetResolver && window.HandLandmarker) {
      return {
        vision: { FilesetResolver: window.FilesetResolver, HandLandmarker: window.HandLandmarker },
        wasmBase: CDN_BASES[CDN_BASES.length - 1],
      };
    }
    for (const base of CDN_BASES) {
      for (const name of ['vision_bundle.mjs', 'vision_bundle.js']) {
        try {
          const m = await import(base + '/' + name);
          if (m && m.FilesetResolver && m.HandLandmarker) return { vision: m, wasmBase: base };
        } catch (_) { /* 尝试下一个 */ }
      }
    }
    throw new Error('手势模型库加载失败(检查网络)');
  }

  _loop = () => {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._loop);
    const v = this.video;
    if (v.readyState < 2) return;
    if (v.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = v.currentTime;
    let results;
    try {
      results = this.landmarker.detectForVideo(v, performance.now());
    } catch (_) {
      return;
    }
    this._process(results);
  };

  _palmCenter(hand) {
    const idx = [0, 5, 9, 13, 17];
    let x = 0, y = 0;
    for (const i of idx) { x += hand[i].x; y += hand[i].y; }
    return { x: x / idx.length, y: y / idx.length };
  }

  _process(results) {
    const hands = results.landmarks || [];
    const now = performance.now();
    this._draw(hands);

    if (hands.length === 0) {
      this.drive = 0;
      this._px = null;
      this._pvx = 0;
      this._rubActive = false;
      return;
    }

    const wrist = hands[0][0];
    const x = wrist.x;
    const dt = (now - this._lastT) / 1000;
    this._lastT = now;

    if (this._px !== null && dt > 0 && dt < 0.2) {
      const ivx = (x - this._px) / dt;
      this._pvx += (ivx - this._pvx) * 0.4;
    }
    this._px = x;

    // 双手靠近(合十搓动) → 增益
    let boost = 1;
    if (hands.length >= 2) {
      const p1 = this._palmCenter(hands[0]);
      const p2 = this._palmCenter(hands[1]);
      if (Math.hypot(p1.x - p2.x, p1.y - p2.y) < 0.24) boost = 1.8;
    }

    const speed = Math.abs(this._pvx);
    let drive = clamp(this._pvx * 1.2, -1, 1) * boost;
    if (speed < 0.05) drive = 0;
    this.drive = drive;
    this._rubActive = Math.abs(drive) > 0.18;
  }

  _draw(hands) {
    const cv = this.canvas;
    const ctx = cv.getContext('2d');
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    if (!vw || !vh) return;
    if (cv.width !== vw) { cv.width = vw; cv.height = vh; }
    ctx.clearRect(0, 0, vw, vh);
    for (const h of hands) {
      ctx.fillStyle = this._rubActive ? 'rgba(255,206,110,0.95)' : 'rgba(160,230,180,0.85)';
      for (const p of h) {
        ctx.beginPath();
        ctx.arc(p.x * vw, p.y * vh, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const pc = this._palmCenter(h);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(pc.x * vw, pc.y * vh, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,106,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pc.x * vw, pc.y * vh, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
