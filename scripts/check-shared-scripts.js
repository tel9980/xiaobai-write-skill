#!/usr/bin/env node
'use strict';

// 共享脚本一致性校验：同一份脚本被复制到多个 skill 的 scripts/ 下，必须字节一致。
// 上游靠 scripts/sync-shared-assets.py 同步（本地未随包分发），这里只做只读校验，不改文件。
// 用法：node scripts/check-shared-scripts.js [--json] [--check]
//   --check  有不一致时退出 1（默认总是退出 0，只报告）

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO_ROOT = path.resolve(__dirname, '..');
const SKILLS_DIR = path.join(REPO_ROOT, 'skills');

function parseArgs(argv) {
  const o = { json: false, check: false };
  for (const a of argv) {
    if (a === '--json') o.json = true;
    else if (a === '--check') o.check = true;
  }
  return o;
}

function sha(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(SKILLS_DIR)) {
    console.error(`找不到 skills 目录：${SKILLS_DIR}`);
    process.exit(2);
  }

  /** @type {Map<string, {skill: string, file: string, hash: string}[]>} */
  const groups = new Map();
  for (const skill of fs.readdirSync(SKILLS_DIR).sort()) {
    const dir = path.join(SKILLS_DIR, skill, 'scripts');
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!/\.(js|mjs|cjs)$/.test(name)) continue;
      const file = path.join(dir, name);
      if (!fs.statSync(file).isFile()) continue;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push({ skill, file, hash: sha(file) });
    }
  }

  const shared = [...groups.entries()].filter(([, list]) => list.length > 1);
  const mismatched = shared.filter(([, list]) => new Set(list.map((x) => x.hash)).size > 1);

  if (opts.json) {
    console.log(JSON.stringify({
      sharedFiles: shared.length,
      mismatched: mismatched.length,
      groups: shared.map(([name, list]) => ({
        name,
        copies: list.length,
        identical: new Set(list.map((x) => x.hash)).size === 1,
        locations: list.map((x) => `${x.skill}/scripts/${name}`),
        hash: list[0].hash,
      })),
    }, null, 2));
  } else {
    console.log(`共享脚本 ${shared.length} 个，不一致 ${mismatched.length} 个`);
    for (const [name, list] of shared) {
      const ok = new Set(list.map((x) => x.hash)).size === 1;
      if (ok) {
        console.log(`  ✓ ${name}（${list.length} 份一致：${list.map((x) => x.skill).join('、')}）`);
      } else {
        console.log(`  ✗ ${name}（不一致）`);
        for (const x of list) console.log(`      ${x.hash}  ${x.skill}/scripts/${name}`);
      }
    }
  }

  if (opts.check && mismatched.length > 0) process.exit(1);
  process.exit(0);
}

main();
