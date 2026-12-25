"use strict";
/* =========================================================================
   wcc_f — データと数値
   確率・係数・閾値はすべて TUNING に置く(ロジックに直書きしない)。
   座標系は「自軍フレーム」: h = 0(自陣ゴール) 〜 1(敵陣ゴール) / x = 0〜100(左右)
   ========================================================================= */

const STAT_MAX=20;
const STATS=["off","def","tec","pow","spd","sta"];
/**
 * 選手の型(→docs/32 §32.8)。役割の群(grp)ごとに3〜5つ。st … 6能力のひな形 [OFE, DEF, TEC, POW, SPE, STA](**合計はどれも 73**)。
 * 型は能力の配分と、試合の振る舞い(TUNING.ptype。特性タグと同じ語彙。→docs/30)を決める。
 * GK の OFE は「攻撃の起点(フィード)」: ロングキックの判定に使う(GK も6能力すべてを使う)
 */
const PTYPES={
  gk_stop:   { grp:"GK",  name:"ショットストッパー",       st:[8,17,11,15,10,12] },
  gk_sweep:  { grp:"GK",  name:"スイーパー",               st:[9,15,13,12,13,11] },
  gk_feed:   { grp:"GK",  name:"フィード",                 st:[13,15,13,12,9,11] },
  cb_stop:   { grp:"CB",  name:"ストッパー",               st:[6,17,9,16,12,13] },
  cb_build:  { grp:"CB",  name:"ビルドアップ",             st:[7,15,14,12,12,13] },
  cb_air:    { grp:"CB",  name:"空中戦",                   st:[7,16,9,18,10,13] },
  cb_cover:  { grp:"CB",  name:"カバー",                   st:[6,16,10,13,15,13] },
  sb_atk:    { grp:"SB",  name:"攻撃型",                   st:[11,11,12,9,16,14] },
  sb_def:    { grp:"SB",  name:"守備型",                   st:[7,15,11,12,14,14] },
  sb_in:     { grp:"SB",  name:"インサイド",               st:[9,12,15,10,13,14] },
  dm_anchor: { grp:"DMF", name:"アンカー",                 st:[8,15,14,13,10,13] },
  dm_destroy:{ grp:"DMF", name:"潰し屋",                   st:[7,16,11,14,11,14] },
  dm_regista:{ grp:"DMF", name:"レジスタ",                 st:[9,12,16,10,11,15] },
  cm_b2b:    { grp:"CMF", name:"ボックス・トゥ・ボックス", st:[12,12,12,12,11,14] },
  cm_maker:  { grp:"CMF", name:"司令塔",                   st:[11,10,16,10,12,14] },
  cm_runner: { grp:"CMF", name:"飛び出し",                 st:[14,9,13,12,13,12] },
  om_10:     { grp:"OMF", name:"10番",                     st:[14,7,17,10,13,12] },
  om_shadow: { grp:"OMF", name:"シャドー",                 st:[16,7,13,11,15,11] },
  om_creator:{ grp:"OMF", name:"チャンスメイカー",         st:[13,7,17,9,15,12] },
  w_drib:    { grp:"W",   name:"突破",                     st:[13,6,15,9,18,12] },
  w_cutin:   { grp:"W",   name:"カットイン",               st:[16,6,15,10,15,11] },
  w_cross:   { grp:"W",   name:"クロッサー",               st:[12,8,15,10,14,14] },
  w_play:    { grp:"W",   name:"ワイドの司令塔",           st:[14,7,16,9,14,13] },
  cf_poach:  { grp:"CF",  name:"点取り屋",                 st:[18,5,13,14,13,10] },
  cf_target: { grp:"CF",  name:"ターゲット",               st:[15,6,12,18,10,12] },
  cf_false9: { grp:"CF",  name:"偽9番",                    st:[15,6,16,11,13,12] },
  cf_speed:  { grp:"CF",  name:"スピード型",               st:[16,5,13,11,18,10] },
  cf_all:    { grp:"CF",  name:"万能型",                   st:[16,6,14,14,13,10] }
};
/** 役割(細かいポジション)→ 型の群 */
const PTYPE_GRP={ GK:"GK", CB:"CB", LSB:"SB", RSB:"SB", SB:"SB", DMF:"DMF", CMF:"CMF", OMF:"OMF", LMF:"W", RMF:"W", SMF:"W", LWG:"W", RWG:"W", WG:"W", CF:"CF", ST:"CF" };
const ptypesOf=role=>Object.keys(PTYPES).filter(k=>PTYPES[k].grp===PTYPE_GRP[role]);
/** 型のひな形(山と谷を tplK だけ平均へ寄せたもの。合計は変わらない) */
const ptypeSt=ty=>{ const t=PTYPES[ty].st, m=t.reduce((a,b)=>a+b,0)/t.length, k=TUNING.pack.tplK; return t.map(v=>m+(v-m)*k); };
// 能力の表記は本家に合わせた略号(→docs/06)
const STAT_LABEL={ off:"OFE", def:"DEF", tec:"TEC", pow:"POW", spd:"SPE", sta:"STA" };

