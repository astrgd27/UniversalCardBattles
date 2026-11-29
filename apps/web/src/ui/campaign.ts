// Campaign screens: map, encounter (dialogue + deck choice), reward, shop (with pack reveal).
import type { Campaign, Line, Reward } from '#campaign';
import { foldBox, searchList } from './scale.ts';
import { balance, craftPrice, currenciesOf, hasEncounters, itemBlocked, mainCurrency, nodeState, ownedErrors, priceOf, runOf, type Profile } from '#campaign';
import { assetUrl } from '../modules.ts';
import { deckErrors } from '#engine';
import { campaign, profileBackups, type UI } from '../main.ts';
import { cardFace, cls, emblem, h, select, themeStyle, title, topnav } from './kit.ts';

/** The wallet: every currency the campaign uses, with its icon. */
const money = (c: Campaign, p: Profile) => h('span', { class: 'money wallet', 'aria-label': 'Your currencies' },
  currenciesOf(c).map((cu) => h('span', { class: 'coin', 'data-coin': cu.id, title: cu.name }, `${cu.icon ?? '◆'} ${balance(c, p, cu.id)} ${currenciesOf(c).length > 1 ? '' : cu.name}`)));
const coinName = (c: Campaign, id?: string) => { const cu = currenciesOf(c).find((x) => x.id === (id ?? mainCurrency(c))); return { icon: cu?.icon ?? '◆', name: cu?.name ?? id ?? '' }; };
const AI_NAME: Record<string, string> = { random: 'Easy AI', heuristic: 'Normal AI', planner: 'Hard AI' };

function dialogue(ui: UI, A: any, portrait: string) {
  const d = ui.dialog!;
  const line = d.lines[d.i];
  return h('div', { class: 'dialogue', role: 'dialog', 'aria-label': 'Dialogue' },
    h('div', { class: 'portrait', 'aria-hidden': 'true' }, portrait),
    h('div', { class: 'speech' },
      h('div', { class: 'speaker' }, line.speaker),
      h('p', {}, line.text),
      h('div', { class: 'opts end' },
        h('span', { class: 'muted' }, `${d.i + 1} / ${d.lines.length}`),
        h('button', { class: 'ghost', onclick: () => A.dialogNext(true) }, 'Skip'),
        h('button', { class: 'cta small', onclick: () => A.dialogNext(), autofocus: true }, d.i + 1 < d.lines.length ? 'Next' : 'Continue'))));
}

