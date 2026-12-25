# Architect review: the game builder after three passes

Scope: `028c0b9..c08fa9c`. Read-only review. Paths: `studio/` is `apps/frontend/src/platform/designer/studio/`, `model/` is `studio/model/`, `Engine/` is `src/Meepliton.Engine/`.

**Verdict: not ready to call finished.** The engine work is sound and I found no leak of a hidden card id. The editor model has silent wrong-game bugs: it lets things be deleted that rules still use, and one control always shows the wrong setting. The three causes behind most findings are: two resolvers for "whose is this", "the first board" used as a default, and option conditions stored as text in one place and read as a tree in another.

How to read the evidence: **[ran]** I ran it (the model bundled into a scratch script, and `tools/gamecheck` on the result); **[read]** found by reading only.

Checks run: vitest on `src/platform/designer` and `src/games/custom`, 575 passed; `dotnet test src/Meepliton.Tests --filter Studio`, 116 passed. All stored pins round-trip, with no Advanced (`raw`) lines.

## Must fix

1. **Things used only through another player can be deleted, re-scoped or renamed under the rule.** [ran]
   - Where: `model/objects.ts:647` (`readAs`), used by `walk` (l.621), then `refersTo`, `uses`, `remove`, `setPlace`, `renameValue`.
   - Cause: for "X's Gold", `readAs` sets the root to `'?'` unless the form has a `set`. `refersTo` accepts player properties and places only when the root is `'@'`.
   - It fails for every player form tried: `partner`, `next`, `most`, `owner` all give `uses(gold) = []`.
   - Scenario A: open `pairs.json`, delete place Pile. It is allowed. The first Give then fails: "Players have no property 'pile'". Changing Pile to "one for everyone" does the same.
   - Scenario B: "Set my partner's Mood to Calm", then rename the word Calm to Still. The list says Still, the rule still sets "Calm".
   - Fix: root is `'@'` whenever the inner form `gives === 'player'`. Better: make `walk` use `whatIs` from `words.ts`, so there is one resolver (reduction step 2).

2. **"Only when" always shows "always" after a setting is chosen.** [ran for the model, read for the screen]
   - Where: `designer/options.ts:62` (`writeWhen`) writes text (`"option.long"`); `options.ts:38` (`readWhen`) returns `custom` for any text. `studio/Settings.tsx:79` maps `custom` to the empty key, whose label is "always". Same for piece rows, `studio/Properties.tsx:150`.
   - Nothing repairs it: `useDefinitionEditor.ts` never uses the server's `normalized`, and `DefinitionService.ApplyContent` stores the text as sent. It stays wrong after a reload.
   - Scenario: add setting Long; on place Pile choose "only when Long is on". The box returns to "always", but Pile is missing from every game with Long off. With a number setting, the "at least" number box (shown only for `atLeast`) never appears, so the limit cannot be changed from the setting's usual value.
   - Fix: `writeWhen` returns the tree that `readWhen` reads (`ast.ts` has the builders). Re-pin `trail.json`, which holds the text form. Add the round trip as a test.

3. **Settings can be removed or reworded while in use.** [ran]
   - Where: `model/settings.ts:34` (`optionUses`) looks at methods, rules, rulesets, setup, pieces, places and boards, but not `def.vars` (worked-out game and player values) or `def.phases`. `settings.ts:17` (`setOption`) changes choice words with no check at all.
   - Scenario A: worked-out player value Bonus says "If Long is on, give 5" (the dropdown offers this). Delete Long: allowed, and Bonus still reads `option.long`.
   - Scenario B: Length is "Short, Long"; a method is "only when Length is Long"; retype the words as "Short, Lengthy". The method can never be in the game and nothing says so: `gamecheck` on Hop changed this way reported no error and games ended after 0 moves.
   - Fix: treat an option as one more target of `walk` / `uses`, and give its words `renameValue` / `removeValue` like any list property. Delete `optionUses` and its regular expression.

4. **Partners are wrong at 5, 6, 7 and 8 players.** [ran for the model, read for the engine]
   - Where: `model/objects.ts:949` (`setPlayers`) only raises the lowest count to 4. `model/forms.ts:174` reads a partner as `first(teammates(p))`. Teams are seat modulo 2 (`Engine/Runtime/StateJson.cs:59`).
   - Scenario: teams on, players 4 to 6 (accepted). With 6, player 5's partner is player 1, but player 1's partner is player 3; "Give to my partner" goes one way only. With 5, the sides are 3 against 2 and players 5 and 1 sit side by side on one team. The control says "partners sit opposite" (`studio/ObjectPanel.tsx:264`).
   - Fix: while "partners sit opposite" is chosen, fix the count at exactly 4. If larger teams are wanted, offer "my team" as a set of players instead of one partner.

