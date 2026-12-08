#!/usr/bin/env node
/* 固有タグの見直しの相談表を書き出す(手元だけ。実名入り。Git管理外の出力)。

    node tools/gen_unique_plan.js

  入力  tools/unique_plan.local.txt(カードの id | 案の呼び名 | 確かさ | メモ)・packs/real.local.json(実名)・src/js(カード・今の固有・コンビ)
  出力  tools/unique_plan.local.html   WC・LE・ATLE の全カード。確かさで絞り込み。型の案はポジションと能力から自動
*/
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const JS = path.join(ROOT, "src", "js");

const setup = fs.readFileSync(path.join(ROOT, "src", "tests", "_setup.js"), "utf8");
const files = JSON.parse(setup.match(/const ENGINE_FILES=(\[[^\]]*\])/)[1]);
const OUT = ["CARDS", "COMBOS", "UNIQUE_CARDS", "PT_TRAIT", "TAGS", "PTYPES"];
const src = files.map(f => fs.readFileSync(path.join(JS, f), "utf8")).join("\n\n");
const E = new Function(src + "\n;return {" + OUT.map(k => k + ":typeof " + k + "!=='undefined'?" + k + ":null").join(",") + "};")();
const { CARDS, COMBOS } = E, UC = E.UNIQUE_CARDS || {};

