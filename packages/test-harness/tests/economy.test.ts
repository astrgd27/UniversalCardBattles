// Workshop shop & campaign: compiled into module campaign data and run through the campaign runtime.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileModule } from '#engine';
import { balance, buy, finishEncounter, hasEncounters, itemBlocked, newProfile, nodeState, priceOf, startEncounter, validateCampaign, migrateProfile, type Campaign } from '#campaign';
import { build, compileBlueprint, fromBlueprint, starterEconomy } from '#maker';

const game = (tweak?: (bp: ReturnType<typeof fromBlueprint>) => void) => {
  const bp = fromBlueprint('blank');
  bp.decks.push({ ...structuredClone(bp.decks[0]), id: 'second', name: 'Second Deck' });
  bp.cards.forEach((k, i) => { k.rarity = (['common', 'common', 'uncommon', 'rare'] as const)[i % 4]; });
  bp.economy = starterEconomy(bp);
  tweak?.(bp);
  const def = compileBlueprint(bp) as any;
  return { bp, def, mod: compileModule(def), c: def.campaign as Campaign };
};

test('economy: neither part enabled means no campaign data; the starter economy validates and builds', () => {
  const bp = fromBlueprint('blank');
  assert.equal((compileBlueprint(bp) as any).campaign, undefined);
  bp.economy = starterEconomy(bp); bp.economy.shop!.enabled = false; bp.economy.campaign!.enabled = false;
  assert.equal((compileBlueprint(bp) as any).campaign, undefined);
  const { bp: b2, mod, c } = game();
  assert.deepEqual(validateCampaign(mod, c), []);
  assert.ok(build(b2).mod, build(b2).problems.map((p) => p.text).join('; '));
  assert.equal(c.currencies!.length, 2);
  assert.deepEqual(c.chapters.map((ch) => ch.nodes), [['rookie', 'rival'], ['champion', 'gauntlet']], 'tiers become chapters; runs are nodes, their battles are not');
});

test('economy: pick-one free starters, a free first pack then a price, a locked deck and a second currency', () => {
  const { mod, c } = game();
  let p = newProfile(mod, c, 7);
  assert.equal(balance(c, p, 'gold'), 100);
  assert.equal(balance(c, p, 'gems'), 0);
  p = buy(c, p, 'starter-1', mod).profile;
  assert.ok(Object.keys(p.decks).length === 1 && itemBlocked(c, p, c.shop!.find((i) => i.id === 'starter-2')!)?.startsWith('You chose'), 'choosing one starter rules out the others');
  const pack = c.shop!.find((i) => i.id === 'pack')!;
  assert.equal(priceOf(pack, p), 0, 'first pack is free');
  p = buy(c, p, 'pack', mod).profile;
  assert.equal(priceOf(pack, p), 50);
  p = buy(c, p, 'pack', mod).profile; // packs can be bought again and again
  assert.equal(balance(c, p, 'gold'), 50);
  assert.match(itemBlocked(c, p, c.shop!.find((i) => i.id === 'champ-deck')!)!, /Win Title Match first/);
  assert.match(itemBlocked(c, p, c.shop!.find((i) => i.id === 'gem-pack')!)!, /Needs 1 Gems/);
});

test('economy: battles are gated, pay rewards in each currency on a win, a smaller repeat reward, and a loss reward', () => {
  const { mod, c } = game();
  let p = buy(c, newProfile(mod, c, 3), 'starter-1', mod).profile;
  const deck = Object.keys(p.decks)[0];
  assert.equal(nodeState(c, p, 'champion'), 'locked');
  assert.ok(hasEncounters(c));
  const fight = (id: string, win: boolean) => { const s = startEncounter(mod, c, p, id, deck, 1); p = finishEncounter(c, s.profile, id, s.profile.active!.seq, { winners: [win ? 'p0' : 'p1'], reason: 'test' } as any).profile; };
  fight('rookie', false);
  assert.equal(balance(c, p, 'gold'), 105, 'loss reward');
  fight('rookie', true);
  assert.equal(balance(c, p, 'gold'), 165); assert.equal(balance(c, p, 'gems'), 1);
  fight('rookie', true);
  assert.equal(balance(c, p, 'gold'), 180, 'repeat reward');
  fight('rival', true);
  assert.equal(nodeState(c, p, 'champion'), 'open', 'tier 2 opens after both tier-1 wins');
  fight('champion', true);
  assert.equal(itemBlocked(c, p, c.shop!.find((i) => i.id === 'champ-deck')!), null, 'the locked deck is for sale after the win');
  assert.equal(c.encounters.champion.ai?.kind, 'planner');
  assert.equal(c.encounters.rookie.intro?.[0].speaker, 'The Trainee');
  assert.ok(c.encounters.rookie.outro?.length && c.encounters.rookie.defeat?.length, 'after-battle lines for a win and a loss');
});

