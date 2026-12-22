# Rules picker: one picker for every rules menu, and sentences that read

**Date:** 2026-12-21 · **Status:** design only, no product code changed.
**Read with:** [rules-menu-audit.md](rules-menu-audit.md), [rules-menus-naming-plan.md](rules-menus-naming-plan.md), [value-builder-design.md](value-builder-design.md).
Paths are under `apps/frontend/src/platform/designer/workshop/` unless they start with a repo-root folder. Screenshots: [rules-picker-design/](rules-picker-design/).

**Build status (2026-12-22).**
- Done: one Picker with Find for every rules menu; each verb once per object with who, how many and where chips; typed arithmetic in number boxes; calculations with typed inputs; patterns ("in a line", "N steps away", "is on row", "someone gets N in a row"); the Can do tab, Index, flow strip and Deal mechanic are removed.
- Not done: dragging one place onto another (the "to…" handle); selecting a single square of a grid board on the canvas; board "leaves" and "becomes full" events and the die "is rolled" event; flow arrows between steps on the Rules page; a phone-layout re-check.

---

## 1. The problem, measured

Live app, account rick, copies of the examples made with **Make a copy**. Each menu was opened by script and every `›` row was opened. "Entries" = every row a designer can reach (level 1 rows without children + all level 2 rows). Slot counts are the `[role=option]` rows shown plus the "N more: type to find" line.

| Game (move measured) | Add step L1 | Add step entries | Widest object | Add condition (If…) | When… L1 | When… entries | Place slot shown / all | Number slot shown / all | Piece slot |
|---|---|---|---|---|---|---|---|---|---|
| **Fenlight** (Raise a hut) | 33 | 286 | Bank 35 (×4 places) | 22 | **59** | 116 | 12 / 18 | 12 / 63¹ | 8 |
| **Lemonade Row** (Place staff; number: Lock in plan) | 33 | 197 | Job agency 27 (×3) | 23 | 46 | 87 | 12 / 15 | 12 / **91** | 8 |
| **Brownout** (Put up for auction) | 29 | 202 | 5 places × 25 | 19 | 54 | 105 | — | 12 / **172** (Allowed if, right side) | — |
| Small: Blank + Deck + Hand + Pile (new move) | 11 | 36 | Draw pile 9 | 7 | 8 | 16 | 7 / 7¹ | 12 / 23¹ | 5¹ |
| Blank¹ | 10 | 13 | If… 3 | 3 | 2 | 2 | 3 / 3 | 12 / 23 | 3 |

¹ From `objectMenu.ts` / `slotTypes.ts` run on the saved definition with vite-node (same functions the menus call); no such slot in the measured move.

Depth is 2 everywhere (object › offer); slot menus are flat with a search box. Inside a **When a piece moves** rule the step menu is worse: Fenlight 353 entries, Bank alone **50**.

Where the rows come from (each one multiplies):

| Source of rows | Example | Rows |
|---|---|---|
| place × destination × who draws × how many × "move leaves/passes the turn" | Fenlight When-rule › Bank: 1 shuffle + 5 hands × (1 deal + 6 draw variants) + 3 lay out + 3 gather + 9 "move the top piece to …" | 50 |
| piece pick × column × place (conditions) | Lemonade › each place: 2 + 2 picks × 7 columns "has the same ⟨col⟩ as the top piece of ⟨place⟩" | 16 per place, 7 places |
| top-of × column × whose (number slots) | Lemonade: 11 places/players × 4 columns "the power of the top boss of the next player's Back room" | 44 |
| every move is a When object | Fenlight: 21 moves × (Is done, Is tried) | 44 |
| "Work out" builders in every number slot, even blank | plus, minus, times, by player count, if…then… | 18 |
| a player place and a shared place with the same name | Fenlight "Charms" twice, at L1 and in When | — |
| labels carry notes | "Coal market (cheapest coal sells first; 3 per price)" as a menu row | — |
| place detail lists every item | Brownout: "the number of pieces in Generator deck · gen03 ×1, gen04 ×1 … gen30 ×1" | 1 row, 5 lines |

