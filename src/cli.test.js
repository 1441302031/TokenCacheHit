'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { parseArgs, convertDateFilters, printHelp } = require('../src/cli');

describe('parseArgs', () => {
  it('parses empty argv', () => {
    const result = parseArgs([]);
    assert.deepEqual(result.flags, {});
    assert.deepEqual(result.errors, []);
  });

  it('parses --project flag', () => {
    const result = parseArgs(['--project', 'myapp']);
    assert.equal(result.flags.project, 'myapp');
    assert.deepEqual(result.errors, []);
  });

  it('parses --json boolean flag', () => {
    const result = parseArgs(['--json']);
    assert.equal(result.flags.json, true);
    assert.deepEqual(result.errors, []);
  });

  it('parses --help flag', () => {
    const result = parseArgs(['--help']);
    assert.equal(result.flags.help, true);
    assert.deepEqual(result.errors, []);
  });

  it('parses -h flag', () => {
    const result = parseArgs(['-h']);
    assert.equal(result.flags.help, true);
    assert.deepEqual(result.errors, []);
  });

  it('parses --from flag', () => {
    const result = parseArgs(['--from', '2026-04-01']);
    assert.equal(result.flags.from, '2026-04-01');
    assert.deepEqual(result.errors, []);
  });

  it('parses --to flag', () => {
    const result = parseArgs(['--to', '2026-04-03']);
    assert.equal(result.flags.to, '2026-04-03');
    assert.deepEqual(result.errors, []);
  });

  it('parses --model flag', () => {
    const result = parseArgs(['--model', 'sonnet']);
    assert.equal(result.flags.model, 'sonnet');
    assert.deepEqual(result.errors, []);
  });

  it('parses combined flags', () => {
    const result = parseArgs(['--project', 'x', '--json', '--model', 'sonnet']);
    assert.equal(result.flags.project, 'x');
    assert.equal(result.flags.json, true);
    assert.equal(result.flags.model, 'sonnet');
    assert.deepEqual(result.errors, []);
  });

  it('reports error for unknown flag', () => {
    const result = parseArgs(['--unknown']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Unknown flag'));
  });

  it('reports error for missing value after --project', () => {
    const result = parseArgs(['--project']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Missing value'));
  });

  it('reports error for missing value after --from', () => {
    const result = parseArgs(['--from']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Missing value'));
  });

  it('reports error for missing value after --to', () => {
    const result = parseArgs(['--to']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Missing value'));
  });

  it('reports error for missing value after --model', () => {
    const result = parseArgs(['--model']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Missing value'));
  });

  it('reports error for bare positional argument', () => {
    const result = parseArgs(['hello']);
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Unknown argument'));
  });
});

describe('convertDateFilters', () => {
  it('converts from date to start-of-day epoch ms', () => {
    const result = convertDateFilters({ from: '2026-04-01' });
    const expected = new Date('2026-04-01T00:00:00').getTime();
    assert.equal(result.from, expected);
    assert.equal(result.to, undefined);
    assert.deepEqual(result.errors, []);
  });

  it('converts to date to end-of-day epoch ms', () => {
    const result = convertDateFilters({ to: '2026-04-03' });
    const expected = new Date('2026-04-03T23:59:59.999').getTime();
    assert.equal(result.to, expected);
    assert.equal(result.from, undefined);
    assert.deepEqual(result.errors, []);
  });

  it('converts both from and to', () => {
    const result = convertDateFilters({ from: '2026-04-01', to: '2026-04-03' });
    assert.equal(result.from, new Date('2026-04-01T00:00:00').getTime());
    assert.equal(result.to, new Date('2026-04-03T23:59:59.999').getTime());
    assert.deepEqual(result.errors, []);
  });

  it('returns empty for no dates', () => {
    const result = convertDateFilters({});
    assert.equal(result.from, undefined);
    assert.equal(result.to, undefined);
    assert.deepEqual(result.errors, []);
  });

  it('reports error for invalid from date', () => {
    const result = convertDateFilters({ from: 'invalid' });
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Invalid date'));
  });

  it('reports error for invalid to date', () => {
    const result = convertDateFilters({ to: 'not-a-date' });
    assert.equal(result.errors.length, 1);
    assert.ok(result.errors[0].includes('Invalid date'));
  });
});

describe('printHelp', () => {
  it('returns a string containing usage info', () => {
    const help = printHelp();
    assert.ok(typeof help === 'string');
    assert.ok(help.includes('cache-stats'));
    assert.ok(help.includes('--project'));
    assert.ok(help.includes('--json'));
    assert.ok(help.includes('--help'));
    assert.ok(help.includes('--from'));
    assert.ok(help.includes('--to'));
    assert.ok(help.includes('--model'));
  });
});
