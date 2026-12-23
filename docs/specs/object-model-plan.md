# Plan: the object-model editor ("Studio"), clean build

I read the engine, the Workshop and the custom table. Nothing was run. Engine paths are under `src/Meepliton.Engine/`, frontend paths under `apps/frontend/src/`. Items I could not check in code are marked **(unverified)**.

**Bottom line**
- The engine already covers almost all of the model.
- Stage 1 needs one engine addition, a `stop()` command (about 20 lines), and one table fix.
- One statement in the spec is wrong. Changing properties already exist on pieces, places, spaces and links. Only *worked-out* ones are missing there.

## A. Engine fit

| # | Need | What exists (verified) | Smallest change |
|---|---|---|---|
| 1 | Typed fixed properties | `components[].items[].props` take number, text, yes/no, or a flat list (`Model/DefinitionLoader.Components.cs:108-138, 142-180`). Fixed props carry no type (spec 21.4). *Changing* values are fully typed: number, choice, toggle, text, player, piece, place, list (`Model/PropertyDecl.cs:22`). | **Editor only.** Column types and list values live in `builder.studio`. The editor writes correct scalars and fills blanks with 0, "", no, or the first list value. |
| 2a | Changing property on a piece or place | **Exists.** `vars` load for piece types, zones and boards (`DefinitionLoader.Components.cs:30`, `DefinitionLoader.cs:389`). One write path (`Runtime/Interpreter.cs:160-168`). One `changed` event with `thing`, `old`, `new` (`Model/ChangeTargets.cs:93-117`, `Runtime/EvaluationCycle.cs:476-482`). Visibility is applied in `Projection.WriteValues` (`Runtime/Projection.cs:361`). | None |
| 2b | Worked-out property on a piece or place | Refused at load (`Model/DefinitionLoader.cs:433-437`). Works for the game and players (`Interpreter.cs:279, 307, 320`). | **Engine, Stage 4, about 80 lines.** See below. |
| 3 | Methods on a piece kind | An action has `params`, `require`, `effect`, `input` with `drag` / `key` / `gesture` (`Model/GameModel.cs:206-216`). A drag can go to a shared zone or to another param. | **Editor mapping.** First param is `this`, with `from` = the places it works from. Refuse lines become `require`. Whose turn is the phase's `active: "current"`. |
| 4 | Named rulesets, and Stop | `procedures` are callable as statements from actions, rules, setup and each other (`Interpreter.cs:193-226`). Recursion is refused (`Validation/Binder.cs:729`). There is **no return**: `endGame` does not stop the script (spec 1.7). | **Engine, Stage 1, about 20 lines:** a `stop()` command. |
| 5 | Raise a named event, and listen | No designer-named event exists (`Model/DefinitionLoader.Flow.cs:8` is the closed list). | **Editor mapping.** An event is a procedure whose body runs every ruleset that listens; Raise calls it. |
| 6 | Give back | A function body is one expression (`GameModel.cs` `FunctionDef`). `cond ? v : …` chained on the else side is exactly "first match wins". | **Editor mapping.** No statement-bodied functions. For each is not offered here; count, sum, highest and lowest replace it. |
| 7 | For each | `foreach` over a snapshot of any list or place (`Interpreter.cs:58-65`). | None for places and players. "Every Item, wherever it is" has no function: add `pieces("item")` (about 8 lines, Stage 2, modelled on `kindsOf` in `Language/Functions.Amounts.cs:44`). |
| 8 | End with a stated winner | `endGame(list)` (`Language/Commands.cs:95`). | None. Each winner choice is one fixed list expression (section C). |

**`stop()`**
- It is a `do` statement, so the reader, writer, parser, printer and `Commands.All` catalog need nothing new.
- In `Interpreter`, the command sets `_stopped`. The statement loop, `if` blocks and `foreach` return when it is set.
- The outermost `Execute`, `CallProcedure` and `RunAbility` clear it. So it leaves *this* ruleset only, and changes are kept.
- I rejected compiling Stop to nested `else`. It works without the engine, but not inside For each, and inserting a line would rewrite the whole tree.

