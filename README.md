# The Orchard Ladder

A 3D orchard harvest puzzle. Walk the rows, pick each apple in its
gold moment, fill the crate and cart the quota home before dusk.

**Play:** https://namdev-muse.github.io/orchard-ladder/

![The sign-board over the late-afternoon orchard](docs/screenshots/menu-1280x720.png)
![Harvesting the first rows](docs/screenshots/orchard1-1280x720.png)

## How to play

Every step, pick, unload and wait costs a move — and every apple
ripens one step per move: **green → blush → ripe gold → overripe**.
Gold lasts three moves; blush warns for the two before. Picking gold
scores; picking early or late bruises the fruit, and the cart
forgives only so much bruising.

- **WASD / arrow keys** (or click a neighbouring patch) — walk the rows
- **Space** (or click a tree beside you) — pick; **Tab** chooses between two trees in reach
- **Enter** (or click the cart beside you) — unload the crate
- **.** — wait a move while fruit blushes
- **Q / E** — turn the view · **R** — restart free · **P** — pause · **M** — mute

Meet the ripe quota before the move budget (dusk) runs out. Rank
S/A/B is graded against solver par; bruised fruit caps the stamp.
Every refusal is named and free.

## Orchards (v0.4.0)

| # | Orchard | Quota | Par | Dusk |
|---|---------|-------|-----|------|
| I | The First Rows | 3 gold | 11 | 17 |
| II | The Blush Rows | 4 gold | 16 | 22 |
| III | The Keeper's Round | 5 gold, no bruising | 24 | 31 |
| IV | The Long Rows | 5 gold | 29 | 37 |
| V | The Amber Rows | 7 gold, no bruising | 38 | 54 |
| VI | The Dusk Rows | 8 gold, no bruising | 45 | 62 |
| VII | The Ladder Rows | 6 gold, crate weight | 38 | 50 |
| VIII | The Wasp Rows | 8 gold, no bruising, wasps | 47 | 64 |
| IX | The Wind Rows | 9 gold, no bruising, wind | 63 | 76 |
| X | The Heavy Rows | 10 gold, no bruising, all rules | 72 | 86 |
| XI | The Lantern Rows | 10 gold, no bruising, all rules | 72 | 86 |
| XII | The Last Rows | 10 gold, no bruising, all rules | 64 | 78 |

Pars are certified by an exact A* solver in `tests/bot.js`
(admissible heuristic: picks + unloads + travel still owed); a
seeded random bot clears 0.00% of every orchard, and
one-strategy bots (always-pick-nearest, no-input) fail
everywhere. From orchard IV the quotas force at least two
return trips, the bruise allowance tightens to none, and the
rows relight toward evening orchard by orchard — delivered
fruit piles crate by crate in the cart, and a bobbing gold
arrow marks the tree Space would pick from.

Orchards VII–XII bind the depth rules one at a time, then all
together: **crate weight** at VII (with two aboard the crate is
too heavy to climb for high, haloed fruit — take high apples
while the crate is light), the **wasp patrol** at VIII (wasps
circle their trees; picking while one hovers on or beside your
patch — the red ring — is refused), and **wind gusts** at IX
(every four moves a gust shakes down overripe fruit and any
gold left hanging; fresh gold holds, and the harvest card
counts the gust down). X–XII bind all three. Ablation-tested:
with the rules switched off, every orchard VII–XII solves
strictly under its par (35/46/60/68/61/62 against
38/47/63/72/72/64), and an identity-blind greedy bot that
ignores height, wasps and gusts loses all six.

The keeper's own patch is ringed white, the four step cells are
cream pads drawn through the canopies (diagonals are not
beside), and the cart rings green only when Enter will really
unload — the harvest card names what Space and Enter would do
before you press them.

## Tech

- Three.js 0.160.0 pinned via jsdelivr importmap, no build step,
  static files on GitHub Pages. Desktop-first; portrait never clips.
- Pure deterministic sim in `physics.js` (no DOM, no randomness):
  movement, ripening, picking, crate/cart verdicts, ranks. The
  browser only renders and animates it.
- ACES tone mapping, shadow-casting sun, authored trees/cart/keeper,
  crate-label UI kit, synthesized Web Audio SFX, settings for sound,
  volume, reduce shake and reduce flashing.
- Tests: `npm test` (smoke + bot + tail-check),
  `npm run render-check` (headless keyboard playthrough + size sweep
  screenshots). `?level=N` / `?unlock=1` deep links exist for
  playtests and are not part of the player UI.

## License

MIT — see [LICENSE](LICENSE).
