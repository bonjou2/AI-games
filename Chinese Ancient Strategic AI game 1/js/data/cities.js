/* 城市数据：50 座按真实历史命名与定位的城市。
   lon/lat 为真实经纬度，运行期由 G.map.project() 换算为地图像素坐标。
   supply 物产(0-100) / population 人口(0-500000) / defense 防御(0-100) 为按城市现实设定的固定初始值。 */
var G = (window.G = window.G || {});
G.data = G.data || {};

G.data.REGIONS = ['华北', '中原', '并州', '西北', '巴蜀', '荆楚', '江南', '岭南', '东南', '东北'];

G.data.CITIES = [
  { id: 'jicheng',  name: '蓟城', modern: '北京',   region: '华北', lon: 116.40, lat: 39.90, supply: 62, population: 200000, defense: 78 },
  { id: 'zhongshan',name: '中山', modern: '定州',   region: '华北', lon: 114.99, lat: 38.52, supply: 55, population: 130000, defense: 56 },
  { id: 'yecheng',  name: '邺城', modern: '临漳',   region: '华北', lon: 114.62, lat: 36.29, supply: 68, population: 220000, defense: 72 },
  { id: 'pingyuan', name: '平原', modern: '德州',   region: '华北', lon: 116.36, lat: 37.44, supply: 60, population: 150000, defense: 54 },
  { id: 'puyang',   name: '濮阳', modern: '濮阳',   region: '华北', lon: 115.03, lat: 35.76, supply: 58, population: 160000, defense: 60 },
  { id: 'linzi',    name: '临淄', modern: '淄博',   region: '华北', lon: 118.30, lat: 36.83, supply: 66, population: 180000, defense: 60 },
  { id: 'beihai',   name: '北海', modern: '潍坊',   region: '华北', lon: 119.10, lat: 36.71, supply: 62, population: 170000, defense: 55 },
  { id: 'donglai',  name: '东莱', modern: '烟台',   region: '华北', lon: 121.45, lat: 37.46, supply: 55, population: 130000, defense: 56 },
  { id: 'yunzhong', name: '云中', modern: '大同',   region: '华北', lon: 113.30, lat: 40.09, supply: 42, population:  90000, defense: 66 },

  { id: 'changan',  name: '长安', modern: '西安',   region: '中原', lon: 108.94, lat: 34.34, supply: 72, population: 300000, defense: 82 },
  { id: 'luoyang',  name: '洛阳', modern: '洛阳',   region: '中原', lon: 112.45, lat: 34.62, supply: 70, population: 280000, defense: 78 },
  { id: 'xuchang',  name: '许昌', modern: '许昌',   region: '中原', lon: 113.85, lat: 34.03, supply: 62, population: 190000, defense: 66 },
  { id: 'chenliu',  name: '陈留', modern: '开封',   region: '中原', lon: 114.31, lat: 34.80, supply: 64, population: 200000, defense: 68 },
  { id: 'runan',    name: '汝南', modern: '驻马店', region: '中原', lon: 114.02, lat: 32.98, supply: 56, population: 170000, defense: 54 },
  { id: 'qiaojun',  name: '谯郡', modern: '亳州',   region: '中原', lon: 115.78, lat: 33.87, supply: 55, population: 150000, defense: 52 },
  { id: 'pengcheng',name: '彭城', modern: '徐州',   region: '中原', lon: 117.19, lat: 34.26, supply: 58, population: 160000, defense: 66 },
  { id: 'xiapi',    name: '下邳', modern: '邳州',   region: '中原', lon: 117.96, lat: 34.31, supply: 52, population: 130000, defense: 60 },
  { id: 'langya',   name: '琅琊', modern: '临沂',   region: '中原', lon: 118.36, lat: 35.10, supply: 56, population: 145000, defense: 58 },

  { id: 'jinyang',  name: '晋阳', modern: '太原',   region: '并州', lon: 112.55, lat: 37.87, supply: 55, population: 175000, defense: 74 },
  { id: 'tianshui', name: '天水', modern: '天水',   region: '西北', lon: 105.72, lat: 34.58, supply: 45, population: 100000, defense: 64 },
  { id: 'wuwei',    name: '武威', modern: '武威',   region: '西北', lon: 102.64, lat: 37.93, supply: 44, population: 110000, defense: 62 },
  { id: 'jincheng', name: '金城', modern: '兰州',   region: '西北', lon: 103.83, lat: 36.06, supply: 40, population: 100000, defense: 58 },
  { id: 'shuofang', name: '朔方', modern: '银川',   region: '西北', lon: 106.23, lat: 38.49, supply: 40, population:  90000, defense: 56 },
  { id: 'hanzhong', name: '汉中', modern: '汉中',   region: '西北', lon: 107.03, lat: 33.07, supply: 52, population: 130000, defense: 72 },

  { id: 'chengdu',  name: '成都', modern: '成都',   region: '巴蜀', lon: 104.07, lat: 30.57, supply: 82, population: 380000, defense: 76 },
  { id: 'bajun',    name: '巴郡', modern: '重庆',   region: '巴蜀', lon: 106.55, lat: 29.56, supply: 66, population: 210000, defense: 68 },
  { id: 'jianning', name: '建宁', modern: '曲靖',   region: '巴蜀', lon: 103.80, lat: 25.49, supply: 40, population:  90000, defense: 46 },
  { id: 'yunnan',   name: '云南', modern: '大理',   region: '巴蜀', lon: 100.27, lat: 25.61, supply: 42, population: 100000, defense: 48 },

  { id: 'xiangyang',name: '襄阳', modern: '襄阳',   region: '荆楚', lon: 112.12, lat: 32.01, supply: 66, population: 230000, defense: 86 },
  { id: 'jiangling',name: '江陵', modern: '荆州',   region: '荆楚', lon: 112.19, lat: 30.35, supply: 64, population: 210000, defense: 72 },
  { id: 'wancheng', name: '宛城', modern: '南阳',   region: '荆楚', lon: 112.53, lat: 32.99, supply: 60, population: 210000, defense: 64 },
  { id: 'wuchang',  name: '武昌', modern: '鄂州',   region: '荆楚', lon: 114.89, lat: 30.40, supply: 58, population: 150000, defense: 68 },
  { id: 'changsha', name: '长沙', modern: '长沙',   region: '荆楚', lon: 112.94, lat: 28.23, supply: 66, population: 220000, defense: 62 },
  { id: 'wuling',   name: '武陵', modern: '常德',   region: '荆楚', lon: 111.70, lat: 29.03, supply: 56, population: 135000, defense: 50 },
  { id: 'guiyang',  name: '桂阳', modern: '郴州',   region: '荆楚', lon: 113.03, lat: 25.77, supply: 50, population: 120000, defense: 48 },
  { id: 'chaisang', name: '柴桑', modern: '九江',   region: '荆楚', lon: 116.00, lat: 29.71, supply: 62, population: 155000, defense: 66 },
  { id: 'yuzhang',  name: '豫章', modern: '南昌',   region: '荆楚', lon: 115.86, lat: 28.68, supply: 66, population: 185000, defense: 56 },

  { id: 'jianye',   name: '建业', modern: '南京',   region: '江南', lon: 118.80, lat: 32.06, supply: 70, population: 310000, defense: 74 },
  { id: 'wujun',    name: '吴郡', modern: '苏州',   region: '江南', lon: 120.60, lat: 31.30, supply: 78, population: 360000, defense: 60 },
  { id: 'kuaiji',   name: '会稽', modern: '绍兴',   region: '江南', lon: 120.58, lat: 30.00, supply: 76, population: 320000, defense: 58 },
  { id: 'guangling',name: '广陵', modern: '扬州',   region: '江南', lon: 119.42, lat: 32.39, supply: 70, population: 205000, defense: 56 },
  { id: 'shouchun', name: '寿春', modern: '寿县',   region: '江南', lon: 116.79, lat: 32.58, supply: 60, population: 175000, defense: 70 },
  { id: 'hefei',    name: '合肥', modern: '合肥',   region: '江南', lon: 117.28, lat: 31.86, supply: 56, population: 165000, defense: 74 },

  { id: 'nanhai',   name: '南海', modern: '广州',   region: '岭南', lon: 113.26, lat: 23.13, supply: 72, population: 250000, defense: 62 },
  { id: 'cangwu',   name: '苍梧', modern: '梧州',   region: '岭南', lon: 111.28, lat: 23.48, supply: 56, population: 135000, defense: 48 },
  { id: 'jiaozhi',  name: '交趾', modern: '河内',   region: '岭南', lon: 105.85, lat: 21.03, supply: 58, population: 155000, defense: 56 },
  { id: 'hepu',     name: '合浦', modern: '北海',   region: '岭南', lon: 109.20, lat: 21.66, supply: 46, population:  85000, defense: 42 },

  { id: 'jianan',   name: '建安', modern: '福州',   region: '东南', lon: 119.30, lat: 26.07, supply: 60, population: 145000, defense: 52 },

  { id: 'liaodong', name: '辽东', modern: '辽阳',   region: '东北', lon: 123.17, lat: 41.27, supply: 46, population:  95000, defense: 56 },
  { id: 'lelang',   name: '乐浪', modern: '平壤',   region: '东北', lon: 125.75, lat: 39.02, supply: 52, population: 105000, defense: 52 }
];
