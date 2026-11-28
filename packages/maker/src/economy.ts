// Shop and campaign: compiles the blueprint's economy (currencies, boosters, shop items, campaign encounters) into the
// module's campaign data (see packages/campaign). Both parts are optional; a game with neither gets no campaign at all.
import type { BoosterSlotBP, Blueprint, CardBP, EncounterBP } from './blueprint.ts';

const NON_COLLECTIBLE = ['token', 'leader', 'resource'];
const roleOf = (bp: Blueprint, c: CardBP) => bp.types.find((t) => t.id === c.type)?.role ?? 'unit';
export const shopOn = (bp: Blueprint) => !!bp.economy?.shop?.enabled;
export const campaignOn = (bp: Blueprint) => !!bp.economy?.campaign?.enabled;

/** The cards a booster slot can give (collectible cards matching its rarity, type and color, or its card list). */
export function slotPool(bp: Blueprint, s: BoosterSlotBP): string[] {
  const pool = s.cards?.length ? [...new Set(s.cards)].filter((id) => bp.cards.some((c) => c.id === id))
    : bp.cards.filter((c) => !NON_COLLECTIBLE.includes(roleOf(bp, c)) && (!s.rarity || (c.rarity ?? 'common') === s.rarity) && (!s.type || c.type === s.type) && (!s.color || c.color === s.color)
      && (!s.set || c.set === s.set)).map((c) => c.id);
  return pool.filter((id) => (s.weights?.[id] ?? 1) > 0); // weight 0 = never
}
/** The chance (0-1) of each card on one draw of a slot. */
export function slotOdds(bp: Blueprint, s: BoosterSlotBP): { id: string; p: number }[] {
  const pool = slotPool(bp, s);
  const total = pool.reduce((a, id) => a + (s.weights?.[id] ?? 1), 0);
  return pool.map((id) => ({ id, p: total ? (s.weights?.[id] ?? 1) / total : 0 }));
}
/** The sets cards are tagged with. */
export const setsOf = (bp: Blueprint) => [...new Set(bp.cards.map((c) => c.set).filter((x): x is string => !!x))].sort();

/** What the economy compiler needs from the game: its unit zone (for starting units) and whether it uses a life total. */
export interface EconomyEnv { unitZone: string; life: boolean }
type Coins = Record<string, number> | undefined;

/** A battle's scenario: starting twists (life, cards, a unit in play) and a boss phase (dialogue, a summon, harder AI). */
function scenarioOf(e: EncounterBP, env: EconomyEnv, bp: Blueprint): Record<string, unknown> | undefined {
  const t = e.twists ?? {};
  const has = (id?: string) => !!id && bp.cards.some((c) => c.id === id);
  const setup: unknown[] = [
    ...(env.life && t.oppLife ? [['inc', '$opp', 'life', t.oppLife]] : []), ...(env.life && t.myLife ? [['inc', '$me', 'life', t.myLife]] : []),
    ...((t.oppCards ?? 0) > 0 ? [['draw', '$opp', t.oppCards]] : []), ...((t.myCards ?? 0) > 0 ? [['draw', '$me', t.myCards]] : []),
    ...(has(t.oppUnit) ? [['create', t.oppUnit, '$opp', env.unitZone]] : []), ...(has(t.myUnit) ? [['create', t.myUnit, '$me', env.unitZone]] : []),
  ];
  const boss = e.boss && (e.boss.at === 'turn' || env.life) ? e.boss : undefined;
  const triggers = boss ? [{
    on: boss.at === 'life' ? 'changed' : 'turnStart', once: true, text: 'Boss phase',
    if: boss.at === 'life' ? ['and', ['=', '$e.ref', 'p1'], ['=', '$e.name', 'life'], ['<=', '$e.to', boss.n]] : ['>=', '$turn', boss.n],
    do: [...(boss.say ? [['emit', 'dialogue', { speaker: e.opponent, text: boss.say }]] : []), ['set', 'game', 'bossPhase', 2], ...(has(boss.summon) ? [['create', boss.summon, 'p1', env.unitZone]] : [])],
  }] : [];
  if (!setup.length && !triggers.length) return undefined;
  return { ...(boss ? { vars: { bossPhase: 1 } } : {}), ...(setup.length ? { setup } : {}), ...(triggers.length ? { triggers } : {}) };
}

