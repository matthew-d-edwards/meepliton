# Rules on the thing: start a rule from what it moves or changes

**Date:** 2026-12-21 · **Status:** design only. **Adds to:** [rules-picker-design.md](rules-picker-design.md) (§4 build order is replaced by §8 here), [rules-menu-audit.md](rules-menu-audit.md) §5.
Paths are under `apps/frontend/src/platform/designer/workshop/` unless they start with a repo-root folder. Code was read from the working tree on 2026-12-21; `sentence/objectMenu.ts` was being edited at the same time, so re-read it before building.

**Steer (owner):** rules feel cut off from the things they move or change; a separate Rules page is good for editing and seeing the flow, but it is a hard place to start.
**Direction:** start rules on the thing; keep the Rules page for reading the flow and for editing. A thing's lists are a filtered view of `def.actions` + `def.rules`. There is no second store and no second editor.

**Build status (2026-12-22).**
- Done: "Players can… / When… / At start…" lists on a thing's panel (`drawer/ThingRules.tsx`, `drawer/StartList.tsx`); the Rules page as one overview in play order (`sections/RulesSection.tsx`) with thing chips; the Can do tab removed.
- Not done: dragging one place onto another (the "to…" handle); selecting a single square of a grid board on the canvas; board "leaves" and "becomes full" events and the die "is rolled" event; flow arrows between steps on the Rules page; a phone-layout re-check.

---

## 1. Where the lists go and how they look

**One new component:** `drawer/ThingRules.tsx` (`<ThingRules thing={Thing} />`). It replaces `blocks/CanDo.tsx` and `drawer/WhenRow.tsx`.

**Placement.** In `Inspector.tsx`, render `<ThingRules>` between the `<header className="dz-inspector-head">` and the problems block, for `piece`, `place`, `board`, `space` and `value`. It sits above the tabs, so it shows whichever tab is open. Then:
- `PieceTabs` and `PlaceTabs`: remove the `cando` tab. Piece becomes Sheet · Look; place becomes Details · Look.
- `drawer/BoardTabs.tsx`: remove `<WhenRow>` from the board's Details and from `SpaceTabs` Details.
- `drawer/ValueDetails.tsx`: remove `<WhenRow>`.

The block also shows in Rules for a value, because `ValueDetails` renders there too. Put it at the top of `ThingView` in `sections/RulesSection.tsx` for `value` only.

**Look** (the Draw pile in Crazy Eights):
```
┌ Place ─────────────── Draw pile ─ ✕ ┐
│ Players can…                    +   │
│  ▸ Draw a card into your Hand       │
│ When…                           +   │
│  ▸ Draw pile becomes empty: move    │
│    Pile into Draw pile, and 1 more  │
│ ─────────────────────────────────── │
│ Details   Look                      │
```
**Brand-new thing** (no rules yet): two lines, no hint text.
```
│ Players can…                    +   │
│ When…                           +   │
```
**Line text.** A move uses `useActionSummary(def, a).does`, exported from `RuleCard.tsx` (it is file-local today). A rule uses `eventPhrase(def, choiceOf(readEvent(def, r)))` + ": " + `summarise(r.do, envForRule(def, r))`. Cut each line at `SUMMARY_WORDS` (words.ts); the full text goes in the tooltip.
**Clicking a line** opens it in place, under the line, using the same editor Rules uses:
- a move made by a verb block: its `BlockCard` (as `CanDo` does today);
- any other move: `MoveCard`;
- a rule: `RuleUnit`.

The open line has one small `↗` button that runs `ws.select({kind:'action'|'rule', id})`, which jumps to the Rules page. Only one line is open at a time.
**Heavy things (20+ lines):** each list shows its first 6 lines. Below them is one row, "14 more", which opens the rest in place. The order is: lines about this thing alone (only one thing chip), then the rest, A→Z by label. There is no search box here; the Rules page is the place to search.

## 2. Which rules touch a thing

**One function to add:** `touching(def, t: Thing): { moves: ActionDef[]; rules: RuleDef[] }` in `blocks/movesOf.ts`, next to `movesTouching`, which it absorbs.
- **Players can…** = `movesTouching` with `Subject` widened to `Thing`. `aliasesOf` keeps its piece logic. Every other kind returns `[t.id]`, and a space returns `` `${board}@${space}` ``. The function already reads both text and tree effects through `namesIn` + `reachable`.
- **When…** = rules whose trigger is the thing, from `readEvent(def, r)` (`rules/events.ts`):
  - place: `ev.place === id`, or `ev.of === 'count(id)'`;
  - space: `ev.place === 'b@s'`;
  - board: `ev.board === id`, or `ev.prop` is a value of that board's spaces (`spaceProps`);
  - piece: `ev.piece === id`;
  - value: `ev.of === id`, or `ev.of === 'player.'+id`;
  - a declared value of a thing: `ev.of` starts with `id + '.'`.

  Rules triggered by something else but whose `do` names the thing are left out of this list; the Rules-page chips show them (§6).
