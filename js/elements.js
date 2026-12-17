/**
 * elements.js
 * 頭 20 種元素資料庫（原子序 1–20：氫 H 至 鈣 Ca）
 * 頭 20 種元素排佈口訣為 2, 8, 8, 2；畫布第 4 層開放放置多於 2 粒以供測試與試錯
 */

const SHELL_MAX = [2, 8, 8, 8];

const SHELL_META = [
  { index: 0, label: '第 1 層', shortLabel: 'K 層', max: 2, capLabel: '最多 2 粒', color: '#3B8EEA', soft: '#E8F3FF', dark: '#1D64B8' },
  { index: 1, label: '第 2 層', shortLabel: 'L 層', max: 8, capLabel: '最多 8 粒', color: '#26B394', soft: '#E5F9F4', dark: '#147C66' },
  { index: 2, label: '第 3 層', shortLabel: 'M 層', max: 8, capLabel: '先放 8 粒', color: '#876AE8', soft: '#F1ECFF', dark: '#5A3FB8' },
  { index: 3, label: '第 4 層', shortLabel: 'N 層', max: 8, capLabel: '可放多粒', color: '#F08344', soft: '#FFF0E6', dark: '#B8541D' }
];

const ELEMENTS = [
  {
    atomicNumber: 1, symbol: 'H', nameZh: '氫', nameEn: 'Hydrogen',
    period: 1, category: '非金屬', categoryKey: 'nonmetal',
    config: [1],
    tip: '宇宙中含量最多嘅元素，係最簡單嘅原子，只有 1 粒電子！'
  },
  {
    atomicNumber: 2, symbol: 'He', nameZh: '氦', nameEn: 'Helium',
    period: 1, category: '貴氣體', categoryKey: 'noble',
    config: [2],
    tip: '氣球之所以可以飄上天，就係入面充咗輕飄飄又唔易燃燒嘅氦氣。'
  },
  {
    atomicNumber: 3, symbol: 'Li', nameZh: '鋰', nameEn: 'Lithium',
    period: 2, category: '金屬', categoryKey: 'metal',
    config: [2, 1],
    tip: '手提電話同平板電腦入面嘅充電池，好多都係靠鋰離子電池供電。'
  },
  {
    atomicNumber: 4, symbol: 'Be', nameZh: '鈹', nameEn: 'Beryllium',
    period: 2, category: '金屬', categoryKey: 'metal',
    config: [2, 2],
    tip: '質地好輕又好堅硬，常用嚟製造衛星同望遠鏡嘅零件。'
  },
  {
    atomicNumber: 5, symbol: 'B', nameZh: '硼', nameEn: 'Boron',
    period: 2, category: '類金屬', categoryKey: 'metalloid',
    config: [2, 3],
    tip: '實驗室用嘅耐熱玻璃（例如燒杯）就加入咗硼，唔容易爆裂。'
  },
  {
    atomicNumber: 6, symbol: 'C', nameZh: '碳', nameEn: 'Carbon',
    period: 2, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 4],
    tip: '鉛筆芯入面嘅石墨同閃閃發光嘅鑽石，其實都係由碳原子組成！'
  },
  {
    atomicNumber: 7, symbol: 'N', nameZh: '氮', nameEn: 'Nitrogen',
    period: 2, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 5],
    tip: '我哋呼吸嘅空氣入面，有大約 78% 都係氮氣，薯片包裝都用佢保鮮。'
  },
  {
    atomicNumber: 8, symbol: 'O', nameZh: '氧', nameEn: 'Oxygen',
    period: 2, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 6],
    tip: '空氣中約佔 21%，係人類同動植物進行呼吸作用不可或缺嘅氣體。'
  },
  {
    atomicNumber: 9, symbol: 'F', nameZh: '氟', nameEn: 'Fluorine',
    period: 2, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 7],
    tip: '牙膏同部分飲用水會加入少量氟化物，幫手預防蛀牙、強化琺瑯質。'
  },
  {
    atomicNumber: 10, symbol: 'Ne', nameZh: '氖', nameEn: 'Neon',
    period: 2, category: '貴氣體', categoryKey: 'noble',
    config: [2, 8],
    tip: '第 1、2 層全部填滿（2, 8），非常穩定！通電後會發出鮮艷紅橙色光。'
  },
  {
    atomicNumber: 11, symbol: 'Na', nameZh: '鈉', nameEn: 'Sodium',
    period: 3, category: '金屬', categoryKey: 'metal',
    config: [2, 8, 1],
    tip: '平時食嘅食鹽（氯化鈉），就係由鈉同氯結合而成嘅化合物。'
  },
  {
    atomicNumber: 12, symbol: 'Mg', nameZh: '鎂', nameEn: 'Magnesium',
    period: 3, category: '金屬', categoryKey: 'metal',
    config: [2, 8, 2],
    tip: '鎂帶燃燒時會發出非常耀眼嘅白光，亦都係植物葉綠素嘅重要成分。'
  },
  {
    atomicNumber: 13, symbol: 'Al', nameZh: '鋁', nameEn: 'Aluminium',
    period: 3, category: '金屬', categoryKey: 'metal',
    config: [2, 8, 3],
    tip: '汽水罐同錫紙（鋁箔）都係用鋁製成，好輕身又容易回收再造。'
  },
  {
    atomicNumber: 14, symbol: 'Si', nameZh: '矽', nameEn: 'Silicon',
    period: 3, category: '類金屬', categoryKey: 'metalloid',
    config: [2, 8, 4],
    tip: '沙石主要成分係二氧化矽，而電腦晶片同太陽能電池板都靠純矽製造。'
  },
  {
    atomicNumber: 15, symbol: 'P', nameZh: '磷', nameEn: 'Phosphorus',
    period: 3, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 8, 5],
    tip: '人體嘅骨骼、牙齒同細胞 DNA 入面，都含有豐富嘅磷元素。'
  },
  {
    atomicNumber: 16, symbol: 'S', nameZh: '硫', nameEn: 'Sulfur',
    period: 3, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 8, 6],
    tip: '硫磺係淡黃色固體，溫泉周邊有時聞到嘅特殊氣味就同硫化合物有關。'
  },
  {
    atomicNumber: 17, symbol: 'Cl', nameZh: '氯', nameEn: 'Chlorine',
    period: 3, category: '非金屬', categoryKey: 'nonmetal',
    config: [2, 8, 7],
    tip: '游泳池會加入適量氯化合物消毒殺菌，令池水保持清潔衛生。'
  },
  {
    atomicNumber: 18, symbol: 'Ar', nameZh: '氬', nameEn: 'Argon',
    period: 3, category: '貴氣體', categoryKey: 'noble',
    config: [2, 8, 8],
    tip: '第 3 層放滿 8 粒電子（2, 8, 8），達到八隅體穩定狀態！常用嚟充入傳統燈泡保護燈絲。'
  },
  {
    atomicNumber: 19, symbol: 'K', nameZh: '鉀', nameEn: 'Potassium',
    period: 4, category: '金屬', categoryKey: 'metal',
    config: [2, 8, 8, 1],
    tip: '香蕉含有豐富鉀質，對維持神經傳導同肌肉正常運作好有幫助。'
  },
  {
    atomicNumber: 20, symbol: 'Ca', nameZh: '鈣', nameEn: 'Calcium',
    period: 4, category: '金屬', categoryKey: 'metal',
    config: [2, 8, 8, 2],
    tip: '牛奶同豆腐富含鈣質，可以幫手強化骨骼同牙齒；粉筆亦含有碳酸鈣。'
  }
];

