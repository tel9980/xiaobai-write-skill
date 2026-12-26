#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const USAGE = `Usage: node check-facts.js [--check] [--json] [--year=YYYY] [--fail-on=hard|advisory] <file|dir...>

确定性事实检查（只报告，不改稿）——给「审核校正」的「审」提供可复算的硬依据，不靠模型自己心算：
  - 日期与星期：X月X日 + 星期/周/礼拜 是否对得上（含不存在的日期，如 2月30日）
  - 农历：1950–2100 年除夕的公历日期、该年腊月有没有三十（大年三十）是否写错
  - 节气：立春/清明/冬至的公历日期是否写错
  - 单位：X斤=Y公斤、X里=Y公里、X两=Y克 的换算是否写错
  - 算式：显式写出的 A×B=C / A加B等于C 是否算错
  - 年龄：出生年与岁数是否对得上（虚岁/周岁差 1 岁只提示）
  - 跨度：X月X日到Y月Y日共N天 是否对得上（含首尾或不算首尾都算过）
  - 节日：元旦/劳动节/国庆节/春节（按除夕表推算正月初一）的公历日期是否写错
  - 生肖：X年（属）Y年、X年出生属Y 是否对得上（按农历年，跨春节只提示）
  - 星座：X月X日出生是Y座 是否对得上（交界日只提示）
  - 史实年份：常见历史事件的年份是否写错（如 1997 香港回归、2008 北京奥运会）
  - 年龄：X年N岁 与出生年是否对得上（年份不明时不判）

不做（模型自己核）：金额×次数的跨句推算、人物口供、道具账目、时间线因果——这些没有固定写法，脚本抓不准。
节假日放假安排与调休以国务院当年通知为准，脚本不内置；这里只核节日当天的公历日期。
年份取值优先级：--year 显式指定 > 同一段落里出现的 20XX年 > 无法确定（只提示不判错）。

