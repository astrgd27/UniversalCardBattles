// Single-player campaign runtime. Lives outside the match engine: an encounter becomes an ordinary MatchOpts
// (with a validated scenario), and results come back as a match Result. Profiles are plain JSON.
import type { Deck, MatchOpts, Mod, ModuleDef, Result, Scenario, View } from '#engine';
import { deckErrors, rand, randInt, seedRng, validateScenario } from '#engine';
import { heuristicAgent, plannerAgent, randomAgent, type Agent } from '#ai';
import { type Tutorial, validateTutorials } from './tutorial.ts';
export * from './tutorial.ts';

export interface Line { speaker: string; text: string }
export interface Reward { currency?: number; coins?: Record<string, number>; cards?: string[]; packs?: string[]; choose?: string[] } // choose: the player picks one of these cards // currency: the main currency; coins: amounts in any of the campaign's currencies
export interface Encounter {
  name: string;
  opponent: string;
  portrait?: string;
  deck: string; // a campaign deck or a module deck
  ai?: { kind?: 'heuristic' | 'random' | 'planner'; bias?: Record<string, number>; phaseVar?: string; phases?: Record<string, { bias?: Record<string, number> }> };
  intro?: Line[];
  outro?: Line[];
  defeat?: Line[];
  scenario?: Scenario;
  rewards?: { first?: Reward; repeat?: Reward; loss?: Reward }; // loss: paid for every lost attempt
  repeatable?: boolean;
  requires?: string[];
  requiresAny?: string[]; // unlocked when any one of these is won (branching paths)
  excludes?: string[]; // locked for good once any of these is won (pick a path)
  playerDeck?: string; // a borrowed deck: the player must use this deck (module or campaign deck), owned or not
  bonus?: { turns?: number; life?: number; text?: string; reward: Reward }; // bonus objective: win within N turns and/or with at least N life; paid once
}
/** A battle run: these battles in order with one deck; a loss starts the run over. */
export interface Run { name: string; battles: string[]; portrait?: string; requires?: string[]; requiresAny?: string[]; excludes?: string[]; intro?: Line[]; outro?: Line[]; defeat?: Line[];
  rewards?: { first?: Reward; repeat?: Reward } }
export interface Booster { name: string; slots: { count: number; pool: string[]; weights?: Record<string, number> }[]; pity?: { every: number; rarity: string } } // pity: at least one card of this rarity (or better) every N packs
/**
 * A shop item sells a booster, a single card, or a whole deck (its cards join the collection and the deck is saved).
 * group: items sharing a group are exclusive; once one is bought the others can't be (e.g. "claim one starter").
 */
export interface ShopItem { id: string; name: string; price: number; booster?: string; card?: string; deck?: string; stock?: number; group?: string; text?: string; art?: string;
  currency?: string; // the currency the price is in (default: the main one)
  requires?: string[]; // encounters you must have won before it is for sale
  firstPrice?: number; // promo: the price of the first purchase
  badge?: string; // a label on the item (e.g. "New", "Promo", "Starter")
  priceStep?: number; // each purchase costs this much more
  bundle?: { packs?: string[]; coins?: Record<string, number>; cards?: string[] }; // several packs, currency and cards in one item
}
/** A currency. The first one is the main currency (Campaign.currency mirrors it). Up to 5. */
export interface Currency { id: string; name: string; icon?: string; start: number }
export interface Campaign {
  name: string;
  intro?: Line[];
  currency: { name: string; start: number };
  currencies?: Currency[]; // several currencies (up to 5); when set, the first is the main one
  starter: { collection: Record<string, number>; decks: Record<string, Deck> };
  decks?: Record<string, Deck>;
  chapters: { id: string; name: string; nodes: string[] }[];
  encounters: Record<string, Encounter>;
  boosters?: Record<string, Booster>;
  shop?: ShopItem[];
  runs?: Record<string, Run>; // battle runs (chapter nodes may name runs as well as encounters)
  rarity?: Record<string, string>; // card rarities (common, uncommon, rare, mythic, or the module's own), for duplicates, crafting and pity
  dupes?: { max: number; currency: string; value: Record<string, number> }; // copies beyond max turn into currency (value by rarity; "*" for any)
  craft?: { currency: string; cost: Record<string, number> }; // make a card for a price by rarity ("*" for any)
  tutorials?: Tutorial[]; // scripted lessons (see tutorial.ts); rewards are paid once, on first completion
}
export const PROFILE_VERSION = 2;
export interface Profile {
  v: number; // profile format version (see migrateProfile)
  module: string;
  currency: number; // the main currency (mirrors wallet[main])
  wallet?: Record<string, number>; // every currency, by id (v2)
  collection: Record<string, number>;
  decks: Record<string, Deck>;
  wins: Record<string, number>;
  bought: Record<string, number>;
  ledger: string[]; // idempotency keys of applied rewards and purchases
  seq: number;
  seed: number;
  active: { encounter: string; seq: number } | null;
  run?: { id: string; i: number; deck: string } | null; // the battle run in progress: next battle index and its locked deck
  choice?: { key: string; options: string[] } | null; // a reward card choice waiting for the player
  pity?: Record<string, number>; // packs opened since the last pity-rarity card, by booster
}
export class CampaignError extends Error {
  reasons: string[];
  constructor(reasons: string[]) { super(reasons.join('; ')); this.reasons = reasons; }
}

