/* 全局配置：地图投影校准 + 全部数值规则常量。
   说明：规则文档中若干处数值表述有歧义，这里把每种解释固化成可调常量，
   并在注释里标明采用的读法，便于后续调整。 */
var G = (window.G = window.G || {});

G.CFG = {
  /* ---- 地图与投影 ---------------------------------------------------- */
  MAP: {
    image: 'assets/map.png',
    // 由 tools/calibrate_map.py 拟合（等距圆柱投影，覆盖中国及周边）
    lonMin: 66.03, lonMax: 135.50, latMin: 13.02, latMax: 52.00
  },

  /* ---- 名气 fame ------------------------------------------------------ */
  FAME: {
    INIT: 10, MAX: 100,
    // 求贤：三档概率之和恒为 100%，即“求贤必定有人来投”，档位决定人物类别
    FICTIONAL_BASE: 90, FICTIONAL_PER_FAME: -0.3,
    HIST_LOW_BASE: 10, HIST_LOW_PER_FAME: 0.2,     // 综合能力值 < 80
    HIST_HIGH_PER_FAME: 0.1,                        // 综合能力值 >= 80
    HIGH_ABILITY: 80,
    DEFECT_FAME: 80, DEFECT_CHANCE: 1,              // fame>80 时每回合 1% 慕名投奔
    PER_GOOD_CITY: 0.02, GOOD_SOLIDITY: 80,         // 每回合 +0.02*民心>80 的城市数
    PER_BAD_CITY: -0.05, BAD_SOLIDITY: 30,          // 每回合 -0.05*民心<30 的城市数
    WIN_CAP: 15,                                    // 战胜名气增长上限（百分点）
    LOSE_FACTOR: 0.95                               // 战败名气减少 5%
  },

  /* ---- 金钱 money ----------------------------------------------------- */
  MONEY: {
    INIT: 20000,
    SOLDIER_UPKEEP: 1,      // 每回合每名士兵消耗 1 金钱
    LEVELUP_COST: 1,        // 每次升级每名士兵消耗 1 金钱（本作暂无升级功能，保留常量）
    CITY_INCOME_FACTOR: 10, // 每回合每城市 10*supply*tax
    DEBT_SOLIDITY_PENALTY: 1 // 金钱为负时（欠饷）：每城民心 -1，金钱归零（规则未定义，取温和处理）
  },

  /* ---- 城市 ----------------------------------------------------------- */
  CITY: {
    TAX_INIT: 20, TAX_MAX: 50, TAX_MIN: 0,
    SOLIDITY_INIT: 50, SOLIDITY_MAX: 100,
    SOLIDITY_CONQUER_MIN: 20, SOLIDITY_CONQUER_MAX: 40, // 夺城后民心随机 20~40
    SOLIDITY_CONQUER_EXTRA: -5,                          // 战争条款：夺城时民心再 -5
    RECRUIT_SOLIDITY_COST: 0.5,                          // 每征兵一次民心 -0.5
    SOLIDITY_FACTOR: 0.01,                               // 0.01*(20-tax)*(谋略/60)*(道德/60)
    SOLIDITY_BASE_TAX: 20, SOLIDITY_DIVISOR: 60,
    // 无太守时由吏员代管：谋略按此值计算（仅为太守的三分之一），避免无太守城市直接饿死
    NO_GOVERNOR_STRATEGY: 20, NO_GOVERNOR_MORALITY: 30,
    REBEL_SOLIDITY: 20, REBEL_CHANCE: 1,                 // 民心<20 时每回合 1% 叛乱
    FOOD_LOSS_CHANCE_SPAN: 20, FOOD_LOSS_RATIO: 0.1,     // (20-民心)% 概率损失 10% 粮食
    FOOD_INIT: 50000,
    FOOD_CONQUER_MIN: 10000, FOOD_CONQUER_MAX: 20000,    // 夺城后粮食随机 10000~20000
    FOOD_GROWTH_FACTOR: 10,                              // 10*supply*tax*(谋略/60)
    FOOD_STARVE_SOLIDITY: -2, FOOD_STARVE_POP: 0.1,      // 粮食<0：民心 -2，人口 -10%
    FOOD_REBEL: -30000,                                  // 粮食<-30000：城市叛乱
    SUPPLY_MAX: 100, POP_MAX: 500000, DEFENSE_MAX: 100,
    ARMY_SLOTS: 5,                                       // 一城最多驻扎 5 支军队
    RECRUIT_POP_RATIO: 0.1,                              // 单次征兵不超过人口 10%
    BUILD_COST: 3000,                                    // 3000 - 太守综合 - 2*主簿综合
    BUILD_COST_MIN: 300,
    BUILD_GAIN: 1,                                       // +1 民心 +1 物产 +1 防御
    GUARDS: 2                                            // 主簿 2 名
  },

  /* ---- 军队 ----------------------------------------------------------- */
  ARMY: {
    ATTACK_INIT: 1, DEFENSE_INIT: 1, MOVABILITY_INIT: 1, STAT_MAX: 5,
    ATK_GAIN_DIV: 200, ATK_CAP_DIV: 20,   // 每胜 +武力/200，上限 武力/20
    DEF_GAIN_DIV: 200, DEF_CAP_DIV: 20,   // 每胜 +谋略/200，上限 谋略/20
    MOV_GAIN_DIV: 100, MOV_CAP_DIV: 20,   // 每胜 +文艺/100，上限 文艺/20
    DEPUTY_MAX: 3,
    NAME_MAX: 8,          // 军名最长字数
    SPLIT_MIN_SOLDIERS: 1
  },

  /* ---- 臣子 ----------------------------------------------------------- */
  MINISTER: {
    SALARY_INIT: 50, SALARY_MAX: 500, SALARY_REWARD_STEP: 50,
    BONUS_THRESHOLDS: [100, 200, 350, 500], BONUS_MAX: 3,
    FICTIONAL_STAT_MAX: 60, FICTIONAL_STAT_LOW: 50, FICTIONAL_LOW_CHANCE: 0.9
  },

  /* ---- 战争 ----------------------------------------------------------- */
  WAR: {
    DEF_LOSS_DIV: 15,    // 守军损失 = (A武+A谋)/(D武+D谋) * 攻方soldier * 攻方attack / (15*守方defense)
    ATK_LOSS_DIV: 3,     // 攻军损失 = (D武+D谋)/(A武+A谋) * 守方soldier * 守方attack / (3*攻方defense)
    CITY_DEFENSE_BONUS: 100, // 守城时守军 defense += city-defense/100
    ATTACK_SOLDIER_RATIO: 2 / 3, // 单回合投入不超过本军士兵数的 2/3
    DEF_GENERALS_PER_DIR: 2,
    ESCAPE_STAT: 'strategy', // 逃脱概率 = strategy%
    DEATH_STAT: 'morality',  // 死亡概率 = morality%
    POWER_BASE: 0.5, POWER_DIV: 100, // 士兵能力指数 = 0.5 + 军官(武+谋+艺)/3 / 100
    NO_GENERAL_STAT: 30,     // 某方向未派将领时，按无名守将的武力/谋略计算
    FAME_POWER_SCALE: 15,    // 名气增长 = 15*p/(1+p)，p=(敌兵/我兵)*(敌能力/我能力)
    RETREAT_FAME_FACTOR: 0.98, // 攻方主动撤退：名气 -2%（规则未定义，取轻罚）
    MAX_ROUNDS_PER_BATTLE: 12
  },

  /* ---- 邦交（关系） ---------------------------------------------------- */
  DIPLO: {
    INIT_MIN: 30, INIT_MAX: 70,   // 开局与其他势力的关系随机 30~70
    MIN: 0, MAX: 100,
    HOSTILE_BELOW: 30,            // 低于 30：关系越差越可能来犯
    FRIENDLY_ABOVE: 70,           // 高于 70：关系越好越可能馈赠金钱
    ATTACK_PENALTY: -5,           // 每进攻一次某势力的城市，关系 -5
    GIFT_COST: 5000,              // 送礼花费
    GIFT_REL_GAIN: 1,             // 送礼所得关系
    AI_GIFT_MIN: 1000, AI_GIFT_MAX: 2000,
    AI_GIFT_BASE_CHANCE: 25,      // 关系 100 时每回合馈赠概率（%），金额越大越不易出现
    LOW_REL_TOLERANCE: 0.6,       // 关系 0 时额外容忍的攻城难度（+60%）
    WEAK_FACTOR: 0.6              // “实力较强”门槛：总兵力不低于我方的此比例
  },

  /* ---- 回合与势力 ------------------------------------------------------ */
  TURN: {
    ENERGY_PER_CITY: 1,     // 每回合获得“城市数个”精力
    ENERGY_MIN: 3,          // 城市数为 1、2、3 时，每回合精力固定为 3
    FREE_ACTIONS: ['tax', 'appointCity', 'appointArmy', 'reward'] // 不计精力消耗
  },
  WORLD: {
    TOTAL_CITIES: 50,
    AI_FACTIONS: 15,
    PLAYER_START_CITIES: 1,
    PLAYER_START_MINISTERS: 3,
    PLAYER_START_ARMIES: 2,
    PLAYER_START_SOLDIERS: 4000,
    AI_START_MINISTERS_MIN: 5,
    AI_START_MINISTERS_MAX: 8,
    AI_START_ARMIES: 1,
    AI_START_SOLDIERS: 2000,
    MIN_POOL_PER_CITY: 6,
    MAX_FACTIONS: 26,          // 势力数上限（含叛乱势力），超过后叛乱者投靠既有独立势力
    NEIGHBOR_RADIUS_KM: 330,   // 自动邻接半径（约一个“距离”）；过远会导致一城邻居过多
    AI_ATTACK_TURN: 8,         // 前若干回合 AI 不主动进攻玩家（给玩家发展时间）
    SAVE_KEY: 'zhanguo.save.v1',
    SETTINGS_KEY: 'zhanguo.settings.v1',
    CALIB_KEY: 'zhanguo.mapcalib.v1'
  }
};

