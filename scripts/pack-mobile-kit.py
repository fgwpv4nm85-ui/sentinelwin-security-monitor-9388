#!/usr/bin/env python3
"""Create a ZIP bundle of the customized SentinelWin Google Play & App Store build kit."""
import io
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DIR = os.path.join(ROOT, "public")

ICON_FILES = [
    "app-icon-1024.png",
    "pwa-512x512.png",
    "pwa-maskable-512x512.png",
    "pwa-192x192.png",
    "apple-touch-icon.png",
    "icon.svg",
]


def main():
    raw = sys.stdin.read()
    payload = json.loads(raw) if raw.strip() else {}
    files = payload.get("files", {})

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_path, content in files.items():
            # Strict path normalization to prevent traversal
            norm = os.path.normpath(rel_path).lstrip("/\\")
            if norm.startswith("..") or ".." in norm.split(os.sep):
                continue
            info = zipfile.ZipInfo(norm)
            if norm.endswith(".sh"):
                info.external_attr = 0o100755 << 16
            else:
                info.external_attr = 0o100644 << 16
            zf.writestr(info, str(content).encode("utf-8"))

        for icon in ICON_FILES:
            src = os.path.join(PUBLIC_DIR, icon)
            if os.path.isfile(src):
                zf.write(src, arcname=os.path.join("public", icon))

    sys.stdout.buffer.write(buf.getvalue())


if __name__ == "__main__":
    main()
