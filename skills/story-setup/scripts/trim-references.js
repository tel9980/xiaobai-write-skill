#!/usr/bin/env node
'use strict';

// 按宿主裁剪项目里的 story-setup 参考资料：删掉别的宿主的 deploy-*.md 与宿主目录，
// 只留本宿主需要的那些，并把裁剪记录写进 references/.trimmed-for（SKILL.md 自检据此放宽）。
//
// 用法：node trim-references.js <story-setup 目录> <host[,host...]|all> [--apply] [--check] [--json]
// 默认只打印计划不动文件；加 --apply 才删。all = 不裁剪（多端/不确定时用）。

const fs = require('fs');
const path = require('path');

const HOSTS = ['claude-code', 'opencode', 'codex', 'antigravity', 'zcode', 'openclaw', 'reasonix', 'generic'];
// 目录名 → 宿主名（claude-code 没有自己的子目录，只靠 agent-references/ 与 templates/）
const HOST_DIRS = {
  opencode: 'opencode',
  codex: 'codex',
  antigravity: 'antigravity',
  zcode: 'zcode',
  openclaw: 'openclaw',
  reasonix: 'reasonix',
  generic: 'generic',
};
const ALWAYS_KEEP = ['agent-references', 'templates', 'diagnostics.md', 'INDEX.md', '.trimmed-for'];

const USAGE = `Usage: node trim-references.js <story-setup 目录> <host[,host...]|all> [--apply] [--check] [--json]

按宿主裁剪项目副本里的 story-setup/references：
  - 只保留目标宿主的 deploy-<host>.md 与其宿主目录（opencode/codex/antigravity/zcode/openclaw/reasonix/generic）
  - agent-references/、templates/、diagnostics.md、INDEX.md 永远保留
  - 裁剪后在 references/.trimmed-for 写入宿主列表，SKILL.md 的自检会据此放宽
默认只打印计划，加 --apply 才真正删除；all 表示不裁剪（多端或不确定时）。`;

function parseArgs(argv) {
  const opts = { apply: false, check: false, json: false, positional: [] };
  for (const a of argv) {
    if (a === '--apply') opts.apply = true;
    else if (a === '--check') opts.check = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a.startsWith('-')) { console.error(`未知参数：${a}`); process.exit(2); }
    else opts.positional.push(a);
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.positional.length < 2) { console.log(USAGE); process.exit(0); }
  const dir = path.resolve(opts.positional[0]);
  const refs = path.join(dir, 'references');
  if (!fs.existsSync(refs)) { console.error(`找不到 references 目录：${refs}`); process.exit(2); }

  const raw = opts.positional[1];
  let hosts = raw === 'all' ? [] : raw.split(',').map((s) => s.trim()).filter(Boolean);
  const bad = hosts.filter((h) => !HOSTS.includes(h));
  if (bad.length) { console.error(`未知宿主：${bad.join(', ')}（可用：${HOSTS.join(' / ')} / all）`); process.exit(2); }

  const entries = fs.readdirSync(refs);
  const remove = [];
  for (const name of entries) {
    if (ALWAYS_KEEP.includes(name)) continue;
    if (name.startsWith('deploy-') && name.endsWith('.md')) {
      const host = name.slice('deploy-'.length, -3);
      if (raw !== 'all' && !hosts.includes(host)) remove.push(name);
      continue;
    }
    if (HOST_DIRS[name] && raw !== 'all' && !hosts.includes(HOST_DIRS[name])) remove.push(name);
  }

  const plan = { dir, hosts: raw === 'all' ? 'all' : hosts, remove, kept: entries.filter((n) => !remove.includes(n)) };

  if (opts.json) console.log(JSON.stringify(plan, null, 2));
  else {
    console.log(`story-setup：${dir}`);
    console.log(`目标宿主：${plan.hosts === 'all' ? 'all（不裁剪）' : hosts.join(', ')}`);
    console.log(remove.length ? `将删除 ${remove.length} 项：${remove.join('、')}` : '无需裁剪（没有别的宿主的文件）');
  }

  if (opts.check || !opts.apply || raw === 'all') {
    if (opts.apply && raw === 'all') console.log('all 表示不裁剪，未改动任何文件。');
    return;
  }

  for (const name of remove) {
    fs.rmSync(path.join(refs, name), { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(refs, '.trimmed-for'), `${hosts.join(',')}\n`, 'utf8');
  if (!opts.json) console.log(`已删除 ${remove.length} 项，并写入 references/.trimmed-for（${hosts.join(',')}）`);
}

main();