Screenshots: [01 Fenlight Add step](rules-picker-design/01-fenlight-add-step.png) · [02 Fenlight › Bank](rules-picker-design/02-fenlight-add-step-bank.png) · [03 Fenlight When](rules-picker-design/03-fenlight-when.png) · [04 Brownout number slot, 160 hidden](rules-picker-design/04-brownout-number-slot.png) · [05 Lemonade number slot, 79 hidden](rules-picker-design/05-lemonade-number-slot.png) · [06 Lemonade › Job agency](rules-picker-design/06-lemonade-add-step-job-agency.png) · [07 Fenlight place slot](rules-picker-design/07-fenlight-place-slot.png) · [08 Small game Add step](rules-picker-design/08-small-add-step.png).

**Finding.** The object-first order is right; the size comes from listing every combination of an offer's arguments as its own row. A heavy game has ~25 objects. If each object offers its verbs once and the arguments become chips in the built sentence, Fenlight Add step drops from 286 to ~70 entries and every level fits in 10 rows.

---

## 2. One picker

### 2.1 Decisions

| Option | Decision | Why |
|---|---|---|
| Offer = verb, arguments = chips | **Yes. The core change.** "Bank › Deal" is one row; who, how many, into which place are chips filled from scope. | Removes the multiplication (50 → 6 for Bank). The chips already exist in the sentence editor. |
| Column/property as a second chip, not rows (place × column) | **Yes.** "Top of Pile" is one row; the sentence shows `the top card of [Pile▾]’s [value▾]`. | Lemonade number slot 44 → 11. |
| Per-player collapse ("Hand" once with a who-chip) | **Yes.** Chip values: your · the current player's · each player's · the next player's · ⟨a player pick⟩'s. Default by context (§3 W4). | Removes duplicate names ("Charms" twice) and N×who rows. |
| Type filtering by slot | **Yes, strict.** An object shows only if it has an offer that fits the slot; an offer shows only if its result fits. | Brownout number slot offers places, spaces and players today. |
| Scope-first order | **Yes.** Band **Here** first: this move's picks / the event's things / objects already used in this rule. Then kinds. | The likely pick is the first row. |
| Grouping by kind with collapsed counts | **Yes, only when the level would pass 10 rows.** Small games stay flat. | Blank and small games never see a kind row. |
| Recents across rules | **No.** "Used in this rule" is in Here; nothing else moves. | Rows that move between openings break muscle memory. |
| Search as you type | **Yes, always visible above the list.** Matches the designer's names, verbs and kind words; result rows show their path ("Bank › Deal"). A typed number gives "Use 5". | Every entry is one search away; replaces the hidden-row cap. |
| Pinned "Make …" rows | **Yes, last, at most 2**, only for kinds the slot wants and the game lacks ("Make a pile…", "Make a value…"). | Empty games lead forward; heavy games never see them. |
| "Work out" builders | **One row "Work it out ›"**, last before Make. Never 18 rows. | They are for the rare case. |
| Pick by clicking a mini table | **No, not now.** Kind lists follow table order (top-left first) so the list reads like the table. | The Rules section shows no table; adding one is additive. Revisit when spaces need picking by position. |
| One component | **Yes.** `Picker` replaces `AddMenu`→`ActionMenu` (Add step, Add condition), `RulesAdd`/`RuleUnit` When, and `TypedMenu`/`TypedList` (slots). `ActionMenu` stays only for object right-click menus and the bar's More. | One look, one keyboard model, one row limit. |
| One data source | **Yes.** `offersOf(env, obj)` in `objectMenu.ts` returns steps, tests, events and values of one object; every menu is a filter over it. | `stepMenu`, `conditionMenu`, `whenMenu`, `thingEntries`, `calcEntries`, `newEntries` become filters, not builders. |

### 2.2 Rules of the list

