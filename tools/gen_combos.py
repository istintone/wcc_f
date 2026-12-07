#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""特別なコンビの表を書き出す(→docs/23 §23.13 D)。

    python tools/gen_combos.py

  入力  tools/combo_source.txt   (カードの id | 仲間のタグの名前 | 上がる動き)
  出力  src/js/combos.js         SPECIAL_COMBOS = [ { id, name, ids:[...], eff }, ... ]
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT / "tools" / "combo_source.txt"
OUT = ROOT / "src" / "js" / "combos.js"
EFFS = set("pass post shot deep thru brk cutin cross stam press cut block duel airD save line ctr air invade magic tempo cyclone fort".split())   # data.js の COMBO_FX と同じ


def main():
    rows = []
    for n, line in enumerate(SRC.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) != 3:
            sys.exit("%d 行目: 「id … | 名前 | 上がる動き」の形にする" % n)
        ids, name, eff = parts[0].split(), parts[1], parts[2]
        if not 2 <= len(ids) <= 5 or eff not in EFFS:
            sys.exit("%d 行目: カードは2〜5枚、上がる動きは COMBO_FX のキー" % n)
        if any(r["name"] == name for r in rows):
            sys.exit("%d 行目: 名前の被り(%s)" % (n, name))
        rows.append({"id": "sp%02d" % (len(rows) + 1), "name": name, "ids": ids, "eff": eff})
    js = ["/* 生成物。手で編集しない。 python tools/gen_combos.py が tools/combo_source.txt から書き出す(→docs/23 §23.13 D)。 */",
          "const SPECIAL_COMBOS=" + json.dumps(rows, ensure_ascii=False) + ";", ""]
    OUT.write_bytes("\n".join(js).encode("utf-8"))
    print("ok", len(rows), "組")


if __name__ == "__main__":
    main()
