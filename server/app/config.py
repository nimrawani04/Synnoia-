"""Application configuration loaded from environment / .env (all optional)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.getenv("SYNNIO_DATA_DIR", ROOT_DIR / "data"))
WEB_DIST_DIR = ROOT_DIR / "web" / "dist"


def _clean_env(name: str, default: str = "") -> str:
    val = os.getenv(name, default).strip()
    if val.startswith("your-"):
        return ""
    return val


def _load_dotenv() -> None:
    env_file = ROOT_DIR / ".env"
    if not env_file.exists():
        return
    for raw in env_file.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


_load_dotenv()


@dataclass(frozen=True)
class Settings:
    data_dir: Path = DATA_DIR
    db_path: Path = DATA_DIR / "synnio.db"
    web_dist_dir: Path = WEB_DIST_DIR
    gemini_api_key: str = _clean_env("GEMINI_API_KEY")
    gemini_model: str = _clean_env("GEMINI_MODEL", "gemini-2.0-flash")
    llm_timeout_s: float = float(os.getenv("LLM_TIMEOUT_S", "4.0"))
    sarvam_api_key: str = _clean_env("SARVAM_API_KEY")
    whisper_model: str = _clean_env("WHISPER_MODEL", "small")
    speaker_threshold: float = float(os.getenv("SPEAKER_THRESHOLD", "0.70"))
    turn_pause_s: float = float(os.getenv("TURN_PAUSE_S", "0.55"))
    # 0 = unlimited speakers (supports large classrooms, town halls, etc.)
    max_speakers: int = int(os.getenv("MAX_SPEAKERS", "0"))


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
