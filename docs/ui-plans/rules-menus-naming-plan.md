# Rules menus: one naming model, named steps, and the "worked out by hand" shapes

**Date:** 2026-12-19
**Status:** Plan only. No product code changed.
**Covers:** items 3, 4 and 8 of [rules-ui-fix-brief.md](rules-ui-fix-brief.md), and the designer-facing half of item 7.
**Read with:** [rules-ui-walkthrough-findings.md](rules-ui-walkthrough-findings.md).

Paths are under `apps/frontend/src/platform/designer/workshop/` unless they start with `tabs/`, `slots/` (both under `apps/frontend/src/platform/designer/`) or a repo-root folder.

The owner's complaint: "There are all these drop downs but no relationship to where those come from or how they work." The rule: "we must be able to do every game through the ui." Standing preferences: terse UI, no "⋯" overflow menus, reduce rather than add.

---

## 0. What is wrong in the code, in one paragraph

Every slot menu is built from the same list of things (`sentence/env.ts:549` `choicesFor`), but the **headings** come from a rank number, not from what the thing is: `slotTypes.ts:450-469` gives each entry a rank 0 to 6, and `groupOfRank` turns rank ≤1 into "This rule", ≤3 into "The game" and the rest into "More". So a game value and a place both land under "The game", and the designer's own deck never shows at all because only **places** are listed (`env.ts:446-461`), not piece sets. On top of that there are at least **nine other menu builders** with their own headings and their own escape hatch (section 4). The fix is not new menu entries. It is one entry model, used everywhere, whose headings are the same kind words the Outline already uses (`model.ts:14-35`).

---

## 1. One naming model

### 1.1 Rules

1. **An entry is a thing the designer made, shown by the name they gave it.** Never an id, never "the chosen choice", never "the value named…".
2. **The heading says what kind of thing it is**, using the Outline's words (`model.ts:21-35`): Picks, Players, Places, Spaces, Values, Calculations, Stages, Questions. A heading shows only when it has entries of the type the slot needs (the typing in `slotTypes.ts:125-217` stays as it is).
3. **A short detail after "·" says where it comes from**, when the name alone does not: a place shows what starts in it ("Draw pile · cards ×10"); a player value shows "each player"; a calculation shows its inputs ("Step targets · of Piece").
4. **Search matches the detail too.** Typing "cards" finds "Draw pile · cards ×10". This is the whole fix for "a deck named cards shows only as Draw pile".
5. **Two non-thing headings only:** "Type in" (a number, a word, a list) and "Work out" (the builder blocks of section 3). They always come after the things.
6. **"New" is the last heading:** "New place…", "New value…", "New pick…", "New calculation…". Each makes the thing with the existing command (`commands.ts:106` `addPlace`, `:125` `addValue`, `:167` `addCalc`, `:519` `addAskToAction`), names it, and puts it in the slot. The designer stays in the rule.
7. **No "Other…", no "Something else, written as a rule".** Every builder is an entry of the one menu (found by typing past the first 12). Typed rule text stays only in Fine-tune, hidden by default, as the brief already says.

### 1.2 Headings, in this fixed order

| Heading | Entries | Replaces |
|---|---|---|
| **Picks** | This move's picks, by name: "Card", "Card's suit", "Land on" | "This rule" |
| **⟨event⟩**, e.g. "A card arrives" | What a reacting rule's event gives: "The card", "Where it came from" | "This rule" |
| **Steps above** | Names made by earlier steps: a die roll, a remembered value, the item of "for each" | "This rule", "More" |
| **Players** | You, Current player, Next player, Each player's… | "Players" (kept) |
| **Places** | Every place, shared ones by name, each player's as "Your hand" / "Next player's hand" | "The game", "Places" |
| **Top of** | "Draw pile", "Discard pile" (piece slots only; the chip reads "top card of Draw pile") | "Pieces: the top piece of…" |
| **Spaces** | "Every space of Board", a space pick, "the space Piece is on" | "Places: the space that holds…" |
| **Values** | Game values and player values by label: "Suit to match", "Your score" | "The game", "More" |
| **Calculations** | The game's calculations by name, with their inputs as slots after them | Hidden today (`slotTypes.ts:476-477`) |
| **Stages / Questions** | Only in the slots that take them | ad hoc selects in `Steps.tsx:432`, `:344` |
| **Type in** | a number, a word, a list… | "A number", "A value" |
| **Work out** | The builder blocks (section 3) | "Work it out", "More", "Other…", the full lists |
| **New** | New place…, New value…, New pick…, New calculation… | nothing (missing today) |

