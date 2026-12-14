#!/usr/bin/python3
"""从本机 Wi-Fi 提供单文件版。不会将整个仓库开放给局域网。"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from subprocess import run
from urllib.parse import urlsplit
import errno

root = Path(__file__).resolve().parent
game = root / 'CloudPop-Isles.html'
demo = root / 'dist' / 'toys.html'
if not demo.is_file():
    demo = root.parent / 'CloudPop-Concepts' / '棋盘方案' / '道具演示.html'
pages = {'/': game, '/index.html': game, '/toys.html': demo}


class GamePage(BaseHTTPRequestHandler):
    def do_GET(self):
        path = pages.get(urlsplit(self.path).path)
        if not path or not path.is_file():
            self.send_error(404)
            return
        data = path.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache')
        self.end_headers()
        self.wfile.write(data)


for interface in ('en0', 'en1'):
    address = run(['/usr/sbin/ipconfig', 'getifaddr', interface], capture_output=True, text=True).stdout.strip()
    if address:
        break
else:
    raise SystemExit('请先将 Mac 和手机连接到同一个 Wi-Fi。')

url = f'http://{address}:4173/'
try:
    server = ThreadingHTTPServer((address, 4173), GamePage)
except OSError as error:
    if error.errno == errno.EADDRINUSE:
        raise SystemExit(f'端口已使用。如果已启动游戏，请直接打开 {url}')
    raise

print(f'口袋玩具铺 · 请在同一 Wi-Fi 下用手机打开 {url}', flush=True)
print('请保持 Mac 唤醒。按 Control+C 停止试玩服务。', flush=True)
with server:
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
