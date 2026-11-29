// Scale helpers. Every list in the app must stay usable with thousands of entries (a full TCG has thousands of cards,
// hundreds of keywords and tribes, and a single-player game can have hundreds of battles):
// - searchList: search, filters and paging for a long list; only the current page is built.
// - pickMany / pickOne: searchable pickers instead of a checkbox per item or a dropdown with thousands of options.
// Their state (search text, page, filters) lives here, keyed by a stable string, so it survives the full redraws.
import { redraw } from '../main.ts';
import { type Child, cls, h } from './kit.ts';

const Q = new Map<string, string>();
const PAGE = new Map<string, number>();
const FIL = new Map<string, string>();
const MORE = new Set<string>();
const norm = (s: string) => s.toLowerCase();
const matches = (q: string, text: string) => { const s = norm(text); return norm(q).trim().split(/\s+/).every((w) => s.includes(w)); };

export interface ListFilter<T> { id: string; label: string; options: [string, string][]; test: (t: T, v: string) => boolean }
export interface ListOpts<T> { text: (t: T) => string; per?: number; always?: boolean; filters?: ListFilter<T>[]; noun?: string; extra?: Child; sorts?: [string, string, (a: T, b: T) => number][] }

/** Jump a list to its last page (after adding an item, so the new one is on screen). */
export const toLastPage = (key: string) => PAGE.set(key, 1e9);
export const listQuery = (key: string) => Q.get(key) ?? '';

/** Search, filters, sort and paging for any long list. Returns the toolbar, the current page and every match. */
export function searchList<T>(key: string, items: T[], o: ListOpts<T>) {
  const fs = (o.filters ?? []).filter((f) => f.options.length > 2);
  const q = Q.get(key) ?? '';
  let hits = items;
  for (const f of fs) { const v = FIL.get(`${key}:${f.id}`) ?? ''; if (v) hits = hits.filter((t) => f.test(t, v)); }
  if (q.trim()) hits = hits.filter((t) => matches(q, o.text(t)));
  const sortId = FIL.get(`${key}:sort`) ?? '';
  const sort = o.sorts?.find((s) => s[0] === sortId);
  if (sort) hits = [...hits].sort(sort[2]);
  const per = o.per ?? 20;
  const pages = Math.max(1, Math.ceil(hits.length / per));
  const pg = Math.min(PAGE.get(key) ?? 0, pages - 1);
  const go = (n: number) => { PAGE.set(key, n); redraw(); };
  const setF = (id: string, v: string) => { FIL.set(`${key}:${id}`, v); PAGE.set(key, 0); redraw(); };
  const noun = o.noun ?? 'items';
  const filtered = hits.length !== items.length;
  const big = items.length > per || filtered || !!o.always;
  const bar = h('div', { class: 'sl-bar', 'data-list': key },
    big && h('input', { type: 'search', class: 'sl-search', placeholder: `Search ${items.length} ${noun}…`, value: q, 'data-keep': `sl:${key}`, 'aria-label': `Search ${noun}`,
      oninput: (e: Event) => { Q.set(key, (e.target as HTMLInputElement).value); PAGE.set(key, 0); redraw(); } }),
    big && fs.map((f) => h('select', { 'aria-label': f.label, onchange: (e: Event) => setF(f.id, (e.target as HTMLSelectElement).value) },
      f.options.map(([v, l]) => h('option', { value: v, selected: (FIL.get(`${key}:${f.id}`) ?? '') === v }, l)))),
    big && !!o.sorts?.length && h('select', { 'aria-label': 'Sort', onchange: (e: Event) => setF('sort', (e.target as HTMLSelectElement).value) },
      h('option', { value: '', selected: !sortId }, 'Sort: as made'), o.sorts.map(([id, l]) => h('option', { value: id, selected: sortId === id }, `Sort: ${l}`))),
    o.extra,
    h('span', { class: 'sl-count muted' }, filtered ? `${hits.length} of ${items.length} ${noun}` : `${items.length} ${noun}`),
    pages > 1 && h('span', { class: 'sl-pager' },
      h('button', { class: 'ghost small', disabled: pg === 0, onclick: () => go(pg - 1), 'aria-label': 'Previous page', 'data-act': 'sl-prev' }, '◀'),
      h('span', { class: 'muted' }, `${pg * per + 1}–${Math.min(hits.length, (pg + 1) * per)}`),
      h('button', { class: 'ghost small', disabled: pg >= pages - 1, onclick: () => go(pg + 1), 'aria-label': 'Next page', 'data-act': 'sl-next' }, '▶')));
  return { bar, page: hits.slice(pg * per, (pg + 1) * per), hits };
}

export type Opt = [id: string, label: string];
interface PickOpts { label?: string; placeholder?: string; limit?: number; ordered?: boolean; max?: number; create?: boolean }

/** Matches for a picker: up to `limit`, best first (prefix matches, then the rest). */
function results(all: Opt[], q: string, skip: Set<string>, limit: number): Opt[] {
  if (!q.trim()) return [];
  const out: Opt[] = [], later: Opt[] = [];
  const nq = norm(q.trim());
  for (const o of all) {
    if (skip.has(o[0]) || !matches(q, `${o[1]} ${o[0]}`)) continue;
    (norm(o[1]).startsWith(nq) ? out : later).push(o);
    if (out.length >= limit) break;
  }
  return [...out, ...later].slice(0, limit);
}
function searchBox(key: string, ph: string, label: string, hits: Opt[], pick: (id: string) => void, total: number) {
  const q = Q.get(key) ?? '';
  return h('div', { class: 'pk-search' },
    h('input', { type: 'search', placeholder: ph, value: q, 'data-keep': `pk:${key}`, 'aria-label': label,
      oninput: (e: Event) => { Q.set(key, (e.target as HTMLInputElement).value); redraw(); },
      onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); Q.set(key, ''); pick(hits[0][0]); } } }),
    q.trim() && h('div', { class: 'pk-results', role: 'listbox' },
      hits.length ? hits.map(([id, l]) => h('button', { class: 'pk-hit', role: 'option', onclick: () => { Q.set(key, ''); pick(id); } }, l))
        : h('span', { class: 'muted' }, `No match among ${total}.`)));
}

