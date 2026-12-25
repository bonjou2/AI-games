/* 数值规则：所有公式集中在此，便于与《游戏规则与功能》逐条对照与调整 */
var G = (window.G = window.G || {});

G.rules = (function () {
  var C = G.CFG, U = G.util;

  /* ---------- 名气 ---------- */
  function recruitOdds(fame) {
    var f = C.FAME;
    var fictional = f.FICTIONAL_BASE + f.FICTIONAL_PER_FAME * fame;
    var low = f.HIST_LOW_BASE + f.HIST_LOW_PER_FAME * fame;
    var high = f.HIST_HIGH_PER_FAME * fame;
    return { fictional: fictional, histLow: low, histHigh: high }; // 三者之和恒为 100
  }

  /* 每回合名气变化：0.02*民心>80 的城市数 - 0.05*民心<30 的城市数 */
  function fameTurnDelta(cities) {
    var good = 0, bad = 0, i;
    for (i = 0; i < cities.length; i++) {
      if (cities[i].solidity > C.FAME.GOOD_SOLIDITY) good++;
      else if (cities[i].solidity < C.FAME.BAD_SOLIDITY) bad++;
    }
    return C.FAME.PER_GOOD_CITY * good + C.FAME.PER_BAD_CITY * bad;
  }

  /* 战胜名气增长：(敌兵/我兵)*(敌能力/我能力) 以百分比表示，
     经 15*p/(1+p) 平滑收敛（p 为两者之积），避免等力交战即涨满名气。 */
  function fameWinGain(enemySoldiers, ourSoldiers, enemyPower, ourPower) {
    var r1 = ourSoldiers > 0 ? enemySoldiers / ourSoldiers : 2;
    var r2 = ourPower > 0 ? enemyPower / ourPower : 2;
    var p = Math.max(0, r1 * r2);
    return C.FAME.WIN_CAP * p / (1 + p);
  }
  function fameLose(fame) { return fame * C.FAME.LOSE_FACTOR; }

  /* ---------- 金钱与粮食 ---------- */
  function cityIncome(city) { return C.MONEY.CITY_INCOME_FACTOR * city.supply * city.tax; }

  /* 每回合民心变化：0.01*(20-tax)*(太守谋略/60)*(太守道德/60) */
  function solidityDelta(city, governor) {
    var st = governor ? governor.strategy : C.CITY.NO_GOVERNOR_STRATEGY;
    var mo = governor ? governor.morality : C.CITY.NO_GOVERNOR_MORALITY;
    return C.CITY.SOLIDITY_FACTOR * (C.CITY.SOLIDITY_BASE_TAX - city.tax) *
      (st / C.CITY.SOLIDITY_DIVISOR) * (mo / C.CITY.SOLIDITY_DIVISOR);
  }

  /* 每回合粮食增长：10*supply*tax*(太守谋略/60) */
  function foodGrowth(city, governor) {
    var st = governor ? governor.strategy : C.CITY.NO_GOVERNOR_STRATEGY;
    return C.CITY.FOOD_GROWTH_FACTOR * city.supply * city.tax * (st / C.CITY.SOLIDITY_DIVISOR);
  }

  /* 人口增长率（比例，不是百分数）：民心/10 % */
  function popGrowthRate(city) { return city.solidity / 10 / 100; }

  /* 建设花费：3000 - 太守综合 - 2*主簿综合 */
  function buildCost(governor, assistants) {
    var cost = C.CITY.BUILD_COST;
    if (governor) cost -= governor.overall;
    (assistants || []).forEach(function (p) { if (p) cost -= 2 * p.overall; });
    return Math.max(C.CITY.BUILD_COST_MIN, cost);
  }

  /* ---------- 军队 ---------- */
  /* 军队战力指数（“士兵能力”）：0.5 + 军官(武+谋+艺)/3 / 100 */
  function armyPower(officers) {
    var list = (officers || []).filter(Boolean);
    if (!list.length) return C.WAR.POWER_BASE;
    var sum = 0;
    list.forEach(function (p) { sum += (p.martial + p.strategy + p.art) / 3; });
    return C.WAR.POWER_BASE + (sum / list.length) / C.WAR.POWER_DIV;
  }

  /* 战斗胜利后的能力成长，返回增量（受上限约束，增量已按“未达上限”裁剪） */
  function victoryUpgrades(army, commander, strategist) {
    var A = C.ARMY, out = { attack: 0, defense: 0, movability: 0 };
    if (commander) {
      var atkCap = Math.min(A.STAT_MAX, commander.martial / A.ATK_CAP_DIV);
      if (army.attack < atkCap) out.attack = Math.min(commander.martial / A.ATK_GAIN_DIV, atkCap - army.attack);
      var defCap = Math.min(A.STAT_MAX, commander.strategy / A.DEF_CAP_DIV);
      if (army.defense < defCap) out.defense = Math.min(commander.strategy / A.DEF_GAIN_DIV, defCap - army.defense);
    }
    if (strategist) {
      var movCap = Math.min(A.STAT_MAX, strategist.art / A.MOV_CAP_DIV);
      if (army.movability < movCap) out.movability = Math.min(strategist.art / A.MOV_GAIN_DIV, movCap - army.movability);
    }
    return out;
  }

  /* ---------- 战争 ---------- */
  /* 返回本回合该方向双方士兵损失 */
  function battleLosses(o) {
    var W = C.WAR;
    var aSum = (o.aMartial || 0) + (o.aStrategy || 0);
    var dSum = (o.dMartialMax || 0) + (o.dStrategyMax || 0);
    var res = { defLoss: 0, atkLoss: 0 };
    if (dSum <= 0) {
      // 该方向没有守将，守军无从抵抗
      res.defLoss = o.dSoldiers;
      res.atkLoss = 0;
      return res;
    }
    res.defLoss = (aSum / dSum) * o.aSoldiers * o.aAttack / (W.DEF_LOSS_DIV * Math.max(0.01, o.dDefense));
    if (aSum <= 0) {
      res.atkLoss = o.aSoldiers;
      return res;
    }
    res.atkLoss = (dSum / aSum) * o.dSoldiers * o.dAttack / (W.ATK_LOSS_DIV * Math.max(0.01, o.aDefense));
    return res;
  }

  /* 夺城后的民心 */
  function conquerSolidity() {
    return U.clamp(U.int(C.CITY.SOLIDITY_CONQUER_MIN, C.CITY.SOLIDITY_CONQUER_MAX) + C.CITY.SOLIDITY_CONQUER_EXTRA,
      1, C.CITY.SOLIDITY_MAX);
  }
  function conquerFood() {
    return U.int(C.CITY.FOOD_CONQUER_MIN, C.CITY.FOOD_CONQUER_MAX);
  }

  /* ---------- 臣子俸禄 ---------- */
  /* 俸禄跨过 100/200/350/500 时，随机一项能力 +1，最多 3 次 */
  function salaryBonusCount(salary) {
    var n = 0;
    C.MINISTER.BONUS_THRESHOLDS.forEach(function (t) { if (salary >= t) n++; });
    return Math.min(C.MINISTER.BONUS_MAX, n);
  }

  return {
    recruitOdds: recruitOdds,
    fameTurnDelta: fameTurnDelta,
    fameWinGain: fameWinGain,
    fameLose: fameLose,
    cityIncome: cityIncome,
    solidityDelta: solidityDelta,
    foodGrowth: foodGrowth,
    popGrowthRate: popGrowthRate,
    buildCost: buildCost,
    armyPower: armyPower,
    victoryUpgrades: victoryUpgrades,
    battleLosses: battleLosses,
    conquerSolidity: conquerSolidity,
    conquerFood: conquerFood,
    salaryBonusCount: salaryBonusCount
  };
})();