export function campaignScreen(ui: UI, A: any) {
  const m = ui.mod!;
  const c = campaign()!;
  const p = ui.profile;
  if (!p) {
    return h('div', { class: 'screen campaign', style: themeStyle(m) },
      topnav([m.manifest.displayName, () => A.go('home')], 'Campaign'),
      h('div', { class: 'camp-start' },
        h('div', { class: 'big-emblem' }, emblem(m)),
        h('h1', {}, c.name),
        c.intro?.[0] && h('p', { class: 'tagline' }, `“${c.intro[0].text}”`),
        h('p', { class: 'muted' }, Object.keys(c.starter.decks).length
          ? `Start with ${c.currency.start} ${c.currency.name} and a starter collection. Win encounters to earn cards and currency.`
          : `Claim a free starter deck in the Shop, then battle rivals to earn ${c.currency.name} for booster packs.`),
        h('button', { class: 'cta', onclick: A.beginCampaign }, 'Begin campaign')));
  }
  return h('div', { class: 'screen campaign', style: themeStyle(m) },
    topnav([m.manifest.displayName, () => A.go('home')], c.name, money(c, p)),
    ui.dialog && dialogue(ui, A, emblem(m)),
    h('div', { class: 'camp-actions' },
      (c.shop?.length ?? 0) > 0 && h('button', { class: cls(!Object.keys(p.decks).length && 'cta small'), onclick: () => A.go('shop'), 'data-camp': 'shop' }, Object.keys(p.decks).length ? '🛒 Shop' : '🛒 Shop: claim your starter deck'),
      h('button', { onclick: () => A.editCampaignDeck(Object.keys(p.decks)[0] ?? null), 'data-camp': 'decks' }, '🂠 Your decks'),
      h('span', { class: 'muted' }, `${Object.values(p.collection).reduce((a, n) => a + n, 0)} cards collected`),
      h('button', { class: 'ghost danger', onclick: A.resetCampaign }, 'Reset progress')),
    p.run && c.runs?.[p.run.id] && h('div', { class: 'run-banner', 'data-run-banner': p.run.id }, `🏁 ${c.runs[p.run.id].name}: battle ${p.run.i + 1} of ${c.runs[p.run.id].battles.length} with ${p.run.deck}`,
      h('button', { class: 'cta small', onclick: () => A.openRun(p.run!.id) }, 'Continue the run')),
    saveTools(A),
    (() => { const next = c.chapters.flatMap((ch) => ch.nodes).find((id) => nodeState(c, p, id) === 'open' && !p.wins[id]);
      return next && c.chapters.length > 3 && h('div', { class: 'camp-actions' }, h('button', { class: 'cta small', 'data-act': 'next-battle', onclick: () => (c.runs?.[next] ? A.openRun(next) : A.openEncounter(next)) },
        `▶ Next: ${c.encounters[next]?.name ?? c.runs?.[next]?.name ?? next}`)); })(),
    c.chapters.map((ch, ci) => { const st = ch.nodes.map((id) => nodeState(c, p, id)); const won = st.filter((x) => x === 'won').length; const open = st.filter((x) => x === 'open').length;
      return foldBox(`chapter:${ci}`, c.chapters.length <= 3 || open > 0, [h('span', { class: 'ch-name' }, ch.name), h('span', { class: 'ch-prog muted' }, `${won}/${ch.nodes.length} won${open ? ` · ${open} available` : st.every((x) => x === 'locked') ? ' · locked' : ''}`)], 'chapter', () =>
      h('div', { class: 'path' }, ch.nodes.map((id, i) => {
        const run = c.runs?.[id];
        const en = c.encounters[id] ?? { name: run!.name, opponent: `${run!.battles.length} battles in a row`, portrait: run!.portrait ?? '🏁' };
        const st = nodeState(c, p, id);
        return [i > 0 && h('span', { class: cls('link-line', st !== 'locked' && 'lit'), 'aria-hidden': 'true' }),
          h('button', { class: cls('node', st, run && 'run'), disabled: st === 'locked', 'data-node': id, onclick: () => (run ? A.openRun(id) : A.openEncounter(id)) },
            h('span', { class: 'node-portrait' }, st === 'locked' ? '🔒' : en.portrait ?? '⚔'),
            h('span', { class: 'node-name' }, en.name),
            h('span', { class: 'muted' }, en.opponent),
            h('span', { class: 'node-state' }, st === 'won' ? `✓ Won ×${p.wins[id]}` : st === 'open' ? 'Available' : 'Locked'))];
      }))); }));
}

function rewardChips(c: Campaign, r: Reward | undefined, m: any) {
  if (!r) return h('span', { class: 'muted' }, 'No reward');
  return [
    !!r.currency && h('span', { class: 'chip' }, `${coinName(c).icon} ${r.currency} ${coinName(c).name}`),
    ...Object.entries(r.coins ?? {}).filter(([, n]) => n > 0).map(([id, n]) => h('span', { class: 'chip' }, `${coinName(c, id).icon} ${n} ${coinName(c, id).name}`)),
    ...(r.cards ?? []).map((x) => h('span', { class: 'chip' }, `🂠 ${m.card.get(x)?.name ?? x}`)),
    ...(r.packs ?? []).map((x) => h('span', { class: 'chip' }, `🎁 ${c.boosters?.[x]?.name ?? x}`)),
    r.choose?.length ? h('span', { class: 'chip' }, `🃏 choose 1 of ${r.choose.length} cards`) : null,
  ];
}