test('economy: a shop-only game has no battles; old single-currency profiles migrate', () => {
  const { mod, c } = game((bp) => { bp.economy!.campaign!.enabled = false; });
  assert.ok(!hasEncounters(c) && c.shop!.length > 0);
  assert.deepEqual(validateCampaign(mod, c), []);
  const old = migrateProfile({ v: 1, module: 'x', currency: 40, collection: {}, decks: {}, wins: {}, bought: {}, ledger: [], seq: 0, seed: 1, active: null });
  assert.equal(old.v, 2); assert.equal(old.currency, 40);
});

// ---------------------------------------------------------------- robustness: runs, branching, bonus objectives, choices, dupes, crafting, pity
import { abandonRun, craft, craftPrice, openPack, runOf, startRun, takeChoice } from '#campaign';
const win = { winners: ['p0'], reason: 'test' } as any, lose = { winners: ['p1'], reason: 'test' } as any;
function rig() {
  const g = game();
  const c = structuredClone(g.c);
  const p0 = buy(c, newProfile(g.mod, c, 11), 'starter-1', g.mod).profile;
  return { ...g, c, p0, deck: Object.keys(p0.decks)[0] };
}
const play = (g: ReturnType<typeof rig>, p: any, id: string, won: boolean, stats?: { turns: number; life: number }) => {
  const s = startEncounter(g.mod, g.c, p, id, g.deck, 1);
  return finishEncounter(g.c, s.profile, id, s.profile.active!.seq, won ? win : lose, 'p0', stats);
};

test('runs: battles in order with one locked deck; a loss starts over; the last win pays the run reward', () => {
  const g = rig();
  g.c.encounters.r1 = { ...structuredClone(g.c.encounters.rookie), name: 'Run 1' };
  g.c.encounters.r2 = { ...structuredClone(g.c.encounters.rookie), name: 'Run 2' };
  g.c.runs = { gauntlet: { name: 'The Gauntlet', battles: ['r1', 'r2'], rewards: { first: { coins: { gems: 7 } } } } };
  g.c.chapters[0].nodes.push('gauntlet');
  assert.deepEqual(validateCampaign(g.mod, g.c), []);
  assert.equal(runOf(g.c, 'r2'), 'gauntlet');
  let p = g.p0;
  assert.throws(() => startEncounter(g.mod, g.c, p, 'r1', g.deck, 1), /start the run/);
  p = startRun(g.mod, g.c, p, 'gauntlet', g.deck);
  assert.throws(() => startEncounter(g.mod, g.c, p, 'r2', g.deck, 1), /not the next battle/);
  let r = play(g, p, 'r1', true); p = r.profile;
  assert.equal(r.run?.step, 1); assert.equal(p.run?.i, 1);
  r = play(g, p, 'r2', false); p = r.profile;
  assert.ok(r.run?.failed && !p.run, 'a loss ends the run: start over');
  p = startRun(g.mod, g.c, p, 'gauntlet', g.deck);
  p = play(g, p, 'r1', true).profile;
  r = play(g, p, 'r2', true); p = r.profile;
  assert.ok(r.run?.done && p.wins.gauntlet === 1 && balance(g.c, p, 'gems') === 7 + 2 /* r1, r2 first wins */ * 1, `run reward paid (${balance(g.c, p, 'gems')})`);
  assert.equal(nodeState(g.c, p, 'gauntlet'), 'won');
  assert.equal(abandonRun(startRun(g.mod, g.c, p, 'gauntlet', g.deck)).run, null);
});