export const campaignOf = (m: Mod | ModuleDef): Campaign | undefined => (m as any).campaign;
/** The campaign's currencies (a single main one when it lists none). */
export const currenciesOf = (c: Campaign): Currency[] => (c.currencies?.length ? c.currencies : [{ id: 'main', name: c.currency.name, start: c.currency.start }]);
export const mainCurrency = (c: Campaign) => currenciesOf(c)[0].id;
/** How much of a currency a profile holds. */
export function balance(c: Campaign, p: Profile, id = mainCurrency(c)): number { return id === mainCurrency(c) ? p.currency : p.wallet?.[id] ?? 0; }
function addCoins(c: Campaign, p: Profile, id: string, n: number) {
  if (id === mainCurrency(c)) p.currency += n;
  p.wallet = { ...(p.wallet ?? {}), [id]: (p.wallet?.[id] ?? 0) + n };
  if (id === mainCurrency(c)) p.wallet[id] = p.currency;
}
/** Whether the campaign has battles (a shop-only module has none). */
export const hasEncounters = (c: Campaign) => Object.keys(c.encounters ?? {}).length > 0;
/** The run an encounter belongs to (its battles are played only through the run). */
export const runOf = (c: Campaign, enc: string): string | undefined => Object.entries(c.runs ?? {}).find(([, r]) => r.battles.includes(enc))?.[0];
const RANK: Record<string, number> = { common: 0, uncommon: 1, rare: 2, mythic: 3 };
const rankOf = (c: Campaign, card: string) => RANK[c.rarity?.[card] ?? 'common'] ?? 0;
const byRarity = <T>(m: Record<string, T> | undefined, c: Campaign, card: string): T | undefined => m?.[c.rarity?.[card] ?? 'common'] ?? m?.['*'];
const gateOk = (p: Profile, n: { requires?: string[]; requiresAny?: string[]; excludes?: string[] }) =>
  (n.requires ?? []).every((r) => p.wins[r]) && (!n.requiresAny?.length || n.requiresAny.some((r) => p.wins[r])) && !(n.excludes ?? []).some((r) => p.wins[r]);
/** The price of an item for this profile (promo first price, then the normal one). */
export const priceOf = (it: ShopItem, p: Profile) => (it.firstPrice !== undefined && !(p.bought[it.id] ?? 0) ? it.firstPrice : it.price + (it.priceStep ?? 0) * (p.bought[it.id] ?? 0));
const cardsOf = (d: Deck) => Object.values(Array.isArray(d) ? { deck: d } : d).flat();
const countOf = (l: string[]) => l.reduce<Record<string, number>>((a, c) => ((a[c] = (a[c] ?? 0) + 1), a), {});
const add = (col: Record<string, number>, cards: string[]) => { for (const c of cards) col[c] = (col[c] ?? 0) + 1; };

export function validateCampaign(m: Mod, c: Campaign): string[] {
  try {
    return checkCampaign(m, c);
  } catch (e) {
    return [`campaign: malformed data (${(e as Error).message})`]; // safety net: validation never throws
  }
}