1. **Max 10 rows visible** per level, plus the Find box and a back row. No "N more".
2. A level is shown **flat** when its leaves are ≤ 10 (blank and small games: object and verb on one row, "Pile · Shuffle").
3. Otherwise: **Here** (≤ 3 rows) + one row per kind with its count (Places 9, Pieces 10, Values 13, Moves 21, Players, Game) + Work it out + Make. Heavy games: ≤ 10.
4. Inside a kind with > 10 objects the list scrolls; Find stays focused. Nothing is cut.
5. Every entry is reachable in ≤ 3 clicks (kind › object › verb) or by typing.
6. Row text = designer's name without the bracketed note; the note is the row's tooltip. A place shows its piece set ("Draw pile · cards"), never an item list.
7. Keys: type → Find; ↑↓; Enter picks; → opens; ← / Esc back.

### 2.3 Mock-ups

Add step in a move, **blank game** (flat, 6 rows):
```
┌ Add step ──────────────────────┐
│ Find                           │
│ Pass the turn                  │
│ End the game                   │
│ Write in the log               │
│ If…                         ›  │
│ Repeat for each player         │
│ Make a pile…   Make a value…   │
└────────────────────────────────┘
```

Add step in a move, **small game** (Deck, Hand, Pile; flat, 10 rows):
```
┌ Add step ──────────────────────┐
│ Find                           │
│ Draw pile · Shuffle            │
│ Draw pile · Deal  ⟨5⟩ ⟨Hand⟩   │
│ Draw pile · Draw  ⟨your Hand⟩  │
│ Pile · Move the top card    ›  │
│ Hand · Play a card          ›  │
│ Pass the turn                  │
│ End the game                   │
│ If…                         ›  │
│ Repeat for each…            ›  │
└────────────────────────────────┘
```

Add step in a move, **heavy game** (Fenlight, Raise a hut):
```
┌ Add step ──────────────────────┐        ┌ ← Places ──────────────────┐        ┌ ← Bank ────────────────┐
│ Find                           │        │ Find                       │        │ Shuffle                │
│ HERE                           │        │ Bank · bank goods          │        │ Deal          ⟨Goods⟩  │
│ Corner (your pick)          ›  │        │ Charms                     │        │ Draw          ⟨your⟩   │
│ Huts left (yours)           ›  │  →     │ Played charms              │  →     │ Lay out       ⟨Heron⟩  │
│ Places 9                    ›  │        │ Heron                      │        │ Gather        ⟨Heron⟩  │
│ The fen                     ›  │        │ Goods       (each player)  │        │ Move the top  ⟨Charms⟩ │
│ Values 13                   ›  │        │ Charms      (each player)  │        └────────────────────────┘
│ Stages 8 · Game             ›  │        │ Huts left   (each player)  │
│ If… · Repeat · Remember     ›  │        │ …scrolls (9)               │
│ Work it out                 ›  │        └────────────────────────────┘
└────────────────────────────────┘
```
⟨…⟩ is the default the chip will have; it is changed in the sentence, not in the menu.

Number slot, **Brownout** (Allowed if: your money is at least [▾]):
```
┌ Number ────────────────────────┐
│ Find  (or type a number)       │
│ HERE                           │
│ Card’s cost            (pick)  │
│ Current bid                    │
│ Values 14                   ›  │
│ Top of a place          ⟨col⟩› │
│ How many in a place         ›  │
│ Calculations 13             ›  │
│ Players: how many              │
│ Work it out                 ›  │
└────────────────────────────────┘
```

When…, **Fenlight** (59 rows today):
```
┌ When ──────────────────────────┐
│ Find                           │
│ A player’s turn starts         │
│ Places 9                    ›  │   Places › Bank › Arrives · Leaves · Becomes empty
│ Pieces 10                   ›  │   Pieces › Reed › Is played · Moves
│ The fen                     ›  │   Lands on · Lands on a bed
│ Values 13                   ›  │
│ Moves 21                    ›  │   Moves › Any move · Raise a hut … › Is done · Is tried
│ Something becomes true         │
└────────────────────────────────┘
```

### 2.4 Counts after the change (estimated from the offer table)

