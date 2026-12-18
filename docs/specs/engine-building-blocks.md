# Engine building blocks: a concept review

**Status:** review, nothing built · **Date:** 2026-12-18
Section numbers are `engine-core-format.md`'s. G1–G8: `heavy-games-gaps.md`. E1–E8, M1–M10: `mechanics-survey.md`.

## 0. The building blocks (the page to read)

**Nouns**

- **Thing**: anything with properties. There are five kinds: the game, a player, a piece, a place, a link.
- **Property**: a named value on a thing. It says what values it may take, whether it is fixed, changeable or
  calculated, and who can see it.
- **Place**: holds pieces in order. A pile, a hand, a board space, a road, the top of another piece. It belongs to
  everyone, to one player, or to one piece.
- **Board**: a set of places joined by **links**. A link has a kind (north, rail, side). Grids, hex maps, tracks and
  wheels are ready-made boards.
- **Piece**: a thing that is always in exactly one place. Cards, tiles, dice, meeples and tokens differ only in
  properties and look.
- **Look**: how a thing is drawn, worked out from its properties for each viewer.

**Verbs**

- **Move** a piece (also make, remove, shuffle). **Set** a property.
- **Choose**: a player picks from offered candidates: one, several, in order, an amount, a path.
- **Open**: the game decides who may choose what right now (turns, everyone at once, a question to one player).
- **React**: when something moved, changed, was chosen, or time ran out, and a condition holds, do something.
- **Vary**: switch parts of the game on or off per table (options, player count, expansions).

Everything else (auctions, rondels, worker placement, player mats, trading) is a recipe made of these.

## 1. Verdict

Section 12 named six kinds and was right; the 16 sections since never revisited the list. Topology, inputs (prompts
reuse `ActionParamDef`), images (`ImageRef`) and variants (`when`) are well factored. Four concepts were never named,
so each was added several times:

1. **Property**: declared in seven places with different abilities.
2. **Place container**: zones have scope and visibility, boards have geometry, neither has both.
3. **Look**: five sites, three scoping conventions.
4. **Open decision**: `active`, prompts, the end-turn hold, and now `side`, each with its own undo and clock rules.

Two concepts are missing outright: resolution that pauses for a choice, and direction.

## 2. Primitives and what maps onto them

### 2.1 Property

A named value on an owner (game, player, piece type, place, link). Attributes: `type` and allowed values (21.1);
mode `fixed | changeable | derived`; `visibility`; `label`, `icon`. Operations: read, assign. One event:
`changed(thing, property, old, new)`.

| Feature | Status |
|---|---|
| `vars` global and player (2, 13.6) | Already this; the only site with `visibility`, `compute`, `label`, `icon` |
| Piece `state` (11.2), zone `state`, board `state` meaning each space, `spaces[].state` (21.4) | Same concept, fewer attributes: always public, never derived |
| `linkState` (25) | Same again; the "declared under both" error exists only because spaces and links share `board.name` |
| `props`, `product`, item `props`, space and link `props` | Fixed properties; "do not take declarations yet" (21.4), so the builder cannot offer their values |
| `options` (15.4) | Fixed properties of the table; own shape (`choice/number/toggle`). Merge the type vocabulary |
| `p.team`, `order`, `current`, `phase` | Built-in properties; accept |
| Events `Changed`, `PieceChanged`, `PlaceChanged`, `WatchChanged`; rule `var:` vs `of:` binding different names | Duplicate: one event; `var:` becomes legacy sugar |
| Boards and teams have no values (21.4) | Gap |

### 2.2 Place and board

A place holds an ordered stack of pieces. A **container** is a set of places plus links. Attributes of the container:
`scope` (shared, per player, per piece), `visibility` (public, owner, hidden, top), `live`, and geometry. A zone is a
container with one place and no links. Operations: move, shuffle, create, destroy, add or remove a place or link.