function checkCampaign(m: Mod, c: Campaign): string[] {
  const e: string[] = [];
  const rec = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
  const arr = (x: unknown): x is any[] => Array.isArray(x);
  const card = (id: unknown, where: string) => { if (typeof id !== 'string' || !m.card.has(id)) e.push(`${where}: unknown card "${id}"`); };
  const lines = (l: unknown, where: string) => {
    if (l !== undefined && !(arr(l) && l.every((x) => rec(x) && typeof x.speaker === 'string' && typeof x.text === 'string'))) e.push(`${where}: must be [{speaker, text}]`);
  };
  if (!rec(c)) return ['campaign: must be an object'];
  if (typeof c.name !== 'string' || !c.name) e.push('campaign/name: required');
  lines(c.intro, 'campaign/intro');
  if (!rec(c.currency) || typeof c.currency.name !== 'string' || !(Number.isInteger(c.currency.start) && c.currency.start >= 0)) e.push('campaign/currency: needs {name, start}');
  const curIds = new Set<string>();
  if (c.currencies !== undefined) {
    if (!arr(c.currencies) || c.currencies.length > 5) e.push('campaign/currencies: a list of at most 5');
    for (const cu of arr(c.currencies) ? c.currencies : []) {
      if (!rec(cu) || typeof cu.id !== 'string' || typeof cu.name !== 'string' || !(Number.isInteger(cu.start) && cu.start >= 0)) { e.push('campaign/currencies: each needs {id, name, start}'); continue; }
      if (curIds.has(cu.id)) e.push(`campaign/currencies: duplicate id "${cu.id}"`);
      curIds.add(cu.id);
    }
  } else curIds.add('main');
  if (!rec(c.starter) || !rec(c.starter.collection) || !rec(c.starter.decks)) return [...e, 'campaign/starter: needs {collection, decks}'];
  for (const [id, n] of Object.entries(c.starter.collection)) {
    card(id, 'campaign/starter/collection');
    if (!Number.isInteger(n) || (n as number) < 0) e.push(`campaign/starter/collection/${id}: bad count`);
  }
  if (!Object.keys(c.starter.decks).length && !(arr(c.shop) && c.shop.some((it: any) => rec(it) && it.deck))) e.push('campaign/starter/decks: at least one deck (or a deck item in the shop)');
  for (const [name, d] of Object.entries(c.starter.decks)) {
    const errs = deckErrors(m, d);
    for (const x of errs) e.push(`campaign/starter/decks/${name}: ${x}`);
    if (!errs.length) for (const x of ownedErrors(c.starter.collection, d)) e.push(`campaign/starter/decks/${name}: ${x}`);
  }
  if (c.decks !== undefined && !rec(c.decks)) e.push('campaign/decks: must be an object');
  const extra = rec(c.decks) ? c.decks : {};
  for (const [name, d] of Object.entries(extra)) for (const x of deckErrors(m, d)) e.push(`campaign/decks/${name}: ${x}`);
  const decks = { ...(m.decks ?? {}), ...extra };
  const encs = rec(c.encounters) ? c.encounters : (e.push('campaign/encounters: must be an object'), {});
  const boosters = rec(c.boosters) ? c.boosters : {};
  const runs: Record<string, any> = rec(c.runs) ? c.runs : {};
  const node = (id: unknown) => typeof id === 'string' && (!!encs[id] || !!runs[id]);
  const gates = (n: any, w: string) => {
    for (const k of ['requires', 'requiresAny', 'excludes'] as const) {
      if (n[k] === undefined) continue;
      if (!arr(n[k])) { e.push(`${w}/${k}: must be a list`); continue; }
      n[k].forEach((r: unknown) => { if (!node(r)) e.push(`${w}: ${k} unknown encounter or run "${r}"`); });
    }
  };
  const inRun = new Map<string, string>();
  for (const [rid, r] of Object.entries(runs)) {
    const w = `campaign/runs/${rid}`;
    if (!rec(r) || typeof r.name !== 'string' || !arr(r.battles) || !r.battles.length) { e.push(`${w}: needs {name, battles}`); continue; }
    if (encs[rid]) e.push(`${w}: a run and an encounter share the id "${rid}"`);
    for (const b of r.battles) {
      if (typeof b !== 'string' || !encs[b]) e.push(`${w}: unknown encounter "${b}"`);
      else if (inRun.has(b)) e.push(`${w}: "${b}" is already in run "${inRun.get(b)}"`);
      else inRun.set(b, rid);
    }
    gates(r, w);
    lines(r.intro, `${w}/intro`); lines(r.outro, `${w}/outro`); lines(r.defeat, `${w}/defeat`);
  }
  if (!arr(c.chapters)) e.push('campaign/chapters: must be a list (empty for a shop-only module)');
  else for (const ch of c.chapters) {
    if (!rec(ch) || typeof ch.id !== 'string' || !arr(ch.nodes)) { e.push('campaign/chapters: each needs {id, name, nodes}'); continue; }
    for (const n of ch.nodes) if (typeof n !== 'string' || !(encs[n] || runs[n])) e.push(`campaign/chapters/${ch.id}: unknown encounter or run "${n}"`);
  }
  const reward = (r: unknown, where: string) => {
    if (r === undefined) return;
    if (!rec(r)) { e.push(`${where}: must be an object`); return; }
    if (r.currency !== undefined && !(Number.isInteger(r.currency) && r.currency >= 0)) e.push(`${where}/currency: must be a non-negative integer`);
    if (r.coins !== undefined) { if (!rec(r.coins)) e.push(`${where}/coins: must map currency ids to amounts`); else for (const [k, v] of Object.entries(r.coins)) {
      if (!curIds.has(k)) e.push(`${where}/coins: unknown currency "${k}"`);
      if (!(Number.isInteger(v) && (v as number) >= 0)) e.push(`${where}/coins/${k}: must be a non-negative integer`);
    } }
    if (r.cards !== undefined) (arr(r.cards) ? r.cards : [null]).forEach((x: unknown) => card(x, where));
    if (r.packs !== undefined) (arr(r.packs) ? r.packs : [null]).forEach((p: unknown) => { if (typeof p !== 'string' || !boosters[p]) e.push(`${where}: unknown booster "${p}"`); });
    if (r.choose !== undefined) { if (!arr(r.choose) || !r.choose.length) e.push(`${where}/choose: a list of cards`); else r.choose.forEach((x: unknown) => card(x, `${where}/choose`)); }
  };
  for (const [id, en] of Object.entries(encs)) {
    const w = `campaign/encounters/${id}`;
    if (!rec(en)) { e.push(`${w}: must be an object`); continue; }
    if (typeof en.name !== 'string' || typeof en.opponent !== 'string') e.push(`${w}: needs name and opponent`);
    if (typeof en.deck !== 'string' || !decks[en.deck]) e.push(`${w}: unknown deck "${en.deck}"`);
    gates(en, w);
    if (en.playerDeck !== undefined && (typeof en.playerDeck !== 'string' || !decks[en.playerDeck])) e.push(`${w}: unknown borrowed deck "${en.playerDeck}"`);
    if (en.bonus !== undefined) { if (!rec(en.bonus) || (en.bonus.turns === undefined && en.bonus.life === undefined)) e.push(`${w}/bonus: needs turns and/or life`); else reward(en.bonus.reward, `${w}/bonus/reward`); }
    lines(en.intro, `${w}/intro`); lines(en.outro, `${w}/outro`); lines(en.defeat, `${w}/defeat`);
    if (en.ai !== undefined && !rec(en.ai)) e.push(`${w}/ai: must be an object`);
    if (en.scenario !== undefined) for (const x of validateScenario(m, en.scenario)) e.push(`${w}/${x}`);
    if (en.rewards !== undefined && !rec(en.rewards)) e.push(`${w}/rewards: must be an object`);
    else { reward(en.rewards?.first, `${w}/rewards/first`); reward(en.rewards?.repeat, `${w}/rewards/repeat`); reward(en.rewards?.loss, `${w}/rewards/loss`); }
  }
  for (const [id, b] of Object.entries(boosters)) {
    if (!rec(b) || !arr(b.slots)) { e.push(`campaign/boosters/${id}: needs {name, slots}`); continue; }
    for (const s of b.slots) {
      if (!rec(s) || !(Number.isInteger(s.count) && s.count >= 0) || !arr(s.pool) || !s.pool.length) { e.push(`campaign/boosters/${id}: each slot needs {count, pool}`); continue; }
      s.pool.forEach((x: unknown) => card(x, `campaign/boosters/${id}`));
      if (s.weights !== undefined && !(rec(s.weights) && Object.values(s.weights).every((w) => typeof w === 'number' && w >= 0))) e.push(`campaign/boosters/${id}: weights must be non-negative numbers`);
    }
  }
  e.push(...validateTutorials(m, c.tutorials, decks, (sc) => validateScenario(m, sc as Scenario)));
  for (const t of arr(c.tutorials) ? c.tutorials : []) if (rec(t)) reward(t.rewards, `campaign/tutorials/${t.id}/rewards`);
  if (c.shop !== undefined && !arr(c.shop)) e.push('campaign/shop: must be a list');
  for (const it of arr(c.shop) ? c.shop : []) {
    if (!rec(it) || typeof it.id !== 'string') { e.push('campaign/shop: each item needs an id'); continue; }
    if (!(Number.isInteger(it.price) && it.price >= 0)) e.push(`campaign/shop/${it.id}: bad price`);
    if (it.card !== undefined) card(it.card, `campaign/shop/${it.id}`);
    if (it.booster !== undefined && (typeof it.booster !== 'string' || !boosters[it.booster])) e.push(`campaign/shop/${it.id}: unknown booster "${it.booster}"`);
    if (it.deck !== undefined && (typeof it.deck !== 'string' || !decks[it.deck])) e.push(`campaign/shop/${it.id}: unknown deck "${it.deck}"`);
    if ([it.card, it.booster, it.deck, it.bundle].filter((x) => x !== undefined).length !== 1) e.push(`campaign/shop/${it.id}: needs exactly one of card, booster, deck or bundle`);
    if (it.bundle !== undefined) reward(it.bundle, `campaign/shop/${it.id}/bundle`);
    if (it.priceStep !== undefined && !(Number.isInteger(it.priceStep) && it.priceStep >= 0)) e.push(`campaign/shop/${it.id}/priceStep: must be a non-negative integer`);
    if (it.group !== undefined && typeof it.group !== 'string') e.push(`campaign/shop/${it.id}/group: must be a string`);
    if (it.currency !== undefined && !curIds.has(it.currency)) e.push(`campaign/shop/${it.id}: unknown currency "${it.currency}"`);
    if (it.firstPrice !== undefined && !(Number.isInteger(it.firstPrice) && it.firstPrice >= 0)) e.push(`campaign/shop/${it.id}/firstPrice: bad price`);
    if (it.requires !== undefined) (arr(it.requires) ? it.requires : [null]).forEach((r: unknown) => { if (!node(r)) e.push(`campaign/shop/${it.id}: requires unknown encounter "${r}"`); });
  }
  for (const [k, cfg] of [['dupes', c.dupes], ['craft', c.craft]] as const) {
    if (cfg === undefined) continue;
    if (!rec(cfg) || typeof cfg.currency !== 'string' || !curIds.has(cfg.currency)) e.push(`campaign/${k}: needs a known currency`);
    if (k === 'dupes' && !(Number.isInteger((cfg as any).max) && (cfg as any).max >= 1)) e.push('campaign/dupes/max: at least 1');
  }
  for (const [id, b] of Object.entries(boosters)) if (rec(b) && b.pity !== undefined && !(rec(b.pity) && Number.isInteger(b.pity.every) && b.pity.every >= 1 && typeof b.pity.rarity === 'string')) e.push(`campaign/boosters/${id}/pity: needs {every, rarity}`);
  return e;
}

