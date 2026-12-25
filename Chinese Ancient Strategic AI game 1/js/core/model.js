/* 世界模型：势力、城市、军队、臣子的创建与查询 */
var G = (window.G = window.G || {});

G.model = (function () {
  var C = G.CFG, U = G.util;

  var STATE_NAMES = ['魏', '蜀', '吴', '晋', '秦', '燕', '齐', '楚', '赵', '韩', '宋', '鲁', '越', '凉', '辽', '汉',
    '周', '郑', '卫', '陈', '蔡', '曹', '徐', '荆'];
  var COLORS = ['#b23a2e', '#2f6f8f', '#4a7c3f', '#8a6d1f', '#6b4a8a', '#a8571f', '#2f7f6f', '#8f2f5f',
    '#3f5d8f', '#7f6f2f', '#5f3f2f', '#2f8f4f', '#8f4f2f', '#4f2f8f', '#8f2f2f', '#2f4f6f'];

  /* 朝代 -> 国号（用于势力命名） */
  var DYNASTY_STATE = {
    '曹魏': '魏', '北魏': '魏', '东魏': '魏', '西魏': '魏', '蜀汉': '蜀', '成汉': '蜀', '前蜀': '蜀', '后蜀': '蜀',
    '东吴': '吴', '吴国': '吴', '吴越': '吴', '西汉': '汉', '东汉': '汉', '蜀汉x': '汉', '南汉': '汉', '后汉': '汉',
    '西晋': '晋', '东晋': '晋', '后晋': '晋', '晋国': '晋', '秦朝': '秦', '秦国': '秦', '前秦': '秦', '后秦': '秦', '西秦': '秦',
    '燕国': '燕', '后燕': '燕', '前燕': '燕', '南燕': '燕', '北燕': '燕', '齐国': '齐', '北齐': '齐', '南齐': '齐',
    '楚国': '楚', '战国·楚': '楚', '赵国': '赵', '韩国': '韩', '宋国': '宋', '南宋': '宋', '北宋': '宋', '刘宋': '宋',
    '鲁国': '鲁', '越国': '越', '南越': '越', '闽越': '越', '前凉': '凉', '后凉': '凉', '北凉': '凉', '南凉': '凉', '西凉': '凉',
    '辽朝': '辽', '金朝': '金', '西夏': '夏', '周朝': '周', '西周': '周', '东周': '周', '北周': '周', '后周': '周',
    '唐朝': '唐', '后唐': '唐', '南唐': '唐', '隋朝': '隋', '元朝': '元', '明朝': '明', '清朝': '清', '新朝': '新',
    '郑国': '郑', '卫国': '卫', '陈朝': '陈', '蔡国': '蔡', '曹国': '曹', '徐国': '徐', '大理': '理', '南诏': '诏'
  };

  var world = null;   // 静态：城市邻接、距离（所有局共用）

  function buildWorld() {
    if (world) return world;
    var list = G.data.CITIES;
    var adj = {}, dist = {};
    list.forEach(function (a) {
      adj[a.id] = {};
      dist[a.id] = {};
      list.forEach(function (b) {
        if (a.id === b.id) return;
        var d = U.haversine(a.lon, a.lat, b.lon, b.lat);
        dist[a.id][b.id] = d;
        if (d <= C.WORLD.NEIGHBOR_RADIUS_KM) adj[a.id][b.id] = d;
      });
    });
    // 用最小生成树保证全图连通
    var edges = [];
    for (var i = 0; i < list.length; i++) {
      for (var j = i + 1; j < list.length; j++) {
        edges.push([list[i].id, list[j].id, dist[list[i].id][list[j].id]]);
      }
    }
    edges.sort(function (x, y) { return x[2] - y[2]; });
    var parent = {};
    list.forEach(function (c) { parent[c.id] = c.id; });
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    edges.forEach(function (e) {
      var a = find(e[0]), b = find(e[1]);
      if (a !== b) {
        parent[a] = b;
        adj[e[0]][e[1]] = e[2];
        adj[e[1]][e[0]] = e[2];
      }
    });
    world = { adj: adj, dist: dist, byId: {} };
    list.forEach(function (c) { world.byId[c.id] = c; });
    return world;
  }

  /* ---------------- 人物 ---------------- */
  var personSeq = 0;

  function makePersonFromFigure(figure) {
    return {
      id: 'p' + (++personSeq),
      figureId: figure.id,
      name: figure.name,
      dynasty: figure.dynasty,
      life: figure.life || '',
      identity: figure.identity,
      overall: figure.overall,
      martial: figure.martial,
      strategy: figure.strategy,
      art: figure.art,
      morality: figure.morality,
      bio: figure.bio || '',
      ability: figure.ability || '',
      fx: figure.fx ? U.clone(figure.fx) : [],
      salary: C.MINISTER.SALARY_INIT,
      bonusCount: 0,
      ownerId: null,
      alive: true,
      dismissed: false,
      fictional: false
    };
  }

  /* 虚构人物：姓名与能力随机生成。传入 g 时会避开本局已出现过的姓名，避免同名混淆。 */
  function makeFictionalPerson(g) {
    var M = C.MINISTER;
    function stat() {
      return U.chance(M.FICTIONAL_LOW_CHANCE) ? U.int(10, M.FICTIONAL_STAT_LOW - 1) : U.int(M.FICTIONAL_STAT_LOW, M.FICTIONAL_STAT_MAX);
    }
    var name = G.data.randomFictionalName();
    if (g && g.people) {
      var taken = {};
      Object.keys(g.people).forEach(function (pid) { taken[g.people[pid].name] = 1; });
      for (var i = 0; i < 40 && taken[name]; i++) name = G.data.randomFictionalName();
    }
    var martial = stat(), strategy = stat(), art = stat(), morality = stat();
    return {
      id: 'p' + (++personSeq),
      figureId: null,
      name: name,
      dynasty: '当世',
      life: '',
      identity: '虚构',
      overall: Math.round((martial + strategy + art + morality) / 4),
      martial: martial, strategy: strategy, art: art, morality: morality,
      bio: '',
      ability: '',
      fx: [],
      salary: C.MINISTER.SALARY_INIT,
      bonusCount: 0,
      ownerId: null,
      alive: true,
      dismissed: false,
      fictional: true
    };
  }

  /* ---------------- 新游戏 ---------------- */
  function newGame(leaderFigureId, seed) {
    buildWorld();
    U.seed(seed || Math.floor(Math.random() * 1e9));
    personSeq = 0;

    var g = {
      version: 1,
      seed: seed,
      turn: 1,
      playerFactionId: 'f1',
      factions: {},
      cities: {},
      armies: {},
      people: {},
      usedFigures: {},
      deadFigures: {},
      log: [],
      energy: 0,
      achievements: {},
      stats: {
        battlesWon: 0, battlesLost: 0, citiesCaptured: 0, citiesLost: 0,
        seekCount: 0, buildCount: 0, recruitCount: 0, rewardCount: 0,
        defendWins: 0, captiveJoins: 0, rebelCaptures: 0, heirCount: 0
      },
      pendingBattle: null,
      relations: {},
      diploNotes: {}
    };

    var cities = U.clone(G.data.CITIES);
    var allCityIds = cities.map(function (c) { return c.id; });
    U.shuffle(allCityIds);

    // 玩家随机 1 城，其余分给 15 个 AI 势力
    var playerCityIds = allCityIds.slice(0, C.WORLD.PLAYER_START_CITIES);
    var rest = allCityIds.slice(C.WORLD.PLAYER_START_CITIES);

    // 君主候选：历史人物中的帝王/地方势力，综合能力较高者
    var leaders = G.data.FIGURES.filter(function (f) {
      return (f.identity === '皇帝' || f.identity === '地方势力') && f.overall >= 65;
    }).sort(function (a, b) { return b.overall - a.overall; });

    var playerLeader = null, i;
    for (i = 0; i < leaders.length; i++) { if (leaders[i].id === leaderFigureId) { playerLeader = leaders[i]; break; } }
    if (!playerLeader) playerLeader = leaders[0];

    var usedStates = {}, usedColors = 0;
    function takeStateName(dyn) {
      var s = DYNASTY_STATE[dyn];
      if (s && !usedStates[s]) { usedStates[s] = 1; return s; }
      for (var k = 0; k < STATE_NAMES.length; k++) {
        if (!usedStates[STATE_NAMES[k]]) { usedStates[STATE_NAMES[k]] = 1; return STATE_NAMES[k]; }
      }
      return '邦';
    }

    var leaderPool = leaders.slice(0, 400);
    U.shuffle(leaderPool);
    var f, idx = 0;

    // 玩家势力
    var pState = takeStateName(playerLeader.dynasty);
    var pf = {
      id: 'f1', name: pState, color: COLORS[usedColors++], leaderId: null,
      fame: C.FAME.INIT, money: C.MONEY.INIT, isPlayer: true,
      personality: { aggression: 0.5, taxBias: 0 }
    };
    g.factions[pf.id] = pf;
    var pLeader = makePersonFromFigure(playerLeader);
    pLeader.ownerId = pf.id;
    g.people[pLeader.id] = pLeader;
    g.usedFigures[playerLeader.id] = pLeader.id;
    pf.leaderId = pLeader.id;

    for (i = 0; i < C.WORLD.AI_FACTIONS; i++) {
      var aiLeaderFig = null;
      while (idx < leaderPool.length) {
        var cand = leaderPool[idx++];
        if (!g.usedFigures[cand.id]) { aiLeaderFig = cand; break; }
      }
      if (!aiLeaderFig) break;
      var fid = 'f' + (i + 2);
      var st = takeStateName(aiLeaderFig.dynasty);
      var fac = {
        id: fid, name: st, color: COLORS[usedColors++ % COLORS.length], leaderId: null,
        fame: C.FAME.INIT, money: C.MONEY.INIT, isPlayer: false,
        personality: {
          aggression: U.range(0.35, 0.85),
          taxBias: U.int(-4, 6)
        }
      };
      g.factions[fid] = fac;
      var lp = makePersonFromFigure(aiLeaderFig);
      lp.ownerId = fid;
      g.people[lp.id] = lp;
      g.usedFigures[aiLeaderFig.id] = lp.id;
      fac.leaderId = lp.id;
    }

    // 城市归属
    var cityMeta = {};
    cities.forEach(function (c) { cityMeta[c.id] = c; });
    g.cities = {};
    cities.forEach(function (c) {
      g.cities[c.id] = {
        id: c.id, ownerId: null, tax: C.CITY.TAX_INIT, solidity: C.CITY.SOLIDITY_INIT,
        food: C.CITY.FOOD_INIT, supply: c.supply, population: c.population, defense: c.defense,
        governorId: null, assistantIds: [null, null], armies: []
      };
    });

    playerCityIds.forEach(function (cid) { g.cities[cid].ownerId = pf.id; });

    var aiFactionIds = Object.keys(g.factions).filter(function (x) { return x !== pf.id; });
    var per = Math.floor(rest.length / aiFactionIds.length);
    var extra = rest.length - per * aiFactionIds.length;
    var cursor = 0;
    aiFactionIds.forEach(function (fid, k) {
      var n = per + (k < extra ? 1 : 0);
      for (var j = 0; j < n; j++) {
        g.cities[rest[cursor++]].ownerId = fid;
      }
    });

    // 势力初始臣子：优先从本势力城市可招募池中随机
    var pools = buildCityPools();
    function hireFor(faction, count, preferCityIds) {
      var hired = 0, guard = 0;
      while (hired < count && guard++ < 400) {
        var pool = [];
        (preferCityIds || []).forEach(function (cid) {
          (pools[cid] || []).forEach(function (f2) { if (!g.usedFigures[f2.id]) pool.push(f2); });
        });
        if (!pool.length) {
          G.data.FIGURES.forEach(function (f2) { if (!g.usedFigures[f2.id]) pool.push(f2); });
        }
        if (!pool.length) break;
        var fig = U.pick(pool);
        var p = makePersonFromFigure(fig);
        p.ownerId = faction.id;
        g.people[p.id] = p;
        g.usedFigures[fig.id] = p.id;
        hired++;
      }
      return hired;
    }

    Object.keys(g.factions).forEach(function (fid) {
      var fac = g.factions[fid];
      var owned = citiesOf(g, fid);
      var n = fac.isPlayer ? C.WORLD.PLAYER_START_MINISTERS : U.int(C.WORLD.AI_START_MINISTERS_MIN, C.WORLD.AI_START_MINISTERS_MAX);
      hireFor(fac, n, owned);
      // 初始军队：玩家 2 支；电脑势力每城 1 支，首城额外 1 支（便于形成攻势）
      var armyCount = fac.isPlayer ? C.WORLD.PLAYER_START_ARMIES : owned.length + 1;
      for (var a = 0; a < armyCount; a++) {
        var home = fac.isPlayer ? owned[a % owned.length] : owned[a];
        var soldiers = fac.isPlayer ? C.WORLD.PLAYER_START_SOLDIERS : C.WORLD.AI_START_SOLDIERS;
        createArmy(g, fac, home, soldiers);
      }
      // 按优先级把臣子安排到太守/主官/主簿等职位
      staffFaction(g, fac);
    });

    g.energy = G.engine ? G.engine.energyFor(g, pf.id) : Math.max(C.TURN.ENERGY_MIN, citiesOf(g, pf.id).length);
    if (G.diplo) G.diplo.initAll(g);
    if (G.fx) G.fx.refresh(g);
    pushLog(g, '第 1 回合：' + pf.name + '（' + pLeader.name + '）于 ' +
      citiesOf(g, pf.id).map(function (cid) { return G.data.cityName(cid); }).join('、') + ' 起兵。');
    return g;
  }

  /* 每座城市固定可招募的历史人物池：按人物表中的 city 字段 */
  var poolsCache = null;
  function buildCityPools() {
    if (poolsCache) return poolsCache;
    var pools = {};
    G.data.CITIES.forEach(function (c) { pools[c.id] = []; });
    G.data.FIGURES.forEach(function (f) {
      if (pools[f.city]) pools[f.city].push(f);
      else pools[G.data.CITIES[0].id].push(f);
    });
    Object.keys(pools).forEach(function (cid) {
      pools[cid].sort(function (a, b) { return b.overall - a.overall; });
    });
    poolsCache = pools;
    return pools;
  }

  /* ---------------- 查询 ---------------- */
  function city(g, id) { return g.cities[id]; }
  function army(g, id) { return g.armies[id]; }
  function faction(g, id) { return g.factions[id]; }
  function person(g, id) { return id ? g.people[id] || null : null; }

  function citiesOf(g, factionId) {
    return Object.keys(g.cities).filter(function (cid) { return g.cities[cid].ownerId === factionId; });
  }
  function armiesOf(g, factionId) {
    return Object.keys(g.armies).filter(function (aid) { return g.armies[aid].ownerId === factionId; });
  }
  function ministersOf(g, factionId) {
    return Object.keys(g.people).filter(function (pid) {
      return g.people[pid].ownerId === factionId && g.people[pid].alive;
    });
  }
  function armiesInCity(g, cityId) {
    return g.cities[cityId].armies.map(function (aid) { return g.armies[aid]; }).filter(Boolean);
  }
  function soldiersInCity(g, cityId) {
    return armiesInCity(g, cityId).reduce(function (s, a) { return s + a.soldiers; }, 0);
  }

  function officersOfArmy(g, a) {
    if (!a) return [];
    var list = [person(g, a.commanderId), person(g, a.strategistId)];
    (a.deputyIds || []).forEach(function (id) { list.push(person(g, id)); });
    list.push(person(g, a.secretaryId), person(g, a.simaId));
    return list.filter(function (p) { return p && p.alive; });
  }
  function allArmySlots(a) {
    if (!a) return [];
    return [{ key: 'commanderId', label: '主帅', max: 1 }, { key: 'strategistId', label: '军师', max: 1 },
      { key: 'deputyIds', label: '副将', max: C.ARMY.DEPUTY_MAX }, { key: 'secretaryId', label: '幕僚', max: 1 },
      { key: 'simaId', label: '司马', max: 1 }];
  }

  function officeOf(g, pid) {
    var p = person(g, pid);
    if (!p) return '';
    var self = this;
    var found = '';
    Object.keys(g.cities).forEach(function (cid) {
      if (found) return;
      var c = g.cities[cid];
      if (c.governorId === pid) found = G.data.cityName(cid) + '太守';
      else if (c.assistantIds.indexOf(pid) >= 0) found = G.data.cityName(cid) + '主簿';
    });
    if (found) return found;
    Object.keys(g.armies).forEach(function (aid) {
      if (found) return;
      var a = g.armies[aid];
      var where = G.data.cityName(a.cityId) + '驻军';
      if (a.commanderId === pid) found = where + '主帅';
      else if (a.strategistId === pid) found = where + '军师';
      else if ((a.deputyIds || []).indexOf(pid) >= 0) found = where + '副将';
      else if (a.secretaryId === pid) found = where + '幕僚';
      else if (a.simaId === pid) found = where + '司马';
    });
    if (found) return found;
    var f = faction(g, p.ownerId);
    if (f && f.leaderId === pid) return f.name + '君主';
    return '闲居';
  }

  function isBusy(g, pid) {
    return officeOf(g, pid) !== '闲居';
  }

  /* ---------------- 创建军队 ---------------- */
  function createArmy(g, fac, cityId, soldiers) {
    var c = g.cities[cityId];
    if (!c || c.armies.length >= C.CITY.ARMY_SLOTS) return null;
    var aid = U.uid('a');
    var a = {
      id: aid, name: '', ownerId: fac.id, cityId: cityId, soldiers: soldiers,
      attack: C.ARMY.ATTACK_INIT, defense: C.ARMY.DEFENSE_INIT, movability: C.ARMY.MOVABILITY_INIT,
      commanderId: null, strategistId: null, deputyIds: [], secretaryId: null, simaId: null,
      moved: false
    };
    g.armies[aid] = a;
    c.armies.push(aid);
    return a;
  }

  function disbandArmy(g, armyId) {
    var a = g.armies[armyId];
    if (!a) return;
    var c = g.cities[a.cityId];
    if (c) c.armies = c.armies.filter(function (x) { return x !== armyId; });
    delete g.armies[armyId];
  }

  /* 空闲臣子（person 对象，排除已有官职者）
     opts.includeLeader=true 时把君主也列入（供界面「御驾亲征」等主动任免使用）；
     自动任免时不含君主，以免君主被占去太守之类职位。 */
  function freeMinisters(g, fac, includeLeader) {
    return ministersOf(g, fac.id)
      .map(function (pid) { return g.people[pid]; })
      .filter(function (p) {
        if (!p) return false;
        if (!includeLeader && p.id === fac.leaderId) return false;
        return !isBusy(g, p.id);
      });
  }

  /* 自动任免：给城市安排太守与主簿（取能力最高者）
     opts.governor / opts.assistants 可分别关闭，便于开局按“太守 → 军队主官 → 主簿”的顺序分配 */
  function autoAppointCity(g, fac, c, opts) {
    opts = opts || {};
    var wantGov = opts.governor !== false;
    var wantAss = opts.assistants !== false;
    var free = freeMinisters(g, fac);
    free.sort(function (a, b) { return b.overall - a.overall; });
    if (wantGov && !c.governorId && free.length) {
      c.governorId = free.shift().id;
    }
    if (wantAss) {
      for (var i = 0; i < c.assistantIds.length; i++) {
        if (!c.assistantIds[i] && free.length) c.assistantIds[i] = free.shift().id;
      }
    }
  }

  /* 自动任免：给驻军安排主帅/军师/副将等（分轮次分配，保证各军都有主官） */
  function autoAppointArmies(g, fac, cityId) {
    var armies = armiesInCity(g, cityId).filter(function (a) { return a.ownerId === fac.id; });
    if (!armies.length) return;
    function free() {
      return freeMinisters(g, fac);
    }
    function takeBy(key) {
      var list = free();
      if (!list.length) return null;
      list.sort(function (x, y) { return y[key] - x[key]; });
      return list[0];
    }    armies.forEach(function (a) { if (!a.commanderId) { var c = takeBy('martial'); if (c) a.commanderId = c.id; } });
    armies.forEach(function (a) { if (!a.strategistId) { var c = takeBy('strategy'); if (c) a.strategistId = c.id; } });
    armies.forEach(function (a) {
      while (a.deputyIds.length < C.ARMY.DEPUTY_MAX) {
        var c = takeBy('overall');
        if (!c) break;
        a.deputyIds.push(c.id);
      }
    });
    armies.forEach(function (a) { if (!a.secretaryId) { var c = takeBy('art'); if (c) a.secretaryId = c.id; } });
    armies.forEach(function (a) { if (!a.simaId) { var c = takeBy('morality'); if (c) a.simaId = c.id; } });
  }

  /* 势力级自动任免：按“太守 → 军队主官 → 主簿 → 军师 → 副将/幕僚/司马”的优先级，
     让有限的臣子先覆盖关键职位，避免一个军把人才吃光。 */
  function staffFaction(g, fac) {
    var cities = citiesOf(g, fac.id);
    if (!cities.length) return;
    var armies = [];
    cities.forEach(function (cid) {
      armiesInCity(g, cid).forEach(function (a) { if (a.ownerId === fac.id) armies.push(a); });
    });
    function take(key) {
      var list = freeMinisters(g, fac);
      if (!list.length) return null;
      list.sort(function (x, y) { return y[key] - x[key]; });
      return list[0];
    }
    cities.forEach(function (cid) {
      var c = g.cities[cid];
      if (!c.governorId) { var p = take('overall'); if (p) c.governorId = p.id; }
    });
    armies.forEach(function (a) { if (!a.commanderId) { var p = take('martial'); if (p) a.commanderId = p.id; } });
    armies.forEach(function (a) { if (!a.strategistId) { var p = take('strategy'); if (p) a.strategistId = p.id; } });
    cities.forEach(function (cid) {
      var c = g.cities[cid];
      for (var i = 0; i < c.assistantIds.length; i++) {
        if (!c.assistantIds[i]) { var p = take('strategy'); if (p) c.assistantIds[i] = p.id; }
      }
    });
    armies.forEach(function (a) {
      while (a.deputyIds.length < C.ARMY.DEPUTY_MAX) {
        var p = take('overall');
        if (!p) break;
        a.deputyIds.push(p.id);
      }
    });
    armies.forEach(function (a) { if (!a.secretaryId) { var p = take('art'); if (p) a.secretaryId = p.id; } });
    armies.forEach(function (a) { if (!a.simaId) { var p = take('art'); if (p) a.simaId = p.id; } });
  }

  /* 军队显示名：玩家命名优先，否则用「所在城市驻军」 */
  function armyName(g, a) {
    if (!a) return '';
    if (a.name) return a.name;
    return G.data.cityName(a.cityId) + '驻军';
  }

  /* 军队显示名（含番号，便于同城多军区分） */
  function armyLabel(g, a) {
    var base = armyName(g, a);
    if (!a) return base;
    var list = armiesInCity(g, a.cityId).filter(function (x) { return x.ownerId === a.ownerId; });
    if (list.length <= 1) return base;
    var idx = list.map(function (x) { return x.id; }).indexOf(a.id);
    return base + '·' + '甲乙丙丁戊'[idx < 0 ? 0 : Math.min(idx, 4)];
  }

  function pushLog(g, text) {
    g.log.push({ turn: g.turn, text: text });
    if (g.log.length > 400) g.log.splice(0, g.log.length - 400);
  }

  return {
    STATE_NAMES: STATE_NAMES, COLORS: COLORS, DYNASTY_STATE: DYNASTY_STATE,
    buildWorld: buildWorld, buildCityPools: buildCityPools,
    newGame: newGame,
    makePersonFromFigure: makePersonFromFigure, makeFictionalPerson: makeFictionalPerson,
    city: city, army: army, faction: faction, person: person,
    citiesOf: citiesOf, armiesOf: armiesOf, ministersOf: ministersOf,
    armiesInCity: armiesInCity, soldiersInCity: soldiersInCity,
    officersOfArmy: officersOfArmy, allArmySlots: allArmySlots,
    officeOf: officeOf, isBusy: isBusy, freeMinisters: freeMinisters,
    createArmy: createArmy, disbandArmy: disbandArmy, armyName: armyName, armyLabel: armyLabel,
    autoAppointCity: autoAppointCity, autoAppointArmies: autoAppointArmies, staffFaction: staffFaction,
    pushLog: pushLog
  };
})();