| Feature | Status |
|---|---|
| Zones, per-player zones (2) | Already this, without geometry |
| Board spaces, links as places, corners, sides (12.1, 27) | Already this, but hard-wired "shared, public" |
| `on(piece)` (14.1) | Scope "piece", exactly one unnamed place |
| Zone picture as "player mat" (19.4) | Half a mat: per player, no slots |
| E1 player boards | Not a new feature: boards gaining the two attributes zones have |
| `addSpace`/`removeSpace` (15.4), `off` (26), `when` on a space (16.2) | Three ways to not have a space, for play, definition and variant; accept |
| Capacity | Absent; a `check` rule expresses it. Keep it a recipe |

### 2.3 Topology

One graph per board: spaces, links with a free-form `kind`, optional `oneWay`. Well factored (12). Remaining problems:

- A hidden second coordinate system: `cell`, `step`, `line`, `around`, `cells`, `corners` depend on the magic
  property names `row`, `col`, `corner`. `step` and `line` are wrong on hex.
- Every space has `kind: "space"`, so corners are told apart by a property and unfiltered `linked(s)` walks onto
  them (27.3 documents the trap). Give spaces a `kind` and `spaces(board, kind)`, as links have.
- Link kinds are directions with no order, so turning, mirroring and shapes cannot be written (E4).
- Search signatures disagree: `reachable` tests links, `spread` and `groups` test spaces, `longestTrail` takes both.
  Give every search the same optional link test and space test.
- Dead duplicates: `nodes/edges/edgesAt/edgesBetween`, `region`, `neighbors`.

### 2.4 Piece

A thing in exactly one place, made from a type. Well factored, except that ownership has three spellings
(`piece.owner`, `owner(piece)`, `holderPlayer(piece)`) and a piece cannot occupy several places (5.4).

### 2.5 Choice

A player supplies a value. Attributes: **domain** (candidates, number range, text), **cardinality** (one, set,
sequence, amount of each), **dependency** (what may come next given what is chosen), **staging** (at once, held for
confirmation, secret until all are in).

| Feature | Status |
|---|---|
| Action params `pick/pickMany/order/number/text` (15.1); prompt inputs (20.5) | Already one model, one class |
| `confirm`, `hold/resume/cancel`, `$endTurn` (20) | Staging; already expressed as prompts |
| Simultaneous submissions (13.2) | Staging "secret"; separate machinery; accept |
| G4 `counts` | Cardinality "amount of each" |
| G7 `route` | Dependency inside one param |

### 2.6 Open decisions (who may act)

For each seat, the set of choices open now, and for each whether it **holds the turn** (clock, undo, end of turn).

| Feature | Status |
|---|---|
| Phase `active` + `actions`, `turns` mode (13.2) | The main window |
| `enter`/`leave` stack (13.3) | Nested windows |
| Prompts, `blocks: true/false` (20.5) | Game-opened decision; `blocks: false` is already "does not hold the turn" |
| End-turn hold (20.3) | A built-in prompt (well done) |
| G3 `side` | A second window that does not hold the turn |

### 2.7 Rule

`on` an event, `if` a condition, `do` an effect; scope is the game, or a piece while in a live place.

| Feature | Status |
|---|---|
| `rules` on `moved/changed/acted/turn/timer` (13.4, 15.3) | Already this |
| `check` (15.5) | Same unit with `deny` in place of `do` |
| `always` (13.4) | Level-triggered twin of `changed` on an expression (21.2); accept |
| Phase `onEnter/onExit/onResume/afterAll/onTimeout`, prompt `do/onEmpty/onTimeout` | Rules on phase and prompt events written as keys; no piece can react to "phase entered" |
| Abilities, modifiers (15.2) | Procedures and value hooks scoped to a piece; fine |
| `destroy` fires nothing; `create` fires `moved` from null (14.2) | Inconsistent: removal should be `moved` to null |

### 2.8 Visibility

