import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, decide, RuleError } from '../js/lang.js';

const run = (code, senses = {}, memory = {}) => decide(compile(code), { senses, memory, random: () => 0.5 });

test('the first true rule wins', () => {
  assert.equal(run('when energy > 5 do shoot\nwhen energy > 1 do strike\notherwise do rest', { energy: 3 }).action, 'strike');
});

test('operators bind in the usual order', () => {
  assert.equal(run('when 2 + 3 * 4 = 14 and not 1 > 2 or 1 = 2 do guard\notherwise do rest').action, 'guard');
});

test('memory lasts between turns', () => {
  const memory = {};
  const rules = compile('set n = n + 1\nwhen n >= 3 do charge\notherwise do rest');
  const out = [1, 2, 3].map(() => decide(rules, { senses: {}, memory }).action);
  assert.deepEqual(out, ['rest', 'rest', 'charge']);
});

test('mistakes are reported with their line number', () => {
  for (const bad of ['otherwise do fly', 'when mana > 1 do rest', 'when (energy > 1 do rest', 'dance', 'when energy do rest now', 'otherwise do rest $', '']) {
    assert.throws(() => compile(bad), RuleError, bad);
  }
  assert.throws(() => compile('otherwise do rest\nwhen do rest'), /Line 2/);
});

test('rulebooks cannot reach JavaScript', () => {
  for (const bad of ['when constructor do rest', 'when __proto__ do rest', 'when process do rest']) {
    assert.throws(() => compile(bad), RuleError);
  }
});