test('branching: unlocked by any one win; a chosen path locks the other; borrowed decks need no collection', () => {
  const g = rig();
  g.c.encounters.left = { ...structuredClone(g.c.encounters.rookie), name: 'Left', requires: undefined, excludes: ['right'] };
  g.c.encounters.right = { ...structuredClone(g.c.encounters.rookie), name: 'Right', requires: undefined, excludes: ['left'] };
  g.c.encounters.after = { ...structuredClone(g.c.encounters.rookie), name: 'After', requires: undefined, requiresAny: ['left', 'right'], playerDeck: Object.keys(g.mod.decks!)[1] };
  g.c.chapters[0].nodes.push('left', 'right', 'after');
  assert.deepEqual(validateCampaign(g.mod, g.c), []);
  let p = g.p0;
  assert.equal(nodeState(g.c, p, 'after'), 'locked');
  p = play(g, p, 'left', true).profile;
  assert.equal(nodeState(g.c, p, 'right'), 'locked', 'the other path is closed');
  assert.equal(nodeState(g.c, p, 'after'), 'open', 'any one of the paths opens it');
  p.collection = {}; // the borrowed deck doesn't need owned cards
  assert.doesNotThrow(() => startEncounter(g.mod, g.c, p, 'after', 'no such deck', 1));
});

test('bonus objectives pay once; reward choices; bundles; rising prices; duplicates become currency; crafting; pity timers', () => {
  const g = rig();
  const cards = Object.keys(g.p0.collection);
  g.c.encounters.rookie.bonus = { turns: 8, life: 1, reward: { coins: { gems: 3 } } };
  g.c.encounters.rookie.rewards = { first: { choose: cards.slice(0, 3) } };
  let p = play(g, g.p0, 'rookie', true, { turns: 12, life: 5 }).profile;
  assert.equal(balance(g.c, p, 'gems'), 0, 'too slow: no bonus');
  assert.deepEqual(p.choice?.options, cards.slice(0, 3));
  const had = p.collection[cards[1]] ?? 0;
  p = takeChoice(g.c, p, cards[1]);
  assert.ok(!p.choice && p.collection[cards[1]] === had + 1, 'the chosen card is added');
  let r = play(g, p, 'rookie', true, { turns: 6, life: 5 }); p = r.profile;
  assert.ok(r.bonus && balance(g.c, p, 'gems') === 3, 'bonus met');
  p = play(g, p, 'rookie', true, { turns: 6, life: 5 }).profile;
  assert.equal(balance(g.c, p, 'gems'), 3, 'bonus is paid once');
  // bundle + rising price
  g.c.shop!.push({ id: 'bundle2', name: 'Bundle', price: 10, priceStep: 5, bundle: { packs: ['core'], coins: { gems: 2 } } });
  assert.deepEqual(validateCampaign(g.mod, g.c), []);
  const gold = balance(g.c, p, 'gold');
  p = buy(g.c, p, 'bundle2', g.mod).profile;
  assert.equal(balance(g.c, p, 'gold'), gold - 10); assert.equal(balance(g.c, p, 'gems'), 5);
  assert.equal(priceOf(g.c.shop!.find((i) => i.id === 'bundle2')!, p), 15, 'the next one costs more');
  // duplicates and crafting
  g.c.rarity = Object.fromEntries(Object.keys(g.mod.decks!).flatMap(() => []));
  g.c.dupes = { max: 2, currency: 'gems', value: { '*': 1 } };
  g.c.craft = { currency: 'gold', cost: { '*': 20 } };
  p.collection[cards[0]] = 2;
  const gems = balance(g.c, p, 'gems');
  p = takeChoice(g.c, { ...p, choice: { key: 'k', options: [cards[0]] } }, cards[0]);
  assert.ok(p.collection[cards[0]] === 2 && balance(g.c, p, 'gems') === gems + 1, 'a third copy becomes a gem');
  assert.throws(() => craft(g.c, p, cards[0]), /most copies/);
  p.collection[cards[2]] = 0;
  assert.equal(craftPrice(g.c, cards[2]), 20);
  const g2 = balance(g.c, p, 'gold');
  p = craft(g.c, p, cards[2]);
  assert.ok(p.collection[cards[2]] === 1 && balance(g.c, p, 'gold') === g2 - 20);
  // pity: a rare at least every 2 packs
  const pool = g.c.boosters!.core.slots.flatMap((s) => s.pool);
  g.c.rarity = Object.fromEntries(pool.map((x, i) => [x, i === pool.length - 1 ? 'rare' : 'common']));
  g.c.boosters!.core = { name: 'Core', slots: [{ count: 2, pool: pool.slice(0, -1) }, { count: 1, pool }], pity: { every: 2, rarity: 'rare' } };
  const rare = pool[pool.length - 1];
  const pp = structuredClone(p);
  let sawRare = 0;
  for (let i = 0; i < 6; i++) { const got = openPack(g.c, pp, 'core', [i + 1, 7, 9, 13]); if (got.includes(rare)) sawRare++; else assert.ok((pp.pity!.core ?? 0) < 2, 'never two packs in a row without a rare'); }
  assert.ok(sawRare >= 3, `pity guarantees rares (${sawRare})`);
});

