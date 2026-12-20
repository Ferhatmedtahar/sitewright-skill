#!/usr/bin/env python3
"""Package the skill as a zip for upload (e.g. Claude skills, Agent Skills).

  python3 tools/package_skill.py

Writes dist/sitewright.zip with the skill folder at its root (sitewright/SKILL.md,
sitewright/references/...), without node_modules, build output, evals results or
OS junk, then checks that every guide and script SKILL.md names is in the zip.
"""
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKILL = os.path.join(ROOT, "skills", "sitewright")
DIST = os.path.join(ROOT, "dist")
SKIP_DIRS = {"node_modules", "dist", "coverage", ".vite", "__pycache__", "results", ".DS_Store"}
SKIP_FILES = {".DS_Store", ".env", ".env.local"}
SKIP_REL_PREFIXES = {"evals/results"}
SKIP_SUFFIXES = (".pyc", ".log")


def package():
    if not os.path.isdir(SKILL):
        sys.exit(f"Skill directory not found: {SKILL}")
    os.makedirs(DIST, exist_ok=True)
    out = os.path.join(DIST, "sitewright.zip")
    count = 0
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for dirpath, dirnames, filenames in os.walk(SKILL):
            rel_dir = os.path.relpath(dirpath, SKILL).replace(os.sep, "/")
            dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
            if rel_dir != "." and any((rel_dir == p or rel_dir.startswith(p + "/")) for p in SKIP_REL_PREFIXES):
                dirnames[:] = []
                continue
            for fn in sorted(filenames):
                if fn in SKIP_FILES or fn.endswith(SKIP_SUFFIXES):
                    continue
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, os.path.dirname(SKILL)).replace(os.sep, "/")
                z.write(full, rel)
                count += 1
    size_kb = os.path.getsize(out) / 1024
    print(f"Wrote {out} ({count} files, {size_kb:.0f} KB)")
    check(out)


def check(out):
    """Every references/, scripts/ and assets/ file SKILL.md names must be in the zip."""
    with open(os.path.join(SKILL, "SKILL.md"), encoding="utf-8") as f:
        skill_md = f.read()
    named = set(re.findall(r"`((?:references|scripts|assets)/[\w./-]+\.(?:md|mjs|css|ts))`", skill_md))
    with zipfile.ZipFile(out) as z:
        names = set(z.namelist())
    top = os.path.basename(SKILL)
    missing = sorted(p for p in named if f"{top}/{p}" not in names)
    if f"{top}/SKILL.md" not in names:
        missing.insert(0, "SKILL.md")
    if missing:
        sys.exit("Missing from the zip: " + ", ".join(missing))
    print(f"Checked: SKILL.md and the {len(named)} file(s) it names are in the zip under {top}/")


if __name__ == "__main__":
    package()