const TUNING={
  // 判定の揺らぎ。攻守それぞれに独立して乗る(0.6〜1.4)
  rng:{ min:0.6, span:0.8 },
  // 時計。1ステップ = 1アクション。前後半それぞれ stepsPerHalf + アディショナル
  clock:{ stepsPerHalf:110, at1:[1,5], at2:[3,9] },
  // カードの位置 → 役割(→docs/02 §2.3)
  //   cfH … FW の高さのうち、ここより前が CF、後ろが ST(→docs/17。左右の端は高さにかかわらず LWG / RWG)
  zone:{ dfH:0.36, fwH:0.68, wide:27, dmfH:0.47, omfH:0.58, cfH:0.80 },
  // 役割の適性。own=得意な役割 / group=同じポジション(左右の反対側・CF⇔ST もここ。→docs/17)/ near=隣 / far=DF↔FW / gk=GKとフィールドの取り違え
  apt:{ own:1.0, group:0.90, near:0.76, far:0.62, gk:0.35 },
  // 盤面でカードを置ける範囲
  board:{ minH:0.14, maxH:0.94, minX:5, maxX:95, gkH:0.05 },
  // GK(→docs/02 §2.3a)。ペナルティエリアの中だけ動かせる。
  //   baseH   … ゴールライン上の定位置。ここより前に出たぶんが「飛び出し」(0〜1)
  //   sweep   … 飛び出したGKが裏へのボールに対応する強さ(定位置では0)
  //   follow  … シュートの左右に対して寄るべき量 / lat・latSpan … ずれの効き
  //   rush    … 飛び出しが近距離のシュートに効く量 / lob … 遠目のシュートに弱くなる量
  //   farH〜nearH … 「遠目」と「近距離」の境
  gk:{ minH:0.03, maxH:0.15, minX:28, maxX:72, baseH:0.05,
       sweep:0.9, follow:0.5, lat:0.15, latSpan:15,
       rush:0.12, lob:0.36, farH:0.72, nearH:0.90 },
  squad:{ subMax:3 },
  // ボールの位置に合わせて隊列全体が動く量(判定と描画で同じ値を使う)
  block:{ shiftK:0.34 },
  // 競り合い(→docs/02 §2.5)
  duel:{ th:0.40, atkW:0.30, defW:0.60, pressMin:0.30,
         sigH:0.17, sigX:0.20, markSpd:0.5, goalSide:0.55, beaten:1.35,
         covSig:1.6, covBase:1.0, covK:0.20 },
  // 空ける・塞ぐ(→docs/75)。空き具合(p.op −low〜1)は、いちばん近い相手との距離で決まり、続くほど深まる
  //   from/span … この距離が境目。from+span で全開、from−span で付かれきり(−low) / up … 深まる手数 / down … 塞がれる速さ(空く速さの何倍か)
  //   still/keep … 1手でこれより大きく動いた選手は、その手は空きが深まらず、たまった空きも keep 倍になる(置いて待つほど得。相手監督の歩幅はこれより小さい)
  //   recv/q … 受け手に選ばれやすさ・受けた形 / acc/shot/blk … 撃つときの枠・強さ・ブロックされにくさ / base … 流れの中のシュートの強さ(塞がれて減るぶんの得点を戻す)
  //   form … 開始時の陣形どうしの空きを差し引く割合(陣形の組み合わせだけで勝敗が決まらないように)。at 手目に、相手の守備が寄り終わった所で取り直す / floor … 差し引く空きの下限(付かれた所から始めても得にならない)
  //   drift … 相手監督が前の1人を空いた所へ流す: every 手ごとに行き先を選び、on 手のあいだ流れて、あとは持ち場へ戻る。横 rx・縦 rh の範囲へ、いつもの sp 倍の速さ
  //   dgFrom/dgSpan … 盤面の赤(危険)。自陣のゴールからこの高さより近いと赤くなり始める
  open:{ from:0.09, span:0.06, low:0.35, up:8, down:1, still:0.025, keep:0.5, form:0.85, floor:0, at:10, recv:0.4, q:0.15, acc:0.10, shot:0.24, blk:0.25, base:1.06,
         drift:{ every:50, on:18, rx:18, rh:0.08, sp:1, cost:0.15 }, dgFrom:0.54, dgSpan:0.15 },
  // 決め手の場面(→docs/76)。監督の手が効いたと数える条件: move … 動かした幅 / keep … 動かしてから何手まで / up … 動かしてから増えた空き / hot … 危ない相手とみなす赤さ / off … 塞いだとみなす空き
  //   重さ: goal ゴール / win 決勝点 / tie 同点弾 / late 終盤(lateMin 分から) / as アシストは少し軽く / ord 重なったときの順 / stop 止めた・block シュートを止めた / final 決勝の試合 / gap 同じ種類の場面を、話と記事にするまで空ける試合数(決勝点・同点弾は半分)
  hand:{ move:0.05, keep:45, up:0.3, open:0.4, hot:0.35, off:0.1, close:12, goal:10, win:6, tie:4, late:2, lateMin:75, as:2, ord:{ open:0, sub:0.5, shoot:1 }, stop:3, block:2, final:8, gap:{ open:1, sub:2, shoot:4, stop:4 } },
  // パスの受け手
  recv:{ sigH:0.20, sigX:0.22, atk:1.2, qMin:0.45, pull:0.5, wgIn:0.35 },
  // ボールの進み方
  chain:{ gainK:1.0, jit:0.25, toJit:0.06,
          strayFloor:0.15, strayFull:0.42, strayPass:1.6, deepCarry:0.35,
          spread:{ same:8, in:8, out:6, switch:8, box:22, any:0 } },
  // シュート(→docs/02 §2.6)
  shot:{ orderN:5, minH:0.62, forceH:0.55, base:0.03, depth:0.74, wideCut:0.35,
         dead:0.50, minRange:0.12, angle:0.35,
         thBlock:1.25, accBase:0.50, accTec:0.40, accRange:0.55,
         rangePow:1.0, gapPow:0.45, thGoal:1.13,
         rebound:0.25,
         // セットプレーからのシュート。PK は圧縮(gapPow)を掛けず、別の閾値で競る
         midH:0.80, pkAcc:0.90, thPk:0.66, hdrAcc:0.70, hdrPow:0.85, fkAcc:0.90, fkPow:1.10,
         // 流れの中のクロス(→docs/02 §2.15)。サイド(中央から xcWide 以上)からゴール前(xcDeep より深く)へ通ったら、受け手が xcP の率でそのまま頭で合わせる
         xcWide:22, xcDeep:0.82, xcP:0.5 },
  // 反則とセットプレー(→docs/02 §2.10)。**反則の入口は「守備側が競り勝った瞬間」だけ**
  //   foulCarry/foulPass … 止めたのが持ち運び / パスだったときに反則になる率
  //   boxCare            … エリア内では守備者が慎重になる(反則率に掛ける)
  //   yellow/red/pkCardK … 警告・一発退場の率と、PKになる反則での倍率
  //   boxH/boxX          … ペナルティエリア(この高さ以上・中央からこの幅以内)。**実寸**(奥行 16.5m/105m・
  //                        幅 40.3m/68m)。映像と盤面の線もこの値から引く
  //   setH               … これより前の反則はセットプレー。手前はその場で再開
  //   directH/directX/directP/wall … 直接狙える位置・狙う率・壁に当たる率
  //   thAerial/hdrShot   … 空中戦の閾値 / 競り勝ってそのまま撃てる率(残りはこぼれて続く)
  //   ckBlock/ckSave     … ブロック / セーブがコーナーになる率
  //   ckDuel/ckH         … この高さより深くで守備側が止めたとき、コーナーに逃げる率
  //   foulBlock          … エリア内のシュートブロックが反則(PK)になる率
  //   offBase/offSpan    … 最終ラインより前で受けたときのオフサイド率と、出すぎの幅
  rule:{ foulCarry:0.62, foulPass:0.43, boxCare:0.08,
         yellow:0.21, red:0.003, pkCardK:2.5, minPlayers:8,
         boxH:0.843, boxX:29.6, setH:0.60, pkH:0.895,
         directH:0.68, directX:26, directP:0.55, wall:0.24,
         thAerial:1.10, hdrShot:0.55, ckBlock:0.55, ckSave:0.40, ckDuel:0.40, ckH:0.85, foulBlock:0.03,
         offBase:0.22, offSpan:0.10 },
  // スタミナ(→docs/02 §2.7)
  //   perStep/perAct … 毎ステップ / プレーに関わるたびの消耗
  //   fatPow/fatK/fatMax … 消耗が能力に響く形。**減り始めは軽く、半分を切ると急に重い**
  //   tiredAt … これを切ると「足が止まった」と知らせる
  //   htRest  … ハーフタイムの回復量
  stam:{ perStep:0.0031, perAct:0.0105, staReduce:0.55, min:0.20,
         fatPow:1.5, fatK:1.3, fatMax:0.75, tiredAt:0.40, htRest:0.08,
         offBall:{ GK:0.5, CB:0.85, SB:1.2, DMF:1.1, CMF:1.15, SMF:1.25, OMF:1.0, WG:1.1, CF:0.9 },
         wear:{ off:0.5, def:0.5, tec:0.7, pow:0.3, spd:0.9, sta:0 } },
  // 相手監督(→docs/02 §2.8)。**プレイヤーと同じ「カードを動かす」しかできない**
  //   subMin/subAt/every … 交代(この分以降・このスタミナ未満・何ステップごとに見るか)
  //   atkMin/allOutMin   … 負けているとき、この分から前がかり / さらに前へ
  //   up/upLate          … 前がかりで隊列を上げる量
  //   defMin/narrow      … 勝っているとき、この分から中央を固める(左右の幅に掛ける)
  //   markH              … これより高い位置の相手を「前線」と見て最終ラインが付く
  //   markPull/markMax   … 付くときに左右へ寄る割合と上限
  //   stepH/stepX/gkStep … 1ステップに動かせる量(人の手でカードを動かす速さ)
  //   構えに合わせて**指示と KP**も変える(前がかり → ラインを上げ、allOutMin からプレスも /
  //   固める → ラインを下げる)。カードを前後に動かすのはやめ、指示で表す
  coach:{ subMin:55, subAt:0.50, every:8,
          atkMin:60, allOutMin:80,
          defMin:70, narrow:0.65,
          markH:0.62, markPull:0.4, markMax:10,
          stepH:0.012, stepX:1.5, gkStep:2.5,
          // 陣形の変更(→docs/13 §13.3)。ppMin/shieldMin … パワープレー・守備固めを始める分 / ppUp … 前線へ上げる高さ /
          //   ppSb・ppCb … SB・CB を上げる量 / shDown … 下げる FW の高さ / shWide・shDf … SMF・WG と DF を下げる量
          ppMin:78, shieldMin:75, ppUp:0.80, ppSb:0.12, ppCb:0.05, shDown:0.22, shWide:0.08, shDf:0.04,
          // 手薄なスペース(§13.4)。spaceEvery … 数え直す間隔(ステップ)/ sideGap … 左右の守備の人数の差 / pushN … 敵陣に入っている人数(裏を突く)
          spaceEvery:6, sideGap:2, pushN:8,
          // 点差で選ぶ交代(1試合1回)。tacMin … この分から
          tacMin:62,
          // 性格(§13.5)。atk/def … 構えの切り替えの分のずれ / space … スペースを狙い始める分(null は狙わない) / sub … 交代の分のずれ /
          //   shape … 陣形を変えるか / drawAtk … 同点でもこの分から前がかり(null はしない) / pp … パワープレーの分のずれ(null はしない)
          pers:{
            steady:  { name:"堅実",   atk:0,   def:0,   space:25,   sub:0,   shape:true,  drawAtk:null, pp:0 },
            quick:   { name:"即応",   atk:-15, def:-15, space:0,    sub:-10, shape:true,  drawAtk:null, pp:-5 },
            stubborn:{ name:"頑固",   atk:15,  def:15,  space:null, sub:5,   shape:false, drawAtk:null, pp:null },
            attack:  { name:"攻撃的", atk:-5,  def:10,  space:25,   sub:0,   shape:true,  drawAtk:72,   pp:-10 },
            careful: { name:"慎重",   atk:5,   def:-20, space:25,   sub:0,   shape:true,  drawAtk:null, pp:null } } },
  // KP(→docs/04)。1クラブに1人。試合中も変えられる。recv = どのスタイルでも KP にボールが少し集まる
  kp:{ recv:1.25 },
  // レアKP(→docs/11)。WORLD CLASS 以上のカードが ★5 で KP のときに発動
  //   buffK … スキルのバフの上乗せ分に掛ける倍率 / oppTier … 相手はこの強さの段以上で発動(自分は KP の特殊能力 ★5 かつランク G。→docs/15 §15.6)
  //   mvW … 技の札の選ばれやすさ / mvHold … 技を使ったときにモニターに名前を出す時間(ms) / cutMs … カットインの長さ(ms)
  // キャプテン(→docs/12 §12.4)。並びは CP適性 C / B / A / S
  //   sta … チーム全体のスタミナの減りを減らす割合 / back … 負けているときの全能力の上積み
  //   up … 任命したとき本人のやる気が上がる率(任期に1回まで)/ down … 任命したとき重荷で下がる率 / drop … 外された前のキャプテンのやる気が下がる率
  cap:{ sta:[0,0.02,0.04,0.06], back:[0,0.01,0.02,0.03], backMin:70, up:[0,0,0.45,0.7], down:[0.4,0,0,0], drop:0.5 },
  rare:{ buffK:2.0, oppTier:5, mvW:1.6, mvHold:650, cutMs:1300 },
  calls:{ cd:5, cdCombo:10, lateMin:70, deepH:0.78, deepGain:0.2, mateMs:1700 },   // 実況の言葉(→docs/52): 同じ元は cd 分に1回(コンビ・特別なコンビは cdCombo。スキル・スタイル・レアKP は同じ選手で1つの元)。deep … 裏へのパス(届いた深さ・前進)。mateMs … 特別なコンビのカットイン
  // スタイルのランク B / A / S / G(→docs/15 §15.5)。**チームの成長グラフだけで決まる**(選手の能力・連携・★は効かない)
  //   th … 必要な軸(2つなら低いほう)が A / S になる値。G は必要な軸がすべて金色 / k … 「得るもの」に掛かる倍率(失うものには掛からない)
  //   none … 成長グラフを持たないチーム(1試合だけのモード)のランク
  // ssCap … KP の選手の特殊能力の★(0〜5)で決まるランクの上限(→docs/14 §14.184)。グラフのランクと、この上限の低いほう
  rank:{ th:[40,75], k:{ C:0.6, B:0.8, A:1.0, S:1.25, G:1.5 }, none:"A", ssCap:["C","B","B","A","S","G"] },
  // 連携(→docs/04 §4.6)。段は 1〜3
  //   pass … 線で結ばれた2人のパスに、段ごとに乗る強さ
  //   full … 盤面に居る線の段の合計の満点の目安
  link:{ pass:0.04, full:50 },
  // 監督の指示(→docs/04 §4.9)
  //   line … ラインを上げる/下げるで隊列がずれる量
  //   sideOn/sideOff … 重視したサイドの選手 / 逆サイドの選手が受け手に選ばれる倍率
  //   pressHigh/pressLow/pressSta … プレス指示の守備の強さ(敵陣/自陣)とスタミナ消費
  //   lineBeaten … ラインを上げたぶん、裏を取られたときに戻れなくなる強さ
  //   lineAtk    … ラインを上げたぶん、敵陣での攻撃に人数が掛かる(下げれば減る)
  //   lineDef    … ラインを下げたぶん、自陣の守備が堅くなる(上げれば薄くなる)
  // 監督の指示 = 十字の戦術ボタン + キーパー(→docs/04 §4.9b)。どれも同時に点けられる
  //   line…カウンターで隊列を下げる量 / lineBeaten・lineAtk・lineDef…隊列の高さの得失(スタイルの push にも効く)
  //   sideOn・sideOff…サイド攻撃で受け手に掛ける倍率 / press*…プレス
  //   center・side・both…手(チャンネル)の行き先ごとの重み(in=真ん中へ / out=外へ / box=エリアへ / switch=逆サイドへ)
  //   centerCarry…中央突破の持ち運び / counterTo・counterN…カウンター: 自陣で奪ってから counterN 手のあいだ、裏へのボールの重み
  //   counterK…その間の攻めの通りやすさ(相手の守備が整う前)
  //   keeper*…キーパー: GK の定位置を上げる量・裏の処理・ループへの弱さ・GK のスタミナ消費
  ins:{ line:0.05, lineBeaten:3, lineAtk:2.4, lineDef:1.6, sideOn:1.6, sideOff:0.6, pressHigh:1.12, pressLow:0.97, pressSta:1.12,
        center:{ in:1.8, box:1.2, out:0.5, switch:0.5 }, centerCarry:1.3,
        side:{ out:1.4, box:1.15, in:0.75 }, both:{ out:1.7, switch:2.0, in:0.65 },
        counterTo:2.6, counterN:4, counterK:1.15,
        // サイド攻撃(→docs/02 §2.15)。指示した側で競るとき、相手のそのサイドの守備(自陣にいる人)が flankN 人より少ないほど通りやすい
        flankX:15, flankH:0.55, flankN:2, flankK:0.14, flankMin:0.8, flankMax:1.3,
        keeperH:0.05, keeperSweep:2.2, keeperLob:1.25, keeperSta:1.3 },
  // スタイルの細かい条件
  //   lateMin … 「終盤」とみなす分 / zoneNear … エリア支配が効く、持ち場からの距離
  //   fastOwn … ロングカウンターが「自陣で奪った」とみなす高さ
  style:{ lateMin:70, zoneNear:0.20, deepH:0.75 },
  // クラブ運営(→docs/05)
  //   termLen     … 1任期の試合数
  //   tierStat    … 相手クラブの強さの段(1〜5)ごとの、能力のひな形からのずれ
  //   statNoise   … 能力のばらつき / linkBase … 連携の線の本数の下限(段のぶん増える)
  //   leagueTiers … リーグの格(1〜3)ごとの、同じリーグに入る7クラブの段
  //   promoteRank … 周の終わりにこの順位以内なら、リーグの格(Div)が上がる / relegateRank … この順位以下なら下がる(→docs/19)
  //   premierGraph … Premier Div の相手の成長グラフ(育成レベル最大。KP の軸は金色)
  //   prize       … 賞金(億)。cup は格ごとの1勝ぶん。優勝は titleK 倍が上乗せ
  //   linkTier    … 段1つごとに増える線の本数 / tierGraph … 段ごとの成長グラフの値(相手は育成しない代わり)/ tierGold … この段以上は既定の KP の軸が金色
  club:{ termLen:100, tierStat:[-0.55,0.15,0.75,1.45,2.15], statNoise:1.2, linkBase:6, linkTier:4,
         tierGraph:[25,45,60,75,90], tierGold:5, premCupUp:["PRE","ENT","KINGS"], friendlyUp:1,
         leagueTiers:[[1,1,2,2,2,3,3],[2,2,3,3,3,4,4],[4,4,5,5,5,5,5]], promoteRank:2, relegateRank:7, premierGraph:100,
         prize:{ league:1, leagueRank:[12,7,4,2,1,0,0,0], gradeK:[1,1.6,2.4], friendly:0.3, titleK:4,
                 cup:{ E:1.5, D:2, C:3, B:5, A:7, S:10 } },
         historyMax:120,
         // 相手も育成済みのチーム(→docs/31 §31.2)。段1〜5ごと。is0・is1 … 先発の個人能力の★の平均(任期の初め・終わり)
         //   aw0・aw1 … 覚醒している人数(初め・終わり)/ ss … KP の特殊能力の★ / isSpread … ★のばらつき(±)
         oppGrow:{ is0:[0,0.5,1,2,3], is1:[1,1.5,2.5,3.5,4.5], aw0:[0,0,0,1,2], aw1:[0,0,1,3,5], ss:[1,2,3,4,5], isSpread:1,
           // 調子(→docs/31 §31.3)。段ごとの [絶不調, 不調, 好調, 絶好調] の割合。倍率は自分と同じ TUNING.grow.mot.mul。ケガは出さない
           mot:[[0.15,0.35,0.40,0.10],[0.10,0.30,0.45,0.15],[0.10,0.25,0.45,0.20],[0.05,0.20,0.50,0.25],[0.05,0.15,0.50,0.30]],
           // 相手監督(→docs/31 §31.4)。mabRank … 段ごとのチームスタイルの熟練度(0 = I 〜 3 = マスター)/ mabPers … 性格ごとに選ぶ3つ
           //   htSpec … この段以上は特殊練習の指示も使う(未満は初めからの3つだけ)
           mabRank:[0,0,1,2,3], htSpec:3,
           mabPers:{ steady:["dfc","duel","leader"], quick:["counter","hotline","half"], stubborn:["post","setpiece","morale"],
                     attack:["center","side","spurt"], careful:["dfc","saving","stamina"] } } },
  // 育成(→docs/05 §5.3〜5.6)
  //   startOff/startKeep … 任期の初めの能力のずれ(2026-11-27 から 0。→docs/14 §14.208)。startKeep 以下の能力は覚醒でも上げない
  //   spChance … 練習の枠が特殊練習に差し替わる率(施設レベル1つごと)
  //   ind  … 個人能力。need=★1〜4に要る経験 / awake=★4から兆しまで / train・trainFit・match=もらえる経験
  //          starUp=★1つで伸びる能力 / awakeP=フレンドリー勝利で覚醒する率 / awakeNew=覚醒のポイントの2つ目から、まだ上がっていない能力に振る率(→docs/14 §14.207)
  //   sp   … 特殊能力。meet=ミーティングの経験 / train=特殊練習の星1つぶん / qOk・qNg=3択が合ったとき・外したときの成功率
  //          failKeep=失敗で残る経験の割合 / star5P=フレンドリー勝利で★5になる率 / buff=★1つでバフが強まる割合
  //   link … 連携。need=薄線・太線に要る経験 / match=一緒に試合に出た経験 / lounge=大成功・成功・失敗の経験
  //          pFit・pMid・pBad=3択が合う手・次点・合わない手のときの [大成功, 成功, 失敗] の率
  //          hintNoise=ラウンジの様子の文が、本当の相性と1つずれて見える率 / trustK=2人の信頼度の段(平均)1つごとに、失敗のぶんが成功に回る率
  //   ★突破(→docs/14 §14.108): qOk・qNg に、信頼度の段 qTrust[段]・監督と選手の動物の相性 qAni[悪い/ふつう/良い] を足し、qMin〜qMax に収める
  //          goldP=黄金線になる率(**1試合に生まれる黄金線は1本まで**)
  //   graph… チームの成長グラフ(→docs/15)。軸は 0〜max。対角の2軸の合計は器 cap(+ 戦術室の段ごとに capFac)を超えない
  //          basic=基本練習 / up・upAll・down=特殊練習(上げる軸・全軸のとき・下げる軸)。戦術室の facK が掛かる
  //          breakP=MAX の軸を伸ばす練習で限界突破(金色・固定)する率 / golden=金色が3つそろったときの黄金期(全員が絶好調)の試合数
  //   set  … セットプレイの練習。星1つぶん / 上限(FK・CK・PK に掛かる)
  //   mot  … モチベーション(ケガ/絶不調/不調/好調/絶好調)の倍率と、上下する率
  //   int  … 練習の強度(軽め/普通/ハード)。k=経験とグラフの伸び / fat=たまる疲労
  //          matchLoad=試合に出たぶんの疲労 / recover=次の試合までに残る割合 / fatMax=上限 / tiredSign=「！」が付く疲労
  //   age  … 年齢による違い(→docs/05 §5.4)。若いほど育ちやすいが、やる気の上下が大きい
  //          band=年齢の区切り / grow=区切りごとの伸びやすさ / swing=やる気の上下の起きやすさ
  //   abil … 能力による違い。得意な2能力の平均が ref より高いほど、伸びが遅い(1ごとに k、lo〜hi に収める)
  //   育成の釣り合いの基準(→docs/08 §8.5): 1人に5〜10試合ぶん集中すると覚醒。関わらない選手は練習と試合だけでは★1〜2どまり
  //          ind.train・trainFit・spTrain・match = 全員に入る経験(小さく) / comm.ind = 個人練習で入る経験(大きく)
  //   comm … コミュニケーション。max=1試合の回数 / ind=個人練習の経験 / talk・talkLow=ケアで上がるやる気(落ちている選手は2段)
  //          missRate=この採点より低いと「ミスの場面」の話しかけ / consultMot・consultFat=相談で合う言い方を選んだときの、やる気の上乗せと疲れの抜け(→docs/39)
  grow:{ startOff:0, startKeep:6, spChance:0.12, evTrainK:1.3, trainEvP:0.10,   // イベントのレア訓練: 経験の倍率・試合ごとに出来事が起きる率(→docs/26 §26.4)
         ind:{ need:[35,65,92,127], awake:54, train:0.4, trainFit:0.4, spTrain:0.4, match:0.3, starUp:0.5, awakeP:0.6, awakeNew:0.5,
              // 自分の選手の伸び幅(→docs/55 案A): ★1つで myStarUp × rarK、覚醒のポイントも × rarK。starUp は相手クラブの育ち(club.js)のまま
              //   ATLE は 0(初めから完成品。★はレアKPや特別な動きのためだけ)
              myStarUp:1.0, rarK:{ W:1.8, B:1.4, K:1.0, L:0.5, A:0 } },
         join:{ from:1 },   // 途中加入(→docs/55 案C): 任期のこの試合数から入れた選手に「伸びしろ」(チームの★の平均に届くまで経験 ×2)
         // dup … 重なったカード(→docs/08 §8.12)。indK … 重なり1枚ごとの個別指導の経験の上乗せ / max … 数える枚数の上限
         //   awakeP … 覚醒で上がる値 1/2/3 の率(重なりなし)/ awakeStep … 重なり1枚ごとに足す率(1 から引き、2・3 に足す)
         commSignK:0.8,   // コミュニケーションの「！」: 次の★・連携の段まで 80% 以上なら付ける
         // ラウンジの吹き出しの印(→docs/47 §47.8): 黄金線の兆しか、次の段まで k 以上の組のうち、上位 pairs 組の選手だけに付ける
         loungeSign:{ k:0.9, pairs:2 },
         dup:{ indK:0.1, max:5, awakeP:[0.7,0.25,0.05], awakeStep:[-0.08,0.03,0.05], awakeAdd:1 },   // awakeAdd … 覚醒で上がる値に足す(1〜3 → 2〜4。覚醒の価値を上げる。→docs/47 §47.8)
         sp:{ need:[16,24,32,40], awake:40, meet:14, train:1, qOk:0.70, qNg:0.30, qTrust:[0,0.05,0.10,0.15], qAni:[-0.05,0,0.08], qMin:0.10, qMax:0.95, failKeep:0.5, star5P:0.6, buff:0.05,
              // ミーティングは周りにも効く(→docs/08 §8.3・docs/05)。呼んだ先発の、SQUAD の盤面で近い先発 max 人まで(距離 r 以内)
              //   se … 周りに入る特殊能力の経験(meet に対する割合) / up … ★突破が成功したとき周りのやる気が上がる率 / down … 失敗で下がる率
              near:{ r:0.35, max:[1,2,3,3], trust:1, se:0.35, up:0.5, down:0.3 } },   // max … 呼んだ選手の信頼の段ごとの人数 / trust … 聞く側に要る信頼の段(→docs/58 §58.11)
         // bonus … 試合で入る連携の経験の倍率(重なる)。同じ国籍 / 同じ実在クラブ / 同じ動物。nat・club が同じなら相性が悪くても薄線まで育つ
         link:{ need:[10,30], match:1, lounge:[8,4,0], goldP:0.5, hintNoise:0.25, bonus:{ nat:1.5, club:1.5, ani:1.3 },
                pFit:[0.60,0.35,0.05], pMid:[0.15,0.60,0.25], pBad:[0.05,0.35,0.60], trustK:0.04 },
         graph:{ basic:4.5, up:4, upAll:1.7, down:2.5, max:100, cap:130, capFac:[0,4,8,12], breakP:0.3, golden:3, statK:[0.5,1,2,4], statGold:5 },   // statK … 軸が 25%・50%・75%・100% で、その能力に全員 +。金色は statGold(→docs/55 §55.9)
         set:{ per:0.02, max:0.2 },
         mot:{ mul:[0.80,0.92,0.97,1.02,1.06], start:3, winUp:0.35, loseDown:0.30, drawSwing:0.15,
           // 控え(→docs/08 §8.4): 出番の無い試合が benchGrace 続くと下がり始める。勝てば控えも少し上がる。
           // どの選手も、何も起きなかった試合では普通(start)へ revert の率で戻る
           benchGrace:3, benchDown:0.25, teamWinUp:0.12, revert:0.15 },
         int:{ k:[0.5,1.0,1.6], fat:[0,0.02,0.05], matchLoad:0.02, recover:0.4, fatMax:0.20, tiredSign:0.04 },
         // 休憩(チーム練習の代わりに1手使う): 疲労が keep の割合まで抜け、普通より下の選手は motUp の率で1段戻る。経験は入らない
         rest:{ keep:0.3, motUp:0.6 },
         // 見える化: 連携の経験がこの割合を超えた組を「育ちそう」として点線で出す / 信頼度(絆)の段の区切り
         soon:0.6, trust:[3,8,15],
         comm:{ max:3, ind:20, talk:1, talkLow:2, missRate:6.0, consultMot:1, consultFat:0.04 },
         age:{ band:[21,24,28,31], grow:[1.40,1.20,1.00,0.85,0.70], swing:[1.6,1.25,1.0,0.75,0.55] },
         abil:{ ref:14, k:0.04, lo:0.80, hi:1.20 } },
  // 任期の終わり(→docs/05 §5.8)
  //   follow/bondMin … 次の任期についてくる選手の数の上限 / 要る絆
  // 監督の年俸(→docs/28): 今の年俸 pay を任期の評価 P で上げ下げする。pay0 … 新しい監督の年俸(億)/ payMin … 下限
  //   req … 求められる評価 R = a + b × log10(1 + pay / c) / up … 上がる係数 = k ÷ (1 + (pay / s)^e) / dn … 下がる係数 = k × (1 + (pay / s)^e) / bump … 安い年俸の底上げ(最大)
  //   w … 評価の重み(title 称号の格 / win 勝率 ÷ winRef)/ cup … 大会の格ごとの優勝 / lg … Div ごとのリーグ優勝 / cupMax … 優勝の合計の上限
  //   mis … クラブの目標(CLUB MISSION)は評価ではなく年俸に直接: 達成で × (1 + up0 ÷ (1 + (pay / upS)^e))、未達で × (1 − dn0 × (1 + (pay / dnS)^e))。own … オーナーの指令1つはその割合の何倍か(→docs/28 §28.10)
  //   rankAt … 監督ランク(1〜5)に要る今の年俸(億)
  term:{ follow:3, bondMin:40, bondDecay:{ bench:5, starter:8 },   // 絆は1任期で上位が 50〜90。呼ばない選手は控え5試合・先発8試合ごとに −1(→docs/58 §58.8)
        pay0:0.3, payMin:0.3, req:[0.12,0.28,8], up:[1.1,14,1.15], dn:[0.35,90,2.2], bump:1.0,
    w:{ title:0.10, win:0.12, winRef:0.65 }, mis:{ up0:0.12, upS:25, dn0:0.10, dnS:90, e:1.5, own:0.4 }, cup:{ E:0.02, D:0.03, C:0.05, B:0.07, A:0.10, S:0.14 }, lg:[0,0.04,0.07,0.12], cupMax:0.35,
    rankAt:[5,15,35,70] },
  // クラブオファー(→docs/16)。size … 規模ごとの1部での幅(fans・money は部で divK 倍)・成長グラフの初めの幅・スタジアムの段・施設の段
  //   lean … 地域の得意な軸に足す / spread … 監督の格からの差が 0・±1 になる率(残りが ±2)
  //   rareP・rareSal・rareMax … レアオファーの率(累計の年俸 1億ごとに rareSal 増える。上限 rareMax)/ oilMoney … オイルマネークラブに足す資金
  //   target … 期待の格(1〜7)ごとの、任期の獲得賞金の期待値(億)/ targetSal … 届いたときの年俸の上乗せ(× 期待の格)
  //   misP … 期待の格ごとの、大会の初戦のあとにオーナーの指令が出る率 / misWin・misLose … 指令の達成・失敗の年俸(× 期待の格)
  offer:{ size:{ weak:{ fans:[4000,6000],   money:[0,10],   graph:[0,0],   stad:1, fac:0 },
                 mid: { fans:[9000,13000],  money:[10,30],  graph:[10,20], stad:1, fac:0 },
                 big: { fans:[18000,26000], money:[30,60],  graph:[20,35], stad:2, fac:1 },
                 mega:{ fans:[32000,45000], money:[60,100], graph:[35,50], stad:3, fac:1 } },
          divK:[1,0.7,0.5], lean:15, spread:[0.6,0.32], rareP:0.05, rareSal:0.003, rareMax:0.25, oilMoney:100,
          target:[110,125,150,180,205,235,280], targetSal:4,
          misP:[0.1,0.17,0.24,0.31,0.38,0.45,0.5], misWin:4, misLose:3 },
  // カード(→docs/06)
  //   rate  … 払い出しのレアリティの率(白 / 黒 / ワールドクラス / レジェンド)
  //   trait … 特徴(+/−)1つぶんの能力 / lowK … 低い能力(6以下)に格が乗る割合
  //   gradeBase/gradeK … 格を能力のずれに換算する: (格 − base) × K。相手の段(段4 ≒ +0.4 / 段5 ≒ +1.1)に揃える
  // フラグメント(→docs/48): w … 交換で出る属性の重み(CLUB・NAT・ERA は出にくく)/ rareW … RARE の重み(交換したカードのレア度ごと)/ gradeK … グレードごとのレアの率の上乗せ(→docs/51 §51.8)/ slots … リーグの格(2nd・1st・Premier)ごとに組める数 / season … ふつうのカードのシーズン
  // RIVALS(→docs/49 §49.1): pers … 相手の監督の称号ごとの、試合で操作する監督の性格(→docs/13)
  rivals:{ pers:{ legend:"steady", emperor:"stubborn", master:"careful", magic:"quick", heir:"steady", assassin:"attack", factory:"steady",
    tactician:"careful", fickle:"quick", fighter:"attack", native:"steady", wander:"quick", rookie:"steady" } },
  frag:{ w:{ POS:24, AGE:20, KP:20, SEASON:12, NAT:10, CLUB:8, ERA:4 }, rareW:{ W:0, B:2, K:6, L:10, A:14 }, gradeK:{ W:0, B:0.15, K:0.5, L:1, A:1.5 }, slots:[1,2,3], season:"25-26" },
  pack:{ rate:{ W:0.598, B:0.30, K:0.085, L:0.015, A:0.002 }, oilK:2,   // A … オールタイムレジェンド(→docs/43。500枚に1枚) / oilK … オイルマネー(レアスポンサー)のときの金パック(K・L)の率の倍率(→docs/23)
    trait:1.5, lowK:0.5, gradeBase:1.4, gradeK:0.8,
    // 選手のブラッシュアップ(→docs/32 §32.8): 特徴は + / − 1つで traitU。格は平均 gradeMid を境に gradeK2 で広げ、
    // 上がる分は強い能力から gradeW の比で厚く乗せる(下がる分は均等)
    //   tplK … 型のひな形の山と谷を、平均へ寄せる割合(1 = そのまま)。平均の合計と 20 の数で合わせた(→docs/32 §32.9)
    traitU:0.7, gradeMid:1.7, gradeK2:1.8, gradeW:[1.6,1.3,1.0,0.7,0.5,0.4], tplK:0.75,
    // めくる前の予兆(→docs/07 §7.12)。裏の光り方はレア度どおり。promo の割合で、一段下の光り方から途中で本来の光り方へ上がる
    promo:{ B:0.15, K:0.35, L:0.5 }, promoMs:1300,
    atleMs:1500,
    hid:{ premK:1.3, titleK:3, titleGrades:["A","S"] } },   // 隠れた率(画面に出さない。→docs/58 §58.4 C10): Premier の間 ×premK、A 以上の大会と Premier のリーグの優勝の直後の1枚 ×titleK   // atleMs … オールタイムレジェンドは金になってから、この長さのあとで黒い金に染まる(→docs/14 §14.231)
  // 試合の採点(→docs/07 §7.12)。base 点から足し引きして 0.5 刻み・min〜max に収める。記録(イベント)だけから数える
  //   goal/assist … 得点・最後のパス / onT/miss … 枠内・枠外 / passOk … 通したパス・運び(合計は passMax まで)
  //   lost … 奪われた / won … 奪った / save・block … 止めた / concede … 失点(GK) / concedeDf … 失点(DF 1人あたり)
  //   win/lose … 勝ち負け(出た全員) / foul・red … 反則・退場
  rate:{ base:6.0, goal:1.0, assist:0.5, onT:0.1, miss:-0.05, passOk:0.03, passMax:0.6, lost:-0.06, won:0.08,
    save:0.25, block:0.15, concede:-0.35, concedeDf:-0.15, win:0.3, lose:-0.3, foul:-0.05, red:-1.5, min:3.5, max:10 },
  // PK戦。5人ずつ蹴り、決まらなければ1人ずつ。maxKicks は打ち切り(暴走を防ぐ安全網)
  pso:{ kicks:5, maxKicks:30 },
  // クラブの経営(→docs/08 §8.9・docs/05 §5.13)。お金の単位は億
  //   fans0/fansMin … 初めのファン数・下限 / fill … ファンのうち観客になる割合 / price … 1人あたりの入場料
  //   cupK・finalK・friendlyK … 試合の大きさで観客が変わる倍率 / fansWin・fansDraw・fansLose … 1試合ごとのファンの増減
  //   fansStadK … スタジアムの段ごとに勝ったときの増え方が増す割合 / fansTitle・fansPromo・fansStad … 優勝・昇格・改修で増えるファン
  //   stad … スタジアムの段(cap 収容人数 / cost 改修の費用)/ chanceK … 優勝・昇格のときの改修費の割引 / cool … 見送ったあと知らせない試合数
  //   facCost … 施設の段ごとの費用 / facK … 練習場・戦術室・ラウンジの効き目(経験の倍率)/ medFat … 疲労の残り方 / medHeal … ケガの治りやすさ
  // incomeK … 入る資金(賞金・入場料・スポンサー・賞)にまとめて掛ける。施設を全部は育てられない程度に絞る(→docs/47 §47.9。0.7 → 0.5 は docs/51 §51.10)
  biz:{ incomeK:0.5, fans0:6000, fansMin:2000, fill:0.9, price:0.00006, cupK:1.25, finalK:1.6, friendlyK:0.6,
        fansWin:260, fansDraw:60, fansLose:-120, fansStadK:0.15, fansTitle:2500, fansPromo:4000, fansStad:3000,
        stad:[ { cap:8000,  cost:0,   name:"地方の小さなスタジアム" }, { cap:15000, cost:20,  name:"スタンドを広げたスタジアム" },
               { cap:25000, cost:40,  name:"照明塔の立つスタジアム" }, { cap:40000, cost:80,  name:"大きなスタジアム" },
               { cap:60000, cost:130, name:"屋根付きの大スタジアム" } ],   // 費用は1任期の稼ぎ(80〜250億)で配分する前提(→docs/05 §5.13 2026-11-23)
        // sp … スポンサー(→docs/05 §5.14)。マスタは club.js の SP_IND(業種 × ☆1〜5)
        //   rankFans … ☆2〜5 が届くファン数(その7割でも、リーグの格 rankGrade か今の任期の優勝 rankTitles があれば届く)/ pay … ☆ごとの1試合の収入
        //   eff … 報酬の効果の大きさ(☆1〜5)。care・careSec・indSec・loungeSec は率、loungeOk は大成功に足す率、indExp・loungeExp は経験の倍率、
        //         noFat は試合の疲労の倍率、injury はケガの起きやすさの倍率、bench・keepForm はやる気が下がる率の倍率
        sp:{ rareP:0.08, rarePay:1.6,   // レアスポンサー: 候補を出すたびに出る率・☆5 の収入の倍率(→docs/05 §5.14)
             rankFans:[12000,25000,45000,70000], rankGrade:[2,2,3,3], rankTitles:[1,1,2,3], pay:[0.2,0.4,0.7,1.1,1.6],
             eff:{ care:[0.3,0.45,0.6,0.8,1], careSec:[0.15,0.25,0.35,0.45,0.6], indExp:[1.1,1.15,1.2,1.3,1.4], indSec:[0.15,0.25,0.35,0.45,0.6],
                   loungeOk:[0.05,0.08,0.12,0.16,0.2], loungeExp:[1.1,1.15,1.2,1.3,1.4], loungeSec:[0.1,0.15,0.2,0.3,0.4],
                   noFat:[0.85,0.75,0.65,0.5,0.35], injury:[0.8,0.65,0.5,0.35,0.2], bench:[0.7,0.5,0.35,0.2,0], keepForm:[0.7,0.5,0.35,0.2,0] } },
        chanceK:0.8, cool:8, facCost:[15,35,60,90,130], facK:[1,1.1,1.2,1.3,1.4,1.5], medFat:[1,0.9,0.8,0.7,0.6,0.5], medHeal:[0,0.1,0.2,0.3,0.4,0.5] },
  // 称号のセット(→docs/10 §10.2 B)。favorW … 系統に合う特殊練習の重み / 称号ごとの効き目:
  //   spK 特殊練習が出る率の倍率 / cupKeep 大会で負けたときにやる気が下がる率の倍率 / qOk ★突破の成功率に足す / indK 個人練習の経験の倍率
  //   meetK ミーティングの経験の倍率 / loungeOk ラウンジの大成功に足す / giant 格上に勝ったとき出た選手のやる気が上がる率 / setK セットプレイの伸びの倍率
  //   youngK 21歳以下の伸びやすさの倍率 / benchK 控えのやる気が下がる率の倍率 / winUpK 勝ってやる気が上がる率の倍率
  tset:{ favorW:4, legend:{ spK:2 }, emperor:{ cupKeep:0.25 }, master:{ qOk:0.14 }, factory:{ indK:1.2 }, magic:{ meetK:1.2 },   // 効き目はおよそ倍(→docs/58 §58.4 C8)
    heir:{ loungeOk:0.16 }, assassin:{ giant:0.9 }, tactician:{ setK:1.4 }, native:{ youngK:1.2 }, fickle:{ benchK:0.25 }, fighter:{ winUpK:1.6 } },
  // 監督能力(→docs/10 §10.2 C)。max … 1試合にセットできる数 / rankAt … ランク(I・II・III・マスター)に要る使った試合数 / rankK … ランクごとの効き目の倍率
  //   base … ランク I の効き目(MAB の説明を参照)
  mab:{ max:3, rankAt:[0,30,100,250], rankK:[1,1.4,1.8,2.5], capByRank:[1,1,2,2,3],   // capByRank … 監督ランク1〜5で届くランクの上限(II・II・III・III・マスター)
    // 全員・グループの力に掛かるもの(center・side・dfc・morale・spurt)は、ほんの少しでも勝敗に大きく響くので小さくしてある
    base:{ center:0.005, side:0.008, counter:0.08, post:0.05, duel:0.05, hotline:0.017, leader:0.05, half:0.01, dfc:0.007,
           stamina:0.017, morale:0.002, setpiece:0.05, saving:0.014, spurt:0.01 } },
  // ハーフタイムの指示(→docs/10 §10.8)。unlock … 覚えるのに要る同じ特殊練習の回数 / max … 登録できる数 / timer … ハーフタイムに選ぶ時間(ミリ秒)
  //   allK … 上がる軸がオフェンス・ディフェンスのときの力の倍率 / otherK … ほかの軸(受ける・追う・防ぐ・スタミナ・空中戦)の倍率
  //   downR … 下がる軸の効き(上がる軸に対する割合)/ basicK … 初めから使える指示の効き / graph … 後半のあいだ成長グラフに足す量(ランクが上がることがある。金色は変わらない)
  // unlock … 称号のレア訓練を何回で指示を身につけるか(任期の中だけ。→docs/26 §26.5)/ budget・stamMul・posMul・kMax … 指示の強さをそろえる物差し / stamK … 消耗の指示のスタミナの減り
  ht:{ unlock:3, budget:1.2, stamMul:1.25, posMul:1.6, kMax:2, stamK:1.5, max:3, timer:15000, flip:2600, keepMs:1400, allK:0.012, otherK:0.05, downR:0.6, basicK:0.5, graph:8 },
  // クラブ新聞(→docs/07 §7.13)。max … 残す記事の数 / recent … HOME に出す直近の試合の数
  paper:{ max:30, recent:5 },
  // 秘書(→docs/08 §8.7)。lv … 親密度の段の境目(他人行儀 → 打ち解けた → 信頼 → 右腕 → 相棒 → 最良のパートナー。右腕から上は 2026-12-09。→docs/53 §53.3)/ follow … 段ごとのフォローの率
  //   match … 試合のたびの親密度 / title … 大会の優勝1つの親密度 / eventP … 試合のあとに監督室の会話が起きる率
  sec:{ lv:[5,20,45,150,300], follow:[0.15,0.25,0.35,0.5,0.55,0.6], match:1, title:3, eventP:0.15, newP:0.6,   // newP … まだ聞いていない問いを先に出す率(→docs/71)
    milestone:[100,250,500,1000],   // 通算の試合の節目で秘書がひと言(→docs/59 §59.6)
    // 視察レポートで読める量(親密度の段 0〜3。→docs/14 §14.167)。notes … 所見の数 / key … 要注意人物(kp・atk 攻めの柱・dfn 守りの柱・sub スーパーサブ)
    repHint:0.12,   // HOME で秘書が視察レポートの出来(親密度)をほのめかす率(試合ごと。→docs/14 §14.170)
    rep:{ notes:[1,3,5,99,99,99], key:[["kp"],["kp","atk"],["kp","atk","dfn"],["kp","atk","dfn","sub"],["kp","atk","dfn","sub"],["kp","atk","dfn","sub"]] } },
  // ケガ(→docs/08 §8.8)。判定は試合の中、別の乱数で行う(ほかの判定の並びを変えない)
  //   duel … 競り合いで止められた持ち手 / foul … 反則を受けた選手 の起きる率。疲れているほど (1 + fatK × 消耗) 倍
  //   k … ケガをした試合の残りで能力に掛かる倍率(出続ける) / heal … 試合のあとに治る率(続いても maxN 試合で治る) / healTo … 治ったあとの調子
  inj:{ duel:0.00045, foul:0.0058, fatK:4.0, k:0.85, heal:0.5, maxN:3, healTo:2 },
  // 特性の動き(→docs/30)。特性タグが効いている選手(そのポジションで先発)は、試合の処理と映像の両方で特性に合った動きをする
  //   quick … アンカー: 奪って quickN 手目までパスを pass 倍・持ち運びを carry 倍 / h … 隊列の高さのずれ / xIn・xOut … 中央へ寄せる・外へ開く割合
  //   ch … 選ぶ手の重み / recv … [下, 上, 倍率] この高さの範囲で受けやすい / recvLong … ロングボールの受け手 / mark … 守備で競りに行く重み
  //   sweep … GK の飛び出し / lob … 前に出たときの頭越しへの弱さ / save … セーブの上乗せ(壁は至近距離 wallH より奥のシュートだけ)/ amp・drift・press … 映像の上下の幅・横のゆらぎ・寄せ役の選ばれやすさ
  // 新しいスキルの場面(→docs/32 §32.8 E)。bigGap … 相手の先発の能力(6つの合計)の平均がこれだけ上ならビッグマッチ /
  //   clutchMin … クラッチが効く分 / angleX … カットインシュートが効く、中央からの横のずれ
  //   gradeFrom・gradeSlope・gradeMin … B案(→docs/32 §32.12): スキルの効き目を格で裏調整。格 gradeFrom から 1 上がるごとに効き目を gradeSlope 控えめに(下限 gradeMin)
  skill2:{ bigGap:2, clutchMin:70, angleX:14, gradeFrom:1.5, gradeSlope:0.2, gradeMin:0.6 },
  // 型の振る舞い(→docs/32 §32.8 B)。語彙は trait と同じ: h … 高さのずれ / xIn・xOut … 中へ寄る・外へ開く / ch … 選ぶ手の重み /
  //   recv … [下, 上, 倍率] の高さで受けやすい / recvLong … ロングボールの受け手 / mark … 競りに行く / sweep・lob … GK の飛び出し・頭越し /
  //   save … セーブの上乗せ(near … 至近距離だけ)/ quick … 奪ってすぐパス / amp・drift・press … 映像の上下の幅・横のゆらぎ・寄せ役 /
  //   fx … 効果の入れ物への小さな上乗せ(FX0 の語彙)。特性タグを持つと、同じ語彙が掛け合わさって強まる
  ptype:{
    gk_stop:{ save:0.03, near:true }, gk_sweep:{ h:0.015, sweep:1.6, lob:0.6 }, gk_feed:{ ch:{ gkLong:1.6, gkShort:0.8 } },
    cb_stop:{ mark:1.25, press:0.8, h:0.01 }, cb_build:{ ch:{ cbVert:1.4, cbCarry:1.3, cbFeed:0.8 } }, cb_air:{ fx:{ aerial:1.06 }, ch:{ cbFeed:1.2 } }, cb_cover:{ h:-0.02 },
    sb_atk:{ h:0.04, xOut:0.1, ch:{ sbOver:1.4, sbEarly:1.2 } }, sb_def:{ h:-0.03, ch:{ sbOver:0.7, sbInner:0.8 } }, sb_in:{ xIn:0.25, ch:{ sbInner:1.5, sbOver:0.8 } },
    dm_anchor:{ xIn:0.25, h:-0.02, quick:true }, dm_destroy:{ mark:1.3, press:0.7 }, dm_regista:{ h:-0.03, ch:{ dmSwitch:1.4, dmSpray:1.2, dmCarry:0.8 } },
    cm_b2b:{ amp:1.4, ch:{ cmDrib:1.2 }, recv:[0.75,1,1.3] }, cm_maker:{ ch:{ cmWide:1.3, cmThru:1.1 } }, cm_runner:{ h:0.04, recv:[0.8,1,1.4] },
    om_10:{ xIn:0.1, recv:[0.62,0.82,1.5] }, om_shadow:{ h:0.04, recv:[0.8,1,1.4], ch:{ omDrib:1.2 } }, om_creator:{ ch:{ omLast:1.4 } },
    w_drib:{ xOut:0.2, ch:{ wgRun:1.4, smRun:1.4 }, drift:1.3 }, w_cutin:{ ch:{ wgCut:1.5, smCut:1.5 } }, w_cross:{ xOut:0.2, ch:{ wgCross:1.5, smCross:1.5 } },
    w_play:{ xIn:0.15, ch:{ smCut:1.2, wgCut:1.2 }, fx:{ assist:1.05 } },
    cf_poach:{ recv:[0.85,1,1.4], fx:{ reb:1.1 } }, cf_target:{ xIn:0.3, recvLong:1.8, ch:{ cfLay:1.3 } }, cf_false9:{ h:-0.06, recv:[0.45,0.7,1.4], ch:{ cfLay:1.4, cfTurn:1.2 } },
    cf_speed:{ ch:{ cfRun:1.5 } }, cf_all:{} },
  trait:{ quickN:1, quick:{ pass:2.2, carry:0.3 },
    h:{ no95:-0.05, no10:0, sweeper:-0.02, libero:0.03, wingback:0.04, target:0.02, anchor:-0.02, gkSweep:0.015 },
    xIn:{ target:0.3, anchor:0.3, no10:0.08 }, xOut:{ dribbler:0.15, crosser:0.2, wingback:0.15 },
    ch:{ libero:{ cbCarry:1.8 }, wingback:{ sbOver:1.4 }, crosser:{ sbEarly:1.8, smCross:1.8, wgCross:1.8 }, b2b:{ dmCarry:1.4, cmDrib:1.4 },
      fanta:{ omLast:1.5, omDrib:1.5 }, dribbler:{ wgCut:1.2, wgRun:1.2 }, no95:{ cfLay:1.6 }, target:{ cfLay:1.3 } },
    recv:{ no95:[0.45,0.7,1.4], no10:[0.62,0.82,1.6], b2b:[0.75,1,1.4] }, recvLong:{ target:2.0 }, mark:{ stopper:1.25, watchdog:1.6 },
    sweep:{ gkSweep:1.8 }, lob:{ gkSweep:0.5 }, save:{ gkGuard:0.05, gkWall:0.08 }, wallH:0.85,
    amp:{ b2b:1.4 }, drift:{ fanta:2.0 }, press:{ watchdog:0.6, stopper:0.75 } },
  // 試合映像の見え方(→docs/07 §7.11)。斜め上の横から見た立体
  //   far … 奥のタッチラインの縮み(手前 = 1)/ farY・nearY … 奥と手前のタッチラインの高さ(モニターの高さに対する割合)/ nearW … 手前の幅
  //   manH … 手前での選手の高さ / goalH … ゴールの高さ / standH … スタジアムの段ごとの奥のスタンドの高さ
  //   wallV … 奥の壁(広告の帯の下の端)の奥行き(0 = 奥のタッチライン。負は外側)/ boardH … 広告の帯の高さ / boardNLv … 帯の枠の数(スタジアムの段ごと)/ boardLed … LED になる段 / boardRot … LED のパートナーの枠が入れ替わる間(ms。→docs/35)
  //   standBlur … 奥のスタンドのぼかし(何分の1に縮めてから引き伸ばすか)/ standDesat・standDim … 色を抜く量・暗くする量(→docs/14 §14.152)
  // deal … カードの束から盤面に置く(→docs/84)。rise 束が上がる / gap・benchGap 次の1枚まで / fly 1枚が飛ぶ / lead チケットが収まる何 ms 前から / hand 束の高さ(画面の下から)
  // top … TOP の照明が点くまで(→docs/85)
  view:{ logoMetal:60, win:{ dark:0.6, engrave:1.5, hold:0.45, pull:1.1, lightAt:0.55, zoom:4.8, dim:0.34, paper:150, rain:7, keep:1500 }, tro:{ gap:40, turn:2400, sway:0.42, sweep:4, dpr:2.5 }, top:{ ms:820 }, deal:{ on:true, rise:300, gap:48, benchGap:26, fly:330, lead:170, hand:150 }, cuMs:700, swipe:{ ms:600, dx:70, ratio:1.8 }, fitPitch:0.25, cabBench:58, bench:{ h:53, hMin:44, gap:10, gapMin:3, top:26, topMin:19, foot:5 }, cabTop:8, cabWrap:5, cabOut:360, cabIn:800, formMs:420, rail:{ ms:460, lip:12, foot:57, head:60, paper:0.5 }, itl:{ fade:260, hold:750, out:380, open:420 }, te:{ sign:1100, hold:450 }, am:{ page:4800, mvp:3800, say:4200, count:1100, wait:350, stamp:240 }, ib:{ step:1100, hold:3200 }, grass:[[114,127,50],[97,110,39]], tk:{ flip:640, press:130, lit:420, tear:780, drop:300, strips:32, bend:10, turn:165, ticks:15, swap:820, stamp:620 }, ppo:{ open:820, close:600 }, chat:{ first:350, gap:160, type:330, per:9, max:850, me:260, act:260 },   // 数え上げの長さ・めくるはらいの判定・盤面ののび(→docs/60 第3弾)
    far:0.62, farY:0.22, nearY:0.95, nearW:1.0, manH:0.15, goalH:0.075, standH:[0.12,0.15,0.18,0.2,0.22],
    kpRing:{ gap:1.5, w:1.6, spread:9, ms:1400, blur:6 },   // KP の金の光(足元の輪との間・線の太さ・広がる幅 px・1回の長さ ms・光のぼかし。→docs/14 §14.162)
    wallV:-0.07, boardH:0.085, boardNLv:[4,4,5,5,6], boardLed:3, boardRot:8000, boardFlip:520, standBlur:2.2, standDesat:0.35, standDim:0.3,
    // 盤面の相手の札(→docs/75 §75.4)。calm/red … ふだんの色と危険な色 [赤,緑,青,濃さ]
    opp:{ calm:[10,14,20,0.42], red:[214,18,44,0.74] },
    // ボールを持たない選手の動き(見た目だけ。→docs/07 §7.15)。1人ずつ独立して動く
    //   driftH/driftX … その場のゆらぎ(高さ・左右)/ runRate … 攻めているとき、1秒あたりに走り込みを始める率(スキルの向きで増減)
    //   runH/runX … 走り込みの深さ・横の幅 / runMs … 走り込みの長さ / press/pressN … 守るときボールへ寄せる割合と人数
    //   lag0/lagSpd … 追いつく遅さ(スピードが低いほど遅い)/ evRun … パスが通ったとき、味方の誰かが走り出す率
    mv:{ driftH:0.012, driftX:2.4, runRate:0.22, runH:[0.06,0.13], runX:7, runMs:[1100,1900], press:0.32, pressN:2,
         lag0:110, lagSpd:9, evRun:0.85,
         // 隊列の上下を1人ずつずらす。delay0/delayRnd/delaySpd … ボールへ反応するまでの遅れ(ms)/ amp … 役割ごとの上下の幅(1 = 隊列どおり)
         // shapeTau … 隊列が追うボールの高さをなめらかにする時間(ms)。パス1本ごとに全員が揺れ戻さないように
         shapeTau:900, delay0:90, delayRnd:260, delaySpd:14, amp:{ GK:0.5, CB:0.75, SB:0.9, DMF:0.9, CMF:1.05, SMF:1.05, OMF:1.15, WG:1.2, CF:1.2 } },
    // 走る・止まる(→docs/29 §29.2)。ピッチ 105×68m の画面上の m/ms。v0 + spd × vSpd が最高速、acc・dec が加速・減速(m/ms²)、ball … ボールに絡む人の倍率
    //   bob・lean … 走るときの上下の揺れ(選手の高さに対する割合)と前傾(度)/ stride … 1歩の長さ(m)
    kin:{ v0:0.016, vSpd:0.0011, acc:0.00011, dec:0.00016, ball:1.5, bob:0.045, lean:7, stride:8, face:0.004,
      // 段階2(→docs/29 §29.4): wind … 蹴る前の溜め(プレーの時間の割合)/ arrive … ボールが届く時点(残りはファーストタッチで止まる)
      //   line … 守備のラインをそろえる強さ / pressGap … 寄せる人が保持者の手前で止まる距離(u)/ sup … 攻撃の三角形に寄る強さ / celebMs … ゴールのあと集まる長さ
      wind:0.12, windShot:0.08, arrive:0.9, line:0.75, pressGap:0.025, sup:0.7, celebMs:2200 },
    // 中継のカメラ(→docs/80 §80.3)。z0 中盤の寄り / z1 ゴール前の寄り / zoneU 寄り始める、端からの距離(u)/ far 長いパスで引く量 / lead 攻める先へずらす量(u)/ yFollow 縦にボールを追う割合
    //   tau・tauZ ボールを追う・寄り引きのなめらかさ(ms)/ shrink 寄ったとき選手を控えめにする強さ / replay リプレイの寄りの上乗せ / bg・bgMax 背景を大きめに描く倍率と幅の上限(px)
    // ボール(→docs/80 §80.2)。r 大きさ・front 持つ人の足の前へ出す量(選手の高さに対する割合)/ pad・chroma 絵のボールを消すときの余白(px)と、残す色の濃さ
    // 札(→docs/80 §80.4)。max 同時に出す数 / near 出し始めるボールからの距離 / px・h 字と札の高さ / w 重なりを見る半分の幅(番号だけ・名前つき)/ pass 札が受け手へ移る時点 / ms 出入りの速さ / artH 絵の高さ(選手の高さの倍率)
    // 足元の演出(→docs/29 §29.5)
    //   fx … 足元の演出: dustMs 砂埃の長さ / dustCd 同じ人の砂埃の間隔 / skidMs スライディングの跡の長さ / netMs ネットの揺れの長さ / netAmp 揺れの大きさ(u)
    cam:{ z0:1.34, z1:1.8, zoneU:0.34, far:0.22, lead:0.05, yFollow:0.8, tau:420, tauZ:900, shrink:0.6, replay:0.12, bg:1.7, bgMax:2400 },
    tile:{ w:132, h:159, see:0.62, top:16, nmW:41, nmMin:0.62 },   // 盤面の札の顔(→docs/81): 切り出す大きさ・背丈のうち横幅に収める割合・頭の上の余白 / 名前の幅と、縮める下限
    ball:{ r:0.17, front:0.42, pad:1.6, chroma:62 },
    tag:{ max:5, near:[0.07,0.13], px:10, h:13, w:[12,34], pass:0.6, ms:110 }, artH:1.5,
    // ゴール前の混雑をほどく(→docs/83)。crowd・crowdR … 効き始める人数と範囲 / gkR・addR … 競る人に数えるキーパー・近くの1人の距離 / clearR・push … 空ける範囲とずらす量
    //   dim・near … まわりの暗さと、薄くなり始める・なくなる距離 / solo … クロスを蹴ってから効くまで / jump … 跳ぶ高さ(選手の高さに対して)
    box:{ on:true, crowd:3, crowdR:0.2, gkR:0.14, addR:0.12, clearR:0.13, push:0.055, dim:0.46, near:[0.16,0.40], solo:0.12, jump:0.42, in:170, out:420, moveMs:140, jumpMs:60, tagMs:40 },
    fx:{ dustMs:520, dustCd:650, skidMs:1600, netMs:1400, netAmp:0.02 },
    // 戦術の動き(見た目だけ。→docs/64)。座標はチームのフレーム(h 0〜1・中央からの横のずれ 0〜0.5)
    //   wide・wideIn … 幅を取る人の横(中央突破の指示のとき wideIn)/ wideX … 外の選手とみなす横 / half・tuck … 内側のレーン・逆サイドの SB の絞り / wideK … 寄る強さ
    //   restH・restMax … 残りの守備がボールから下がる深さ・上がる限度 / boxH・boxY・boxK … ゴール前の分担を始めるボールの高さ・横・強さ / pinK … CF が最後のラインに張る強さ
    //   narrow・slide … 守備の横の縮み・ボール側への寄せ / gapMF・gapFW・compK … 最終ラインから中盤・前線までの幅と詰める強さ / cover・coverK … カバーの距離と強さ
    //   markH・markD・markK・goalSide … マークする深さ・届く距離・強さ・ゴール側に立つ幅 / ckAtk・ckZone … CK の攻撃の持ち場・守備のゾーン([h, ニア側が正の横])
    //   sepU・sepV・sepMate・sepOpp・sepN … 重なりをほどく距離(画面の u・v)・味方と相手の倍率・くり返し / press・duel … 寄せる1人・競る相手が止まる距離 / bump・bumpMs … すれ違うときによける距離(sep の倍率)と速さ
    tact:{ on:true, wide:0.42, wideIn:0.34, wideX:18, half:0.21, tuck:0.16, wideK:0.65, restH:0.14, restMax:0.56, boxH:0.74, boxY:0.2, boxK:0.7, pinK:0.6,
      narrow:0.8, slide:0.22, gapMF:0.17, gapFW:0.34, compK:0.6, cover:0.08, coverK:0.65, markH:0.4, markD:0.16, markK:0.6, goalSide:0.022,
      ckAtk:[[0.945,0.07],[0.91,-0.01],[0.94,-0.1],[0.9,0.08],[0.82,0.03],[0.8,-0.17],[0.55,0.12],[0.5,-0.12]], ckZone:[[0.955,0.055],[0.96,0],[0.955,-0.06]],
      sepU:0.058, sepV:0.088, sepMate:1.3, sepOpp:1, sepN:8, press:0.045, duel:0.036, bump:0.95, bumpMs:150 },
    // セットプレー(→docs/29 §29.6): pre … 蹴る前に帯を出して並びを見せる時間(ms。PK と直接 FK)/ preX … 帯を出さないコーナーキック・クロスのフリーキックで止める時間(→docs/69 C10)/ zoom … そのときのカメラの寄りの上乗せ / wallM … 壁までの距離(m)/ wallN … 壁の人数
    sp:{ pre:900, preX:350, zoom:0.12, wallM:9.15, wallN:4 },
    // キックオフの前(→docs/29): wipeMs … 得点のあとの幕 / beat … 幕が明けてから笛まで(実時間の ms)/ mine・opp … 幕の色(こちらの得点・失点)/ h0・squeeze … 隊列の h0 より前を縮めて自陣に収める / ownH … いちばん前 / circH・circX … 相手がセンターサークルの外に立つ
    ko:{ wipeMs:620, beat:280, mine:"#d0102f", opp:"#121318", h0:0.3, squeeze:0.4, ownH:0.46, circH:0.40, circX:15 } },
  // 再生(見た目だけ。結果には触れない)
  //   replayN … リプレイで流し直す、得点までのボールの動きの数 / replaySlow … リプレイの速さ(1 = 通常)/ replayEnd … 終わりの間
  play:{ stepMs:620, shotMs:520, kickMs:450, goalHold:1900, shotHold:420, foulHold:800, cardHold:1500, psoHold:650,
    replayN:5, replaySlow:0.5, replayEnd:600,
    boardAspect:0.7, boardFoot:18,   // boardAspect … 盤面のピッチの 幅 ÷ 高さ の上限(縦長を保つ)。boardFoot … 盤面の下に空ける高さ(天板の手前の縁にキーパーが隠れないように。→docs/62 §62.8)
    // 試合の区切りの字幕(→docs/07 §7.11)。本家と同じく、数秒で自動で進む(ミリ秒)
    capKick:3200, capHalf:4200, capEnd:2400, capOff:300 }   // capOff … 字幕が閉じる動きの長さ(ms。CSS の capOff と合わせる)
};