--check 有硬错时退出 1；--fail-on=advisory 连提示也算失败；默认只报告不退出非零。`;

// 农历腊月表（1950–2100）：除夕的公历日期，以及该年腊月有没有三十。
// 数据由天文历算逐日推算（lunar-javascript），格式 "年份:月日:腊月三十(1/0)"。
const CHUXI_TABLE = '1950:0216:1,1951:0205:0,1952:0126:1,1953:0213:1,1954:0202:0,1955:0123:1,1956:0211:1,1957:0130:1,1958:0217:0,1959:0207:1,1960:0127:0,1961:0214:0,1962:0204:1,1963:0124:0,1964:0212:0,1965:0201:1,1966:0120:0,1967:0208:0,1968:0129:1,1969:0216:1,1970:0205:0,1971:0126:1,1972:0214:1,1973:0202:1,1974:0122:1,1975:0210:1,1976:0130:1,1977:0217:1,1978:0206:0,1979:0127:0,1980:0215:0,1981:0204:1,1982:0124:1,1983:0212:1,1984:0201:1,1985:0219:1,1986:0208:1,1987:0128:0,1988:0216:0,1989:0205:0,1990:0126:1,1991:0214:1,1992:0203:1,1993:0122:1,1994:0209:0,1995:0130:1,1996:0218:1,1997:0206:0,1998:0127:0,1999:0215:1,2000:0204:0,2001:0123:0,2002:0211:1,2003:0131:0,2004:0121:1,2005:0208:1,2006:0128:0,2007:0217:1,2008:0206:1,2009:0125:1,2010:0213:1,2011:0202:1,2012:0122:0,2013:0209:0,2014:0130:1,2015:0218:1,2016:0207:0,2017:0127:1,2018:0215:1,2019:0204:1,2020:0124:1,2021:0211:1,2022:0131:0,2023:0121:1,2024:0209:1,2025:0128:0,2026:0216:0,2027:0205:0,2028:0125:0,2029:0212:0,2030:0202:1,2031:0122:0,2032:0210:0,2033:0130:1,2034:0218:1,2035:0207:1,2036:0127:1,2037:0214:1,2038:0203:1,2039:0123:0,2040:0211:0,2041:0131:0,2042:0121:1,2043:0209:1,2044:0129:1,2045:0216:1,2046:0205:1,2047:0125:1,2048:0213:1,2049:0201:0,2050:0122:0,2051:0210:0,2052:0131:1,2053:0218:1,2054:0207:1,2055:0127:1,2056:0214:0,2057:0203:1,2058:0123:0,2059:0211:0,2060:0201:0,2061:0120:0,2062:0208:0,2063:0128:0,2064:0216:1,2065:0204:0,2066:0125:1,2067:0213:1,2068:0202:0,2069:0122:1,2070:0210:1,2071:0130:1,2072:0218:1,2073:0206:1,2074:0126:0,2075:0214:0,2076:0204:1,2077:0123:0,2078:0211:0,2079:0201:1,2080:0121:1,2081:0208:1,2082:0128:1,2083:0216:1,2084:0205:0,2085:0125:1,2086:0213:1,2087:0202:0,2088:0123:1,2089:0209:0,2090:0129:0,2091:0217:0,2092:0206:0,2093:0126:0,2094:0214:0,2095:0204:1,2096:0124:0,2097:0211:1,2098:0131:1,2099:0120:1,2100:0208:1';
const CHUXI = (() => {
  const map = new Map();
  for (const item of CHUXI_TABLE.split(',')) {
    const [y, md, has30] = item.split(':');
    map.set(Number(y), { month: Number(md.slice(0, 2)), day: Number(md.slice(2, 4)), has30: has30 === '1' });
  }
  return map;
})();
// 节气表（1950–2100）：立春/清明/冬至的公历日期。格式 "年份:立春,清明,冬至"。
const JIEQI_TABLE = '1950:0204,0405,1222;1951:0204,0405,1223;1952:0205,0405,1222;1953:0204,0405,1222;1954:0204,0405,1222;1955:0204,0405,1222;1956:0205,0405,1222;1957:0204,0405,1222;1958:0204,0405,1222;1959:0204,0405,1222;1960:0205,0405,1222;1961:0204,0405,1222;1962:0204,0405,1222;1963:0204,0405,1222;1964:0205,0405,1222;1965:0204,0405,1222;1966:0204,0405,1222;1967:0204,0405,1222;1968:0205,0405,1222;1969:0204,0405,1222;1970:0204,0405,1222;1971:0204,0405,1222;1972:0205,0405,1222;1973:0204,0405,1222;1974:0204,0405,1222;1975:0204,0405,1222;1976:0205,0404,1222;1977:0204,0405,1222;1978:0204,0405,1222;1979:0204,0405,1222;1980:0205,0404,1222;1981:0204,0405,1222;1982:0204,0405,1222;1983:0204,0405,1222;1984:0204,0404,1222;1985:0204,0405,1222;1986:0204,0405,1222;1987:0204,0405,1222;1988:0204,0404,1221;1989:0204,0405,1222;1990:0204,0405,1222;1991:0204,0405,1222;1992:0204,0404,1221;1993:0204,0405,1222;1994:0204,0405,1222;1995:0204,0405,1222;1996:0204,0404,1221;1997:0204,0405,1222;1998:0204,0405,1222;1999:0204,0405,1222;2000:0204,0404,1221;2001:0204,0405,1222;2002:0204,0405,1222;2003:0204,0405,1222;2004:0204,0404,1221;2005:0204,0405,1222;2006:0204,0405,1222;2007:0204,0405,1222;2008:0204,0404,1221;2009:0204,0404,1222;2010:0204,0405,1222;2011:0204,0405,1222;2012:0204,0404,1221;2013:0204,0404,1222;2014:0204,0405,1222;2015:0204,0405,1222;2016:0204,0404,1221;2017:0203,0404,1222;2018:0204,0405,1222;2019:0204,0405,1222;2020:0204,0404,1221;2021:0203,0404,1221;2022:0204,0405,1222;2023:0204,0405,1222;2024:0204,0404,1221;2025:0203,0404,1221;2026:0204,0405,1222;2027:0204,0405,1222;2028:0204,0404,1221;2029:0203,0404,1221;2030:0204,0405,1222;2031:0204,0405,1222;2032:0204,0404,1221;2033:0203,0404,1221;2034:0204,0405,1222;2035:0204,0405,1222;2036:0204,0404,1221;2037:0203,0404,1221;2038:0204,0405,1222;2039:0204,0405,1222;2040:0204,0404,1221;2041:0203,0404,1221;2042:0204,0404,1222;2043:0204,0405,1222;2044:0204,0404,1221;2045:0203,0404,1221;2046:0204,0404,1222;2047:0204,0405,1222;2048:0204,0404,1221;2049:0203,0404,1221;2050:0203,0404,1222;2051:0204,0405,1222;2052:0204,0404,1221;2053:0203,0404,1221;2054:0203,0404,1222;2055:0204,0405,1222;2056:0204,0404,1221;2057:0203,0404,1221;2058:0203,0404,1221;2059:0204,0405,1222;2060:0204,0404,1221;2061:0203,0404,1221;2062:0203,0404,1221;2063:0204,0405,1222;2064:0204,0404,1221;2065:0203,0404,1221;2066:0203,0404,1221;2067:0204,0405,1222;2068:0204,0404,1221;2069:0203,0404,1221;2070:0203,0404,1221;2071:0204,0405,1222;2072:0204,0404,1221;2073:0203,0404,1221;2074:0203,0404,1221;2075:0204,0404,1222;2076:0204,0404,1221;2077:0203,0404,1221;2078:0203,0404,1221;2079:0204,0404,1222;2080:0204,0404,1221;2081:0203,0404,1221;2082:0203,0404,1221;2083:0203,0404,1222;2084:0204,0404,1221;2085:0203,0404,1221;2086:0203,0404,1221;2087:0203,0404,1222;2088:0204,0404,1221;2089:0203,0404,1221;2090:0203,0404,1221;2091:0203,0404,1221;2092:0204,0404,1221;2093:0203,0404,1221;2094:0203,0404,1221;2095:0203,0404,1221;2096:0204,0404,1221;2097:0203,0404,1221;2098:0203,0404,1221;2099:0203,0404,1221;2100:0204,0405,1222';
const JIEQI = (() => {
  const map = new Map();
  const names = ['立春', '清明', '冬至'];
  for (const item of JIEQI_TABLE.split(';')) {
    const [y, mds] = item.split(':');
    const parts = mds.split(',');
    const entry = {};
    names.forEach((n, k) => { entry[n] = [Number(parts[k].slice(0, 2)), Number(parts[k].slice(2, 4))]; });
    map.set(Number(y), entry);
  }
  return map;
})();

const WEEKDAY_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };

const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
// 星座起始日（月,日）：当天及之后到下一个起始日前属该星座
const SIGN_STARTS = [
  ['摩羯座', 12, 22], ['水瓶座', 1, 20], ['双鱼座', 2, 19], ['白羊座', 3, 21],
  ['金牛座', 4, 20], ['双子座', 5, 21], ['巨蟹座', 6, 22], ['狮子座', 7, 23],
  ['处女座', 8, 23], ['天秤座', 9, 23], ['天蝎座', 10, 24], ['射手座', 11, 23],
];
const HISTORY_EVENTS = [
  { kw: '辛亥革命', year: 1911 },
  { kw: '五四运动', year: 1919 },
  { kw: '中国共产党成立', year: 1921 },
  { kw: '九一八事变', year: 1931 },
  { kw: '七七事变', year: 1937 },
  { kw: '卢沟桥事变', year: 1937 },
  { kw: '新中国成立', year: 1949 },
  { kw: '中华人民共和国成立', year: 1949 },
  { kw: '抗美援朝', year: 1950 },
  { kw: '第一颗原子弹', year: 1964 },
  { kw: '唐山大地震', year: 1976 },
  { kw: '恢复高考', year: 1977 },
  { kw: '改革开放', year: 1978 },
  { kw: '香港回归', year: 1997 },
  { kw: '澳门回归', year: 1999 },
  { kw: '加入世贸组织', year: 2001 },
  { kw: '加入WTO', year: 2001 },
  { kw: '神舟五号', year: 2003 },
  { kw: '汶川地震', year: 2008 },
  { kw: '北京奥运会', year: 2008 },
  { kw: '上海世博会', year: 2010 },
  { kw: '建党百年', year: 2021 },
  { kw: '北京冬奥会', year: 2022 },
];
const FIXED_FESTIVALS = [
  { kw: '元旦', month: 1, day: 1 },
  { kw: '劳动节', month: 5, day: 1 },
  { kw: '国庆节', month: 10, day: 1 },
  { kw: '国庆', month: 10, day: 1 },
];

function zodiacOf(year) {
  return ZODIAC[(((year - 4) % 12) + 12) % 12];
}

function signOf(month, day) {
  // 按「起始日」排序成环形序：先把 12/22 之后的摩羯、1/20 之后的水瓶……按日期顺序排
  const ordered = [...SIGN_STARTS].sort((a, b) => a[1] * 100 + a[2] - (b[1] * 100 + b[2]));
  let name = ordered[ordered.length - 1][0];
  for (const [sign, m, d] of ordered) {
    if (month * 100 + day >= m * 100 + d) name = sign;
  }
  return name;
}

function chunjieOf(year) {
  const info = CHUXI.get(year);
  if (!info) return null;
  const d = new Date(year, info.month - 1, info.day + 1);
  return [d.getMonth() + 1, d.getDate()];
}

// 出生年就近取值：先看本行；本行没有时，只有整段只出现一个出生年才沿用（避免多角色串年）
function birthYearNear(para, line, birthRe) {
  const lineHits = [...line.matchAll(new RegExp(birthRe.source, 'g'))].map((x) => Number(x[1]));
  if (lineHits.length) return lineHits[0];
  const all = [...para.matchAll(new RegExp(birthRe.source, 'g'))].map((x) => Number(x[1]));
  const uniq = [...new Set(all)];
  return uniq.length === 1 ? uniq[0] : null;
}

function parseArgs(argv) {
  const opts = { check: false, json: false, year: null, failOn: 'hard', files: [] };
  for (const arg of argv) {
    if (arg === '--check') opts.check = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') { opts.help = true; }
    else if (arg.startsWith('--year=')) {
      const y = Number(arg.slice('--year='.length));
      if (Number.isInteger(y) && y >= 1900 && y <= 2100) opts.year = y;
    } else if (arg.startsWith('--fail-on=')) {
      const v = arg.slice('--fail-on='.length);
      if (v === 'hard' || v === 'advisory' || v === 'none') opts.failOn = v;
    } else if (!arg.startsWith('-')) opts.files.push(arg);
  }
  return opts;
}

function collectFiles(inputs) {
  const out = [];
  for (const p of inputs) {
    const abs = path.resolve(p);
    let st;
    try { st = fs.statSync(abs); } catch (e) { continue; }
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(abs).sort()) {
        if (name.startsWith('.')) continue;
        const full = path.join(abs, name);
        const s = fs.statSync(full);
        if (s.isDirectory()) out.push(...collectFiles([full]));
        else if (/\.(md|txt)$/i.test(name)) out.push(full);
      }
    } else if (/\.(md|txt)$/i.test(abs)) {
      out.push(abs);
    }
  }
  return out;
}

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

function weekdayOf(year, month, day) {
  return new Date(year, month - 1, day).getDay();
}

function excerpt(line) {
  const t = line.trim().replace(/\s+/g, ' ');
  return t.length > 60 ? `${t.slice(0, 57)}...` : t;
}

function yearFromText(text) {
  // 「1998年出生」是出生年，不是叙述当下的年份，不能当参考年
  const re = /(19\d{2}|20\d{2})\s*年(?!\s*(?:出生|生人|生的|生))/g;
  let m;
  while ((m = re.exec(text)) !== null) return Number(m[1]);
  return null;
}

function paragraphOf(lines, idx) {
  let start = idx;
  while (start > 0 && lines[start - 1].trim() !== '') start -= 1;
  let end = idx;
  while (end < lines.length - 1 && lines[end + 1].trim() !== '') end += 1;
  return lines.slice(start, end + 1).join('\n');
}

function paragraphBounds(lines, idx) {
  let start = idx;
  while (start > 0 && lines[start - 1].trim() !== '') start -= 1;
  let end = idx;
  while (end < lines.length - 1 && lines[end + 1].trim() !== '') end += 1;
  return [start, end];
}

// 年份就近取值：本行 > 同段落上文最近 > 同段落下文最近 > --year > 无
function yearNear(lines, idx, fallback) {
  const own = yearFromText(lines[idx]);
  if (own) return own;
  const [start, end] = paragraphBounds(lines, idx);
  for (let j = idx - 1; j >= start; j -= 1) {
    const y = yearFromText(lines[j]);
    if (y) return y;
  }
  for (let j = idx + 1; j <= end; j += 1) {
    const y = yearFromText(lines[j]);
    if (y) return y;
  }
  return fallback || null;
}

function checkFile(file, opts) {
  const raw = fs.readFileSync(file, 'utf8');
  const lines = raw.split(/\r?\n/);
  const findings = [];
  const push = (lineIdx, rule, severity, message) => {
    findings.push({
      file: path.basename(file),
      line: lineIdx + 1,
      rule,
      severity,
      message,
      excerpt: excerpt(lines[lineIdx]),
    });
  };

  const reportedAgeParas = new Set();
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const para = paragraphOf(lines, i);
    const lineYear = yearNear(lines, i, opts.year);

    // 1. 不存在的日期
    const dateRe = /(\d{1,2})月(\d{1,2})[日号]/g;
    let m;
    while ((m = dateRe.exec(line)) !== null) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      if (month < 1 || month > 12) {
        push(i, 'date-exists', 'hard', `日期不存在：${month}月${day}日（月份超出 1–12）`);
      } else if (day < 1 || day > daysInMonth(opts.year || new Date().getFullYear(), month)) {
        push(i, 'date-exists', 'hard', `日期不存在：${month}月${day}日（该月只有 ${daysInMonth(opts.year || new Date().getFullYear(), month)} 天）`);
      }
    }

    // 2. 日期 + 星期
    const wdRe = /(\d{1,2})月(\d{1,2})[日号]?\s*(?:[，,、]|\s)?(?:是|为)?\s*(?:星期|周|礼拜)([一二三四五六日天])/g;
    while ((m = wdRe.exec(line)) !== null) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      const want = WEEKDAY_MAP[m[3]];
      const year = lineYear;
      if (!year) {
        push(i, 'weekday', 'advisory', `${month}月${day}日是星期${m[3]}：文中没写年份，无法核对（可加 --year=YYYY）`);
        continue;
      }
      if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) continue;
      const actual = weekdayOf(year, month, day);
      if (actual !== want) {
        const names = ['日', '一', '二', '三', '四', '五', '六'];
        push(i, 'weekday', 'hard', `${year}年${month}月${day}日是星期${names[actual]}，不是星期${m[3]}`);
      }
    }

    // 3. 大年三十 / 腊月三十（该年腊月只有 29 天则不存在）
    if (/(腊月三十|腊月卅|大年三十|年三十)/.test(line)) {
      const year = lineYear;
      const info = year ? CHUXI.get(year) : null;
      if (info && !info.has30) {
        push(i, 'lunar-30', 'hard', `${year} 年没有大年三十（腊月只有 29 天，除夕是腊月廿九）`);
      } else if (!year) {
        push(i, 'lunar-30', 'advisory', '提到大年三十：文中没写年份，无法核对');
      }
    }

    // 4. 除夕公历日期
    const chuxiRe = /除夕[^。\n]{0,8}?(\d{1,2})月(\d{1,2})[日号]/g;
    while ((m = chuxiRe.exec(line)) !== null) {
      const year = lineYear;
      const info = year ? CHUXI.get(year) : null;
      if (!info) continue;
      const month = Number(m[1]);
      const day = Number(m[2]);
      if (month !== info.month || day !== info.day) {
        push(i, 'chuxi-date', 'hard', `${year} 年除夕是 ${info.month} 月 ${info.day} 日，不是 ${month} 月 ${day} 日`);
      }
    }

    // 8. 节气公历日期
    const jqRe = /(立春|清明|冬至)[^。\n]{0,6}?(\d{1,2})月(\d{1,2})[日号]/g;
    while ((m = jqRe.exec(line)) !== null) {
      const name = m[1];
      const year = lineYear;
      const info = year ? JIEQI.get(year) : null;
      if (!info) continue;
      const expect = info[name];
      const month = Number(m[2]);
      const day = Number(m[3]);
      if (month !== expect[0] || day !== expect[1]) {
        push(i, 'jieqi-date', 'hard', `${year} 年${name}是 ${expect[0]} 月 ${expect[1]} 日，不是 ${month} 月 ${day} 日`);
      }
    }

    // 9. 单位换算
    const unitRules = [
      { re: /(\d+(?:\.\d+)?)\s*斤\s*(?:等于|是|即|=|＝)\s*(\d+(?:\.\d+)?)\s*公斤/g, k: 0.5, label: '斤→公斤' },
      { re: /(\d+(?:\.\d+)?)\s*里\s*(?:等于|是|即|=|＝)\s*(\d+(?:\.\d+)?)\s*公里/g, k: 0.5, label: '里→公里' },
      { re: /(\d+(?:\.\d+)?)\s*两\s*(?:等于|是|即|=|＝)\s*(\d+(?:\.\d+)?)\s*克/g, k: 50, label: '两→克' },
    ];
    for (const rule of unitRules) {
      while ((m = rule.re.exec(line)) !== null) {
        const from = Number(m[1]);
        const said = Number(m[2]);
        const expect = from * rule.k;
        if (Math.abs(expect - said) > 0.01) {
          push(i, 'unit', 'hard', `${rule.label}换算对不上：${from} 应等于 ${+expect.toFixed(4)}，文中写 ${said}`);
        }
      }
    }

    // 5. 显式算式
    const mulRe = /(\d+(?:\.\d+)?)\s*[×xX*✕乘]\s*(\d+(?:\.\d+)?)\s*[=＝]\s*(\d+(?:\.\d+)?)/g;
    while ((m = mulRe.exec(line)) !== null) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      const c = Number(m[3]);
      if (Math.abs(a * b - c) > 1e-6) {
        push(i, 'arithmetic', 'hard', `算式对不上：${a}×${b} 应等于 ${+(a * b).toFixed(6)}，文中写 ${c}`);
      }
    }
    const addRe = /(\d+(?:\.\d+)?)\s*加\s*(\d+(?:\.\d+)?)\s*(?:等于|是)\s*(\d+(?:\.\d+)?)/g;
    while ((m = addRe.exec(line)) !== null) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      const c = Number(m[3]);
      if (Math.abs(a + b - c) > 1e-6) {
        push(i, 'arithmetic', 'hard', `算式对不上：${a}+${b} 应等于 ${+(a + b).toFixed(6)}，文中写 ${c}`);
      }
    }

    // 6. 年龄 vs 出生年（同段落）
    const birthRe = /(19\d{2}|20\d{2})\s*年\s*(?:出生|生人|生的|生)/;
    const ageRe = /(\d{1,2})\s*岁/;
    const birthNear = birthYearNear(para, line, birthRe);
    const am = line.match(ageRe);
    if (birthNear != null && am && !reportedAgeParas.has(para)) {
      reportedAgeParas.add(para);
      const birth = birthNear;
      const age = Number(am[1]);
      const year = lineYear;
      if (!year) continue;
      const diff = year - birth - age;
      if (diff !== 0 && diff !== 1) {
        push(i, 'age', 'hard', `${birth} 年出生，${year} 年应是 ${year - birth} 岁（或 ${year - birth - 1} 周岁），文中写 ${age} 岁`);
      } else if (diff === 1) {
        push(i, 'age', 'advisory', `${birth} 年出生，${year} 年 ${age} 岁属周岁口径（虚岁 ${year - birth}），确认无前后混用`);
      }
    }

    // 10. 节日公历日期（元旦/劳动节/国庆节/春节）
    const festRe = /(元旦|劳动节|国庆节|国庆|春节)[^。\n]{0,8}?(\d{1,2})月(\d{1,2})[日号]/g;
    while ((m = festRe.exec(line)) !== null) {
      const name = m[1];
      const month = Number(m[2]);
      const day = Number(m[3]);
      let expect = null;
      const fixed = FIXED_FESTIVALS.find((f) => f.kw === name);
      if (fixed) {
        expect = [fixed.month, fixed.day];
      } else if (name === '春节') {
        expect = lineYear ? chunjieOf(lineYear) : null;
      }
      if (!expect) continue;
      if (month !== expect[0] || day !== expect[1]) {
        push(i, 'festival-date', 'hard', `${lineYear ? `${lineYear} 年` : ''}${name}是 ${expect[0]} 月 ${expect[1]} 日，不是 ${month} 月 ${day} 日`);
      }
    }

    // 11. 生肖（按农历年；跨春节只提示）
    const zodiacRe = /(19\d{2}|20\d{2})\s*年?\s*(?:是|为|属于?)?\s*(?:生肖|属相)?\s*(鼠|牛|虎|兔|龙|蛇|马|羊|猴|鸡|狗|猪)\s*年/g;
    while ((m = zodiacRe.exec(line)) !== null) {
      const year = Number(m[1]);
      const said = m[2];
      const expect = zodiacOf(year);
      if (said !== expect) {
        push(i, 'zodiac', 'hard', `${year} 年是${expect}年，不是${said}年`);
      }
    }
    const zodiacRevRe = /(鼠|牛|虎|兔|龙|蛇|马|羊|猴|鸡|狗|猪)\s*年\s*(?:是|为)?\s*(19\d{2}|20\d{2})\s*年/g;
    while ((m = zodiacRevRe.exec(line)) !== null) {
      const said = m[1];
      const year = Number(m[2]);
      const expect = zodiacOf(year);
      if (said !== expect) {
        push(i, 'zodiac', 'hard', `${year} 年是${expect}年，不是${said}年`);
      }
    }
    const zodiacBirthRe = /(19\d{2}|20\d{2})\s*年\s*(?:出生|生人|生的|生)[^。\n]{0,10}?属\s*(鼠|牛|虎|兔|龙|蛇|马|羊|猴|鸡|狗|猪)/g;
    while ((m = zodiacBirthRe.exec(line)) !== null) {
      const year = Number(m[1]);
      const said = m[2];
      const expect = zodiacOf(year);
      const prev = zodiacOf(year - 1);
      if (said === expect) continue;
      if (said === prev) {
        push(i, 'zodiac', 'advisory', `${year} 年春节前出生的属${prev}、春节后属${expect}，文中写属${said}，确认是按农历算`);
      } else {
        push(i, 'zodiac', 'hard', `${year} 年出生属${expect}（春节前属${prev}），不是属${said}`);
      }
    }

    // 12. 星座
    const signRe = /(\d{1,2})月(\d{1,2})[日号]?\s*(?:出生|生)?[的，,、\s]{0,3}(?:是|为|属)?\s*(白羊座|金牛座|双子座|巨蟹座|狮子座|处女座|天秤座|天蝎座|射手座|摩羯座|水瓶座|双鱼座)/g;
    while ((m = signRe.exec(line)) !== null) {
      const month = Number(m[1]);
      const day = Number(m[2]);
      const said = m[3];
      if (month < 1 || month > 12 || day < 1 || day > 31) continue;
      const actual = signOf(month, day);
      if (actual === said) continue;
      const before = new Date(2000, month - 1, day - 1);
      const after = new Date(2000, month - 1, day + 1);
      const near = signOf(before.getMonth() + 1, before.getDate()) === said || signOf(after.getMonth() + 1, after.getDate()) === said;
      if (near) {
        push(i, 'sign', 'advisory', `${month}月${day}日靠近星座交界日，文中写${said}（常见口径为${actual}），确认用的是哪套分界`);
      } else {
        push(i, 'sign', 'hard', `${month}月${day}日是${actual}，不是${said}`);
      }
    }

    // 13. 史实年份
    for (const ev of HISTORY_EVENTS) {
      const yearFirst = new RegExp(`(19\\d{2}|20\\d{2})\\s*年[，,]?[^。！？；\\n]{0,6}?${ev.kw}`, 'g');
      while ((m = yearFirst.exec(line)) !== null) {
        const year = Number(m[1]);
        if (year !== ev.year) {
          push(i, 'history-year', 'hard', `${ev.kw}是 ${ev.year} 年，不是 ${year} 年`);
        }
      }
      const eventFirst = new RegExp(`${ev.kw}(?:是|在|于|发生在|发生于)?\\s*(19\\d{2}|20\\d{2})\\s*年`, 'g');
      while ((m = eventFirst.exec(line)) !== null) {
        const year = Number(m[1]);
        if (year !== ev.year) {
          push(i, 'history-year', 'hard', `${ev.kw}是 ${ev.year} 年，不是 ${year} 年`);
        }
      }
    }

    // 14. 年龄与年份并列（如「2025年，他35岁」）
    const ageYearRe = /(19\d{2}|20\d{2})\s*年[^。！？\n]{0,8}?(\d{1,2})\s*岁/g;
    while ((m = ageYearRe.exec(line)) !== null) {
      const year = Number(m[1]);
      const age = Number(m[2]);
      const birthNear2 = birthYearNear(para, line, birthRe);
      if (birthNear2 == null) continue;
      const birth = birthNear2;
      if (m[0].includes('出生') || year === birth) continue;
      if (year - birth === age || year - birth === age + 1) continue;
      push(i, 'age', 'hard', `${birth} 年出生，${year} 年应是 ${year - birth} 岁（或 ${year - birth - 1} 周岁），文中写 ${age} 岁`);
    }

    // 7. 日期跨度天数
    const spanRe = /(\d{1,2})月(\d{1,2})[日号]?\s*(?:到|至|~|～|—|－|直到)\s*(?:(\d{1,2})月)?(\d{1,2})[日号]?\s*(?:[，,]|\s)?\s*(?:一共|总共|共|整整)?\s*(\d+)\s*天/g;
    while ((m = spanRe.exec(line)) !== null) {
      const year = lineYear || new Date().getFullYear();
      const m1 = Number(m[1]);
      const d1 = Number(m[2]);
      const m2 = m[3] ? Number(m[3]) : m1;
      const d2 = Number(m[4]);
      const said = Number(m[5]);
      if (m1 < 1 || m1 > 12 || d1 < 1 || d1 > daysInMonth(year, m1)) continue;
      if (m2 < 1 || m2 > 12 || d2 < 1 || d2 > daysInMonth(year, m2)) continue;
      const a = new Date(year, m1 - 1, d1).getTime();
      const b = new Date(year, m2 - 1, d2).getTime();
      const diffDays = Math.round((b - a) / 86400000);
      if (diffDays < 0) continue;
      if (said !== diffDays && said !== diffDays + 1) {
        push(i, 'span-days', 'hard', `${m1}月${d1}日到${m2}月${d2}日：不算首尾 ${diffDays} 天、含首尾 ${diffDays + 1} 天，文中写 ${said} 天`);
      }
    }
  }

  return findings;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.files.length === 0) {
    console.log(USAGE);
    process.exit(opts.help ? 0 : 2);
  }
  const files = collectFiles(opts.files);
  if (files.length === 0) {
    console.error('check-facts: 没有可检查的 .md/.txt 文件');
    process.exit(2);
  }

  const all = [];
  for (const f of files) all.push(...checkFile(f, opts));

  const hard = all.filter((x) => x.severity === 'hard');
  const advisory = all.filter((x) => x.severity === 'advisory');

  if (opts.json) {
    console.log(JSON.stringify({ files: files.length, hard: hard.length, advisory: advisory.length, findings: all }, null, 2));
  } else {
    if (all.length === 0) {
      console.log(`check-facts: 未发现可复算的事实错误（检查了 ${files.length} 个文件）`);
    } else {
      for (const f of all) {
        const tag = f.severity === 'hard' ? '硬错' : '提示';
        console.log(`[${tag}] ${f.file}:${f.line} ${f.rule} — ${f.message}`);
        console.log(`        ${f.excerpt}`);
      }
      console.log(`check-facts: ${hard.length} 处硬错 / ${advisory.length} 处提示（检查了 ${files.length} 个文件）`);
    }
  }

  if (opts.failOn === 'none') process.exit(0);
  if (opts.failOn === 'advisory' && all.length > 0) process.exit(1);
  if (opts.check && hard.length > 0) process.exit(1);
  process.exit(0);
}

main();
