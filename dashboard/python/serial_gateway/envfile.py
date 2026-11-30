from __future__ import annotations

import os
from pathlib import Path


def load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip("'").strip('"')
        if key and key not in os.environ:
            os.environ[key] = value


def load_gateway_env() -> None:
    here = Path(__file__).resolve()
    python_dir = here.parents[1]
    repo_root = here.parents[3]
    load_env_file(python_dir / ".env")
    load_env_file(repo_root / ".env.telegram")
