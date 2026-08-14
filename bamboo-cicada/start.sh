#!/usr/bin/env bash
# macOS / Linux 启动脚本
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js，请先安装后重试。"
  exit 1
fi
node server.js