- **Per-player places:** rules say `me.hand`, `p.hand` or `player.hand`, and `namesIn` gives back `hand`, so one place id covers every seat. Nothing extra is needed.
- **Piece kind vs board:** "Move men on Board" names both, so it shows under both. That is intended: the line is the same rule, seen from either side.
- **Dice:** a die is a piece kind (`Thing.kind 'piece'`). Map it to `ObjKind 'die'` when `dieSets(def)` has its id.
- **Delete:** `whenModel.ts` `rulesOf` (text match through `usesOf`) and `whenTiles`. Keep `stateKeys` and `whenChanges`.

## 3. What each kind offers

**One table, extended:** add `canDoOf(def, obj): CanEntry[]` to `sentence/objectMenu.ts`, beside `eventsOf`. `CanEntry = { id, label, phrase, to?: string, run: C.Cmd }`. Every entry comes from one of two sources:
- **V** is a verb block. Use `kindsIn('verb')` (`blocks/registry.ts`) where `seed()` gives settings. Move `seed` from `CanDo.tsx` to `blocks/mech/verbs.ts` and export it.
- **S** is an `actionsOf(envForAction(def, {id: '$new'}), obj)` row, wrapped into a new move (§4).

"When…" uses `eventsOf` unchanged except for the marked fixes.

