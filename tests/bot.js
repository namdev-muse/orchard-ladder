// The Orchard Ladder v0.4.0 — bot harness: exact A* solver certifies
// par per orchard; seeded random bot clears ~0%; one-strategy
// bots (always-pick-nearest, never-unload-early, no-input) fail.
import {
  LEVELS, createState, applyAction, legalActions, adjacent, levelByN,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// ---- exact A* solver (tests only): shortest winning line ----
// Admissible heuristic: picks + unloads + travel still owed.
// Clean-pick prune (M4): a bruise pick is dominated by waiting
// the same move (crate lighter, fruit retained, timing equal),
// so an optimal clean line always exists; pruning bruise picks
// keeps XII tractable with the three-move gold window. Parent
// pointers instead of path copies; f capped at the budget.
function stateKey(s) {
  return [s.pos.x, s.pos.y, s.moves, s.deliveredRipe,
    s.crate.length, s.crate.filter((c) => c.ripe).length,
    s.trees.map((t) => t.join('.')).join('|')].join(';');
}
function heuristic(level, s) {
  const crateRipe = s.crate.filter((c) => c.ripe).length;
  const need = Math.max(0, level.quota - s.deliveredRipe - crateRipe);
  const unloads = Math.ceil((level.quota - s.deliveredRipe) / level.crateCap);
  const distCart = Math.max(0,
    Math.abs(s.pos.x - level.cart.x) + Math.abs(s.pos.y - level.cart.y) - 1);
  let travel = distCart;
  if (need > 0) {
    travel = Infinity;
    level.trees.forEach((tree, ti) => {
      if (!s.trees[ti].length) return;
      const d1 = Math.max(0, Math.abs(s.pos.x - tree.x) + Math.abs(s.pos.y - tree.y) - 1);
      const d2 = Math.max(0,
        Math.abs(tree.x - level.cart.x) + Math.abs(tree.y - level.cart.y) - 2);
      travel = Math.min(travel, d1 + d2);
    });
    if (!isFinite(travel)) travel = distCart;
  }
  let bound = need + unloads + travel;
  if (need > 0) {
    // Ripeness bound: the need-th future gold pick cannot start
    // before the need-th earliest remaining ripeAt, and a final
    // unload must still follow it.
    const ripeAts = [];
    level.trees.forEach((tree, ti) => {
      for (const idx of s.trees[ti]) {
        const a = tree.apples[idx];
        if (s.moves - a.ripeAt < 3) ripeAts.push(a.ripeAt);
      }
    });
    ripeAts.sort((a, b) => a - b);
    if (ripeAts.length >= need) {
      bound = Math.max(bound, ripeAts[need - 1] + 2 - s.moves);
    }
  }
  return bound;
}
function solve(level, rulesOverride, cap = level.budget) {
  const start = createState(level.n);
  const heap = [{ s: start, parent: null, action: null, f: heuristic(level, start) }];
  const best = new Map([[stateKey(start), 0]]);
  const push = (n) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= heap[i].f) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const node = pop();
    const s = node.s;
    if (s.moves > (best.get(stateKey(s)) ?? Infinity)) continue;
    for (const a of legalActions(s, rulesOverride)) {
      const r = applyAction(s, a, rulesOverride);
      if (!r.ok) continue;
      if (a.type === 'pick' && !r.event.ripe) continue; // clean-pick prune
      if (r.state.status === 'won') {
        const path = [];
        let cur = { parent: node, action: a };
        while (cur && cur.action) { path.unshift(cur.action); cur = cur.parent; }
        return { moves: r.state.moves, path };
      }
      if (r.state.status !== 'playing' || r.state.moves > cap) continue;
      const f = r.state.moves + heuristic(level, r.state);
      if (f > cap) continue;
      const k = stateKey(r.state);
      if (r.state.moves >= (best.get(k) ?? Infinity)) continue;
      best.set(k, r.state.moves);
      push({ s: r.state, parent: node, action: a, f });
    }
  }
  return null;
}

