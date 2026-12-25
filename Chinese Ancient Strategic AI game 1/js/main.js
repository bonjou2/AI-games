/* 应用入口：状态管理、回合流程、界面刷新 */
var G = (window.G = window.G || {});

G.main = (function () {
  var U = G.util, M = G.model, A = G.actions, E = G.engine, B = G.battle;

  var app = { game: null, selectedCityId: null, lastPanel: null };
  var appFullscreen = false;   // 桌面应用外壳回传的全屏状态

  function game() { return app.game; }

  /* ---------------- 启动 ---------------- */
  function boot() {
    bindHud();
    G.audio.loadSettings();
    G.menu.showMain();
  }

  function bindHud() {
    U.qs('#btn-endturn').addEventListener('click', function () { G.audio.play('click'); endTurn(); });
    U.qs('#btn-achv').addEventListener('click', function () { G.audio.play('click'); G.menu.showAchievements(true); });
    U.qs('#btn-save').addEventListener('click', function () {
      G.audio.play('click');
      var res = E.save(app.game);
      U.toast(res.ok ? '已存档' : res.msg, res.ok ? 'good' : 'bad');
    });
    U.qs('#btn-help').addEventListener('click', function () { G.audio.play('click'); G.menu.showHelp(true); });
    U.qs('#btn-audio').addEventListener('click', function () { G.audio.play('click'); G.menu.showAudio(true); });
    U.qs('#btn-menu').addEventListener('click', function () { G.audio.play('click'); G.menu.showPause(); });
    U.qs('#hud-avatar').addEventListener('click', function () { G.audio.play('click'); G.panels.showFactionOverview(); });
    U.qs('#btn-idle').addEventListener('click', function () { G.audio.play('click'); G.panels.showIdleMinisters(); });
    U.qs('#btn-diplo').addEventListener('click', function () { G.audio.play('click'); G.panels.showDiplomacy(); });
    U.qs('#btn-zoom-in').addEventListener('click', function () { G.audio.play('click'); G.mapView.zoom(1.25); });
    U.qs('#btn-zoom-out').addEventListener('click', function () { G.audio.play('click'); G.mapView.zoom(0.8); });
    U.qs('#btn-zoom-reset').addEventListener('click', function () { G.audio.play('click'); G.mapView.fit(); });
    U.qs('#btn-fullscreen').addEventListener('click', function () { G.audio.play('click'); toggleFullscreen(); });
    U.qs('#btn-labelsize').addEventListener('click', function () {
      G.audio.play('click');
      var k = G.mapView.cycleLabelSize();
      U.toast('地名大小：' + k, 'good');
    });
    U.qs('#btn-calib').addEventListener('click', function () { G.audio.play('click'); G.mapView.toggleCalib(); G.mapView.exportCalib(); });
    U.qs('#btn-legend').addEventListener('click', function () { G.audio.play('click'); G.mapView.showLegend(); });
    U.qs('#hint-bar').textContent = '滚轮缩放 · 拖动平移 · 点击城市圆点进入城市界面　|　F11 全屏';

    // F11 / Esc 全屏：桌面应用里通过 postMessage 交给外壳处理；浏览器里用全屏 API
    window.addEventListener('keydown', function (e) {
      if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); return; }
      if (e.key === 'Escape' && appFullscreen) { e.preventDefault(); toggleFullscreen(); }
    });

    // 外壳回传当前全屏状态
    if (isAppShell() && window.chrome.webview.addEventListener) {
      window.chrome.webview.addEventListener('message', function (ev) {
        try {
          var data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          if (data && data.type === 'fullscreen') appFullscreen = !!data.value;
        } catch (err) { /* 忽略非本协议的报文 */ }
      });
    }
  }

  /* 是否运行在桌面应用外壳中 */
  function isAppShell() {
    return !!(window.chrome && window.chrome.webview && window.chrome.webview.postMessage);
  }

  function toggleFullscreen() {
    if (isAppShell()) {
      try {
        window.chrome.webview.postMessage(JSON.stringify({ action: 'toggleFullscreen' }));
        return;
      } catch (e) { /* 落到浏览器方案 */ }
    }
    var d = document;
    try {
      if (!d.fullscreenElement) {
        var el = d.documentElement;
        var req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
        if (req) req.call(el);
      } else {
        var exit = d.exitFullscreen || d.webkitExitFullscreen || d.msExitFullscreen;
        if (exit) exit.call(d);
      }
    } catch (e2) {
      U.toast('当前环境不支持全屏，可按 F11 或双击标题栏', 'bad');
    }
  }

  /* ---------------- 开局 ---------------- */
  function newGame(leaderFigureId) {
    app.game = M.newGame(leaderFigureId, Math.floor(Math.random() * 1e9));
    G.menu.hide();
    start();
    var f = app.game.factions[app.game.playerFactionId];
    var leader = M.person(app.game, f.leaderId);
    U.toast('新局开始：' + f.name + '（' + leader.name + '），点击我方城市开始内政', 'good');
  }

  function continueGame() {
    var g = E.load();
    if (!g) { U.toast('没有可用存档', 'bad'); return; }
    app.game = g;
    if (!app.game.factions || !app.game.cities) { U.toast('存档已损坏', 'bad'); return; }
    G.menu.hide();
    start();
    U.toast('已读取存档：第 ' + g.turn + ' 回合', 'good');
  }

  /* 供导入存档使用 */
  function loadState(obj) {
    app.game = obj;
    U.setState(obj.rngState || 1);
    G.menu.hide();
    start();
  }

  function start() {
    G.mapView.init(app.game);
    refresh();
    // 若存档停在战斗中，直接恢复战斗界面
    if (app.game.pendingBattle) {
      openBattle(app.game.pendingBattle);
      return;
    }
    var mine = M.citiesOf(app.game, app.game.playerFactionId);
    if (mine.length) {
      var cap = mine.slice().sort(function (a, b) { return app.game.cities[b].population - app.game.cities[a].population; })[0];
      G.panels.showCity(cap);
    }
  }

  /* ---------------- 刷新界面 ---------------- */
  function refresh() {
    if (!app.game) return;
    if (G.fx) G.fx.refresh(app.game);
    renderHud();
    G.mapView.render();
    G.panels.refreshCurrent();
    if (G.achievements) G.achievements.check(app.game);
  }

  function renderHud() {
    var g = app.game;
    var f = g.factions[g.playerFactionId];
    var leader = M.person(g, f.leaderId);
    U.qs('#hud-leader').textContent = leader ? leader.name.slice(0, 2) : '—';
    U.qs('#hud-faction').textContent = f.name;
    U.qs('#hud-faction-sub').textContent = (leader ? leader.name : '') +
      '　城 ' + M.citiesOf(g, f.id).length + '　臣 ' + M.ministersOf(g, f.id).length;
    U.qs('#hud-money').textContent = U.fmtMoney(f.money);
    U.qs('#hud-money').style.color = f.money <= 0 ? 'var(--red)' : '';
    renderMoneyDelta(g, f);
    U.qs('#hud-fame').textContent = U.fmtRound(f.fame);
    U.qs('#hud-energy').textContent = String(g.energy);
    U.qs('#hud-turn').textContent = String(g.turn);
    var sum = G.achievements.summary(g);
    U.qs('#btn-achv').textContent = '成就 ' + sum.inGame + '/' + sum.all;
    U.qs('#btn-achv').title = '本局解锁 ' + sum.inGame + ' 项，历史累计 ' + sum.everUnlocked + ' 项';
    // 左上角图标徽标：赋闲臣子数 / 其他势力数
    var idleList = A.idleMinisters(g, f);
    var idleBadge = U.qs('#idle-badge');
    if (idleBadge) {
      idleBadge.textContent = String(idleList.length);
      idleBadge.className = 'badge' + (idleList.length ? '' : ' zero');
      U.qs('#btn-idle').title = '臣子总览：在职 ' + (M.ministersOf(g, f.id).length - idleList.length) +
        ' 人 / 赋闲 ' + idleList.length + ' 人（可免职、解聘）';
    }
    var others = G.diplo.factionList(g).filter(function (x) { return x.cities > 0; }).length;
    var dBadge = U.qs('#diplo-badge');
    if (dBadge) {
      dBadge.textContent = String(others);
      dBadge.className = 'badge' + (others ? '' : ' zero');
      U.qs('#btn-diplo').title = '邦交：现存 ' + others + ' 个其他势力（城市数与送礼）';
    }
  }

  /* 金钱旁的每回合收支预估：红字为净增、绿字为净减（中式涨跌色） */
  function renderMoneyDelta(g, f) {
    var el = U.qs('#hud-money-delta');
    if (!el) return;
    var fc = E.forecast(g, f.id);
    var net = Math.round(fc.net);
    el.className = 'delta ' + (net > 0 ? 'up' : (net < 0 ? 'down' : 'zero'));
    el.textContent = (net > 0 ? '+' : (net < 0 ? '−' : '±')) + U.fmtMoney(Math.abs(net));
    el.title = '本回合预计收支\n城市收益 +' + U.fmtMoney(fc.income) +
      '（' + M.citiesOf(g, f.id).length + ' 城）\n军饷 −' + U.fmtMoney(fc.armyUpkeep) +
      '（' + U.fmtMoney(fc.soldiers) + ' 兵 × 1）\n俸禄 −' + U.fmtMoney(fc.salary) +
      '（' + fc.ministers + ' 名臣子）\n—— 净额 ' + (net >= 0 ? '+' : '−') + U.fmtMoney(Math.abs(net)) +
      '　金钱 ' + U.fmtMoney(f.money) + ' → ' + U.fmtMoney(Math.max(0, f.money + net));
  }

  /* 回合结束后的经营预警 */
  function economyWarning() {
    var g = app.game;
    var pf = g.factions[g.playerFactionId];
    var cities = M.citiesOf(g, pf.id);
    var noGov = [], hungry = [], riot = [];
    cities.forEach(function (cid) {
      var c = g.cities[cid];
      if (!c.governorId) noGov.push(G.data.cityName(cid));
      if (c.food < 0) hungry.push(G.data.cityName(cid));
      if (c.solidity < 20) riot.push(G.data.cityName(cid));
    });
    var msgs = [];
    if (pf.money <= 0) msgs.push('金钱耗尽，正在拖欠军饷（各城民心 -1/回合），请提高税率或裁军');
    if (hungry.length) msgs.push(hungry.slice(0, 3).join('、') + (hungry.length > 3 ? ' 等' : '') + ' 粮食为负（民心 -2、人口 -10%/回合）');
    if (noGov.length) msgs.push(noGov.slice(0, 3).join('、') + (noGov.length > 3 ? ' 等' : '') + ' 无太守，钱粮增长大幅下降');
    if (riot.length) msgs.push(riot.slice(0, 3).join('、') + (riot.length > 3 ? ' 等' : '') + ' 民心低于 20，有叛乱之危');
    if (msgs.length) U.toast('⚠ ' + msgs[0], 'bad');
  }

  function selectCity(cityId) {
    app.selectedCityId = cityId;
    G.panels.showCity(cityId);
  }

  /* ---------------- 回合流程 ---------------- */
  function endTurn() {
    var g = app.game;
    if (!g) return;
    if (g.pendingBattle) { U.toast('请先结束当前战争', 'bad'); return; }
    G.ui.closeAllModals();
    var res = E.endTurn(g);
    if (res.ok === false) { U.toast(res.msg, 'bad'); return; }
    G.audio.play('turn');
    E.save(g);
    if (res.pendingBattle) { openBattle(res.pendingBattle); return; }
    if (res.gameOver) { G.menu.showGameOver(res.gameOver); return; }
    refresh();
    var pf = g.factions[g.playerFactionId];
    if (!M.citiesOf(g, pf.id).length) U.toast('你已失去所有城市，军队尚存则仍可夺回', 'bad');
    else U.toast('第 ' + g.turn + ' 回合：精力 ' + g.energy, 'good');
    economyWarning();
    refreshPanel();
  }

  function refreshPanel() {
    G.panels.refreshCurrent();
  }

  function openBattle(battle) {
    G.battleui.open(battle);
  }

  function afterBattle(battle) {
    G.battleui.close();
    var g = app.game;
    if (g.pendingBattle) { openBattle(g.pendingBattle); return; }
    var res = E.resume(g);
    E.save(g);
    refresh();
    if (res && res.pendingBattle) { openBattle(res.pendingBattle); return; }
    var over = (res && res.gameOver) || g.gameOver || E.gameOver(g);
    if (over) { G.menu.showGameOver(over); return; }
    refreshPanel();
  }

  return {
    boot: boot, newGame: newGame, continueGame: continueGame, loadState: loadState,
    refresh: refresh, selectCity: selectCity, endTurn: endTurn,
    openBattle: openBattle, afterBattle: afterBattle,
    toggleFullscreen: toggleFullscreen, isAppShell: isAppShell,
    get game() { return app.game; }
  };
})();

window.addEventListener('DOMContentLoaded', function () {
  G.main.boot();
});
