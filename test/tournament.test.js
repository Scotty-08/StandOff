import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../js/lang.js';
import { play } from '../js/engine.js';
import { HOUSE, STARTER } from '../js/bots.js';
import { winRate, makeTuner } from '../js/tournament.js';

test('the starter bot can be improved on, so there is something to play for', () => {
  const starter = compile(STARTER);
  assert.ok(winRate(starter, compile(HOUSE[4].code)).rate < 0.9);
});

test('the auto-tuner never makes a bot worse', () => {
  const tuner = makeTuner(HOUSE[1].code, HOUSE.map((h) => h.code));
  let last;
  for (let i = 0; i < 30; i++) last = tuner.step();
  assert.ok(last.rate >= last.start - 0.04);
  compile(last.code);
});
