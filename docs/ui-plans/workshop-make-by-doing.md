# UI plan: make the game by doing (Workshop, second pass)

Status (checked against the code, 2026-12-18): partly built. Built: the `builder` key (contract section 22), piece sheet,
blocks core with Game end and Winner tiles, board shapes and paint, setup by placing (`blocks/mech/place.ts`), Can do with
Move, Play, Draw and Promote and the move painter, and the first mechanics (Deal, Draw up to, Tricks, Secret pick, Take
turns, Points per piece, Bid). The places-on-canvas step is done by the free table. Not built, or not found in the code:
recipes as regenerable blocks (the recipe dialog is gone, but Roll and move and the Start starters are still one-shot),
Roll and move, Auction order, Push your luck, Capture variants, Draft, Market, Network, Open row and Tile matching
mechanics, the value builder, "by player count" on numbers, links drawing and the free map on a picture, and teach by
example. Original header: proposed (ux). Follows `workshop-sections.md` (built). Scope: `apps/frontend/src/platform/designer/workshop/**`, plus one additive format change (section 1). The text-cutting pass is separate and not planned here.

**Principle.** You make the game by doing things to it: shape the board, place the pieces, fill in a sheet, click what a piece can do. The sentence cards stay, as **Fine-tune**.

**Evidence.**
- Rebuilding Brownout logged 84 typed-text fallbacks (`fallbacks.jsonl`): 21 calculations, 11 "what happens", 10 "only if", 10 stage scripts, 8 computed values, 6 routines, 5 choice lists, 7 look/status slots, 4 rule slots, setup, score.
- About 60% of these are stock patterns: count pieces in a place, price of the cheapest market space, afford a cost, auction bookkeeping, "done" buttons, "most X wins", and looks that differ by piece type.
- Even where cards work, a whole game is assembled one slot at a time.

---

## 0. Verdict on the direction

It holds up, with these corrections. Section 9 explains each one.

1. **A mechanic or verb owns whole things only.** It owns whole actions, rules, calculations, values, and tagged setup statements. It never edits inside something the designer wrote. Without this rule, regenerating would overwrite hand edits.
2. **Pieces that already exist stay as they are.** Opening an example does not turn its hand-written rules into blocks. The coverage table (section 6) says what *could be made* with A–D, not what the examples will show.
3. **The movement painter only works on grid and hex boards.** On tracks and maps it becomes "N steps along links". "Forward" needs each seat to face a direction. That is set once per board and is only obvious with 2 or 4 seats.
4. **Teach by example is limited.** It only works for moves made by a verb block, and only on grid and hex boards or card matching. It cannot learn a general rule from one demonstration, so it ships last.
5. **Fill options are not right-click only.** "Fill this row", "one per player" and the rest go on a floating selection bar. Right-click and long press are shortcuts.
6. **The editing canvas cannot be the server preview.** Painting and dragging at 300 ms per round trip feels broken. Board editing draws locally from `boardGen.ts`, and the server preview refreshes after you stop.
7. **The free map on a picture comes last.** It is the most expensive board type and only 3 of the 18 examples need it.

---

## 1. Foundation: builder blocks

### Format change (small, additive)

Today an unknown top-level key **survives**, because `DefinitionService.SaveAsync` stores the raw JSON. But it raises the warning "Unknown property 'builder' is ignored" (`DefinitionLoader.cs:55`), and that warning would show as a problem. Three changes fix this:

| Where | Change |
|---|---|
| `src/Meepliton.Engine/Model/DefinitionLoader.cs:55` | Add `"builder"` to the known root keys. It is not loaded and not normalized (the `Normalizer` writes from the model, so rooms, content hash and state size are unaffected). |
| `src/Meepliton.Engine/Resolution/DefinitionResolver.cs:64` | `merged.Remove("builder")` next to `extends`/`remove`, so neither a base's nor an expansion's metadata reaches the merge. |
| `docs/specs/engine-core-format.md` §2 + §17 | "`builder`: free-form editor data. Ignored by the engine and counted in the 256 KB raw limit." |
| `apps/frontend/src/engine/types.ts` | `builder?: BuilderMeta` |

Tests: a definition with `builder` validates with no warnings, and its normalized bytes and `ContentHash` are identical with and without it. The AST `id` field (format §1.3: "preserved and ignored") already round-trips, so setup statements can be tagged with no engine change.

### Shape

```jsonc
"builder": {
  "v": 1,
  "facing": { "grid": ["n", "s"] },          // seat 1 moves toward row 0, seat 2 toward the last row
  "blocks": [ {
    "id": "b3", "kind": "mech.drawup",           // registry key
    "set": { "piece": "cards", "to": "hand", "n": 5, "byPlayers": { "2": 7 }, "shuffle": true, "flip": "discard" },
    "owns": { "actions": [], "rules": [], "functions": [], "vars": [], "stmts": ["bld:b3:0", "bld:b3:1"] },
    "sig": "5e1c90aa"                          // hash of the generated output
  } ]
}
```