| Menu | Fenlight now → after | Lemonade now → after | Brownout now → after |
|---|---|---|---|
| Add step L1 | 33 → 9 | 33 → 9 | 29 → 9 |
| Add step entries | 286 → ~70 | 197 → ~65 | 202 → ~60 |
| Widest object | Bank 35 → 6 | Job agency 27 → 6 | Generator deck 25 → 6 |
| When L1 | 59 → 7 | 46 → 7 | 54 → 7 |
| Number slot | 63 → ~45, 9 at top | 91 → ~40, 9 at top | 172 → ~50, 9 at top |

---

## 3. Wording

### 3.1 Sentence rules

| # | Rule | Where |
|---|---|---|
| W1 | Name things by the designer's label, minus the bracketed note; use the piece set's noun ("card", "hut"), never "piece" when the set has a noun. A pattern's menu words ("the pieces of a player on a board…") never appear in a built sentence. | `words.ts` `labelOf`/`plainLabel` everywhere (menus too, via `objectsOf`); `picks.ts` `generalNoun`; `Formula.tsx`/`PatternSlot` chip text = `pattern.say`, not `pattern.menu.words` |
| W2 | Hide loop names. "For each piece p in X:" → "For each of X:"; inside, the item is "it" / "that card". Renaming moves to Fine-tune. | `Steps.tsx` foreach (drop the `DraftInput`); `words.ts` `eachPhrase`, `NOUN_PHRASE` |
| W3 | Fold a loop around one step into the step: "For each of X: move it to Y" → "Move each of X to Y". | `words.ts` `briefParts`/`composeBrief`; `Steps.tsx` shows the folded line until a second step is added |
| W4 | Possessives, not "of": "your Hand", "the next player's Hand", "Pile's top card" → "the top card of Pile". `you` in a move; `they/their` for the actor of an event ("a player's turn starts … their Score"); `the current player` only where no actor exists. | `words.ts` `possessive`, `sayGet`, `refPhrase` (`me`, `current`, `previous`); `env.ts` `eventWords`; pattern blanks get `as: 'owner'` so `who` renders "your"/"their"/"⟨x⟩'s" |
| W5 | Results are named for what they are, never by "call the result …": a roll is "the roll", a second one "the second roll"; a remembered value uses its name. | `Steps.tsx` `var`+`random` line; `words.ts` `localPhrase` |
| W6 | Drop machinery words: "the value of", "the value named", "worked out by hand" when the thing has a name (show the calculation or remembered name), "is not nothing and is empty" → "is empty", "is yes" → adjective. | `words.ts` `sayGet`, `cnd`, `isSwitch`, `HAND`; `Formula.tsx` value-named chips |
| W7 | Lists name the noun once: "every space in the spaces in a line from X going down" → "every space below X"; "the number of spaces in spaces of Board where …" → "how many spaces of Board …"; chained "where … where …" → "that … and …". | `words.ts` `sayCall` (`filter`, `count`, `any`, `all`, `ray`), `within`; `patterns.ts` `ray.say` (direction word before "from") |
| W8 | An event names its actor and its object: "When a player's turn starts", "When someone gets 4 in a row on Board". | `rules/events.ts` `eventPhrase`; `patterns.ts` `anyLine.say` |
| W9 | No semicolons or dots as glue. End of game: "End the game: ⟨who⟩ wins". "whoever has the line" after an `anyLine` When becomes "they". | `Steps.tsx` endGame; `words.ts` `doStep` endGame; `patterns.ts` `lineWinners.say` |
| W10 | Behaviour that is always true is not said: "stopping at the end" goes to the tooltip; a track move is "Move X forward N on Board". | `words.ts` `trackStep`; `Steps.tsx` track line |

### 3.2 The six asked for

