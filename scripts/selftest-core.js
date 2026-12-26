#!/usr/bin/env node
'use strict';

// 核心脚本金样回归：用固定样本锁住 check-ai-patterns / check-degeneration / normalize-punctuation 的行为。
// 好文必须不报，坏文必须报——防的是检测规则在后续改动里悄悄退化（漏报）或误伤（好文被报）。
// 用法：node scripts/selftest-core.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = path.join(ROOT, 'skills', 'story-short-write', 'scripts');

const CLEAN = `腊月二十八那天，我爸从杭州东站出来，手里拎着两只蛇皮袋，袋口用红塑料绳扎了三道。
我接过一只，沉得差点没站稳。袋子里是他这半年攒下的废铜，还有两床我去年给他买的被子——他说杭州不冷，用不上。
路上他没怎么说话，只问我住的那栋楼有没有电梯。我说有，十七楼，电梯上到顶就到家了。
他点点头，说那就好。走到小区门口，他停下来看了看那棵香樟，说这树比老家的那棵粗。
我说那是几十年的老树了。他嗯了一声，把蛇皮袋换了个肩膀。`;

const AIISH = `她没有哭，而是抬起头，望着窗外的雨。
仿佛这一刻，整个世界都安静了下来。她深吸一口气，指尖微微发颤，目光平静无波。
他知道，这意味着一切都将改变。这不是结束，而是新的开始。
她轻轻地笑了笑，仿佛在说，没关系。她缓缓地转过身，嘴角勾起一抹弧度。
这一刻，她终于明白，命运的齿轮已经开始转动。`;

const LONG_SENTENCE = '他把那张从老家寄来的存单摊在桌上，看了很久，久到窗外的天色从灰白变成深蓝，才伸手把灯拉开。';

const fixtures = {
  'clean.md': CLEAN,
  'aiish.md': AIISH,
  'repeat.md': `${LONG_SENTENCE}\n${LONG_SENTENCE}\n${LONG_SENTENCE}\n`,
  'truncated.md': '他把那张从老家寄来的存单摊在桌上，看了很久，久到窗外的天色从灰白变成深蓝，才伸手把灯',
  'meta.md': '作为一个AI，我无法继续写下去。\n',
  'punct.md': '他停了停...然后说：这不对。。。真的。\n',
};

function run(script, args, cwd) {
  return spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, encoding: 'utf8' });
}

function findings(script, file, dir) {
  const r = run(script, ['--check', '--json', file], dir);
  let data;
  try {
    data = JSON.parse(r.stdout);
  } catch {
    return { status: r.status, error: `不是 JSON：${r.stdout.slice(0, 200)}${r.stderr.slice(0, 200)}` };
  }
  return { status: r.status, list: data.findings || [], raw: data };
}

const cases = [];
const add = (name, fn) => cases.push({ name, fn });

add('check-ai-patterns：好文零命中', (dir) => {
  const r = findings('check-ai-patterns.js', 'clean.md', dir);
  return { ok: !r.error && r.list.length === 0, detail: r.error || `${r.list.length} 条` };
});

add('check-ai-patterns：AI 腔样本必须被抓到', (dir) => {
  const r = findings('check-ai-patterns.js', 'aiish.md', dir);
  const review = r.list.filter((f) => f.severity === 'review_required').length;
  const advisory = r.list.filter((f) => f.severity === 'advisory').length;
  return { ok: !r.error && review >= 1 && advisory >= 3, detail: `review=${review} advisory=${advisory}` };
});

add('check-ai-patterns：命中类型可定位', (dir) => {
  const r = findings('check-ai-patterns.js', 'aiish.md', dir);
  const types = new Set(r.list.map((f) => f.type));
  const want = ['cliche-density-tic', 'abstract-summary-tic'];
  return { ok: !r.error && want.every((t) => types.has(t)), detail: [...types].join(',') };
});

add('check-degeneration：好文零 blocking', (dir) => {
  const r = findings('check-degeneration.js', 'clean.md', dir);
  const blocking = (r.list || []).filter((f) => f.severity === 'blocking');
  return { ok: !r.error && blocking.length === 0, detail: r.error || `${blocking.length} blocking` };
});

add('check-degeneration：整句复读判 blocking', (dir) => {
  const r = findings('check-degeneration.js', 'repeat.md', dir);
  const hit = (r.list || []).some((f) => f.severity === 'blocking' && f.type === 'verbatim-repeat');
  return { ok: !r.error && hit, detail: r.error || (r.list || []).map((f) => f.type).join(',') };
});

add('check-degeneration：句尾截断判 blocking', (dir) => {
  const r = findings('check-degeneration.js', 'truncated.md', dir);
  const hit = (r.list || []).some((f) => f.severity === 'blocking' && f.type === 'truncated');
  return { ok: !r.error && hit, detail: r.error || (r.list || []).map((f) => f.type).join(',') };
});

add('check-degeneration：元信息泄漏判 blocking', (dir) => {
  const r = findings('check-degeneration.js', 'meta.md', dir);
  const hit = (r.list || []).some((f) => f.severity === 'blocking' && f.type === 'placeholder-leak');
  return { ok: !r.error && hit, detail: r.error || (r.list || []).map((f) => f.type).join(',') };
});

add('normalize-punctuation：非标准省略号会被统一', (dir) => {
  const r = run('normalize-punctuation.js', ['punct.md'], dir);
  const text = fs.readFileSync(path.join(dir, 'punct.md'), 'utf8');
  const again = run('normalize-punctuation.js', ['--check', 'punct.md'], dir);
  return {
    ok: r.status === 0 && text.includes('……') && !text.includes('...') && !text.includes('。。。') && again.status === 0,
    detail: `write exit=${r.status} check exit=${again.status} 输出=${text.trim()}`,
  };
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'story-core-selftest-'));
for (const [name, content] of Object.entries(fixtures)) {
  fs.writeFileSync(path.join(tmp, name), content);
}

let failed = 0;
for (const c of cases) {
  let res;
  try {
    res = c.fn(tmp);
  } catch (e) {
    res = { ok: false, detail: String(e) };
  }
  console.log(`${res.ok ? '✓' : '✗'} ${c.name}${res.detail ? ` — ${res.detail}` : ''}`);
  if (!res.ok) failed++;
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`selftest-core: ${cases.length - failed}/${cases.length} 通过`);
process.exit(failed ? 1 : 0);
