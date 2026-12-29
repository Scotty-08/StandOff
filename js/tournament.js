// Fair testing: every matchup is played from both sides over many seeds.
import { compile } from './lang.js';
import { play } from './engine.js';
import { makeRng } from './engine.js';

/** Win rate (a draw counts half) of one rulebook against another. */
export function winRate(a, b, matches = 20, seed = 1) {
  let score = 0;
  let margin = 0;
  for (let i = 0; i < matches; i++) {
    const side = i % 2;
    const r = side ? play(b, a, seed + i) : play(a, b, seed + i);
    score += r.winner === null ? 0.5 : r.winner === side ? 1 : 0;
    margin += r.health[side] - r.health[1 - side];
  }
  return { rate: score / matches, margin: margin / matches };
}

/** Overall strength against a list of opponents. Health margin breaks ties. */
export function fitness(rules, opponents, matches = 6) {
  const results = opponents.map((o) => winRate(rules, o, matches));
  const rate = results.reduce((s, r) => s + r.rate, 0) / results.length;
  const margin = results.reduce((s, r) => s + r.margin, 0) / results.length;
  return { rate, value: rate + margin / 1000 };
}

/**
 * Auto-tuner: hill climbing over the numbers in a rulebook. Change one number,
 * replay the tournament, and keep the change only if the bot does better.
 */
export function makeTuner(source, opponentSources, seed = 7) {
  const rng = makeRng(seed);
  const opponents = opponentSources.map(compile);
  const numbers = (code) => [...code.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g)]
    .filter((m) => !code.slice(code.lastIndexOf('\n', m.index) + 1, m.index).includes('#'));
  let best = source;
  let score = fitness(compile(source), opponents);
  const start = score.rate;
  return {
    count: numbers(source).length,
    step() {
      const found = numbers(best);
      if (!found.length) return { code: best, rate: score.rate, start, changed: false };
      const m = found[Math.floor(rng() * found.length)];
      const old = Number(m[0]);
      const delta = old < 1 ? (rng() - 0.5) * 0.3 : (rng() < 0.5 ? -1 : 1) * Math.max(1, Math.round(old * 0.25 * rng()));
      const next = Math.max(0, old < 1 ? Math.round((old + delta) * 100) / 100 : old + delta);
      const code = best.slice(0, m.index) + next + best.slice(m.index + m[0].length);
      const trial = fitness(compile(code), opponents);
      const changed = trial.value > score.value;
      if (changed) { best = code; score = trial; }
      return { code: best, rate: score.rate, start, changed };
    },
  };
}
