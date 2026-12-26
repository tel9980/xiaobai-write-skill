#!/usr/bin/env node
'use strict';

// 上游比对：把本地 skills/ 和一份新版 oh-story 的 skills/ 逐文件比（按 git blob sha1），
// 列出 modified / missing / extra，方便升级时重放本地改动（见 UPSTREAM-DIFF.md）。
// 用法：node scripts/compare-upstream.js <上游 skills 目录> [本地 skills 目录]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function blobSha(file) {
  const buf = fs.readFileSync(file);
  return crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
}

function walk(root, rel = '', out = new Map()) {
  for (const name of fs.readdirSync(path.join(root, rel)).sort()) {
    const relPath = rel ? `${rel}/${name}` : name;
    const abs = path.join(root, relPath);
    const st = fs.statSync(abs);
    if (st.isDirectory()) walk(root, relPath, out);
    else out.set(relPath, blobSha(abs));
  }
  return out;
}

function main() {
  const [upDir, localDir] = process.argv.slice(2);
  if (!upDir) {
    console.error('用法：node scripts/compare-upstream.js <上游 skills 目录> [本地 skills 目录]');
    process.exit(2);
  }
  const up = walk(path.resolve(upDir));
  const local = walk(path.resolve(localDir || path.join(__dirname, '..', 'skills')));

  const modified = [];
  const missing = [];
  const extra = [];
  for (const [p, sha] of up) {
    if (!local.has(p)) missing.push(p);
    else if (local.get(p) !== sha) modified.push(p);
  }
  for (const p of local.keys()) if (!up.has(p)) extra.push(p);

  console.log(`上游 ${up.size} 个文件，本地 ${local.size} 个文件`);
  console.log(`\n修改过（本地与上游不同，升级后要重放）${modified.length} 个：`);
  for (const p of modified) console.log(`  M ${p}`);
  console.log(`\n上游有、本地缺（升级时要补回）${missing.length} 个：`);
  for (const p of missing) console.log(`  - ${p}`);
  console.log(`\n本地新增（上游没有）${extra.length} 个：`);
  for (const p of extra) console.log(`  + ${p}`);
  process.exit(modified.length + missing.length > 0 ? 1 : 0);
}

main();
