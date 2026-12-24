# Architect review: Studio

## Verdict

1. The base is sound: rules live only in the engine's fields, `write(read(x)) == x` held on 40,000 random scripts, and 32 awkward names gave valid ids.
2. Not ready to build on. Thirteen defects must be fixed first; two make Studio throw, and several store a rule that does something other than its sentence.
3. Reduce before Stage 3. The same slot knowledge is written in four files. About 430 of 3,194 source lines can go, and two of the cuts also fix defects 1 and 4.

**Baseline at d392264, all green:** `tsc --noEmit` 0 errors · `npm test` 1,890 passed in 121 files · `dotnet test` 2,105 passed, 4 skipped, 0 failed.

**How I checked.** "Ran" means I saw the failure, using probe games built through Studio's own model functions in a scratch copy, then run with the real engine. "Read" means code only. I did not use a browser. Paths: `S/` is `apps/frontend/src/platform/designer/studio/`, `E/` is `src/Meepliton.Engine/`.

## Must fix

**1. A Refuse line can end up below another line, and Studio then throws on every render (ran the throw; read the reload).**
- Scenario: a method has two Refuse lines. Press × on the first one's outcome (`S/RulesetEditor.tsx:171`, `unrefuse` in `S/model/lineEdits.ts:46`), then give that If something to do.
- `writeMethod` now meets a Refuse below a normal line and throws (`S/model/lines.ts:252`). `ObjectPanel.tsx:76` stores the draft before it writes, and `shownLines` (`:36`) writes it again while rendering.
- The draft is in sessionStorage, so a reload throws again (`StudioPage.tsx:76`).
- Fix: remove `unrefuse` and `canRefuse`; × on a Refuse deletes the line, and "+ line, Refuse" is the one way in. Also make `written()` put Refuse lines first, so no draft can throw.

**2. Unfinished lines come back wrong after a reload (ran).**
- An empty slot is recognised by identity (`=== HOLE`) in `RulesetEditor.tsx:44, 133, 206, 212, 213, 225, 262, 286, 302, 306, 310, 316`. A draft read from sessionStorage is a new object.
- An empty For each then shows its inner editor, and empty tests and Sets show a Compare or a number box.
- Fix: one `isHole(e)` using `same`, used everywhere.

**3. A list value renamed on one kind rewrites rules about another kind (ran).**
- Item and Coin both have Colour with "Red". Rename Item's to "Crimson": the rule "a Coin arrives here, if its Colour is Red" becomes "is Crimson", which Coin never has.
- `refersTo` (`S/model/objects.ts:409`) matches the property name on any piece unless the root is `this`. For the same reason, delete reports uses that are not real.
- Fix: resolve the root's kind with `kindOfRoot`, which the sentences already use. Always storing the kind (4) makes this exact.

**4. Which kind of piece a rule is about is guessed when it is made, and goes stale (ran).**
- "A piece arrives here, if its Cost > 1" is stored with no kind while only Items can get there. Add a Coin that can move there: every such move fails with `'>' compares two numbers or two texts, not nothing and a number`.
- `kindsIn` (`S/model/events.ts:63-84`) also misses moves of `piece` or `thing`, and loops over `pieces()` or a filtered place. After "For each Coin in Pile, move it to Bin" it says only Items can be in Bin, so Bin is offered as "Item in Bin" with no filter.
- Fix: always write the kind (`piece.kind == …`, `filter(place, …)`), even with one kind. Then `kindsIn`, `moveKind` and `only` can go (Reductions 3).

**5. Changing a list's values breaks rules that copy it (ran for rename; read for add).**
- "Set Last colour to this Item's Colour" is offered only while the values fit (`S/model/reach.ts:273`). Rename Red on Item and every such move fails: `'last' cannot be "Crimson": it must be one of Red, Blue`. `addValue` (`objects.ts:448`) has the same gap.
- Fix: before the change, find the lists it is set into. Refuse with "Still used by", or apply the change to both.

**6. "Is one of" after comparing with another property writes a broken test (ran).**
- "Colour is Last colour", then change "is" to "is one of". `reach.ts:241` reads `.value` from a path, so the line counts as finished and is saved as `contains([null], …)`, which is never true.
- Fix: keep the right side only when `litOf` gives a value; otherwise start with an empty list.

