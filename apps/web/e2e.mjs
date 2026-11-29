// Browser smoke test over the real UI: Workshop (every station, recipes, surprise games, undo, AI lab, playtest,
// publish) -> the published game in the library -> setup -> a full AI match -> deckbuilder, gallery -> phone and tablet widths.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // pre-installed globally in CI images; else: npm i -D playwright

const port = 4179;
const server = spawn('npx', ['vite', 'preview', '--config', 'apps/web/vite.config.ts', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
const fail = [];
const ok = (c, msg) => { if (!c) fail.push(msg); };
try {
  await new Promise((r) => setTimeout(r, 1500));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (e) => fail.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${port}/`);
  ok(await page.isVisible('[data-act=maker]'), 'library shows the Game Maker');

  // ---- Workshop
  await page.click('[data-act=maker]');
  await page.click('[data-act=mk-new]');
  await page.click('[data-blueprint=blank]');
  ok(await page.isVisible('.mk-bugs.good'), 'blank game builds');
  for (const st of ['identity', 'shelf', 'frames', 'types', 'board', 'turn', 'rules', 'keywords', 'cards', 'decks', 'shop', 'campaign', 'test', 'publish', 'lab']) {
    await page.click(`[data-station=${st}]`);
    ok(await page.isVisible('.mk-main'), `station ${st} renders`);
  }
  await page.click('[data-station=cards]');
  await page.click('.mk-grid .card >> nth=2');
  await page.click('[data-act=mk-ability]');
  ok(await page.isVisible('.mk-bugs.good'), 'still builds after adding an ability');
  // ability builder lists: most used first, and options the game can't use (meters, here) are left out
  ok((await page.getAttribute('select[aria-label="Do"] optgroup >> nth=0', 'label')) === 'Most used', 'effects list starts with the most used');
  ok((await page.locator('select[aria-label="Do"] option[value="meter"]').count()) === 0, 'no meter effect without a meter');
  await page.selectOption('select[aria-label="Do"] >> nth=0', 'damage');
  await page.click('[data-act=mk-build-target] >> nth=0');
  ok(await page.isVisible('.mk-pick') && await page.isVisible('.mk-bugs.good'), 'target builder opens and the game still builds');
  // mechanic sub-options: add a recipe, then cycle one of its options with the arrows
  await page.click('[data-station=shelf]');
  await page.click('[data-recipe=heat]');
  const heatVal = async () => page.textContent('[data-opt="meter.heat.limit"] .mk-opt-val');
  const before = await heatVal();
  await page.click('[data-opt="meter.heat.limit"] [aria-label^=Next]');
  ok((await heatVal()) !== before && await page.isVisible('.mk-bugs.good'), 'recipe sub-option arrows change the value');
  await page.click('[data-station=cards]');
  if (!(await page.locator('select[aria-label="Do"]').count())) await page.click('.mk-grid .card >> nth=2');
  ok((await page.locator('select[aria-label="Do"] option[value="meter"]').count()) > 0, 'the meter effect appears once the game has a meter');
  // Script Lab: import pasted script JSON
  await page.click('[data-station=lab]');
  await page.click('.mk-script-io summary');
  await page.fill('[aria-label="Paste script JSON"]', JSON.stringify({ format: 'ucb-script', v: 1, advanced: { triggers: [{ on: 'turnStart', do: [] }], functions: { twice: { params: ['$x'], body: ['*', '$x', 2] } } } }));
  await page.click('[data-act=mk-paste-scripts]');
  ok((await page.textContent('.mk-script-report')).includes('1 trigger added') && await page.isVisible('.mk-bugs.good'), 'Script Lab imports pasted scripts');
  ok(!(await page.isDisabled('[data-act=mk-export-scripts]')), 'Script Lab export is enabled once there are scripts');
  await page.click('[data-station=test]');
  ok((await page.textContent('.mk-main')).includes('Balance check'), 'balance check panel');
  await page.click('[data-act=mk-sim]');
  await page.waitForSelector('.mk-report', { timeout: 180000 });
  ok((await page.textContent('.mk-report')).includes('10 AI games'), 'AI lab report');
  await page.click('[data-act=mk-play]');
  await page.waitForSelector('.hud-status', { timeout: 20000 });
  await page.click('[data-act=mk-back]');
  // optional shop and campaign: an example fills both, the game still builds, battles and items are listed
  await page.click('[data-station=shop]');
  await page.click('[data-act=mk-example-economy]');
  ok(await page.isVisible('.mk-bugs.good') && (await page.locator('.mk-shop-item').count()) >= 3, `shop example builds (${await page.textContent('.mk-bugs')})`);
  await page.selectOption('[data-act=mk-slot-mode] >> nth=0', 'hand');
  ok((await page.locator('.mk-cardpick').count()) > 0 && (await page.locator('.mk-odds').count()) > 0 && await page.isVisible('.mk-bugs.good'), 'a pack slot can hand-pick cards, with likelihoods');
  await page.click('[data-station=campaign]');
  ok((await page.locator('.mk-battle').count()) === 5, 'campaign example has five battles');
  ok(await page.isVisible('[data-check=ok]'), 'the stuck-player check passes on the example');
  ok((await page.locator('.mk-run').count()) === 1, 'the example has a battle run');
  ok(!(await page.isVisible('.mk-battle[open] [data-act=mk-boss]')), 'boss phase is folded away until opened');
  await page.click('.mk-battle[open] [data-fold$=":boss"] > summary');
  await page.click('.mk-battle[open] [data-act=mk-boss]');
  ok(await page.isVisible('.mk-battle[open] [data-fold$=":boss"][open] .mk-fold-state.on'), 'boss phase opens, turns on and stays open after the edit');
  await page.click('.mk-battle[open] [data-act=mk-boss]');
  await page.click('.mk-battle[open] [data-act=mk-play-battle]');
  ok(await page.isVisible('.versus'), 'playtest a single battle from the Workshop');
  await page.click('[data-act=mk-back]');
  ok(await page.isVisible('.mk-main'), 'back in the Workshop');
  await page.click('[data-station=campaign]');
  await page.click('[data-station=publish]');
  ok(await page.isVisible('.mk-rules'), 'rulebook renders');
  await page.click('[data-act=mk-publish]');
  await page.click('text=← Projects');

  // Guided setup: pick a few answers, skip the rest, create the game; it builds and opens in the Workshop.
  await page.click('[data-act=mk-new]');
  await page.click('[data-blueprint=wizard]');
  await page.fill('#wiz-name', 'Wizard Wars');
  await page.selectOption('#wiz-colors', '3');
  await page.click('[data-wopt=scifi]');
  await page.click('[data-act=wiz-next]');
  await page.click('[data-act=wiz-next]'); // starter set: default
  await page.click('[data-wopt=lands]');
  await page.click('[data-act=wiz-next]');
  await page.click('[data-act=wiz-skip]'); // resource extras
  await page.click('[data-wopt=block]');
  await page.click('[data-act=wiz-next]');
  await page.click('[data-wopt=mass]');
  ok(await page.getAttribute('[data-wopt=mass]', 'aria-checked') === 'true', 'multi-pick toggles on');
  await page.click('[data-act=wiz-finish]');
  ok(await page.isVisible('.mk-wreview .chip.good'), `wizard review builds (${await page.textContent('.mk-wstats')})`);
  ok((await page.textContent('.mk-wsums')).includes('Attack & block'), 'review shows the picked combat');
  await page.click('[data-act=wiz-create]');
  ok(await page.isVisible('.mk-bugs.good'), `wizard game builds in the Workshop (${await page.textContent('.mk-bugs')})`);
  ok((await page.textContent('.mk-top h2')) === 'Wizard Wars', 'wizard game is named');
  await page.click('text=← Projects');

  // Surprise games and stacked recipes all build; undo takes a recipe back.
  for (let i = 0; i < 3; i++) {
    await page.click('[data-act=mk-new]');
    await page.click('[data-blueprint=surprise]');
    ok(await page.isVisible('.mk-bugs.good'), `surprise game ${i} builds (${await page.textContent('.mk-bugs')})`);
    await page.click('text=← Projects');
  }
  await page.click('[data-act=mk-new]');
  await page.click('[data-blueprint=blank]');
  await page.click('[data-station=shelf]');
  for (const r of ['inkwell', 'quest', 'shields', 'twinArenas', 'keywordKit', 'growth', 'restore', 'songs', 'restrictions', 'conditions', 'prevention', 'banish', 'stadium']) {
    await page.click(`[data-recipe=${r}]`);
    ok(await page.isVisible('.mk-bugs.good'), `still builds after recipe ${r} (${await page.textContent('.mk-bugs')})`);
  }
  const nCards = async () => { await page.click('[data-station=cards]'); return parseInt(await page.textContent('.mk-cards .sl-count'), 10); };
  const cardsBefore = await nCards();
  await page.click('[data-station=shelf]');
  await page.click('[data-recipe=traps]');
  ok(await nCards() > cardsBefore, 'traps recipe adds a card');
  await page.click('[data-act=mk-undo]');
  ok(await nCards() === cardsBefore, 'undo removes it again');
  await page.setViewportSize({ width: 390, height: 844 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Workshop on a phone: no sideways scroll');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Generation Wars (default module): a full AI match, then a remix in the Workshop
  ok(await page.isVisible('[data-module=generation-wars]'), 'Generation Wars in the library');
  await page.click('[data-module=generation-wars]');
  await page.click('[data-menu=play]');
  for (const i of [1, 2]) await page.click(`[data-seat="${i}"] .seg button:text-is("Random")`);
  await page.check('text=Fast AI');
  await page.click('text=Start match');
  await page.waitForSelector('.gameover', { timeout: 180000 });
  const gw = await page.evaluate(() => ({ r: window.__ucb.match.s.result, t: window.__ucb.match.s.turn.n }));
  console.log(`generation-wars: ${JSON.stringify(gw.r)} after ${gw.t} turns`);
  await page.click('.gameover >> text=Game menu');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Generation Wars remix builds in the Workshop (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('[data-station=cards]');
  ok(parseInt(await page.textContent('.mk-cards .sl-count'), 10) >= 60, 'remix has all the cards');
  ok((await page.$$eval('.mk-grid .card', (c) => c.length)) <= 48 && await page.isVisible('.mk-cards [data-act=sl-next]'), 'the card list is paged');
  await page.fill('.mk-cards .sl-search', 'rune');
  const found = await page.$$eval('.mk-grid .card', (c) => c.length);
  ok(found > 0 && found < 60, `card search narrows the list (${found})`);
  await page.fill('.mk-cards .sl-search', '');
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Storyweavers: in the library, and its remix builds in the Workshop (places, shift, rhymes)
  ok(await page.isVisible('[data-module=storyweavers]'), 'Storyweavers in the library');
  await page.click('[data-module=storyweavers]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Storyweavers remix builds (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Arcade Showdown: in the library, and its remix builds in the Workshop (skill checks, zone combat)
  ok(await page.isVisible('[data-module=arcade-showdown]'), 'Arcade Showdown in the library');
  await page.click('[data-module=arcade-showdown]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Arcade Showdown remix builds (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Lairbreakers: in the library, and its remix builds in the Workshop (asymmetric runs)
  ok(await page.isVisible('[data-module=lairbreakers]'), 'Lairbreakers in the library');
  await page.click('[data-module=lairbreakers]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Lairbreakers remix builds (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Taste Dimension: in the library, and its remix builds in the Workshop
  ok(await page.isVisible('[data-module=taste-dimension]'), 'Taste Dimension in the library');
  await page.click('[data-module=taste-dimension]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Taste Dimension remix builds (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Crystal Circuit: in the library, and its remix builds in the Workshop
  ok(await page.isVisible('[data-module=crystal-circuit]'), 'Crystal Circuit in the library');
  await page.click('[data-module=crystal-circuit]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Crystal Circuit remix builds (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Looboo: in the library, and its remix builds in the Workshop
  ok(await page.isVisible('[data-module=looboo]'), 'Looboo in the library');
  await page.click('[data-module=looboo]');
  await page.click('[data-menu=remix]');
  ok(await page.isVisible('.mk-bugs.good'), `Looboo remix builds in the Workshop (${await page.textContent('.mk-bugs').catch(() => '')})`);
  await page.click('[data-station=keywords]');
  ok(await page.isVisible('text=Status effects'), 'status effects panel');
  await page.click('text=← Projects');
  await page.click('text=← Library');

  // ---- Ringworld Rumble: in the library, its menu offers the Workshop
  ok(await page.isVisible('[data-module=ringworld-rumble]'), 'Ringworld Rumble in the library');
  await page.click('[data-module=ringworld-rumble]');
  ok(await page.isVisible('[data-menu=remix]'), 'Ringworld Rumble can be edited in the Workshop');
  await page.click('text=← Library');

  // ---- the published game, played like any module
  ok(await page.isVisible('[data-module=my-card-game]'), 'published game in the library');
  await page.click('[data-module=my-card-game]');
  await page.click('[data-menu=play]');
  for (const i of [1, 2]) await page.click(`[data-seat="${i}"] .seg button:text-is("Random")`);
  await page.check('text=Fast AI');
  await page.click('text=Start match');
  await page.waitForSelector('.gameover', { timeout: 120000 });
  const r = await page.evaluate(() => ({ r: window.__ucb.match.s.result, t: window.__ucb.match.s.turn.n }));
  console.log(`my-card-game: ${JSON.stringify(r.r)} after ${r.t} turns`);
  await page.click('.gameover >> text=Game menu');
  // the published game's shop and campaign: claim a free starter, get the first pack free, see a locked deck
  ok(await page.isVisible('[data-menu=campaign]') && await page.isVisible('[data-menu=shop]'), 'published game has Campaign and Shop');
  await page.click('[data-menu=campaign]');
  await page.click('text=Begin campaign');
  await page.click('[data-camp=shop]');
  await page.click('[data-buy=starter-1]');
  await page.click('text=Collect');
  ok((await page.textContent('[data-item=pack] .price')).includes('Free'), 'first pack is a free promo');
  await page.click('[data-buy=pack]');
  await page.click('text=Collect');
  ok((await page.textContent('[data-item=pack] .price')).includes('50'), 'then it has its price');
  ok((await page.textContent('[data-buy=champ-deck]')).includes('Win Title Match first'), 'a deck locked behind a campaign win');
  ok((await page.locator('.money.wallet .coin').count()) === 2, 'wallet shows both currencies');
  ok(await page.isVisible('[data-item=bundle]'), 'a bundle is for sale');
  await page.click('[data-tab=craft]');
  ok((await page.locator('[data-craft]').count()) > 0, 'crafting lists cards');
  await page.click('[data-tab=buy]');
  await page.click('text=← My Card Game').catch(() => page.goBack());
  await page.click('[data-menu=campaign]');
  ok(await page.isVisible('[data-node=gauntlet]'), 'the run is on the campaign map');
  ok(await page.isVisible('[data-act=export-progress]') || (await page.locator('.save-tools').count()) > 0, 'saved-progress tools');
  await page.click('text=← My Card Game').catch(() => page.goBack());
  await page.click('[data-menu=decks]');
  ok(await page.isVisible('.screen'), 'deckbuilder opens');
  // collection and deck are separate: pick a starter deck to copy, add from the collection, remove from the deck list
  const starter = await page.$eval('[data-act=db-pick] optgroup[label^="Starter"] option', (o) => o.value);
  await page.selectOption('[data-act=db-pick]', starter);
  ok((await page.locator('.db-deck .dl-row').count()) > 0, 'the deck list shows the copied deck');
  ok((await page.locator('.db-pool [data-pool]').count()) <= 24, 'the collection is paged');
  const count = async () => Number(await page.textContent('.db-count strong'));
  const n0 = await count();
  await page.click('.db-pool .db-card:not(.full) .card >> nth=0');
  ok((await count()) === n0 + 1, 'clicking a collection card adds it');
  await page.click('.db-deck .dl-row >> nth=0 >> .dl-cost', { button: 'right' });
  ok(await page.locator('.peek .card').isVisible(), 'right-clicking a deck row shows the card up close');
  await page.keyboard.press('Escape');
  await page.click('.db-deck .dl-row >> nth=0 >> button.dl-name');
  ok(await page.locator('.peek .card').isVisible(), 'tapping a deck card name shows the card');
  await page.click('.peek');
  await page.click('.db-deck .dl-row >> nth=0 >> button[aria-label^=Remove]');
  ok((await count()) === n0, 'the deck list removes it');
  await page.click('text=← My Card Game').catch(() => page.goBack());
  await page.click('[data-menu=gallery]');
  ok(await page.$$eval('.card', (c) => c.length) >= 5, 'gallery shows the cards');
  await page.click('text=← My Card Game').catch(() => page.goBack());
  await page.click('[data-menu=play]');
  await page.click('[data-seat="2"] .seg button:text-is("AI")');
  await page.click('text=Start match');
  await page.waitForSelector('.hud-status.go', { timeout: 30000 });
  ok(await page.isVisible('.logdock'), 'log is docked beside the table');
  await page.click('[data-act=log]');
  ok(!(await page.isVisible('.logdock')), 'log can be hidden');
  await page.click('[data-act=log]');
  ok(await page.isVisible('.phase-strip li.on'), 'phase strip shows the current phase');
  const passText = await page.textContent('[data-act=pass]').catch(() => '');
  ok(/Next:|End turn|Continue|No response|Keep|Mulligan/.test(passText ?? '') || await page.isVisible('.dock .opt'), `pass button says what it does (${passText})`);
  const card = await page.$('.hand.mine .card');
  if (card) {
    let zoom = false; // the table may redraw under the pointer (AI beats), so hover again until the zoom shows
    for (let i = 0; i < 5 && !zoom; i++) { await page.mouse.move(0, 0); const c2 = await page.$('.hand.mine .card'); if (c2) await c2.hover().catch(() => {}); zoom = await page.waitForSelector('#hover-zoom', { timeout: 400 }).then(() => true, () => false); }
    ok(zoom, 'hovering a card zooms it');
  }
  await page.setViewportSize({ width: 834, height: 1194 });
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'table on a tablet: no sideways scroll');
  await browser.close();
} finally {
  server.kill();
}
console.log(fail.length ? `FAIL\n${fail.join('\n')}` : 'e2e OK');
process.exitCode = fail.length ? 1 : 0;
