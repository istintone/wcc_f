#!/usr/bin/env node
/* カードごとの能力・型・タグを JSON で書き出す(tools/gen_art_checklist.py が読む。手元の確かめ用)。

    node tools/card_facts.js > 出力.json

  能力(6つ)・カードの型・KP の型・スキル・型に合う特性・固有タグ(名前と効き目)・特別なコンビの仲間のタグ。
  packs/real.local.json があれば、固有タグの名前は実在の呼び名(uniques)にする
*/
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const setup = fs.readFileSync(path.join(ROOT, "src", "tests", "_setup.js"), "utf8");
const files = JSON.parse(setup.match(/const ENGINE_FILES=(\[[^\]]*\])/)[1]);
const OUT = ["CARDS", "TAGS", "COMBOS", "COMBO_FX", "PTYPES", "PT_TRAIT", "STYLES", "SKILLS"];
const src = files.map(f => fs.readFileSync(path.join(ROOT, "src", "js", f), "utf8")).join("\n\n");
const E = new Function(src + "\n;return {" + OUT.map(k => k + ":typeof " + k + "!=='undefined'?" + k + ":null").join(",") + "};")();
let REAL = {};
try { REAL = JSON.parse(fs.readFileSync(path.join(ROOT, "packs", "real.local.json"), "utf8")); } catch (e) { /* 無ければ公開版の名前 */ }
for (const id in REAL.uniques || {}) if (E.TAGS["u_" + id]) E.TAGS["u_" + id].name = REAL.uniques[id];

const out = {};
for (const c of Object.values(E.CARDS)) {
  const U = E.TAGS["u_" + c.id], tr = E.PT_TRAIT && E.PT_TRAIT[c.ptype], T = tr && E.TAGS["t_" + tr];
  const mates = Object.values(E.COMBOS).filter(x => x.special && x.ids.includes(c.id))
    .map(x => ({ name: x.name, desc: x.ids.length + "人 ・ " + (E.COMBO_FX[x.eff] ? E.COMBO_FX[x.eff][0] : x.eff), ids: x.ids }));
  out[c.id] = {
    st: [c.off, c.def, c.tec, c.pow, c.spd, c.sta],
    pt: E.PTYPES[c.ptype] ? E.PTYPES[c.ptype].name : c.ptype || "",
    kp: c.kp && E.STYLES[c.kp] ? E.STYLES[c.kp].name : "",
    skill: c.skill && E.SKILLS[c.skill] ? E.SKILLS[c.skill].name : "",
    trait: T ? T.name : "",
    uq: U ? { name: U.name, desc: U.desc, k: U.ufx && U.ufx[0] ? U.ufx[0].k : "" } : null,
    mates
  };
}
process.stdout.write(JSON.stringify(out));
