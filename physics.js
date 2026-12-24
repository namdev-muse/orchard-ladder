// The Orchard Ladder v0.2.0 — pure deterministic sim.
// No DOM, no randomness: keeper movement, ripening, picking,
// crate/cart verdicts and ranks live here; the browser only
// animates them.
export const VERSION = '0.2.0';

// The keeper walks a discrete orchard grid. Every action — step,
// pick, unload, wait — costs one move, and every apple ripens
// one step per move: green -> blush -> ripe gold -> overripe.
// An apple is ripe gold for the two moves starting at its
// ripeAt; blush warns for the two moves before, overripe after.
// Picking ripe scores; picking green, blush or overripe bruises
// the fruit. Fill the crate, carry it back to the cart, unload.
// Meet the ripe quota before the move budget (dusk) runs out,
// with no more bruised fruit delivered than the orchard allows.
// S/A/B rank against solver par. Restart is free.
//
// Depth systems, defined + ablation-tested here but SEALED in
// the UI at M1 (shown as "?" chips; taught VII/VIII/IX,
// combined X-XII in the twelve-orchard plan). Apple/tree data
// already carries the fields; they do not bind until unsealed:
//   crateWeight — a heavy crate (cap-1 or more aboard) cannot
//                 climb for a high apple (apple.height 'high').
//   wasp        — a wasp patrols deterministic cells; while it
//                 hovers beside the keeper, picking is blocked.
//   wind        — every gustEvery moves a gust shakes every
//                 overripe apple down (it is lost).
// Ripeness is visible state, never the move sequence. Par is a
// count, certified by the BFS solver in tests/bot.js.

const A = (ripeAt, height = 'low') => ({ ripeAt, height });
const T = (x, y, apples) => ({ x, y, apples });

export const STAGES = ['green', 'blush', 'ripe', 'overripe'];

// Ripeness stage index 0..3 of an apple at elapsed move t.
export function stageAt(apple, t) {
  const d = t - apple.ripeAt;
  if (d < -2) return 0;
  if (d < 0) return 1;
  if (d < 2) return 2;
  return 3;
}

