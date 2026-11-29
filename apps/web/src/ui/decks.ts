// Deckbuilder and card gallery: game-aware search with facet chips, sorting, live legality, stats, sample hands,
// text import/export. Legality always comes from the engine's deckErrors (the game's own format rules).
import type { CardDef, Deck, Mod } from '#engine';
import { pager } from './scale.ts';
import { deckErrors } from '#engine';
import { ownedErrors } from '#campaign';
import { campaign, customDecks, dbState, sections, type UI } from '../main.ts';
import { customArt } from '../art.ts';
import { cardMatches, costTotal, curve, facets, hasToken, parseQuery, sortCards } from '../search.ts';
import { templateFor } from '../templates.ts';
import { cardFace, cls, h, hue, segmented, themeStyle, title, topnav } from './kit.ts';

/** Search box, sort control and facet chips derived from the game's own cards. */
function searchBar(ui: UI, A: any, pool: CardDef[], shown: number, compact = false) {
  const f = facets(pool);
  const chip = (token: string, label: string, n?: number) => h('button', {
    class: cls('facet', hasToken(ui.filter, token) && 'on'), 'aria-pressed': hasToken(ui.filter, token), onclick: () => A.toggleFacet(token),
  }, label, n !== undefined && h('span', { class: 'facet-n' }, String(n)));
  return h('div', { class: 'searchbar' },
    h('div', { class: 'search-row' },
      h('input', {
        class: 'search', placeholder: 'Search… e.g. t:unit k:guard cost<=2 "draw"', value: ui.filter, 'data-keep': 'filter', 'aria-label': 'Search cards',
        oninput: (ev: Event) => A.setFilter((ev.target as HTMLInputElement).value),
      }),
      ui.filter && h('button', { class: 'ghost', onclick: () => A.setFilter('') }, 'Clear'),
      segmented(ui.sort, [['cost', 'Cost'], ['name', 'Name'], ['type', 'Type']], A.setSort, 'Sort by'),
      h('span', { class: 'muted' }, `${shown} / ${pool.length}`)),
    compact ? [
      h('div', { class: 'facets', 'aria-label': 'Card types' }, f.types.slice(0, 10).map(([t, n]) => chip(`t:${t}`, title(t), n))),
      h('details', { class: 'more-filters', open: f.words.some(([w]) => hasToken(ui.filter, `k:${w}`)) || f.costs.some((c) => hasToken(ui.filter, `cost=${c}`)) },
        h('summary', {}, 'More filters: keywords and cost'),
        h('div', { class: 'facets' }, f.costs.length > 1 && f.costs.map((c) => chip(`cost=${c}`, `◆${c}`)), f.words.slice(0, 24).map(([w, n]) => chip(`k:${w}`, `#${w}`, n)), f.types.slice(10).map(([t, n]) => chip(`t:${t}`, title(t), n))))]
    : h('div', { class: 'facets', 'aria-label': 'Filters' },
      f.types.map(([t, n]) => chip(`t:${t}`, title(t), n)),
      f.words.slice(0, 14).map(([w, n]) => chip(`k:${w}`, `#${w}`, n)),
      f.costs.length > 1 && f.costs.map((c) => chip(`cost=${c}`, `◆${c}`))));
}

const filtered = (ui: UI, cards: CardDef[]) => sortCards(cards.filter((c) => cardMatches(c, parseQuery(ui.filter))), ui.sort);

export function decks(ui: UI, A: any) {
  const m = ui.mod!;
  const e = ui.edit;
  const inCamp = !!e?.campaign;
  return h('div', { class: 'screen decks db', style: themeStyle(m) },
    inCamp ? topnav([campaign()!.name, () => A.go('campaign')], 'Campaign decks') : topnav([m.manifest.displayName, () => A.go('home')], 'Deckbuilder'),
    deckPicker(ui, A, m),
    e ? editor(ui, A, m) : h('div', { class: 'empty' }, h('p', {}, 'Pick a deck above, copy a starter deck, or start a new one.')),
    ui.io && ioDialog(ui, A),
    ui.sample && h('div', { class: 'overlay', onclick: A.closeSample },
      h('div', { class: 'panel-pop wide', onclick: (ev: Event) => ev.stopPropagation() }, h('h2', {}, 'Sample opening hand'),
        h('div', { class: 'grid reveal' }, ui.sample.map((x, i) => h('div', { class: 'flip', style: `animation-delay:${i * 80}ms` }, cardFace(m, x, { size: 'md' })))),
        h('div', { class: 'opts end' }, h('button', { onclick: () => A.sampleHand(ui.sample!.length) }, 'Draw again'), h('button', { class: 'cta small', onclick: A.closeSample }, 'Done')))));
}