The event heading takes its words from `rules/events.ts:61` `eventLabel`, so it reads the same as the rule's "When" line.

### 1.3 Picks

- A pick has **one** name field. Today it has two (`tabs/ParamEditor.tsx:124-127`: "Name" as an id and "Label"), and an empty label falls back to the id "choice", which `env.ts:315-320` `choiceWords` turns into "the chosen choice". Keep only "Name"; make the id from it silently.
- When the designer picks the source, an unnamed pick is named from it: the piece set's noun ("Card" from "cards"), "Space", "Player", "Number".
- In every later step the pick appears **as its name, styled as the same chip as the pick's header** (`rules/MoveCard.tsx:85`, class `dz-ru-pick-name`). The sentence reads "Move **Card** to Discard pile". The matching chip is the link between "where it was made" and "where it is used". `choiceWords` is deleted.
- Parts of a pick read "Card's suit", "how many Cards", "each of Cards".

### 1.4 Pieces and places

The engine has no expression for "the cards" apart from the place they are in (`docs/specs/engine-core-format.md` §1.7: a place used as a list is its pieces). So the menus do not invent one. Instead:

- A place entry always carries what starts there: "Draw pile · cards ×10", "Your supply · discs ×21 each".
- Piece slots say the set's noun, not "piece": "top card of Draw pile", "top disc of Your supply". The noun comes from the set whose `zone` is that place (replace the card-or-piece guess in `rules/events.ts:56-59` `pieceNoun`).
- Where two sets start in one place, the place is offered once per set: "Supply · workers", "Supply · goods" (a filter by kind, as `blocks/mech/verbs.ts` `kindTest` already writes).

### 1.5 Before and after, eight real menus

Before-texts for menus 1 to 6 are quoted from the walkthrough. Menus 7 and 8 are read from code (`PickFrom.tsx:73-78`, MoveCard Fine-tune), not seen on screen.

**1. High Card, pick source** (`PickFrom.tsx:66-79`). Deck "cards" (10) starts in "Draw pile".

| Before | After (label "From") |
|---|---|
| Choose where the choices come from · Table · Draw pile · A short list I type in (numbers or words) · Something else, written as a rule | **Places:** Draw pile · cards ×10 · Table **Type in:** a list… **Work out:** only those that… · one of each… **New:** New place… |

**2. High Card, Move step, what moves** (`Steps.tsx:396`, short menu from `slotTypes.ts:499`).

| Before | After |
|---|---|
| This rule: the chosen choice · Pieces: the top piece of… · the bottom piece of… · Other… | **Picks:** Card **Top of:** Draw pile · Table **Work out:** the bottom card of… · a random card of… **New:** New pick… |

**3. High Card, Move step, where to.**

| Before | After |
|---|---|
| The game: Table · Draw pile · Places: the place that holds… · Other… | **Places:** Draw pile · cards ×10 · Table **Work out:** where Card is **New:** New place… |

With a Hand added, "Your hand" and "Next player's hand" join Places.

**4. High Card, "Add [1] to [your score ▾]"** (PickSlot `expect="target"`, `sentence/Formula.tsx:770-787`).

| Before | After |
|---|---|
| Values: your score · the current player's score (and "⋯" beside the 1) | **Values:** Your score · Current player's score **New:** New value… — and the amount's small button shows "▾", not "⋯" |

**5. Crazy Eights, Allowed if, left side** (`Steps.tsx:194`).

| Before | After |
|---|---|
| the chosen card's rank · the chosen card's suit (This rule) · the chosen card · you · the current player · your hand · the current player's hand · The game: Suit to match · the next player · the previous player · the first of all players · a random player · Other… | **Picks:** Card · Card's rank · Card's suit **Values:** Suit to match **Places:** Your hand · Discard pile · Draw pile **Players:** You · Next player **Work out:** how many… · any of… · the top card of… |