export const LEVELS = [
  {
    n: 1, name: 'The First Rows', place: 'By the Cart Track',
    w: 5, h: 4, cart: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    trees: [
      T(2, 1, [A(2), A(11, 'high')]),
      T(4, 1, [A(5), A(14)]),
      T(3, 3, [A(7), A(16, 'high')]),
    ],
    quota: 3, crateCap: 3, maxBruised: 1,
    par: 11, budget: 17,
    wasps: [{ path: [[4, 3], [4, 2], [3, 2], [4, 2]] }],
    gustEvery: 6,
    hint: 'Walk with WASD or arrows. Stand beside a tree and press Space to pick — gold is ripe, blush means wait a move or two.',
    sky: [0x7fb2d9, 0xf6d9a0], fog: 0xe8cf9e, sun: 0xffdf9e, ground: 0x7fa653,
    sunAt: [8, 10],
  },
  {
    n: 2, name: 'The Blush Rows', place: 'Under the Ladder Tree',
    w: 6, h: 5, cart: { x: 0, y: 4 }, start: { x: 1, y: 4 },
    trees: [
      T(1, 1, [A(2), A(17, 'high')]),
      T(3, 1, [A(5), A(20)]),
      T(5, 1, [A(9, 'high'), A(23)]),
      T(2, 3, [A(12), A(26)]),
      T(4, 3, [A(7), A(29, 'high')]),
    ],
    quota: 4, crateCap: 3, maxBruised: 1,
    par: 16, budget: 22,
    wasps: [{ path: [[5, 4], [5, 3], [5, 2], [4, 2], [5, 2], [5, 3]] }],
    gustEvery: 6,
    hint: 'The crate holds three and the quota is four — one trip to the cart will not do. Plan the return while fruit blushes.',
    sky: [0x74a8d4, 0xf3cf92], fog: 0xe2c48e, sun: 0xffd68e, ground: 0x77a04e,
    sunAt: [7, 8.5],
  },
  {
    n: 3, name: "The Keeper's Round", place: 'The Far Wall Rows',
    w: 7, h: 5, cart: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    trees: [
      T(2, 0, [A(3), A(17, 'high')]),
      T(4, 0, [A(6, 'high'), A(20)]),
      T(6, 1, [A(9), A(23)]),
      T(3, 2, [A(12), A(26, 'high')]),
      T(5, 3, [A(15), A(29)]),
      T(2, 4, [A(19), A(32)]),
    ],
    quota: 5, crateCap: 3, maxBruised: 0,
    par: 24, budget: 31,
    wasps: [
      { path: [[6, 4], [6, 3], [5, 4], [6, 3]] },
      { path: [[1, 0], [0, 0], [0, 1], [0, 0]] },
    ],
    gustEvery: 5,
    hint: 'No bruised fruit is accepted here. Gold lasts two moves — route so you arrive inside the window, and wait (.) when early.',
    sky: [0x6b9ccb, 0xefc184], fog: 0xdbb67f, sun: 0xffcb7d, ground: 0x6f9849,
    sunAt: [6, 7],
  },
  {
    n: 4, name: 'The Long Rows', place: 'Past the Stone Wall',
    w: 7, h: 6, cart: { x: 0, y: 5 }, start: { x: 1, y: 5 },
    trees: [
      T(1, 1, [A(3), A(24, 'high')]),
      T(3, 1, [A(6), A(27)]),
      T(5, 1, [A(9, 'high'), A(30)]),
      T(6, 3, [A(12), A(33)]),
      T(4, 4, [A(15), A(36, 'high')]),
      T(2, 3, [A(18), A(39)]),
    ],
    quota: 5, crateCap: 3, maxBruised: 1,
    par: 29, budget: 37,
    wasps: [{ path: [[6, 5], [6, 4], [5, 5], [6, 4]] }],
    gustEvery: 6,
    hint: 'The rows lengthen and the light thins. Five gold means two trips — cart a part crate home if the next gold window ripens far away.',
    sky: [0x628fbe, 0xeab877], fog: 0xd3a971, sun: 0xffc06a, ground: 0x678c42,
    plot: 0x7ea653, disc: 0x8fb45f, ambient: 0.78, exposure: 1.08,
    sunAt: [5.5, 6],
  },
  {
    n: 5, name: 'The Amber Rows', place: 'Where the Light Thins',
    w: 8, h: 6, cart: { x: 0, y: 0 }, start: { x: 1, y: 0 },
    trees: [
      T(2, 1, [A(3), A(28, 'high')]),
      T(4, 1, [A(7), A(32)]),
      T(6, 1, [A(11, 'high'), A(36)]),
      T(7, 3, [A(15), A(40)]),
      T(5, 4, [A(19), A(44, 'high')]),
      T(3, 4, [A(23), A(48)]),
      T(1, 3, [A(27), A(52)]),
    ],
    quota: 7, crateCap: 3, maxBruised: 0,
    par: 43, budget: 54,
    wasps: [{ path: [[7, 5], [7, 4], [6, 5], [7, 4]] }],
    gustEvery: 5,
    hint: 'No bruised fruit, and seven gold will not fit two crates. Leave the far trees blushing while you cart the near ones home.',
    sky: [0x5579ad, 0xe39a5e], fog: 0xc48f5c, sun: 0xffab52, ground: 0x5d7f3c,
    plot: 0x74984b, disc: 0x83a857, ambient: 0.7, exposure: 1.04,
    sunAt: [5, 5],
  },
  {
    n: 6, name: 'The Dusk Rows', place: 'Last Light on the Wall',
    w: 9, h: 6, cart: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    trees: [
      T(2, 1, [A(3), A(32, 'high')]),
      T(4, 0, [A(7), A(36)]),
      T(6, 1, [A(11, 'high'), A(40)]),
      T(8, 2, [A(15), A(44)]),
      T(7, 4, [A(19), A(48, 'high')]),
      T(5, 5, [A(23), A(52)]),
      T(3, 4, [A(27), A(56)]),
      T(1, 1, [A(31), A(60)]),
    ],
    quota: 8, crateCap: 3, maxBruised: 0,
    par: 48, budget: 62,
    wasps: [
      { path: [[8, 5], [8, 4], [7, 5], [8, 4]] },
      { path: [[0, 0], [1, 0], [0, 1], [1, 0]] },
    ],
    gustEvery: 5,
    hint: 'Eight gold, no bruising. The first wave ripens west to east — cart it home early rather than chase the far tree, and let the return ripen the next wave.',
    sky: [0x49658f, 0xd9824e], fog: 0xb07a4e, sun: 0xff9645, ground: 0x527238,
    plot: 0x688a44, disc: 0x779c4f, ambient: 0.62, exposure: 1.0,
    sunAt: [4.5, 4.2],
  },
];

export function levelByN(n) {
  return LEVELS.find((l) => l.n === n) || LEVELS[0];
}