**7. A property named "Value" or "Target", made from a dropdown, picks a different property (ran).**
- "Set, New player property…, Value" gives "Set my Points to …". `Slot` finds the new choice by searching its JSON for `"value"` (`RulesetEditor.tsx:103`), which is also a key of every Set.
- Fix: choose the option that was not in the list before the new thing was made, or compare the last step of its path.

**8. "A turn starts" runs twice for the first player when set-up chooses who starts (ran).**
- Set-up offers "Set the game's current player". That queues a `turn` event, and the `entered` rule added by `addEvent` (`events.ts:280-283`) then runs the same ruleset again.
- Fix in the engine: `StartGame` (`E/Runtime/EvaluationCycle.cs:32`) drops `TurnChanged` events left by set-up. Tried: the full C# suite still passes.

**9. "End the turn" does nothing in the first turn's own event (ran).**
- "A turn starts, if … End the turn" skips a player on every turn except the first. `Starting` stays true until the whole of `StartGame` has run (`EvaluationCycle.cs:51`, `GameState.cs:391`).
- The format reference (13.5) says this on purpose for set-up, but the first turn is not set-up.
- Fix: clear `Starting` when the first stage is entered, and update 13.5. Tried: the suite still passes.

**10. "End the game" inside a ruleset that is Run does not end anything for the caller (ran).**
- Method: Run "Check" (ends the game, current player wins); add 5 to my Points; End the game, nobody wins. Result: nobody wins, and the points are added. The comment at `lines.ts:189` promises otherwise.
- Fix: the first ending keeps its winners (`State.Winners ??= winners`, `E/Runtime/Interpreter.Prompts.cs:28`). Tried: the suite still passes. That does not stop the caller's later changes; to stop those too, end the calling script once the game is over.

**11. "Refuse a piece here when…" refuses methods that are not putting a piece here (ran).**
- "If Starts > 0 move it to Row; if Starts = 0 move it to Bin": Row's refusal also blocks the move to Bin. The guard is only "a method that has a move to Row somewhere" (`events.ts:121`).
- The opposite gap (read): a piece moved here by an event is never refused.
- Fix now: say what it does, listing the methods: "refuse Take when…". The exact meaning needs the `refuse()` command (plan, A).

**12. Studio opens games it did not make, then throws or changes them (ran in the model).**
- `DesignerListPage.tsx:151` offers "Open in Studio" on every editable game that is not an add-on. A script stored as text throws (`lines.ts:293`).
- A game stored as trees opens, and the first synced edit puts every action in the first stage and replaces `view.card` (`objects.ts:190-207`).
- With `builder` missing, a method for Coin is silently changed to take Items (`kindOf`, `objects.ts:62`). That contradicts the plan's "deleting `builder` loses labels, never behaviour".
- Fix: offer Studio only for a game with `builder.studio` or a blank one; the page says so for the rest. Read a method's kind from its stored `from` filter.

**13. Old unfinished lines reappear on a new thing with the same name (ran).**
- Delete the method "Go" while it has an unfinished line, then add "Go": the line is back. `addEvent` guards against this (`ObjectPanel.tsx:92`); methods and rulesets do not.
- Fix: clear the draft in one place, `onRemove` (`StudioPage.tsx:77`), and drop the special case.

### Should fix

- **Auto-send matches by parameter name.** `pickTarget` uses `narrowActions(refused, next)` (`games/custom/useActionPicker.ts:89`), so a refused method whose parameter has another name is missed and the only legal one is sent. Studio always uses `this`, so only other games are affected. Match on the picked target. The rule also adds a click in every custom game, not only Studio's.
- **A draft's references are invisible to `uses()`** (ran). A property named only by an unfinished line can be deleted; finishing the line then writes an unknown name.
- **Any other edit that rewrites the ruleset drops its unfinished lines** (read, `shownLines`), including undo and a value rename.
- **"This card's owner" is nothing when the card is in a shared place** (read). Setting the current player to it leaves nobody's turn. Offer it only for a place each player has.
- **The take-back warning does not know `finishTurn`.** Add it to `TurnEndingCommands` (`E/Validation/Binder.cs:44`).
- **Behaviour is recognised by id prefix:** `event_` (`lines.ts:240`) and `before_<place>_<n>` (`events.ts:127`). It is safe with today's ids. Reduction 2 removes the need.
- **Missing tests:** no StudioGames test has two kinds of piece, which is why 3 and 4 were not found.

