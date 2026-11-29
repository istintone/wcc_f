// エンジンを Node に読み込む。DOM に触るファイル(render/board/main)は入れない。
// 並びは build.py の JS_FILES のうち DOM に触らない8つと同じにする。
const fs=require("fs"), path=require("path");
const ENGINE_FILES=["combos.js","uniques.js","data.js","trainings.js","realcards.js","rarekp.js","engine.js","club.js","pool.js","talks.js","talks2.js","grow.js","term.js","awards.js","scoop.js","legend.js","emblem-art.js","emblem.js"];
const EXPORTS=["TUNING","CARDS","RARE_KP","RARE_MOVES","rareOf","rareOfCard","capApt","setRole","autoSquad","slotValue","persOfClub","COACH_PERS","TEAMS","FORMS","CHANNELS","STAT_MAX","STYLES","SKILLS","AXIS_LABEL","AXIS_ABBR","AXIS_PAIR","PARAM_AXIS","styleAxes","styleRank","graphAdd","graphCap","graphGoldN","mkOffer","makeOffers","pickOffer","offersOf","mgrLv","OF_REGIONS","OF_COUNTRIES","countryOf","leagueOf","OF_RARES","misText",
  "createMatch","stepMatch","orderMatch","finishMatch","simulateMatch",
  "makeTeamDef","roleAt","posAt","baseRole","aptOf","matchMin","teamOf",
  "COMPS","CUP_IDS","SCHED","genWorld","newCareer","worldOf","nextFixture","fixtureMatch","declineCup","enterCup",
  "applyResult","newTerm","playerDef","TRAIN_SP","STATS","MOT_LABEL","LOUNGE_BEST",
  "trainOptions","trainLabel","trainDesc","doTraining","doLounge","doMeeting","doIndTrain","doTalk","skipComm","loungeInfo","meetInfo",
  "commLeft","teamFatigue","INT_LABEL",
  "POOL","RARITY","RAR_ORDER","REAL_IDS","PACK","drawCard","payout","swapSquad","moveSquad","startSquad",
  "TITLES","titleOf","termFacts","followers","facLevel","endTerm","startNextTerm",
  "compatOf","linkBonusOf","newLeague","newCups","pickTitle","drawCup","brAdvance","brAfterGroups","skipSlot","upcoming","linkBonusK","linkCap","ANIMALS","aniOfDate","aniCompat","NAT_NAME","persOf","indReady","indBest","indOpts","spReady","hasSign","growCard","growLinks","squadXi","TAGS","tagK","addTeamTag","dropTeamTag","tagsAfterMatch","teamTagsView","playerTagsView","newGrowth","clubTitleOf","nationOf","applyTitleStats","oppTitleIds","oppDefOf","addPlayerTag","dropPlayerTag","playerTagK","playerTagsAfterMatch","joinTags","traitOptions","answerProposal","applyTagStats","isFinal","COMBOS","findCombos","noteTag","noteAll","fameK","fameAfterMatch","playerVoiceRoll","PV_LINES","noteHow","noteCat","NOTE_HOW","uniqueCheck","autoTeamTags","tagEventRoll","answerTagEvent","comboTagCheck","lmState","lmOnTitle","lmPack","lmTeamOf","LEGEND_ROWS","LEGEND_CLUBS","ROOKIE_ROWS","growK","rarCls","PERS_IDS","persIdOf","PERS_LABEL","persK","capApt","voiceOf","voiceScene","worryOf","doConsult","consultOpts","reactOf","mgrSay","CONSULT","CONSULT_BEST","persOf","mulberry32","SCOOPS","scoopLead","scoopAsk","scoopAfterMatch","scoopAnswer","scoopOppDef","scoopOf","AWARDS","awRace","awCycleEnd","awTermEnd","awNextTerm","awLeagueAdd","awRivalLeague","awHonorTxt","awPoyMine","TAG_EVENTS","UNIQUE_CARDS","comboCheck","oppCombos","xiRoles","SPECIAL_COMBOS","linkOf","sortTable","leagueRound","tierOf","entryOk","saveCareer","loadCareer","clearCareer","SAVE_KEY","SAVE_BAD_KEY","rawSave","backupSave","memStore","fillLayout","setForm","doRest","indProgress","linkProgress","voiceOf","trustLv","matchStats","matchRatings","meetNear","teamPower","dupOf","awakeGain","awaken","cardStats","skGradeK","PTYPES","REAL_ROWS","PTYPE_GRP","registerManager","signClub","setTitle","earnedTitles","tsetOf","TITLE_FX","MAB","mabOf","mabRank","toggleMab","htOf","htAvail","nextPay","payReq","termEval","missionPay","misUp","misDn","toggleHt","HT_BASIC","titleTrainPool","trainEventRoll","htStars","TITLE_TRAIN","htK","HT_SPEC","TRAIN_SP","commSign","indProgress","myTeam","defaultClub","TOWNS","embSvg","clubAbbr","SECS","secOf","secLv","secSay","secGain","chooseSec","answerSecEvent","secFollow","SEC_EVENTS","migrate","newBiz","buildFac","answerStadium","facK","stadOf","bizAfterMatch","spOffers","spRenew","signSponsor","spRankMax","missionTxt","SP_IND","spBoost","spDur","spIndOf"];

function load(){
  const src=ENGINE_FILES
    .map(f=>fs.readFileSync(path.join(__dirname,"..","js",f),"utf8")).join("\n\n");
  return new Function(src+"\n;return {"+EXPORTS.join(",")+"};")();
}
module.exports={ load };
