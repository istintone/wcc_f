#!/usr/bin/env node
/* 相手チームの一覧と、試合の外の出来事の一覧を書き出す(手元の確かめ用。実名パックがあれば実名入り。Git管理外)。

    node tools/gen_world_lists.js [たね]

  入力  src/js の試合の外のファイル(src/tests/_setup.js と同じ並び)・packs/real.local.json(実名。無ければ偽名のまま)
  出力  tools/team_list.local.html / .csv    相手チーム(最初の相手・世界のクラブ・実在クラブ・伝説のチーム)
        tools/event_list.local.html / .csv   出来事・練習の出来事・秘書の会話・スクープ・相談・ストーリー・レジェンドマッチ

  世界のクラブ(c01〜)の選手はセーブのたねで変わる。たねを渡さなければ 1 で作る(名前・段・陣形は変わらない)
  タグの一覧は tools/gen_tag_list.js
*/
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const JS = path.join(ROOT, "src", "js");
const SEED = Number(process.argv[2] || 1);

// ---- エンジンを読む ----
const setup = fs.readFileSync(path.join(ROOT, "src", "tests", "_setup.js"), "utf8");
const files = JSON.parse(setup.match(/const ENGINE_FILES=(\[[^\]]*\])/)[1]);
const OUT = ["TAGS", "COMBOS", "CARDS", "TEAMS", "TUNING", "STATS", "LEGEND_CLUBS", "COMPS", "newCareer", "genWorld", "oppDefOf", "tierOf", "persOfClub",
  "TAG_EVENTS", "SEC_EVENTS", "SEC_EV_Q", "SECS", "SCOOPS", "CONSULT", "PERS_IDS", "PERS_LABEL", "STORY_HEROES", "STORY_STEPS", "STORY_MISSIONS", "STORY_MIS_TXT",
  "TITLES", "NAT_NAME", "styleOfCard", "STYLES", "RARE_KP"];
const src = files.map(f => fs.readFileSync(path.join(JS, f), "utf8")).join("\n\n");
const E = new Function(src + "\n;return {" + OUT.map(k => k + ":typeof " + k + "!=='undefined'?" + k + ":null").join(",") + "};")();
const { TAGS, COMBOS, CARDS, TEAMS, TUNING } = E;

let REAL = { names: {}, teams: {} };
try { REAL = JSON.parse(fs.readFileSync(path.join(ROOT, "packs", "real.local.json"), "utf8")); } catch (e) { /* 無ければ偽名 */ }
const realName = id => REAL.names && REAL.names[id];
const realTeam = id => REAL.teams && REAL.teams[id] && REAL.teams[id].name;
const h = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cv = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
const tagName = id => TAGS[id] ? "「" + TAGS[id].name + "」" : id;

