import { compile, ACTIONS } from './lang.js';
import { play, W, H, WALLS } from './engine.js';
import { HOUSE, STARTER } from './bots.js';
import { winRate, makeTuner } from './tournament.js';

const $ = (id) => document.getElementById(id);
const CELL = 60;
const ADD = [
  ['Dodge charged hits', 'when enemy_charged and dodge_ready and energy >= 3 do dodge'],
  ['Block strikes', 'when adjacent and enemy_last = strike do guard'],
  ['Charge from afar', 'when distance > 3 and energy >= 7 and not charged do charge'],
  ['Run when hurt', 'when health < 30 and distance < 3 do retreat'],
];

let frames = [];
let rules = [];
let source = '';
let index = 0;
let timer = null;
let result = null;
let match = 1;

const store = {
  get() { try { return localStorage.getItem('standoff'); } catch { return null; } },
  set(v) { try { localStorage.setItem('standoff', v); } catch { /* private browsing */ } },
};

function shared() {
  try {
    const hash = location.hash.match(/bot=([^&]+)/)?.[1];
    return hash ? new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(hash)), (c) => c.charCodeAt(0))).slice(0, 6000) : null;
  } catch { return null; }
}

function gutter(fired) {
  const count = $('code').value.split('\n').length;
  $('gutter').replaceChildren(...Array.from({ length: count }, (_, i) => {
    const s = document.createElement('span');
    s.textContent = i + 1;
    if (i + 1 === fired) s.className = 'fired';
    return s;
  }));
  $('gutter').scrollTop = $('code').scrollTop;
}

function check() {
  try {
    const out = compile($('code').value);
    $('error').textContent = '';
    return out;
  } catch (e) {
    $('error').textContent = e.message;
    return null;
  }
}

function fight() {
  const mine = check();
  if (!mine) return;
  rules = mine;
  source = $('code').value;
  result = play(mine, compile(HOUSE[$('foe').value].code), match++, true);
  frames = result.frames;
  $('scrub').max = frames.length - 1;
  show(0);
  run(true);
}

function run(on) {
  clearInterval(timer);
  timer = null;
  if (on) {
    if (index >= frames.length - 1) show(0);
    timer = setInterval(() => (index >= frames.length - 1 ? run(false) : show(index + 1)), Number($('speed').value));
  }
  $('playBtn').textContent = timer ? 'Pause' : 'Play';
}

function draw(frame) {
  const c = $('board').getContext('2d');
  c.clearRect(0, 0, W * CELL, H * CELL);
  c.strokeStyle = '#2d3d47';
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) c.strokeRect(x * CELL, y * CELL, CELL, CELL);
  c.fillStyle = '#5d7280';
  for (const [x, y] of WALLS) c.fillRect(x * CELL + 4, y * CELL + 4, CELL - 8, CELL - 8);
  const at = (p) => [p.x * CELL + CELL / 2, p.y * CELL + CELL / 2];
  for (const note of frame.notes) {
    if (!note.hit) continue;
    c.strokeStyle = note.who ? '#ff6b5e' : '#2ec4b6';
    c.lineWidth = note.hit === 'shoot' ? 4 : 12;
    c.beginPath();
    c.moveTo(...at(frame.fighters[note.who]));
    c.lineTo(...at(frame.fighters[1 - note.who]));
    c.stroke();
    c.lineWidth = 1;
  }
  frame.fighters.forEach((p, i) => {
    const [x, y] = at(p);
    const did = frame.choices?.[i].did;
    c.fillStyle = i ? '#ff6b5e' : '#2ec4b6';
    c.beginPath();
    if (i) c.rect(x - 19, y - 19, 38, 38); else c.arc(x, y, 21, 0, 7);
    c.fill();
    if (p.charged || did === 'guard' || did === 'dodge') {
      c.strokeStyle = p.charged ? '#ffe08a' : '#fff';
      c.lineWidth = 3;
      c.setLineDash(did === 'dodge' ? [5, 5] : []);
      c.beginPath();
      c.arc(x, y, 27, 0, 7);
      c.stroke();
      c.setLineDash([]);
      c.lineWidth = 1;
    }
    c.fillStyle = '#16222b';
    c.font = 'bold 15px sans-serif';
    c.textAlign = 'center';
    c.fillText(i ? 'BOT' : 'YOU', x, y + 5);
  });
}

function show(i) {
  index = Math.max(0, Math.min(frames.length - 1, i));
  const frame = frames[index];
  draw(frame);
  $('scrub').value = index;
  const names = ['You', HOUSE[$('foe').value].name];
  $('bars').innerHTML = frame.fighters.map((p, n) => `<div><b>${names[n]}</b> ${frame.choices ? frame.choices[n].did : ''}
    <div class="meter"><i style="width:${p.health}%;background:var(--${n ? 'foe' : 'you'})"></i></div>${p.health} health
    <div class="meter"><i style="width:${p.energy * 10}%;background:#e3a008"></i></div>${p.energy} energy</div>`).join('');
  const over = index === frames.length - 1;
  const verdict = result.winner === null ? 'Draw.' : result.winner === 0 ? 'You win!' : `${names[1]} wins.`;
  $('status').textContent = over ? `${verdict} ${result.turns} turns.`
    : `Turn ${frame.turn}. ${frame.notes.map((n) => `${names[n.who]}: ${n.text}`).join('. ')}`;
  explain(frame);
}

