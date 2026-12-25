/* 音效：使用 WebAudio 现场合成，无需外部音频文件 */
var G = (window.G = window.G || {});

G.audio = (function () {
  var KEY = 'zhanguo.audio.v1';
  var ctx = null;
  var settings = { volume: 0.55, muted: false };

  function loadSettings() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (typeof s.volume === 'number') settings.volume = Math.max(0, Math.min(1, s.volume));
        if (typeof s.muted === 'boolean') settings.muted = s.muted;
      }
    } catch (e) { /* 忽略 */ }
  }
  function saveSettings() {
    try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {}
  }

  function ac() {
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { ctx = new Ctor(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function gain(v) { return settings.muted ? 0 : settings.volume * v; }

  function tone(freq, dur, type, vol, delay, freq2) {
    var c = ac();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator();
    var gnode = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (freq2) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq2), t0 + dur);
    var v = gain(vol === undefined ? 0.3 : vol);
    gnode.gain.setValueAtTime(0.0001, t0);
    gnode.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + 0.012);
    gnode.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gnode); gnode.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noise(dur, vol, freq, delay) {
    var c = ac();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq || 900;
    f.Q.value = 0.8;
    var gnode = c.createGain();
    gnode.gain.value = gain(vol === undefined ? 0.35 : vol);
    src.connect(f); f.connect(gnode); gnode.connect(c.destination);
    src.start(t0);
  }

  var SFX = {
    click: function () { tone(660, 0.05, 'square', 0.14); },
    confirm: function () { tone(523, 0.09, 'triangle', 0.2); tone(784, 0.12, 'triangle', 0.18, 0.07); },
    error: function () { tone(200, 0.16, 'sawtooth', 0.16, 0, 140); },
    coin: function () { tone(988, 0.07, 'triangle', 0.18); tone(1319, 0.1, 'triangle', 0.14, 0.05); },
    drum: function () { noise(0.22, 0.4, 160); tone(90, 0.24, 'sine', 0.3, 0, 55); },
    march: function () { noise(0.3, 0.22, 420); tone(160, 0.22, 'triangle', 0.16, 0.02, 110); },
    battle: function () {
      noise(0.35, 0.45, 1200);
      noise(0.3, 0.4, 500, 0.06);
      tone(140, 0.34, 'sawtooth', 0.22, 0, 70);
    },
    victory: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.22, i * 0.11); });
      noise(0.5, 0.18, 1800, 0.42);
    },
    defeat: function () {
      [440, 370, 294, 220].forEach(function (f, i) { tone(f, 0.3, 'sine', 0.22, i * 0.14); });
    },
    turn: function () { tone(392, 0.16, 'triangle', 0.18); tone(587, 0.2, 'triangle', 0.16, 0.12); }
  };

  function play(name) {
    if (settings.muted || settings.volume <= 0) return;
    var fn = SFX[name];
    if (fn) { try { fn(); } catch (e) { /* 音频失败不影响游戏 */ } }
  }

  function setVolume(v) { settings.volume = Math.max(0, Math.min(1, v)); saveSettings(); }
  function setMuted(m) { settings.muted = !!m; saveSettings(); }
  function getSettings() { return { volume: settings.volume, muted: settings.muted }; }

  loadSettings();

  return {
    play: play, setVolume: setVolume, setMuted: setMuted,
    getSettings: getSettings, loadSettings: loadSettings, saveSettings: saveSettings
  };
})();
