# Value builder: the blocks behind "worked out by hand"

> **History.** It names files that no longer exist (`blocks/mech/deal.ts`, `sentence/defaults.ts`). The code is the source of truth.

**Date:** 2026-12-21
**Status:** Design only. No product code changed.
**Covers:** step 9 of [rules-menus-naming-plan.md](rules-menus-naming-plan.md) §5 (its §3 shapes), item 7 of [rules-ui-fix-brief.md](rules-ui-fix-brief.md), and the Three in a Row blocker of [rules-ui-walkthrough-2-findings.md](rules-ui-walkthrough-2-findings.md) (§2 B13, §3 problem 3).

Paths are under `apps/frontend/src/platform/designer/workshop/` unless they start with a repo-root folder. Line numbers are as of commit `c1383fa`.

**Owner decisions applied:** typed arithmetic in number boxes (arithmetic only); no blocks for Hedgerows edge matching or rotation; no blocks for Brownout bitmask plans; a pick reads as its bare name; the Deal mechanic is deleted once the Deal step passes the gate. **Standing rules applied:** no typed rule text, the designer's own names in menus, terse UI, no "⋯", and the fewest blocks possible, each writing a fixed pattern of **existing** engine words.

**No engine or format change is needed.** Every pattern below uses only functions in `src/Meepliton.Engine/Language/Functions*.cs` (checked against the `new("…")` list): `count, first, last, at, indexOf, flatten, distinct, take, range, filter, map, any, all, sum, linked, ray, directions, links, linksBetween, space, reachable, put, random`, plus the `cond` and `binary`/`unary` nodes (spec §1.2).

---

## 0. What the code has today, and the one idea

- The step-1 to step-8 work is in. `BUILDERS` (`sentence/slotTypes.ts:537-563`) is the one table of ways to work something out. `TypedMenu` (`sentence/Slots.tsx:101`) is the one menu. A pick's source is a `ListSlot` (`sentence/Cards.tsx:316-337`). The "Space is empty / has a piece / has one of yours" tests are in (`sentence/ast.ts:19-37`, `sentence/defaults.ts:259-270`, commit `5b18e4e`).
- **The reader already knows the board words.** `sentence/words.ts:598-637` reads `spaces`, `linked`, `go`, `ray`, `reachable`, `directions`. Cases fall to "worked out by hand" (`words.ts:17`) because a part runs past 18 words or 5 levels (`words.ts:21-22`, `fit` at `:314-319`), not because a word is unknown.
- **The builder does not know them.** Each builder has its own hand-written branch in `FormulaSlot` (`sentence/Formula.tsx:196-451`) and `ListSlot` (`:594-642`). Adding a block today means adding a branch, a `makers` entry (`:125-146`), a `classify` case (`:62-107`) and a reader in `words.ts`. That is why blocks were added one at a time.

**The one idea:** a block is a row of one table, `PATTERNS`, in a new `sentence/patterns.ts`. Each row has the words, the typed blanks, a `write` that builds a fixed AST from existing words, and a `read` that finds the blanks in an AST or says no. One component, `PatternSlot`, draws any row as words with blanks. `words.ts` reads any row with the same `read`, so the editor and the summary cannot disagree. A new block is a row, not new code paths.

```ts
// sentence/patterns.ts
export interface Blank { key: string; as: 'value' | 'list' | 'test' | 'dir' | 'col' | 'board' | 'player'; want?: SlotType; /** test blanks: the list whose items the test sees */ over?: string }
export interface Pattern {
  id: string                       // also its BUILDERS id
  words: string                    // the menu entry
  gives: SlotType                  // what kind of value it is (typeOf)
  wants: SlotType[]                // which slots offer it (as Builder.wants)
  steps?: true                     // only in steps (uses random)
  say: (string | { blank: string })[]   // the sentence, in order
  blanks: Blank[]
  write: (b: Record<string, Arg>, env: Env) => Expr
  read: (n: unknown) => Record<string, Arg> | null   // structural, ignores ids and lambda parameter names
  start: (env: Env, cur: Expr) => Record<string, Arg>
}
```

Readers compare with `keyOf` (`ast.ts:59`, ids stripped) and take a lambda's parameter from the AST, never by name. So a rule written as text in an example ("`not (count(s) == 0)`"), parsed by the server, reads the same as one made in the menus, as long as the shape matches. Writers always write the canonical shape.

---

## 1. The block set

Twelve new blocks (B1-B12), three named compositions of them (C1-C3), and one existing test made general (B0). Three old rows are removed (section 5). Blocks are numbered in build order of need, not importance.

For each: **Menu words** · **Blanks** (menu each uses) · **Reads as** · **Writes** · **Read back** · **Replaces** (game: rule).

Blank menus: *value* = `FormulaSlot` with the blank's type, so the full typed menu of section 1.2 of the naming plan; *list* = `ListSlot`; *test* = `CondLines` with the item bound (`bindElem`, `slotTypes.ts:310`); *dir* = direction chips (`ValueChips`, `Slots.tsx:59`) from the board's directions; *col* = column chips/menu from the piece columns of the list's items (`knownProps`, `env.ts:210`); *board* = boards (`boardChoices`, `env.ts:470`); *player* = `PickSlot expect="player"` (`Formula.tsx:688`).