/** "Why did it do that?": every rule checked this turn, and the one that acted. */
function explain(frame) {
  const mine = frame.choices?.[0];
  gutter($('code').value === source ? mine?.line : null);
  if (!mine) { $('why').textContent = 'Press Step forward to see which rule your bot uses.'; return; }
  const rows = mine.tried.map((t) => {
    const rule = rules.find((r) => r.line === t.line);
    const div = document.createElement('div');
    const acted = t.line === mine.line;
    if (acted) div.className = 'fired';
    div.textContent = `${acted ? 'used' : t.hit ? 'set ' : 'no  '}  line ${t.line}: ${rule.text}`;
    return div;
  });
  const memory = Object.entries(frame.fighters[0].memory);
  if (memory.length) rows.push(Object.assign(document.createElement('div'), { textContent: `memory: ${memory.map(([k, v]) => `${k} = ${v}`).join(', ')}` }));
  $('why').replaceChildren(...rows);
}

const pause = () => new Promise((r) => setTimeout(r));

async function tournament() {
  const mine = check();
  if (!mine) return;
  $('tourney').disabled = true;
  const rows = [];
  let total = 0;
  for (const bot of HOUSE) {
    const r = winRate(mine, compile(bot.code), 20);
    total += r.rate;
    rows.push(`<tr><td>${bot.name}</td><td>${Math.round(r.rate * 100)}%</td><td>${r.margin >= 0 ? '+' : ''}${r.margin.toFixed(0)} health</td></tr>`);
    $('table').innerHTML = `<table><tr><th>Opponent</th><th>Your win rate</th><th>Average margin</th></tr>${rows.join('')}</table>`;
    await pause();
  }
  $('table').insertAdjacentHTML('beforeend', `<p><b>Overall: ${Math.round((total / HOUSE.length) * 100)}%</b></p>`);
  $('tourney').disabled = false;
}

async function tune() {
  if (!check()) return;
  const original = $('code').value;
  const tuner = makeTuner(original, HOUSE.map((h) => h.code));
  if (!tuner.count) { $('tuneOut').textContent = 'Your rules have no numbers to tune. Add one, such as energy >= 3.'; return; }
  $('tune').disabled = true;
  let last;
  for (let i = 1; i <= 150; i++) {
    last = tuner.step();
    if (i % 5 === 0) {
      $('tuneOut').textContent = `Try ${i} of 150: win rate ${Math.round(last.start * 100)}% to ${Math.round(last.rate * 100)}%`;
      await pause();
    }
  }
  if ($('code').value !== original) $('tuneOut').textContent += '. You edited your rules, so I left them alone.';
  else if (last.code !== original) { $('code').value = last.code; store.set(last.code); gutter(); $('tuneOut').textContent += '. Your rules are updated.'; }
  else $('tuneOut').textContent += '. No better numbers found.';
  $('tune').disabled = false;
}

$('quick').append(...ADD.map(([label, line]) => {
  const b = document.createElement('button');
  b.textContent = `+ ${label}`;
  b.addEventListener('click', () => {
    if (!$('code').value.includes(line)) $('code').value = `${line}\n${$('code').value}`;
    store.set($('code').value);
    fight();
  });
  return b;
}));
$('foe').append(...HOUSE.map((h, i) => new Option(h.name, i)));
$('code').value = shared() || store.get() || STARTER;
$('blurb').textContent = HOUSE[0].blurb;
$('code').addEventListener('input', () => { store.set($('code').value); check(); gutter(); });
$('code').addEventListener('scroll', () => { $('gutter').scrollTop = $('code').scrollTop; });
$('foe').addEventListener('change', () => { $('blurb').textContent = HOUSE[$('foe').value].blurb; fight(); });
$('fight').addEventListener('click', fight);
$('playBtn').addEventListener('click', () => run(!timer));
$('next').addEventListener('click', () => { run(false); show(index + 1); });
$('back').addEventListener('click', () => { run(false); show(index - 1); });
$('scrub').addEventListener('input', (e) => { run(false); show(Number(e.target.value)); });
$('speed').addEventListener('change', () => { if (timer) run(true); });
$('tourney').addEventListener('click', tournament);
$('tune').addEventListener('click', tune);
$('share').addEventListener('click', async () => {
  const bytes = new TextEncoder().encode($('code').value);
  location.hash = `bot=${encodeURIComponent(btoa(String.fromCharCode(...bytes)))}`;
  try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Link copied'; }
  catch { $('share').textContent = 'Copy the address bar'; }
});

gutter();
fight();
run(false);