- **New `workshop/blocks/`:**
  - `registry.ts`: `{ kind, title, icon, controls(def) → Question[], generate(def, set) → Partial<GameDefinition> & { stmts } }`. It reuses `recipes.ts` `Question` and `RecipeDialog` controls.
  - `blockModel.ts`: `insert`, `regenerate`, `detach`, `status`.
- **Regenerate** replaces exactly what the block `owns`, in place. A setup statement is found by its `id` prefix `bld:{block}:`. Everything runs through `useHistory`, so one undo step covers it.
- **Hand-edit detection:**
  - If the owned output no longer hashes to `sig`, the block shows "Edited by hand" with [Keep my edits] (detach) and [Reset].
  - If an owned element is missing, the block shows "Broken" with [Rebuild] and [Remove].
  - Editing a tagged statement as text drops its id, which the block treats as a hand edit. That is intended.
- **Detach** deletes the block entry and leaves the ordinary rules behind. Undo brings the block back.
- **Recipes become blocks.** `deal`, `turns`, `draw`, `play`, `score`, `empty`, `bid` and `race` gain a `generate` that can run again. The one-shot `apply` stays for the Start starters.

---

## 2. A — Board & pieces becomes the editor

### 2.1 Canvas, tools, places

```
1366×768
[←] Checkers  ✓ Saved  [↶][↷] [✓]                                         [ Play ] [⋯]
     │ Board & pieces  [+ Board ▾] [+ Place ▾] [+ Pieces ▾]  │ [Select][Paint][Link][Place] │ Seat [1|2] [Fit]
Start│┌ Tray ───────┐┌──────────────────────────────────────────────────┐┌ Board ───────[×]┐
Board││ ◆ men    12 ││   0  1  2  3  4  5  6  7                      ◢  ││ Shape [Grid ▾]  │
Rules││   seat 1 ▾  ││ 0 ░ ▓ ░ ▓ ░ ▓ ░ ▓                                ││ Rows [8] Cols[8]│
Look ││ ◆ crowns 24 ││ 1 ▓ ░ ▓ ░ ▓ ░ ▓ ░        grid, live-drawn          ││ [✓] Diagonals   │
Try  ││             ││ …                                                ││ Brush           │
Share││ Places      ││                                    ┌ Captured ┐  ││ (●dark)(○light) │
     ││ [Deck][Hand]││                                    └──────────┘  ││ [+ kind]        │
     ││ [Pile][Row] ││ ┌ Crowns ┐                       ◢ = resize       ││ [Checker fill]  │
     ││ [Player area]│└────────┘                                         ││ Seat facing ↑ ↓ │
     │└─────────────┘└──────────────────────────────────────────────────┘└─────────────────┘
```

- **Shape** ([+ Board ▾]) offers Grid, Hex, Track, Ring and Map on a picture. Each starts at a default size, and dragging the `◢` handle changes rows and columns (or the count) live, snapping to whole spaces. The drawer has steppers for the keyboard and touch.
  - Writes `boards[i].generate` (`{kind:"grid",rows,cols,diagonals}`, `{kind:"hex",…}`, `{kind:"track",count,loop}`; Ring is a track with `loop:true`).
  - A map writes hand-written `spaces` with `x`/`y` and uses the existing `style.boards[id].image`.
- **Paint.** Choose a brush chip (a "kind" value and an optional colour), then click or drag across spaces. Shift-drag fills a rectangle. [Checker fill] paints every other square.
  - Writes override entries, which merge into generated spaces by id (format §17): `{"id":"0,1","props":{"shade":"dark"},"color":"dark"}`.
  - The first brush creates the space property (`board.state` is not used; a painted prop is fixed).
- **Link.** Drag from one space to another. A kind chip (ladder, snake, rail…) sets `kind`, and the drawer has [One way] and value fields (cost).
  - Writes `links: [{"from":"12","to":"31","kind":"ladder","oneWay":true}]`. Snakes & Ladders gets proper links instead of the `jump` prop.
- **Rename.** Double-click (or F2) a space or place label to edit it in place. Writes `label`.
- **Places.** Drag a palette chip onto the table, then move or resize the frame.
  - Writes `zones[]` plus `table.areas[]` through the existing `arrangeModel.placeArea`, snapped to the 12-column grid.
  - **This retires the separate Arrange mode.** "Show only how many" and Hide stay as frame menu items (`setDisplay`).
  - The phone order and panel move to a "Phone layout" item in More.
- **Local drawing.** In editing tools the board layer is drawn by a new `BoardEditLayer` from `boardGen.previewGenerator` plus overrides, at zero latency. The server preview (`TableCanvas`) fills in pieces and refreshes after a 600 ms idle. Select mode keeps today's live renderer and its `data-dz-tk` hit-testing.
- **Phone (390).**
  - The tray becomes a bottom sheet.
  - Tools go into one segmented control.
  - Handles are replaced by the steppers.
  - Painting works with touch-drag while the Paint tool is on. Otherwise one-finger drag scrolls.

