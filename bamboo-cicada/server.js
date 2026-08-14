// server.js — 零依赖静态服务器(本地运行，摄像头/手势需要 http://localhost 环境)。
// 运行：node server.js   或 Windows 直接双击 start.bat(会自动打开浏览器)。
// 特性：端口被占用时自动递增重试；启动后自动打开浏览器(可用环境变量 NO_OPEN=1 关闭)。

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const HOST = '127.0.0.1';
const BASE_PORT = Number(process.env.PORT) || 8080;
const MAX_TRIES = 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.ico': 'image/x-icon',
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    const file = resolve(ROOT, '.' + path);
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

function autoOpen(url) {
  if (process.env.NO_OPEN) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
    } else {
      spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
    }
  } catch (_) { /* 忽略打开浏览器的失败 */ }
}

let currentPort = BASE_PORT;

function listen(port) {
  currentPort = port;
  server.listen(port, HOST, () => {
    const url = `http://127.0.0.1:${port}`;
    console.log('🎋 竹知了 已启动：' + url);
    console.log('   (等价地址：http://localhost:' + port + ')');
    console.log('   保持本窗口开启；关闭本窗口即停止服务。');
    autoOpen(url);
  });
}

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && currentPort < BASE_PORT + MAX_TRIES) {
    console.log(`端口 ${currentPort} 被占用，改试 ${currentPort + 1}…`);
    listen(currentPort + 1);
  } else {
    console.error('启动失败：' + e.message);
    process.exit(1);
  }
});

listen(BASE_PORT);
