#!/usr/bin/env python3
"""Build kb/about.json for the "Ask my Agent" chatbot.

Reads kb/source/*.md, splits each file into sections at "## " headings and
writes one chunk per section (long sections are split further). The browser
computes embeddings for these chunks itself, so this script has no
dependencies beyond the Python standard library.

    python3 scripts/build_kb.py
"""
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "kb" / "source"
OUT = ROOT / "kb" / "about.json"
MAX_CHARS = 1400

# Where each source file lives on the website (used for source links)
ANCHORS = {"about": "#about", "projects": "#work", "skills": "#skills", "experience": "#experience", "faq": "#contact"}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def split_long(text: str):
    if len(text) <= MAX_CHARS:
        return [text]
    parts, buf = [], ""
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        if len(buf) + len(sentence) > MAX_CHARS and buf:
            parts.append(buf.strip())
            buf = ""
        buf += sentence + " "
    if buf.strip():
        parts.append(buf.strip())
    return parts


def main():
    chunks = []
    for path in sorted(SRC.glob("*.md")):
        text = re.sub(r"<!--.*?-->", "", path.read_text(encoding="utf-8"), flags=re.S)
        doc = path.stem
        for block in re.split(r"^## ", text, flags=re.M)[1:]:
            title, _, body = block.partition("\n")
            body = body.strip()
            if not body:
                continue
            for i, part in enumerate(split_long(body)):
                chunks.append({
                    "id": f"{doc}#{slug(title)}" + (f"-{i + 1}" if i else ""),
                    "doc": doc,
                    "title": title.strip(),
                    "text": part,
                    "url": ANCHORS.get(doc, "#"),
                })
    OUT.write_text(json.dumps({
        "version": 1,
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "chunks": chunks,
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Wrote {len(chunks)} chunks to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