const GROUP_OF={ GK:"GK", CB:"DF", SB:"DF", DMF:"MF", CMF:"MF", SMF:"MF", OMF:"MF", WG:"FW", CF:"FW",
  LSB:"DF", RSB:"DF", LMF:"MF", RMF:"MF", LWG:"FW", RWG:"FW", ST:"FW" };
/**
 * 細かいポジション(→docs/17。pftb にならう)。カードの「得意な役割」と盤面の表示はこちら。
 *   LWG CF  RWG / LWG ST RWG / LMF OMF RMF / LMF CMF RMF / LMF DMF RMF / LSB CB RSB / GK
 * 試合の動き(手札など)は、これを束ねた役割(baseRole: SB・SMF・WG。ST は CF)で決める
 */
const BASE_ROLE={ LSB:"SB", RSB:"SB", LMF:"SMF", RMF:"SMF", LWG:"WG", RWG:"WG", ST:"CF" };
const baseRole=r=>BASE_ROLE[r]||r;
const LR_ROLE={ SB:["LSB","RSB"], SMF:["LMF","RMF"], WG:["LWG","RWG"] };
/** 左右の無い役割(SB・SMF・WG)を、side("L"|"R")の側にする */
const sidedRoles=(roles,side)=>roles.map(r=>LR_ROLE[r]?LR_ROLE[r][side==="R"?1:0]:r);

/**
 * 役割ごとの手札(3枚ずつ)。「その選手がボールを持ったときに何をするか」。
 *   kind … carry(自分で運ぶ) / pass(味方へ渡す)
 *   stat … 成否を決める能力。得意な手ほど選ばれやすい
 *   risk … 成功のしやすさ / gain … 前進量(残り距離に対する割合。負なら後ろへ)
 *   to   … 一発で届く高さ(ロングボール・クロス)
 *   lane … 左右の行き先
 */
const CHANNELS={
  GK: [{id:"gkLong",  label:"ロングキック",   kind:"pass",  stat:"off", risk:0.62, gain:0.50, to:0.58, lane:"any"},   // GK の OFE = フィード(→docs/32 §32.8)
       {id:"gkThrow", label:"スロー",         kind:"pass",  stat:"spd", risk:1.00, gain:0.24, lane:"out"},
       {id:"gkShort", label:"短い繋ぎ",       kind:"pass",  stat:"tec", risk:1.10, gain:0.14, lane:"same"}],
  CB: [{id:"cbCarry", label:"持ち上がり",     kind:"carry", stat:"spd", risk:0.90, gain:0.20, lane:"same"},
       {id:"cbVert",  label:"縦パス",         kind:"pass",  stat:"tec", risk:0.86, gain:0.34, lane:"same"},
       {id:"cbFeed",  label:"ロングフィード", kind:"pass",  stat:"pow", risk:0.58, gain:0.55, to:0.74, lane:"any"}],
  SB: [{id:"sbOver",  label:"オーバーラップ", kind:"carry", stat:"spd", risk:0.86, gain:0.40, lane:"out"},
       {id:"sbInner", label:"インナーラップ", kind:"carry", stat:"tec", risk:0.84, gain:0.34, lane:"in"},
       {id:"sbEarly", label:"アーリークロス", kind:"pass",  stat:"pow", risk:0.56, gain:0.50, to:0.88, lane:"box"}],
  DMF:[{id:"dmSpray", label:"散らし",         kind:"pass",  stat:"tec", risk:0.98, gain:0.22, lane:"any"},
       {id:"dmSwitch",label:"サイドチェンジ", kind:"pass",  stat:"pow", risk:0.78, gain:0.30, lane:"switch"},
       {id:"dmCarry", label:"持ち上がり",     kind:"carry", stat:"sta", risk:0.88, gain:0.24, lane:"same"}],
  CMF:[{id:"cmThru",  label:"スルーパス",     kind:"pass",  stat:"tec", risk:0.62, gain:0.50, to:0.82, lane:"same"},
       {id:"cmDrib",  label:"ドリブル",       kind:"carry", stat:"spd", risk:0.80, gain:0.30, lane:"same"},
       {id:"cmWide",  label:"サイドへ展開",   kind:"pass",  stat:"pow", risk:0.88, gain:0.28, lane:"out"}],
  SMF:[{id:"smRun",   label:"縦への突破",     kind:"carry", stat:"spd", risk:0.76, gain:0.42, lane:"out"},
       {id:"smCross", label:"クロス",         kind:"pass",  stat:"pow", risk:0.60, gain:0.50, to:0.90, lane:"box"},
       {id:"smCut",   label:"カットイン",     kind:"carry", stat:"tec", risk:0.78, gain:0.36, lane:"in"}],
  OMF:[{id:"omLast",  label:"ラストパス",     kind:"pass",  stat:"tec", risk:0.58, gain:0.50, to:0.90, lane:"box"},
       {id:"omDrib",  label:"ドリブル突破",   kind:"carry", stat:"spd", risk:0.70, gain:0.40, lane:"in"},
       {id:"omKeep",  label:"キープ",         kind:"carry", stat:"pow", risk:0.95, gain:0.14, lane:"same"}],
  WG: [{id:"wgCut",   label:"カットイン",     kind:"carry", stat:"tec", risk:0.70, gain:0.42, lane:"in"},
       {id:"wgRun",   label:"縦への突破",     kind:"carry", stat:"spd", risk:0.70, gain:0.45, lane:"out"},
       {id:"wgCross", label:"クロス",         kind:"pass",  stat:"pow", risk:0.58, gain:0.50, to:0.90, lane:"box"}],
  CF: [{id:"cfLay",   label:"ポストプレー",   kind:"pass",  stat:"pow", risk:0.92, gain:-0.12, lane:"same"},
       {id:"cfRun",   label:"裏への抜け出し", kind:"carry", stat:"spd", risk:0.58, gain:0.60, lane:"same"},
       {id:"cfTurn",  label:"反転",           kind:"carry", stat:"tec", risk:0.70, gain:0.36, lane:"in"}]
};

