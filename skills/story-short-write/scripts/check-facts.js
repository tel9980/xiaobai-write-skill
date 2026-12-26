#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const USAGE = `Usage: node check-facts.js [--check] [--json] [--year=YYYY] [--fail-on=hard|advisory] <file|dir...>

确定性事实检查（只报告，不改稿）——给「审核校正」的「审」提供可复算的硬依据，不靠模型自己心算：
  - 日期与星期：X月X日 + 星期/周/礼拜 是否对得上（含不存在的日期，如 2月30日）
  - 农历：2025–2029 连续五年没有大年三十（除夕是腊月廿九）；这五年的除夕公历日期是否写错
  - 算式：显式写出的 A×B=C / A加B等于C 是否算错
  - 年龄：出生年与岁数是否对得上（虚岁/周岁差 1 岁只提示）
  - 跨度：X月X日到Y月Y日共N天 是否对得上（含首尾或不算首尾都算过）

不做（模型自己核）：金额×次数的跨句推算、人物口供、道具账目、时间线因果——这些没有固定写法，脚本抓不准。
年份取值优先级：--year 显式指定 > 同一段落里出现的 20XX年 > 无法确定（只提示不判错）。

--check 有硬错时退出 1；--fail-on=advisory 连提示也算失败；默认只报告不退出非零。`;

// 2025–2029 连续五年腊月只有 29 天，没有大年三十；除夕在腊月廿九。
const NO_LUNAR_30_YEARS = new Set([2025, 2026, 2027, 2028, 2029]);
// 这五年除夕对应的公历日期（月, 日）。
const CHUXI = {
  2025: [1, 28],
  2026: [2, 16],
  2027: [2, 5],
  2028: [1, 25],
  2029: [2, 12],
};

const WEEKDAY_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };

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

    // 3. 大年三十 / 腊月三十（2025–2029 不存在）
    if (/(腊月三十|腊月卅|大年三十|年三十)/.test(line)) {
      const year = lineYear;
      if (year && NO_LUNAR_30_YEARS.has(year)) {
        push(i, 'lunar-30', 'hard', `${year} 年没有大年三十（腊月只有 29 天，除夕是腊月廿九）`);
      } else if (!year) {
        push(i, 'lunar-30', 'advisory', '提到大年三十：文中没写年份，无法核对（2025–2029 这五年没有大年三十）');
      }
    }

    // 4. 除夕公历日期
    const chuxiRe = /除夕[^。\n]{0,8}?(\d{1,2})月(\d{1,2})[日号]/g;
    while ((m = chuxiRe.exec(line)) !== null) {
      const year = lineYear;
      const expect = year ? CHUXI[year] : null;
      if (!expect) continue;
      const month = Number(m[1]);
      const day = Number(m[2]);
      if (month !== expect[0] || day !== expect[1]) {
        push(i, 'chuxi-date', 'hard', `${year} 年除夕是 ${expect[0]} 月 ${expect[1]} 日，不是 ${month} 月 ${day} 日`);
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
    const bm = para.match(birthRe);
    const am = line.match(ageRe);
    if (bm && am && !reportedAgeParas.has(para)) {
      reportedAgeParas.add(para);
      const birth = Number(bm[1]);
      const age = Number(am[1]);
      const year = lineYear || new Date().getFullYear();
      const diff = year - birth - age;
      if (diff !== 0 && diff !== 1) {
        push(i, 'age', 'hard', `${birth} 年出生，${year} 年应是 ${year - birth} 岁（或 ${year - birth - 1} 周岁），文中写 ${age} 岁`);
      } else if (diff === 1) {
        push(i, 'age', 'advisory', `${birth} 年出生，${year} 年 ${age} 岁属周岁口径（虚岁 ${year - birth}），确认无前后混用`);
      }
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
