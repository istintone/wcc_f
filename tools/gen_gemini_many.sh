#!/bin/sh
# 何人かまとめて頼む(2人ずつ並べて)。429(瞬間の上限)は 1・2・4・8 分待って頼み直し、それでも駄目なら止まる。残高切れ(402/403)と月の上限超え(exceeded its monthly spending cap)はすぐ止まる
#   sh tools/gen_gemini_many.sh <保存先> <id> <id> ...   もう保存先にある人は飛ばす
d="$1"; shift; mkdir -p "$d"; rm -f "$d/stop"
export PYTHONIOENCODING=utf-8
one() {
  for w in 60 120 240 480 0; do
    python tools/gen_gemini_art.py "$1" "$d/$1.png" > "$d/$1.log" 2>&1 && {
      python tools/adopt_gemini.py --check "$d/$1.png"
      if [ $? = 3 ] && [ ! -f "$d/$1.frame" ]; then   # 枠線入りは画風もずれる。1回だけ頼み直す
        mv "$d/$1.png" "$d/$1.frame"; echo "$1 枠線入り → 頼み直し"
        python tools/gen_gemini_art.py "$1" "$d/$1.png" > "$d/$1.log" 2>&1 && { echo "$1 できた(2回目)"; return; }
      else echo "$1 できた"; return; fi
    }
    echo "$1: $(head -c 260 "$d/$1.log" | tr '\n' ' ')"
    grep -qE "エラー: (402|403)|exceeded its monthly" "$d/$1.log" && break
    [ $w = 0 ] && break
    [ -f "$d/stop" ] && return
    sleep $w
  done
  grep -qE "エラー: (429|402|403)" "$d/$1.log" && touch "$d/stop"
}
while [ $# -gt 0 ]; do
  for k in 1 2; do
    [ $# -gt 0 ] || break
    i="$1"; shift
    [ -f "$d/$i.png" ] || one "$i" &
  done
  wait
  [ -f "$d/stop" ] && { echo "上限で停止。残り: $*"; exit 1; }
done
echo 完了