**6. Crazy Eights, Allowed if, right side of "Card's suit is ▾"** (`Formula.tsx:285` writes "a particular one").

| Before | After |
|---|---|
| A value: a particular one · words with values in them · This rule: the chosen card's rank · the chosen card's suit · The game: Suit to match · More: the rank of the top piece of Draw pile · the suit of the top piece of Draw pile · … (7 entries) · Other… | Chips ♠ ♥ ♦ ♣ in the sentence, and the menu: **Values:** Suit to match **Top of:** Discard pile's suit · Draw pile's suit **Picks:** Card's suit |

New rule behind 6: when the left side is a column or a declared value, the right side offers only things with the **same** name (suits, not ranks). Today `slotTypes.ts:484` lets any text through, which is why ranks show up.

**7. Checkers, "Move to" pick source** (stored `stepTargets(piece)`; shown today as words with the select in Fine-tune).

| Before | After |
|---|---|
| Crowns · Captured · Your Reserve · Pieces on Board · Spaces of Board · A short list I type in (numbers or words) · Something else, written as a rule | **Calculations:** Step targets · of Piece · Jump targets · of Piece **Spaces:** Every space of Board **Work out:** spaces next to… · spaces in a line from… · only those that… **New:** New calculation… |

The calculation's input is filled with the move's only piece pick, so one click gives `stepTargets(piece)`.

**8. Reversi, "Place a disc", destination of the move step** (`move(d, target)`, d = top of Spare discs).

| Before | After |
|---|---|
| The game: Spare discs · Places: the place that holds… · Other… | **Picks:** Space **Spaces:** the space Piece is on **Work out:** the space next to… · the space at row…, column… **New:** New place… |

And its pick source: **Calculations:** Moves for · You **Spaces:** Every space of Board **Work out:** only those that…

---

## 2. The step menu: named presets

### 2.1 What the 20 examples do

Counted by walking every script of every example (actions, rules, stage rules, routines, setup, questions), first step and every later one. Method: `move` statements bucketed by where the piece comes from and where it goes; nested `if` and `for each` included. Script in section 7.

| Shape | Statements | Games |
|---|---|---|
| log | 217 | 20 |
| set a value | 215 | 20 |
| remember (var) | 174 | 20 |
| if | 124 | 19 |
| add to a value | 57 | 16 |
| pass the turn | 51 | 18 |
| for each item / each player / N times | 49 / 43 / 8 | 12 / 14 / – |
| go to stage | 46 | 9 |
| end the game | 27 | 20 |
| take from a value | 18 | 7 |
| **move**, all shapes | **129** | 20 |
| ├ chosen piece → a place (play, discard) | 18 | 9 |
| ├ everything in a place → a place (gather) | 17 | 8 |
| ├ piece → a space (place, slide) | 15 | 8 |
| ├ top N of a place → a shared place (lay out, refill) | 13 | 6 |
| ├ top N of a place → a player's place (draw) | 8 | 7 |
| ├ top N to each player (deal) | 7 | 6 |
| └ other (moving a remembered or looped item) | 51 | – |
| shuffle | 15 | 10 |
| remove a piece (destroy) | 4 | 3 |
| run one of the game's routines | 83 calls of 31 routines | – |

"Slide" (a piece already on the board to a chosen space) is 2 statements, both Checkers. "Capture" is 4 removes plus 1 move to a "Captured" place. Neither earns its own name.

### 2.2 Presets

Each preset is an existing step with its blanks filled, built in `sentence/defaults.ts` like the draws already are (`defaults.ts:60-85`). No new engine command. Order = how often the examples use them.

