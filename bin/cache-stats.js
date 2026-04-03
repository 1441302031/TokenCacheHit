#!/usr/bin/env node
'use strict';
const { runCacheStats } = require('../src/command');
runCacheStats(process.argv.slice(2)).then(code => {
  process.exitCode = code;
});