export function encounterScreen(ui: UI, A: any) {
  const m = ui.mod!;
  const c = campaign()!;
  const p = ui.profile!;
  const en = c.encounters[ui.encounter!];
  const rid = runOf(c, ui.encounter!);
  const fixed = en.playerDeck ? `Borrowed deck: ${m.decks?.[en.playerDeck] ? en.playerDeck : en.playerDeck}` : rid && p.run?.id === rid ? `Run deck: ${p.run.deck}` : null;
  const deckName = rid && p.run?.id === rid ? p.run.deck : ui.campDeck;
  const deck = en.playerDeck ? ({ ...(m.decks ?? {}), ...(c.decks ?? {}) } as Record<string, any>)[en.playerDeck] : p.decks[deckName];
  const errs = deck ? [...deckErrors(m, deck), ...(en.playerDeck ? [] : ownedErrors(p.collection, deck))] : ['Choose a deck'];
  const won = !!p.wins[ui.encounter!];
  return h('div', { class: 'screen encounter', style: themeStyle(m) },
    topnav([c.name, () => A.go('campaign')], en.name, money(c, p)),
    ui.dialog && dialogue(ui, A, en.portrait ?? '⚔'),
    h('div', { class: 'versus' },
      h('div', { class: 'vs-card' }, h('div', { class: 'portrait big' }, en.portrait ?? '⚔'), h('h2', {}, en.opponent), h('p', { class: 'muted' }, en.name), h('span', { class: cls('chip', 'ai-level', en.ai?.kind ?? 'heuristic') }, AI_NAME[en.ai?.kind ?? 'heuristic'])),
      h('div', { class: 'vs-mid' }, 'VS'),
      h('div', { class: 'vs-card' },
        h('div', { class: 'portrait big you' }, '★'), h('h2', {}, 'You'),
        fixed ? h('p', { class: 'deck-fixed' }, `🔒 ${fixed}`) : [select(ui.campDeck, Object.keys(p.decks).map((d) => [d, d]), A.setCampDeck, 'Your deck', 'deck-select'),
          h('button', { class: 'link', onclick: () => A.editCampaignDeck(ui.campDeck) }, 'Edit decks')],
        errs.length > 0 && h('ul', { class: 'errs' }, errs.slice(0, 4).map((x) => h('li', {}, x))))),
    !Object.keys(p.decks).length && h('p', { class: 'center-row muted' }, 'You have no deck yet: claim a starter deck in the Shop.'),
    h('div', { class: 'stakes' }, h('strong', {}, won ? 'Replay reward: ' : 'Reward: '), rewardChips(c, won ? en.rewards?.repeat : en.rewards?.first, m),
      en.rewards?.loss && [h('strong', {}, ' · Even in defeat: '), rewardChips(c, en.rewards.loss, m)]),
    en.bonus && !p.ledger.includes(`bonus:${ui.encounter}`) && h('div', { class: 'stakes bonus' }, h('strong', {}, '★ Bonus: '),
      `win${en.bonus.turns ? ` within ${en.bonus.turns} turns` : ''}${en.bonus.turns && en.bonus.life ? ' and' : ''}${en.bonus.life ? ` with ${en.bonus.life}+ life` : ''} for `, rewardChips(c, en.bonus.reward, m)),
    rid && h('p', { class: 'center-row muted' }, `🏁 ${c.runs![rid].name}: battle ${(p.run?.i ?? 0) + 1} of ${c.runs![rid].battles.length}. Lose and the run starts over.`),
    h('div', { class: 'center-row' }, h('button', { class: 'cta', disabled: errs.length > 0, onclick: A.playEncounter }, 'Fight!')));
}