5. **With boards of two shapes, distance and direction choices use the first board's shape.** [ran]
   - Where: `model/reach.ts:428` (`fresh`), `reach.ts:438` (`formChoices`), `model/words.ts:128` and `:136-138` (`whatIs`: the board a piece's kind *starts* on, else `boards[0]`).
   - Scenario A: map first, square board second, Pawn on the square board. "The space between…" and "the space … steps from…" are not offered at all.
   - Scenario B: square first, hex second. "The steps between…" on the hex board writes `gridSteps`, while the ready-made entry beside it writes `distance`. Two choices with nearly the same words give different answers.
   - Scenario C [read]: a piece that starts in a hand is treated as standing on `boards[0]`, whatever board it was moved to.
   - Fix: take the shape from the board of the slot's own places (`boardOf`). If it is not known, offer a form when any board supports it, and choose the function when the first place is picked. For a piece, use the method's "from" place before its start place.

6. **"The biggest group of" and "joined to" count squares that touch only at a corner, and it cannot be turned off.** [ran for group; read for joined]
   - Where: `model/objects.ts:967` (`generated`) makes every square board with `diagonals: true`; `model/forms.ts:149` (`group`) and the `joined` relation use every link.
   - Scenario: a 2 by 2 board, player 1 holds only (0,0) and (1,1). "The biggest group of" gives 2. Most area games mean 1. Spread, the proof game for groups, counts this way too. "Next to" does have "straight / diagonally"; these two do not.
   - Fix: reuse the existing `Ways` part ("straight" / "any way") on `group` and `joined`, and default to straight on square boards. Do not add a second board type.

7. **CI never runs the frontend tests.** [read]
   - Where: `.github/workflows/deploy.yml:90-93`: `npm ci`, then `npm run build`. It is the only workflow.
   - Scenario: a change to `forms.ts` breaks the round trip of every pinned game; CI is green and it deploys. The 575 tests protect nothing unless someone runs them by hand.
   - Fix: add `npm test --workspace apps/frontend` before the build. They take about 40 seconds.

## Should fix

**Correctness**

8. **A place or space property that remembers a kind is not a use of that kind.** `model/objects.ts:782` looks only at `def.vars`. Deleting Card leaves `boards[].vars[].kind: "card"`. The engine accepts it silently. [ran] Fix: include `things(def)`' vars, as `walk` already does at l.638.
9. **Leaving out a place that rules mention breaks the game with a raw message.** Hop with its place Box "only when Long is on" gives `actions[1].effect: Unknown name 'box'` with Long off. [ran] The Studio should name the rules at the moment "only when" is chosen, using `uses`.
10. **`rows()` / `cols()` are wrong on a grown board.** `Engine/Model/Boards.cs:199` (`Extent`) is the largest index plus one; rows -2 to 1 give 2, not 4. [read] Use largest minus smallest plus one.
11. **`moveAmounts` onto a growing board does not grow it.** `Engine/Language/Commands.Amounts.cs`, the closing `it.State.Move(id, to)` loop, has no `BoardGrowth.Around`; the other commands do (`Commands.cs:28, 33, 77`). [read] Put growth in one place that every move goes through. Update spec 39.2.
12. **Growth brings back cells that were taken out.** `Engine/Model/BoardEdits.cs:57` treats a cell removed with `removeSpace`, or switched `off`, as missing. [read] A burnt or blocked cell reappears when a neighbour is filled. Spec 39.2 says nothing; decide and write it down.
13. **Growth stops silently at 400 spaces.** A long tile game quietly loses legal positions. Report it in `gamecheck`, as `longestTrail` cuts already are.
14. **"Sides that turn" makes unsound assumptions.** `model/objects.ts:566`: any property with the id `turned` is taken as the turn count, whatever its type, and is forced to 0-3 and hidden. [read]

**Hidden information**

15. **Refusal reasons are decided on the full state.** `Engine/Runtime/LegalActions.cs:222-230` and `:314-317`. "Refuse if the next player's hand holds a 7" shows on the viewer's own cards, before any try, whether it does. The spec permits it (13.7), and the message text is the designer's, but the Studio gives no warning. Add a problem line when a Refuse or a "where" reads a value or place its actor cannot see.
16. **A hidden growing board shows where its pieces are.** `Engine/Runtime/Projection.cs:399` writes every space; new cells appear around each piece. A board "only they see" already shows public counts per space, so occupied spaces are visible anyway. Say so in the option's words, or hide per-space counts for that choice.
17. **"On the table" off does not hold a value back.** `Projection.cs:381` (`WriteValues`, for pieces, places, spaces and links) filters by who may see, not by `Show`; game and player values do filter (l.54, 62). Any client can read the value. Skip values with `Show` off, or state in the spec that the flag is only display.

**Contract and docs**

18. TypeScript and the projection agree on the fields I compared (board `key` and `owner`, link `key`, `grows`, `refusedActions`). No mismatch found.
19. Stale paths to `designer/workshop/`: `CLAUDE.md:38`, `docs/requirements.md:1300`, `docs/specs/object-model-review.md:6`.
20. `docs/specs/object-model.md:5` says each addition is "used by two unrelated games". Counted over the pins, that is untrue for: partner (Pairs), chain and link picks (Lines), turning sides and growing (Spread), named events (Relay), painted steps (Gem Dash).

**Drift and duplication**

21. **Unused HTTP routes** in `src/Meepliton.Api/Endpoints/DesignerEndpoints.cs`: `/catalog` (l.20), `/parse` (l.49), `/format` (l.55), `/simulate` (l.61). The frontend calls none. Delete the routes; keep the services the MCP tools use. `DesignerEndpointTests`, `DesignerAccessTests`, `DesignerVariantTests`, `McpAuthTests` and `McpLimitsAndAuditTests` mention these routes and need changing.
22. **Asset list / upload / replace** routes (l.97 on) and members have no caller in the frontend. So a designer cannot add an image through the UI. This is a missing feature, not dead code, and it blocks "make each game look real". Decide: build the UI or remove the routes.
23. **Dead frontend code left by the Workshop:** `useTry.ts` `swapLast`, `letTimePass`, `load`, `saved`, `saveKey` and `readSaved`; all of `freeMove.ts` (nothing makes a `free__` move now) and its test; `useDefinitionEditor.validateNow`. About 100 lines, outside the Studio count.
24. **Neighbour logic exists twice in the engine:** `BoardGenerators.Grid()` / `Hex()` and `BoardGenerators.Around`; the hex layout also repeats in `Relaid`. Let the first two call `Around`.
25. **Special path for one game: `painted` steps** (Gem Dash only). It has its own relation, reader, writer, wording, slot type and picker. The other relations and the `Ways` part cover ordinary moves.
26. **Two ways to run lines from elsewhere:** Run a ruleset (6 games) and Raise a named event (Relay only).
27. **Forms no pinned game uses:** `lowest`, `same`, `*`, `only-most`, `fewest`, `only-fewest`, `prev`, `owner`, `bottom`, `only-highest`, `one-lowest`, `only-lowest`, `placeOf`, `back`. As table rows they are cheap; the "only" variants double four rows and could be one checkbox slot.

## Reduction plan

Now about 6,600 lines (model 4,283; screens, kit and CSS about 2,320). Savings are my estimates from reading, not measured. Each step deletes what it replaces in the same commit; steps 1 to 5 should leave the pins byte-identical.

| # | Step | Saves |
|---|---|---|
| 1 | Move `studio/writer.ts` to a test folder. Only `writer.test.ts` and `mechanisms.test.ts` import it. This is accounting, not simplification. | 157 |
| 2 | **One resolver.** `whatIs` in `words.ts` answers "player, piece of kind, or space of board" for any expression. Delete `rootOf`, `readAs`, `seen`, `held` in `walk`; fold in `named`, `heldAt`, `kindOfRoot`, `kindOfPiece`, `spaceRoot`, `propFor`. Fixes 1 and 5. | 150 |
| 3 | **One pick.** One command `setAsk(method, name, change)` replaces `setPick`, `addAsk`, `removeAsk`, `setList`, `setFrom`, `setExactly` (`objects.ts:1040-1146`); `toOf`, `targetOf`, `fromOf`, `pickOf` become one reader. `Asks.tsx` then draws one kind of row. | 230 |
| 4 | **One slot function.** `moveWhats`, `takenParts`, `moveWheres`, `showTo`, `setTargets`, `endWinners`, `playerValues`, `spaceValues` (`reach.ts:445-860`, `1086`) become "options for a slot of type T" from `reach()` plus `formChoices`. | 280 |
| 5 | **Properties in one shape.** Typed columns and `vars` differ only in storage. Give both one `get/put` pair, so `addProperty`, `updateProperty`, `withValues` and `remove` lose their second branch. | 110 |
| 6 | **Settings as targets** (Must fix 3): delete `optionUses`, `removeOption`, `rulesOf`; "only when" uses the ordinary condition editor limited to settings, replacing `WhenPick`'s key strings and the `WhenChoice` forms. | 70 |
| 7 | **Places and boards in one path:** `addPlace`, `setPlace`, `startIn`, `sync`'s board pass, `BoardFacts` / `PlaceFacts`. | 100 |
| 8 | **Remove `painted` steps;** rewrite Gem Dash's move with "next to" or "steps". Deletes `StepGrid`, `step`, `sayStep`, the `grid` slot, `rowsIn`, `unguarded`, and the `painted` cases. Merge `GridPicture` and `BoardPicture`. | 170 |
| 9 | **Remove Raise and named events;** Relay uses Run. Deletes `NameEvent`, the list at `ObjectPanel.tsx:204`, `raiseTargets`, and the listener wiring in `events.ts`. | 130 |
| 10 | **Remove `addSides` and `Sides`** (`objects.ts:555-585`, `ObjectPanel.tsx:334-360`). One engine value, "the side facing …" for a turned piece, serves tiles and hexes; Spread is re-pinned. | 60 |
| 11 | **Winners become forms:** "most" and "fewest" in `writeWinners` / `parseWinners` are set filters. "Only" becomes one checkbox slot. | 60 |
| 12 | **CSS and panel tidy** once 3 to 9 land: unused `st-` classes, `Section` / `None` helpers. | 60 |
| | **Total** | **about 1,580, giving about 5,020** |

Order matters: step 2 first, because 3, 4 and 6 depend on it and it fixes two Must-fix items. Steps 8 to 10 remove or replace features and need the owner's yes. Without them the result is about 5,380, so the 5,000 target cannot be met by merging alone.

Stop rule: if step 2 or 4 does not remove more than it adds, stop and rethink.

## Test gaps

1. **Delete everything.** For each pinned game, try to remove, re-scope and rename each object, property, word and setting. Every result that is allowed must validate and play 2 games. A cheap version of this found Must fix 1 at once, and it covers 3 and 8.
2. **Every form inside "'s property".** For each form that gives a player, piece or place, assert `uses` finds the property read off it.
3. **"Only when" round trip** (`readWhen(writeWhen(x))` equals x), and one screen test that the box shows what was chosen. `designer/options.ts` has no test file.
4. **Two boards of different shape** in one game, in both orders.
5. **Partners** at each allowed count: my partner's partner is me.
6. **Groups touching at a corner** on a square board.
7. **Growing boards:** negative rows with `rows()` / `cols()`, a removed cell beside a new piece, `moveAmounts`, the 400-space limit, and one board per player.
8. **Hidden information in `StudioMechanismsTests`:** it covers zones only, with 3 players. Add a board only its owner sees, owner-only space and link values, and `refusedActions` seen from another seat.
9. **Settings off and on:** each pinned game with settings should be validated and played for every toggle value.

## Unverified

- Longest chain cost. I suspected it could exceed the 100,000-step limit. On Lines enlarged to 31 and 49 links, `gamecheck` reported no error, no limit hit and no cut search (2 games per player count). Larger or denser maps, and the time to build each player's view, were not measured.
- Must fix 2 on screen: follows from the code and the model run; I did not open a browser.
- "Joined to" through corners: inferred from the same links that `group` uses.
- Should fix 10 to 14 and 16 are from reading; I ran no game for them.
- Deleting a piece kind that carries a stage's only method (Pairs, Plots, Ring) leaves a stage with no moves, and in Gem Dash and Reach a dead end. Try it shows a "No moves yet" button for the first; I did not check the second on screen.
- The API and integration tests were not run.
- No cold walkthrough was done or checked as part of this review.
