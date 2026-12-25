/* 主菜单、新游戏（选择君主）、玩法说明、音效设置、结局 */
var G = (window.G = window.G || {});

G.menu = (function () {
  var U = G.util, M = G.model;

  function overlay() { return U.qs('#screen-overlay'); }
  function inner() { return U.qs('#overlay-inner'); }

  function show(node) {
    var o = overlay(), i = inner();
    U.clear(i);
    if (typeof node === 'string') i.innerHTML = node;
    else i.appendChild(node);
    o.classList.remove('hidden');
  }
  function hide() { overlay().classList.add('hidden'); }
  function isOpen() { return !overlay().classList.contains('hidden'); }

  function menuButton(label, kind, onClick, disabled) {
    return U.el('button', {
      class: 'btn ' + (kind || 'ghost'), text: label, disabled: disabled || null,
      onclick: function () { if (disabled) return; G.audio.play('click'); onClick(); }
    });
  }

  /* ---------------- 主菜单 ---------------- */
  function showMain() {
    var hasSave = G.engine.hasSave();
    var sum = G.achievements.summary(G.main.game);
    show(U.el('div', {}, [
      U.el('h1', { text: '乱世宏图' }),
      U.el('div', { class: 'sub', text: '回合制割据策略 · 招贤纳士 · 攻城略地' }),
      U.el('div', { class: 'menu-buttons' }, [
        menuButton('新的征程', 'primary', function () { showNewGame(); }),
        menuButton('继续游戏', 'ghost', function () { G.main.continueGame(); }, !hasSave),
        menuButton('游戏成就', 'ghost', function () { showAchievements(); }),
        menuButton('玩法说明', 'ghost', function () { showHelp(); }),
        menuButton('音效设置', 'ghost', function () { showAudio(); })
      ]),
      U.el('div', { class: 'muted', style: { marginTop: '18px', textAlign: 'center' },
        text: (hasSave ? '检测到本地存档，可继续上次进度。' : '暂无存档。') +
          '　成就进度 ' + sum.everUnlocked + ' / ' + sum.all })
    ]));
  }

  /* ---------------- 游戏成就 ---------------- */
  function showAchievements(fromPause) {
    var game = G.main.game;
    var glob = G.achievements.globalUnlocked();
    var sum = G.achievements.summary(game);
    var groups = {};
    G.achievements.LIST.forEach(function (a) {
      (groups[a.group] = groups[a.group] || []).push(a);
    });
    var body = U.el('div', {});
    Object.keys(groups).forEach(function (gname) {
      body.appendChild(U.el('div', { class: 'achv-group-title', text: gname }));
      groups[gname].forEach(function (a) {
        var on = !!glob[a.id];
        var inGame = G.achievements.isUnlocked(game, a.id);
        var info = glob[a.id];
        var prog = null;
        if (!on && a.progress && game) {
          try {
            var pr = a.progress(game, game.factions[game.playerFactionId]);
            if (pr && pr[1] > 0) prog = pr;
          } catch (e) { prog = null; }
        }
        var main = U.el('div', { class: 'achv-main' }, [
          U.el('div', { class: 'achv-name', text: a.name + (inGame && !on ? '（本局已达成）' : '') }),
          U.el('div', { class: 'achv-desc', text: a.desc })
        ]);
        if (prog) {
          var pct = Math.max(0, Math.min(100, prog[0] / prog[1] * 100));
          main.appendChild(U.el('div', { class: 'achv-progress' }, [U.el('i', { style: { width: pct.toFixed(1) + '%' } })]));
          main.appendChild(U.el('div', { class: 'achv-meta', style: { textAlign: 'left' }, text: Math.floor(prog[0]) + ' / ' + prog[1] }));
        }
        body.appendChild(U.el('div', { class: 'achv-row' + (on ? ' on' : '') }, [
          U.el('div', { class: 'achv-badge', text: on ? '✓' : '？' }),
          main,
          U.el('div', { class: 'achv-meta', text: on && info ? ('第 ' + info.turn + ' 回合\n' + (info.faction || '')) : '未解锁' })
        ]));
      });
    });

    show(U.el('div', {}, [
      U.el('h1', { style: { fontSize: '22px' }, text: '游戏成就' }),
      U.el('div', { class: 'sub', text: '永久记录：已解锁 ' + sum.everUnlocked + ' / ' + sum.all +
        '　·　本局解锁 ' + sum.inGame + ' 项' }),
      body,
      U.el('div', { class: 'btn-row', style: { marginTop: '16px', justifyContent: 'space-between' } }, [
        menuButton('重置成就记录', 'danger', function () {
          G.ui.confirm('重置成就记录', '将清空所有跨局成就记录（不影响当前存档），确定吗？', function () {
            G.achievements.resetGlobal();
            G.ui.toast('成就记录已重置', 'good');
            if (fromPause) { hide(); G.panels.closePanel(); } else showAchievements();
          });
        }),
        menuButton(fromPause ? '返回' : '回到主菜单', 'primary', function () {
          if (fromPause) { hide(); G.panels.closePanel(); }
          else showMain();
        })
      ])
    ]));
  }

  /* ---------------- 选择君主 ---------------- */
  function showNewGame() {
    var cands = G.data.leaderCandidates();
    var listBox = U.el('div', { class: 'leader-list' });
    var filter = U.el('input', { type: 'text', placeholder: '输入姓名筛选…' });

    function renderList() {
      var q = (filter.value || '').trim();
      U.clear(listBox);
      var shown = 0;
      cands.forEach(function (f) {
        if (q && f.name.indexOf(q) < 0 && (f.dynasty || '').indexOf(q) < 0) return;
        if (shown++ > 220) return;
        listBox.appendChild(U.el('div', {
          class: 'leader-row',
          onclick: function () {
            G.audio.play('confirm');
            G.main.newGame(f.id);
          }
        }, [
          U.personTile({ name: f.name, dynasty: f.dynasty }, '综合 ' + f.overall, { game: null }),
          U.el('div', {}, [
            U.el('div', { class: 'title', text: f.name }),
            U.el('div', { class: 'muted', text: (f.dynasty || '') + '　' + (f.identity || '') })
          ]),
          U.el('div', { class: 'stats' }, [
            U.el('span', { text: '武 ' + f.martial }),
            U.el('span', { text: '谋 ' + f.strategy }),
            U.el('span', { text: '艺 ' + f.art }),
            U.el('span', { text: '德 ' + f.morality })
          ])
        ]));
      });
      if (!shown) listBox.appendChild(U.el('div', { class: 'muted', style: { padding: '12px' }, text: '没有匹配的人物。' }));
    }
    filter.addEventListener('input', renderList);
    renderList();

    show(U.el('div', {}, [
      U.el('h1', { style: { fontSize: '24px' }, text: '择主而事' }),
      U.el('div', { class: 'sub', text: '选择一位君主开局：随机获得一座城市与三名历史人物' }),
      U.el('div', { class: 'field' }, [filter]),
      listBox,
      U.el('div', { class: 'btn-row', style: { marginTop: '14px', justifyContent: 'flex-end' } }, [
        menuButton('返回', 'ghost', function () { showMain(); })
      ])
    ]));
  }

  /* ---------------- 玩法说明 ---------------- */
  function showHelp(fromPause) {
    var html = [
      '<div class="help-body">',
      '<h3>目标</h3>',
      '<p>乱世割据，招揽人才、治国安邦、攻城略地。占领全部 50 座城市即一统天下；城市与军队尽失则败亡。</p>',
      '<h3>回合与精力</h3>',
      '<ul>',
      '<li>每回合精力 = 城市数；<b>城市数为 1、2、3 时，每回合精力固定为 3</b>，开局也有足够操作空间。</li>',
      '<li><b>征兵、求贤、建设、分兵、调遣</b>各消耗 1 点精力。</li>',
      '<li><b>征税、任免、赏赐</b>不消耗精力。</li>',
      '<li>每支军队每回合只能移动一个距离（相邻城市）。</li>',
      '</ul>',
      '<h3>成就</h3>',
      '<ul>',
      '<li>左上角「成就」按钮可查看全部成就：内政、军事、名望、特殊四类，共 ' + G.achievements.LIST.length + ' 项。</li>',
      '<li>解锁记录跨局永久保存，达成时会弹出提示并写入战报；未解锁的成就会显示进度。</li>',
      '</ul>',
      '<h3>数值</h3>',
      '<ul>',
      '<li><b>名气</b>：初始 10，上限 100。决定求贤所得人物的成色：布衣 (90-0.3×名气)%、一般历史人物 (10+0.2×名气)%、名臣 (0.1×名气)%。名气 > 80 时每回合 1% 有人慕名投奔。</li>',
      '<li><b>金钱</b>：初始 20000。每城市每回合收益 = 10×物产×税率；每名士兵每回合消耗 1 金钱、1 粮食；每名臣子消耗其俸禄。'
      + '左上角金钱旁会显示<b>该回合预计收支</b>（红字为净增、绿字为净减，鼠标悬停可看明细）。</li>',
      '<li><b>民心</b>：初始 50。每回合变化 0.01×(20-税率)×(太守谋略/60)×(太守道德/60)；无太守时按吏员代管（谋略 20、道德 30）计算。民心 &lt; 20 时每回合 1% 叛乱，另有 (20-民心)% 概率损失 10% 粮食。</li>',
      '<li><b>粮食</b>：初始 50000。每回合增长 10×物产×税率×(太守谋略/60)，每名士兵消耗 1。粮食为负时每回合民心 -2、人口 -10%；低于 -30000 时城市叛乱，驻军与官员独立。</li>',
      '<li><b>人口</b>：上限 500000，每回合增长 (民心/10)%。每次征兵不超过人口的 10%，且每征兵一次民心 -0.5。</li>',
      '<li><b>建设</b>：花费 3000 - 太守综合能力值 - 2×主簿综合能力值，民心、物产、防御各 +1。</li>',
      '</ul>',
      '<h3>邦交（关系）</h3>',
      '<ul>',
      '<li>与其他各势力都有「关系」值（0~100），开局随机 30~70，不对外显示具体数值。</li>',
      '<li><b>关系低于 30</b>：若该势力与我方接壤且实力较强，则可能兴兵来犯，关系越低概率越大（我方越弱越危险）。</li>',
      '<li><b>关系高于 70</b>：该势力每回合有概率遣使馈赠我方 1000~2000 金钱，关系越高概率越大、金额越大概率越小。</li>',
      '<li>每进攻某势力城市一次，与该势力关系 <b>−5</b>（无论胜败）。</li>',
      '<li>左上角「<b>交</b>」图标：查看其他势力的徽记、城市数与往来痕迹（犯边/馈赠/送礼次数，<b>不显示关系数值</b>），并可送礼——每次花费 5000 金钱，关系 +1。</li>',
      '<li>左上角「<b>士</b>」图标：查看赋闲臣子及其俸禄，可逐个解聘。</li>',
      '</ul>',
      '<h3>地图</h3>',
      '<ul>',
      '<li>邻近城市之间以褐色虚线相连，每个回合每支军队只能沿一条线路移动一格（即相邻城市）。</li>',
      '<li>选中城市后，与之相连的路线会高亮，便于判断下一步调遣方向。</li>',
      '</ul>',
      '<h3>特殊功能（综合能力值 ≥ 90 的名臣）</h3>',
      '<ul>',
      '<li>人物表中综合能力值 ≥ 90 的历史人物各有独一无二的特殊功能（共 74 位），在其<b>人物详情页</b>以功能名 + 效果说明 + 生效状态展示。</li>',
      '<li>标注「<b>每回合</b>」的效果每回合持续结算（如民心/物产/防御 +N、收益 ×N、随机事件）；其余<b>立刻生效</b>：数值型立即结算一次，倍率/概率/成长类立刻生效并在任内持续。</li>',
      '<li>作用范围随身份而定：<b>作为君主时</b>惠及全国（所有城市 / 所有军队 / 所有臣子），<b>作为臣子时</b>只及于所任职城市或所在军队；赋闲时多数效果不会生效。</li>',
      '<li><b>臣子被解聘后特殊功能不再生效</b>（其每回合效果与全局增益一并撤销）。</li>',
      '</ul>',
      '<h3>任免规则</h3>',
      '<ul>',
      '<li>太守、主簿、主帅、军师、副将、幕僚、司马<b>均可免职</b>（转为赋闲），也可改任他人。</li>',
      '<li>左上角「<b>士</b>」图标打开臣子总览：在职臣子（含各自官职，可就地免职）与赋闲臣子（可解聘）。</li>',
      '<li><b>军队命名</b>：点击地图或城市中的驻军进入军队界面，点「✎ 命名」即可自定军名（最多 8 字，留空恢复自动命名）；军名会显示在城市驻军、战争界面等处。</li>',
      '<li><b>御驾亲征</b>：君主可亲自出任某军主帅（军队界面「御驾亲征」按钮，或在任免列表中选择带「君主」标记者）；君主上阵同样有阵亡风险，阵亡后由能力最高者继位。</li>',
      '</ul>',
      '<h3>军队与臣子</h3>',
      '<ul>',
      '<li>军队可任免 1 主帅、1 军师、至多 3 名副将、1 幕僚、1 司马；分兵时由原军副将或司马出任新军主帅与军师。</li>',
      '<li>每次战胜，进攻 +主帅武力/200（上限 武力/20）、防守 +主帅谋略/200、机动 +军师文艺智力/100，均不超过 5。</li>',
      '<li>臣子俸禄初始 50、上限 500；赏赐每次 +50，俸禄达到 100/200/350/500 时随机一项能力 +1（最多 3 次）。</li>',
      '<li><b>解聘</b>：赋闲（未任官职）的臣子可在人物界面或「势力概况 → 赋闲臣子」中解聘；解聘后本局不再出现，也不再消耗俸禄（不耗精力，不可撤销）。君主与在职臣子不可解聘，须先免职。</li>',
      '</ul>',
      '<h3>战争（回合制）</h3>',
      '<ul>',
      '<li>进攻方展示「进攻.png」背景：每回合选择 1 名将领（主帅/军师/副将/幕僚/司马，战斗中每人只能出战一次）、投入不超过本军 2/3 的士兵，并选择正面/左翼/右翼，或按兵不动。</li>',
      '<li>防守方展示「防守.png」背景：每回合为三个方向各安排最多 2 名将领（太守、主簿与守军军官）与士兵数，任一方向士兵归零即城破。</li>',
      '<li>守军损失 = (攻将武+谋)/(守将武+谋) × 攻方该方向士兵 × 攻方进攻 ÷ (15 × 守方防守)；攻军损失 = (守将武+谋)/(攻将武+谋) × 守方该方向士兵 × 守方进攻 ÷ (3 × 攻方防守)。守城时守军防守额外 + 城防/100。</li>',
      '<li>攻方全部将领出战过仍不能破城则退兵。城破后守方官员按谋略值%逃脱到邻近友城，未逃脱者按道德值%战死，其余被俘归降攻方。</li>',
      '<li><b>撤退</b>：进攻方可随时撤退——结束进攻、军队退回出发城市、保存剩余兵力，名气 -2%；防守方可弃城撤退——守军与官员退往相邻的己方城市（无相邻友城则无法撤退），该城随即归攻方所有。</li>',
      '<li>战胜名气增长 = 15×p/(1+p)，其中 p = (敌兵/我兵)×(敌能力/我能力)；战败名气减少 5%。</li>',
      '</ul>',
      '<h3>操作</h3>',
      '<ul>',
      '<li>地图可滚轮缩放、按住拖动；<b>我方城市带金色光环与城头小旗</b>，一眼可辨。</li>',
      '<li>点击城市圆点进入城市界面：我方城市显示完整数据、官员、驻军与内政按钮；<b>敌方城市只能探得太守与人口</b>。</li>',
      '<li>点击人物方块查看详情：历史人物展示表格中的姓名、朝代、生卒年、身份与简介；虚构人物则显示「无」（史料无载）。</li>',
      '<li>点击左上角头像查看势力概况（城市数、臣子数等），点击「成就」查看成就进度。</li>',
      '<li>「校准」可拖动城市圆点微调位置，并导出坐标以便固化。</li>',
      '</ul>',
      '</div>'
    ].join('');
    var card = U.el('div', {}, [
      U.el('h1', { style: { fontSize: '22px' }, text: '玩法说明' }),
      U.el('div', { class: 'sub', text: '数值与规则依据《游戏规则与功能》实现' }),
      U.el('div', { html: html }),
      U.el('div', { class: 'btn-row', style: { marginTop: '16px', justifyContent: 'flex-end' } }, [
        menuButton(fromPause ? '返回' : '回到主菜单', 'primary', function () {
          if (fromPause) { hide(); G.panels.closePanel(); }
          else showMain();
        })
      ])
    ]);
    show(card);
  }

  /* ---------------- 音效设置 ---------------- */
  function showAudio(fromPause) {
    var s = G.audio.getSettings();
    var range = U.el('input', { type: 'range', min: '0', max: '100', value: String(Math.round(s.volume * 100)) });
    var label = U.el('div', { class: 'muted', text: '当前音量：' + Math.round(s.volume * 100) + '%' });
    range.addEventListener('input', function () {
      G.audio.setVolume(parseInt(range.value, 10) / 100);
      label.textContent = '当前音量：' + range.value + '%';
    });
    var mute = U.el('input', {
      type: 'checkbox', checked: s.muted ? 'checked' : null,
      onchange: function () { G.audio.setMuted(mute.checked); }
    });
    show(U.el('div', {}, [
      U.el('h1', { style: { fontSize: '22px' }, text: '音效设置' }),
      U.el('div', { class: 'sub', text: '音效由浏览器实时合成，无需下载音频文件' }),
      U.el('div', { class: 'field' }, [U.el('label', { text: '音量' }), range, label]),
      U.el('div', { class: 'field' }, [U.el('label', {}, [mute, ' 静音'])]),
      U.el('div', { class: 'btn-row' }, [
        menuButton('试听', 'ghost', function () { G.audio.play('battle'); }),
        menuButton('完成', 'primary', function () {
          if (fromPause) { hide(); G.panels.closePanel(); } else showMain();
        })
      ])
    ]));
  }

  /* ---------------- 暂停菜单 ---------------- */
  function showPause() {
    var game = G.main.game;
    function item(label, kind, fn, disabled) { return menuButton(label, kind, fn, disabled); }
    show(U.el('div', {}, [
      U.el('h1', { style: { fontSize: '22px' }, text: '暂停' }),
      U.el('div', { class: 'sub', text: '第 ' + game.turn + ' 回合 · ' + (game.factions[game.playerFactionId].name || '') }),
      U.el('div', { class: 'menu-buttons' }, [
        item('继续游戏', 'primary', function () { hide(); }),
        item('全屏 / 退出全屏（F11）', 'ghost', function () { G.main.toggleFullscreen(); }),
        item('图例（势力颜色）', 'ghost', function () { hide(); G.mapView.showLegend(); }),
        item('地图校准', 'ghost', function () { hide(); G.mapView.toggleCalib(); }),
        item('游戏成就', 'ghost', function () { showAchievements(true); }),
        item('保存进度', 'ghost', function () {
          var res = G.engine.save(game);
          G.ui.toast(res.ok ? '已保存到本地存档' : res.msg, res.ok ? 'good' : 'bad');
          if (res.ok) G.audio.play('confirm');
        }),
        item('导出存档', 'ghost', function () { showSaveExport(); }),
        item('导入存档', 'ghost', function () { showSaveImport(); }),
        item('玩法说明', 'ghost', function () { showHelp(true); }),
        item('音效设置', 'ghost', function () { showAudio(true); }),
        item('返回主菜单', 'danger', function () {
          G.ui.confirm('返回主菜单', '未保存的进度将丢失（每回合结束会自动存档）。', function () {
            hide();
            G.panels.closePanel();
            showMain();
          });
        })
      ])
    ]));
  }

  function showSaveExport() {
    var data = G.engine.serialize(G.main.game);
    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', text: '复制下面的文本即可备份存档（新开一局前建议先备份）。' }),
      U.el('textarea', {
        style: { width: '100%', height: '220px', fontFamily: 'monospace', fontSize: '11px' },
        text: data
      })
    ]);
    G.ui.modal({ title: '导出存档', body: body, width: '560px', actions: [{ label: '关闭', kind: 'ghost' }] });
  }

  function showSaveImport() {
    var body = U.el('div', {}, [
      U.el('div', { class: 'muted', text: '粘贴此前导出的存档文本，导入后将直接读取该局面（会覆盖当前进度）。' }),
      U.el('textarea', { style: { width: '100%', height: '200px', fontFamily: 'monospace', fontSize: '11px' }, text: '' })
    ]);
    G.ui.modal({
      title: '导入存档', body: body, width: '560px',
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '导入', kind: 'primary', onClick: function () {
            var ta = U.qs('.modal textarea');
            try {
              var obj = JSON.parse(ta.value);
              if (!obj || !obj.cities || !obj.factions) throw new Error('格式不正确');
              G.main.loadState(obj);
              G.ui.closeModal();
              hide();
              G.ui.toast('存档已导入', 'good');
            } catch (e) { G.audio.play('error'); G.ui.toast('导入失败：' + e.message, 'bad'); }
          }
        }
      ]
    });
  }

  /* ---------------- 结局 ---------------- */
  function showGameOver(result) {
    var game = G.main.game;
    var win = result === 'victory';
    var f = game.factions[game.playerFactionId];
    show(U.el('div', {}, [
      U.el('h1', { style: { fontSize: '26px' }, text: win ? '一统天下' : '霸业中落' }),
      U.el('div', { class: 'sub', text: win ? '五十城尽归旗下，四海归心' : '城池尽失、军队尽没，乱世再起' }),
      U.el('div', { class: 'kv-grid', style: { marginTop: '10px' } }, [
        U.el('div', {}, [U.kv('回合数', String(game.turn))]),
        U.el('div', {}, [U.kv('城市', String(M.citiesOf(game, f.id).length))]),
        U.el('div', {}, [U.kv('臣子', String(M.ministersOf(game, f.id).length))]),
        U.el('div', {}, [U.kv('战胜', String(game.stats.battlesWon))]),
        U.el('div', {}, [U.kv('战败', String(game.stats.battlesLost))]),
        U.el('div', {}, [U.kv('夺得城池', String(game.stats.citiesCaptured))])
      ]),
      U.el('div', { class: 'btn-row', style: { marginTop: '16px' } }, [
        menuButton('重新开始', 'primary', function () { showNewGame(); }),
        menuButton('返回主菜单', 'ghost', function () { showMain(); })
      ])
    ]));
  }

  return {
    showMain: showMain, showNewGame: showNewGame, showHelp: showHelp,
    showAudio: showAudio, showPause: showPause, showGameOver: showGameOver,
    showAchievements: showAchievements,
    hide: hide, isOpen: isOpen
  };
})();
