// scene.js — Three.js 场景：立体竹质竹知了 + 残影/运动模糊 + 可旋转视角。
// 所有贴图均为 Canvas 程序化生成(竹材纹理)，无外部图片资源。

// THREE 由 three-loader 动态注入(setThree)，避免静态 import 在 CDN 不可达时直接整页失败。
let THREE = null;
export function setThree(mod) { THREE = mod; }

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------- 程序化纹理 ----------
function makeBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#efd9a0');
  grad.addColorStop(0.5, '#e3c37e');
  grad.addColorStop(1, '#d4af62');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 256;
    const a = 0.04 + Math.random() * 0.09;
    g.strokeStyle = `rgba(148,112,48,${a})`;
    g.lineWidth = 0.6 + Math.random() * 1.4;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(85, y + (Math.random() * 8 - 4), 170, y + (Math.random() * 8 - 4), 256, y);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const y = Math.random() * 256;
    const a = 0.06 + Math.random() * 0.06;
    g.strokeStyle = `rgba(118,88,38,${a})`;
    g.lineWidth = 1.4 + Math.random() * 2;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(85, y + (Math.random() * 16 - 8), 170, y + (Math.random() * 16 - 8), 256, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeStickTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#e9cb8d');
  grad.addColorStop(0.5, '#d9b672');
  grad.addColorStop(1, '#cbab63');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 128;
    const a = 0.03 + Math.random() * 0.05;
    g.strokeStyle = `rgba(140,105,45,${a})`;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (Math.random() * 4 - 2), 512);
    g.stroke();
  }
  [0.14, 0.38, 0.62, 0.86].forEach((n) => {
    const y = n * 512;
    const band = g.createLinearGradient(0, y - 9, 0, y + 9);
    band.addColorStop(0, 'rgba(118,86,36,0)');
    band.addColorStop(0.5, 'rgba(118,86,36,0.55)');
    band.addColorStop(1, 'rgba(118,86,36,0)');
    g.fillStyle = band;
    g.fillRect(0, y - 9, 128, 18);
    g.fillStyle = 'rgba(255,242,204,0.28)';
    g.fillRect(0, y + 8, 128, 2);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 20, 128, 128, 180);
  grad.addColorStop(0, '#4a3824');
  grad.addColorStop(0.55, '#2f2418');
  grad.addColorStop(1, '#14100b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBackgroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 240, 30, 256, 256, 430);
  grad.addColorStop(0, '#4c3a24');
  grad.addColorStop(0.5, '#2e2318');
  grad.addColorStop(1, '#14100b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDiscTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,224,160,0)');
  grad.addColorStop(0.55, 'rgba(255,216,150,0.10)');
  grad.addColorStop(0.82, 'rgba(255,206,130,0.42)');
  grad.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBladeShape() {
  const L = 0.7, W = 0.21, r = 0.16;
  const s = new THREE.Shape();
  const x0 = -L + r, x1 = L - r, y0 = -W + r, y1 = W - r;
  s.moveTo(x0, -W);
  s.lineTo(x1, -W);
  s.quadraticCurveTo(L, -W, L, y0);
  s.lineTo(L, y1);
  s.quadraticCurveTo(L, W, x1, W);
  s.lineTo(x0, W);
  s.quadraticCurveTo(-L, W, -L, y1);
  s.lineTo(-L, y0);
  s.quadraticCurveTo(-L, -W, x0, -W);
  return s;
}

export class CicadaScene {
  constructor(container) {
    this.container = container;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.rotor = null;      // 转子组(位于叶片高度)
    this.blade = null;      // 实体竹片
    this.ghosts = [];       // 残影竹片
    this.blurDisc = null;
    this.blurDiscMat = null;

    // 视角轨道状态
    this.target = null; // 在 init() 中创建(此时 THREE 已注入)
    this.distance = 7.0;
    this.azimuth = 0.7;
    this.elevation = 0.6;
    this._time = 0;
  }

  init() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = makeBackgroundTexture();

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 60);
    this.target = new THREE.Vector3(0, 0.9, 0);

    // 灯光(暖色)
    const hemi = new THREE.HemisphereLight(0xfff3de, 0x33261a, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe9c0, 2.7);
    key.position.set(5, 8, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -2;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 4;
    this.scene.add(key);

    const rim = new THREE.PointLight(0xffb066, 18, 24);
    rim.position.set(-4, 3.6, -3);
    this.scene.add(rim);

    // 地面(桌面)
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(10, 64),
      new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 0.95, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.05;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this._buildCicada();
    this.updateCamera();
  }

  _buildCicada() {
    const bladeGeo = new THREE.ExtrudeGeometry(makeBladeShape(), {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      steps: 1,
    });
    bladeGeo.center();
    bladeGeo.computeVertexNormals();

    const bladeMat = new THREE.MeshStandardMaterial({
      map: makeBladeTexture(),
      roughness: 0.52,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    // 竹签(把手/轴)
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.045, 3.4, 32),
      new THREE.MeshStandardMaterial({ map: makeStickTexture(), roughness: 0.58, metalness: 0.05 })
    );
    stick.position.y = 0.65;
    stick.castShadow = true;
    stick.receiveShadow = true;
    this.scene.add(stick);

    // 转子组位于叶片高度(靠近竹签顶端)
    const bladeY = 1.95;
    this.rotor = new THREE.Group();
    this.rotor.position.y = bladeY;
    this.scene.add(this.rotor);

    // 实体竹片
    this.blade = new THREE.Mesh(bladeGeo, bladeMat);
    this.blade.rotation.order = 'YXZ'; // 先绕 X 放平，再绕 Y 水平旋转(避免 XYZ 顺序导致的竖转)
    this.blade.rotation.x = Math.PI / 2;
    this.blade.castShadow = true;
    this.rotor.add(this.blade);

    // 残影竹片(共享几何)
    const ghostCount = 6;
    for (let i = 0; i < ghostCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe8c887,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const ghost = new THREE.Mesh(bladeGeo, mat);
      ghost.rotation.order = 'YXZ';
      ghost.rotation.x = Math.PI / 2;
      ghost.visible = false;
      this.rotor.add(ghost);
      this.ghosts.push(ghost);
    }

    // 高速时的半透明模糊圆盘
    this.blurDiscMat = new THREE.MeshBasicMaterial({
      map: makeDiscTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.blurDisc = new THREE.Mesh(new THREE.CircleGeometry(0.72, 64), this.blurDiscMat);
    this.blurDisc.rotation.x = -Math.PI / 2;
    this.blurDisc.visible = false;
    this.rotor.add(this.blurDisc);
  }

  // 每帧同步转速/角度
  setState(omega, theta, dt) {
    this._time += dt;
    const w = Math.abs(omega);
    const speed = clamp01(w / 320);

    this.blade.rotation.y = theta;

    // 残影：角度滞后 + 透明度随转速上升
    const spread = 0.22 + 0.6 * speed;
    this.ghosts.forEach((g, i) => {
      const k = i + 1;
      g.rotation.y = theta - k * spread;
      const o = 0.17 * speed * (1 - i / this.ghosts.length);
      g.material.opacity = o;
      g.visible = o > 0.025;
    });

    // 模糊圆盘：仅高速时显现
    const discO = 0.36 * clamp01((w - 230) / 330);
    this.blurDiscMat.opacity = discO;
    this.blurDisc.visible = discO > 0.012;

    // 高速轻微抖动(真实竹片会颤)
    const wobble = 0.018 * speed * Math.sin(this._time * 55) * clamp01(w / 500);
    this.rotor.rotation.z = wobble;
    this.rotor.rotation.x = 0.012 * speed * Math.sin(this._time * 43);
  }

  updateCamera() {
    const { azimuth, elevation, distance, target } = this;
    const x = target.x + distance * Math.cos(elevation) * Math.sin(azimuth);
    const y = target.y + distance * Math.sin(elevation);
    const z = target.z + distance * Math.cos(elevation) * Math.cos(azimuth);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target);
  }

  orbit(dx, dy) {
    this.azimuth -= dx * 0.0052;
    this.elevation += dy * 0.0052;
    this.elevation = Math.max(-0.06, Math.min(1.35, this.elevation));
    this.updateCamera();
  }

  dolly(delta) {
    this.distance = Math.max(3.2, Math.min(14, this.distance * (1 + delta)));
    this.updateCamera();
  }

  resetView() {
    this.azimuth = 0.7;
    this.elevation = 0.6;
    this.distance = 7.0;
    this.updateCamera();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
