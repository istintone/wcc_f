# wcc_f — 作業の進め方

WCCF の筐体1台ぶんの体験をブラウザで再現する。**4作目。**
スマホ縦持ち(Android の Chrome と iPhone)・CPU戦のみ・非商用。
**現在は段階4の途中(任期・育成・称号・カード払い出し・登録が動き、カードと上位の相手は実在の16クラブ。本体は偽名)**(→ [SPEC.md](SPEC.md) の段階表)。

## 原則

- **SPEC が正本**。仕様変更は「①`SPEC.md`/`docs/` を更新 → ②実装 → ③一致を検証」の順。
- **`index.html` は直接編集しない**(ビルド成果物)。`src/` を編集して `python build.py`。
- **数値は `data.js` の `TUNING` に集約**。確率・係数・閾値をロジックに直書きしない。
- **`engine.js` / `club.js` / `pool.js` / `grow.js` / `term.js` は DOM に触らない**。Node でそのまま回せることがテストの前提。
- **描画はエンジンの結果を読むだけ**。見かけの都合で結果や位置を書き換えない(→docs/02 §2.1)。
- **実名を本体に入れない**。カード名・クラブ名は架空名で書き、実名は `packs/*.local.json`(Git管理外)。
- 設計原則は touchline の [docs/00-principles.md](../touchline/docs/00-principles.md)(P1〜P10)を引き継ぐ。
  バランスを疑う前に、同じ症状が載っていないか確認する。
- コミットメッセージは日本語。**プッシュは明示的に指示されたときだけ**行う。

## 変更のたびに走らせるもの

```bash
python build.py
cd src/tests && node enginetest.js        # 試合の中。既定600試合。数値を触ったら 1000 以上で
node clubtest.js                          # 試合の外(世界・日程・PK戦・任期・保存)
```

表示を触ったときは、**390px 幅でスクリーンショットを撮って実際に見る**。テーマは**ホワイト × レッドだけ**(2026-11-24。→docs/14 §14.145)。
`index.html?quick=1&seed=7&auto=1&stopat=33&ff=1` で、描画を待たずに33分まで進めた画面になる
(`quick=1` はクラブハウスを通さない1試合だけのモード。付けなければクラブハウスから始まる)。
headless Chrome は窓幅を 500px 未満にできないので、幅390の iframe に入れて撮る。

## 触る場所