/**
 * スタイル(→docs/04)。**KP にしたカードのスキルが引き当てる。同時に有効なのは1つ。**
 *   scope … team(チームの動きを変える) / solo(KP 本人を強める)
 *   axis  … 効きを決める成長グラフの軸(O/D/R/C/S/P)。axes … 2つ要るもの(低いほうでランクが決まる。→docs/15 §15.5)
 *   kind  … 相手監督が選ぶときの分類(atk / def / sup)
 *   gain  … 得るもの。**ランクの倍率が掛かる** / cost … 失うもの。ランクに関係なく満額
 *   fx    … solo のとき KP 本人に乗る効果(語彙はスキルのバフと同じ。ランクの倍率が掛かる)
 *
 *  team の語彙
 *   safe/riskK/gainK/urgeK … 安全な手を選ぶ強さ / 競り合い / 前進量 / 撃ちたがり
 *   direct … 一発で届く手を選びやすい
 *   fastN/fastZone/fastK/fastTo/slowK … 奪って fastN 手以内(opp=敵陣で / own=自陣で奪ったとき)は
 *                                       強く、一発で届く手を選びやすい。それ以外は slowK
 *   fwStay … 守るとき前線が下がらない割合 / chW・chS … 手札ごとの選びやすさと、その手の強さ
 *   lane … 行き先ごとの選びやすさ / recvRole … 役割ごとの受け手の選ばれやすさ
 *   aerial … 空中戦 / kpRecv・kpS … KP に集める・KP の競り合い / nonKpQ … KP 以外へのパスの質
 *   linkK・noLinkK … 連携の線の効き / 線の無い相手へのパス / push … 隊列を押し上げる量
 *   offRisk … 自分たちがオフサイドになる率 / late … 終盤か負けているときの全能力
 *   highK/lowK … ボールが敵陣 / 自陣にあるときの守備 / sta … スタミナ消費 / blk … シュートブロック
 *   off … 相手のオフサイド / beaten … 裏を取られたときの戻れなさ
 *   covK … 人数の厚みの効き / pressK … 1対1の寄せ / foulK … 反則率
 *   antiRecv/antiDuel/antiRank … 相手の KP へのパス・相手の KP の競り合い・相手のスタイルの効き
 *   others … 相手の KP 以外に対する守備
 */
const STYLES={
  T01:{ name:"ショートパスワーク", scope:"team", axis:"R", axes:["R","O"], kind:"atk",
        get:"安全に繋ぎ、競り合いに強い", lose:"前進が遅く、撃たない",
        gain:{ safe:1.6, riskK:1.10 }, cost:{ gainK:0.85, urgeK:0.8 } },
  T02:{ name:"ダイレクトプレイ", scope:"team", axis:"S", kind:"atk",
        get:"一発で届く手を選び、前進が大きい", lose:"パスが通りにくい",
        gain:{ direct:1.8, gainK:1.12 }, cost:{ riskK:0.94 } },
  T03:{ name:"ショートカウンター", scope:"team", axis:"S", axes:["S","C"], kind:"atk",
        get:"敵陣で奪ってすぐが速くて強い", lose:"遅攻が弱い",
        gain:{ fastK:1.20, fastTo:2.5 }, cost:{ fastN:2, fastZone:"opp", slowK:0.93 } },
  T04:{ name:"ロングカウンター", scope:"team", axis:"S", kind:"def",
        get:"自陣で奪ったら前線へ一発。前線は高い位置で待つ", lose:"中盤の守備が薄い",
        gain:{ fastK:1.22, fastTo:3.5 }, cost:{ fastN:2, fastZone:"own", fwStay:0.4, lowK:0.93 } },
  T05:{ name:"スルーパス重視", scope:"team", axis:"O", kind:"atk",
        get:"スルーパス・ラストパスを選びやすく、通りやすい", lose:"オフサイドが増える",
        gain:{ chW:{ cmThru:1.8, omLast:1.8, cbVert:1.4, cfRun:1.4 }, chS:1.10 }, cost:{ offRisk:1.5 } },
  T06:{ name:"センターポスト", scope:"team", axis:"O", axes:["O","P"], kind:"atk",
        get:"前線の的に当てて落とす。CF にボールが集まる", lose:"サイドを使わない",
        gain:{ recvRole:{ CF:1.8 }, chW:{ cfLay:2.0, omKeep:1.5 }, chS:1.15 }, cost:{ lane:{ out:0.6, box:0.7 } } },
  T07:{ name:"ハイタワー", scope:"team", axis:"P", kind:"atk",
        get:"クロスとロングボールを選び、空中戦が強い", lose:"足元の崩しが減る",
        gain:{ chW:{ smCross:1.8, wgCross:1.8, sbEarly:1.8, cbFeed:1.6, gkLong:1.6 }, chS:1.08, aerial:1.20 },
        cost:{ lane:{ in:0.6, same:0.8 } } },
  T08:{ name:"キープレイヤーアタック", scope:"team", axis:"O", kind:"atk",
        get:"KP にボールを集め、KP の競り合いが強い", lose:"KP 以外へのパスが通りにくい",
        gain:{ kpRecv:3.0, kpS:1.12 }, cost:{ nonKpQ:0.94 } },
  T09:{ name:"コンビネーションプレイ", scope:"team", axis:"R", axes:["R","S"], kind:"atk",
        get:"連携の線の効果が倍", lose:"線の無い相手へのパスが弱い",
        gain:{ linkK:2.0 }, cost:{ noLinkK:0.95 } },
  T10:{ name:"全員攻撃", scope:"team", axis:"O", axes:["O","S"], kind:"atk",
        get:"隊列を押し上げ、撃ちに行く", lose:"裏が空く",
        gain:{ push:0.06, urgeK:1.15 }, cost:{ beaten:1.08 } },
  T11:{ name:"プレッシング", scope:"team", axis:"C", axes:["C","S"], kind:"atk",
        get:"ボールが敵陣にあるとき守備が強い", lose:"自陣で弱い。スタミナを使う",
        gain:{ highK:1.30 }, cost:{ lowK:0.95, sta:1.22 } },
  T12:{ name:"リトリート", scope:"team", axis:"D", kind:"def",
        get:"自陣で守備が強く、シュートブロックも強い", lose:"敵陣で持たせる",
        gain:{ lowK:1.10, blk:1.25 }, cost:{ highK:0.82 } },
  T13:{ name:"ラインコントロール", scope:"team", axis:"D", kind:"def",
        get:"相手のオフサイドが増える", lose:"裏を取られると戻れない",
        gain:{ off:2.0 }, cost:{ beaten:1.30 } },
  T14:{ name:"オーガナイズドディフェンス", scope:"team", axis:"D", axes:["D","C"], kind:"def",
        get:"人数の厚みがよく効き、反則が減る", lose:"1対1の寄せが緩い",
        gain:{ covK:1.6, foulK:0.7 }, cost:{ pressK:0.93 } },
  T15:{ name:"マンツーマンディフェンス", scope:"team", axis:"D", axes:["D","P"], kind:"def",
        get:"1対1の寄せが強い", lose:"厚みが効かない。反則が増える",
        gain:{ pressK:1.18 }, cost:{ covK:0.5, foulK:1.3 } },
  T16:{ name:"アンチキープレイヤー", scope:"team", axis:"D", kind:"def",
        get:"相手の KP へのパスと、相手のスタイルの効きを抑える", lose:"KP 以外への守備が緩む",
        gain:{ antiRecv:0.5, antiDuel:0.90, antiRank:0.6 }, cost:{ others:0.96 } },
  T17:{ name:"ファイティングスピリッツ", scope:"team", axis:"O", kind:"sup",
        get:"終盤と、負けているときに全員が強くなる。消耗が減る", lose:"それ以外の時間は何も無い",
        gain:{ late:1.05, sta:0.93 }, cost:{} },

  K01:{ name:"降臨", scope:"solo", axis:"O", kind:"atk", get:"すべてが少しずつ強くなる",
        fx:{ all:1.06 } },
  K02:{ name:"ファンタジーア", scope:"solo", axis:"O", kind:"atk", get:"技術で決まる手ぜんぶ",
        fx:{ ch:["cmThru","omLast","omDrib","wgCut","smCut","cfTurn","cmDrib"], w:1.3, s:1.12, shot:1.05 } },
  K03:{ name:"ラインブレイク", scope:"solo", axis:"O", kind:"atk", get:"裏への抜け出し。裏で受ける",
        fx:{ ch:["cfRun"], w:1.8, s:1.20, recvDeep:1.6 } },
  K04:{ name:"ドリブル突破", scope:"solo", axis:"O", kind:"atk", get:"中央でのドリブル",
        fx:{ ch:["cmDrib","omDrib","cfTurn","dmCarry","cbCarry"], w:1.5, s:1.18 } },
  K05:{ name:"サイド突破", scope:"solo", axis:"O", kind:"atk", get:"サイドでの縦の突破とカットイン",
        fx:{ ch:["wgRun","wgCut","smRun","smCut"], w:1.5, s:1.18 } },
  K06:{ name:"クロス重視", scope:"solo", axis:"O", kind:"atk", get:"クロス",
        fx:{ ch:["smCross","wgCross","sbEarly"], w:1.6, s:1.20 } },
  K07:{ name:"チャンスメイク", scope:"solo", axis:"O", kind:"atk", get:"ラストパス。渡した味方のシュートが決まりやすい",
        fx:{ ch:["omLast","cmThru"], w:1.4, s:1.14, assist:1.12 } },
  K08:{ name:"ゴールハンティング", scope:"solo", axis:"O", kind:"atk", get:"流れの中のシュート",
        fx:{ shot:1.15, urge:1.15 } },
  K09:{ name:"ミドルシュート重視", scope:"solo", axis:"O", kind:"atk", get:"遠目からのシュート。撃てる距離が伸びる",
        fx:{ mid:1.40, urge:1.10, range:0.07 } },
  K10:{ name:"ボールキープ", scope:"solo", axis:"R", kind:"atk", get:"収めて預ける",
        fx:{ ch:["cfLay","omKeep"], w:1.5, s:1.25 } },
  K11:{ name:"ゲームメイク", scope:"solo", axis:"R", kind:"atk", get:"散らし・展開・サイドチェンジ",
        fx:{ ch:["dmSpray","dmSwitch","cmWide","cbVert"], w:1.3, s:1.18 } },
  K12:{ name:"オーバーラップ", scope:"solo", axis:"R", kind:"atk", get:"サイドの上下動。消耗も減る",
        fx:{ ch:["sbOver","sbInner"], w:1.5, s:1.18, sta:0.85 } },
  K13:{ name:"エリア支配", scope:"solo", axis:"R", kind:"sup", get:"持ち場の近くの競り合い(攻守とも)",
        fx:{ zone:1.12 } },
  K14:{ name:"プレースキック重視", scope:"solo", axis:"O", kind:"atk", get:"FK・CK・PK",
        fx:{ fk:1.35, ck:1.25, pkK:1.15 } },
  K15:{ name:"ハードマーク", scope:"solo", axis:"D", kind:"def", get:"持ち運びを止める。相手の KP に特に強い",
        fx:{ def:1.18, on:"carry", vsKp:1.15 } },
  K16:{ name:"カバーリング", scope:"solo", axis:"D", kind:"def", get:"周りの厚みになる。パスを読む",
        fx:{ def:1.15, on:"pass", cov:0.6 } },
  K17:{ name:"チェイシング", scope:"solo", axis:"C", kind:"atk", get:"前線からの守備",
        fx:{ chase:1.30 } },
  K18:{ name:"リベロ", scope:"solo", axis:"D", kind:"def", get:"カバーリングと、後ろからの持ち上がり",
        fx:{ cov:0.4, ch:["cbCarry","cbVert"], w:1.4, s:1.15 } },
  K19:{ name:"ダイナモ", scope:"solo", axis:"S", kind:"sup", get:"スタミナが減りにくい",
        fx:{ sta:0.65 } },
  K20:{ name:"フォアザチーム", scope:"solo", axis:"O", kind:"sup", get:"KP と線で繋がる味方が強くなる",
        fx:{ team:0.03 } },
  K21:{ name:"シュートセービング", scope:"solo", axis:"D", kind:"def", get:"枠内シュート",
        fx:{ gk:1.12 } },
  K22:{ name:"PKセービング", scope:"solo", axis:"D", kind:"def", get:"PK",
        fx:{ pk:1.30 } },
  K23:{ name:"リベロキーパー", scope:"solo", axis:"D", kind:"def", get:"前に出たときの守備範囲。遠目に弱くならない",
        fx:{ sweep:1.8, lob:0.3 } },
  K24:{ name:"GKフィード", scope:"solo", axis:"O", kind:"atk", get:"GK からのボール",
        fx:{ ch:["gkLong","gkThrow","gkShort"], w:1.0, s:1.30 } }
};
const AXIS_LABEL={ O:"オフェンス", D:"ディフェンス", R:"支配", C:"奪取", S:"スピード", P:"パワー" };
/** レーダー・グラフの表記(→docs/14 §14.22)。英語の略で、カードの能力(OFE / DEF / SPE / POW)と同じ3文字にそろえる。
    支配 = TEC、奪取 = STA(本家のテクニック・スタミナ。→docs/15 §15.1) */
const AXIS_ABBR={ O:"OFE", D:"DEF", R:"TEC", C:"STA", S:"SPE", P:"POW" };
/** 成長グラフの対角(→docs/15 §15.1)。対の2軸で器を1つ分け合う */
const AXIS_PAIR={ O:"D", D:"O", S:"P", P:"S", R:"C", C:"R" };
/** スタイルに必要な軸(1つか2つ。→docs/15 §15.5) */
const styleAxes=st=>st.axes||[st.axis];

/**
 * スキル(→docs/04 §4.10)。**カードはスキルを1つ持ち、スキルがスタイルとバフを引き当てる。**
 *   style … KP にしたときに発動するスタイル
 *   buff  … 本人に常時掛かる。**決まった場面だけ**に効き、小さい(おおむね ×1.05〜1.10)
 *  バフと solo スタイルの語彙
 *   ch/w/s … この手札を選びやすく(w)、その競り合いが強い(s) / def/on … on(carry/pass)を止める
 *   shot/mid/aerial/fk/ck/pkK … 流れのシュート / 遠目 / 空中戦 / 直接FK / CK・FKの球質 / PKを蹴る
 *   blk … シュートブロック / gk/pk … GK のセーブ / PK を止める / sweep/lob … 飛び出しの範囲と遠目の弱さ
 *   sta … スタミナの減り / all … 全能力 / recvDeep … 深い位置で受け手に選ばれる
 *   zone … 持ち場の近くの競り合い / cov … 周りの厚みへの加算 / chase … 敵陣での守備
 *   assist … 渡した味方のシュート / urge・range … 撃ちたがり・撃てる距離 / vsKp … 相手の KP を止める
 *   team … 線で繋がる味方の全能力(段ごと)
 */
/**
 * レアKP の技(→docs/11 §11.4)。ch … 手札に足す札(roles の役割のときだけ) / fx … 本人に乗る効果(語彙はスキルのバフと同じ)
 * godsave は 1試合に1回、決まるはずのシュートを止める(engine.js の shoot)
 */
const RARE_MOVES={
  roulette:{ label:"ルーレット", roles:["CMF","OMF","SMF","WG","CF"],
    ch:{id:"mvRou",    label:"ルーレット",     kind:"carry", stat:"tec", risk:0.96, gain:0.28, lane:"same"} },
  longshot:{ label:"ロングシュート", fx:{ range:0.08, mid:1.25 } },
  nolook:  { label:"ノールックパス", roles:["DMF","CMF","OMF","SMF","WG"],
    ch:{id:"mvNoLook", label:"ノールックパス", kind:"pass",  stat:"tec", risk:0.78, gain:0.50, to:0.88, lane:"box"} },
  heel:    { label:"ヒールパス", roles:["CF","OMF","WG","SMF"], fx:{ assist:1.15 },
    ch:{id:"mvHeel",   label:"ヒールパス",     kind:"pass",  stat:"tec", risk:1.00, gain:0.06, lane:"in"} },
  overhead:{ label:"オーバーヘッド", fx:{ aerial:1.25 } },
  sliding: { label:"鉄壁のスライディング", fx:{ def:1.3, on:"carry" } },
  godsave: { label:"神セーブ" }
};
const SKILLS={
  hunter:  { label:"ゴールハンター",       style:"K08", desc:"流れの中のシュートが強い", buff:{ shot:1.06 } },
  middle:  { label:"ミドルシューター",     style:"K09", desc:"遠目からのシュートが強い", buff:{ mid:1.15 } },
  runner:  { label:"ラインブレイカー",     style:"K03", desc:"最終ラインの裏へ抜け出す", buff:{ ch:["cfRun"], w:1.3, s:1.08 } },
  drib:    { label:"ドリブラー",           style:"K04", desc:"中央のドリブルで抜きやすい", buff:{ ch:["cmDrib","omDrib","cfTurn"], w:1.2, s:1.07 } },
  wing:    { label:"サイドアタッカー",     style:"K05", desc:"サイドの突破とカットイン", buff:{ ch:["wgRun","wgCut","smRun","smCut"], w:1.2, s:1.07 } },
  cross:   { label:"高精度クロス",         style:"K06", desc:"クロスが味方に合いやすい", buff:{ ch:["smCross","wgCross","sbEarly"], w:1.2, s:1.08 } },
  chance:  { label:"チャンスメイカー",     style:"K07", desc:"ラストパスが通りやすい", buff:{ ch:["omLast","cmThru"], w:1.2, s:1.07 } },
  fanta:   { label:"ファンタジスタ",       style:"K02", desc:"技術を使う手が通りやすい", buff:{ ch:["omLast","omDrib","wgCut","smCut"], w:1.15, s:1.06 } },
  post:    { label:"ポストプレイヤー",     style:"K10", desc:"前線で収めて預ける", buff:{ ch:["cfLay","omKeep"], w:1.2, s:1.10 } },
  target:  { label:"ターゲットマン",       style:"T06", desc:"パスの的になる", buff:{ recv:1.25, ch:["cfLay"], w:1.1, s:1.08 } },
  tower:   { label:"ハイタワー",           style:"T07", desc:"高さで攻守に貢献する(空中戦が攻撃にも効く)", buff:{ aerial:1.15, ck:1.06 } },
  maker:   { label:"ゲームメイカー",       style:"K11", desc:"散らしと展開が正確", buff:{ ch:["dmSpray","dmSwitch","cmWide"], w:1.1, s:1.08 } },
  passer:  { label:"パスマスター",         style:"T01", desc:"短いパスが正確", buff:{ ch:["dmSpray","cmWide","cbVert"], w:1.1, s:1.06 } },
  thru:    { label:"スルーパサー",         style:"T05", desc:"スルーパスが通りやすい", buff:{ ch:["cmThru","omLast"], w:1.2, s:1.07 } },
  longp:   { label:"レジスタ",             style:"K11", desc:"低い位置からの散らし・ロングパスが通る", buff:{ ch:["dmSwitch","dmSpray","cmWide","cbFeed"], w:1.2, s:1.10 } },   // ロングパサーを作り直した(→docs/32)
  sprint:  { label:"快速アタッカー",       style:"T04", desc:"加速して裏へ飛び出す", buff:{ ch:["cfRun","wgRun","smRun"], w:1.15, s:1.10 } },
  combo:   { label:"コンビネーション",     style:"T09", desc:"繋ぎのパスが得意", buff:{ ch:["dmSpray","cmWide","cbVert","omKeep","cfLay"], w:1.05, s:1.08 } },
  allout:  { label:"攻撃の旗手",           style:"T10", desc:"サイドからのゲームメイク", buff:{ ch:["sbInner","sbEarly","smCut","wgCut"], w:1.1, s:1.06, assist:1.08 } },
  over:    { label:"オーバーラップ",       style:"K12", desc:"サイドを駆け上がる", buff:{ ch:["sbOver","sbInner"], w:1.2, s:1.07 } },
  area:    { label:"エリアの支配者",       style:"K13", desc:"持ち場の近くの競り合いに強い", buff:{ zone:1.04 } },
  kicker:  { label:"フリーキッカー",       style:"K14", desc:"直接フリーキックが強い", buff:{ fk:1.15 } },
  god:     { label:"フットボールの申し子", style:"K01", desc:"すべてが少し強い", buff:{ all:1.02 } },
  hunt:    { label:"ボールハンター",       style:"T11", desc:"ボールを狙って奪う(持っている相手からも)", buff:{ def:1.08, on:"carry", chase:1.05 } },
  chase:   { label:"前線の守備者",         style:"K17", desc:"敵陣での守備が強い", buff:{ chase:1.10 } },
  mark:    { label:"ハードマーカー",       style:"K15", desc:"ドリブルを止める", buff:{ def:1.07, on:"carry" } },
  manmark: { label:"マンマーカー",         style:"T15", desc:"相手の選手を追尾する(相手の KP に特に強い)", buff:{ def:1.05, on:"carry", vsKp:1.15 } },
  cover:   { label:"カバーリング",         style:"K16", desc:"裏を守る動きをする", buff:{ cov:0.08, def:1.03, on:"pass" } },
  libero:  { label:"リベロ",               style:"K18", desc:"後ろから持ち上がる", buff:{ ch:["cbCarry","cbVert"], w:1.2, s:1.06 } },
  leader:  { label:"ディフェンスリーダー", style:"T14", desc:"ゴール前の守備をまとめる", buff:{ blk:1.10, cov:0.05 } },
  line:    { label:"ラインコントローラー", style:"T13", desc:"守備ラインを統率する(相手がオフサイドになりやすい)", buff:{ offL:1.25 } },
  captain: { label:"闘将",                 style:"T17", desc:"最後まで闘志を燃やす", buff:{ spirit:1.05, sta:0.95 } },
  dynamo:  { label:"ダイナモ",             style:"K19", desc:"終盤も力が落ちにくい", buff:{ sta:0.86 } },
  stopper: { label:"ショットストッパー",   style:"K21", desc:"枠内のシュートを止める", buff:{ gk:1.05 } },
  pkstop:  { label:"PKストッパー",         style:"K22", desc:"PKを止める", buff:{ pk:1.12 } },
  sweeper: { label:"スイーパーキーパー",   style:"K23", desc:"前に出たときの守備範囲が広い", buff:{ sweep:1.3, lob:0.7 } },
  feeder:  { label:"フィードの名手",       style:"K24", desc:"GKからのボールが味方に届く", buff:{ ch:["gkLong","gkThrow","gkShort"], w:1.0, s:1.12 } },
  // 新しいスキル(→docs/32 §32.8 E)。KP の型はカードが別に持つ(style はカードに KP の型が無いときの既定)
  cutin:    { label:"カットインシュート", style:"K05", desc:"中へ切れ込み、角度のある所から巻いて撃つ", buff:{ ch:["wgCut","smCut"], w:1.3, s:1.06, angle:1.12 } },
  false9:   { label:"偽9番",             style:"K10", desc:"中盤へ降りて受け、2列目の飛び出しを生む", buff:{ ch:["cfLay","cfTurn"], w:1.2, s:1.06, recvDeep:1.3, assist:1.08 } },
  jackal:   { label:"ジャッカル",         style:"K08", desc:"こぼれ球・ゴール前の混戦に強い", buff:{ reb:1.35, shot:1.03 } },
  gegen:    { label:"ゲーゲンプレス",     style:"T11", desc:"奪われた直後に奪い返しやすい", buff:{ gegen:1.18 } },
  bigmatch: { label:"ビッグマッチ",       style:"T17", desc:"決勝・格上との試合で力が上がる", buff:{ big:1.05 } },
  pkace:    { label:"PK の名手",          style:"K14", desc:"PK が決まりやすい", buff:{ pkK:1.15 } },
  oneone:   { label:"1対1の名手",         style:"K21", desc:"至近距離・1対1のシュートを止める", buff:{ gkNear:1.10 } },
  touch:    { label:"ファーストタッチ",   style:"K10", desc:"受けてすぐ前を向き、次の手が速い", buff:{ ch:["cmDrib","omDrib","omKeep","cfTurn"], w:1.05, s:1.07 } },
  intercept:{ label:"インターセプター",   style:"K16", desc:"パスを読んで奪う", buff:{ def:1.09, on:"pass" } },
  block:   { label:"シュートブロック",   style:"T12", desc:"身体を投げ出してシュートを防ぐ", buff:{ blk:1.20 } },
  aerial:   { label:"空中戦の守護者",     style:"K13", desc:"空中のボールを迎撃する(守備のときの空中戦)", buff:{ aerD:1.18 } },
  clutch:   { label:"クラッチ",           style:"T08", desc:"終盤・1点差以内の場面のシュートが強い", buff:{ clutch:1.12 } },
  innerlap: { label:"インナーラップ",     style:"K12", desc:"内側を駆け上がる", buff:{ ch:["sbInner"], w:1.3, s:1.08 } },
  carrier:  { label:"運ぶドリブル",       style:"K18", desc:"持ち運んで前進する", buff:{ ch:["cbCarry","dmCarry","cmDrib"], w:1.25, s:1.07 } },
  inswing:  { label:"逆足のクロス",       style:"K06", desc:"巻いて入るクロスとCKが合いやすい", buff:{ ch:["smCross","wgCross","sbEarly"], w:1.1, s:1.10, ck:1.10 } }
};