export function newProfile(m: Mod, c: Campaign, seed: number): Profile {
  return {
    v: PROFILE_VERSION, module: m.manifest.moduleId, currency: currenciesOf(c)[0].start, wallet: Object.fromEntries(currenciesOf(c).map((cu) => [cu.id, cu.start])), collection: { ...c.starter.collection }, decks: structuredClone(c.starter.decks),
    wins: {}, bought: {}, ledger: [], seq: 0, seed: seed >>> 0, active: null,
  };
}

/** Cards a deck needs beyond what the collection holds. */
export function ownedErrors(collection: Record<string, number>, deck: Deck): string[] {
  return Object.entries(countOf(cardsOf(deck))).filter(([id, n]) => n > (collection[id] ?? 0)).map(([id, n]) => `needs ${n}× ${id}, you own ${collection[id] ?? 0}`);
}

export function nodeState(c: Campaign, p: Profile, id: string): 'locked' | 'open' | 'won' {
  if (p.wins[id]) return 'won';
  const n = c.encounters[id] ?? c.runs?.[id];
  return n && gateOk(p, n) ? 'open' : 'locked';
}
/** Starts (or restarts) a battle run with a deck; its battles must then be played in order with that deck. */
export function startRun(m: Mod, c: Campaign, p: Profile, id: string, deckName: string): Profile {
  const r = c.runs?.[id];
  if (!r) throw new CampaignError([`unknown run "${id}"`]);
  const errs: string[] = [];
  if (nodeState(c, p, id) === 'locked') errs.push(`${r.name} is locked`);
  const deck = p.decks[deckName];
  if (!deck) errs.push(`you have no deck "${deckName}"`);
  else errs.push(...deckErrors(m, deck), ...ownedErrors(p.collection, deck));
  if (errs.length) throw new CampaignError(errs);
  return { ...structuredClone(p), run: { id, i: 0, deck: deckName } };
}
export const abandonRun = (p: Profile): Profile => ({ ...structuredClone(p), run: null });