/** A searchable multi-picker: the chosen items as chips, plus a search box that suggests matches. */
export function pickMany(key: string, all: () => Opt[], chosen: string[], set: (next: string[]) => void, o: PickOpts = {}) {
  const list = all();
  const name = new Map(list);
  const shownMax = MORE.has(key) ? Infinity : 24;
  const full = o.max !== undefined && chosen.length >= o.max;
  const hits = full ? [] : results(list, Q.get(key) ?? '', o.ordered ? new Set() : new Set(chosen), o.limit ?? 8);
  const q = (Q.get(key) ?? '').trim();
  if (o.create && q && !chosen.includes(q) && !list.some((x) => norm(x[1]) === norm(q))) hits.push([q, `+ new: ${q}`]);
  return h('div', { class: 'pk', 'data-pick': key },
    o.label && h('span', { class: 'pk-label muted' }, o.label),
    h(o.ordered ? 'ol' : 'div', { class: cls('pk-chips', o.ordered && 'ordered') },
      chosen.slice(0, shownMax).map((id, i) => h(o.ordered ? 'li' : 'span', { class: 'chip pk-chip' }, name.get(id) ?? id,
        o.ordered && i > 0 && h('button', { class: 'x', 'aria-label': 'Move up', onclick: () => { const n = [...chosen]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set(n); } }, '↑'),
        h('button', { class: 'x', 'aria-label': `Remove ${name.get(id) ?? id}`, onclick: () => set(chosen.filter((_, j) => j !== i)) }, '✕'))),
      chosen.length > shownMax && h('button', { class: 'chip', onclick: () => { MORE.add(key); redraw(); } }, `+${chosen.length - shownMax} more`),
      MORE.has(key) && chosen.length > 24 && h('button', { class: 'chip', onclick: () => { MORE.delete(key); redraw(); } }, 'show fewer')),
    !full && searchBox(key, o.placeholder ?? `+ add (search ${list.length})`, o.label ?? 'Add', hits, (id) => set([...chosen, id]), list.length));
}

/** A searchable single picker: shows the current choice; type to change it. `none` allows clearing it. */
export function pickOne(key: string, all: () => Opt[], value: string | undefined, set: (v: string | undefined) => void, o: PickOpts & { none?: string } = {}) {
  const list = all();
  const cur = value ? (list.find((x) => x[0] === value)?.[1] ?? value) : (o.none ?? '—');
  const hits = results(list, Q.get(key) ?? '', new Set(value ? [value] : []), o.limit ?? 8);
  return h('div', { class: 'pk one', 'data-pick': key },
    o.label && h('span', { class: 'pk-label muted' }, o.label),
    h('div', { class: 'pk-chips' }, h('span', { class: cls('chip pk-chip', !value && 'dim') }, cur,
      value && o.none !== undefined && h('button', { class: 'x', 'aria-label': `Clear ${o.label ?? ''}`, onclick: () => set(undefined) }, '✕'))),
    searchBox(key, o.placeholder ?? `change (search ${list.length})`, o.label ?? 'Change', hits, (id) => set(id), list.length));
}

/** The first n items of a long list, with a button to show the rest (and fewer again). */
export function capped(key: string, items: Child[], n = 8): Child[] {
  if (items.length <= n) return items;
  const all = MORE.has(key);
  return [...(all ? items : items.slice(0, n)),
    h('button', { class: 'chip cap-more', onclick: () => { if (all) MORE.delete(key); else MORE.add(key); redraw(); } }, all ? 'Show fewer' : `Show all ${items.length} (+${items.length - n})`)];
}

/** Paging only (for lists that already have their own search): the toolbar and the current page. */
export function pager<T>(key: string, items: T[], per = 48, noun = 'cards') {
  const pages = Math.max(1, Math.ceil(items.length / per));
  const pg = Math.min(PAGE.get(key) ?? 0, pages - 1);
  const go = (n: number) => { PAGE.set(key, n); redraw(); window.scrollTo({ top: 0 }); };
  const bar = pages > 1 ? h('div', { class: 'sl-bar' }, h('span', { class: 'sl-count muted' }, `${items.length} ${noun}`),
    h('span', { class: 'sl-pager' },
      h('button', { class: 'ghost small', disabled: pg === 0, onclick: () => go(pg - 1), 'aria-label': 'Previous page', 'data-act': 'sl-prev' }, '◀'),
      h('span', { class: 'muted' }, `Page ${pg + 1} of ${pages}`),
      h('button', { class: 'ghost small', disabled: pg >= pages - 1, onclick: () => go(pg + 1), 'aria-label': 'Next page', 'data-act': 'sl-next' }, '▶'))) : null;
  return { bar, page: items.slice(pg * per, (pg + 1) * per) };
}

const OPEN = new Map<string, boolean>();
/** A fold-out whose body is only built while open; its open state survives redraws. */
export function foldBox(key: string, open: boolean, summary: Child, cls0: string, body: () => Child) {
  const isOpen = OPEN.get(key) ?? open;
  const d = h('details', { class: cls0, open: isOpen, 'data-fold': key }, h('summary', {}, summary), isOpen ? body() : null) as HTMLDetailsElement;
  d.addEventListener('toggle', () => { const was = OPEN.get(key) ?? open; OPEN.set(key, d.open); if (d.open && !was) redraw(); });
  return d;
}
