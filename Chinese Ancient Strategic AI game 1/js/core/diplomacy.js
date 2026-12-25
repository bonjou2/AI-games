/* 邦交：势力之间的关系值（0~100）与由此产生的馈赠与攻伐 */
var G = (window.G = window.G || {});

G.diplo = (function () {
  var C = G.CFG, U = G.util;

  function cfg() { return C.DIPLO; }

  /* ---------------- 基础读写 ---------------- */
  function ensure(g, fid) {
    if (!g.relations) g.relations = {};
    if (!g.relations[fid]) g.relations[fid] = {};
    return g.relations[fid];
  }

  function rel(g, a, b) {
    if (!g || !a || !b || a === b) return cfg().MAX;
    var row = g.relations && g.relations[a];
    if (row && typeof row[b] === 'number') return row[b];
    var row2 = g.relations && g.relations[b];
    if (row2 && typeof row2[a] === 'number') return row2[a];
    return 50;
  }

  function setRel(g, a, b, v) {
    if (!g || !a || !b || a === b) return;
    v = U.clamp(v, cfg().MIN, cfg().MAX);
    ensure(g, a)[b] = v;
    ensure(g, b)[a] = v;
  }

  function addRel(g, a, b, delta) {
    if (!delta || a === b) return rel(g, a, b);
    var v = U.clamp(rel(g, a, b) + delta, cfg().MIN, cfg().MAX);
    setRel(g, a, b, v);
    return v;
  }

  /* 开局（或新势力诞生）时补齐关系值 */
  function initAll(g) {
    var ids = Object.keys(g.factions);
    g.relations = {};
    ids.forEach(function (a) { g.relations[a] = {}; });
    ids.forEach(function (a) {
      ids.forEach(function (b) {
        if (a === b) return;
        if (typeof g.relations[a][b] === 'number') return;
        var v = U.int(cfg().INIT_MIN, cfg().INIT_MAX);
        g.relations[a][b] = v;
        g.relations[b][a] = v;
      });
    });
    g.diploNotes = g.diploNotes || {};
  }

  function initFor(g, fid, baseRel) {
    var ids = Object.keys(g.factions);
    ensure(g, fid);
    ids.forEach(function (other) {
      if (other === fid) return;
      var v = (typeof baseRel === 'number') ? baseRel : U.int(cfg().INIT_MIN, cfg().INIT_MAX);
      if (typeof rel(g, fid, other) !== 'number' || g.relations[fid][other] === undefined) {
        setRel(g, fid, other, v);
      }
    });
    g.diploNotes = g.diploNotes || {};
    g.diploNotes[fid] = g.diploNotes[fid] || {};
  }

  /* ---------------- 观察记录（不显示数值，只显示行为） ---------------- */
  function note(g, fid, kind, n) {
    if (!g.diploNotes) g.diploNotes = {};
    var row = g.diploNotes[fid] = g.diploNotes[fid] || {};
    row[kind] = (row[kind] || 0) + (n || 1);
  }
  function notesOf(g, fid) {
    return (g.diploNotes && g.diploNotes[fid]) || {};
  }

  /* ---------------- 地理与实力 ---------------- */
  function areAdjacent(g, a, b) {
    if (!a || !b || a === b) return false;
    var w = G.model.buildWorld();
    var citiesA = G.model.citiesOf(g, a);
    for (var i = 0; i < citiesA.length; i++) {
      var adj = Object.keys(w.adj[citiesA[i]] || {});
      for (var j = 0; j < adj.length; j++) {
        if (g.cities[adj[j]].ownerId === b) return true;
      }
    }
    return false;
  }

  function strength(g, fid) {
    var s = 0;
    G.model.armiesOf(g, fid).forEach(function (aid) { s += g.armies[aid].soldiers; });
    return s;
  }

  function isStronger(g, fid, otherId) {
    var mine = strength(g, fid);
    var other = strength(g, otherId);
    return mine >= other * cfg().WEAK_FACTOR;
  }

  /* 关系越低，AI 越愿意冒险进攻（作为攻城可行性估算的宽容系数） */
  function attackTolerance(g, attackerId, defenderId) {
    var r = rel(g, attackerId, defenderId);
    if (r >= cfg().HOSTILE_BELOW) return 1;
    if (!isStronger(g, attackerId, defenderId)) return 1;
    return 1 + (cfg().HOSTILE_BELOW - r) / cfg().HOSTILE_BELOW * cfg().LOW_REL_TOLERANCE;
  }

  /* 目标偏好：关系越差越优先被打 */
  function targetPreference(g, attackerId, defenderId) {
    return (60 - rel(g, attackerId, defenderId)) * 8;
  }

  /* ---------------- 进攻与馈赠 ---------------- */
  /* 每次进攻某势力城市：关系 -5，并记入双方的行为记录 */
  function noteAttack(g, attackerId, defenderId) {
    if (!attackerId || !defenderId || attackerId === defenderId) return;
    addRel(g, attackerId, defenderId, cfg().ATTACK_PENALTY);
    if (defenderId === g.playerFactionId) note(g, attackerId, 'attackedUs');
    if (attackerId === g.playerFactionId) note(g, defenderId, 'weAttacked');
  }

  /* 我方送礼：花费金钱，关系 +1 */
  function sendGift(g, targetFid) {
    var pf = g.factions[g.playerFactionId];
    var target = g.factions[targetFid];
    if (!pf) return { ok: false, msg: '尚未开局' };
    if (!target) return { ok: false, msg: '势力不存在' };
    if (targetFid === pf.id) return { ok: false, msg: '不能给自己送礼' };
    if (pf.money < cfg().GIFT_COST) return { ok: false, msg: '金钱不足（需 ' + U.fmtMoney(cfg().GIFT_COST) + '）' };
    pf.money -= cfg().GIFT_COST;
    target.money = (target.money || 0) + cfg().GIFT_COST;
    addRel(g, pf.id, targetFid, cfg().GIFT_REL_GAIN);
    note(g, targetFid, 'giftsSent');
    G.model.pushLog(g, '我方遣使赠' + target.name + ' ' + U.fmtMoney(cfg().GIFT_COST) + ' 金钱，邦交稍睦。');
    return { ok: true, cost: cfg().GIFT_COST };
  }

  /* 每回合：关系亲善的势力馈赠我方金钱（金额越大概率越小） */
  function turnGifts(g) {
    var pf = g.factions[g.playerFactionId];
    if (!pf) return;
    Object.keys(g.factions).forEach(function (fid) {
      if (fid === pf.id) return;
      var fac = g.factions[fid];
      if (!fac || !G.model.citiesOf(g, fid).length) return;
      var r = rel(g, fid, pf.id);
      if (r <= cfg().FRIENDLY_ABOVE) return;
      var p = (r - cfg().FRIENDLY_ABOVE) / (cfg().MAX - cfg().FRIENDLY_ABOVE) * cfg().AI_GIFT_BASE_CHANCE;
      if (!U.chancePct(p)) return;
      var span = cfg().AI_GIFT_MAX - cfg().AI_GIFT_MIN;
      // 平方分布：越接近下限越常见
      var amount = Math.round(cfg().AI_GIFT_MIN + span * Math.pow(U.next(), 2));
      if (fac.money < amount) return;
      fac.money -= amount;
      pf.money += amount;
      note(g, fid, 'giftedUs');
      G.model.pushLog(g, '【馈赠】' + fac.name + '遣使赠我 ' + U.fmtMoney(amount) + ' 金钱，邦交亲善。');
      if (typeof G.ui !== 'undefined' && G.ui && G.ui.toast) {
        G.ui.toast('【馈赠】' + fac.name + ' 赠我 ' + U.fmtMoney(amount) + ' 金钱', 'good');
      }
    });
  }

  /* 供界面展示：其他势力一览（不含关系数值） */
  function factionList(g) {
    var pfId = g.playerFactionId;
    return Object.keys(g.factions).filter(function (fid) {
      return fid !== pfId && g.factions[fid];
    }).map(function (fid) {
      var fac = g.factions[fid];
      var cities = G.model.citiesOf(g, fid).length;
      return {
        id: fid,
        name: fac.name,
        color: fac.color,
        cities: cities,
        soldiers: strength(g, fid),
        adjacent: areAdjacent(g, pfId, fid),
        rebel: !!fac.rebel,
        notes: notesOf(g, fid)
      };
    }).sort(function (a, b) {
      if (a.adjacent !== b.adjacent) return a.adjacent ? -1 : 1;
      if (b.cities !== a.cities) return b.cities - a.cities;
      return a.name < b.name ? -1 : 1;
    });
  }

  return {
    rel: rel, setRel: setRel, addRel: addRel,
    initAll: initAll, initFor: initFor,
    note: note, notesOf: notesOf,
    areAdjacent: areAdjacent, strength: strength, isStronger: isStronger,
    attackTolerance: attackTolerance, targetPreference: targetPreference,
    noteAttack: noteAttack, sendGift: sendGift, turnGifts: turnGifts,
    factionList: factionList
  };
})();