/** Validates and starts an encounter: returns match options (with the scenario) and the profile marked active. */
export function startEncounter(m: Mod, c: Campaign, p: Profile, id: string, deckName: string, seed: number): { profile: Profile; opts: MatchOpts } {
  const en = c.encounters[id];
  if (!en) throw new CampaignError([`unknown encounter "${id}"`]);
  const errs: string[] = [];
  const run = runOf(c, id);
  const all = { ...(m.decks ?? {}), ...(c.decks ?? {}) };
  if (run) { // a run battle: only the next one in the run, with the run's deck
    if (p.run?.id !== run) errs.push(`start the run "${c.runs![run].name}" first`);
    else if (c.runs![run].battles[p.run.i] !== id) errs.push(`${en.name} is not the next battle of the run`);
    else deckName = p.run.deck;
  } else {
    const state = nodeState(c, p, id);
    if (state === 'locked') errs.push(`${en.name} is locked`);
    if (state === 'won' && !en.repeatable) errs.push(`${en.name} cannot be replayed`);
  }
  const deck = en.playerDeck ? all[en.playerDeck] : p.decks[deckName];
  if (!deck) errs.push(en.playerDeck ? `unknown borrowed deck "${en.playerDeck}"` : `you have no deck "${deckName}"`);
  else errs.push(...deckErrors(m, deck), ...(en.playerDeck ? [] : ownedErrors(p.collection, deck)));
  if (errs.length) throw new CampaignError(errs);
  const foe = structuredClone(all[en.deck]);
  const profile = { ...structuredClone(p), seq: p.seq + 1, active: { encounter: id, seq: p.seq + 1 } };
  return { profile, opts: { decks: [structuredClone(deck), foe], seed, ...(en.scenario ? { scenario: en.scenario } : {}) } };
}