Direction chips say **up, down, left, right, up-left, up-right, down-left, down-right** for a grid (`n s w e nw ne sw se`, from `GRID_DIRS`, `designer/boardGen.ts:37`; row 0 is the top); other boards show their own link kinds, spaced. Stored as `lit("n")` etc.

### B0. Has one of ⟨player⟩'s (exists; made general)

- **Menu:** in every test menu, for every space in reach: a space pick, the item of a "for each"/"only those that" over spaces, a walk's space. Today only space picks (`defaults.ts:259-270`).
- **Blanks:** space (*value*, space), player (*player*; default `me`, or the bound player inside "any player").
- **Reads as:** "Space has one of yours" / "that space has one of that player's".
- **Writes:** `count(S) > 0 && last(S).owner == P` (generalises `hasOneOfYours`, `ast.ts:22`).
- **Read back:** `readHasOneOf` returns `{space, who}` (generalises `ast.ts:23-31`). `readEmptiness` (`ast.ts:33`) also accepts `!(count(S) == 0)` and `count(S) != 0`, the forms the examples use. `andList` (`ast.ts:100`) does **not** split a pattern node, so `CondLines` (`Steps.tsx:259`) shows it as one line, not two.
- **Replaces:** Checkers `mine` = `map(filter(spaces(grid), s → s has one of p's), s → last(s))`; the line test inside C2.

### B1. Depends on…