const solutions = {};
for (const level of LEVELS) {
  const sol = solve(level);
  solutions[level.n] = sol;
  check(`orchard ${level.n} A* solver wins`, !!sol);
  check(`orchard ${level.n} solver par certifies ${level.par}`,
    sol && sol.moves === level.par, sol && sol.moves);
  check(`orchard ${level.n} par inside budget with slack`,
    level.par < level.budget && level.budget - level.par >= 5);
  // Replay the solver line through the sim.
  let s = createState(level.n);
  for (const a of sol.path) s = applyAction(s, a).state;
  check(`orchard ${level.n} solver line replays to rank S`,
    s.status === 'won' && s.rank === 'S' && s.deliveredBruised === 0);
}

// ---- ablation: rules-off pars strictly easier VII-XII (M4) ----
for (const level of LEVELS.slice(6)) {
  const off = solve(level, {}, level.par - 1);
  check(`orchard ${level.n} ablation: rules-off wins under par ${level.par}`,
    !!off && off.moves < level.par, off && off.moves);
  if (off) console.log(`  orchard ${level.n} rules-off par <= ${off.moves} vs rules-on ${level.par}`);
}

// ---- seeded random bot ----
function mulberry(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
for (const level of LEVELS) {
  const rnd = mulberry(4242 + level.n);
  let clears = 0;
  const trials = 4000;
  for (let i = 0; i < trials; i++) {
    let s = createState(level.n);
    let guard = 0;
    while (s.status === 'playing' && guard++ < 200) {
      const acts = legalActions(s);
      s = applyAction(s, acts[Math.floor(rnd() * acts.length)]).state;
    }
    if (s.status === 'won') clears++;
  }
  const pct = (clears / trials) * 100;
  console.log(`  orchard ${level.n} random bot clear ${pct.toFixed(2)}% (${clears}/${trials})`);
  check(`orchard ${level.n} random bot clears ~0%`, pct < 0.5, pct);
}

// ---- one-strategy bots ----
// Shared walker: BFS step toward a goal cell, avoiding trees/cart.
function stepToward(level, s, goal) {
  const blocked = (x, y) => x < 0 || y < 0 || x >= level.w || y >= level.h ||
    level.trees.some((t) => t.x === x && t.y === y) ||
    (level.cart.x === x && level.cart.y === y);
  const queue = [{ x: s.pos.x, y: s.pos.y, first: null }];
  const seen = new Set([`${s.pos.x},${s.pos.y}`]);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === goal.x && cur.y === goal.y) return cur.first;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (blocked(nx, ny) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny, first: cur.first || { type: 'move', dx, dy } });
    }
  }
  return null;
}
function besideGoals(level, cell) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: cell.x + dx, y: cell.y + dy }))
    .filter((g) => g.x >= 0 && g.y >= 0 && g.x < level.w && g.y < level.h &&
      !level.trees.some((t) => t.x === g.x && t.y === g.y) &&
      !(level.cart.x === g.x && level.cart.y === g.y));
}
function goBeside(level, s, cell) {
  if (adjacent(s.pos, cell)) return null;
  const goals = besideGoals(level, cell)
    .sort((a, b) => (Math.abs(a.x - s.pos.x) + Math.abs(a.y - s.pos.y)) -
      (Math.abs(b.x - s.pos.x) + Math.abs(b.y - s.pos.y)));
  for (const g of goals) {
    const step = stepToward(level, s, g);
    if (step) return step;
  }
  return { type: 'wait' };
}