test('Workshop economy: twists, boss phases, runs, cards and bundles compile; the stuck-player check catches dead ends', async () => {
  const { economyIssues } = await import('#maker');
  const { bp, mod, c } = game((b) => {
    const unit = b.cards.find((k) => b.types.find((t) => t.id === k.type)?.role === 'unit')!.id;
    const e = b.economy!.campaign!.encounters;
    e[0].twists = { oppLife: 5, myCards: 1, oppUnit: unit };
    e[2].boss = { at: 'life', n: 10, say: 'Enough!', aggressive: true, summon: unit };
    e[0].choose = [unit]; e[0].cards = [unit];
    e.push({ ...structuredClone(e[0]), id: 'g1', name: 'Gauntlet 1', twists: undefined }, { ...structuredClone(e[0]), id: 'g2', name: 'Gauntlet 2', twists: undefined });
    b.economy!.campaign!.runs = [{ id: 'gauntlet', name: 'Gauntlet', battles: ['g1', 'g2'], tier: 2, requires: ['rookie'], first: { gems: 5 } }];
    b.economy!.shop!.items.push({ id: 'single', name: 'A Card', kind: 'card', ref: unit, price: 20, repeat: 3 }, { id: 'bndl', name: 'Bundle', kind: 'bundle', ref: '', price: 80, repeat: 'forever', priceStep: 10, bundle: { packs: ['core', 'core'], coins: { gems: 1 } } });
    b.economy!.dupes = { max: 3, currency: 'gems', value: { common: 1, rare: 3 } };
    b.economy!.craft = { currency: 'gold', cost: { common: 20, rare: 80 } };
    b.economy!.shop!.boosters[0].pity = { every: 3, rarity: 'rare' };
  });
  assert.deepEqual(validateCampaign(mod, c), []);
  assert.ok(build(bp).mod, build(bp).problems.filter((p) => p.level === 'bug').map((p) => p.text).join('; '));
  const r = c.encounters.rookie, ch = c.encounters.champion;
  assert.ok((r.scenario!.setup as any[]).some((x) => x[0] === 'inc' && x[3] === 5) && (r.scenario!.setup as any[]).some((x) => x[0] === 'create'));
  assert.equal(ch.scenario!.triggers![0].on, 'changed');
  assert.deepEqual(ch.ai?.phases?.['2'], { bias: { attack: 3 } });
  assert.ok(c.runs!.gauntlet.battles.length === 2 && c.chapters.some((x) => x.nodes.includes('gauntlet')) && !c.chapters.some((x) => x.nodes.includes('g1')), 'run battles are only reached through the run');
  assert.ok(c.shop!.find((i) => i.id === 'single')?.card && c.shop!.find((i) => i.id === 'bndl')?.bundle?.packs?.length === 2);
  assert.ok(c.dupes && c.craft && c.boosters!.core.pity, 'duplicates, crafting and pity reach the module');
  // the match really starts with the twists
  const p = buy(c, newProfile(mod, c, 2), 'starter-1', mod).profile;
  const s = startEncounter(mod, c, p, 'rookie', Object.keys(p.decks)[0], 3);
  assert.ok(s.opts.scenario, 'scenario passed to the match');
  // stuck-player check
  const bad = structuredClone(bp);
  bad.economy!.campaign!.encounters[0].requires = ['champion']; // rookie <-> champion: a circle
  bad.economy!.shop!.items = bad.economy!.shop!.items.filter((i) => i.kind !== 'bundle'); // bundles keep paying gems, so drop it here
  delete bad.economy!.dupes; // and so do duplicates
  bad.economy!.shop!.items.push({ id: 'gemmy', name: 'Gem Hoard', kind: 'booster', ref: 'core', price: 999, currency: 'gems', repeat: 'once' });
  const iss = economyIssues(bad).map((q) => q.text).join('\n');
  assert.match(iss, /can never be unlocked/);
  assert.match(iss, /Nobody can ever afford "Gem Hoard"/);
  assert.equal(economyIssues(bp).filter((q) => q.level === 'bug').length, 0, 'the example has no dead ends');
});