**Reuse:** `BoardSection.tsx`, `TableCanvas.tsx`, `boardGen.ts`, `arrangeModel.ts`, `BoardTools.tsx`, `AddMenu.tsx`, `dnd.ts`, `useHistory`.
**New:** `boardEdit/BoardEditLayer.tsx`, `boardEdit/tools.ts`, `boardEdit/Tray.tsx`, `boardEdit/PlaceFrame.tsx`.
**Falls back:** spaces added during play (`addSpace`), boards that depend on options (`when`), and link costs worked out from other values.

### 2.2 Setup by placing

Pick a piece in the tray, choose who owns it (seat 1, seat 2, each player, nobody), then click spaces or drop onto a place. The selection bar offers: [Fill row] [Fill pattern] [One per player] [Random empty ×N] [Shuffle into] [Deal…] [Face up/down] [Set value ▾].

Checkers: choose men with seat 1, [Checker fill] over rows 5–7, then seat 2 over rows 0–2. 24 clicks become 2 drags.

**Before**: `"setup": ""`. **After**:

```jsonc
"setup": [
  { "id": "bld:p1:0", "op": "foreach", "var": "at",
    "in": { "op": "list", "items": [ {"op":"lit","value":"5,0"}, {"op":"lit","value":"5,2"}, /* …12 */ ] },
    "do": [ { "op": "do", "fn": "move", "args": [
      { "op": "call", "fn": "top", "args": [ { "op": "get", "prop": "reserve",
          "target": { "op": "call", "fn": "at", "args": [ { "op": "ref", "name": "players" }, 0 ] } } ] },
      { "op": "call", "fn": "space", "args": [ { "op": "ref", "name": "grid" }, { "op": "ref", "name": "at" } ] } ] } ] },
  { "id": "bld:p2:0", "op": "foreach", "...": "same for seat 2, rows 0–2" }
],
"builder": { "v": 1, "blocks": [
  { "id": "p1", "kind": "place", "set": { "piece": "men", "seat": 1, "board": "grid", "at": ["5,0","5,2","5,4","5,6","6,1","…"] },
    "owns": { "stmts": ["bld:p1:0"] }, "sig": "…" },
  { "id": "p2", "kind": "place", "set": { "piece": "men", "seat": 2, "board": "grid", "at": ["0,1","…"] }, "owns": { "stmts": ["bld:p2:0"] }, "sig": "…" } ] }
```

- (Text view: `foreach (at in ["5,0", …]) { move(top(at(players, 0).reserve), space(grid, at)); }`.)
- A text setup is converted to AST once, using the existing `parseText`. The designer's own lines are kept, and placing statements are added in order.
- "Shuffle into" changes `components[i].zone` (`startHere`) and adds a tagged `shuffle(deck)`. "One per player" generates `foreach (p in players)`.
- **Falls back:**
  - Conditional setup, such as Crazy Eights' "an 8 cannot start".
  - Starts that depend on values, such as "lowest generators first" or "a random first player".
  - Setup that reads a computed list.

### 2.3 Piece sheet

Selecting a piece type opens the drawer at 560 px with two tabs, [Sheet] and [Can do]. On phones it is a full screen.

```
┌ cards · 52 ──────────────────────────────────────────────[×]┐
│ [Sheet] [Can do]          [Presets ▾] [Paste] [+ Column ▾]  │
│ ┌──────────┬──────┬──────┬──────┬───────┐   ┌───────────┐   │
│ │ #  name  │ suit │ rank │ cost │ count │   │   7       │   │
│ │ 1  7♥    │hearts│ 7    │      │ 1     │   │    ♥      │   │
│ │ 2  8♥    │hearts│ 8    │      │ 1     │   │       7   │   │
│ │ …        │      │  ⇣ fill down │       │   └───────────┘   │
│ │ [+ row]  │      │      │      │       │   Shows [rank][♣♦♥♠]│
│ └──────────┴──────┴──────┴──────┴───────┘   Colour by [suit ▾]│
│ Starts in [Draw pile ⌖]   [ ] One set per player             │
└──────────────────────────────────────────────────────────────┘
```

- **Grid behaviour:**
  - Arrow keys move between cells; Enter and Tab work as in a spreadsheet.
  - Ctrl+D fills down.
  - Pasting tab-separated text (from a spreadsheet) adds rows, and a header row becomes the columns.
  - A column type comes from its values (number, text, list).
  - Enter on the last row adds a row, so the tenth card is one keystroke.
- **Presets:** 52 cards (+ jokers), 24-card euchre deck, double-six dominoes, d6/d20 dice, N tokens per player.
- **Writes the most compact correct form:**
  - When the rows are exactly one of every combination of two or more columns, it writes `product`. Otherwise it writes `items: [{id, count, props}]`. `count` is the column.
  - Constant columns become `props`, and a column whose values change during play becomes `state` (toggle in the column menu).
  - **The face controls write `view.card`.**
    - "Shows" writes the `label`.
    - "Colour by [suit]: hearts/diamonds → red" writes a lookup expression.
    - "Picture" writes an `image` column.
    - With several piece types, the expressions are keyed by type: `card.kind == "gen" ? … : …`. Brownout's 4 look fallbacks and `genName` are of this kind.
