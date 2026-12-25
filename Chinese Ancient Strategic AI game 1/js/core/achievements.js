/* 游戏成就：跨局永久记录（localStorage），并在本局存档中记录解锁回合 */
var G = (window.G = window.G || {});

G.achievements = (function () {
  var C = G.CFG, U = G.util, M = G.model;
  var KEY = 'zhanguo.achievements.v1';

  function cities(g, pf) { return M.citiesOf(g, pf.id); }
  function ministers(g, pf) {
    return M.ministersOf(g, pf.id).map(function (pid) { return g.people[pid]; });
  }
  function bestArmy(g, pf) {
    var best = 0;
    M.armiesOf(g, pf.id).forEach(function (aid) { if (g.armies[aid].soldiers > best) best = g.armies[aid].soldiers; });
    return best;
  }

  var LIST = [
    /* ---- 内政 ---- */
    { id: 'firstTurn', group: '内政', name: '初出茅庐', desc: '开始一局新游戏', check: function () { return true; } },
    { id: 'seek1', group: '内政', name: '求贤若渴', desc: '首次求贤得人',
      check: function (g, pf) { return g.stats.seekCount >= 1; },
      progress: function (g) { return [Math.min(g.stats.seekCount, 1), 1]; } },
    { id: 'seek10', group: '内政', name: '三顾之礼', desc: '累计求贤 10 次',
      check: function (g) { return g.stats.seekCount >= 10; },
      progress: function (g) { return [g.stats.seekCount, 10]; } },
    { id: 'recruit100k', group: '内政', name: '十万甲兵', desc: '累计征兵 10 万人',
      check: function (g) { return g.stats.recruitCount >= 100000; },
      progress: function (g) { return [g.stats.recruitCount, 100000]; } },
    { id: 'build30', group: '内政', name: '大兴土木', desc: '累计建设 30 次',
      check: function (g) { return g.stats.buildCount >= 30; },
      progress: function (g) { return [g.stats.buildCount, 30]; } },
    { id: 'reward10', group: '内政', name: '论功行赏', desc: '累计赏赐 10 次',
      check: function (g) { return g.stats.rewardCount >= 10; },
      progress: function (g) { return [g.stats.rewardCount, 10]; } },
    { id: 'ministers20', group: '内政', name: '群贤毕至', desc: '麾下臣子达到 20 人',
      check: function (g, pf) { return ministers(g, pf).length >= 20; },
      progress: function (g, pf) { return [ministers(g, pf).length, 20]; } },
    { id: 'stars5', group: '内政', name: '星光熠熠', desc: '同时拥有 5 名综合能力 ≥ 85 的臣子',
      check: function (g, pf) { return ministers(g, pf).filter(function (p) { return p.overall >= 85; }).length >= 5; },
      progress: function (g, pf) { return [ministers(g, pf).filter(function (p) { return p.overall >= 85; }).length, 5]; } },
    { id: 'solidity100', group: '内政', name: '政通人和', desc: '某座城市民心达到 100',
      check: function (g, pf) { return cities(g, pf).some(function (c) { return g.cities[c].solidity >= 100; }); } },
    { id: 'supply100', group: '内政', name: '五谷丰登', desc: '某座城市物产达到 100',
      check: function (g, pf) { return cities(g, pf).some(function (c) { return g.cities[c].supply >= 100; }); } },
    { id: 'food200k', group: '内政', name: '仓廪充实', desc: '某座城市粮食达到 20 万',
      check: function (g, pf) { return cities(g, pf).some(function (c) { return g.cities[c].food >= 200000; }); },
      progress: function (g, pf) {
        var best = 0;
        cities(g, pf).forEach(function (c) { if (g.cities[c].food > best) best = g.cities[c].food; });
        return [Math.round(best), 200000];
      } },

    /* ---- 军事 ---- */
    { id: 'capture1', group: '军事', name: '城下之盟', desc: '首次攻占敌方城市',
      check: function (g) { return g.stats.citiesCaptured >= 1; },
      progress: function (g) { return [Math.min(g.stats.citiesCaptured, 1), 1]; } },
    { id: 'capture5', group: '军事', name: '开疆拓土', desc: '同时拥有 5 座城市',
      check: function (g, pf) { return cities(g, pf).length >= 5; },
      progress: function (g, pf) { return [cities(g, pf).length, 5]; } },
    { id: 'capture10', group: '军事', name: '雄踞一方', desc: '同时拥有 10 座城市',
      check: function (g, pf) { return cities(g, pf).length >= 10; },
      progress: function (g, pf) { return [cities(g, pf).length, 10]; } },
    { id: 'capture25', group: '军事', name: '半壁江山', desc: '同时拥有 25 座城市',
      check: function (g, pf) { return cities(g, pf).length >= 25; },
      progress: function (g, pf) { return [cities(g, pf).length, 25]; } },
    { id: 'capture50', group: '军事', name: '一统天下', desc: '占领全部 50 座城市',
      check: function (g, pf) { return cities(g, pf).length >= G.data.CITIES.length; },
      progress: function (g, pf) { return [cities(g, pf).length, G.data.CITIES.length]; } },
    { id: 'win10', group: '军事', name: '百战不殆', desc: '累计战胜 10 场',
      check: function (g) { return g.stats.battlesWon >= 10; },
      progress: function (g) { return [g.stats.battlesWon, 10]; } },
    { id: 'defend5', group: '军事', name: '固若金汤', desc: '守城获胜 5 次',
      check: function (g) { return (g.stats.defendWins || 0) >= 5; },
      progress: function (g) { return [g.stats.defendWins || 0, 5]; } },
    { id: 'army20k', group: '军事', name: '兵强马壮', desc: '单支军队士兵达到 2 万',
      check: function (g, pf) { return bestArmy(g, pf) >= 20000; },
      progress: function (g, pf) { return [bestArmy(g, pf), 20000]; } },
    { id: 'army50k', group: '军事', name: '投鞭断流', desc: '单支军队士兵达到 5 万',
      check: function (g, pf) { return bestArmy(g, pf) >= 50000; },
      progress: function (g, pf) { return [bestArmy(g, pf), 50000]; } },
    { id: 'captive', group: '军事', name: '化敌为友', desc: '收降敌方被俘官员',
      check: function (g) { return (g.stats.captiveJoins || 0) >= 1; } },
    { id: 'rebel', group: '军事', name: '平定叛乱', desc: '攻占叛乱势力的城市',
      check: function (g) { return (g.stats.rebelCaptures || 0) >= 1; } },

    /* ---- 名望 ---- */
    { id: 'fame100', group: '名望', name: '名满天下', desc: '名气达到 100',
      check: function (g, pf) { return pf.fame >= C.FAME.MAX; },
      progress: function (g, pf) { return [Math.round(pf.fame), C.FAME.MAX]; } },
    { id: 'money100k', group: '名望', name: '富可敌国', desc: '金钱达到 10 万',
      check: function (g, pf) { return pf.money >= 100000; },
      progress: function (g, pf) { return [Math.floor(pf.money), 100000]; } },
    { id: 'talent90', group: '名望', name: '卧龙凤雏', desc: '麾下（君主之外）有综合能力 ≥ 90 的历史人物',
      check: function (g, pf) {
        return ministers(g, pf).some(function (p) {
          return p.id !== pf.leaderId && !p.fictional && p.overall >= 90;
        });
      } },
    { id: 'fictional60', group: '名望', name: '布衣卿相', desc: '麾下有某项能力达到 60 的虚构人物',
      check: function (g, pf) {
        return ministers(g, pf).some(function (p) {
          return p.fictional && (p.martial >= 60 || p.strategy >= 60 || p.art >= 60 || p.morality >= 60);
        });
      } },

    /* ---- 特殊 ---- */
    { id: 'heir', group: '特殊', name: '继往开来', desc: '君主阵亡后由臣子继位，基业未失',
      check: function (g, pf) { return (g.stats.heirCount || 0) >= 1 && cities(g, pf).length > 0; } },
    { id: 'survivor', group: '特殊', name: '百折不挠', desc: '曾失去城市，仍保有城池继续争雄',
      check: function (g, pf) { return (g.stats.citiesLost || 0) >= 1 && cities(g, pf).length > 0; } }
  ];

  var byId = {};
  LIST.forEach(function (a) { byId[a.id] = a; });

  function loadGlobal() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) || {}) : {};
    } catch (e) { return {}; }
  }
  function saveGlobal(obj) {
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) {}
  }
  function resetGlobal() { saveGlobal({}); }

  function notify(g, a) {
    var msg = '【成就】' + a.name + ' —— ' + a.desc;
    if (M && M.pushLog) M.pushLog(g, msg);
    if (typeof G.audio !== 'undefined' && G.audio && G.audio.play) G.audio.play('victory');
    if (typeof G.ui !== 'undefined' && G.ui && G.ui.toast) G.ui.toast(msg, 'good');
  }

  /* 检查并解锁；返回本次新解锁的成就数组 */
  function check(g) {
    if (!g || !g.factions || !g.playerFactionId) return [];
    var pf = g.factions[g.playerFactionId];
    if (!pf) return [];
    if (!g.achievements) g.achievements = {};
    if (!g.stats) g.stats = {};
    var defaults = ['seekCount', 'buildCount', 'recruitCount', 'rewardCount', 'defendWins', 'captiveJoins', 'rebelCaptures', 'heirCount', 'battlesWon', 'battlesLost', 'citiesCaptured', 'citiesLost'];
    defaults.forEach(function (k) { if (typeof g.stats[k] !== 'number') g.stats[k] = 0; });

    var glob = loadGlobal();
    var newly = [];
    LIST.forEach(function (a) {
      if (g.achievements[a.id]) return;
      var ok = false;
      try { ok = !!a.check(g, pf); } catch (e) { ok = false; }
      if (!ok) return;
      g.achievements[a.id] = { turn: g.turn, at: Date.now() };
      if (!glob[a.id]) {
        glob[a.id] = { turn: g.turn, faction: pf.name, at: Date.now() };
        newly.push(a);
      }
    });
    if (newly.length) {
      saveGlobal(glob);
      newly.forEach(function (a) { notify(g, a); });
    }
    return newly;
  }

  function isUnlocked(g, id) { return !!(g && g.achievements && g.achievements[id]); }
  function globalUnlocked() { return loadGlobal(); }

  function summary(g) {
    var glob = loadGlobal();
    var inGame = 0;
    LIST.forEach(function (a) { if (isUnlocked(g, a.id)) inGame++; });
    var total = 0;
    LIST.forEach(function (a) { if (glob[a.id]) total++; });
    return { inGame: inGame, everUnlocked: total, all: LIST.length };
  }

  return {
    LIST: LIST, byId: byId,
    check: check, isUnlocked: isUnlocked, globalUnlocked: globalUnlocked,
    summary: summary, resetGlobal: resetGlobal, loadGlobal: loadGlobal
  };
})();
