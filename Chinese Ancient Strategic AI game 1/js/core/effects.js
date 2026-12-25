/* 特殊功能：综合能力值 ≥ 90 的历史人物所拥有的独特效果。
   规则（来自人物表格「特效」列）：
   - 标「每回合」者为每回合持续结算的效果；
   - 其余为「招募到 / 拥有该臣子后立刻生效」的效果（数值型立即结算一次，倍率/概率/成长类立刻生效并持续）；
   - 臣子被解聘后其特殊功能不再生效。
   效果结构：{r 角色, s 作用域, k 属性, m 模式, o 运算, v 数值[, p 概率]} */
var G = (window.G = window.G || {});

G.fx = (function () {
  var C = G.CFG, U = G.util, M = G.model;

  /* ---------------- 基础判定 ---------------- */
  function list(p) { return (p && p.fx) || []; }
  function isDismissed(p) { return !p || p.dismissed || !p.alive; }
  function owner(g, p) { return p && p.ownerId ? g.factions[p.ownerId] : null; }
  function isLeader(g, p) { var f = owner(g, p); return !!(f && f.leaderId === p.id); }

  /* 该臣子当前是否在任（在世、未被解聘、有归属） */
  function inService(g, p) {
    return !!(p && p.alive && !p.dismissed && g.factions[p.ownerId]);
  }

  /* 所任职城市：太守/主簿 → 该城；军队军官 → 所在城市 */
  function servedCity(g, p) {
    if (!inService(g, p)) return null;
    var found = null;
    Object.keys(g.cities).forEach(function (cid) {
      if (found) return;
      var c = g.cities[cid];
      if (c.ownerId !== p.ownerId) return;
      if (c.governorId === p.id || c.assistantIds.indexOf(p.id) >= 0) found = cid;
    });
    if (found) return found;
    var armyId = servedArmy(g, p);
    return armyId ? g.armies[armyId].cityId : null;
  }

  function servedArmy(g, p) {
    if (!inService(g, p)) return null;
    var found = null;
    Object.keys(g.armies).forEach(function (aid) {
      if (found) return;
      var a = g.armies[aid];
      if (a.ownerId !== p.ownerId) return;
      if (a.commanderId === p.id || a.strategistId === p.id || a.secretaryId === p.id ||
        a.simaId === p.id || (a.deputyIds || []).indexOf(p.id) >= 0) found = aid;
    });
    return found;
  }

  /* 某效果是否作用于该城市 */
  function hitsCity(g, p, e, cityId) {
    if (!inService(g, p)) return false;
    if (g.cities[cityId].ownerId !== p.ownerId) return false;
    var ruler = isLeader(g, p), served = servedCity(g, p);
    if (e.r === 'ruler') {
      if (!ruler) return false;
      return e.s === 'allCities' || e.s === 'city';
    }
    if (e.r === 'minister') {
      if (e.s === 'city') return served === cityId;
      if (e.s === 'allCities') return true;
      return false;
    }
    if (e.s === 'allCities') return true;
    if (e.s === 'city') return served === cityId;
    return false;
  }

  /* ---------------- 城市修正（每回合与被动） ---------------- */
  function cityMods(g, cityId) {
    var mods = { solidity: 0, supply: 0, defense: 0, moneyMul: 1, foodMul: 1, recruit: 0, rebel: 0 };
    var city = g.cities[cityId];
    if (!city) return mods;
    M.ministersOf(g, city.ownerId).forEach(function (pid) {
      var p = g.people[pid];
      list(p).forEach(function (e) {
        if (!hitsCity(g, p, e, cityId)) return;
        if (e.o === 'add' && e.k === 'recruit') { mods.recruit += e.v; return; }
        if (e.k === 'rebel' && e.m === 'turn') { mods.rebel += e.v; return; }
        if (e.m !== 'turn' && e.m !== 'passive') return;
        if (e.o === 'add' && (e.k === 'solidity' || e.k === 'supply' || e.k === 'defense')) mods[e.k] += e.v;
        if (e.o === 'mul' && e.k === 'money') mods.moneyMul *= e.v;
        if (e.o === 'mul' && e.k === 'food') mods.foodMul *= e.v;
      });
    });
    return mods;
  }

  /* 全国人口增长倍率（陶弘景「所有城市人口增长速度加快20%」） */
  function popMul(g, factionId) {
    var mul = 1;
    M.ministersOf(g, factionId).forEach(function (pid) {
      var p = g.people[pid];
      list(p).forEach(function (e) {
        if (e.k !== 'pop' || e.o !== 'mul') return;
        if (!inService(g, p)) return;
        if (e.r === 'ruler' && !isLeader(g, p)) return;
        if (e.s === 'allCities' || e.s === 'city') mul *= e.v;
      });
    });
    return mul;
  }

  /* 该城「历史人物来投」概率加成（百分点） */
  function recruitBonus(g, cityId) { return cityMods(g, cityId).recruit; }

  /* ---------------- 军队修正（被动，随军官生效） ---------------- */
  function armyBonus(g, army) {
    var b = { attack: 0, def: 0, mov: 0 };
    if (!army) return b;
    M.ministersOf(g, army.ownerId).forEach(function (pid) {
      var p = g.people[pid];
      list(p).forEach(function (e) {
        if (e.o !== 'add' || e.m !== 'passive' && e.m !== 'turn') return;
        if (e.k !== 'attack' && e.k !== 'def' && e.k !== 'mov') return;
        if (!inService(g, p)) return;
        if (e.s === 'army' || e.s === 'allArmies') {
          if (e.r === 'ruler' && !isLeader(g, p)) return;
          if (e.s === 'army' && servedArmy(g, p) !== army.id) return;
          b[e.k] += e.v;
        }
      });
    });
    return b;
  }

  /* 军队实际战力（基础值 + 随军名臣加成） */
  function armyStats(g, army) {
    var b = armyBonus(g, army);
    return {
      attack: army.attack + b.attack,
      defense: army.defense + b.def,
      movability: army.movability + b.mov,
      bonusAttack: b.attack, bonusDefense: b.def, bonusMovability: b.mov
    };
  }

  /* ---------------- 一次性效果 ---------------- */
  /* 全局臣子增益（如周武王「所有臣子武力值 +3」）：即刻施加，并延续给此后招募者 */
  function grantGlobal(g, p, e, key) {
    var fac = g.factions[p.ownerId];
    fac.fxGlobal = fac.fxGlobal || {};
    fac.fxGlobal[e.k] = (fac.fxGlobal[e.k] || 0) + e.v;
    p.fxGranted = p.fxGranted || {};
    p.fxGranted[key] = true;
    M.ministersOf(g, p.ownerId).forEach(function (pid) {
      var q = g.people[pid];
      q[e.k] = (q[e.k] || 0) + e.v;
      q.fxBuffs = q.fxBuffs || {};
      q.fxBuffs[e.k] = (q.fxBuffs[e.k] || 0) + e.v;
    });
  }

  function revokeGlobal(g, p, e, key) {
    var fac = g.factions[p.ownerId];
    if (fac && fac.fxGlobal) fac.fxGlobal[e.k] = Math.max(0, (fac.fxGlobal[e.k] || 0) - e.v);
    M.ministersOf(g, p.ownerId).forEach(function (pid) {
      var q = g.people[pid];
      if (!q.fxBuffs) return;
      q[e.k] = Math.max(1, (q[e.k] || 0) - e.v);
      q.fxBuffs[e.k] = Math.max(0, (q.fxBuffs[e.k] || 0) - e.v);
    });
    if (p.fxGranted) delete p.fxGranted[key];
  }

  /* 新招募者继承势力的全局增益 */
  function onJoin(g, person) {
    var fac = g.factions[person.ownerId];
    if (!fac || !fac.fxGlobal) return;
    person.fxBuffs = person.fxBuffs || {};
    Object.keys(fac.fxGlobal).forEach(function (k) {
      var v = fac.fxGlobal[k];
      if (!v) return;
      person[k] = (person[k] || 0) + v;
      person.fxBuffs[k] = (person.fxBuffs[k] || 0) + v;
    });
  }

  /* 一次性数值/倍率效果：就任时立即结算 */
  function applyOnce(g, p) {
    var isPlayer = p.ownerId === g.playerFactionId;
    list(p).forEach(function (e, idx) {
      if (e.m !== 'once' || e.o !== 'mul' && e.o !== 'add') {
        if (!(e.m === 'passive' && e.s === 'allMinisters' && e.o === 'add')) return;
      }
      var key = idx + ':' + e.k;
      if (e.m === 'passive' && e.s === 'allMinisters') {
        if (!(p.fxGranted && p.fxGranted[key])) {
          grantGlobal(g, p, e, key);
          if (isPlayer) M.pushLog(g, '【名臣】' + p.name + '（' + (p.ability || '特殊功能') + '）令麾下臣子' + statLabel(e.k) + ' +' + e.v + '。');
        }
        return;
      }
      if (e.m !== 'once') return;
      if (p.fxOnce && p.fxOnce[key]) return;
      // 需要作用对象：城市（所任职/allCities）或军队
      if (e.s === 'allCities' || e.s === 'city' || e.s === 'randomCity') {
        if (e.r === 'minister' && !servedCity(g, p)) return;   // 尚未就任，暂不结算
        var cities = e.s === 'allCities'
          ? M.citiesOf(g, p.ownerId)
          : (servedCity(g, p) ? [servedCity(g, p)] : []);
        if (!cities.length) return;
        var total = 0;
        cities.forEach(function (cid) {
          var c = g.cities[cid];
          if (e.o === 'mul' && e.k === 'money') {
            var gain = (e.v - 1) * G.rules.cityIncome(c);
            g.factions[p.ownerId].money += gain;
            c.moneyBonus = (c.moneyBonus || 0) + gain;
            total += gain;
          } else if (e.o === 'mul' && e.k === 'food') {
            var fgain = (e.v - 1) * G.rules.foodGrowth(c, M.person(g, c.governorId));
            c.food += fgain;
            total += fgain;
          } else if (e.o === 'add' && e.k === 'solidity') {
            c.solidity = U.clamp(c.solidity + e.v, 0, C.CITY.SOLIDITY_MAX);
          } else if (e.o === 'add' && e.k === 'supply') {
            c.supply = U.clamp(c.supply + e.v, 0, C.CITY.SUPPLY_MAX);
          } else if (e.o === 'add' && e.k === 'defense') {
            c.defense = U.clamp(c.defense + e.v, 0, C.CITY.DEFENSE_MAX);
          }
        });
        p.fxOnce = p.fxOnce || {};
        p.fxOnce[key] = true;
        if (isPlayer && total) {
          M.pushLog(g, '【名臣】' + p.name + '（' + (p.ability || '特殊功能') + '）就任，' +
            (total > 0 ? '立即带来 ' + U.fmtMoney(total) + ' 金钱' : '立即损失 ' + U.fmtMoney(-total) + ' 金钱') + '。');
        }
      }
    });
  }

  /* ---------------- 状态刷新：激活/失效/一次性结算 ---------------- */
  function refresh(g) {
    if (!g || !g.factions) return;
    Object.keys(g.factions).forEach(function (fid) {
      M.ministersOf(g, fid).forEach(function (pid) {
        var p = g.people[pid];
        if (!list(p).length) return;
        if (!inService(g, p)) return;
        applyOnce(g, p);
      });
    });
    // 失效：被解聘 / 死亡 / 易主者，撤销其全局增益
    Object.keys(g.people).forEach(function (pid) {
      var p = g.people[pid];
      if (!p.fxGranted) return;
      if (inService(g, p)) return;
      Object.keys(p.fxGranted).forEach(function (key) {
        var idx = parseInt(key.split(':')[0], 10);
        var e = list(p)[idx];
        if (e) revokeGlobal(g, p, e, key);
      });
    });
  }

  /* ---------------- 每回合结算（随机类效果） ---------------- */
  function turnPass(g) {
    var pf = g.factions[g.playerFactionId];
    Object.keys(g.factions).forEach(function (fid) {
      var fac = g.factions[fid];
      M.ministersOf(g, fid).forEach(function (pid) {
        var p = g.people[pid];
        list(p).forEach(function (e) {
          if (e.m !== 'turn' || e.o !== 'chance') return;
          if (!inService(g, p)) return;
          var isRuler = isLeader(g, p);
          if (e.r === 'ruler' && !isRuler) return;
          var targetCity = null;
          if (e.s === 'randomCity') {
            var cities = M.citiesOf(g, fid);
            if (!cities.length) return;
            targetCity = cities[U.int(0, cities.length - 1)];
          } else if (e.s === 'city') {
            targetCity = servedCity(g, p);
            if (!targetCity) return;
          }
          if (!targetCity) return;
          if (!U.chancePct(e.p)) return;
          var c = g.cities[targetCity];
          if (e.k === 'solidity') {
            var before = c.solidity;
            c.solidity = U.clamp(c.solidity + e.v, 0, C.CITY.SOLIDITY_MAX);
            if (fac.isPlayer && before !== c.solidity) {
              M.pushLog(g, '【名臣】' + p.name + '（' + (p.ability || '特殊功能') + '）令' +
                G.data.cityName(targetCity) + '民心 ' + (e.v > 0 ? '+' : '') + e.v + '。');
            }
          }
        });
      });
    });
    // 随机一名臣子能力提升
    M.ministersOf(g, pf.id).forEach(function (pid) {
      var p = g.people[pid];
      list(p).forEach(function (e) {
        if (e.m !== 'turn' || e.o !== 'add' || e.s !== 'randomMinister') return;
        if (!inService(g, p)) return;
        if (e.r === 'ruler' && !isLeader(g, p)) return;
        var ms = M.ministersOf(g, p.ownerId);
        if (!ms.length) return;
        var target = g.people[ms[U.int(0, ms.length - 1)]];
        if (!target || target === p) return;
        target[e.k] = (target[e.k] || 0) + e.v;
        if (e.k === 'art') target.art += 0;   // 便于阅读：直接改上面的键
        M.pushLog(g, '【名臣】' + p.name + '（' + (p.ability || '特殊功能') + '）提携' + target.name +
          '，' + statLabel(e.k) + ' +' + e.v + '。');
      });
    });
  }

  /* ---------------- 文案 ---------------- */
  var STAT_LABEL = {
    solidity: '民心', supply: '物产', defense: '防御', money: '金钱收益', food: '粮食收益',
    pop: '人口增长', attack: '进攻', def: '防守', mov: '机动', martial: '武力值',
    art: '文艺智力值', morality: '道德值', recruit: '历史人物投奔概率', rebel: '叛乱概率'
  };
  function statLabel(k) { return STAT_LABEL[k] || k; }

  var SCOPE_LABEL = {
    allCities: '所有城市', city: '所任职城市', army: '所在军队', allArmies: '所有军队',
    allMinisters: '所有臣子', randomCity: '随机一座城市', randomMinister: '随机一名臣子'
  };
  var ROLE_LABEL = { ruler: '作为君主时', minister: '作为臣子时', any: '' };

  /* 把一条效果渲染成中文说明，例如
     【君主】每回合：所有城市民心 +1
     【臣子】每回合：所任职城市民心 +4
     【在朝】随任职生效：历史人物投奔概率 +5%
     【君主】每回合：50% 概率 随机一座城市民心 +3  */
  function describeEffect(e) {
    var role = e.r === 'ruler' ? '君主' : (e.r === 'minister' ? '臣子' : '在朝');
    var scope = SCOPE_LABEL[e.s] || '';
    var stat = statLabel[e.k] || STAT_LABEL[e.k] || e.k;
    var pct = (e.k === 'recruit' || e.k === 'rebel') ? '%' : '';
    var when, body;
    if (e.o === 'chance') {
      when = '每回合';
      body = e.p + '% 概率 ' + scope + stat + (e.v >= 0 ? ' +' : ' ') + e.v;
    } else if (e.o === 'mul') {
      body = scope + stat + ' ×' + e.v;
      when = e.m === 'turn' ? '每回合' : '就任时立即';
    } else {
      body = scope + stat + (e.v >= 0 ? ' +' : ' ') + e.v + pct;
      when = e.m === 'turn' ? '每回合'
        : (e.m === 'passive'
          ? (e.k === 'recruit' || e.k === 'pop' ? '随任职生效' : '随军/在朝生效')
          : '就任时立即');
    }
    return '【' + role + '】' + when + '：' + body;
  }

  function describeList(p) {
    var out = [];
    list(p).forEach(function (e, i) {
      out.push({ key: i, text: describeEffect(e) });
    });
    return out;
  }

  /* 该臣子特殊功能当前是否生效 + 原因 */
  function status(g, p) {
    if (!list(p).length) return { has: false, active: false, reason: '' };
    if (p.dismissed) return { has: true, active: false, reason: '已被解聘，特殊功能失效' };
    if (!p.alive) return { has: true, active: false, reason: '已不在世，特殊功能失效' };
    if (!g.factions[p.ownerId]) return { has: true, active: false, reason: '不在任何势力中，特殊功能失效' };
    var ruler = isLeader(g, p), served = servedCity(g, p);
    if (ruler) return { has: true, active: true, reason: '正作为君主，全国范围内生效' };
    if (served) {
      var army = servedArmy(g, p);
      var isCityPost = g.cities[served].governorId === p.id || g.cities[served].assistantIds.indexOf(p.id) >= 0;
      return { has: true, active: true, reason: '现任' + G.data.cityName(served) + (isCityPost ? '官职' : (army ? '军中职务' : '职')) + '，特殊功能生效中' };
    }
    var anyGlobal = list(p).some(function (e) { return e.s === 'allCities' || e.s === 'allArmies' || e.s === 'allMinisters'; });
    if (anyGlobal) return { has: true, active: true, reason: '在朝中，全国类效果生效中' };
    return { has: true, active: false, reason: '赋闲中：需出任官职或随军才能生效' };
  }

  return {
    STAT_LABEL: STAT_LABEL, SCOPE_LABEL: SCOPE_LABEL,
    list: list, inService: inService, isLeader: isLeader, servedCity: servedCity, servedArmy: servedArmy,
    cityMods: cityMods, popMul: popMul, recruitBonus: recruitBonus,
    armyBonus: armyBonus, armyStats: armyStats,
    applyOnce: applyOnce, onJoin: onJoin, refresh: refresh, turnPass: turnPass,
    describeEffect: describeEffect, describeList: describeList, status: status, statLabel: statLabel
  };
})();
