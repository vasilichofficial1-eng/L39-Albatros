"""Перечисляет только файлы, которые используются приложением при чтении без сети."""
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
allowed = {
    "assets": {".bin", ".webp", ".png", ".svg", ".woff2"},
    "books": {".pdf"} | {f".part{i:02}" for i in range(100)},
    "data": {".json"},
    "lib": {".js", ".wasm"},
}
files = {"index.html", "style.css", "aero.css", "district.css", "manifest.webmanifest", "files.json"}
files.update(p.name for p in root.glob("*.js") if p.name != "sw.js")
for folder, extensions in allowed.items():
    for path in (root / folder).rglob("*"):
        if path.is_file() and path.suffix in extensions:
            files.add(path.relative_to(root).as_posix())
script = (root / "sw.js").read_text(encoding="utf-8")
version = re.search(r"REVISION='([^']+)'", script)[1]
manifest = {"revision": version, "files": sorted(files)}
(root / "files.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"{version} · {len(files)} файлов")