export function rewardScreen(ui: UI, A: any) {
  const m = ui.mod!;
  const c = campaign()!;
  const r = ui.reward!;
  const g = r.granted;
  const cards = g ? [...g.cards, ...g.packs.flatMap((x) => x.cards)] : [];
  return h('div', { class: 'screen reward', style: themeStyle(m) },
    h('h1', { class: cls('result', r.won ? 'win' : 'loss') }, r.won ? 'Victory' : 'Defeat'),
    r.lines.map((l: Line) => h('blockquote', {}, h('strong', {}, l.speaker), ` — ${l.text}`)),
    g && h('div', { class: 'loot' },
      Object.entries(g.coins ?? { [mainCurrency(c)]: g.currency }).filter(([, n]) => n > 0).map(([id, n]) => h('div', { class: 'loot-money', 'data-coin': id }, `+${n} ${coinName(c, id).icon} ${coinName(c, id).name}`)),
      cards.length > 0 && h('div', { class: 'grid reveal' }, cards.map((x, i) => h('div', { class: 'flip', style: `animation-delay:${i * 90}ms` }, cardFace(m, x, { size: 'md' }))))),
    g && g.dupeCoins > 0 && h('p', { class: 'muted' }, `${g.dupes} extra cop${g.dupes === 1 ? 'y' : 'ies'} became +${g.dupeCoins} ${coinName(c, c.dupes?.currency).name}`),
    r.bonus && h('div', { class: 'loot bonus' }, h('strong', {}, '★ Bonus objective complete!'), Object.entries(r.bonus.coins).filter(([, n]) => n > 0).map(([id, n]) => h('div', { class: 'loot-money' }, `+${n} ${coinName(c, id).icon} ${coinName(c, id).name}`))),
    r.run && h('div', { class: cls('run-news', r.run.done && 'done', r.run.failed && 'failed'), 'data-run-news': r.run.failed ? 'failed' : r.run.done ? 'done' : 'next' },
      r.run.done ? [h('strong', {}, `🏁 ${r.run.name} complete!`), r.run.granted && Object.entries(r.run.granted.coins).filter(([, n]) => n > 0).map(([id, n]) => h('div', { class: 'loot-money' }, `+${n} ${coinName(c, id).icon} ${coinName(c, id).name}`))]
        : r.run.failed ? h('strong', {}, `🏁 ${r.run.name}: the run is over. Start again from the first battle.`)
          : h('strong', {}, `🏁 ${r.run.name}: ${r.run.step} of ${r.run.total} won. Keep going!`)),
    ui.profile?.choice && h('div', { class: 'reward-choice', 'data-choice': '1' }, h('h3', {}, 'Choose one card to keep'),
      h('div', { class: 'grid' }, ui.profile.choice.options.map((x) => h('button', { class: 'choice-card', 'data-take': x, onclick: () => A.takeChoice(x) }, cardFace(m, x, { size: 'md' }))))),
    !r.won && !g && !r.run?.failed && h('p', { class: 'muted' }, 'No rewards this time. Adjust your deck and try again.'),
    h('div', { class: 'center-row' },
      r.run && !r.run.done && !r.run.failed && h('button', { class: 'cta', 'data-act': 'run-next', disabled: !!ui.profile?.choice, onclick: () => A.openEncounter(c.runs![r.run!.id].battles[r.run!.step]) }, 'Next battle'),
      h('button', { class: r.run && !r.run.done && !r.run.failed ? 'ghost' : 'cta', disabled: !!ui.profile?.choice, onclick: () => A.go('campaign') }, 'Back to the map')));
}

