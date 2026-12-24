// The Orchard Ladder v0.5.0 — pure deterministic sim.
// No DOM, no randomness: keeper movement, ripening, picking,
// crate/cart verdicts and ranks live here; the browser only
// animates them.
export const VERSION = '0.5.0';

// The keeper walks a discrete orchard grid. Every action — step,
// pick, unload, wait — costs one move, and every apple ripens
// one step per move: green -> blush -> ripe gold -> overripe.
// An apple is ripe gold for the three moves starting at its
// ripeAt (widened from two at M4: the M3 live playtest showed
// a two-move window plus route planning was solver-tight, not
// human-tight); blush warns for the two moves before.
// Picking ripe scores; picking green, blush or overripe bruises
// the fruit. Fill the crate, carry it back to the cart, unload.
// Meet the ripe quota before the move budget (dusk) runs out,
// with no more bruised fruit delivered than the orchard allows.
// S/A/B rank against solver par. Restart is free.
//
// Depth systems, UNSEALED at M4 (taught VII/VIII/IX alone,
// combined X-XII; each level carries its rules field):
//   crateWeight — a heavy crate (cap-1 or more aboard) cannot
//                 climb for a high apple (apple.height 'high').
//   wasp        — a wasp patrols deterministic cells; while it
//                 hovers on or beside the keeper's cell,
//                 picking is blocked.
//   wind        — every gustEvery moves a gust shakes down
//                 overripe fruit and any gold left hanging
//                 (ripe for more than the move it turned);
//                 fresh gold holds. Countdown is shown in UI.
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
  if (d < 3) return 2;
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
    hint: 'No bruised fruit is accepted here. Gold lasts three moves — route so you arrive inside the window, and wait (.) when early.',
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
    par: 38, budget: 54,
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
    par: 45, budget: 62,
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
  {
    n: 7, name: 'The Ladder Rows', place: 'High Fruit, Light Crate',
    w: 9, h: 6, cart: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    trees: [
      T(2, 1, [A(3, 'high'), A(34)]),
      T(4, 0, [A(7), A(38, 'high')]),
      T(6, 1, [A(11, 'high'), A(42)]),
      T(8, 2, [A(15), A(46, 'high')]),
      T(7, 4, [A(19, 'high'), A(50)]),
      T(5, 5, [A(23), A(54, 'high')]),
      T(3, 4, [A(27, 'high'), A(58)]),
      T(1, 1, [A(31), A(62, 'high')]),
    ],
    quota: 6, crateCap: 3, maxBruised: 1,
    par: 38, budget: 50,
    rules: { crateWeight: true },
    wasps: [{ path: [[8, 5], [8, 4], [7, 5], [8, 4]] }],
    gustEvery: 6,
    hint: 'Half this fruit hangs high in the crown, and now the crate binds: with two aboard it is too heavy to climb. Take high apples first, while the crate is light.',
    sky: [0x46618a, 0xd88450], fog: 0xae7a4e, sun: 0xff9648, ground: 0x55753a,
    plot: 0x6b8c46, disc: 0x7a9e52, ambient: 0.66, exposure: 1.06,
    sunAt: [4.2, 3.9],
  },
  {
    n: 8, name: 'The Wasp Rows', place: 'Where the Wasps Work',
    w: 9, h: 7, cart: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    trees: [
      T(2, 0, [A(3), A(36, 'high')]),
      T(4, 1, [A(7, 'high'), A(40)]),
      T(6, 0, [A(11), A(44)]),
      T(8, 1, [A(15), A(48, 'high')]),
      T(8, 4, [A(19, 'high'), A(52)]),
      T(6, 5, [A(23), A(56)]),
      T(4, 6, [A(27), A(60, 'high')]),
      T(2, 5, [A(31, 'high'), A(64)]),
      T(1, 2, [A(35), A(68)]),
    ],
    quota: 8, crateCap: 3, maxBruised: 0,
    par: 47, budget: 64,
    rules: { wasp: true },
    wasps: [
      { path: [[3, 1], [4, 0], [5, 1], [4, 2]] },
      { path: [[5, 5], [6, 6], [7, 5], [6, 4]] },
    ],
    gustEvery: 6,
    hint: 'Wasps work these rows now, circling their trees. Picking while one hovers on or beside your patch is refused — wait a move or step around.',
    sky: [0x415a82, 0xd17a48], fog: 0xa47046, sun: 0xff8e42, ground: 0x4f6e35,
    plot: 0x648544, disc: 0x739750, ambient: 0.65, exposure: 1.07,
    sunAt: [4.0, 3.6],
  },
  {
    n: 9, name: 'The Wind Rows', place: 'Gusts off the Hill',
    w: 10, h: 6, cart: { x: 0, y: 2 }, start: { x: 1, y: 2 },
    trees: [
      T(2, 0, [A(3), A(34, 'high')]),
      T(4, 1, [A(7, 'high'), A(38)]),
      T(6, 0, [A(11), A(42)]),
      T(8, 1, [A(15), A(46, 'high')]),
      T(9, 3, [A(19, 'high'), A(50)]),
      T(7, 4, [A(23), A(54)]),
      T(5, 5, [A(27), A(58, 'high')]),
      T(3, 4, [A(31, 'high'), A(62)]),
      T(1, 4, [A(35), A(66)]),
    ],
    quota: 9, crateCap: 3, maxBruised: 0,
    par: 63, budget: 76,
    rules: { wind: true },
    wasps: [{ path: [[9, 5], [9, 4], [8, 5], [9, 4]] }],
    gustEvery: 4,
    hint: 'Gusts roll off the hill every four moves. A gust shakes down overripe fruit and any gold left hanging — fresh gold holds, so pick before the gust, not after.',
    sky: [0x3c5278, 0xc97042], fog: 0x9a6840, sun: 0xff863c, ground: 0x4a6832,
    plot: 0x5e7f3e, disc: 0x6d904a, ambient: 0.64, exposure: 1.08,
    sunAt: [3.8, 3.3],
  },
  {
    n: 10, name: 'The Heavy Rows', place: 'Every Rule at Once',
    w: 10, h: 7, cart: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    trees: [
      T(2, 0, [A(3, 'high'), A(38)]),
      T(4, 1, [A(7), A(42, 'high')]),
      T(6, 0, [A(11, 'high'), A(46)]),
      T(8, 1, [A(15), A(50)]),
      T(9, 3, [A(19, 'high'), A(54)]),
      T(8, 5, [A(23), A(58, 'high')]),
      T(6, 6, [A(27, 'high'), A(62)]),
      T(4, 5, [A(31), A(66)]),
      T(2, 6, [A(35, 'high'), A(70)]),
      T(1, 1, [A(39), A(74, 'high')]),
    ],
    quota: 10, crateCap: 3, maxBruised: 0,
    par: 72, budget: 86,
    rules: { crateWeight: true, wasp: true, wind: true },
    wasps: [
      { path: [[5, 3], [5, 2], [6, 3], [5, 4]] },
      { path: [[3, 3], [3, 4], [2, 3], [3, 2]] },
    ],
    gustEvery: 5,
    hint: 'High fruit, wasps and wind together. Cart early and often — a light crate, a clear shoulder, nothing left to rot.',
    sky: [0x374c70, 0xc1663c], fog: 0x90603a, sun: 0xff7e36, ground: 0x45622f,
    plot: 0x5f803e, disc: 0x6e924a, ambient: 0.66, exposure: 1.11,
    sunAt: [4.4, 4.8],
  },
  {
    n: 11, name: 'The Lantern Rows', place: 'Picking by Lamplight',
    w: 10, h: 7, cart: { x: 0, y: 6 }, start: { x: 1, y: 6 },
    trees: [
      T(1, 4, [A(3), A(40, 'high')]),
      T(3, 5, [A(7, 'high'), A(44)]),
      T(5, 4, [A(11), A(48)]),
      T(7, 5, [A(15, 'high'), A(52)]),
      T(9, 4, [A(19), A(56, 'high')]),
      T(8, 2, [A(23), A(60)]),
      T(6, 1, [A(27, 'high'), A(64)]),
      T(4, 2, [A(31), A(68, 'high')]),
      T(2, 1, [A(35), A(72)]),
      T(2, 3, [A(39, 'high'), A(76)]),
    ],
    quota: 10, crateCap: 3, maxBruised: 0,
    par: 72, budget: 86,
    rules: { crateWeight: true, wasp: true, wind: true },
    wasps: [
      { path: [[5, 6], [6, 6], [5, 5], [4, 6]] },
      { path: [[9, 0], [8, 0], [9, 1], [8, 0]] },
    ],
    gustEvery: 5,
    hint: 'The lantern rows run away from the cart and back. Ride the ripening wave out; let the walk home ripen the next.',
    sky: [0x334668, 0xb95e38], fog: 0x865836, sun: 0xff7630, ground: 0x405c2c,
    plot: 0x5c7c3e, disc: 0x6c8e4a, ambient: 0.68, exposure: 1.13,
    sunAt: [4.2, 4.4],
  },
  {
    n: 12, name: 'The Last Rows', place: 'The Whole Harvest',
    w: 10, h: 7, cart: { x: 0, y: 3 }, start: { x: 1, y: 3 },
    trees: [
      T(2, 1, [A(3, 'high'), A(36)]),
      T(4, 0, [A(6), A(39, 'high')]),
      T(6, 1, [A(9, 'high'), A(42)]),
      T(8, 0, [A(12), A(45)]),
      T(9, 2, [A(15, 'high'), A(48)]),
      T(9, 5, [A(18), A(51, 'high')]),
      T(7, 6, [A(21, 'high'), A(54)]),
      T(5, 5, [A(24), A(57)]),
      T(3, 6, [A(27, 'high'), A(60)]),
      T(1, 5, [A(30), A(63, 'high')]),
      T(1, 1, [A(33, 'high'), A(66)]),
    ],
    quota: 10, crateCap: 3, maxBruised: 0,
    par: 64, budget: 78,
    rules: { crateWeight: true, wasp: true, wind: true },
    wasps: [
      { path: [[5, 3], [5, 2], [6, 3], [5, 4]] },
      { path: [[3, 3], [3, 4], [2, 3], [3, 2]] },
      { path: [[8, 3], [7, 3], [8, 4], [7, 4]] },
    ],
    gustEvery: 4,
    hint: 'The whole harvest in one round: high fruit, wasps, wind and dusk. Nothing here forgives a wasted step.',
    sky: [0x35466b, 0xc46a3e], fog: 0xa06a42, sun: 0xff7a34, ground: 0x4a6530,
    plot: 0x5c7c3e, disc: 0x6c8e4a, ambient: 0.72, exposure: 1.16,
    sunAt: [4.5, 5.0],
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

// After a paid action: wind gusts (where the rule binds)
// shake down overripe fruit and gold left hanging past the
// move it turned, then dusk / bare-orchard losses settle.
function settle(state, rules, events) {
  const level = levelByN(state.level);
  if (rules.wind && level.gustEvery && state.moves % level.gustEvery === 0) {
    let fallen = 0;
    state.trees = state.trees.map((remaining, ti) => remaining.filter((idx) => {
      const a = level.trees[ti].apples[idx];
      const shaken = state.moves - a.ripeAt >= 1 && stageAt(a, state.moves) >= 2;
      if (shaken) fallen++;
      return !shaken;
    }));
    events.push({ type: 'gust', fallen });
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
// for ablation tests; shipped levels VII-XII carry their rules.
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
      if (rules.wasp && level.wasps.some((w) => {
        const c = waspAt(level, w, state.moves);
        return Math.abs(c.x - state.pos.x) + Math.abs(c.y - state.pos.y) <= 1;
      })) {
        return deny(input, 'A wasp hovers on your patch — picking now would stir it. Wait a move or step away.');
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
