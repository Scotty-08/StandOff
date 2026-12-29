import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../js/lang.js';
import { play, lineClear, distances, TURN_LIMIT, WALLS, W, H } from '../js/engine.js';
import { HOUSE } from '../js/bots.js';

test('the same seed replays the same match', () => {
  const [a, b] = [compile(HOUSE[4].code), compile(HOUSE[0].code)];
  assert.deepEqual(play(a, b, 9, true), play(a, b, 9, true));
});

test('matches follow the rules of the arena', () => {
  const books = HOUSE.map((h) => compile(h.code));
  for (const a of books) {
    for (const b of books) {
      const r = play(a, b, 3, true);
      assert.ok(r.turns <= TURN_LIMIT);
      for (const frame of r.frames) {
        const [p, q] = frame.fighters;
        assert.notDeepEqual([p.x, p.y], [q.x, q.y]);
        for (const x of frame.fighters) {
          assert.ok(x.x >= 0 && x.x < W && x.y >= 0 && x.y < H);
          assert.ok(!WALLS.some(([wx, wy]) => wx === x.x && wy === x.y));
          assert.ok(x.energy >= 0 && x.energy <= 10 && x.health >= 0 && x.health <= 100);
        }
      }
    }
  }
});

test('walls block shots and every open cell is reachable', () => {
  assert.equal(lineClear({ x: 0, y: 2 }, { x: 4, y: 2 }), false);
  assert.equal(lineClear({ x: 0, y: 4 }, { x: 10, y: 4 }), true);
  assert.equal(distances({ x: 0, y: 0 }).filter(Number.isFinite).length, W * H - WALLS.length);
});
