#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""レジェンドの軌跡の台本を、手元のパックにする(→docs/50 §50.6)。

    python tools/gen_story.py

  入力: tools/legend_story.local.txt(実名・実際の経歴を含む。Git管理外・公開しない)
  出力: packs/story.local.json({"story": {カード id: {"steps": [{label, pre, post}, ...]}}})
        build.py --real が index.local.html と packs/out/wcc_f-pack.local.json に入れる
  本体(公開物)には入らない。台本が無い主役は、story.js の架空の言葉の型で進む
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT / "tools" / "legend_story.local.txt"
OUT = ROOT / "packs" / "story.local.json"


def main():
    if not SRC.exists():
        sys.exit("台本が無い: " + str(SRC.relative_to(ROOT)))
    story, cur = {}, None
    for n, line in enumerate(SRC.read_text(encoding="utf-8").splitlines(), 1):
        t = line.strip()
        if not t or t.startswith("#"):
            continue
        if t.startswith("@"):
            cur = t[1:].strip()
            story[cur] = {"steps": []}
            continue
        if cur is None:
            sys.exit("%d 行目: 「@カードの id」より前に行がある" % n)
        p = [x.strip() for x in t.split("|")]
        if p[0] == "招待" and len(p) == 3:   # 招待のときに主役が話す言葉(はじめて | 続きから)
            story[cur]["invite"], story[cur]["again"] = p[1], p[2]
            continue
        if len(p) != 3:
            sys.exit("%d 行目: 「名前 | 挑む前 | 越えたあと」の3つに分けて書く" % n)
        story[cur]["steps"].append({"label": p[0], "pre": p[1], "post": p[2]})
    for cid, v in story.items():
        if len(v["steps"]) != 5:
            sys.exit("%s: STEP は5行(いま %d 行)" % (cid, len(v["steps"])))
    OUT.write_text(json.dumps({"story": story}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    sys.stdout.buffer.write(("台本 %d人 -> %s(Git管理外・公開しない)\n" % (len(story), OUT.relative_to(ROOT))).encode("utf-8"))


if __name__ == "__main__":
    main()