- **The preview** is the real `Cards.tsx` face of the selected row, drawn locally from the row.
- **Existing many-sets games** (dominoes has 28 one-piece sets, magpie 31, Brownout 16) show one sheet per set. [Combine into one type] is offered only when no rule names the individual set ids. If they are named, the reason is shown.
- **Reuse:** `PiecesTab` `setCount`/`combos`, `ItemsEditor` matching, `PropertyDecl`, `games/custom/components/Cards.tsx`.
- **New:** `sheet/PieceSheet.tsx`, `sheet/sheetModel.ts` (rows ⇄ product/items), `sheet/presets.ts`, `sheet/paste.ts`, `sheet/FaceControls.tsx`.
- **Replaces** `PieceTypeFields` and `ItemsEditor` in the Workshop drawer. Classic view keeps them.
- **Falls back:** per-item abilities, piece rules and modifiers (§15.2), and counts written as expressions (`option.dice == "two" ? 2 : 1`).

---

## 3. B — Rules start from the things

### 3.1 "Can do" on a selected thing

```
┌ men ──────────────────────────────[×]┐
│ [Sheet] [Can do]                     │
│ ┌─────┐┌─────┐┌──────┐┌─────┐┌─────┐ │
│ │ ↗   ││ ⊕   ││ ⤳ ✕ ││ ♛   ││ ⟲   │ │
│ │Move ││Place││Capture││Promote││Flip│ │
│ └─────┘└─────┘└──────┘└─────┘└─────┘ │
│ ┌─────┐┌─────┐┌─────┐┌─────┐┌─────┐ │
│ │Play ││Draw ││Discard││Buy ││Score│ │
│ └─────┘└─────┘└─────┘└─────┘└─────┘ │
│ ▣ Move · 2 steps · jumps   [Edit][⋯] │
└──────────────────────────────────────┘
```

- Tiles that make no sense are hidden: Move needs a board, and Play needs a hand plus a pile.
- A place shows the place verbs: Draw from here, Play onto here, Take from here (`takeFromHere`/`putInHere` already exist).
- Each tile opens a small setup and creates a `verb.*` block. The stage it joins is the selected stage in the Rules flow, or the first stage.

### 3.2 Move: the movement painter (grid and hex boards)

```
 Move men                                              [×]
 ┌─────────────────┐  [Normal | When king ▾ flag]
 │ ·  ·  ·  ·  ·   │  (•) Step  ( ) Slide until blocked
 │ ·  ■  ·  ■  ·   │  Onto  [Empty ▾]
 │ ·  ·  ●  ·  ·   │  Capture [Jump over ▾]  [✓] Must  [✓] Keep going
 │ ·  ·  ·  ·  ·   │  Taken go to [Captured ⌖]
 │ ·  ·  ·  ·  ·   │  [✓] Ends turn
 └─────────────────┘  ↑ forward (Seat facing)
                                                    [Done]
```

- Clicking cells toggles the offsets. The board behind it highlights what one real piece could reach.
- For checkers, Normal is the two forward diagonals and *When king* is all four. The king pattern is keyed by a toggle column on the sheet.
- **Before**: no `actions`. **After** (the step half; the jump action is generated the same way from the same offsets):

```jsonc
"functions": [
  { "id": "menFwd",  "params": ["c"], "body": "c.owner == at(players, 0) ? -1 : 1" },
  { "id": "menOffs", "params": ["c"], "body": "c.king ? [[-1,-1],[-1,1],[1,-1],[1,1]] : [[-1,-1],[-1,1]]" },
  { "id": "menMine", "params": ["p"], "body": "map(filter(spaces(grid), s => not isEmpty(s) and top(s).owner == p), s => top(s))" },
  { "id": "menTo",   "params": ["c"], "body": "filter(map(menOffs(c), d => step(spaceOf(c), menFwd(c) * at(d, 0), at(d, 1))), s => s != null and isEmpty(s))" }
],
"actions": [ { "id": "menMove", "label": "Move",
  "params": [ { "name": "piece", "label": "Piece", "from": "menMustJump(me) ? [] : filter(menMine(me), c => not isEmpty(menTo(c)))" },
              { "name": "to", "label": "Move to", "from": "menTo(piece)" } ],
  "input": { "drag": { "piece": "piece", "to": "to" } },
  "require": [],
  "effect": "move(piece, to);\nlog(me.name + \" moves to \" + to.label + \".\");\ncurrent = next(me);" } ],
"builder": { "v": 1, "facing": { "grid": ["n", "s"] }, "blocks": [ { "id": "b1", "kind": "verb.move",
  "set": { "piece": "men", "board": "grid", "offs": [[-1,-1],[-1,1]], "flagOffs": { "king": [[-1,-1],[-1,1],[1,-1],[1,1]] },
           "slide": false, "onto": "empty", "capture": "jump", "must": true, "chain": true, "taken": "captured", "endsTurn": true },
  "owns": { "functions": ["menFwd","menOffs","menMine","menTo","menJumps","menMustJump"], "actions": ["menMove","menJump"], "vars": ["menChain"] },
  "sig": "a41f09c2" } ] }
```

