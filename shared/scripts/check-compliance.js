#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const USAGE = `Usage: node check-compliance.js [--check] [--json] [--fail-on=hard|advisory|none] <file|dir...>

投稿前合规自检（只报告，不改稿）：
  硬错（必须改，会被平台卡或判违规）：
    - 站外引流：微信号/QQ号/公众号/二维码/外链/手机号/「私信我领」这类导流话术
  提示（看情况改，人工确认）：
    - 广告法极限词：全网最/史上最/第一品牌/国家级/绝对……（小说里当修辞可留，当卖点就删）
    - 真实品牌、平台名、名人姓名：投稿一般要求化名，确认是否要改
  敏感题材提示（只提示不判定，需人工确认）：
    - 自残/自杀、未成年人、露骨性描写、血腥暴力细节、真实案件/原型
  脚本抓不了、必须人工过一遍的：涉政、地域/民族歧视、以及上述题材是否越线。

白名单：项目根目录放 .compliance-whitelist，一行一个片段，命中的行跳过（如剧情需要写微信号）。
--check 有硬错时退出 1；--fail-on=advisory 连提示也算失败；默认只报告不退出非零。`;

const HARD_RULES = [
  { id: 'wechat', re: /(?:加|搜|找|V信|vx|VX|微信)\s*(?:号)?\s*[:：]?\s*[A-Za-z0-9_-]{5,}/g, label: '疑似微信号（站外引流）' },
  { id: 'wechat-word', re: /(?:加|添加|私聊)\s*微信|微信\s*[:：]/g, label: '出现「加微信/微信号」（站外引流）' },
  { id: 'qq', re: /QQ(?:号|群)?\s*[:：]?\s*\d{5,}/g, label: '疑似 QQ 号/群号（站外引流）' },
  { id: 'official-account', re: /公众号\s*[:：]?\s*[^\s，。！？]{2,}/g, label: '疑似公众号（站外引流）' },
  { id: 'qrcode', re: /(?:扫|长按|识别)\s*(?:一下)?\s*二维码|扫码\s*(?:关注|领取|加|进)/g, label: '出现二维码/扫码（站外引流）' },
  { id: 'cta', re: /(?:关注|私信|点赞)\s*(?:我|作者|本号)\s*(?:领取|获取|拿|送)|私信我\s*(?:领|要)/g, label: '导流话术' },
  { id: 'url', re: /(?:https?:\/\/|www\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\S*/g, label: '外链' },
  { id: 'phone', re: /(?<!\d)1[3-9]\d{9}(?!\d)/g, label: '疑似手机号（站外引流）' },
];

const SENSITIVE_RULES = [
  { id: 'sensitive-self-harm', re: /(?:自杀|自残|割腕|割脉|跳楼|上吊|吞药|安眠药|血泊|割喉)/g, label: '自残/自杀相关描写（平台重点审，确认处理方式）' },
  { id: 'sensitive-minor', re: /(?:未成年|小学生|初中生|幼女|幼童|萝莉|雏妓)/g, label: '未成年人相关（涉性涉暴必审，确认没有违规描写）' },
  { id: 'sensitive-sexual', re: /(?:做爱|赤裸|胴体|乳房|下体|呻吟|强奸|迷奸|猥亵|开房)/g, label: '露骨/性相关词（确认是否越线）' },
  { id: 'sensitive-violence', re: /(?:肢解|碎尸|剥皮|开膛|脑浆|虐杀|分尸|碎尸)/g, label: '血腥暴力细节（确认是否越线）' },
  { id: 'sensitive-real-case', re: /(?:真实案件|案件原型|原型人物|真实事件改编|根据真实事件)/g, label: '真实案件/原型（确认授权与化名）' },
];

const ADVISORY_RULES = [
  { id: 'superlative', re: /(?:全网|史上|天下)\s*最|第一品牌|国家级|世界级|绝对(?:不|没有|能|会)?\s*[^，。]{0,4}?的|100%\s*(?:有效|安全|成功)/g, label: '广告法极限词（当卖点就删，当修辞可留）' },
  { id: 'real-brand', re: /(?:淘宝|天猫|京东|拼多多|微信|支付宝|抖音|快手|美团|饿了么|百度|华为|苹果|小米|奔驰|宝马|奥迪|耐克|阿迪达斯|星巴克|肯德基|麦当劳|可口可乐|百事可乐|茅台|五粮液|朋友圈|微信支付)/g, label: '真实品牌/平台名（投稿一般要化名）' },
  { id: 'platform-name', re: /(?:番茄小说|番茄|七猫|起点|晋江|知乎|盐言|黑岩|点众|掌阅)/g, label: '出现写作平台名（正文里一般不要）' },
];

function parseArgs(argv) {
  const opts = { check: false, json: false, failOn: 'hard', files: [] };
  for (const arg of argv) {
    if (arg === '--check') opts.check = true;
    else if (arg === '--json') opts.json = true;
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
    if (fs.statSync(p).isDirectory()) {
      for (const name of fs.readdirSync(p)) {
        if (name.startsWith('.')) continue;
        out.push(...collectFiles([path.join(p, name)]));
      }
    } else if (/\.(md|txt)$/i.test(p)) out.push(p);
  }
  return out;
}

function loadWhitelist(dir) {
  const words = new Set();
  let cur = dir;
  for (let i = 0; i < 6; i++) {
    const file = path.join(cur, '.compliance-whitelist');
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

function scan(file, whitelist, findings) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    for (const w of whitelist) if (line.includes(w)) return;
    for (const rule of HARD_RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line)) !== null) {
        findings.push({ file, line: idx + 1, id: rule.id, severity: 'hard', message: `${rule.label}：「${m[0]}」`, excerpt: excerpt(line) });
        if (m[0].length === 0) break;
      }
    }
    for (const rule of [...ADVISORY_RULES, ...SENSITIVE_RULES]) {
      rule.re.lastIndex = 0;
      const seen = new Set();
      let m;
      while ((m = rule.re.exec(line)) !== null) {
        if (seen.has(m[0])) continue;
        seen.add(m[0]);
        findings.push({ file, line: idx + 1, id: rule.id, severity: 'advisory', message: `${rule.label}：「${m[0]}」`, excerpt: excerpt(line) });
        if (m[0].length === 0) break;
      }
    }
  });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.files.length === 0) { console.log(USAGE); process.exit(0); }
  const files = collectFiles(opts.files);
  if (files.length === 0) { console.error('没有找到 .md / .txt 文件'); process.exit(2); }

  const whitelist = loadWhitelist(process.cwd());
  const findings = [];
  for (const file of files) scan(file, whitelist, findings);
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);

  if (opts.json) {
    console.log(JSON.stringify({
      files: files.length,
      hard: findings.filter(f => f.severity === 'hard').length,
      advisory: findings.filter(f => f.severity === 'advisory').length,
      findings,
      manual: '涉政/地域民族歧视脚本抓不了；自残/未成年/性/暴力/真实案件只做提示，是否越线必须人工确认',
    }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`[${f.severity === 'hard' ? '硬错' : '提示'}] ${path.relative(process.cwd(), f.file)}:${f.line} ${f.id} — ${f.message}`);
      console.log(`        ${f.excerpt}`);
    }
    const hard = findings.filter(f => f.severity === 'hard').length;
    const adv = findings.filter(f => f.severity === 'advisory').length;
    console.log(`check-compliance: ${hard} 处硬错 / ${adv} 处提示（检查了 ${files.length} 个文件）`);
    console.log('人工必查：涉政/地域民族歧视——脚本抓不了；敏感题材只提示不判定，是否越线自己确认');
  }

  if (opts.failOn === 'none') process.exit(0);
  const hard = findings.some(f => f.severity === 'hard');
  const adv = findings.some(f => f.severity === 'advisory');
  if (opts.check && (hard || (opts.failOn === 'advisory' && adv))) process.exit(1);
  process.exit(0);
}

if (require.main === module) main();
module.exports = { HARD_RULES, ADVISORY_RULES };