/** 根據原子序取得元素資料 */
function getElementByNumber(num) {
  return ELEMENTS.find(el => el.atomicNumber === Number(num)) || null;
}

/** 根據化學符號取得元素資料 */
function getElementBySymbol(symbol) {
  return ELEMENTS.find(el => el.symbol === symbol) || null;
}

/** 將元素電子排佈補齊至 4 層陣列，例如 [2, 4] -> [2, 4, 0, 0] */
function normalizeConfig(config) {
  return [
    Number(config[0] || 0),
    Number(config[1] || 0),
    Number(config[2] || 0),
    Number(config[3] || 0)
  ];
}

/** 格式化顯示電子排佈文字，例如 [2, 8, 1, 0] -> "2, 8, 1" */
function formatConfig(config) {
  const arr = normalizeConfig(config);
  let lastNonZero = -1;
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] > 0) {
      lastNonZero = i;
      break;
    }
  }
  if (lastNonZero === -1) return '0';
  return arr.slice(0, lastNonZero + 1).join(', ');
}

/** 檢查兩組電子排佈是否完全一致 */
function isConfigEqual(a, b) {
  const na = normalizeConfig(a);
  const nb = normalizeConfig(b);
  return na.every((val, idx) => val === nb[idx]);
}

window.ElementData = {
  SHELL_MAX,
  SHELL_META,
  ELEMENTS,
  getElementByNumber,
  getElementBySymbol,
  normalizeConfig,
  formatConfig,
  isConfigEqual
};