Who sees a thing or value: everyone, its owner, nobody, or named players. Four mechanisms: zone `visibility`, variable
`visibility`, per-piece `hide`/`reveal`, prompt `public`. Place and link values are always public (21.4, 25.3); board
spaces cannot be owner-only; the log is public only. One attribute, on any property and any container, covers it.

### 2.9 Look

Thing and viewer in, appearance out. See section 5.

### 2.10 Variation

`when`, `options`, `extends`, `builder` (15.4, 16, 22). Well factored. Builder blocks are recipes stored under
`builder`, never engine keys.

## 3. The three most valuable merges

### 3.1 One property declaration on every owner

```jsonc
// before: four shapes, three sets of abilities
"vars":       [ { "id": "morale", "scope": "player", "initial": 5, "type": "number", "visibility": "owner" } ],
"components": [ { "id": "units", "props": { "strength": 3 }, "state": { "wounded": { "type": "toggle" } } } ],
"boards":     [ { "id": "map", "state": { "level": 0 }, "linkState": { "owner": { "type": "player" } } } ]

// after: the same declaration object everywhere; old keys still load
"components": [ { "id": "units", "properties": {
    "strength": { "type": "number", "fixed": true, "initial": 3, "visibility": "owner" },   // hidden unit strength
    "wounded":  { "type": "toggle" } } } ],
"boards": [ { "id": "map",
    "properties":     { "trap":  { "type": "toggle", "visibility": "hidden" }, "level": { "type": "number" } },
    "linkProperties": { "owner": { "type": "player" } } } ]
```

Gains: hidden values on spaces and pieces (fog, traps) without parallel hidden maps; builder dropdowns for fixed
properties such as suit and terrain; one `changed` event.

### 3.2 One place container: `scope` and `visibility` on boards

```jsonc
// before: a mat is one hand-drawn board per seat with "when": "playerCount >= n", or a zone with a picture
// after
{ "id": "mat", "scope": "player", "visibility": "public", "generate": { "kind": "grid", "rows": 5, "cols": 5 } }
{ "id": "hold", "scope": "piece", "of": "ships", "spaces": [ { "id": "fore" }, { "id": "aft" } ] }
```

Keys: `mat|<player>@2,3` and `hold|<pieceId>@fore`, read as `p.mat` and `on(piece, "fore")`; `on(piece)` stays the
unnamed default. This is E1 plus the missing per-piece board (tile segments, vehicles, cards with slots).

### 3.3 One choice: `counts` and `route` as attributes, not kinds

```jsonc
// G4 as sketched
{ "name": "want", "kind": "counts", "of": "[…]", "max": "k => 9", "total": { "min": 1, "max": 9 } }
// reshaped: "from" as everywhere, totals as pickMany
{ "name": "want", "kind": "counts", "from": "goods", "each": "k => 9", "min": 1, "max": 9 }

// G7 as sketched
{ "name": "path", "kind": "route", "from": "spaceOf(cube)", "via": "l => …", "max": "me.barge", "stop": "s => …" }
// reshaped: an ordered pick whose next candidates depend on the picks so far
{ "name": "path", "kind": "order", "max": "me.barge",
  "next": "sofar => filter(linksAt(trailEnd(spaceOf(cube), sofar)), l => l.built == l.length and not stops(sofar))" }
```

`next` also gives multi-jump captures (checkers keeps a `chain` value today) and sowing paths. `"kind": "route"` may
remain as sugar that normalizes to this.

## 4. Verdicts on recent and pending additions

