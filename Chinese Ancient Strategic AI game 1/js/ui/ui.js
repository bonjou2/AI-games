/* UI 基础件：提示条、模态框、人物方块、数值条 */
var G = (window.G = window.G || {});

G.ui = (function () {
  var U = G.util;

  function toast(msg, kind) {
    var layer = U.qs('#toast-layer');
    if (!layer) return;
    var node = U.el('div', { class: 'toast' + (kind ? ' ' + kind : ''), text: msg });
    layer.appendChild(node);
    setTimeout(function () {
      node.style.transition = 'opacity .3s';
      node.style.opacity = '0';
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 320);
    }, 2200);
  }

  var modalStack = [];

  function closeModal() {
    var top = modalStack.pop();
    var layer = U.qs('#modal-layer');
    if (top && top.parentNode) top.parentNode.removeChild(top);
    if (!modalStack.length && layer) layer.classList.add('hidden');
  }

  function closeAllModals() {
    while (modalStack.length) closeModal();
  }

  /* opts: {title, body(Node|string), actions:[{label,kind,onClick(close)}], width, onClose} */
  function modal(opts) {
    var layer = U.qs('#modal-layer');
    if (!layer) return { close: function () {} };
    layer.classList.remove('hidden');
    var body = U.el('div', { class: 'modal-body' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    var foot = null;
    if (opts.actions && opts.actions.length) {
      foot = U.el('div', { class: 'modal-foot' });
      opts.actions.forEach(function (a) {
        foot.appendChild(U.el('button', {
          class: 'btn ' + (a.kind || 'ghost'),
          text: a.label,
          onclick: function () {
            if (a.onClick) a.onClick(shim);
            else { G.audio.play('click'); closeModal(); }
          }
        }));
      });
    }

    var box = U.el('div', { class: 'modal parchment', style: opts.width ? { width: opts.width } : null }, [
      U.el('div', { class: 'modal-head' }, [
        U.el('span', { text: opts.title || '' }),
        U.el('button', { class: 'btn tiny ghost', text: '✕', onclick: function () { G.audio.play('click'); closeModal(); } })
      ]),
      body,
      foot
    ]);
    box.addEventListener('click', function (e) { e.stopPropagation(); });
    layer.appendChild(box);
    modalStack.push(box);

    var shim = { box: box, body: body, close: closeModal };
    if (opts.onClose) shim.onClose = opts.onClose;
    return shim;
  }

  function confirm(title, text, onOk, okLabel) {
    G.audio.play('click');
    return modal({
      title: title,
      body: U.el('div', { class: 'muted', text: text || '' }),
      actions: [
        { label: '取消', kind: 'ghost' },
        { label: okLabel || '确定', kind: 'primary', onClick: function () { closeModal(); if (onOk) onOk(); } }
      ]
    });
  }

  /* 人物方块：点击查看人物 */
  function personTile(person, post, opts) {
    opts = opts || {};
    var cls = 'person-tile' + (person ? '' : ' empty') + (opts.leader ? ' leader' : '');
    var face = U.el('div', { class: 'person-face', text: person ? person.name.slice(0, 2) : '空' });
    var tile = U.el('div', {
      class: cls,
      title: person ? (person.name + '｜' + (post || G.model.officeOf(opts.game, person.id))) : '（空缺）',
      onclick: function (e) {
        e.stopPropagation();
        G.audio.play('click');
        if (person && opts.onPerson) opts.onPerson(person);
        else if (!person && opts.onEmpty) opts.onEmpty();
      }
    }, [
      face,
      U.el('div', { class: 'person-name', text: person ? person.name : '—' }),
      U.el('div', { class: 'person-post', text: post || (person ? (person.dynasty || '') : '空缺') })
    ]);
    return tile;
  }

  function bar(value, max, kind) {
    var pct = Math.max(0, Math.min(100, max ? value / max * 100 : 0));
    return U.el('div', { class: 'bar' + (kind ? ' ' + kind : '') }, [
      U.el('i', { style: { width: pct.toFixed(1) + '%' } })
    ]);
  }

  function kv(k, v, kind) {
    return U.el('div', { class: 'kv' }, [
      U.el('span', { class: 'k', text: k }),
      U.el('span', { class: 'v' + (kind ? ' ' + kind : ''), text: v })
    ]);
  }

  function section(title, children) {
    return U.el('div', { class: 'section' }, [
      U.el('div', { class: 'section-title', text: title })
    ].concat(children || []));
  }

  function statLine(label, value, max) {
    return U.el('div', {}, [
      U.el('div', { class: 'kv' }, [
        U.el('span', { class: 'k', text: label }),
        U.el('span', { class: 'v', text: value })
      ]),
      max ? bar(value, max) : null
    ]);
  }

  var api = {
    toast: toast, modal: modal, closeModal: closeModal, closeAllModals: closeAllModals,
    confirm: confirm, personTile: personTile, bar: bar, kv: kv, section: section, statLine: statLine
  };
  /* 便捷别名：允许通过 G.util.xxx 调用界面助手（ui.js 加载后生效） */
  Object.keys(api).forEach(function (k) { G.util[k] = api[k]; });
  G.util.kvText = kv;

  return api;
})();