/** The opponent's agent: heuristic or random, with per-phase biases switched by a game var (boss phases). */
export function encounterAgent(en: Encounter, seed: number): Agent {
  if (en.ai?.kind === 'random') return randomAgent(seed);
  if (en.ai?.kind === 'planner') return plannerAgent(seed);
  const base = heuristicAgent(seed, { bias: en.ai?.bias });
  const phased = new Map<string, Agent>();
  const pick = (v: View) => {
    const ph = en.ai?.phaseVar ? String(v.vars[en.ai.phaseVar] ?? '') : '';
    const cfg = en.ai?.phases?.[ph];
    if (!cfg) return base;
    if (!phased.has(ph)) phased.set(ph, heuristicAgent(seed + ph.length * 7919, { bias: { ...(en.ai?.bias ?? {}), ...(cfg.bias ?? {}) } }));
    return phased.get(ph)!;
  };
  return { act: (v, t, i) => pick(v).act(v, t, i), decide: (v, i) => pick(v).decide(v, i) };
}

export function openBooster(c: Campaign, id: string, rng: number[]): string[] {
  const b = c.boosters?.[id];
  if (!b) throw new CampaignError([`unknown booster "${id}"`]);
  const out: string[] = [];
  for (const s of b.slots) {
    const w = s.pool.map((x) => s.weights?.[x] ?? 1);
    const total = w.reduce((a, x) => a + x, 0);
    for (let k = 0; k < s.count; k++) {
      let r = rand(rng) * total;
      let i = 0;
      while (r >= w[i] && i < w.length - 1) { r -= w[i]; i++; }
      out.push(s.pool[i]);
    }
  }
  return out;
}

/** Opens a pack for a profile: like openBooster, plus the booster's pity timer (a card of at least the pity rarity every N packs). */
export function openPack(c: Campaign, p: Profile, id: string, rng: number[]): string[] {
  const cards = openBooster(c, id, rng);
  const pity = c.boosters?.[id]?.pity;
  if (!pity || !cards.length) return cards;
  const need = RANK[pity.rarity] ?? 0;
  p.pity = { ...(p.pity ?? {}) };
  if (cards.some((x) => rankOf(c, x) >= need)) { p.pity[id] = 0; return cards; }
  const n = (p.pity[id] ?? 0) + 1;
  const pool = [...new Set(c.boosters![id].slots.flatMap((s) => s.pool))].filter((x) => rankOf(c, x) >= need);
  if (n >= pity.every && pool.length) { cards[cards.length - 1] = pool[randInt(rng, pool.length)]; p.pity[id] = 0; } else p.pity[id] = n;
  return cards;
}
/** Adds cards to the collection; copies beyond the duplicate limit become currency. */
function addCards(c: Campaign, p: Profile, cards: string[]): { kept: string[]; dupes: number; dupeCoins: number } {
  const kept: string[] = [];
  let dupes = 0, dupeCoins = 0;
  for (const x of cards) {
    if (c.dupes && (p.collection[x] ?? 0) >= c.dupes.max) { const v = byRarity(c.dupes.value, c, x) ?? 0; dupes++; dupeCoins += v; if (v) addCoins(c, p, c.dupes.currency, v); continue; }
    p.collection[x] = (p.collection[x] ?? 0) + 1;
    kept.push(x);
  }
  return { kept, dupes, dupeCoins };
}
function grant(c: Campaign, p: Profile, r: Reward, rng: number[], key = ''): { currency: number; coins: Record<string, number>; cards: string[]; packs: { id: string; cards: string[] }[]; dupes: number; dupeCoins: number; choose: string[] } {
  const packs = (r.packs ?? []).map((id) => ({ id, cards: openPack(c, p, id, rng) }));
  const cards = [...(r.cards ?? []), ...packs.flatMap((x) => x.cards)];
  if (r.choose?.length) p.choice = { key: key || `choice:${p.seq}`, options: [...r.choose] };
  if (r.currency) addCoins(c, p, mainCurrency(c), r.currency);
  for (const [id, n] of Object.entries(r.coins ?? {})) if (n) addCoins(c, p, id, n);
  const added = addCards(c, p, cards);
  const coins: Record<string, number> = { ...(r.coins ?? {}) };
  if (r.currency) coins[mainCurrency(c)] = (coins[mainCurrency(c)] ?? 0) + r.currency;
  return { currency: coins[mainCurrency(c)] ?? 0, coins, cards: r.cards ?? [], packs, dupes: added.dupes, dupeCoins: added.dupeCoins, choose: r.choose ?? [] };
}
export type Granted = ReturnType<typeof grant>;

/**
 * Applies an encounter result exactly once per (encounter, attempt seq). Calling it again for the same attempt
 * (e.g. after a reload) changes nothing and returns granted = null.
 */