/** Module campaign data, or undefined when neither the shop nor the campaign is enabled. */
export function compileEconomy(bp: Blueprint, decks: Record<string, unknown>, env: EconomyEnv = { unitZone: 'field', life: true }): Record<string, unknown> | undefined {
  const eco = bp.economy;
  if (!eco || (!shopOn(bp) && !campaignOn(bp))) return undefined;
  const cur = eco.currencies.length ? eco.currencies.slice(0, 5) : [{ id: 'gold', name: 'Gold', start: 0 }];
  const main = cur[0].id;
  const curIds = new Set(cur.map((c) => c.id));
  const cardIds = new Set(bp.cards.map((c) => c.id));
  const deckName = (id: string) => bp.decks.find((d) => d.id === id)?.name ?? id;
  const starter = eco.starterDecks.filter((id) => decks[id]);
  const collection: Record<string, number> = {};
  for (const id of starter) for (const c of Object.values(decks[id] as Record<string, string[]>).flat()) collection[c] = (collection[c] ?? 0) + 1;
  const camp = campaignOn(bp) ? eco.campaign! : undefined;
  const encs: EncounterBP[] = camp?.encounters.filter((e) => decks[e.deck]) ?? [];
  const encIds = new Set(encs.map((e) => e.id));
  const runs = (camp?.runs ?? []).map((r) => ({ ...r, battles: r.battles.filter((b) => encIds.has(b)) })).filter((r) => r.battles.length);
  const nodeIds = new Set([...encIds, ...runs.map((r) => r.id)]);
  const inRun = new Set(runs.flatMap((r) => r.battles));
  const bundlePacks = shopOn(bp) ? eco.shop!.items.filter((i) => i.kind === 'bundle').flatMap((i) => i.bundle?.packs ?? []) : [];
  const usedPacks = new Set([...encs.flatMap((e) => e.packs ?? []), ...bundlePacks, ...(shopOn(bp) ? eco.shop!.items.filter((i) => i.kind === 'booster').map((i) => i.ref) : [])]);
  const boosters = Object.fromEntries((eco.shop?.boosters ?? []).filter((b) => usedPacks.has(b.id)).map((b) => [b.id, { name: b.name,
    slots: b.slots.map((s) => { const pool = slotPool(bp, s); const w = Object.fromEntries(pool.filter((id) => (s.weights?.[id] ?? 1) !== 1).map((id) => [id, s.weights![id]]));
      return { count: s.count, pool, ...(Object.keys(w).length ? { weights: w } : {}) }; }).filter((s) => s.count > 0 && s.pool.length), ...((b.pity?.every ?? 0) >= 1 ? { pity: { every: b.pity!.every, rarity: b.pity!.rarity ?? 'rare' } } : {}) }]).filter(([, b]) => (b as any).slots.length));
  const reward = (r: Coins, extra: { packs?: string[]; cards?: string[]; choose?: string[] } = {}) => {
    const out: Record<string, unknown> = {};
    if (r?.[main]) out.currency = r[main];
    const other = Object.fromEntries(Object.entries(r ?? {}).filter(([k, v]) => k !== main && v > 0 && curIds.has(k)));
    if (Object.keys(other).length) out.coins = other;
    const packs = (extra.packs ?? []).filter((p) => boosters[p]), cards = (extra.cards ?? []).filter((c) => cardIds.has(c)), choose = (extra.choose ?? []).filter((c) => cardIds.has(c));
    if (packs.length) out.packs = packs;
    if (cards.length) out.cards = cards;
    if (choose.length) out.choose = choose;
    return Object.keys(out).length ? out : undefined;
  };
  const gate = (n: { requires?: string[]; requiresAny?: string[]; excludes?: string[] }, self: string) => {
    const keep = (l?: string[]) => (l ?? []).filter((r) => nodeIds.has(r) && r !== self);
    return { ...(keep(n.requires).length ? { requires: keep(n.requires) } : {}), ...(keep(n.requiresAny).length ? { requiresAny: keep(n.requiresAny) } : {}), ...(keep(n.excludes).length ? { excludes: keep(n.excludes) } : {}) };
  };
  const shop = shopOn(bp) ? eco.shop!.items.filter((i) => (i.kind === 'deck' ? !!decks[i.ref] : i.kind === 'card' ? cardIds.has(i.ref) : i.kind === 'bundle' ? !!reward(i.bundle?.coins, i.bundle) : !!boosters[i.ref])).map((i) => ({
    id: i.id, name: i.name, price: i.price, ...(i.currency && i.currency !== main ? { currency: i.currency } : {}),
    ...(i.kind === 'deck' ? { deck: i.ref } : i.kind === 'card' ? { card: i.ref } : i.kind === 'bundle' ? { bundle: Object.fromEntries(Object.entries({ packs: (i.bundle?.packs ?? []).filter((p) => boosters[p]), cards: (i.bundle?.cards ?? []).filter((c) => cardIds.has(c)),
      coins: Object.fromEntries(Object.entries(i.bundle?.coins ?? {}).filter(([k, v]) => curIds.has(k) && v > 0)) }).filter(([, v]) => (Array.isArray(v) ? v.length : Object.keys(v).length))) } : { booster: i.ref }),
    ...(i.repeat === 'once' ? { stock: 1 } : typeof i.repeat === 'number' ? { stock: i.repeat } : {}),
    ...(i.group ? { group: i.group } : {}), ...(i.firstPrice !== undefined ? { firstPrice: i.firstPrice } : {}), ...(i.priceStep ? { priceStep: i.priceStep } : {}), ...(i.badge ? { badge: i.badge } : {}), ...(i.text ? { text: i.text } : {}),
    ...(i.requires?.filter((r) => nodeIds.has(r)).length ? { requires: i.requires.filter((r) => nodeIds.has(r)) } : {}) })) : [];
  const tiers = camp?.tiers.length ? camp.tiers : ['Chapter 1'];
  const nodes = [...encs.filter((e) => !inRun.has(e.id)).map((e) => ({ id: e.id, tier: e.tier || 1 })), ...runs.map((r) => ({ id: r.id, tier: r.tier || 1 }))];
  const maxTier = Math.max(1, ...nodes.map((n) => n.tier));
  const rarity = Object.fromEntries(bp.cards.filter((c) => c.rarity && c.rarity !== 'common').map((c) => [c.id, c.rarity!]));
  const byRarity = (m?: Partial<Record<string, number>>) => Object.fromEntries(Object.entries(m ?? {}).filter(([, v]) => v !== undefined && v >= 0));
  return {
    name: camp?.name || bp.name,
    ...(camp?.intro?.length ? { intro: camp.intro } : {}),
    currency: { name: cur[0].name, start: cur[0].start },
    currencies: cur.map((c) => ({ id: c.id, name: c.name, start: c.start, ...(c.icon ? { icon: c.icon } : {}) })),
    starter: { collection, decks: Object.fromEntries(starter.map((id) => [deckName(id), decks[id]])) },
    chapters: Array.from({ length: Math.max(tiers.length, maxTier) }, (_, i) => ({ id: `tier${i + 1}`, name: tiers[i] ?? `Chapter ${i + 1}`, nodes: nodes.filter((n) => n.tier === i + 1).map((n) => n.id) })).filter((ch) => ch.nodes.length),
    encounters: Object.fromEntries(encs.map((e) => { const sc = scenarioOf(e, env, bp); return [e.id, { name: e.name, opponent: e.opponent, ...(e.portrait ? { portrait: e.portrait } : {}), deck: e.deck,
      ai: { kind: e.ai, ...(e.boss?.aggressive ? { phaseVar: 'bossPhase', phases: { '2': { bias: { attack: 3 } } } } : {}) },
      ...(e.before?.length ? { intro: e.before } : {}), ...(e.win?.length ? { outro: e.win } : {}), ...(e.lose?.length ? { defeat: e.lose } : {}),
      rewards: Object.fromEntries(Object.entries({ first: reward(e.first, { packs: e.packs, cards: e.cards, choose: e.choose }), repeat: reward(e.repeat), loss: reward(e.loss) }).filter(([, v]) => v)),
      repeatable: e.repeatable ?? true, ...gate(e, e.id), ...(e.playerDeck && decks[e.playerDeck] ? { playerDeck: e.playerDeck } : {}),
      ...(e.bonus && (e.bonus.turns || e.bonus.life) && reward(e.bonus.reward) ? { bonus: { ...(e.bonus.turns ? { turns: e.bonus.turns } : {}), ...(e.bonus.life ? { life: e.bonus.life } : {}), reward: reward(e.bonus.reward) } } : {}),
      ...(sc ? { scenario: sc } : {}) }]; })),
    ...(runs.length ? { runs: Object.fromEntries(runs.map((r) => [r.id, { name: r.name, battles: r.battles, ...(r.portrait ? { portrait: r.portrait } : {}), ...gate(r, r.id),
      ...(r.before?.length ? { intro: r.before } : {}), ...(r.win?.length ? { outro: r.win } : {}), ...(r.lose?.length ? { defeat: r.lose } : {}),
      rewards: Object.fromEntries(Object.entries({ first: reward(r.first), repeat: reward(r.repeat) }).filter(([, v]) => v)) }])) } : {}),
    ...(Object.keys(rarity).length ? { rarity } : {}),
    ...(eco.dupes && curIds.has(eco.dupes.currency) ? { dupes: { max: Math.max(1, eco.dupes.max), currency: eco.dupes.currency, value: byRarity(eco.dupes.value) } } : {}),
    ...(eco.craft && curIds.has(eco.craft.currency) ? { craft: { currency: eco.craft.currency, cost: byRarity(eco.craft.cost) } } : {}),
    ...(Object.keys(boosters).length ? { boosters } : {}),
    ...(shop.length ? { shop } : {}),
  };
}