**Refuse**
- Leading Refuse lines map to `require: {when: !(cond), message}`. This gives greyed-out choices and reasons through `refusedActions` for free.
- A Refuse *after* a change, or inside a ruleset that is Run, has no equivalent today. A thrown error reads "Rule error: …" (`Runtime/GameRunner.cs:91`), and the simulator would abort the game.
- So Studio offers Refuse only at the top of a method.
- "This place is full" uses the existing `check` rule (`deny`), as an event on a place: "Before something is done here".
- A real `refuse(text)` command (about 40 lines plus simulator handling) waits until a game needs it.

**Worked-out properties on pieces and places (Stage 4)**
```jsonc
"components": [{ "id": "worker", "vars": [{ "id": "strength", "compute": "self.base + count(on(self))" }] }]
```
- *Shape and storage:* the same `compute` key, with `self` bound. Nothing is stored. Filter these out of `StateDefaults` (`Model/ComponentTable.cs:67, 74`).
- *Read:* one branch after the stored lookup in `GetProperty` (`Interpreter.cs:295`) and one in `ChangeableValue` (`:369`), both calling `Derive`.
- *View:* `WriteValues` evaluates it with the viewer's own evaluator, as `Projection.cs:243-262` does for players. A total then shows only what that viewer sees.
- *Binder:* check the expression with `self`. Key the call graph as `kind.prop`, because it uses bare names now. Refuse assignment.
- *Changed trigger:* leave out at first and give an error. Listening on its inputs covers most cases.
- *Cost:* one evaluation per visible piece per view, inside the projection's step budget. A heavy search on every piece could exhaust it, so test 200 pieces.

**Engine features Studio will not expose:** `always` rules, abilities, modifiers, `product`, prompts and hold, timers, simultaneous phases, side moves, phase stacking, walked orders, amounts, options, expansions, teams, rule text, Blockly.

## B. Stored shape

**Decision: the AST is the only truth for rules.** `builder.studio` holds only what the engine has no place for: display names, column types, and which object a ruleset sits on. Deleting `builder` loses labels, never behaviour. The engine ignores it (spec 22) and the save API returns it unchanged. Stored content is `jsonb`, so key order may change; compare by value.

**The restricted ruleset shape**
```
Ruleset := Line*
Line    := Do | if(Cond){ Do+ [stop] } | foreach(each in Set){ (Do | if…)* }    // no else, no nested foreach
Do      := assign | do move|shuffle|endGame|<procedure>
Cond    := Test | Test && Test … | Test || Test …          // never mixed
Test    := Value cmp Value | contains([lits], Value) | any(Set, x => Cond) | !any(…) | count(Set[, x => Cond]) cmp Value
Value   := lit | Root.prop[.prop] | count(place) | last(place) | first(place)
GiveBack:= Cond ? Amount : Cond ? Amount : … : Amount       // a function or a compute
```
- Bound names are fixed: `this` for the object, `each` in a loop, `x` in a test.
- `Do+` lets one condition carry several outcomes ("also…"). Without it, a line that changes what the condition reads would break the next line.
- A statement outside the shape becomes `{kind:'raw', stmt}`. It is shown read-only as "Advanced", can be moved or deleted, and is written back untouched.
- Rule of the module: `write(read(ast))` deep-equals `ast`, always. This is the main test.

