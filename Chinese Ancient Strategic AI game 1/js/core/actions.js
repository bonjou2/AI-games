/* 玩家与 AI 共用的功能实现：征兵/求贤/征税/建设/任免/分兵/调遣/赏赐 */
var G = (window.G = window.G || {});

G.actions = (function () {
  var C = G.CFG, U = G.util, M = G.model, R = G.rules;

  function fail(msg) { return { ok: false, msg: msg }; }
  function done(extra) { var o = { ok: true }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }

  function isFree(key) { return C.TURN.FREE_ACTIONS.indexOf(key) >= 0; }

  /* 精力消耗：玩家势力受限，AI 不受限 */
  function useEnergy(g, faction, key) {
    if (!faction.isPlayer || isFree(key)) return true;
    if (g.energy <= 0) return false;
    g.energy -= 1;
    return true;
  }

  function ensureEnergy(g, faction, key) {
    if (!faction.isPlayer || isFree(key)) return true;
    if (g.energy <= 0) return false;
    return true;
  }

  /* ---------------- 征兵 ---------------- */
  function maxRecruit(g, cityId) {
    var c = M.city(g, cityId);
    return Math.floor(c.population * C.CITY.RECRUIT_POP_RATIO);
  }

  function recruit(g, fac, cityId, count, armyId) {
    var c = M.city(g, cityId);
    if (!c || c.ownerId !== fac.id) return fail('并非我方城市');
    count = Math.floor(count);
    if (!(count > 0)) return fail('征兵数量必须大于 0');
    var cap = maxRecruit(g, cityId);
    if (count > cap) return fail('单次征兵不能超过人口的 10%（上限 ' + cap + ' 人）');
    if (c.population - count < 0) return fail('人口不足');
    var a = null;
    if (armyId) {
      a = M.army(g, armyId);
      if (!a || a.ownerId !== fac.id || a.cityId !== cityId) return fail('目标驻军无效');
    } else {
      if (c.armies.length >= C.CITY.ARMY_SLOTS) return fail('该城驻军已满（最多 ' + C.CITY.ARMY_SLOTS + ' 支）');
      a = M.createArmy(g, fac, cityId, 0);
    }
    if (!ensureEnergy(g, fac, 'recruit')) return fail('精力不足');
    useEnergy(g, fac, 'recruit');
    a.soldiers += count;
    c.population = Math.max(0, c.population - count);
    c.solidity = Math.max(0, c.solidity - C.CITY.RECRUIT_SOLIDITY_COST);
    if (fac.isPlayer) g.stats.recruitCount = (g.stats.recruitCount || 0) + count;
    M.pushLog(g, fac.name + '在' + G.data.cityName(cityId) + '征兵 ' + count + ' 人，民心 -' + C.CITY.RECRUIT_SOLIDITY_COST + '。');
    return done({ armyId: a.id, count: count });
  }

  /* ---------------- 求贤 ---------------- */
  function seekTalent(g, fac, cityId) {
    var c = M.city(g, cityId);
    if (!c || c.ownerId !== fac.id) return fail('并非我方城市');
    if (!ensureEnergy(g, fac, 'seek')) return fail('精力不足');
    useEnergy(g, fac, 'seek');

    var odds = R.recruitOdds(fac.fame);
    // 名臣特殊功能：提高该城历史人物来投的比例
    var bonus = G.fx ? G.fx.recruitBonus(g, cityId) : 0;
    if (bonus) {
      var lowN = odds.histLow * (1 + bonus / 100);
      var highN = odds.histHigh * (1 + bonus / 100);
      var sum = lowN + highN + odds.fictional;
      odds = { fictional: odds.fictional * 100 / sum, histLow: lowN * 100 / sum, histHigh: highN * 100 / sum };
    }
    var roll = U.next() * 100;
    var category;
    if (roll < odds.fictional) category = 'fictional';
    else if (roll < odds.fictional + odds.histLow) category = 'histLow';
    else category = 'histHigh';

    var p = null;
    if (category !== 'fictional') {
      var pool = M.buildCityPools()[cityId] || [];
      var avail = pool.filter(function (f) {
        if (g.usedFigures[f.id] || g.deadFigures[f.id]) return false;
        return category === 'histHigh' ? f.overall >= C.FAME.HIGH_ABILITY : f.overall < C.FAME.HIGH_ABILITY;
      });
      if (avail.length) {
        var fig = U.pick(avail);
        p = M.makePersonFromFigure(fig);
        g.usedFigures[fig.id] = p.id;
      }
    }
    var fellBack = false;
    if (!p) { p = M.makeFictionalPerson(g); if (category !== 'fictional') fellBack = true; }
    p.ownerId = fac.id;
    g.people[p.id] = p;
    if (G.fx) { G.fx.onJoin(g, p); G.fx.refresh(g); }
    if (fac.isPlayer) g.stats.seekCount = (g.stats.seekCount || 0) + 1;
    var quote = G.data.quote('talent', { name: p.name, state: fac.name });
    M.pushLog(g, fac.name + '在' + G.data.cityName(cityId) + '求贤，' +
      (p.fictional ? '得布衣' : '得名士') + p.name + '（综合 ' + p.overall + '）。' +
      (fellBack ? '（本城历史人物已尽，改为布衣来投）' : ''));
    if (quote) M.pushLog(g, quote);
    return done({ personId: p.id, person: p, category: category, quote: quote });
  }

  /* 慕名投奔（名气 > 80 时每回合 1% 概率） */
  function fameDefection(g, fac, cityId) {
    var pool = M.buildCityPools()[cityId] || [];
    var avail = pool.filter(function (f) { return !g.usedFigures[f.id] && !g.deadFigures[f.id]; });
    var p = avail.length ? M.makePersonFromFigure(U.pick(avail)) : M.makeFictionalPerson(g);
    if (p.figureId) g.usedFigures[p.figureId] = p.id;
    p.ownerId = fac.id;
    g.people[p.id] = p;
    if (G.fx) { G.fx.onJoin(g, p); G.fx.refresh(g); }
    M.pushLog(g, '慕名投奔：' + p.name + '（综合 ' + p.overall + '）投效' + fac.name + '。');
    if (fac.isPlayer) M.pushLog(g, G.data.quote('defection', { name: p.name, state: fac.name }));
    return p;
  }

  /* ---------------- 征税 ---------------- */
  function setTax(g, fac, cityId, tax) {
    var c = M.city(g, cityId);
    if (!c || c.ownerId !== fac.id) return fail('并非我方城市');
    tax = Math.round(tax);
    if (tax < C.CITY.TAX_MIN || tax > C.CITY.TAX_MAX) return fail('税率范围 ' + C.CITY.TAX_MIN + '~' + C.CITY.TAX_MAX);
    c.tax = tax;
    return done();
  }

  /* ---------------- 建设 ---------------- */
  function build(g, fac, cityId) {
    var c = M.city(g, cityId);
    if (!c || c.ownerId !== fac.id) return fail('并非我方城市');
    var gov = M.person(g, c.governorId);
    var ass = c.assistantIds.map(function (id) { return M.person(g, id); });
    var cost = R.buildCost(gov, ass);
    if (fac.money < cost) return fail('金钱不足，需要 ' + U.fmt(cost));
    if (!ensureEnergy(g, fac, 'build')) return fail('精力不足');
    useEnergy(g, fac, 'build');
    fac.money -= cost;
    if (fac.isPlayer) g.stats.buildCount = (g.stats.buildCount || 0) + 1;
    c.solidity = Math.min(C.CITY.SOLIDITY_MAX, c.solidity + C.CITY.BUILD_GAIN);
    c.supply = Math.min(C.CITY.SUPPLY_MAX, c.supply + C.CITY.BUILD_GAIN);
    c.defense = Math.min(C.CITY.DEFENSE_MAX, c.defense + C.CITY.BUILD_GAIN);
    M.pushLog(g, fac.name + '建设' + G.data.cityName(cityId) + '，花费 ' + U.fmt(cost) +
      '，民心/物产/防御 +' + C.CITY.BUILD_GAIN + '。');
    return done({ cost: cost });
  }

  /* ---------------- 任免 ---------------- */
  function clearPost(g, pid) {
    Object.keys(g.cities).forEach(function (cid) {
      var c = g.cities[cid];
      if (c.governorId === pid) c.governorId = null;
      c.assistantIds = c.assistantIds.map(function (x) { return x === pid ? null : x; });
    });
    Object.keys(g.armies).forEach(function (aid) {
      var a = g.armies[aid];
      if (a.commanderId === pid) a.commanderId = null;
      if (a.strategistId === pid) a.strategistId = null;
      if (a.secretaryId === pid) a.secretaryId = null;
      if (a.simaId === pid) a.simaId = null;
      a.deputyIds = (a.deputyIds || []).filter(function (x) { return x !== pid; });
    });
  }

  function appointCity(g, fac, cityId, role, pid, index) {
    var c = M.city(g, cityId);
    if (!c || c.ownerId !== fac.id) return fail('并非我方城市');
    if (pid) {
      var p = M.person(g, pid);
      if (!p || p.ownerId !== fac.id || !p.alive) return fail('该臣子不属于我方');
      clearPost(g, pid);
    }
    if (role === 'governor') {
      c.governorId = pid || null;
    } else if (role === 'assistant') {
      var i = index === 1 ? 1 : 0;
      c.assistantIds[i] = pid || null;   // 主簿亦可免职
    } else return fail('未知官职');
    if (G.fx) G.fx.refresh(g);   // 就任/免职后立即结算「立刻生效」类特殊功能
    return done();
  }

  /* 免职：解除某臣子的全部官职（城池与军队），其特殊功能随之失效 */
  function releasePost(g, fac, pid) {
    var p = M.person(g, pid);
    if (!p) return fail('人物不存在');
    if (!p.alive || p.dismissed) return fail('该臣子已不在职');
    if (p.ownerId !== fac.id) return fail('该臣子不属于我方');
    if (p.id === fac.leaderId) return fail('君主不可免职');
    var office = M.officeOf(g, p.id);
    if (office === '闲居') return fail('该臣子当前赋闲，无需免职');
    clearPost(g, p.id);
    if (G.fx) G.fx.refresh(g);
    M.pushLog(g, fac.name + '免去' + p.name + '的「' + office + '」之职。');
    return done({ office: office });
  }

  function appointArmy(g, fac, armyId, slot, pid, index) {
    var a = M.army(g, armyId);
    if (!a || a.ownerId !== fac.id) return fail('并非我方军队');
    if (pid) {
      var p = M.person(g, pid);
      if (!p || p.ownerId !== fac.id || !p.alive) return fail('该臣子不属于我方');
      clearPost(g, pid);
    }
    // 各军职均可免职（空缺），也可改任他人
    if (slot === 'commander') a.commanderId = pid || null;
    else if (slot === 'strategist') a.strategistId = pid || null;
    else if (slot === 'secretary') a.secretaryId = pid || null;
    else if (slot === 'sima') a.simaId = pid || null;
    else if (slot === 'deputy') {
      var i = index | 0;
      if (pid) {
        if (a.deputyIds.length >= C.ARMY.DEPUTY_MAX && !a.deputyIds[i]) return fail('副将已满');
        a.deputyIds[i] = pid;
        a.deputyIds = a.deputyIds.filter(function (x, k) { return x || k < a.deputyIds.length; });
      } else {
        a.deputyIds.splice(i, 1);
      }
    } else return fail('未知军职');
    if (G.fx) G.fx.refresh(g);
    return done();
  }

  /* 军队命名 */
  function renameArmy(g, fac, armyId, name) {
    var a = M.army(g, armyId);
    if (!a || a.ownerId !== fac.id) return fail('并非我方军队');
    name = String(name === undefined || name === null ? '' : name).trim();
    if (name.length > C.ARMY.NAME_MAX) return fail('军名最长 ' + C.ARMY.NAME_MAX + ' 字');
    a.name = name;
    M.pushLog(g, name
      ? fac.name + '所部' + G.data.cityName(a.cityId) + '驻军定名「' + name + '」。'
      : fac.name + '取消了' + G.data.cityName(a.cityId) + '驻军的军名。');
    return done({ name: name });
  }

  /* ---------------- 分兵 ---------------- */
  function splitArmy(g, fac, armyId, soldiers, commanderId, strategistId) {
    var a = M.army(g, armyId);
    if (!a || a.ownerId !== fac.id) return fail('并非我方军队');
    if (!(a.deputyIds || []).length) return fail('该军没有副将，无法分兵');
    soldiers = Math.floor(soldiers);
    if (!(soldiers > 0)) return fail('分兵数量必须大于 0');
    if (soldiers >= a.soldiers) return fail('分兵后原军须保留至少 1 名士兵');
    var c = M.city(g, a.cityId);
    if (c.armies.length >= C.CITY.ARMY_SLOTS) return fail('该城驻军已满，无法新建军队');
    var pool = a.deputyIds.concat([a.simaId]).filter(Boolean);
    if (pool.indexOf(commanderId) < 0) return fail('新军主帅须由原军副将或司马出任');
    if (commanderId === strategistId) return fail('主帅与军师不可为同一人');
    if (strategistId && pool.indexOf(strategistId) < 0) return fail('新军军师须由原军副将或司马出任');
    if (!ensureEnergy(g, fac, 'split')) return fail('精力不足');
    useEnergy(g, fac, 'split');

    var na = M.createArmy(g, fac, a.cityId, soldiers);
    if (!na) return fail('无法新建军队');
    a.soldiers -= soldiers;
    na.commanderId = commanderId;
    na.strategistId = strategistId || null;
    // 从原军移除已被新军带走的军官
    a.deputyIds = a.deputyIds.filter(function (x) { return x !== commanderId && x !== strategistId; });
    if (a.simaId === commanderId || a.simaId === strategistId) a.simaId = null;
    na.attack = a.attack; na.defense = a.defense; na.movability = a.movability;
    na.moved = a.moved;
    M.pushLog(g, fac.name + '分兵：' + G.data.cityName(a.cityId) + '新立一军，士兵 ' + soldiers + '。');
    return done({ armyId: na.id });
  }

  /* ---------------- 调遣 ---------------- */
  function moveTargets(g, armyId) {
    var a = M.army(g, armyId);
    if (!a) return [];
    var w = M.buildWorld();
    return Object.keys(w.adj[a.cityId] || {}).map(function (cid) {
      var c = g.cities[cid];
      return { cityId: cid, name: G.data.cityName(cid), km: Math.round(w.adj[a.cityId][cid]), hostile: c.ownerId !== a.ownerId, owner: g.factions[c.ownerId] };
    }).sort(function (x, y) { return x.km - y.km; });
  }

  function canMove(g, fac, armyId) {
    var a = M.army(g, armyId);
    if (!a || a.ownerId !== fac.id) return fail('并非我方军队');
    if (a.moved) return fail('本回合该军已经移动过');
    if (!a.soldiers && a.soldiers <= 0) return fail('该军已无士兵');
    return done();
  }

  /* 返回 {ok, battle?}：目标为敌城时进入战争流程 */
  function moveArmy(g, fac, armyId, targetCityId, foodAmount) {
    var chk = canMove(g, fac, armyId);
    if (!chk.ok) return chk;
    var a = M.army(g, armyId);
    var w = M.buildWorld();
    if (!w.adj[a.cityId] || !(targetCityId in w.adj[a.cityId])) return fail('目标城市不相邻，每回合只能移动一个距离');
    if (!ensureEnergy(g, fac, 'move')) return fail('精力不足');
    var from = M.city(g, a.cityId), to = M.city(g, targetCityId);
    foodAmount = Math.floor(foodAmount || 0);
    if (foodAmount < 0) foodAmount = 0;
    if (foodAmount > from.food) foodAmount = Math.floor(from.food);

    if (to.ownerId === fac.id) {
      useEnergy(g, fac, 'move');
      from.armies = from.armies.filter(function (x) { return x !== a.id; });
      a.cityId = targetCityId;
      to.armies.push(a.id);
      from.food -= foodAmount;
      to.food += foodAmount;
      a.moved = true;
      M.pushLog(g, fac.name + '军队自' + G.data.cityName(from.id) + '调遣至' + G.data.cityName(targetCityId) +
        (foodAmount ? '，携带粮食 ' + U.fmt(foodAmount) : '') + '。');
      return done({ moved: true });
    }
    // 敌城 -> 战争
    if (!M.officersOfArmy(g, a).length) {
      return fail('该军没有主帅与军师，无法出征（请先在军队界面任免将领）');
    }
    useEnergy(g, fac, 'move');
    if (G.diplo) G.diplo.noteAttack(g, fac.id, to.ownerId);   // 进攻一次某势力城市：关系 -5
    from.food -= foodAmount;
    a.carriedFood = foodAmount;
    var battle = G.battle.create(g, fac, a, targetCityId);
    g.pendingBattle = battle;
    M.pushLog(g, fac.name + '军队自' + G.data.cityName(from.id) + '进攻' + G.data.cityName(targetCityId) + '，战争爆发。');
    return done({ battle: battle });
  }

  /* ---------------- 赏赐 ---------------- */
  function reward(g, fac, pid) {
    var p = M.person(g, pid);
    if (!p || p.ownerId !== fac.id) return fail('该臣子不属于我方');
    if (p.salary >= C.MINISTER.SALARY_MAX) return fail('俸禄已达上限 ' + C.MINISTER.SALARY_MAX);
    p.salary = Math.min(C.MINISTER.SALARY_MAX, p.salary + C.MINISTER.SALARY_REWARD_STEP);
    if (fac.isPlayer) g.stats.rewardCount = (g.stats.rewardCount || 0) + 1;
    var gained = [];
    var allowed = R.salaryBonusCount(p.salary);
    while (p.bonusCount < allowed && p.bonusCount < C.MINISTER.BONUS_MAX) {
      var keys = ['martial', 'strategy', 'art', 'morality'];
      var k = U.pick(keys);
      p[k] += 1;
      p.bonusCount += 1;
      gained.push({ key: k, value: p[k] });
    }
    M.pushLog(g, fac.name + '赏赐' + p.name + '，俸禄升至 ' + p.salary + '。' +
      (gained.length ? '能力提升：' + gained.map(function (x) { return G.actions.STAT_LABEL[x.key] + '+1（' + x.value + '）'; }).join('、') : ''));
    return done({ salary: p.salary, gained: gained });
  }

  var STAT_LABEL = { martial: '武力', strategy: '谋略', art: '文艺智力', morality: '道德', overall: '综合能力' };

  /* ---------------- 解聘 ---------------- */
  /* 赋闲（未担任任何官职）的臣子可被解聘：此后本局不再出现，也不再消耗俸禄。
     解聘是行政事务，与任免同为不耗精力的操作。 */
  function dismissMinister(g, fac, pid) {
    var p = M.person(g, pid);
    if (!p) return fail('人物不存在');
    if (p.dismissed) return fail('该臣子已被解聘');
    if (!p.alive) return fail('该臣子已不在世');
    if (p.ownerId !== fac.id) return fail('该臣子不属于我方');
    if (p.id === fac.leaderId) return fail('君主不可解聘');
    var office = M.officeOf(g, p.id);
    if (office !== '闲居') return fail('该臣子现任「' + office + '」，请先免职再解聘');

    p.alive = false;
    p.dismissed = true;
    p.ownerId = null;
    if (p.figureId) g.deadFigures[p.figureId] = true;   // 本局不再出现（求贤/投奔都不会再遇到）
    M.pushLog(g, fac.name + '解聘' + p.name + '，' + p.name + '自此归隐，不复出仕。（不再消耗俸禄）');
    return done({ person: p });
  }

  /* 赋闲臣子列表（可解聘者） */
  function idleMinisters(g, fac) {
    return M.ministersOf(g, fac.id)
      .map(function (pid) { return g.people[pid]; })
      .filter(function (p) { return p && p.alive && !p.dismissed && p.id !== fac.leaderId && M.officeOf(g, p.id) === '闲居'; });
  }

  /* 招募一名历史人物（供新游戏等使用） */
  function addHistoricalPerson(g, fac, figure) {
    if (g.usedFigures[figure.id] || g.deadFigures[figure.id]) return null;
    var p = M.makePersonFromFigure(figure);
    p.ownerId = fac.id;
    g.people[p.id] = p;
    g.usedFigures[figure.id] = p.id;
    return p;
  }

  return {
    STAT_LABEL: STAT_LABEL,
    recruit: recruit, maxRecruit: maxRecruit,
    seekTalent: seekTalent, fameDefection: fameDefection,
    setTax: setTax, build: build,
    appointCity: appointCity, appointArmy: appointArmy, clearPost: clearPost, releasePost: releasePost,
    renameArmy: renameArmy,
    splitArmy: splitArmy, moveArmy: moveArmy, moveTargets: moveTargets, canMove: canMove,
    reward: reward, addHistoricalPerson: addHistoricalPerson,
    dismissMinister: dismissMinister, idleMinisters: idleMinisters,
    isFree: isFree
  };
})();