/** The stuck-player check: battles that can never unlock, items that can never be bought or afforded, currencies nothing pays out. */
export function economyIssues(bp: Blueprint): { level: 'bug' | 'tip'; text: string; where: 'shop' | 'campaign' }[] {
  const eco = bp.economy;
  const out: { level: 'bug' | 'tip'; text: string; where: 'shop' | 'campaign' }[] = [];
  if (!eco || (!shopOn(bp) && !campaignOn(bp))) return out;
  const camp = campaignOn(bp) ? eco.campaign! : undefined;
  const encs = camp?.encounters ?? [], runs = camp?.runs ?? [];
  const inRun = new Set(runs.flatMap((r) => r.battles));
  const nodes = [...encs.filter((e) => !inRun.has(e.id)), ...runs] as { id: string; name: string; requires?: string[]; requiresAny?: string[]; excludes?: string[] }[];
  // reachability: a node opens once all of requires and one of requiresAny can be won (excludes can only close a path, never open one)
  const reach = new Set<string>();
  for (let changed = true; changed;) {
    changed = false;
    for (const n of nodes) if (!reach.has(n.id) && (n.requires ?? []).every((r) => reach.has(r)) && (!(n.requiresAny ?? []).length || n.requiresAny!.some((r) => reach.has(r)))
      && !(n.requires ?? []).some((r) => (n.excludes ?? []).includes(r))) { reach.add(n.id); changed = true; }
  }
  for (const n of nodes) if (!reach.has(n.id)) out.push({ level: 'bug', where: 'campaign', text: `"${n.name}" can never be unlocked: its locks go round in a circle, contradict each other, or need battles that never open.` });
  for (const r of runs) for (const b of r.battles) if (runs.some((q) => q !== r && q.battles.includes(b))) out.push({ level: 'bug', where: 'campaign', text: `A battle is in two runs ("${r.name}").` });
  // what can be earned: starting amounts, one-time rewards (first wins, bonuses, runs) and whether anything keeps paying (repeat or loss rewards)
  const once: Record<string, number> = {}, again: Record<string, boolean> = {};
  for (const c of eco.currencies) once[c.id] = c.start;
  const addTo = (r?: Record<string, number>) => { for (const [k, v] of Object.entries(r ?? {})) once[k] = (once[k] ?? 0) + (v || 0); };
  const runReach = new Set(runs.filter((r) => reach.has(r.id)).flatMap((r) => r.battles));
  for (const e of encs) if (reach.has(e.id) || runReach.has(e.id)) {
    addTo(e.first); addTo(e.bonus?.reward);
    for (const [k, v] of Object.entries({ ...(e.repeatable ?? true ? e.repeat : {}) })) if (v > 0) again[k] = true;
    for (const [k, v] of Object.entries(e.loss ?? {})) if (v > 0) again[k] = true;
  }
  for (const r of runs) if (reach.has(r.id)) { addTo(r.first); for (const [k, v] of Object.entries(r.repeat ?? {})) if (v > 0) again[k] = true; }
  if (eco.dupes) again[eco.dupes.currency] = true;
  if (shopOn(bp)) {
    for (const i of eco.shop!.items) for (const [k, v] of Object.entries(i.bundle?.coins ?? {})) if (v > 0 && (i.currency ?? eco.currencies[0]?.id) !== k) again[k] = again[k] || i.repeat !== 'once';
    for (const i of eco.shop!.items) {
      const cur = i.currency ?? eco.currencies[0]?.id;
      const name = eco.currencies.find((c) => c.id === cur)?.name ?? cur;
      const lockedBy = (i.requires ?? []).filter((r) => campaignOn(bp) && !reach.has(r) && nodes.some((n) => n.id === r));
      if (lockedBy.length) out.push({ level: 'bug', where: 'shop', text: `"${i.name}" is locked behind a battle that can never be unlocked.` });
      const cheapest = Math.min(i.price, i.firstPrice ?? i.price);
      if (cheapest > 0 && !again[cur] && cheapest > (once[cur] ?? 0)) out.push({ level: 'bug', where: 'shop', text: `Nobody can ever afford "${i.name}": it costs ${cheapest} ${name}, but at most ${once[cur] ?? 0} can be earned and nothing pays ${name} again (add a replay or loss reward).` });
    }
  }
  for (const c of eco.currencies) if (!c.start && !(once[c.id] > 0) && !again[c.id]) out.push({ level: 'tip', where: shopOn(bp) ? 'shop' : 'campaign', text: `Nothing ever pays out ${c.name}.` });
  return out;
}

