// The Orchard Ladder v0.3.0 — smoke tests for the pure sim:
// actions, ripening stages, named free denials, crate/cart
// verdicts, ranks, dusk/bruised/bare losses, immutability,
// sealed depth-system ablation (crate weight / wasp / wind).
import {
  VERSION, LEVELS, STAGES, createState, applyAction, legalActions,
  stageAt, rankFor, pickTarget, waspAt, levelByN,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

check('version 0.3.0', VERSION === '0.3.0', VERSION);
check('twelve orchards at M3', LEVELS.length === 12);
check('pars certified I-XII', JSON.stringify(LEVELS.map((l) => l.par)) === '[11,16,24,29,43,48,38,53,55,68,61,64]');
check('budgets I-XII', JSON.stringify(LEVELS.map((l) => l.budget)) === '[17,22,31,37,54,62,48,67,69,85,76,76]');
for (const level of LEVELS) {
  check(`orchard ${level.n} quota within apple count`,
    level.quota <= level.trees.reduce((s, t) => s + t.apples.length, 0));
  check(`orchard ${level.n} apples carry ripeAt/height`,
    level.trees.every((t) => t.apples.every((a) =>
      a.ripeAt >= 0 && (a.height === 'low' || a.height === 'high'))));
  check(`orchard ${level.n} carries wasp + gust data (sealed)`,
    level.wasps.length >= 1 && level.gustEvery >= 4 && !level.rules);
  check(`orchard ${level.n} hint teaches one thing`, level.hint.length > 20);
  check(`orchard ${level.n} start/cart/trees inside grid`,
    level.trees.every((t) => t.x >= 0 && t.y >= 0 && t.x < level.w && t.y < level.h));
}

// M2 shape: IV-VI force at least two return trips (quota beyond
// one crate, never a crate multiple), bruise allowance tightens
// to none, grids grow, rows relight toward evening.
for (const level of LEVELS.slice(3)) {
  check(`orchard ${level.n} quota forces two return trips`,
    level.quota > level.crateCap && level.quota % level.crateCap !== 0);
}
check('bruise allowance tightens IV->VI',
  LEVELS[3].maxBruised === 1 && LEVELS[4].maxBruised === 0 && LEVELS[5].maxBruised === 0);
check('grids grow IV-VI', LEVELS[3].w * LEVELS[3].h < LEVELS[5].w * LEVELS[5].h);
// M3 shape: VII-XII foreshadow the sealed systems (high fruit,
// wasp paths, gust cadence) while still sealed; sawtooth VII dip.
check('VII foreshadows crate weight (half the fruit high)',
  LEVELS[6].trees.flatMap((t) => t.apples).filter((a) => a.height === 'high').length >= 8);
check('VIII foreshadows wasps (two patrols)', LEVELS[7].wasps.length === 2);
check('IX foreshadows wind (gustEvery 4)', LEVELS[8].gustEvery === 4);
check('XII combines (three wasps, gustEvery 4)',
  LEVELS[11].wasps.length === 3 && LEVELS[11].gustEvery === 4);
check('sawtooth: VII par dips below VI', LEVELS[6].par < LEVELS[5].par);
check('dusk deepens VII-XII (sun colour)', (LEVELS[6].sun & 0xff) > (LEVELS[11].sun & 0xff));
check('evening relight deepens IV-VI',
  LEVELS[3].ambient > LEVELS[4].ambient && LEVELS[4].ambient > LEVELS[5].ambient &&
  LEVELS[3].exposure > LEVELS[5].exposure);

// Ripening: green -> blush (2) -> ripe gold (2) -> overripe.
const apple = { ripeAt: 5, height: 'low' };
check('stage green well before ripeAt', STAGES[stageAt(apple, 0)] === 'green');
check('stage blush two moves before', STAGES[stageAt(apple, 3)] === 'blush');
check('stage ripe at ripeAt and ripeAt+1',
  stageAt(apple, 5) === 2 && stageAt(apple, 6) === 2);
check('stage overripe after gold window', STAGES[stageAt(apple, 7)] === 'overripe');

let s = createState(1);
check('fresh state: keeper by cart, no moves, playing',
  s.pos.x === 1 && s.pos.y === 2 && s.moves === 0 && s.status === 'playing');
check('legal actions include moves + wait, no unload with empty crate',
  legalActions(s).some((a) => a.type === 'move') &&
  legalActions(s).some((a) => a.type === 'wait') &&
  !legalActions(s).some((a) => a.type === 'unload'));

// Named free denials.
let res = applyAction(s, { type: 'unload' });
check('unload empty crate denied by name, free',
  !res.ok && /crate is empty/.test(res.denial) && res.state.moves === 0, res.denial);
res = applyAction(s, { type: 'move', dx: -1, dy: 0 });
check('move into cart denied by name, free',
  !res.ok && /cart stands there/.test(res.denial) && res.state.moves === 0, res.denial);
res = applyAction(s, { type: 'pick', tree: 1 });
check('pick from far tree denied by name, free',
  !res.ok && /Too far/.test(res.denial) && res.state.moves === 0, res.denial);
let sWall = createState(1);
sWall.pos = { x: 0, y: 0 };
res = applyAction(sWall, { type: 'move', dx: -1, dy: 0 });
check('move off-grid denied by name, free',
  !res.ok && /stone wall/.test(res.denial) && res.state.moves === 0, res.denial);
let sTree = createState(1);
sTree.pos = { x: 2, y: 2 };
res = applyAction(sTree, { type: 'move', dx: 0, dy: -1 });
check('move into tree denied by name, free',
  !res.ok && /tree trunk/.test(res.denial) && res.state.moves === 0, res.denial);

// Move + wait cost a move and ripen the orchard; sim is immutable.
const before = s;
s = applyAction(s, { type: 'move', dx: 1, dy: 0 }).state;
check('move costs a move', s.moves === 1 && s.pos.x === 2);
check('sim never mutates its input', before.moves === 0 && before.pos.x === 1);
s = applyAction(s, { type: 'wait' }).state;
check('wait costs a move', s.moves === 2);

// Pick ripe at the gold window (tree 0 apple ripeAt 2, keeper at 2,2).
res = applyAction(s, { type: 'pick', tree: 0 });
check('pick at gold scores ripe', res.ok && res.event.ripe && res.state.crate.length === 1);
s = res.state;
// Unload away from cart denied.
res = applyAction(s, { type: 'unload' });
check('unload away from cart denied by name, free',
  !res.ok && /cart is elsewhere/.test(res.denial) && res.state.moves === s.moves, res.denial);
// Pick from a bare tree: strip tree 0 then try again beside it.
let sBare = createState(1);
sBare.pos = { x: 2, y: 2 }; sBare.trees[0] = [];
res = applyAction(sBare, { type: 'pick', tree: 0 });
check('pick bare tree denied by name, free',
  !res.ok && /bare/.test(res.denial) && res.state.moves === 0, res.denial);
// Full crate denial.
let sFull = createState(1);
sFull.pos = { x: 2, y: 2 };
sFull.crate = [{ ripe: true, stage: 2 }, { ripe: true, stage: 2 }, { ripe: true, stage: 2 }];
res = applyAction(sFull, { type: 'pick', tree: 0 });
check('pick with full crate denied by name, free',
  !res.ok && /crate is full/.test(res.denial) && res.state.moves === 0, res.denial);

// Bruised pick: green fruit bruises.
let sGreen = createState(1);
sGreen.pos = { x: 4, y: 2 }; // beside tree 1, apples ripeAt 5/14, t=0 green
res = applyAction(sGreen, { type: 'pick', tree: 1 });
check('picking green bruises', res.ok && !res.event.ripe && res.event.stage === 0);

// Full orchard I solver line at par -> rank S.
const line1 = [
  { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 1, dy: 0 },
  { type: 'move', dx: 0, dy: -1 }, { type: 'pick', tree: 0 },
  { type: 'wait' }, { type: 'pick', tree: 1 },
  { type: 'move', dx: 0, dy: 1 }, { type: 'pick', tree: 2 },
  { type: 'move', dx: -1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
  { type: 'unload' },
];
let s1 = createState(1);
for (const a of line1) { res = applyAction(s1, a); if (!res.ok) break; s1 = res.state; }
check('orchard I harvested in par 11, rank S',
  s1.status === 'won' && s1.moves === 11 && s1.rank === 'S' && s1.deliveredRipe === 3,
  JSON.stringify({ status: s1.status, moves: s1.moves, rank: s1.rank }));
res = applyAction(s1, { type: 'wait' });
check('settled round refuses further actions', !res.ok && /settled/.test(res.denial));

// Ranks: S at par, A within par+3, B beyond; bruised caps S to A.
const L1 = levelByN(1);
check('rank S at par clean', rankFor(L1, 11, 0) === 'S');
check('rank A at par+3', rankFor(L1, 14, 0) === 'A');
check('rank B beyond par+3', rankFor(L1, 16, 0) === 'B');
check('bruised fruit caps S to A', rankFor(L1, 11, 1) === 'A');

// Dusk loss: wait past the budget.
let sDusk = createState(1);
while (sDusk.status === 'playing') sDusk = applyAction(sDusk, { type: 'wait' }).state;
check('waiting past budget loses by dusk or bare',
  sDusk.status === 'lost' && ['dusk', 'bare'].includes(sDusk.lostReason), sDusk.lostReason);

// Bruised loss: orchard III forgives none; deliver a bruised apple.
let sBruise = createState(3);
sBruise.crate = [{ ripe: false, stage: 0 }];
res = applyAction(sBruise, { type: 'unload' });
check('delivering bruised past allowance loses',
  res.ok && res.state.status === 'lost' && res.state.lostReason === 'bruised');

// Bare loss: strip the trees so quota is unreachable.
let sBare2 = createState(1);
sBare2.trees = sBare2.trees.map(() => []);
res = applyAction(sBare2, { type: 'wait' });
check('quota unreachable loses by bare',
  res.state.status === 'lost' && res.state.lostReason === 'bare', res.state.lostReason);

// pickTarget takes the most mature fruit.
let sPick = createState(1);
sPick.moves = 11; // tree 0: ripeAt 2 overripe, ripeAt 11 ripe -> ripe wins
const target = pickTarget(sPick, 0);
check('pickTarget prefers ripe over overripe', target && target.stage === 2 && target.appleIdx === 1);

// ---- sealed depth systems: ablation (defined, not binding) ----
// Crate weight: heavy crate cannot pick a high apple when unsealed.
let sHeavy = createState(1);
sHeavy.pos = { x: 2, y: 2 }; sHeavy.moves = 11; // high apple ripeAt 11
sHeavy.trees[0] = [1]; // only the high apple remains
sHeavy.crate = [{ ripe: true, stage: 2 }, { ripe: true, stage: 2 }];
res = applyAction(sHeavy, { type: 'pick', tree: 0 });
check('sealed crate weight does not bind yet', res.ok);
res = applyAction(sHeavy, { type: 'pick', tree: 0 }, { crateWeight: true });
check('unsealed crate weight blocks high pick when heavy',
  !res.ok && /too heavy to climb/.test(res.denial), res.denial);
let sLight = createState(1);
sLight.pos = { x: 2, y: 2 }; sLight.moves = 11; sLight.trees[0] = [1];
res = applyAction(sLight, { type: 'pick', tree: 0 }, { crateWeight: true });
check('unsealed crate weight allows high pick when light', res.ok && res.event.ripe);

// Wasp: patrol cell beside the keeper blocks picking when unsealed.
const waspCell = waspAt(L1, L1.wasps[0], 0); // path[0] = (4,3)
let sWasp = createState(1);
sWasp.pos = { x: waspCell.x - 1, y: waspCell.y }; // (3,3) beside tree 2 (3,3)? tree cell; use (4,2)
sWasp.pos = { x: 4, y: 2 }; // beside tree 1 (4,1) and wasp (4,3)
res = applyAction(sWasp, { type: 'pick', tree: 1 });
check('sealed wasp does not bind yet', res.ok);
res = applyAction(sWasp, { type: 'pick', tree: 1 }, { wasp: true });
check('unsealed wasp blocks picking beside the keeper',
  !res.ok && /wasp hovers/.test(res.denial), res.denial);
let sWaspFar = createState(1);
sWaspFar.pos = { x: 2, y: 2 };
res = applyAction(sWaspFar, { type: 'pick', tree: 0 }, { wasp: true });
check('unsealed wasp allows picking away from patrol', res.ok);

// Wind: gust shakes overripe apples down when unsealed.
let sWind = createState(1);
sWind.moves = 5; // next wait -> 6 = gustEvery; tree0 apple0 ripeAt2 overripe by t6
res = applyAction(sWind, { type: 'wait' });
check('sealed wind does not bind yet', res.ok && res.state.trees[0].includes(0));
res = applyAction(sWind, { type: 'wait' }, { wind: true });
check('unsealed gust shakes overripe fruit down',
  res.ok && !res.state.trees[0].includes(0) &&
  res.events.some((e) => e.type === 'gust' && e.fallen >= 1),
  JSON.stringify(res.events));
check('gust spares unripe fruit', res.state.trees[0].includes(1));

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
