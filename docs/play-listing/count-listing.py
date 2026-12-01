#!/usr/bin/env python3
"""Verify Play Store listing character limits in listing.md."""
from pathlib import Path
import re
import sys

text = Path(__file__).with_name("listing.md").read_text(encoding="utf-8")

def extract(name: str) -> str:
    m = re.search(rf"<!--{name}-->\s*(.*?)\s*<!--/{name}-->", text, re.S)
    if not m:
        raise SystemExit(f"Missing {name} markers")
    return m.group(1).strip()

checks = [
    ("App name", extract("name"), 30),
    ("Short description", extract("short"), 80),
    ("Full description", extract("full"), 4000),
]
ok = True
for label, value, limit in checks:
    n = len(value)
    status = "OK" if n <= limit else "TOO LONG"
    if n > limit:
        ok = False
    print(f"{label}: {n} / {limit}  [{status}]")
sys.exit(0 if ok else 1)