// Always pick the nearest tree with fruit, whatever its colour;
// unload only when the crate is full.
function alwaysPickNearest(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    let action;
    if (s.crate.length >= level.crateCap) {
      action = adjacent(s.pos, level.cart) ? { type: 'unload' } : goBeside(level, s, level.cart);
    } else {
      const withFruit = level.trees
        .map((t, ti) => ({ t, ti, d: Math.abs(t.x - s.pos.x) + Math.abs(t.y - s.pos.y) }))
        .filter(({ ti }) => s.trees[ti].length)
        .sort((a, b) => a.d - b.d);
      if (!withFruit.length) {
        action = adjacent(s.pos, level.cart) && s.crate.length
          ? { type: 'unload' } : goBeside(level, s, level.cart);
      } else if (adjacent(s.pos, withFruit[0].t)) {
        action = { type: 'pick', tree: withFruit[0].ti };
      } else {
        action = goBeside(level, s, withFruit[0].t);
      }
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}

// Never unload early: waits for gold, but only ever unloads a
// full crate — a partial final load never reaches the cart.
function neverUnloadEarly(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    let action;
    if (s.crate.length >= level.crateCap) {
      action = adjacent(s.pos, level.cart) ? { type: 'unload' } : goBeside(level, s, level.cart);
    } else {
      // Head for a tree holding a currently-ripe apple; else wait.
      const ripeTrees = level.trees
        .map((t, ti) => ({ t, ti }))
        .filter(({ ti }) => s.trees[ti].some((idx) => {
          const d = s.moves - level.trees[ti].apples[idx].ripeAt;
          return d >= 0 && d < 2;
        }));
      if (!ripeTrees.length) action = { type: 'wait' };
      else if (adjacent(s.pos, ripeTrees[0].t)) action = { type: 'pick', tree: ripeTrees[0].ti };
      else action = goBeside(level, s, ripeTrees[0].t);
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}

for (const level of LEVELS) {
  const greedy = alwaysPickNearest(level);
  check(`orchard ${level.n} always-pick-nearest bot fails`,
    greedy.status !== 'won', `${greedy.status}/${greedy.lostReason} moves=${greedy.moves}`);
  const noInput = (() => {
    let s = createState(level.n);
    let guard = 0;
    while (s.status === 'playing' && guard++ < 300) s = applyAction(s, { type: 'wait' }).state;
    return s;
  })();
  check(`orchard ${level.n} no-input bot fails`, noInput.status === 'lost');
}
for (const level of LEVELS.slice(1).filter((l) => l.quota % l.crateCap !== 0)) {
  const stubborn = neverUnloadEarly(level);
  check(`orchard ${level.n} never-unload-early bot fails (quota not a crate multiple)`,
    stubborn.status !== 'won', `${stubborn.status}/${stubborn.lostReason} moves=${stubborn.moves}`);
}
const stubborn1 = neverUnloadEarly(levelByN(1));
console.log(`  orchard 1 never-unload-early: ${stubborn1.status} in ${stubborn1.moves} moves ` +
  '(quota 3 = one full crate; teaching orchard may legitimately clear)');

// Identity-blind greedy: nearest ripe tree, unload when full or
// when the crate covers the quota. No regard for height, wasps
// or gust timing — must lose VII-XII where the systems bind.
function greedyGold(level) {
  let s = createState(level.n);
  let guard = 0;
  while (s.status === 'playing' && guard++ < 300) {
    const crateRipe = s.crate.filter((c) => c.ripe).length;
    let action;
    if (s.crate.length >= level.crateCap || s.deliveredRipe + crateRipe >= level.quota) {
      action = adjacent(s.pos, level.cart) && s.crate.length
        ? { type: 'unload' } : goBeside(level, s, level.cart);
    } else {
      const ripeTrees = level.trees
        .map((t, ti) => ({ t, ti, d: Math.abs(t.x - s.pos.x) + Math.abs(t.y - s.pos.y) }))
        .filter(({ ti }) => s.trees[ti].some((idx) => {
          const d = s.moves - level.trees[ti].apples[idx].ripeAt;
          return d >= 0 && d < 3;
        }))
        .sort((a, b) => a.d - b.d);
      if (!ripeTrees.length) action = { type: 'wait' };
      else if (adjacent(s.pos, ripeTrees[0].t)) action = { type: 'pick', tree: ripeTrees[0].ti };
      else action = goBeside(level, s, ripeTrees[0].t);
    }
    const r = applyAction(s, action || { type: 'wait' });
    s = r.ok ? r.state : applyAction(s, { type: 'wait' }).state;
  }
  return s;
}
for (const level of LEVELS.slice(6)) {
  const greedy = greedyGold(level);
  check(`orchard ${level.n} identity-blind greedy-gold bot fails`,
    greedy.status !== 'won', `${greedy.status}/${greedy.lostReason} moves=${greedy.moves} delivered=${greedy.deliveredRipe}/${level.quota}`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
