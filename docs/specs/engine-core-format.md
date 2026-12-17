# Engine core — format and interface reference (v1)

**Status:** Normative build contract for `docs/specs/engine-core.md`
**Date:** 2026-12-17

This document pins down the exact shapes that the engine, the platform glue, the generic
renderer and the designer UI all share. If code and this document disagree, fix one of them
in the same commit — never let them drift.

Terms: a **definition** is the JSON document that describes a game. The **engine** validates
and runs definitions. The **custom module** (`GameId = "custom"`) hosts the engine inside the
existing `IGameModule` / `IGameHandler` contracts, which are not changed.

---

## 1. Rule language

Rules are data. The canonical form is a JSON AST. A C-like text syntax (a strict subset of
Hyperbee.XS-style syntax, parsed with **Parlot**) and Scratch-style blocks (Blockly) are two
views of that AST. Rules are executed only by the engine's own budgeted tree-walking
interpreter — there is no reflection, no .NET member access, and no compilation of user rules.

### 1.1 Values

Runtime values are: `null`, bool, integer (64-bit; no floats), string, list, and zone reference.
Players and components are represented by their id strings. Zone references cannot be stored
in variables.

### 1.2 Expression AST

| Node | Shape |
|---|---|
| number, bool, null | the raw JSON scalar |
| string literal | `{"op":"lit","value":"hearts"}` |
| reference | `{"op":"ref","name":"trump"}` |
| property | `{"op":"get","target":E,"prop":"suit"}` |
| binary | `{"op":"binary","operator":"+","left":E,"right":E}` — `+ - * / % == != < <= > >= && \|\|` |
| unary | `{"op":"unary","operator":"!","operand":E}` — `!` and `-` |
| conditional | `{"op":"cond","if":E,"then":E,"else":E}` |
| list | `{"op":"list","items":[E,…]}` |
| call | `{"op":"call","fn":"count","args":[A,…]}` where each `A` is `E` or a lambda |
| lambda (call args only) | `{"op":"lambda","param":"c","body":E}` |

### 1.3 Statement AST

A **script** is a JSON array of statements.

| Node | Shape |
|---|---|
| local variable | `{"op":"var","name":"n","value":E}` |
| assignment | `{"op":"assign","target":T,"value":E}` — `T` is a `ref` or `get` node |
| if | `{"op":"if","cond":E,"then":[S,…],"else":[S,…]}` (`else` optional) |
| for each | `{"op":"foreach","var":"p","in":E,"do":[S,…]}` |
| command | `{"op":"do","fn":"move","args":[E,…]}` |

Any node object may carry `"id"` (stable id for diagnostics/blocks) and `"note"` (a comment).
Both are preserved and ignored by the interpreter.

### 1.4 Text in place of AST

**Anywhere an expression or script is expected, a JSON string is source text** and is parsed
to AST. That is why string literals in the AST are `lit` nodes. `Normalize` returns the
definition with every text slot replaced by AST. Example: `"when": "count(me.hand) > 0"`.

### 1.5 Text grammar

```
script   := stmt*
stmt     := 'var' IDENT '=' expr ';'
          | lvalue ('=' | '+=' | '-=') expr ';'
          | 'if' '(' expr ')' block ('else' (ifStmt | block))?
          | 'foreach' '(' 'var'? IDENT 'in' expr ')' block
          | IDENT '(' args? ')' ';'                      -- command
block    := '{' stmt* '}'
lvalue   := IDENT | postfix '.' IDENT
expr     := or ('?' expr ':' expr)?
or       := and (('||' | 'or') and)*
and      := eq (('&&' | 'and') eq)*
eq       := rel (('==' | '!=' | 'is' 'not' | 'is') rel)*
rel      := add (('<' | '<=' | '>' | '>=') add)*
add      := mul (('+' | '-') mul)*
mul      := unary (('*' | '/' | '%') unary)*
unary    := '-' INT | ('!' | 'not' | '-') unary | postfix
postfix  := primary ('.' IDENT)*
primary  := INT | STRING | 'true' | 'false' | 'null'
          | '[' args? ']' | IDENT '(' callArgs? ')' | IDENT | '(' expr ')'
callArg  := IDENT '=>' expr | expr
```

