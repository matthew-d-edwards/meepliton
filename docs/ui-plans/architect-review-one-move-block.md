# Workshop review, 2dee53c..HEAD

**Verdict:** The merge is real for `move`, `win` and the effect row. It is not finished for effects, turn, ends and refill. Production code (no tests, JSON or CSS) is +1637/-1548, so **+89 net**. The plan expected about -385 for moves and -210 for ends and winners. Seven generator defects below should block the merge.

**How I checked:** Probe definitions built through `addBlock` / `changeSettings` / `offered` + `settle`, then run with `gamecheck` built from the current engine source. "Ran" means I saw the failure. "Read" means code only. The existing vitest run (`blocks/` + `builtGames`) passes 142/142, so none of this is covered. I did not run the C# tests or a browser. `W/` is the Workshop folder.

## Must fix

1. **Changing "From" on a move's card writes an invalid game (ran).**
   - Make a deck to discard move (`which: top`), then set From to Hand on the card.
   - `which` stays `top`, and the card asks `which` only when not held (`move.ts:281`), so it cannot be corrected there.
   - The log still says `str(card.suit)` (`reach.ts:61,73`) with no `card` param. Engine: `Unknown name 'card'`.
   - Fix in `readMove`: a held place with value columns forces `choose`. `which: all` has the same log problem (read).

2. **Wild + names ignores the other settings (ran for `also`, read for the rest).** The second action (`reach.ts:98-106`) hard-codes `T` and `require: []`.
   - With `also`, it reuses `drag.to: 'to'` without that param. The engine rejects the definition.
   - Without `also`, playing the wild skips every effect, cost and refill. The designer's "Only if" is also skipped, because `blockModel.ts:201-203` adds it to the main action only.
   - Build both actions from one function.

3. **`match` tests the wrong place when there are several destinations (ran, generated text).** `matchTest` always reads `last(m.to)` (`move.ts:123`). Hand to discard, or to `kept`, with "match suit" refuses a card going to `kept` because of the discard pile. Prefix the test with `to != <place> or`, as limits and costs already do.

4. **A new round only works for shared places (ran).** `goingBack` skips boards and players' own places (`end.ts:154`), and `newRound` never clears `done` or restores `order` (`end.ts:192`). If nobody can act after the reset, the rule fires again at once.

   | Game | Result |
   |---|---|
   | Workers to the player's own Field, "ends after 4" | Rounds 2, 3 and 4 pass in one move, then the game ends |
   | Pawn on a track | Same |
   | Workers + a "Pass" button (finished for this round) | Same, because `order` is empty |
   | Any of these with the round number blank | Last move refused: "standing rules fired more than 50 times" |

   - The blank number is the default. "Choose the winner later" stays enabled with it (`AfterAll.tsx:131`).
   - Fix: send home from every place and board, reset `done` and `order`, and end the game if nobody can act after a reset.

5. **A roll absorbed into a track move keeps its turn pass (ran).** `besideRoll` drops only a top-level `current =` (`moveAsk.ts:71`), not one inside an `if`.
   - A die with "if it shows 1, their turn ends", then a pawn moved by the roll: the turn passes but `pawnRolled` stays true.
   - Log: "Player 2 rolls 1. Player 1 moves a pawn to space 4." The next player moves on someone else's roll.
   - Also, `without()` (`moveAsk.ts:73,156`) deletes the action but leaves the press block. The move's Roll then takes the freed id `roll`, so `ownerOf('roll')` returns `press` and it shows "Edited by hand". **Removing that press block deletes the move's Roll.**
   - Fix: absorb the block, not its statements. Remove the press block and carry over its `fx`, `shows` and `stop` settings.

6. **"When empty: Pass" is wrong in three cases (ran).** `reach.ts:81` drops the "not empty" test when the move ends the turn.
   - `upto` gives a number from 1 to 0, and `choose` has no candidates. Both dead-end instead of passing.
   - `top` with an effect ("draw, Score +1") pays out from an empty deck forever: a 6-card deck reached score 20 in 39 actions.
   - Fix: require pieces whenever the move has `fx`, `upto` or `choose`, and write the pass as its own action, as `reachTrack` does (`reach.ts:174`).