| Thing | Players can… | When… (`eventsOf`) |
|---|---|---|
| Shared place (deck, pile) | V Draw (`from`=it) · V Play (`onto`=it) · S Shuffle (`shuffle-`) · S Move the top ⟨noun⟩ to ⟨place⟩ (`top-id-t`) | Arrives · Leaves · Becomes empty |
| Player place (Hand) | V Play (`from`=it) · V Draw (`to`=it) | Arrives · Leaves · **Becomes empty missing** (shared only; Crazy Eights' win needs it) |
| Board | V Move for each piece kind seeded with this board · S Put the top ⟨noun⟩ of ⟨Hand⟩ on a space (`putTop-`, makes a space pick) · S Move your ⟨set⟩ N spaces along (`alongOwn-`, tracks) | Lands on · Lands on ⟨prop⟩ · **Leaves and Becomes full missing** |
| Space | **none**: `actionsOf` has no `space` case. The board's V Move covers it | Lands on · Leaves |
| Piece kind | V Move · V Promote · V Play · V Draw (where `seed` allows). **`actionsOf` has no `piece` case** | Moves. **Move "Played" and "Play only if" out of `eventsOf`:** both make a move (`C.whenPlayed`), not a rule. "Played" becomes V Play; "Play only if" is that move's Allowed if |
| Die (piece kind with sides) | S Roll (`roll-`) | **none**: no "is rolled" event exists (Roll is a `var` step) |
| Value | S Add · Take away · Set to… (`add-`/`sub-`/`set-`); piece values: Set to ⟨pick⟩ · Clear | Changes · Reaches a number |
| Declared value of a piece, place or board | — | Changes › ⟨value⟩ (`whenChanges`, kept) |

**Left out on purpose:** Deal, Lay out and Gather (`deal-`, `layout-`, `gather-`) are Game start or rule steps, not player moves. The `drawMe`/`drawNext` rows and `top-id-me-h` duplicate V Draw. All of these stay in the step menus.
**Not things on the canvas:** players, turn order, stages, the game and moves. The `players`/`me` widgets have no `Thing` (`GridCanvas.thingOf`), and a `button` widget is a move. Rules about these are started on the Rules page with `drawer/RulesAdd.tsx`, which stays as it is.

## 4. What gets made, and where focus goes

| Entry | Made | Prefilled | Left blank |
|---|---|---|---|
| V | `commitBlock(ws, label, d => addBlock(d, kind, {...seed, stage: ws.stageHint}))`, as `CanDo.add` does today | the thing's slot (`from`/`onto`/`to`/`piece`/`board`); the rest from `seed` | the block's unanswered questions; `BlockCard` already marks them |
| S | `C.addAction(d, ws.stageHint)`, then `label` = the entry's verb and `effect = [entry.make()]`. For `newPick` entries, add the pick to `params` first, then `effect = [makeWith(ref(pick))]` | the thing, plus the chip defaults from scope | the other chips, shown as the sentence's normal chips |
| When | `entry.run(d)` (`addEventRule`) | the event and its object | `do: []`; `ScriptCard` shows its "Add step" button |

**Focus: stay on the canvas.** Drop `select` and `focus` from the `CmdResult` (`{...r, select: undefined, focus: undefined}`). The new line opens in place, and focus goes to its first blank (the first unanswered block question, the first chip, or Add step).
Why: the start of the rule stays next to the thing it is about, which is the whole steer. The editor is the same component Rules uses, so no second editor is added, and `↗` is one click to the flow.

**"+" button.** It opens an `ActionMenu` with the thing's entries, at most about 8, in one flat list. It switches to the `Picker` when §8 step 9 lands. The menu has no "⋯" and no nesting, except "Changes ›" when there are 2 or more declared values.

## 5. Drag A→B on the canvas

**Conflict:** in `grid/GridCanvas.tsx`, `begin()` (`onPointerDown` on `WidgetFrame`) moves the widget, and the `HANDLES` resize it. A plain drag from A cannot also mean "rule from A to B".
**Pick: a "to…" handle.** In `grid/WidgetFrame.tsx`, when the widget is selected, not grabbed, and `type` is `zone` or `board`, render one more element: `<span className="dz-gr-link" aria-hidden>→</span>` at the middle of the right edge. Its `onPointerDown` calls `stopPropagation`, then `startTileDrag(e, name, hooks)` from `grid/tileDrag.ts`, which is reused as-is: ghost label, 6 px threshold, and Escape cancels.
- **`onEnd(x, y, true)`:** find `document.elementFromPoint(x, y)?.closest('[data-wid]')`, then map it through `thingOf` to place or board B. If B ≠ A, open the `ActionMenu` at (x, y) with `canDoOf(def, A)` filtered to `entry.to === B`.
  - S rows get `to` from their target, so the matches are `top-A-B` and `putTop-B-A` for a board.
  - V Draw gets `to = B` when A is shared and B is a player place; V Play gets `to = B` when A is a player place and B is shared.
  - So that the filter does not depend on ids, add `to?: string` to `Starter` in `objectMenu.ts` now.
- **Nothing fits:** `announce('Nothing moves from A to B.')`. No menu opens.
- **After a pick:** the same commit and focus as §4, with A selected.
- **Twins:** touch (`startTileDrag` skips touch) and keyboard get a toolbar button "To…" in `WidgetToolbar` (`id: 'to'`, after Edit). It opens the same menu, with one level for B: the other places and boards, by name.
- **Deleted by this:** nothing. It is one handle and one toolbar button.

## 6. Rules page: chips and the way back

- **`thingsIn(def, a | r): Thing[]`** goes in `blocks/movesOf.ts`. It is the inverse of §2, as `namesIn(reachable)` ∩ the ids of zones, components, boards and vars. A rule also adds its `readEvent` object.
- **Chips** sit at most 4 per line, by name; a fifth and later are shown as "+N", which expands in place. They appear:
  - in `RuleCard.tsx` `ActionCard`, after `dz-rcard-name`, only when the card is closed;
  - in `rules/RuleUnit.tsx`, in a header row above `WhenRow`.
- **A chip** is a `<button>` running `ws.select(thing)`. `select` already switches to Board & pieces for piece, place, board and space, opens the drawer, and the canvas follows `ws.selected` (`GridCanvas` effect). The thing's lists (§1) then show the line, open: pass the rule id through `ui` (`rulesExpanded`, which exists).
- **No chips** for rules about no single thing (turn order, end, scoring). That absence is the signal that they live only on this page.
- **Reuse the CSS:** `dz-dr-chip dz-dr-linkchip` from `drawer.css`, which `WhenRow` uses today.

## 7. What this deletes or merges

| Gone | Replaced by |
|---|---|
| `blocks/CanDo.tsx`: tile row, the "Already: … (hand-made) / Replace them / Add alongside" ask, the "Its moves" list | `ThingRules` lists + "+" |
| The `cando` tab in `Inspector.tsx` `PieceTabs` and `PlaceTabs` | the lists above the tabs |
| `drawer/WhenRow.tsx` (tiles + rule chips), and its four uses in `BoardTabs`, `SpaceTabs`, `ValueDetails`, `CanDo` | `ThingRules` "When…" |
| `whenModel.ts` `whenTiles`, `rulesOf`; `movesOf.ts` `otherMoves`, `verbOf`, `canReplace`; `CanDo`'s `relevant()` | `touching()`, `canDoOf()` |
| `eventsOf` piece entries "Played" and "Play only if" (`panelOnly`, `C.whenPlayed`) | V Play. `WhenEntry.panelOnly` goes too |
| `drawer.test.ts` cases on `whenTiles` | `objectMenu.test.ts` cases on `canDoOf` and `eventsOf` |

Kept: `RulesAdd` "When…" (the full `whenMenu`, needed for player, game and move events) and `MoveCard`/`RuleUnit`/`BlockCard` as the one editor.

## 8. New build order (replaces rules-picker-design.md §4)

Each step is one commit, shippable on its own, and keeps `npx vitest run src/platform/designer/workshop` green. Prove each one in the live app on a fresh copy, logged in as rick. "Clicks" counts from the Board & pieces page with nothing selected.

| # | Change | Done when |
|---|---|---|
| 1 | **Lists on the thing (read).** `touching()`, `ThingRules` (lists, open in place, `↗`, "N more"), placed per §1; `cando` tab and `WhenRow` removed; value widgets open their panel (see §9 R1) | Crazy Eights copy: select Draw pile. Players can… shows the Draw move, and When… shows the refill rule. Select Hand: both Play and Draw are listed. Fenlight copy: Bank shows ≤ 6 lines + "N more". |
| 2 | **"+" on the thing.** `canDoOf()` in `objectMenu.ts`, `seed` moved to `verbs.ts`, §4 creation with focus kept in the panel; "Played"/"Play only if" leave `eventsOf` | From Blank with Deck, Hand, Pile added from the palette: build Crazy Eights' **Draw** move starting from the Draw pile in **3 clicks** (Draw pile · + · Draw), with the move open in the panel and Board & pieces still on screen. **When Draw pile becomes empty** in 3 clicks, with focus on Add step. |
| 3 | **Wording W1–W5, W9, W10** (old step 6), because the lists show summaries | Step-6 proof in rules-picker-design.md, plus the lines in step 1 read as §3.2 there |
| 4 | **Chips on Rules cards + the way back** (§6) | Crazy Eights copy, Rules: the Draw card shows chips Draw pile · Hand. Clicking Draw pile selects it on the canvas with the Draw line open. The end and turn rules show no chips. |
| 5 | **"to…" handle + toolbar "To…"** (§5), `Starter.to` | From Blank + Deck + Hand: drag Draw pile's → onto Hand, then pick Draw. That is 3 actions: select, drag, pick. With the keyboard: Tab to Draw pile, To…, Hand, Draw. |
| 6 | **Offers are verbs** (old 1): one row per verb, arguments as chips | Old step-1 proof. Also: Draw pile's "+" shows ≤ 5 entries in Fenlight. |
| 7 | **Who-chip and column chip** (old 2) | Old step-2 proof |
| 8 | **One offer table** (old 3): `offersOf` absorbs `canDoOf`/`eventsOf` | Old step-3 proof. Also: `canDoOf` and `eventsOf` are filters over `offersOf` (unit test) |
| 9 | **`Picker`** (old 4), used by "+" too | Old step-4 proof. Also: the "+" on a heavy-game thing shows ≤ 10 rows |
| 10 | **Here band** (old 5). In a thing's "+", Here = the thing itself | Old step-5 proof |
| 11 | **Wording W6–W8** (old 7) | Old step-7 proof |

Dependencies:
- 2 needs 1; 4 needs 1; 5 needs 2.
- 8 → 9 → 10 is the old chain.
- 3, 6, 7 and 11 are independent of the others.

## 9. Open risks

- **R1. Value widgets leave the canvas today.** `GridCanvas.select` → `ws.select({kind:'value'})`, and `SECTION_OF_KIND.value = 'rules'` switches section. Fix in step 1: add `value` to `DRAWER_KINDS`, and keep the section when the selection comes from the canvas. `sectionForThing` returns null for `value` while on `board`.
- **R2. Spaces cannot be selected on the canvas.** Only problem links and "Used in" reach `SpaceTabs`. Space lists work but are rarely seen. Starting space rules from the board's "Lands on" is enough for now.
- **R3. Panel width.** `RuleUnit`/`MoveCard` open in the narrow drawer. The `↗` button is the way out; check that the Crazy Eights Play block fits at 360 px.
- **R4. Two "move" vocabularies.** V blocks (Draw, Play, Move, Promote) and S steps (`placeActions` draws) both draw a card. This design picks V for "Players can…" and S for steps. Step 8 must merge them into one offer per verb, or the duplication stays.
- **R5. Import direction.** `objectMenu.ts` would import `blocks/mech/verbs.ts`/`registry.ts`. Check that blocks never import `objectMenu` (today they import `sentence/ast`, `patterns`, `words` and `env` only).
- **R6. `movesTouching` is broad for piece kinds.** Through `aliasesOf` (its zone, and places no piece starts in), a heavy game may list moves that only pass by. Sort these after the precise lines (§1), and do not tighten it in step 1.
- **R7. Missing events** (flagged in §3): player-place empty, board leaves/full, die rolled. Crazy Eights' win ("someone's Hand is empty") still starts on the Rules page until "Becomes empty" exists for player places.
