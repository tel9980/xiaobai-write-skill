#!/usr/bin/env node
'use strict';

/**
 * scan-cache.js — 扫榜榜单的本地缓存：平台抓不到时能退回上一次的样本，并如实标注数据日期。
 *
 * 缓存目录默认 ~/.cache/story-scan（可用环境变量 STORY_SCAN_CACHE 覆盖）。
 * 归并键 = 文件名去掉日期段（`起点月票榜_2026-12-26.md` → `起点月票榜`），同一榜单只留最新一份。
 *
 * 用法：
 *   node scan-cache.js --save <榜单.md>...          写缓存（采集脚本自动调用，也可手动）
 *   node scan-cache.js --list [--json]              看缓存里有什么、几天前的
 *   node scan-cache.js --restore <关键词> [--out 路径]   从缓存取回一份（关键词匹配归并键/文件名）
 *   node scan-cache.js --stale <榜单.md>            看这份榜单的抓取时间距今天数
 *   node scan-cache.js --prune --days 30            清掉超过 N 天的缓存
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_DIR = process.env.STORY_SCAN_CACHE || path.join(os.homedir(), '.cache', 'story-scan');
const DATE_RE = /(\d{4})[-_.年]?(\d{2})[-_.月]?(\d{2})/;

function cacheKey(filename) {
  const base = path.basename(filename).replace(/\.md$/i, '');
  const key = base.replace(DATE_RE, '').replace(/[-_]+$/, '').replace(/_+/g, '_');
  return key || base;
}

function fileDate(text) {
  const m = String(text || '').match(/(\d{4})[-年.]?(\d{2})[-月.]?(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function headerDate(content) {
  const m = content.match(/抓取时间[：:]\s*([0-9]{4}[-/][0-9]{1,2}[-/][0-9]{1,2})/);
  if (m) return fileDate(m[1]);
  return null;
}

function localISO(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysAgo(date) {
  if (!date) return null;
  const now = new Date();
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((b - a) / 86400000);
}

function ensureDir() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function save(file) {
  const content = fs.readFileSync(file, 'utf8');
  const key = cacheKey(file);
  const meta = {
    key,
    sourceFile: path.basename(file),
    savedAt: new Date().toISOString(),
    dataDate: localISO(headerDate(content) || fileDate(path.basename(file)) || new Date()),
    bytes: Buffer.byteLength(content),
  };
  ensureDir();
  fs.writeFileSync(path.join(CACHE_DIR, `${key}.md`), content, 'utf8');
  fs.writeFileSync(path.join(CACHE_DIR, `${key}.meta.json`), JSON.stringify(meta, null, 2), 'utf8');
  return meta;
}

function list() {
  if (!fs.existsSync(CACHE_DIR)) return [];
  return fs
    .readdirSync(CACHE_DIR)
    .filter((f) => f.endsWith('.meta.json'))
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(CACHE_DIR, f), 'utf8'));
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .map((m) => ({ ...m, ageDays: daysAgo(fileDate(m.dataDate)) }))
    .sort((a, b) => (a.dataDate < b.dataDate ? 1 : -1));
}

function find(keyword) {
  const all = list();
  const kw = String(keyword || '').toLowerCase();
  const exact = all.filter((m) => m.key.toLowerCase() === kw);
  if (exact.length) return exact[0];
  const hits = all.filter((m) => m.key.toLowerCase().includes(kw));
  return hits[0] || null;
}

function restore(keyword, out) {
  const meta = find(keyword);
  if (!meta) return null;
  const src = path.join(CACHE_DIR, `${meta.key}.md`);
  if (!fs.existsSync(src)) return null;
  const content = fs.readFileSync(src, 'utf8');
  const age = daysAgo(fileDate(meta.dataDate));
  const banner = `> 【缓存数据】采集脚本这次没拿到数据，以下来自 ${meta.dataDate} 的本地缓存（${age} 天前，源文件 ${meta.sourceFile}）。报告里必须写明「样本日期 ${meta.dataDate}，非本次采集」，并建议重扫。`;
  const body = content.replace(/^(# .*\n)/, `$1\n${banner}\n`);
  if (out) {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, body, 'utf8');
  }
  return { meta, ageDays: age, content: body, out: out || null };
}

function stale(file) {
  const content = fs.readFileSync(file, 'utf8');
  const d = headerDate(content) || fileDate(path.basename(file));
  return { date: d ? localISO(d) : null, ageDays: daysAgo(d) };
}

function prune(days) {
  const all = list();
  const removed = [];
  for (const m of all) {
    if (m.ageDays != null && m.ageDays > days) {
      fs.rmSync(path.join(CACHE_DIR, `${m.key}.md`), { force: true });
      fs.rmSync(path.join(CACHE_DIR, `${m.key}.meta.json`), { force: true });
      removed.push(m.key);
    }
  }
  return removed;
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : null;
  };
  const files = argv.filter((a) => !a.startsWith('--') && a !== opt('--out') && a !== opt('--days'));

  if (argv.includes('--save')) {
    for (const f of files) {
      if (!fs.existsSync(f)) {
        console.error(`跳过（不存在）：${f}`);
        continue;
      }
      const m = save(f);
      console.log(`缓存 ${m.key} ← ${m.sourceFile}（数据日期 ${m.dataDate}）`);
    }
    return;
  }

  if (argv.includes('--list')) {
    const all = list();
    if (argv.includes('--json')) {
      console.log(JSON.stringify(all, null, 2));
      return;
    }
    if (!all.length) {
      console.log(`缓存为空：${CACHE_DIR}`);
      return;
    }
    console.log(`缓存目录：${CACHE_DIR}`);
    for (const m of all) console.log(`  ${m.key}  数据日期 ${m.dataDate}（${m.ageDays} 天前）  ${m.sourceFile}`);
    return;
  }

  if (argv.includes('--restore')) {
    const kw = files[0];
    if (!kw) {
      console.error('用法：node scan-cache.js --restore <关键词> [--out 路径]');
      process.exit(2);
    }
    const r = restore(kw, opt('--out'));
    if (!r) {
      console.error(`缓存里没有匹配「${kw}」的榜单（node scan-cache.js --list 看有哪些）`);
      process.exit(1);
    }
    if (r.out) console.log(`已恢复 ${r.meta.key} → ${r.out}（数据日期 ${r.meta.dataDate}，${r.ageDays} 天前）`);
    else console.log(r.content);
    return;
  }

  if (argv.includes('--stale')) {
    const f = files[0];
    if (!f) {
      console.error('用法：node scan-cache.js --stale <榜单.md>');
      process.exit(2);
    }
    const s = stale(f);
    console.log(`${path.basename(f)}：抓取时间 ${s.date || '未标'}（${s.ageDays == null ? '天数未知' : `${s.ageDays} 天前`}）`);
    return;
  }

  if (argv.includes('--prune')) {
    const days = Number(opt('--days') || 30);
    const removed = prune(days);
    console.log(`清理 ${removed.length} 份超过 ${days} 天的缓存${removed.length ? `：${removed.join('、')}` : ''}`);
    return;
  }

  console.log('用法：node scan-cache.js --save <榜单.md>... | --list [--json] | --restore <关键词> [--out 路径] | --stale <榜单.md> | --prune --days 30');
}

if (require.main === module) main();

module.exports = { CACHE_DIR, cacheKey, fileDate, headerDate, daysAgo, save, list, find, restore, stale, prune };