/** 陣形の初期配置。[h, x] を GK から順に11人ぶん。試合中はカードを自由に動かせる */
const FORMS={
  "4-3-3":[[0.05,50],[0.26,86],[0.2,62],[0.2,38],[0.26,14],[0.42,47],[0.52,71],[0.6,36],[0.78,86],[0.84,50],[0.78,14]],
  "4-4-2":[[0.05,50],[0.26,86],[0.2,62],[0.2,38],[0.26,14],[0.52,86],[0.44,62],[0.52,38],[0.52,14],[0.82,62],[0.76,38]],
  "4-2-3-1":[[0.05,50],[0.26,86],[0.2,62],[0.2,38],[0.26,14],[0.42,62],[0.42,38],[0.6,84],[0.62,50],[0.6,16],[0.84,50]],
  "3-5-2":[[0.05,50],[0.2,73],[0.2,50],[0.2,27],[0.38,50],[0.565,70],[0.565,30],[0.47,92],[0.47,8],[0.82,62],[0.76,38]],
  // ここから pftb の陣形を wcc_f の物差しに換算して足した(→docs/03・docs/14 §14.139)
  "5-3-2":[[0.05,50],[0.355,88],[0.19,73],[0.21,50],[0.19,27],[0.355,12],[0.4,50],[0.52,73],[0.52,27],[0.82,62],[0.82,38]],
  "4-3-1-2":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.42,50],[0.5,73],[0.5,27],[0.61,50],[0.82,62],[0.82,38]],
  "5-4-1":[[0.05,50],[0.355,88],[0.19,73],[0.22,50],[0.19,27],[0.355,12],[0.49,62],[0.49,38],[0.53,85],[0.53,15],[0.82,50]],
  "3-4-3":[[0.05,50],[0.2,73],[0.23,50],[0.2,27],[0.47,62],[0.47,38],[0.5,86],[0.5,14],[0.82,82],[0.84,50],[0.82,18]],
  "4-1-4-1":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.38,50],[0.54,85],[0.54,15],[0.56,62],[0.56,38],[0.82,50]],
  "4-3-2-1":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.42,50],[0.47,73],[0.47,27],[0.65,62],[0.65,38],[0.83,50]],
  "4-4-2ダイヤ":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.37,50],[0.52,73],[0.52,27],[0.585,50],[0.86,66],[0.79,34]],
  "4-2-2-2":[[0.05,50],[0.27,86],[0.2,62],[0.2,38],[0.27,14],[0.4,64],[0.4,36],[0.6,72],[0.6,28],[0.86,66],[0.79,34]],
  "ゼロトップ":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.41,50],[0.51,73],[0.51,27],[0.64,50],[0.8,84],[0.8,16]],
  "4-3-3アシメ":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.39,50],[0.57,66],[0.54,22],[0.83,86],[0.83,46],[0.75,16]],
  "4-2-4":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.48,64],[0.48,36],[0.77,88],[0.84,62],[0.76,38],[0.77,12]],
  "9.5番":[[0.05,50],[0.25,85],[0.2,62],[0.2,38],[0.25,15],[0.415,64],[0.415,36],[0.61,80],[0.61,20],[0.595,50],[0.86,50]],
  "4-2-3-1ロー":[[0.05,50],[0.27,85],[0.2,62],[0.2,38],[0.27,15],[0.37,64],[0.37,36],[0.565,50],[0.7,82],[0.83,50],[0.7,18]]
};
/** 陣形の画面での名前。セーブデータは FORMS のキーのままなので、表示だけ英語にする(→docs/62 §62.15) */
const FORM_LABEL={ "4-4-2ダイヤ":"4-4-2 DIAMOND", "ゼロトップ":"FALSE NINE", "4-3-3アシメ":"4-3-3 ASYM", "9.5番":"No.9.5", "4-2-3-1ロー":"4-2-3-1 LOW" };
const formName=f=>FORM_LABEL[f]||f;

/**
 * 選手カード(仮データ・すべて架空)。
 * [id, 背番号, 表示名, ポジション, 得意な役割, off, def, tec, pow, spd, sta, スキル]
 * 表示名は差し替え層(PACK)で上書きできる(→docs/01 §1.4)。
 */
// GK の OFE はフィード(ロングキックの判定。→docs/32 §32.8)。もとはロングキックに使っていた POW と同じ値
const CARD_ROWS=[
  ["h01", 1,"マレーニ","GK",["GK"],       14,17,11,14,10,10,"stopper"],
  ["h02", 2,"ダルコ",  "DF",["SB"],        9,14,12,11,16,15,"over"],
  ["h03", 4,"ベルグ",  "DF",["CB"],        6,17,10,16,11,12,"leader"],
  ["h04", 5,"ソウザ",  "DF",["CB"],        7,16,12,15,12,12,"cover"],
  ["h05", 3,"リンド",  "DF",["SB"],       10,13,13,10,15,16,"cross"],
  ["h06", 6,"カンテロ","MF",["DMF","CMF"], 8,15,13,13,12,17,"hunt"],
  ["h07", 8,"ヴィレス","MF",["CMF","OMF"],13,10,16,11,12,14,"passer"],
  ["h08",10,"モレッティ","MF",["OMF","CMF"],14, 8,17,10,13,12,"chance"],
  ["h09", 7,"サリフ",  "FW",["WG","SMF"], 15, 6,15, 9,17,12,"wing"],
  ["h10", 9,"グラーフ","FW",["CF"],       18, 5,13,16,14,11,"hunter"],
  ["h11",11,"ニコ",    "FW",["WG"],       15, 6,16, 8,16,12,"fanta"],
  ["h12",12,"オルソ",  "GK",["GK"],       13,15,10,13, 9,10,"pkstop"],
  ["h13",15,"パヴェル","DF",["CB","SB"],   6,15,10,14,12,12,"block"],
  ["h14",14,"ジョアン","MF",["CMF","DMF"],11,12,14,12,12,15,"dynamo"],
  ["h15",17,"ティモ",  "MF",["SMF","WG"], 13, 8,14, 9,16,13,"touch"],
  ["h16",19,"ブルーノ","FW",["CF"],       16, 5,12,15,13,11,"tower"],

  ["a01", 1,"ケーラー","GK",["GK"],       15,17,10,15, 9,10,"stopper"],
  ["a02", 2,"ハキム",  "DF",["SB"],       10,13,13,10,16,15,"over"],
  ["a03", 4,"ヴァルガ","DF",["CB"],        6,17,11,16,10,12,"line"],
  ["a04", 5,"ドミンゴ","DF",["CB"],        7,16,11,15,12,13,"mark"],
  ["a05", 3,"テオドル","DF",["SB"],        9,14,12,11,15,15,"cross"],
  ["a06", 7,"ラファ",  "MF",["SMF","WG"], 13, 8,15, 9,16,14,"cross"],
  ["a07", 6,"ロドルフォ","MF",["DMF","CMF"], 9,15,15,13,11,16,"maker"],
  ["a08", 8,"ペドラ",  "MF",["CMF","OMF"],13,10,17,10,12,14,"thru"],
  ["a09",11,"ヴィニ",  "MF",["SMF","WG"], 14, 7,15, 9,17,13,"wing"],
  ["a10", 9,"レヴァン","FW",["CF"],       17, 5,14,15,12,11,"target"],
  ["a11",10,"ムバレ",  "FW",["CF","WG"],  17, 5,15,11,18,12,"runner"],
  ["a12",13,"ノイマン","GK",["GK"],       13,15,10,13, 9,10,"sweeper"],
  ["a13",15,"ルカシュ","DF",["CB","SB"],   6,15,10,14,12,12,"manmark"],
  ["a14",14,"カミロ",  "MF",["CMF","DMF"],11,12,14,12,12,15,"captain"],
  ["a15",17,"ジェイ",  "MF",["SMF","WG"], 13, 8,14, 9,16,13,"longp"],
  ["a16",19,"オスカル","FW",["CF"],       16, 5,12,15,13,11,"hunter"]
];
/** 年齢(仮データ)。若い選手は能力が低めで育ちやすく、ベテランはその逆(→docs/05 §5.4) */
const CARD_AGE={ h01:30, h02:26, h03:29, h04:27, h05:23, h06:31, h07:25, h08:27, h09:22, h10:29, h11:20, h12:34, h13:21, h14:24, h15:19, h16:32, a01:31, a02:24, a03:30, a04:27, a05:25, a06:23, a07:28, a08:26, a09:21, a10:31, a11:24, a12:20, a13:22, a14:29, a15:19, a16:33 };
/* ---- 国籍と動物占い(→docs/08 §8.6・docs/05 §5.5) ----
 * 動物は wcc_f 独自の12種。4つの群れに3種ずつ。**生年月日から出す**: 1900-01-01 からの日数を 12 で割った余り(tools/gen_cards.py と同じ)。
 * 相性: 同じ群れ = 良い / 群れの並び(草原 → 森 → 海 → 空 → 草原)で隣 = ふつう / 向かいの群れ = 張り合う */
const ANI_GROUP=["草原","森","海","空"];
const ANIMALS=[
  { name:"獅子", g:0 }, { name:"狼", g:1 }, { name:"鯱", g:2 }, { name:"鷲", g:3 },
  { name:"馬",   g:0 }, { name:"熊", g:1 }, { name:"海豚", g:2 }, { name:"隼", g:3 },
  { name:"犀",   g:0 }, { name:"鹿", g:1 }, { name:"鮫", g:2 }, { name:"梟", g:3 }
];
const ANI_ICON=["🦁","🐺","🐋","🦅","🐎","🐻","🐬","🦅","🦏","🦌","🦈","🦉"];
function aniOfDate(y,m,d){ return Math.round((Date.UTC(y,m-1,d)-Date.UTC(1900,0,1))/864e5)%ANIMALS.length; }
/** 動物の相性 2=良い / 1=ふつう / 0=張り合う */
function aniCompat(a,b){ const d=Math.abs(ANIMALS[a].g-ANIMALS[b].g); return d===0?2:d===2?0:1; }
const NAT_NAME={ ENG:"イングランド", SCO:"スコットランド", IRL:"アイルランド", FRA:"フランス", ESP:"スペイン", POR:"ポルトガル",
  ITA:"イタリア", GER:"ドイツ", NED:"オランダ", BEL:"ベルギー", SUI:"スイス", AUT:"オーストリア", CRO:"クロアチア", SRB:"セルビア",
  SVN:"スロベニア", SVK:"スロバキア", POL:"ポーランド", HUN:"ハンガリー", UKR:"ウクライナ", RUS:"ロシア", GEO:"ジョージア", ARM:"アルメニア",
  TUR:"トルコ", GRE:"ギリシャ", MNE:"モンテネグロ", KOS:"コソボ", DEN:"デンマーク", NOR:"ノルウェー", SWE:"スウェーデン",
  BRA:"ブラジル", ARG:"アルゼンチン", URU:"ウルグアイ", COL:"コロンビア", ECU:"エクアドル", USA:"アメリカ", CAN:"カナダ", MEX:"メキシコ", JAM:"ジャマイカ",
  EGY:"エジプト", ALG:"アルジェリア", MAR:"モロッコ", CMR:"カメルーン", CIV:"コートジボワール", NGA:"ナイジェリア", SEN:"セネガル", GUI:"ギニア",
  UZB:"ウズベキスタン", KOR:"韓国", JPN:"日本" };
/** 架空の選手(アズーロFC・ロッソ)の国籍。id から決まる */
const NAT_POOL=["ITA","ITA","ESP","FRA","GER","NED","POR","BRA","ARG","ENG","BEL","CRO","URU","JPN"];

/** チームスタイルの初期セット(→docs/14 §14.177) */
const MAB_DEFAULT=["leader","half","morale"];
/** 監督能力(→docs/10 §10.2 C)。名前は FOOTISTA 2021 にあったもの(調べて分かった10種 + 士気向上)と、wcc_f で足した3種 */
const MAB=[
  { id:"center",   name:"センターアタック強化", sn:"センター攻撃", desc:"中央の選手(前線・中盤)の力が少し上がる" },
  { id:"side",     name:"サイドアタック強化", sn:"サイド攻撃",   desc:"サイドの選手の力が少し上がる" },
  { id:"counter",  name:"カウンターアタック強化", sn:"カウンター攻撃", desc:"奪ってすぐの速い攻めが通りやすい" },
  { id:"post",     name:"ポストプレイ強化", sn:"ポストプレイ",     desc:"FW がボールを受けやすく、空中戦に強い" },
  { id:"duel",     name:"デュエル強化", sn:"デュエル",         desc:"シュートを防ぐ・ボールを追う力が上がる" },
  { id:"hotline",  name:"クラブホットライン強化", sn:"ホットライン", desc:"チャンスメイクのパスが効く" },
  { id:"leader",   name:"リーダーシップ", sn:"リーダー",       desc:"KP のスタイルの効き目が上がる" },
  { id:"half",     name:"ハーフタイムケア", sn:"HT ケア",     desc:"ハーフタイムにスタミナが少し多く戻る" },
  { id:"dfc",      name:"DFコーチング", sn:"DF 強化",         desc:"DF の力が少し上がる" },
  { id:"stamina",  name:"スタミナコントロール", sn:"スタミナ", desc:"スタミナが減りにくい" },
  { id:"morale",   name:"士気向上",             desc:"全員の力がほんの少し上がる" },
  { id:"setpiece", name:"セットプレイ強化", sn:"セットプレイ",     desc:"FK・CK・PK が決まりやすい" },
  { id:"saving",   name:"セービング強化", sn:"セービング",       desc:"GK のセーブが上がる" },
  { id:"spurt",    name:"ラストスパート",       desc:"75分以降、全員の力が上がる" }
];
const MAB_RANK=["I","II","III","マスター"];
/**
 * ハーフタイムの指示(→docs/10 §10.8)。**特殊練習1つにつき1つ**で、上がる軸・下がる軸は練習と同じ(本家の表と同じ対応)。
 * 同じ特殊練習を TUNING.ht.unlock 回すると覚える。初めから使えるのは HT_BASIC の3つ(上がる軸だけ・効きは小さめ)
 */
const HT_PHRASE={ "1VS1":"1対1で勝負しろ", "1タッチゲーム":"細かくパスを回せ", "3vs1とりかご":"ボールを失うな", "4VS4パスゲーム":"パスワークで崩せ",
  "CK練習":"CKを生かせ", "FK練習":"FKを生かせ", "オーバーラップ":"サイドバックも上がれ", "オフ・ザ・ボールの動き":"ボールの無い所で動け",
  "カテナチオ":"ゴール前に鍵をかけろ", "カバーリング":"互いにカバーしろ", "キック&ラッシュ":"蹴って走れ", "クロスボール":"クロスを放り込め",
  "ゲーゲンプレス":"奪われたらすぐ奪い返せ", "ゲルマン魂":"最後まで諦めるな", "コーチング":"声をかけ合え", "サイドアタック":"サイドを突け",
  "サインプレイ":"練習した形を出せ", "シャトルラン":"走り負けるな", "シャンパンサッカー":"華麗に崩せ", "ショートカウンター":"高い位置で奪って速く",
  "ストップ・ザ・ゲーム":"試合を落ち着かせろ", "セクシーフットボール":"魅せて勝て", "セットプレイ":"セットプレイで仕留めろ", "ダイナミズム":"全員で動け",
  "ダイレクトシュート":"迷わず撃て", "ダイレクトパス":"ワンタッチではたけ", "ダイレクトプレイ":"手数をかけるな", "トータルフットボール":"全員で攻めて全員で守れ",
  "ハイインテンシティー":"強度を上げろ", "ハイプレス":"前から奪いに行け", "パス&ラン":"出したら走れ", "ビルドアップ":"後ろから組み立てろ",
  "フルコート3対3":"数的優位を作れ", "ポジション変更":"ポジションを入れ替えろ", "ポストプレイ":"前線で収めろ", "ポゼッションフットボール":"ボールを握れ",
  "マンマーク":"マークを外すな", "ミニゲーム":"狭い所で勝て", "ムービングフットボール":"動きながら崩せ", "ラインディフェンス":"ラインをそろえろ",
  "リトリート":"一度引いて守れ", "ロングカウンター":"引いて一気に返せ", "攻守の切り替え":"切り替えを速く", "紅白戦":"練習どおりにやれ",
  "組織プレイ":"組織で戦え", "中央突破":"真ん中をこじ開けろ", "特殊セットプレイ":"とっておきを出せ", "非公開練習":"相手の裏をかけ" };
/* ハーフタイムの指示(→docs/26 §26.5)。どの指示にも「代わりに失うもの」がある:
 *   振り分け(down で下がる軸)/ 消耗(stam: 後半のスタミナの減りが TUNING.ht.stamK 倍)/ 限定(pos: その役割の選手にだけ効く)
 * 強さ k は htK が物差しでそろえる */
const HT_BASIC=[
  { id:"b1", name:"気合いを入れ直せ", up:"ODRCSP", down:"", stam:true },
  { id:"b2", name:"集中を切らすな",   up:"DC",     down:"O" },
  { id:"b3", name:"攻めの姿勢を見せろ", up:"OS",   down:"D" }
];
const HT_SPEC={
  "トータルフットボール":{ up:"ODRCSP", stam:true }, "ムービングフットボール":{ up:"ORS", down:"P" }, "攻守の切り替え":{ up:"OD", stam:true },
  "ゲルマン魂":{ up:"PD", down:"S" }, "ハイインテンシティー":{ up:"OPDCS", stam:true }, "ビルドアップ":{ up:"RP", down:"C" },
  "ポゼッションフットボール":{ up:"OR", down:"S" }, "組織プレイ":{ up:"DC", down:"O" }, "ダイレクトパス":{ up:"RS", down:"P" },
  "シャンパンサッカー":{ up:"ORS", down:"D" }, "セクシーフットボール":{ up:"OR", pos:["MF"] }, "サインプレイ":{ up:"RP", down:"O" },
  "1タッチゲーム":{ up:"RS", down:"D" }, "オフ・ザ・ボールの動き":{ up:"OS", pos:["FW"] }, "パス&ラン":{ up:"ORS", stam:true },
  "カテナチオ":{ up:"DC", down:"OS" }, "ショートカウンター":{ up:"OS", down:"R" }, "マンマーク":{ up:"DC", pos:["DF"] },
  "1VS1":{ up:"OS", pos:["FW"] }, "ダイレクトシュート":{ up:"OR", pos:["FW"] }, "ポストプレイ":{ up:"OP", pos:["FW"] },
  "FK練習":{ up:"OP", down:"S" }, "CK練習":{ up:"PD", down:"S" }, "ラインディフェンス":{ up:"DR", down:"S" },
  "ポジション変更":{ up:"ODP", stam:true }, "ミニゲーム":{ up:"RC", down:"P" },
  "ゲーゲンプレス":{ up:"OCS", stam:true }, "ハイプレス":{ up:"C", pos:["FW","MF"] }, "キック&ラッシュ":{ up:"OP", down:"R" },
  "ダイナミズム":{ up:"ODCS", stam:true }, "リトリート":{ up:"DS", down:"O" },
  "紅白戦":{ up:"ODRCSP", stam:true }, "コーチング":{ up:"PD", down:"O" }
};
/** 指示の強さ: budget を「上がる軸の数 − 下がる軸の数 × downR」で割り、代わり(消耗・限定)の分だけ上乗せ(どの指示もほぼ同じ得に) */
function htK(h){
  const X=TUNING.ht, n=Math.max(0.5,h.up.length-(h.down||"").length*X.downR);
  return Math.min(X.kMax,X.budget/n*(h.stam?X.stamMul:1)*(h.pos?X.posMul:1));
}

const CARDS={};
CARD_ROWS.forEach(r=>{
  CARDS[r[0]]={ id:r[0], no:r[1], name:r[2], pos:r[3], roles:r[4],
    off:r[5], def:r[6], tec:r[7], pow:r[8], spd:r[9], sta:r[10], skill:r[11]||null, age:CARD_AGE[r[0]]||26 };
  // 国籍と動物は id から決める疑似の値(誕生日は年齢に合う年の中で id から決まる日)
  const h=hashStr("nat:"+r[0]), c=CARDS[r[0]], y=2025-c.age;
  c.nat=NAT_POOL[h%NAT_POOL.length];
  const day=hashStr("birth:"+r[0])%365, dt=new Date(Date.UTC(y,6,1)+day*864e5);
  c.ani=aniOfDate(dt.getUTCFullYear(),dt.getUTCMonth()+1,dt.getUTCDate());
});

/**
 * クラブ(2つ・架空)。xi は FORMS の並び順(GKが先頭)。
 *   kp    … 既定の KP / links … 連携の線 [カード, カード, 段(1〜3)]
 * 連携は段階3で育つようにする。それまでは固定値(→docs/04 §4.6)
 */
const TEAMS={
  azr:{ id:"azr", name:"アズーロFC", short:"AZR", color:"#2f7fe0", form:"4-3-3", kp:"h10",
        xi:["h01","h02","h03","h04","h05","h06","h07","h08","h09","h10","h11"],
        bench:["h12","h13","h14","h15","h16"],
        links:[["h08","h10",3],["h07","h10",2],["h09","h10",1],["h11","h10",1],["h07","h08",2],
               ["h06","h07",2],["h03","h04",3],["h02","h09",2],["h05","h11",2]] },
  ros:{ id:"ros", name:"ロッソ・ユナイテッド", short:"ROS", color:"#e0483a", form:"4-4-2", kp:"a11",
        xi:["a01","a02","a03","a04","a05","a06","a07","a08","a09","a10","a11"],
        bench:["a12","a13","a14","a15","a16"],
        links:[["a10","a11",3],["a08","a11",2],["a08","a10",1],["a07","a08",2],["a06","a02",2],
               ["a09","a05",2],["a03","a04",3],["a06","a10",1],["a09","a11",2]] }
};

// 架空のカード(CARD_ROWS)の SB・SMF・WG は、所属クラブの既定の陣形で置かれる側(控えは id のたね)で左右に分ける(→docs/17)
for(const t of Object.values(TEAMS)){
  const f=FORMS[t.form];
  t.xi.concat(t.bench).forEach((id,i)=>{ const c=CARDS[id]; if(!c||!c.roles.some(r=>LR_ROLE[r]))return;
    const x=i<11?f[i][1]:null, side=x!=null&&x!==50?(x<50?"L":"R"):(hashStr("side:"+id)%2?"R":"L");
    c.roles=sidedRoles(c.roles,side); });
}
for(const c of Object.values(CARDS))if(c.roles.some(r=>LR_ROLE[r]))c.roles=sidedRoles(c.roles,hashStr("side:"+c.id)%2?"R":"L");

/**
 * 表示の差し替え層。実名パックや画像はここへ流し込む(→docs/01 §1.4)。
 * 本体には架空名だけを持ち、PACK は端末に読み込んだときだけ埋まる。
 */
const PACK={ names:{}, teams:{}, images:{}, art:{}, story:{}, uniques:{} };   // uniques … 固有タグの実在の呼び名(公開版は架空。→docs/23 §23.14)   // story … レジェンドの軌跡の台本(実際の足跡。手元のパックだけ。→docs/50)
/** レアリティのクラス名。オールタイムレジェンド(A)はレジェンド(L)の見た目に黒と金を重ねる(→docs/43) */
const rarCls=r=>r==="A"?"L r-A":(r||"B");
// ルーキーカード(→docs/43 B)。grow … 経験の入りの倍率 / starIs … ライジングスターのタグが付く個人能力の★
TUNING.rc={ grow:1.3, starIs:4 };   // art … 実在選手に似せた絵(カードid → { stand, play, goal }。→docs/41)
const nameOf=card=>PACK.names[card.id]||card.name;
const teamNameOf=t=>(PACK.teams[t.id]&&PACK.teams[t.id].name)||t.name;

/* ---------- タグ(チームと選手のバフ・デバフ。→docs/23) ----------
 * TAGS: id → { name, scope:"team"|"player", kind, pol:1 バフ / -1 デバフ, desc, dur:試合数 | null(条件が解けるまで), endOn:"win"|"lose", opp:打ち消すタグ, fx:{ 語彙:"+m" … } }
 *   fx の値は「向き + 強さ」: "+m" = ×(1 + 中)、"-m" = ×(1 − 中)。強さは TUNING.tag.str
 *   derived:true … 別の状態から読む(施設充実 = スポンサーの報酬 S.biz.boost)。上限の数には入れない
 *   keep:true … 上限の数に入れず、押し出されない(黄金期)。dur:"graph.golden" のような文字は TUNING.grow から読む
 *   fx の motLock:"on" … 全員(ケガ以外)を絶好調に固定する */