const CSS = `:root{--ink:#151515;--mute:#7a7f88;--red:#c8102e;--bg:#f2f0eb;--line:#e4dfd4}
body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 system-ui,"Noto Sans JP",sans-serif}
header{position:sticky;top:0;z-index:2;background:#fff;border-bottom:3px solid var(--red);padding:10px 16px}
header h1{margin:0 0 6px;font-size:17px}header h1 small{font-weight:400;color:var(--mute)}
header .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
header button,header input{font:inherit;padding:4px 10px;border:1px solid var(--line);background:#fff;cursor:pointer}
header button.on{background:var(--red);color:#fff;border-color:var(--red)}
main{padding:8px 16px 40px;max-width:1300px;margin:0 auto}
h2{font-size:15px;margin:18px 0 6px}h2 small{color:var(--mute);font-weight:400;margin-left:6px}
table{width:100%;border-collapse:collapse;background:#fff}
th{text-align:left;font-size:11px;color:var(--mute);font-weight:400;border-bottom:2px solid var(--line);padding:4px 8px}
td{border-bottom:1px solid var(--line);padding:5px 8px;vertical-align:top}
td small{display:block;color:var(--mute);font-size:11px;margin-top:2px}
td.nw{white-space:nowrap}
.tg{display:inline-block;font-size:11px;padding:0 6px;border:1px solid #b8892c;color:#8a6414;background:#fff8e6;margin:1px 2px 1px 0}
.r{font-style:normal;font-weight:700;font-size:10px;padding:0 4px;color:#fff;background:#888;margin-right:3px}.r-L{background:#b8892c}.r-K{background:#6b4bd6}.r-B{background:#222}.r-A{background:#0b0b0b;color:#d4af37}
ul.xi{margin:0;padding:0;list-style:none;columns:2;column-gap:14px}ul.xi li{break-inside:avoid;white-space:nowrap}
ul.xi b{display:inline-block;width:34px;color:var(--mute);font-weight:400;font-size:11px}ul.xi i{font-style:normal;color:var(--mute);font-size:11px;margin-left:4px}
ol.ch{margin:0;padding-left:18px}ol.ch li small{display:inline;margin-left:6px}
.best{color:#1a7a3a;font-weight:700}
tr.hide,section.hide{display:none}`;
const JSF = `const B=[...document.querySelectorAll("header button[data-s]")], S=[...document.querySelectorAll("section")], R=[...document.querySelectorAll("tbody tr")], Q=document.getElementById("q");
B.forEach(b=>b.onclick=()=>{ B.forEach(x=>x.classList.toggle("on",x===b)); S.forEach(s=>s.classList.toggle("hide",!!b.dataset.s&&s.dataset.sec!==b.dataset.s)); });
Q.oninput=()=>{ const q=Q.value.trim().toLowerCase(); R.forEach(r=>r.classList.toggle("hide",!!q&&!r.textContent.toLowerCase().includes(q))); };`;
const page = (title, sub, sects, main) => `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(title)}</title><style>${CSS}</style></head><body>
<header><h1>${h(title)} <small>${h(sub)}</small></h1>
<div class="bar"><button data-s="" class="on">すべて</button>${sects.map(([k, l]) => '<button data-s="' + k + '">' + h(l) + "</button>").join("")}<input id="q" placeholder="名前・文で探す"></div></header>
<main>${main}</main><script>${JSF}</script></body></html>`;
const section = (k, label, n, head, body) => '<section data-sec="' + k + '"><h2>' + h(label) + '<small>' + n + '</small></h2><table><thead><tr>' +
  head.map(x => "<th>" + h(x) + "</th>").join("") + "</tr></thead><tbody>" + body + "</tbody></table></section>";

