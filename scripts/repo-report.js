#!/usr/bin/env node
'use strict';

// 仓库体检：每个 skill 的体积、最大文件、跨目录重复文件（用于判断上下文成本与冗余）。
// 用法：node scripts/repo-report.js [--json]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const skillsDir = path.join(root, 'skills');

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push({ path: p, rel: path.relative(root, p), size: st.size });
  }
  return out;
}

const files = walk(skillsDir);
const bySkill = new Map();
for (const f of files) {
  const skill = f.rel.split(path.sep)[1];
  const cur = bySkill.get(skill) || { files: 0, bytes: 0 };
  cur.files += 1;
  cur.bytes += f.size;
  bySkill.set(skill, cur);
}

const byHash = new Map();
for (const f of files) {
  const h = crypto.createHash('md5').update(fs.readFileSync(f.path)).digest('hex');
  if (!byHash.has(h)) byHash.set(h, []);
  byHash.get(h).push(f);
}
const dupGroups = [...byHash.values()].filter(g => g.length > 1).sort((a, b) => b.length * b[0].size - a.length * a[0].size);

const top = [...files].sort((a, b) => b.size - a.size).slice(0, 10);

const report = {
  totalFiles: files.length,
  totalBytes: files.reduce((s, f) => s + f.size, 0),
  bySkill: [...bySkill.entries()].map(([skill, v]) => ({ skill, ...v, kb: +(v.bytes / 1024).toFixed(1) })).sort((a, b) => b.bytes - a.bytes),
  topFiles: top.map(f => ({ rel: f.rel, kb: +(f.size / 1024).toFixed(1) })),
  duplicateGroups: dupGroups.map(g => ({ copies: g.length, kb: +(g[0].size / 1024).toFixed(1), files: g.map(x => x.rel) })),
  duplicateBytes: dupGroups.reduce((s, g) => s + (g.length - 1) * g[0].size, 0),
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

console.log(`skills/ 共 ${report.totalFiles} 个文件，${(report.totalBytes / 1024).toFixed(0)} KB`);
console.log('\n各 skill 体积：');
for (const s of report.bySkill) console.log(`  ${s.skill.padEnd(20)} ${String(s.files).padStart(3)} 个文件  ${s.kb} KB`);
console.log('\n最大的 10 个文件：');
for (const f of report.topFiles) console.log(`  ${f.rel}  ${f.kb} KB`);
console.log(`\n跨目录重复：${report.duplicateGroups.length} 组，冗余 ${(report.duplicateBytes / 1024).toFixed(0)} KB（共享脚本本来就要逐字一致，属正常）`);
for (const g of report.duplicateGroups.slice(0, 12)) {
  console.log(`  ×${g.copies} ${g.kb} KB — ${g.files.map(p => p.replace('skills/', '')).join(', ')}`);
}
