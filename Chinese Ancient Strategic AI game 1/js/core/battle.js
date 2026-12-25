/* 回合制战争模拟：进攻方 / 防守方逐回合在正面、左翼、右翼三方向交战 */
var G = (window.G = window.G || {});

G.battle = (function () {
  var C = G.CFG, U = G.util, M = G.model, R = G.rules;

  var DIRS = [
    { key: 'center', label: '正面' },
    { key: 'left', label: '左翼' },
    { key: 'right', label: '右翼' }
  ];
  var DIR_KEYS = DIRS.map(function (d) { return d.key; });

  function dirLabel(k) {
    for (var i = 0; i < DIRS.length; i++) if (DIRS[i].key === k) return DIRS[i].label;
    return k;
  }

  function emptyDirs() {
    var o = {};
    DIR_KEYS.forEach(function (k) { o[k] = { soldiers: 0, generalIds: [] }; });
    return o;
  }

  /* ---------------- 创建战斗 ---------------- */
  function create(g, attackerFac, army, cityId) {
    var city = g.cities[cityId];
    var defenderFac = g.factions[city.ownerId];
    var b = {
      id: U.uid('b'),
      cityId: cityId,
      originCityId: army.cityId,
      attackerFactionId: attackerFac.id,
      defenderFactionId: defenderFac ? defenderFac.id : null,
      attackerArmyId: army.id,
      round: 0,
      phase: 'defender',
      ended: false,
      result: null,
      attacker: { dirs: emptyDirs(), used: {}, order: [] },
      defender: { alloc: emptyDirs() },
      start: {
        attackerSoldiers: army.soldiers,
        defenderSoldiers: garrisonTotal(g, cityId),
        attackerPower: R.armyPower(M.officersOfArmy(g, army)),
        defenderPower: R.armyPower(defenderOfficials(g, cityId))
      },
      report: [],
      casualties: { attackerDead: [], attackerCaptured: [], defenderDead: [], defenderCaptured: [], defenderEscaped: [] }
    };
    return b;
  }

  function garrisonArmies(g, cityId) {
    var city = g.cities[cityId];
    return M.armiesInCity(g, cityId).filter(function (a) { return a.ownerId === city.ownerId; });
  }
  function garrisonTotal(g, cityId) {
    return garrisonArmies(g, cityId).reduce(function (s, a) { return s + a.soldiers; }, 0);
  }
  function garrisonStats(g, cityId) {
    var list = garrisonArmies(g, cityId);
    var defense = 1, attack = 1;
    list.forEach(function (a) {
      defense = Math.max(defense, a.defense);
      attack = Math.max(attack, a.attack);
    });
    return { defense: defense, attack: attack, armies: list };
  }

  /* 守方可用将领：太守、主簿 + 驻军主帅/军师/副将/幕僚/司马 */
  function defenderOfficials(g, cityId) {
    var city = g.cities[cityId];
    var out = [];
    function add(p) { if (p && p.alive && out.indexOf(p) < 0) out.push(p); }
    add(M.person(g, city.governorId));
    city.assistantIds.forEach(function (id) { add(M.person(g, id)); });
    garrisonArmies(g, cityId).forEach(function (a) {
      M.officersOfArmy(g, a).forEach(add);
    });
    return out;
  }

  function attackerOfficials(g, b) {
    var a = M.army(g, b.attackerArmyId);
    return M.officersOfArmy(g, a);
  }

  /* ---------------- 防守方布置 ---------------- */
  function defenderTotalLive(g, b) { return garrisonTotal(g, b.cityId); }

  function setDefenderAlloc(g, b, alloc) {
    if (b.ended) return { ok: false, msg: '战争已结束' };
    var total = defenderTotalLive(g, b);
    var clean = emptyDirs(), sum = 0;
    var pool = defenderOfficials(g, b.cityId).map(function (p) { return p.id; });
    DIR_KEYS.forEach(function (k) {
      var src = (alloc && alloc[k]) || {};
      var s = Math.max(0, Math.floor(src.soldiers || 0));
      // 同一名将领可兼顾多个方向（规则未禁止，且避免守将不足时防线瞬间崩溃）
      var gens = (src.generalIds || []).filter(function (id) {
        return id && pool.indexOf(id) >= 0;
      }).slice(0, C.WAR.DEF_GENERALS_PER_DIR);
      clean[k] = { soldiers: s, generalIds: gens };
      sum += s;
    });
    if (total > 0) {
      // 每个方向都必须有人据守，否则该方向会被判失守
      DIR_KEYS.forEach(function (k) { if (clean[k].soldiers < 1) clean[k].soldiers = 1; });
      sum = DIR_KEYS.reduce(function (s, k) { return s + clean[k].soldiers; }, 0);
      while (sum > total) {
        var maxK = DIR_KEYS[0];
        DIR_KEYS.forEach(function (k) { if (clean[k].soldiers > clean[maxK].soldiers) maxK = k; });
        if (clean[maxK].soldiers <= 1) break;
        clean[maxK].soldiers -= 1;
        sum -= 1;
      }
      while (sum < total) {
        var minK = DIR_KEYS[0];
        DIR_KEYS.forEach(function (k) { if (clean[k].soldiers < clean[minK].soldiers) minK = k; });
        clean[minK].soldiers += 1;
        sum += 1;
      }
    }
    b.defender.alloc = clean;
    b.phase = 'attacker';
    return { ok: true };
  }

  /* ---------------- 进攻方决策 ---------------- */
  function attackerUsedGenerals(g, b) {
    var a = M.army(g, b.attackerArmyId);
    return attackerOfficials(g, b).filter(function (p) { return b.attacker.used[p.id]; });
  }
  function attackerAvailableGenerals(g, b) {
    return attackerOfficials(g, b).filter(function (p) { return !b.attacker.used[p.id]; });
  }
  /* 本军全部士兵都可作为本回合的投入来源，但单回合不超过 2/3 */
  function attackerReserve(g, b) {
    var a = M.army(g, b.attackerArmyId);
    return a ? a.soldiers : 0;
  }
  function attackerMaxCommit(g, b) {
    var a = M.army(g, b.attackerArmyId);
    if (!a) return 0;
    return Math.floor(a.soldiers * C.WAR.ATTACK_SOLDIER_RATIO);
  }

  function commitAttacker(g, b, choice) {
    if (b.ended) return { ok: false, msg: '战争已结束' };
    var a = M.army(g, b.attackerArmyId);
    if (!a) return { ok: false, msg: '攻方军队不存在' };
    if (choice && choice.hold) {
      b.pendingChoice = { hold: true };
      resolveRound(g, b);
      return { ok: true };
    }
    var gen = M.person(g, choice.generalId);
    if (!gen) return { ok: false, msg: '请选择出战将领' };
    if (attackerOfficials(g, b).map(function (p) { return p.id; }).indexOf(gen.id) < 0) return { ok: false, msg: '该将领不在本军' };
    if (b.attacker.used[gen.id]) return { ok: false, msg: '每名将领在一次战斗中只能出战一次' };
    var soldiers = Math.floor(choice.soldiers || 0);
    if (soldiers < 1) return { ok: false, msg: '出战士兵数至少为 1' };
    var maxCommit = attackerMaxCommit(g, b);
    if (soldiers > maxCommit) {
      return { ok: false, msg: '单回合投入士兵不能超过本军士兵数的 2/3（上限 ' + maxCommit + ' 人）' };
    }
    if (DIR_KEYS.indexOf(choice.dir) < 0) return { ok: false, msg: '请选择进攻方向' };
    b.pendingChoice = { dir: choice.dir, generalId: gen.id, soldiers: soldiers };
    resolveRound(g, b);
    return { ok: true };
  }

  /* ---------------- 单回合结算 ---------------- */
  function resolveRound(g, b) {
    var city = g.cities[b.cityId];
    var army = M.army(g, b.attackerArmyId);
    var choice = b.pendingChoice || { hold: true };
    b.round++;

    var row = {
      round: b.round, hold: !!choice.hold, dir: choice.dir || null,
      generalId: choice.generalId || null, soldiers: choice.soldiers || 0,
      defLoss: 0, atkLoss: 0, defenderAlloc: U.clone(b.defender.alloc)
    };

    if (!choice.hold && army) {
      var dir = choice.dir;
      var gen = M.person(g, choice.generalId);
      // 每回合各方向的投入量独立计算：先清零，再记录本回合投入
      DIR_KEYS.forEach(function (k) { b.attacker.dirs[k].soldiers = 0; });
      b.attacker.dirs[dir].soldiers = choice.soldiers;
      if (b.attacker.dirs[dir].generalIds.indexOf(gen.id) < 0) b.attacker.dirs[dir].generalIds.push(gen.id);
      b.attacker.used[gen.id] = true;
      b.attacker.order.push(gen.id);

      var dAlloc = b.defender.alloc[dir];
      var dGens = dAlloc.generalIds.map(function (id) { return M.person(g, id); }).filter(function (p) { return p && p.alive; });
      // 该方向未派将领时，由无名守将带兵抵抗（否则会被瞬间全歼）
      var dM = dGens.length ? Math.max.apply(null, dGens.map(function (p) { return p.martial; })) : C.WAR.NO_GENERAL_STAT;
      var dS = dGens.length ? Math.max.apply(null, dGens.map(function (p) { return p.strategy; })) : C.WAR.NO_GENERAL_STAT;
      var gs = garrisonStats(g, b.cityId);
      var as = G.fx ? G.fx.armyStats(g, army) : { attack: army.attack, defense: army.defense, movability: army.movability };

      var losses = R.battleLosses({
        aMartial: gen.martial, aStrategy: gen.strategy,
        aSoldiers: b.attacker.dirs[dir].soldiers,
        aAttack: as.attack, aDefense: as.defense,
        dMartialMax: dM, dStrategyMax: dS,
        dSoldiers: dAlloc.soldiers,
        dAttack: gs.attack,
        dDefense: gs.defense + city.defense / C.WAR.CITY_DEFENSE_BONUS
      });

      row.defLoss = Math.min(dAlloc.soldiers, Math.round(losses.defLoss));
      row.atkLoss = Math.min(b.attacker.dirs[dir].soldiers, Math.round(losses.atkLoss));
      row.defGenerals = dGens.map(function (p) { return p.name; });

      // 守军损失
      b.defender.alloc[dir].soldiers = Math.max(0, dAlloc.soldiers - row.defLoss);
      applyDefenderLosses(g, b.cityId, row.defLoss);
      // 攻军损失
      b.attacker.dirs[dir].soldiers = Math.max(0, b.attacker.dirs[dir].soldiers - row.atkLoss);
      army.soldiers = Math.max(0, army.soldiers - row.atkLoss);
    }

    b.report.push(row);

    // 攻方该方向被全歼 -> 出战将领死伤/被俘
    if (!choice.hold && choice.dir && b.attacker.dirs[choice.dir].soldiers <= 0) {
      handleAttackerGeneralLoss(g, b, choice.dir);
    }

    checkEnd(g, b);
  }

  function applyDefenderLosses(g, cityId, amount) {
    if (!amount) return;
    var list = garrisonArmies(g, cityId).sort(function (a, b) { return b.soldiers - a.soldiers; });
    var left = amount;
    // 按兵力比例分摊
    var total = list.reduce(function (s, a) { return s + a.soldiers; }, 0);
    if (total <= 0) return;
    list.forEach(function (a) {
      var share = Math.min(a.soldiers, Math.round(amount * (a.soldiers / total)));
      a.soldiers -= share;
      left -= share;
    });
    for (var i = 0; i < list.length && left > 0; i++) {
      var take = Math.min(list[i].soldiers, left);
      list[i].soldiers -= take;
      left -= take;
    }
    // 兵力为 0 的驻军撤编
    list.forEach(function (a) {
      if (a.soldiers <= 0) {
        var c = g.cities[a.cityId];
        if (c) c.armies = c.armies.filter(function (x) { return x !== a.id; });
        delete g.armies[a.id];
      }
    });
  }

  /* 攻方某个方向全灭：最近出战的将领按道德值判定死亡，否则被俘 */
  function handleAttackerGeneralLoss(g, b, dir) {
    var ids = b.attacker.dirs[dir].generalIds.slice();
    var pid = null;
    for (var i = ids.length - 1; i >= 0; i--) {
      var p = M.person(g, ids[i]);
      if (p && p.alive && p.ownerId === b.attackerFactionId) { pid = ids[i]; break; }
    }
    if (!pid) return;
    var p2 = M.person(g, pid);
    if (U.chancePct(p2.morality)) {
      killPerson(g, p2);
      b.casualties.attackerDead.push({ id: p2.id, name: p2.name });
      M.pushLog(g, '攻军' + dirLabel(dir) + '全军覆没，' + p2.name + '战死。');
    } else {
      capturePerson(g, p2, b.defenderFactionId, b.cityId);
      b.casualties.attackerCaptured.push({ id: p2.id, name: p2.name });
      M.pushLog(g, '攻军' + dirLabel(dir) + '全军覆没，' + p2.name + '被俘，归降' + g.factions[b.defenderFactionId].name + '。');
    }
    // 该方向后续不再有将领
    b.attacker.dirs[dir].generalIds = [];
  }

  function killPerson(g, p) {
    p.alive = false;
    G.actions.clearPost(g, p.id);
    var oldOwner = p.ownerId;
    p.ownerId = null;
    if (p.figureId) g.deadFigures[p.figureId] = true;
    // 君主阵亡：由综合能力最高的臣子继位
    var fac = oldOwner ? g.factions[oldOwner] : null;
    if (fac && fac.leaderId === p.id) {
      var cands = M.ministersOf(g, fac.id).filter(function (pid) {
        return pid !== p.id && g.people[pid].alive;
      }).sort(function (a, b) { return g.people[b].overall - g.people[a].overall; });
      var heir = cands.length ? g.people[cands[0]] : M.makeFictionalPerson(g);
      if (!cands.length) { heir.ownerId = fac.id; g.people[heir.id] = heir; }
      fac.leaderId = heir.id;
      if (fac.isPlayer) g.stats.heirCount = (g.stats.heirCount || 0) + 1;
      M.pushLog(g, '【继位】' + fac.name + '君主' + p.name + '殒命，' + heir.name + '继立。');
    }
  }

  function capturePerson(g, p, newOwnerId, cityId) {
    G.actions.clearPost(g, p.id);
    p.ownerId = newOwnerId;
    p.cityId = cityId;
  }

  /* ---------------- 结束判定 ---------------- */
  function checkEnd(g, b) {
    var city = g.cities[b.cityId];
    if (!city) { finish(g, b, 'defenderWin', 'cityGone'); return; }
    // 守方任一方向无人 -> 城破
    var fallen = false;
    DIR_KEYS.forEach(function (k) { if (b.defender.alloc[k].soldiers <= 0) fallen = true; });
    if (garrisonTotal(g, b.cityId) <= 0) fallen = true;
    if (fallen) { finish(g, b, 'attackerWin', 'cityFallen'); return; }
    // 攻方将领全部出战过 -> 攻势瓦解
    var avail = attackerAvailableGenerals(g, b);
    var army = M.army(g, b.attackerArmyId);
    if (!army || army.soldiers <= 0) { finish(g, b, 'defenderWin', 'armyDestroyed'); return; }
    if (!avail.length) { finish(g, b, 'defenderWin', 'generalsExhausted'); return; }
    if (b.round >= C.WAR.MAX_ROUNDS_PER_BATTLE) { finish(g, b, 'defenderWin', 'roundCap'); return; }
    b.phase = 'defender';
  }

  /* ---------------- 战争结束处理 ---------------- */
  function finish(g, b, result, reason) {
    if (b.ended) return;
    b.ended = true;
    b.result = result;
    b.reason = reason || (result === 'attackerWin' ? 'cityFallen' : 'defenderHeld');
    b.phase = 'ended';
    var city = g.cities[b.cityId];
    var attackerFac = g.factions[b.attackerFactionId];
    var defenderFac = g.factions[b.defenderFactionId];
    var army = M.army(g, b.attackerArmyId);

    if (result === 'attackerWin') {
      // 官员逃脱 / 战死 / 被俘
      var officials = defenderOfficials(g, b.cityId);
      var adjacentFriendly = adjacentCityOf(g, b.cityId, b.defenderFactionId);
      var defenderWasRebel = !!(defenderFac && defenderFac.rebel);
      officials.forEach(function (p) {
        if (U.chancePct(p.strategy) && adjacentFriendly) {
          G.actions.clearPost(g, p.id);
          p.cityId = adjacentFriendly;
          b.casualties.defenderEscaped.push({ id: p.id, name: p.name, to: adjacentFriendly });
        } else if (U.chancePct(p.morality)) {
          killPerson(g, p);
          b.casualties.defenderDead.push({ id: p.id, name: p.name });
        } else {
          capturePerson(g, p, b.attackerFactionId, b.originCityId);
          b.casualties.defenderCaptured.push({ id: p.id, name: p.name });
        }
      });
      // 解散原守军
      garrisonArmies(g, b.cityId).slice().forEach(function (ga) { M.disbandArmy(g, ga.id); });
      // 攻军入城
      if (army) {
        var from = g.cities[army.cityId];
        if (from) from.armies = from.armies.filter(function (x) { return x !== army.id; });
        if (city.armies.length < C.CITY.ARMY_SLOTS) {
          army.cityId = b.cityId;
          city.armies.push(army.id);
        } else {
          army.cityId = b.cityId;
        }
        army.moved = true;
        // 随军粮食入城
        if (army.carriedFood) { city.food += army.carriedFood; army.carriedFood = 0; }
        // 胜利加成
        applyVictoryUpgrades(g, army);
      }
      // 城池易主
      city.ownerId = b.attackerFactionId;
      city.solidity = R.conquerSolidity();
      city.governorId = null;
      city.assistantIds = [null, null];
      // 名气
      var gain = R.fameWinGain(b.start.defenderSoldiers, b.start.attackerSoldiers, b.start.defenderPower, b.start.attackerPower);
      attackerFac.fame = Math.min(C.FAME.MAX, attackerFac.fame + gain);
      if (defenderFac) defenderFac.fame = R.fameLose(defenderFac.fame);
      if (attackerFac.isPlayer) {
        g.stats.battlesWon++;
        g.stats.citiesCaptured++;
        g.stats.captiveJoins = (g.stats.captiveJoins || 0) + b.casualties.defenderCaptured.length;
        if (defenderWasRebel) g.stats.rebelCaptures = (g.stats.rebelCaptures || 0) + 1;
      }
      if (defenderFac && defenderFac.isPlayer) g.stats.citiesLost++;
      M.pushLog(g, '【战争】' + attackerFac.name + '攻取' + G.data.cityName(b.cityId) + '，' +
        (defenderFac ? defenderFac.name : '守军') + '败退。名气 +' + U.round2(gain) + '。');
      if (attackerFac.isPlayer) {
        M.pushLog(g, G.data.quote('capture', { city: G.data.cityName(b.cityId), state: attackerFac.name }));
      } else if (defenderFac && defenderFac.isPlayer) {
        M.pushLog(g, G.data.quote('lostCity', { city: G.data.cityName(b.cityId), state: attackerFac.name }));
      }
    } else {
      // 攻方失败：回撤出发城市
      if (army) {
        var origin = g.cities[b.originCityId];
        var cur = g.cities[army.cityId];
        if (cur && cur.id !== b.originCityId) cur.armies = cur.armies.filter(function (x) { return x !== army.id; });
        if (origin && origin.ownerId === army.ownerId) {
          army.cityId = b.originCityId;
          if (origin.armies.indexOf(army.id) < 0 && origin.armies.length < C.CITY.ARMY_SLOTS) origin.armies.push(army.id);
          // 随军粮食随军带回
          if (army.carriedFood) { origin.food += army.carriedFood; army.carriedFood = 0; }
        }
        army.moved = true;
        if (army.soldiers <= 0) M.disbandArmy(g, army.id);
      }
      // 守军胜利加成
      garrisonArmies(g, b.cityId).forEach(function (ga) { applyVictoryUpgrades(g, ga); });
      var gGain = R.fameWinGain(b.start.attackerSoldiers, b.start.defenderSoldiers, b.start.attackerPower, b.start.defenderPower);
      if (defenderFac) defenderFac.fame = Math.min(C.FAME.MAX, defenderFac.fame + gGain);
      attackerFac.fame = R.fameLose(attackerFac.fame);
      if (attackerFac.isPlayer) g.stats.battlesLost++;
      if (defenderFac && defenderFac.isPlayer) g.stats.defendWins = (g.stats.defendWins || 0) + 1;
      M.pushLog(g, '【战争】' + attackerFac.name + '攻' + G.data.cityName(b.cityId) + '不克，' +
        (defenderFac ? defenderFac.name + '守城成功' : '守军守住') + '。名气 -5%。');
    }
    if (g.pendingBattle === b) g.pendingBattle = null;
    if (G.achievements) G.achievements.check(g);
  }

  function adjacentCityOf(g, cityId, factionId) {
    var w = M.buildWorld();
    var adj = Object.keys(w.adj[cityId] || {});
    for (var i = 0; i < adj.length; i++) {
      if (g.cities[adj[i]].ownerId === factionId) return adj[i];
    }
    return null;
  }

  function applyVictoryUpgrades(g, army) {
    var up = R.victoryUpgrades(army, M.person(g, army.commanderId), M.person(g, army.strategistId));
    army.attack = Math.min(C.ARMY.STAT_MAX, army.attack + up.attack);
    army.defense = Math.min(C.ARMY.STAT_MAX, army.defense + up.defense);
    army.movability = Math.min(C.ARMY.STAT_MAX, army.movability + up.movability);
  }

  /* ---------------- 撤退 ---------------- */
  /* 攻方撤退：结束进攻，军队退回出发城市（保存实力，名气略损） */
  function attackerRetreat(g, b) {
    if (!b || b.ended) return { ok: false, msg: '战争已结束' };
    var army = M.army(g, b.attackerArmyId);
    var attackerFac = g.factions[b.attackerFactionId];
    b.result = 'defenderWin';
    b.reason = 'attackerRetreat';
    b.ended = true;
    b.phase = 'ended';

    if (army) {
      var cur = g.cities[army.cityId];
      if (cur && cur.id !== b.originCityId) cur.armies = cur.armies.filter(function (x) { return x !== army.id; });
      var origin = g.cities[b.originCityId];
      if (origin && origin.ownerId === army.ownerId) {
        army.cityId = b.originCityId;
        if (origin.armies.indexOf(army.id) < 0 && origin.armies.length < C.CITY.ARMY_SLOTS) origin.armies.push(army.id);
        if (army.carriedFood) { origin.food += army.carriedFood; army.carriedFood = 0; }
      }
      army.moved = true;
      if (army.soldiers <= 0) M.disbandArmy(g, army.id);
    }
    if (attackerFac) attackerFac.fame = attackerFac.fame * C.WAR.RETREAT_FAME_FACTOR;
    M.pushLog(g, '【撤退】' + (attackerFac ? attackerFac.name : '攻军') + '自' + G.data.cityName(b.cityId) +
      '撤兵，退回' + G.data.cityName(b.originCityId) + '，名气略损。');
    if (g.pendingBattle === b) g.pendingBattle = null;
    if (G.achievements) G.achievements.check(g);
    return { ok: true, to: b.originCityId };
  }

  /* 守方可以撤退到的相邻己方城市 */
  function defenderRetreatTargets(g, b) {
    var w = M.buildWorld();
    return Object.keys(w.adj[b.cityId] || {}).filter(function (cid) {
      return cid !== b.cityId && g.cities[cid].ownerId === b.defenderFactionId;
    });
  }

  /* 守方撤退：弃城而走，守军与官员退往相邻己方城市，城池归攻方 */
  function defenderRetreat(g, b, targetCityId) {
    if (!b || b.ended) return { ok: false, msg: '战争已结束' };
    var targets = defenderRetreatTargets(g, b);
    if (!targets.length) return { ok: false, msg: '没有相邻的己方城市可以撤退' };
    if (targets.indexOf(targetCityId) < 0) targetCityId = targets[0];

    var city = g.cities[b.cityId];
    var target = g.cities[targetCityId];
    var attackerFac = g.factions[b.attackerFactionId];
    var defenderFac = g.factions[b.defenderFactionId];

    // 守军撤往目标城市（超出驻军上限的部队并入已有部队）
    var overflow = 0;
    garrisonArmies(g, b.cityId).slice().forEach(function (a) {
      var from = g.cities[a.cityId];
      if (from) from.armies = from.armies.filter(function (x) { return x !== a.id; });
      if (target.armies.length < C.CITY.ARMY_SLOTS) {
        a.cityId = targetCityId;
        target.armies.push(a.id);
      } else {
        overflow += a.soldiers;
        M.disbandArmy(g, a.id);
      }
    });
    if (overflow > 0 && target.armies.length) {
      var host = g.armies[target.armies[0]];
      if (host) host.soldiers += overflow;
    }

    // 官员随军撤退（解除原城官职，随军到目标城市）
    [city.governorId].concat(city.assistantIds).forEach(function (pid) {
      var p = M.person(g, pid);
      if (!p) return;
      G.actions.clearPost(g, p.id);
      p.cityId = targetCityId;
      b.casualties.defenderEscaped.push({ id: p.id, name: p.name, to: targetCityId });
    });

    // 攻方入城
    var army = M.army(g, b.attackerArmyId);
    if (army) {
      var from2 = g.cities[army.cityId];
      if (from2 && from2.id !== city.id) from2.armies = from2.armies.filter(function (x) { return x !== army.id; });
      if (city.armies.length < C.CITY.ARMY_SLOTS) city.armies.push(army.id);
      army.cityId = city.id;
      army.moved = true;
      if (army.carriedFood) { city.food += army.carriedFood; army.carriedFood = 0; }
      applyVictoryUpgrades(g, army);
    }
    city.ownerId = b.attackerFactionId;
    city.solidity = R.conquerSolidity();
    city.governorId = null;
    city.assistantIds = [null, null];

    var gain = R.fameWinGain(b.start.defenderSoldiers, b.start.attackerSoldiers, b.start.defenderPower, b.start.attackerPower);
    if (attackerFac) attackerFac.fame = Math.min(C.FAME.MAX, attackerFac.fame + gain);
    if (defenderFac) defenderFac.fame = R.fameLose(defenderFac.fame);
    if (attackerFac && attackerFac.isPlayer) { g.stats.battlesWon++; g.stats.citiesCaptured++; }
    if (defenderFac && defenderFac.isPlayer) g.stats.citiesLost++;

    b.result = 'attackerWin';
    b.reason = 'defenderRetreat';
    b.ended = true;
    b.phase = 'ended';
    M.pushLog(g, '【撤退】' + (defenderFac ? defenderFac.name : '守军') + '弃守' + G.data.cityName(b.cityId) +
      '，退往' + G.data.cityName(targetCityId) + '；' + (attackerFac ? attackerFac.name : '攻军') + '入城。');
    if (g.pendingBattle === b) g.pendingBattle = null;
    if (G.achievements) G.achievements.check(g);
    return { ok: true, to: targetCityId };
  }

  return {
    DIRS: DIRS, DIR_KEYS: DIR_KEYS, dirLabel: dirLabel,
    create: create,
    garrisonArmies: garrisonArmies, garrisonTotal: garrisonTotal, garrisonStats: garrisonStats,
    defenderOfficials: defenderOfficials, attackerOfficials: attackerOfficials,
    attackerAvailableGenerals: attackerAvailableGenerals, attackerUsedGenerals: attackerUsedGenerals,
    attackerReserve: attackerReserve, attackerMaxCommit: attackerMaxCommit,
    defenderTotalLive: defenderTotalLive,
    setDefenderAlloc: setDefenderAlloc, commitAttacker: commitAttacker,
    resolveRound: resolveRound, checkEnd: checkEnd, finish: finish,
    attackerRetreat: attackerRetreat, defenderRetreat: defenderRetreat, defenderRetreatTargets: defenderRetreatTargets,
    adjacentCityOf: adjacentCityOf, killPerson: killPerson, capturePerson: capturePerson
  };
})();