/* ================= 相手チーム ================= */
function teams() {
  const S = E.newCareer(SEED), W = E.genWorld(SEED);
  const legend = new Set((E.LEGEND_CLUBS || []).map(c => c[0]));
  const grp = id => /^c\d/.test(id) ? "world" : legend.has(id) ? "legend" : /^[a-z]/.test(id) ? "start" : "real";
  const SECT = [["start", "最初の相手"], ["world", "世界のクラブ"], ["real", "実在クラブ"], ["legend", "伝説のチーム"]];
  const COACH = (TUNING.coach && TUNING.coach.pers) || {};
  const sum = c => E.STATS.reduce((a, k) => a + (c[k] || 0), 0);
  const ids = Object.keys(TEAMS).concat(W.clubs.filter(id => !TEAMS[id] || true)).filter((x, i, a) => a.indexOf(x) === i && TEAMS[x]);
  const rows = [];
  for (const id of ids) {
    const T = TEAMS[id];
    let d = null; try { d = E.oppDefOf(S, { opp: id, kind: "league" }); } catch (e) { d = null; }
    const xi = T.xi.map(x => CARDS[x]).filter(Boolean), bench = (T.bench || []).map(x => CARDS[x]).filter(Boolean);
    const avg = xi.length ? xi.reduce((a, c) => a + sum(c), 0) / xi.length : 0;
    const roleOf = (c, i) => d && d.xi[i] && d.xi[i].card.id === c.id ? (i === 0 ? "GK" : (c.roles || [c.pos])[0]) : (c.roles || [c.pos])[0];
    const titles = d && d.titles ? d.titles.map(tagName) : [];
    const combos = d && d.combos ? d.combos.map(c => COMBOS[c.id] ? COMBOS[c.id].name + (COMBOS[c.id].special ? "(特別)" : "") : c.id) : [];
    const uniq = xi.concat(bench).filter(c => TAGS["u_" + c.id]).map(c => TAGS["u_" + c.id].name + "(" + (realName(c.id) || c.name) + ")");
    const kp = T.kp && CARDS[T.kp] ? (realName(T.kp) || CARDS[T.kp].name) : "";
    const pers = E.persOfClub(id);
    rows.push({ sec: grp(id), id, name: T.name, real: realTeam(id) || "", tier: E.tierOf(id), form: T.form, pers: (COACH[pers] && COACH[pers].name ? COACH[pers].name : pers),
      kp, avg: avg.toFixed(1), titles, combos, uniq,
      xi: xi.map((c, i) => ({ no: c.no, role: roleOf(c, i), name: c.name, real: realName(c.id), rar: c.rar, sum: sum(c), age: c.age })),
      bench: bench.map(c => ({ no: c.no, role: (c.roles || [c.pos])[0], name: c.name, real: realName(c.id), rar: c.rar, sum: sum(c), age: c.age })) });
  }
  const li = p => "<li><b>" + h(p.role) + "</b>" + (p.rar && p.rar !== "W" ? '<em class="r r-' + h(p.rar) + '">' + h(p.rar) + "</em>" : "") + h(p.real || p.name) + (p.real ? "<i>" + h(p.name) + "</i>" : "") + "<i>" + p.sum + " ・ " + h(p.age) + "歳</i></li>";
  let main = "";
  for (const [k, l] of SECT) {
    const L = rows.filter(r => r.sec === k); if (!L.length) continue;
    main += section(k, l, L.length, ["クラブ", "段・陣形・監督", "称号・コンビ・固有", "先発", "控え"], L.map(r =>
      "<tr><td><b>" + h(r.real || r.name) + "</b>" + (r.real ? "<small>" + h(r.name) + "</small>" : "") + "<small>" + h(r.id) + "</small></td>" +
      '<td class="nw">段 ' + r.tier + "<small>" + h(r.form) + "</small><small>監督: " + h(r.pers) + "</small><small>KP: " + h(r.kp) + "</small><small>先発の能力 平均 " + r.avg + "</small></td>" +
      "<td>" + r.titles.map(t => '<span class="tg">' + h(t) + "</span>").join("") + r.combos.map(t => '<span class="tg">' + h(t) + "</span>").join("") +
      (r.uniq.length ? "<small>固有: " + h(r.uniq.join(" / ")) + "</small>" : "") + "</td>" +
      '<td><ul class="xi">' + r.xi.map(li).join("") + "</ul></td><td><ul class=\"xi\" style=\"columns:1\">" + r.bench.map(li).join("") + "</ul></td></tr>").join(""));
  }
  fs.writeFileSync(path.join(ROOT, "tools", "team_list.local.html"),
    page("相手チームの一覧", "(手元だけ・実名入り)全 " + rows.length + " クラブ ・ 世界のクラブの選手はたね " + SEED + " で作ったもの ・ 称号とコンビはリーグ戦の相手として", SECT, main), "utf8");
  const csv = [["区分", "id", "名前", "実名", "段", "陣形", "監督", "KP", "先発の能力 平均", "称号", "コンビ", "固有", "先発", "控え"]].concat(rows.map(r =>
    [SECT.find(s => s[0] === r.sec)[1], r.id, r.name, r.real, r.tier, r.form, r.pers, r.kp, r.avg, r.titles.join(" "), r.combos.join(" "), r.uniq.join(" "),
      r.xi.map(p => p.role + " " + (p.real || p.name) + " " + p.sum).join(" / "), r.bench.map(p => p.role + " " + (p.real || p.name) + " " + p.sum).join(" / ")]));
  fs.writeFileSync(path.join(ROOT, "tools", "team_list.local.csv"), "﻿" + csv.map(a => a.map(cv).join(",")).join("\r\n"), "utf8");
  return rows.length;
}

/* ================= 試合の外の出来事 ================= */
const EFF = {
  team: v => "チームに" + tagName(v), player: v => "選手に" + tagName(v),
  bet: v => Math.round(v[0] * 100) + "% で" + (v[1] ? tagName(v[1]) : "何もなし") + " / 外れると" + (v[2] ? tagName(v[2]) : "何もなし"),
  teamBet: v => "チーム: " + Math.round(v[0] * 100) + "% で" + (v[1] ? tagName(v[1]) : "何もなし") + " / 外れると" + (v[2] ? tagName(v[2]) : "何もなし"),
  fat: v => "選手の疲れ " + (v > 0 ? "+" : "") + v, teamFat: v => "全員の疲れ " + (v > 0 ? "+" : "") + v,
  fans: v => "ファン " + (typeof v === "number" ? (v > 0 ? "+" : "") + v : v), money: v => "資金 " + (v > 0 ? "+" : "") + v + "億",
  train: () => "次のチーム練習にその練習が加わる(1回だけ)", weak: () => "相手の弱みを突く(次の試合)", link: () => "ふたりの連携が深まる",
  spX2: () => "スポンサー収入 ×2", plan: () => "次の試合、相手の布陣の変更に備える", ob: () => "伝説の OB とつながる(大会で優勝すると招待状が必ず来る)"
};
const effTxt = o => { const k = Object.keys(o || {}); return k.length ? k.map(x => EFF[x] ? EFF[x](o[x]) : x + " " + JSON.stringify(o[x])).join(" ・ ") : "何も起きない"; };
const chList = ch => '<ol class="ch">' + ch.map(c => "<li>" + h(c[0]) + "<small>→ " + h(typeof c[1] === "object" ? effTxt(c[1]) : "親密度 +" + c[1]) + "</small></li>").join("") + "</ol>";
const chTxt = ch => ch.map(c => c[0] + " → " + (typeof c[1] === "object" ? effTxt(c[1]) : "親密度 +" + c[1])).join(" / ");