export interface RunNews { id: string; name: string; step: number; total: number; done: boolean; failed: boolean; granted: Granted | null }
export function finishEncounter(c: Campaign, p: Profile, id: string, seq: number, result: Result, player = 'p0', stats?: { turns: number; life: number }):
  { profile: Profile; won: boolean; granted: Granted | null; bonus?: Granted | null; run?: RunNews } {
  const won = result.winners.includes(player);
  const key = `enc:${id}:${seq}`;
  if (p.ledger.includes(key)) return { profile: p, won, granted: null };
  const np = structuredClone(p);
  np.ledger.push(key);
  if (np.active?.encounter === id && np.active.seq === seq) np.active = null;
  let granted: Granted | null = null;
  const en = c.encounters[id];
  const r = won ? (np.wins[id] ? en.rewards?.repeat : en.rewards?.first) : en.rewards?.loss;
  if (won) np.wins[id] = (np.wins[id] ?? 0) + 1;
  const rng = seedRng((np.seed ^ (seq * 2654435761)) >>> 0);
  if (r) granted = grant(c, np, r, rng, key);
  // bonus objective: paid once, on a win that meets it
  let bonus: Granted | null = null;
  const b = en.bonus;
  if (won && b && stats && !np.ledger.includes(`bonus:${id}`) && (b.turns === undefined || stats.turns <= b.turns) && (b.life === undefined || stats.life >= b.life)) {
    np.ledger.push(`bonus:${id}`);
    bonus = grant(c, np, b.reward, rng, `bonus:${id}`);
  }
  // battle runs: a win moves on (and the last one completes the run); a loss starts it over
  const rid = runOf(c, id);
  let run: RunNews | undefined;
  if (rid && np.run?.id === rid) {
    const R = c.runs![rid];
    if (!won) { run = { id: rid, name: R.name, step: np.run.i, total: R.battles.length, done: false, failed: true, granted: null }; np.run = null; }
    else if (np.run.i + 1 >= R.battles.length) {
      const rr = np.wins[rid] ? R.rewards?.repeat : R.rewards?.first;
      np.wins[rid] = (np.wins[rid] ?? 0) + 1;
      np.run = null;
      run = { id: rid, name: R.name, step: R.battles.length, total: R.battles.length, done: true, failed: false, granted: rr ? grant(c, np, rr, rng, `run:${rid}:${seq}`) : null };
    } else { np.run = { ...np.run, i: np.run.i + 1 }; run = { id: rid, name: R.name, step: np.run.i, total: R.battles.length, done: false, failed: false, granted: null }; }
  }
  return { profile: np, won, granted, ...(bonus ? { bonus } : {}), ...(run ? { run } : {}) };
}

/** Takes the waiting reward card choice. */
export function takeChoice(c: Campaign, p: Profile, card: string): Profile {
  if (!p.choice?.options.includes(card)) throw new CampaignError(['that card is not one of the choices']);
  const np = structuredClone(p);
  np.ledger.push(`${np.choice!.key}:took`);
  np.choice = null;
  addCards(c, np, [card]);
  return np;
}
/** The crafting price of a card (null when crafting is off or the card can't be crafted). */
export const craftPrice = (c: Campaign, card: string): number | null => (c.craft ? byRarity(c.craft.cost, c, card) ?? null : null);
/** Makes one copy of a card for its crafting price. */
export function craft(c: Campaign, p: Profile, card: string): Profile {
  const price = craftPrice(c, card);
  if (price === null) throw new CampaignError(['this card cannot be crafted']);
  if (c.dupes && (p.collection[card] ?? 0) >= c.dupes.max) throw new CampaignError([`you already have the most copies you can keep (${c.dupes.max})`]);
  if (balance(c, p, c.craft!.currency) < price) throw new CampaignError([`not enough ${currenciesOf(c).find((x) => x.id === c.craft!.currency)?.name ?? c.craft!.currency} (${balance(c, p, c.craft!.currency)}/${price})`]);
  const np = structuredClone(p);
  np.seq++;
  np.ledger.push(`craft:${card}:${np.seq}`);
  addCoins(c, np, c.craft!.currency, -price);
  np.collection[card] = (np.collection[card] ?? 0) + 1;
  return np;
}

/** Why an item can't be bought right now (null if it can). */
export function itemBlocked(c: Campaign, p: Profile, it: ShopItem): string | null {
  if (it.stock !== undefined && (p.bought[it.id] ?? 0) >= it.stock) return it.price === 0 ? 'Claimed' : 'Sold out';
  const rival = it.group ? c.shop?.find((x) => x.group === it.group && x.id !== it.id && (p.bought[x.id] ?? 0) > 0) : undefined;
  if (rival) return `You chose ${rival.name}`;
  const lock = (it.requires ?? []).find((r) => !p.wins[r]);
  if (lock) return `Win ${c.encounters[lock]?.name ?? lock} first`;
  const cur = it.currency ?? mainCurrency(c);
  const price = priceOf(it, p);
  if (balance(c, p, cur) < price) return `Needs ${price} ${currenciesOf(c).find((x) => x.id === cur)?.name ?? cur}`;
  return null;
}