| | Before | After | Rules |
|---|---|---|---|
| a | For each piece p in the pieces of a player on a board you on Board: Move that piece the roll spaces along Board, stopping at the end | Move each of your pieces on Board forward by the roll | W1 W2 W3 W4 W10 |
| b | Roll a die with 6 sides and call the result roll | Roll a 6-sided die | W5 |
| c | Piece's value is more than Pile's top piece | Card's value is more than the top card of Pile's | W1 W4 W6 (and the right chip takes the same column: §2.1 column chip) |
| d | When a turn starts · Add 1 to the current player's score | When a player's turn starts: add 1 to their Score | W4 W8 |
| e | any player has 4 in a line on Board → End the game; whoever has the line | When someone gets 4 in a row on Board: end the game, they win | W8 W9 |
| f | Every space in the spaces in a line from Space going down where that space has a mark | Every space below Space has a mark | W7 |

### 3.3 Ten from the examples (`scripts/dumpSummaries.ts`, line numbers of that output)

| Line | Before | After | Rules |
|---|---|---|---|
| 50 Brownout `sites` | spaces of The valley where some piece in that space where that piece's owner is that player | spaces of The valley holding one of their pieces | W4 W7 |
| 100 Checkers `stepTargets` | spaces in worked out by hand where that space is not nothing and that space is empty | the empty spaces among the step targets | W6 W7 |
| 104 Checkers setup | For each space, move the top men of the other player's reserve to… | Put the top man of the other player's Reserve on each ⟨space⟩ | W3 W1 (singular noun) |
| 118 Crazy Eights `emptyHand` | some player where that player's hand is empty | someone's Hand is empty | W4 W7 |
| 236 Fenlight `foundWalk` | links in the "side" links touching space Hut just raised of The fen where that link is empty | the empty side links around Hut just raised | W6 W7 |
| 262 Fenlight `swap` | the ones in goods where that one is not Give and stock for that one is more than 0 | your Goods except Give, with stock above 0 | W4 W6 W7 |
| 306 Fenlight `openCorners` | spaces in spaces of The fen where that space's corner is yes where that space is empty and clear around for that space | empty corner spaces of The fen that are clear around | W6 W7 |
| 467 Lemonade `anyIdle` | some piece in worked out by hand where that piece's works and that piece is not used | any of ⟨name⟩ that works and is not used | W6 W7 |
| 538 Pig your way `target` | some player where that player's banked is at least the options' target | someone's Banked is at least the Target option | W4 W6 |
| 604 Ridge Lines `have` | the number of pieces in pieces in that player's trail cards where that piece's color is the hue | how many of their Trail cards are the hue | W4 W7 |
| 422 Honeycomb `harvest` | For each one, sometimes add 1 to that one | Add 1 to each ⟨noun⟩ that ⟨test⟩ | W2 W3 (summary keeps a short test instead of "sometimes") |

---

## 4. Build steps (one commit each)

Prove each in the live app on a fresh **Make a copy** of the named example, logged in as rick. "Rows" means `[role=option]` + `[role=menuitem]` visible in the open picker.