function events() {
  const SECT = [["tag", "出来事"], ["train", "練習の出来事"], ["sec", "秘書の会話"], ["scoop", "スクープ"], ["consult", "相談"], ["story", "ストーリー"], ["legend", "レジェンドマッチ"]];
  const csv = [["区分", "id", "文", "条件", "選択肢と結果"]];
  let main = "", n = 0;
  const add = (k, rows, head, tr) => { const s = SECT.find(x => x[0] === k); n += rows.length; main += section(k, s[1], rows.length, head, rows.map(tr).join("")); };

  // 出来事(→docs/23 §23.2)
  const pick = e => e.pick === "inj" ? "ケガをしたことがある選手" : e.pick === "cap" ? "キャプテン" : e.p ? "選手ひとり" : "チーム";
  const TE = E.TAG_EVENTS.filter(e => !e.tr);
  add("tag", TE, ["id", "文", "誰に", "選択肢 → 結果"], e => { csv.push(["出来事", e.k, e.q, pick(e), chTxt(e.ch)]);
    return '<tr><td class="nw">' + h(e.k) + "</td><td>" + h(e.q) + '</td><td class="nw">' + h(pick(e)) + "</td><td>" + chList(e.ch) + "</td></tr>"; });
  // 練習の出来事(→docs/26 §26.4)
  const need = o => o ? Object.entries(o).map(([k, v]) => ({ stad: "スタジアム", train: "練習場", tact: "戦術室", lounge: "ラウンジ", med: "メディカル" }[k] || k) + " " + v + " 段以上").join(" ・ ") : "";
  const TR = E.TAG_EVENTS.filter(e => e.tr);
  add("train", TR, ["id", "文", "条件・重み", "選択肢 → 結果"], e => { const t = Array.isArray(e.tr) ? e.tr.join(" / ") : e.tr; csv.push(["練習の出来事", e.k, e.q.split("{t}").join("「" + t + "」"), need(e.need) + " 重み " + e.w, chTxt(e.ch)]);
    return '<tr><td class="nw">' + h(e.k) + "</td><td>" + h(e.q) + "<small>練習: " + h(t) + "</small></td><td>" + h(need(e.need)) + "<small>重み " + h(e.w) + "</small></td><td>" + chList(e.ch) + "</td></tr>"; });
  // 秘書の会話(→docs/05 §5.12)。秘書ごとの言い方つき
  const secs = (E.SECS || []).filter(s => s.id !== "s0");
  add("sec", E.SEC_EVENTS, ["#", "文(白石 葵)", "ほかの秘書の言い方", "選択肢 → 親密度"], (e, i) => { const q = (E.SEC_EV_Q || [])[i] || {};
    csv.push(["秘書の会話", i + 1, e.q, secs.map(s => s.name + ": " + (q[s.id] || "")).join(" / "), chTxt(e.ch)]);
    return '<tr><td class="nw">' + (i + 1) + "</td><td>" + h(e.q) + "</td><td>" + secs.map(s => "<small>" + h(s.name) + ": " + h(q[s.id] || "") + "</small>").join("") + "</td><td>" + chList(e.ch) + "</td></tr>"; });
  // スクープ(→docs/38)
  const SC = Object.entries(E.SCOOPS);
  add("scoop", SC, ["名前", "新聞のうわさ", "秘書が調べた本当のこと", "選択肢 → 結果"], ([k, X]) => { csv.push(["スクープ", k, X.rumor + " ⇒ " + X.truth, X.name, chTxt(X.ch)]);
    return '<tr><td class="nw"><b>' + h(X.name) + "</b><small>" + h(k) + "</small></td><td>" + h(X.rumor) + "</td><td>" + h(X.truth) + "</td><td>" + chList(X.ch) + "</td></tr>"; });
  // 相談(→docs/39・docs/40)。性格ごとの打ち明け方と、いちばん合う言い方
  const PL = E.PERS_LABEL || E.PERS_IDS, best = TUNING.pers && TUNING.pers.consult;
  const CO = Object.entries(E.CONSULT);
  add("consult", CO, ["悩み", "性格ごとの打ち明け方(◎ = いちばん合う言い方)", "監督の言い方"], ([k, X]) => {
    csv.push(["相談", k, X.confess.map((t, i) => (PL[i] || i) + ": " + t).join(" / "), "", X.opts.map((o, j) => (j + 1) + ". " + o + "(◎ " + PL.filter((_, i) => best && best[i] === j).join("・") + ")").join(" / ")]);
    return '<tr><td class="nw"><b>' + h(k) + "</b></td><td>" + X.confess.map((t, i) => "<small>" + h(PL[i] || i) + ' <span class="best">◎' + (best ? best[i] + 1 : "") + "</span>: " + h(t) + "</small>").join("") + "</td><td>" + '<ol class="ch">' + X.opts.map(o => "<li>" + h(o) + "</li>").join("") + "</ol></td></tr>"; });
  // ストーリー(→docs/45 あたり。主役の選手と段)
  const steps = (E.STORY_STEPS || []).map((s, i) => "STEP " + (i + 1) + ": " + s.comps.map(c => E.COMPS[c] ? E.COMPS[c].name : c).join("・") + (s.legend ? "(伝説のチーム)" : " 段" + s.tier + (s.max ? "・最強" : "")));
  const ttl = id => { const t = (E.TITLES || []).find(x => x.id === id); return t ? t.name : id; };
  const SH = E.STORY_HEROES || [];
  add("story", SH, ["主役", "監督称号の条件・報酬", "進み方", "課題"], x => { const c = CARDS[x.id] || {}, nm = realName(x.id) || c.name;
    const grp = /GK|DF/.test(c.pos) ? "DF" : c.pos === "MF" ? "MF" : "FW", ms = (E.STORY_MISSIONS[grp] || []).map(m => (E.STORY_MIS_TXT[m] || m).split("{n}").join(nm));
    csv.push(["ストーリー", x.id, nm, ttl(x.title) + " ・ 報酬 " + x.pay, steps.join(" / ") + " ・ 課題: " + ms.join(" / ")]);
    return '<tr><td class="nw"><b>' + h(nm) + "</b><small>" + h(c.name) + " ・ " + h(x.id) + "</small></td><td>" + h(ttl(x.title)) + "<small>報酬 " + h(x.pay) + "</small></td><td>" + steps.map(s => "<small>" + h(s) + "</small>").join("") + "</td><td>" + ms.map(s => "<small>" + h(s) + "</small>").join("") + "</td></tr>"; });
  // レジェンドマッチ(→docs/44)
  const K = TUNING.lm || {};
  const LM = [{ k: "招待状", t: "大会(" + (K.comps || []).map(c => E.COMPS[c] ? E.COMPS[c].name : c).join("・") + ")で優勝したとき。OB の手がかり(スクープ)があれば必ず、無ければ " + Math.round((K.rareP || 0) * 100) + "%", r: "伝説の OB から招待状。1任期に1回" },
    { k: "レジェンドパック", t: "レジェンドマッチに勝ったとき", r: "1枚は勝った伝説のチームから確定。残り2枚は " + Math.round((K.packA || 0) * 100) + "% でオールタイムレジェンド" }];
  add("legend", LM, ["場面", "起きる条件", "結果"], x => { csv.push(["レジェンドマッチ", x.k, "", x.t, x.r]);
    return '<tr><td class="nw"><b>' + h(x.k) + "</b></td><td>" + h(x.t) + "</td><td>" + h(x.r) + "</td></tr>"; });

  fs.writeFileSync(path.join(ROOT, "tools", "event_list.local.html"), page("試合の外の出来事の一覧", "(手元だけ・実名入り)全 " + n, SECT, main), "utf8");
  fs.writeFileSync(path.join(ROOT, "tools", "event_list.local.csv"), "﻿" + csv.map(a => a.map(cv).join(",")).join("\r\n"), "utf8");
  return n;
}

const nt = teams(), ne = events();
console.log("tools/team_list.local.html / .csv  " + nt + " クラブ(たね " + SEED + ")");
console.log("tools/event_list.local.html / .csv  " + ne + " 件");
