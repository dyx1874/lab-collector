// Parsing engine: extract structured lab indicators from OCR text

// Common lab indicator name dictionary (Chinese → English abbreviation)
const INDICATOR_DICT = {
  // 血常规
  '白细胞计数': 'WBC', '白细胞': 'WBC', '红细胞计数': 'RBC', '红细胞': 'RBC',
  '血红蛋白': 'HGB', '血红蛋白浓度': 'HGB', '红细胞比积': 'HCT', '红细胞压积': 'HCT',
  '血小板计数': 'PLT', '血小板': 'PLT', '中性粒细胞百分比': 'NEUT%', '中性粒细胞比值': 'NEUT%',
  '淋巴细胞百分比': 'LYMPH%', '淋巴细胞比值': 'LYMPH%', '单核细胞百分比': 'MONO%',
  '嗜酸性粒细胞百分比': 'EO%', '嗜碱性粒细胞百分比': 'BASO%',
  '中性粒细胞绝对值': 'NEUT#', '淋巴细胞绝对值': 'LYMPH#',
  '平均红细胞体积': 'MCV', '平均红细胞血红蛋白量': 'MCH',
  '平均红细胞血红蛋白浓度': 'MCHC', '红细胞分布宽度': 'RDW',
  '平均血小板体积': 'MPV', '血小板分布宽度': 'PDW',
  'C反应蛋白': 'CRP', '超敏C反应蛋白': 'hs-CRP',

  // 肝功能
  '谷丙转氨酶': 'ALT', '丙氨酸氨基转移酶': 'ALT', '谷草转氨酶': 'AST',
  '天门冬氨酸氨基转移酶': 'AST', '总胆红素': 'TBIL', '直接胆红素': 'DBIL',
  '间接胆红素': 'IBIL', '总蛋白': 'TP', '白蛋白': 'ALB', '球蛋白': 'GLB',
  '白球比': 'A/G', 'γ-谷氨酰转肽酶': 'GGT', '碱性磷酸酶': 'ALP',
  '总胆汁酸': 'TBA', '胆碱酯酶': 'CHE',

  // 肾功能
  '肌酐': 'Cr', '尿素': 'Urea', '尿素氮': 'BUN', '尿酸': 'UA',
  '胱抑素C': 'CysC', 'β2-微球蛋白': 'β2-MG',

  // 血脂
  '总胆固醇': 'TC', '甘油三酯': 'TG', '高密度脂蛋白': 'HDL-C',
  '高密度脂蛋白胆固醇': 'HDL-C', '低密度脂蛋白': 'LDL-C',
  '低密度脂蛋白胆固醇': 'LDL-C', '载脂蛋白A1': 'ApoA1', '载脂蛋白B': 'ApoB',

  // 血糖
  '葡萄糖': 'GLU', '空腹血糖': 'FBG', '糖化血红蛋白': 'HbA1c',

  // 电解质
  '钾': 'K', '钠': 'Na', '氯': 'Cl', '钙': 'Ca', '镁': 'Mg', '磷': 'P',

  // 甲状腺功能
  '促甲状腺激素': 'TSH', '三碘甲状腺原氨酸': 'T3', '甲状腺素': 'T4',
  '游离T3': 'FT3', '游离T4': 'FT4', '抗甲状腺过氧化物酶抗体': 'TPOAb',
  '抗甲状腺球蛋白抗体': 'TGAb',

  // 肿瘤标志物
  '甲胎蛋白': 'AFP', '癌胚抗原': 'CEA', 'CA19-9': 'CA19-9', 'CA125': 'CA125',
  'CA15-3': 'CA15-3', '前列腺特异性抗原': 'PSA', '游离PSA': 'fPSA',

  // 乙肝
  '乙肝表面抗原': 'HBsAg', '乙肝表面抗体': 'HBsAb', '乙肝e抗原': 'HBeAg',
  '乙肝e抗体': 'HBeAb', '乙肝核心抗体': 'HBcAb',

  // 尿常规
  '尿蛋白': 'PRO', '尿糖': 'GLU(u)', '尿潜血': 'BLD', '尿酮体': 'KET',
  '尿胆红素': 'BIL', '尿胆原': 'URO', '尿比重': 'SG', '尿pH': 'pH',
  '尿白细胞': 'LEU', '尿亚硝酸盐': 'NIT',
};

// Parse OCR text to extract structured indicators
function parseOCRText(ocrData) {
  const text = ocrData.text || '';
  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  // Parse confidence info from Tesseract result
  const wordConfs = [];
  if (ocrData.words) {
    for (const word of ocrData.words) {
      wordConfs.push(word.confidence);
    }
  }
  const avgConfidence = wordConfs.length > 0
    ? wordConfs.reduce((a, b) => a + b, 0) / wordConfs.length
    : 70;

  // Try multiple parsing strategies
  let indicators = tryTableParse(lines);
  if (indicators.length === 0) {
    indicators = tryKeyValueParse(lines);
  }
  if (indicators.length === 0) {
    indicators = tryLineByLineParse(lines);
  }

  // Post-process: match against known indicators, determine flags
  indicators = postProcessIndicators(indicators, avgConfidence);

  return {
    indicators,
    rawText: text,
    confidence: Math.round(avgConfidence)
  };
}