/* ---- 投影 ------------------------------------------------------------ */
G.map = (function () {
  var calib = null;   // {lonMin,lonMax,latMin,latMax} 或用户在地图界面手动微调后的值

  function load() {
    try {
      var raw = localStorage.getItem(G.CFG.WORLD.CALIB_KEY);
      if (raw) calib = JSON.parse(raw);
    } catch (e) { /* 忽略 */ }
  }

  function current() {
    if (!calib) load();
    return calib || G.CFG.MAP;
  }

  /* 经纬度 -> 归一化坐标(0~1) */
  function projectNorm(lon, lat) {
    var m = current();
    return {
      nx: (lon - m.lonMin) / (m.lonMax - m.lonMin),
      ny: (m.latMax - lat) / (m.latMax - m.latMin)
    };
  }

  function setCalibration(c) {
    calib = c;
    try { localStorage.setItem(G.CFG.WORLD.CALIB_KEY, JSON.stringify(c)); } catch (e) {}
  }

  function saveCalibration() {
    if (calib) { try { localStorage.setItem(G.CFG.WORLD.CALIB_KEY, JSON.stringify(calib)); } catch (e) {} }
  }

  function resetCalibration() {
    calib = null;
    try { localStorage.removeItem(G.CFG.WORLD.CALIB_KEY); } catch (e) {}
  }

  return {
    projectNorm: projectNorm,
    current: current,
    setCalibration: setCalibration,
    saveCalibration: saveCalibration,
    resetCalibration: resetCalibration
  };
})();
