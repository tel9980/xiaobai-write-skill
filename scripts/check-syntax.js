#!/usr/bin/env node
'use strict';

// 全仓库脚本语法检查（跨平台：不依赖 bash / find，Windows 也能跑）。
// 用法：node scripts/check-syntax.js [目录...]  默认检查 skills/ 与 scripts/

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['skills', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', '.git', '.next', 'dist', 'build']);

function walk(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(path.join(dir, e.name), out);
    } else if (/\.(js|mjs|cjs)$/.test(e.name)) {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

const files = [];
for (const t of targets) walk(path.resolve(root, t), files);
files.sort();

let failed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) {
    failed++;
    console.error(`✗ ${path.relative(root, f)}`);
    console.error((r.stderr || '').trim());
  }
}

console.log(`语法检查：${files.length} 个脚本，${failed} 个失败`);
process.exit(failed ? 1 : 0);
