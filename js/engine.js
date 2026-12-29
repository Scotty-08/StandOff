// The game. Both fighters choose from the same picture of the world, then their
// choices resolve together: stances, then movement, then attacks. The same
// rulebooks and seed always produce the same match, so replays are exact.
import { decide } from './lang.js';

export const W = 11;
export const H = 9;
export const TURN_LIMIT = 120;
export const WALLS = [[3, 2], [3, 6], [7, 2], [7, 6], [5, 3], [5, 5]];
const WALL = new Set(WALLS.map(([x, y]) => y * W + x));
const COST = { strike: 2, shoot: 3, charge: 2, guard: 1, dodge: 3 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RANGE = 5;

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !WALL.has(y * W + x);
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function lineClear(a, b) {
  if (a.x !== b.x && a.y !== b.y) return false;
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  for (let x = a.x + dx, y = a.y + dy; x !== b.x || y !== b.y; x += dx, y += dy) if (!open(x, y)) return false;
  return true;
}
const canShoot = (a, b) => manhattan(a, b) <= RANGE && lineClear(a, b);

/** Breadth-first search: walking distance from a cell to every other cell. */
export function distances(from) {
  const d = new Array(W * H).fill(Infinity);
  d[from.y * W + from.x] = 0;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (open(nx, ny) && d[ny * W + nx] === Infinity) {
        d[ny * W + nx] = d[y * W + x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return d;
}

/** The neighbouring cell with the best (lowest) score, or stay put. */
function stepTo(me, foe, score) {
  let best = { x: me.x, y: me.y };
  let bestScore = score(best);
  for (const [dx, dy] of DIRS) {
    const c = { x: me.x + dx, y: me.y + dy };
    if (!open(c.x, c.y) || (c.x === foe.x && c.y === foe.y)) continue;
    const s = score(c);
    if (s < bestScore) { best = c; bestScore = s; }
  }
  return best;
}

function destination(action, me, foe) {
  const from = distances(foe);
  const walk = (c) => from[c.y * W + c.x];
  if (action === 'advance') return manhattan(me, foe) === 1 ? me : stepTo(me, foe, walk);
  if (action === 'retreat') return stepTo(me, foe, (c) => -walk(c) * 10 + Math.abs(c.x - 5) + Math.abs(c.y - 4));
  // align: head for the nearest cell that has a shot. cover: nearest cell the enemy cannot shoot.
  const want = action === 'align' ? (c) => canShoot(c, foe) && manhattan(c, foe) > 1 : (c) => !lineClear(c, foe);
  const goals = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (open(x, y) && want({ x, y })) goals.push(distances({ x, y }));
  return stepTo(me, foe, (c) => Math.min(Infinity, ...goals.map((g) => g[c.y * W + c.x])));
}

function senses(me, foe, turn) {
  return {
    distance: manhattan(me, foe), health: me.health, energy: me.energy,
    enemy_health: foe.health, enemy_energy: foe.energy, turn,
    adjacent: manhattan(me, foe) === 1, aligned: canShoot(me, foe),
    charged: me.charged, enemy_charged: foe.charged, dodge_ready: me.cooldown === 0,
    enemy_last: foe.last,
  };
}

const spawn = (x, y) => ({ x, y, health: 100, energy: 5, charged: false, cooldown: 0, last: 'rest', memory: {} });

/** Plays a full match. `record` keeps every turn for the replay. */
export function play(rulesA, rulesB, seed = 1, record = false) {
  const rng = makeRng(seed);
  // The seed also picks the starting rows, mirrored so neither side is favoured.
  const row = Math.floor(rng() * H);
  const f = [spawn(0, row), spawn(W - 1, H - 1 - row)];
  const books = [rulesA, rulesB];
  const frames = [];
  const snapshot = (turn, choices, notes) => frames.push({
    turn, notes, choices,
    fighters: f.map((p) => ({ x: p.x, y: p.y, health: p.health, energy: p.energy, charged: p.charged, memory: { ...p.memory } })),
  });
  if (record) snapshot(0, null, []);
  let turn = 0;
  while (turn < TURN_LIMIT && f[0].health > 0 && f[1].health > 0) {
    turn++;
    const notes = [];
    const choices = f.map((me, i) => decide(books[i], { senses: senses(me, f[1 - i], turn), memory: me.memory, random: rng }));
    const acts = choices.map((c, i) => {
      const me = f[i];
      let action = c.action;
      if ((COST[action] || 0) > me.energy) { notes.push({ who: i, text: `not enough energy to ${action}` }); action = 'rest'; }
      else if (action === 'dodge' && me.cooldown) { notes.push({ who: i, text: 'dodge is not ready' }); action = 'rest'; }
      me.energy = Math.min(10, me.energy - (COST[action] || 0) + (action === 'rest' ? 3 : 1));
      me.cooldown = Math.max(0, me.cooldown - 1);
      if (action === 'dodge') me.cooldown = 3;
      me.last = action;
      return action;
    });

    // movement, all at once
    const goal = acts.map((a, i) => {
      const me = f[i];
      const foe = f[1 - i];
      if (a === 'advance' || a === 'retreat' || a === 'align' || a === 'cover') return destination(a, me, foe);
      if (a === 'dodge') return stepTo(me, foe, (c) => (c.x === me.x && c.y === me.y ? 100 : lineClear(c, foe) ? 10 : 0) - manhattan(c, foe));
      return me;
    });
    const clash = goal[0].x === goal[1].x && goal[0].y === goal[1].y;
    if (!clash) goal.forEach((g, i) => { f[i].x = g.x; f[i].y = g.y; });

    // attacks, all at once
    const damage = [0, 0];
    acts.forEach((a, i) => {
      const me = f[i];
      const foe = f[1 - i];
      if (a === 'charge') me.charged = true;
      if (a !== 'strike' && a !== 'shoot') return;
      const inReach = a === 'strike' ? manhattan(me, foe) === 1 : canShoot(me, foe);
      let amount = a === 'strike' ? 14 : 9;
      if (me.charged) amount = Math.round(amount * 1.6);
      me.charged = false;
      if (!inReach) return notes.push({ who: i, text: `${a} missed: out of reach` });
      if (acts[1 - i] === 'dodge') return notes.push({ who: i, text: `${a} dodged` });
      if (acts[1 - i] === 'guard') amount = Math.round(amount * 0.35);
      damage[1 - i] += amount;
      notes.push({ who: i, text: `${a} hit for ${amount}`, hit: a });
    });
    f.forEach((p, i) => { p.health = Math.max(0, p.health - damage[i]); });
    if (record) snapshot(turn, choices.map((c, i) => ({ ...c, did: acts[i] })), notes);
  }
  const winner = f[0].health === f[1].health ? null : f[0].health > f[1].health ? 0 : 1;
  return { winner, turns: turn, health: [f[0].health, f[1].health], frames };
}
