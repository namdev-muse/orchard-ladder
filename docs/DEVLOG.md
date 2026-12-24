# Devlog

## v0.1.0 — first harvest (M1 core)

The Orchard Ladder opens its rows: three orchards (The First Rows,
The Blush Rows, The Keeper's Round) in a late-afternoon orchard of
authored trees, mown grass rows, a wooden cart with spoked wheels,
a ladder against the hero tree, stone wall and hills.

- One readable verb: harvest. Walk the discrete grid, pick beside a
  tree, fill the crate, unload beside the cart. Every action costs
  a move and every apple ripens one step per move — green, blush,
  ripe gold for two moves, overripe. Bruised fruit counts against
  the cart's forgiveness and caps the rank stamp.
- Pars 11/16/24 certified by a BFS solver; seeded random bot clears
  0.00% (4000 trials per orchard); always-pick-nearest and no-input
  bots fail everywhere, never-unload-early fails from orchard II.
- Depth systems defined and ablation-tested in the pure sim but
  sealed as "?" chips: crate weight vs high apples, the wasp
  patrol, wind gusts shaking overripe fruit down. Apple height,
  wasp paths and gust cadence already ride in the level data.
- Sign-board menu over the live animated orchard, crate-label
  harvest card, wax-seal rank stamp, synthesized pick pop / crate
  thunk / denial buzz / win chime, leaf bursts and apple
  fly-to-crate tweens, settings wired (sound, volume, reduce
  shake, reduce flashing).

## v0.2.0 — the long rows (M2, six orchards)

Three more orchards past the stone wall, sawtooth-paced after
The Keeper's Round spike: The Long Rows (IV, a longer rest beat —
quota 5, one bruise forgiven, par 29), The Amber Rows (V, quota
7, no bruising, par 43, dusk 54) and The Dusk Rows (VI, quota 8, no
bruising, par 48, dusk 62). Every quota from IV on forces at
least two return trips and is never a crate multiple, so
never-unload-early keeps failing; grids grow to 9x6.

- Rows relight toward evening per orchard: sky, fog, sun angle
  and colour, ground/plot tints, ambient and exposure all step
  down IV -> VI, so dusk is visible before it is a number.
- Delivered fruit now piles crate by crate in the cart, then
  heaps — progression readable from across the rows.
- A pulsing gold ring marks the tree Space would pick from
  (ripe pick preferred, drawn through the canopy), fixing the
  M1 watch item where the pick target was unclear beside two
  trees. Portrait camera pulls back with grid width so the
  9-wide Dusk Rows never clip east/west.
- Solver note: plain BFS certification of orchard VI took
  ~80s, and a domination-pruned variant proved unsound (wait
  successors self-prune, so earlier configurations cannot
  replicate later ripeness timing — it overestimated pars).
  The certifier is now exact A* with an admissible heuristic
  (picks + unloads + travel still owed), cross-checked against
  BFS pars on all six orchards.

- Playtest fix pass: the first live Orchard VI playtest was a
  NO-GO on readability — apples hidden behind canopies, gold/
  blush/green too close at dusk, keeper vanishing into leaves,
  final wave feeling one move short. Apples now hang bigger on
  the camera-side rim with pink blush and stronger gold glow,
  canopies fade when the keeper stands behind them, a bobbing
  gold arrow joins the pick ring, VI dusk eased 54 -> 58 and
  its hint now teaches the wave direction.

- Second playtest: readability GO (colour/arrow/canopy fade),
  final wave still 1-2 moves short of a clean clear and the
  ground ring read as a keeper marker. Ring removed (arrow
  only), dusk eased V 50 -> 54 and VI 58 -> 62.

## v0.3.0 — the full twelve (M3)

Orchards VII–XII complete the harvest: The Ladder Rows (VII,
sawtooth rest, quota 7, par 38, half the fruit high), The Wasp
Rows (VIII, quota 8, par 53, two patrols), The Wind Rows (IX,
quota 8, par 55, gust cadence 4), The Heavy Rows (X, quota 10,
par 68), The Lantern Rows (XI, quota 10, par 61) and The Last
Rows (XII, quota 10, par 64, three wasps, ripening wave every
three moves). Hints foreshadow the sealed systems one at a time;
they bind next milestone. Dusk deepens VII -> XII.

- Solver: admissible ripeness bound (the need-th gold pick cannot
  start before the need-th earliest ripeAt) plus a dead-bruise
  prune cut certification of I–VI from ~38s to ~3s with pars
  unchanged; all twelve pars exact-A* certified, random bot
  0.00% everywhere, one-strategy bots fail everywhere.
- Sign-board now carries twelve crate-label cards in four
  columns.

## v0.4.0 — the rules bind (M4)

Crate weight, wasp patrol and wind gusts unseal: VII teaches
crate weight alone (quota 6, par 38 — with two aboard the crate
cannot climb for high, haloed fruit), VIII the wasp patrol
(par 47 — wasps circle their trees, picking on a red-ringed
patch is refused), IX wind gusts (quota 9, par 63 — every four
moves a gust shakes down overripe fruit and gold left hanging;
fresh gold holds, countdown on the harvest card). X–XII bind
all three (pars 72/72/64). Ablation: rules-off pars are
strictly easier on all six (35/46/60/68/61/62), and an
identity-blind greedy bot loses VII–XII.

- The M3 live playtest was NO-GO on readability, so M4 also
  fixes that before binding harder rules: gold window widened
  two -> three moves (pars V/VI re-certified 38/45), keeper
  ringed white, step cells are filled cream pads drawn through
  canopies (diagonals named as not-beside), cart rings green
  only when Enter will unload, wasps bigger with red danger
  rings + next-cell ghosts, high fruit haloed, and the harvest
  card names what Space/Enter would do, wasp/weight warnings
  and the gust countdown included.
- Solver: clean-pick prune (a bruise pick is dominated by
  waiting) + parent pointers keep XII certification tractable
  under the wider gold window.

## v0.5.0 — the rows at golden hour (M5, PEAK pass)

Display max-out, no rule changes: the camera frames the rows
right of the harvest card with sky, layered ridges, a low sun
disc and halo, drifting clouds and birds above them; the far
tree line is two varied rows (scale, tint, spacing) instead of
one lollipop row; pollen motes, grass tufts and wildflowers
dress the ground; canopies carry per-tree tint and extra
authored blobs; apples hang larger; the keeper wears a red
scarf and belt and stands taller against his white ring; the
cart carries a lit lantern that warms as orchards deepen
toward dusk. The wasp patrol gains a translucent ghost wasp
and a bright gold ring on its next cell, so the step it is
about to take reads even under a canopy. Harvest card and
sign-board slimmed so more of the live orchard shows.