/** Which deck you are editing: your decks, starter decks to copy, new, delete. */
function deckPicker(ui: UI, A: any, m: Mod) {
  const e = ui.edit;
  const inCamp = !!e?.campaign;
  const custom = inCamp ? ui.profile!.decks : customDecks(m);
  const cur = e?.original ? `my:${e.original}` : '';
  const opts: HTMLElement[] = [h('option', { value: '', selected: !cur }, e ? (e.original ? e.name : `${e.name} (unsaved)`) : 'Choose a deck…')];
  if (Object.keys(custom).length) opts.push(h('optgroup', { label: 'Your decks' }, Object.keys(custom).map((n) => h('option', { value: `my:${n}`, selected: cur === `my:${n}` }, n))));
  if (!inCamp && Object.keys(m.decks ?? {}).length) opts.push(h('optgroup', { label: 'Starter decks (edit a copy)' }, Object.keys(m.decks ?? {}).map((n) => h('option', { value: `st:${n}` }, title(n)))));
  return h('div', { class: 'db-picker' },
    h('label', { class: 'fld' }, h('span', {}, 'Deck'), h('select', { 'aria-label': 'Choose a deck', 'data-act': 'db-pick', onchange: (ev: Event) => { const v = (ev.target as HTMLSelectElement).value; if (v) A.editDeck(v.slice(3), inCamp); } }, opts)),
    h('button', { class: 'small', onclick: () => A.editDeck(null, inCamp), 'data-act': 'db-new' }, '+ New deck'),
    e?.original && !inCamp && h('button', { class: 'ghost danger small', onclick: () => A.deleteDeck(e.original!) }, 'Delete'),
    h('details', { class: 'db-format' }, h('summary', {}, 'Deck rules'), h('p', { class: 'muted' }, formatSummary(m))));
}

/** The game's deck rules in words, straight from rules.format. */
function formatSummary(m: Mod): string {
  const F = m.rules.format;
  const secs = F.zones ?? [{ zone: m.rules.deckZone, min: F.deckMin, max: F.deckMax, types: undefined }];
  const parts = secs.map((s) => `${title(s.zone)}: ${s.min === s.max ? s.min : `${s.min}–${s.max}`} cards${s.types ? ` (${s.types.join(', ')})` : ''}`);
  return `${parts.join('; ')}. Up to ${F.maxCopies} copies of a card unless the card says otherwise.`;
}

function maxCopies(m: Mod, id: string) { return (m.card.get(id)?.maxCopies as number | undefined) ?? m.rules.format.maxCopies; }

/**
 * The deck editor, two separate areas (like modern digital card games):
 * - the collection: a filtered, paged library; click a card to add a copy;
 * - the deck: a compact list grouped by type (or a card view), always in sight, with counts, the cost curve and legality.
 * On narrow screens the two become tabs.
 */