- **Generated building blocks:**
  - A slide uses `line(s, dr, dc)`, cut at the first occupied space with `take`/`indexOf`.
  - On hex boards the offsets become the six link kinds (`go`).
  - On a track or map, Move becomes "N steps along [links ▾], N = [die/fixed/choice]".
- **Promote** ("reaches the far row → set [king] / swap for [piece]") is its own verb and writes a `changed` rule.
- **Falls back:**
  - Movement that depends on other pieces' positions beyond "empty or enemy" (Reversi's line test is a capture variant, see 3.4).
  - Per-piece-type patterns on one action (chess). The workaround is one Move block per piece type.
  - Forward for 3 seats (facing is undefined).
  - Checkers' 40-move draw.

### 3.3 Play a card

```
 Play cards                                   [×]
 From  [Hand ⌖]      Onto [Discard pile ⌖]      (⌖ = click it on the table)
 Must match top card   [✓] suit  [✓] rank  [ ] higher [rank]   ( any one ▾ )
 Always allowed        [rank ▾] = [8]   [ ] …then player names a [suit]
 [✓] Ends turn   [✓] Drag onto pile   [✓] Double-click
```

**Before**: zones `hand` and `discard`, no action. **After**:

```jsonc
"actions": [ { "id": "cardsPlay", "label": "Play",
  "params": [ { "name": "card", "label": "Card", "from": "me.hand" } ],
  "input": { "drag": { "piece": "card", "to": "discard" }, "gesture": "doubleClick" },
  "require": [ { "when": "isEmpty(discard) or card.rank == \"8\" or card.suit == top(discard).suit or card.rank == top(discard).rank",
                 "message": "Match the suit or rank." } ],
  "effect": "move(card, discard);\nlog(me.name + \" plays \" + card.rank + \" \" + card.suit + \".\");\ncurrent = next(me);" } ],
"builder": { "v": 1, "blocks": [ { "id": "b2", "kind": "verb.play",
  "set": { "piece": "cards", "from": "hand", "onto": "discard", "match": ["suit","rank"], "any": true,
           "wild": [ { "prop": "rank", "is": "8" } ], "names": null, "endsTurn": true },
  "owns": { "actions": ["cardsPlay"] }, "sig": "0b77e1d3" } ] }
```

- "…then player names a [suit]" (Crazy Eights, Uno) is the second iteration. It adds a `choice` var, a second parameter, and matches against the var instead of the top card's suit.
- **Draw** means clicking the deck and then the hand. Its options (only if stuck, refill from the discard pile, ends the turn) are today's `draw` recipe, now kept as a block.
- **Falls back:** Dominoes' two open ends, and plays whose cost or effect comes from the card's own ability.

### 3.4 Mechanics library

[+ Mechanic] in Rules opens a 3-column tile grid with a 48 px diagram on each tile. It has filter chips [Turns] [Cards] [Board] [Money] [End] [Score].

| Mechanic | Controls (≤ 4) | Examples it serves |
|---|---|---|
| Take turns | clockwise / by value ▾ / reverse each round; Done button | most |
| Rounds | count, what starts a round | brownout, night-market |
| Choose, then reveal | what is chosen, reveal order | brownout, lemonade-row |
| Deal | piece, place, N (by player count), flip one | crazy-eights, dominoes, ridge-lines |
| Draft | keep N, pass direction | night-market |
| Trick-taking | trump: none / fixed / bid; must follow | euchre |
| Roll and move | die, track, exact finish, follow [ladder] links | snakes-and-ladders |
| Push your luck | die, bust on, bank into [value] | pig, pig-your-way |
| Capture | jump / land / surround / outflank lines | checkers, reversi |
| Tile matching | edge props, may rotate | hedgerows |
| Auction | lot from [place], once around / until all pass, pays [value] | brownout |
| Market with rising prices | price track [board], restock N per round | brownout |
| Open row | N face up from [deck], refill | ridge-lines |
| Network | pay [link cost] + [fee] to claim | brownout, ridge-lines |

- The inserted block shows as a card in Rules with its controls inline. Changing a control regenerates the block (section 1).
- **Example, Deal.** **Before**: `"setup": "shuffle(deck);"`. Choosing *Deal → cards → Hand → 5, with 2 players 7, flip one to Discard* writes:

```jsonc
"setup": [
  { "op": "do", "fn": "shuffle", "args": [ { "op": "ref", "name": "deck" } ] },
  { "id": "bld:b3:0", "op": "foreach", "var": "p", "in": { "op": "ref", "name": "players" }, "do": [
    { "op": "do", "fn": "moveTop", "args": [ { "op": "ref", "name": "deck" },
      { "op": "get", "target": { "op": "ref", "name": "p" }, "prop": "hand" },
      { "op": "cond", "if": { "op": "binary", "operator": "==", "left": { "op": "call", "fn": "count", "args": [ { "op": "ref", "name": "players" } ] }, "right": 2 }, "then": 7, "else": 5 } ] } ] },
  { "id": "bld:b3:1", "op": "do", "fn": "moveTop", "args": [ { "op": "ref", "name": "deck" }, { "op": "ref", "name": "discard" }, 1 ] }
]
```

  The block entry is the one shown in section 1. Setting N to 6 rewrites only the `bld:b3:*` statements. The designer's `shuffle` keeps its place, and the block's own "shuffle" control is not ticked, so nothing doubles.

**Reuse:** `recipes.ts` (the generators), `RecipeDialog.tsx` (controls), `RuleCard.tsx` (the card frame).
**New:** `blocks/registry.ts`, one file per mechanic under `blocks/mech/*.ts`, `blocks/MechanicLibrary.tsx`, `blocks/BlockCard.tsx`.

Each mechanic is a real generator with tests, about 1–3 days each. The table is a menu to build up over time, not one step.

### 3.5 Turn flow as a picture (top of Rules)

```
 Game start ▸ [▣ Auction  ⚖ ✕] ─▸ [Fuel  $ $] ─▸ [Build  ⌂ ✓] ─▸ [Supply  ◐ all] ─▸ ↺ round   ▸ End
                 drag to reorder · click to open · icons = what players can do there
```

- This is a horizontal strip of `phases`, 64 px tall. It replaces the top of today's `RulesList`, and the stage list below it keeps the groups.
- Each chip shows up to three verb icons, from the stage's actions' blocks or from a guessed default. `◐ all` means `active: "all"`.
- Dragging a chip, or Alt+←/→, reorders `phases`, using the existing reorder command. Dropping a verb tile onto a chip allows that action in the stage (`allowInStage`).
- It wraps to two lines below 1100 px. On a phone it becomes a list.

### 3.6 Rules section

- Each stage's list shows blocks first, as `BlockCard`s: icon, title, controls and [Fine-tune].
- Fine-tune opens the existing sentence cards **read-only**, with "Change the steps (stops the controls)". Editing them detaches the block.
- Hand-made actions and rules keep today's `RuleCard`s.

### 3.7 Teach by example (stretch, last)

- In Try it, [Let me do this] turns on free dragging for one move. Dropping the piece makes the builder look for the block that owns that piece's verb.
  - If one is found, it proposes the smallest change to the settings: "Allow men 1 step back-diagonal? [Allow] [Kings only] [No]". For a rejected card it offers only the properties that actually match ("Also when rank matches?").
  - Otherwise it says "No block to change", with [Fine-tune].
- **New:** `blocks/learn.ts` and a `TrySection` toggle.

---

## 4. C — How it ends, who wins

At the top of the Rules "Game end" item there are two tile rows. Each tile is a block.

```
 Ends when                                         Winner
 [▣ Pile empty  [Draw pile ⌖]          ✕]          [▣ Most  [Powered ▾]  tie: [Money ▾]  ✕]
 [▣ Someone has [Towns ▾] ≥ [7]  2p:[9] 3p:[8]     ]
     [✓] finish the round                         [+ Points per piece] [+ Largest group]
 [+ Hand empty] [+ After N rounds] [+ No moves]     [+ Sets] [+ First to end] [+ Lookup table]
 [+ Line of N]  [+ Reaches space]
```

- **"Ends when" tiles** write `rules[]` with `on:"always"`.
  - Example: `if: "any(players, p => count(p.hand) == 0)"`, `do: "endGame(filter(players, p => count(p.hand) == 0));"`
  - "Finish the round" adds a flag var and a round-end check that needs the Take turns block. The tile adds that block if it is missing.
- **"Winner" tiles** write `result.score`, plus the end rule's winner list (`maxOf` and the tie-break).
  - Points per piece: `sum(p.stall, c => c.points)`.
  - Largest group: `maxOf(map(…, s => count(spread(s, …))))`.
  - Sets: "pairs of [kind] = [5]", "different [flavour]: 1, 3, 6, 10…" as a lookup table.
- **Falls back:** Hedgerows' feature scoring, Ridge-lines' goals and longest trail, and Night-market's "loudest drums" with exact tie splits.

---

## 5. D — Other clumsiness to remove

1. **Value builder.** A computed value gets one card with these parts:
   - [Count ▾ | Sum ▾ | Most ▾]
   - [pieces ▾] in [place/board ⌖]
   - where [prop] = [value]
   - of [player ▾]

   This covers 5 of Brownout's 8 computed values and `held`, `sites`, and count-in-market. It writes `vars[].compute`.