`// line comments` are allowed. Strings use double quotes with `\"` and `\\` escapes.
`x += e` is sugar for `x = x + e`. The printer (AST → text) must produce text that parses
back to an equal AST (ignoring `id`).

Word operators: `and`, `or`, `not` are exact synonyms of `&&`, `||`, `!`, and `is` / `is not` are
exact synonyms of `==` / `!=`. The AST always holds the symbol form; the printer emits `and`, `or`
and `not` and keeps `==` / `!=`. (`a is not b` therefore means `a != b`; write `a is (not b)` to
compare with a negation.) The words `var if else foreach in true false null and or not is` are
reserved: no variable, zone, function, parameter or local may use them (validator error).

Notes on the text form:

- `-` immediately before an integer literal is part of the literal (`-5` is the literal minus five);
  the printer writes `-(5)` for the unary minus node applied to the literal five so the two still
  round-trip to different ASTs.
- Text slots are limited to 20,000 characters, 40 levels of brackets and 40 chained `?:` or `else`
  (so hostile input cannot exhaust the stack); the AST depth limit is 120.
- A lambda written in a list literal parses but is a validator error (lambdas belong to call arguments).
- Syntax errors name the position (line and column, 1-based) of the first token that cannot continue.

### 1.6 Name resolution

In order: lambda parameters and local variables → action parameters → built-in values →
global variables → shared zones → error. Ids of variables, zones, functions, action
parameters and built-ins share one namespace; the validator rejects collisions.

Built-in values: `me` (the acting or viewing player; `null` in setup and `onEnter`),
`current` (the current player; assignable: `current = next(current);`), `players` (all
players in seat order), `phase` (current phase id).

`x.prop` where `x` is a player: `name`, `seat`, `team` (seat % 2 when `meta.teams` is
`"seatParity"`, otherwise `null`), then player variables, then player zones (yielding a zone
reference). Where `x` is a component: the component's property, or `null` if it has none.
Anything else is a rule error. Player variables and `current` are assignable; component
properties are not.

### 1.7 Semantics

- Integer arithmetic only. `/` is floor division, `%` is Euclidean. Division by zero is a rule error.
- `+` concatenates when either side is a string. `&&` and `||` short-circuit. Conditions must be bool.
- `==` is structural. Ordering operators work on two ints or two strings (ordinal).
- A zone reference used where a list is expected is its component ids, bottom → top.
- A **rule error** (type error, unknown name at runtime, limit exceeded) aborts the whole
  action: it is rejected with a message and state is unchanged.
- All iteration is over finite lists; there is no `while` and no recursion (the function call
  graph must be acyclic — validator error otherwise).
- `str(v)`: `null` is empty text, booleans are `true`/`false`, lists are `[a, b]`. `+` uses the same conversion.
- `at(l, i)` is an error when `i` is out of range. `top`/`bottom`/`first`/`last` of an empty list or
  zone are `null`. `top`/`bottom` also accept a plain list. `opponents`/`teammates` use seat parity when
  `meta.teams` is `"seatParity"`; with no teams `teammates` is empty and `opponents` is everyone else.
- `endGame` records the result immediately but does not stop the script that called it; any pending
  `goto` is dropped and no further `onEnter` runs.
