// Rulebook: a tiny language for fighters. Text -> tokens -> syntax tree ->
// functions. Rules are checked top to bottom; the first true `when` acts.
//
//   when adjacent and energy >= 2 do strike
//   set fear = fear + 1                      # memory that lasts between turns
//   otherwise do advance

export const ACTIONS = ['advance', 'retreat', 'align', 'cover', 'strike', 'shoot', 'charge', 'guard', 'dodge', 'rest'];
export const SENSES = ['distance', 'health', 'energy', 'enemy_health', 'enemy_energy', 'turn', 'adjacent', 'aligned', 'charged', 'enemy_charged', 'dodge_ready', 'enemy_last'];
const FUNCTIONS = { min: Math.min, max: Math.max, abs: Math.abs, random: null };

export class RuleError extends Error {
  constructor(line, message) { super(`Line ${line}: ${message}`); this.line = line; }
}

function lex(text, line) {
  const tokens = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(<=|>=|!=|==|[-+*/()<>=,])|(#.*)|(\S))/y;
  let m;
  while (re.lastIndex < text.length && (m = re.exec(text))) {
    if (m[1]) tokens.push({ t: 'num', v: Number(m[1]) });
    else if (m[2]) tokens.push({ t: 'word', v: m[2].toLowerCase() });
    else if (m[3]) tokens.push({ t: 'sym', v: m[3] === '==' ? '=' : m[3] });
    else if (m[5]) throw new RuleError(line, `I don't understand "${m[5]}"`);
  }
  return tokens;
}

const BINDING = { or: 1, and: 2, '=': 4, '!=': 4, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6 };

/** Pratt parser: each operator has a strength, and stronger ones bind first. */
function parseExpr(p, min = 0) {
  const tok = p.next();
  let left;
  if (!tok) p.fail('something is missing at the end of the line');
  if (tok.t === 'num') left = { k: 'num', v: tok.v };
  else if (tok.v === '(') { left = parseExpr(p); p.expect(')'); }
  else if (tok.v === '-') left = { k: 'neg', e: parseExpr(p, 7) };
  else if (tok.v === 'not') left = { k: 'not', e: parseExpr(p, 3) };
  else if (tok.v in FUNCTIONS && p.peek()?.v === '(') {
    p.next();
    const args = [];
    while (p.peek()?.v !== ')') { args.push(parseExpr(p)); if (p.peek()?.v !== ',') break; p.next(); }
    p.expect(')');
    const want = tok.v === 'random' ? args.length === 0 : tok.v === 'abs' ? args.length === 1 : args.length >= 2;
    if (!want) p.fail(`${tok.v}() has the wrong number of values`);
    left = { k: 'call', fn: tok.v, args };
  } else if (tok.t === 'word') {
    if (ACTIONS.includes(tok.v)) left = { k: 'num', v: tok.v };
    else if (SENSES.includes(tok.v)) left = { k: 'sense', name: tok.v };
    else if (p.memory.has(tok.v)) left = { k: 'mem', name: tok.v };
    else p.fail(`there is no sense or memory called "${tok.v}"`);
  } else p.fail(`"${tok.v}" is not expected here`);

  for (let op = p.peek()?.v; BINDING[op] > min; op = p.peek()?.v) {
    p.next();
    left = { k: 'bin', op, l: left, r: parseExpr(p, BINDING[op]) };
  }
  return left;
}

const OPS = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b === 0 ? 0 : a / b),
  '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b,
  '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
};

function build(e) {
  switch (e.k) {
    case 'num': return () => e.v;
    case 'sense': return (c) => c.senses[e.name];
    case 'mem': return (c) => c.memory[e.name] ?? 0;
    case 'neg': { const f = build(e.e); return (c) => -f(c); }
    case 'not': { const f = build(e.e); return (c) => !f(c); }
    case 'call': {
      const args = e.args.map(build);
      return e.fn === 'random' ? (c) => c.random() : (c) => FUNCTIONS[e.fn](...args.map((a) => a(c)));
    }
    default: {
      const l = build(e.l);
      const r = build(e.r);
      if (e.op === 'and') return (c) => Boolean(l(c) && r(c));
      if (e.op === 'or') return (c) => Boolean(l(c) || r(c));
      const op = OPS[e.op];
      return (c) => op(l(c), r(c));
    }
  }
}

export function compile(source) {
  const lines = source.split('\n').map((text, i) => ({ text, n: i + 1 }));
  if (source.length > 6000) throw new RuleError(1, 'the rulebook is too long');
  // Memory names are collected first so a rule may read one that is set later.
  const memory = new Set();
  for (const { text } of lines) {
    const m = text.replace(/#.*/, '').match(/\bset\s+([A-Za-z_]\w*)/i);
    if (m) memory.add(m[1].toLowerCase());
  }
  const rules = [];
  for (const { text, n } of lines) {
    const tokens = lex(text, n);
    if (!tokens.length) continue;
    let i = 0;
    const fail = (message) => { throw new RuleError(n, message); };
    const p = {
      memory, fail,
      peek: () => tokens[i],
      next: () => tokens[i++],
      expect: (v) => { if (tokens[i++]?.v !== v) fail(`expected "${v}"`); },
    };
    const rule = { line: n, text: text.replace(/#.*/, '').trim(), when: null, action: null, set: null };
    const first = p.next().v;
    if (first === 'when') rule.when = build(parseExpr(p));
    else if (first !== 'otherwise' && first !== 'set') fail('a rule starts with "when", "set" or "otherwise"');
    const verb = first === 'set' ? 'set' : p.next()?.v;
    if (verb === 'do') {
      rule.action = p.next()?.v;
      if (!ACTIONS.includes(rule.action)) fail(`"${rule.action ?? ''}" is not an action. Try ${ACTIONS.join(', ')}`);
    } else if (verb === 'set') {
      const name = p.next();
      if (name?.t !== 'word' || SENSES.includes(name.v) || ACTIONS.includes(name.v)) fail('choose a new name for the memory');
      p.expect('=');
      rule.set = { name: name.v, value: build(parseExpr(p)) };
    } else fail('expected "do" or "set" after the condition');
    if (p.peek()) fail(`"${p.peek().v}" is left over at the end`);
    rules.push(rule);
  }
  if (!rules.some((r) => r.action)) throw new RuleError(1, 'add at least one rule with "do"');
  return rules;
}

/** Runs the rulebook once. Returns the chosen action and which rules were tried. */
export function decide(rules, context) {
  const tried = [];
  for (const rule of rules) {
    const hit = !rule.when || Boolean(rule.when(context));
    tried.push({ line: rule.line, hit });
    if (!hit) continue;
    if (rule.set) {
      const v = rule.set.value(context);
      context.memory[rule.set.name] = Number.isFinite(v) || typeof v !== 'number' ? v : 0;
    } else return { action: rule.action, line: rule.line, tried };
  }
  return { action: 'rest', line: null, tried };
}
