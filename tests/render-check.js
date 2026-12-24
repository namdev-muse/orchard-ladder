// The Orchard Ladder v0.5.0 — headless render check: sign-board
// menu over the live orchard, keyboard playthrough of orchard I
// at par, named denials, orchard III mid-play, settings wiring,
// size sweep (1280x720 / 2560x1080 / 1080x2340) with screenshots
// for the eye.
import path from 'node:path';
import fs from 'node:fs';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';

const { check, summary } = makeChecker('render-check');
const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');

async function shotCheck(game, file) {
  const ok = await game.shot(file);
  const size = ok && fs.existsSync(file) ? fs.statSync(file).size : 0;
  check(`screenshot ${path.basename(file)} captured (${size} bytes)`, ok && size > 20000);
}

const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__orchard.state());

try {
  await game.goto('?unlock=1');
  let s = await state();
  check('hook reports version 0.5.0', s.version === '0.5.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('twelve orchard cards', await page.locator('.orchard-card').count() === 12);
  check('sealed rule chips on menu',
    await page.locator('#menu-chips .chip.sealed').count() === 3);
  await page.waitForTimeout(700);
  await shotCheck(game, path.join(SHOTS, 'menu-1280x720.png'));

  // Start orchard I from its card; unload-empty denial named + free.
  await page.locator('.orchard-card').first().click();
  await page.waitForTimeout(500);
  s = await state();
  check('orchard I starts in play', s.screen === 'play' && s.level === 1, JSON.stringify(s));
  check('sealed chips in HUD', s.sealedChips === 3, String(s.sealedChips));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  s = await state();
  check('unload empty crate denied by name, no move spent',
    s.moves === 0 && /crate is empty/.test(s.readout), s.readout);
  await shotCheck(game, path.join(SHOTS, 'orchard1-1280x720.png'));

  // Keyboard playthrough at par 11:
  // right, right, up, pick gold, wait, pick gold, down, pick, left, left, unload.
  const keys = ['d', 'd', 'w', ' ', '.', ' ', 's', ' '];
  for (const k of keys) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('crate full of gold after three picks',
    s.crate === 3 && s.crateRipe === 3 && s.moves === 8, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard1-crate-1280x720.png'));
  for (const k of ['a', 'a']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__orchard.state().screen === 'win', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  s = await state();
  check('orchard I harvested at par 11, rank S, win screen',
    s.screen === 'win' && s.moves === 11 && s.rank === 'S' && s.deliveredRipe === 3,
    JSON.stringify(s));
  check('win overlay visible', await page.locator('#win').isVisible());
  await shotCheck(game, path.join(SHOTS, 'win-1280x720.png'));

  // Next orchard: pick with no tree beside is denied; R restarts.
  await page.locator('#next-btn').click();
  await page.waitForTimeout(500);
  s = await state();
  check('orchard II starts', s.screen === 'play' && s.level === 2, JSON.stringify(s));
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  s = await state();
  check('pick with no tree in reach denied by name, free',
    s.moves === 0 && /Too far/.test(s.readout), s.readout);
  await page.keyboard.press('w');
  await page.waitForTimeout(300);
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  s = await state();
  check('R restarts free', s.moves === 0 && s.level === 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard2-1280x720.png'));

  // Pause + settings wiring.
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  check('pause overlay shows', await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(250);
  check('resume hides pause', !(await page.locator('#pause').isVisible()));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Esc returns to sign-board', (await state()).screen === 'menu');
  await page.locator('#settings-btn').click();
  await page.waitForTimeout(250);
  check('settings overlay shows', await page.locator('#settings').isVisible());
  await page.locator('#set-shake').check();
  await page.locator('#set-flash').check();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('orchard-ladder-settings') || '{}'));
  check('settings persist (reduce shake + flashing)',
    saved.reduceShake === true && saved.reduceFlash === true, JSON.stringify(saved));
  await page.locator('#settings .close-btn').click();
  await page.waitForTimeout(250);

  // Orchard III mid-play via deep link + hook actions.
  await game.goto('?level=3&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard III deep link starts, par 24',
    s.screen === 'play' && s.level === 3 && s.par === 24, JSON.stringify(s));
  const acts = [
    { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
    { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 0, dy: -1 },
    { type: 'pick', tree: 0 }, { type: 'move', dx: 1, dy: 0 },
  ];
  for (const a of acts) {
    await page.evaluate((action) => window.__orchard.act(action), a);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('orchard III mid-play state sane',
    s.level === 3 && s.moves === 6 && s.status === 'playing' && s.crateRipe === 1, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard3-1280x720.png'));

  // Orchard VI (M2 climax): deep link, evening rows, pick arrow.
  await game.goto('?level=6&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard VI deep link starts, par 45 quota 8',
    s.screen === 'play' && s.level === 6 && s.par === 45 && s.quota === 8, JSON.stringify(s));
  // Walk beside the ladder tree (2,1): right, up from (1,3).
  for (const k of ['d', 'w']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('pick arrow targets the adjacent tree in orchard VI',
    s.moves === 2 && s.pickTarget === 0, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard6-1280x720.png'));
  // Orchard IV evening rows for the relight evidence.
  await game.goto('?level=4&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard IV deep link starts, par 29', s.level === 4 && s.par === 29, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard4-1280x720.png'));

  // Orchard XII (M3 climax) + VIII (middle): deep links, dusk rows.
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard XII deep link starts, par 64 quota 10',
    s.screen === 'play' && s.level === 12 && s.par === 64 && s.quota === 10, JSON.stringify(s));
  for (const k of ['d', 'w']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('pick arrow targets the adjacent tree in orchard XII',
    s.moves === 2 && s.pickTarget === 0, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard12-1280x720.png'));
  await game.goto('?level=8&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard VIII deep link starts, par 47, wasp chip live',
    s.level === 8 && s.par === 47 && s.liveChips === 1, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard8-1280x720.png'));
  // M4 rule levels: VII weight chip, IX wind chip + gust countdown,
  // XII all three live; beside-cart readout at spawn (start is
  // beside the cart in every orchard).
  await game.goto('?level=7&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard VII weight chip live, beside cart at spawn',
    s.level === 7 && s.liveChips === 1 && s.besideCart === true &&
    /Beside the cart/.test(s.pickReadout), JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard7-1280x720.png'));
  await game.goto('?level=9&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard IX wind chip live with gust countdown',
    s.level === 9 && s.liveChips === 1 && s.gustIn === 4, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'orchard9-1280x720.png'));
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('orchard XII all three rule chips live',
    s.level === 12 && s.liveChips === 3 && s.sealedChips === 0, JSON.stringify(s));

  // Size sweep: ultrawide + portrait, menu and active play
  // (orchard XII is the widest grid, so it owns the sweep).
  await game.goto('?level=12&unlock=1');
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'orchard12-2560x1080.png'));
  await game.goto('?unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-1080x2340.png'));
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(600);
  s = await state();
  check('portrait orchard XII starts', s.screen === 'play' && s.level === 12);
  await shotCheck(game, path.join(SHOTS, 'orchard12-1080x2340.png'));

  check('no console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() ? 1 : 0);