function editor(ui: UI, A: any, m: Mod) {
  const e = ui.edit!;
  const db = dbState();
  const secs = sections(m);
  const F = m.rules.format;
  const spec = F.zones?.find((z) => z.zone === e.section) ?? { zone: e.section, min: F.deckMin, max: F.deckMax, types: undefined };
  const deck: Deck = secs.length === 1 && !F.zones ? e.deck[secs[0]] : e.deck;
  const owned = e.campaign ? ui.profile!.collection : null;
  const errs = [...deckErrors(m, deck), ...(owned ? ownedErrors(owned, deck) : [])];
  const inDeck = new Map<string, number>();
  for (const l of Object.values(e.deck)) for (const c of l) inDeck.set(c, (inDeck.get(c) ?? 0) + 1);
  const capOf = (id: string) => Math.min(maxCopies(m, id), owned ? owned[id] ?? 0 : Infinity);
  const fits = (c: CardDef) => maxCopies(m, c.id) > 0 && (!spec.types || spec.types.includes(c.type));
  const eligible = m.cards.filter((c) => fits(c) && (!owned || db.unowned || (owned[c.id] ?? 0) > 0));
  const pool = filtered(ui, eligible).filter((c) => !db.hideMax || (inDeck.get(c.id) ?? 0) < capOf(c.id));
  const pages = Math.max(1, Math.ceil(pool.length / db.per));
  const page = Math.min(db.page, pages - 1);
  const shown = pool.slice(page * db.per, (page + 1) * db.per);
  const here = e.deck[e.section];
  const target = spec.min === spec.max ? `${spec.min}` : `${spec.min}–${spec.max}`;
  const head = h('div', { class: 'db-head' },
    h('input', { class: 'deck-name', value: e.name, 'aria-label': 'Deck name', onchange: (ev: Event) => A.rename((ev.target as HTMLInputElement).value) }),
    h('span', { class: cls('legal-chip', errs.length ? 'bad' : 'good') }, errs.length ? `✗ ${errs.length} issue${errs.length > 1 ? 's' : ''}` : '✓ Legal'),
    h('button', { class: 'cta small', onclick: A.saveDeck, 'data-act': 'db-save' }, 'Save deck'),
    h('button', { class: 'small', onclick: A.duplicateDeck }, 'Duplicate'),
    h('button', { class: 'small', onclick: () => A.openIO('export') }, 'Export'),
    h('button', { class: 'small', onclick: () => A.openIO('import') }, 'Import'),
    h('button', { class: 'small', onclick: () => A.sampleHand(5), disabled: !here.length }, 'Sample hand'));
  const tabs = h('div', { class: 'db-tabs seg', role: 'tablist' },
    h('button', { class: cls(db.tab === 'pool' && 'on'), role: 'tab', 'data-dbtab': 'pool', onclick: () => A.setDb({ tab: 'pool' }) }, `Collection (${pool.length})`),
    h('button', { class: cls(db.tab === 'deck' && 'on'), role: 'tab', 'data-dbtab': 'deck', onclick: () => A.setDb({ tab: 'deck' }) }, `Deck (${Object.values(e.deck).flat().length})`));
  // ---- collection
  const pager = () => pages > 1 && h('div', { class: 'db-pager' },
    h('button', { class: 'small', disabled: page === 0, 'aria-label': 'Previous page', 'data-act': 'db-prev', onclick: () => A.setDb({ page: page - 1 }) }, '◀'),
    h('span', { class: 'muted' }, `Page ${page + 1} of ${pages}`),
    h('button', { class: 'small', disabled: page >= pages - 1, 'aria-label': 'Next page', 'data-act': 'db-next', onclick: () => A.setDb({ page: page + 1 }) }, '▶'));
  const collection = h('section', { class: cls('db-pool', db.tab === 'pool' && 'active') },
    searchBar(ui, A, eligible, pool.length, true),
    h('div', { class: 'db-toggles' },
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: db.hideMax, onchange: (ev: Event) => A.setDb({ hideMax: (ev.target as HTMLInputElement).checked, page: 0 }) }), 'Hide cards already at their limit'),
      owned && h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: db.unowned, 'data-act': 'db-unowned', onchange: (ev: Event) => A.setDb({ unowned: (ev.target as HTMLInputElement).checked, page: 0 }) }), 'Show cards I don\'t own'),
      h('label', { class: 'fld' }, h('span', {}, 'Per page'), h('select', { 'aria-label': 'Cards per page', onchange: (ev: Event) => A.setDb({ per: Number((ev.target as HTMLSelectElement).value), page: 0 }) },
        [12, 24, 48, 96].map((n) => h('option', { value: String(n), selected: db.per === n }, String(n))))),
      pager()),
    shown.length ? h('div', { class: 'grid db-grid' }, shown.map((c) => {
      const n = inDeck.get(c.id) ?? 0, cap = capOf(c.id);
      const mine = owned ? owned[c.id] ?? 0 : null;
      const full = n >= cap;
      return h('div', { class: cls('db-card', full && 'full', mine === 0 && 'unowned', n > 0 && 'in'), 'data-pool': c.id },
        cardFace(m, c.id, { size: 'sm', onclick: () => (full ? undefined : A.addCard(c.id)), label: full ? `${c.name}: ${mine === 0 ? 'not owned' : 'at its limit'}` : `Add ${c.name}` }),
        n > 0 && h('span', { class: 'db-badge', title: 'Copies in your deck' }, `${n}/${Number.isFinite(cap) ? cap : maxCopies(m, c.id)}`),
        mine !== null && h('span', { class: 'db-owned muted' }, mine === 0 ? 'Not owned' : `Own ${mine}`));
    })) : h('p', { class: 'muted center-row' }, 'No cards match. Clear the search or the filters.'),
    pager());
  // ---- deck
  const counts = new Map<string, number>();
  for (const c of here) counts.set(c, (counts.get(c) ?? 0) + 1);
  const cv = curve(m, here);
  const peak = Math.max(1, ...cv);
  const costs = here.map((c) => costTotal(m.card.get(c)?.cost)).filter((x): x is number => typeof x === 'number');
  const byType = new Map<string, [string, number][]>();
  for (const [id, n] of [...counts].sort((a, b) => (costTotal(m.card.get(a[0])?.cost) ?? 99) - (costTotal(m.card.get(b[0])?.cost) ?? 99) || (m.card.get(a[0])?.name ?? '').localeCompare(m.card.get(b[0])?.name ?? ''))) {
    const t = m.card.get(id)?.type ?? '?';
    byType.set(t, [...(byType.get(t) ?? []), [id, n]]);
  }
  const label = (t: string) => (m.manifest.theme?.labels as Record<string, string> | undefined)?.[t] ?? title(t);
  const fill = Math.min(100, (100 * here.length) / Math.max(1, spec.max));
  const row = ([id, n]: [string, number]) => {
    const c = m.card.get(id)!;
    const over = n > maxCopies(m, id) || (owned !== null && n > (owned[id] ?? 0));
    return h('div', { class: cls('dl-row', over && 'over'), style: `--h:${hue(id)}`, 'data-deck': id, 'data-card': id },
      h('span', { class: 'dl-cost' }, c.cost !== undefined ? String(costTotal(c.cost) ?? '·') : '·'),
      h('button', { class: 'dl-name', title: 'Read this card (or right-click the row)', 'aria-label': `Read ${c.name}`, onclick: () => A.peekCard(id) }, c.name), h('span', { class: 'dl-n' }, `×${n}`),
      h('button', { class: 'x', 'aria-label': `Remove ${c.name}`, onclick: () => A.removeCard(id) }, '−'),
      h('button', { class: 'x', 'aria-label': `Add ${c.name}`, disabled: n >= capOf(id), onclick: () => A.addCard(id) }, '+'),
      h('span', { class: 'dl-peek', 'aria-hidden': 'true' }, cardFace(m, id, { size: 'md' })));
  };
  const deckPanel = h('aside', { class: cls('db-deck', db.tab === 'deck' && 'active'), 'aria-label': 'Your deck' },
    secs.length > 1 && segmented(e.section, secs.map((z) => [z, `${title(z)} (${e.deck[z].length})`]), A.setSection, 'Deck section'),
    h('div', { class: 'db-count' }, h('strong', {}, `${here.length}`), h('span', { class: 'muted' }, ` / ${target} cards`),
      h('div', { class: cls('db-meter', here.length > spec.max && 'over', here.length >= spec.min && here.length <= spec.max && 'ok') }, h('i', { style: `width:${fill}%` }))),
    here.length > 0 && h('div', { class: 'deck-stats' },
      h('div', { class: 'curve', 'aria-label': `Cost curve ${cv.join(', ')}` }, cv.map((n, i) => h('div', { class: 'bar-wrap' },
        h('div', { class: 'bar', style: `height:${(n / peak) * 100}%` }, n ? String(n) : ''), h('span', {}, i === cv.length - 1 ? `${i}+` : String(i))))),
      h('div', { class: 'muted' }, [...byType].map(([t, l]) => `${l.reduce((a, x) => a + x[1], 0)} ${label(t)}`).join(' · '), costs.length ? ` · avg cost ${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(1)}` : '')),
    errs.length > 0 && h('details', { class: 'db-errs', open: errs.length <= 3 }, h('summary', {}, `${errs.length} thing${errs.length > 1 ? 's' : ''} to fix`), h('ul', { class: 'errs' }, errs.map((x) => h('li', {}, x)))),
    segmented(db.view, [['list', 'List'], ['cards', 'Cards']], (v: string) => A.setDb({ view: v as 'list' | 'cards' }), 'Deck view'),
    h('p', { class: 'muted db-hint' }, db.view === 'list' ? 'Tap a name or right-click a row to read the card.' : 'Right-click or long-press a card to read it; tap it to remove a copy.'),
    !here.length ? h('p', { class: 'muted' }, 'Empty. Click cards in the collection to add them.')
      : db.view === 'list' ? h('div', { class: 'db-list' }, [...byType].map(([t, l]) => h('div', { class: 'db-group' },
          h('h4', {}, `${label(t)} (${l.reduce((a, x) => a + x[1], 0)})`), l.map(row))))
        : h('div', { class: 'grid db-deckcards' }, [...counts].map(([id, n]) => h('div', { class: 'db-card in' }, cardFace(m, id, { size: 'sm', onclick: () => A.removeCard(id), label: `Remove one ${m.card.get(id)?.name}` }), h('span', { class: 'db-badge' }, `×${n}`)))));
  return h('div', { class: 'db-editor' }, head, tabs, h('div', { class: 'db-cols' }, collection, deckPanel));
}