| Item | Verdict |
|---|---|
| §24 cut lists, no clock | Not a model concept. Keep |
| §25 `linkState` | Property on a link. Keep; later an alias of `linkProperties` (3.1). S now or later |
| §26 `off` | Board edit at definition time. Keep |
| §27 corners and sides | Generator preset. Keep. Reshape now (S): space `kind: "corner"` in place of the magic `corner: true` |
| §28 `longestTrail` | Topology query. Keep; align test arguments with the other searches |
| G3 side moves | Fits 2.6. Reshape before it lands: a list, `"also": [ { "who", "actions" } ]`, with the turn rules of a `blocks: false` prompt. Near zero now; breaking later |
| G4 `counts` | Fits 2.5. Reshape as 3.3; keep it in `ActionParamDef` so prompts get it free. S now |
| G7 `trail()` | Topology query. Keep |
| G7 `route` | Reshape to `next` on `order` (3.3). Same work now; L later |
| E1 player boards | Reshape to 3.2, piece scope in the key scheme from day one. M |
| E2 agenda | Missing primitive (5.1). Add |
| E3 `permute` | Operation on places. Add, without `values`: terrain that moves should be a tile piece |
| E4 directions | Missing primitive (5.3). Add |
| E5 `covers` | Do not add as drawing only. Fold into footprints (5.4) |
| E6 carried record | New concept, one family. Defer; model as options filled in by a finished table |
| E7 `tell`, outcomes | Reshape: `log(text, players)` (audience is visibility) and `endGame(winners, outcome)`. S |
| E8 `grow` | Not a command. After E4 it is `addSpace(board, id, { from: s, kind: k })` |
| M1–M10, B1–B12 | Recipes only. A rondel is a looped track and an action; worker placement is a move and a `check`; a mat is 3.2. A block earns an engine key only if a second, unrelated family needs the same key |

## 5. Missing primitives, ranked by families unlocked

1. **Agenda (E2).** A stored queue of pending calls that waits while a blocking prompt is open. Unlocks event
   chains, programmed moves, production with choices, combat steps, scripted opponents. `hold/resume` and
   simultaneous resolution can later be re-described as agenda entries.
2. **Scoped place containers (3.2).** Player mats, engine tableaux with slots, tile segments, vehicles.
3. **Directions (E4).** A board states the cyclic order of its link kinds. Unlocks facing, hex tile turning,
   mirroring, sliding, section rotation, growing boards.
4. **Footprints.** A piece type declares a shape as direction paths and occupies several places: `occupied(piece)`,
   `fits(piece, space, turn)`. Unlocks polyominoes, ships, large buildings. Today: hand-kept space `state`.
5. **Uniform properties (3.1).** Hidden per-space and per-piece information; builder dropdowns.
6. **Dependent choice (`next`, 3.3).** Routes, multi-jumps, sowing.
7. **Teams as owners.** Team values and zones; today a team score is copied per player.
8. **Persistence between plays (E6).** Legacy and campaigns only.

## 6. Pieces and sprites

There is no single model of a visual thing. Looks live in `view.card` (one for the whole game, so designers branch on
`card.kind`), `boards[].view.space`, `view.link` (global), `style.boards[id]`, `style.zones[id]`, and literal `color`
and `image` on a space.

| Aspect | Today | Gap |
|---|---|---|
| Image, sheet cell | `ImageRef` everywhere (19.1) | None; well factored |
| Scope of a look | Global for pieces and links, per board for spaces, id maps in `style` | No look per piece type |
| Rotation | Quarter turns: `EuclideanModulo(r, 4)` in `CardAppearance.cs`, `turns()` in `Cards.tsx` | Hex tiles; should be steps of the board's directions |
| Outline | Pieces `rect/round`; spaces `rect/round/hex/none/point` | A hex tile piece cannot be hex |
| Size | `s/m/l/xl` relative to the zone (19.2) | No size in space units |
| Several spaces | None | Footprints (5.4) |
| Faces | `back` image when the viewer cannot see it; "flip" is a state plus an image expression | No per-side fixed properties |
| Stacking | Bottom to top; zones have `layout`, spaces do not | A stack on a space cannot be fanned |
| Boards and mats | Picture in `style.boards` or `style.zones` | A board is not a thing: no properties, cannot turn or flip |
| Per seat | Looks are evaluated per viewer | `view.card.back` sees the hidden piece (19.6 warns; nothing enforces) |

