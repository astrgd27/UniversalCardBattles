# Status

## Direction (2026-11): a product for making TCGs
- **The Workshop (Game Maker) is the main product.** Its design philosophy has three depths:
  - **Basic:** mix and match elements, make simple cards, get a working TCG quickly.
  - **Advanced:** sub-menus with detailed options.
  - **Script:** rules and logic in the engine DSL.
- **Play mode:** a robust client for any module, with AI battles, a shop (boosters and decks), scenarios and campaigns, and multiplayer later. The battle screen is being rebuilt for ease of use: attack arrows, battle readouts, opponent moves shown step by step, an optional log, and animations for every card interaction.
- **Benchmark:** five default modules, each a mechanics-faithful clone with an original theme. Basic and Advanced should reach ~80% of each source, and scripting ~95%.

  | Module | Mechanics source | Theme |
  |---|---|---|
  | Crystal Circuit | Magic: The Gathering | sci-fi bionic warriors, five crystal energies |
  | Taste Dimension | Yu-Gi-Oh! | rival chefs summoning monstrous dishes |
  | Generation Wars | Riftbound | satire: five generations fight over cultural battlefields |
  | Ringworld Rumble | One Piece | isekai pro wrestling |
  | Looboo | Pokémon TCG | cute alien creatures; nutrients as resources |
  | Storyweavers | Disney Lorcana | public-domain fables and fairy tales; nursery rhymes as songs |
  | Arcade Showdown | UniVersus | an original fighting-game cast, serious to goofy |
  | Lairbreakers | Android: Netrunner | evil lords and their dungeons against a party of adventurers |

- **Order:**
  1. Clean slate (done).
  2. Battle-screen rebuild.
  3. The games one at a time: Generation Wars (playable) → Ringworld Rumble (playable) → Looboo (playable) → Crystal Circuit (playable) → Taste Dimension (playable) → Looboo → Crystal Circuit → Taste Dimension.
  4. Shop, campaign and multiplayer polish.
- **Battle screen, part 1 (done):** a battle director (`apps/web/src/ui/director.ts`) turns the viewer's events into beats that play one at a time:
  - a caption for every opponent move;
  - a spotlight on the card being played;
  - an attack arrow with the attacker lunging and the target shaking;
  - block callouts, and a battle readout (both cards, damage taken, DESTROYED stamps);
  - damage, life-card and prize callouts.

  The AI waits for its beats to finish before moving again (Fast AI shortens them). Also new: a phase strip in the HUD, players named "You" and "Opponent", a glow when counters or stats change, and the playtest Workshop button moved bottom-left.