// Strategy 1: Table-style parsing (most common for lab reports)
function tryTableParse(lines) {
  const results = [];

  // Pattern for lab result lines:
  // "项目名  结果值  单位  参考范围"
  // e.g. "白细胞计数(WBC)  6.8  10^9/L  3.5-9.5"
  const tablePattern = /^([^\d]+?)\s+([\d.]+[+\-]?)\s*(\S*)\s+([\d.<>～~\-—]+\s*[～~\-—]*\s*[\d.]*)$/;
  const simplePattern = /^([^\d]+?)\s+([\d.]+[+\-]?)\s*(\S*)$/;

  for (const line of lines) {
    // Skip non-data lines
    if (line.length < 3) continue;
    if (/^(姓名|性别|年龄|科别|病区|床号|住院号|门诊号|样本|标本|送检|检验|审核|报告|日期|时间|编号|ID)/.test(line)) continue;

    let match = line.match(tablePattern);
    if (match) {
      results.push({
        name: cleanName(match[1]),
        value: match[2].trim(),
        unit: match[3].replace(/[\/\\]/g, '/') || '',
        refRange: match[4].trim(),
        flag: '',
        confidence: 'high'
      });
      continue;
    }

    match = line.match(simplePattern);
    if (match) {
      const name = cleanName(match[1]);
      if (isLikelyIndicator(name)) {
        results.push({
          name,
          value: match[2].trim(),
          unit: (match[3] || '').replace(/[\/\\]/g, '/'),
          refRange: '',
          flag: '',
          confidence: 'medium'
        });
      }
    }
  }

  return results;
}

// Strategy 2: Key-value pair parsing
function tryKeyValueParse(lines) {
  const results = [];

  // Pattern: "项目名：结果值" or "项目名 结果值" followed by units
  const kvPatterns = [
    /^([^：:\d]+?)[：:]\s*([\d.<>]+)\s*(\S*)$/,
    /^([^\d]{2,15}?)\s{2,}([\d.<>]+)\s*(\S*)$/,
  ];

  for (const line of lines) {
    for (const pattern of kvPatterns) {
      const match = line.match(pattern);
      if (match) {
        const name = cleanName(match[1]);
        if (isLikelyIndicator(name)) {
          results.push({
            name,
            value: match[2].trim(),
            unit: (match[3] || '').replace(/[\/\\]/g, '/'),
            refRange: '',
            flag: '',
            confidence: 'medium'
          });
          break;
        }
      }
    }
  }

  return results;
}

// Strategy 3: Line-by-line fallback
function tryLineByLineParse(lines) {
  const results = [];

  for (const line of lines) {
    // Look for any line containing a number that might be a lab value
    const numMatch = line.match(/([^\d]{2,20}?)\s*([\d.]+[+\-]?)\s*([a-zA-Z\/ μμ]+)?$/);
    if (numMatch) {
      const name = cleanName(numMatch[1]);
      if (isLikelyIndicator(name) || isKnownIndicator(name)) {
        results.push({
          name,
          value: numMatch[2].trim(),
          unit: (numMatch[3] || '').trim(),
          refRange: '',
          flag: '',
          confidence: 'low'
        });
      }
    }
  }

  return results;
}

// Clean indicator name
function cleanName(name) {
  return name
    .replace(/[\(\)（）\[\]【】]/g, '')
    .replace(/[0-9]+$/, '')  // trailing numbers
    .replace(/^[0-9.\s]+/, '') // leading numbers
    .trim();
}

// Check if text looks like a valid indicator name
function isLikelyIndicator(name) {
  if (name.length < 1 || name.length > 20) return false;
  // Contains Chinese characters (medical terms in Chinese)
  if (/[一-鿿]/.test(name)) return true;
  // Known abbreviation
  if (/^[A-Za-z#%\-\.\/\s]{2,10}$/.test(name) && name.length > 1) return true;
  return false;
}

// Check against known indicator dictionary
function isKnownIndicator(name) {
  return INDICATOR_DICT.hasOwnProperty(name);
}

// Post-process indicators: match against dictionary, determine abnormal flags
function postProcessIndicators(indicators, avgConfidence) {
  return indicators.map(ind => {
    // Try dictionary matching
    if (INDICATOR_DICT[ind.name]) {
      // Keep original name
    }

    // Determine abnormal flag by comparing with reference range
    if (ind.refRange && ind.value) {
      ind.flag = determineFlag(ind.value, ind.refRange);
    }

    // Adjust confidence
    if (ind.confidence === 'low') {
      // Boost confidence if it matches known indicator
      if (isKnownIndicator(ind.name)) {
        ind.confidence = 'medium';
      }
    }

    return ind;
  });
}

// Compare value with reference range to determine abnormal flag
function determineFlag(valueStr, refRangeStr) {
  const value = parseFloat(valueStr);
  if (isNaN(value)) return '';

  // Parse reference range like "3.5-9.5", "135~145", "<1.0", ">100"
  const rangeMatch = refRangeStr.match(/([\d.]+)\s*[-\-～~]\s*([\d.]+)/);
  if (rangeMatch) {
    const low = parseFloat(rangeMatch[1]);
    const high = parseFloat(rangeMatch[2]);
    if (value < low) return '↓';
    if (value > high) return '↑';
    return '';
  }

  const lessThanMatch = refRangeStr.match(/[<＜]\s*([\d.]+)/);
  if (lessThanMatch) {
    const limit = parseFloat(lessThanMatch[1]);
    if (value >= limit) return '↑';
    return '';
  }

  const greaterThanMatch = refRangeStr.match(/[>＞]\s*([\d.]+)/);
  if (greaterThanMatch) {
    const limit = parseFloat(greaterThanMatch[1]);
    if (value <= limit) return '↓';
    return '';
  }

  return '';
}