| やること | 触る場所 |
|---|---|
| 試合の数値を変える | `src/js/data.js` の `TUNING` → `enginetest.js` の実測を docs/02 に写す |
| 選手の手札を変える | `data.js` の `CHANNELS`(役割ごとに3枚) |
| 選手・クラブを足す | `data.js` の `CARD_ROWS` / `TEAMS`(段階4で別ファイルに分ける) |
| JSファイルを増やす | `build.py` の `JS_FILES`。エンジン側なら `src/tests/_setup.js` も |
| 指示の種類を増やす | `engine.js` の `orderMatch` / `applyOrders` |
| スタイルを足す・変える | `data.js` の `STYLES`(全体は `gain` と `cost`、個人は `fx`)→ `enginetest.js` の ⑦。**全体は必ず失うものを持たせる**。設計の正本は docs/04 |
| スキルを足す | `data.js` の `SKILLS`(`style` と `buff`)。語彙は `engine.js` の `FX0` にあるものを使う。**新しい語彙が要るときだけ**判定に1行足す |
| 監督の指示(十字の戦術ボタン + キーパー)を変える | `data.js` の `TUNING.ins`、`engine.js` の `insOf` / `insLane` / `setIns` → `enginetest.js` の ⑥。設計は docs/04 §4.9b、実測は docs/02 §2.11 |
| 試合画面の配置(モニター・縦の盤面・操作の台)を変える | `src/index.html` の `#deck` / `#pad`、`board.js` の `bdPos`、`base.css` の「操作の台」。正本は docs/07 §7.11 |
| HOME の机(新聞・CLUB MISSION・試合のチケット・秘書の端末)と CLUB の1ページを変える | `src/js/desk.js` と `src/css/desk.css`(クラス名は `dk-` で始める)。正本は docs/65 §65.8 |
| MANAGER の1ページ(監督証・秘書の写真・ノート・棚・率いたクラブ・下の紙)と、押して開く窓を変える | `src/js/mgrdesk.js` と `src/css/mgrdesk.css`(クラス名は `md-` で始める)。窓は `CL.sub.mgr`。正本は docs/65 §65.26 |
| SEASON の1ページ(日程のチケット・大会の一覧・順位表・得点王)を変える | `src/js/season.js` と `src/css/season.css`(クラス名は `sn-` で始める)。日程の行は `clubui.js` の `schedRows`。正本は docs/65 §65.27 |
| 戦略方針の選び方(TEAM STYLE / HALF-TIME / RECRUIT の左右2列)を変える | `src/js/tacpick.js` と `src/css/tacpick.css`(クラス名は `tp-`・`.tp`)。スタイルの絵は `TP_IC`、短い名前は `data.js` の `MAB` の `sn`。正本は docs/65 §65.28 |
| 任期の終わり(新聞の最終号・次の契約書・署名)を変える | `src/js/termend.js` と `src/css/termend.css`(クラス名は `te-` で始める)。長さは `TUNING.view.te`。正本は docs/65 §65.29 |
| 任期の始めの入口(秘書の履歴書・監督証・オファーの契約書・クラブの登録書・スポンサーの企画書。CLUB の設定のクラブの編集も)を変える | `src/js/entry.js` と `src/css/entry.css`(クラス名は `en-` で始める)。署名は `termend.js` の `teSign` / `teSignSvg`。正本は docs/74 |
| 試合前のマッチアップ(両チームの色の面・VS。レジェンドマッチの前の場面も同じ部品)を変える | `src/css/matchup.css` と `clubui.js` の `mqHtml` / `muCabHtml`(クラス名は `mq-` で始める)。正本は docs/65 §65.13 |
| 盤面の芝・ライン・置き場所(SQUAD・準備・試合で共通)を変える | `src/js/turf.js` と `src/css/turf.css`。`cabFit` と `fitBoard` では計算しない。正本は docs/65 §65.15 |
| HOME の新聞を取り出して広げる・たたんで戻す動きを変える | `src/js/paperopen.js` と `src/css/paperopen.css`(クラス名は `ppo-` で始める)。長さは `TUNING.view.ppo`。正本は docs/65 §65.19 |
| チケットの半券(準備へ入る)・大会に出るか / 空いた枠を休むかの秘書とのやりとりを変える | `src/js/ticket.js` と `src/css/ticket.css`(クラス名は `tk-` で始める)。秘書の言葉は `grow.js` の `SEC_LINES`、長さは `TUNING.view.tk`。正本は docs/65 §65.22 |
| 机の画面(HOME など)と筐体の画面(SQUAD・準備)を移る動きを変える | `src/js/rail.js` と `src/css/rail.css`。長さは `TUNING.view.rail`。`showClub` が前後で `rlTake`・`rlRun` を呼ぶ。半券を切ったチケットが裏返る動きは `src/js/ticketflip.js` と `TUNING.view.tk`。→ docs/79-one-rail.md |
| 幕間(準備→マッチアップ・マッチアップ→試合の白い画面)を変える | `src/js/interlude.js` と `src/css/interlude.css`。長さは `TUNING.view.itl`。正本は docs/65 §65.16 |
| 試合のあと(RESULT・STATS・MVP・ロッカールームのページと、盤面に浮かぶ採点・タグ)を変える | `src/js/aftermatch.js` と `src/css/aftermatch.css`(クラス名は `am-` で始める)。秒数は `TUNING.view.am`。正本は docs/66 |
| 操作盤のボタン(十字・KP・KEEPER・SHOOT)の見た目を変える | `src/css/padbtn.css`(`#pad` に書けば監督室の `#cpad` にも写る)。HOME の小さな盤は `turf.css` の `.cab-hm`。正本は docs/65 §65.17・§65.18 |
| INFO の帯(SQUAD と準備で、変えたこと・知らせ・秘書の言葉を出す。試合の LIVE と同じ位置)を変える | `src/js/infoband.js`(変わり目は `ibDiff`、描くのは `ibPaint`)と `src/css/infoband.css`。秒数は `TUNING.view.ib`。正本は docs/68 |
| 試合中の選手の帯(札の長押し)を変える | `main.js` の `showInfo` / `infoPlace` / `infoLive` と `src/css/pinfo.css`(クラス名は `pi-` で始める)。正本は docs/67 |
| 光の帯(ディスプレイの下・準備と試合のヘッダーの下)を変える | `tools/gen_ledbar.py` を直して実行 → `src/css/turf.css` の末尾(生成物。手で編集しない)。正本は docs/65 §65.20 |
| 共通ヘッダー(黒い面の縁を走る光の管)を変える | `src/css/head.css` と `clubui.js` の `HEAD_BG` / `homeHeadHtml`。正本は docs/65 §65.12・§65.21 |
| CARDS のアルバム(クラブのページ・見出しの札)を変える | `src/js/album.js` と `src/css/album.css`(クラス名は `alb-` で始める)。カードの絵柄は `clubui.js` の `cardHtml`。正本は docs/65 §65.11 |
| 本家との対応表を直す | `tools/gen_kp_design.py` の `MAP` → 実行して docs/04 に書き出す(手で編集しない) |
| 規則の率を変える | `data.js` の `TUNING.rule` → `enginetest.js` の ③b |
| 大会・日程・出場条件を変える | `club.js` の `COMPS` / `SCHED` / `entryOk` → `clubtest.js`。設計の正本は docs/05 |
| 相手クラブの作り方を変える | `club.js` の `genWorld` と `GEN_*`、強さは `data.js` の `TUNING.club` |
| 任期を通してたまる疲れ(段・休養・相手の基準の疲れ・相手のローテーション)を変える | 数は `TUNING.load`、仕組みは `fatload.js`(試合のあとは `afterMatchGrowth`、タグは `playerTagsAfterMatch` の「疲れ」、相手は `oppDefOf` の最後)→ `clubtest.js` の「たまる疲れ」。正本は docs/72 |
| ケガを変える | 起きる率・能力の落ち方・治り方は `data.js` の `TUNING.inj`。判定は `engine.js` の `injCheck`、試合のあとは `grow.js` の `afterMatchGrowth` → `clubtest.js`。正本は docs/05 §5.4・docs/08 §8.8 |
| 連携の相性・付きやすさ(動物占い・国籍・クラブ)を変える | 動物と群れは `data.js` の `ANIMALS` / `aniOfDate` / `aniCompat`、ボーナスは `TUNING.grow.link.bonus`、判定は `grow.js` の `compatOf` / `linkBonusK` / `linkCap`。実在選手の国籍・生年月日は `tools/squads.local.txt` → `gen_cards.py`。正本は docs/05 §5.5 |
| 監督のアバター(絵・選ぶ・ハーフタイムの演出)を変える | 絵は `python tools/gen_mgr_art.py` → `src/js/art-mgr.js`(生成物。pftb の一般的な監督だけ)、選ぶのは `clubui.js` の `mgrAvPickHtml` と `club.js` の `setManagerAvatar`、ハーフタイムは `main.js` の `startEvent`(halftime)。正本は docs/14 §14.69 |
| 秘書(口調・親密度・会話・フォロー)を変える | `grow.js` の末尾(`SECS` / `SEC_LINES` / `SEC_EVENTS` / `secFollow`)と `TUNING.sec`、段で開く問い・答えを覚える2度目の問い・選手の再会と節目の一言は `sectalk.js`(正本は docs/71)、画面は `clubui.js` の `secHtml` / `secPickHtml` / `secClubHtml` / `secAv`。絵は `python tools/gen_sec_art.py` → `src/js/art-sec.js`(生成物)。正本は docs/05 §5.12 |
| 経営(資金・ファン・入場料・スタジアム改修・施設)を変える | 数値は `data.js` の `TUNING.biz`、仕組みは `club.js` の末尾(`bizAfterMatch` / `answerStadium` / `buildFac`)、施設の効き目は `grow.js` の `facK` を掛けている所。画面は `clubui.js` の `stadOfferHtml` / `bizClubHtml` / `stadiumSvg`。正本は docs/05 §5.13 。スタジアムの絵(5段)は `assets/stadium_tiers.png` → `python tools/gen_stadium_art.py` → `src/js/art-stadium.js`(生成物) |
| スポンサー(業種×☆のマスタ・候補・収入・ミッションと報酬の効果)を変える | マスタは `club.js` の `SP_IND`、数値は `TUNING.biz.sp`、仕組みは `club.js` の末尾(`spOffers` / `signSponsor` / `spRenew` / `spAfterMatch` / `spBoost`)、画面は `clubui.js` の `spPickHtml` / `spTileHtml`。正本は docs/05 §5.14。架空の企業ロゴ(バナー・試合の広告の帯・パートナー企業)は `splogo.js`(`spLogoSpec` / `spLogoSvg` / `spLogoDraw` / `spPartners`)と `render.js` の `boardAds`、正本は docs/35 |
| ブラッシュアップ会議の結論と進み具合を見る | docs/09(4つの観点の総評・4段の進め方・やったこと・判断が要ること) |
| 監督ライセンス・監督契約(クラブ名・エンブレム)を変える | 仕組みは `club.js` の末尾(`registerManager` / `signClub` / `myTeam` / `TOWNS`)、画面は `clubui.js` の `licenseHtml` / `contractHtml`。エンブレムは `emblem.js` / `emblem-art.js`(pftb から取り込み)と `scenes.js` の `emblemSvg`。正本は docs/10 |
| 称号のセット・監督能力を変える | 称号の効き目は `term.js` の `TITLE_FX` と `TUNING.tset`、監督能力は `data.js` の `MAB` と `TUNING.mab`(試合の効き目は `engine.js` の `refreshFx`、熟練度は `club.js` の `mabRank` / `mabOf`)→ `enginetest.js` の ⑩。正本は docs/10 |
| ハーフタイムの指示を変える | 名前は `data.js` の `HT_PHRASE` / `HT_BASIC`、数値は `TUNING.ht`、覚える・登録は `grow.js` の `htOf` / `htAvail` / `toggleHt`、効き目は `engine.js` の `htPlan` と `refreshFx`、試合のハーフタイムは `halftime.js`(スタッツの裏の3つのボタン。docs/65 §65.24)と `main.js` の `htDraw` / `htFinish`(盤面の効き目)、`src/css/halftime.css`、準備の画面は `clubui.js` の `htSetHtml`(準備の「戦略方針」に出す) → `enginetest.js` の ⑪。正本は docs/10 §10.8 |
| チームの成長グラフ(器・限界突破・黄金期)と KP のランク(B/A/S/G)を変える | 数値は `TUNING.grow.graph` と `TUNING.rank`、対角と2軸の KP は `data.js` の `AXIS_PAIR` / `STYLES` の `axes`、仕組みは `grow.js` の `graphAdd` / `graphBreak`、ランクは `engine.js` の `styleRank`、画面は `clubui.js` の `growGraphHtml` → `clubtest.js` の ⑥。正本は docs/15 |
| クラブオファー(3択・地域と規模と部・レアクラブ)・クラブの期待(獲得賞金)・オーナーの指令を変える | 数値は `TUNING.offer`、仕組みは `club.js` の末尾(`makeOffers` / `mkOffer` / `pickOffer` / `misAfterMatch`)、年俸は `term.js` の `endTerm`、画面は `clubui.js` の `offerHtml` / `expTileHtml` と `termend.js` → `clubtest.js` ④。正本は docs/16 |
| ポジション(左右・CF と ST)・適性を変える | 区切りと適性は `TUNING.zone` / `TUNING.apt`、細かいポジションと束ねは `data.js` の `GROUP_OF` / `BASE_ROLE`、位置からの判定は `engine.js` の `posAt` / `roleAt` / `aptOf`。実在選手は `tools/squads.local.txt`。正本は docs/17 |
| 視察(準備の3段目。スカウティングレポート。SEASON から見る相手も同じ)を変える | `clubui.js` の `scoutRepModalHtml` / `scoutMoreHtml` / `scoutReport`。正本は docs/18・docs/34 |
| レギュラーリーグの Div 制(2nd・1st・Premier、昇格・降格、Div ごとのトロフィー)を変える | `TUNING.club.leagueTiers` / `promoteRank` / `relegateRank` / `premierGraph`、`club.js` の `divName` / `oppDefOf` / `applyResult`(第14節)/ `endCycle`。正本は docs/19 |
| カップ戦のトーナメント(抽選・山・勝ち上がり・トーナメント表)を変える | `club.js` の `drawCup` / `brAdvance` / `brAfterGroups`、エントリー受付は `enterCup` / `declineCup` と `ticket.js` の `tkAskHtml`、画面は `bracketModalHtml`。正本は docs/20 |
| 日程(節)・カップの枠を休む・任期の打ち切りを変える | `club.js` の `skipSlot` / `upcoming` / `endCycle`、`term.js` の `endTerm`、画面は `ticket.js` の `tkRestHtml`。正本は docs/22 |
| タグ(チームと選手のバフ・デバフ)を変える・足す | 一覧は `data.js` の `TAGS`、数値は `TUNING.tag`、付ける・外す・効き目は `grow.js` の末尾(`addTeamTag` / `tagsAfterMatch` / `tagK` / `teamTagsView`)、画面は `clubui.js` の `teamTagsHtml` / `playerTagsHtml` → `clubtest.js` の「タグ」。称号は `TITLE_NATION` / `TITLE_CLUB`、選手の特性は `TRAITS`、コンビの型は `COMBO_TYPES`、特別なコンビは `tools/combo_source.txt` → `python tools/gen_combos.py` → `src/js/combos.js`(生成物)、全部の一覧(名前・効き目・付き方・消え方・持ち主の実名)は `node tools/gen_tag_list.js` → `tools/tag_list.local.html` / `.csv`(手元だけ)、カードの固有は `tools/unique_source.txt` → `python tools/gen_uniques.py` → `src/js/uniques.js`(生成物)、出来事は `data.js` の `TAG_EVENTS`。正本は docs/23 |
| 育成の数値を変える | `data.js` の `TUNING.grow` → `clubtest.js` の ⑥。仕組みは `grow.js`、設計の正本は docs/05 §5.3〜5.6 |
| 特殊練習を直す | `tools/train_source.txt` → `python tools/gen_trainings.py`(`trainings.js` は生成物。手で編集しない) |
| 称号・年俸・引き継ぎを変える | `term.js` の `TITLES` と `data.js` の `TUNING.term` → `clubtest.js`。正本は docs/05 §5.8 |
| 実在クラブ・選手を直す・足す | `tools/squads.local.txt`(実名・Git管理外)→ `python tools/gen_cards.py` → `src/js/realcards.js`(偽名・生成物)と `packs/real.local.json`。**realcards.js は手で編集しない**  オールタイムレジェンド(伝説のチーム)は `tools/legends.local.txt` → 同じ `gen_cards.py` → `LEGEND_CLUBS` / `LEGEND_ROWS`(レアリティ A。正本は docs/43) ルーキーカード(RC)は `tools/rookies.local.txt` → `ROOKIE_ROWS`(正本は docs/43 §43.7) |
| 場面(タイトル・対戦カード・結果・カード排出)を変える | `src/js/scenes.js`(描画)と `base.css` の末尾。設計の正本は docs/07 |
| 試合のあと(採点の計算・ロッカールームの言葉・優勝の撮影・排出の予兆・リプレイ)を変える | 採点は `engine.js` の `matchRatings` と `TUNING.rate` → `enginetest.js` の ⑨。場面は `scenes.js`、話す選手の知らせは `grow.js` の `newsOf`、リプレイは `main.js` の `stepReplay`。正本は docs/07 §7.12 |
| HOME の直近の試合・クラブ新聞(見出し・ゴシップ)を変える | 文の型と記事は `paper.js`、数は `TUNING.paper`、紙面は `clubui.js` の `lastHtml` / `paperHtml`。正本は docs/07 §7.13 |
| コミュニケーションのチャット(吹き出し)を変える | `clubui.js` の `commChatHtml` / `chatResult` と `theme.css` の「チャット」。正本は docs/07 §7.14。会話の言葉(場面の話しかけ・監督の言葉・返事・相談)は `talks.js`、場面と相談の仕組みは `grow.js` の `voiceScene` / `worryOf` / `doConsult`(正本は docs/39) |
| 実在選手に似せた絵(シグネチャー)を足す・取り込む | 絵の置き場は `assets/art/signature/<クラブid>/<カードid>_<名前>.png`(Git管理外。**公開しない**)→ `python tools/gen_signature_art.py` → `packs/sig.local.json` → `python tools/gen_ball_spots.py` → `build.py --real`。進み具合は `python tools/gen_art_checklist.py` → `tools/art_checklist.local.html`(実名と絵の見本つき)。ゲームの側は `PACK.art` と `clubui.js` の `artSrc`。正本は docs/42 |
| 【仮】選手の絵を作り直す | `python tools/gen_player_art.py` → `src/js/art-players.js`(生成物)→ `python tools/gen_ball_spots.py`。使う所は `clubui.js` の `artSrc`、試合は `render.js` の `drawMan`。正本は docs/10 §10.9 |
| レアKP(固有名・技・効き目・カットイン)を変える・技を足す | 名前と技の割り当ては `tools/rarekp_source.txt` → `python tools/gen_rarekp.py` → `src/js/rarekp.js`(生成物)。技は `data.js` の `RARE_MOVES`、数値は `TUNING.rare`、発動は `engine.js` の `rareOf`、カットインは `scenes.js` の `cutIn` → `enginetest.js` の ⑫。正本は docs/11 |
| キャプテン・キッカーの任命を変える | 効き目は `engine.js` の `capApt` / `rolePlayer` / `refreshFx` / `spKicker` と `TUNING.cap`、任命とやる気は `pool.js` の `setRole`、画面は `clubui.js` の `sqRolesHtml` / `kickMark` → `enginetest.js` の ⑬。正本は docs/12 |
| 相手監督の采配(性格・陣形の変更・スペース・交代)を変える | 数値と性格の表は `TUNING.coach`、仕組みは `engine.js` の `coachStep` / `coachMove` / `setShape` / `coachAim` / `coachTacSub`、性格は `persOfClub`。実況は `main.js` の `shape` → `enginetest.js` の ⑭。正本は docs/13 |
| 盤面の札(試合・SQUAD・準備・視察)の見た目・顔・名前を変える | `src/css/cardtile.css` と `src/js/cardtile.js`、数値は `TUNING.view.tile`。正本は docs/81。SQUAD でふだん隠す印と、押している間に光る仲間は `cardtile.css` の `sq-qt` と `clubui.js` の `sqHold`。正本は docs/82 |
| 試合の映像の見せ方(カメラの寄り・ボール・背番号の札・足元の輪)を変える | `render.js` の `camUpdate` / `drawBall` / `tagPlan` / `drawTag` / `drawMan` と `TUNING.view` の `cam`・`ball`・`tag`。**選手の絵を作り直したら `python tools/gen_ball_spots.py`**(絵の中のボールの場所。試合の画面だけ消す)。正本は docs/80 |
| 大会のロゴを変える | `src/js/cuplogo.js`(形は `D`、色は `COL`・`ACC`、名前は `N`)と `src/css/cuplogo.css`(暗い地の色)、艶を付ける大きさは `TUNING.view.logoMetal`。正本は docs/88 |
| 優勝の瞬間(札に名前を刻む・光・紙吹雪)を変える | `src/js/winshow.js` と `src/css/winshow.css`、長さと量は `TUNING.view.win`、音は `sound.js` の `sndWin`。正本は docs/87 |
| トロフィーの形・材質・回り方を変える | `src/js/trophy3d.js`(形は `S`、材質は断片シェーダ)と `src/css/trophy3d.css`、数値は `TUNING.view.tro`。立体を出せない端末は `clubui.js` の `trophyIconSvg` の前の絵。正本は docs/86 |
| TOP(最初の画面)を変える | `src/js/topcab.js` と `src/css/topcab.css`、長さは `TUNING.view.top`。正本は docs/85 |
| 準備に入るとき、カードの束から盤面に置く動きを変える | `src/js/carddeal.js` と `src/css/carddeal.css`、長さは `TUNING.view.deal`、音は `sound.js` の `sndCard`。正本は docs/84 |
| ゴール前の混雑の見せ方(空ける・手前に描く・暗さ・跳ぶ高さ)を変える | `src/js/crowd.js` と `TUNING.view.box`(見た目だけ)。正本は docs/83 |
| 試合の描画で、ボールを持たない選手の動き(ゆらぎ・走り込み・寄せ・遅れ)を変える | `render.js` の `offBallGoal` / `drawFrame` と `TUNING.view.mv`(見た目だけ。結果に触れない)。正本は docs/07 §7.15 |
| 空ける・塞ぐ(空き具合・相手の KP の流れ・盤面に重ねる相手の札)を変える | 数値は `TUNING.open` / `TUNING.view.opp`、判定は `engine.js` の `refreshOpen` / `driftOf`、盤面は `board.js` の `syncOpps` と `src/css/oppcards.css`(クラス名は `op-` で始める)→ `enginetest.js` の ⑮。正本は docs/75 |
| 決め手の場面(監督の手が効いた瞬間を、ロッカールーム・新聞・任期の最終号に残す)を変える | 拾い方と言葉は `src/js/hands.js`、数値は `TUNING.hand`、印を残すのは `engine.js` の `moveMark` / `handStep`(結果には触れない)→ `clubtest.js` の「決め手の場面」。正本は docs/76 |
| 試合の緩急(流す所は速く、勝負どころはゆっくり)を変える | 判定は `src/js/tempo.js`(試合を読むだけ。結果で決めない)、数値は `TUNING.tempo`、時間に当てるのは `main.js` の `startEvent` / `endEvent`。→docs/77 |
| 会場の熱(ボルテージ。歓声・熱い実況・スタンドのフラッシュ・選手への影響)を変える | しくみと言葉は `src/js/volt.js`、数値は `TUNING.volt`(選手への影響は `on`、熱のタグは `tag`。変えたら `enginetest.js` 1000)。見せる側の値は見せ終わった出来事で動かす(`main.js` の `voltAfter`)。画面に数字を出さず、実況に「ボルテージ」と言わせない → `clubtest.js` の「会場の熱」。→docs/78 |
| サイド攻撃・流れの中のクロスを変える | 数値は `TUNING.ins` の `flank*` と `TUNING.shot` の `xc*`、仕組みは `engine.js` の1ステップ(サイドの守備の厚さ・`M.ball.cross` / `xk`)と `shoot` の `xk`。正本は docs/02 §2.15 |
| タイトルのロゴ(オーナーが作ったもの)を差し替える | `assets/logo_src.png` を置き換え → `python tools/gen_logo.py` → `src/js/logo-img.js`(生成物)と `assets/logo_white.png` / `logo_black.png`。タイトルは `scenes.js` の `sceneTitle`。正本は docs/14 §14.17 |
| ロゴ(スラッシュ・ボール)を変える | `src/js/logo.js` の `ballMarkSvg` / `logoSvg` / `logoMarkSvg`(タイトル・看板・結果の透かし)、アイコンと看板のボールは `tools/gen_logo.py`(TOP のロゴから切り出す。→docs/14 §14.153)。正本は docs/14 §14.8 |
| レーダー・適性の色・カードの裏を変える | `src/js/cardback.js`(`radarSvg` / `teamAxes` / `aptZones` / `aptOverlaySvg` / `aptMapSvg` / `cardBackHtml`)と theme.css の「適性の色・レーダー・カードの裏」。正本は docs/14 §14.14 |
| 既定の陣形(SQUAD)を変える | `clubui.js` の `squadHtml` / `sqBind`(描画・引っ張って入れ替え)/ `sqSwap`、`pool.js` の `fillLayout` / `setForm` / `moveSquad` / `autoSquad`(最適配置)。正本は docs/07 §7.10・docs/14 §14.12 |
| 監督室の画面を足す・変える | `clubui.js` の `clubHtml`(HOME / 準備の手順 / タブの振り分け)と `TABS`。CLUB は `clubTabHtml`(クラブの記録と持ち物)、MANAGER は `managerTabHtml`(監督・生涯成績・歴代・秘書・設定)(`mgrdesk.js`)。構成の正本は docs/07 §7.9・docs/14 §14.63 |
| 見た目の決まり(ネオンのデザインシステム: 地・パネル・ボタン・タブ・アイコン・書体)を変える | `src/css/neon.css`(既定の th-bk にだけ掛かる。トークンは先頭の `--n-*` と `--fs-*`)、アイコンは `clubui.js` の `TAB_ICON`、書体は build.py の `FONTS`(英字と数字は `--f-num` に通す。カードだけは Oswald のまま)。地の透かしは `LOGO_IMG.wm`(`tools/gen_logo.py`)。正本は docs/14 §14.18・§14.19。**既定のホワイト × レッドは `src/css/white.css`**(`body.th-wl` にだけ掛かる。部品の名前は同じ。正本は §14.21) |
| テーマ(色)を足す・変える | `src/css/theme.css` の先頭のトークン(`--t-*`)の組。名前は `settings.js` の `THEMES`。**既定は暗い地の `th-bk`**(th-wr の形 + 暗い色の組。白を直に書いた部品は theme.css の末尾で直す)。設計の正本は docs/07 §7.8 |
| カードの見た目を変える | `clubui.js` の `cardHtml`(構成)と `theme.css` の「カード」(意匠) |
| 音を変える | `src/js/sound.js`(Web Audio で合成。音声ファイルは持たない)。BGM は末尾の `BGM_TRACKS`(曲)と `bgmPlay`(どこで鳴らすかは `showClub` / `newMatch` / タイトル)。正本は docs/14 §14.9 |
| データの一覧を見る(手元だけ。実名入り) | カードのデザインの見本(レア度の並び・ATLE をチームごと・押すと大きいカードと裏)は `python build.py --real` → `python tools/gen_card_gallery.py` → `tools/card_gallery.local.html`、タグとコンビは `node tools/gen_tag_list.js` → `tools/tag_list.local.html`、相手チームと試合の外の出来事は `node tools/gen_world_lists.js [たね]` → `tools/team_list.local.html` / `tools/event_list.local.html`(どれも `.csv` も出る。公開しない) |
| 公開用を作る | `python build.py --dist` → `dist/`(index.html・manifest・sw.js・アイコン)。実名は入らない |
| 公開する(外に出る操作。決めたときだけ) | `python tools/publish.py` → https://istintone.github.io/wcc_f/ 。リリースバージョン(`VERSION`)を1つ上げ、その2ファイルを main にコミットして push まで行う。TOP の表示は `scenes.js` の `verTagHtml`。正本は docs/73 |
| 長い期間の賞(得点王・アシスト王・ベストイレブン・年間最優秀選手・ゴールデンシュー・最優秀GK・最優秀若手・最優秀監督)を変える | 仕組みは `awards.js`(`awCycleEnd` / `awTermEnd` / `awRace` / ライバルの成績 `awRivalLeague`)、数値は `TUNING.award`、画面は `clubui.js` の `awardsHtml` と `scenes.js` の `sceneAwards` → `clubtest.js` の「長い期間の賞」。正本は docs/37 |
| ゴシップの秘密の情報(スクープ)を変える・種類を足す | 種類と文と2択は `scoop.js` の `SCOOPS`、秘書の誘導は `SCOOP_NUDGE`、数値は `TUNING.scoop`、新聞の手がかりは `paper.js` の `makeArticle`(`scoopLead`)、画面は `clubui.js` の `scoopStamp` / `scoopRepHtml` / `scoopNudgeHtml` → `clubtest.js` の「スクープ」。正本は docs/38 |
| 選手の性格(10。合う言い方・ささやかな効き目・話し方)を変える・足す | 一覧と合う言い方と効き目は `data.js` の `PERS_IDS` / `TUNING.pers`、決まり方は `persIdOf`、名前は `grow.js` の `PERS_LABEL`、効き目は `persK`(grow.js)・`capApt`(engine.js)・`applyTagStats`。新しい性格の言葉は `talks2.js` の `PERS_X`(`persMerge` が表に差し込む)。実在選手風のカードの性格は `tools/squads.local.txt` の「性格」の列 → `gen_cards.py`。正本は docs/40 |
| 隠しイベント(レジェンドマッチ・招待状・レジェンドパック)を変える | 仕組みは `legend.js`(`lmOnTitle` / `lmPack` / `lmMatchStart` / `lmMatchEnd`)、数値は `TUNING.lm`、OB のほのめかしは `scoop.js` → `clubtest.js` の「レジェンドマッチ」。正本は docs/44 |
| 師弟関係(師匠の申し出・LESSON・教え)を変える | 師匠と LESSON は `mentor.js` の `MENTORS`、数値は `TUNING.mentor`、試合のあとは `mentorAfterMatch`、経験の倍率は `grow.js` の `mtK`、画面は `clubui.js` の `mentorInvHtml` / `mentorTileHtml`、LEGACY のタイルは `storyMgrHtml` → `clubtest.js` の「師弟関係」。正本は docs/53 §53.9 |
| 育成の伸び幅(レア度の倍率・途中加入の伸びしろ)を変える | `TUNING.grow.ind.myStarUp` / `rarK`、`TUNING.grow.join`、`grow.js` の `starGain` / `rarK` / `awakeGain` / `joinTags` / `newcomerCheck` → `clubtest.js` の「育成の効き」。成長グラフの能力の上乗せは `TUNING.grow.graph.statK` / `statGold` と `engine.js` の `graphStatBonus`(相手にも同じ規則)。正本は docs/55 |
| 殿堂・率いたクラブを変える | 判定は `term.js` の `hofJudge` と `TUNING.hof`、式は `scenes.js` の `sceneHof`、画面は `clubui.js` の `hofHtml` / `careerHtml`、新聞は `paper.js` の話題 `hof` → `clubtest.js` の「殿堂」。正本は docs/56 |
| 出来事の続き(連鎖)を変える・足す | `data.js` の `TAG_EVENTS`(選択肢の `next`、続きは `chain:true`)と `TUNING.evChain`、仕組みは `grow.js` の `tagEventRoll` / `answerTagEvent` → `clubtest.js` の「出来事の続き」。正本は docs/57 |
| 歴代の自分(PAST SELVES)・秘書の振り返りを変える | 残すのは `term.js` の `pastSelf`(`endTerm` で `S.career[].rv`)、挑むのは `rivals.js` の `pastSelves` / `pastResult` と `clubui.js` の `rvHtml` / `rvMatchEnd`、振り返りは `grow.js` の `secRecall` / `secMilestone` と `SEC_LINES` の `recall*` / `milestone`、節目は `TUNING.sec.milestone` → `clubtest.js` の「歴代の自分・秘書が覚えている」。正本は docs/59 |
| チュートリアル(秘書の案内・練習試合)を変える | 場面と話すことは `tutorial.js` の `TUT_CLUB` / `TUT_MATCH`、出す判定は `tutCheck`、練習試合は `tutMatchStart` / `tutMatchEnd`、見たかどうかは `S.tut`。正本は docs/36 |
| 設定・データの画面を変える | `src/js/settings.js`(実名パックの読み込み・セーブの書き出しと読み込み) |
| 実名で遊ぶ(手元だけ) | `python build.py --real` → `index.local.html`(Git管理外。**公開しない**) |
| カードの一覧・レアリティ・払い出しの率を変える | `pool.js`(`RARITY` / `POOL`。隠れた率は `packLuck` と `TUNING.pack.hid`)と `data.js` の `TUNING.pack` → `clubtest.js` の ⑦。**一覧の作り方を変えるとカードの id が指す選手が変わる**(セーブのコレクションがずれる) |
| 保存・起動の守り(退避・保存の失敗・画面の消灯・音の復帰・公開前の確認)を変える | `clubui.js` の `initCareer` / `persist`、`club.js` の `rawSave` / `backupSave`、`main.js` の `wakeLock`、`build.py` の `_check_js`、`tools/publish.py` の `boot_check`。正本は docs/01 §1.7 |
| セーブ項目を増やす | `club.js` の `newCareer`。**古いセーブを読んだときに補う処理を `migrate` に足す**(いまは ver 1) |

## 姉妹プロジェクト

- `c:\Claude\repository\pftb` — **試合エンジンの原型**。考え方だけ取り込み、コードは写さない
  (取り込んだものは [docs/03](docs/03-decisions.md) に残す)
- `c:\Claude\repository\touchline` — 設計原則 P1〜P10
- `c:\Claude\repository\card-eleven` — 排出・カード描画の参考(段階4で読む)。試合エンジンは参考にしない
