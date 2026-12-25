/* 电脑势力（15 家 + 叛乱独立势力）的行为 */
var G = (window.G = window.G || {});

G.ai = (function () {
  var C = G.CFG, U = G.util, M = G.model, A = G.actions, B = G.battle, R = G.rules;

  /* ---------------- 战争决策 ---------------- */
  /* 守方布防：兵力按方向分摊，重点照顾攻方此前用兵最多的方向 */
  function defenderAlloc(g, b) {
    var total = B.defenderTotalLive(g, b);
    var weights = { center: 1.15, left: 0.95, right: 0.95 };
    (b.report || []).forEach(function (r) {
      if (r.hold || !r.dir) return;
      weights[r.dir] += 0.35;
    });
    var wsum = 0;
    B.DIR_KEYS.forEach(function (k) { wsum += weights[k]; });
    var alloc = {};
    B.DIR_KEYS.forEach(function (k) {
      alloc[k] = { soldiers: total > 0 ? Math.max(1, Math.floor(total * weights[k] / wsum)) : 0, generalIds: [] };
    });
    // 将领：每方向取武力+谋略最高者（同一回合内不重复）
    var pool = B.defenderOfficials(g, b.cityId).slice().sort(function (x, y) {
      return (y.martial + y.strategy) - (x.martial + x.strategy);
    });
    B.DIR_KEYS.forEach(function (k) {
      alloc[k].generalIds = pool.slice(0, C.WAR.DEF_GENERALS_PER_DIR).map(function (p) { return p.id; });
    });
    return alloc;
  }

  /* 攻方决策：最强将领带尽可能多的兵，打守军最薄弱的方向 */
  function attackerChoice(g, b) {
    var avail = B.attackerAvailableGenerals(g, b).slice().sort(function (x, y) {
      return (y.martial + y.strategy) - (x.martial + x.strategy);
    });
    if (!avail.length) return { hold: true };
    var gen = avail[0];
    var maxCommit = B.attackerMaxCommit(g, b);
    if (maxCommit <= 0) return { hold: true };
    var bestDir = B.DIR_KEYS[0], bestVal = Infinity;
    B.DIR_KEYS.forEach(function (k) {
      var a = b.defender.alloc[k];
      var gens = a.generalIds.map(function (id) { return M.person(g, id); }).filter(Boolean);
      var q = (gens.length ? Math.max.apply(null, gens.map(function (p) { return p.martial + p.strategy; })) : 0);
      var val = a.soldiers + q * 6;
      if (val < bestVal) { bestVal = val; bestDir = k; }
    });
    return { dir: bestDir, generalId: gen.id, soldiers: maxCommit };
  }

  /* 双方均由电脑操控时直接推演 */
  function autoBattle(g, b) {
    var guard = 0;
    while (!b.ended && guard++ < 60) {
      var alloc = defenderAlloc(g, b);
      B.setDefenderAlloc(g, b, alloc);
      var r = B.commitAttacker(g, b, attackerChoice(g, b));
      if (!r.ok) break;
    }
    return b.result;
  }

  function battleSummary(g, b) {
    var atk = g.factions[b.attackerFactionId], def = g.factions[b.defenderFactionId];
    var s = '【' + (atk ? atk.name : '?') + ' vs ' + (def ? def.name : '?') + '】' +
      G.data.cityName(b.cityId) + '：' + (b.result === 'attackerWin' ? '城破，攻方得城' : '守方守住') +
      '（' + b.round + ' 回合）';
    var cas = b.casualties;
    var bits = [];
    if (cas.attackerDead.length) bits.push('攻方战死：' + cas.attackerDead.map(function (x) { return x.name; }).join('、'));
    if (cas.attackerCaptured.length) bits.push('攻方被俘：' + cas.attackerCaptured.map(function (x) { return x.name; }).join('、'));
    if (cas.defenderDead.length) bits.push('守方战死：' + cas.defenderDead.map(function (x) { return x.name; }).join('、'));
    if (cas.defenderCaptured.length) bits.push('守方被俘：' + cas.defenderCaptured.map(function (x) { return x.name; }).join('、'));
    if (cas.defenderEscaped.length) bits.push('守方逃脱：' + cas.defenderEscaped.map(function (x) { return x.name; }).join('、'));
    return s + (bits.length ? '；' + bits.join('；') : '');
  }

  /* ---------------- 内政 ---------------- */
  function manage(g, fac) {
    var cities = M.citiesOf(g, fac.id);
    M.staffFaction(g, fac);
    // 税率：缺钱加税，钱多减税（民心会随低税回升）
    var tax = 20 + fac.personality.taxBias;
    if (fac.money < 12000) tax += 8;
    if (fac.money > 90000) tax -= 8;
    if (fac.money > 200000) tax -= 6;
    tax = U.clamp(Math.round(tax), C.CITY.TAX_MIN, C.CITY.TAX_MAX);

    cities.forEach(function (cid) {
      var c = g.cities[cid];
      A.setTax(g, fac, cid, tax);
      // 建设：钱多的时候提升民心/物产/防御
      var gov = M.person(g, c.governorId);
      var ass = c.assistantIds.map(function (id) { return M.person(g, id); });
      var cost = R.buildCost(gov, ass);
      if (fac.money > 45000 && c.supply < 95) {
        A.build(g, fac, cid);
      } else if (fac.money > 25000 && c.solidity < 60 && U.chance(0.5)) {
        A.build(g, fac, cid);
      }
      // 征兵：以“人口 3%”为屯兵上限，逐步扩充（避免无限爆兵）
      var garrison = M.soldiersInCity(g, cid);
      var target = Math.floor(c.population * 0.03);
      var want = Math.min(Math.floor(c.population * 0.012), Math.max(0, target - garrison));
      if (fac.money > 20000 && c.food > 25000 && want > 0 && U.chance(0.8)) {
        var cap = A.maxRecruit(g, cid);
        var n = Math.min(want, cap);
        if (n > 50) {
          // 征兵集中到本城兵力最多的我军，便于形成一支能攻坚的劲旅
          var own = M.armiesInCity(g, cid).filter(function (a) { return a.ownerId === fac.id; });
          own.sort(function (a, b) { return b.soldiers - a.soldiers; });
          var tgt = own[0];
          A.recruit(g, fac, cid, n, tgt ? tgt.id : null);
        }
      }
      // 求贤：偶尔招揽人才
      if (fac.money > 8000 && U.chance(0.25) && M.ministersOf(g, fac.id).length < cities.length * 6) {
        A.seekTalent(g, fac, cid);
        M.staffFaction(g, fac);
      }
    });
  }

  /* ---------------- 军事 ---------------- */
  function nearestEnemyCity(g, fromCityId, facId) {
    var w = M.buildWorld();
    var best = null, bestD = Infinity;
    Object.keys(g.cities).forEach(function (cid) {
      if (g.cities[cid].ownerId === facId) return;
      var d = w.dist[fromCityId][cid];
      if (d < bestD) { bestD = d; best = cid; }
    });
    return best;
  }

  /* 朝目标城走一步：选相邻城市中离目标最近的 */
  function stepToward(g, fromCityId, targetCityId) {
    var w = M.buildWorld();
    var adj = Object.keys(w.adj[fromCityId] || {});
    var best = null, bestD = Infinity;
    adj.forEach(function (cid) {
      var d = w.dist[cid][targetCityId];
      if (d < bestD) { bestD = d; best = cid; }
    });
    return best;
  }

  /* 一城可动用的兵力（未移动且已有主官） */
  function readyArmies(g, fac, cityId) {
    return M.armiesInCity(g, cityId).filter(function (a) {
      return a.ownerId === fac.id && !a.moved && a.commanderId && a.soldiers >= 400;
    });
  }

  /* 攻城可行性估算：按规则公式推算能否在将领用尽前打崩一个方向。
     邦交关系越差，AI 越愿意冒险（容忍更高的攻城难度）。 */
  function estimateAttack(g, fac, army, targetCityId) {
    var D = M.soldiersInCity(g, targetCityId);
    if (D <= 0) return { ok: true, reason: '空城' };
    var W = C.WAR;
    var dGens = B.defenderOfficials(g, targetCityId).slice().sort(function (a, b) {
      return (b.martial + b.strategy) - (a.martial + a.strategy);
    }).slice(0, W.DEF_GENERALS_PER_DIR);
    var dM = dGens.length ? Math.max.apply(null, dGens.map(function (p) { return p.martial; })) : W.NO_GENERAL_STAT;
    var dS = dGens.length ? Math.max.apply(null, dGens.map(function (p) { return p.strategy; })) : W.NO_GENERAL_STAT;
    var dSum = dM + dS;
    var gs = B.garrisonStats(g, targetCityId);
    var city = g.cities[targetCityId];
    var dDef = gs.defense + city.defense / W.CITY_DEFENSE_BONUS;
    var dAtk = gs.attack;

    var offs = M.officersOfArmy(g, army).slice().sort(function (a, b) {
      return (b.martial + b.strategy) - (a.martial + a.strategy);
    });
    var R = Math.max(1, Math.min(offs.length, W.MAX_ROUNDS_PER_BATTLE));
    var aSum = offs.length ? (offs[0].martial + offs[0].strategy) : 60;
    var commit = Math.floor(army.soldiers * W.ATTACK_SOLDIER_RATIO);
    var dSold = Math.max(1, D / 3);
    var as = G.fx ? G.fx.armyStats(g, army) : { attack: army.attack, defense: army.defense };
    var defLoss = (aSum / Math.max(1, dSum)) * commit * as.attack / (W.DEF_LOSS_DIV * Math.max(0.01, dDef));
    var atkLoss = (dSum / Math.max(1, aSum)) * dSold * dAtk / (W.ATK_LOSS_DIV * Math.max(0.01, as.defense));
    var tolerance = G.diplo ? G.diplo.attackTolerance(g, fac.id, city.ownerId) : 1;
    var roundsNeeded = dSold / Math.max(0.001, defLoss);
    var ok = roundsNeeded <= R * tolerance && atkLoss * Math.min(R, roundsNeeded) <= army.soldiers * 0.85;
    return { ok: ok, roundsNeeded: roundsNeeded, rounds: R, defLoss: defLoss, atkLoss: atkLoss, tolerance: tolerance };
  }

  /* 逐城决策：有把握则攻城，否则调兵向前线集结 */
  function military(g, fac) {
    var cities = M.citiesOf(g, fac.id);
    for (var ci = 0; ci < cities.length; ci++) {
      var cid = cities[ci];
      var ready = readyArmies(g, fac, cid);
      if (!ready.length) continue;
      var w = M.buildWorld();
      var adj = Object.keys(w.adj[cid] || {});
      var hostile = adj.filter(function (x) { return g.cities[x].ownerId !== fac.id; });
      if (!hostile.length) continue;

      var strongest = ready.slice().sort(function (a, b) { return b.soldiers - a.soldiers; })[0];
      var best = null, bestScore = Infinity, bestEst = null;
      for (var hi = 0; hi < hostile.length; hi++) {
        var x2 = hostile[hi];
        var defFac2 = g.factions[g.cities[x2].ownerId];
        if (defFac2 && defFac2.isPlayer && g.turn < C.WORLD.AI_ATTACK_TURN) continue;
        var est = estimateAttack(g, fac, strongest, x2);
        if (!est.ok) continue;
        // 关系越差，越优先作为目标
        var score = M.soldiersInCity(g, x2) + (est.roundsNeeded || 0) * 100;
        if (G.diplo) score -= G.diplo.targetPreference(g, fac.id, g.cities[x2].ownerId);
        if (score < bestScore) { bestScore = score; best = x2; bestEst = est; }
      }

      if (best) {
        var res = A.moveArmy(g, fac, strongest.id, best, 0);
        if (res.ok && res.battle) {
          var b = res.battle;
          if (b.attackerFactionId === g.playerFactionId || b.defenderFactionId === g.playerFactionId) {
            return 'paused';   // 玩家参战，交由战斗界面处理
          }
          autoBattle(g, b);
          M.pushLog(g, battleSummary(g, b));
        }
        continue;   // 每城每回合至多一次进攻
      }
      void bestEst;

      // 无把握攻城：留下守军，其余向前线集结
      var goal = nearestEnemyCity(g, cid, fac.id);
      if (!goal) continue;
      var keep = hostile.length ? 1 : 0;
      var spare = ready.slice(keep).sort(function (a, b) { return b.soldiers - a.soldiers; });
      if (!spare.length && ready.length === 1) {
        // 单军城市：若周边没有明显强于本城的敌军，可大胆出兵集结
        var mine = ready.reduce(function (s, a) { return s + a.soldiers; }, 0);
        var threat = hostile.some(function (x) { return M.soldiersInCity(g, x) > mine * 1.3 + 500; });
        if (!threat && U.chance(fac.personality.aggression * 0.7)) spare = ready.slice();
      }
      if (!spare.length) continue;
      var next = stepToward(g, cid, goal);
      if (next && g.cities[next].ownerId === fac.id && U.chance(fac.personality.aggression)) {
        A.moveArmy(g, fac, spare[0].id, next, 0);
      }
    }
    return null;
  }

  /* 一家电脑势力的整个回合 */
  function takeTurn(g, fac) {
    if (!M.citiesOf(g, fac.id).length) return null;
    manage(g, fac);
    return military(g, fac);
  }

  return {
    defenderAlloc: defenderAlloc, attackerChoice: attackerChoice, autoBattle: autoBattle,
    battleSummary: battleSummary, manage: manage, military: military, takeTurn: takeTurn
  };
})();