7. **Costs can overspend (ran).**
   - Two rows of Wood -2 on one place write `>= 2` twice, not `>= 4`.
   - "If it shows 1: Wood -2" is never checked (`press.ts:69` reads only `to === ''`), though the card shows "only with at least 2 Wood" ticked (`BlockCard.tsx:78`).
   - Without a minimum on the value it goes negative. With a minimum the action is a rule error, so the player is stuck on that roll.
   - Fix: sum costs per value and place. In an "if" row, clamp the cost or do not offer the tick.

**Lower-risk defects (should fix):**
- A place limit checks only `count < max` before moving, so `all` or `upto` can overfill it (`reach.ts:85`; the old single-place rule has the same gap).
- `onlyStuck` reads only the first move out of the hand (`move.ts:108`) and ignores its costs and other destinations.

## 1. Is `move` one block?

**Mostly yes.** There is one kind, one `generateMove`, and three reach functions. The place case branches on scope and settings only. Painted squares staying separate in `reach.ts` is right. The rule "no kind branches outside `reach.ts`" is broken here:

| Where | Branch |
|---|---|
| `move.ts:155-164` | `seedMove`: painted, then track, then places |
| `move.ts:183-211, 257-274` | `trackLine`, `trackQuestions`, painted questions |
| `move.ts:310` | Picks the reach. This is the one legitimate switch |
| `move.ts:324, 326-330` | `line`, and `start` for painted |
| `move.ts:105` | `isPlay`, used by `fill.ts:84`, `AfterAll.tsx:51,86`, `problemWords.ts:397,420` |
| `problemWords.ts:399` | `isTake` |
| `moveAsk.ts:48, 58, 135-149, 157-166, 183, 196-211` | `trackOffer` and track-only paths |
| `OfferPrompt.tsx:54-56, 66` | `along` |
| `RulesSection.tsx:128`, `VerbBlock.tsx:22, 37-45` | Track; painted |
| `objectMenu.ts:951-990` | `asked`, `theirs`, `along`, "Play a": four builders for one offer |

`MoveSet` is also one flat bag in which track and painted fields always exist (`move.ts:39-45`). **Fix:** each reach exports `{ applies, seed, questions, line, reach }`, and `move.ts` picks one.

## 2. One effect model?

- **Shared:** row shape, `fxOf`, words (`fx.ts`) and the row component (`BlockCard.tsx:54`).
- **Copied:**
  - Two writers: text in `fx.ts:23`, steps in `press.ts:54-57`.
  - Two question builders: `move.ts:255`, `press.ts:25-26`.
  - The cost rule `min - n` in four places: `reach.ts:60`, `press.ts:69`, `moveAsk.ts:82`, `BlockCard.tsx:78`.
  - Row wording twice: `fx.ts:18`, `BlockCard.tsx:56`.
- **Conditions are not shared.** "If it shows N" exists only on `press`, encoded as `to: 'if'`. `Fx.to` therefore means a place on moves and a branch on buttons.
- **"Turn ends | goes on" has three forms:** `endsTurn` yes/no on the card (`move.ts:243`), a `turn` choice in the prompt (`move.ts:244`), and `turn: ends|on|done` plus `stop` on press (`press.ts:15-17, 24, 30-31`). A move cannot say "finished for this round".

## 3. Should consolidate, ranked (net lines are estimates)