**Examples 1 and 2.** Expression text below stands for AST; Studio stores AST. One condition is written in full at the end.
```jsonc
{ "schemaVersion": 5,
  "meta": { "name": "Coin or Power", "minPlayers": 2, "maxPlayers": 4 },
  "zones": [
    { "id": "drawPile", "label": "Draw pile", "scope": "shared", "visibility": "hidden", "layout": "pile" },
    { "id": "discard",  "label": "Discard",   "scope": "shared", "visibility": "public", "layout": "pile" },
    { "id": "hand",     "label": "Hand",      "scope": "player", "visibility": "owner",  "layout": "fan" } ],
  "vars": [
    { "id": "points",        "scope": "player", "type": "number", "initial": 0, "label": "Points", "show": true },
    { "id": "coinsThisTurn", "scope": "player", "type": "number", "initial": 0, "label": "Coins this turn", "show": true } ],
  "components": [ { "id": "item", "zone": "drawPile", "props": { "kind": "item" }, "items": [
    { "id": "r1", "props": { "name": "Coin Purse", "cost": 2, "coins": 1, "power": "Gain 2 points" } } /* … 12 */ ] } ],
  "actions": [
    { "id": "spend", "label": "Spend", "params": [ { "name": "this", "label": "Item", "from": "me.hand" } ],
      "require": [],
      "effect": [ "me.coinsThisTurn = me.coinsThisTurn + this.coins",
                  "move(this, discard)" ] },
    { "id": "play", "label": "Play", "params": [ { "name": "this", "label": "Item", "from": "me.hand" } ],
      "require": [ { "when": "!(me.coinsThisTurn < this.cost)", "message": "Needs more coins" } ],
      "effect": [ "me.coinsThisTurn = me.coinsThisTurn - this.cost",
                  "move(this, discard)",
                  "if (this.power == \"Gain 2 points\") { me.points = me.points + 2; }",
                  "if (this.power == \"Draw a card\") { move(take(reverse(drawPile), 1), me.hand); }" ] },
    { "id": "endTurn", "label": "End turn", "params": [], "require": [],
      "effect": [ "me.coinsThisTurn = 0",
                  "if (count(drawPile) > 0) { move(take(reverse(drawPile), 1), me.hand); }",
                  "afterATurn()" ] } ],
  "setup": [ "shuffle(drawPile)", "foreach (each in players) { move(take(reverse(drawPile), 3), each.hand); }" ],
  "procedures": [ { "id": "afterATurn", "params": [], "body": [
      "if (any(players, x => x.points >= 20)) { endGame(filter(players, x => x.points >= 20)); stop(); }",
      "if (count(drawPile) == 0) { endGame(filter(players, x => x.points == max(map(players, x => x.points)))); stop(); }",
      "current = next(current)" ] } ],
  "phases": [ { "id": "play", "label": "Play", "active": "current", "actions": ["spend", "play", "endTurn"] } ],
  "view": { "card": { "label": "card.name" } },
  "builder": { "studio": { "v": 1,
    "kinds": { "item": { "name": "Item", "columns": [
      { "id": "name", "label": "Name", "type": "text" }, { "id": "cost", "label": "Cost", "type": "number" },
      { "id": "coins", "label": "Coins", "type": "number" },
      { "id": "power", "label": "Power", "type": "list", "values": ["Gain 2 points", "Draw a card", "None"] } ] } },
    "rulesets": { "actions.spend": { "on": "piece:item", "as": "method" }, "actions.play": { "on": "piece:item", "as": "method" },
      "actions.endTurn": { "on": "game", "as": "method" },
      "procedures.afterATurn": { "on": "game", "as": "ruleset", "name": "After a turn" } } } } }
```
"Play" line 1 as stored:
```json
{"when":{"op":"unary","operator":"!","operand":{"op":"binary","operator":"<",
  "left":{"op":"get","target":{"op":"ref","name":"me"},"prop":"coinsThisTurn"},
  "right":{"op":"get","target":{"op":"ref","name":"this"},"prop":"cost"}}},"message":"Needs more coins"}
```