Target: one **look** object (`image`, `color`, `label`, `detail`, `outline`, `size`, `rotation`, `parts`, `back`)
attachable to a piece type, a board's spaces, a board's links, a zone and a board. `view.card` stays as the default.

```jsonc
{ "id": "tiles", "look": { "image": "\"tiles#\" + self.index", "outline": "hex", "size": { "spaces": 1 },
                           "rotation": "self.facing" } }
```

## 7. Migration stance

**Compatibility today.** `schemaVersion` must be exactly 1 (`DefinitionLoader.cs`); state `engine` exactly 1
(`StateJson.cs`). A room re-compiles its stored definition with the current loader on every load
(`GameEngine.LoadFromState`). There is no upgrade step, so every spelling ever stored must load forever and nothing
can be renamed safely. That is why the contract only appends.

**Stance.** Add the upgrade step first. Then unify declarations while 18 examples exist. Never change an existing
state key. Old spellings stay readable; the normalized form, the catalog, the builder and the MCP server use only
the new ones.

| # | Refactor | Size | Risk |
|---|---|---|---|
| 1 | `schemaVersion: 2` and a pure `Upgrade(v1)` pass before loading; stored snapshots upgraded in memory, never rewritten | S | Determinism: none if state bytes are untouched; test on all 18 examples |
| 2 | Reshape G3 (`also` list), G4 (`from/each/min/max`), G7 (`next`) before they land | S each | None yet |
| 3 | One property declaration and one `changed` event (3.1) | M | Hidden information: new values must use the projection's masking, and undo's "learned something" (20.6) must count reads of them. Saved rooms: additive |
| 4 | `look` per thing kind; shared outline list; rotation in direction steps; size in space units | M | Presentation only. Enforce that `back` sees type-level properties only |
| 5 | `scope` and `visibility` on boards (3.2) | M–L | Hidden information: high, per-space masking. Undo: rides marks. Saved rooms: new key form only |
| 6 | Space `kind`; directions; footprints (E4, 5.4); `permute` | M | Determinism: pure integer work. A footprint move must emit `moved` once |
| 7 | Agenda (E2) | M | Undo: part of every mark. Determinism: FIFO stored only when used |
| 8 | Uniform events: removal as `moved` to null; phase entered/left as rule events (hooks stay, and run first) | S | Determinism: pin hook-then-rule order |
| 9 | `log` audience, `endGame` outcome (E7) | S | Hidden information and undo: a private line is "learned something" |
| 10 | Catalog `deprecated` flag: `nodes/edges`, `region`, `neighbors`, rule `var:`, `shape`, `areas/group/phone/playerPanel` | S | None |
| 11 | Rewrite the contract by concept (about ten chapters), history moved to an appendix | M | None; do after 3–5 |

**Accepted special cases.** `zones` as its own key (most games need nothing else). `always` rules (win checks read
naturally). `simultaneous` mode (its secrecy rules are special). `confirm` (sugar over prompts). Zone `layout` and
`display` (moving them buys nothing). `off`, `when`, `removeSpace` (three different times). Row and column shorthands
(square grids are common). Three clocks over one mechanism.

**What the builder and the MCP server gain.**

- Builder: four editors reused on every kind of thing (property, look, choice, who-may-act); blocks become pure
  recipes over them.
- MCP: `get_format_section` serves 28 append-only sections where later text overrules earlier; an assistant must
  read both. Ten concept chapters cost fewer tokens and remove wrong-spelling mistakes. The catalog should also list
  owners, property types, events, choice kinds and look keys, not only functions.

## 8. Not settled by reading

- Whether projection has one masking path that property `visibility` can reuse.
- Whether `next` on `order` lists within the 2,000-completion search (15.1) on a large map.
- How far G3, G4 and G7 already are; reshaping may cost more than S.