/** A battle run: its battles in order, the deck it locks, and its progress. */
export function runScreen(ui: UI, A: any) {
  const m = ui.mod!;
  const c = campaign()!;
  const p = ui.profile!;
  const id = ui.encounter!;
  const r = c.runs![id];
  const live = p.run?.id === id ? p.run : null;
  const deck = p.decks[ui.campDeck];
  const errs = live ? [] : deck ? [...deckErrors(m, deck), ...ownedErrors(p.collection, deck)] : ['Choose a deck'];
  return h('div', { class: 'screen encounter run', style: themeStyle(m) },
    topnav([c.name, () => A.go('campaign')], r.name, money(c, p)),
    ui.dialog && dialogue(ui, A, r.portrait ?? '🏁'),
    h('p', { class: 'center-row muted' }, 'Win every battle in a row with the same deck. Lose once and the run starts over.'),
    h('ol', { class: 'run-steps' }, r.battles.map((b, i) => { const en = c.encounters[b]; const state = live ? (i < live.i ? 'won' : i === live.i ? 'next' : 'ahead') : 'ahead';
      return h('li', { class: state, 'data-step': b }, h('span', { class: 'node-portrait' }, en.portrait ?? '⚔'), h('strong', {}, en.name), h('span', { class: 'muted' }, ` vs ${en.opponent}`), state === 'won' ? ' ✓' : state === 'next' ? ' ← next' : ''); })),
    h('div', { class: 'stakes' }, h('strong', {}, p.wins[id] ? 'Run reward again: ' : 'Run reward: '), rewardChips(c, p.wins[id] ? r.rewards?.repeat : r.rewards?.first, m)),
    live ? h('div', { class: 'center-row' }, h('p', {}, `🔒 Deck: ${live.deck}`), h('button', { class: 'cta', 'data-act': 'run-continue', onclick: () => A.openEncounter(r.battles[live.i]) }, `Battle ${live.i + 1}: ${c.encounters[r.battles[live.i]].name}`),
        h('button', { class: 'ghost danger', onclick: A.abandonRun }, 'Give up the run'))
      : h('div', { class: 'center-row' }, select(ui.campDeck, Object.keys(p.decks).map((d) => [d, d]), A.setCampDeck, 'Your deck for the whole run', 'deck-select'),
        errs.length > 0 && h('ul', { class: 'errs' }, errs.slice(0, 4).map((x) => h('li', {}, x))),
        h('button', { class: 'cta', disabled: errs.length > 0 || (!!p.run && p.run.id !== id), 'data-act': 'run-start', onclick: A.startRun }, p.run && p.run.id !== id ? 'Finish or give up your other run first' : 'Start the run')));
}

/** Export, import and restore saved progress. */
function saveTools(A: any) {
  const baks = profileBackups();
  return h('details', { class: 'save-tools' }, h('summary', {}, '💾 Saved progress'),
    h('div', { class: 'camp-actions' },
      h('button', { onclick: A.exportProfile, 'data-act': 'export-progress' }, '⬇ Export progress'),
      h('label', { class: 'mk-file' }, '⬆ Import progress ', h('input', { type: 'file', accept: '.json,application/json', onchange: (e: Event) => { const el = e.target as HTMLInputElement; const f = el.files?.[0]; if (f) A.importProfile(f); el.value = ''; } })),
      baks.length > 1 && h('label', { class: 'fld' }, h('span', {}, 'Restore a backup'), h('select', { onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) A.restoreBackup(Number(v)); } },
        [['', 'choose…'], ...baks.slice(1).map((b, i) => [String(i + 1), new Date(b.at).toLocaleString()])].map(([v, l]) => h('option', { value: v }, l))))));
}

