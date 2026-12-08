#!/usr/bin/env node
/* 全タグとコンビの一覧を書き出す(手元の確かめ用。カードの持ち主は実名入り。Git管理外)。

    node tools/gen_tag_list.js

  入力  src/js の試合の外のファイル(src/tests/_setup.js と同じ並び)・packs/real.local.json(実名。無ければ偽名のまま)
  出力  tools/tag_list.local.html   区分ごとの表。区分の絞り込み・名前や効き目の検索・名前が重なっているものの印
        tools/tag_list.local.csv    表計算で開く用

  名前・効き目を変えたら(data.js の TAGS / COMBO_TYPES、tools/combo_source.txt など)→ もう一度これを走らせる
*/
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const JS = path.join(ROOT, "src", "js");

// ---- エンジンを読む(_setup.js の並びを借りる。返すものはここで決める) ----
const setup = fs.readFileSync(path.join(ROOT, "src", "tests", "_setup.js"), "utf8");
const files = JSON.parse(setup.match(/const ENGINE_FILES=(\[[^\]]*\])/)[1]);
const OUT = ["TAGS", "COMBOS", "COMBO_FX", "CARDS", "TUNING", "NOTE_CAT", "noteHow", "noteEnd", "noteCat", "comboDesc", "tagDur", "AXIS_ABBR", "CALLS"];
const src = files.map(f => fs.readFileSync(path.join(JS, f), "utf8")).join("\n\n");
const E = new Function(src + "\n;return {" + OUT.map(k => k + ":typeof " + k + "!=='undefined'?" + k + ":null").join(",") + "};")();
const { TAGS, COMBOS, COMBO_FX, CARDS, TUNING } = E;

// ---- 実名(あれば) ----
let REAL = { names: {}, teams: {} };
try { REAL = JSON.parse(fs.readFileSync(path.join(ROOT, "packs", "real.local.json"), "utf8")); } catch (e) { /* 無ければ偽名 */ }
for (const id in REAL.uniques || {}) if (TAGS["u_" + id]) TAGS["u_" + id].name = REAL.uniques[id];   // 固有の実在の呼び名(→docs/23 §23.14)
const cardName = id => (REAL.names && REAL.names[id]) || (CARDS[id] && CARDS[id].name) || id;
const clubOf = id => { const c = CARDS[id]; if (!c) return ""; return (REAL.teams && REAL.teams[c.team] && REAL.teams[c.team].name) || c.club || ""; };

// ---- 表の中身 ----
const ST = { off: "OFE", def: "DEF", tec: "TEC", pow: "POW", spd: "SPE", sta: "STA" };
const K = TUNING.tag.stat;
const statTxt = L => (L || []).map(x => (x.who && x.who !== "all" ? x.who + ":" : "") + x.st.map(s => ST[s] || s).join("・") + " " + (x.neg ? "-" : "+") + (K[x.k] != null ? K[x.k] : x.k) + (x.when ? "(" + x.when + ")" : "")).join(" / ");
const fxTxt = o => o ? Object.entries(o).map(([k, v]) => k + " " + v).join(" / ") : "";
const durTxt = T => { if (T.card) return "ずっと"; const d = E.tagDur ? E.tagDur(T) : T.dur; return d == null ? (T.endOn ? "条件まで" : "任期まで") : typeof d === "number" ? d + "試合" : String(d); };
const pol = T => T.pol > 0 ? "up" : T.pol < 0 ? "dn" : "nt";
const callN = (sec, key) => { const C = E.CALLS && E.CALLS[sec]; return C && C[key] ? C[key].length : 0; };

