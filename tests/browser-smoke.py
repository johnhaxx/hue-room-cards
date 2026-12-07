"""Run the bundle against synthetic HA state in an isolated Firefox profile."""
import http.server
import sys
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
result = {}
done = threading.Event()

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_POST(self):
        if self.path != '/result':
            self.send_error(404)
            return
        result.update(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(200)
        self.end_headers()
        done.set()

    def log_message(self, format, *args):
        pass

browser = shutil.which('firefox')
if not browser:
    raise SystemExit('Firefox is required')
with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, tempfile.TemporaryDirectory() as profile:
    reduced = "--reduced-motion" in sys.argv
    (Path(profile) / "user.js").write_text(f'user_pref("ui.prefersReducedMotion", {int(reduced)});\n')
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f'http://127.0.0.1:{server.server_port}/tests/browser-smoke.html?reduced={int(reduced)}'
    with tempfile.TemporaryFile() as log:
        process = subprocess.Popen([browser, '--headless', '--no-remote', '--profile', profile, url],
                                   stdout=log, stderr=log, start_new_session=True)
        try:
            if not done.wait(90):
                log.seek(0)
                print(log.read().decode(errors='replace')[-2000:])
                raise SystemExit('Browser smoke test timed out')
            print(json.dumps(result, indent=2))
        finally:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait()
            server.shutdown()
if not result.get('ok'):
    raise SystemExit(1)