/** Gives every collectible card a rarity from its cost: the dearest few mythic, then rare, uncommon and common. */
export function rarityFromCost(bp: Blueprint) {
  const cs = bp.cards.filter((c) => !NON_COLLECTIBLE.includes(roleOf(bp, c)));
  const cost = (c: CardBP) => (typeof c.cost === 'number' ? c.cost : Object.values(c.cost ?? {}).reduce((x, y) => x + y, 0));
  const costs = cs.map(cost).sort((x, y) => x - y);
  const q = (f: number) => costs[Math.floor((costs.length - 1) * f)] ?? 0;
  for (const c of cs) { const n = cost(c); c.rarity = n >= q(0.95) && n > q(0.75) ? 'mythic' : n >= q(0.75) ? 'rare' : n >= q(0.45) ? 'uncommon' : 'common'; }
}
/** A ready-made economy: one currency, a free "choose your starter" from the game's decks, a booster pack and three battles. */
export function starterEconomy(bp: Blueprint): NonNullable<Blueprint['economy']> {
  if (!bp.cards.some((c) => c.rarity && c.rarity !== 'common')) rarityFromCost(bp); // the example's packs need some rare cards
  const decks = bp.decks.map((d) => d.id);
  const foe = (i: number) => decks[(i + 1) % Math.max(1, decks.length)] ?? decks[0] ?? '';
  return {
    currencies: [{ id: 'gold', name: 'Gold', icon: '◆', start: 100 }, { id: 'gems', name: 'Gems', icon: '💎', start: 0 }],
    starterDecks: [],
    shop: { enabled: true,
      boosters: [{ id: 'core', name: `${bp.name} Booster`, slots: [{ count: 4, rarity: 'common' }, { count: 1, rarity: 'uncommon' }, { count: 1, rarity: 'rare' }], pity: { every: 5, rarity: 'mythic' } }],
      items: [
        ...decks.slice(0, 3).map((id, i) => ({ id: `starter-${i + 1}`, name: bp.decks.find((d) => d.id === id)!.name, kind: 'deck' as const, ref: id, price: 0, repeat: 'once' as const, group: 'starter', badge: 'Starter', text: 'Free: choose one to begin.' })),
        { id: 'pack', name: `${bp.name} Booster`, kind: 'booster' as const, ref: 'core', price: 50, repeat: 'forever' as const, firstPrice: 0, badge: 'First one free' },
        ...(decks.length ? [{ id: 'champ-deck', name: 'The Champion\'s Deck', kind: 'deck' as const, ref: foe(2), price: 150, repeat: 'once' as const, requires: ['champion'], badge: 'Unlocked by the Title Match' }] : []),
        { id: 'bundle', name: 'Booster Bundle', kind: 'bundle' as const, ref: '', price: 120, repeat: 'forever' as const, priceStep: 10, badge: 'Value', bundle: { packs: ['core', 'core', 'core'], coins: { gems: 1 } }, text: 'Three packs and a gem. The price rises a little each time.' },
        { id: 'gem-pack', name: 'Gem Booster', kind: 'booster' as const, ref: 'core', price: 1, currency: 'gems', repeat: 'forever' as const },
      ] },
    campaign: { enabled: true, name: `${bp.name}: The Gauntlet`, tiers: ['Rookie Circuit', 'Champions'],
      encounters: [
        { id: 'rookie', name: 'First Steps', opponent: 'The Trainee', portrait: '🙂', deck: foe(0), ai: 'random', tier: 1, before: [{ speaker: 'The Trainee', text: 'Go easy on me!' }],
          win: [{ speaker: 'The Trainee', text: 'You learn fast.' }], lose: [{ speaker: 'The Trainee', text: 'Beginner\'s luck… for me!' }], first: { gold: 60, gems: 1 }, repeat: { gold: 15 }, loss: { gold: 5 }, packs: ['core'] },
        { id: 'rival', name: 'The Rival', opponent: 'A Rival', portrait: '😏', deck: foe(1), ai: 'heuristic', tier: 1, before: [{ speaker: 'A Rival', text: 'Think you can keep up?' }],
          win: [{ speaker: 'A Rival', text: 'This isn\'t over.' }], lose: [{ speaker: 'A Rival', text: 'Back to practice.' }], first: { gold: 100, gems: 2 }, repeat: { gold: 25 },
          bonus: { turns: 10, reward: { gems: 2 } }, twists: { oppCards: 1 } },
        { id: 'champion', name: 'Title Match', opponent: 'The Champion', portrait: '👑', deck: foe(2), ai: 'planner', tier: 2, requires: ['rookie', 'rival'], before: [{ speaker: 'The Champion', text: 'Only the best reach me.' }],
          win: [{ speaker: 'The Champion', text: 'A new champion rises.' }], lose: [{ speaker: 'The Champion', text: 'Come back stronger.' }], first: { gold: 200, gems: 5 }, repeat: { gold: 40, gems: 1 },
          boss: { at: 'turn', n: 6, say: 'Enough games. Now I fight for real!', aggressive: true } },
        { id: 'gauntlet-1', name: 'Gauntlet: Opening Bout', opponent: 'The Sparring Partner', portrait: '🥊', deck: foe(0), ai: 'heuristic', tier: 2, first: { gold: 20 }, repeat: { gold: 5 } },
        { id: 'gauntlet-2', name: 'Gauntlet: Final Bout', opponent: 'The Iron Wall', portrait: '🛡', deck: foe(1), ai: 'heuristic', tier: 2, first: { gold: 20 }, repeat: { gold: 5 } },
      ],
      runs: [{ id: 'gauntlet', name: 'The Gauntlet', portrait: '🏁', battles: ['gauntlet-1', 'gauntlet-2'], tier: 2, requires: ['rookie'], first: { gold: 150, gems: 3 }, repeat: { gold: 40 },
        before: [{ speaker: 'Announcer', text: 'Two bouts, one deck, no second chances. Lose once and you start over!' }], win: [{ speaker: 'Announcer', text: 'The Gauntlet is conquered!' }],
        lose: [{ speaker: 'Announcer', text: 'Down you go. Back to the first bout!' }] }] },
    craft: { currency: 'gems', cost: { common: 1, uncommon: 2, rare: 4, mythic: 8 } },
  };
}