| # | Change | Files | Deleted | Proof in the browser |
|---|---|---|---|---|
| 1 | **Offers are verbs.** `placeActions`, `draws`, `thisActions`, `boardActions`, `testsOf` return one row per verb; the target, who, how many and column become chips with defaults from scope. Draw's "leaves/passes the turn" variants become the who-chip. | `sentence/objectMenu.ts`, `objectMenu.test.ts` | per-destination / per-hand / per-count / per-column rows; `rebindStarters` label rewrites | Fenlight, Raise a hut, Add step › Bank: ≤ 6 rows. Pick Deal: sentence shows `Deal [5▾] from Bank to each [Goods▾]`; change Goods → Charms in the chip. Lemonade, Place staff, If… › Job agency: ≤ 4 rows. |
| 2 | **Who-chip and column chip.** Player places and values listed once with a who-chip; "Top of ⟨place⟩" once with a column chip. Labels without bracket notes; place detail = set noun only. | `sentence/slotTypes.ts` `thingEntries`, `headingOf`, `startsIn`; `sentence/env.ts` `choicesFor`; `sentence/Formula.tsx` (who/column chips) | Top-of × column × player rows; `the next player's …` rows | Lemonade, Lock in plan, number slot: total ≤ 45, no row mentions "the next player's". Fenlight Add step: "Charms" appears once under Places with "each player". Brownout: no "gen03 ×1" text anywhere. |
| 3 | **One offer table.** `offersOf(env, obj)` → `{ kind: 'step' | 'test' | 'event' | 'value', gives?, label, make }`; `stepMenu`, `conditionMenu`, `eventTree`, `thingEntries`, `calcEntries`, `newEntries` become filters over it. | `sentence/objectMenu.ts`, `sentence/slotTypes.ts`, `rules/events.ts` | the four builder functions' own loops; `BUILDERS` rows outside "Work it out" | Unit test: every menu entry of the 20 examples comes from `offersOf`. Browser: Fenlight Add step, When…, If…, number slot still open and pick (same sentences as before). |
| 4 | **`Picker` component.** Find box, Here band, flat-when-≤10, kind rows with counts, scroll inside a kind, Work it out, ≤ 2 Make rows. Used by Add step, Add condition, When… and every slot. | new `sentence/Picker.tsx` + `sentence/pickerModel.ts` (pure, tested); `sentence/Steps.tsx` `AddMenu`; `sentence/Slots.tsx`; `drawer/RulesAdd.tsx`; `rules/RuleUnit.tsx` | `TypedMenu`, `TypedList`, `visibleItems`, `matchItems`, `MENU_CAP`, `VALUE_CAP`, "N more: type to find"; `ActionMenu` use in rules | Fenlight, Brownout, Lemonade: each of Add step, When…, If…, place/number/piece slot shows ≤ 10 rows; typing "heron" in When… lists Heron and The heron's events; typing "7" in a number slot shows "Use 7". Small game (Blank + Deck + Hand + Pile): Add step shows a flat list, no kind rows. |
| 5 | **Here band.** This move's picks, the event's things and objects used in the rule come first. | `sentence/pickerModel.ts`, `sentence/env.ts` (objects used in a rule) | — | Fenlight Raise a hut: first rows of Add step are Corner and Huts left. Brownout Put up for auction, number slot: first row is the card pick's cost. |
| 6 | **Wording W1–W5, W9, W10** in the editable sentence and the summary at once: pattern `say` with `owner` blanks; foreach without a name box; roll without "call the result"; endGame and track lines. | `sentence/patterns.ts`, `sentence/words.ts`, `sentence/Steps.tsx`, `sentence/words.test.ts` | the `DraftInput` in the foreach line; "call the result"; "stopping at the end"; "; " in endGame | Build in a Blank copy: a board, per-player pieces, Dice; a move with Roll + "Move your pieces along Board". Sentences read as 3.2 (a) and (b). Four in a Row copy: the end rule reads as (e). |
| 7 | **Wording W6–W8.** `sayCall` list phrasing, switches as adjectives, named calculations instead of "worked out by hand", events with actors. | `sentence/words.ts`, `rules/events.ts`, `sentence/words.test.ts`, `sentence/fixtures/example-asts.json` (unchanged) | "the value named", "is not nothing and", "spaces in spaces" | `npx vite-node scripts/dumpSummaries.ts` diff shows the 11 rows of 3.3 as written. Browser: Checkers copy, rule list shows "the empty spaces among the step targets"; Crazy Eights end rule reads "someone's Hand is empty". |

Each step keeps `npx vitest run src/platform/designer/workshop` green. Step 4 depends on 3; 1–2 and 6–7 are independent.

---

## 5. Not checked

- The number-slot count for Fenlight and the small/blank slots are from vite-node on the saved definition, not the live menu (no number slot in the measured moves).
- Brownout place/piece slots: the measured move has none. When-rule step menus (Fenlight 353) were measured with vite-node only.
- The "after" counts in 2.4 are estimates from the offer table, not from built code.
- Mini-table picking was not prototyped.
- Copies made during measuring (rick's account): Fenlight (copy) ×2, Lemonade Row (copy), Brownout (copy), Picker small ×2. They can be deleted.
