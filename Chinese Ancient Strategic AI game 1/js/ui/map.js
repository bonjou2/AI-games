/* 地图视图：缩放/拖动/城市点位/手动校准 */
var G = (window.G = window.G || {});

G.mapView = (function () {
  var U = G.util, M = G.model;
  var IMG_W = 1536, IMG_H = 1024;
  var POS_KEY = 'zhanguo.citypos.v1';

  var game = null;
  var view = { x: 0, y: 0, scale: 0.6 };
  var dragging = false, dragMoved = false, lastX = 0, lastY = 0;
  var selectedId = null;
  var calibMode = false;
  var overrides = {};
  var dragCity = null;

  function loadOverrides() {
    try {
      var raw = localStorage.getItem(POS_KEY);
      if (raw) overrides = JSON.parse(raw) || {};
    } catch (e) { overrides = {}; }
  }
  function saveOverrides() {
    try { localStorage.setItem(POS_KEY, JSON.stringify(overrides)); } catch (e) {}
  }

  function viewport() { return U.qs('#map-viewport'); }
  function world() { return U.qs('#map-world'); }

  /* 量取铭牌的真实屏幕尺寸（避免估算误差导致仍会压盖） */
  function measureLabel() {
    var node = U.qs('.city-node');
    if (!node) return { perChar: 15, pad: 18, h: 24 };
    var label = node.querySelector('.city-label');
    if (!label) return { perChar: 15, pad: 18, h: 24 };
    var txt = label.textContent || '城';
    label.classList.add('lbl-measure');
    var r = label.getBoundingClientRect();
    label.classList.remove('lbl-measure');
    var per = (r.width - 16) / Math.max(1, txt.length);
    if (!isFinite(per) || per <= 0) per = 15;
    return { perChar: per, pad: 18, h: r.height || 24 };
  }

  /* 地名防压盖：按「我方 > 选中 > 其他」优先级依次占位，重叠者隐藏（悬停仍可看到） */
  function declutterLabels() {
    var w = world();
    if (!w) return;
    var showAll = w.classList.contains('labels-all');
    var nodes = U.qsa('.city-node');
    var base = measureLabel();
    var rects = [];
    function prio(n) {
      if (n.classList.contains('mine')) return 0;
      if (n.classList.contains('selected')) return 1;
      return 2;
    }
    nodes.sort(function (a, b) {
      var d = prio(a) - prio(b);
      if (d !== 0) return d;
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (ra.top - rb.top) || (ra.left - rb.left);
    });
    nodes.forEach(function (n) {
      var label = n.querySelector('.city-label');
      if (!label) return;
      var name = label.textContent || '';
      var p = prio(n);
      if (!showAll && p === 2) { n.classList.add('lbl-hide'); return; }
      var dot = n.getBoundingClientRect();
      var wpx = name.length * base.perChar + base.pad + 3;   // 留 3px 安全边距
      var hpx = base.h + 3;
      var r = {
        x: dot.left + dot.width / 2 - wpx / 2,
        y: dot.top + dot.height + 2,
        w: wpx,
        h: hpx
      };
      var hit = rects.some(function (o) {
        return r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h;
      });
      if (hit && p !== 0) { n.classList.add('lbl-hide'); return; }
      n.classList.remove('lbl-hide');
      rects.push(r);
    });
  }

  function applyTransform() {
    var w = world();
    if (!w) return;
    w.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')';
    // 地名/悬浮框反向补偿缩放：屏幕上的字号基本恒定（幂次 0.55 兼顾密度与可读性）
    var k = Math.pow(1 / view.scale, 0.55);
    k = Math.max(0.78, Math.min(1.85, k));
    w.style.setProperty('--lbl', k.toFixed(3));
    w.classList.toggle('labels-all', view.scale >= 0.55);
    declutterLabels();
  }

  function fit() {
    var vp = viewport();
    if (!vp) return;
    var vw = vp.clientWidth, vh = vp.clientHeight;
    var s = Math.min(vw / IMG_W, vh / IMG_H);
    view.scale = s * 1.06;
    view.x = (vw - IMG_W * view.scale) / 2;
    view.y = (vh - IMG_H * view.scale) / 2;
    applyTransform();
  }

  function centerOnCity(cityId, scale) {
    var c = G.data.cityMeta(cityId);
    if (!c) return;
    var vp = viewport();
    if (!vp) return;
    if (scale) view.scale = scale;
    var p = cityPos(c);
    view.x = vp.clientWidth / 2 - p.x * view.scale;
    view.y = vp.clientHeight / 2 - p.y * view.scale;
    applyTransform();
  }

  function cityPos(meta) {
    var ov = overrides[meta.id];
    if (ov) return { x: ov[0], y: ov[1] };
    var n = G.map.projectNorm(meta.lon, meta.lat);
    return { x: n.nx * IMG_W, y: n.ny * IMG_H };
  }

  function factionColor(ownerId) {
    var f = game ? game.factions[ownerId] : null;
    return f ? f.color : '#888';
  }

  function setSelected(cityId) {
    selectedId = cityId;
    U.qsa('.city-node').forEach(function (n) {
      n.classList.toggle('selected', n.dataset.city === cityId);
    });
    highlightRoutes(cityId);
  }

  function nodeTipHtml(cityId) {
    var c = game.cities[cityId];
    var meta = G.data.cityMeta(cityId);
    var f = game.factions[c.ownerId];
    var mine = c.ownerId === game.playerFactionId;
    var head = '<div><b>' + meta.name + '</b>　' + (meta.modern ? '（今 ' + meta.modern + '）' : '') + '</div>' +
      '<div>' + (f ? f.name : '无主') + (mine ? '（我方）' : '') + '</div>';
    if (!mine) {
      // 敌方城市：只探得太守与人口
      var gov = M.person(game, c.governorId);
      return head +
        '<div>太守 ' + (gov ? gov.name : '空缺') + '</div>' +
        '<div>人口 ' + U.fmt(c.population) + '</div>' +
        '<div class="muted">（敌方城市：仅知太守与人口）</div>';
    }
    var armies = M.armiesInCity(game, cityId).length;
    return head +
      '<div>民心 ' + U.fmtRound(c.solidity) + '　物产 ' + U.fmtRound(c.supply) + '　防御 ' + U.fmtRound(c.defense) + '</div>' +
      '<div>粮食 ' + U.fmt(c.food) + '　人口 ' + U.fmt(c.population) + '</div>' +
      '<div>驻军 ' + armies + ' 支　士兵 ' + U.fmt(M.soldiersInCity(game, cityId)) + '</div>';
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var routeEls = {};   // cityId -> [line 元素]
  var labelSizeIdx = 1;
  var LABEL_SIZES = [
    { key: '小', v: 0.85 },
    { key: '中', v: 1 },
    { key: '大', v: 1.3 },
    { key: '特大', v: 1.6 }
  ];

  /* 地名大小：小/中/大/特大，写入 localStorage */
  function applyLabelSize() {
    var w = world();
    if (!w) return;
    w.style.setProperty('--lbl-size', String(LABEL_SIZES[labelSizeIdx].v));
    var btn = U.qs('#btn-labelsize');
    if (btn) btn.textContent = '字·' + LABEL_SIZES[labelSizeIdx].key;
    declutterLabels();
  }

  function cycleLabelSize() {
    labelSizeIdx = (labelSizeIdx + 1) % LABEL_SIZES.length;
    try { localStorage.setItem('zhanguo.labelsize', String(labelSizeIdx)); } catch (e) {}
    applyLabelSize();
    return LABEL_SIZES[labelSizeIdx].key;
  }

  function loadLabelSize() {
    try {
      var v = parseInt(localStorage.getItem('zhanguo.labelsize'), 10);
      if (!isNaN(v) && v >= 0 && v < LABEL_SIZES.length) labelSizeIdx = v;
    } catch (e) {}
  }

  /* 邻近城市之间的褐色虚线路线（描边 + 亮色虚线两层，画面更清晰） */
  function renderRoutes() {
    var svg = U.qs('#route-layer');
    if (!svg || !game) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    routeEls = {};
    var w = M.buildWorld();
    var seen = {};
    Object.keys(w.adj).forEach(function (a) {
      Object.keys(w.adj[a]).forEach(function (b) {
        var key = a < b ? a + '|' + b : b + '|' + a;
        if (seen[key]) return;
        seen[key] = 1;
        var pa = cityPos(G.data.cityMeta(a));
        var pb = cityPos(G.data.cityMeta(b));
        var hot = selectedId && (a === selectedId || b === selectedId);
        [[hot ? 'hot' : '', hot ? 'hot' : ''], ['core', 'core']].forEach(function (cls) { void cls; });
        var casing = document.createElementNS(SVG_NS, 'line');
        casing.setAttribute('x1', pa.x.toFixed(1));
        casing.setAttribute('y1', pa.y.toFixed(1));
        casing.setAttribute('x2', pb.x.toFixed(1));
        casing.setAttribute('y2', pb.y.toFixed(1));
        casing.setAttribute('class', hot ? 'hot' : '');
        var core = document.createElementNS(SVG_NS, 'line');
        core.setAttribute('x1', pa.x.toFixed(1));
        core.setAttribute('y1', pa.y.toFixed(1));
        core.setAttribute('x2', pb.x.toFixed(1));
        core.setAttribute('y2', pb.y.toFixed(1));
        core.setAttribute('class', 'core' + (hot ? ' hot' : ''));
        [casing, core].forEach(function (line) {
          line.setAttribute('data-a', a);
          line.setAttribute('data-b', b);
          line.setAttribute('data-core', line === core ? '1' : '');
          svg.appendChild(line);
          (routeEls[a] = routeEls[a] || []).push(line);
          (routeEls[b] = routeEls[b] || []).push(line);
        });
      });
    });
  }

  /* 校准拖动时只更新与该城相连的线 */
  function updateRoutesFor(cityId) {
    var list = routeEls[cityId];
    if (!list) return;
    var p = cityPos(G.data.cityMeta(cityId));
    list.forEach(function (line) {
      if (line.getAttribute('data-a') === cityId) {
        line.setAttribute('x1', p.x.toFixed(1));
        line.setAttribute('y1', p.y.toFixed(1));
      } else {
        line.setAttribute('x2', p.x.toFixed(1));
        line.setAttribute('y2', p.y.toFixed(1));
      }
    });
  }

  function highlightRoutes(cityId) {
    U.qsa('#route-layer line').forEach(function (line) {
      var on = cityId && (line.getAttribute('data-a') === cityId || line.getAttribute('data-b') === cityId);
      var isCore = line.getAttribute('data-core') === '1';
      line.setAttribute('class', (isCore ? 'core' : '') + (on ? ' hot' : ''));
    });
  }

  function render() {
    var layer = U.qs('#city-layer');
    if (!layer || !game) return;
    U.clear(layer);
    G.data.CITIES.forEach(function (meta) {
      var c = game.cities[meta.id];
      if (!c) return;
      var p = cityPos(meta);
      var mine = c.ownerId === game.playerFactionId;
      var node = U.el('div', {
        class: 'city-node' + (mine ? ' mine' : ' enemy') + (meta.id === selectedId ? ' selected' : ''),
        dataset: { city: meta.id },
        style: { left: p.x + 'px', top: p.y + 'px' }
      }, [
        mine ? U.el('i', { class: 'city-flag' }) : null,
        U.el('div', { class: 'city-dot', style: { background: factionColor(c.ownerId) } }),
        U.el('div', { class: 'city-label', text: meta.name }),
        U.el('div', { class: 'city-tip', html: nodeTipHtml(meta.id) })
      ]);
      layer.appendChild(node);
    });
    var w = world();
    if (w) w.style.outline = calibMode ? '2px dashed rgba(184,135,59,.8)' : 'none';
    renderRoutes();
    // 节点重建后必须重跑一次防压盖，否则刷新（每回合结算、每次操作）后地名会全部堆在一起
    declutterLabels();
  }

  /* ---------------- 交互 ---------------- */
  function bindOnce() {
    if (bindOnce.done) return;
    bindOnce.done = true;
    var vp = viewport();
    bindTouch(vp);

    vp.addEventListener('mousedown', function (e) {
      var node = e.target.closest ? e.target.closest('.city-node') : null;
      if (calibMode && node) {
        dragCity = node.dataset.city;
        dragging = true; dragMoved = false;
        lastX = e.clientX; lastY = e.clientY;
        e.preventDefault();
        return;
      }
      if (e.button !== 0) return;
      dragging = true; dragMoved = false;
      lastX = e.clientX; lastY = e.clientY;
      vp.classList.add('dragging');
    });

    window.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
      lastX = e.clientX; lastY = e.clientY;
      if (dragCity) {
        var worldPt = {
          x: (e.clientX - view.x) / view.scale,
          y: (e.clientY - view.y) / view.scale
        };
        overrides[dragCity] = [Math.round(Math.max(0, Math.min(IMG_W, worldPt.x))), Math.round(Math.max(0, Math.min(IMG_H, worldPt.y)))];
        var node = U.qs('.city-node[data-city="' + dragCity + '"]');
        if (node) { node.style.left = overrides[dragCity][0] + 'px'; node.style.top = overrides[dragCity][1] + 'px'; }
        updateRoutesFor(dragCity);
        return;
      }
      view.x += dx; view.y += dy;
      applyTransform();
    });

    window.addEventListener('mouseup', function (e) {
      if (!dragging) return;
      dragging = false;
      vp.classList.remove('dragging');
      if (dragCity) {
        saveOverrides();
        dragCity = null;
        return;
      }
      if (dragMoved) return;
      var node = e.target.closest ? e.target.closest('.city-node') : null;
      if (node) {
        G.audio.play('click');
        G.main.selectCity(node.dataset.city);
      }
    });

    vp.addEventListener('wheel', function (e) {
      e.preventDefault();
      var before = { x: (e.clientX - view.x) / view.scale, y: (e.clientY - view.y) / view.scale };
      var factor = Math.exp(-e.deltaY * 0.0016);
      view.scale = Math.max(0.3, Math.min(3, view.scale * factor));
      view.x = e.clientX - before.x * view.scale;
      view.y = e.clientY - before.y * view.scale;
      applyTransform();
    }, { passive: false });

    window.addEventListener('resize', function () { applyTransform(); });
  }

  /* ---------------- 触摸手势：单指平移 / 双指捏合缩放 / 轻点选城 ---------------- */
  var pinch = null;          // { dist, cx, cy }
  var lastTap = { t: 0, x: 0, y: 0 };
  var touch = { id: null, x: 0, y: 0, moved: false, t0: 0 };

  function dist2(t1, t2) {
    var dx = t1.clientX - t2.clientX, dy = t1.clientY - t2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* 轻点：优先取指针下的城市，否则在 26px 内就近吸附（触屏点不准的问题） */
  function pickCityAt(x, y) {
    var el = document.elementFromPoint(x, y);
    if (el && el.closest) {
      var node = el.closest('.city-node');
      if (node) return node.dataset.city;
    }
    var best = null, bestD = 26;
    U.qsa('.city-node').forEach(function (n) {
      var r = n.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var d = Math.sqrt((cx - x) * (cx - x) + (cy - y) * (cy - y));
      if (d < bestD) { bestD = d; best = n.dataset.city; }
    });
    return best;
  }

  function zoomAt(cx, cy, factor) {
    var before = { x: (cx - view.x) / view.scale, y: (cy - view.y) / view.scale };
    view.scale = Math.max(0.3, Math.min(3, view.scale * factor));
    view.x = cx - before.x * view.scale;
    view.y = cy - before.y * view.scale;
    applyTransform();
  }

  function bindTouch(vp) {
    if (bindTouch.done) return;
    bindTouch.done = true;

    vp.addEventListener('touchstart', function (e) {
      var vpRect = vp.getBoundingClientRect();
      if (e.touches.length === 2) {
        pinch = { dist: dist2(e.touches[0], e.touches[1]), cx: 0, cy: 0 };
        updatePinchCenter(e);
        touch.moved = true;          // 双指不算轻点
        return;
      }
      var t = e.touches[0];
      touch.id = t.identifier;
      touch.x = t.clientX; touch.y = t.clientY;
      touch.moved = false;
      touch.t0 = Date.now();
      touch.offX = t.clientX - vpRect.left; touch.offY = t.clientY - vpRect.top;
    }, { passive: true });

    vp.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinch) {
        e.preventDefault();
        var d = dist2(e.touches[0], e.touches[1]);
        var c = pinchCenter(e);
        if (pinch.dist > 0 && d > 0) zoomAt(c.x, c.y, d / pinch.dist);
        // 同时跟随两指中点平移
        view.x += c.x - pinch.cx;
        view.y += c.y - pinch.cy;
        applyTransform();
        pinch.dist = d; pinch.cx = c.x; pinch.cy = c.y;
        return;
      }
      if (e.touches.length === 1 && !pinch) {
        var t = e.touches[0];
        if (touch.id !== null && t.identifier !== touch.id) return;
        var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) {
          touch.moved = true;
          e.preventDefault();
        }
        if (touch.moved) {
          view.x += dx; view.y += dy;
          applyTransform();
        }
        touch.x = t.clientX; touch.y = t.clientY;
      }
    }, { passive: false });

    vp.addEventListener('touchend', function (e) {
      if (e.touches.length >= 1) return;
      var wasPinch = !!pinch;
      pinch = null;
      if (wasPinch) { touch.id = null; return; }

      var t = e.changedTouches && e.changedTouches[0];
      if (!t) { touch.id = null; return; }
      var dt = Date.now() - touch.t0;
      var vpRect = vp.getBoundingClientRect();
      var x = t.clientX, y = t.clientY;
      if (!touch.moved && dt < 520 && x >= vpRect.left && x <= vpRect.right && y >= vpRect.top && y <= vpRect.bottom) {
        var now = Date.now();
        var isDouble = (now - lastTap.t < 320) && Math.abs(x - lastTap.x) < 26 && Math.abs(y - lastTap.y) < 26;
        lastTap = { t: now, x: x, y: y };
        if (isDouble) {
          // 双击：放大一级；已放得较大则回到全图
          if (view.scale < 1.5) zoomAt(x, y, 1.6); else fit();
          G.audio.play('click');
        } else {
          var cid = pickCityAt(x, y);
          if (cid) { G.audio.play('click'); G.main.selectCity(cid); }
        }
      }
      touch.id = null;
    }, { passive: true });

    vp.addEventListener('touchcancel', function () { pinch = null; touch.id = null; }, { passive: true });

    /* iOS Safari 的页面级手势也拦掉，避免整页被缩放 */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (name) {
      vp.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
    });

    function updatePinchCenter(e) { var c = pinchCenter(e); pinch.cx = c.x; pinch.cy = c.y; }
    function pinchCenter(e) {
      return {
        x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        y: (e.touches[0].clientY + e.touches[1].clientY) / 2
      };
    }
  }

  function init(g) {
    game = g;
    loadOverrides();
    loadLabelSize();
    bindOnce();
    var vp = viewport();
    if (vp) {
      view.scale = 0.6;
      fit();
    }
    render();
    applyLabelSize();
    var mine = M.citiesOf(game, game.playerFactionId);
    if (mine.length) {
      // 手机上地图较小：一开始就放大到自家城池附近，便于阅读地名与点选
      var compact = isTouchDevice() || window.innerWidth <= 820;
      var startScale = compact ? 1.0 : Math.max(0.62, view.scale);
      centerOnCity(mine[0], startScale);
    }
  }

  /* 是否触屏设备（含手机/平板） */
  function isTouchDevice() {
    if (typeof window === 'undefined') return false;
    return ('ontouchstart' in window) ||
      (navigator && navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  /* ---------------- 校准工具 ---------------- */
  function toggleCalib() {
    calibMode = !calibMode;
    render();
    G.ui.toast(calibMode ? '校准模式：拖动城市圆点即可调整位置，完成后点“导出坐标”' : '已退出校准模式', 'good');
    return calibMode;
  }

  function exportCalib() {
    var data = {};
    Object.keys(overrides).forEach(function (k) { data[k] = overrides[k]; });
    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', text: '把下面这段坐标发给开发者，即可把它们固化为默认坐标。当前共 ' + Object.keys(data).length + ' 座城市被手工调整。' }),
      U.el('div', { class: 'field' }, [
        U.el('textarea', {
          style: { width: '100%', height: '220px', fontFamily: 'monospace', fontSize: '12px' },
          text: JSON.stringify(data, null, 0)
        })
      ]),
      U.el('div', { class: 'muted', text: '提示：清空后点“应用”可恢复按经纬度自动定位。' })
    ]);
    var ta = null;
    G.ui.modal({
      title: '导出城市坐标（px）', body: body, width: '560px',
      actions: [
        { label: '复位为自动定位', kind: 'ghost', onClick: function () {
          overrides = {}; saveOverrides(); render(); G.ui.closeModal(); G.ui.toast('已恢复自动定位', 'good');
        } },
        { label: '应用', kind: 'primary', onClick: function () {
          var box = U.qs('.modal textarea');
          try {
            ta = JSON.parse(box.value || '{}');
            overrides = ta; saveOverrides(); render(); G.ui.closeModal(); G.ui.toast('已应用新的坐标', 'good');
          } catch (e) { G.ui.toast('JSON 格式有误', 'bad'); }
        } },
        { label: '关闭', kind: 'ghost' }
      ]
    });
  }

  function showLegend() {
    var rows = Object.keys(game.factions).map(function (fid) { return game.factions[fid]; })
      .filter(function (f) { return M.citiesOf(game, f.id).length > 0; })
      .map(function (f) {
        return U.el('div', { class: 'pick-row' }, [
          U.el('span', { style: { display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: f.color, marginRight: '8px' } }),
          U.el('span', { text: f.name + (f.isPlayer ? '（我方）' : (f.rebel ? '（叛乱势力）' : '')) }),
          U.el('span', { class: 'meta', text: '城 ' + M.citiesOf(game, f.id).length + '　名气 ' + U.fmtRound(f.fame) })
        ]);
      });
    G.ui.modal({
      title: '势力图例', body: U.el('div', { class: 'pick-list' }, rows),
      actions: [{ label: '关闭', kind: 'primary' }]
    });
  }

  return {
    init: init, render: render, fit: fit, centerOnCity: centerOnCity, setSelected: setSelected,
    toggleCalib: toggleCalib, exportCalib: exportCalib, showLegend: showLegend,
    cycleLabelSize: cycleLabelSize, isTouchDevice: isTouchDevice,
    zoom: function (factor) {
      var vp = viewport();
      var cx = vp.clientWidth / 2, cy = vp.clientHeight / 2;
      var before = { x: (cx - view.x) / view.scale, y: (cy - view.y) / view.scale };
      view.scale = Math.max(0.3, Math.min(3, view.scale * factor));
      view.x = cx - before.x * view.scale;
      view.y = cy - before.y * view.scale;
      applyTransform();
    }
  };
})();
