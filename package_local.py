"""Package the portable project, excluding hosting metadata and runtime state."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
files = [
    ".gitattributes", ".gitignore", "README.md", "requirements.txt",
    "requirements-dev.txt", "server.py", "test_backend.py", "test.js",
    "package_local.py", "docs/example.svg", "docs/example.js",
    "docs/guide.md", "docs/architecture.md", "docs/benchmark-example.csv",
    "docs/screenshots/dashboard.jpg", "docs/screenshots/incident-review.jpg",
    "docs/screenshots/benchmarks.jpg",
    "dist/orders-example.csv", "dist/guard.svg", "dist/index.html",
]
for pattern in ("*.css", "*.js"):
    files.extend(p.relative_to(root).as_posix() for p in sorted((root / "dist").glob(pattern)))

with ZipFile(root / "dist/DataGuard-Local.zip", "w", compression=ZIP_DEFLATED) as archive:
    for name in files:
        data = (root / name).read_bytes()
        if name == "dist/index.html":
            # A standalone copy cannot link to the hosted download.
            data = data.replace(b"<html lang=en>", b'<html lang=en data-distribution="local">')
        archive.writestr("DataGuard/" + name, data)
