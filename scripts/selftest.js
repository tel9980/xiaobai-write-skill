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

addCase('check-facts 抓到春节日期写错', (dir) => {
  const f = path.join(dir, 'facts-festival.md');
  fs.writeFileSync(f, '2025年春节是1月28日。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('festival-date'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 抓到生肖写错', (dir) => {
  const f = path.join(dir, 'facts-zodiac.md');
  fs.writeFileSync(f, '2025年是龙年。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('zodiac'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 抓到星座写错', (dir) => {
  const f = path.join(dir, 'facts-sign.md');
  fs.writeFileSync(f, '5月20日出生的是双鱼座。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('sign'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 抓到史实年份写错', (dir) => {
  const f = path.join(dir, 'facts-history.md');
  fs.writeFileSync(f, '香港回归是1998年。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('history-year'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 抓到年龄与年份对不上', (dir) => {
  const f = path.join(dir, 'facts-age.md');
  fs.writeFileSync(f, '1980年出生，2025年50岁。\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 1 && r.stdout.includes('age'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-facts 对正确日期/生肖/星座/史实不误报', (dir) => {
  const f = path.join(dir, 'facts-clean.md');
  fs.writeFileSync(f, [
    '2025年除夕是1月28日，春节是1月29日。',
    '2025年是蛇年。',
    '她10月24日生日，天蝎座。',
    '1980年出生，2025年45岁。',
    '1997年香港回归。',
  ].join('\n') + '\n');
  const r = run('check-facts.js', ['--check', f], dir);
  return { ok: r.status === 0, detail: r.stdout.trim().split('\n').pop() };
});

addCase('check-compliance 给出敏感题材提示但不判硬错', (dir) => {
  const f = path.join(dir, 'comp-sensitive.md');
  fs.writeFileSync(f, '她想到了自杀。\n');
  const r = run('check-compliance.js', ['--check', f], dir);
  return { ok: r.status === 0 && r.stdout.includes('sensitive-self-harm'), detail: r.stdout.trim().split('\n')[0] };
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

addCase('check-typos 扩表抓到成语错字', (dir) => {
  const f = path.join(dir, 'typo-idiom.md');
  fs.writeFileSync(f, '他张灯结采，再接再励地干。\n');
  const r = run('check-typos.js', ['--check', f], dir);
  return {
    ok: r.status === 1 && r.stdout.includes('张灯结彩') && r.stdout.includes('再接再厉'),
    detail: r.stdout.trim().split('\n')[0],
  };
});

addCase('check-typos 港台写法只提示不拦', (dir) => {
  const f = path.join(dir, 'typo-tw.md');
  fs.writeFileSync(f, '这部份内容写得不错。\n');
  const r = run('check-typos.js', ['--check', f], dir);
  return { ok: r.status === 0 && r.stdout.includes('部份'), detail: r.stdout.trim().split('\n')[0] };
});

addCase('check-typos 对正常词不误报', (dir) => {
  const f = path.join(dir, 'typo-ok.md');
  fs.writeFileSync(f, '分析对象是那栋楼，镜头含首尾两页，掀黑幕进升级线，狼籍热中倒楣曼延百废具兴撤消倍受定婚莫明其妙胡里糊涂都不在词表里。\n');
  const r = run('check-typos.js', ['--check', f], dir);
  return { ok: r.status === 0, detail: r.stdout.trim().split('\n').pop() };
});

addCase('trim-references 按宿主裁掉别的宿主', (dir) => {
  const base = path.join(dir, 'story-setup');
  const refs = path.join(base, 'references');
  for (const d of ['agent-references', 'templates', 'opencode', 'codex', 'zcode']) {
    fs.mkdirSync(path.join(refs, d), { recursive: true });
  }
  for (const f of ['diagnostics.md', 'deploy-opencode.md', 'deploy-codex.md', 'deploy-zcode.md']) {
    fs.writeFileSync(path.join(refs, f), 'x\n');
  }
  const script = path.join(root, 'skills', 'story-setup', 'scripts', 'trim-references.js');
  const r = spawnSync(process.execPath, [script, base, 'codex', '--apply'], { encoding: 'utf8' });
  const left = fs.readdirSync(refs).sort();
  const ok = r.status === 0
    && left.includes('deploy-codex.md') && left.includes('codex')
    && !left.includes('deploy-zcode.md') && !left.includes('zcode')
    && left.includes('agent-references') && left.includes('templates')
    && fs.readFileSync(path.join(refs, '.trimmed-for'), 'utf8').trim() === 'codex';
  return { ok, detail: left.join(',') };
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