1. **One `effects.ts`** holding the row, `when` (always / arrives at / shows), one writer, one summed cost test, one question and one turn answer (`ends|on|done`). Fixes 7 and helps 5. **-60 to -80**
2. **Ends as one trigger table.** `end.ts` still has nine kinds, each with its own start/controls/generate, so plan section 6 was only done for `empty`. Fold `done` + `keep` into "finished", and `all` + the loose "reaches the last space" rule (`objectMenu.ts:835`) into "gathered". `beforeFull` becomes an order field. **-70 to -100**
3. **Split "new round" from "nobody can act".** Today it is `again`, `back`, `count` and `rounds` on an end block (`end.ts:169-195`), which is why "After N rounds" needs special code in `objectMenu.ts:865-869` and `AfterAll.tsx:101-119`. Make a `round` block (when, what resets, counter), and let "after round N" be an ordinary "value reaches" end. About **-20**, and fixes 4
4. **Per-reach descriptor** (section 1), plus one offer builder in `objectMenu`. **-50 to -70**
5. **Refill as `mech.keep` with `when: 'leaves'`.** `addRefill` (`startWith.ts:46`) writes a rule no block owns, so it has no card and no Remove, and `refillFor` finds it by regex. About **-15**
6. **One block card.** `VerbBlock.tsx:52-56` and `GameEnd.tsx:28-32` wire the same handlers. **-15**
7. **One owner for place limits.** A multi-destination move writes its own test, and `scopeLimits` leaves dead `contains([], action)` rules behind (all three in `fields.json`). About **-10**
8. **Delete `Question.where`** (`types.ts:12`): nothing sets or reads it. **-2**

**Tied to a specific game or name:**
- An existing "Round" value is found by its label (`end.ts:181`). Rename it and a second counter appears.
- Roles are guessed from ids such as `/hand/`, `/score|point/` and `/won|taken/` (`winner.ts:73,95`, `fill.ts:27,51`, `keep.ts:27`, `move.ts:149`). Fine as prefilled defaults, but `fill.ts:51` does it while generating.
- 21 and 17 (`makeModel.ts:38`) are editable defaults. Fine.

**`mech.fill`:** keep it separate; it does not end the game. Its "highest of" and "who gets it" parts should later use the shared effect row.

## 5. Showing refused destinations with a reason

`LegalActions.Enumerate` already computes the refusal and discards it (`LegalActions.cs:214`). Smallest change:

- **Engine:** at that line, keep `Refusal.Message` in a second list when every parameter is a `pick`. Skip it in `CanAct` and for bots, cap it at `MaxLegalActions`, and do not mark `legalActionsCut` for it.
- **View:** add `refusedActions?: { type, label, params, paramLabels, reason }[]`, written only when non-empty and only for the viewer. An absent key keeps existing views unchanged.
- **Must go with it:**
  - Pass it through `HiddenIds.Mask`, as `Projection.cs:79` does for `legalActions`.
  - Leave out `Path` and `RuleId`: they expose the definition.
  - Filter hidden moves in `freeMove.ts:30`.
- **Leak check:** a refused `Apply` already returns the same message, but a passive list makes probing free. Add a test with a `require` that reads a hidden card.
- **Client:** `inputs.ts` stays on `legalActions`. Only the picker shows these, using `aria-disabled` (still focusable) with the reason as its description.
- **Not `ActionExplainer`:** it gives one reason per action, not per destination.
- **Size:** about 40 lines of C#, 10 of spec (section 3 projection and 13.7), 5 of TypeScript types, plus picker UI.

**Wrong citation:** `canAct` is in 13.5. It is cited as 13.7 in `LegalActions.cs:136`, `CanActTests.cs:8` and `end.ts:163`.

## 6. Test gaps that matter

- `moveShapes.test.ts` has **no row for `also`, `fx`, limits, or changing From/To on an existing move**. That covers defects 1, 2, 3 and 6.
- No shape file for `press` or for ends. `fields` is the only new-round game and `dice` the only press game. Pin press (cost, if-row, `done`, `stop`), each end, and new round × {board, own place, done, blank number}.
- No test for a roll absorbed into a track move (`rollAlso`).
- `MoveShapesTests.cs` stops when there are no legal moves (`if (legal.Count == 0) break`), so dead ends pass. It should fail unless the row is marked as able to run out.
- Add one invariant test: no two blocks own the same id.

## Fine as is

- One `win` block and one `winAnswers` list; `end.empty`; `promote` and `reveal` kept separate.
- Effects run before the turn passes, and the "after round N" end runs before `newRound`. Both orders are correct.
- Pinned games now compare instead of overwriting.
- The platform/game boundary is untouched.

**Suggested order:** defects 1-3 and 6 (small, in `move.ts` and `reach.ts`), then consolidation 1 (fixes 7, sets up 5), then consolidation 3 (fixes 4). Add the shape rows first.
