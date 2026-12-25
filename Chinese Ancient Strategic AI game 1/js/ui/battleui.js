/* 战争界面：玩家作为进攻方或防守方时的逐回合操作 */
var G = (window.G = window.G || {});

G.battleui = (function () {
  var U = G.util, M = G.model, B = G.battle, C = G.CFG;

  var game = null, b = null;
  var isAttacker = false, isDefender = false;
  var phase = null;              // 'attacker' | 'defender' | 'ended'
  var draftAlloc = null;         // 防守方草稿
  var lastRoundCount = 0;

  function root() { return U.qs('#battle-root'); }

  function open(battle) {
    game = G.main.game;
    b = battle;
    isAttacker = b.attackerFactionId === game.playerFactionId;
    isDefender = b.defenderFactionId === game.playerFactionId;
    G.ui.closeAllModals();
    U.qs('#screen-battle').classList.remove('hidden');
    var bg = U.qs('#battle-bg');
    bg.style.backgroundImage = 'url("assets/' + (isAttacker ? 'attack.png' : 'defense.png') + '")';
    lastRoundCount = 0;
    startRound();
  }

  function close() {
    U.qs('#screen-battle').classList.add('hidden');
    b = null; draftAlloc = null; phase = null;
  }

  function startRound() {
    if (!b || b.ended) { phase = 'ended'; render(); return; }
    if (isDefender) {
      phase = 'defender';
      draftAlloc = defaultDefenderAlloc();
      render();
      return;
    }
    if (!isAttacker) {
      // 玩家未参战（理论上不会出现）：直接推演
      G.ai.autoBattle(game, b);
      phase = 'ended';
      render();
      return;
    }
    var alloc = G.ai.defenderAlloc(game, b);
    B.setDefenderAlloc(game, b, alloc);
    phase = 'attacker';
    render();
  }

  function defaultDefenderAlloc() {
    var total = B.defenderTotalLive(game, b);
    var officials = B.defenderOfficials(game, b.cityId).slice().sort(function (x, y) {
      return (y.martial + y.strategy) - (x.martial + x.strategy);
    });
    var alloc = {};
    var base = Math.floor(total / 3);
    var rest = total - base * 3;
    var idx = 0;
    B.DIR_KEYS.forEach(function (k) {
      var n = base + (idx < rest ? 1 : 0);
      idx++;
      alloc[k] = { soldiers: Math.max(total > 0 ? 1 : 0, n), generalIds: officials.slice(0, 2).map(function (p) { return p.id; }) };
    });
    return alloc;
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var r = root();
    if (!r || !b) return;
    U.clear(r);
    var cityName = G.data.cityName(b.cityId);
    var atkFac = game.factions[b.attackerFactionId];
    var defFac = game.factions[b.defenderFactionId];
    var army = game.armies[b.attackerArmyId];

    var main = U.el('div', { class: 'battle-main' });
    var side = U.el('div', { class: 'battle-side' });

    main.appendChild(U.el('div', { class: 'battle-title' }, [
      U.el('h2', { text: cityName + (isAttacker ? '攻坚战' : '保卫战') }),
      U.el('span', { class: 'tag', text: '第 ' + (b.round + (b.ended ? 0 : 1)) + ' 回合' }),
      U.el('span', { class: 'tag', text: '攻方 ' + (atkFac ? atkFac.name : '') +
        (army ? '·' + M.armyName(game, army) : '') + '　' + U.fmt(army ? army.soldiers : 0) + ' 兵' }),
      U.el('span', { class: 'tag', text: '守方 ' + (defFac ? defFac.name : '') + '　' + U.fmt(B.defenderTotalLive(game, b)) + ' 兵' }),
      U.el('span', { class: 'tag', text: isAttacker ? '我方进攻（进攻.png）' : (isDefender ? '我方防守（防守.png）' : '观战') })
    ]));

    main.appendChild(renderBoard());

    if (phase === 'attacker') main.appendChild(renderAttackerControls());
    else if (phase === 'defender') main.appendChild(renderDefenderControls());
    else main.appendChild(renderResult());

    side.appendChild(renderSideCards());
    r.appendChild(main);
    r.appendChild(side);
  }

  function renderBoard() {
    var board = U.el('div', { class: 'battle-board' });
    B.DIR_KEYS.forEach(function (k) {
      var alloc = b.defender.alloc[k];
      var defGens = alloc.generalIds.map(function (id) { return M.person(game, id); }).filter(Boolean);
      var atkPool = b.attacker.dirs[k];
      var atkGens = atkPool.generalIds.map(function (id) { return M.person(game, id); }).filter(Boolean);
      var lastHit = lastRoundCount && b.report[b.report.length - 1] && b.report[b.report.length - 1].dir === k;
      var col = U.el('div', { class: 'dir-column' + (lastHit ? ' hit' : '') }, [
        U.el('div', { class: 'dir-name', text: B.dirLabel(k) }),
        U.el('div', { class: 'dir-troops' }, [
          U.el('div', {}, [U.el('span', { class: 'side-tag', text: '守军' }), U.el('span', { class: 'v', text: U.fmt(alloc.soldiers) })]),
          U.el('div', {}, [U.el('span', { class: 'side-tag', text: '攻军' }), U.el('span', { class: 'v', text: U.fmt(atkPool.soldiers) })])
        ]),
        U.el('div', { class: 'side-tag', text: '守将' }),
        U.el('div', { class: 'chips' }, defGens.length ? defGens.map(function (p) {
          return U.el('span', { class: 'chip', text: p.name + ' 武' + p.martial + ' 谋' + p.strategy });
        }) : [U.el('span', { class: 'chip', text: '（无名守将）' })]),
        U.el('div', { class: 'side-tag', text: '攻将（已出战）' }),
        U.el('div', { class: 'chips' }, atkGens.length ? atkGens.map(function (p) {
          return U.el('span', { class: 'chip', text: p.name });
        }) : [U.el('span', { class: 'chip', text: '（未投入）' })])
      ]);
      board.appendChild(col);
    });
    return board;
  }

  function renderAttackerControls() {
    var avail = B.attackerAvailableGenerals(game, b);
    var maxCommit = B.attackerMaxCommit(game, b);
    var army = game.armies[b.attackerArmyId];
    var selGen = avail.length ? avail[0].id : null;
    var selDir = B.DIR_KEYS[0];

    var genList = U.el('div', { class: 'chips' });
    avail.forEach(function (p, i) {
      var chip = U.el('div', {
        class: 'general-chip' + (i === 0 ? ' on' : ''),
        style: i === 0 ? { borderColor: 'rgba(255,215,154,.9)' } : null,
        onclick: function () {
          selGen = p.id;
          Array.prototype.slice.call(genList.children).forEach(function (c) { c.style.borderColor = ''; });
          chip.style.borderColor = 'rgba(255,215,154,.9)';
        }
      }, [
        U.el('div', { class: 'face', text: p.name.slice(0, 1) }),
        U.el('div', {}, [
          U.el('div', { class: 'nm', text: p.name }),
          U.el('div', { class: 'st', text: '武 ' + p.martial + '　谋 ' + p.strategy + '　武力+谋略 ' + (p.martial + p.strategy) })
        ])
      ]);
      genList.appendChild(chip);
    });

    var numInput = U.el('input', { type: 'number', min: '1', max: String(Math.max(1, maxCommit)), value: String(Math.max(1, maxCommit)) });
    var range = U.el('input', { type: 'range', min: '1', max: String(Math.max(1, maxCommit)), value: numInput.value });
    range.addEventListener('input', function () { numInput.value = range.value; });
    numInput.addEventListener('input', function () { range.value = numInput.value; });

    var dirRow = U.el('div', { class: 'chips' });
    B.DIR_KEYS.forEach(function (k, i) {
      var chip = U.el('div', {
        class: 'general-chip' + (i === 0 ? ' on' : ''),
        style: i === 0 ? { borderColor: 'rgba(255,215,154,.9)' } : null,
        onclick: function () {
          selDir = k;
          Array.prototype.slice.call(dirRow.children).forEach(function (c) { c.style.borderColor = ''; });
          chip.style.borderColor = 'rgba(255,215,154,.9)';
        }
      }, [
        U.el('div', {}, [
          U.el('div', { class: 'nm', text: B.dirLabel(k) }),
          U.el('div', { class: 'st', text: '守军 ' + U.fmt(b.defender.alloc[k].soldiers) })
        ])
      ]);
      dirRow.appendChild(chip);
    });

    var box = U.el('div', { class: 'card-block' }, [
      U.el('h3', { text: '本回合进攻部署' }),
      U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: '选择出战将领（每人一次战斗只能出战一次）、投入士兵数（不超过本军士兵的 2/3，上限 ' + U.fmt(maxCommit) + '）与进攻方向。' }),
      U.el('div', { class: 'note', style: { marginBottom: '8px' }, text: '可出战将领共 ' + avail.length + ' 人 —— 每名将领只能出战一次，因此本战最多还能打 ' + avail.length + ' 个回合；将领用尽仍不能破城即退兵。' }),
      U.el('div', { class: 'side-tag', text: '出战将领（可出战 ' + avail.length + ' 人）' }),
      genList,
      U.el('div', { class: 'field', style: { marginTop: '10px' } }, [
        U.el('label', { text: '投入士兵' }),
        numInput, range
      ]),
      U.el('div', { class: 'side-tag', text: '进攻方向' }),
      dirRow,
      U.el('div', { class: 'battle-actions', style: { marginTop: '12px' } }, [
        U.el('button', {
          class: 'btn primary', text: '出战',
          onclick: function () {
            var res = B.commitAttacker(game, b, { dir: selDir, generalId: selGen, soldiers: parseInt(numInput.value, 10) || 0 });
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('battle');
            afterRound();
          }
        }),
        U.el('button', {
          class: 'btn ghost', text: '按兵不动（不消耗将领）',
          onclick: function () {
            B.commitAttacker(game, b, { hold: true });
            G.audio.play('click');
            afterRound();
          }
        }),
        U.el('button', {
          class: 'btn danger', text: '撤退（退回' + G.data.cityName(b.originCityId) + '）',
          onclick: function () {
            G.ui.confirm('撤退',
              '撤退将结束本次进攻：军队退回' + G.data.cityName(b.originCityId) +
              '，已损失的士兵无法恢复，名气 -2%（未破城即退兵，不再恋战）。',
              function () {
                var r = B.attackerRetreat(game, b);
                if (!r.ok) { G.audio.play('error'); G.ui.toast(r.msg, 'bad'); return; }
                G.audio.play('march');
                G.ui.toast('我军已退回 ' + G.data.cityName(r.to), 'good');
                afterRound();
              }, '撤退');
          }
        })
      ])
    ]);
    return box;
  }

  function renderDefenderControls() {
    var total = B.defenderTotalLive(game, b);
    var officials = B.defenderOfficials(game, b.cityId);
    var retreatTargets = B.defenderRetreatTargets(game, b);
    var inputs = {};

    var rows = B.DIR_KEYS.map(function (k) {
      var inp = U.el('input', { type: 'number', min: '0', max: String(total), value: String(draftAlloc[k].soldiers) });
      var rng = U.el('input', { type: 'range', min: '0', max: String(total), value: String(draftAlloc[k].soldiers) });
      rng.addEventListener('input', function () { inp.value = rng.value; draftAlloc[k].soldiers = parseInt(rng.value, 10) || 0; updateSum(); });
      inp.addEventListener('input', function () { rng.value = inp.value; draftAlloc[k].soldiers = parseInt(inp.value, 10) || 0; updateSum(); });
      inputs[k] = { inp: inp, rng: rng };
      return U.el('div', { class: 'field' }, [
        U.el('label', { text: B.dirLabel(k) + ' 守军士兵（该方向为 0 则城池失守）' }),
        inp, rng
      ]);
    });

    var sumLabel = U.el('div', { class: 'note' });
    function updateSum() {
      var s = B.DIR_KEYS.reduce(function (acc, k) { return acc + (draftAlloc[k].soldiers || 0); }, 0);
      sumLabel.textContent = '已分配 ' + U.fmt(s) + ' / ' + U.fmt(total) + ' 人' + (s === total ? '（已全部分配）' : '（系统会自动补齐/削减到全部守军）');
      sumLabel.style.borderLeftColor = s === total ? 'var(--jade)' : 'var(--gold)';
    }
    updateSum();

    var checkTable = U.el('div', {});
    if (!officials.length) {
      checkTable.appendChild(U.el('div', { class: 'muted', text: '城中没有可派出的官员，将按无名守将计算防守。' }));
    } else {
      officials.forEach(function (p) {
        var boxes = B.DIR_KEYS.map(function (k) {
          var on = draftAlloc[k].generalIds.indexOf(p.id) >= 0;
          var cb = U.el('input', {
            type: 'checkbox', checked: on ? 'checked' : null,
            onchange: function () {
              var arr = draftAlloc[k].generalIds.filter(function (x) { return x !== p.id; });
              if (cb.checked) {
                if (arr.length >= C.WAR.DEF_GENERALS_PER_DIR) { cb.checked = false; G.ui.toast('每个方向最多 2 名将领', 'bad'); return; }
                arr.push(p.id);
              }
              draftAlloc[k].generalIds = arr;
            }
          });
          return U.el('label', { style: { marginRight: '12px', fontSize: '12.5px' } }, [cb, B.dirLabel(k)]);
        });
        checkTable.appendChild(U.el('div', { style: { padding: '6px 0', borderBottom: '1px dashed rgba(246,236,216,.18)' } }, [
          U.el('div', { class: 'nm', text: p.name + '　武 ' + p.martial + '　谋 ' + p.strategy + '　艺 ' + p.art }),
          U.el('div', {}, boxes)
        ]));
      });
    }

    return U.el('div', { class: 'card-block' }, [
      U.el('h3', { text: '本回合防守布置' }),
      U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: '三个方向都必须有守军，否则城池失守。每方向最多 2 名将领（同一将领可兼顾多个方向）。' }),
      U.el('div', { class: 'battle-actions', style: { marginBottom: '10px' } }, [
        U.el('button', {
          class: 'btn ghost', text: '平均分配', onclick: function () {
            draftAlloc = defaultDefenderAlloc();
            render();
          }
        }),
        U.el('button', {
          class: 'btn ghost', text: '沿用上回合', onclick: function () {
            if (!b.report.length) { G.ui.toast('尚无战报', 'bad'); return; }
            var last = b.report[b.report.length - 1].defenderAlloc;
            draftAlloc = U.clone(last);
            render();
          }
        })
      ]),
      U.el('div', { class: 'kv-grid' }, rows),
      sumLabel,
      U.el('div', { class: 'side-tag', style: { marginTop: '10px' }, text: '各方向守将' }),
      checkTable,
      U.el('div', { class: 'battle-actions', style: { marginTop: '12px' } }, [
        U.el('button', {
          class: 'btn primary', text: '确定布防，迎战',
          onclick: function () {
            var res = B.setDefenderAlloc(game, b, draftAlloc);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            var atk = G.ai.attackerChoice(game, b);
            var r2 = B.commitAttacker(game, b, atk);
            if (!r2.ok) { G.ui.toast(r2.msg, 'bad'); return; }
            G.audio.play('battle');
            afterRound();
          }
        }),
        U.el('button', {
          class: 'btn ghost', text: '委任电脑打完', onclick: function () {
            var guard = 0;
            while (!b.ended && guard++ < 40) {
              B.setDefenderAlloc(game, b, G.ai.defenderAlloc(game, b));
              if (!B.commitAttacker(game, b, G.ai.attackerChoice(game, b)).ok) break;
            }
            afterRound();
          }
        }),
        U.el('button', {
          class: 'btn danger',
          text: retreatTargets.length
            ? ('撤退（弃城，退往 ' + G.data.cityName(retreatTargets[0]) + (retreatTargets.length > 1 ? ' 等' : '') + '）')
            : '撤退（无相邻己方城市）',
          disabled: retreatTargets.length ? null : 'disabled',
          onclick: function () { requestDefenderRetreat(); }
        })
      ]),
      U.el('div', { class: 'muted', style: { marginTop: '8px' }, text: retreatTargets.length
        ? '弃城撤退：守军与官员退往相邻的己方城市（可选 ' + retreatTargets.map(function (c) { return G.data.cityName(c); }).join('、') + '），该城随即归攻方所有。'
        : '弃城撤退：本城没有相邻的己方城市，无法撤退（死守到底或等待援军）。' })
    ]);
  }

  /* 守方撤退：选择退往哪座相邻友城 */
  function requestDefenderRetreat() {
    var targets = B.defenderRetreatTargets(game, b);
    if (!targets.length) { G.audio.play('error'); G.ui.toast('没有相邻的己方城市可以撤退', 'bad'); return; }
    function doRetreat(cid) {
      var r = B.defenderRetreat(game, b, cid);
      if (!r.ok) { G.audio.play('error'); G.ui.toast(r.msg, 'bad'); return; }
      G.audio.play('march');
      G.ui.closeModal();
      G.ui.toast('守军已退往 ' + G.data.cityName(r.to), 'good');
      afterRound();
    }
    if (targets.length === 1) {
      G.ui.confirm('弃城撤退', '守军与官员将退往' + G.data.cityName(targets[0]) + '，' +
        G.data.cityName(b.cityId) + '随即归攻方所有。确定撤退吗？', function () { doRetreat(targets[0]); }, '撤退');
      return;
    }
    G.ui.modal({
      title: '撤退方向',
      body: U.el('div', {}, [
        U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: '选择退往哪座相邻的己方城市（守军与官员一并撤走，该城归攻方所有）。' }),
        U.el('div', { class: 'pick-list' }, targets.map(function (cid) {
          return U.el('div', { class: 'pick-row', onclick: function () { doRetreat(cid); } }, [
            U.el('span', { text: G.data.cityName(cid) }),
            U.el('span', { class: 'meta', text: '驻军 ' + U.fmt(B.garrisonTotal(game, cid)) + ' 兵　太守 ' +
              ((M.person(game, game.cities[cid].governorId) || {}).name || '空缺') })
          ]);
        }))
      ])
    });
  }

  function afterRound() {
    lastRoundCount = b.round;
    if (b.ended) {
      phase = 'ended';
      G.audio.play(b.result === 'attackerWin' ? (isAttacker ? 'victory' : 'defeat') : (isDefender ? 'victory' : 'defeat'));
      render();
    } else {
      startRound();
    }
  }

  function renderResult() {
    var atkFac = game.factions[b.attackerFactionId];
    var defFac = game.factions[b.defenderFactionId];
    var win = b.result === 'attackerWin';
    var playerWin = (isAttacker && win) || (isDefender && !win);
    var cas = b.casualties;
    function names(list) { return list.length ? list.map(function (x) { return x.name; }).join('、') : '无'; }
    var bigText = win ? '攻方得城' : '守方守住';
    if (b.reason === 'attackerRetreat' && isAttacker) bigText = '我军撤退';
    if (b.reason === 'defenderRetreat') bigText = win ? '守军弃城' : bigText;
    var reasonText = {
      cityFallen: '守军某方向被全歼，城池失守。',
      generalsExhausted: '攻方所有将领均已出战过一轮，未能破城，只得退兵（多带几名将领就能多打几个回合）。',
      armyDestroyed: '攻方军队伤亡殆尽，无力再战。',
      roundCap: '战斗陷入僵持，攻方退兵。',
      defenderHeld: '守方守住了城池。',
      cityGone: '目标城市已不存在。',
      attackerRetreat: '攻方主动撤退，军队退回出发城市，保存了剩余兵力（名气 -2%）。',
      defenderRetreat: '守军弃城撤退，军队与官员退往相邻的己方城市，该城归攻方所有。'
    }[b.reason] || '';
    var playerText;
    if (b.reason === 'attackerRetreat' && isAttacker) playerText = '主动撤退（军队退回原城，名气 -2%）';
    else if (b.reason === 'defenderRetreat' && isDefender) playerText = '弃城撤退（军队与官员退往邻近友城）';
    else if (b.reason === 'defenderRetreat' && isAttacker) playerText = '攻方得城（守军弃城而走）';
    else playerText = playerWin ? '胜利（军队能力提升）' : '失利（名气 -5%）';
    return U.el('div', { class: 'card-block' }, [
      U.el('div', { class: 'battle-result ' + (playerWin ? 'win' : 'lose') }, [
        U.el('div', { class: 'big', text: bigText }),
        U.el('div', { class: 'muted', text: (atkFac ? atkFac.name : '') + ' → ' + G.data.cityName(b.cityId) + '：' +
          (b.reason === 'defenderRetreat' ? '守军弃城' : (win ? '城破' : '未能破城')) +
          (b.round ? '，共 ' + b.round + ' 回合' : '，未及交锋') }),
        U.el('div', { class: 'muted', style: { marginTop: '6px' }, text: reasonText })
      ]),
      U.el('div', { class: 'kv-grid', style: { marginTop: '10px' } }, [
        U.el('div', {}, [U.kv('攻方战死', names(cas.attackerDead))]),
        U.el('div', {}, [U.kv('攻方被俘', names(cas.attackerCaptured))]),
        U.el('div', {}, [U.kv('守方战死', names(cas.defenderDead))]),
        U.el('div', {}, [U.kv('守方被俘', names(cas.defenderCaptured))]),
        U.el('div', {}, [U.kv('守方撤走/逃脱', names(cas.defenderEscaped))]),
        U.el('div', {}, [U.kv('我方结果', playerText)])
      ]),
      U.el('div', { class: 'battle-actions', style: { marginTop: '14px' } }, [
        U.el('button', {
          class: 'btn primary wide', text: '结束战斗，返回地图',
          onclick: function () { G.audio.play('confirm'); G.main.afterBattle(b); }
        })
      ])
    ]);
  }

  function renderSideCards() {
    var army = game.armies[b.attackerArmyId];
    var logBox = U.el('div', { class: 'round-log' });
    if (!b.report.length) logBox.appendChild(U.el('div', { class: 'muted', text: '尚无交战记录。' }));
    b.report.slice().reverse().forEach(function (r) {
      var txt = '第 ' + r.round + ' 回合：';
      if (r.hold) txt += '攻方按兵不动。';
      else {
        var gen = M.person(game, r.generalId);
        txt += '攻方 ' + (gen ? gen.name : '?') + ' 率 ' + U.fmt(r.soldiers) + ' 兵攻' + B.dirLabel(r.dir) +
          '，守军损 ' + U.fmt(r.defLoss) + '，攻军损 ' + U.fmt(r.atkLoss) + '。';
      }
      logBox.appendChild(U.el('div', { class: 'r', html: txt }));
    });

    var atkOfficers = army ? M.officersOfArmy(game, army) : [];
    var defOfficers = B.defenderOfficials(game, b.cityId);
    return U.el('div', {}, [
      U.el('div', { class: 'card-block' }, [
        U.el('h3', { text: '战报' }), logBox
      ]),
      U.el('div', { class: 'card-block' }, [
        U.el('h3', { text: '攻方将领' + (army ? '（' + M.armyName(game, army) + '）' : '') }),
        U.el('div', { class: 'chips' }, atkOfficers.map(function (p) {
          return U.el('span', { class: 'chip', text: p.name + (b.attacker.used[p.id] ? '（已出战）' : '') });
        }))
      ]),
      U.el('div', { class: 'card-block' }, [
        U.el('h3', { text: '守方官员' }),
        U.el('div', { class: 'chips' }, defOfficers.length ? defOfficers.map(function (p) {
          return U.el('span', { class: 'chip', text: p.name });
        }) : [U.el('span', { class: 'chip', text: '（无）' })])
      ])
    ]);
  }

  return { open: open, close: close, render: render };
})();