export function shopScreen(ui: UI, A: any) {
  const m = ui.mod!;
  const c = campaign()!;
  const p = ui.profile;
  if (!p) return h('div', { class: 'screen shop', style: themeStyle(m) }, topnav([m.manifest.displayName, () => A.go('home')], 'Shop'),
    h('div', { class: 'empty' }, hasEncounters(c) ? [h('p', {}, 'Begin the campaign to earn currency.'), h('button', { class: 'cta', onclick: () => A.go('campaign') }, 'Go to campaign')]
      : [h('p', {}, 'Open your collection to start shopping.'), h('button', { class: 'cta', 'data-act': 'open-shop', onclick: A.openShop }, 'Open the shop')]));
  return h('div', { class: 'screen shop', style: themeStyle(m) },
    topnav([m.manifest.displayName, () => A.go('home')], 'Shop', money(c, p)),
    !hasEncounters(c) && h('div', { class: 'camp-actions' }, h('button', { onclick: () => A.editCampaignDeck(Object.keys(p.decks)[0] ?? null), 'data-camp': 'decks' }, '🂠 Your decks')),
    saveTools(A),
    c.craft && h('div', { class: 'seg shop-tabs', role: 'tablist' }, (['buy', 'craft'] as const).map((t) => h('button', { class: cls((ui.shopTab ?? 'buy') === t && 'on'), role: 'tab', 'data-tab': t, onclick: () => A.setShopTab(t) }, t === 'buy' ? 'Buy' : 'Craft cards'))),
    c.craft && ui.shopTab === 'craft' ? craftTab(ui, A, c, p) :
    ((L) => [L.bar && h('div', { class: 'shop-bar' }, L.bar), h('div', { class: 'shop-grid' }, L.page.map((it) => {
      const left = it.stock === undefined ? null : it.stock - (p.bought[it.id] ?? 0);
      const why = itemBlocked(c, p, it);
      const art = assetUrl(m.manifest.moduleId, it.art, it.booster ? `assets/packs/${it.booster}` : it.deck ? `assets/decks/${it.deck}` : undefined);
      const deck = it.deck ? ({ ...(m.decks ?? {}), ...(c.decks ?? {}) } as Record<string, any>)[it.deck] : null;
      const lead = deck ? (Array.isArray(deck) ? deck[0] : Object.values(deck as Record<string, string[]>)[0][0]) : null;
      const n = deck ? (Array.isArray(deck) ? deck.length : Object.values(deck as Record<string, string[]>).flat().length) : 0;
      return h('div', { class: cls('shop-item', it.group && 'promo', why && 'blocked'), 'data-item': it.id },
        it.group && h('span', { class: 'promo-tag' }, it.price === 0 ? 'Free promo · choose one' : 'Choose one'),
        it.badge && h('span', { class: 'item-badge' }, it.badge),
        art ? h('img', { class: 'item-art', src: art, alt: it.name })
          : it.booster ? h('div', { class: 'pack' }, h('span', { class: 'pack-emblem' }, emblem(m)), h('span', {}, it.name),
            h('span', { class: 'muted' }, `${c.boosters![it.booster].slots.reduce((a, s) => a + s.count, 0)} cards`))
          : it.bundle ? h('div', { class: 'pack bundle' }, h('span', { class: 'pack-emblem' }, '🎁'), h('span', {}, it.name))
            : lead ? cardFace(m, lead, { size: 'md' }) : cardFace(m, it.card!, { size: 'md' }),
        h('strong', {}, it.name),
        it.text && h('p', { class: 'muted item-text' }, it.text),
        deck && h('div', { class: 'muted' }, `${n}-card ready-to-play deck`),
        it.booster && h('details', { class: 'odds' }, h('summary', {}, 'What can be inside'), h('ul', {}, c.boosters![it.booster].slots.map((s) => h('li', {}, `${s.count} × from ${s.pool.length} card${s.pool.length === 1 ? '' : 's'}${(() => { const r = [...new Set(s.pool.map((x) => c.rarity?.[x] ?? 'common'))]; return r.length === 1 ? ` (${r[0]})` : ''; })()}`)),
          c.boosters![it.booster].pity && h('li', {}, `A ${c.boosters![it.booster].pity!.rarity} card at least every ${c.boosters![it.booster].pity!.every} packs`))),
        it.bundle && h('ul', { class: 'muted bundle-list' }, [...(it.bundle.packs ?? []).reduce((mm, x) => mm.set(x, (mm.get(x) ?? 0) + 1), new Map<string, number>())].map(([x, k]) => h('li', {}, `${k} × ${c.boosters?.[x]?.name ?? x}`)),
          Object.entries(it.bundle.coins ?? {}).map(([id, k]) => h('li', {}, `${coinName(c, id).icon} ${k} ${coinName(c, id).name}`)), (it.bundle.cards ?? []).map((x) => h('li', {}, `🂠 ${m.card.get(x)?.name ?? x}`))),
        it.priceStep ? h('div', { class: 'muted' }, `Price rises by ${it.priceStep} each time`) : null,
        h('div', { class: 'price' }, (() => { const pr = priceOf(it, p); const cn = coinName(c, it.currency);
          return [pr !== it.price && h('s', { class: 'muted' }, `${cn.icon} ${it.price}`), ' ', pr === 0 ? 'Free' : `${cn.icon} ${pr}`, pr !== it.price && h('span', { class: 'promo-note' }, ' first one')]; })()),
        left !== null && it.price > 0 && h('div', { class: 'muted' }, left > 0 ? `${left} left` : 'Sold out'),
        left === null && h('div', { class: 'muted' }, 'Buy as often as you like'),
        h('button', { class: 'cta small', disabled: !!why, 'data-buy': it.id, onclick: () => A.buyItem(it.id) }, why ?? (priceOf(it, p) === 0 ? 'Claim' : 'Buy')));
    }))])(searchList('shop', c.shop ?? [], { noun: 'items', per: 24, text: (it) => `${it.name} ${it.text ?? ''} ${it.badge ?? ''} ${it.group ?? ''}`,
      filters: [{ id: 'kind', label: 'Show', options: [['', 'Everything'], ['booster', 'Booster packs'], ['deck', 'Decks'], ['card', 'Single cards'], ['bundle', 'Bundles']],
        test: (it, v) => (v === 'booster' ? !!it.booster && !it.bundle : v === 'deck' ? !!it.deck : v === 'bundle' ? !!it.bundle : v === 'card' ? !!it.card : true) },
      { id: 'can', label: 'Availability', options: [['', 'Any'], ['now', 'Can buy now'], ['locked', 'Locked or sold out']], test: (it, v) => (v === 'now' ? !itemBlocked(c, p, it) : !!itemBlocked(c, p, it)) }] })),
    ui.reveal && h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'panel-pop wide' }, h('h2', {}, 'You got'),
        h('div', { class: 'grid reveal' }, ui.reveal.map((x, i) => h('div', { class: 'flip', style: `animation-delay:${i * 120}ms` }, cardFace(m, x, { size: 'md' })))),
        h('button', { class: 'cta', onclick: A.closeReveal }, 'Collect'))));
}