Notes for the implementer:
- An action param cannot share its id with a var, zone or procedure (`Binder.cs:78-121`). One id maker serves the whole game: camelCase from the typed name, with the typed name kept as the label.
- A column may not take the id `kind`, `item`, `owner` or `index`.
- Always draw with `take(reverse(p), n)`. `move(last(p), …)` on an empty place is a rule error.
- In a hand that can hold several kinds, `from` becomes `filter(me.hand, x => x.kind == "item")`.
- Two facts about the spec's own game:
  - 12 cards allow at most 8 points, so "≥ 20" never fires in play. Test it on an edited state.
  - The turn that draws the last card also ends the game.

## C. Editor architecture

New folder `platform/designer/studio/`. Blank already exists (`src/Meepliton.Api/Services/Designer/DesignerTemplates.cs:11`).

| File | Job | About |
|---|---|---|
| `model/ast.ts` | Node builders and `same()` | 60 |
| `model/lines.ts` | `readRuleset` / `writeRuleset`, plus Cond, Value, GiveBack. Pure. | 350 |
| `model/objects.ts` | Definition to objects with Properties, Methods, Events; add, rename and delete commands; ids; uses | 350 |
| `model/reach.ts` | The one source of every dropdown | 200 |
| `StudioPage.tsx` | Load, save, undo; three areas: Objects, Selected object, Try it | 200 |
| `ObjectList.tsx`, `ObjectPanel.tsx` | Tree (Game, Player, Pieces, Places); panel with Properties / Methods / Events | 300 |
| `PieceTable.tsx` | Rows by typed columns, paste, "+ property" (name and type) | 220 |
| `RulesetEditor.tsx`, `Pick.tsx` | One row per line; one dropdown control used by every slot | 350 |
| `TryIt.tsx`, `studio.css` | Table, seat, players, step back, new shuffle, problems | 200 + CSS |

**`reach.ts`, the single idea behind the dropdowns**
```ts
type T = 'number'|'text'|'yesno'|'list'|'player'|'piece'|'place'
interface Entry { path: Expr; words: string; type: T; values?: string[]; kind?: string; writable: boolean }
function reach(g: Game, at: { owner: ObjRef; trigger: 'method'|Event|'ruleset'; loop?: SetRef }): Entry[]
```
- **this** and its properties, unless the object is the game.
- **me**, in methods only. Elsewhere the entry is "the current player", because `me` is nothing in rules and setup.
- **the game** and its properties.
- **the place this is in**, and **its owner**.
- What the event gives: `piece`, `from`, `to`; or `thing`, `old`, `new`.
- **each**, inside For each.
- **Named places:** shared ones directly, per-player ones through a player ("my Hand", "their Hand").

An operator, value or amount slot is a filter over these entries by type. Nothing is guessed from names.

| Slot | Offered |
|---|---|
| If: left | Every entry; "a place's count"; "any / no / how many" of a set |
| If: op | number: = ≠ < ≤ > ≥ · list: is, is not, is one of · yes/no: is · others: is, is not |
| If: right | Literal control for that type (list: its values), or an entry of the same type |
| Set: target | Writable entries, and Current player |
| Set: how | number: set to, add, subtract · others: set to. Current player: next player, previous player, a player entry |
| Move: what | this; the piece that arrived; top N of a place; everything in a place |
| Move: where | Places in reach, top or bottom. Shuffle takes a place. Roll takes a die (Stage 3). |
| Run | Named rulesets on the game, or on the same kind as `this` |
| Raise | Events the designer named (Stage 2) |
| End: winner | me / the current player · players who match this line's test (only on an "any player…" line) · player with the most / fewest of a number · each · nobody |
| For each | players; pieces in a place; every piece of a kind (Stage 2); spaces of a board (Stage 3) |
| Exit | Stop: any line with a condition. Refuse: top lines of a method. Give back: worked-out rulesets only. |