/** Marks a tutorial complete. Its reward is granted exactly once (ledger key tut:<id>); later completions grant nothing. */
export function finishTutorial(c: Campaign, p: Profile, id: string): { profile: Profile; granted: Granted | null } {
  const t = c.tutorials?.find((x) => x.id === id);
  if (!t) throw new CampaignError([`unknown tutorial "${id}"`]);
  const key = `tut:${id}`;
  if (p.ledger.includes(key)) return { profile: p, granted: null };
  const np = structuredClone(p);
  np.ledger.push(key);
  np.wins[key] = 1;
  const granted = t.rewards ? grant(c, np, t.rewards, seedRng((np.seed ^ 0x7475) >>> 0)) : null;
  return { profile: np, granted };
}
export const tutorialDone = (p: Profile | null, id: string) => !!p?.ledger.includes(`tut:${id}`);

export function buy(c: Campaign, p: Profile, itemId: string, m?: Mod): { profile: Profile; cards: string[] } {
  const it = c.shop?.find((x) => x.id === itemId);
  if (!it) throw new CampaignError([`unknown shop item "${itemId}"`]);
  const why = itemBlocked(c, p, it);
  const cur = it.currency ?? mainCurrency(c);
  const price = priceOf(it, p);
  if (why) throw new CampaignError([it.stock !== undefined && why === 'Sold out' ? `${it.name} is sold out` : why.startsWith('Needs') ? `not enough ${currenciesOf(c).find((x) => x.id === cur)?.name ?? cur} (${balance(c, p, cur)}/${price})` : `${it.name}: ${why}`]);
  const np = structuredClone(p);
  np.seq++;
  np.ledger.push(`shop:${it.id}:${np.seq}`);
  addCoins(c, np, cur, -price);
  np.bought[it.id] = (np.bought[it.id] ?? 0) + 1;
  let cards: string[];
  if (it.deck) {
    const d = structuredClone({ ...(m?.decks ?? {}), ...(c.decks ?? {}) }[it.deck]);
    if (!d) throw new CampaignError([`unknown deck "${it.deck}"`]);
    cards = cardsOf(d);
    let name = it.name;
    for (let i = 2; name in np.decks; i++) name = `${it.name} ${i}`;
    np.decks[name] = d;
    add(np.collection, cards);
  } else if (it.bundle) {
    const g = grant(c, np, it.bundle, seedRng((np.seed ^ (np.seq * 40503)) >>> 0), `shop:${it.id}:${np.seq}`);
    cards = [...g.cards, ...g.packs.flatMap((x) => x.cards)];
  } else {
    cards = it.card ? [it.card] : openPack(c, np, it.booster!, seedRng((np.seed ^ (np.seq * 40503)) >>> 0));
    addCards(c, np, cards);
  }
  return { profile: np, cards };
}


const isRec = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const isCounts = (x: unknown) => isRec(x) && Object.values(x).every((n) => Number.isInteger(n) && (n as number) >= 0);
const isDeck = (d: unknown) => (Array.isArray(d) && d.every((c) => typeof c === 'string')) || (isRec(d) && Object.values(d).every((l) => Array.isArray(l) && l.every((c) => typeof c === 'string')));

/**
 * Upgrades a stored profile to the current format and checks its shape. Throws CampaignError if it is not a profile.
 * v0 (unversioned) profiles get the fields added in later versions with safe defaults.
 */
export function migrateProfile(raw: unknown): Profile {
  if (!isRec(raw)) throw new CampaignError(['profile must be an object']);
  const p: Record<string, any> = { ...raw };
  if (p.v === undefined) p.v = 0;
  if (typeof p.v !== 'number' || p.v > PROFILE_VERSION) throw new CampaignError([`unsupported profile version ${p.v}`]);
  if (p.v < 1) { p.bought ??= {}; p.active ??= null; p.v = 1; }
  if (p.v < 2) { p.wallet ??= { main: p.currency }; p.v = 2; } // v2: several currencies
  const errs: string[] = [];
  if (typeof p.module !== 'string') errs.push('module missing');
  if (!(Number.isInteger(p.currency) && p.currency >= 0)) errs.push('currency must be a non-negative integer');
  if (!isCounts(p.collection)) errs.push('collection must map card ids to counts');
  if (!isRec(p.decks) || !Object.values(p.decks).every(isDeck)) errs.push('decks are malformed');
  if (!isCounts(p.wins) || !isCounts(p.bought)) errs.push('wins/bought must map ids to counts');
  if (!Array.isArray(p.ledger) || !p.ledger.every((k: unknown) => typeof k === 'string')) errs.push('ledger must be a list of strings');
  if (!Number.isInteger(p.seq) || !Number.isInteger(p.seed)) errs.push('seq/seed must be integers');
  if (p.active !== null && !(isRec(p.active) && typeof p.active.encounter === 'string' && Number.isInteger(p.active.seq))) errs.push('active is malformed');
  if (errs.length) throw new CampaignError(errs);
  return p as Profile;
}
