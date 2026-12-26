#!/usr/bin/env node
'use strict';

// 生成 patches/local-changes.patch：本地 skills/ 相对上游 oh-story 的改过 + 新增文件。
// 用法：node scripts/make-upstream-patch.js <上游 skills 目录> [--out patches/local-changes.patch] [--check]
// 上游目录 = oh-story 仓库的 skills/（与本地 skills/ 同级结构）。不含 skills/xiaobai-write（自研）。

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SKIP_SKILLS = new Set(['xiaobai-write']);

function parseArgs(argv) {
  const o = { positional: [], out: path.join(ROOT, 'patches', 'local-changes.patch'), check: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') o.out = path.resolve(argv[++i]);
    else if (a === '--check') o.check = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else o.positional.push(a);
  }
  return o;
}

function walk(dir, base = dir, out = []) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

// 简易 LCS diff（够用，避免依赖外部 diff / git）
function lcsMatrix(a, b) {
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  return dp;
}

function diffOps(a, b) {
  const dp = lcsMatrix(a, b);
  const ops = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { ops.push(['=', a[i]]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['-', a[i]]); i++; }
    else { ops.push(['+', b[j]]); j++; }
  }
  while (i < a.length) { ops.push(['-', a[i]]); i++; }
  while (j < b.length) { ops.push(['+', b[j]]); j++; }
  return ops;
}

function unified(relPath, oldText, newText, isNew) {
  const norm = (t) => t.replace(/\n$/, '');
  const a = oldText === null ? [] : norm(oldText).split('\n');
  const b = norm(newText).split('\n');
  const ops = diffOps(a, b);
  const CONTEXT = 3;
  const chunks = [];
  let cur = null;
  ops.forEach((op, idx) => {
    if (op[0] !== '=') {
      if (!cur) cur = { start: idx, end: idx };
      else cur.end = idx;
    }
  });
  if (!cur) return '';
  // 按上下文合并相邻改动
  const regions = [];
  let region = null;
  ops.forEach((op, idx) => {
    if (op[0] === '=') return;
    if (!region) region = { from: idx, to: idx };
    else region.to = idx;
    const next = ops[idx + 1];
    if (!next || next[0] === '=') {
      // 看下一个改动与当前的距离
      let k = idx + 1, gap = 0;
      while (k < ops.length && ops[k][0] === '=') { gap++; k++; }
      if (!(k < ops.length && gap <= CONTEXT * 2)) { regions.push(region); region = null; }
    }
  });
  if (region) regions.push(region);

  const out = [`--- ${isNew ? '/dev/null' : `a/${relPath}`}`, `+++ b/${relPath}`];
  for (const r of regions) {
    const from = Math.max(0, r.from - CONTEXT);
    const to = Math.min(ops.length - 1, r.to + CONTEXT);
    let oldStart = 0, newStart = 0;
    for (let i = 0; i < from; i++) {
      if (ops[i][0] !== '+') oldStart++;
      if (ops[i][0] !== '-') newStart++;
    }
    let oldCount = 0, newCount = 0;
    const body = [];
    for (let i = from; i <= to; i++) {
      const [t, line] = ops[i];
      if (t !== '+') oldCount++;
      if (t !== '-') newCount++;
      body.push(`${t === '=' ? ' ' : t}${line}`);
    }
    const oldHeader = isNew ? '0,0' : `${oldStart + 1},${oldCount}`;
    const newHeader = isNew ? `1,${newCount}` : `${newStart + 1},${newCount}`;
    out.push(`@@ -${oldHeader} +${newHeader} @@`);
    out.push(...body);
  }
  return `${out.join('\n')}\n`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.positional.length === 0) {
    console.log('Usage: node scripts/make-upstream-patch.js <上游 skills 目录> [--out patches/local-changes.patch] [--check]');
    process.exit(0);
  }
  const upstreamDir = path.resolve(opts.positional[0]);
  const localDir = path.join(ROOT, 'skills');
  if (!fs.existsSync(upstreamDir)) { console.error(`找不到上游目录：${upstreamDir}`); process.exit(2); }

  const rel = (list) => list
    .filter((p) => !SKIP_SKILLS.has(p.split('/')[0]))
    .map((p) => `skills/${p}`);
  const up = new Set(rel(walk(upstreamDir)));
  const lo = new Set(rel(walk(localDir)));

  const modified = [...lo].filter((p) => up.has(p)).sort();
  const added = [...lo].filter((p) => !up.has(p)).sort();
  const removed = [...up].filter((p) => !lo.has(p)).sort();

  const parts = [];
  const changedModified = [];
  for (const p of modified) {
    const sub = p.replace(/^skills\//, '');
    const oldText = fs.readFileSync(path.join(upstreamDir, sub), 'utf8');
    const newText = fs.readFileSync(path.join(localDir, sub), 'utf8');
    if (oldText === newText) continue;
    changedModified.push(p);
    parts.push(unified(p, oldText, newText, false));
  }
  for (const p of added) {
    const newText = fs.readFileSync(path.join(localDir, p.replace(/^skills\//, '')), 'utf8');
    parts.push(unified(p, null, newText, true));
  }

  const patch = parts.join('');
  const summary = { modified: changedModified.length, added: added.length, removed: removed.length };

  if (opts.check) {
    const existing = fs.existsSync(opts.out) ? fs.readFileSync(opts.out, 'utf8') : '';
    const same = existing === patch;
    console.log(`patch 一致：${same ? '是' : '否'}（改过 ${summary.modified}、新增 ${summary.added}、上游独有 ${summary.removed}）`);
    process.exit(same ? 0 : 1);
  }

  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.writeFileSync(opts.out, patch, 'utf8');
  console.log(`写入 ${path.relative(ROOT, opts.out)}：改过 ${summary.modified} 个、新增 ${summary.added} 个（上游独有 ${summary.removed} 个）`);
  if (removed.length) console.log(`注意：本地缺上游文件 ${removed.join('、')}`);
}

main();