const SECT = [
  ["team", "チームのタグ(汎用)"], ["nation", "国の称号"], ["club", "クラブの称号"],
  ["player", "選手のタグ(汎用)"], ["fame", "話題(スター・問題児)"], ["trait", "特性"],
  ["unique", "固有(カードが持つ異名・条件で付く固有)"], ["sp", "特別なコンビ(仲間のタグ)"], ["kind", "型のコンビ"]
];
const rows = []; // { sec, id, name, pol, eff, how, end, dur, raw, who, calls }
for (const id in TAGS) {
  const T = TAGS[id];
  if (T.kind === "mate") continue;                       // 特別なコンビの欄にまとめる
  const sec = T.kind === "title" ? T.sub : T.kind === "trait" ? "trait" : T.kind === "unique" ? "unique" : T.kind === "fame" ? "fame" : T.scope === "team" ? "team" : "player";
  const cid = T.card && /^u_/.test(id) ? id.slice(2) : null;
  rows.push({ sec, id, name: T.name, pol: pol(T), eff: T.desc || "", how: E.noteHow(id) || "", end: E.noteEnd(id) || "",
    dur: durTxt(T), raw: [statTxt(T.stat), fxTxt(T.fx), fxTxt(T.teamFx), T.ufx ? "裏: " + statTxt(T.ufx) : "", T.pos ? "ポジション " + T.pos.join("・") : ""].filter(Boolean).join(" ・ "),
    who: cid ? cardName(cid) + (clubOf(cid) ? "(" + clubOf(cid) + ")" : "") : "",
    calls: T.kind === "trait" ? callN("trait", id.slice(2)) : "" });
}
for (const id in COMBOS) {
  const C = COMBOS[id];
  const fx = COMBO_FX[C.eff] || ["", {}];
  rows.push({ sec: C.special ? "sp" : "kind", id: "cb:" + id, name: C.name, pol: "cmb", eff: E.comboDesc ? E.comboDesc(C) : fx[0],
    how: E.noteHow("cb:" + id) || "", end: E.noteEnd("cb:" + id) || "", dur: "そろっているあいだ",
    raw: fx[0] + " ・ " + fxTxt(fx[1]) + " ・ " + C.n + "人",
    who: C.special ? C.ids.map(x => cardName(x)).join("・") + (clubOf(C.ids[0]) ? "(" + clubOf(C.ids[0]) + ")" : "") : "",
    calls: C.special ? callN("mate", C.name) : callN("combo", id) });
}

// 名前の重なり(違うものに同じ名前)
const byName = {}; for (const r of rows) (byName[r.name] = byName[r.name] || []).push(r.id);
const dup = n => byName[n].length > 1;