// 相手チームのタグ(→docs/70)。gap … 力の差がこの値を越えるごとに1つ / cap … [この試合数より前, 上限の数] / first … 初めての任期の上限 / p … 1つずつ付く率 / hold … 続く試合数 / revengeP … 「雪辱」を候補に入れる率(勝った相手は多いので)
//   all・pair … 能力すべて / タグの2つの能力に足す量 / fansTier … 相手の強さの段(1〜5)ごとの、勝ったときのファンの倍率 / fansTag … タグ1つごとに足す倍率
TUNING.oppTag={ gap:[16,20,24], cap:[[30,0],[50,1],[75,2],[9999,3]], first:1, p:0.65, hold:24, revengeP:0.5, all:2, pair:2,
  fansTier:[0.6,0.8,1.0,1.4,2.0], fansTag:0.3 };
// 相手の連携の育ち(→docs/70)。up … 任期の終わりに、今の線が1段太くなる率 / add … 任期の終わりに増える線の本数 / thick … そのうち太線の割合
TUNING.oppLink={ up:1.0, add:8, thick:0.5 };
// 覚醒の星(→docs/70 §70.10)。段 tier 以下のクラブの KP が、任期の間に★5 まで育って覚醒する。
//   at … ★1〜5 になる任期の進み(jit … クラブごとの早い遅い) / up・awake … ★1つ・覚醒で能力すべてに足す量 / show … この★から札・新聞・秘書に出る
TUNING.oppStar={ tier:3, at:[0.15,0.30,0.45,0.60,0.78], jit:0.08, up:0.9, awake:1.8, show:3 };
TUNING.tag={
  str:{ s:0.15, m:0.3, l:0.5, x:1.0 },   // 小・中・大・特大(×2)
  teamMax:3,                      // チームの汎用(保存するもの)の上限。超えたら残りの試合がいちばん短いものを押し出す
  playerMax:2,                    // 選手の汎用の上限(任期まで続くもの・一過性のもの、それぞれ)
  streak:3,                       // 勢い・スランプが付く連勝・連敗の数
  // 段が上がるタグ(→docs/23 §23.12): 破竹の勢い・泥沼の連勝・連敗 / 王者の行進の負けなし・崩壊寸前の勝ちなし / 不発の無得点 / 重い疲れ(この疲労以上)の続き / ゾーンの絶好調の続き
  chain:{ rush:5, march:8, mire:5, collapse:7, dud:3, dud2:5, tireFat:0.08, tire1:3, tire2:5, zone:3 }
};
const ALL6_T=["off","def","tec","pow","spd","sta"];   // 能力すべて(チームのタグの上乗せ用。→docs/23 §23.12)
const TAGS={
  golden:   { name:"黄金期到来",   scope:"team", kind:"gen", pol:1,  keep:true, dur:"graph.golden", fx:{ motLock:"on" }, endMsg:"黄金期がひと区切り(金色の成長グラフはそのまま)", desc:"選手全員が絶好調。調子が落ちない" },
  momentum: { name:"勢い",         scope:"team", kind:"gen", pol:1,  dur:10, endOn:"lose", opp:"slump", fam:"flowUp", fx:{ motUp:"+m" }, desc:"勝ったとき、調子が上がりやすい。負けると消える" },
  slump:    { name:"スランプ",     scope:"team", kind:"gen", pol:-1, dur:null, endOn:"win", opp:"momentum", fam:"flowDown", fx:{ motDown:"+m" }, desc:"負けたとき、調子が下がりやすい。勝つと消える" },
  // 段が上がるチームの流れ(→docs/23 §23.12 ①)。step … 崩れたときに戻る段 / stepOn … 崩れる結果
  rush:     { name:"破竹の勢い",   scope:"team", kind:"gen", pol:1,  dur:null, fam:"flowUp", step:"momentum", stepOn:"lose", fx:{ motUp:"+l", motDown:"-s" }, desc:"5連勝。調子が上がりやすく、落ちにくい。負けると「勢い」に戻る" },
  march:    { name:"王者の行進",   scope:"team", kind:"gen", pol:1,  dur:null, fam:"flowUp", step:"rush", stepOn:"lose", fx:{ motUp:"+l", motDown:"-m" }, desc:"8試合負けなし。調子が上がりやすく落ちにくい。負けると「破竹の勢い」に戻る" },   // 能力 +1 は外した(勝つほど強い雪だるまを弱める。→docs/55 案B)
  mire:     { name:"泥沼",         scope:"team", kind:"gen", pol:-1, dur:null, fam:"flowDown", step:"slump", stepOn:"win", fx:{ motDown:"+l" }, desc:"5連敗。調子が下がりやすい。勝つと「スランプ」に戻る" },
  collapse: { name:"崩壊寸前",     scope:"team", kind:"gen", pol:-1, dur:null, fam:"flowDown", step:"mire", stepOn:"win", fx:{ motDown:"+l", motUp:"-m" }, stat:[{ who:"all", st:ALL6_T, k:"s", neg:true }], desc:"7試合勝ちなし。能力すべて −1、調子が上がりにくい。勝つと「泥沼」に戻る" },
  // 組み合わせ・出来事で付くチームのタグ(→docs/23 §23.12 ②③)
  unity:    { name:"一体感",       scope:"team", kind:"gen", pol:1,  dur:10, fx:{ motUp:"+m", motDown:"-m" }, desc:"ムードメーカーと勢いがかみ合った。調子が上がりやすく、落ちにくい" },
  pride:    { name:"地域の誇り",   scope:"team", kind:"gen", pol:1,  dur:5,  fx:{ money:"+s", motDown:"-s" }, desc:"地元に愛されている。入場料 ×1.15、調子が落ちにくい" },
  resolve:  { name:"反骨心",       scope:"team", kind:"gen", pol:1,  dur:5,  fx:{ motDown:"-m" }, desc:"批判を力に変える。負けても調子が落ちにくい" },
  promo:    { name:"昇格の勢い",   scope:"team", kind:"gen", pol:1,  dur:10, opp:"releg", fx:{ motDown:"-m" }, desc:"チームの調子が落ちにくい" },
  releg:    { name:"降格の重圧",   scope:"team", kind:"gen", pol:-1, dur:10, opp:"promo", fx:{ motDown:"+m" }, desc:"チームの調子が落ちやすい" },
  facTrain: { name:"練習場施設充実",   scope:"team", kind:"gen", pol:1, derived:true, desc:"スポンサーの報酬" },
  facTact:  { name:"戦術室施設充実",   scope:"team", kind:"gen", pol:1, derived:true, desc:"スポンサーの報酬" },
  facLounge:{ name:"ラウンジ施設充実", scope:"team", kind:"gen", pol:1, derived:true, desc:"スポンサーの報酬" },
  facMed:   { name:"メディカル施設充実", scope:"team", kind:"gen", pol:1, derived:true, desc:"スポンサーの報酬" },
  oil:      { name:"オイルマネー",     scope:"team", kind:"gen", pol:1, derived:true, desc:"王族の投資ファンドと契約中。カードの金パック(ワールドクラス・レジェンド)が出る率 ×2" }
};
/** スポンサーの報酬の効果 → 施設充実のタグ(オーナーの案: 報酬は施設の名前に寄せる。中身は今の報酬のまま) */
const SP_FAC_TAG={ indExp:"facTrain", indSec:"facTrain", loungeOk:"facLounge", loungeExp:"facLounge", loungeSec:"facLounge",
  care:"facMed", careSec:"facMed", noFat:"facMed", injury:"facMed", bench:"facTact", keepForm:"facTact" };

/* ---- チームの称号(→docs/23 §23.3)----
 * 国の称号: 先発11人が同じ国籍で実際に戦い、試合のあとに確率で付く(重ねるほど上がる。急造では取りにくい)。効くのは先発がその国の11人のときだけ
 * クラブの称号: 黄金期(金色が3つ)に届いたとき、金色の3軸の組み合わせで付く。いつでも効く
 * 能力の上乗せ: stat:[{ who:"all"|"DF"|"MF"|"FW"|"FM"(FW と MF)|"DM"(DF と MF), st:[能力], k:"s"|"m"|"l" }]。量は TUNING.tag.stat、1つの能力の合計は statCap まで */
Object.assign(TUNING.tag,{
  stat:{ s:1, m:2, l:3 },
  statCap:3,
  uniqK:0.05,                             // 固有の裏のパラメータ: stat の量 1 につき、試合の中の能力の効きを +5%(l = 3 で +15%。→docs/32 §32.10)
  nation:{ from:5, step:0.03, max:0.30, winK:1.5 }   // その国の11人で戦った試合が from 試合目から判定。率 = step ×(試合数 − from + 1)、上限 max、勝てば ×winK
});
const TITLE_NATION={
  ITA:["カテナチオ",            [{ who:"all", st:["def"], k:"m" }]],
  ENG:["キックアンドラッシュ",  [{ who:"all", st:["spd"], k:"m" }]],
  NED:["トータルフットボール",  [{ who:"all", st:["sta"], k:"m" }]],
  CRO:["バトレニ",              [{ who:"all", st:["tec"], k:"m" }]],
  SWE:["ブローギューラ",        [{ who:"all", st:["spd","tec"], k:"s" }]],
  ESP:["無敵艦隊",              [{ who:"all", st:["tec"], k:"m" }]],
  DEN:["ダニッシュダイナマイト",[{ who:"all", st:["tec"], k:"m" }]],
  GER:["ゲルマン魂",            [{ who:"all", st:["pow"], k:"m" }]],
  FRA:["シャンパンサッカー",    [{ who:"all", st:["tec"], k:"m" },{ who:"MF", st:["off"], k:"s" }]],
  BEL:["ロードダウフェルス",    [{ who:"all", st:["tec"], k:"m" }]],
  POR:["セレソンダスキナス",    [{ who:"all", st:["tec"], k:"m" },{ who:"FW", st:["spd"], k:"s" }]],
  ARG:["セレスティブランコ",    [{ who:"all", st:["off"], k:"m" }]],
  URU:["セレステ",              [{ who:"all", st:["spd"], k:"m" },{ who:"DF", st:["pow"], k:"s" }]],
  BRA:["カナリア軍団",          [{ who:"all", st:["off"], k:"m" },{ who:"all", st:["tec"], k:"s" }]],
  JPN:["大和魂",                [{ who:"all", st:["tec"], k:"m" },{ who:"all", st:["sta"], k:"s" }]]
};
// 金色の3軸(OFE/DEF・SPE/POW・TEC/STA の順に1文字ずつ)→ クラブの称号
const TITLE_CLUB={
  OSR:["銀河系軍団",       [{ who:"all", st:["off","tec"], k:"s" },{ who:"FW", st:["off"], k:"m" }]],
  OSC:["ヘヴィメタル・フットボール",         [{ who:"all", st:["spd","sta"], k:"s" }]],
  OPR:["ドリームチーム",             [{ who:"FM", st:["off","pow"], k:"s" }], { motDown:"-s" }],
  OPC:["クレイジー・ギャング",         [{ who:"FM", st:["pow","sta"], k:"s" }]],
  DSR:["パーク・ザ・バス",         [{ who:"DM", st:["spd"], k:"s" },{ who:"FW", st:["off"], k:"s" }]],
  DSC:["ゾーンプレス", [{ who:"DF", st:["spd","sta"], k:"m" }]],
  DPR:["老貴婦人",       [{ who:"DF", st:["def","tec"], k:"s" }], { motDown:"-m" }],
  DPC:["インヴィンシブルズ",           [{ who:"DF", st:["def","pow"], k:"m" }]]
};
const TAG_WHO={ all:"全員", DF:"DF", MF:"MF", FW:"FW", FM:"FW・MF", DM:"DF・MF" };
const tagStatTxt=L=>L.map(x=>TAG_WHO[x.who]+"の "+x.st.map(k=>STAT_LABEL[k]).join("・")+" +"+TUNING.tag.stat[x.k]).join("、");
for(const nat in TITLE_NATION){ const [name,stat]=TITLE_NATION[nat];
  TAGS["n_"+nat]={ name, scope:"team", kind:"title", sub:"nation", nat, pol:1, keep:true, dur:null, stat,
    desc:"国の称号。先発がこの国の11人のとき: "+tagStatTxt(stat) }; }
for(const k in TITLE_CLUB){ const [name,stat,fx]=TITLE_CLUB[k];
  TAGS["c_"+k]={ name, scope:"team", kind:"title", sub:"club", pol:1, keep:true, dur:null, stat, fx,
    desc:"クラブの称号(黄金期の形): "+tagStatTxt(stat)+(fx&&fx.motDown?"、調子が落ちにくい":"") }; }

/* ---- 選手のタグ(→docs/23 §23.4)----
 * 汎用: 調子・話題・出場の記録から付く。1人2つまで(残りの短いものから押し出す)。特性: ポジションの色。1人1つ(付け替え)
 * 選手の fx の語彙: inj(ケガの起きやすさ)/ comm(コミュニケーションの成功しやすさ)/ exp(経験の入り)/ motUp・motDown / motLock:"on" /
 *   fat(試合の疲労)/ kp(KP の効き目)/ noInj:"on"(ケガをしない)。teamFx … SQUAD にいるとチームに効く
 * stat の when: 省略 = いつでも / "start" 先発のとき / "sub" 途中出場のとき / "final" 決勝のとき */
TUNING.tag.str.x=1;                       // 「たまらない」など、まるごと消す強さ
TUNING.tag.stat.x=5;                      // MVP の「超」
Object.assign(TUNING.tag,{
  statCapX:5,                             // MVP がいるときの1つの能力の上限
  player:{ propP:0.10, propTrust:2,       // 選手からの提案: 信頼度の段 propTrust 以上の個人練習で propP。1人につき任期に1回
    rookieAge:23, vetAge:31,              // 加入で ROOKIE・ベテラン
    wait:10, rebel:15,                    // 出場なしが続いた試合数で 出番待ち・反抗期
    bandiera:70,                          // バンディエラ: この任期の出場が bandiera に最初に届いた1人だけ(チームに1人)
    superSub:2, ace:10, pillar:30, kpWin:10, iron:20,
    injN:2, careN:5,                      // ケガの回数でケガがち、ケアの回数でケガに強い
    rateMin:7.0, rateN:5 }                // そのポジションで採点 rateMin 以上が rateN 試合続くと特性
});
const ALL6=["off","def","tec","pow","spd","sta"];
Object.assign(TAGS,{
  injRes:  { name:"ケガに強い",   scope:"player", kind:"gen", pol:1,  dur:null, opp:"injProne", fx:{ inj:"-m" }, desc:"ケガをしにくい" },
  injProne:{ name:"ケガがち",     scope:"player", kind:"gen", pol:-1, dur:null, opp:"injRes",   fx:{ inj:"+m" }, desc:"ケガをしやすい" },
  rebel:   { name:"反抗期",       scope:"player", kind:"gen", pol:-1, dur:5, opp:"growth", fx:{ comm:"-m" }, desc:"コミュニケーションが失敗しやすい" },
  newcomer:{ name:"伸びしろ",     scope:"player", kind:"gen", pol:1,  dur:null, fx:{ exp:"+x" }, desc:"途中から加わった。チームの★に追いつくまで経験 ×2" },   // →docs/55 案C
  growth:  { name:"成長期",       scope:"player", kind:"gen", pol:1,  dur:5, opp:"rebel",  fx:{ comm:"+m", exp:"+s" }, desc:"コミュニケーションが成功しやすく、経験が入りやすい" },
  rookie:  { name:"ROOKIE",       scope:"player", kind:"gen", pol:1,  dur:5, onAdd:"mot4", fx:{ motDown:"-l" }, desc:"加入したての若手。絶好調で始まり、調子が落ちにくい" },
  veteran: { name:"ベテラン",     scope:"player", kind:"gen", pol:1,  dur:5, fx:{ fat:"-x" }, desc:"加入したての熟練。試合の疲労がたまらない" },
  bandiera:{ name:"バンディエラ", scope:"player", kind:"gen", pol:1,  dur:null, fx:{ inj:"-s" }, stat:[{ st:["sta"], k:"s" }], desc:"クラブの顔(チームに1人)。STA +1、ケガをしにくい" },
  supersub:{ name:"スーパーサブ", scope:"player", kind:"gen", pol:1,  dur:null, stat:[{ when:"sub", st:["off","spd","tec","pow"], k:"m" }], desc:"途中出場すると OFE・SPE・TEC・POW +2" },
  ace:     { name:"エース",       scope:"player", kind:"gen", pol:1,  dur:null, stat:[{ when:"start", st:["off","tec","spd"], k:"m" }], desc:"先発すると OFE・TEC・SPE +2" },
  pillar:  { name:"精神的支柱",   scope:"player", kind:"gen", pol:1,  dur:null, teamFx:{ motDown:"-s" }, desc:"SQUAD にいるとチームの調子が落ちにくい" },
  mvp:     { name:"MVP",          scope:"player", kind:"gen", pol:1,  dur:5, capX:true, fx:{ noInj:"on" }, stat:[{ st:ALL6, k:"x" }], desc:"大舞台の主役。能力すべて +5、ケガをしない" },
  strat:   { name:"戦略家",       scope:"player", kind:"gen", pol:1,  dur:null, fx:{ kp:"+s" }, desc:"KP の効き目が上がる" },
  iron:    { name:"鉄人",         scope:"player", kind:"gen", pol:1,  dur:10, fx:{ fat:"-m" }, desc:"試合の疲労がたまりにくい" },
  waiting: { name:"出番待ち",     scope:"player", kind:"gen", pol:-1, dur:null, endOn:"played", fx:{ motDown:"+m" }, desc:"調子が落ちやすい。出場すると「やる気爆発」に変わる" },
  burst:   { name:"やる気爆発",   scope:"player", kind:"gen", pol:1,  dur:1, onAdd:"mot4", fx:{ motLock:"on" }, desc:"待ちに待った出番。次の試合は絶好調" },
  scorer:  { name:"得点感覚",     scope:"player", kind:"gen", pol:1,  dur:3, fam:"goalUp", stat:[{ st:["off"], k:"s" }], desc:"ゴールの匂いがわかる。OFE +1" },
  // 段が上がる選手のタグ(→docs/23 §23.12 ①)
  sniff:   { name:"ゴールの嗅覚", scope:"player", kind:"gen", pol:1,  dur:3, fam:"goalUp", stat:[{ st:["off"], k:"m" }], desc:"2試合連続の得点。OFE +2" },
  machine: { name:"量産体制",     scope:"player", kind:"gen", pol:1,  dur:3, fam:"goalUp", stat:[{ st:["off"], k:"m" },{ st:["tec"], k:"s" }], desc:"3試合連続の得点。OFE +2・TEC +1" },
  dud:     { name:"不発",         scope:"player", kind:"gen", pol:-1, dur:10, fam:"goalDown", stat:[{ st:["off"], k:"s", neg:true }], desc:"FW が3試合続けて無得点。OFE −1。得点すると消える" },
  dud2:    { name:"決定力不足",   scope:"player", kind:"gen", pol:-1, dur:10, fam:"goalDown", fx:{ motDown:"+s" }, stat:[{ st:["off"], k:"m", neg:true }], desc:"FW が5試合続けて無得点。OFE −2、調子が落ちやすい。得点すると消える" },
  tire1:   { name:"疲労の蓄積",   scope:"player", kind:"gen", pol:-1, dur:null, endOn:"rested", fam:"tire", fx:{ fat:"+s" }, desc:"休まずに出続けている。やる気が下がりやすく、ケガをしやすい(×1.3)。休ませると消える" },
  tire2:   { name:"オーバーワーク", scope:"player", kind:"gen", pol:-1, dur:null, endOn:"rested", fam:"tire", fx:{ fat:"+m" }, desc:"休まずに出続けた。やる気が下がりやすく、ケガをしやすい(×1.8)。このままケガをすると「ケガがち」に。休ませると消える" },
  zone:    { name:"ゾーン",       scope:"player", kind:"gen", pol:1,  dur:3, stat:[{ st:ALL6, k:"s" }], desc:"絶好調が3試合続いた。能力すべて +1" },
  // 組み合わせ・出来事で付く選手のタグ(→docs/23 §23.12 ②③)
  showman: { name:"スーパースター", scope:"player", kind:"gen", pol:1,  dur:null, stat:[{ when:"final", st:ALL6, k:"m" }], desc:"スター選手が大舞台に強い。決勝で能力すべて +2" },
  awaken:  { name:"覚醒の予感",   scope:"player", kind:"gen", pol:1,  dur:5, fx:{ exp:"+l" }, desc:"成長期に点を取り始めた。経験 ×1.5" },
  turmoil: { name:"騒動",         scope:"player", kind:"gen", pol:-1, dur:3, fx:{ motUp:"+m", motDown:"+l", comm:"-m" }, desc:"反抗期にゴシップが重なった。調子が乱れやすく、コミュニケーションが失敗しやすい" },
  doubt:   { name:"迷い",         scope:"player", kind:"gen", pol:-1, dur:5, fx:{ motDown:"+m" }, desc:"移籍の話で迷っている。調子が落ちやすい" },
  rising:  { name:"ライジングスター", scope:"player", kind:"gen", pol:1, dur:null, stat:[{ st:ALL6, k:"s" }], desc:"ルーキーカードの選手が育った(個人能力 ★4)。能力すべて +1(任期の終わりまで)" },
  laureate:{ name:"受賞者",       scope:"player", kind:"gen", pol:1,  dur:null, fx:{ motDown:"-m" }, desc:"前の任期の賞を受けた。調子が落ちにくく、SQUAD にいると入場料 ×1.3(任期の終わりまで)" },
  callup:  { name:"代表帰り",     scope:"player", kind:"gen", pol:1,  dur:3, fx:{ exp:"+m", motUp:"+s" }, desc:"代表で刺激を受けてきた。経験 ×1.3、調子が上がりやすい" },
  bigstage:{ name:"大舞台に強い", scope:"player", kind:"gen", pol:1,  dur:null, stat:[{ when:"final", st:ALL6, k:"s" }], desc:"決勝で能力すべて +1" },
  // 会場の熱のタグ(→docs/78 §78.7)。blaze・douse の印は applyTagStats が試合のカードに付ける
  blaze:   { name:"熱狂を力に",   scope:"player", kind:"gen", pol:1,  dur:null, mark:"blaze", desc:"大歓声を背に、一段上のプレーを見せる" },
  douse:   { name:"火消し",       scope:"player", kind:"gen", pol:1,  dur:null, mark:"douse", desc:"相手を勢いづかせない" }
});
// 特性(ポジション)。pos のポジションで出たときだけ効く。grp … 選手からの提案で、そのグループ(GK・DF・MF・FW)の選手にも候補に出す
const TRAITS={
  gkGuard:  ["守護神",                ["GK"],                  ["GK"], [{ st:ALL6, k:"s" }]],
  gkSweep:  ["スイーパーキーパー",    ["GK"],                  ["GK"], [{ st:["spd","tec"], k:"m" }]],
  gkWall:   ["壁",                    ["GK"],                  ["GK"], [{ st:["def","pow"], k:"m" }]],
  libero:   ["リベロ",                ["CB"],                  ["DF"], [{ st:["sta","spd"], k:"s" }]],
  sweeper:  ["スイーパー",            ["CB"],                  ["DF"], [{ st:["def","pow"], k:"s" }]],
  stopper:  ["ストッパー",            ["CB"],                  ["DF"], [{ st:["def"], k:"m" }]],
  wingback: ["ウイングバック",        ["LSB","RSB"],           ["DF"], [{ st:["spd","off"], k:"s" }]],
  crosser:  ["クロッサー",            ["LWG","RWG","LSB","RSB","LMF","RMF"], ["DF","MF","FW"], [{ st:["tec","spd"], k:"s" }]],
  watchdog: ["番犬",                  ["DMF"],                 ["MF"], [{ st:["sta","def"], k:"s" }]],
  anchor:   ["アンカー",              ["DMF"],                 ["MF"], [{ st:["tec","off"], k:"s" }]],
  b2b:      ["ボックス・トゥ・ボックス",["CMF"],               ["MF"], [{ st:["sta","off"], k:"s" }]],
  fanta:    ["ファンタジスタ",        ["OMF"],                 ["MF"], [{ st:["tec"], k:"m" }]],
  no10:     ["No.10",                 ["ST","OMF"],            ["MF","FW"], [{ st:["off"], k:"m" }]],
  no95:     ["No.9.5",                ["ST","CF"],             ["FW"], [{ st:["def","sta"], k:"s" }]],
  target:   ["ターゲットマン",        ["CF"],                  ["FW"], [{ st:["pow"], k:"m" }]],
  dribbler: ["ドリブラー",            ["LWG","RWG"],           ["FW"], [{ st:["spd","tec"], k:"s" }]],
  // 2026-12-07 に足した11(コンビの部品。→docs/23 §23.13 A)
  kicker:   ["キックの名手",          ["GK"],                  ["GK"], [{ st:["tec","pow"], k:"s" }]],
  airguard: ["空中戦の番人",          ["CB"],                  ["DF"], [{ st:["pow","def"], k:"s" }]],
  builder:  ["ビルドアッパー",        ["CB"],                  ["DF"], [{ st:["tec"], k:"m" }]],
  fakesb:   ["偽サイドバック",        ["LSB","RSB"],           ["DF"], [{ st:["tec","sta"], k:"s" }]],
  regista:  ["レジスタ",              ["DMF","CMF"],           ["MF"], [{ st:["tec","off"], k:"s" }]],
  worker:   ["ハードワーカー",        ["CMF","LMF","RMF"],     ["MF"], [{ st:["sta"], k:"m" }]],
  maker:    ["チャンスメーカー",      ["LMF","RMF","OMF"],     ["MF"], [{ st:["tec"], k:"m" }]],
  poacher:  ["ポーチャー",            ["CF","ST"],             ["FW"], [{ st:["off"], k:"m" }]],
  false9:   ["偽9番",                 ["CF"],                  ["FW"], [{ st:["tec"], k:"m" }]],
  inside:   ["インサイドフォワード",  ["LWG","RWG"],           ["FW"], [{ st:["off","tec"], k:"s" }]],
  shadow:   ["シャドーストライカー",  ["OMF","ST"],            ["MF","FW"], [{ st:["off","spd"], k:"s" }]]
};
/** カードの型 → いちばん合う特性(→docs/23 §23.13 B)。当たらないとき・そのポジションで効かないときは能力の近さで選ぶ */
const PT_TRAIT={ gk_stop:"gkGuard", gk_sweep:"gkSweep", gk_feed:"kicker", cb_stop:"stopper", cb_build:"builder", cb_air:"airguard", cb_cover:"sweeper",
  sb_atk:"wingback", sb_in:"fakesb", dm_anchor:"anchor", dm_destroy:"watchdog", dm_regista:"regista", cm_b2b:"b2b", cm_maker:"regista", cm_runner:"worker",
  om_10:"no10", om_shadow:"shadow", om_creator:"fanta", w_drib:"dribbler", w_cutin:"inside", w_cross:"crosser", w_play:"maker",
  cf_poach:"poacher", cf_target:"target", cf_false9:"false9", cf_all:"no95" };