2. **"By player count" on every number field**: a "2p / 3p / 4p" mini-table that writes `count(players) == 2 ? … : …`. This covers Crazy Eights' 7/5, Brownout's `target`/`slots`, Tidepools' rocks and Dominoes' 7/5.
3. **A list or table control** wherever a choice list is typed (`[1, 2, 5, 10]`, `payout`).
4. **Automatic log lines.** Each verb block writes its own `log(...)`. Today every hand-made action needs a typed `log`.
5. **Automatic names and ids.** A verb makes "Move" / `menMove`, and labels are renamed in place. Ids are never asked for.
6. **Status line chips**: [Round] [Coal: coalStock] [+ text]. This writes `view.status`.
7. **Link look**: show [cost] on the link, colour by [kind]. This writes `view.link`.

---

## 6. Coverage

"Made by A–D" means it can be built without the sentence editor, assuming the library rows named. "Left" is fine-tune.

| Example | Made by A–D | Left |
|---|---|---|
| pig | die preset, Push your luck, ends at 50, Most | none |
| pig-your-way | as pig + options (Share) | the "gamble" action |
| pig-coin-rush | Buy verb (pay 10 score), Points per piece, Someone has ≥ 75 | `remove` of the base end rule (Share) |
| crazy-eights | 52 preset, Deal (by player count), Play (match + wild + names suit), Draw (stuck, refill), Hand empty | "an 8 cannot start", the Pass-when-nothing rule |
| checkers | 8×8 grid, checker paint, placing, Move (jump, must, chain), Promote, No moves → loses | the 40-move draw |
| four-in-a-row | 6×7 grid, Place with "falls to the lowest empty space", Line of 4, No moves → draw | none if the gravity toggle is built; otherwise the drop action |
| reversi | grid, placing with side, Place + Capture outflank, No moves, Most discs | none if outflank is built |
| snakes-and-ladders | Track 50, drawn ladder/snake links, Roll and move (exact, follow links), Reaches space | the bounce-back message wording |
| tidepools | hex, random rocks (placing), Place (must touch occupied), Largest group | urchin/starfish neighbour limits |
| dominoes | double-six preset, Deal, Draw (until able), Hand empty / blocked, Points per piece | playing on either end of the line |
| euchre | 24-card preset, seat teams, Deal 5, Trick-taking (bid trump), Someone has ≥ 10 | bowers, the order-up/name-trump rounds, scoring for march and euchre |
| magpie | sheet with list column (symbols), Pile empty, Most | the simultaneous "spot" race and its shared-symbol test |
| night-market | sheet, Rounds, Draft, Sets (pairs, distinct), Most | drums ranking, glaze multiplier |
| hedgerows | sheet with edge columns, Tile matching, Pile empty | warden claims, feature completion scoring |
| ridge-lines | map + drawn links with colour/length, Open row, Deal, Network (pay matching set) | goals, longest trail, wild payment |
| honeycomb-hollow | map, sheet (jobs/hives/jars/buildings), Take turns, Buy | job selection perks, fill-the-order rules, most of the economy |
| lemonade-row | grid, sheet, Choose then reveal, Rounds | staff stacking, worker effects, demand |
| brownout | 3 maps, sheet (16 generators as one type), Auction, Market (2), Network, Choose then reveal, Rounds, Someone has ≥ target, Most + tie | the power-plan combinatorics (11 calcs + `power`), fuel storage limits, turn order by rank detail |

**Brownout's 84 fallbacks:**
- About 55 go away if Auction, Market and Network match Brownout's variants exactly. This counts all 7 look/status slots, 8 of 8 computed values, 10 of 21 calculations, 4 of 6 routines, 8 of 10 stage scripts, 4 of 5 choice lists, 8 of 10 "only if", 8 of 11 effects, 4 rule slots and the score.
- About 35 go away if its house quirks force fine-tune for the auction.
- What is left is Brownout's real design: the power plans.

---

## 7. Build order

Each step ships alone. Acceptance is at 1366×768 and 390×844, in dark and light.