### Checked and sound

- **Round trip:** no difference on random scripts, the example scripts or the two built games. Text effects are the exception (12).
- **`stop()`:** correct in nested If, For each, procedures, rules and set-up. A called procedure clears only its own stop.
- **`finishTurn()`:** never stored, so replay is unaffected. It runs after `goto`, yields to `endGame`, and passes once. A question left open does not delay it, as documented. Take-back is cut at the turn change.
- **`pieces()`:** the refused list is worked out as the viewer sees the table, so a hidden piece reads as nothing and refusals naming hidden pieces are dropped. A script that reads hidden pieces ends take-back. Whether an action is legal can still reveal one yes/no about hidden pieces, as with any condition on a hidden place. I read this and did not run a leak test.
- **One-stage `phaseLabel`:** every reader in the table handles the empty text.

## Reductions

Today: 3,194 source lines (1,237 in screens, 1,957 in the model), 151 CSS, 1,296 test. Estimates are net and approximate.

| # | What merges into what | Net lines | Risk | What proves it |
|---|---|---|---|---|
| 1 | **One slot table.** Each verb is a template, such as `Move [what] to [where]`, whose slots say what they offer and where the value goes. It drives the choices (`reach.ts`), the row (`DoSlots`), the sentence (`sayDo`) and "finished" (`ready`). One `put(line, slot, value)` replaces every `apply` closure, `editDo`, `editTest`. | −170 | Medium | Pinned games stay byte-identical; `RulesetEditor.test`; the sentence tests |
| 2 | **One ruleset accessor.** Methods, events, named rulesets, named events and refusals are one thing: a ruleset on an object with a trigger. The same `ref.split('.')` branching is in `linesOf`, `setRuleset`, `rulesetName`, `ownerOf`, `rename`, `remove`, `dropEvent`, `whereIs`, `atFor` and `eventsOf`. Use one table of trigger to `{read, write, remove, words}`. | −80 | Medium | `events.test`, `objects.test`, pinned games |
| 3 | **Always store the kind.** Deletes `kindsIn`, `moveKind`, `only`, `setsIn` and half of `eventChoices`. Fixes 4. | −60 | Low; both pinned games change once. Dropdowns list every kind for every place, so games with several kinds get longer lists | A new two-kind game in `StudioGamesTests` |
| 4 | **One property list.** Piece columns and game/player variables each have their own add, rename, retype, value and delete paths, and two tables on screen. Keep one `Prop` with one update function. | −70 | Medium | `objects.test`, `edits.test` |
| 5 | **One name form.** `KindForm`, `NameForm`, `NameEvent`, `MethodForm`, `PlaceForm` become `NewName` plus optional extras. `PieceTable`'s cell editor becomes `StartInput`. | −45 | Low | `RulesetEditor.test`, one cold walkthrough |
| 6 | **One table for names.** `me`, `current`, `each`, `x`, `piece`, `thing`: type, name and possessive in one place, read by `sayPath`, `reach`, `ofPieces`, `endWinners`. | −35 | Low | The sentence tests |
| 7 | **Drop `WhatRuns`.** Each ruleset already shows its lines, "Nothing runs this" and "Nothing listens". This is an owner decision. | −31 | Low | None needed |
| 8 | **Delete unused code.** Give back (`lines.ts:329-348`) and `readCond` are used only by tests. Also `dropTest`'s last-test branch and `remove`'s set-up branch. | −35 | None | `tsc` |
| 9 | **One way to Refuse.** Removes `canRefuse`, `unrefuse` and `refusable`. Fixes 1. | −15 | Low | A new test for 1 |

- The sum is about −540. Some of it overlaps, and the fixes above add lines. **Realistic target: −430, to about 2,760.**
- Order: 9, 8, 3, 1, 2, then 6, 5, 4. Take 3 before 1, because it removes cases the slot table would otherwise carry.
- There is no back-compat code to remove.

