// A full-size test game for scale checks: thousands of cards, hundreds of keywords, tribes, decks, battles, runs, packs and
// shop items, all cloned from the blank blueprint and its example economy. The UI and compiler must stay usable at this size.
import type { Blueprint } from './blueprint.ts';
import { fromBlueprint } from './presets.ts';
import { rarityFromCost, starterEconomy } from './economy.ts';

export interface StressSize { cards: number; keywords: number; tribes: number; sets: number; decks: number; battles: number; tiers: number; runs: number; packs: number; items: number }
export const FULL_TCG: StressSize = { cards: 2000, keywords: 150, tribes: 80, sets: 12, decks: 40, battles: 300, tiers: 15, runs: 30, packs: 20, items: 60 };

export function stressBlueprint(n: StressSize = FULL_TCG): Blueprint {
  const bp = fromBlueprint('blank');
  bp.name = 'Stress Test'; bp.id = 'stress-test';
  const kw0 = bp.keywords[0];
  for (let i = 0; i < n.keywords; i++) bp.keywords.push({ ...structuredClone(kw0), id: `kw${i}`, name: `Keyword ${i}` });
  const base = bp.cards.filter((c) => !bp.types.find((t) => t.id === c.type && t.role === 'token'));
  const extra = [];
  for (let i = 0; i < n.cards; i++) {
    const c = structuredClone(base[i % base.length]);
    extra.push({ ...c, id: `s${i}`, name: `${c.name} ${i}`, set: `set${i % n.sets}`, traits: [`Tribe ${i % n.tribes}`],
      keywords: [...c.keywords, `kw${i % n.keywords}`, ...(i % 3 ? [] : [`kw${(i * 7) % n.keywords}`])], tag: undefined });
  }
  bp.cards.push(...extra);
  rarityFromCost(bp);
  const d0 = bp.decks[0];
  const pool = extra.filter((c) => bp.types.find((t) => t.id === c.type)?.role !== 'token');
  for (let i = 0; i < n.decks; i++) {
    const main: Record<string, number> = {};
    for (let k = 0; k < 20; k++) main[pool[(i * 37 + k * 11) % pool.length].id] = 2;
    bp.decks.push({ ...structuredClone(d0), id: `deck${i}`, name: `Deck ${i}`, main });
  }
  const eco = starterEconomy(bp);
  const camp = eco.campaign!, shop = eco.shop!;
  camp.tiers = Array.from({ length: n.tiers }, (_, i) => `Chapter ${i + 1}`);
  const e0 = camp.encounters[1];
  camp.encounters = Array.from({ length: n.battles }, (_, i) => ({ ...structuredClone(e0), id: `b${i}`, name: `Battle ${i}`, opponent: `Rival ${i}`, deck: `deck${i % n.decks}`,
    tier: 1 + Math.floor((i * n.tiers) / n.battles), requires: i ? [`b${i - 1}`] : undefined, requiresAny: undefined, excludes: undefined }));
  // each run plays 4 battles of its own (ids 5-8 of a block of 10), unlocked by battle 4; battle 9 follows battle 4 too
  const runs = Math.min(n.runs, Math.floor(n.battles / 10));
  camp.runs = Array.from({ length: runs }, (_, i) => ({ id: `run${i}`, name: `Run ${i}`, portrait: '🏁', battles: [5, 6, 7, 8].map((k) => `b${i * 10 + k}`),
    tier: camp.encounters[i * 10 + 4].tier, first: { gold: 100 }, repeat: { gold: 20 }, requires: [`b${i * 10 + 4}`] }));
  for (let i = 0; i < runs; i++) {
    for (const k of [5, 6, 7, 8]) delete camp.encounters[i * 10 + k].requires;
    if (camp.encounters[i * 10 + 9]) camp.encounters[i * 10 + 9].requires = [`b${i * 10 + 4}`];
  }
  const b0 = shop.boosters[0];
  shop.boosters = Array.from({ length: n.packs }, (_, i) => ({ ...structuredClone(b0), id: `pack${i}`, name: `Set ${i % n.sets} Booster ${i}`, slots: b0.slots.map((s) => ({ ...s, set: `set${i % n.sets}` })) }));
  const it0 = shop.items.find((x) => x.kind === 'booster')!;
  shop.items = Array.from({ length: n.items }, (_, i) => i % 3 ? { ...structuredClone(it0), id: `item${i}`, name: `Pack offer ${i}`, ref: `pack${i % n.packs}`, firstPrice: undefined, badge: undefined }
    : { id: `item${i}`, name: `Deck offer ${i}`, kind: 'deck' as const, ref: `deck${i % n.decks}`, price: 100, repeat: 'once' as const });
  bp.economy = eco;
  return bp;
}