function ioDialog(ui: UI, A: any) {
  const io = ui.io!;
  return h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'panel-pop wide io' },
      h('h2', {}, io.mode === 'export' ? 'Export deck' : 'Import deck'),
      h('p', { class: 'muted' }, io.mode === 'export' ? 'Copied to your clipboard. One card per line: "2 Card Name".' : 'Paste a list: "2 Card Name" per line ("# section" lines switch section).'),
      h('textarea', { class: 'io-text', rows: 12, 'aria-label': 'Deck list', readonly: io.mode === 'export', oninput: (ev: Event) => A.setIOText((ev.target as HTMLTextAreaElement).value) }, io.text),
      io.errors.length > 0 && h('ul', { class: 'errs' }, io.errors.slice(0, 8).map((x) => h('li', {}, x))),
      h('div', { class: 'opts end' },
        h('button', { class: 'ghost', onclick: A.closeIO }, io.mode === 'export' ? 'Close' : 'Cancel'),
        io.mode === 'import' && h('button', { class: 'cta small', onclick: A.applyImport }, 'Replace deck'))));
}

export function gallery(ui: UI, A: any) {
  const m = ui.mod!;
  const cards = filtered(ui, m.cards);
  const big = ui.gallery ? m.card.get(ui.gallery) : null;
  return h('div', { class: 'screen gallery', style: themeStyle(m) },
    topnav([m.manifest.displayName, () => A.go('home')], 'Card gallery'),
    h('div', { class: 'gallery-search' }, searchBar(ui, A, m.cards, cards.length, m.cards.length > 60)),
    ((key) => { const P = pager(key, cards, 60); return [P.bar && h('div', { class: 'gallery-search' }, P.bar),
      h('div', { class: 'grid roomy' }, P.page.map((c) => cardFace(m, c.id, { size: 'md', onclick: () => A.enlarge(c.id) }))),
      P.bar && h('div', { class: 'gallery-search' }, pager(key, cards, 60).bar)]; })(`gallery:${ui.filter}:${ui.sort}`),
    big && h('div', { class: 'overlay', onclick: () => A.enlarge(null) },
      h('div', { class: 'enlarged', onclick: (ev: Event) => ev.stopPropagation() }, cardFace(m, big.id, { size: 'lg' }),
        h('p', { class: 'muted' }, `Template: ${templateFor(m, big).label}`),
        h('div', { class: 'opts' },
          h('label', { class: 'file-btn', 'data-act': 'art' }, '🖼 Use my own art',
            h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', onchange: (e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) A.setArt(big.id, f); } })),
          customArt(m.manifest.moduleId, big.id) && h('button', { onclick: () => A.clearArt(big.id) }, 'Reset art'),
          h('button', { onclick: () => A.enlarge(null) }, 'Close')),
        h('p', { class: 'muted' }, 'Your art is stored only in this browser.'))));
}
