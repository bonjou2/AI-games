/* 台词库：人才投奔、攻城成功等事件随机取一句，代入 {name}/{state}/{city} 等变量 */
var G = (window.G = window.G || {});
G.data = G.data || {};

G.data.QUOTES = {
  /* 人才投奔：{name} 投奔者姓名，{state} 我方势力名 */
  talent: [
    '「久闻明公之名，如雷贯耳，愿执鞭随镫。」——{name}来投。',
    '{name}负剑而至：「某愿为前部，为明公破敌。」',
    '「良禽择木而栖，贤臣择主而事。」{name}拜于{state}阶下。',
    '{name}自荐于帐前，条陈时务，{state}众皆惊其才。',
    '「愿以微躯，助明公成不世之功。」{name}再拜受命。',
    '{name}闻{state}招贤纳士，星夜来归，行囊唯书一卷。',
    '「天下将乱，非命世之才不能济也。」{name}入幕，愿效尺寸之劳。',
    '{name}携家小来投，{state}厚礼待之，军中皆称得人。',
    '「某不才，愿为明公执笔研墨、筹画方略。」{name}入帐。',
    '{name}素有大志，闻{state}之名，慨然曰：「此吾主也。」'
  ],

  /* 攻城成功：{city} 城池名，{state} 攻方势力名 */
  capture: [
    '「城破矣！」{state}军入{city}，秋毫无犯。',
    '{city}城门洞开，{state}旌旗插上城楼。',
    '守军溃散，{city}易主，百姓夹道而观。',
    '「兵者，诡道也。」{state}一战而下{city}。',
    '{city}既下，{state}声威大振，远近皆惊。',
    '尘头起处，{state}军已据{city}，四门换防。',
    '鼓角声中，{city}换了大王旗。',
    '{city}守将弃城而走，{state}兵不血刃入城。',
    '{state}军列阵入{city}，出榜安民，市不易肆。',
    '「此城既得，进可图中原。」{state}诸将相庆于{city}城头。'
  ],

  /* 战败失城：{city} 城池名，{state} 攻方势力名 */
  lostCity: [
    '{city}失守，{state}军已入城。',
    '{city}城头易帜，我军退保他城。',
    '噩耗传来：{city}陷于{state}。'
  ],

  /* 慕名投奔（名气 > 80 时） */
  defection: [
    '{name}久闻明公之名，不召自来。',
    '{name}叹曰：「今日方知明主所在。」遂弃家来投。',
    '四方贤士传言：{state}有明主，{name}于是来归。'
  ]
};

/* 取一句台词并代入变量 */
G.data.quote = function (kind, vars) {
  var list = G.data.QUOTES[kind] || [];
  if (!list.length) return '';
  var line = G.util.pick(list);
  Object.keys(vars || {}).forEach(function (k) {
    line = line.split('{' + k + '}').join(String(vars[k]));
  });
  return line;
};
