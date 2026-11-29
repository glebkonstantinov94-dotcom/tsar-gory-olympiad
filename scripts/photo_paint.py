#!/usr/bin/env python3
"""Убирает звёзды с погон: закрашивает их мягким пятном цвета ткани (оверлей)."""
import subprocess
from pathlib import Path

ROOT = Path.home() / "Work/tsar-gory/assets/portraits"
WORK = ROOT / "work"
WORK.mkdir(exist_ok=True)


def color_at(img: Path, x: int, y: int, s: int = 26) -> str:
    out = subprocess.run(
        ["convert", str(img), "-crop", f"{s}x{s}+{x - s // 2}+{y - s // 2}", "+repage",
         "-resize", "1x1!", "-format", "%[hex:p{0,0}]", "info:"],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return "#" + out[:6]


def wipe(src: Path, out: Path, spots):
    cur = src
    for i, (x, y, sx, sy) in enumerate(spots):
        col = color_at(src, sx, sy)
        nxt = WORK / f"w_{i}.png"
        subprocess.run([
            "convert", str(cur),
            "(", "-size", "1200x1720", "xc:none",
            "-fill", col, "-stroke", "none",
            "-draw", f"ellipse {x},{y} 42,26 0,360",
            "-blur", "0x10", ")",
            "-compose", "over", "-composite",
            str(nxt),
        ], check=True)
        cur = nxt
    subprocess.run(["convert", str(cur), "-quality", "88", "-strip", str(out)], check=True)


if __name__ == "__main__":
    wipe(ROOT / "anichkov.jpg", ROOT / "anichkov_error.jpg", [
        # звезда -> точка забора цвета (чистая ткань рядом)
        (122, 1012, 122, 1060),
        (235, 988, 250, 1035),
        (975, 975, 990, 1025),
        (1095, 1015, 1105, 1060),
    ])
    print("готово")