let REAL = { names: {}, teams: {} };
try { REAL = JSON.parse(fs.readFileSync(path.join(ROOT, "packs", "real.local.json"), "utf8")); } catch (e) { /* 無ければ偽名 */ }
const plan = {};
try {
  for (const line of fs.readFileSync(path.join(ROOT, "tools", "unique_plan.local.txt"), "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (/^(pub|combo):/.test(line)) continue;   // 公開版の名前・コンビは別の行
    const [id, nick, conf, memo, extra] = line.split("|").map(s => (s || "").trim());
    plan[id] = { nick, conf: conf || "無", memo: memo || "", extra: extra || "" };
  }
} catch (e) { /* 下書きが無ければ空 */ }

// 型(効く能力の組)。カードの型(ptype)から決める。旧の8つ + 新しい4つ(cover・builder・anchor・engine)
const KIND_JP = { striker: "点取り屋(OFE・POW)", speedster: "快足(SPE・OFE)", magic: "魔法(TEC・SPE)", flair: "閃き(OFE・TEC)",
  maestro: "司令塔(TEC+チームの調子)", wall: "壁(DEF・POW)", keeper: "守護神(DEF・POW・TEC)", runner: "走力(SPE・STA)",
  cover: "カバー(DEF・SPE)新", builder: "組み立て(DEF・TEC)新", anchor: "防波(DEF・STA)新", engine: "原動力(STA・OFE)新" };
const PT_KIND = { gk_stop: "keeper", gk_sweep: "keeper", gk_feed: "keeper", cb_stop: "wall", cb_air: "wall", cb_cover: "cover", cb_build: "builder",
  sb_atk: "runner", sb_def: "cover", sb_in: "builder", dm_anchor: "anchor", dm_destroy: "anchor", dm_regista: "maestro", cm_b2b: "engine", cm_maker: "maestro",
  cm_runner: "runner", om_10: "flair", om_shadow: "speedster", om_creator: "flair", w_drib: "magic", w_cutin: "flair", w_cross: "magic", w_play: "flair",
  cf_poach: "striker", cf_target: "striker", cf_all: "striker", cf_false9: "flair", cf_speed: "speedster" };
const kindOf = c => PT_KIND[c.ptype] || "flair";
// 強さ: 試合の中の効き(能力1につき +5%)。WC は中(+10%)、LE・ATLE は大(+15%)
const POW = { K: "中 +10%", L: "大 +15%", A: "大 +15%" };
// ATLE の持ち味(1つ)。空 = 特性の上位互換(そのカードの型の特性が、いつも効き・上乗せも大きい)
const EXTRA = { "": "特性の上位互換", captain: "主将: ピッチにいるとチームの調子が落ちにくい", final: "大舞台: 決勝で能力すべて +2",
  mood: "気分屋: 絶好調で能力すべて +3、不調で −1", sub: "切り札: 途中から出ると能力すべて +2", link: "つなぎ役: 試合中、この選手が関わる連携は1段上として効く(最大3。線のない味方とも段1)",
  keep: "今の効き目をそのまま(条件で付く固有から移す)" };
const ptTrait = c => { const t = E.PT_TRAIT && E.PT_TRAIT[c.ptype]; return t && E.TAGS["t_" + t] ? E.TAGS["t_" + t].name : ""; };
const sp = {};
for (const k in COMBOS) { const C = COMBOS[k]; if (C.special) for (const x of C.ids) (sp[x] = sp[x] || []).push(C.name); }
const RAR = { K: "WC", L: "LE", A: "ATLE" };
const club = c => (REAL.teams && REAL.teams[c.team] && REAL.teams[c.team].name) || c.club || c.team || "";
const h = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const groups = {};
for (const c of Object.values(CARDS)) {
  if (!RAR[c.rar]) continue;
  const g = (c.rar === "A" ? "ATLE " : "WC・LE ") + club(c) + (c.season ? " " + c.season : "");
  (groups[g] = groups[g] || []).push(c);
}
const n = { 決: 0, 提: 0, 確: 0, 候: 0, 無: 0 };
let main = "";
for (const g of Object.keys(groups)) {
  main += '<section><h2>' + h(g) + '</h2><table><thead><tr><th>レア</th><th>番</th><th>ポジション</th><th>選手</th><th>今の固有</th><th>案の呼び名</th><th>確かさ</th><th>メモ</th><th>カードの型</th><th>効く能力(型)</th><th>強さ</th><th>持ち味(ATLE)</th><th>今のコンビ</th></tr></thead><tbody>' +
    groups[g].map(c => {
      const p = plan[c.id] || { nick: "", conf: "無", memo: "" }; n[p.conf] = (n[p.conf] || 0) + 1;
      const u = UC[c.id], k = kindOf(c), pt = E.PTYPES[c.ptype];
      return '<tr class="c-' + h(p.conf) + '" data-q="' + h((c.id + " " + (REAL.names[c.id] || c.name) + " " + p.nick + " " + p.memo).toLowerCase()) + '">' +
        '<td>' + RAR[c.rar] + '</td><td>' + c.no + '</td><td>' + h((c.roles || []).join("/")) + '</td><td><b>' + h(REAL.names[c.id] || c.name) + '</b><small>' + c.id + '</small></td>' +
        '<td>' + (u ? h(u.name) : '<span class="mu">なし</span>') + '</td><td class="nk">' + (p.nick ? '<b>' + h(p.nick) + '</b>' : '<span class="mu">―</span>') + '</td>' +
        '<td><i class="cf">' + h(p.conf) + '</i></td><td>' + h(p.memo) + '</td><td>' + h(pt ? pt.name : c.ptype) + '</td><td>' + h(KIND_JP[k]) + (u && u.kind !== k ? '<small>今は ' + h(KIND_JP[u.kind]) + '</small>' : '') + '</td><td>' + POW[c.rar] + '</td><td>' + (c.rar === "A" ? h(EXTRA[p.extra] || p.extra) + (p.extra ? '' : '<small>' + h(ptTrait(c)) + '</small>') : '<span class="mu">―</span>') + '</td><td>' + h((sp[c.id] || []).join("・")) + '</td></tr>';
    }).join("") + '</tbody></table></section>';
}
const total = Object.values(groups).reduce((s, a) => s + a.length, 0);
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>固有タグの見直し</title><style>
:root{--ink:#151515;--mute:#7a7f88;--red:#c8102e;--bg:#f2f0eb;--line:#e4dfd4}
body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 system-ui,"Noto Sans JP",sans-serif}
header{position:sticky;top:0;z-index:2;background:#fff;border-bottom:3px solid var(--red);padding:10px 16px}
header h1{margin:0 0 6px;font-size:17px}
header .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
header button,header input{font:inherit;padding:4px 10px;border:1px solid var(--line);background:#fff;cursor:pointer}
header button.on{background:var(--red);color:#fff;border-color:var(--red)}
main{padding:8px 16px 40px;max-width:1300px;margin:0 auto}
h2{font-size:15px;margin:18px 0 6px}
table{width:100%;border-collapse:collapse;background:#fff}
th{text-align:left;font-size:11px;color:var(--mute);font-weight:400;border-bottom:2px solid var(--line);padding:4px 8px}
td{border-bottom:1px solid var(--line);padding:5px 8px;vertical-align:top}
td small{display:block;color:var(--mute);font-size:11px}
.mu{color:var(--mute)}
td.nk b{font-size:14px}
.cf{font-style:normal;font-weight:700;padding:0 6px;color:#fff}
tr.c-決 .cf{background:#1d4fa0} tr.c-提 .cf{background:#7a3fb0} tr.c-確 .cf{background:#1a7a3a} tr.c-候 .cf{background:#b8892c} tr.c-無 .cf{background:var(--red)}
tr.hide,section.hide{display:none}
</style></head><body>
<header><h1>固有タグの見直し <small style="font-weight:400;color:var(--mute)">(手元だけ・実名)全 ${total} ・ 決 ${n.決} ・ 提 ${n.提} ・ 確 ${n.確} ・ 候 ${n.候} ・ 無 ${n.無}</small></h1>
<div class="bar"><button data-c="" class="on">すべて</button><button data-c="決">決(決まり)</button><button data-c="提">提(Claude の案)</button><button data-c="確">確(定着した代名詞)</button><button data-c="候">候(迷う)</button><button data-c="無">無(見つからない)</button><input id="q" placeholder="名前・呼び名・id で探す"></div></header>
<main>${main}</main>
<script>
const B=[...document.querySelectorAll("header button")], R=[...document.querySelectorAll("tbody tr")], S=[...document.querySelectorAll("section")], Q=document.getElementById("q");
let cf="";
const run=()=>{ const q=Q.value.trim().toLowerCase(); R.forEach(r=>r.classList.toggle("hide",(!!cf&&!r.classList.contains("c-"+cf))||(!!q&&!r.dataset.q.includes(q)))); S.forEach(s=>s.classList.toggle("hide",!s.querySelector("tbody tr:not(.hide)"))); };
B.forEach(b=>b.onclick=()=>{ B.forEach(x=>x.classList.toggle("on",x===b)); cf=b.dataset.c; run(); });
Q.oninput=run;
</script></body></html>`;
fs.writeFileSync(path.join(ROOT, "tools", "unique_plan.local.html"), html, "utf8");
console.log("tools/unique_plan.local.html  全 " + total + "(決 " + n.決 + " ・ 提 " + n.提 + " ・ 確 " + n.確 + " ・ 候 " + n.候 + " ・ 無 " + n.無 + ")");