- **Menu:** Work out → "depends on…" in number, text, list and any slots. **Replaces two rows**: "by player count" and "if…then…otherwise" (`slotTypes.ts:541`, `:545`).
- **Blanks:** rows. Two forms, chosen by what is stored:
  - *Same subject:* "depends on ⟨subject: value⟩", then one row per case: ⟨value chips of the subject⟩ → ⟨answer: value⟩, then "otherwise → ⟨answer⟩". The subject "number of players" gives row labels "2 players", "3 players", "4+ players" (today's `Formula.tsx:272-288`).
  - *Tests:* one row per case: "when ⟨test⟩ → ⟨answer⟩", then "otherwise → ⟨answer⟩".
  - "+ row" adds a case; ✕ on a row removes it; one row left is plain "if…then…otherwise".
- **Reads as:** ≤ 3 rows: "♠ when Suit is spades, ♥ when Suit is hearts, otherwise ♣". More: "depends on Suit (4 answers)" / "one of 5 answers". One row: today's "A if T, otherwise E" (`words.ts:341-344`).
- **Writes:** `T1 ? A1 : (T2 ? A2 : … : E)`; same-subject rows write `Ti = (X == vi)`. By player count is the subject `count(players)` (as `writeByCount`, `slotTypes.ts:395`).
- **Read back:** walk the `cond` chain; if every `if` is `==` with the same `keyOf(left)`, same-subject form, else tests form.
- **Replaces:** Crazy Eights `suitSymbol` (`s == "spades" ? "♠" : …`); Brownout `target` (`count(players) == 2 ? 9 : …`); Euchre `power` (five tests); Checkers `dirs`; Dominoes `endsFor`.

### B2. A random one of…

- **Menu:** Work out → "a random one of…", **steps only** (spec §1.8: `random` is not allowed in `require`, `from`, `view` or calculations). Needs a new `Env.inSteps` flag, set where step lists render (`Steps.tsx`).
- **Blanks:** list (*list*). **Reads as:** "a random one of all players". **Writes:** `at(L, random(0, count(L) - 1))`. **Read back:** `at(L1, random(0, count(L2) - 1))` with `keyOf(L1) == keyOf(L2)`.
- **Replaces** `RANDOM_PLAYER` (`env.ts:283`, `:365`, `:507`), which today is offered in every slot, including ones where the engine refuses `random`. Cases: Euchre `setup` (`dealer = at(players, random(0, 3))`); Tidepools `setup` (a random empty space for each rock).

### B3. The different ⟨column⟩s in…

- **Menu:** Work out → "the different…" in list slots. **Blanks:** column (*col*), list (*list*).
- **Reads as:** "the different flavours in Stall". Under "how many are in…" it reads "how many different flavours in Stall".
- **Writes:** `distinct(map(L, x => x.col))`. **Read back:** `distinct(map(L, λ))` whose body is `get(param, col)`.
- **Replaces:** Honeycomb `deliver only if 0` (`count(distinct(map(load, j => j.item))) == 1`); Night Market `teaPoints`; Honeycomb `sell` pick source.

### B4. ⟨list⟩ together with ⟨list⟩

- **Menu:** Work out → "together with…" in list slots. **Blanks:** two (*list* or *value*; a single thing is wrapped as a one-item list).
- **Reads as:** "Boss together with Crew". **Writes:** `flatten([A, B])`, a single thing as `[x]`. **Read back:** `flatten` of a two-item list.
- **Replaces:** Lemonade Row `bossOf` (`flatten([p.office, p.stall])`), `idle` and `anyIdle`; Fenlight `ratio` (`flatten([[4], …])`).

### B5. The spaces next to…

- **Menu:** Spaces / Work out → "the spaces next to…". **Blanks:** space (*value*, space); optional link kind (*dir*), added by a "along…" chip only when the board has more than one kind of link.
- **Reads as:** "the spaces next to Spot" / "… along corner links". **Writes:** `linked(S)` / `linked(S, kind)`. **Read back:** `linked` with 1 or 2 arguments.
- **Replaces:** Tidepools `stingPoints`, `place only if 2`; Hedgerows `frontier`; Fenlight `victimsAt`, `worth`.

### B6. The spaces in a line from… going…

- **Menu:** Spaces / Work out → "the spaces in a line from…". **Blanks:** space (*value*, space), direction (*dir*).
- **Reads as:** "the spaces in a line from that space going down". **Writes:** `ray(S, D)`. **Read back:** `ray` with a space and a direction literal (or any value).
- It shares `PatternSlot` with today's "the space reached from…" (`go`, `Formula.tsx:350-354`), which becomes a row too.
- **Replaces:** Four in a Row landing (as rewritten in step 4: "every space in a line from that space going down has a disc"); Reversi `flipsOf` (inside B10).

### B7. Every direction of…

- **Menu:** Lists / Work out → "every direction of…". **Blanks:** board (*board*). **Reads as:** "every direction of Board". **Writes:** `directions(B)`. **Read back:** `directions` with one board.
- **Replaces:** Reversi `canPlace` (`any(dirs(), k => …)`); the inner loop of C2.

### B8. Links: every link of… / the links between… and…

- **Menu:** Work out → "every link of…", "the links between…". (Today's "the links touching…" row, `slotTypes.ts:528`, is the third row of the same family.)
- **Blanks:** board (*board*); or two spaces (*value*, space). **Reads as:** "every link of Land", "the links between A and B". **Writes:** `links(B)`, `linksBetween(A, B)`.
- **Replaces:** Ridge Lines `routesFor` (`filter(links(land), …)`), `twinBlocked`; Cut-and-Carry `dredge` pick source.

### B9. The space at row…, column…

- **Menu:** Spaces / Work out → "the space at row…". **Blanks:** board (*board*), row, column (*value*, number; typed arithmetic allowed).
- **Counts from 1**, like the space labels the board already shows ("row 1, column 1", `boardGen.ts:97`). **Writes** `space(B, R - 1, C - 1)`, folding literals (row 3 is stored `2`). **Reads** both `space(B, 2, …)` and `space(B, X - 1, …)` back as row 3 / row X. A space found by name (`space(B, id)`, one argument after the board) reads "the space named ⟨id⟩ of B".
- **Replaces:** Four in a Row `drop` and `landingRow` if the column pick is kept (step 4 recommends not); Hedgerows `setup`; Ridge Lines `goalDone` (`space(land, g.a)`, by name).

### B10. How many in a row from… going… that…

- **Menu:** Count → "how many in a row from…" in number slots. **Blanks:** space (*value*), direction (*dir*), test (*test* over the line's spaces).
- **Reads as:** "how many in a row from Space going right have one of theirs".
- **Writes:** `indexOf(flatten([map(ray(S, D), x => T ? 1 : 0), [0]]), 0)` (the trailing `[0]` avoids `indexOf`'s −1; `Functions.cs:35`).
- **Read back:** that exact nesting with one lambda.
- **Replaces:** Reversi `flipsOf`; Four in a Row `run` (which C2 replaces in the rebuilt game).

### B11. The spaces reachable from… through…

- **Menu:** Spaces / Work out → "the spaces reachable from…". **Blanks:** space (*value*); then either "through spaces that ⟨test⟩" or "along links that ⟨test⟩" (one chip switches).
- **Reads as:** "the spaces reachable from Spot through spaces that have one of yours". **Writes:** `reachable(S, null, x => T)` or `reachable(S, l => T, null)`. **Read back:** `reachable` with exactly one lambda.
- **Replaces:** Tidepools `colonySize` (`count(reachable(s, null, n => mine(n, p)))`); Ridge Lines `goalDone`.

### B12. ⟨n⟩ of ⟨kind⟩

- **Menu:** in amounts slots (`moveAmounts`, `stepWants`, `slotTypes.ts:292`). **Blanks:** n (*value*, number), kind (*col* chips of the amount kinds, `amountKinds`, `picks.ts`).
- **Reads as:** "3 reed". **Writes:** `put(map(), K, N)`. **Read back:** `put(map(), lit, X)`.
- **Replaces:** Fenlight `swap` effect, `harvest` routine. Only Fenlight needs it; it is built last.

### Compositions (rows of `PATTERNS` whose `write` only calls other rows' writers)

**C1. One of each ⟨column⟩ in…** (list slots, pick sources). Reads "one of each kind in Your supply". Writes `map(B3(L, col), k => first(filter(L, y => y.col == k)))`. Read back: that shape with the same `L` twice. Replaces Tidepools `place` pick, Honeycomb `takeHive` pick, Lemonade Row `oneOfEach` (after a rewrite to this shape).

**C2. ⟨player⟩ has ⟨n⟩ in a line on ⟨board⟩** (test menus when a board exists and a piece set is per player; a game-end tile, section 4).

- Writes: `any(spaces(B), s => B0(s, P) && any(B7(B), d => count(take(B6(s, d), N - 1), x => B0(x, P)) == N - 1))`. `N - 1` is folded when N is a number.
- How it nests, block by block: any of [every space of B] where [that space has one of P's] and [any of [every direction of B] where [how many of [the first N−1 of [the spaces in a line from that space going d]] that [have one of P's]] is N−1].
- Read back: that tree. If the designer opens it and changes an inner part so it no longer matches, it shows as the nested blocks it is made of.
- Replaces Four in a Row `makesFour`; the Three in a Row win (walkthrough 2, B13).
- Engine cost, estimated, not measured: on 7×6 with 21 discs a player it is about 20,000 interpreter steps for both players, against `MaxSteps` 100,000 (`PublicTypes.cs:77`).

**C3. ⟨board⟩ is full** (test menus when a board exists; a game-end tile). Reads "Board is full". Writes `all(spaces(B), s => count(s) > 0)`. Replaces Four in a Row `boardFull`; the Three in a Row draw (walkthrough 2, B14).

---

## 2. Typed arithmetic in number boxes

**Where:** every `FormulaSlot` whose node is a number (`Formula.tsx:247-251`, today `Stepper` + small ▾), and every arithmetic node whose leaves can all be typed (today the two-slot view with a native operator select, `Formula.tsx:196-213`). Block settings outside sentences (board rows, `Stepper` in `boardEdit/BoardEditor.tsx:135`) are unchanged.

**What can be typed:** whole numbers; `+`; `-` or `−`; `*`, `×` or a lone `x` between two terms; `/` or `÷`; `(` `)`; a leading minus; and **names**. Nothing else. A name is the label of any entry the slot's own menu offers under Picks, Steps above, Inputs, Players' values, Values or Calculations with no inputs, i.e. `thingEntries(env, 'number')` plus `calcEntries` with zero params (`slotTypes.ts:581`, `:664`). Matching ignores case and treats `'` and `’` alike. The longest label that fits at the caret wins, so "Card's value" beats "Card".

**Name completion:** while the caret is inside a word, the same `TypedList` (`Slots.tsx:132`) opens under the box, filtered by `matchItems` (`slotTypes.ts:692`) on that word, with the same headings and `· detail`. ↓ and Enter, or a click, replace the word with the label. Esc closes the list and keeps the typing.

**Saving:** on Enter or blur only, not on a pause (unlike `DraftInput`, `Slots.tsx:39`), so half-typed text never shows an error. Text is parsed by a small precedence parser in a new `sentence/arith.ts`: × ÷ before + −, left to right, brackets. It writes `binary` nodes (`+ - * /`), `unary -`, numbers, and the menu entry's `node` for each name. No server round trip: the parser can only produce arithmetic, so nothing structural can be typed.

**How it shows when saved:** `printArith(node, env)` gives back the text, e.g. "Your score × 2 + 1". It uses the entry labels, × and ÷, and brackets only where precedence needs them. The −/+ buttons show only while the box holds a plain number. If any leaf is not a name (a "how many…" block, a `%`, a `cond`), `printArith` gives `null`, and the node keeps today's nested view of blocks. That view's native select (`Formula.tsx:202-208`, with its "(keep only the first part)" options) becomes a `TypedMenu` of the five `ARITH_OPS` (`slotTypes.ts:531`). The duplicate `ARITH` at `Steps.tsx:71` is deleted.

**Errors** (shown under the box, `aria-live="polite"`; the box keeps the draft; the saved value does not change):

| Typed | Says |
|---|---|
| `Scroe + 1` | Nothing called "Scroe". |
| `Suit to match + 1` | "Suit to match" is not a number. |
| `2.5` | Whole numbers only. |
| `(Score + 1` | A bracket is not closed. |
| `Score ×` | Something is missing after ×. |
| `Score ÷ 0` | Can't divide by 0. |
| `Score > 2`, `"a"`, `max(…)` | Only numbers, names and + − × ÷ ( ) can go here. |

`/` is floor division in the engine (spec §1.7). The box does not warn about it. That is a choice to check with the owner, not something verified.

---

## 3. Coverage

**Base:** the 157 classified parts (`classified.txt` in the session scratchpad, plan §3). Today's re-run of `scripts/dumpSummaries.ts` gives **155** (Fenlight 25, Tidepools 11, Honeycomb 11, Magpie 2), because the examples are being edited now. Removed by owner decisions: **14** Hedgerows tile-edge parts (all its S9, including the `open` growth routine) plus `tileLabel`, which reads `face`, and **9** Brownout bitmask parts. That leaves **133** in scope.

**By what covers them.** Each part is counted once, under the block it most depends on. A part needing B1 and typed arithmetic counts under B1.

| Covered by | Parts | Games |
|---|---|---|
| Blocks that exist today, once the reader shows them (section 6 step 12) | 40 | all but 4IR, Reversi |
| B1 depends on | 33 | 12 games |
| Typed arithmetic | 17 | C&C 3, Lemonade 3, Night Market 3, Brownout 2, Fenlight 2, Tidepools 2, Honeycomb 1, Magpie 1 |
| B5 spaces next to | 8 | Fenlight 2, Hedgerows 3, Tidepools 3 |
| B3 different ⟨col⟩s | 4 | Honeycomb 2, Night Market 1, Tidepools 1 |
| B4 together with | 4 | Lemonade 3, Fenlight 1 |
| B8 links | 3 | Ridge Lines 2, Cut-and-Carry 1 |
| B9 space at | 3 | Four in a Row 2, Hedgerows 1 |
| C1 one of each | 3 | Honeycomb, Lemonade, Tidepools |
| B2 random one of | 2 | Euchre, Tidepools |
| B10 how many in a row | 2 | Four in a Row, Reversi |
| B11 reachable | 2 | Ridge Lines, Tidepools |
| B12 n of kind | 2 | Fenlight |
| B0, B7, C2 | 1 each | Checkers; Reversi; Four in a Row |
| **Covered** | **126 of 133 (95%)** | |
| Covered after an example rewrite | 3 | see below |
| **Not covered** | **4** | see below |

Brownout's 8 and Hedgerows' 6 remaining parts are counted as they are today. Both games are being rewritten by another agent, so their numbers will move.

**Rewrite the example (then covered):**

1. **Cut-and-Carry `cubes`** (`flatten(map(spaces(map), s => allOn(last(s))))`): use "every piece on Board" (`k:boardPieces`, exists).
2. **Fenlight `plankSpots`:** rewrite as "only those [links touching a corner you reach] that are empty", using B8 and existing words. Drop the `distinct(flatten(…))`.
3. **Honeycomb `fromPlayer`:** use "the players in turn order" (`order`, exists, `slotTypes.ts:83`).

Also recommended: **Four in a Row** picks the landing **space**, not a column (step 4). That needs no B9 and no 0-or-1 counting. The player clicks the cell.

**Not covered:**

1. **Fenlight `upperFirst`** (capitalises a word): **accept and delete.** It is cosmetic; write the names capitalised in the data.
2. **Honeycomb `costFor`** (`modified("cost", …)`) and
3. **Honeycomb `points`** (`ask(b, "bonus")`): both read rules that live on pieces (spec §15.2), which have no UI at all. **Recommend a rewrite:** a plain cost and bonus column, then B1 and typed arithmetic cover both. The alternative is a design for piece rules in the UI, which is a separate piece of work, not a value block.
4. **Ridge Lines `trailOf`** (`longestTrail`): **recommend a rewrite** that drops the longest-route bonus. The spec already marks `longestTrail` as superseded (§12.2). The alternative is one more row, "the longest trail through…".

**Caveats:**

- The 40 "exist today" parts were judged by reading, not by building each one.
- The 157 counts only the first step of each part (brief caveat), so later steps hide more.

---

## 4. Game-end tiles that are only blocks

**"In a line"** and **"Board full"** are added to the "Ends when" row (`blocks/GameEnd.tsx:70-87`). They are not `BlockKind`s with their own settings and `generate` (as `blocks/mech/end.ts:25-90` are). A click adds one ordinary standing rule built from the same writers:

- **In a line:** `{ on: 'always', if: any(players, p => C2(p, 3, B)), do: [var lined = filter(players, p => C2(p, 3, B)); log(first(lined).name + " has 3 in a line."); endGame(lined)] }`. This is the same three-step shape `endHand` writes (`end.ts:45-49`), as AST. It is inserted **before** any Board full rule, so a last move that both fills the board and makes a line is a win. That relies on standing rules being checked in order and on the loop stopping once the game is over (`Runtime/EvaluationCycle.cs:236-239`); the order itself is not verified.
- **Board full:** `{ on: 'always', if: C3(B), do: [log("Board is full."); endGame([])] }`, added last.
- Neither follows the Winner tile: a line wins for whoever made it; a full board is a draw. The tiles are greyed with the existing need note (`tileFix.ts`) until there is a board and, for In a line, a piece set each player has.
- **Changing N or the board** is done in the rule's own sentence: the rule card shows "It becomes true that any player has [3] in a line on [Board]", and N is a typed number box.
- **Lit, open and untick** reuse the hand-made path (`GameEnd.tsx:28-38`). `handMade.ts` gets two more tiles, `'end.line' | 'end.full'`, recognised with C2's and C3's `read` on `r.if` when it is AST (`handMade.ts:71-87`). The tile's note reads "3 in a line on Board" and "Open the rule". A text-stored rule from a hand-written example is not recognised; it says nothing, as today.
- The tile buttons are the same markup as the `kindsIn('end')` buttons. Move that markup into one local `Tile` function and use it for both lists.

Section 6 step 13 offers converting the four existing end tiles the same way, which deletes `end.ts` (92 lines). `handMade.ts:56-58` already recognises three of their shapes.

---

## 5. Shared code: what changes, merges and goes

| File | Change |
|---|---|
| `sentence/patterns.ts` **new** | `Pattern`, `PATTERNS` (B1-B12, C1-C3, and today's `go`), `readPattern(n)`, `writePattern(id, blanks, env)`. Also takes in the named patterns that exist: `dealFromTop`, `readTop`, `isNothing`/`isSomething`/`readEmptiness`, `hasOneOfYours` (`ast.ts:17-42`), and `readDeal`/`writeDeal`/`readDraw`/`writeDraw` (`sentence/presets.ts`, **deleted**, 35 lines). |
| `sentence/arith.ts` **new** | `parseArith(text, env)`, `printArith(node, env)` (section 2). |
| `sentence/slotTypes.ts` | `BUILDERS` (`:537-563`) gains one row per pattern, made from `PATTERNS` (words, wants, group). Removed: `byCount` and `cond` rows, `CORE` entries for them (`:567`), and `ByCount`/`readByCount`/`writeByCount`/`makeByCount` (`:371-406`, 35 lines, now B1's same-subject form). `typeOf` (`:127`) asks `readPattern` first for the type a pattern gives. **Merge** the three "what does this list hold" functions into `elemKindOf` (`:54-78`): `picks.ts:34-60` `itemsOf` and `words.ts:113-133` `elemKind` call it. |
| `sentence/picks.ts` | `itemsOf` becomes a call to `elemKindOf`. This **fixes a bug**: `filter(spaces(grid), …)` as a pick source is typed as pieces today (`picks.ts:46-49` returns `'piece'` for any call not in `SPACE_FNS`), so a pick of "only the empty spaces" loses its space tests. |
| `sentence/Formula.tsx` | New `PatternSlot` draws any row. `classify` (`:62`) and `classifyList` (`:488`) return `'pattern'` when `readPattern` matches. `makers` (`:125`) builds pattern rows from `Pattern.start`. Removed: the `byCount` and `cond` branches (`:272-299`, replaced by `DependsSlot`, which is the one block with rows, not fixed blanks); the `go` branch (`:350-354`, now a row); the arithmetic native select (`:202-208`). `CondInline` (`:469-482`, with its "change the kind of test" select) is replaced by a compact `CondLines` everywhere a test sits inside a value (count with a test, filter, any/all), so "only those that…" can hold two tests joined by "and". |
| `sentence/Slots.tsx` | `NumberBox` (section 2) next to `Stepper`. |
| `sentence/Steps.tsx` | `renderCond` (`:77`) checks `readPattern` for a test first (B0, C2, C3). Delete `ARITH` (`:71`). New starters "Any of a list…", "Every one of a list…", "None of a list…" write `any`/`all` and `!any` over the first list in reach, so the quantifier view (`:132-151`) can be reached from a blank rule. |
| `sentence/defaults.ts` | `subjectStarters`' space half (`:240-256`) and `spacePickStarters` (`:259-270`) merge into one `spaceStarters(env)` over every space name in reach (space picks, `placeVars`, walk subjects). C2 and C3 starters appear when a board exists. |
| `sentence/env.ts` | Delete `RANDOM_PLAYER` (`:283-285`, `:365`, `:507`); B2 replaces it. Add `inSteps?: boolean` to `Env`. |
| `sentence/words.ts` | `say` (`:328`) tries `readPattern` first and fills the row's `say` with the blanks' words. Delete the deal/draw/emptiness/own special cases (`:443-460`), now rows. Step 12 replaces the `HAND` result of `fit` (`:314-319`) with the outer block's words and inner parts elided ("only the spaces of Land that pass 2 tests"). |
| `blocks/GameEnd.tsx`, `blocks/handMade.ts` | Section 4. |
| `blocks/mech/deal.ts`, its registry line (`mech/index.ts`) | **Deleted** once Crazy Eights passes the gate with the Deal step (owner decision 5). |

**Expected net (rough, from line counts, not a measured diff):**

- **Steps 1-12:** about +560 product lines (`patterns.ts` ≈200, `arith.ts` ≈120, `PatternSlot` + `DependsSlot` + `NumberBox` ≈170, tiles ≈40, starters and flags ≈30) against about −260 (byCount helpers 35, presets 35, cond/byCount/go/arith branches 70, `CondInline` 15, special readers in `words.ts` 25, duplicate list-kind functions 40, `RANDOM_PLAYER` 5, deal mechanic 29). **Net ≈ +300.**
- **Step 13** moves the remaining bespoke branches of `FormulaSlot`/`ListSlot` (`go`, `distance`, `at`, `indexOf`, `join`, `unary`, `by`, `min`/`max`, `take`/`drop`, `range`, `sortBy`: about 200 lines at `Formula.tsx:325-450`, `:626-640`) to rows. It also turns the end tiles into rule tiles (−90). **After step 13, net ≈ 0 to −50.**

---

## 6. Build steps (for a Sonnet agent)

**Every browser check:**

- Starts at **Designer → New game → Blank**, on the local stack (skill `local-playtest`).
- Uses no typed rule text, no JSON tab and no Fine-tune. Names, numbers and typed arithmetic are allowed.
- Ends with a game **played in two browsers to "Game over"**, where the step says so.
- Is followed by a cold walkthrough by a cheap agent, as the brief asks.

Each step is its own commit, and `npx vitest run` passes before it.

**1. Patterns foundation (M).**
- **Files:** `sentence/patterns.ts` (new), `sentence/ast.ts`, `sentence/presets.ts` (delete), `sentence/slotTypes.ts`, `sentence/picks.ts`, `sentence/words.ts`, `sentence/Formula.tsx` (`PatternSlot`; `CondInline` → `CondLines`), `sentence/Steps.tsx`, `sentence/defaults.ts`.
- **Build:** `PATTERNS` with only the moved patterns (deal, draw, top, emptiness, B0) and `go`. Merge the list-kind functions (this fixes the `itemsOf` bug). Generalise B0 and `spaceStarters`. Make `andList` atomic for patterns.
- **Tests:** `patterns.test.ts`: `read(write(b)) == b` for each row; each row also reads the server-printed text form (fixtures from the examples' text through `parseText` stubs). `picks.test.ts`: `filter(spaces(g), …)` is spaces. `spacePick.test.ts`: a filter's item offers "is empty" and "has one of yours". Existing deal/draw tests still pass.
- **Browser:**
  1. Blank → Board 3×3.
  2. Pieces "marks", each player, 5, in "Supply".
  3. Play → Add move → Add a pick "Space", From → Spaces: Every space of Board → Work out "only those that…" → **that space is empty**.
  4. Allowed if → "Space has one of yours" shows as one line.
  5. Save, reload: the pick reads "Space from the spaces of Board that are empty".

**2. Line blocks: B6, B7, and the any/every/none starters (S).**
- **Files:** `patterns.ts`, `slotTypes.ts` (rows), `Steps.tsx`, `defaults.ts`, direction chips in `PatternSlot`.
- **Tests:** B6/B7 round trip. Direction chips for a grid with and without diagonals. `typeOf(ray(…))` is `list:space`.
- **Browser:** in step 1's game, Allowed if → "Every one of a list…" → list "the spaces in a line from Space going **down**" → where "that space has a mark". Reload reads the same.

**3. C2, C3 and the two game-end tiles → Three in a Row (M).** *Unlocks Three in a Row.*
- **Files:** `patterns.ts`, `blocks/GameEnd.tsx`, `blocks/handMade.ts`, `tileFix.ts`, `sentence/defaults.ts`.
- **Tests:** C2/C3 round trip. `handMade` lights `end.line`/`end.full` for the AST rules and unticks them. A unit run on the TS engine mirror if one exists, else a `tools/gamecheck` run on the saved definition (see step check).
- **Browser:**
  1. Steps 1-2's game, board 3×3 **with diagonals**.
  2. Move "Place a mark": pick Space (empty spaces), step **Put … on a space**. It must read "Move the top mark of Your supply to Space". If it adds a "Piece" pick from Table, as in walkthrough 2 B9, fix that here. Pass the turn after each move.
  3. Game end → **In a line** (reads "any player has 3 in a line on Board") and **Board full**. Winner: Whoever ends it.
  4. Play now, two browsers:
     - **Game 1:** X takes a diagonal; "Game over", X wins.
     - **Game 2:** fill the board with no line; "Board is full", no winner.
  5. `tools/gamecheck` on the saved definition reports no dead ends.

**4. Four in a Row from blank (S).** *Unlocks Four in a Row.*
- **Code:** none expected; fix what the walkthrough hits.
- **Browser:**
  1. Board 7×6 with diagonals; discs, each player, 21.
  2. Move "Drop a disc": pick Space from "only those that [that space is empty] and [every space in a line from that space going down has a disc]".
  3. Put on the space; pass the turn.
  4. In a line, N = **4**. Board full.
  5. Play to a win, then to a draw if practical. Record the steps a full check takes, if the stack shows them.
- **Note** for whoever owns the examples: rewrite `four-in-a-row.json` to this shape (space pick, C2, C3). This deletes `run`, `makesFour`, `landingRow`, `columnOpen`.

**5. Typed arithmetic (M).** *Unlocks Pig.*
- **Files:** `sentence/arith.ts` (new), `sentence/Slots.tsx` (`NumberBox`), `sentence/Formula.tsx` (`num` case, arithmetic branch), `sentence/Steps.tsx` (delete `ARITH`).
- **Tests:** `arith.test.ts`:
  - precedence and brackets;
  - `x`/`×`/`*` and `-`/`−`;
  - unary minus;
  - longest-label match with apostrophes;
  - every error row of section 2;
  - `printArith(parseArith(t))` round trip;
  - a node with `%` or a block leaf prints `null`.
- **Browser:**
  1. Blank → values Score and Turn total (each player).
  2. Move Roll: Roll a die; if roll is 1, set Turn total to 0 and pass; otherwise add roll to Turn total.
  3. Move Hold: add **typed** "Turn total" to Your score, set Turn total 0, pass.
  4. Ends when Score reaches 20; Winner Most of Score.
  5. Also type "Scroe" once: the error shows and the value stays.
  6. Play to "Game over". Pig is built **fully from blank**.

**6. B1 Depends on; delete the Deal mechanic (M).** *Unlocks Crazy Eights.*
- **Files:** `patterns.ts`, `Formula.tsx` (`DependsSlot`), `slotTypes.ts` (remove the byCount and cond rows), `words.ts`, `blocks/mech/deal.ts` (delete) + `mech/index.ts` + `mech.test.ts`.
- **Tests:** same-subject and test forms round trip. `count(players)` rows read "2 players". Existing by-count fixtures still read the same.
- **Browser:** Crazy Eights fully from blank:
  1. 52-card preset; Draw pile, Discard pile, Hand.
  2. Game start: Shuffle, **Deal** 5 (the step), move the top card to Discard pile, set Suit to match.
  3. Play a card, Allowed if "Card's rank is 8 or Card's suit is Suit to match or Card's rank is the top card of Discard pile's rank".
  4. Draw a card, Allowed if "No card in Your hand where …".
  5. A calculation "Suit symbol" built with **Depends on** Suit (♠ ♥ ♦ ♣), used in a log message.
  6. Ends when Hand empty.
  7. Play to the end.
  8. Then delete the Deal mechanic.

**7. Checkers from blank (M, may run long).** *Unlocks Checkers.*
- **Code:** what surfaces.
- **Expected to need:**
  - B0 with a player ("that space has one of p's");
  - B1 for directions (king → all four, else by owner);
  - nested "the space reached from …";
  - calculations with inputs (exist);
  - "only those that…" pick sources.
- **Browser:** build steps and jumps with capture, crown on the far row, and win when the opponent has no pieces. Play to a finish.

**8. List blocks B2, B3, B4, C1 (M).** *Unlocks Euchre `setup`, Night Market, Honeycomb picks, Lemonade Row, Tidepools picks.*
- **Files:** `patterns.ts`, `env.ts` (delete `RANDOM_PLAYER`, add `inSteps`), `Steps.tsx` (set `inSteps`).
- **Tests:** round trips. B2 is not offered in an Allowed if or a pick source.
- **Browser:**
  1. A move with pick source "one of each kind in Your supply" (two kinds of piece) offers one of each.
  2. Game start "Remember Dealer = a random one of all players" (B2).

**9. Board blocks B5, B8, B9, B11 (M).** *Unlocks Tidepools, Ridge Lines, Cut-and-Carry, Hedgerows rest.*
- **Tests:** round trips. B9 counts from 1 (row 3 stores 2, `X - 1` reads X).
- **Browser:**
  1. 5×5 grid. A calculation "Group size" of a space s = how many in [the spaces reachable from s through spaces that have one of yours].
  2. A score using "the spaces next to Space".
  3. Try it shows the value change as discs are placed.

**10. B10 how many in a row (S).** *Unlocks Reversi.*
- **Browser:** Reversi's "flips going d" = how many in a row from Space going d that have one of the opponent's.

**11. B12 n of kind (S).** *Unlocks Fenlight `swap`/`harvest`.*

**12. Words for long parts (S).**
- **Files:** `words.ts` (`fit`).
- Re-run `npx vite-node scripts/dumpSummaries.ts <out>` in `apps/frontend`. **Target: ≤ 7** "worked out by hand" across the examples in scope; list any that remain.

**13. Reduction (M).**
- Move the remaining bespoke `FormulaSlot`/`ListSlot` branches to `PATTERNS` rows (section 5).
- Turn the four end tiles into rule tiles; delete `blocks/mech/end.ts` and their `BlockKind` plumbing.
- **Check:** all frontend tests pass, and step 3's game still builds and plays.

**Order:** 1 → 2 → 3 → 4 → 5 → 6 → 7, then 8-13. Steps 8-11 are independent of each other.

---

## 7. What I did not verify

- **Nothing was built or clicked.** Every sentence and menu here is a design.
- **The coverage numbers are my judgement.** I assigned one block per part by reading the source text. The 157 base and the 155 re-run come from `dumpSummaries.ts`, which counts only the first step of each part.
- **The 40 "exists today" parts** were not each built through the screens.
- **Engine behaviour:**
  - That standing rules are checked in order, so In a line beats Board full on the same move.
  - The step cost of C2 on 7×6 (estimated ≈20,000 of 100,000).
  - That `flatten` accepts `[[x], L]` (spec §11.3 says lists of lists; a single item is always wrapped).
  - That `count(null)` would error, which is why step 4 uses "every space in a line going down" rather than "the space below".
- **Grid directions:** that `n` is "up" on the screen (I read `boardGen.ts:97`, which puts row 0 at the top, but not the direction table itself).
- **Whether `/` floor division needs a warning** in the number box.
- **Whether the "Put a piece on a space" preset** still adds a stray pick (walkthrough 2 B9).
- **Whether `CondLines`, used inside a value, fits the layout** where `CondInline` was. A `/ui-design` pass on `PatternSlot`, `DependsSlot` and `NumberBox` is still wanted, as plan step 9 asked.
- **The net line estimates** in section 5.
- **What the Hedgerows and Brownout rewrites** leave behind (counted as today).
- **Screen readers, mobile layout, other browsers.**
