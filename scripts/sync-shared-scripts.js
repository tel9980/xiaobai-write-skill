#!/usr/bin/env node
'use strict';

// 共享脚本的单一来源：shared/scripts/<name>.js + shared/manifest.json（name → 哪些 skill 要这份）
// 各 skill 下的 scripts/<name>.js 是「分发副本」（skill 会被单独安装，必须自带一份），
// 改逻辑只改 shared/scripts 里的那份，然后 --write 铺到所有副本。
//
// 用法：
//   node scripts/sync-shared-scripts.js --check   # 默认；有副本与源不一致就退出 1
//   node scripts/sync-shared-scripts.js --write   # 把源铺到所有副本（含缺失的副本）
//   node scripts/sync-shared-scripts.js --json
//   node scripts/sync-shared-scripts.js --adopt   # 把当前副本收编成源（仅首次/应急）

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'shared', 'scripts');
const MANIFEST = path.join(ROOT, 'shared', 'manifest.json');
const SKILLS_DIR = path.join(ROOT, 'skills');

function sha(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST)) {
    console.error(`找不到 ${MANIFEST}`);
    process.exit(2);
  }
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}

function main() {
  const args = process.argv.slice(2);
  const opts = {
    check: args.includes('--check') || !args.some((a) => a.startsWith('--') || a === '--write' || a === '--adopt' || a === '--json'),
    write: args.includes('--write'),
    adopt: args.includes('--adopt'),
    json: args.includes('--json'),
  };
  if (args.includes('--check')) opts.check = true;

  const manifest = loadManifest();
  const rows = [];
  let bad = 0;

  for (const [name, skills] of Object.entries(manifest)) {
    const src = path.join(SRC_DIR, name);
    if (!fs.existsSync(src)) {
      rows.push({ name, status: 'source-missing', skills });
      bad++;
      continue;
    }
    const srcHash = sha(src);
    const copies = skills.map((skill) => {
      const file = path.join(SKILLS_DIR, skill, 'scripts', name);
      const exists = fs.existsSync(file);
      return { skill, file, exists, hash: exists ? sha(file) : null };
    });

    if (opts.adopt) {
      // 收编：取第一份存在的副本作为新源
      const first = copies.find((c) => c.exists);
      if (first) {
        fs.copyFileSync(first.file, src);
        rows.push({ name, status: 'adopted', from: first.skill, hash: sha(src) });
      }
      continue;
    }

    if (opts.write) {
      for (const c of copies) {
        if (!c.exists) {
          fs.mkdirSync(path.dirname(c.file), { recursive: true });
          fs.copyFileSync(src, c.file);
        } else if (c.hash !== srcHash) {
          fs.copyFileSync(src, c.file);
        }
      }
      rows.push({ name, status: 'written', copies: copies.length });
      continue;
    }

    const drifted = copies.filter((c) => !c.exists || c.hash !== srcHash);
    if (drifted.length) bad++;
    rows.push({
      name,
      status: drifted.length ? 'drift' : 'ok',
      source: srcHash,
      drifted: drifted.map((c) => `${c.skill}${c.exists ? ` (${c.hash})` : ' (缺失)'}`),
    });
  }

  if (opts.json) {
    console.log(JSON.stringify({ ok: bad === 0, drifted: bad, rows }, null, 2));
  } else if (opts.adopt) {
    for (const r of rows) console.log(`收编 ${r.name} ← ${r.from} (${r.hash})`);
  } else if (opts.write) {
    for (const r of rows) console.log(`铺开 ${r.name} → ${r.copies} 份`);
    console.log(`共享脚本 ${rows.length} 个已按 shared/scripts 铺开`);
  } else {
    console.log(`共享脚本 ${rows.length} 个（源：shared/scripts/），不一致 ${bad} 个`);
    for (const r of rows) {
      if (r.status === 'ok') console.log(`  ✓ ${r.name}`);
      else if (r.status === 'drift') console.log(`  ✗ ${r.name} — 源 ${r.source}；副本 ${r.drifted.join('、')}`);
      else console.log(`  ✗ ${r.name} — ${r.status}`);
    }
  }

  if (opts.check && bad > 0) {
    console.error('\n有副本与 shared/scripts 不一致：改完源后跑 node scripts/sync-shared-scripts.js --write 铺开。');
    process.exit(1);
  }
  process.exit(0);
}

main();
