/* 侧栏面板与功能对话框：城市 / 军队 / 臣子 */
var G = (window.G = window.G || {});

G.panels = (function () {
  var U = G.util, M = G.model, A = G.actions, R = G.rules, C = G.CFG;

  function g() { return G.main.game; }
  function pf() { return g().factions[g().playerFactionId]; }
  function panel() { return U.qs('#side-panel'); }

  /* 当前侧栏显示的内容（任免等操作后需要就地刷新，让人物图标立刻出现在职位上） */
  var currentView = null;

  function openPanel() {
    var p = panel();
    p.classList.remove('hidden');
    // 手机上侧栏变成底部抽屉，此时隐藏左下角工具条以免互相遮挡
    if (document.body) document.body.classList.add('sheet-open');
    return p;
  }
  function closePanel() {
    var p = panel();
    p.classList.add('hidden');
    if (document.body) document.body.classList.remove('sheet-open');
    U.clear(p);
    currentView = null;
    G.mapView.setSelected(null);
  }

  /* 重新渲染当前侧栏视图（城市/军队）；视图失效则回退或关闭 */
  function refreshCurrent() {
    if (!currentView) return;
    var game = g();
    if (!game) return;
    if (currentView.type === 'army') {
      var a = game.armies[currentView.id];
      if (a) { showArmy(a.id); return; }
      currentView = { type: 'city', id: currentView.cityId || null };
    }
    if (currentView.type === 'city') {
      if (currentView.id && game.cities[currentView.id]) { showCity(currentView.id); return; }
      closePanel();
    }
  }

  function head(title, sub, backTo) {
    var left = U.el('div', {}, [
      U.el('div', { class: 'panel-title' }, [
        title,
        sub ? U.el('small', { text: sub }) : null
      ])
    ]);
    var right = U.el('div', { class: 'btn-row' }, [
      backTo ? U.el('button', { class: 'btn tiny ghost', text: '← 返回', onclick: function () { G.audio.play('click'); backTo(); } }) : null,
      U.el('button', { class: 'btn tiny ghost', text: '✕', onclick: function () { G.audio.play('click'); closePanel(); } })
    ]);
    return U.el('div', { class: 'panel-head' }, [left, right]);
  }

  function btn(label, kind, onClick, disabled) {
    return U.el('button', {
      class: 'btn ' + (kind || 'ghost'), text: label, disabled: disabled || null,
      onclick: function () { if (disabled) return; G.audio.play('click'); onClick(); }
    });
  }

  /* ---------------- 城市面板 ---------------- */
  /* 敌方城市只显示「太守」与「人口」两项（其余需靠斥候与实战获知） */
  function showEnemyCity(game, cityId) {
    var c = game.cities[cityId];
    var meta = G.data.cityMeta(cityId);
    var fac = game.factions[c.ownerId];
    var gov = M.person(game, c.governorId);
    currentView = { type: 'city', id: cityId };
    G.mapView.setSelected(cityId);

    var p = openPanel();
    U.clear(p);
    p.appendChild(head(meta.name, meta.modern ? '今 ' + meta.modern : '', null));

    var body = U.el('div', { class: 'panel-body' });
    body.appendChild(U.el('div', { class: 'muted', style: { marginBottom: '10px' } }, [
      U.el('div', { text: '归属：' + (fac ? fac.name : '无主') + (meta.region ? '　' + meta.region : '') })
    ]));
    body.appendChild(U.el('div', { class: 'section' }, [
      U.el('div', { class: 'section-title', text: '已知情报' }),
      U.el('div', { class: 'kv-grid' }, [
        U.el('div', {}, [U.kvText('太守', gov ? gov.name : '空缺')]),
        U.el('div', {}, [U.kvText('人口', U.fmt(c.population))])
      ])
    ]));
    body.appendChild(U.el('div', { class: 'note', text: '敌方城市只能探得太守与人口，其余虚实需在战阵上亲自揭晓。' }));
    p.appendChild(body);
  }

  function showCity(cityId) {
    var game = g();
    var c = game.cities[cityId];
    if (!c) return;
    var meta = G.data.cityMeta(cityId);
    var fac = game.factions[c.ownerId];
    var mine = c.ownerId === game.playerFactionId;
    if (!mine) { showEnemyCity(game, cityId); return; }
    var gov = M.person(game, c.governorId);
    var ass = c.assistantIds.map(function (id) { return M.person(game, id); });
    var armies = M.armiesInCity(game, cityId);
    var soldiers = M.soldiersInCity(game, cityId);
    currentView = { type: 'city', id: cityId };
    G.mapView.setSelected(cityId);

    var p = openPanel();
    U.clear(p);

    p.appendChild(head(meta.name, meta.modern ? '今 ' + meta.modern : '', null));

    var body = U.el('div', { class: 'panel-body' });

    // 概况
    body.appendChild(U.el('div', { class: 'muted', style: { marginBottom: '10px' } }, [
      U.el('div', { text: '归属：' + (fac ? fac.name : '无主') + '（我方）' + '　' + (meta.region || '') }),
      U.el('div', { text: '太守：' + (gov ? gov.name : '空缺') + '　主簿：' + (ass.filter(Boolean).map(function (x) { return x.name; }).join('、') || '空缺') })
    ]));

    // 数据
    var income = R.cityIncome(c);
    var foodGrow = R.foodGrowth(c, gov);
    var foodNet = foodGrow - soldiers;
    var kvGrid = U.el('div', { class: 'kv-grid' }, [
      U.el('div', {}, [U.kvText('民心', U.fmtRound(c.solidity)), U.bar(c.solidity, 100)]),
      U.el('div', {}, [U.kvText('物产', U.fmtRound(c.supply)), U.bar(c.supply, 100)]),
      U.el('div', {}, [U.kvText('防御', U.fmtRound(c.defense)), U.bar(c.defense, 100)]),
      U.el('div', {}, [U.kvText('税率', U.fmtRound(c.tax)), U.bar(c.tax, 50, 'red')]),
      U.el('div', {}, [U.kvText('粮食', U.fmt(c.food), c.food < 0 ? 'warn' : '')]),
      U.el('div', {}, [U.kvText('人口', U.fmt(c.population))]),
      U.el('div', {}, [U.kvText('驻军', armies.length + ' 支 / ' + U.fmt(soldiers) + ' 兵')]),
      U.el('div', {}, [U.kvText('每回合金钱', '+' + U.fmt(income), 'good')]),
      U.el('div', {}, [U.kvText('每回合粮净增',
        (foodGrow >= 0 ? '+' : '') + U.fmt(foodGrow) + ' − ' + U.fmt(soldiers) + ' = ' + (foodNet >= 0 ? '+' : '') + U.fmt(foodNet),
        foodNet < 0 ? 'warn' : 'good')])
    ]);
    body.appendChild(U.el('div', { class: 'section' }, [U.el('div', { class: 'section-title', text: '城市数据' }), kvGrid]));

    // 警示
    var warns = [];
    if (!gov) warns.push('无太守：民心与粮食增长大幅下降（由吏员代管，效率约三分之一）');
    if (c.food < 0) warns.push('粮食为负：每回合民心 -2、人口 -10%');
    if (c.food < C.CITY.FOOD_REBEL) warns.push('粮食低于 -30000：城市将叛乱，驻军与官员会独立');
    if (c.solidity < C.CITY.REBEL_SOLIDITY) warns.push('民心低于 20：每回合有 1% 概率叛乱，并可能损失粮食');
    if (soldiers === 0) warns.push('城中无兵：敌军来攻将直接失守');
    warns.forEach(function (w) {
      body.appendChild(U.el('div', { class: 'warn-note', style: { marginBottom: '8px' }, text: w }));
    });

    // 官员
    var slotBox = U.el('div', { class: 'slots' }, [
      U.personTile(gov, '太守', { game: game, onPerson: showPerson, onEmpty: mine ? function () { appointCity(cityId, 'governor', 0); } : null }),
      U.personTile(ass[0], '主簿一', { game: game, onPerson: showPerson, onEmpty: mine ? function () { appointCity(cityId, 'assistant', 0); } : null }),
      U.personTile(ass[1], '主簿二', { game: game, onPerson: showPerson, onEmpty: mine ? function () { appointCity(cityId, 'assistant', 1); } : null })
    ]);
    body.appendChild(U.el('div', { class: 'section' }, [U.el('div', { class: 'section-title', text: '官员任免' }), slotBox]));

    // 驻军
    var armyBox = U.el('div', {});
    if (!armies.length) armyBox.appendChild(U.el('div', { class: 'muted', text: '城中暂无驻军。' }));
    armies.forEach(function (a) {
      var officers = M.officersOfArmy(game, a).map(function (x) { return x.name; }).join('、') || '无主官';
      armyBox.appendChild(U.el('div', { class: 'army-card', onclick: function () { G.audio.play('click'); showArmy(a.id); } }, [
        U.el('div', { class: 'army-head' }, [
          U.el('span', { class: 'name', text: M.armyName(game, a) + '　士兵 ' + U.fmt(a.soldiers) + (a.moved ? '（已行动）' : '') }),
          U.el('span', { class: 'muted', text: (a.ownerId === game.playerFactionId) ? '我方' : (game.factions[a.ownerId] || {}).name })
        ]),
        U.el('div', { class: 'army-stats' }, [
          U.el('span', {}, ['进攻 ', U.el('b', { text: U.round2(a.attack) })]),
          U.el('span', {}, ['防守 ', U.el('b', { text: U.round2(a.defense) })]),
          U.el('span', {}, ['机动 ', U.el('b', { text: U.round2(a.movability) })])
        ]),
        U.el('div', { class: 'muted', text: '主官：' + officers })
      ]));
    });
    body.appendChild(U.el('div', { class: 'section' }, [U.el('div', { class: 'section-title', text: '驻军' }), armyBox]));

    // 功能（自己的城市）
    var costs = [];
    if (!A.isFree('recruit')) costs.push('征兵');
    if (!A.isFree('seek')) costs.push('求贤');
    if (!A.isFree('build')) costs.push('建设');
    body.appendChild(U.el('div', { class: 'note', style: { marginBottom: '10px' }, text: '当前精力 ' + game.energy + '；每人次' + (costs.join('、') || '—') + '消耗 1 点精力；征税与任免不耗精力。' }));
    body.appendChild(U.el('div', { class: 'section' }, [
      U.el('div', { class: 'section-title', text: '城市功能' }),
      U.el('div', { class: 'btn-row' }, [
        btn('征兵', 'primary', function () { actRecruit(cityId); }),
        btn('求贤', 'primary', function () { actSeek(cityId); }),
        btn('征税', 'ghost', function () { actTax(cityId); }),
        btn('建设', 'primary', function () { actBuild(cityId); }),
        btn('任免', 'ghost', function () { appointCity(cityId, 'governor', 0); })
      ])
    ]));

    p.appendChild(body);
  }

  /* ---------------- 军队命名 ---------------- */
  function actRenameArmy(armyId) {
    var game = g();
    var a = game.armies[armyId];
    if (!a) return;
    var input = U.el('input', {
      type: 'text', maxlength: String(C.ARMY.NAME_MAX), value: a.name || '',
      placeholder: '如：虎豹骑、陷阵营（最多 ' + C.ARMY.NAME_MAX + ' 字）'
    });
    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', style: { marginBottom: '8px' },
        text: '当前：' + M.armyName(game, a) + (a.name ? '' : '（自动命名，随所在城市变化）') + '。留空则恢复自动命名。' }),
      U.el('div', { class: 'field' }, [U.el('label', { text: '军名' }), input])
    ]);
    G.ui.modal({
      title: '为军队命名', body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '确定', kind: 'primary', onClick: function (shim) {
            var res = A.renameArmy(game, pf(), armyId, input.value);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('confirm');
            G.ui.toast(res.name ? '此军定名「' + res.name + '」' : '已恢复自动命名', 'good');
            shim.close();
            showArmy(armyId);
            G.main.refresh();
          }
        }
      ]
    });
    setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 30);
  }

  /* ---------------- 军队面板 ---------------- */
  function showArmy(armyId) {
    var game = g();
    var a = game.armies[armyId];
    if (!a) return;
    var mine = a.ownerId === game.playerFactionId;
    var fac = game.factions[a.ownerId];
    var cityId = a.cityId;
    var city = game.cities[cityId];
    currentView = { type: 'army', id: armyId, cityId: cityId };
    G.mapView.setSelected(cityId);

    var p = openPanel();
    U.clear(p);
    var titleNode = U.el('div', { class: 'panel-title' }, [
      M.armyName(game, a),
      U.el('small', { text: (fac ? fac.name : '') + (a.name ? '' : '（未命名）') })
    ]);
    var renameBtn = U.el('button', {
      class: 'btn tiny ghost', text: '✎ 命名', title: '为这支军队命名',
      onclick: function () { G.audio.play('click'); actRenameArmy(armyId); }
    });
    p.appendChild(U.el('div', { class: 'panel-head' }, [
      U.el('div', {}, [titleNode]),
      U.el('div', { class: 'btn-row' }, [
        mine ? renameBtn : null,
        U.el('button', { class: 'btn tiny ghost', text: '← 返回', onclick: function () { G.audio.play('click'); showCity(cityId); } }),
        U.el('button', { class: 'btn tiny ghost', text: '✕', onclick: function () { G.audio.play('click'); closePanel(); } })
      ])
    ]));

    var body = U.el('div', { class: 'panel-body' });

    var st = G.fx.armyStats(game, a);
    function statVal(base, bonus) {
      return U.round2(base) + (bonus ? '（名臣 +' + bonus + '）' : '') + ' / ' + C.ARMY.STAT_MAX;
    }
    body.appendChild(U.el('div', { class: 'kv-grid' }, [
      U.el('div', {}, [U.kv('士兵', U.fmt(a.soldiers))]),
      U.el('div', {}, [U.kv('进攻', statVal(st.attack, st.bonusAttack))]),
      U.el('div', {}, [U.kv('防守', statVal(st.defense, st.bonusDefense))]),
      U.el('div', {}, [U.kv('机动', statVal(st.movability, st.bonusMovability))]),
      U.el('div', {}, [U.kv('本回合行动', a.moved ? '已行动' : '可行动')]),
      U.el('div', {}, [U.kv('城中粮食', U.fmt(city.food))])
    ]));
    if (st.bonusAttack || st.bonusDefense || st.bonusMovability) {
      var names = M.officersOfArmy(game, a).filter(function (p) { return G.fx.list(p).length; })
        .map(function (p) { return p.name + '（' + p.ability + '）'; });
      if (names.length) body.appendChild(U.el('div', { class: 'note', style: { marginBottom: '8px' }, text: '随军名臣加成：' + names.join('、') }));
    }

    var slotsOrder = [
      { key: 'commanderId', label: '主帅', slot: 'commander' },
      { key: 'strategistId', label: '军师', slot: 'strategist' },
      { key: 'secretaryId', label: '幕僚', slot: 'secretary' },
      { key: 'simaId', label: '司马', slot: 'sima' }
    ];
    var tiles = slotsOrder.map(function (s) {
      var person = M.person(game, a[s.key]);
      return U.personTile(person, s.label, {
        game: game, onPerson: showPerson,
        onEmpty: mine ? function () { appointArmy(armyId, s.slot, 0); } : null
      });
    });
    for (var i = 0; i < C.ARMY.DEPUTY_MAX; i++) {
      (function (idx) {
        var person = M.person(game, a.deputyIds[idx]);
        tiles.push(U.personTile(person, '副将' + (idx + 1), {
          game: game, onPerson: showPerson,
          onEmpty: mine ? function () { appointArmy(armyId, 'deputy', idx); } : null
        }));
      })(i);
    }
    body.appendChild(U.el('div', { class: 'section' }, [U.el('div', { class: 'section-title', text: '将领任免' }), U.el('div', { class: 'slots' }, tiles)]));

    if (mine) {
      var hasOfficer = M.officersOfArmy(game, a).length > 0;
      if (!hasOfficer) body.appendChild(U.el('div', { class: 'warn-note', style: { marginBottom: '8px' }, text: '本军没有主官，无法出征作战，请先任免主帅与军师。' }));
      body.appendChild(U.el('div', { class: 'note', style: { marginBottom: '8px' }, text: '本军将领 ' + M.officersOfArmy(game, a).length + ' 人：攻城时每名将领只能出战一次，因此将领数量决定了本次战斗最多能打几个回合。' }));
      var leader = M.person(game, pf().leaderId);
      var leaderHere = leader && leader.alive && a.commanderId !== leader.id;
      if (leaderHere) {
        var hasLeaderFx = G.fx.list(leader).length > 0;
        body.appendChild(U.el('div', { class: 'btn-row', style: { marginBottom: '8px' } }, [
          btn('御驾亲征（' + leader.name + '任主帅）', 'primary', function () {
            G.ui.confirm('御驾亲征', leader.name + ' 将亲自统领此军（出任主帅）' +
              (hasLeaderFx ? '，其特殊功能「' + leader.ability + '」将随军生效' : '') + '。君主上阵亦有阵亡风险，确定吗？',
              function () {
                var res = A.appointArmy(game, pf(), a.id, 'commander', leader.id, 0);
                if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
                G.audio.play('drum');
                G.ui.toast(leader.name + ' 御驾亲征，亲统此军', 'good');
                showArmy(a.id);
                G.main.refresh();
              }, '御驾亲征');
          })
        ]));
      } else if (leader && leader.alive && a.commanderId === leader.id) {
        body.appendChild(U.el('div', { class: 'note', style: { marginBottom: '8px' }, text: '君主 ' + leader.name + ' 正亲统此军（御驾亲征）。' }));
      }
      body.appendChild(U.el('div', { class: 'section' }, [
        U.el('div', { class: 'section-title', text: '军队功能' }),
        U.el('div', { class: 'btn-row' }, [
          btn('任免', 'ghost', function () { appointArmy(armyId, 'commander', 0); }),
          btn('分兵', 'primary', function () { actSplit(armyId); }, !(a.deputyIds || []).length),
          btn('调遣', 'primary', function () { actMove(armyId); }, a.moved)
        ])
      ]));
      var targets = A.moveTargets(game, armyId);
      body.appendChild(U.el('div', { class: 'muted', text: '相邻城市：' + (targets.length ? targets.map(function (t) { return t.name + (t.hostile ? '(敌)' : ''); }).join('、') : '无') }));
    }
    p.appendChild(body);
  }

  /* ---------------- 人物面板 ---------------- */
  function showPerson(person) {
    if (typeof person === 'string') person = M.person(g(), person);
    if (!person) return;
    var game = g();
    var mine = person.ownerId === game.playerFactionId;
    var office = M.officeOf(game, person.id);
    var statKeys = [['overall', '综合能力'], ['martial', '武力'], ['strategy', '谋略'], ['art', '文艺智力'], ['morality', '道德']];
    var rows = statKeys.map(function (pair) {
      return U.el('div', {}, [
        U.el('div', { class: 'kv' }, [
          U.el('span', { class: 'k', text: pair[1] }),
          U.el('span', { class: 'v', text: String(person[pair[0]]) })
        ]),
        U.bar(person[pair[0]], 100)
      ]);
    });

    // 历史人物信息（来自人物表格）：虚构人物则显示“无”
    var record;
    if (person.fictional || !person.figureId) {
      record = U.el('div', { class: 'record-none' }, [
        U.el('div', { class: 'record-none-title', text: '无' }),
        U.el('div', { class: 'muted', text: '此人为乱世中投效的虚构人物，史料无载。姓名与能力均为随机生成（各项不超过 60）。' })
      ]);
    } else {
      record = U.el('div', {}, [
        U.el('div', { class: 'kv-grid', style: { marginBottom: '8px' } }, [
          U.el('div', {}, [U.kv('姓名', person.name)]),
          U.el('div', {}, [U.kv('朝代', person.dynasty || '—')]),
          U.el('div', {}, [U.kv('生卒年', person.life || '不详')]),
          U.el('div', {}, [U.kv('身份', person.identity || '—')])
        ]),
        U.el('div', { class: 'record-bio', text: person.bio || '（表格无简介）' })
      ]);
    }

    var body = U.el('div', {}, [
      U.el('div', { class: 'kv-grid', style: { marginBottom: '10px' } }, [
        U.el('div', {}, [U.kv('官职', office)]),
        U.el('div', {}, [U.kv('俸禄', U.fmt(person.salary) + ' / ' + C.MINISTER.SALARY_MAX)]),
        U.el('div', {}, [U.kv('所属', (game.factions[person.ownerId] || {}).name || '在野')]),
        U.el('div', {}, [U.kv('能力加成次数', person.bonusCount + ' / ' + C.MINISTER.BONUS_MAX)]),
        U.el('div', {}, [U.kv('状态', person.dismissed ? '已解聘' : (person.alive ? '在世' : '已故'))]),
        U.el('div', {}, [U.kv('来历', person.fictional ? '虚构人物' : '历史人物（表格 #' + person.figureId + '）')])
      ]),
      person.dismissed ? U.el('div', { class: 'warn-note', style: { marginBottom: '10px' },
        text: '此人已被解聘：本局不再出现，也不再消耗俸禄，不会再被求贤或投奔所遇。' }) : null,
      U.el('div', { class: 'section-title', text: '特殊功能' }),
      (function () {
        var st2 = G.fx.status(game, person);
        if (!st2.has) {
          return U.el('div', { class: 'record-none' }, [
            U.el('div', { class: 'record-none-title', text: '无' }),
            U.el('div', { class: 'muted', text: '综合能力值未达 90 或为虚构人物，没有特殊功能。' })
          ]);
        }
        var items = G.fx.describeList(person).map(function (x) {
          return U.el('li', { text: x.text });
        });
        return U.el('div', { class: 'fx-card' + (st2.active ? ' on' : '') }, [
          U.el('div', { class: 'fx-head' }, [
            U.el('span', { class: 'fx-name', text: person.ability || '特殊功能' }),
            U.el('span', { class: 'fx-state' + (st2.active ? ' on' : ''), text: st2.active ? '生效中' : '未生效' })
          ]),
          U.el('div', { class: 'fx-reason', text: st2.reason }),
          U.el('ul', { class: 'fx-list' }, items)
        ]);
      })(),
      U.el('div', { class: 'section-title', style: { marginTop: '14px' }, text: '能力' }),
      U.el('div', { class: 'kv-grid' }, rows),
      U.el('div', { class: 'section-title', style: { marginTop: '14px' }, text: '历史人物信息' }),
      record,
      person.salary >= C.MINISTER.SALARY_MAX ? U.el('div', { class: 'note', style: { marginTop: '10px' }, text: '俸禄已达上限。' }) : null
    ]);
    var actions = [{ label: '关闭', kind: 'ghost' }];
    if (mine && person.alive) {
      actions.unshift({
        label: '赏赐（俸禄 +' + C.MINISTER.SALARY_REWARD_STEP + '）', kind: 'primary',
        onClick: function (shim) {
          var res = A.reward(game, pf(), person.id);
          if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
          G.audio.play('coin');
          G.ui.toast(person.name + ' 俸禄升至 ' + person.salary + (res.gained.length ? '，能力提升 ' + res.gained.length + ' 项' : ''), 'good');
          shim.close();
          G.main.refresh();
        }
      });
      // 赋闲臣子可解聘
      if (office === '闲居') {
        actions.splice(1, 0, {
          label: '解聘（赋闲）', kind: 'danger',
          onClick: function (shim) {
            G.ui.confirm('解聘 ' + person.name,
              '解聘后该臣子本局不再出现，也不再消耗俸禄（每回合省下 ' + U.fmt(person.salary) + ' 金钱）。此操作不可撤销，确定吗？',
              function () {
                var res = A.dismissMinister(game, pf(), person.id);
                if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
                G.audio.play('confirm');
                G.ui.toast(person.name + ' 已被解聘，归于林泉', 'good');
                shim.close();
                G.main.refresh();
              }, '解聘');
          }
        });
      }
    }
    G.ui.modal({ title: person.name + '　' + (person.dismissed ? '（已解聘）' : (person.alive ? '' : '（已故）')), body: body, actions: actions });
  }

  /* ---------------- 势力概况 ---------------- */
  function showFactionOverview() {
    var game = g();
    var f = pf();
    var leader = M.person(game, f.leaderId);
    var cities = M.citiesOf(game, f.id);
    var armies = M.armiesOf(game, f.id);
    var soldiers = armies.reduce(function (s, id) { return s + game.armies[id].soldiers; }, 0);
    var ministers = M.ministersOf(game, f.id);
    var fc = G.engine.forecast(game, f.id);
    var net = Math.round(fc.net);
    var body = U.el('div', {}, [
      U.el('div', { class: 'kv-grid', style: { marginBottom: '12px' } }, [
        U.el('div', {}, [U.kv('势力', f.name)]),
        U.el('div', {}, [U.kv('君主', leader ? leader.name : '—')]),
        U.el('div', {}, [U.kv('城市数', String(cities.length))]),
        U.el('div', {}, [U.kv('臣子数', String(ministers.length))]),
        U.el('div', {}, [U.kv('军队数', String(armies.length))]),
        U.el('div', {}, [U.kv('总兵力', U.fmt(soldiers))]),
        U.el('div', {}, [U.kv('金钱', U.fmtMoney(f.money))]),
        U.el('div', {}, [U.kv('名气', U.round2(f.fame) + ' / ' + C.FAME.MAX)]),
        U.el('div', {}, [U.kv('回合', String(game.turn))]),
        U.el('div', {}, [U.kv('本回合精力', String(game.energy))])
      ]),
      U.el('div', { class: 'section' }, [
        U.el('div', { class: 'section-title', text: '每回合收支预估' }),
        U.el('div', { class: 'kv-grid' }, [
          U.el('div', {}, [U.kv('城市收益', '+' + U.fmtMoney(fc.income), 'good')]),
          U.el('div', {}, [U.kv('军饷支出', '−' + U.fmtMoney(fc.armyUpkeep), 'warn')]),
          U.el('div', {}, [U.kv('俸禄支出', '−' + U.fmtMoney(fc.salary), 'warn')]),
          U.el('div', {}, [U.kv('净额', (net >= 0 ? '+' : '−') + U.fmtMoney(Math.abs(net)), net >= 0 ? '' : 'warn')])
        ]),
        U.el('div', { class: 'muted', style: { marginTop: '6px' },
          text: '红字为净增、绿字为净减（中式涨跌配色）；金钱 ' + U.fmtMoney(f.money) + ' → 下回合约 ' +
            U.fmtMoney(Math.max(0, f.money + net)) + '。' })
      ]),
      U.el('div', { class: 'section' }, [
        U.el('div', { class: 'section-title', text: '城池' }),
        U.el('div', { class: 'pick-list' }, cities.map(function (cid) {
          var c = game.cities[cid];
          return U.el('div', {
            class: 'pick-row', onclick: function () { G.ui.closeModal(); showCity(cid); G.mapView.centerOnCity(cid); }
          }, [
            U.el('span', { text: G.data.cityName(cid) }),
            U.el('span', { class: 'meta', text: '民心 ' + U.fmtRound(c.solidity) + '　兵 ' + U.fmt(M.soldiersInCity(game, cid)) })
          ]);
        }))
      ]),
      U.el('div', { class: 'section' }, [
        U.el('div', { class: 'section-title', text: '臣子' }),
        U.el('div', { class: 'slots' }, ministers.map(function (pid) {
          var person = M.person(game, pid);
          var post = M.officeOf(game, pid);
          return U.personTile(person, post === '闲居' ? '赋闲' : null, { game: game, onPerson: showPerson });
        }))
      ]),
      (function () {
        var idle = A.idleMinisters(game, f);
        if (!idle.length) return U.el('div', { class: 'muted', text: '当前没有赋闲臣子（赋闲者可在人物界面解聘，以省下俸禄）。' });
        return U.el('div', { class: 'section' }, [
          U.el('div', { class: 'section-title', text: '赋闲臣子（可解聘）' }),
          U.el('div', { class: 'muted', style: { marginBottom: '8px' },
            text: '共 ' + idle.length + ' 人，每回合俸禄合计 ' + U.fmt(idle.reduce(function (s, p) { return s + p.salary; }, 0)) +
              ' 金钱。解聘后本局不再出现，也不再消耗俸禄。' }),
          U.el('div', { class: 'pick-list' }, idle.map(function (p) {
            return U.el('div', { class: 'pick-row' }, [
              U.el('span', { text: p.name }),
              U.el('span', { class: 'meta', text: '综合 ' + p.overall + '　俸禄 ' + U.fmt(p.salary) }),
              U.el('button', {
                class: 'btn tiny danger', text: '解聘',
                onclick: function (e) {
                  if (e && e.stopPropagation) e.stopPropagation();
                  G.ui.confirm('解聘 ' + p.name,
                    '解聘后该臣子本局不再出现，也不再消耗俸禄（每回合省下 ' + U.fmt(p.salary) + ' 金钱）。此操作不可撤销，确定吗？',
                    function () {
                      var res = A.dismissMinister(game, pf(), p.id);
                      if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
                      G.audio.play('confirm');
                      G.ui.toast(p.name + ' 已被解聘，归于林泉', 'good');
                      G.ui.closeAllModals();
                      showFactionOverview();
                    }, '解聘');
                }
              })
            ]);
          }))
        ]);
      })()
    ]);
    G.ui.modal({ title: '势力概况', body: body, width: '600px', actions: [{ label: '关闭', kind: 'ghost' }] });
  }

  /* ---------------- 功能：征兵 ---------------- */
  function actRecruit(cityId) {
    var game = g(), c = game.cities[cityId];
    var cap = A.maxRecruit(game, cityId);
    var armies = M.armiesInCity(game, cityId).filter(function (a) { return a.ownerId === game.playerFactionId; });
    var canNew = c.armies.length < C.CITY.ARMY_SLOTS;
    if (cap < 1) { G.ui.toast('人口过少，无法征兵', 'bad'); return; }

    var input = U.el('input', { type: 'number', min: '1', max: String(cap), value: String(Math.min(cap, Math.max(100, Math.floor(cap / 2)))) });
    var range = U.el('input', { type: 'range', min: '1', max: String(cap), value: input.value });
    range.addEventListener('input', function () { input.value = range.value; updateNote(); });
    input.addEventListener('input', function () { range.value = input.value; updateNote(); });

    var sel = U.el('select', {});
    armies.forEach(function (a) {
      sel.appendChild(U.el('option', { value: a.id, text: '并入现有驻军（士兵 ' + U.fmt(a.soldiers) + '）' }));
    });
    if (canNew) sel.appendChild(U.el('option', { value: '', text: '新建一支驻军' }));

    var note = U.el('div', { class: 'note' });
    function updateNote() {
      var n = parseInt(input.value || '0', 10) || 0;
      note.textContent = '征募 ' + n + ' 人：人口 -' + n + '，民心 -' + C.CITY.RECRUIT_SOLIDITY_COST +
        '，此后每回合多消耗 ' + n + ' 金钱与 ' + n + ' 粮食。';
    }
    updateNote();

    var body = U.el('div', {}, [
      U.el('div', { class: 'field' }, [U.el('label', { text: '征兵数量（单次不超过人口的 10%，上限 ' + cap + '）' }), input, range]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '收纳驻军' }), sel]),
      note
    ]);
    G.ui.modal({
      title: '征兵 · ' + G.data.cityName(cityId), body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '征兵', kind: 'primary', onClick: function (shim) {
            var n = parseInt(input.value || '0', 10);
            var res = A.recruit(game, pf(), cityId, n, sel.value || null);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('drum');
            G.ui.toast('征兵 ' + n + ' 人，消耗 1 点精力', 'good');
            shim.close();
            G.main.refresh();
          }
        }
      ]
    });
  }

  /* ---------------- 功能：求贤 ---------------- */
  function actSeek(cityId) {
    var game = g();
    var odds = R.recruitOdds(pf().fame);
    var pool = M.buildCityPools()[cityId] || [];
    var left = pool.filter(function (f) { return !game.usedFigures[f.id] && !game.deadFigures[f.id]; });
    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: '求贤必定有人来投，名气决定来投者的成色：' }),
      U.el('div', { class: 'kv-grid' }, [
        U.el('div', {}, [U.kv('布衣（虚构人物）', U.round2(odds.fictional) + '%')]),
        U.el('div', {}, [U.kv('一般历史人物（综合<80）', U.round2(odds.histLow) + '%')]),
        U.el('div', {}, [U.kv('名臣（综合≥80）', U.round2(odds.histHigh) + '%')])
      ]),
      U.el('div', { class: 'muted', style: { marginTop: '8px' }, text: '本城尚可招募的历史人物：' + left.length + ' 人（招募完则只能得布衣）。' })
    ]);
    G.ui.modal({
      title: '求贤 · ' + G.data.cityName(cityId), body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '求贤（1 精力）', kind: 'primary', onClick: function (shim) {
            var res = A.seekTalent(game, pf(), cityId);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('confirm');
            G.ui.toast(res.quote || ('得 ' + res.person.name + '（综合 ' + res.person.overall + '）'), 'good');
            shim.close();
            G.main.refresh();
            G.panels.showPerson(res.person);
          }
        }
      ]
    });
  }

  /* ---------------- 功能：征税 ---------------- */
  function actTax(cityId) {
    var game = g(), c = game.cities[cityId];
    var out = U.el('div', { class: 'kv-grid' });
    var range = U.el('input', { type: 'range', min: '0', max: '50', value: String(c.tax) });
    function update() {
      var tax = parseInt(range.value, 10);
      var income = C.MONEY.CITY_INCOME_FACTOR * c.supply * tax;
      var delta = R.solidityDelta({ tax: tax }, M.person(game, c.governorId));
      var food = R.foodGrowth({ tax: tax, supply: c.supply }, M.person(game, c.governorId));
      U.clear(out);
      [U.kv('税率', String(tax)),
       U.kv('每回合金钱', '+' + U.fmt(income), 'good'),
       U.kv('每回合粮食', '+' + U.fmt(food), 'good'),
       U.kv('每回合民心', (delta >= 0 ? '+' : '') + U.round2(delta), delta >= 0 ? 'good' : 'warn')].forEach(function (n) { out.appendChild(n); });
    }
    range.addEventListener('input', update);
    update();
    var body = U.el('div', {}, [
      range, U.el('div', { style: { height: '10px' } }), out,
      U.el('div', { class: 'muted', style: { marginTop: '8px' }, text: '税率高于 20 会持续损耗民心，低于 20 则民心回升（受太守谋略与道德影响）。' })
    ]);
    G.ui.modal({
      title: '征税 · ' + G.data.cityName(cityId), body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '确定', kind: 'primary', onClick: function (shim) {
            var res = A.setTax(game, pf(), cityId, parseInt(range.value, 10));
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('coin');
            shim.close(); G.main.refresh();
          }
        }
      ]
    });
  }

  /* ---------------- 功能：建设 ---------------- */
  function actBuild(cityId) {
    var game = g(), c = game.cities[cityId];
    var gov = M.person(game, c.governorId);
    var ass = c.assistantIds.map(function (id) { return M.person(game, id); });
    var cost = R.buildCost(gov, ass);
    var body = U.el('div', {}, [
      U.el('div', { class: 'kv-grid' }, [
        U.el('div', {}, [U.kv('花费金钱', U.fmt(cost), pf().money >= cost ? '' : 'warn')]),
        U.el('div', {}, [U.kv('当前金钱', U.fmt(pf().money))]),
        U.el('div', {}, [U.kv('民心', U.fmtRound(c.solidity) + ' → ' + Math.min(100, c.solidity + C.CITY.BUILD_GAIN))]),
        U.el('div', {}, [U.kv('物产', U.fmtRound(c.supply) + ' → ' + Math.min(100, c.supply + C.CITY.BUILD_GAIN))]),
        U.el('div', {}, [U.kv('防御', U.fmtRound(c.defense) + ' → ' + Math.min(100, c.defense + C.CITY.BUILD_GAIN))])
      ]),
      U.el('div', { class: 'muted', style: { marginTop: '8px' }, text: '花费 = 3000 - 太守综合能力值 - 2×主簿综合能力值，因此能臣治理可大幅降低建设成本。' })
    ]);
    G.ui.modal({
      title: '建设 · ' + G.data.cityName(cityId), body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '建设（1 精力）', kind: 'primary', onClick: function (shim) {
            var res = A.build(game, pf(), cityId);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('confirm');
            G.ui.toast('建设完成，民心/物产/防御 +1', 'good');
            shim.close(); G.main.refresh();
          }
        }
      ]
    });
  }

  /* ---------------- 任免：城市 ---------------- */
  function appointCity(cityId, role, index) {
    var game = g();
    var c = game.cities[cityId];
    var current = role === 'governor' ? c.governorId : c.assistantIds[index];
    var free = M.freeMinisters(game, pf(), true);
    var canVacate = true;   // 太守与主簿均可免职
    var title = role === 'governor' ? '任免太守' : '任免主簿' + (index === 0 ? '一' : '二');
    var rows = [];
    if (canVacate) {
      rows.push(U.el('div', {
        class: 'pick-row' + (current ? '' : ' on'),
        onclick: function () {
          A.appointCity(game, pf(), cityId, role, null, index);
          G.audio.play('click'); G.ui.closeModal(); G.main.refresh();
          G.ui.toast('已免去该职位', 'good');
        }
      }, [U.el('span', { text: '（空缺 / 免职）' })]));
    }
    if (current) {
      var cp = M.person(game, current);
      rows.push(U.el('div', { class: 'pick-row on', onclick: function () { showPerson(cp); } }, [
        U.el('span', { text: cp.name + '（当前）' }),
        U.el('span', { class: 'meta', text: '综合 ' + cp.overall + '　谋略 ' + cp.strategy + '　道德 ' + cp.morality })
      ]));
    }
    var leader = M.person(game, pf().leaderId);
    // 君主可御驾亲征/亲理民政：即使已有其他职位也列入候选
    var cands = free.slice();
    if (leader && leader.alive && leader.id !== current && free.indexOf(leader) < 0) cands.push(leader);
    cands.sort(function (a, b) { return b.overall - a.overall; });
    cands.forEach(function (p) {
      rows.push(U.el('div', {
        class: 'pick-row',
        onclick: function () {
          var res = A.appointCity(game, pf(), cityId, role, p.id, index);
          if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
          G.audio.play('click'); G.ui.closeModal(); G.main.refresh();
          G.ui.toast(p.name + ' 就任', 'good');
        }
      }, [
        U.el('span', { text: p.name + (p.id === pf().leaderId ? '（君主）' : '') }),
        U.el('span', { class: 'meta', text: '综合 ' + p.overall + '　谋 ' + p.strategy + '　德 ' + p.morality + '　' + (p.dynasty || '') })
      ]));
    });
    if (!free.length && !current) rows.push(U.el('div', { class: 'muted', style: { padding: '10px' }, text: '没有空闲臣子可任命，可用“求贤”招揽人才。' }));
    G.ui.modal({
      title: title + ' · ' + G.data.cityName(cityId) + '（不耗精力）',
      body: U.el('div', {}, [
        U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: role === 'governor'
          ? '太守决定民心与粮食增长，并降低建设花费；可空缺（免职），也可由君主亲自担任。'
          : '主簿可额外降低建设花费；可空缺（免职），也可改任他人。' }),
        U.el('div', { class: 'pick-list' }, rows)
      ])
    });
  }

  /* ---------------- 任免：军队 ---------------- */
  function appointArmy(armyId, slot, index) {
    var game = g();
    var a = game.armies[armyId];
    var labels = { commander: '主帅', strategist: '军师', secretary: '幕僚', sima: '司马', deputy: '副将' };
    var slotKey = { commander: 'commanderId', strategist: 'strategistId', secretary: 'secretaryId', sima: 'simaId' };
    var current = slot === 'deputy' ? a.deputyIds[index] : a[slotKey[slot]];
    var free = M.freeMinisters(game, pf(), true);
    var canVacate = true;   // 各军职均可免职
    var rows = [];
    if (canVacate) {
      rows.push(U.el('div', {
        class: 'pick-row' + (current ? '' : ' on'),
        onclick: function () {
          A.appointArmy(game, pf(), armyId, slot, null, index);
          G.audio.play('click'); G.ui.closeModal(); showArmy(armyId);
          G.ui.toast('已免去该职位', 'good');
        }
      }, [U.el('span', { text: '（空缺 / 免职）' })]));
    }
    if (current) {
      var cp = M.person(game, current);
      rows.push(U.el('div', { class: 'pick-row on', onclick: function () { showPerson(cp); } }, [
        U.el('span', { text: cp.name + '（当前）' }),
        U.el('span', { class: 'meta', text: '武 ' + cp.martial + '　谋 ' + cp.strategy + '　艺 ' + cp.art })
      ]));
    }
    var leader = M.person(game, pf().leaderId);
    var cands = free.slice();
    if (leader && leader.alive && leader.id !== current && free.indexOf(leader) < 0) cands.push(leader);
    cands.sort(function (x, y) {
      if (slot === 'commander') return y.martial - x.martial;
      if (slot === 'strategist') return y.strategy - x.strategy;
      if (slot === 'secretary' || slot === 'sima') return y.art - x.art;
      return y.overall - x.overall;
    });
    cands.forEach(function (p) {
      rows.push(U.el('div', {
        class: 'pick-row',
        onclick: function () {
          var res = A.appointArmy(game, pf(), armyId, slot, p.id, index);
          if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
          G.audio.play('click'); G.ui.closeModal(); showArmy(armyId);
          G.ui.toast(p.name + ' 出任' + labels[slot] + (p.id === pf().leaderId ? '（御驾亲征）' : ''), 'good');
        }
      }, [
        U.el('span', { text: p.name + (p.id === pf().leaderId ? '（君主·御驾亲征）' : '') }),
        U.el('span', { class: 'meta', text: '武 ' + p.martial + '　谋 ' + p.strategy + '　艺 ' + p.art + '　德 ' + p.morality })
      ]));
    });
    G.ui.modal({
      title: '任免' + labels[slot] + '（不耗精力）',
      body: U.el('div', {}, [
        U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: slot === 'commander'
          ? '主帅决定进攻/防守成长上限；出征必须有主官。君主可御驾亲征（担任主帅）。'
          : (labels[slot] + '可免职或改任他人；军师决定机动成长，副将/司马是分兵时新军主官的来源。') }),
        U.el('div', { class: 'pick-list' }, rows)
      ])
    });
  }

  /* ---------------- 功能：分兵 ---------------- */
  function actSplit(armyId) {
    var game = g(), a = game.armies[armyId];
    var pool = (a.deputyIds || []).concat([a.simaId]).filter(Boolean);
    if (!pool.length) { G.ui.toast('该军没有副将或司马，无法分兵', 'bad'); return; }
    if (game.cities[a.cityId].armies.length >= C.CITY.ARMY_SLOTS) { G.ui.toast('该城驻军已满（5 支）', 'bad'); return; }

    var max = Math.max(1, a.soldiers - 1);
    var input = U.el('input', { type: 'number', min: '1', max: String(max), value: String(Math.floor(max / 2) || 1) });
    var range = U.el('input', { type: 'range', min: '1', max: String(max), value: input.value });
    range.addEventListener('input', function () { input.value = range.value; });
    input.addEventListener('input', function () { range.value = input.value; });

    var selC = U.el('select', {});
    var selS = U.el('select', {});
    selS.appendChild(U.el('option', { value: '', text: '（暂不设军师）' }));
    pool.forEach(function (pid) {
      var p = M.person(game, pid);
      selC.appendChild(U.el('option', { value: pid, text: p.name + '（武 ' + p.martial + ' 谋 ' + p.strategy + '）' }));
      selS.appendChild(U.el('option', { value: pid, text: p.name + '（武 ' + p.martial + ' 谋 ' + p.strategy + '）' }));
    });
    var body = U.el('div', {}, [
      U.el('div', { class: 'field' }, [U.el('label', { text: '分出士兵数（原军 ' + U.fmt(a.soldiers) + ' 人，须至少留 1 人）' }), input, range]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '新军主帅（从原军副将/司马中选）' }), selC]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '新军军师' }), selS]),
      U.el('div', { class: 'note', text: '新军与原军同在 ' + G.data.cityName(a.cityId) + '，能力值与原军相同。' })
    ]);
    G.ui.modal({
      title: '分兵', body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '分兵（1 精力）', kind: 'primary', onClick: function (shim) {
            var res = A.splitArmy(game, pf(), armyId, parseInt(input.value, 10) || 0, selC.value, selS.value || null);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            G.audio.play('march');
            G.ui.toast('分兵完成', 'good');
            shim.close(); showArmy(res.armyId); G.main.refresh();
          }
        }
      ]
    });
  }

  /* ---------------- 功能：调遣 ---------------- */
  function actMove(armyId) {
    var game = g(), a = game.armies[armyId];
    var targets = A.moveTargets(game, armyId);
    if (!targets.length) { G.ui.toast('没有相邻城市', 'bad'); return; }
    var food = game.cities[a.cityId].food;
    var sel = U.el('select', {});
    targets.forEach(function (t) {
      sel.appendChild(U.el('option', { value: t.cityId, text: t.name + '（' + t.km + ' km，' + (t.hostile ? '敌城 ' + (t.owner ? t.owner.name : '') + ' → 发动战争' : '我方城市') + '）' }));
    });
    var foodInput = U.el('input', { type: 'number', min: '0', max: String(Math.max(0, Math.floor(food))), value: '0' });
    var foodRange = U.el('input', { type: 'range', min: '0', max: String(Math.max(0, Math.floor(food))), value: '0' });
    foodRange.addEventListener('input', function () { foodInput.value = foodRange.value; });
    foodInput.addEventListener('input', function () { foodRange.value = foodInput.value; });

    var note = U.el('div', { class: 'note' });
    function updateNote() {
      var t = targets.filter(function (x) { return x.cityId === sel.value; })[0];
      note.textContent = !t ? '' : (t.hostile
        ? '目标为敌城：本回合移动作战并进入战争界面（消耗 1 点精力）。'
        : '友方城市：军队与携带粮食直接转移（消耗 1 点精力）。');
    }
    sel.addEventListener('change', updateNote);
    updateNote();

    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', style: { marginBottom: '8px' }, text: '每回合每支军队只能移动一个距离（相邻城市）。' }),
      U.el('div', { class: 'field' }, [U.el('label', { text: '目的地' }), sel]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '从 ' + G.data.cityName(a.cityId) + ' 携带粮食（现有 ' + U.fmt(food) + '）' }), foodInput, foodRange]),
      note
    ]);
    G.ui.modal({
      title: '调遣 · 士兵 ' + U.fmt(a.soldiers), body: body,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '出发', kind: 'primary', onClick: function (shim) {
            var res = A.moveArmy(game, pf(), armyId, sel.value, parseInt(foodInput.value, 10) || 0);
            if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
            shim.close();
            if (res.battle) {
              G.audio.play('battle');
              G.main.openBattle(res.battle);
            } else {
              G.audio.play('march');
              G.ui.toast('军队已抵达 ' + G.data.cityName(sel.value), 'good');
              G.main.refresh();
            }
          }
        }
      ]
    });
  }

  /* ---------------- 臣子总览（左上角「士」图标）：在职 + 赋闲 ---------------- */
  function showIdleMinisters() {
    var game = g();
    var f = pf();
    var all = M.ministersOf(game, f.id).map(function (pid) { return game.people[pid]; })
      .sort(function (a, b) { return b.overall - a.overall; });
    var idle = A.idleMinisters(game, f);
    var leader = M.person(game, f.leaderId);
    var posted = all.filter(function (p) {
      return p.id !== f.leaderId && M.officeOf(game, p.id) !== '闲居';
    });
    var totalSalary = all.reduce(function (s, p) { return s + p.salary; }, 0);

    function row(p, opts) {
      var office = M.officeOf(game, p.id);
      var lines = [];
      lines.push(U.el('div', { class: 'pick-row' }, [
        U.el('span', {
          text: p.name + (p.id === f.leaderId ? '（君主）' : ''),
          style: { cursor: 'pointer', textDecoration: 'underline dotted' },
          onclick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); showPerson(p); }
        }),
        U.el('span', { class: 'meta', text: '综合 ' + p.overall + '　俸禄 ' + U.fmt(p.salary) +
          '　' + (p.ability ? p.ability : (p.fictional ? '虚构人物' : (p.dynasty || ''))) }),
        opts && opts.action ? opts.action : U.el('span', { class: 'meta', text: office })
      ]));
      if (office !== '闲居') {
        lines.push(U.el('div', { class: 'diplo-notes', style: { padding: '0 10px 6px' }, text: '官职：' + office }));
      }
      return lines;
    }

    var body = U.el('div', {});
    body.appendChild(U.el('div', { class: 'note', style: { marginBottom: '10px' },
      text: '共 ' + all.length + ' 名臣子（在职 ' + posted.length + ' 人、赋闲 ' + idle.length +
        ' 人，另有君主 1 人），每回合俸禄合计 ' + U.fmt(totalSalary) + ' 金钱。' }));

    body.appendChild(U.el('div', { class: 'section-title', text: '在职臣子 · ' + posted.length + ' 人' }));
    if (leader) {
      body.appendChild(U.el('div', { class: 'pick-row' }, [
        U.el('span', {
          text: leader.name + '（君主）',
          style: { cursor: 'pointer', textDecoration: 'underline dotted' },
          onclick: function (e) { if (e && e.stopPropagation) e.stopPropagation(); showPerson(leader); }
        }),
        U.el('span', { class: 'meta', text: '综合 ' + leader.overall + '　俸禄 ' + U.fmt(leader.salary) +
          '　' + (leader.ability || leader.dynasty || '') }),
        U.el('span', { class: 'tag-mini', text: '君主' })
      ]));
    }
    if (!posted.length) {
      body.appendChild(U.el('div', { class: 'muted', text: '暂无在职臣子（君主不计）。' }));
    } else {
      var list = U.el('div', { class: 'pick-list' });
      posted.forEach(function (p) {
        var office = M.officeOf(game, p.id);
        row(p, {
          action: U.el('button', {
            class: 'btn tiny ghost', text: '免职',
            onclick: function (e) {
              if (e && e.stopPropagation) e.stopPropagation();
              G.ui.confirm('免去 ' + p.name + ' 的职务', '将解除其「' + office + '」之职，转为赋闲（其特殊功能随之失效，俸禄仍需支付）。确定吗？',
                function () {
                  var res = A.releasePost(game, pf(), p.id);
                  if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
                  G.audio.play('click');
                  G.ui.toast('已免去 ' + p.name + ' 的「' + res.office + '」之职', 'good');
                  G.ui.closeAllModals();
                  showIdleMinisters();
                  G.main.refresh();
                }, '免职');
            }
          })
        }).forEach(function (n) { list.appendChild(n); });
      });
      body.appendChild(list);
    }

    body.appendChild(U.el('div', { class: 'section-title', style: { marginTop: '14px' }, text: '赋闲臣子 · ' + idle.length + ' 人' }));
    body.appendChild(U.el('div', { class: 'muted', style: { marginBottom: '6px' },
      text: '赋闲臣子每回合仍要领俸禄（此处合计 ' + U.fmt(idle.reduce(function (s, p) { return s + p.salary; }, 0)) +
        ' 金钱）。解聘后该臣子本局不再出现，也不再消耗俸禄。' }));
    if (!idle.length) {
      body.appendChild(U.el('div', { class: 'muted', text: '当前没有赋闲臣子。' }));
    } else {
      var list2 = U.el('div', { class: 'pick-list' });
      idle.sort(function (a, b) { return b.overall - a.overall; }).forEach(function (p) {
        row(p, {
          action: U.el('button', {
            class: 'btn tiny danger', text: '解聘',
            onclick: function (e) {
              if (e && e.stopPropagation) e.stopPropagation();
              G.ui.confirm('解聘 ' + p.name,
                '解聘后该臣子本局不再出现，也不再消耗俸禄（每回合省下 ' + U.fmt(p.salary) + ' 金钱）。此操作不可撤销，确定吗？',
                function () {
                  var res = A.dismissMinister(game, pf(), p.id);
                  if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
                  G.audio.play('confirm');
                  G.ui.toast(p.name + ' 已被解聘，归于林泉', 'good');
                  G.ui.closeAllModals();
                  showIdleMinisters();
                  G.main.refresh();
                }, '解聘');
            }
          })
        }).forEach(function (n) { list2.appendChild(n); });
      });
      body.appendChild(list2);
    }

    G.ui.modal({
      title: '臣子 · 在职 ' + posted.length + ' / 赋闲 ' + idle.length,
      body: body,
      actions: [{ label: '关闭', kind: 'ghost' }]
    });
  }

  /* ---------------- 邦交（左上角「交」图标） ---------------- */
  function showDiplomacy() {
    var game = g();
    var f = pf();
    var list = G.diplo.factionList(game);
    var neighbors = list.filter(function (x) { return x.adjacent; }).length;
    var rows = list.map(function (x) {
      var chips = [];
      var n = x.notes || {};
      if (n.attackedUs) chips.push('曾犯我边 ' + n.attackedUs + ' 次');
      if (n.giftedUs) chips.push('曾馈赠 ' + n.giftedUs + ' 次');
      if (n.weAttacked) chips.push('我方曾攻其城 ' + n.weAttacked + ' 次');
      if (n.giftsSent) chips.push('我方送礼 ' + n.giftsSent + ' 次');
      if (!chips.length) chips.push('素无往来');
      return U.el('div', { class: 'pick-row diplo-row' }, [
        U.el('span', { class: 'diplo-icon', style: { background: x.color }, text: x.name.slice(0, 1) }),
        U.el('div', { class: 'diplo-main' }, [
          U.el('div', { class: 'diplo-name' }, [
            x.name,
            x.adjacent ? U.el('span', { class: 'tag-mini', text: '邻' }) : null,
            x.rebel ? U.el('span', { class: 'tag-mini rebel', text: '叛乱' }) : null,
            x.cities === 0 ? U.el('span', { class: 'tag-mini', text: '已亡' }) : null
          ]),
          U.el('div', { class: 'diplo-notes', text: chips.join('　·　') })
        ]),
        U.el('div', { class: 'diplo-right' }, [
          U.el('div', { class: 'meta', text: '城 ' + x.cities + ' 座' }),
          U.el('div', { class: 'meta', text: '兵 ' + U.fmt(x.soldiers) }),
          U.el('button', {
            class: 'btn tiny primary', text: '送礼 ' + U.fmtMoney(C.DIPLO.GIFT_COST),
            disabled: (f.money < C.DIPLO.GIFT_COST || x.cities === 0) ? 'disabled' : null,
            onclick: function () {
              var res = G.diplo.sendGift(game, x.id);
              if (!res.ok) { G.audio.play('error'); G.ui.toast(res.msg, 'bad'); return; }
              G.audio.play('coin');
              G.ui.toast('已向 ' + x.name + ' 送礼 ' + U.fmtMoney(res.cost) + '，邦交稍睦', 'good');
              G.ui.closeAllModals();
              showDiplomacy();
              G.main.refresh();
            }
          })
        ])
      ]);
    });

    var body = U.el('div', {}, [
      U.el('div', { class: 'note', style: { marginBottom: '10px' },
        text: '邦交不显示具体关系数值，只看往来痕迹。送礼每次花费 ' + U.fmtMoney(C.DIPLO.GIFT_COST) +
          ' 金钱、关系 +1；每进攻某势力城市一次，关系 −5。关系低于 30 且其实力较强时可能来犯，高于 70 时可能馈赠金钱。' }),
      U.el('div', { class: 'muted', style: { marginBottom: '8px' },
        text: '共 ' + list.length + ' 个势力（其中与我方接壤 ' + neighbors + ' 个）；我方金钱 ' + U.fmtMoney(f.money) + '。' }),
      U.el('div', { class: 'pick-list', style: { maxHeight: '46vh' } }, rows)
    ]);
    G.ui.modal({ title: '邦交 · 其他势力', body: body, width: '600px', actions: [{ label: '关闭', kind: 'ghost' }] });
  }

  return {
    showCity: showCity, showArmy: showArmy, showPerson: showPerson,
    showFactionOverview: showFactionOverview, closePanel: closePanel, refreshCurrent: refreshCurrent,
    showIdleMinisters: showIdleMinisters, showDiplomacy: showDiplomacy,
    actRecruit: actRecruit, actSeek: actSeek, actTax: actTax, actBuild: actBuild,
    appointCity: appointCity, appointArmy: appointArmy, actSplit: actSplit, actMove: actMove
  };
})();
