// input.js — 鼠标拖拽 / 触摸搓动 / 摇一摇 输入。
// 统一用 Pointer Events：单指(或左键)=搓动，双指(或右键)=旋转视角，滚轮/捏合=缩放。

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class InputController {
  constructor(canvas, { onOrbit, onZoom } = {}) {
    this.canvas = canvas;
    this.onOrbit = onOrbit || (() => {});
    this.onZoom = onZoom || (() => {});

    this._pointers = new Map();
    this._orbitId = null;
    this._pinchMid = null;
    this._pinchDist = 0;

    this._vx = 0;
    this._vy = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._lastT = performance.now();

    this._shake = 0;
    this._motionBound = false;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onContext = this._onContext.bind(this);
    this._onMotion = this._onMotion.bind(this);

    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this._onContext);
  }

  _onPointerDown(e) {
    // 右键：旋转视角
    if (e.pointerType === 'mouse' && e.button === 2) {
      this._orbitId = e.pointerId;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._pointers.size === 1) {
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._lastT = performance.now();
      this._vx = 0;
      this._vy = 0;
    }
  }

  _onPointerMove(e) {
    if (e.pointerId === this._orbitId) {
      this.onOrbit(e.movementX || 0, e.movementY || 0);
      return;
    }
    if (!this._pointers.has(e.pointerId)) return;
    const p = this._pointers.get(e.pointerId);
    p.x = e.clientX;
    p.y = e.clientY;

    if (this._pointers.size === 1) {
      const now = performance.now();
      const dt = Math.max(1e-3, (now - this._lastT) / 1000);
      const ivx = (e.clientX - this._lastX) / dt;
      const ivy = (e.clientY - this._lastY) / dt;
      this._vx += (ivx - this._vx) * 0.5;
      this._vy += (ivy - this._vy) * 0.5;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this._lastT = now;
    } else if (this._pointers.size === 2) {
      const [a, b] = [...this._pointers.values()];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (this._pinchMid) {
        this.onOrbit(mx - this._pinchMid.x, my - this._pinchMid.y);
        if (this._pinchDist > 0) this.onZoom((this._pinchDist - dist) / 320);
      }
      this._pinchMid = { x: mx, y: my };
      this._pinchDist = dist;
    }
  }

  _onPointerUp(e) {
    if (e.pointerId === this._orbitId) {
      this._orbitId = null;
      return;
    }
    if (this._pointers.has(e.pointerId)) this._pointers.delete(e.pointerId);
    if (this._pointers.size < 2) {
      this._pinchMid = null;
      this._pinchDist = 0;
    }
  }

  _onWheel(e) {
    e.preventDefault();
    this.onZoom(e.deltaY > 0 ? -0.09 : 0.09);
  }

  _onContext(e) {
    e.preventDefault();
  }

  // 搓动速度(-1..1)：由指针速度归一化，松手后自然衰减
  rubVelocity(dt) {
    const decay = Math.max(0, 1 - 6 * dt);
    this._vx *= decay;
    this._vy *= decay;
    if (Math.abs(this._vx) < 8) this._vx = 0;
    if (Math.abs(this._vy) < 8) this._vy = 0;
    const dominant = Math.abs(this._vx) >= Math.abs(this._vy) ? this._vx : this._vy;
    if (Math.abs(dominant) < 12) return 0;
    return clamp(dominant / 900, -1, 1);
  }

  // 摇一摇冲量(0..~1.3)，随帧衰减
  shake(dt) {
    this._shake *= Math.max(0, 1 - 1.6 * dt);
    return this._shake;
  }

  _onMotion(e) {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a) return;
    const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    const dev = Math.abs(mag - 9.81);
    if (dev > 7) {
      const kick = Math.min(1, dev / 36);
      this._shake = Math.min(1.3, this._shake + kick);
    }
  }

  // 在用户手势内调用(满足 iOS 13+ 权限要求)
  async attachShake() {
    if (this._motionBound) return;
    const DME = window.DeviceMotionEvent;
    if (!DME) return;
    if (typeof DME.requestPermission === 'function') {
      try {
        const res = await DME.requestPermission();
        if (res !== 'granted') return;
      } catch (_) {
        return;
      }
    }
    window.addEventListener('devicemotion', this._onMotion, { passive: true });
    this._motionBound = true;
  }
}