| On screen | Makes | Shown when |
|---|---|---|
| **Play Card to Discard pile** | `move(⟨pick⟩, ⟨shared place⟩)` | the move has a piece pick |
| **Gather Discard pile into Draw pile** | `move(⟨place⟩, ⟨place⟩)` | two places exist |
| **Put Piece on a space** | `move(⟨piece⟩, ⟨space⟩)` | a board exists |
| **Lay out 3 from Draw pile to Market** | `move(take(reverse(⟨pile⟩), n), ⟨shared place⟩)` | two shared places |
| **Draw 1 from Draw pile** | today's draw entries (`defaults.ts:60-85`), unchanged | a shared and a player place |
| **Deal 5 from Draw pile to each Hand** | `foreach p in players: dealFromTop(⟨pile⟩, p.⟨hand⟩, n)` — the same AST as the Deal mechanic (`blocks/mech/deal.ts:28`) | a shared and a player place |
| **Shuffle Draw pile** | as today | a place |
| **Remove Piece** | `destroy(⟨piece⟩)` | a piece in reach |
| Score, Pass the turn, End the game, Go to stage | today's "Add to a value", "Pass the turn…", "End the game", "Go to another stage", renamed "Score" | as today |

The "Move pieces…" group (`defaults.ts:89-93`) becomes **Move…** with these seven, then "Move to a place" for anything else. The menu stays nine top-level entries or fewer. A preset whose things do not exist yet shows greyed with its "New …" fix ("Needs a hand · New place…"), replacing the prose at `defaults.ts:37` and `:54`.

---

## 3. The 157 "worked out by hand" cases, by shape

### 3.1 How this was counted

`npx vite-node scripts/dumpSummaries.ts` gives 683 lines: 663 rule parts plus 20 game headings. 157 parts contain "worked out by hand", the same 157. For each I printed its source text and the functions in its first step, then assigned one shape **by reading it**. The shapes are my judgement; the counts are exact for that judgement. Full list: section 7.

Where: 108 calculations, 28 action parts (18 pick sources, 6 allowed-ifs, 4 effects), 7 values, 6 rules, 4 routines, 3 setups, 1 stage rule.

### 3.2 Shapes

| # | Shape | Count | Two examples | Block that covers it | Exists? |
|---|---|---|---|---|---|
| S3 | **Only those that pass a test** | 22 | Brownout connect pick `filter(spaces(land), s => count(s) < slots() and …)`; Hedgerows frontier `filter(spaces(field), s => empty and any(linked(s), not empty))` | "only those that…" with test rows | Yes (`Formula.tsx:600`, `:640`) |
| S4 | **Count, total, most or least over a list** | 17 | Tidepools stingPoints `sum(filter(homes(p), …), s => count(linked(s), …))`; Night Market teaPoints part `count(distinct(map(…, c => c.flavour)))` | "how many…", "the total of…", "the most/least of…", plus a **"different"** switch on how many | Mostly; "different" is new |
| S7 | **Board: along a line, next to, reachable, row and column** | 17 | Checkers stepTargets `filter(map(dirs(c), k => go(spaceOf(c), k)), empty)`; Ridge Lines goalDone `contains(reachable(space(land, g.a), owns), space(land, g.b))` | "spaces next to…", "spaces in a line from… going…", "the space N steps from…", "spaces reachable from… through…", "the space at row…, column…", "how many in a row…", "longest trail of…" | `go`, `distance` only (`Formula.tsx:161-164`) |
| S1 | **Depends on: a table of answers** | 16 | Crazy Eights suitSymbol `s == "spades" ? "♠" : …`; Euchre power (five rows, each a test) | "depends on…": rows "when ⟨test⟩ → ⟨answer⟩", "otherwise → ⟨answer⟩"; "by player count" becomes one case of it | "by player count" and "if…then…otherwise" (`slotTypes.ts:374-404`) |
| S6 | **Any, all or none of a list** | 14 | Pig: Coin Rush `any(players, p => p.score + 15 * count(p.purse) >= 75)`; Tidepools holdsRock `all(players, q => q == p or grip(r, q) < grip(r, p))` | "any of… / all of… / none of…" | Yes (`Steps.tsx:137`) |
| S8 | **Arithmetic** | 14 | Cut-and-Carry finalScore `p.vp + 2 * wharves(p) - 3 * p.loans + p.money / 6`; Magpie points `count(player.nest) - 1 - player.misses` | Typed arithmetic only (owner decision), or today's nested plus/minus menus | Nested menus yes |
| S2 | **Words with values** | 12 | Fenlight longestName `longest == null ? "nobody" : longest.name + " (" + …`; Ridge Lines goalName `placeName(g.a) + " to " + placeName(g.b)` | the message editor (`sentence/LogMessage.tsx`) with a "depends on" part | Yes, without the conditional part |
| S5 | **The first, best, sorted, random, or one of each** | 10 | Fenlight charmOf `first(filter(p.charms, …))`; Tidepools place pick `map(kindsLeft(me), k => first(filter(me.supply, c => c.kind == k)))` | "the first of…", "the one with the most…", "sorted by…", **"a random one of…"**, **"one of each ⟨column⟩ in…"** | First/sort yes; random-of and one-of-each new |
| S10 | **Tests joined by and/or** | 5 | Snakes jump `to != null and to.kind == "space" and to.jump != null`; Crazy Eights playable | condition rows (`Steps.tsx:255` `CondLines`) | Yes; only the words fail |
| S11 | **N of one kind (amounts)** | 2 | Fenlight swap `put(map(), give, n)`; harvest | "⟨n⟩ of ⟨kind⟩" | New |
| S14 | **A calculation with inputs** | 1 | Ridge Lines routesWith | calculation entry + inputs (`Formula.tsx:790` `CallArgs`) | Yes; only the words fail |
| S9 | **Drop or redesign** | 27 | Brownout masks `range(0, at([0, 1, 3, 7], count(p.plant)))` and 8 more bitmask plan calcs; Hedgerows turned `map(range(0, 3), d => at([t.n, t.e, t.s, t.w], (d - r) % 4))` and 13 more tile-edge calcs | none | – |

