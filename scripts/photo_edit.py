#!/usr/bin/env python3
"""Убирает звёзды с погон клонированием соседней ткани."""
import subprocess, sys
from pathlib import Path

ROOT = Path.home() / "Work/tsar-gory/assets/portraits"
WORK = ROOT / "work"
WORK.mkdir(exist_ok=True)

# исходник -> список (x, y, dx, dy): звезда и смещение до чистой ткани
JOBS = {
    "anichkov": [
        (122, 1057, 62, -8),
        (250, 1025, -62, 34),
    ],
}

SIZE = 62


def run(args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL)


def erase(src: Path, out: Path, stars):
    # маска: мягкий овал
    mask = WORK / "m_soft.png"
    run(["convert", "-size", f"{SIZE}x{SIZE}", "radial-gradient:white-black",
         "-blur", "0x2", str(mask)])

    work = src
    for i, (x, y, dx, dy) in enumerate(stars):
        patch = WORK / f"src_{i}.png"
        star = WORK / f"star_{i}.png"
        # чистая ткань рядом
        run(["convert", str(work), "-crop", f"{SIZE}x{SIZE}+{x - SIZE // 2 + dx}+{y - SIZE // 2 + dy}", "+repage", str(patch)])
        run(["convert", str(patch), str(mask), "-alpha", "off", "-compose", "copy_opacity", "-composite", "-blur", "0x1", str(star)])
        nxt = WORK / f"step_{i}.png"
        run(["convert", str(work), str(star), "-geometry", f"+{x - SIZE // 2}+{y - SIZE // 2}", "-compose", "over", "-composite", str(nxt)])
        work = nxt

    run(["convert", str(work), "-quality", "88", "-strip", str(out)])


if __name__ == "__main__":
    for name, stars in JOBS.items():
        src = ROOT / f"{name}.jpg"
        out = ROOT / f"{name}_error.jpg"
        erase(src, out, stars)
        print("готово:", out)