export function createState(levelN) {
  const level = levelByN(levelN);
  return {
    level: level.n,
    pos: { ...level.start },
    // Remaining apple indices per tree (indices into tree.apples).
    trees: level.trees.map((t) => t.apples.map((_, i) => i)),
    crate: [], // { ripe: bool, stage } aboard, in pick order
    deliveredRipe: 0,
    deliveredBruised: 0,
    moves: 0,
    status: 'playing', // playing | won | lost
    lostReason: null,
    rank: null,
  };
}

function cloneState(state) {
  return {
    level: state.level,
    pos: { ...state.pos },
    trees: state.trees.map((t) => [...t]),
    crate: state.crate.map((c) => ({ ...c })),
    deliveredRipe: state.deliveredRipe,
    deliveredBruised: state.deliveredBruised,
    moves: state.moves,
    status: state.status,
    lostReason: state.lostReason,
    rank: state.rank,
  };
}

export function treeAt(level, x, y) {
  return level.trees.findIndex((t) => t.x === x && t.y === y);
}

export function adjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

// Wasp cell at elapsed move t (deterministic patrol).
export function waspAt(level, wasp, t) {
  const [x, y] = wasp.path[t % wasp.path.length];
  return { x, y };
}

// The apple a pick from this tree would take right now: ripe
// gold first, then the most mature remaining fruit (overripe
// before blush before green, earliest ripeAt on ties).
// Returns { tree, appleIdx, apple, stage } or null when bare.
export function pickTarget(state, treeIdx) {
  const level = levelByN(state.level);
  const remaining = state.trees[treeIdx] || [];
  let best = null;
  for (const idx of remaining) {
    const apple = level.trees[treeIdx].apples[idx];
    const stage = stageAt(apple, state.moves);
    const prio = (st) => [0, 1, 3, 2][st];
    if (!best || prio(stage) > prio(best.stage) ||
        (stage === best.stage && apple.ripeAt < best.apple.ripeAt)) {
      best = { tree: treeIdx, appleIdx: idx, apple, stage };
    }
  }
  return best;
}

export function rankFor(level, moves, bruised) {
  let rank = moves <= level.par ? 'S' : moves <= level.par + 3 ? 'A' : 'B';
  if (bruised > 0 && rank === 'S') rank = 'A'; // bruised fruit caps the stamp
  return rank;
}

const deny = (state, denial) => ({ ok: false, state, denial });

// After a paid action: wind gusts (only when unsealed) shake
// overripe fruit down, then dusk / bare-orchard losses settle.
function settle(state, rules, events) {
  const level = levelByN(state.level);
  if (rules.wind && level.gustEvery && state.moves % level.gustEvery === 0) {
    let fallen = 0;
    state.trees = state.trees.map((remaining, ti) => remaining.filter((idx) => {
      const over = stageAt(level.trees[ti].apples[idx], state.moves) === 3;
      if (over) fallen++;
      return !over;
    }));
    if (fallen) events.push({ type: 'gust', fallen });
  }
  if (state.status !== 'playing') return state;
  if (state.moves > level.budget) {
    state.status = 'lost';
    state.lostReason = 'dusk';
    return state;
  }
  // No ripe fruit can ever reach the quota: everything still on
  // the trees is overripe (or gone) and the crate cannot cover it.
  const reachable = state.deliveredRipe +
    state.crate.filter((c) => c.ripe).length +
    state.trees.reduce((sum, remaining, ti) => sum + remaining.filter(
      (idx) => stageAt(level.trees[ti].apples[idx], state.moves) < 3).length, 0);
  if (reachable < level.quota) {
    state.status = 'lost';
    state.lostReason = 'bare';
  }
  return state;
}