/** Crafting: make a copy of any collectible card for its price (by rarity). */
function craftTab(ui: UI, A: any, c: Campaign, p: Profile) {
  const m = ui.mod!;
  const all = m.cards.filter((k: any) => !['token', 'leader'].includes(k.role) && craftPrice(c, k.id) !== null);
  const cn = coinName(c, c.craft!.currency);
  const types = [...new Set(all.map((k: any) => k.type as string))].sort();
  const L = searchList('craft', all, { noun: 'cards', per: 30, always: true, text: (k: any) => `${k.name} ${k.type} ${k.text ?? ''}`,
    filters: [{ id: 'rarity', label: 'Rarity', options: [['', 'Any rarity'], ['common', 'Common'], ['uncommon', 'Uncommon'], ['rare', 'Rare'], ['mythic', 'Mythic']], test: (k: any, v) => (k.rarity ?? 'common') === v },
      { id: 'type', label: 'Type', options: [['', 'Any type'], ...types.map((t) => [t, title(t)] as [string, string])], test: (k: any, v) => k.type === v },
      { id: 'own', label: 'Owned', options: [['', 'Owned or not'], ['no', "Cards I don't own"], ['yes', 'Cards I own']], test: (k: any, v) => ((p.collection[k.id] ?? 0) > 0) === (v === 'yes') }] });
  return h('div', { class: 'craft' }, L.bar,
    h('div', { class: 'shop-grid' }, L.page.map((k: any) => { const price = craftPrice(c, k.id)!; const own = p.collection[k.id] ?? 0; const full = !!c.dupes && own >= c.dupes.max;
      return h('div', { class: 'shop-item', 'data-craft': k.id }, cardFace(m, k.id, { size: 'md' }), h('div', { class: 'muted' }, `You own ${own}`), h('div', { class: 'price' }, `${cn.icon} ${price}`),
        h('button', { class: 'cta small', disabled: full || balance(c, p, c.craft!.currency) < price, onclick: () => A.craftCard(k.id) }, full ? 'At the limit' : 'Craft')); })));
}