test('boosters: slots by set, hand-picked cards and per-card weights compile and draw as configured', async () => {
  const { slotPool, slotOdds, setsOf } = await import('#maker');
  const { openBooster } = await import('#campaign');
  const { seedRng } = await import('#engine');
  const { bp, mod, c } = game((b) => {
    const units = b.cards.filter((k) => b.types.find((t) => t.id === k.type)?.role === 'unit');
    units[0].set = 'Base'; units[1].set = 'Base'; units[2].set = 'Expansion';
    b.economy!.shop!.boosters.push(
      { id: 'base', name: 'Base Pack', slots: [{ count: 3, set: 'Base' }] },
      { id: 'hand', name: 'Hand-picked', slots: [{ count: 50, cards: [units[0].id, units[1].id, units[2].id], weights: { [units[0].id]: 8, [units[2].id]: 0 } }] });
    b.economy!.shop!.items.push({ id: 'b1', name: 'Base Pack', kind: 'booster', ref: 'base', price: 10, repeat: 'forever' }, { id: 'b2', name: 'Hand-picked', kind: 'booster', ref: 'hand', price: 10, repeat: 'forever' });
  });
  const units = bp.cards.filter((k) => bp.types.find((t) => t.id === k.type)?.role === 'unit');
  assert.deepEqual(setsOf(bp), ['Base', 'Expansion']);
  assert.deepEqual(slotPool(bp, { count: 1, set: 'Base' }).sort(), [units[0].id, units[1].id].sort());
  const hand = bp.economy!.shop!.boosters.find((b) => b.id === 'hand')!.slots[0];
  assert.deepEqual(slotPool(bp, hand).sort(), [units[0].id, units[1].id].sort(), 'weight 0 means never');
  assert.ok(Math.abs(slotOdds(bp, hand).find((o) => o.id === units[0].id)!.p - 8 / 9) < 1e-9);
  assert.deepEqual(validateCampaign(mod, c), []);
  assert.deepEqual(c.boosters!.hand.slots[0].weights, { [units[0].id]: 8 });
  const drawn = openBooster(c, 'hand', seedRng(5));
  const heavy = drawn.filter((x) => x === units[0].id).length;
  assert.ok(!drawn.includes(units[2].id) && heavy > 30, `weights steer the draws (${heavy}/50)`);
  // an empty slot is a build bug
  const bad = structuredClone(bp);
  bad.economy!.shop!.boosters.push({ id: 'none', name: 'Empty', slots: [{ count: 2, set: 'Nope' }] });
  assert.ok(build(bad).problems.some((p) => /can give no cards/.test(p.text)));
});