// ---- HTML ----
const h = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hasCalls = sec => ["trait", "sp", "kind"].includes(sec);
let main = "";
for (const [k, label] of SECT) {
  const L = rows.filter(r => r.sec === k); if (!L.length) continue;
  main += '<section data-sec="' + k + '"><h2>' + h(label) + '<small>' + L.length + '</small></h2><table><thead><tr><th>名前</th><th>効き目</th><th>付き方</th><th>消え方</th><th>期限</th>' +
    (k === "unique" || k === "sp" ? "<th>持ち主</th>" : "") + (hasCalls(k) ? "<th>実況</th>" : "") + '</tr></thead><tbody>' +
    L.map(r => '<tr data-q="' + h((r.id + " " + r.name + " " + r.eff + " " + r.how + " " + r.who + " " + r.raw).toLowerCase()) + '">' +
      '<td class="nm"><span class="tg ' + r.pol + '">' + h(r.name) + '</span>' + (dup(r.name) ? '<em class="dup" title="' + h(byName[r.name].join(", ")) + '">名前が重なる</em>' : "") + '<small>' + h(r.id) + '</small></td>' +
      '<td>' + h(r.eff) + (r.raw ? '<small>' + h(r.raw) + '</small>' : "") + '</td><td>' + h(r.how) + '</td><td>' + h(r.end) + '</td><td class="du">' + h(r.dur) + '</td>' +
      (k === "unique" || k === "sp" ? '<td>' + h(r.who) + '</td>' : "") + (hasCalls(k) ? '<td class="du">' + (r.calls ? r.calls + "文" : '<b class="ng">なし</b>') + '</td>' : "") + '</tr>').join("") +
    '</tbody></table></section>';
}
const nDup = Object.values(byName).filter(v => v.length > 1).length;
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>タグの一覧</title><style>
:root{--ink:#151515;--mute:#7a7f88;--red:#c8102e;--bg:#f2f0eb;--line:#e4dfd4}
body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 system-ui,"Noto Sans JP",sans-serif}
header{position:sticky;top:0;z-index:2;background:#fff;border-bottom:3px solid var(--red);padding:10px 16px}
header h1{margin:0 0 6px;font-size:17px}
header .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
header button,header input{font:inherit;padding:4px 10px;border:1px solid var(--line);background:#fff;cursor:pointer}
header button.on{background:var(--red);color:#fff;border-color:var(--red)}
main{padding:8px 16px 40px;max-width:1300px;margin:0 auto}
h2{font-size:15px;margin:18px 0 6px}h2 small{color:var(--mute);font-weight:400;margin-left:6px}
table{width:100%;border-collapse:collapse;background:#fff}
th{text-align:left;font-size:11px;color:var(--mute);font-weight:400;border-bottom:2px solid var(--line);padding:4px 8px}
td{border-bottom:1px solid var(--line);padding:5px 8px;vertical-align:top}
td small{display:block;color:var(--mute);font-size:11px;margin-top:2px}
td.nm{width:170px}td.du{white-space:nowrap}
.tg{display:inline-block;font-weight:700;padding:1px 8px;border:1px solid #ccc;background:#fafafa}
.tg.up{border-color:#1a7a3a;color:#1a7a3a}.tg.dn{border-color:var(--red);color:var(--red)}.tg.cmb{border-color:#b8892c;color:#8a6414;background:#fff8e6}
.dup{display:block;font-style:normal;font-size:10px;color:#fff;background:#b8892c;padding:0 4px;margin-top:3px;width:max-content}
.ng{color:var(--red)}
tr.hide,section.hide{display:none}
body.only-dup tbody tr:not(:has(.dup)){display:none}
@media (max-width:760px){th:nth-child(4),td:nth-child(4){display:none}}
</style></head><body>
<header><h1>タグの一覧 <small style="font-weight:400;color:var(--mute)">(手元だけ・持ち主は実名)全 ${rows.length} ・ 名前の重なり ${nDup}</small></h1>
<div class="bar"><button data-s="" class="on">すべて</button>${SECT.map(([k, l]) => '<button data-s="' + k + '">' + h(l.replace(/\(.*\)$/, "")) + "</button>").join("")}<button id="dup">名前の重なりだけ</button><input id="q" placeholder="名前・効き目・id で探す"></div></header>
<main>${main}</main>
<script>
const B=[...document.querySelectorAll("header button[data-s]")], S=[...document.querySelectorAll("section")], R=[...document.querySelectorAll("tbody tr")], Q=document.getElementById("q");
B.forEach(b=>b.onclick=()=>{ B.forEach(x=>x.classList.toggle("on",x===b)); S.forEach(s=>s.classList.toggle("hide",!!b.dataset.s&&s.dataset.sec!==b.dataset.s)); });
document.getElementById("dup").onclick=e=>{ document.body.classList.toggle("only-dup"); e.target.classList.toggle("on"); };
Q.oninput=()=>{ const q=Q.value.trim().toLowerCase(); R.forEach(r=>r.classList.toggle("hide",!!q&&!r.dataset.q.includes(q))); };
</script></body></html>`;
fs.writeFileSync(path.join(ROOT, "tools", "tag_list.local.html"), html, "utf8");

// ---- CSV ----
const cv = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
const csv = [["区分", "id", "名前", "上げ下げ", "効き目", "中身", "付き方", "消え方", "期限", "持ち主", "実況の文"]]
  .concat(rows.map(r => [SECT.find(s => s[0] === r.sec)[1], r.id, r.name, r.pol, r.eff, r.raw, r.how, r.end, r.dur, r.who, r.calls]))
  .map(a => a.map(cv).join(",")).join("\r\n");
fs.writeFileSync(path.join(ROOT, "tools", "tag_list.local.csv"), "﻿" + csv, "utf8");
console.log("tools/tag_list.local.html ・ tools/tag_list.local.csv  全 " + rows.length + "(名前の重なり " + nDup + ")");