- **Battle screen, part 5 (done): quality pass against modern digital clients** (Arena, Hearthstone, Master Duel, Snap):
  - Names: the table remembers every card the viewer has seen this match, so beats and the log name cards that have since moved (no more "→ a card").
  - Battle settings (pause menu and match setup, saved per device): speed (slow, normal, fast), animations (full, reduced, off), and toggles for the three features below.
  - Auto-pass (on by default): when passing is the only thing you can do (a response window, the opponent's turn), it passes for you; your own main phases always wait.
  - Combat preview (on by default): while choosing an attack target, each target shows the predicted damage, with ✖ when a card would be destroyed and ↩ for damage back to the attacker. Games that compare power show win, lose or tie.
  - Confirm ending the turn with attacks left (off by default).
  - 💤 on units that just arrived and can't attack yet (games with summoning sickness; Haste/Rush excepted).
  - The stack is drawn as small cards with their targets.
  - The end-turn button glows green when you have nothing left to do and shows "(N left)" when you still have moves.
- **Battle screen, part 4 (done): combat animations** (`apps/web/src/ui/anim.ts`, a layer above the table timed to the director's beats):
  - an attacker leaves its spot, flies at its target (which gets a pulsing ring), hits it with an impact burst and shake, and flies back;
  - a played card or used ability fires a bolt at every card or player it damaged, changed, moved, exhausted or destroyed (including targets picked while it resolved);
  - a destroyed card stays where it stood until its beat, then cracks, flashes red and burns away with sparks;
  - the default pace is slower (beats ×1.3, at least 0.9 s between AI moves); "Fast AI" in the match setup speeds it up. Reduced-motion users get the bursts without the movement.
- **Battle screen, part 3 (done): clarity and defined boards.**
  - Every action, yours and the opponent's, plays as a beat: the card, what it chose (a pulsing ring on each target, an arrow from its source) and a short list of what it did: damage, destroyed, drew N, +N to a stat, returned to hand, discarded, banished, milled, tokens, cards from the deck into play, and life, points or resource changes. Your own beats are shorter and smaller.
  - Floating labels on cards for buffs and debuffs (from `modified` events, which now carry their stat changes), heals, and damage; floating +N / -N beside player counters.
  - A "Last turn / This turn" recap beside the opponent's name lists the cards they played and used (hover or long-press to zoom).
  - Slot boards (Taste Dimension) draw as a fixed mat: the 5-slot monster row nearest the middle, the spell/trap row behind, the shared extra zones in a middle row, piles in a side column. Slot size comes from the screen height, so the whole board and your hand fit an iPad in landscape.
  - Battlefield games (Generation Wars) draw the battlefields as a central strip: the opponent's units above, yours below, the battlefield card and who controls it in the middle. Each seat keeps one compact row (legend, base, runes).
  - The compiler describes these shapes in `manifest.theme.mat` and `manifest.theme.lanes`.
  - Follow-up (user feedback from an iPad, about 1000×620 usable): slot boards are now one Duel Links-style board (opponent spells/traps, opponent monsters, extra zones, your monsters, your spells/traps) with card-shaped corner piles and the life/name column at the side; the action panel sits at the bottom right so the hand stays visible. Battlefield games keep names, counters and piles in a column beside each row, and the stack floats. Zone names are small and on top by default. Workshop: Name & Look → **Board & layout** (layout, zone names, card size, slot names, corner piles).
- **Battle screen, part 2 (done):**
  - a log docked beside the table: plain language by default, with a Details switch for every engine event, remembered between games;
  - hover zoom on desktop (a large live card beside the pointer);
  - arrows from the card being used to each target while choosing;
  - the pass button says what it does ("Next: Combat ▸", "End turn ▸", "No response", "Continue");
  - draw (fly in from the deck) and play (drop onto the board) animations.

  Phone layout is out of scope (tablet and desktop only). Also done: the board fits one viewport on tablet and desktop (card sizes follow the viewport height, the opponent's hand is a compact fan of backs, your hand fans and lifts on hover). Next for the battle screen, as the clones need them: "how to play this card" hints; per-card action menus with costs shown; showdown/chain panels for stack games.
- **Generation Wars (first clone, playable; mechanics reference: Riftbound):** `packages/modules/generation-wars`.
  - The source of truth is the Workshop blueprint (`blueprint.json`); `npm run -s modules` compiles it into the module files. A test fails if they are stale. "Edit in the Workshop" on the game menu (and "Remix" in the blueprint picker) opens a copy.
  - Content:
    - 78 cards: 5 generations (domains) × 12, 5 legends, 5 runes, 6 battlefields, 2 tokens;
    - 5 decks (40 main + champion + 6/6 runes + 3 battlefields).
  - Rules:
    - runes: 2 per turn, 3 on the second player's first turn; energy from the pool, power by recycling;
    - legend in play, chosen champion zone, partial mulligan (up to 2);
    - two battlefields, group moves, showdown window, fights (Tank, Assault, Shield, recall on a tie, heal);
    - conquer/hold scoring, the final-point rule, 8 points to win.
  - Keywords: Accelerate, Ganking, Temporary, Deathknell, Legion, Vision. All are Workshop options (see `docs/MAKER.md`, Conquest battlefields).
  - Balance: heuristic vs heuristic, 10–12 games per pairing, is about 30–70 after one tuning pass. Middle Management is still the strongest and Extremely Online the weakest.
  - Not yet emulated:
    - Hidden (facedown cards at a battlefield), Deflect;
    - Reaction-speed chains inside showdowns (the showdown is an alternating response window);
    - choosing battlefields and damage assignment by hand (both are automatic);
    - burn-out on an empty deck (decking out loses).
  - Fidelity pass (researched against the current Core Rules):
    - focus goes to the mover; Action spells in showdowns; Reactions on the chain (chain timing);
    - units can be played to a battlefield you control; Hidden; damage assigned by players with Tank first; burn out;
    - Deflect, Buff (max 1), Stun (no fight damage this turn), Equipment gear (equip costs);
    - 88 cards.
    - Battlefields stay random: the Core Rules say each player randomly selects one of their three.
  - Still not emulated: Spiritforged extras (Quick-Draw, Repeat, Weaponmaster, Unique), and Hidden targeting limits (spells played from hiding must target at that battlefield).
- **Ringworld Rumble (second clone, playable; mechanics reference: One Piece Card Game):** `packages/modules/ringworld-rumble`.
  - Built the same way as Generation Wars: a Workshop blueprint compiled by `npm run -s modules`, with a staleness test and "Edit in the Workshop".
  - Content:
    - 71 cards: 6 wrestling styles × 11 (High-Flyers, Grapplers, Showboats, Heels, Hardcore, Legends), 4 two-style Headliners, Hype!!;
    - 4 decks (50 main + 10 Hype!!).
  - Rules:
    - Headliner in play, with life cards equal to its Life;
    - Hype!! deck: 1 on the first player's first turn, then 2 a turn. Pay costs from it, or give it to the Headliner or a wrestler for +1000 this turn ("Hype ×N" conditions read what was given);
    - nobody attacks on their own first turn; wrestlers need a turn unless they have Hot Tag (Rush);
    - attack the Headliner or a rested wrestler; attackers win ties;
    - Run-In (Blocker) redirect, then a counter step: discard Counter values from hand or play Reversals;
    - life cards go to hand, with Comeback (Trigger) plays; Double Team takes 2 life, Pinfall trashes them; 5 wrestlers max.
  - Second pass, after checking the source game's later sets:
    - counters last one battle only;
    - Reversals can be played only in the counter step;
    - traits on every card (Luchador Guild, Elf Kingdom, Broadcast Network, Royal Family, Demon Court, Undead Circuit, Hall of Fame, Isekai'd), with a "look at the top 5, reveal a {trait}" card in each style and trait-based plays;
    - Hype!! verbs: add from the deck, set active, give spent Hype!! to the Headliner;
    - life verbs: hand to life, Title Belt Shrine;
    - keywords Springboard (Rush: Character), Blind Tag (Unblockable), Iron Chin (can't be K.O.'d in battle);
    - triggers "When this blocks" and "When your opponent attacks"; an "opponent's turn" passive;
    - trashing a wrestler to play one into a full ring.
    - 79 cards.
  - Balance: heuristic vs heuristic, 8 games per pairing, is about 35–65 after the second pass.
  - Not yet emulated:
    - face-up life cards (life is a hidden zone);
    - attributes (Slash/Strike/…; few effects use them);
    - "this card can't be rested" protections and power-setting effects;
    - [Opponent's Turn] activated abilities.
- **Looboo (third clone, playable; mechanics reference: Pokémon TCG):** `packages/modules/looboo`, a Workshop blueprint like the others.
  - Content:
    - 47 cards (a content pass comes later): 6 nutrient types (Spore, Ember, Brine, Spark, Dream, Crunch), evolution lines (Basic → Stage 1 → Stage 2);
    - Looboo XL (2 prizes) and Prime (3 prizes);
    - Gadgets (Items), Helpers (Supporters: 1 per turn, not on turn 1), Habitats (Stadiums), Gear (Tools: 1 per Looboo), a Rare Find limit of 1 (ACE SPEC);
    - basic and special Nutrients;
    - 4 decks of 60.
  - Rules:
    - Active + 5 Bench; setup puts basics on the Active and Bench; mulligan only without a basic, with bonus draws for the opponent;
    - prizes 6; the first player can't attack or use a Helper on turn 1; no evolving on your own first turn or on a Looboo played this turn;
    - one Nutrient attachment per turn; retreat by discarding; weakness ×2, resistance −30;
    - attacks end the turn; win by prizes, an empty board or deck-out.
  - Statuses come from the generic status block (Pokémon configuration): Queasy (poison 10), Toasty (burn 20 + flip), Snoozy (sleep, flip to wake), Stunned (paralysis until the end of your next turn), Dizzy (confusion, flip or take 30). The checkup runs between turns.
  - Also: coin-flip attacks, bench damage, energy-scaling attacks, gust/switch, deck search, Leap Candy (skip a stage).
  - Balance and content are deferred, per the user (mechanics and tests first).
  - Not yet: abilities usable from the bench with restrictions (they work as once-per-turn activations), Tera, Lost Zone, devolving.
- **Storyweavers (sixth clone, playable; mechanics reference: Disney Lorcana, rules 2.3 / Hyperia City):** `packages/modules/storyweavers`. Public-domain fables, legends and fairy tales; songs are nursery rhymes.
  - 61 cards in six colors (Hearth, Moonlit, Thicket, Ember, Tide, Iron) and four 60-card two-color decks.
  - Rules: Wonder from a face-down Wishing Well (inkable cards only, one a turn); characters with strength, willpower and lore; questing to 20 lore; challenges against exhausted characters and any place; damage stays; "drying" (no questing or challenging the turn played; Swift can challenge). Hand 7 with a partial mulligan; first player skips the draw; at most 2 colors; ending your turn with an empty deck loses.
  - Keywords: Steadfast (Bodyguard), Brave (Challenger), Elusive (Evasive), Watchful (Alert), Headstrong (Reckless), Wanderlust (Adventurous), Sturdy (Resist), Swift (Rush), Helping Hand (Support), Charmed (Ward), Fleeting (Vanish), Bookmark (Boost), Late Bloomer (Underdog), Songbird (Singer), Round (Sing Together), Rhyme (Song).
  - Shift versions; places with move costs, lore at the start of the turn and "here" bonuses; items; saved Wonder (ink drops).
  - Tests: `tests/storyweavers.test.ts` (10 tests: AI games won on lore, and set pieces for each rule).
  - Not modeled yet: Universal and named-class Shift, "if an ink drop was spent" bonuses, and discard-choice effects.
- **Arcade Showdown (seventh clone, playable; mechanics reference: UniVersus, rules reference 1.2.9):** `packages/modules/arcade-showdown`. An original arcade fighting-game cast, from a disgraced ronin and an exorcist nun to a sentient vending machine and a skillet-wielding grandma.
  - 60 cards in six styles (Fury, Flow, Grit, Spirit, Chaos, Honor), six fighters (vitality and hand size; once-a-turn Enhance or Response) and four 60-card decks; cards must share a style with the fighter.
  - Rules: skill checks with progressive difficulty; foundations committed to cover a shortfall; a failed check ends the turn; the card pool sorted at the end of the turn; attacks with zone, speed and damage; the enhance step; blocks from hand with a check (full or half); momentum from attacks that hit; draw up to hand size each turn; the first player skips the first draw and nobody attacks on their first turn.
  - Keywords: EX, Powerful, Stun, Breaker, Flash, Combo.
  - Tests: `tests/arcade-showdown.test.ts` (7 tests: knockouts in AI games, and set pieces for each rule).
  - Not modeled yet: Multiple, Throw, Desperation, Reversal, Gauge, power tokens, transforms, and abilities that respond to specific card types.
- **Lairbreakers (eighth clone, playable; mechanics reference: Android: Netrunner):** `packages/modules/lairbreakers`. Dark Lords guard their lairs; adventuring parties break in.
  - 73 cards: four Dark Lords with their own kinds of baddies (the Lich's undead, Queen Cinderscale's dragons, the Goblin King's traps, the Hollow Prince's demons) and three parties (Warriors, Rogues, Mages), plus neutral cards for each side; seven decks (45 for a Lord, 39 for a party).
  - Rules: asymmetric sides; the Lord goes first with 3 actions and a mandatory draw, the party has 4; banked gold; no ending a turn with actions left; servers (Throne Room, Scheme Vault, Crypt, three Dungeons) with face-down guardians and an install tax; rezzing; advancing and scoring schemes; runs with jack-out, encounters, breakers by kind (Walls, Locks, Monsters), subroutines; access, stealing and trashing; trap minions; wounds and flatline; tags and trashing tagged allies; memory; 7 points to win; the Lord loses on an empty Scheme Vault.
  - Tests: `tests/lairbreakers.test.ts` (10 tests).
  - Not modeled yet: traces, upgrades in central servers, virus counters, meat and brain damage, rezzing ICE outside runs, paid abilities during runs, and agenda point minimums for decks.
  - AI note: the heuristic Dark Lord seldom scores, because a face-down scheme is worth little until it is advanced. Most AI games end in steals, flatlines or the Lord running out of cards. That is for the later AI and balance pass.
- **Taste Dimension (fifth clone, playable; mechanics reference: Yu-Gi-Oh!):** `packages/modules/taste-dimension`.
  - Content:
    - 46 cards (a content pass comes later): four kitchens (Dim Sum Dynasty, Inferno Noodle House, Patisserie Royale, Spice Market);
    - Fusion/Synchro/Xyz/Link/Ritual dishes, pendulum scales;
    - Recipes (normal, quick-play, equip, continuous, field Kitchen), traps (normal, counter, continuous);
    - 4 decks of 40 + extra decks.
  - Rules:
    - 8000 LP; one normal summon or set per turn, tributes for level 5+; attack/defense positions, set, flip, position changes;
    - ATK vs ATK/DEF battle with damage and piercing; chain timing with speeds 1/2/3;
    - the board grid with chosen zones, two shared Extra Monster Zones and full link arrows (including into the opponent's side);
    - all summon methods; quick effects, hand traps, graveyard effects, detach, flip effects, once per turn per name.
  - Tests:
    - shared extra zones (the opponent's right blocks your left);
    - a second link only where the first one's arrows point, and an arrow aura that boosts only the pointed-at unit;
    - synchro offers only exact-total materials;
    - xyz attaches and detaches; pendulum offers only levels between the scales;
    - ritual, and fusion with named materials.
  - Not yet: co-linked effects, materials that count as more than one (Link-2 as two), "summoned this way" restrictions, choosing the summon position for special summons, monster effect negation as a separate verb.
- **Dice rolls (Workshop block):** roll N dice with S sides, with result-range effects, "then" effects, and amounts equal to the roll (see `docs/MAKER.md`). No default game uses them yet.
- **Crystal Circuit (fourth clone, playable; mechanics reference: Magic: The Gathering):** `packages/modules/crystal-circuit`.
  - Content:
    - 64 cards: five crystals (Quartz, Azure, Onyx, Ruby, Jade);
    - arrays/reactors and enters-tapped dual conduits;
    - Units, Protocols (instants), Programs (sorceries), Mods (auras/curses), Gear (equipment), Devices, Power Cell tokens, Operators (planeswalkers), a Vehicle, Spacecraft;
    - 4 two-color decks of 60.
  - Rules:
    - stack timing; London mulligan; 20 life; land drop 1 per turn; two main phases around combat;
    - mass combat with first strike and double strike, trample, deathtouch, lifelink, flying and reach, menace, vigilance, haste;
    - indestructible, hexproof, ward, flash, prowess, the legend rule;
    - kicker, flashback, cycling, landfall, fight, surveil, crew, station, loyalty abilities.
  - Tests: set-piece boards check trample over deathtouch, double strike, an unblockable flyer, attacking an Operator, the legend rule, a counterspell response and the London mulligan.
  - Not yet: protection, Battles, Sagas, Adventures/Rooms, Snow, convoke, manual damage division and blocker ordering (automatic), mana abilities on lands beyond the pool model.
  - Fixed along the way (affected other games): permanents with no custom zone never entered play (Ringworld Rumble's Venues); colorless attackers always triggered weakness/resistance in Looboo; untyped cost reducers never applied; an object var can't hold an id (`set` stores numbers), so combat references use links.
- **Clean slate (done):**
  - Every module and its artwork was deleted (NIGHTFALL, Shadow Earth and the Workshop starter games; git history keeps them).
  - The eight small reference games survive only as engine test fixtures in `packages/test-harness/fixtures`.
  - The app ships no modules until the five clones land in `packages/modules`.


## Done: M1, rules kernel
- Deterministic state, events, sfc32 RNG, command log, replay, event hash, serialize/restore.
- S-expression DSL (expressions and effects), resumable effect frames, decisions (`choose`).
- Triggers: rule triggers, card triggers, `enter`, last-known-info `leave`/`destroyed`, APNAP.
- State checks, phase machine, turn limit.
- Legal action templates with target slots, and `proposeAction` explanation trees.
- Per-field event masks for hidden info, and `observe()` views.
- Static module validator and deck legality.
- **Spark Duel**: 19 original cards, 2 decks. Covers immediate timing, energy growth, guard, haste, enter/death triggers, opponent decisions.
- Random agent, `playMatch`, sim CLI.
- 13 tests covering validation, flow, explanations, interactions, replay, restore, hidden info and invariants.

Known: random-vs-random, Ember Rush beats Stone Ward about 95% of the time. Mirror matches are about 55/45 in favour of the first player. Revisit balance once there is a heuristic AI (M6).

## Done: M2, timing and effects
- Timing protocols, set globally or per phase:
  - immediate
  - priority stack (retain, pass sequence, LIFO, priority returns to the active player)
  - chain (responses pass priority on, speed ladder, back-to-back resolution, triggers form a new chain)
- Targets are rechecked on resolution and fizzle if gone. `counter` with `countered` effects.
- Replacement and prevention pipeline (`instead` / `modify`, applied once each, in module order then timestamp).
- Continuous effects: computed `stats` and keywords by layer, with timestamps and dependency ordering (cycles fall back to timestamp). Temporary `modify ... until turn`.
- Relationships (`link`), with aura-style attachments.
- Controller orders simultaneous triggers (`order` decision). Costs are atomic (`choose required`).
- Views include the stack and computed stats/keywords.
- **Arcane Duel**: 21 cards, 2 decks. Covers stack, fast spells, counter, fizzle, ward replacement, damage reduction, anthem and threshold statics, set/add/counters layers, aura, activated abilities, charge alt-win.
- 26 tests. Replay, restore, hidden-info and invariant suites run on both games.

Balance (random-vs-random):
- Arcane Duel: Storm Circle wins about 60–65% (about 55% when it goes second). 59% of wins come from charge.
- Spark Duel: Ember Rush beats Stone Ward about 95% of the time. Revisit both with a heuristic AI (M6).

Known simplifications:
- Triggered abilities choose targets when they resolve, not when they go on the stack.
- An activated ability doesn't resolve if its source has left play.
- Replacement order is module order plus timestamp, not the affected player's choice.
- An `instead` lineage is exempt from that same replacement.

## Done: M3, module SDK
- `packages/module-sdk`: a browser-safe ZIP reader and writer with hostile-archive defences, a strict JSON parser with positions, and a package loader. The loader checks layout, engine range, capabilities, sha256 content hashes and assets, and supports expansions.
- Validator issues are JSON pointers, mapped to `file:line:col`. It also checks structure (field types).
- Scripts: data-only functions and procedures with gas and depth limits (no JS eval). Extra expression ops for scripting.
- Saves are pinned to a hash of the rules and cards.
- CLI: `validate`, `pack`.
- 33 tests. The new ones cover hostile ZIPs, package rules, line:col errors, scripts, expansions and save pinning.

Deferred: save migrations (`saveMigrationVersion`); the affected player choosing replacement order.

## Done: M4, compatibility
- New generic primitives:
  - `commit` (simultaneous secret choices, deferred reveal), secret `choose`
  - face-down objects (`move faceDown`, `flip`)
  - action `check` and expression slot min/max
  - deck sections (`format.zones`), per-card `maxCopies`, `sharedDecks` with ownership transfer, game vars
  - `alternate` timing with `first`, `random`, `$phase`, `at`/`keys`/`values`/`same`
- Hidden-info masking now covers object ids in damage, destroyed, modified and action-target events, and stack sources in views.
- Four new reference games:
  - **Tri-Lane** (lanes, adjacency, secret deploys, alternating maneuvers, lane scoring)
  - **Relic Chain** (chain timing, face-down traps, positions, extra deck fusion)
  - **Tidewardens** (resource deck, life cards with surge, evolution stacks, pitch)
  - **Ember Council** (3–4 players, shared market, die, council with initiative, weighted secret votes, elimination, renown)
- Regression suite:
  - replay, restore, hidden-info (N players, face-down) and termination run on all 6 games
  - golden event hashes (`npm run -s golden` after an intended change)
  - one interaction test per game
  - 54 tests in total
- Dev tool: `npm run -s events <game> <type-prefix...>` counts events over 50 random games.

Balance under random play:
- Tri-Lane is about 50/50.
- Relic Chain: Blaze wins 73% as first player and 48% as second.
- Tidewardens: Kelp Bastion wins about 70%.
- Ember Council is about one third per seat.

## Done: M5, browser UI
- `apps/web`: Vite with vanilla TS (no framework).
  - `modules.ts`: the bundled reference games, plus `.zip` modules loaded at runtime through the SDK.
  - `main.ts`: the controller, with seats (human/AI), the AI loop, selection, save/load (localStorage) and the hot-seat cover.
  - `render.ts`: renders only from `observe` / `eventsFor` / `listActions`, so it cannot leak hidden information.
- Features:
  - player panels built from zone metadata, with shared zones and a stack panel
  - cards showing cost, stats, keywords and non-default vars; face-down backs; an inspector
  - legal sources (▶), targets (◎) and picks (✓); a multi-action menu
  - target and decision prompts, including secret commits, trigger order and string options
  - "why not?" explanation trees when an unusable card is clicked
  - a readable log, game-over banner, Fast AI and a dark/light/auto theme
  - a responsive layout (single column under 960px, no horizontal scroll at 390px) with 40px touch targets
- `npm run -s e2e` (Playwright smoke test) checks:
  - all 6 games play AI-vs-AI through the UI
  - a human turn by clicks, the explanation note, save/load and the hot-seat cover
  - phone width
- Commands: `npm run dev`, `npm run -s build`.

Not done yet: card art (the module `art` field is validated but not rendered), animations from the event log, and undo.

## Done: M6, AI
- `determinize` (engine): possible worlds that depend only on the player's information. A test proves that changing hidden identities, own deck order or the RNG leaves them unchanged.
- `scoreFor`: terminal results, then the module's `ai/ai.json` `eval`, else a generic material count.
- Agents (`packages/ai`):
  - `heuristicAgent`: one-ply search over candidate commands and targets, averaged across possible worlds. Stacks are resolved assuming no responses, and hidden choices are guessed. The budget is a simulation count, so it is deterministic.
  - `randomAgent`
  - `scriptedAgent`: the script's move if legal, else a fallback, logged as a divergence.
  - `makeAgent`
- The UI has seats for Human, AI (heuristic) and Random AI. Harness and UI pass `AgentInfo` (`player`, `mod`, `sample`).
- `npm run -s tourney <game> -- --agents=heuristic,random --games=20 --decks=a,b` (seats rotate).
- Heuristic vs random: Spark 10/10, Arcane 9/10, Tri-Lane 18/20, Relic 8/10, Tidewardens 9/10, Council 6/9 with 3 players (par is a third).
- Rebalanced with heuristic mirrors (40 games per pairing, about ±8%):
  - Arcane: Arc Bolt deals 3, charge win at 10. Now 57/43.
  - Relic: Warhound attack 5, Colossus attack 5, Spark Lance deals 2. Blaze still wins about 62%.
  - Tidewardens: Kelp Guard 1/3, Coral Wall 0/2, no tide on turn 1. Now about 60/40, with no seat bias.
  - Spark Duel (about 55/45) and Tri-Lane (about 50/50) were already balanced; their random-play skew was an artifact of random play.
- 57 tests; e2e passes.

## Done: UI redesign (game-style launcher)
- Screens:
  - **Library**: themed tiles per module, plus loading `.zip` modules.
  - **Game home**: Continue, Play, Deckbuilder and Card gallery. Campaign and Shop appear when the module defines them.
  - **Setup**: player count, seat type (Human / AI / Random) and deck per seat, Fast AI.
  - **Table**: HUD, opponents above, shared zones and stack in the centre, your field and hand below, side piles, a floating action dock, a drawer (log, card details, pile contents), and pause and game-over overlays.
  - **Deckbuilder**: card pool with search and section filters, live legality from `deckErrors`, custom decks saved per module.
  - **Gallery** with an enlarged view.
- Manifest presentation fields: `tagline`, `theme {accent, accent2, glyph}`.
- Cards get procedural art (hue from the card id, type glyph); a `card.art` asset is used for zip modules.
- Dark by default with a light option. Esc pauses or cancels.
- Code: `apps/web/src/main.ts` (controller) and `ui/{kit,render,menus,table}.ts`. e2e covers all screens.

## Done: M7, campaigns
- Engine: `MatchOpts.scenario` (setup, vars, `once` triggers), the `create` effect (tokens), and `validateScenario`.
- `packages/campaign` (`#campaign`):
  - `newProfile`, `nodeState`, `startEncounter` (legality and ownership checks, marks the attempt), `encounterAgent` (phased boss AI)
  - `finishEncounter` (idempotent ledger), `openBooster` (seeded weighted slots), `buy` (stock, currency)
  - `validateCampaign`, also run by the package loader
- Spark Duel campaign, **The Ember Road**:
  - three encounters (training, raiders, boss)
  - the Clockwork Champion boss: 30 life, a Brass Bulwark token, a Signal Beacon objective whose loss loses the match, and an Overdrive at ≤15 life (dialogue, two Sentry tokens, AI phase 2)
  - an Ember Pack booster and a shop with singles
- UI:
  - Campaign and Shop on the game menu
  - map with nodes, encounter dialogue and a versus screen with deck choice, in-match dialogue banners
  - reward screen with card reveals, shop with pack opening
  - collection-limited campaign deckbuilder; campaign matches survive save/continue
- 63 tests (6 campaign tests); e2e plays a campaign encounter, buys a pack and checks the campaign decks.

Not done yet: IndexedDB storage (localStorage is used), profile export/import, tournaments and quests, campaigns for the other reference games.

## Done: M8, hardening
- **Performance**: `npm run -s bench` uses a 160-object board with 48 statics.
  - Statics now record which stats and keywords they read and write, so dependency checks run only when one writes what another reads.
  - Dependency checks use copy-on-write and are memoised per layer pass.
  - `observe`: 228 → 29 ms. A full attack round (3 commands): 1447 → 271 ms. A test enforces observe < 250 ms.
- **Fuzzing** (`tests/hardening.test.ts`): the JSON parser, module validator, ZIP reader and package loader, campaign validator, profile migration and backup reader may only succeed or fail with their own error types. It found and fixed three crashes: bad string escapes in JSON, and campaign validation on malformed data (now structural checks plus a safety net).
- **Saves**:
  - Profiles are versioned (`v`), and `migrateProfile` upgrades and checks them.
  - Browser **export/import of all saves** (campaign progress, custom decks, saved matches, theme) as one JSON backup, from the library screen.
  - Imports are strict: size cap, safe JSON, key whitelist, per-entry validation; bad entries are skipped and reported.
  - Saved matches still refuse to load into changed rules (rules hash).
- **Docs**: `docs/AUTHORING.md` (module author guide).
- 69 tests; e2e covers export, wipe, import and a malicious import.

Security notes:
- Module packages, backup files and saves are all treated as untrusted. Their limits are documented in `DSL.md` (Packages) and `apps/web/src/backup.ts`.
- A tampered saved-match state that passes the module/version/hash check can still fail when continued. It only affects the user's own browser data and surfaces as an error note.

## Done: mechanics coverage pass
- `docs/COVERAGE.md` maps all 50 corpus stressors to engine capabilities: ✓ demonstrated, ◐ expressible, ✚ gap closed now.
- New primitives:
  - 2D grid geometry (`rules.grid`, `cell`/`cx`/`cy`/`cellOf`/`dist`/`near`)
  - `gotoPhase` (a shared meter ending the turn)
  - external inputs (`rules.external`, `setExternal`, `ext`; logged and replayable)
- Asymmetric roles and nested encounters are expressed with existing primitives: role vars with role-gated actions and wins, and a run through barriers using `each` + `flip` + game-var flags.
- **Vault Breach** (a test game) exercises all of these. 77 tests.
- **Test games are disposable.** The reference games exist to prove mechanics, not to be balanced or kept, so don't spend effort tuning them.

## Done: polish (art and animation)
- **Card art:** procedural SVG illustrations, original and deterministic per card id (landscape, rings or shards, plus a type glyph).
- **Custom art:** players can upload their own image per card in the gallery. It is stored in IndexedDB, only in that browser (PNG/JPEG/WebP/GIF, 3 MB max), with a reset option.
- **Art priority:** custom art, then package asset, then procedural.
- **Animations** come from the viewer's redacted event log since the last render:
  - cards entering, hit shakes with floating damage, flip reveals
  - pulsing player stats, pile bumps, a turn banner
  - `prefers-reduced-motion` turns them off
- **Grid UI:** modules with `rules.grid` render a board. Objects sit in their cells, target cells glow and are clickable, and the top bar has controls for external inputs.
- e2e covers grid deploys, entry animations, the external toggle and custom art upload and reset. The campaign e2e no longer assumes a lost fight.

## Done: deckbuilder upgrade and card formats
- **Deck rules confirmed:** the builder and match setup both use the engine's `deckErrors` with each game's `rules.format` (size, copies, per-card `maxCopies`, section card types, token-only cards). Campaign decks also check ownership. Tests cover every game.
- **Builder:**
  - search language: `t:` `k:` `tag:` `n:` `x:` `is:token`, numeric comparisons, phrases, negation (`apps/web/src/search.ts`)
  - facet chips from each game's own types, keywords, tags and costs; sort by cost, name or type
  - copy counters (n/max, owned in campaigns), a cost curve, a type breakdown and average cost
  - text export (clipboard) and import (checked against the rules), duplicate, sample opening hand
  - the game's format rules spelled out
- **Card formats:** `apps/web/src/templates.ts` with nine built-in families.
  - Modules choose per type or per card and can define their own (validated; `TEMPLATE_BASES` in the engine).
  - The reference games mix several formats: Relic has ranked monsters plus a Fusion template, Ember Council has its own Coin and Ally templates, Vault Breach has landscape locations and a Barrier template.
- 82 tests; e2e covers chips, queries, export/import, sample hand and template labels.

## Done: the big rules-structure gaps (engine API 0.3.1, backward compatible)
A survey of about 30 published TCG rulebooks (`docs/COVERAGE.md`, second table) found five structures that most of them need. All five are now generic engine primitives, documented in `docs/DSL.md`:
- **Timing windows** (`rules.windows`, `openWindow`, `winSet`, `closeWindow`, `$win`): combat steps, showdowns and counter/guard windows opened mid-turn. The turn's effects, stack and priority are saved, the window's steps run with their own timing and actions, then the opening effect resumes. Saves, replays and determinized AI worlds include open windows.
- **Slotted zones** (zone `slots`, `move {slot}`, `setSlot`, `freeSlots`, `inSlot`, `adjacent`): named positions with type/kind limits, capacity, rows (tags) and adjacency. The table draws slots, and open slots are clickable targets.
- **Typed resources** (`rules.resources`, `pay`, `gain`, `empty`, `canPay`, `pool`, `meets`, `tally`): map costs with a generic part, thresholds that aren't paid, and pools that expire at the end of the phase or turn. Cards print typed costs as pips; search, facets and the curve use cost totals.
- **Deck rules** (`format.rules`, `copiesBy`, section `maxCopies`, `def`/`distinct`): colour/aspect identity, group limits, copies counted by name across printings.
- **Usage limits** (action and ability `limit`, `uses`): per turn, phase or game, by player, object, physical card, card id or name, with shared groups. Rejections explain themselves (code `limit`).
- New test game **Bastion Clash** (disposable, no balance work) uses all five: a combat window with a defender's guard step, front/back rows with support from behind, gear slots, sun/moon aether from wells, aspect deck rules and once-per-turn limits.
- Second tier, also generic and in Bastion Clash:
  - **Activated abilities printed on cards** (action `activated`): one `name#i` action per ability, so commands, replays, AI and UI need nothing new.
  - **Engine-wide targeting rules** (`rules.targeting.deny`), checked when options are offered and again at resolution.
  - **Gain control** (`control`): same object id, the new controller's side, a free slot.
  - **Teams** (`rules.teams`, `allies`/`enemies`, `get p seat`): Bastion Clash plays 2–4 as 2v2.
- Third tier (every gap from the survey is now closed):
  - **Identity** (`become`, identity statics, `src/engine/identity.ts`): copies and "loses all abilities" are read wherever a card definition is: triggers, replacements, statics, keywords, stats and activated abilities.
  - **Divide decisions** (`divide`): split damage among recipients; the AIs propose all-on-one and random spreads, and the table has tap-to-assign with Undo.
  - **Timing**: `optional` triggers, `last` triggers that can miss their timing, and `$last` for "right after X" responses.
  - **Grid layers** (`grid.layers`, `layer`).
- 96 tests (14 in `gaps.test.ts`, including an inline lab module); golden hashes for the 7 earlier games are unchanged.

## Done: better saving
- **IndexedDB** (`apps/web/src/storage.ts`): a synchronous in-memory cache in front of IndexedDB, with writes applied in order in the background. There is no ~5 MB localStorage ceiling, and older localStorage saves move over automatically on first load. If IndexedDB is unavailable it falls back to localStorage, then to memory, and the library footer says which one is in use, the space used, and whether the browser has granted persistent storage.
- **Save slots**: `ucb-slot:<game>:<slot>`. Up to 20 manual saves per game plus an **autosave**, written at most about once a second during a match, on quit and on page hide, and cleared when the match ends. Continue resumes the newest save; Load game lists them all with Load and Delete. Old single saves become slots.
- **Sync file** (Chrome/Edge, File System Access API): link a file in a Dropbox, OneDrive, iCloud or Google Drive folder and every change is written to it (debounced). On a new device, link the same file and choose to load its saves. Permission is re-requested with a "Reconnect" button after a restart. Other browsers keep export/import.
- Backups include slots; e2e covers slots, autosave, IndexedDB and survival across reloads.

## Done: scripted tutorials (reusable by any module)
- **Campaign `tutorials`:** a set-piece scenario, coached steps that each expect one move, pass or decision (or pause for reading), and a scripted opponent. See DSL.md. The runtime is `packages/campaign/src/tutorial.ts`: `allowedTemplates`, `allowedOptions`, `isExpected`, `readShowing`, `tutorialAgent`, `finishTutorial`.
- **App:** a Tutorials menu per module, a coach panel above the dock, only the expected move playable, a completion screen with the reward and "Keep playing".
- **NIGHTFALL:** Basics plus one tutorial per faction, 10 Marks each on first completion. `tests/tutorials.test.ts` plays each one through and checks its outcome.

## Done: Game Maker v2 (mix-and-match building blocks)
- **Blocks:** board areas, counters, keywords with numbers and their own ability bundles, target filters, activation cost blocks, new keyword rules, combat options (direct, questing, multiple blockers, attack cards), resource options (face-down/keyword-only, pitch, level and energy requirements, action points), phase options (both players, draw up to, alternating actions), life-card triggers and leader deploy.
- **Mechanics Shelf:** 40 recipes that drop whole mechanics into any game (`packages/maker/src/recipes.ts`).
- **Workshop extras:** undo/redo, the auto rulebook, CSV import/export, AI Lab per-card stats.
- **Tests:** every recipe on a blank game; mixed combinations for replay and hidden information; block compilation.

## Done: Game Maker (design a card game in the app)
- **Package:** `packages/maker`. A blueprint format (`#maker`) compiles to an engine module; `lint`/`build` report "bugs" and "tips" in plain language. See `docs/MAKER.md`.
- **Starter blueprints:** seven original, playable games covering the main families of TCG structure:
  - lands, colored mana, the stack and blocking;
  - a rune deck, battlefields and points;
  - active and bench, attached energy, evolution and prizes;
  - tributes, positions, traps, chains and a fusion deck;
  - a leader with life cards, a resource deck, boosts and counters;
  - any card as energy, an awakening leader and counters;
  - a blank canvas.
- **Web Workshop:**
  - 12 build stations with quests, XP and ranks; Gizmo the guide; a Checks panel; live card previews;
  - frame designer; types, stats and roles; board renaming; turn phase blocks with timing;
  - resource, combat and win system cards; keywords mapped to built-in rules;
  - card editor with When/If/Do ability blocks, attacks, evolution, materials and attachment bonuses;
  - deck editor with auto-fill; playtest versus the AI or a friend; AI Lab balance runs;
  - publish to the library (kept across reloads); export as a .zip module or a .maker.json blueprint;
  - Script Lab: rules patch, triggers, functions, procedures and AI hints, plus per-card raw JSON.
- **Engine:** `choose` evaluates `min`/`max` expressions. Golden hashes refreshed.
- **Tests:**
  - `maker.test.ts`: every blueprint builds, plays to the end under the heuristic AI with its signature mechanics firing, replays identically, keeps hidden cards hidden and conserves cards; plus lint, text and the advanced patch;
  - e2e: every blueprint and station, the AI Lab, playtest and back, publish, phone width.

## Done: guided setup (the Game Wizard)
- An optional 16-step wizard in the New game picker covers theme, starter set, resources, combat, timing, winning, decks and hands, leaders, card types, keywords and optional systems, then shows a review with sample cards. See docs/MAKER.md.
- `packages/maker/src/wizard.ts` (`WIZARD`, `wizardBuild`, `optionsFor`, `randomAnswers`). Tests in `tests/wizard.test.ts`: defaults, answer shaping, option gating, and 40 random answer sets that build, pass deck checks and play AI games (at least 90% reach a real win; a few odd combinations stall the heuristic AI).
- Combination bugs the wizard sweep found and fixed in the compiler: grid boards no longer reference extra-zone/overlay zones they don't have; grids are ignored with arenas; level gates and deployable leaders count turns when there are no resource cards. Surprise me no longer pairs pitching with battlefields.
- Follow-ups: the heuristic AI sometimes passes forever with lands + battlefields + chains, and with active duels + resource decks.

## Done: recipe sub-options and new-idea mechanics
- Every Mechanics Shelf recipe (58) has ◀ ▶ sub-options, 103 in all. No recipe only emulates its source game. See MAKER.md, "Sub-options".
- New mechanics in no source game: world clock, heat, aging and comeback, plus tunable zone combat. They are in the Wizard, with HUD and log lines on the battle screen.
- Engine: `mustAct` never blocks passing when the player has no other legal action. This fixed a "must spend all actions" deadlock.
- Compiler: zone combat without skill checks no longer references the pool zone.
- Tests: `recipe-options.test.ts` sweeps every option value (build, play, round-trip, changes the module) and covers the four new mechanics.
- Next ideas: a market row, initiative bidding, public objectives, a shared draft pool, weather.

## Done: Script Lab import & export
- Export a game's scripts as `.script.json` (rules patch, triggers, functions, procedures, AI hints, card patches), or the compiled `rules.json`.
- Import from a file or pasted JSON, merged in or replacing what is there, with validation and a change report.
- See MAKER.md, "Deeper scripting". Tests: `scripts.test.ts`; the e2e run covers the recipe arrows and the paste import.

## Done: systemization pass (meters, fits table, log data, combined conditions, tags, script library)
- **Meters** (`bp.meters`) are one building block for player, unit and game numbers:
  - gains, decay, cap or cycle, value names, steps with effects, auras and per-point bonuses;
  - a meter condition and a *Change a meter* effect;
  - World clock, Heat and Aging are now meter presets, and Rage is a new template.
- **Fits table** (`fits.ts`): needs, clashes and replaces for each mechanic.
  - The Wizard, the shelf (warnings, plus a test-build and confirm before adding) and Surprise me all read it.
  - A sweep of 59 mechanics × 9 games found the compiler and recipe bugs, now fixed:
    - mana-only costs;
    - dual-land checks without a pool;
    - grid-only filters;
    - missing zones;
    - extra-deck limits;
    - duplicate combat phases;
    - example cards put in decks they're illegal in.
- **Event messages:** `theme.log` templates for the log and captions, filled from meters, comeback and the Script Lab's Event messages box.
- **Combined conditions:** all / any / not, nested.
- **Card tags:** sub-options find example cards by tag.
- **Script library:** saved scripts shared across projects, plus five starter scripts.

## Done: second systemization pass
- **Sub-options:** every Mechanics Shelf recipe has at least two, 130 in all. 24 recipes gained a second knob, e.g. arena size, deploy threshold, refill timing, a second main phase, fusion materials, evolved strength, which cards carry Trigger, and what the cost reducer covers. `bp.opts` remembers option values that can't be read back from the game.
- **X amounts:** any effect amount can count something (units, hand, discard, deck, life, a meter, counters, a stat, the turn), with a multiplier and a plus. Auras too.
- **Comparisons:** at least / at most / exactly on every numeric condition, with the old defaults kept.
- **Any-event triggers:** abilities and meter gains react to any named event (meter steps, game events, script events).
- **Comeback:** any effects as the bonus; behind in hand size or a player meter too. It has its own Workshop panel.
- **Meter AI value:** the computer weighs meters by `ai` per point.

## Done: ability builder context and order
- Every ability-builder list hides options the game can't use (meters, counters, statuses, resource systems, combat styles, leaders, auras vs triggered effects) and opens with the most used options from the default games (`usage.ts`, regenerated by `npm run -s modules`).
- New options:
  - up to N targets;
  - repeat N times;
  - "you may";
  - names for activated abilities;
  - script conditions;
  - more filters: ready/exhausted, damaged, without a keyword, has a counter, unit meter, stat exactly.

## Done: richer card text, composable targets, balance check, planner AI
- **Card text:**
  - choose one (modes);
  - X costs (X = the X paid);
  - "later" delayed effects (start of your next turn, end of this turn);
  - "until your next turn";
  - triggers on other units dying or entering (yours or the opponent's);
  - take control and copy.

  Engine: `modify {until: "nextTurn"}` (DSL.md).
- **Composable targets:** whose × what × how (choose up to N, all, N at random), with natural text. The presets remain.
- **Balance check** (Test station): a value model plus the game's own cost curve flags strong and weak cards with suggested costs, and AI-lab win rates add evidence (`balance.ts`, `balance.test.ts`).
- **Planner AI** (`plannerAgent`, kind `planner`): the top 4 one-ply moves are each played out to the end of the turn on a sampled world, and the best wins.
  - Tuned on Crystal Circuit: 70% against the one-ply AI there, at about 6× its time.
  - Across five games it won 56 of 100: clearly ahead on Crystal Circuit and Generation Wars, about even on Storyweavers, Looboo and Arcade Showdown.
  - It's available as "Strong AI" in seats, in the Workshop playtest and in the AI lab. The evaluation function is now the limit.

## Done: Workshop Shop and Campaign (optional stations)
- **Shop:** booster packs (rarity/type/color slots) and decks for sale, in up to 5 currencies, with:
  - free choose-one starters;
  - promo first prices;
  - buy-once, buy-N or buy-forever items;
  - badges;
  - locks behind campaign wins.
- **Campaign:** tiered battles against Workshop decks at three AI levels (Easy, Normal, Hard = planner), with per-currency rewards (first, repeat, loss), packs, gates, and before / win / lose dialogue.
- Both are optional and independent: shop-only games have no campaign on the menu, and the shop starts the collection.
- **Campaign runtime** (`#campaign`):
  - `currencies` and `balance`;
  - reward `coins`;
  - shop items get `currency`, `requires`, `firstPrice` and `badge`;
  - the `planner` AI kind;
  - profiles v2 (`wallet`), migrated from v1.
- **Game screens:** a wallet with every currency, prices in their currency, promo prices, locks and the AI level before a battle.
- Tests: `economy.test.ts`; the e2e run fills the example, publishes, claims a starter, buys the free first pack and checks a locked deck.

## Done: shop and campaign robustness
- **Runs:** battles in a row with one locked deck; a loss starts over; there's a run reward.
- **Battles:**
  - branching (`requiresAny`, `excludes`);
  - borrowed decks;
  - bonus objectives (turns / life, paid once);
  - card and choose-one rewards;
  - twists and boss phases (compiled to scenarios).
- **Shop:**
  - single cards and bundles;
  - rising prices;
  - pity timers;
  - duplicate protection;
  - crafting;
  - pack contents shown.
- **Stuck-player check** (`economyIssues`): unreachable battles, dead locks, unaffordable items and currencies that never pay out. It shows in lint and in the Campaign station.
- **Playtest a battle** straight from the Workshop (a throwaway profile that's never saved).
- **Saved progress:** export / import, plus five rolling backups (storage is IndexedDB, with persistent storage requested).
- Tests: `economy.test.ts` (runtime and compiler); the e2e run covers the check, a battle playtest, the run node, crafting and the save tools.
- Not done: the economy simulator (on hold).

## Done: booster contents
- Card **sets** (expansion tags).
- Booster slots draw from filters (rarity, type, color, set) or from a hand-picked card list, with per-card **weights** (shown as chances per draw; 0 = never).
- Lint warns about empty slots (they are skipped). Test: `economy.test.ts` ("boosters:").

## Done: deckbuilder redesign (collection and deck kept apart)
- Modelled on today's digital deckbuilders: the collection browser and the deck list are separate panes, so a 2,000-card pool never hides what is in the deck.
- **Collection (left):** search, sort, type chips, and "More filters" (keywords and cost) folded away. It is paged (12/24/48/96 a page). Click a card to add a copy. Badges show copies in the deck against the limit. Cards at their limit can be hidden. In a campaign, cards you don't own are hidden unless you turn on "Show cards I don't own".
- **Deck (right, sticky):** a count meter against the target size, the cost curve, type totals, and legality problems. It has a compact list grouped by type (cost, name, ×n, −/+; hover shows the card; right-click, long-press or tap the name to read it full size) or a Cards view (click to remove). A section switch covers side and extra decks.
- **Deck picker:** a dropdown of your decks and the starter decks (starters open as an editable copy), plus New deck, Delete and the deck rules.
- On narrow screens, Collection and Deck tabs replace the two columns.

## Done: campaign battle editor layout
- Each battle is laid out in two side-by-side boxes. **Opponent** holds name, portrait, decks, AI, tier, replay and Playtest. **Rewards** has a table (first win / replay / loss × each currency), plus card and pack rewards.
- Optional parts are fold-outs whose header shows their state: Unlocking, Bonus objective (off until turned on), Twists at the start, Boss phase (off until turned on), and Dialogue.
- Open or closed fold-outs (battles, runs and their sections) stay that way while you edit.

## Done: full-width layout pass
- Rule (in CLAUDE.md): every screen uses the full width (more horizontal, less vertical). Check wide desktop and iPad after any UI change.
- Page containers use `--page` (1720px) instead of 1180px.
- Game home: the emblem sits beside the title, and the menu is a tile grid. Match setup puts the seats on the left and Start/options on the right.
- Workshop: `stationFlow` puts runs of small panels into up to 3 columns. Shop items, packs and runs tile across the width. Currencies are compact rows. The rulebook flows in columns. Script Lab editors sit side by side.
- Battle and run editors use reward tables and fold-outs (unlocking, bonus, twists, boss, dialogue).

## Done: scale pass (full-size TCGs)
- Stress game (`stressBlueprint`, `npm run -s stress`, `stress.test.ts`): 2,000 cards, 150 keywords, 80 tribes, 12 sets, 40 decks, 300 battles in 15 tiers, 30 runs, 20 packs and 60 shop items. It builds in about 0.2s.
- Before → after render times with that game:

  | Screen | Before | After |
  |---|---|---|
  | Cards station | 51s | 0.28s |
  | Campaign station | 28s (2.9M DOM nodes: a checkbox per battle per battle) | 0.09s |
  | Decks station | 5.8s | 0.14s |
  | Shop station | 18k checkboxes | 0.12s |
  | Keywords station | 12k nodes | 0.09s |
  | Gallery | 64s | 0.25s |

- Shared helpers in `ui/scale.ts`: `searchList`, `pickMany` / `pickOne` (searchable, can create new values), `pager`, `capped`, `foldBox`. Workshop `fold()` bodies are lazy.
- Workshop:
  - Cards: search; filters for type, color, set, rarity, cost, trait and keyword; sort; paging; and bulk edit of every matching card (rarity, color, set, ± trait, ± keyword, delete).
  - Card editor: a keyword picker when a game has many keywords, a trait (tribe) picker that can create new traits, and an evolves-from picker.
  - Decks: a paged, searchable pool beside the deck's own list. A deck picker replaces the deck tabs when there are more than 8 decks. The leader is chosen with a picker.
  - Keywords: a searchable list of fold-outs (rule filter, "most used" sort, usage count).
  - Shop: searchable lists of packs and items (filter by what each sells). Pickers for item locks, item cards and starting decks. The likelihood table is paged.
  - Campaign:
    - Battles: search, tier and AI filters, sort, paging, and lazy fold-outs.
    - Runs: an ordered battle picker.
    - Unlock gates, packs, card rewards, twists and the boss summon all use pickers.
    - Tiers are compact. The stuck-player check and the Checks panel are capped.
  - Mechanics Shelf: search, plus a filter for in my game / fits / not in my game.
- Game:
  - Gallery: paged.
  - Shop: search and filters (what it sells, can buy now), paged.
  - Crafting: search and filters (rarity, type, owned) over every card. It was capped at 60 before.
  - Campaign map: chapters fold, showing won/available counts, with a "Next" shortcut.

## Possible next steps
- NIGHTFALL: the remaining art; human playtests to confirm the AI-tuned numbers.
- Shadow Earth: card art prompts, a tutorial, human playtests of the 2.0 numbers.
- Game Maker: custom card art upload per card, more effect blocks (copy, gain control, transform), multiplayer blueprints, sharing blueprints online.
- Campaigns for the other reference games.
- IndexedDB storage (localStorage today) and cloud sync of backups.
- Card art pipeline: an asset browser in the gallery, using art in reference games.
- Online multiplayer: the match API is already command-based and hidden-info safe.
- The affected player choosing replacement order; undo where rules allow; animations driven by the event log.

## Planned reference games (each one exercises mechanics the others lack)
| Game | Milestone | Unique stressors |
|---|---|---|
| Spark Duel | M1 ✓ | baseline: immediate timing, single deck, numeric life, auto resource growth |
| Arcane Duel | M2 ✓ | priority stack, replacement/prevention, layers/timestamps, attachments, counters, alt win |
| Tri-Lane | M4 ✓ | 3 lanes with spatial adjacency and movement; simultaneous sealed commitments plus reveal; lane-control scoring victory |
| Relic Chain | M4 ✓ | chain timing with reverse resolution; face-down set cards (traps); battle positions; extra deck with fusion recipes from multiple cards |
| Tidewardens | M4 ✓ | separate resource deck; life as a hidden ordered card zone with reveal triggers; evolution stacks (cards under cards); pitch cards (resource or effect) |
| Bastion Clash | gaps ✓ | timing windows (combat steps), slotted zones with rows/adjacency and gear slots, typed resources with thresholds, deck rules, usage limits |
| Ember Council | M4 ✓ | 3–4 players; voting/politics; directed elimination; shared market row (draft); alternating actions with initiative; dice as objects with faces; quest-score victory |

## Later
