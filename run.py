#!/usr/bin/env python3
"""Start Synnio Meeting Intelligence Studio in one command:

    python run.py

1. Creates/updates Python venv in server/.venv (if needed)
2. Installs lightweight backend packages from server/requirements.txt
3. Builds web/ into web/dist (if Node.js is available and dist is missing/stale)
4. Starts FastAPI server serving the web app, REST API, and /ws/meeting socket
   at http://localhost:8000 and opens the browser.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import venv
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SERVER = ROOT / "server"
WEB = ROOT / "web"
VENV = SERVER / ".venv"
VENV_PYTHON = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
REQUIREMENTS = SERVER / "requirements.txt"
DIST = WEB / "dist"


def say(msg: str) -> None:
    print(f"==> {msg}", flush=True)


def run(cmd: list[str], cwd: Path) -> None:
    subprocess.run(cmd, cwd=cwd, check=True)


def ensure_python() -> None:
    if not VENV_PYTHON.exists():
        say("Creating Python virtual environment in server/.venv")
        venv.create(VENV, with_pip=True)
    stamp = VENV / ".requirements.sha256"
    wanted = hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()
    if stamp.exists() and stamp.read_text().strip() == wanted:
        return
    say("Installing backend dependencies")
    run([str(VENV_PYTHON), "-m", "pip", "install", "--upgrade", "pip", "-q"], SERVER)
    run([str(VENV_PYTHON), "-m", "pip", "install", "-r", str(REQUIREMENTS)], SERVER)
    stamp.write_text(wanted)


def ensure_web(skip_build: bool) -> None:
    built = DIST / "index.html"
    if skip_build and built.exists():
        return
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm") or shutil.which("npm")
    if not npm:
        if built.exists():
            return
        print("ERROR: Node.js/npm is required to build the web app the first time.", file=sys.stderr)
        sys.exit(1)
    if not (WEB / "node_modules").exists():
        say("Installing frontend dependencies")
        run([npm, "install"], WEB)
    say("Building frontend bundle into web/dist")
    run([npm, "run", "build"], WEB)


def open_browser_when_ready(url: str) -> None:
    for _ in range(40):
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1):
                webbrowser.open(url)
                return
        except Exception:
            time.sleep(0.35)


def main() -> None:
    parser = argparse.ArgumentParser(description="Start Synnio Meeting Intelligence Studio")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--skip-build", action="store_true")
    parser.add_argument("--reload", action="store_true")
    args = parser.parse_args()

    ensure_python()
    ensure_web(args.skip_build)

    url = f"http://localhost:{args.port}"
    say(f"Starting Synnio at {url}")
    if not args.no_browser:
        threading.Thread(target=open_browser_when_ready, args=(url,), daemon=True).start()

    cmd = [
        str(VENV_PYTHON),
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        args.host,
        "--port",
        str(args.port),
    ]
    if args.reload:
        cmd.append("--reload")
    run(cmd, SERVER)


if __name__ == "__main__":
    main()