| # | Step | Files | Acceptance | Parallel |
|---|---|---|---|---|
| 1 | **Piece sheet** | new `sheet/*`; `Inspector.tsx` (sheet tab for `piece`); `workshop.css` | Paste 52 TSV rows into a blank game → `product` suit×rank; dominoes preset → 28 `items`; Ctrl+D; face preview updates per keystroke; Crazy Eights unchanged on save | with 2 |
| 2 | **`builder` key** | `DefinitionLoader.cs`, `DefinitionResolver.cs`, engine tests, spec §2/§17, `types.ts` | Definition with `builder` → 0 warnings; same `ContentHash`; survives save/reload | with 1 |
| 3 | **Blocks core + ending/winner tiles** | new `blocks/registry.ts`, `blockModel.ts`, `BlockCard.tsx`, `blocks/mech/end*.ts`; `RulesSection.tsx` (Game end item) | Add "Hand empty" + "Most"; change a control → one undo step; hand-edit → "Edited by hand"; detach | with 4 |
| 4 | **Board shapes + paint + rename** | new `boardEdit/BoardEditLayer.tsx`, `tools.ts`; `BoardSection.tsx`; `BoardTools.tsx` | Drag handle 6×6→8×8; checker fill writes 32 overrides; Hex and Track; zero-lag paint | with 3 |
| 5 | **Setup by placing** | `boardEdit/Tray.tsx`, `blocks/mech/place.ts` | Rebuild checkers' start in 2 drags; Try it shows it; text setup lines kept | after 3, 4 |
| 6 | **Recipes → blocks** (Deal, Take turns, Draw) | `recipes.ts`, `blocks/mech/{deal,turns,draw}.ts`, `MechanicLibrary.tsx` | Deal N=5→6 regenerates only tagged statements | after 3; with 7 |
| 7 | **Can do + Play + Move painter** | `blocks/verbs/*`, `blocks/CanDo.tsx`, `Inspector.tsx` (tab) | Checkers move/jump/chain/king playable in Try it; Crazy Eights Play matches | after 3; with 6 |
| 8 | **Turn flow strip** | `RulesList.tsx`, new `TurnFlow.tsx` | Reorder Brownout stages by drag and Alt+→; drop verb on chip | any time after 3 |
| 9 | **Places on canvas (retire Arrange)** | `boardEdit/PlaceFrame.tsx`, `ArrangePanel.tsx` (deleted), `BoardSection.tsx` | Drag a Deck chip onto the table; resize; Hide via menu | after 4 |
| 10 | **D helpers** (value builder, by player count, list control, auto log, status chips) | `sentence/Slots.tsx`, `WatchValue.tsx`, new `ValueBuilder.tsx` | Brownout `coalStock` made with no text | with 8, 9 |
| 11 | **Library, wave 2** (Trick-taking, Roll and move, Push your luck, Capture variants, Rounds, Choose then reveal) | `blocks/mech/*` (one file each) | Each rebuilds its example game's core with no text | one developer per mechanic |
| 12 | **Library, wave 3** (Auction, Market, Network, Draft, Open row, Tile matching) | `blocks/mech/*` | Brownout fallbacks ≤ 35 | as 11 |
| 13 | Links drawing + map on a picture | `boardEdit/*` | Snakes and ladders drawn by dragging | after 4 |
| 14 | Teach by example | `blocks/learn.ts`, `TrySection.tsx` | Demonstrate a back-diagonal → proposal → Allow | last |

**File collision rules:**
- `Inspector.tsx` is touched by steps 1 and 7 only. Step 1 adds a tab host, and step 7 adds one tab.
- `BoardSection.tsx` is touched by steps 4, 5 and 9 in sequence.
- `RulesSection.tsx` is touched by step 3 only. Steps 6–8 mount through `BlockCard` and `RulesList`.
- `types.ts` is touched by step 2 only.
- The text-cutting pass now running touches copy in `StartSection.tsx`/`StartChecklist.tsx`. Nothing here touches those.

---

## 8. Risks

- **Regeneration versus hand edits.** This is the core risk. Mitigations: blocks own whole things only, the `sig` check, read-only Fine-tune until "Change the steps", and one undo step.
- **Generated code quality.** Generated code shows in Fine-tune and in the JSON view, so it must read like the examples. Each generator needs a snapshot test and a Try-it smoke test.
- **Local versus server drawing drift.** `BoardEditLayer` must match `BoardView` geometry. Share `boardGen.ts` and the outline CSS, and cross-check with a pixel test on the 18 examples.
- **Converting a text setup to AST** reformats the designer's text (comments are lost unless the parse keeps `note`). Warn once with "Setup will be shown as steps", and allow undo.
- **Combining piece sets** renames ids that rules may use. Offer it only when it is safe.
- **The 256 KB limit.** Painted overrides and block settings count. A 20×20 painted board is about 30 KB, which is fine. Warn at 200 KB.
- **The library grows forever.** Cap each mechanic at four controls. Anything more is Fine-tune.
- **Seat facing** is a new concept. Show it only once a Move block uses "forward".

## 9. Where this plan disagrees with the direction

1. **Mechanics own whole things.** A mechanic never edits inside a designer's rule. If a "must capture" option needs to change another block's action, the two are one block. Capture is part of Move.
2. **No retrofitting examples into blocks.** Pattern-matching 18 hand-written games is costly and fragile. The examples stay hand-made, and new work uses blocks.
3. **The painter is limited to grid and hex**, with seat facing. Tracks and maps use "N steps along links".
4. **Fill options live on a selection bar.** Right-click is a shortcut, not the only way, because of touch and discoverability.
5. **Editing draws locally.** The server preview is too slow for direct manipulation.
6. **Free maps and teach-by-example come last.** They are the highest cost for the least reach.
7. **Verbs and mechanics start in Board & pieces ("Can do") and in the Rules flow.** The Rules list becomes where you review and fine-tune, not where you start.