S9 in detail: Brownout power plans 9, Hedgerows tile rotation, edge matching and board growth 14, Fenlight upperFirst and plankSpots 2, Cut-and-Carry cubes 1, Honeycomb Hollow fromPlayer 1.

### 3.3 Coverage

- **130 of 157 (83%)** are covered by the proposed set (S1 to S8, S10, S11, S14).
  - 116 of these need no arithmetic at all.
  - 14 (S8) need either typed arithmetic or the nested plus/minus menus that exist today.
- **27 (S9)** need the example changed:
  - 13 fit covered shapes after a rewrite: Brownout's 9 become a "Several things" pick of generators plus an allowed-if; plankSpots becomes S3 + S7; cubes becomes "every piece on Board" (exists, `Formula.tsx:38`); fromPlayer becomes "players in turn order"; upperFirst is cosmetic and goes.
  - 14 (Hedgerows tile edges) need an owner decision (question 2).
- **Pick sources (item 8):** 18 typed today. 13 are S3, 3 are S5 (one of each), 2 are Hedgerows S9. **16 of 18** covered.
- **Show gap and build gap differ:** 21 of the 130 (S10 5, S14 1, S8 14, and the Brownout target table) can already be built; only the one-line words give up. The fix for those is in `sentence/words.ts` (reading the patterns), not new blocks.

### 3.4 Pattern blocks: no engine change

Every new block in the table above writes a **fixed pattern of existing engine words**, the way `dealFromTop` already does (`sentence/ast.ts:17`), and `words.ts` reads the pattern back into the same words. This is the common building block: **a named AST pattern with a reader**. No new engine command or function.

| Block | Pattern it writes |
|---|---|
| depends on… | `cond` chain (as `writeByCount`, `slotTypes.ts:393`) |
| how many different… | `count(distinct(map(L, x => x.col)))` |
| one of each ⟨col⟩ in… | `map(distinct(map(L, x => x.col)), k => first(filter(L, x => x.col == k)))` |
| a random one of… | `at(L, random(0, count(L) - 1))` (as `RANDOM_PLAYER`, `env.ts:266`) |
| spaces next to… | `linked(s)` |
| spaces in a line from… going… | `ray(s, dir)` |
| the space N steps from… | nested `go` |
| reachable from… through… | `reachable(s, linkTest, spaceTest)` |
| the space at row…, column… | `space(board, r, c)` |
| how many in a row… | `indexOf(flatten([map(ray(s, d), x => test ? 1 : 0), [0]]), 0)` (`indexOf` gives -1 when not found, checked in `src/Meepliton.Engine/Language/Functions.cs:35`; the trailing `[0]` avoids it) |
| ⟨n⟩ of ⟨kind⟩ | `put(map(), kind, n)` |

