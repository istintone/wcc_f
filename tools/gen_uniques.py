#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""カードが初めから持つ固有タグの表を書き出す(→docs/23 §23.4・§23.14)。

    python tools/gen_uniques.py

  入力  tools/unique_source.txt   (カードの id | 名前 | 型 | 強さ | 持ち味)
  出力  src/js/uniques.js         UNIQUE_CARDS = { id: { name, kind, k, ex } }
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT / "tools" / "unique_source.txt"
OUT = ROOT / "src" / "js" / "uniques.js"
KINDS = {"striker", "speedster", "magic", "flair", "maestro", "wall", "keeper", "runner", "cover", "builder", "anchor", "engine"}
POWS = {"m", "l", "xl"}
EXTRAS = {"", "captain", "final", "mood", "sub", "link", "kami", "crybaby", "prince"}   # と trait:特性の id


def main():
    rows = {}
    for n, line in enumerate(SRC.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        parts += [""] * (5 - len(parts))
        if len(parts) != 5 or parts[2] not in KINDS or parts[3] not in POWS or not (parts[4] in EXTRAS or parts[4].startswith("trait:")):
            sys.exit("%d 行目: 「id | 名前 | 型 | 強さ | 持ち味」の形にする(型は %s、強さは m・l)" % (n, " ".join(sorted(KINDS))))
        if parts[0] in rows or any(r["name"] == parts[1] for r in rows.values()):
            sys.exit("%d 行目: id か名前の被り(%s)" % (n, parts[1]))
        r = {"name": parts[1], "kind": parts[2], "k": parts[3]}
        if parts[4]:
            r["ex"] = parts[4]
        rows[parts[0]] = r
    js = ["/* 生成物。手で編集しない。 python tools/gen_uniques.py が tools/unique_source.txt から書き出す(→docs/23 §23.4・§23.14)。 */",
          "const UNIQUE_CARDS=" + json.dumps(rows, ensure_ascii=False) + ";", ""]
    OUT.write_bytes("\n".join(js).encode("utf-8"))
    print("ok", len(rows), "枚")


if __name__ == "__main__":
    main()
