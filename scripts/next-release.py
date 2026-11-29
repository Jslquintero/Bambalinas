"""Prepare the next stable Windows release from the repository root."""

import json
import re
import subprocess
from pathlib import Path


def stable_version(value):
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", value):
        raise ValueError(f"Expected a stable version, got {value!r}")
    return tuple(map(int, value.split(".")))


def main():
    package = Path("package.json")
    current = stable_version(json.loads(package.read_bytes())["version"])
    tags = subprocess.check_output(["git", "tag", "--list"], text=True).splitlines()
    latest = max(stable_version(tag[1:]) for tag in tags if re.fullmatch(r"v\d+\.\d+\.\d+", tag))
    if current < latest:
        raise ValueError("The project version is behind the latest release tag")
    target = current if current > latest else (current[0], current[1], current[2] + 1)
    version = ".".join(map(str, target))
    lock = Path("package-lock.json")
    for path in (package, lock):
        data = json.loads(path.read_bytes())
        data["version"] = version
        if path == lock:
            data["packages"][""]["version"] = version
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for path in (Path("src-tauri/Cargo.toml"), Path("src-tauri/Cargo.lock")):
        content, count = re.subn(
            r'(?m)^(name = "stream-buddy"\nversion = ")[^"]+(")$',
            lambda match: match[1] + version + match[2],
            path.read_text(encoding="utf-8"),
        )
        if count != 1:
            raise ValueError(f"Expected one stream-buddy package in {path}")
        path.write_text(content, encoding="utf-8")
    print(version)


if __name__ == "__main__":
    main()