for(const k in TRAITS){ const [name,pos,grp,stat]=TRAITS[k];
  TAGS["t_"+k]={ name, scope:"player", kind:"trait", pol:1, dur:null, pos, grp, stat,
    desc:"特性("+pos.join("・")+" で出たとき): "+stat.map(x=>x.st.length===6?"能力すべて":x.st.map(s=>STAT_LABEL[s]).join("・")).join("、")+" +"+TUNING.tag.stat[stat[0].k] }; }

/* ---- コンビ(→docs/23 §23.13)----
 * 型のコンビ: 先発の11人に、決まったポジションで決まった特性を持つ選手がそろうと発動。特別なコンビ: 仲間のタグ(カードが持つ)の組が全員先発で発動
 * 効き目: メンバーだけ、試合中のその動きの成功率が上がる(能力は上げない)。メンバーが1人でも下がると止まる。数の上限なし */
TUNING.tag.combo={ k:[0,0,0.2,0.3], sp:[0,0,0.4,0.5], opp:{ tier:4, n:[1,2] },
  // 動きごとの重み: 同じ k でも試合への効きがそろうように(200〜300試合で測った。→docs/23 §23.13 H)。倍率の上乗せは max まで
  w:{ pas:1.5, shot:0.4, blk:1.0, tkl:0.55, chase:1.3, gegen:1.3, recv:0.8, aerial:0.8, recvDeep:2.5, assist:0.6, sta:2.5, cut:0.5, aerD:1.1, gk:0.3,
      sweep:2.5, offL:2.5, ctr:2.5, crs:2.5, brk:2.5, angle:1 }, max:1.0 };   // k / sp … 人数(2・3)ごとの上乗せ(型 / 特別)。opp … 段4以上の相手は型のコンビを n 個(段4 = 1・段5 = 2)持つとみなす
// 上がる動き: 試合のエンジンの倍率(FX0 のキー)。数は重みの倍数(ウイングは触る回数が少ないので突破の後のシュートを強く)。負は小さいほど良いもの(消耗)
const COMBO_FX={
  pass:   ["パスが通る",                   { pas:1 }],
  post:   ["ポストプレー・競り合い",       { recv:1, aerial:1 }],
  shot:   ["シュートの決定力",             { shot:1 }],
  deep:   ["裏へ飛び出して受ける",         { recvDeep:1, pas:1 }],
  thru:   ["裏へのスルーパス",             { assist:1, pas:1 }],
  brk:    ["突破",                         { brk:1, shot:3 }],
  cutin:  ["中への突破・シュート",         { brk:1, shot:3 }],
  cross:  ["サイドからのクロス",           { crs:1 }],
  stam:   ["終盤まで消耗しにくい",         { sta:-1 }],
  press:  ["寄せて奪う",                   { chase:1, gegen:1 }],
  cut:    ["パスカット",                   { cut:1 }],
  block:  ["シュートブロック",             { blk:1 }],
  duel:   ["1対1の寄せ",                   { tkl:1 }],
  airD:   ["セットプレーの守り",           { aerD:1 }],
  save:   ["セーブ・ブロック",             { gk:1, blk:1 }],
  line:   ["裏の処理",                     { sweep:1, offL:1 }],
  ctr:    ["奪った直後の攻め",             { ctr:1 }],
  air:    ["空中戦",                       { aerial:1, aerD:1 }],
  invade: ["ゴール前へ入り込んで受ける",   { recv:1, recvDeep:1 }],
  magic:  ["狭いところの突破とラストパス", { brk:1, assist:1 }],
  tempo:  ["パスが通る・消耗しにくい",     { pas:1, sta:-1 }],
  cyclone:["パスが通る・寄せて奪う",       { pas:1, chase:1 }],
  fort:   ["パスカット・シュートブロック", { cut:1, blk:1 }]
};
// 型のコンビ: [id, 名前, メンバー(特性の id の並び。ポジションを絞るときは [[特性…], [ポジション…]]), 上がる動き, 決まり("side" … 同じサイド)]
const COMBO_TYPES=[
  ["twin",    "ツインタワー",         [["target"],["target","no95"]],                                   "post"],
  ["hunter",  "ゴールハンター",       [["poacher"],["target"]],                                         "shot"],
  ["f9",      "偽9番とシャドー",      [["false9"],["shadow"]],                                          "deep"],
  ["aun",     "阿吽のパスルート",     [["fanta","no10"],["no95"]],                                      "thru"],
  ["dream",   "ドリームライン",       [[["dribbler"],["LWG"]],[["dribbler"],["RWG"]]],                  "brk"],
  ["cutin",   "カットイン",           [["inside"],["fakesb"]],                                          "cutin", "side"],
  ["wing",    "サイドの翼",           [["wingback"],["crosser","maker"]],                               "cross", "side"],
  ["shihai",  "支配のトライアングル", [["anchor"],["b2b"],["fanta"]],                                   "pass"],
  ["build",   "後ろからの組み立て",   [["builder"],["regista"]],                                        "pass"],
  ["engine",  "エンジンルーム",       [["worker"],["worker"],["b2b"]],                                  "stam"],
  ["delta",   "デルタプレス",         [["watchdog","b2b"],["watchdog","b2b"],["watchdog","b2b"]],       "press"],
  ["kekkai",  "結界のトライアングル", [["watchdog","anchor"],["stopper"],["stopper"]],                  "cut"],
  ["curtain", "鉄のカーテン",         [["stopper"],["stopper"],["sweeper"]],                            "block"],
  ["kyougeki","挟撃",                 [["stopper"],["libero"]],                                         "duel"],
  ["airfort", "空の要塞",             [["airguard"],["airguard"]],                                      "airD"],
  ["sanju",   "ゴール前の三銃士",     [["gkGuard","gkWall"],["stopper"],["stopper"]],                   "save"],
  ["linekeep","ラインの番人",         [["gkSweep"],["libero"]],                                         "line"],
  ["quick",   "速攻の起点",           [["kicker"],["dribbler","poacher"]],                              "ctr"]
];
const COMBOS={};
for(const [id,name,mem,eff,rule] of COMBO_TYPES)
  COMBOS["k_"+id]={ id:"k_"+id, name, n:mem.length, eff, side:rule==="side",
    mem:mem.map(m=>Array.isArray(m[0])?{ tr:m[0], pos:m[1] }:{ tr:m, pos:null }) };
// 特別なコンビ: カードが初めから持つ仲間のタグ(m_ + カードの id)。組の全員が先発でそろうと発動(→docs/23 §23.13 D)
if(typeof SPECIAL_COMBOS!=="undefined")for(const c of SPECIAL_COMBOS){
  COMBOS[c.id]={ id:c.id, name:c.name, n:c.ids.length, ids:c.ids, eff:c.eff, special:true };
  for(const id of c.ids)TAGS[TAGS["m_"+id]?"m_"+id+"~"+c.id:"m_"+id]={ name:c.name, scope:"player", kind:"mate", card:true, pol:1, dur:null, combo:c.id,
    desc:"仲間のタグ。同じタグの仲間 "+c.ids.length+"人が全員先発すると、コンビ「"+c.name+"」("+COMBO_FX[c.eff][0]+")" };
}
/** コンビの上乗せ(人数と、型か特別かで) */
const comboK=C=>(C.special?TUNING.tag.combo.sp:TUNING.tag.combo.k)[Math.min(C.n,3)];
/** コンビの試合の中の倍率({ FX0 のキー: 倍率 }) */
function comboFx(C){ const T=TUNING.tag.combo, k=comboK(C), o={}, E=Object.entries(COMBO_FX[C.eff][1]), sq=Math.sqrt(E.length);   // 動きが2つのコンビは1つずつ控えめに
  for(const [key,d] of E){ const u=Math.min(T.max,k*(T.w[key]||1)*Math.abs(d)/sq); o[key]=d<0?1/(1+u):1+u; } return o; }
const comboDesc=C=>(C.special?"特別なコンビ":"コンビ")+": "+COMBO_FX[C.eff][0]+" ×"+(1+comboK(C)).toFixed(1);

/* ---- 第5段(→docs/23): 固有・出来事・自動で付くチームのタグ ---- */
Object.assign(TUNING.tag,{
  unique:{ kamiAge:20, kamiApp:10, princeApp:50, crybadN:2, academyAge:21 },
  event:{ p:0.12 },                       // 試合のあとに出来事が起きる率(1つずつ。答えるまで次は起きない)
  fever:[10000,30000,60000,100000],       // ファンの節目(越えたら「サポーターの熱狂」)
  crowd:3                                 // カップの試合が続いた数で「過密日程」
});
// カードが持つ固有の型(tools/unique_source.txt の「型」)
const UNIQUE_KIND={
  striker:  { st:["off","pow"] },
  speedster:{ st:["spd","off"] },
  magic:    { st:["tec","spd"] },
  flair:    { st:["off","tec"] },
  maestro:  { st:["tec"], teamFx:{ motDown:"-s" } },
  wall:     { st:["def","pow"] },
  keeper:   { st:["def","pow","tec"], down:true },   // 3つ効くので一段弱い
  runner:   { st:["spd","sta"] },
  cover:    { st:["def","spd"] },                   // ここから 2026-12-08 に足した4つ(→docs/23 §23.14)
  builder:  { st:["def","tec"] },
  anchor:   { st:["def","sta"] },
  engine:   { st:["sta","off"] }
};
const statTxt=L=>L.map(x=>(x.st.length===6?"能力すべて":x.st.map(s=>STAT_LABEL[s]).join("・"))+" "+(x.neg?"−":"+")+TUNING.tag.stat[x.k]).join("、");
Object.assign(TAGS,{
  // 条件で付く固有(チームに1人ずつ。任期の終わりでクリア)。神の子・イル・プリンチペ・クライベイビーは 2026-12-08 からカードの固有に移し、条件では付かない(前の保存に残るぶんのため残す。→docs/23 §23.14)
  kami:    { name:"神の子",           scope:"player", kind:"unique", pol:1, dur:null, stat:[{ st:ALL6, k:"m" },{ when:"final", st:ALL6, k:"s" }], desc:"固有: 20歳以下で能力の合計がチームの頂点。能力すべて +2、決勝ではさらに +1" },
  prince:  { name:"イル・プリンチペ", scope:"player", kind:"unique", pol:1, dur:null, stat:[{ st:["tec","off"], k:"l" }], teamFx:{ motDown:"-s" }, desc:"固有: 長く出続ける TEC 最上位の攻撃の選手。TEC・OFE +3、チームの調子が落ちにくい" },
  crybaby: { name:"クライベイビー",   scope:"player", kind:"unique", pol:1, dur:null, stat:[{ when:"hot", st:ALL6, k:"l" },{ when:"cold", st:ALL6, k:"s", neg:true }], desc:"固有: 気分屋のスター。絶好調のとき能力すべて +3、不調以下では −1" },
  academy: { name:"下部組織の至宝",   scope:"player", kind:"unique", pol:1, dur:null, fx:{ link:"+m" }, stat:[{ st:["tec"], k:"s" }], desc:"固有: 若くして覚醒した生え抜き。連携の経験 ×1.3、TEC +1" },
  // 出来事・自動で付くチームのタグ
  camp:    { name:"合宿",             scope:"team", kind:"gen", pol:1,  dur:5, fx:{ exp:"+m", fat:"+m" }, desc:"練習の経験 ×1.3。ただし疲労がたまりやすい" },
  boom:    { name:"スポンサー景気",   scope:"team", kind:"gen", pol:1,  dur:10, opp:"broke", fx:{ money:"+s" }, desc:"入場料 ×1.15" },
  broke:   { name:"経営難",           scope:"team", kind:"gen", pol:-1, dur:10, opp:"boom",  fx:{ money:"-s" }, desc:"大きな出費のあと。入場料 ×0.85" },
  fever:   { name:"サポーターの熱狂", scope:"team", kind:"gen", pol:1,  dur:5,  fx:{ motDown:"-l" }, desc:"ファンが節目を越えた。調子が落ちにくい" },
  crowded: { name:"過密日程",         scope:"team", kind:"gen", pol:-1, dur:null, endOn:"nocup", fx:{ fat:"+m" }, desc:"カップの試合が続いている。疲労がたまりやすい(カップ以外の試合で消える)" },
  afterglow:{ name:"優勝の余韻",      scope:"team", kind:"gen", pol:1,  dur:3,  fx:{ motUp:"+m" }, desc:"勝ったとき、調子が上がりやすい" },
  // 出来事で付く選手のタグ
  gossip:  { name:"ゴシップ",         scope:"player", kind:"gen", pol:-1, dur:3, fx:{ motUp:"+m", motDown:"+m" }, desc:"週刊誌に追われている。調子が上下しやすい" },
  mood:    { name:"ムードメーカー",   scope:"player", kind:"gen", pol:1,  dur:10, teamFx:{ motUp:"+s" }, desc:"ロッカールームの盛り上げ役。SQUAD にいると、勝ったときチームの調子が上がりやすい" },
  // 話題のタグ(白。→docs/23 §23.11): 能力には効かず、クラブのお金に効く。SQUAD にいる人数ぶん掛け算
  star:    { name:"スター選手",       scope:"player", kind:"fame", pol:0, dur:null, desc:"話題の中心。SQUAD にいると、入場料とスポンサー収入 ×1.3(何人でも掛け算。年俸の稼ぎには数えない)" },
  trouble: { name:"問題児",           scope:"player", kind:"fame", pol:0, bad:true, dur:null, desc:"スポンサーが嫌がる。SQUAD にいると、スポンサー収入 ×0.85(何人でも掛け算)" },
  birthday:{ name:"誕生日",           scope:"player", kind:"gen", pol:1,  dur:1, onAdd:"mot4", fx:{ motLock:"on" }, desc:"仲間に祝ってもらった。次の試合は絶好調" }
});
// カードが持つ固有はタグ u_カードの id(どの任期でも初めから持つ。保存しない。→docs/23 §23.4・§23.14)
// 効き目は裏のパラメータ(ufx): カードの能力の数字は変えず、試合の中でその能力が効く強さに掛かる。上限 20 の能力にも効く(→docs/32 §32.10)
// 強さ k は WC が中(m)、LE・ATLE が大(l)。ATLE は持ち味(ex)を1つ。持ち味はどれも試合中に効く
const UQ_DOWN={ l:"m", m:"s", s:"s" };
const UQ_EX={
  captain:{ teamFx:{ motDown:"-s" }, txt:"主将: SQUAD にいるとチームの調子が落ちにくい" },
  final:  { ustat:[{ when:"final", st:ALL6, k:"m" }], txt:"大舞台: 決勝で能力すべて +2" },
  mood:   { ustat:[{ when:"hot", st:ALL6, k:"l" },{ when:"cold", st:ALL6, k:"s", neg:true }], txt:"気分屋: 絶好調で能力すべて +3、不調以下で −1" },
  sub:    { ustat:[{ when:"sub", st:ALL6, k:"m" }], txt:"切り札: 途中から出ると能力すべて +2" },
  link:   { linkUp:true, txt:"つなぎ役: 試合中、この選手が関わる連携は1段上として効く" },
  // 条件で付いていた固有の効き目を引き継ぐ
  kami:   { ustat:[{ st:ALL6, k:"m" },{ when:"final", st:ALL6, k:"s" }], txt:"能力すべて +2、決勝ではさらに +1" },
  prince: { ustat:[{ st:["tec","off"], k:"l" }], teamFx:{ motDown:"-s" }, txt:"TEC・OFE +3、チームの調子が落ちにくい" },
  crybaby:{ ustat:[{ when:"hot", st:ALL6, k:"l" },{ when:"cold", st:ALL6, k:"s", neg:true }], txt:"絶好調のとき能力すべて +3、不調以下では −1" }
};
if(typeof UNIQUE_CARDS!=="undefined")for(const id in UNIQUE_CARDS){
  const u=UNIQUE_CARDS[id], K=UNIQUE_KIND[u.kind], k=K.down?UQ_DOWN[u.k||"l"]:u.k||"l", ufx=[{ st:K.st, k }];
  const ex=u.ex||"", tr=ex.startsWith("trait:")?ex.slice(6):null, X=tr?null:UQ_EX[ex]||null, T=tr&&TAGS["t_"+tr];
  const teamFx=Object.assign({},K.teamFx||{},X&&X.teamFx||{});
  TAGS["u_"+id]={ name:u.name, scope:"player", kind:"unique", card:true, pol:1, dur:null, ufx, teamFx:Object.keys(teamFx).length?teamFx:undefined,
    ustat:X&&X.ustat||null, linkUp:!!(X&&X.linkUp), traitUp:T?tr:null,
    desc:"固有(このカードだけ): 試合で "+K.st.map(s=>STAT_LABEL[s]).join("・")+" の力を"+(k==="l"?"大きく":k==="m"?"いっそう":"少し")+"発揮する"+
      (K.teamFx?"。SQUAD にいるとチームの調子が落ちにくい":"")+(X?"。"+X.txt:"")+(T?"。特性の上位互換:「"+T.name+"」がいつも効き、上乗せが一段大きい":"") };
}
/** 実名パックの呼び名(PACK.uniques)を固有タグの名前に。無ければ公開版の名前に戻す(→docs/23 §23.14) */
function uniqNames(){
  if(typeof UNIQUE_CARDS==="undefined")return;
  for(const id in UNIQUE_CARDS){ const T=TAGS["u_"+id]; if(!T)continue; if(T.name0==null)T.name0=T.name; T.name=(PACK.uniques&&PACK.uniques[id])||T.name0; }
}
/*
 * ランダムに起きる出来事(→docs/23 §23.2 の 2)。秘書が知らせ、2択で答える。p: 選手の出来事なら {n} に名前
 *   ch: [ 答え, 結果 ]。結果: team:タグ / player:タグ / bet:[率, 当たり, 外れ](選手のタグ)/ fat:疲労の増減
 */
// ゴシップの秘密の情報(→docs/38)。p … 新聞の号が手がかりを持つ率 / life … 調べられる試合数 / truth … 本当の秘密にたどり着く率(秘書の親密度の段)/ w … 種類の出やすさ /
//   weakK … 突いた相手のエースの OFE・SPE・TEC の下げ / cheatP・cheatFans … 突いたときに「卑怯」と書かれる率とファンの減り / fairFans / calmFans … 「気にしない・普段どおり」のファン / rotCalm … 叩きにいかなくても休む主力の数(→docs/71) / linkExp / spCost(億)
// p … 新聞の号に手がかりが載る率(2026-12-09 に 0.3 → 0.15。同じ種類は任期に1度まで。1任期に調べるのは 6〜8 件ほど。→docs/53 §53.2)
TUNING.scoop={ p:0.15, life:5, truth:[0.4,0.55,0.7,0.85,0.9,0.95], w:{ ace:2, transfer:2, night:2, pair:2, sponsor:1, plan:2, ob:1,
    invest:1.5, ledger:1.5, pain:2, poach:1.5, rest:1.5, youth:1, bigsp:1 },
  weakK:2, cheatP:0.4, cheatFans:1500, fairFans:800, calmFans:300, rotCalm:1, linkExp:40, spCost:0.3,
  // 右腕からの新しい手がかり(→docs/53 §53.2)。額は 1任期の稼ぎ 約195〜335億(docs/47 §47.9)に合わせた仮の値
  invest:30, investN:10, investW:5, investFail:0.1,          // 出資: +30億、10試合で5勝できないとファン −10%
  ledgerFix:3, ledgerP:0.5, ledgerLoss:0.2, ledgerFans:0.05,   // 帳簿の穴: 調査 −3億 / 放っておくと 50% で資金 −20%・ファン −5%
  painP:0.4, keepCost:8, keepBond:10, youthCost:15, bigSpCost:3,
  ignoreP:0.35,   // 危険の手がかり(帳簿・痛み)を調べずに古くなったとき、本当に起きる率
  directP:0.2 };  // 相棒(段4)以上: 試合のあと、秘書が極秘の情報を直接持ってくる率
/*
 * 選手の性格(→docs/40)。並びは grow.js の PERS_LABEL と同じ。実在選手風のカードは tools/squads.local.txt の「性格」の列で決まり、無ければ id から計算
 *   meet … ミーティングの★突破で合う言い方(0 褒める / 1 厳しく / 2 任せる)/ consult … 相談で合う言い方(0 共感 / 1 背中を押す / 2 助言)
 *   fx … ささやかな効き目(タグの効き目と同じ強さの記号): motUp・motDown(調子の上下)/ lounge(ラウンジの成功)/ indExp(個人練習の経験)/
 *        meet(ミーティングの成功)/ teamMotDown(SQUAD にいるとチームの調子が落ちにくい)/ cap(キャプテンの向き +)/ big(決勝・格上の相手で能力すべて +)
 */
const PERS_IDS=["praise","compet","mypace","hot","cool","cheer","craft","sens","ambit","leader"];
TUNING.pers={ meet:[0,1,2,1,2,0,2,0,1,2], consult:[0,1,2,0,2,0,1,0,1,2],
  fx:{ hot:{ motUp:"+m", cap:1 }, cool:{ motUp:"-s", motDown:"-m" }, cheer:{ lounge:"+m" }, craft:{ indExp:"+m", meet:"-s" },
       sens:{ motUp:"+m", motDown:"+m" }, ambit:{ big:"s" }, leader:{ teamMotDown:"-s", cap:1 } } };
const persIdOf=id=>(typeof CARDS!=="undefined"&&CARDS[id]&&CARDS[id].pers&&PERS_IDS.includes(CARDS[id].pers))?CARDS[id].pers:PERS_IDS[hashStr("pers:"+id)%PERS_IDS.length];
// 隠しイベント: レジェンドマッチ(→docs/44)。comps … 招待状が届く大会(2大巨頭)/ rareP … OB に会っていないときに届く率 / packA … レジェンドパックの2枚目・3枚目がオールタイムレジェンドになる率
TUNING.lm={ comps:["CT","ICC"], rareP:0.15, packA:0.3, secLv:5, offP:0.3 };
TUNING.mentor={ until:10, from:3, boostN:5 };   // 師弟関係(→docs/53 §53.9): 申し出は任期の10試合目まで・教えの倍率は5試合
TUNING.award={ share:[0.28,0.40], asShare:[0.12,0.22], minAp:5, xiRate:6.8, youngAge:23,
  poyW:{ gl:3, as:2, mvp:4, rate:10, title:2 }, mgrTitle:8,
  prize:{ poy:5, shoe:3, gk:3, young:2, mgr:3 }, fans:{ poy:3000, shoe:2000, gk:1500, young:1500, mgr:2000 } };   // 長い期間の賞(→docs/37)