`random` is not allowed in `require`, `from`, `view` or calculations (engine spec §1.8), so "a random one of…" is offered only in steps.

---

## 4. Shared parts: what to keep, merge and delete

### 4.1 Menu builders today

| # | Where | Own headings | Own escape |
|---|---|---|---|
| 1 | `slotTypes.ts:423-526` `slotItems`, `OPS`, `GROUP_ORDER`, `nounRank`, `groupOfRank` | A number, A value, This rule, The game, Players, Work it out, Pieces, Places, Lists, More | "Other…" |
| 2 | `Formula.tsx:136-169` `kindDefs` and `:254-281` full select | A number or a word, Work something out, Count and add up, A value of something, One from a list, Look something up, Choose between two answers, My calculations, Values in the game | native select |
| 3 | `Formula.tsx:609-650` ListSlot short and full menus | Lists, Change it, Made up / Where the list comes from, Change a list, Look something up, Made up | native select |
| 4 | `Formula.tsx:770-787` PickSlot `EXPECT_GROUP` | Places, Pieces, Players, The game, Values, Now | none |
| 5 | `Formula.tsx:359-376` value-of menus | Values, Things | none |
| 6 | `PickFrom.tsx:54-90` | none (native select) | "Something else, written as a rule" |
| 7 | `PickParts.tsx:39-66` KindsFrom, `:97-142` SpaceFrom | none (native selects) | "Something else, written as a rule" ×2 |
| 8 | `rules/MoveCard.tsx:25-66` `isPlain`, `fromWords` | re-reads what PickFrom shows | Fine-tune |
| 9 | `Steps.tsx:116, 158, 172, 325, 344, 364, 432` | seven one-off selects | none |
| 10 | `env.ts:80-87` `watchChoices` | "Each player's …", "id: key" | none |
| 11 | `blocks/mech/kit.ts:11`, `blocks/mech/end.ts:6`, `blocks/mech/verbs.ts:14` | three copies of the same `opts` | – |
| 12 | `defaults.ts:12-13`, `blocks/mech/kit.ts` `shared`/`mine`, `blocks/mech/verbs.ts:25-28` | three copies of "shared places" and "player places" | – |

### 4.2 The smallest set

1. **`thingEntries(env, want)` in `sentence/slotTypes.ts`**, replacing `leafItems`, `nounRank` and `groupOfRank` (`:450-517`). It returns `{ id, name, detail, heading, node }`, with the headings from 1.2. It is the only list of things. `env.ts` keeps `placeChoices` and the rest as private helpers it calls. PickSlot (4), the value-of menus (5), and the native selects in 6, 7 and 9 all call it.
2. **One `BUILDERS` table in `sentence/slotTypes.ts`**, merging `OPS` and `OP_LABEL` (`:426-448`), `kindDefs` and `KIND_OF_OPTION` (`Formula.tsx:136-174`), and `LIST_KIND_WORDS` with ListSlot's pushed items (`Formula.tsx:569-643`). Each row: `{ id, words, wants, make, read }`. The section 3.4 blocks are new rows.
3. **`TypedMenu` (`sentence/Slots.tsx:91`) is the only menu.** It gains `detail` per entry and a "New" heading whose entries run a command. Delete `OTHER_ITEM` (`:111`), `OTHER_ID` (`slotTypes.ts:24`), and the "⋯" caret (`Slots.tsx:101`, use "▾").
4. **Pick sources use ListSlot.** `from` may be a rule tree (`engine/types.ts:205`). Delete `PickFrom.tsx` (90 lines). `KindsFrom` becomes a ListSlot with an "each kind of piece" builder. `SpaceFrom` becomes a FormulaSlot with `want="space"`. Delete `MoveCard.tsx:25-66` and the Fine-tune branch at `:93-98`.
5. **One `opts` and one shared/player place list** in `blocks/mech/kit.ts`, used by `defaults.ts`, `end.ts` and `verbs.ts`.