## Model fit

| Departure from `object-model.md` | Decision | Why |
|---|---|---|
| No else | Keep | It is the model: the next line after a Stop. |
| One If may carry several outcomes | Keep | Without it, an outcome that changes what the test reads breaks the next line. |
| Refuse only at the top of a method | Defer | It gives greyed-out cards with reasons for free. Item 11 is the first real need for `refuse()`. |
| Raise runs its listeners at once | Keep | Simple and predictable. Arrive and change events run later; say so in the guide. |
| "The player who did it" is not available in events | Defer | With End the turn waiting for events, the current player is that player. It differs only after a line sets the current player. |
| Changing properties on pieces cannot be created | Defer to Stage 4 | The engine has them and `pieceProps` reads them; only the editor lacks them. |
| Give back is written but unused | Fix now: delete | Bring it back with worked-out properties. |
| Events on a place are guarded by a guessed kind | Fix now | Items 3 and 4. |
| "The place this is in" and its count are not offered on a method | Defer | Spec, "What the dropdowns offer". Needed for boards, so do it in Stage 3. |
| Property types player, piece and place cannot be chosen | Defer | Offer them when a game needs one. |

## Workshop imports

| Studio file | Imports | Also needs |
|---|---|---|
| `StudioPage.tsx:6` | `workshop/useHistory` | – |
| `TryIt.tsx:6-7` | `workshop/previewApi`, `workshop/useTry` | `workshop/try/freeMove`, used by `useTry` |
| `PieceTable.tsx:3` | `workshop/sheet/paste` | – |

- Move those five files (about 470 lines) to `designer/shared/`. When the Workshop goes, `useTry` can lose `swapLast`, `load`, `letTimePass` and the free-move handling, which Studio does not use.
- `useDefinitionEditor` is already outside `workshop/`. It validates after every edit; Studio ignores that result because the preview returns its own.
- The designer shell also imports from the Workshop and blocks its deletion: `DesignerListPage.tsx:1, 9` (`noWheelNumbers`, `problemWords`), `fields.tsx:5, 9` (`IconInsert`, `uniqueId`), `ui.tsx:4` (`WorkshopContext`), `DesignerEditorPage.tsx:4`.
- **Fixtures:** `S/model/lines.test.ts:146` reads `workshop/sentence/fixtures/example-asts.json` and `workshop/__built__/asts.json`. Copy the first into `studio/`, and replace the second with the random-script test.

## Stage 3 and 4 readiness

**Stage 3, boards and dice**
- *A place is always a zone.* `def.zones.find` or `.filter` is repeated across `reach`, `words`, `events`, `objects` and the panel, and `zoneOf` takes the last word of a path. Spaces do not fit. **First:** one `placesOf(def)` that boards can join.
- *A method takes exactly one piece.* `params[0]` named `this` is assumed in `kindOf`, `sync`, `fromOf` and `setFrom`, and `sync` rebuilds the list with only that one, so a second pick would be lost. **First:** make `sync` keep the other parameters.
- *Rolling and "next to" are new verbs and tests.* Today a verb touches five places. With the slot table (Reductions 1) it is one row. Do that before adding any.
- *`sync` rewrites `view.card` on every edit,* so card art and layout chosen by the designer would be overwritten. Write it only when it is missing or was made by Studio.

**Stage 4, worked-out and changing properties**
- *Two property stores* (Reductions 4) would mean building each new property sort twice. Merge them first.
- *`refersTo` works by name.* Once pieces, places and players can share property names, item 3 becomes common. Resolve kinds first.
- *Column types and list values live only in `builder.studio`.* That is fine for fixed properties. Changing ones must use the engine's own `vars` types, not a second copy.
- *Give back* should reuse the If line with one new outcome, not a separate editor.

**Order of work:** fix 1, 2, 6, 7, 12 and 13; Reductions 9, 8 and 3 (with fixes 3 and 4); fix 5; engine fixes 8 to 10; relabel for 11; then Reductions 1 and 2. Run a cold walkthrough, then start Stage 3.
