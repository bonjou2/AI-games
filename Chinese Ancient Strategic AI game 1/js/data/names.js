/* 静态数据助手 + 虚构人物姓名池 */
var G = (window.G = window.G || {});
G.data = G.data || {};

(function () {
  var SURNAMES = ('赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭历戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴鬱胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍卻璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公').split('');
  var GIVEN1 = '文武功德仁义礼智信忠孝廉明明智勇毅刚强谋略经纬乾坤泰安宁康靖平平定远志远怀远元直子鱼伯符仲谋玄德孟德云长翼德孔明士元公瑾幼平子敬子布孝直文若奉孝仲德伯宁元让文远汉升孟起子龙子明伯言承嗣伯约伯符安国兴霸义山文长元直休昭君理公琰'.split('');
  var GIVEN2 = '文武德仁义礼智信忠孝廉明勇毅刚强谋策经纬乾坤泰安宁康靖平定远怀元直伯仲玄孟云翼孔士公瑾幼敬布孝若奉宁让远升起龙明言承约国兴义长休昭君理琰之其昌隆盛夏秋春秋冬松柏梅竹山川江河海岳峰岭玉石金石云霞星辰光华辉煌璜琮圭璧璋瑞瑾瑜'.split('');

  G.data.SURNAMES = SURNAMES;

  G.data.randomFictionalName = function () {
    var R = (G.util && G.util.next) ? G.util : null;
    function rnd() { return R ? R.next() : Math.random(); }
    function pickOne(arr) { return arr[Math.floor(rnd() * arr.length)]; }
    var s = pickOne(SURNAMES);
    var n = 1 + (rnd() < 0.65 ? 1 : 0);
    var g = pickOne(GIVEN1);
    if (n === 2) g += pickOne(GIVEN2);
    return s + g;
  };

  var cityIndex = null;
  G.data.cityMeta = function (id) {
    if (!cityIndex) {
      cityIndex = {};
      G.data.CITIES.forEach(function (c) { cityIndex[c.id] = c; });
    }
    return cityIndex[id];
  };
  G.data.cityName = function (id) {
    var c = G.data.cityMeta(id);
    return c ? c.name : id;
  };

  var figureIndex = null;
  G.data.figureById = function (id) {
    if (!figureIndex) {
      figureIndex = {};
      (G.data.FIGURES || []).forEach(function (f) { figureIndex[f.id] = f; });
    }
    return figureIndex[id];
  };

  /* 君主候选：帝王/地方势力且综合能力较高 */
  G.data.leaderCandidates = function () {
    var list = (G.data.FIGURES || []).filter(function (f) {
      return (f.identity === '皇帝' || f.identity === '地方势力') && f.overall >= 65;
    });
    list.sort(function (a, b) { return b.overall - a.overall; });
    return list;
  };
})();