// Apply one action. Returns { ok, state, denial?, event? }.
// Denials are named and free: the returned state is the input
// state, untouched, and no move is spent (nothing ripens).
// Successful actions return a fresh state. rulesOverride exists
// for ablation tests of the sealed depth systems; shipped
// levels carry no rules at M1, so nothing binds in play yet.
export function applyAction(input, action, rulesOverride) {
  const level = levelByN(input.level);
  const rules = rulesOverride !== undefined ? rulesOverride : (level.rules || {});
  if (input.status !== 'playing') {
    return deny(input, 'The round is settled. Start it again with R.');
  }
  const state = cloneState(input);
  const events = [];
  const paid = (event) => {
    state.moves += 1;
    settle(state, rules, events);
    return { ok: true, state, event, events: [event, ...events] };
  };
  switch (action.type) {
    case 'move': {
      const nx = state.pos.x + (action.dx || 0);
      const ny = state.pos.y + (action.dy || 0);
      if (Math.abs(action.dx || 0) + Math.abs(action.dy || 0) !== 1) {
        return deny(input, 'The keeper steps one row at a time.');
      }
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) {
        return deny(input, 'The stone wall ends the orchard there.');
      }
      if (treeAt(level, nx, ny) >= 0) {
        return deny(input, 'A tree trunk stands there — step around it.');
      }
      if (nx === level.cart.x && ny === level.cart.y) {
        return deny(input, 'The cart stands there. Stand beside it to unload (Enter).');
      }
      state.pos = { x: nx, y: ny };
      return paid({ type: 'move', pos: { ...state.pos } });
    }
    case 'wait': {
      return paid({ type: 'wait' });
    }
    case 'pick': {
      const ti = action.tree;
      if (ti === undefined || ti < 0 || ti >= level.trees.length) {
        return deny(input, 'No tree within reach to pick from.');
      }
      const tree = level.trees[ti];
      if (!adjacent(state.pos, tree)) {
        return deny(input, 'Too far from that tree — stand beside it to pick.');
      }
      if (state.crate.length >= level.crateCap) {
        return deny(input, 'The crate is full. Carry it back to the cart (Enter beside it).');
      }
      const target = pickTarget(state, ti);
      if (!target) {
        return deny(input, 'That tree is bare — every apple is already picked.');
      }
      if (rules.wasp && level.wasps.some((w) => adjacent(waspAt(level, w, state.moves), state.pos))) {
        return deny(input, 'A wasp hovers at your shoulder — picking now would stir it. Wait or step away.');
      }
      if (rules.crateWeight && target.apple.height === 'high' &&
          state.crate.length >= level.crateCap - 1) {
        return deny(input, 'The crate is too heavy to climb for a high apple. Unload first.');
      }
      state.trees[ti] = state.trees[ti].filter((i) => i !== target.appleIdx);
      const ripe = target.stage === 2;
      state.crate.push({ ripe, stage: target.stage, height: target.apple.height });
      return paid({
        type: 'pick', tree: ti, appleIdx: target.appleIdx,
        stage: target.stage, ripe, height: target.apple.height,
      });
    }
    case 'unload': {
      if (!adjacent(state.pos, level.cart)) {
        return deny(input, 'The cart is elsewhere — unload standing beside it.');
      }
      if (!state.crate.length) {
        return deny(input, 'The crate is empty — nothing to unload.');
      }
      const ripe = state.crate.filter((c) => c.ripe).length;
      const bruised = state.crate.length - ripe;
      state.crate = [];
      state.deliveredRipe += ripe;
      state.deliveredBruised += bruised;
      state.moves += 1;
      if (state.deliveredBruised > level.maxBruised) {
        state.status = 'lost';
        state.lostReason = 'bruised';
        return { ok: true, state, event: { type: 'unload', ripe, bruised }, events: [{ type: 'unload', ripe, bruised }] };
      }
      if (state.deliveredRipe >= level.quota) {
        if (state.moves > level.budget) {
          state.status = 'lost';
          state.lostReason = 'dusk';
        } else {
          state.status = 'won';
          state.rank = rankFor(level, state.moves, state.deliveredBruised);
        }
        return { ok: true, state, event: { type: 'unload', ripe, bruised, rank: state.rank }, events: [{ type: 'unload', ripe, bruised }] };
      }
      settle(state, rules, events);
      return { ok: true, state, event: { type: 'unload', ripe, bruised }, events: [{ type: 'unload', ripe, bruised }, ...events] };
    }
    default:
      return deny(input, 'The keeper shakes his head at that.');
  }
}

// Every action the player could meaningfully take right now.
// Denied actions are excluded (the UI still offers pick/unload
// buttons, to teach via named denial).
export function legalActions(state, rulesOverride) {
  if (state.status !== 'playing') return [];
  const level = levelByN(state.level);
  const acts = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const probe = applyAction(state, { type: 'move', dx, dy }, rulesOverride);
    if (probe.ok) acts.push({ type: 'move', dx, dy });
  }
  level.trees.forEach((tree, ti) => {
    if (adjacent(state.pos, tree) &&
        applyAction(state, { type: 'pick', tree: ti }, rulesOverride).ok) {
      acts.push({ type: 'pick', tree: ti });
    }
  });
  if (adjacent(state.pos, level.cart) && state.crate.length) {
    acts.push({ type: 'unload' });
  }
  acts.push({ type: 'wait' });
  return acts;
}
