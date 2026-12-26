#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const USAGE = `Usage: node check-typos.js [--check] [--json] [--fix] [--fail-on=hard|advisory|none] <file|dir...>

确定性错别字检查（只报告，不改稿；加 --fix 才自动改）——给「审核校正」补上最容易漏的一类：
  - 词级错别字（成语/常用词）：如「按步就班」「迫不急待」「再接再励」「好象」「帐号」——命中即报硬错
  - 易混字（需看上下文、不敢自动改）：如「做为」「部份」「象样」——只提示

--fix 只替换硬错词级条目（保留原文其余不动），替换前会打印改了什么。
白名单：在项目根目录放 .typo-whitelist，一行一个词/片段，命中的行整行跳过（用于人名、方言、刻意写法）。

--check 有硬错时退出 1；--fail-on=advisory 连提示也算失败；默认只报告不退出非零。`;

// 词级错别字：命中即硬错，--fix 可自动替换。
const WORD_PAIRS = [
  ['按步就班', '按部就班'],
  ['迫不急待', '迫不及待'],
  ['再接再励', '再接再厉'],
  ['一愁莫展', '一筹莫展'],
  ['走头无路', '走投无路'],
  ['甘败下风', '甘拜下风'],
  ['自抱自弃', '自暴自弃'],
  ['变本加利', '变本加厉'],
  ['不径而走', '不胫而走'],
  ['出奇不意', '出其不意'],
  ['穿流不息', '川流不息'],
  ['谈笑风声', '谈笑风生'],
  ['心心相映', '心心相印'],
  ['世外桃园', '世外桃源'],
  ['旁证博引', '旁征博引'],
  ['默守成规', '墨守成规'],
  ['黄梁一梦', '黄粱一梦'],
  ['美仑美奂', '美轮美奂'],
  ['弱不经风', '弱不禁风'],
  ['声名雀起', '声名鹊起'],
  ['相形见拙', '相形见绌'],
  ['一诺千斤', '一诺千金'],
  ['有持无恐', '有恃无恐'],
  ['再劫难逃', '在劫难逃'],
  ['仗义直言', '仗义执言'],
  ['直接了当', '直截了当'],
  ['蛛丝蚂迹', '蛛丝马迹'],
  ['坐无虚席', '座无虚席'],
  ['明火执杖', '明火执仗'],
  ['人才倍出', '人才辈出'],
  ['融汇贯通', '融会贯通'],
  ['张灯结采', '张灯结彩'],
  ['披星带月', '披星戴月'],
  ['一股作气', '一鼓作气'],
  ['不记其数', '不计其数'],
  ['不醒人事', '不省人事'],
  ['病入膏盲', '病入膏肓'],
  ['鬼鬼崇崇', '鬼鬼祟祟'],
  ['汗流夹背', '汗流浃背'],
  ['换然一新', '焕然一新'],
  ['破斧沉舟', '破釜沉舟'],
  ['契而不舍', '锲而不舍'],
  ['真知卓见', '真知灼见'],
  ['挺而走险', '铤而走险'],
  ['滥芋充数', '滥竽充数'],
  ['烩炙人口', '脍炙人口'],
  ['纷至踏来', '纷至沓来'],
  ['暗然失色', '黯然失色'],
  ['心无旁鹜', '心无旁骛'],
  ['好高鹜远', '好高骛远'],
  ['蜂涌而至', '蜂拥而至'],
  ['陈词烂调', '陈词滥调'],
  ['提心掉胆', '提心吊胆'],
  ['天翻地复', '天翻地覆'],
  ['晃然大悟', '恍然大悟'],
  ['追悔莫急', '追悔莫及'],
  ['再所不惜', '在所不惜'],
  ['再所不辞', '在所不辞'],
  ['凭心而论', '平心而论'],
  ['莫明其妙', '莫名其妙'],
  ['震憾', '震撼'],
  ['遗撼', '遗憾'],
  ['暴燥', '暴躁'],
  ['急燥', '急躁'],
  ['幅射', '辐射'],
  ['峻工', '竣工'],
  ['决择', '抉择'],
  ['脉博', '脉搏'],
  ['搏奕', '博弈'],
  ['松泄', '松懈'],
  ['精萃', '精粹'],
  ['气慨', '气概'],
  ['风彩', '风采'],
  ['凑和', '凑合'],
  ['寒喧', '寒暄'],
  ['宣泻', '宣泄'],
  ['冒味', '冒昧'],
  ['针贬', '针砭'],
  ['磋跎', '蹉跎'],
  ['含首', '颔首'],
  ['垫伏', '蛰伏'],
  ['膺品', '赝品'],
  ['帐号', '账号'],
  ['帐本', '账本'],
  ['结帐', '结账'],
  ['算帐', '算账'],
  ['欠帐', '欠账'],
  ['对帐', '对账'],
  ['记帐', '记账'],
  ['还帐', '还账'],
  ['赖帐', '赖账'],
  ['转帐', '转账'],
  ['查帐', '查账'],
  ['帐单', '账单'],
  ['帐目', '账目'],
  ['帐款', '账款'],
  ['既使', '即使'],
  ['必须品', '必需品'],
  ['座落', '坐落'],
  ['座镇', '坐镇'],
];

// 带上下文的硬错（正则）：避开「景象是」「按装修」这类误伤，不自动改。
const CONTEXT_HARD = [
  { re: /(?<![景象印影形现])好象/g, right: '好像', label: '「好象」应为「好像」' },
  { re: /(?<![景象印影形现])象是/g, right: '像是', label: '表示「像」时用「像是」' },
  { re: /(?<![景象印影形现])象个/g, right: '像个', label: '表示「像」时用「像个」' },
  { re: /(?<![景象印影形现])象话/g, right: '像话', label: '表示「像」时用「像话」' },
  { re: /(?<![可所加予难足])以经/g, right: '已经', label: '「以经」应为「已经」' },
  { re: /(?<![早而不])已后/g, right: '以后', label: '「已后」应为「以后」' },
  { re: /按装(?![修潢饰])/g, right: '安装', label: '「按装」应为「安装」' },
];

// 易混字：只提示，不自动改（要看上下文或本就两可）。
const ADVISORY_PAIRS = [
  ['做为', '作为', '「做为」一般写作「作为」'],
  ['部份', '部分', '「部份」是港台写法，简体一般用「部分」'],
  ['象样', '像样', '表示「像」的意思时用「像样」'],
  ['反应出', '反映出', '「反映出」表示呈现，「反应」是回应'],
  ['必需要', '必须要', '「必须要」用「须」'],
];

function parseArgs(argv) {
  const opts = { check: false, json: false, fix: false, failOn: 'hard', files: [] };
  for (const arg of argv) {
    if (arg === '--check') opts.check = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--fix') opts.fix = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg.startsWith('--fail-on=')) {
      const v = arg.slice('--fail-on='.length);
      if (!['hard', 'advisory', 'none'].includes(v)) { console.error(`--fail-on 只接受 hard|advisory|none：${v}`); process.exit(2); }
      opts.failOn = v;
    } else if (arg.startsWith('-')) { console.error(`未知参数：${arg}`); process.exit(2); }
    else opts.files.push(arg);
  }
  return opts;
}

function collectFiles(inputs) {
  const out = [];
  for (const input of inputs) {
    const p = path.resolve(input);
    if (!fs.existsSync(p)) continue;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(p)) {
        if (name.startsWith('.')) continue;
        out.push(...collectFiles([path.join(p, name)]));
      }
    } else if (/\.(md|txt)$/i.test(p)) {
      out.push(p);
    }
  }
  return out;
}

function loadWhitelist(dir) {
  const words = new Set();
  let cur = dir;
  for (let i = 0; i < 6; i++) {
    const file = path.join(cur, '.typo-whitelist');
    if (fs.existsSync(file)) {
      for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const w = raw.trim();
        if (w && !w.startsWith('#')) words.add(w);
      }
      break;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return words;
}

function excerpt(line) {
  return line.length <= 60 ? line : `${line.slice(0, 57)}...`;
}

function checkFile(file, whitelist) {
  const findings = [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    for (const w of whitelist) {
      if (line.includes(w)) return;
    }
    for (const [wrong, right] of WORD_PAIRS) {
      let from = 0;
      while (true) {
        const at = line.indexOf(wrong, from);
        if (at === -1) break;
        findings.push({
          file, line: idx + 1, id: 'typo', severity: 'hard',
          message: `错别字：「${wrong}」应为「${right}」`, excerpt: excerpt(line),
        });
        from = at + wrong.length;
      }
    }
    for (const rule of CONTEXT_HARD) {
      rule.re.lastIndex = 0;
      while (rule.re.test(line)) {
        findings.push({
          file, line: idx + 1, id: 'typo-context', severity: 'hard',
          message: `${rule.label}（→「${rule.right}」）`, excerpt: excerpt(line),
        });
        break;
      }
    }
    for (const [wrong, right, why] of ADVISORY_PAIRS) {
      if (line.includes(wrong)) {
        findings.push({
          file, line: idx + 1, id: 'typo-mixed', severity: 'advisory',
          message: `${why}（「${wrong}」→「${right}」）`, excerpt: excerpt(line),
        });
      }
    }
  });
  return findings;
}

function fixFile(file) {
  let text = fs.readFileSync(file, 'utf8');
  let count = 0;
  for (const [wrong, right] of WORD_PAIRS) {
    if (!text.includes(wrong)) continue;
    const parts = text.split(wrong);
    count += parts.length - 1;
    text = parts.join(right);
  }
  if (count > 0) fs.writeFileSync(file, text, 'utf8');
  return count;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.files.length === 0) { console.log(USAGE); process.exit(0); }
  const files = collectFiles(opts.files);
  if (files.length === 0) { console.error('没有找到 .md / .txt 文件'); process.exit(2); }

  if (opts.fix) {
    let total = 0;
    for (const file of files) {
      const n = fixFile(file);
      if (n > 0) { console.log(`已改 ${path.relative(process.cwd(), file)}：${n} 处`); total += n; }
    }
    console.log(`check-typos --fix：共替换 ${total} 处`);
    if (total === 0) console.log('没有需要替换的词级错别字');
    process.exit(0);
  }

  const whitelist = loadWhitelist(process.cwd());
  const findings = [];
  for (const file of files) findings.push(...checkFile(file, whitelist));
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  if (opts.json) {
    console.log(JSON.stringify({ files: files.length, hard: findings.filter(f => f.severity === 'hard').length, advisory: findings.filter(f => f.severity === 'advisory').length, findings }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`[${f.severity === 'hard' ? '硬错' : '提示'}] ${path.relative(process.cwd(), f.file)}:${f.line} ${f.id} — ${f.message}`);
      console.log(`        ${f.excerpt}`);
    }
    const hard = findings.filter(f => f.severity === 'hard').length;
    const adv = findings.filter(f => f.severity === 'advisory').length;
    console.log(`check-typos: ${hard} 处硬错 / ${adv} 处提示（检查了 ${files.length} 个文件）`);
  }

  if (opts.failOn === 'none') process.exit(0);
  const hard = findings.some(f => f.severity === 'hard');
  const adv = findings.some(f => f.severity === 'advisory');
  if (opts.check && (hard || (opts.failOn === 'advisory' && adv))) process.exit(1);
  process.exit(0);
}

if (require.main === module) main();
module.exports = { WORD_PAIRS, CONTEXT_HARD, ADVISORY_PAIRS };
