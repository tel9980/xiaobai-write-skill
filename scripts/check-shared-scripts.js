#!/usr/bin/env node
'use strict';

// 兼容入口：共享脚本已改为「单一来源 shared/scripts + 副本铺开」，
// 真正的检查/同步逻辑在 scripts/sync-shared-scripts.js。
// 这里保留旧命令名，直接转调，避免老文档里的命令失效。

const { spawnSync } = require('child_process');
const path = require('path');

const r = spawnSync(process.execPath, [path.join(__dirname, 'sync-shared-scripts.js'), ...process.argv.slice(2)], {
  stdio: 'inherit',
});
process.exit(r.status === null ? 1 : r.status);