- A function body sees only its own parameters, globals, zones and built-ins (not the caller's locals).
- A local that shares a name with a variable, zone, function, parameter or built-in is allowed and
  hides it inside that rule; the validator warns.
- Player ids must not look like component ids (`c1`, `c2`, ...), because both are plain strings.

### 1.8 Built-in functions (expressions)

Lambdas are marked `x => …`.

| Category | Functions |
|---|---|
| Lists | `count(l)`, `isEmpty(l)`, `first(l)`, `last(l)`, `at(l, i)`, `indexOf(l, v)`, `contains(l, v)`, `concat(a, b)`, `reverse(l)`, `distinct(l)`, `take(l, n)`, `range(a, b)` (inclusive, span ≤ 1000) |
| Queries | `filter(l, x => bool)`, `map(l, x => v)`, `any(l, x => bool)`, `all(l, x => bool)`, `sum(l, x => int)`, `maxBy(l, x => int)`, `minBy(l, x => int)`, `sortBy(l, x => int)` (stable) |
| Zones | `top(zone)` (last component or `null`), `bottom(zone)`, `zoneOf(component)` (zone id string), `owner(component)` (player owning the zone it is in, or `null`) |
| Players | `next(p)`, `prev(p)` (seat order, wrapping), `opponents(p)`, `teammates(p)` (excluding `p`) |
| Math and text | `min(a, b)`, `max(a, b)`, `abs(n)`, `str(v)` |
| Chance | `random(min, max)` — inclusive; **not allowed** in `require`, `from`, `view` or functions |

`maxBy` / `minBy` return the first element with the extreme key, or `null` for an empty list.

### 1.9 Commands (statements)

| Command | Effect |
|---|---|
| `move(component, zone)` | Move to the top of `zone` |
| `moveToBottom(component, zone)` | Move to the bottom of `zone` |
| `moveTop(from, to, n)` | Move up to `n` components, one at a time, from the top of `from` to the top of `to` |
| `moveAll(from, to)` | Move everything, preserving order |
| `shuffle(zone)` | Fisher–Yates with the game's seeded generator |
| `goto("phaseId")` | Switch phase after the current script finishes; the new phase's `onEnter` then runs |
| `log(text)` | Append a public log line (the log keeps the last 50) |
| `endGame(winners)` | End the game; `winners` is a list of players (empty = draw) |

The **catalog** (`GameEngine.Catalog()`, served at `GET /api/designer/catalog`) lists every
operator, built-in value, function and command with its parameters, and is the single source
for the validator, the block palette and (later) the MCP server:

```json
{
  "values":    [{ "name": "me", "doc": "…" }],
  "operators": [{ "operator": "+", "kind": "binary", "doc": "…" }],
  "functions": [{ "name": "filter", "category": "Queries", "doc": "…",
                  "params": [{ "name": "list", "kind": "expr" }, { "name": "where", "kind": "lambda" }] }],
  "commands":  [{ "name": "move", "category": "Components", "doc": "…",
                  "params": [{ "name": "component", "kind": "expr" }, { "name": "zone", "kind": "expr" }] }]
}
```

---

## 2. Definition format

```jsonc
{
  "schemaVersion": 1,
  "meta": { "name": "Crazy Eights", "description": "…", "minPlayers": 2, "maxPlayers": 5,
            "teams": "none" },                       // "none" | "seatParity"

  "components": [                                     // sets of components (cards, tokens, tiles)
    { "id": "cards", "zone": "deck",                  // starting zone (must be a shared zone)
      "product": { "suit": ["clubs", "hearts"], "rank": ["9", "10", "J"] },   // one per combination
      "props": { "kind": "card" },                    // constant properties (scalars)
      "count": 1 }                                    // copies of each (default 1)
  ],

  "zones": [
    { "id": "deck", "label": "Deck", "scope": "shared",   // "shared" | "player"
      "visibility": "hidden",                             // "public" | "owner" | "hidden" | "top"
      "layout": "pile" }                                  // "pile" | "row" | "fan"
  ],

  "vars": [
    { "id": "trump", "scope": "global", "initial": "", "label": "Trump", "show": true },
    { "id": "score", "scope": "player", "initial": 0,  "label": "Score", "show": true }
  ],                                                  // "initial" is a plain JSON value, not an expression

  "functions": [                                      // pure helper expressions
    { "id": "isRed", "params": ["c"], "body": "c.suit == \"hearts\" || c.suit == \"diamonds\"" }
  ],

  "setup": "shuffle(deck); …",                        // script, runs once; `me` is null

  "phases": [                                         // the first phase is entered after setup
    { "id": "play", "label": "Play", "active": "current",   // "current" | "all"
      "prompt": "Play a card or draw",                // optional hint shown to active players
      "onEnter": "…",                                 // optional script
      "actions": ["playCard", "draw"] }
  ],

  "actions": [
    { "id": "playCard", "label": "Play",
      "params": [ { "name": "card", "label": "Card", "from": "me.hand" } ],   // 0–2 params
      "require": [ { "when": "…", "message": "That card doesn't match." } ],
      "effect": "move(card, discard); …" }
  ],

  "view": {
    "card": { "label": "card.rank + \" \" + card.suit",   // expression with `card` bound
              "color": "isRed(card) ? \"red\" : \"dark\"" },  // "red" | "dark" | "blue" | "green" | "gold" | "plain"
    "status": "\"Trump: \" + trump"                       // optional expression → headline string
  }
}
```

Rules:

- Component instance ids are `c1`, `c2`, … assigned in definition order (sets in order;
  within a product, keys in declared order with the last key varying fastest; the copies of one
  combination are consecutive). They are a pure function of the definition (and, for per-player
  sets, the players) and are not stored in state.
- `visibility`: `public` everyone sees the cards; `owner` only the owning player (player
  zones only); `hidden` nobody; `top` everyone sees only the top card. Counts are always public.
- Each action parameter's `from` is an expression yielding a finite list of candidates
  (a zone reference counts). A later parameter's `from` may refer to earlier parameters.
- Implicit requirements on every action: the game is not over, the current phase lists the
  action, and — when the phase is `active: "current"` — the actor is `current`.
- A phase with no `actions` must `goto` another phase or end the game in `onEnter`.
- A phase change runs the new phase's `onEnter` after the triggering script completes.
  At most 200 phase changes may happen without a player action.

### Limits (defaults)

| Limit | Value |
|---|---|
| Interpreter steps per action (including phase chains) | 100,000 |
| Phase changes without player input | 200 |
| Component instances | 2,000 |
| Definition size | 256 KB |
| Serialized state size | 512 KB |
| Wall clock per action (checked every 1,024 steps) | 250 ms |
| Legal actions enumerated per player | 500 |

---

## 3. Actions and state

**Dispatch envelope** (what the client sends through `dispatch()`):

```json
{ "type": "playCard", "params": { "card": "c17" } }
```

**Stored state** (opaque to the platform; documented for tests):

```jsonc
{ "engine": 1,
  "definition": { /* normalized snapshot — pins the room to this exact game */ },
  "players": [ { "id": "…", "name": "Bob", "seat": 0 } ],
  "phase": "play", "current": "<playerId>|null",
  "zones": { "deck": ["c3", "c9"], "hand|<playerId>": ["c1"] },   // bottom → top
  "vars": { "g": { "trump": "" }, "p": { "<playerId>": { "score": 0 } } },
  "rng": { "seed": "1234567890123", "counter": 0 },                // SplitMix64, seed as decimal string
  "log": ["…"], "turn": 0,
  "result": null }                                                  // or { "winners": ["<playerId>"] }
```

Determinism: the same definition, players, seed and action sequence must produce
byte-identical state. JSON object keys are written in a stable order.

**Projection** — what each player's client receives (`ProjectStateForPlayer`). The full
definition, the generator state and hidden cards are never sent.

```ts
interface CustomView {
  engine: 1
  name: string
  phase: string
  phaseLabel: string
  prompt: string | null
  currentPlayerId: string | null        // RoomPage's TurnIndicator reads this
  activePlayerIds: string[]
  status: string | null
  players: { id: string; name: string; seat: number; team: number | null;
             vars: { id: string; label: string; value: Json }[] }[]     // only vars with show: true
  globals: { id: string; label: string; value: Json }[]                 // only vars with show: true
  zones: ZoneView[]
  legalActions: LegalAction[]           // for the viewing player only
  log: string[]
  result: { winners: string[] } | null
}
interface ZoneView {
  key: string                           // "deck" or "hand|<playerId>"
  id: string; label: string
  owner: string | null                  // player id for player zones
  layout: 'pile' | 'row' | 'fan'
  visibility: 'public' | 'owner' | 'hidden' | 'top'
  count: number
  cards: CardView[] | null              // bottom → top; null when the viewer may not see them;
}                                       // for "top": a single-element list holding the top card
interface CardView { id: string; label: string; color: string; props: Record<string, Json> }
interface LegalAction {
  type: string; label: string
  params: Record<string, Json>
  paramLabels: Record<string, string>   // display text per param: card label, player name, or str(value)
}
```

---

## 4. Engine library (`src/Meepliton.Engine`, namespace `Meepliton.Engine`)

Depends on the BCL and Parlot only. No reference to `Meepliton.Contracts` or the API.

```csharp
public static class GameEngine
{
    // Never throws on bad input — problems come back as diagnostics.
    public static ValidationResult Validate(JsonElement definition);
    // ValidationResult: IReadOnlyList<Diagnostic> Diagnostics; bool IsValid; JsonDocument? Normalized; CompiledGame? Game
    // Diagnostic: string Severity ("error"|"warning"), string Path ("actions[2].effect"), string Message, int? Line, int? Column

    public static CompiledGame Compile(JsonElement definition);       // throws DefinitionException(diagnostics)
    public static JsonDocument CreateInitialState(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed);
                                                                      // throws ArgumentException on a bad player count
    public static CompiledGame LoadFromState(JsonElement state);      // compiles state.definition; cached by content hash
    public static ApplyResult Apply(CompiledGame game, JsonElement state, string playerId, JsonElement action, EngineLimits? limits = null);
    // ApplyResult: JsonDocument? NewState; string? Rejection; bool GameOver; IReadOnlyList<string> Winners
    public static JsonDocument Project(CompiledGame game, JsonElement state, string playerId);
    public static IReadOnlyList<LegalAction> GetLegalActions(CompiledGame game, JsonElement state, string playerId);
    public static SimulationReport Simulate(CompiledGame game, int players, int games, ulong seed, CancellationToken ct);
    // SimulationReport: Games, Completed, DeadEnds, LimitHits, RuleErrors (distinct messages), AverageActions,
    //                   WinsBySeat (int[], counts every winner, so a team win counts for both teammates),
    //                   Draws, SampleLog (the final log lines of the first game).
    // Bots pick uniformly among all legal (player, action) pairs. A game is a dead end when it is not over
    // and no active player has a legal action, or when it exceeds 5,000 actions.

    public static ParseResult ParseText(string text, string kind);    // kind: "expr" | "script" → AST node + diagnostics
    public static string FormatText(JsonElement node, string kind);   // AST → text
    public static JsonDocument Catalog();
}
public record EnginePlayer(string Id, string Name, int Seat);
public static class ExampleDefinitions { public static IReadOnlyList<(string Id, string Json)> All { get; } }
```

`Apply` never throws for bad actions or rule errors; it returns a rejection.

---

## 5. Platform glue

- **Module:** `src/games/Meepliton.Games.Custom/CustomGameModule.cs`, `GameId = "custom"`,
  `Name = "Custom game"`, `MinPlayers = 1`, `MaxPlayers = 8`, `HasStateProjection = true`.
  `CreateInitialState` reads `options.definition`, compiles it, and seeds from
  `RandomNumberGenerator`. `Handle` catches everything and returns a rejection.
- **Table** `game_definitions` (platform context, one migration; snake_case table name,
  default EF column names like the existing tables): `Id`, `OwnerId` (null for examples),
  `Name`, `Description`, `MinPlayers`, `MaxPlayers`, `Content` (jsonb, as authored),
  `Revision` (int), `IsExample`, `IsValid`, `CreatedAt`, `UpdatedAt`.
  A versions table belongs to the later publishing milestone; rooms are already pinned by
  the snapshot in their state.
- **Endpoints** under `/api/designer`, all requiring sign-in:

| Endpoint | Body → Response |
|---|---|
| `GET /catalog` | → catalog (section 1.9) |
| `GET /definitions` | → `[{ id, name, description, minPlayers, maxPlayers, isExample, isMine, isValid, updatedAt }]` (mine + examples) |
| `POST /definitions` | `{ name?, templateId? }` → `{ id }` (copy of a template, or a blank starter) |
| `GET /definitions/{id}` | → `{ id, name, description, isExample, isMine, revision, content }` |
| `PUT /definitions/{id}` | `{ content, revision }` → `{ revision, diagnostics }`; 409 on stale revision; owner only |
| `DELETE /definitions/{id}` | owner only → 204 |
| `POST /validate` | `{ content }` → `{ diagnostics, normalized }` (`normalized` is null when there are errors) |
| `POST /parse` | `{ text, kind }` → `{ node, diagnostics }` |
| `POST /format` | `{ node, kind }` → `{ text }` |
| `POST /simulate` | `{ content, players, games }` (games ≤ 200, 10 s cap) → simulation report (camelCase) |
| `POST /definitions/{id}/play` | → `{ roomId, joinCode }`, or 400 `{ diagnostics }` |

- **Room options** written by `play`: `{ "definitionId": "…", "definition": { …normalized… } }`.
- `GET /api/rooms/{id}` additionally returns `gameName`, `minPlayers`, `maxPlayers`
  (taken from the definition for custom rooms, from the module otherwise), returns the
  caller's **projected** state instead of the raw state, and omits `gameOptions`.
- `POST /api/rooms/{id}/start` returns 400 with the message when the module throws
  `ArgumentException`. `GameDispatcher` converts handler exceptions into rejections.
- Example definitions are upserted at startup with `IsExample = true`.

## 6. Frontend

- `apps/frontend/src/engine/types.ts` — shared TypeScript types for sections 1–3 and 5.
- `apps/frontend/src/games/custom/` — generic renderer; uses only `GameContext<CustomView>` and `dispatch`.
- `apps/frontend/src/platform/designer/` — designer (lazy-loaded route `/designer`, `/designer/:id`).

### Blocks ↔ AST mapping (Blockly)

Block types are generated from the catalog; the mapping is mechanical so blocks and AST
cannot drift:

| AST | Block type | Fields / inputs |
|---|---|---|
| number / bool / null | `lit_number`, `lit_bool`, `lit_null` | field `VALUE` |
| `lit` | `lit_text` | field `VALUE` |
| `ref` | `ref` | field `NAME` |
| `get` | `get` | value input `TARGET`, field `PROP` |
| `binary` | `binary` | value inputs `LEFT`, `RIGHT`, dropdown `OP` |
| `unary` | `unary` | dropdown `OP`, value input `OPERAND` |
| `cond` | `cond` | value inputs `IF`, `THEN`, `ELSE` |
| `list` | `list` | mutator-free: value inputs `ITEM0…ITEMn` (n from the node) |
| `call` | `fn_<name>` | per catalog param: value input `ARG<i>`; lambda params add field `VAR<i>` and value input `ARG<i>` for the body |
| `var` | `stmt_var` | field `NAME`, value input `VALUE` |
| `assign` | `stmt_assign` | value input `TARGET`, value input `VALUE` |
| `if` | `stmt_if` | value input `COND`, statement inputs `THEN`, `ELSE` |
| `foreach` | `stmt_foreach` | field `VAR`, value input `IN`, statement input `DO` |
| `do` | `cmd_<name>` | value input `ARG<i>` per catalog param |

Statement order is the block chain (`next`). Node `id` maps to the block id.

---

## 7. Boards, player pieces and shapes

Added so that board and tile games use the same building blocks as card games.

### 7.1 Definition additions

```jsonc
"boards": [ { "id": "grid", "label": "Board", "type": "grid", "rows": 6, "cols": 7 } ],

"components": [
  { "id": "discs", "zone": "supply", "perPlayer": true, "count": 21, "props": { "kind": "disc" } }
],

"view": { "card": { "label": "…", "color": "seatColor(card.owner)", "shape": "\"disc\"" } }
```

- **Boards.** `type` is `"grid"` (hex and free-form graphs come later). Rows and columns are
  zero-based; row 0 is the top row. A board may have at most 400 spaces. Board ids share the
  one namespace with variables, zones and functions.
- **Spaces are zones.** Every space is a shared, public, stacked zone with the key
  `"<boardId>@<row>,<col>"`. All zone functions and commands work on spaces
  (`move(piece, s)`, `top(s)`, `count(s)`, `isEmpty(s)`).
- **Player pieces.** A component set with `"perPlayer": true` is created once for each
  player; its `zone` must be a player zone, and every instance has the read-only property
  `owner` (the player). Instance ids for these sets are assigned after all shared sets, player by
  player in seat order (for each player, each per-player set in definition order).
- **Shapes.** `view.card.shape` is an optional expression yielding `"card"` (default),
  `"disc"` or `"tile"`; it only changes how the renderer draws the component.

### 7.2 Zone references as values

A zone reference (including a space) may be held in local variables, lists and lambda
parameters, compared with `==` (by key), and used as an action parameter candidate. In the
action envelope and in `legalActions[].params` it is written as its key string; `Apply`
resolves each parameter by matching the submitted value against the enumerated candidates,
so the bound value keeps its real type. Zone references still cannot be stored in game
variables.

### 7.3 Built-ins

| Function | Result |
|---|---|
| `space(board, row, col)` | The space, or `null` when out of bounds |
| `spaces(board)` | Every space, row by row |
| `rows(board)`, `cols(board)` | Board size |
| `row(s)`, `col(s)` | Coordinates of a space |
| `step(s, dRow, dCol)` | The space that many rows/columns away, or `null` off the board |
| `line(s, dRow, dCol)` | Spaces from the next one outward in that direction, up to the edge |
| `neighbors(s)` | Orthogonal neighbours in the order up, right, down, left |
| `around(s)` | All eight surrounding spaces, clockwise from up |
| `spaceOf(component)` | The space a component is on, or `null` |
| `seatColor(p)` | A palette colour for the player's seat: `red`, `blue`, `green`, `gold`, `dark`, `plain` (repeating) |

A board id used as a name resolves to a board reference (only meaningful as an argument to
these functions).

### 7.4 Projection additions

```ts
interface CustomView { /* … */ boards: BoardView[] }
interface BoardView { id: string; label: string; type: 'grid'; rows: number; cols: number;
                      spaces: SpaceView[] }                  // row by row
interface SpaceView { key: string; row: number; col: number; cards: CardView[] }   // bottom → top
interface CardView  { /* … */ shape: 'card' | 'disc' | 'tile' }
```

Spaces are not repeated in `zones`. A parameter whose value is a space key is a board
target; its `paramLabels` text is `"row R, column C"` (one-based).

### 7.5 Example games

| Id | Kind | What it proves |
|---|---|---|
| `crazy-eights` | Cards | Hidden hands, matching, wild cards with a choice, reshuffle |
| `euchre` | Cards | Partnerships, bidding, trump, trick-taking, multi-hand scoring |
| `four-in-a-row` | Board | Gravity placement, line detection, draw |
| `reversi` | Board | Captures along lines, forced pass, counting |
| `checkers` | Board | Moving pieces, mandatory and multiple jumps, promotion |
| `dominoes` | Tiles | Hidden tiles, matching open ends, drawing from the boneyard, blocked game |
| `pig` | Dice | Chance, push-your-luck, running totals |

---

## 8. Style and uploaded art

Each game can define its own look and use uploaded images for pieces, card backs, boards
and the table background. Everything here is presentation only — it never affects rules.

### 8.1 Definition additions

```jsonc
"assets": [ { "name": "red-disc", "id": "<assetId>" } ],      // manifest, maintained by the designer on upload

"style": {
  "theme": { "background": "#0b3d2e", "surface": "#124c3a", "text": "#f5f0e1",
             "accent": "#e0b040", "cardFace": "#fdfaf0", "cardText": "#1a1a1a",
             "cardBack": "#7a1f2b", "font": "serif" },         // every key optional
  "backgroundImage": "felt",                                   // asset name
  "cardBackImage": "back",                                     // asset name
  "boards": { "grid": { "image": "board-art", "showGrid": false } }
},

"view": { "card": { "image": "\"disc-\" + seatColor(card.owner)" } }   // expression → asset name or null
```

- Colours are `#rgb` or `#rrggbb` only (anything else is a validation error — values are
  placed into CSS). `font` is one of `sans`, `serif`, `mono`, `display`.
- Asset names are unique within a definition, 1–40 characters of `a–z 0–9 - _`.
- A style reference to an asset name that is not in the manifest is a validation error.
  `view.card.image` yielding an unknown name or `null` simply shows no image.
- The validator warns when `text` on `background`/`surface`, or `cardText` on `cardFace`,
  has a contrast ratio below 4.5:1 (computed from whichever of the pair are set).
- A component with an image still carries its text label (used as alternative text and as
  the fallback when the image cannot load).

### 8.2 Projection additions

```ts
interface CustomView { /* … */ style: StyleView }
interface StyleView {
  theme: { background?: string; surface?: string; text?: string; accent?: string;
           cardFace?: string; cardText?: string; cardBack?: string;
           font?: 'sans' | 'serif' | 'mono' | 'display' }
  backgroundImage: string | null        // asset id
  cardBackImage: string | null          // asset id
  boards: Record<string, { image: string | null; showGrid: boolean }>
}
interface CardView { /* … */ image: string | null }            // asset id
```

The engine resolves names to asset ids through the manifest; the renderer loads
`/api/assets/{id}`. `showGrid` defaults to `true`.

### 8.3 Asset storage and API

- Table `game_assets`: `Id`, `DefinitionId`, `OwnerId`, `Name`, `ContentType`, `Size`,
  `Data` (bytea), `CreatedAt`. Database storage is the simple choice for now; moving the
  bytes to blob storage later does not change the API.
- Limits: PNG, JPEG, WebP or GIF only (checked by file signature, not just the declared
  type); 512 KB per file; 40 files and 8 MB per game.

| Endpoint | Body → Response |
|---|---|
| `GET /api/designer/definitions/{id}/assets` | → `[{ id, name, contentType, size }]` |
| `POST /api/designer/definitions/{id}/assets` | multipart form: `file`, `name` → `{ id, name, contentType, size }`; owner only |
| `DELETE /api/designer/definitions/{id}/assets/{assetId}` | owner only → 204 |
| `GET /api/assets/{assetId}` | → the image bytes; any signed-in user; `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, long-lived immutable caching |

Uploading does not change the definition; the designer adds the `{ name, id }` entry to
`assets` and saves. Copying a definition copies its assets and rewrites the ids in the
copy. Deleting a definition deletes its assets.
