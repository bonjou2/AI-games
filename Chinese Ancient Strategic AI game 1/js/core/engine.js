/* 回合结算引擎：内政结算、叛乱、AI 轮次调度、存档 */
var G = (window.G = window.G || {});

G.engine = (function () {
  var C = G.CFG, U = G.util, M = G.model, R = G.rules, A = G.actions, B = G.battle;

  /* ---------------- 单城结算 ---------------- */
  function settleCity(g, city) {
    var gov = M.person(g, city.governorId);
    var fac = g.factions[city.ownerId];
    if (!fac) return;
    var mods = G.fx ? G.fx.cityMods(g, city.id) : { solidity: 0, supply: 0, defense: 0, moneyMul: 1, foodMul: 1, recruit: 0, rebel: 0 };

    // 民心（基础变化 + 名臣特殊功能）
    city.solidity = U.clamp(city.solidity + R.solidityDelta(city, gov) + mods.solidity, 0, C.CITY.SOLIDITY_MAX);
    // 物产 / 防御（名臣每回合加成）
    if (mods.supply) city.supply = U.clamp(city.supply + mods.supply, 0, C.CITY.SUPPLY_MAX);
    if (mods.defense) city.defense = U.clamp(city.defense + mods.defense, 0, C.CITY.DEFENSE_MAX);

    // 粮食（名臣收益倍率）
    var soldiers = M.soldiersInCity(g, city.id);
    city.food += R.foodGrowth(city, gov) * mods.foodMul - soldiers * 1;
    if (city.food < 0) {
      city.solidity = Math.max(0, city.solidity + C.CITY.FOOD_STARVE_SOLIDITY);
      city.population = Math.floor(city.population * (1 - C.CITY.FOOD_STARVE_POP));
    }

    // 人口（名臣成长倍率）
    var popMul = G.fx ? G.fx.popMul(g, city.ownerId) : 1;
    city.population = Math.min(C.CITY.POP_MAX, Math.floor(city.population * (1 + R.popGrowthRate(city) * popMul)));

    // 民怨（名臣可能带来额外的叛乱风险）
    if (city.solidity < C.CITY.REBEL_SOLIDITY) {
      if (U.chancePct(C.CITY.FOOD_LOSS_CHANCE_SPAN - city.solidity)) {
        city.food = city.food * (1 - C.CITY.FOOD_LOSS_RATIO);
      }
      if (city.food < C.CITY.FOOD_REBEL || U.chancePct(C.CITY.REBEL_CHANCE + mods.rebel)) {
        rebel(g, city.id);
        return;
      }
    } else if (city.food < C.CITY.FOOD_REBEL) {
      rebel(g, city.id);
      return;
    }
  }

  /* ---------------- 叛乱：城市与驻军、官员独立 ---------------- */
  function rebel(g, cityId) {
    var city = g.cities[cityId];
    if (!city) return;
    var oldFac = g.factions[city.ownerId];

    // 势力数量过多时不再新建势力，直接投靠已有独立势力，避免势力无限膨胀
    var fac = null;
    if (Object.keys(g.factions).length >= C.WORLD.MAX_FACTIONS) {
      var rebels = Object.keys(g.factions).filter(function (fid) { return g.factions[fid].rebel; });
      if (rebels.length) {
        rebels.sort(function (a, b) {
          return M.citiesOf(g, a).length - M.citiesOf(g, b).length;
        });
        fac = g.factions[rebels[0]];
      }
    }

    var leader = null;
    if (!fac) {
      var usedStates = {};
      Object.keys(g.factions).forEach(function (fid) { usedStates[g.factions[fid].name] = 1; });
      var name = null;
      for (var i = 0; i < M.STATE_NAMES.length; i++) {
        if (!usedStates[M.STATE_NAMES[i]]) { name = M.STATE_NAMES[i]; break; }
      }
      if (!name) name = '义军' + Object.keys(g.factions).length;
      var fid = U.uid('f');
      fac = {
        id: fid, name: name, color: M.COLORS[Object.keys(g.factions).length % M.COLORS.length],
        leaderId: null, fame: C.FAME.INIT, money: 5000, isPlayer: false,
        personality: { aggression: 0.3, taxBias: 0 }, rebel: true
      };
      g.factions[fid] = fac;
    }

    // 君主：优先由城内太守出任
    leader = M.person(g, city.governorId);
    if (!leader) {
      var pool = (M.buildCityPools()[cityId] || []).filter(function (f) { return !g.usedFigures[f.id] && !g.deadFigures[f.id]; });
      leader = pool.length ? M.makePersonFromFigure(U.pick(pool)) : M.makeFictionalPerson(g);
      if (leader.figureId) g.usedFigures[leader.figureId] = leader.id;
      g.people[leader.id] = leader;
    }
    G.actions.clearPost(g, leader.id);
    leader.ownerId = fac.id;
    if (!fac.leaderId) fac.leaderId = leader.id;

    city.ownerId = fac.id;
    city.solidity = Math.max(20, city.solidity);
    city.food = Math.max(city.food, 8000);
    // 官员与驻军改旗易帜
    [city.governorId].concat(city.assistantIds).forEach(function (pid) {
      var p = M.person(g, pid);
      if (p) p.ownerId = fac.id;
    });
    M.armiesInCity(g, cityId).forEach(function (a) {
      a.ownerId = fac.id;
      M.officersOfArmy(g, a).forEach(function (p) { p.ownerId = fac.id; });
    });
    // 新势力必须有人治理，否则城市会因缺粮再次叛乱
    M.autoAppointCity(g, fac, city);
    M.autoAppointArmies(g, fac, cityId);
    // 邦交：新势力与旧主交恶，与其余势力随机
    if (G.diplo) {
      G.diplo.initFor(g, fac.id);
      if (oldFac) { G.diplo.setRel(g, fac.id, oldFac.id, U.int(5, 20)); }
    }
    M.pushLog(g, '【叛乱】' + G.data.cityName(cityId) + '民心尽失，' +
      (oldFac ? oldFac.name + '失去该城，' : '') + leader.name + '自立为「' + fac.name + '」。');
    if (oldFac && oldFac.isPlayer) g.stats.citiesLost++;
  }

  /* ---------------- 每回合收支预估 ----------------
     收入：每城 10×物产×税率；支出：每名士兵 1 金钱 + 每名臣子俸禄 */
  function forecast(g, factionId) {
    var fac = g.factions[factionId];
    if (!fac) return { income: 0, armyUpkeep: 0, salary: 0, net: 0, soldiers: 0, ministers: 0 };
    var income = 0, armyUpkeep = 0, salary = 0, soldiers = 0;
    M.citiesOf(g, factionId).forEach(function (cid) {
      var mul = G.fx ? G.fx.cityMods(g, cid).moneyMul : 1;
      income += R.cityIncome(g.cities[cid]) * mul;
    });
    M.armiesOf(g, factionId).forEach(function (aid) {
      soldiers += g.armies[aid].soldiers;
      armyUpkeep += g.armies[aid].soldiers * C.MONEY.SOLDIER_UPKEEP;
    });
    var ministers = M.ministersOf(g, factionId);
    ministers.forEach(function (pid) { salary += g.people[pid].salary; });
    return {
      income: income, armyUpkeep: armyUpkeep, salary: salary,
      soldiers: soldiers, ministers: ministers.length,
      net: income - armyUpkeep - salary
    };
  }

  /* ---------------- 势力结算 ---------------- */
  function settleFaction(g, fac) {
    var cities = M.citiesOf(g, fac.id);
    if (!cities.length) return;
    var fc = forecast(g, fac.id);
    fac.money += fc.net;
    if (fac.money < 0) {
      fac.money = 0;
      cities.forEach(function (cid) { g.cities[cid].solidity = Math.max(0, g.cities[cid].solidity - C.MONEY.DEBT_SOLIDITY_PENALTY); });
      if (fac.isPlayer) M.pushLog(g, '金钱不足，拖欠军饷俸禄，各城民心 -' + C.MONEY.DEBT_SOLIDITY_PENALTY + '。');
    }

    // 名气
    var delta = R.fameTurnDelta(cities.map(function (cid) { return g.cities[cid]; }));
    fac.fame = U.clamp(fac.fame + delta, 0, C.FAME.MAX);

    // 慕名投奔
    if (fac.fame > C.FAME.DEFECT_FAME && U.chancePct(C.FAME.DEFECT_CHANCE)) {
      A.fameDefection(g, fac, cities[0]);
    }
  }

  function settleAll(g) {
    var order = Object.keys(g.factions);
    // 城市结算（可能触发叛乱，需在势力结算前完成）
    order.forEach(function (fid) {
      M.citiesOf(g, fid).slice().forEach(function (cid) { settleCity(g, g.cities[cid]); });
    });
    order.forEach(function (fid) { settleFaction(g, g.factions[fid]); });
    // 名臣特殊功能：每回合的随机类效果
    if (G.fx) { G.fx.refresh(g); G.fx.turnPass(g); }
    // 邦交：亲善势力馈赠金钱
    if (G.diplo) G.diplo.turnGifts(g);
  }

  /* ---------------- 精力 ---------------- */
  /* 每回合精力 = 城市数；城市数为 1、2、3 时固定为 3（保证开局有足够的操作空间） */
  function energyFor(g, factionId) {
    var n = M.citiesOf(g, factionId).length * C.TURN.ENERGY_PER_CITY;
    return Math.max(C.TURN.ENERGY_MIN, n);
  }

  /* ---------------- 回合推进 ---------------- */
  function refreshTurnState(g) {
    g.turn += 1;
    var pf = g.factions[g.playerFactionId];
    g.energy = energyFor(g, pf.id);
    Object.keys(g.armies).forEach(function (aid) { g.armies[aid].moved = false; });
    g.aiQueue = null;
  }

  function gameOver(g) {
    var pf = g.factions[g.playerFactionId];
    var mine = M.citiesOf(g, pf.id);
    if (!mine.length && !M.armiesOf(g, pf.id).length) return 'defeat';
    if (mine.length >= G.data.CITIES.length) return 'victory';
    return null;
  }

  /* 玩家结束回合 */
  function endTurn(g) {
    if (g.pendingBattle) return { ok: false, msg: '尚有战争未结束' };
    settleAll(g);

    var over = gameOver(g);
    if (over) { if (G.achievements) G.achievements.check(g); return { ok: true, gameOver: over }; }

    // AI 轮次
    var queue = Object.keys(g.factions).filter(function (fid) {
      return fid !== g.playerFactionId && M.citiesOf(g, fid).length > 0;
    });
    U.shuffle(queue);
    g.aiQueue = queue;
    var res = runAi(g);
    if (G.achievements) G.achievements.check(g);
    if (res === 'paused') return { ok: true, pendingBattle: g.pendingBattle };
    return { ok: true, pendingBattle: null };
  }

  /* 继续执行 AI 队列；返回 'paused' 或 null */
  function runAi(g) {
    while (g.aiQueue && g.aiQueue.length) {
      var fid = g.aiQueue.shift();
      var fac = g.factions[fid];
      if (!fac || fac.isPlayer) continue;
      var r = G.ai.takeTurn(g, fac);
      if (r === 'paused') return 'paused';
      var over = gameOver(g);
      if (over) { g.gameOver = over; return null; }
    }
    g.aiQueue = null;
    refreshTurnState(g);
    var over2 = gameOver(g);
    if (over2) g.gameOver = over2;
    return null;
  }

  /* 战斗结束后调用：若 AI 队列未跑完则继续 */
  function resume(g) {
    if (g.pendingBattle) return { ok: false, msg: '尚有战争未结束' };
    if (g.aiQueue && g.aiQueue.length) {
      var r = runAi(g);
      if (r === 'paused') return { ok: true, pendingBattle: g.pendingBattle };
    }
    var over = gameOver(g);
    if (over) g.gameOver = over;
    if (G.achievements) G.achievements.check(g);
    return { ok: true, gameOver: g.gameOver || null };
  }

  /* ---------------- 存档 ---------------- */
  function serialize(g) {
    g.rngState = U.getState();
    return JSON.stringify(g);
  }

  function save(g) {
    try {
      localStorage.setItem(C.WORLD.SAVE_KEY, serialize(g));
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: '存档失败：' + e.message };
    }
  }

  function hasSave() {
    try { return !!localStorage.getItem(C.WORLD.SAVE_KEY); } catch (e) { return false; }
  }

  function load() {
    try {
      var raw = localStorage.getItem(C.WORLD.SAVE_KEY);
      if (!raw) return null;
      var g = JSON.parse(raw);
      if (g && g.rngState) U.setState(g.rngState);
      return g;
    } catch (e) { return null; }
  }

  function deleteSave() {
    try { localStorage.removeItem(C.WORLD.SAVE_KEY); } catch (e) {}
  }

  return {
    settleCity: settleCity, settleFaction: settleFaction, settleAll: settleAll,
    rebel: rebel, endTurn: endTurn, resume: resume, gameOver: gameOver, energyFor: energyFor, forecast: forecast,
    save: save, load: load, hasSave: hasSave, deleteSave: deleteSave, serialize: serialize
  };
})();
