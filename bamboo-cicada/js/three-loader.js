// three-loader.js — 多 CDN 回退加载 Three.js(国内网络 jsdelivr 常不可达，
// 依次尝试 npmmirror(阿里镜像) → unpkg → jsdelivr)，避免因单点 CDN 失败导致整页无响应。

const SOURCES = [
  'https://registry.npmmirror.com/three/0.160.0/files/build/three.module.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
];

const TIMEOUT_MS = 12000;

let cached = null;

function importWithTimeout(url) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('超时')), TIMEOUT_MS);
    import(url).then(
      (mod) => { clearTimeout(timer); resolve(mod); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

export async function loadThree() {
  if (cached) return cached;
  const errors = [];
  for (const url of SOURCES) {
    try {
      const mod = await importWithTimeout(url);
      if (mod && typeof mod.WebGLRenderer === 'function') {
        cached = mod;
        return mod;
      }
      errors.push(url + '（缺少 WebGLRenderer 导出）');
    } catch (e) {
      errors.push(url + '（' + (e && e.message ? e.message : e) + '）');
    }
  }
  throw new Error('Three.js 从所有源加载失败：' + errors.join('；'));
}
