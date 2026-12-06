#!/usr/bin/env python3
"""Servidor HTTP local com fallback SPA para rotas como /cadastros/jogadores."""
import http.server
import ipaddress
import os
import posixpath
import socket
import socketserver
import sys
import urllib.error
import urllib.request
from urllib.parse import parse_qs, unquote, urlsplit

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8081
ROOT = os.path.dirname(os.path.abspath(__file__))
MAX_IMAGE_BYTES = 10 * 1024 * 1024


def is_safe_public_url(raw_url: str) -> bool:
    try:
        parsed = urlsplit(raw_url)
    except ValueError:
        return False
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.strip().lower()
    if host in ("localhost", "127.0.0.1", "::1") or host.endswith(".local"):
        return False
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except OSError:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
            return False
    return True


class SPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def handle_image_proxy(self, query: str):
        params = parse_qs(query)
        raw_url = (params.get("url") or [""])[0].strip()
        if not raw_url or not is_safe_public_url(raw_url):
            self.send_error(400, "URL de imagem invalida")
            return
        req = urllib.request.Request(
            raw_url,
            headers={
                "User-Agent": "Mozilla/5.0 (compatible; PublicoDesempenho/1.0)",
                "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
                if not ctype.startswith("image/"):
                    self.send_error(415, "Conteudo nao e uma imagem")
                    return
                body = resp.read(MAX_IMAGE_BYTES + 1)
                if len(body) > MAX_IMAGE_BYTES:
                    self.send_error(413, "Imagem muito grande")
                    return
        except (urllib.error.URLError, TimeoutError, ValueError):
            self.send_error(502, "Nao foi possivel baixar a imagem")
            return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, max-age=3600")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        split = urlsplit(self.path)
        path = unquote(split.path)
        if path == "/api/image-proxy":
            return self.handle_image_proxy(split.query)
        clean = posixpath.normpath(path).lstrip("/")
        full = os.path.join(ROOT, clean)
        if clean and os.path.isfile(full):
            return super().do_GET()
        # Fallback para index.html em rotas da aplicacao (ex.: /cadastros/jogadores)
        if not os.path.splitext(clean)[1]:
            self.path = "/index.html"
        return super().do_GET()

    def end_headers(self):
        if not self.path.startswith("/api/image-proxy"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), SPAHandler) as httpd:
        print(f"Publico & Desempenho rodando em http://localhost:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
