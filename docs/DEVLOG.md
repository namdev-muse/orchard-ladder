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