**Expected net:** about −350 lines (the full selects ≈60, PickFrom 90, PickParts ≈90, MoveCard ≈45, ranks and groups ≈70, duplicates ≈20) against about +200 (`thingEntries` ≈80, pattern blocks and their readers ≈120). Rough estimate from line counts, not a measured diff.

### 4.3 Also delete (brief item 3, "one setting, one place")

- `ComfortCard.tsx:76-92` "How a turn ends here" and the stage's "are you sure?" shown inside each move (`rules/MoveCard.tsx:162-164`). The stage card keeps them.
- The long prose in `tabs/ParamEditor.tsx:12-43` (`help`, `example`) and its hint (`:130`). Keep the six kind words.
- The unlabelled pick select "None / Double click or double tap / Long press" gets the label "Quick pick".

---

## 5. Build steps

**Prerequisite:** brief item 2 ("Blank is blank") must be in. Every check below starts from **New game → Blank**, in the browser, on the local stack (skill `local-playtest`). "No typing" means no rule text: names and numbers typed in name and number boxes are fine.

No step needs an engine change.

| # | Step | Files | Browser check (from a blank game) | Size |
|---|---|---|---|---|
| 1 | **Entry model and headings.** Add `thingEntries`; drop `nounRank` and `groupOfRank`; headings from 1.2; `detail` in TypedMenu; search covers `detail`. | `sentence/slotTypes.ts`, `sentence/Slots.tsx`, `sentence/env.ts`, `sentence/slotTypes.test.ts` | Add a player value "Score". New move, add step "Add to a value". The target menu shows heading **Values** with **Your score**. No menu anywhere shows "This rule", "The game" or "More". | M |
| 2 | **Picks have one name.** Remove the id field; name from source; pick chip in sentences; delete `choiceWords`. | `tabs/ParamEditor.tsx`, `rules/MoveCard.tsx`, `sentence/env.ts`, `sentence/words.ts`, `commands.ts:519` | Add a deck "cards". New move, Add a pick, choose Draw pile. The pick is named **Card**. Add step Move: the first menu shows **Picks: Card**, and the sentence reads "Move Card to …". The text "the chosen choice" appears nowhere. | S |
| 3 | **Pick sources through ListSlot.** Delete `PickFrom.tsx`; convert KindsFrom and SpaceFrom; delete MoveCard's `isPlain`/`fromWords`. | `PickFrom.tsx` (delete), `PickParts.tsx`, `rules/MoveCard.tsx`, `tabs/ParamEditor.tsx`, `sentence/Formula.tsx` | The pick's "From" menu shows **Places: Draw pile · cards ×10**, **Type in: a list…**, **Work out: only those that…**. Pick "only those that…" and build "Card's value is at least 5" by picking only. Save; reload; it reads the same. | M |
| 4 | **Make it here.** A "New" heading: New place…, New value…, New pick…, New calculation…; each commits through `useWorkshop().commit` (`ctx.ts:26`), then fills the slot. | `sentence/Slots.tsx`, `sentence/slotTypes.ts`, `commands.ts` | In a game with no places, add a Move step. The "where" menu offers only **New place…**. Name it "Discard". The step reads "Move Card to Discard", and Discard is in the Outline under Places. | M |
| 5 | **One builder table; no "Other…".** Merge into `BUILDERS`; delete both full selects and `OTHER_ITEM`; "⋯" to "▾". | `sentence/slotTypes.ts`, `sentence/Formula.tsx`, `sentence/Slots.tsx` | In "Add [1] to Your score", the small button shows ▾. Type "total" in its menu and "the total of…" appears. No "Other…" row in any menu. Add a test: the string "Other\u2026" is not in `workshop/`. | M |
| 6 | **Same-name value menus.** Right side of "is" offers only the same column or declared value. | `sentence/slotTypes.ts`, `sentence/Formula.tsx:188-195` | Make a deck with suit and rank, and a move with pick Card. Allowed if "Card's suit is ▾": chips show the suits, and the menu has no rank entries. | S |
| 7 | **Calculations by name.** Offer the game's calculations in typed menus with their inputs; fill an input with the only pick of its type. | `sentence/slotTypes.ts:476-477`, `sentence/env.ts:523`, `sentence/Formula.tsx` | New calculation "Double" with input n = n plus n (built by picking). In a move's Add step, the amount menu shows **Calculations: Double**, then a slot for n. | S |
| 8 | **Step presets** (2.2). Add the Move… group; "Needs … · New …" for missing things. | `sentence/defaults.ts`, `sentence/ast.ts` | Add places Draw pile (shared, with cards) and Hand (each player). In Game start, add step **Deal**: "Deal 5 from Draw pile to each Hand". In Try it, each seat holds 5 cards. In a move with pick Card, **Play Card to Discard pile** is one click. | M |
| 9 | **Pattern blocks** (3.4), each with its reader in `words.ts`. Run `/ui-design` first, as the brief says for item 7. | `sentence/slotTypes.ts`, `sentence/Formula.tsx`, `sentence/words.ts`, `sentence/ast.ts` | Per block, from blank: a 7×6 board and a disc pick; build "how many in a row of mine going e from Space" by picking; the summary shows no "worked out by hand". Re-run the count: S1-S7, S10, S11 and S14 cases read in words. | L |
| 10 | **One setting, one place; labels** (4.3). | `ComfortCard.tsx`, `rules/MoveCard.tsx`, `tabs/ParamEditor.tsx` | A new move shows no "How a turn ends here". Every select in a pick has a visible label. | S |
| 11 | **Merge the place helpers and `opts`** (4.2 item 5). | `blocks/mech/kit.ts`, `blocks/mech/end.ts`, `blocks/mech/verbs.ts`, `sentence/defaults.ts` | Existing mechanics tests pass; the Deal mechanic and the Deal step write the same setup. | S |

