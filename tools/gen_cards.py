#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""実在クラブの選手データから、本体用(偽名)と実名パックを書き出す(→docs/06)。

    python tools/gen_cards.py

  入力  tools/squads.local.txt     実名入り。Git管理外
  出力  src/js/realcards.js        **偽名だけ**。本体に入る(Git管理)
        packs/real.local.json      実名パック。Git管理外。python build.py --real で手元用の版に埋め込む

偽名は実名から機械的に作る: 姓の音を1〜2か所、別の音に替える(場所と音は名前ごとに決まる乱数。
毎回同じ偽名になる)。実名を連想させすぎないため(2026-11-18 に母音をずらすだけの作り方から変えた)。
一覧は手で書かない(→touchline P10)。squads.local.txt を直したら、これを実行する。

国籍と生年月日(→docs/08 §8.6・docs/05): 本体には**国籍と、生年月日から出した動物だけ**を載せる。生年月日は実名パックだけ。
生年月日が空欄の選手は、年齢と id から疑似の誕生日を作る(毎回同じ)。動物の決まりは data.js の aniOfDate と同じ。
"""
import datetime
import hashlib
import json
import random
import pathlib
import re
import types
import sys

ROOT = pathlib.Path(__file__).parent.parent
SRC = ROOT / "tools" / "squads.local.txt"
SRC_LEG = ROOT / "tools" / "legends.local.txt"   # オールタイムレジェンド(→docs/43)
SRC_RC = ROOT / "tools" / "rookies.local.txt"    # ルーキーカード(→docs/43 B)
OUT_JS = ROOT / "src" / "js" / "realcards.js"
OUT_PACK = ROOT / "packs" / "real.local.json"
SRC_EMB = ROOT / "tools" / "emblems.local.txt"   # 実在クラブに寄せたエンブレム(→docs/27 §27.13)。パックを書き直しても消えないよう、ここから毎回入れる

ANI_N = 12                                   # 動物の数(data.js の ANIMALS)
EPOCH = datetime.date(1900, 1, 1)
DATA_YEAR = 2026                             # 年齢の時点(2026年夏)


# 性格の名前 → id(→docs/40。data.js の PERS_IDS)
PERS_OF = {"褒められて伸びる": "praise", "負けず嫌い": "compet", "マイペース": "mypace", "熱血漢": "hot", "クール": "cool",
           "陽気なムードメーカー": "cheer", "陽気": "cheer", "ムードメーカー": "cheer", "職人肌": "craft", "繊細": "sens",
           "野心家": "ambit", "リーダー気質": "leader", "リーダー": "leader"}

def ani_of(d):
    """生年月日 → 動物の番号。1900-01-01 からの日数を 12 で割った余り(data.js の aniOfDate と同じ)"""
    return (d - EPOCH).days % ANI_N


def pseudo_birth(pid, age):
    """生年月日が分からない選手の疑似の誕生日。年齢に合う年の中で、id から決まる日"""
    h = int(hashlib.md5(("birth:" + pid).encode("utf-8")).hexdigest(), 16)
    start = datetime.date(DATA_YEAR - age - 1, 7, 1)
    return start + datetime.timedelta(days=h % 365)


# 細かいポジション(→docs/17)。左右の無い SB・SMF・WG も読めるが、書き出す前に左右付きにする(tools/squads.local.txt はすでに左右付き)
ROLES = {"GK", "CB", "LSB", "RSB", "DMF", "CMF", "OMF", "LMF", "RMF", "ST", "CF", "LWG", "RWG", "SB", "SMF", "WG"}
FORMS = {"4-3-3", "4-4-2", "4-2-3-1", "3-5-2"}
# 伝説のチームは data.js の FORMS のどれでもよい(→docs/43)
FORMS_LEG = FORMS | {"5-3-2", "4-3-1-2", "5-4-1", "3-4-3", "4-1-4-1", "4-3-2-1", "4-4-2ダイヤ", "4-2-3-1ロー"}

# カタカナの行。母音 a i u e o の順
ROWS = ["アイウエオ", "カキクケコ", "サシスセソ", "タチツテト", "ナニヌネノ", "ハヒフヘホ", "マミムメモ",
        "ヤ・ユ・ヨ", "ラリルレロ", "ワ・・・ヲ", "ガギグゲゴ", "ザジズゼゾ", "ダヂヅデド", "バビブベボ", "パピプペポ",
        "ァィゥェォ"]
SHIFT = {0: 4, 1: 3, 2: 4, 3: 0, 4: 0}       # a→o / i→e / u→o / e→a / o→a
SMALL = set("ャュョァィゥェォッー")


def shift_kana(ch):
    for row in ROWS:
        i = row.find(ch)
        if i >= 0:
            j = SHIFT[i]
            while row[j] == "・":                # ヤ行・ワ行の空き
                j = (j + 1) % 5
            return row[j]
    return None


# 替えたあとの音の候補(小さい文字・空き・ヲ は使わない)。段ごとにも引けるようにする
KANA = [ch for row in ROWS[:-1] for ch in row if ch not in "・ヲ"]
COL = {v: [row[v] for row in ROWS[:-1] if row[v] not in "・ヲ"] for v in range(5)}
SMALL_YO = set("ャュョ")      # 前の音はイ段でないと読めない(シャ・キョ など)
SMALL_V = set("ァィゥェォ")   # 前の音はウ段にそろえる(ファ・ティ など)


def pseudo(name):
    """実名 → 偽名。姓の音を1〜2か所、別の音に替える。ン も替える対象。小さい文字・長音は残す"""
    head, sep, word = name.rpartition(".")
    rng = random.Random(int(hashlib.md5(name.encode("utf-8")).hexdigest(), 16))
    pos = [i for i, ch in enumerate(word) if ch not in SMALL and (ch == "ン" or any(ch in r for r in ROWS))]
    if not pos:
        return head + sep + word + "ス"
    k = min(len(pos), rng.choice((1, 2)))
    w = list(word)
    for i in rng.sample(pos, k):
        nxt = word[i + 1] if i + 1 < len(word) else ""
        pool = COL[1] if nxt in SMALL_YO else COL[2] if nxt in SMALL_V else KANA
        pool = [c for c in pool if c != word[i]]
        w[i] = rng.choice(pool)
    new = "".join(w)
    return head + sep + (new if new != word else word + "ス")


def read_clubs(src, with_season):
    """一覧を読む。with_season … クラブの行の末尾にシーズン(伝説の一覧)"""
    clubs, cur = [], None
    for ln, line in enumerate(src.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        f = line.split("|")
        if line.startswith("@"):
            cid, pname, rname, short, color, form, kp = f[:7]
            assert form in (FORMS_LEG if with_season else FORMS), (src.name, ln, form)
            cur = {"id": cid[1:], "pname": pname, "rname": rname, "short": short, "color": color,
                   "form": form, "kp": int(kp), "season": f[7].strip() if with_season and len(f) > 7 else "", "pl": []}
            clubs.append(cur)
            continue
        no, rname, roles, age, r, traits, skill = f[:7]
        nat = f[7].strip() if len(f) > 7 else ""
        birth = f[8].strip() if len(f) > 8 else ""
        ptype = f[9].strip() if len(f) > 9 else ""      # 型(→docs/32 §32.8)
        kpst = f[10].strip() if len(f) > 10 else ""     # KP の型(空欄ならスキルから)
        pers = PERS_OF.get(f[11].strip(), "") if len(f) > 11 else ""   # 性格(→docs/40)。書いていなければ計算で決まる
        assert re.fullmatch(r"(?:[odtpsa](?:\+{1,3}|-{1,2})){0,4}", traits), (src.name, ln, traits)
        rl = roles.split("/")
        assert all(x in ROLES for x in rl), (src.name, ln, roles)
        assert nat == "" or (len(nat) == 3 and nat.isupper()), (src.name, ln, nat)
        cur["pl"].append({"no": int(no), "rname": rname, "roles": rl, "age": int(age), "r": float(r),
                          "traits": traits, "skill": skill, "nat": nat, "ptype": ptype, "kp": kpst, "pers": pers,
                          "birth": datetime.date.fromisoformat(birth) if birth else None})
    return clubs


def read_rookies(src, clubs):
    """ルーキーの一覧を読む。行の頭がクラブの id。返り値は [(クラブの番号, 選手)]"""
    ids = [c["id"] for c in clubs]
    out = []
    for ln, line in enumerate(src.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        f = line.split("|")
        assert f[0] in ids, (src.name, ln, f[0])
        one = "@X|x|x|X|#000|4-3-3|1\n" + "|".join(f[1:]) + "\n"   # 選手の行の読み方は read_clubs と同じにする
        p = read_clubs(types.SimpleNamespace(name=src.name, read_text=lambda encoding: one), False)[0]["pl"][0]
        out.append((ids.index(f[0]), p))
    return out


def make_rows(clubs, names, teams, births, seen):
    """カードの行(偽名)を作り、実名・生年月日を names / births に足す。返り値は (行, 疑似の誕生日の数)"""
    rows, n_pb = [], 0
    for ci, c in enumerate(clubs):
        assert len(c["pl"]) == 16, (c["id"], len(c["pl"]))
        assert c["pl"][0]["roles"][0] == "GK", c["id"]
        teams[c["id"]] = {"name": c["rname"]}
        for i, p in enumerate(c["pl"]):
            pid = "%s%02d" % (c["id"].lower(), i + 1)
            pn = pseudo(p["rname"])
            assert pn != p["rname"], p["rname"]
            if pn in seen:
                pn = pn + "ス"
            seen.add(pn)
            names[pid] = p["rname"]
            b = p["birth"]
            if b:
                births[pid] = b.isoformat()
            else:
                b = pseudo_birth(pid, p["age"]); n_pb += 1
            rows.append('  ["%s",%d,%d,"%s","%s",%d,%s,"%s","%s","%s",%d,"%s","%s","%s"]' % (
                pid, ci, p["no"], pn, "/".join(p["roles"]), p["age"], p["r"], p["traits"], p["skill"],
                p["nat"], ani_of(b), p["ptype"], p["kp"], p["pers"]))
    return rows, n_pb


def main():
    clubs = read_clubs(SRC, False)
    legs = read_clubs(SRC_LEG, True) if SRC_LEG.exists() else []   # オールタイムレジェンド(→docs/43)
    names, teams, births, seen = {}, {}, {}, set()
    rows, n_pb = make_rows(clubs, names, teams, births, seen)
    lrows, _ = make_rows(legs, names, teams, births, seen)
    rcs = read_rookies(SRC_RC, clubs) if SRC_RC.exists() else []   # ルーキーカード(→docs/43 B)
    rrows = []
    for ci, p in rcs:
        pid = "rc%s%02d" % (clubs[ci]["id"].lower(), p["no"])
        pn = pseudo(p["rname"])
        if pn in seen:
            pn = pn + "ス"
        seen.add(pn)
        names[pid] = p["rname"]
        b = p["birth"]
        if b:
            births[pid] = b.isoformat()
        else:
            b = pseudo_birth(pid, p["age"])
        rrows.append('  ["%s",%d,%d,"%s","%s",%d,%s,"%s","%s","%s",%d,"%s","%s","%s"]' % (
            pid, ci, p["no"], pn, "/".join(p["roles"]), p["age"], p["r"], p["traits"], p["skill"],
            p["nat"], ani_of(b), p["ptype"], p["kp"], p["pers"]))
    js = ["/* 生成物。手で編集しない。 python tools/gen_cards.py が tools/squads.local.txt と tools/legends.local.txt から書き出す。",
          "   実在クラブの選手(→docs/06)。**名前は偽名**。実名は packs/real.local.json(Git管理外)。",
          "   REAL_CLUBS: [id, 偽名クラブ, 略称, 色, 陣形, KPの並び位置(1〜16)]",
          "   REAL_ROWS : [カードid, クラブの番号, 背番号, 偽名, 役割, 年齢, 格, 特徴, スキル, 国籍, 動物, 型, KPの型, 性格]",
          "   LEGEND_CLUBS: [id, 偽名クラブ, 略称, 色, 陣形, KPの並び位置, シーズン] / LEGEND_ROWS: REAL_ROWS と同じ形(オールタイムレジェンド。→docs/43)",
          "     動物は生年月日から出した番号(→data.js の ANIMALS)。生年月日そのものは本体に載せない",
          "     並びは陣形の枠の順に先発11人 → 控え5人。能力は型のひな形 + 格 + 特徴から pool.js が作る(→docs/32) */",
          "const REAL_CLUBS=["]
    js.append(",\n".join('  ["%s","%s","%s","%s","%s",%d]' % (c["id"], c["pname"], c["short"], c["color"], c["form"], c["kp"])
                         for c in clubs))
    js.append("];")
    js.append("const REAL_ROWS=[")
    js.append(",\n".join(rows))
    js.append("];")
    js.append("const LEGEND_CLUBS=[")
    js.append(",\n".join('  ["%s","%s","%s","%s","%s",%d,"%s"]' % (c["id"], c["pname"], c["short"], c["color"], c["form"], c["kp"], c["season"])
                         for c in legs))
    js.append("];")
    js.append("const LEGEND_ROWS=[")
    js.append(",\n".join(lrows))
    js.append("];")
    js.append("const ROOKIE_ROWS=[")   # ルーキーカード(RC)。REAL_ROWS と同じ形。クラブの番号は REAL_CLUBS(→docs/43 B)
    js.append(",\n".join(rrows))
    js.append("];")
    OUT_JS.write_text("\n".join(js) + "\n", encoding="utf-8", newline="\n")
    if SRC_EMB.exists():
        emb = json.loads("".join(l for l in SRC_EMB.read_text(encoding="utf-8").splitlines(True) if not l.startswith("#")))
        for k, v in emb.items():
            if k in teams:
                teams[k]["emblem"] = dict(v, v=2)
    OUT_PACK.parent.mkdir(exist_ok=True)
    OUT_PACK.write_text(json.dumps({"names": names, "teams": teams, "births": births}, ensure_ascii=False, indent=1) + "\n",
                        encoding="utf-8", newline="\n")
    sample = [(p["rname"], pseudo(p["rname"])) for p in clubs[0]["pl"][:6]]
    sys.stdout.buffer.write(("%d クラブ / %d 人(生年月日が空欄で疑似の値 %d 人)+ レジェンド %d チーム / %d 人 → %s と %s\n例: %s\n" % (
        len(clubs), len(rows) + len(rrows), n_pb, len(legs), len(lrows), OUT_JS.name, OUT_PACK.name,
        " / ".join("%s→%s" % s for s in sample))).encode("utf-8"))


if __name__ == "__main__":
    main()