**Reused unchanged (import now, move out of `workshop/` at the switch).** I checked that these import no rule code:
- Preview and Try it: `useTry.ts`, `previewApi.ts`, `usePreview.ts`, `simulateApi.ts`, `useHistory.ts`, `try/freeMove.ts`. Also `useStageScale.ts`, which gets `useMediaQuery` from `ui.tsx`.
- Layout maths: `grid/gridModel.ts`, `grid/geometry.ts`, `grid/WidgetFrame.tsx`, `grid/WidgetToolbar.tsx`, `grid/WidgetDetails.tsx`.
- Other: `sheet/paste.ts`, `art/artApi.ts` (imports of this one **unverified**), `boardGen.ts`.
- Designer shell: `api.ts`, `useDefinitionEditor.ts`, `withSections.ts`, `context.ts`, `DesignerListPage.tsx`, `TableSetup.tsx`, `tabs/SharingTab.tsx`.
- `games/custom/**` (the table), except the fix below.

**Reused after cutting an import.** The brief hoped for "unchanged"; these are not:
- `grid/GridCanvas.tsx` uses `useWorkshop` and `FirstProblem`. Pass `def`, `readOnly` and `commit` as props.
- `grid/box.ts` imports `setCount` from `tabs/PiecesTab`.
- `stuckCheck.ts` imports the problem wording and block helpers. Keep the runner, `randomMove`, `findStuckGame` and `playItOut`; drop the wording.
- `boardEdit/tools.ts` and `BoardEditLayer.tsx`: `tools.ts` imports `takeOff` from the blocks code.
- `art/*`: every dialog calls `useWorkshop`; `artModel.ts` needs two type imports moved.
- `ui.tsx`, `fields.tsx` and `DesignerListPage.tsx` import small things back from `workshop/`.

`TryTable.tsx` is written afresh. Its reusable part is just `CustomGame` with an `EditHost`.

**Deleted at the switch:** the rest of `workshop/` (about 39,800 lines of TypeScript, tests included), `slots/`, `blocks/` and the `blockly` dependency, all of `tabs/` except Sharing, and `scripts/genMenuCatalogue.ts`, `genExampleAsts.ts`, `dumpSummaries.ts`. The C# tests `BuiltGamesTests` and `MoveShapesTests` read Workshop folders and must be replaced in the same commit.

**A table fix needed in Stage 1.** Clicking a card with exactly one legal method takes it at once (`games/custom/useActionPicker.ts:77`). In this game a click on a card you cannot afford would silently Spend it. `pick` (`:319`) should not auto-send while another method of the same piece is currently refused. The choice list with reasons already exists (`buildActionBar`). That gives "click and pick". Drag already works through `input.drag`.

## D. Stages

**Stage 1. The money-or-power game from Blank**
- *Engine:* `stop()` in `Language/Commands.cs` and `Runtime/Interpreter.cs`; its spec section; `StopTests.cs` covering a plain ruleset, inside For each, and a called ruleset stopping only itself.
- *Table:* the click fix, with a test.
- *Frontend:* the files in section C, minus boards. Route `/designer/:id/studio` beside the Workshop. Automatic table layout. Card label is the first text property; the rest go in `view.card.detail`.
- *Tests:*
  - `studio/model/lines.test.ts`: round trip for every shape, and raw lines kept.
  - `studio/model/reach.test.ts`: the offers for Item · Play match a fixed list, and every offer validates.
  - `studio/built.test.ts`: builds the game only through the functions the UI calls, and writes `studio/__built__/coin-or-power.json`.
  - `src/Meepliton.Tests/Engine/StudioGamesTests.cs`: validates with no errors; 50 random games at 2, 3 and 4 players complete with no rule errors; scripted checks of Spend, Play refused with "Needs more coins", Draw a card, 20 points ending with that winner, empty pile ending with the most Points.
  - Then the `cold-walkthrough` skill: a newcomer builds it in the browser and plays to Game over.
- *Size:* about 2,200 lines TS/TSX, 500 lines of tests, 20 lines of engine.
- *Left out:* boards, dice, Raise, moved / changed / turn events, worked-out properties, art, layout editing, methods with a second pick.