Order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 10 → 11, then 9 after `/ui-design`. Steps 1 to 8 are enough for High Card, Pig and Crazy Eights through the gate, if items 2, 5 and 6 of the brief are in.

After each step, a cold walkthrough by a cheap agent from a blank game, as the brief asks.

---

## 6. Open questions for the owner

1. **Typed arithmetic?** It decides S8 (14 cases) and simplifies S2. **Recommend:** allow a number box that takes `Score × 2 + 1`, with names completed from the same menu as everything else. Nothing structural is typed.
2. **Hedgerows' tile edges (14 cases).** Rotation, edge matching and a board that grows by itself are the only shapes with no block. **Recommend:** rebuild Hedgerows without edge matching, or drop it from the 20, rather than add engine words for one game.
3. **Brownout's power plans (9 cases).** **Recommend:** change the example so the player picks which generators to run ("Several things"), with an allowed-if that checks fuel. This removes the bitmask calculations instead of building blocks for them.
4. **How a pick reads in a step.** **Recommend:** its bare name as a chip ("Move **Card** to Discard pile"), not "the chosen card". This is the one place where shorter is also clearer.
5. **Deal as a mechanic and as a step.** Both will exist after step 8, writing the same thing. **Recommend:** keep only the step (in Game start) once High Card and Crazy Eights pass the gate, and delete the Deal mechanic.

---

## 7. What I did and did not check

**Done:**
- Read the brief, the walkthrough, the named files and the guide; skimmed the engine spec.
- Ran `scripts/dumpSummaries.ts`: 663 rule parts, 157 "worked out by hand".
- Wrote two read-only scratch scripts (in the session scratchpad, not the repo):
  - one prints the 157 with source text and functions;
  - one walks every example script and buckets steps.
- The shape for each of the 157 was assigned by hand, by reading. The full list with shapes was kept in the scratchpad (`classified.txt`); it is not in the repo.

**Not checked:**
- Nothing was built or clicked. Every "after" menu is a design, not a screenshot.
- The "before" texts for menus 7 and 8 come from reading the code, not from the screen.
- Whether the server keeps a rule tree (not text) in a pick's `from` through save and reload. The type allows it (`engine/types.ts:205`, spec §1.4); step 3's check covers it.
- Whether a "New place…" commit and the slot change land as one undo step. Probably two. Acceptable, but not tested.
- The line estimate in 4.2.
- That every S7 board block reads well enough in words. Only the patterns were checked against the engine's function list.
- What the 157 miss beyond each rule's first step: the brief's caveat stands. The real number of typed parts is higher.
- Screen readers and other browsers, as before.
