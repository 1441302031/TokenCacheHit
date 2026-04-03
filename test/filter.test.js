'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { shouldIncludeRecord, extractTokens } = require('../src/filter');

describe('shouldIncludeRecord', () => {
  it('returns true for assistant record with usage', () => {
    const record = { type: 'assistant', usage: { input_tokens: 100 } };
    assert.equal(shouldIncludeRecord(record), true);
  });

  it('returns false for user record', () => {
    const record = { type: 'user', content: 'hello' };
    assert.equal(shouldIncludeRecord(record), false);
  });

  it('returns false for assistant with isMeta=true', () => {
    const record = { type: 'assistant', isMeta: true, usage: {} };
    assert.equal(shouldIncludeRecord(record), false);
  });

  it('returns false for assistant with isSidechain=true', () => {
    const record = { type: 'assistant', isSidechain: true, usage: {} };
    assert.equal(shouldIncludeRecord(record), false);
  });

  it('returns false for assistant without usage', () => {
    const record = { type: 'assistant' };
    assert.equal(shouldIncludeRecord(record), false);
  });

  it('returns false for assistant with non-object usage', () => {
    const record = { type: 'assistant', usage: 'invalid' };
    assert.equal(shouldIncludeRecord(record), false);
  });
});

describe('extractTokens', () => {
  it('returns correct values for normal usage', () => {
    const usage = {
      cache_read_input_tokens: 5000,
      cache_creation_input_tokens: 1000,
      input_tokens: 2000,
      output_tokens: 500,
    };

    const result = extractTokens(usage);
    assert.equal(result.cacheRead, 5000);
    assert.equal(result.cacheCreation, 1000);
    assert.equal(result.input, 2000);
    assert.equal(result.output, 500);
  });

  it('converts null cache fields to 0', () => {
    const usage = {
      cache_read_input_tokens: null,
      cache_creation_input_tokens: null,
      input_tokens: 100,
      output_tokens: 50,
    };

    const result = extractTokens(usage);
    assert.equal(result.cacheRead, 0);
    assert.equal(result.cacheCreation, 0);
    assert.equal(result.input, 100);
    assert.equal(result.output, 50);
  });

  it('handles all-null usage object', () => {
    const usage = {
      cache_read_input_tokens: null,
      cache_creation_input_tokens: null,
      input_tokens: null,
      output_tokens: null,
    };

    const result = extractTokens(usage);
    assert.equal(result.cacheRead, 0);
    assert.equal(result.cacheCreation, 0);
    assert.equal(result.input, 0);
    assert.equal(result.output, 0);
  });

  it('handles missing fields as 0', () => {
    const usage = {};

    const result = extractTokens(usage);
    assert.equal(result.cacheRead, 0);
    assert.equal(result.cacheCreation, 0);
    assert.equal(result.input, 0);
    assert.equal(result.output, 0);
  });
});
