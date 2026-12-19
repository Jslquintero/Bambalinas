"""Prepare the next stable Windows release from the repository root."""

import json
import re
import subprocess
import sys
from pathlib import Path


def stable_version(value):
    if not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", value):
        raise ValueError(f"Expected a stable version, got {value!r}")
    return tuple(map(int, value.split(".")))


def check_release_notes(version):
    path = Path("shared/release-notes.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"{path} must contain a list of versions")
    entry = next((item for item in data if isinstance(item, dict) and item.get("version") == version), None)
    if entry is None:
        raise ValueError(f"Missing release notes for {version} in {path}")
    groups = entry.get("groups")
    if not isinstance(groups, list) or not groups:
        raise ValueError(f"Release notes for {version} need at least one group")
    for group in groups:
        if not isinstance(group, dict) or group.get("kind") not in ("new", "improved", "fixed"):
            raise ValueError(f"Unknown release note group in {version}: {group!r}")
        items = group.get("items")
        if not isinstance(items, list) or not items or any(not isinstance(item, str) or not item.strip() for item in items):
            raise ValueError(f"Release note group {group.get('kind')} in {version} needs text items")


def parse_args(argv):
    if not argv:
        return None
    if len(argv) == 2 and argv[0] == "--reuse-tag":
        return argv[1]
    raise ValueError(f"Unsupported arguments: {argv!r}")


def main():
    reuse_tag = parse_args(sys.argv[1:])
    package = Path("package.json")
    current = stable_version(json.loads(package.read_bytes())["version"])
    tags = subprocess.check_output(["git", "tag", "--list"], text=True).splitlines()
    release_tags = [tag for tag in tags if re.fullmatch(r"v\d+\.\d+\.\d+", tag)]
    latest = max(stable_version(tag[1:]) for tag in release_tags)
    if current < latest:
        raise ValueError("The project version is behind the latest release tag")
    if reuse_tag is not None:
        if reuse_tag not in release_tags or stable_version(reuse_tag[1:]) != current:
            raise ValueError(f"Cannot reuse {reuse_tag}: it must exist and match the package.json version")
        target = current
    else:
        target = current if current > latest else (current[0], current[1], current[2] + 1)
    version = ".".join(map(str, target))
    check_release_notes(version)
    lock = Path("package-lock.json")
    for path in (package, lock):
        data = json.loads(path.read_bytes())
        data["version"] = version
        if path == lock:
            data["packages"][""]["version"] = version
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for path in (Path("src-tauri/Cargo.toml"), Path("src-tauri/Cargo.lock")):
        content, count = re.subn(
            r'(?m)^(name = "bambalinas"\nversion = ")[^"]+(")$',
            lambda match: match[1] + version + match[2],
            path.read_text(encoding="utf-8"),
        )
        if count != 1:
            raise ValueError(f"Expected one bambalinas package in {path}")
        path.write_text(content, encoding="utf-8")
    print(version)


if __name__ == "__main__":
    main()