**Stage 2. Events and two-part moves**
- Events:
  - Arrived here, and Moved (`moved`).
  - Property changed (`changed`).
  - Turn starts (`turn`). The first turn fires nothing because `InitCurrent` is silent, so it is also run at the end of setup.
  - Before something is done here (`check`).
- Raise as described in A5; `pieces(kind)`; a second pick on a method ("onto…", "with…"); drag; reordering lines; the layout canvas.
- *Engine:* about 10 lines. *Size:* about 1,000 lines. *Test:* shedding rebuilt.
- *Left out:* asking another player.

**Stage 3. Boards and dice**
- A board object: shape and size, painted space properties, neighbours, start positions.
- A move target is the method's second pick, a set of spaces with two editors:
  - *By rule:* `filter(spaces(b), s => Cond)`, with "next to", "empty" and "in line with" as tests.
  - *By painting:* click squares around the piece. Stored as
    `contains(["1,0","-1,0"], str(s.row - spaceOf(this).row) + "," + str(s.col - spaceOf(this).col))`.
    The offsets stay in the AST and read back exactly. It joins with rule tests by "and".
- Painting is for square grids only. Hex offsets depend on the row, so hex uses rules.
- A die is a piece with a changing number `face`; Roll is `face = random(1, n)`.
- *Engine:* none expected. *Size:* about 1,200 lines. *Tests:* dice, pawn race, trail, and a painted mover.

**Stage 4. Worked-out properties everywhere, and who sees what**
- *Engine:* 2b above, with `WorkedOutOnThingsTests.cs` covering read, masked per viewer, assignment refused, cycle refused, and 200 pieces.
- *Editor:* Give back rulesets; count, sum, highest and lowest of a set; visibility on places and properties; reveal and turn face down; turn-order changes (take a player out, put back).
- *Size:* about 700 lines plus 80 of engine. *Tests:* market, worker placement.
- *Left out:* connected groups and longest road. Add those as ready-made calculations over the existing `groups` and `longestTrail` when a game asks.

**Stage 5. All nine rebuilt**
- Each through model functions, pinned in `studio/__built__/`, run by `StudioGamesTests`, and checked against the matching old behaviour test. That leaves blackjack, tricks and grid.
- Two mappings to prove:
  - *Dealer draws to 17:* "When something arrives at Dealer, if Total < 17, move the top card here". It repeats itself until false. Limit: 200 firings.
  - *Ace as 1 or 11:* a Give back rule on low total plus "has an ace". No `sum` limit needed.
- *Size:* about 900 lines, mostly tests. Fix gaps in the general parts, never with a game-specific block.

**Stage 6. Switch and delete**
- Move the reused files to `designer/shared/`, point `/designer/:id` at Studio, delete the list in section C, drop Blockly, update docs. Mostly deletion.
- It could happen right after Stage 3 if you prefer one editor sooner. Art dialogs come back here through props.

## E. Risks, and decisions you may want to change

**Risks**
- The UX cost sits in `RulesetEditor` and `Pick`, not in the model. Run a newcomer walkthrough at the end of Stage 1, before adding anything.
- "No nested if" may pinch when several lines share one test. "Also" lines soften it.
- Renaming a list value must rewrite both cells and rules. A delete must show its uses first.
- "Raise" runs listeners at once, while arrived / changed events run after the ruleset finishes. A designer may notice the order.
- Every designer who opens a bundled example in Studio will see many "Advanced" lines. Examples should stay play-only.

**Decisions and defaults**
1. **Refuse only at the top of a method**, so unplayable cards grey out with the reason. The spec allows it anywhere.
2. **One condition may have several outcomes** ("also…"), where the spec says one.
3. **Raise runs its listeners immediately**, so it needs no engine work. The alternative is a queued event (about 60 engine lines).
4. **"Most Points" with a tie means all tied players win.** The alternative is a tie-break slot.
5. **Studio is built beside the Workshop until the nine games pass**, then the Workshop is deleted in one step. The alternative is to delete it right after Stage 3.
