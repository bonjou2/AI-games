/* 通用工具：可存档的伪随机数、数值格式化、地理距离、DOM 助手 */
var G = (window.G = window.G || {});

G.util = (function () {
  var state = 20260101 >>> 0;

  function seed(s) { state = (s >>> 0) || 1; }
  function getState() { return state >>> 0; }
  function setState(s) { state = (s >>> 0) || 1; }

  function next() { // mulberry32
    state = (state + 0x6D2B79F5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(a, b) { return a + next() * (b - a); }
  function int(a, b) { return Math.floor(a + next() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(next() * arr.length)]; }
  /* p 为百分数（0~100），与规则文档中的“%”一致 */
  function chancePct(p) { return next() * 100 < p; }
  function chance(p) { return next() < p; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(next() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function weighted(items, weightFn) {
    var total = 0, i;
    for (i = 0; i < items.length; i++) total += weightFn(items[i]);
    if (total <= 0) return items.length ? items[0] : null;
    var r = next() * total;
    for (i = 0; i < items.length; i++) {
      r -= weightFn(items[i]);
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function round2(v) { return Math.round(v * 100) / 100; }

  /* 文档要求“数值只显示整数，实则保留两位小数” */
  function fmt(v) { return String(Math.floor(v + 1e-9)); }
  function fmtRound(v) { return String(Math.round(v)); }

  function haversine(lon1, lat1, lon2, lat2) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  var uidSeq = 1;
  function uid(prefix) { return (prefix || 'x') + (uidSeq++); }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---- DOM 助手 ---- */
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') { for (var s in v) e.style[s] = v[s]; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'dataset') { for (var d in v) e.dataset[d] = v[d]; }
        else e.setAttribute(k, v);
      }
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    }
    return e;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function fmtMoney(v) { return fmt(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  return {
    seed: seed, getState: getState, setState: setState,
    next: next, range: range, int: int, pick: pick,
    chancePct: chancePct, chance: chance, shuffle: shuffle, weighted: weighted,
    clamp: clamp, round2: round2, fmt: fmt, fmtRound: fmtRound, fmtMoney: fmtMoney,
    haversine: haversine, uid: uid, clone: clone,
    el: el, clear: clear, qs: qs, qsa: qsa
  };
})();