const TAG_EVENTS=[
  { k:"camp",   q:"地元の企業から、合宿の申し出が届きました。",           ch:[["受ける",{ team:"camp" }],["断る",{ teamFat:-0.04 }]] },
  { k:"boom",   q:"地元の企業が、協賛を増やしたいそうです。広告に {n} を出してほしいとのこと。", p:true,
    ch:[["受ける",{ team:"boom", player:"gossip", next:{ k:"c_shoot", after:[3,6], p:0.7 } }],["断る",{ sec:1 }]] },
  { k:"rumor",  q:"{n} が移籍の噂に心を乱しているようです。",              p:true, ch:[["話を聞く",{ bet:[0.6,"growth",null] }],["放っておく",{ player:"rebel" }]] },
  { k:"press",  q:"{n} の私生活が週刊誌に載りました。",                    p:true, ch:[["かばう",{ bond:1 }],["本人に任せる",{ bet:[0.5,"mood","gossip"] }]] },
  { k:"mood",   q:"{n} がロッカールームを盛り上げています。",              p:true, ch:[["任せる",{ player:"mood" }],["静かに見守る",{ bond:1 }]] },
  { k:"bday",   q:"今日は {n} の誕生日です。",                             p:true, ch:[["みんなで祝う",{ player:"birthday" }],["普段どおり",{ bond:1 }]] },
  { k:"extra",  q:"{n} が居残りで自主練をしたいと言っています。",          p:true, ch:[["付き合う",{ player:"growth", fat:0.08, next:{ k:"c_extra", after:[3,6], p:0.7 } }],["休ませる",{ fat:-0.08 }]] },
  // 第2弾(→docs/23 §23.12 ③)。pick … 選ぶ選手(inj = ケガをしたことがある / cap = キャプテン)。money は億、fans は人、teamFat は SQUAD 全員の疲労
  { k:"callup", q:"{n} が代表に招集されました。",                           p:true, ch:[["送り出す",{ player:"callup", fat:0.06, next:{ k:"c_intl", after:[3,6], p:0.6 } }],["クラブを優先させる",{ bet:[0.5,null,"rebel"], bond:-1, next:{ k:"c_coach", after:[3,6], p:0.7 } }]] },
  { k:"charity",q:"地元の病院から、チャリティーマッチの依頼が来ました。",   ch:[["受ける",{ team:"pride", fans:1500, teamFat:0.03 }],["断る",{ teamFat:-0.03 }]] },
  { k:"gear",   q:"{n} に、スパイクの契約の話が来ています。",               p:true, ch:[["受けさせる",{ bet:[0.6,"scorer","gossip"], money:0.3, next:{ k:"c_spike", after:[3,6], p:0.7 } }],["サッカーに集中させる",{ sec:1 }]] },
  { k:"critic", q:"スポーツ紙に、監督を批判する記事が出ました。",           ch:[["会見で反論する",{ teamBet:[0.5,"momentum","slump"], next:{ k:"c_critic", after:[2,4], p:0.7 } }],["黙って結果で返す",{ team:"resolve" }]] },
  { k:"rally",  q:"{n} が、決起集会を開きたいと言っています。",             p:true, pick:"cap", ch:[["許可する",{ team:"unity", teamFat:0.03 }],["今は練習に集中",{ teamFat:-0.02 }]] },
  { k:"night",  q:"{n} の夜遊びが、週刊誌に見つかりました。",               p:true, ch:[["罰金を科す",{ player:"rebel", money:0.2, next:{ k:"c_sorry", after:[3,6], p:0.6 } }],["今回は見逃す",{ player:"gossip", next:{ k:"c_night", after:[3,7], p:0.7 } }]] },
  { k:"mentor", q:"{n} の恩師が、クラブハウスを訪ねてきました。",           p:true, ch:[["会わせる",{ player:"growth" }],["練習を優先させる",{ fat:-0.04 }]] },
  { k:"trip",   q:"次は長距離の遠征です。移動をどうしますか？",             ch:[["前の日に入る(0.5億)",{ money:-0.5, teamFat:-0.05, next:{ k:"c_trip", after:[2,5], p:0.7 } }],["いつもどおり",{ teamFat:0.05 }]] },
  { k:"kids",   q:"地元の子どもたちが、クラブハウスに見学に来ています。",   ch:[["選手と交流させる",{ team:"pride", fans:800, teamFat:0.02, next:{ k:"c_youth", after:[25,45], p:0.5 } }],["見学だけにする",{ teamFat:-0.02 }]] },
  { k:"rehab",  q:"ケガから戻った {n} が、焦っているようです。",           p:true, pick:"inj", ch:[["じっくり戻す",{ fat:-0.06, next:{ k:"c_back", after:[3,6], p:0.8 } }],["すぐ使う",{ bet:[0.5,"burst","injProne"], bond:-1, next:{ k:"c_rehab", after:[3,6], p:0.6 } }]] },
  // 続きのきっかけになる出来事(→docs/57)
  { k:"event",  q:"大手の飲料メーカーが、試合前のイベントに選手を出してほしいそうです。", ch:[["受ける",{ money:0.8, teamFat:0.04, next:{ k:"c_event", after:[2,5], p:0.6 } }],["断る",{ teamFat:-0.03 }]] },
  { k:"trainee",q:"練習生の中に、光るものを持つ子がいます。",                ch:[["目をかける(0.2億)",{ money:-0.2, next:{ k:"c_youth", after:[20,40], p:0.6 } }],["今は見送る",{}]] },
  // 出来事の続き(→docs/57)。chain … ふつうの抽選には入らない。前の選択の数試合後に起きる。{n} は前の出来事と同じ選手
  { k:"c_night",  chain:true, p:true, q:"{n} が、また週刊誌に載りました。",                 ch:[["厳しく処分する",{ player:"rebel", money:0.3 }],["今回も見逃す",{ player:"trouble" }]] },
  { k:"c_sorry",  chain:true, p:true, q:"{n} が、罰金のことで謝りに来ました。",             ch:[["受け入れる",{ drop:"rebel", bond:2, player:"mood" }],["突き放す",{ bond:-2 }]] },
  { k:"c_shoot",  chain:true, q:"広告の撮影が、試合の前日に入ってしまいました。",          ch:[["撮影に出す",{ money:0.5, teamFat:0.05 }],["断る(違約金 0.3億)",{ money:-0.3 }]] },
  { k:"c_spike",  chain:true, p:true, q:"{n} の新しいスパイクが、足に合わないようです。",    ch:[["元のスパイクに戻す(0.3億)",{ money:-0.3 }],["慣れるまで使わせる",{ bet:[0.5,"sniff","injProne"] }]] },
  { k:"c_rehab",  chain:true, p:true, q:"{n} が、同じ箇所に痛みを訴えています。",          ch:[["休ませる",{ fat:-0.1 }],["使い続ける",{ bet:[0.4,"iron","injProne"], bond:-1 }]] },
  { k:"c_back",   chain:true, p:true, q:"{n} が「完全に戻りました」と言っています。",      ch:[["次の試合から使う",{ player:"burst" }],["もう少し様子を見る",{ fat:-0.05 }]] },
  { k:"c_critic", chain:true, q:"反論の会見が話題になり、記者たちが次の試合を待ち構えています。", ch:[["受けて立つ",{ teamBet:[0.5,"resolve","slump"] }],["沈黙する",{}]] },
  { k:"c_intl",   chain:true, p:true, q:"{n} が、代表の試合で決勝点を決めました！",        ch:[["クラブでも称える",{ player:"star", side:"{n}、代表で決勝点" }],["浮かれないよう釘を刺す",{ player:"growth" }]] },
  { k:"c_coach",  chain:true, p:true, q:"代表監督から、{n} を送り出さなかったことに苦情が届きました。", ch:[["謝って次は送り出す",{ player:"callup", fat:0.06 }],["方針を貫く",{ bet:[0.5,null,"rebel"], fans:-500, bond:-2 }]] },
  { k:"c_youth",  chain:true, q:"以前クラブハウスに来ていた子が、うちの下部組織に入りたいそうです。", ch:[["迎え入れる",{ youth:1 }],["今は見送る",{}]] },
  { k:"c_trip",   chain:true, q:"遠征先のサポーターが、前の日から歓迎してくれていたそうです。", ch:[["お礼に交流会を開く",{ fans:1200, teamFat:0.02 }],["気持ちだけ受け取る",{ fans:300 }]] },
  { k:"c_extra",  chain:true, p:true, q:"{n} の居残り練習が、毎日続いています。",          ch:[["休ませる",{ fat:-0.06 }],["続けさせる",{ bet:[0.5,"awaken","tire2"] }]] },
  { k:"c_event",  chain:true, q:"イベントの疲れが抜けず、選手たちの動きが重そうです。",    ch:[["練習を軽くする",{ teamFat:-0.06 }],["気合いで乗り切る",{ teamBet:[0.4,"unity","slump"] }]] },
  // 練習のイベント(→docs/26 §26.4)。tr … 次のチーム練習に1回だけ出るレア訓練(配列なら1つを選ぶ)/ need … スタジアム・施設の条件 / w … 選ばれやすさ(段が高いほど大きい)
  { k:"trMedia", tr:"非公開練習", need:{ stad:5 }, w:5, q:"メディアが練習を取材に来ています。今日は非公開練習にしましょうか？", ch:[["非公開にする",{ train:1 }],["公開のままにする",{ fans:500 }]] },
  { k:"trFans",  tr:"フルコート3対3", need:{ stad:3 }, w:3, q:"サポーターが練習を見に来ています。見せる練習「{t}」をしませんか？", ch:[["やろう",{ train:1, teamFat:0.02 }],["いつもどおりで",{ teamFat:-0.02 }]] },
  { k:"trLocal", tr:["サイドアタック","中央突破","クロスボール","ロングカウンター"], need:{}, w:1, q:"地元のクラブから練習試合の申し込みです。「{t}」を試せそうです。", ch:[["受ける",{ train:1, teamFat:0.03 }],["断る",{ teamFat:-0.03 }]] },
  { k:"trPitch1", tr:"3vs1とりかご", need:{ train:1 }, w:1, q:"練習場に新しいミニピッチができました。「{t}」ができますよ。", ch:[["やろう",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trPitch2", tr:"4VS4パスゲーム", need:{ train:2 }, w:2, q:"練習場のミニピッチが広くなりました。「{t}」ができますよ。", ch:[["やろう",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trPhys1", tr:"シャトルラン", need:{ med:1 }, w:1, q:"フィジカルコーチが来てくれるそうです。「{t}」を見てもらいましょうか？", ch:[["頼む",{ train:1, teamFat:0.03 }],["今回は見送る",{ teamFat:-0.03 }]] },
  { k:"trPhys3", tr:"オーバーラップ", need:{ med:3 }, w:3, q:"一流のフィジカルコーチが来てくれるそうです。「{t}」を見てもらいましょうか？", ch:[["頼む",{ train:1, teamFat:0.03 }],["今回は見送る",{ teamFat:-0.03 }]] },
  { k:"trVideo1", tr:"セットプレイ", need:{ tact:1 }, w:1, q:"戦術室で、相手の映像を分析しました。「{t}」を詰めておきましょうか？", ch:[["やろう",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trVideo2", tr:"特殊セットプレイ", need:{ tact:2 }, w:2, q:"戦術室の分析で、相手の弱点が見えました。「{t}」を仕込みませんか？", ch:[["仕込もう",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trVideo3", tr:"ストップ・ザ・ゲーム", need:{ tact:3 }, w:3, q:"戦術室で、相手のエースの癖まで丸裸にしました。「{t}」をやりましょう。", ch:[["やろう",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trOb1", tr:"ダイレクトプレイ", need:{ lounge:1 }, w:1, q:"クラブの OB が顔を出してくれました。「{t}」を教えてくれるそうです。", ch:[["お願いする",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] },
  { k:"trOb3", tr:"カバーリング", need:{ lounge:3 }, w:3, q:"伝説の OB がラウンジに来ています。「{t}」を伝授してくれるそうです。", ch:[["お願いする",{ train:1, teamFat:0.02 }],["今回は見送る",{ teamFat:-0.02 }]] }
];

/* ---- COACHING NOTE(→docs/23 §23.10)----
 * 見つけたタグを任期をまたいで覚える手帳。付き方(how)と効き目(desc)を見せて、プレイヤーの知識とスキルを育てる。
 * 汎用・条件の固有の付き方はここに書く。称号・特性・カードの固有・コンビは決まりから文を作る(noteHow) */
const NOTE_HOW={
  star:"格上に勝つ・大会で優勝する・昇格を決める試合で活躍する", trouble:"同じ任期にゴシップが2回付く",
  golden:"成長グラフの金色が3つそろう(黄金期)",
  momentum:"3連勝する", slump:"3連敗する",
  rush:"5連勝する(勢いが上がる)", march:"8試合負けなし(破竹の勢いが上がる)", mire:"5連敗する(スランプが深まる)", collapse:"7試合勝ちなし(泥沼が深まる)",
  unity:"ムードメーカーがいて、チームに勢いがある / 決起集会を許可する", pride:"チャリティーマッチを受ける・地元の子どもたちと交流させる", resolve:"監督批判の記事に、黙って結果で返す",
  sniff:"2試合連続で得点する", machine:"3試合連続で得点する", dud:"FW が先発で3試合続けて無得点", dud2:"FW が先発で5試合続けて無得点",
  tire1:"試合のあとの重い疲れが3試合続く", tire2:"試合のあとの重い疲れが5試合続く", zone:"絶好調が3試合続く",
  showman:"スター選手が「大舞台に強い」を持つ", awaken:"成長期の選手が点を取る", turmoil:"反抗期の選手にゴシップが重なる", callup:"代表の招集に送り出す", doubt:"移籍で迷っている選手を放っておく(スクープ)", rising:"ルーキーカード(RC)の選手の個人能力が ★4 に届く", laureate:"任期の終わりの賞(年間最優秀選手・ゴールデンシュー・最優秀GK・最優秀若手)を受ける",
  promo:"リーグの最終節で昇格を決める", releg:"リーグの最終節で降格する",
  facTrain:"スポンサーのミッションを達成する(報酬が個人練習の系統)", facTact:"スポンサーのミッションを達成する(報酬が控えの不満・好調の維持の系統)",
  facLounge:"スポンサーのミッションを達成する(報酬がラウンジの系統)", facMed:"スポンサーのミッションを達成する(報酬がケア・疲労・ケガの系統)",
  oil:"まれに現れるレアスポンサー(王族の投資ファンド)と契約する",
  camp:"出来事「合宿の申し出」を受ける", boom:"出来事「協賛の増額」を受ける", broke:"スタジアムの改修で資金が費用の半分を切る",
  fever:"ファンが 1万・3万・6万・10万人を越える", crowded:"カップの試合が3つ続く", afterglow:"大会で優勝する",
  injRes:"同じ選手を任期の中で5回メディカルでケアする", injProne:"同じ選手が任期の中で2回ケガをする",
  rebel:"出場なしが15試合続く / 出来事「移籍の噂」を放っておく", growth:"23歳以下の選手の★が上がる / 出来事で話を聞く・自主練に付き合う",
  newcomer:"任期の途中に SQUAD へ加える(チームの★の平均が1以上のとき)",
  rookie:"23歳以下の選手を SQUAD に加える", veteran:"31歳以上の選手を SQUAD に加える",
  bandiera:"任期の中でチームでいちばん早く70試合に出場する", supersub:"途中出場で2得点する", ace:"先発で10得点する",
  pillar:"キャプテンとして30試合先発する", mvp:"格 S・A の大会の決勝で MVP になる", strat:"試合の最後の KP として10勝する",
  iron:"20試合続けて先発する", waiting:"出場なしが10試合続く", burst:"「出番待ち」の選手を出場させる",
  scorer:"得点する", bigstage:"決勝で得点する",
  blaze:"逆転勝ちの試合で、同点弾か勝ち越し点を決める(チームに1人)", douse:"30歳以上の守りの選手が、勢いづいた相手から少ない点差を守り切る試合を重ねる",
  gossip:"出来事「協賛の増額」の広告に出る / 週刊誌の件を本人に任せる", mood:"出来事でロッカールームの盛り上げ役を任せる", birthday:"出来事で誕生日を祝う",
  kami:"20歳以下で能力の合計がチームの頂点の選手が、10試合以上出場する", prince:"TEC がチームでいちばん高い攻撃の選手が、50試合以上出場する",
  crybaby:"高いレアリティの選手に、反抗期・ゴシップ・出番待ちが2回付く", academy:"21歳以下の選手が覚醒する"
};
/** 消え方(→docs/23 §23.10)。期限・勝ち負け・反対のタグ・段・任期の終わりは決まりから文を作る(noteEnd)。ここは決まりの外の消え方・変わり方だけ */
const NOTE_END={
  waiting:"試合に出ると「やる気爆発」に変わる", bigstage:"「スター選手」と重なると「スーパースター」に変わる",
  growth:"点を取ると「覚醒の予感」に変わる", tire2:"このままケガをすると「ケガがち」に変わる", rebel:"「ゴシップ」と重なると「騒動」に変わる", gossip:"「反抗期」と重なると「騒動」に変わる",
  oil:"王族の投資ファンドとの契約が終わると消える"
};
/** 相談で性格に合う言い方を選ぶと消えるタグ(grow.js の doConsult) */
const NOTE_CONSULT=["turmoil","doubt","dud","dud2","tire1","tire2","waiting"];
const NOTE_CAT=[ ["team","チーム"], ["title","称号"], ["player","選手"], ["trait","特性"], ["combo","コンビ"], ["unique","固有"], ["mgr","監督"], ["scoop","スクープ"] ];   // スクープ(→docs/38)   // 監督 = 監督称号(→docs/14 §14.147)

/* ---- 選手の声(→docs/14 §14.79)----
 * 育成度・動物・相性は裏の数字にした。その代わり、選手がたまに HOME で自分のことを伝えてくる。ちゃんと選手を見ていると得をする
 *   p … 試合のあとに誰かが話しかけてくる率 / near … 「もう少し」と言い出す進み / ani・comp … 動物・気の合う仲間を話す率(成長の話が無いとき) */
// たまる疲れ(→docs/72)。start/sub … 先発・途中出場でたまる量 / bench … 出なかった試合で抜ける量 / rest・skip・consult … 休憩・空いた枠を休む・相談で抜ける量
//   lv … 段1〜3 の区切り / motP … 段ごとに、出た試合のあとやる気が1段下がる率 / injK … 段ごとのケガの倍率 / tagK … 鉄人・ベテランのたまり方
//   oppFat0 … 相手が試合を始める疲れ(普通の練習を続けた自分と同じ) / oppRot … 過密日程のあいだ相手が主力を1人休ませる率
TUNING.load={ start:4, sub:2, bench:8, rest:30, skip:30, consult:20, max:100, lv:[30,50,70], motP:[0,0.10,0.20,0.30], injK:[1,1,1.3,1.8],
  tagK:{ iron:0.6, veteran:0.3 }, oppFat0:0.045, oppRot:0.3 };
TUNING.voice={ p:0.4, pState:0.6, near:0.7, ani:0.35, comp:0.35, manyTired:4, again:10, recent:8, meet:{ ap:30, mile:[100,200] } };   // again … 控えの同じ訴えをあける試合数 / recent … 最近出た文として避ける数 / meet … 再会(監督の下の通算出場 ap 以上)と節目の一言(→docs/71)
// pState … 調子・疲労・出番の話がある選手がいるときの率 / manyTired … これ以上の先発が疲れていたら秘書がまとめて知らせる
const PV_LINES={
  ind:["最近、自分の成長を感じています。","練習の手応えが変わってきました。もう少しで何かがつかめそうです。","体が軽いんです。もうひと伸びできそうな気がします。"],
  sp:["練習を積めば何かが見えそうです。","戦術の話をもっと聞かせてください。何かがつながりそうなんです。","自分の型が見えてきた気がします。"],
  // 動物占いの動物は、日常の話の中で出す(「好きな動物は」と言わせない)。{n} … 同じ SQUAD のだれか
  ani:["この前、{n}に「お前、{a}みたいだな」って言われたんですよ。……褒め言葉ですよね？","最近、夢に{a}がよく出てくるんです。何かの前ぶれですかね。",
       "{me}、子どもの頃のあだ名が「{a}」だったんです。今でもたまに呼ばれます。","昨日、テレビで{a}の特集を見たんです。あの身のこなし、ピッチでも使えそうで。",
       "サポーターから{a}のぬいぐるみをもらいました。ロッカーに置いてあります。","{n}が「お前の動き、{a}っぽいよな」って。自分じゃ分からないんですけどね。"],
  comp:["{n}とは、なんだか気が合う気がします。","{n}とは、もっと一緒にプレーしてみたいです。"]
};
const PV_ME=["俺","僕","私","自分"];
/* 話題のタグ(→docs/23 §23.11)
 *   star … スター1人ごとの入場料とスポンサー収入の倍率 / trouble … 問題児1人ごとのスポンサー収入の倍率
 *   giantN・titleN・promoN … ジャイアントキリング・大会の優勝・昇格の試合でスターになる人数 / gossipN … 問題児になるゴシップの回数(任期の中) */
TUNING.tag.fame={ star:1.3, trouble:0.85, giantN:1, titleN:2, promoN:2, gossipN:2, starCap:4, starGossip:0.02 };   // starCap … スターの倍率の上限 / starGossip … スターが試合のたびにゴシップを付けられる率(→docs/24 §24.6)
// 殿堂(→docs/56)。ap … 通算の出場 / follow … ついてきた任期 / hon … 長い期間の賞の数(輝きの廃止で置き換え。→docs/58 §58.9)
TUNING.hof={ ap:300, follow:3, hon:2, near:40, hint:0.2 };
// 出来事の続き(→docs/57)。max … 同時に持てる続きの種の数
TUNING.evChain={ max:3 };
// 試合の緩急(→docs/77)。1手の長さの倍率(大きいほどゆっくり)。back/mid … 高さ backH/midH より後ろ / brk … 自陣で奪って brkN 手目までの前への攻め /
// late … lateMin 分からの1点差以内 / ease … 前の手とのつなぎ / hot … 受け手の危なさがこの値以上なら勝負どころ(1回の攻撃で1度)。hand … 監督が動かして空けた味方なら、この値から。hotK 倍にして、届いたら hold ms /
// preAt・pre … 撃つ人の危なさがこの値以上なら、蹴る前に pre ms 溜める/ crowd … 勝負どころで歓声に足す分・溜めの間の歓声
TUNING.view.star={ in:160, out:420, r:0.62, col:"#ffe27a", blur:9, pass:4, lit:0.4, dark:0.55, dimR:2.6 };   // 見せ場の光(→docs/77 §77.6)。in/out … 点く・消える速さ(ms)/ r … うしろの光の大きさ(背の何倍)/ col・blur・pass … 輪郭の光の色・にじみ・重ねる回数 / lit … 体の明るさ / dark・dimR … 周りの暗さと、暗くなりきるまでの広さ(背の何倍)
TUNING.tempo={ backH:0.40, back:1, midH:0.62, mid:1, brkN:2, brk:0.90, lateMin:80, late:1.15, ease:0.6, hot:0.75, hand:0.1, hotK:1.35, hold:150, preAt:0.5, pre:300, crowd:[0.45,0.08] };
// 会場の熱(→docs/78)。heat … 試合の熱さ(大会の格。LGL は lgFrom 節を終えて lgTop 位以内のリーグ戦、final は決勝でさらに掛ける。other … 対戦・特別な試合)/ base … 元の温度 /
// add … 上がる量 / gap … 能力の差がこの値で最大の格差 / under … 格下ほど上がりやすい割合 / pull … 相手が冷める割合 / soft … 高いほど上がりにくい / cool … 1手ごとに元へ戻る割合 /
// lv … 熱い・最高潮の線 / full … 歓声が最大になる熱 / upset … 番狂わせと呼ぶ格差 / say* … 空気の一言の間(分)と1試合の数 / duel・hush … 終盤の競り合い・静まる条件 / crowd … 歓声に足す幅・静かなときに引く分・音の高さ(Hz)
TUNING.volt={ heat:{ FR:0.6, LG:0.8, LGL:1.0, lgFrom:10, lgTop:3, E:0.9, D:0.9, C:1.0, B:1.0, A:1.2, S:1.2, final:1.3, rival:1.2, story:1.5 }, base:15,
  add:{ skill:0.5, shot:1.8, block:2, save:4, lead:35, tie:45, back:28, more:12 }, gap:5, under:0.3, pull:0.25, soft:130, cool:0.010,
  lv:[45,68], full:70, upset:0.5, lateMin:78, sayGap:9, sayMax:4, duelMin:83, duelV:40, hushMin:60, hushV:4, crowd:{ add:0.75, low:0.12, hz:[520,1150] }, flash:[0.45,16],
  // on … 選手への影響(熱 100・受けやすさ 1 のとき)。eff 能力 / tire 疲れ / foul 反則 / tail 力が下のチームの上乗せ(格差が tailFrom を越えた分だけ) / band・age 年齢の区切りと受けやすさ / pers 性格 / over・overMax … 実況が「熱くなりすぎた」と言う選手の熱と、1試合の数
  // tag … 熱のタグ(→docs/78 §78.7)。blaze 熱狂を力に(能力)/ douse 火消し(相手の熱の上がり方)/ flow 連敗のタグ(自分の熱の上がり方)/ relg 残留争いの相手(こちらの熱の上がり方)/
  //   age・by・hot・need … 火消しが付く年齢・点差・相手の熱・回数
  tag:{ blaze:0.04, douse:0.75, flow:{ slump:0.9, mire:0.8, collapse:0.7 }, relg:0.85, age:30, by:2, hot:45, need:7 },
  on:{ over:0.5, overMax:2, eff:0.05, tire:0.15, foul:0.30, tail:1.5, tailFrom:0.4, band:[21,24,28,31], age:[1.5,1.2,1.0,0.6,0.3], pers:{ hot:1.3, compet:1.3, cheer:1.1, mypace:0.7, craft:0.7, cool:0.4 } } };
