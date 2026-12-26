#!/usr/bin/env node
'use strict';

// 检查器冒烟测试：在临时目录造几份稿子，跑 check-facts / check-typos / check-compliance，断言退出码与输出。
// 用法：node scripts/selftest.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const S = (name) => path.join(root, 'skills', 'story-short-write', 'scripts', name);

const cases = [];
function addCase(name, fn) { cases.push({ name, fn }); }

function run(script, args, cwd) {
  return spawnSync(process.execPath, [S(script), ...args], { cwd, encoding: 'utf8' });
}

addCase('check-facts 抓到 2025 年没有大年三十', (dir) => {
  const f = path.join(dir, 'facts-bad.md');
  fs.writeFileSync(f, '2025年腊月三十，家里没三十。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('lunar-30'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 对正确的除夕不误报', (dir) => {
  const f = path.join(dir, 'facts-ok.md');
  fs.writeFileSync(f, '2027年除夕是2月5日，一家人包饺子。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 0, detail: r.stdout.trim().split('\n').pop() };
});

addCase('check-typos 抓到错别字', (dir) => {
  const f = path.join(dir, 'typo-bad.md');
  fs.writeFileSync(f, '他迫不急待地走了。\n');
  const r = run('check-typos.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('迫不及待'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-typos --fix 能改对', (dir) => {
  const f = path.join(dir, 'typo-fix.md');
  fs.writeFileSync(f, '他迫不急待地走了，按步就班地收拾。\n');
  run('check-typos.js', ['--fix', f], dir);
  const text = fs.readFileSync(f, 'utf8');
  return { ok: text.includes('迫不及待') && text.includes('按部就班'), detail: text.trim() };
});

addCase('check-compliance 抓到站外引流', (dir) => {
  const f = path.join(dir, 'comp-bad.md');
  fs.writeFileSync(f, '想看的加微信 abc12345。\n');
  const r = run('check-compliance.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('站外引流'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-compliance 对正常正文不误报', (dir) => {
  const f = path.join(dir, 'comp-ok.md');
  fs.writeFileSync(f, '他推开门，风灌了进来，屋里的灯晃了一下。\n');
  const r = run('check-compliance.js', ['--check', f], dir);
  return { ok: r.status === 0, detail: r.stdout.trim().split('\n').pop() };
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'story-selftest-'));
let failed = 0;
for (const c of cases) {
  let res;
  try { res = c.fn(tmp); } catch (e) { res = { ok: false, detail: String(e) }; }
  console.log(`${res.ok ? '✓' : '✗'} ${c.name}${res.detail ? ` — ${res.detail}` : ''}`);
  if (!res.ok) failed++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`selftest: ${cases.length - failed}/${cases.length} 通过`);
process.exit(failed ? 1 : 0);
