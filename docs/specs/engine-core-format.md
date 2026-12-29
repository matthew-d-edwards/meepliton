# Engine core — format and interface reference (v1)

**Status:** Normative build contract for `docs/specs/engine-core.md`
**Date:** 2026-12-17

This document pins down the exact shapes that the engine, the platform glue, the generic
renderer and the designer UI all share. If code and this document disagree, fix one of them
in the same commit — never let them drift.

Terms: a **definition** is the JSON document that describes a game. The **engine** validates
and runs definitions. The **custom module** (`GameId = "custom"`) hosts the engine inside the
existing `IGameModule` / `IGameHandler` contracts, which are not changed.

**How to read this document.** It grows by appending. Later sections and the "Settled details"
lists (17, 18.4, 19.6, 20.6, 21.4) and sections 24 to 33 overrule earlier text where they disagree. Earlier text is kept
for history and marked "Superseded: see …" where a later part replaces it. When in doubt, the
later section wins, and the code and its tests win over both.

**Contents**

1. Rule language: values, expressions, statements, text grammar, built-in functions and commands
2. Definition format: top-level keys, components, zones, variables, actions, phases, limits
3. Actions and state: the dispatch envelope, legal actions and the stored state
4. Engine library: the `Meepliton.Engine` entry points
5. Platform glue: the custom game module, designer endpoints, room options
6. Frontend: where the renderer and designer live, and the blocks-to-rules mapping
7. Boards, player pieces and shapes (first design; replaced in part by 12)
8. Style and uploaded art (first design; limits replaced by 19.5)
9. Access control for game definitions
10. Results, player profiles and leaderboards
11. Maps, rotating tiles and path calculations (first design; replaced in part by 12)
12. The generic model: boards as spaces and links, piece looks, projection
13. How rules are evaluated: phases, triggered and standing rules, the evaluation cycle
14. Pressure tests: pieces holding pieces, creating and removing pieces, sets, composed faces
15. Breadth additions: richer choices, rules on pieces, clocks, options, prohibitions, maps
16. Games, variants, expansions and tables
17. Settled details for sections 8 and 11 to 16 (boards, pieces, evaluation, options, clocks, trace, explain)
18. Table layout (areas, groups, display; 18.4 settled details)
19. Art-led games: sheets, full-art faces, icons, boards as pictures, limits (19.6 settled details)
20. Turn comfort: confirmations, ending your turn, undo and prompts (20.6 settled details)
21. Value types, change rules on anything and input mappings (21.4 settled details; declared as in 33)
22. Editor data: the `builder` key
23. The free table: `table.widgets`, two grids, any rectangle anywhere
24. Lists of moves that are cut short, and limits that never depend on the machine
25. Values on links (declared as in 33), and drawing one link
26. Holes: switching generated spaces and links off
27. Corners and sides on generated grid and hex boards
28. Trails that a space can break, and a trail search with a fixed bound
29. Routes: the path itself (`route`, `trail`), and an order a player walks pick by pick
30. Amounts: choosing how many of each kind, and moving pieces by kind
31. Decisions open out of turn: a phase's `also` list
32. The schema version; the one place container (whose a place is, who sees into it)
33. One value declaration (`vars` on every thing) and one visibility rule (pieces, counts and values)
34. One search; one name for each question
35. One order, directions, one rule model
36. Acting alone, winners against a reference, `sum` with a limit, many decks, a new round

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
shared variables → shared zones → error. Ids of variables, zones, functions, action
parameters and built-ins share one namespace; the validator rejects collisions.

Built-in values: `me` (the acting or viewing player; `null` in setup and in a phase's rules),
`actor` (the player whose action is being processed, for its effect and every rule it sets off:
`moved`, `changed`, `turn`, `acted`; `null` in setup, for a timer and while moves are listed),
`current` (the current player; assignable: `current = next(current);`), `players` (all
players in seat order), `phase` (current phase id).

In a view, a shown value declared as a player, piece or place carries `valueLabel`: the player's
name, the piece's face label (`?` when the viewer may not see it) or the place's label; "nobody"
or "nothing" while it holds none. A value that holds a destroyed piece, declared as holding
pieces or not, is labelled "a removed piece" (never its id).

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
- `endGame` records the result at once and nothing after it runs, in that script or in its callers;
  any pending `goto` is dropped. The first `endGame` therefore decides the winners.
- A function body sees only its own parameters, globals, zones and built-ins (not the caller's locals).
- A local that shares a name with a variable, zone, function, parameter or built-in is allowed and
  hides it inside that rule; the validator warns.
- Player ids must not look like component ids (`c1`, `c2`, ...), because both are plain strings.

### 1.8 Built-in functions (expressions)

Lambdas are marked `x => …`.

| Category | Functions |
|---|---|
| Lists | `count(l)` (with a test, `count(l, x => bool)`: how many pass; `count(l) == 0` is "empty"), `first(l)`, `last(l)`, `at(l, i)`, `indexOf(l, v)`, `contains(l, v)`, `flatten(lists)` (`flatten([a, b])` joins two), `reverse(l)`, `distinct(l)`, `take(l, n)`, `range(a, b)` (inclusive, span ≤ 1000) |
| Queries | `filter(l, x => bool)`, `map(l, x => v)`, `any(l, x => bool)`, `all(l, x => bool)`, `sum(l)` / `sum(l, x => int)` / `sum(l, x => int or [int, …], limit)` (36.3), `maxBy(l, x => int)`, `minBy(l, x => int)`, `sortBy(l, x => int)` (stable) |
| Zones | `last(zone)` is the top piece and `first(zone)` the bottom one (a place is a list, bottom first); `zoneOf(piece)` (the key of the place it is in), `owner(piece or place)` (the player whose place it is, or `null`; 34.3) |
| Players | `next(p, where?)`, `prev(p, where?)` (seat order, wrapping; with a test `p => …`, the first player after / before `p` that passes it, possibly `p` itself, else `null`), `opponents(p)`, `teammates(p)` (excluding `p`), `canAct(p)` (13.5) |
| Who played | `mover(piece)`: the player whose own action or answer last moved (or made) the piece, or `null` when no player's has. A move made by a rule leaves it as it was. Kept in the state (`movers`) |
| Math and text | `min(a, b)`, `max(a, b)` (with one list: its smallest / largest number, `null` when there is none), `abs(n)`, `str(v)` |
| Chance | `random(min, max)` — inclusive; **not allowed** in `require`, `from`, `view` or functions |

`maxBy` / `minBy` return the first element with the extreme key. A key, item or worth that is `null` (a property left blank)
is passed over by `maxBy`, `minBy`, `max(l)`, `min(l)` and `sum`; `maxBy`, `minBy`, `max` and `min` give `null` when nothing
is left, and `sortBy` puts such items last. A rule error from a statement of an action or rule names it, by the statement's
place in that script: `Rule error: <message> (action 'playCard', line 3)`.

### 1.9 Commands (statements)

| Command | Effect |
|---|---|
| `move(what, zone)` | Move to the top of `zone`; `move(what, zone, "bottom")` to the bottom. `what` is a piece, a list of pieces (moved one at a time, in list order) or a place (everything in it, bottom first, so the order is kept). `move(take(reverse(deck), n), hand)` moves up to `n` from the top, top first |
| `shuffle(zone)` | Fisher–Yates with the game's seeded generator. `shuffle(board)` shuffles the board's pieces among the spaces and link places that hold one (each keeps as many as it had; no `moved` rule fires, and what was face down stays face down) |
| `goto("phaseId")` | Switch phase after the current script finishes; the new phase's `entered` rules then run |
| `log(text)` | Append a public log line (the log keeps the last 50) |
| `endGame(winners)` | End the game; `winners` is a list of players (empty = draw). No statement after it runs |
| `eliminate(player)` | The player leaves `order`, and a turn of theirs ends. When one player or one team is left, the game ends and they win. A player already out, or nothing, does nothing |
| `finishTurn()` | End the turn once everything this caused has happened (13.5): `current = next(current)` is applied later, so the rules set off by the same move or change still see the same player as current |
| `stop()` | Leave the current ruleset (an action's effect, a rule's or setup script, an ability, a procedure), keeping its changes. Inside `if` or `foreach` it leaves the whole ruleset, not just the block; a procedure returns to its caller, which carries on |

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
  "schemaVersion": 5,                                // the only version read: section 32.1
  "builder": { "v": 1, "blocks": [] },               // optional editor data, see section 22; never played
  "meta": { "name": "Crazy Eights", "description": "…", "minPlayers": 2, "maxPlayers": 5,
            "teams": "none" },                       // "none" | "seatParity"

  "components": [                                     // sets of components (cards, tokens, tiles)
    { "id": "cards", "zone": "deck",                  // starting zone (must be a shared zone)
      "product": { "suit": ["clubs", "hearts"], "rank": ["9", "10", "J"] },   // one per combination
      "props": { "kind": "card" },                    // constant properties (scalars)
      "count": 1 }                                    // copies of each (default 1)
  ],

  "zones": [
    { "id": "deck", "label": "Deck", "scope": "shared",   // whose, and
      "visibility": "hidden",                             // who sees into it: section 32.2
      "layout": "pile" }                                  // "pile" | "row" | "fan"
  ],

  "vars": [
    { "id": "trump", "scope": "shared", "initial": "", "label": "Trump", "show": true },
    { "id": "score", "scope": "player", "initial": 0,  "label": "Score", "show": true }
  ],                                                  // "initial" is a plain JSON value, not an expression

  "functions": [                                      // pure helper expressions
    { "id": "isRed", "params": ["c"], "body": "c.suit == \"hearts\" || c.suit == \"diamonds\"" }
  ],

  "setup": "shuffle(deck); …",                        // script, runs once; `me` is null

  "phases": [                                         // the first phase is entered after setup
    { "id": "play", "label": "Play", "active": "current",   // "current" | "all"
      "prompt": "Play a card or draw",                // optional hint shown to active players
      "rules": [ { "on": "entered", "do": "…" } ],    // optional: what the phase does when something happens to it (35.3)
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
- `scope` and `visibility` mean the same on a zone, a board and a variable (32.2); a piece type, a zone and a board declare
  values of their own in a `vars` list like this one (33.1).
- Each action parameter's `from` is an expression yielding a finite list of candidates
  (a zone reference counts). A later parameter's `from` may refer to earlier parameters.
- Implicit requirements on every action: the game is not over, the current phase lists the
  action, and — when the phase is `active: "current"` — the actor is `current`.
- A phase with no `actions` must `goto` another phase or end the game in an `entered` rule.
- A phase change runs the new phase's `entered` rules after the triggering script completes.
- A simultaneous phase that is still the current one once a round has been resolved and everything it caused has settled is
  entered again for the next round: its `entered` rules run once per round. (A round that goes elsewhere is not.)
  At most 200 phase changes may happen without a player action.

### Limits (defaults)

| Limit | Value |
|---|---|
| Interpreter steps per action (including phase chains) | 100,000 |
| Phase changes without player input | 200 |
| Component instances | 2,000 |
| Definition size | 256 KB |
| `builder` editor data inside a definition (section 22) | 128 KB, 120 levels deep |
| Serialized state size | 512 KB |
| ~~Wall clock per action (checked every 1,024 steps)~~ | ~~250 ms~~ *Superseded: see 24.2. There is no time limit inside the engine; steps are the only measure.* |
| Legal actions enumerated per player | 500 |
| Widgets in `table.widgets` (section 23) | 150 (`EngineLimits.MaxWidgets`); `text` widget text cut at 1,000 characters |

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
  refusedActions?: (LegalAction & { reason: string })[]  // viewer only, absent when empty (13.7)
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
  backs?: Record<string, string>         // for a param offering a piece the viewer cannot see: the key of the place its back is in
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
| `POST /preview` | `{ content, players?, seed?, actions?: [{ seat, action: { type, params } }], viewSeat? }` → `{ seed, players, applied, rejection: { index, seat, reason } \| null, views: { "<seat>": view }, log, over, result, diagnostics, trace: [], explain: [] }`. Stateless (no database, no room): validates, deals with fake players `seat-0`…, replays up to 500 actions, stops at the first rejection. Errors give 400 `{ diagnostics }` only. 2 s budget (408), 2 concurrent per user and 8 per process (429), 256 KB body (413). `trace` and `explain` are empty until the engine exposes them. *Superseded: see 17 (Clocks, trace, explain and seed); both are now filled.* |
| `POST /definitions/{id}/play` | → `{ roomId, joinCode }`, or 400 `{ diagnostics }` |

- **Room options** written by `play`: `{ "definitionId": "…", "definition": { …normalized… } }`. (*Superseded: see 16.4, which adds `expansionIds` and `options`.*)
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
  { "id": "discs", "zone": "supply", "scope": "player", "count": 21, "props": { "kind": "disc" } }
],

"view": { "card": { "label": "…", "color": "seatColor(card.owner)", "shape": "\"disc\"" } }
```

- **Boards.** `type` is `"grid"` (hex and free-form graphs come later). Rows and columns are
  zero-based; row 0 is the top row. A board may have at most 400 spaces. Board ids share the
  one namespace with variables, zones and functions.
- **Spaces are places.** Every space is a stacked place with the key
  `"<boardId>@<row>,<col>"`; whose it is and who sees into it are the board's settings (32.2).
  All zone functions and commands work on spaces (`move(piece, s)`, `last(s)`, `count(s)`).
- **Starting on a space.** (For a board each player has, see 39.1.) A shared board's space key (`"<boardId>@<row>,<col>"`) may stand where a component set names its
  `zone`, and an item may say `at`: that key, or a list of keys in seat order for a set each player has (a seat with no entry
  starts in the set's `zone`). Pieces that start on a space do not "arrive" there: no `moved` rule fires.
- **Player pieces.** A component set with `"scope": "player"` is created once for each player; its `zone` must be a player zone, and every instance has the read-only property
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
| `s.row`, `s.col`, `s.board` | A space's row and column properties, and the board it is on: `space(s.board, s.row + 1, s.col)` is the space one row down, or `null` off the board. Moving in a direction is `go` and `ray` (12.2, 35.2) |
| `spaceOf(component)` | The space a component is on, or `null` |
| `seatColor(p)` | A palette colour for the player's seat: `red`, `blue`, `green`, `gold`, `dark`, `plain` (repeating) |

A board id used as a name resolves to a board reference (only meaningful as an argument to
these functions).

### 7.4 Projection additions

Replaced by 12.4.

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
interface CardView { /* … */ image: string | null }            // asset id (Superseded: see 19.1, images are now an ImageRef)
```

The engine resolves names to asset ids through the manifest; the renderer loads
`/api/assets/{id}`. `showGrid` defaults to `true`.

### 8.3 Asset storage and API

- Table `game_assets`: `Id`, `DefinitionId`, `OwnerId`, `Name`, `ContentType`, `Size`,
  `Data` (bytea), `CreatedAt`. Database storage is the simple choice for now; moving the
  bytes to blob storage later does not change the API.
- Limits: still PNG, JPEG or WebP only (checked by file signature, not just the declared
  type); 512 KB per file; 40 files and 8 MB per game. *Superseded: see 19.5 (3 MB per image, 120 images and 40 MB per game, 200 MB per owner, 4096 × 4096 pixels).*

| Endpoint | Body → Response |
|---|---|
| `GET /api/designer/definitions/{id}/assets` | → `[{ id, name, contentType, size }]` |
| `POST /api/designer/definitions/{id}/assets` | multipart form: `file`, `name` → `{ id, name, contentType, size }`; owner only |
| `DELETE /api/designer/definitions/{id}/assets/{assetId}` | owner only → 204 |
| `GET /api/assets/{assetId}` | → the image bytes; only for callers who may see the game (section 9) or are seated in a `custom` room whose options name that game, otherwise 404; `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, `Cache-Control: private, max-age=300` (*Superseded: see 19.5 and 19.6 for the `ETag` and `no-cache` headers, and for `width` and `height` in the responses*) |

Uploading does not change the definition; the designer adds the `{ name, id }` entry to
`assets` and saves.

**A picture in use is kept.** *Used* means named outright: a picture field whose whole value is `name` or `name#cell`. The
picture fields are `style.backgroundImage`, `style.cover`, `style.cardBackImage`, each value of `style.icons`, `image` of a
board's or zone's style, of a space, of a `picture` widget and of a prompt's choice, `icon` of a value, and in the editor's
notes a kind's `back`, `picture`, `symbol` and each value of `pictures`. In a look (`view.card.image`, `back`, `partImage`,
a `shows` entry's `image`, or its `value` when shown `as: "image"`, and a board's `view.space.image`) what is written is a
rule, and it names a picture only when it is one text and nothing else. Nothing else is read: not piece `props`, not labels,
not the text of rules.

The server goes to each of these fields where the format puts it; it does not look through the definition for keys. So what a
designer calls a zone, a board, a value or a word (`props`, `initial`, `options`, `meta`, `image`, anything) can neither hide
a picture nor pass for one. It is one pass over the definition. No path is kept for a use: each is a few words saying where
(a board's, zone's, space's or value's label, at most 80 characters; `the table`, `the cover`, `the backs`,
`the word <word>`, `the table layout`, `a question's choices`, `the faces of pieces`, `the look of spaces`, or the kind's
name for the editor's notes), an expansion's prefixed `an expansion: `. At most 20 different places are told for a picture,
with the number of fields that name it beside them.

Separately, a definition is said to **build picture names by rule** when a look holds anything but one text, or a rule calls
`addSpace`. Which pictures such rules come to cannot be listed, so it is one yes or no for the whole definition, given as
`mayBeUsedByRules`. Whether a rule calls `addSpace` is read by the engine's own reader of rules, from text or tree, never by
searching what is written; that reads every rule, so it alone is done in a check's slot (the server answers 429, the
assistant's tools `busy`, when none comes free), and never while the database or a lock is being waited for.

- **Whose definitions are read.** A picture is answered for, and a rename followed, through the game and those expansions
  of it that the **caller may edit** (their own, or ones they are an editor of). Every other expansion is left alone: it
  neither keeps the picture, nor is told of, nor is changed, whoever owns it. So an editor of a game learns nothing about
  the owner's private expansion and cannot rewrite it, and nobody is held back by an expansion they could not change.
- `DELETE …/assets/{assetId}` answers 409 with `usedIn` (at most 20 places, in words) and `usedInCount` while a field of
  those definitions names the picture under any name it is listed by. When nothing names it but `mayBeUsedByRules` holds,
  it answers 409 with `mayBeUsedByRules: true` until asked again with `?confirm=true`; asked with it, the rules are not read
  at all. 429 when the rules had to be read and no check's slot came free. On success: 200 `{ revision, mayBeUsedByRules }`
  (`mayBeUsedByRules` here is whether the delete was confirmed).
- **Open rooms do not stop a delete.** A room can open at any moment, so "no room is open" could only be checked too
  early to mean anything; and a picture that is gone never stops a game (below). The same holds for the bytes of pictures
  a game no longer lists, which are thrown away when an upload needs the room (a day or more old, and listed neither by
  the saved game nor by any expansion of it, whoever owns that).
- `POST /api/designer/picture-uses` `{ content, name }` → `{ uses: string[], usesCount, mayBeUsedByRules }` for a definition
  the editor holds, saved or not. The body may be as large as a definition may be saved (256 KB; 413 beyond). 429 as above.
- `PUT …/assets/{assetId}` (new bytes) answers with the picture and the game's new `revision`.
- Delete, replace and the assistant's rename each move the game (and, for delete and rename, each expansion read, which
  the caller may edit) on by one revision, in the same transaction as the check and the change. A save that read the game before loses with
  409, whichever of the two is written first.
- **A picture that is gone never stops a game.** A room keeps its own copy of the definition, so its views go on naming the
  picture's id; the bytes answer 404 and the table draws the piece's or place's words instead. A rule that comes to a name
  the game no longer lists gets no picture: a look gives none, and `addSpace` makes the space without one.

Copying a definition copies its assets and rewrites the ids in the
copy. Deleting a definition deletes its assets. Rooms already created keep their own copy of the definition but not the art, so after the owner (or an editor) deletes an image or the game, the image stops loading mid-game and the renderer falls back to the piece's text label.

---

## 9. Access control for game definitions

| Who | Can |
|---|---|
| Owner | Everything: edit, upload art, play, share, delete |
| Editor (member) | Edit, upload art, play |
| Tester (member) | See and play (beta testing); cannot edit |
| Any signed-in user | See and play **public** games and examples; copy them when `AllowCopy` is on |
| Admin | See everything; make any game private; delete any game |

- `game_definitions` gains `Visibility` (`"private"` default, or `"public"`) and `AllowCopy`
  (bool, default false; examples are always copyable). A game can only be made public while
  it is valid. Private games are visible only to the owner, members and admins.
- Table `game_definition_members`: `DefinitionId`, `UserId`, `Role` (`"editor"` | `"tester"`),
  `AddedAt`; unique on (`DefinitionId`, `UserId`).
- Every designer endpoint enforces these rules server-side and answers 404 (not 403) for a
  game the caller may not see.

| Endpoint | Body → Response |
|---|---|
| `PUT /api/designer/definitions/{id}/sharing` | `{ visibility, allowCopy }` → 204; owner or admin (an admin may only set `private`) |
| `GET /api/designer/definitions/{id}/members` | → `[{ userId, displayName, avatarUrl, role }]`; owner, editors, admin |
| `POST /api/designer/definitions/{id}/members` | `{ email, role }` → the member; owner only; 404 when no account has that email |
| `DELETE /api/designer/definitions/{id}/members/{userId}` | owner only (a member may remove themselves) → 204 |

`GET /definitions` returns the games the caller owns or is a member of, plus public games
and examples. Summaries and details add `visibility`, `allowCopy`, `ownerName` and
`myRole` (`"owner"` | `"editor"` | `"tester"` | `"viewer"`); `isMine` stays (true for the owner).

## 10. Results, player profiles and leaderboards

- **Contract (additive):** `public record GameResultEffect(IReadOnlyList<string> WinnerIds) : GameEffect;`
  in `Meepliton.Contracts`. A module may emit it alongside `GameOverEffect` when a game can
  have several winners or a draw (empty list). The custom module always emits it.
- **Recording:** when a game finishes, the dispatcher writes one `game_results` row per
  seated player inside the same transaction: `Id`, `RoomId`, `GameKey`, `GameName`,
  `PlayerId`, `Outcome` (`"win"` | `"loss"` | `"draw"`), `PlayerCount`, `FinishedAt`;
  unique on (`RoomId`, `PlayerId`). Winners come from `GameResultEffect` when present,
  otherwise from `GameOverEffect.WinnerId` (null = draw for everyone).
  `GameKey` is the module's game id for built-in games and `custom:<definitionId>` for
  data-defined games (name taken from the definition).
- **Endpoints** (signed-in users only; never expose email):

| Endpoint | Response |
|---|---|
| `GET /api/players/{id}` | `{ id, displayName, avatarUrl, memberSince, totals: { played, wins, draws, losses }, byGame: [{ gameKey, gameName, played, wins, draws, losses }], recent: [{ roomId, gameKey, gameName, outcome, playerCount, finishedAt }], designed: [{ id, name, description }] }` — `recent` is the last 20; `designed` lists the player's public games |
| `GET /api/leaderboard?game={gameKey}` | `{ games: [{ gameKey, gameName }], entries: [{ rank, playerId, displayName, avatarUrl, played, wins, winRate }] }` — omit `game` for all games; ranked by wins, then win rate, then fewer games; top 50 |

- **Frontend:** `/players/:id` (profile) and `/leaderboard`, linked from the lobby, the
  account page ("View my public profile") and the game-over panel.

---

## 11. Maps, rotating tiles and path calculations

Added so that route-building, network and tile-laying games (the families that
Ticket to Ride, Power Grid and Carcassonne belong to) use the same building blocks.
Auctions and price-ladder markets need nothing new: they are phases plus variables.

### 11.1 Map boards (graphs)

Replaced by 12.1 (a map is a board of `spaces` and `links`) and 12.2 (its functions). The `nodes` / `edges` form is no longer read.

### 11.2 Component state and rotation

A piece type's `vars` (33.1) are per-piece values that rules may change
(`tile.rotation = 1;`). They are
read like properties. Fixed `props` and the `owner` remain read-only.
`view.card.rotation` is an optional expression yielding quarter turns clockwise (0–3) used
only for drawing.

### 11.3 More list helpers

`drop(l, n)`, `without(l, v)` (removes the first match), `setAt(l, i, v)`, `repeat(v, n)`
(n ≤ 1000). `sum(l)`, `min(l)` and `max(l)` take a list of numbers (1.8).

### 11.4 Drawing connections, 11.5 Projection additions

Replaced by 12.3 and 12.4.

### 11.6 Original example games proving these families

The examples are original designs with their own names, maps and numbers — not
recreations of published games.

| Id | Family | What it proves |
|---|---|---|
| `ridge-lines` | Route claiming | Map board, coloured card sets paid to claim connections, hidden destination goals, longest-route bonus |
| `brownout` | Auction and network | Auction phase, price-ladder market, connection costs through the cheapest route, income table, turn order recalculated each round |
| `hedgerows` | Tile laying | Drawing tiles, laying them next to others on a grid, claiming and scoring connected stretches of one kind |

---

## 12. The generic model (supersedes the board and shape parts of sections 7 and 11)

**Design rule:** the engine knows six kinds of thing and nothing more specific —
**pieces** (components), **places** (zones and spaces), **links** between places,
**values** (variables), **flow** (phases) and **choices** (actions). A grid, a hex map, a
track, a route map, a card, a disc and a tile are all *presets* over these, never separate
engine features. Where this section conflicts with 7.1 (boards), 7.3, 7.4, 11.1, 11.4 or
11.5, this section wins. Sections 7.2, 11.2 and 11.3 stand unchanged.

### 12.1 Boards are spaces and links

```jsonc
"boards": [
  { "id": "grid", "label": "Board",
    "generate": { "kind": "grid", "rows": 8, "cols": 8, "diagonals": true } },

  { "id": "map", "label": "Map", "aspect": 1.5, "drawLinks": true, "linkPlaces": true,
    "spaces": [ { "id": "amber", "label": "Amberton", "x": 12, "y": 30,
                  "w": 6, "h": 6, "outline": "round", "props": { "region": 1 } } ],
    "links":  [ { "id": "amber-birch", "from": "amber", "to": "birch", "kind": "rail",
                  "props": { "length": 3, "color": "red" } } ] }
]
```

- A board has **spaces** and **links**. Both may be written out by hand, produced by a
  generator, or both (generated first, then the hand-written ones added).
- A space: `id`, optional `label`, position `x`,`y` (centre) and size `w`,`h` as percentages
  of the board's box, `outline` (`"rect"` default, `"round"`, `"hex"`, `"none"`) and `props`.
  Position, size and outline only affect drawing.
- A link: `from`, `to`, optional `id` (default `"<from>-<to>"`), `kind` (a free-form word,
  default `"link"`), `oneWay` (default false: usable in both directions) and `props`.
  Several links may join the same two spaces.
- `linkPlaces: true` makes every link a place too, so pieces can sit on connections and a
  connection can be an action's choice (a single link can opt in with `"place": true`).
  `drawLinks: true` draws links as lines.
- `aspect` is width ÷ height of the board's box (generators set it).
- Every space is a shared, public, stacked zone with key `"<boardId>@<spaceId>"`; a link
  that is a place has key `"<boardId>@~<linkId>"`.
- Limits: 400 spaces and 800 links per board. *Superseded: see 17 (Options, variants and expansions): the limit is now 3,000 links.*

**Generators** only write spaces and links for you:

| `kind` | Options | Space ids and props | Link kinds |
|---|---|---|---|
| `grid` | `rows`, `cols`, `diagonals` (default false) | `"<row>,<col>"`; props `row`, `col` (zero-based, row 0 at the top) | `n`, `e`, `s`, `w` (+ `ne`, `se`, `sw`, `nw` with diagonals); links are one-way per direction |
| `hex` | `rows`, `cols` (pointy-top, odd rows shifted right) | `"<row>,<col>"`; props `row`, `col` | `e`, `w`, `ne`, `nw`, `se`, `sw` |
| `track` | `count`, `loop` (default false) | `"0"` … `"<count-1>"`; prop `index` | `next`, `prev` |

### 12.2 Functions on spaces and links

A space or link value has read-only properties: `id`, `label`, `kind`
(`"space"` for spaces, the link's kind for links) and everything in its `props`.

| Function | Result |
|---|---|
| `spaces(board)`, `links(board)` | Everything on the board |
| `space(board, id)`, `link(board, id)` | One by id, or `null` |
| `linked(s)` / `linked(s, kind)` | Spaces one link away (optionally only along links of that kind) |
| `go(s, kind)` | The space reached along a link of that kind, or `null` |
| `ray(s, kind)` | Spaces reached by repeating `go` until it runs out (at most 400) |
| `linksAt(s)` | Links touching a space |
| `ends(link)` | The two spaces a link joins (`from`, then `to`) |
| `linksBetween(a, b)` | Links joining two spaces |
| `distance(a, b)` / `distance(a, b, l => int)` | Fewest links between two spaces, or with a cost the cheapest total, or `null`; costs must not be negative, and a cost of nothing closes the link (29.1) |
| `reachable(start, l => bool, s => bool)` | `start` and the spaces reachable from it, nearest first. Both tests are optional (`null` skips the first): which links may be used, which spaces may be entered (empty when `start` fails it) |
| `longestTrail(links, l => int)` | Greatest total weight of a continuous route through those links using none twice (at most 60 links; superseded: see 28) |
| `spaceOf(piece)` | The space or link a piece is on, or `null` |
| `spaceBefore(piece)` | The space or link a piece was on before the move being carried out first took it off a space; if it has not left one, as `spaceOf`. Forgotten when the move is done; never stored |

**Shorthands** for a board whose spaces carry `row` and `col` props (read as `s.row`, `s.col`) are in 7.3:
`space(board, row, col)`, `rows` and `cols`.

### 12.3 Piece looks

How a piece is drawn is data, not a fixed list of shapes. `view.card` holds expressions
(all optional, each evaluated with `card` bound):

| Key | Meaning |
|---|---|
| `label` | Text; always present as the accessible name and the fallback |
| `color` | A palette name or `#rgb` / `#rrggbb` |
| `image` | An asset name (section 8) |
| `outline` | `"rect"` (default) or `"round"` |
| `aspect` | Width ÷ height × 100 as an integer (default 70) |
| `rotation` | Quarter turns clockwise, 0–3 |
| `shape` | A preset that fills in outline and aspect: `"card"` (rect, 70), `"disc"` (round, 100), `"tile"` (rect, 200), `"square"` (rect, 100) |

`view.link.color` and `view.link.label` do the same for drawn links (`link` bound).

### 12.4 Projection (replaces 7.4 and 11.5)

```ts
interface BoardView { id: string; label: string; aspect: number
                      key?: string; owner?: string                    // only on one player's copy (32.2)
                      visibility?: 'owner' | 'hidden' | 'top'         // only when not public; then cards may be null
                      spaces: SpaceView[]; links: LinkView[] }
interface SpaceView { key: string; id: string; label: string
                      x: number; y: number; w: number; h: number     // percentages; x,y is the centre
                      outline: 'rect' | 'round' | 'hex' | 'none'
                      cards: CardView[] }                              // bottom → top
interface LinkView  { key: string | null                              // non-null when the link is a place
                      id: string; from: string; to: string            // space ids
                      kind: string; label: string | null; color: string | null
                      drawn: boolean; cards: CardView[] }
interface CardView  { id: string; label: string; color: string; image: string | null
                      outline: 'rect' | 'round'; aspect: number; rotation: number
                      props: Record<string, Json> }
```

Generated grid spaces are labelled `"row R, column C"` (one-based). `paramLabels` for a
space is its label; for a link, `"<from label> – <to label>"`. Links that are neither
drawn nor places are left out of the projection.

---

## 13. How rules are evaluated (supersedes the phase rules in section 2)

Games differ in *who may act when* and in *what kinds of rule exist*. The engine supports
them with one evaluation cycle rather than one feature per game style.

### 13.1 Kinds of rule

| Kind | Question it answers | Where it lives |
|---|---|---|
| Permission | Who may do this, and when? | A phase's `active` and `actions`; an action's `require` |
| Effect | What does doing it change? | An action's `effect` |
| Triggered | When *this happens*, what follows? | `rules` with `on: "moved" \| "changed" \| "acted" \| "turn"` |
| Standing | Whenever *this is true*, what must happen? (win, lose, clean-up) | `rules` with `on: "always"` |
| Derived | What is this value right now? | `functions`; variables with `compute` |
| Structure | What are the stages of play and the order of players? | `setup`, `phases`, `order`, `procedures` |
| Visibility | Who can see what? | One rule (33.2): `visibility` on containers and values, `counts`, `reveal` |
| Outcome | Who won, and with what score? | `endGame`, `result.score` |
| Chance | What is random? | `shuffle`, `random` |

### 13.2 Phases: who acts, and how

```jsonc
{ "id": "bid", "label": "Sealed bids", "prompt": "Choose your bid",
  "active": "filter(order, p => not p.passed)",   // expression: a player or a list of players
  "mode": "simultaneous",                          // "turns" (default) | "simultaneous"
  "actions": ["bid", "pass"],
  "rules": [ { "on": "entered", "do": "…" },      // also "left", "resumed", "timeout" (35.3)
             { "on": "resolved", "do": "…" } ],   // simultaneous only
  "resolveOrder": "order" }                        // simultaneous only; default is `order`
```

- `active` is an expression. The words `"current"` (default) and `"all"` remain as
  shorthands for `current` and `players`. Only active players have legal actions.
- **`turns` mode** — an accepted action takes effect immediately. With one active player
  this is ordinary turn-taking; with several it is "anyone may act, in any order"
  (trading, reactions, racing to respond).
- **`simultaneous` mode** — each active player secretly submits one action. A submission is
  checked against `require` and stored; other players only see *that* it was submitted, and
  a player may replace their own submission until everyone is in. A shown player value that an action of the stage writes
  as `me.name` is marked `"pending": true` in the view for each player who has submitted: its old value is about to be
  replaced, and a client shows it as hidden. Where **every** action of the stage sets `me.name` to what was chosen or to a
  fixed value, the value is last round's from the first choice on, so it is marked for every active player as soon as anyone
  has submitted. When every active player
  has submitted, the submissions are resolved one at a time in `resolveOrder` (each
  re-checked; one that is no longer allowed is skipped and logged), then the `resolved` rules run.
  If the phase does not change, a new round of submissions begins.
- "Each player acts once" needs no special mode: mark players done in a player variable
  and exclude them in `active`.

### 13.3 Moving between phases

| Command | Effect |
|---|---|
| `goto("phase")` | Replace the current phase |
| `enter("phase")` | Start a phase *on top of* the current one (a response window, an auction inside a turn) |
| `leave()` | End the phase started with `enter` and resume the one beneath (runs its `resumed` rules, not `entered`) |

Phase changes take effect after the running script finishes: the old phase's `left`
rules run, then the new phase's `entered` rules. Phases may be stacked at most 8 deep.

### 13.4 Triggered and standing rules

```jsonc
"rules": [
  { "id": "ladder", "on": "moved", "if": "to.jump != null", "do": "move(piece, space(track, to.jump));" },
  { "id": "win",    "on": "always", "if": "any(players, p => p.score >= 10)", "do": "endGame(…);" }
]
```

| `on` | Fires | Names bound for `if` / `do` |
|---|---|---|
| `"moved"` | After a piece changes place, or is removed by `destroy` (then `to` is nothing; `piece` can still be read) | `piece`, `from`, `to` |
| `"changed"` | After the value named in `of` changes (21.2) | `thing`, `player` (a player's value), `old`, `new` |
| `"acted"` | After an action's effect (optionally only the action named in `action`) | `me`, `action` |
| `"turn"` | After `current` changes | `previous` |
| `"started"` | Once, when setup is over and the first phase has been entered (after its `entered` rules) | — |
| `"always"` | Whenever its `if` is true once everything else has finished | — |
| `"entered"`, `"left"`, `"resumed"`, `"resolved"`, `"timeout"` | When that happens to a phase (35.3) | — |

A standing rule must make its own condition false (otherwise it fires until the limit).

### 13.5 The evaluation cycle

Every accepted action is processed as one unit:

1. **Check** — the game is not over, the player is active, the phase lists the action,
   parameters are among the candidates, every `require` holds.
2. **Do** — `turns`: run the `effect`. `simultaneous`: store the submission; if everyone is
   in, resolve them in order and run the `resolved` rules.
3. **React** — run triggered rules for each thing that happened, in the order it happened;
   for one event, rules run in definition order. Things that happen during a rule join the queue.
4. **Settle** — evaluate standing rules in definition order; when one fires, return to step 3.
5. **Advance** — apply a pending `goto` / `enter` / `leave` (`left` rules, then `entered` or
   `resumed`) and return to step 3.
6. **Finish** — when nothing is pending, save. If `endGame` was called, the game is over.

**Ending the turn after what it caused.** `current = next(current);` takes effect at once: a `moved` or `changed` rule set
off by the same script already sees the next player. `finishTurn();` only notes that the turn is to end. The script goes on,
and the turn is handed on (`current = next(current)`, then the `turn` rules as usual) when steps 3 to 5 have nothing left to
do; it then goes back to step 3.

- Asked more than once before it happens, the turn is handed on once. Asked again afterwards (by a `turn` rule), it ends
  that new turn too; the firing limits stop a rule that does this for ever.
- `endGame` anywhere in the same action wins: no turn is handed on.
- If something assigns `current` first (a rule, a standing rule), the request is dropped, so no one is skipped. That
  holds when it names the player already current: that player goes again.
  `goto`, `enter` and `leave` are applied first, with the same player still current.
- It may be written in an action's effect, any rule, a procedure or a question's answer. In `setup`, and in rules set off by
  what `setup` did, it does nothing. From the first phase's `entered` rules on it ends the first turn.
- A change of `current` made by `setup` chooses who starts; `turn` rules do not hear it. With `"endTurn": "manual"` (20.3) the change is held for "End
  turn" like any other.
- Asked by a standing rule, the turn is handed on as soon as that rule's script ends, so a rule about the current player
  ("whoever cannot act is skipped") is false for the next one. Any other standing rule is checked before a pending turn end.
- A question asked on the way does not delay it: the answer's script runs after the turn has ended.

If anything fails on the way — a rule error or a limit — the whole action is rejected and
nothing changes. `setup` followed by the first phase's `entered` rules runs through steps 3–6 too.

Extra limits: 200 triggered-rule firings and 50 standing-rule firings per action.

**Nobody to act.** A game never comes to rest where nothing can happen again.

- `next(p)` and `prev(p)` give `null` when the turn order is empty, and `current = null;` means it is nobody's turn. That
  is a change of turn like any other: a `turn` rule hears it (`{ "on": "turn", "if": "current == null", "do": "…" }`, with
  `previous`), and standing rules settle after it. This is where "when everyone is out, …" is written.
- At step 6, when the game is not over, **no player is active, no question is open, no clock is running and the phase has
  no side moves (31)**, no move could ever be made again. The action that would leave the game there is refused, like the
  phase with no actions that did not move on, and nothing changes:
  `Rule error: The game is stuck: nobody is left to act in phase 'play' (<cause>), and nothing is waiting. Add a rule for when that happens (on "turn" with current == null, or a standing rule), or end the game.`
  The cause is one of: `it is nobody's turn: every player has left the turn order, so next() gave nobody`; `it is nobody's
  turn: 'current' was set to nothing by rule 'x'` (naming the rule or action that did it); `its 'active' names no player`. A game that is left so by `setup` cannot be set up.
- The checker (`GameEngine.Simulate`, `tools/gamecheck`) counts each such game as a **dead end**, and lists
  `Dead end after '<action>': The game is stuck: …` with the cause.

**When nobody can do anything: `canAct(p)`.** True when `p` would have at least one legal move among the current phase's
actions if `p` were to act (every `require` and `check` rule is applied, whether or not `p` is active now). It is also true
while any question is open, and before the first phase begins (during `setup`). Side moves, "End turn" and take-backs do
not count. It stops at the first legal move and uses the step budget of the action being processed. It may not be used in
what itself decides whether a move is allowed (`require`, `from`, a `check` rule): that is a rule error.

**A move with nothing to move is not offered.** An action whose effect is only `move(…)` statements, with or without
`finishTurn()`, is refused ("There is nothing to move") while every one of those moves takes from nothing: an empty list or
place. So "draw two cards" goes away with the empty deck, and `canAct` is then false. An action that does anything else
as well is offered as before.

**A player who cannot move is passed over.** Once every rule has had its say (13.5, nothing left to react, settle or advance),
if the current player has no legal move and somebody else in `order` has one, the turn is handed on as by `finishTurn()` and
the log says `<name> cannot move`. It applies only in a `turns` phase whose `active` is `current`, with no side moves, time
limit, running timer, open question, held change of turn or anytime "End turn". A standing rule of the game's own runs first,
so one that deals with `not canAct(current)` replaces the default. When nobody can move, nothing is passed: a game ends that
with a rule of its own. To end a blocked game, or to skip in another way:

```jsonc
{ "id": "nobodyCanAct", "on": "always", "if": "not any(order, p => canAct(p))", "do": "endGame(…);" },
{ "id": "skipWhoCannot", "on": "always", "if": "current != null and not canAct(current)", "do": "current = next(current);" }
```

The order matters: the end comes first, or the skip would go round until the firing limit.

### 13.6 Procedures, order, teams, derived and hidden values

- **Procedures** — `"procedures": [ { "id": "dealHand", "params": ["n"], "body": "…" } ]`,
  called as a command (`dealHand(5);`). They may not call themselves, directly or indirectly.
- **Order** — the built-in `order` is the list of players still taking part, in turn order;
  it starts as seat order and is assignable (`order = sortBy(players, p => p.score);`,
  `order = without(order, p);`; `eliminate(p)` also ends the game for the last one left). `next(p)` and `prev(p)` follow
  `order`. `players` is always everyone.
- **Teams** — `p.team` is a built-in, assignable player value. `meta.teams: "seatParity"`
  only sets its starting value (`seat % 2`); `teammates(p)` is everyone else with the same
  non-null team.
- **Derived variables** — a variable with `"compute": "<expression>"` is recalculated when
  read and cannot be assigned (`player` is bound for player variables). Pieces, places and spaces have them too (37).
- **Hidden values, and `reveal`** — one rule, section 33.2.
- **Scores** — optional `"result": { "score": "player.score" }` records a score per player
  when the game ends (for rankings).
- **Clocks** — timed turns and real-time play need a server clock and are a later milestone.

### 13.7 Projection additions

```ts
interface CustomView { /* … */
  mode: 'turns' | 'simultaneous'
  submittedPlayerIds: string[]            // simultaneous: who has locked in a choice
  mySubmission: LegalAction | null }      // simultaneous: the viewer's own pending choice
interface Result { winners: string[]; scores: Record<string, number> | null }
```

In `simultaneous` mode `legalActions` stays populated for an active player after they
submit, so they can change their choice.

**Refused choices.** `refusedActions?: { type, label, params, paramLabels, reason }[]` follows `legalActions` (and
`legalActionsCut`): the choices the viewer is not allowed now, with the message of the first `require` or `check` rule that
refuses each. An action with a parameter of another kind is listed once for its leading picks, only when no completion at all passes, with the reason of the first one tried (when there is nothing to enter, of the first `require` that does not mention an input, else no entry); at most 500; absent when there are none, for a player
who may not act, and while a question is open. It is not used by `canAct`, bots or `Apply`, and never marks `legalActionsCut`.
It is a second listing: a choice appears only when the viewer's own look at the table (33.2) offers it too, so the list never
names anything they cannot see; its reason is the line that in fact refuses it, the same message `Apply` answers with. A
choice the pick's `from` leaves out has no reason and is not listed.

**The log.** `log` holds the lines this viewer was given, and `logTotal` (once old lines are dropped) how many they were ever
given. The engine's own lines (41.4) say to anyone but the mover only what this same projection showed them change: in every
game they are worked out from the viewer's view before the move and after it, and from nothing else.

### 13.8 Example games proving the evaluation model

Beyond the families in 11.6 (all original designs unless marked traditional):

| Id | What it proves |
|---|---|
| `four-in-a-row`, `reversi`, `checkers` (traditional) | Grid generator, links and rays, moving pieces, multi-step turns |
| `dominoes` (traditional) | Tiles, hidden hands, blocked-game result |
| `pig` (traditional) | Chance, push-your-luck |
| `snakes-and-ladders` (traditional) | Track generator, `moved` triggers |
| `night-market` | Simultaneous hidden picks, passing hands, set scoring |
| `tidepools` | Hex generator, `spread` for connected groups |
| `ridge-lines`, `brownout`, `hedgerows` | See 11.6; `brownout` also uses a sealed simultaneous bid and `enter` / `leave` |

## 14. Pressure tests at the extremes (additions to sections 12 and 13)

Two very different kinds of game were used to check that the model is not secretly
"cards on a table plus a board":

- **A symbol-spotting race** — no turns at all; every card shows many symbols; whoever first
  names the symbol two cards share wins the card.
- **A heavy company-building game** — each player privately builds a structure out of their
  own pieces (who works under whom), everyone reveals together, the structure decides what
  each player may do this round, pieces are trained into other pieces, supplies run out,
  and "first to achieve X" grants a permanent change to that player's rules.

What already covers them: a race is a `turns` phase with `active: "all"` (the first accepted
action changes the state; later ones are re-checked and rejected); private planning then a
joint reveal is owner-visible places plus a "ready" flag and a standing rule; permanent rule
changes are player variables read by `require`s, derived variables and functions; the long
fixed round sequence is ordinary phases.

What was missing, and is added here:

### 14.1 A piece can hold pieces

Any piece is also a place. `on(piece)` is the place "on this piece"; it works everywhere a
zone or space does (`move(x, on(boss))`, `count(on(tile))`, `last`, `shuffle`).
`holder(piece)` is the piece it sits on (or `null`); `spaceOf`/place lookups keep returning
the immediate place. Moving a piece carries everything on it. A piece may not be moved onto
itself or onto something it carries (rule error). Nesting is at most 8 deep. Visibility of
pieces on a piece follows the place the outermost piece is in, unless `reveal` says
otherwise. This one idea gives reporting structures, attachments, stacks that move
together, containers, tokens on tiles and tiles on tiles.

Place key in state and projection: `on@<pieceId>`. In `CustomView`, a `CardView` gains
`on: CardView[]` (omitted when empty; hidden pieces appear face-down as elsewhere).

### 14.2 Pieces can be made and removed during play

- `create("typeId", place)` / `create("typeId", place, n)` — makes new pieces of a declared
  piece type (ids `typeId#<counter>`, deterministic). Returns nothing; read them with
  `top`/`cards` as usual. Limit: 2,000 pieces alive per game (rule error beyond it).
- `destroy(piece)` — removes a piece (and everything on it) from the game. Removal counts as leaving: each removed piece
  fires `moved` with `from` = where it was and `to` = nothing, once it is out of that place. Until the action is over,
  rules can still read the removed piece (its kind, owner and values); after that a value that held it reads as nothing.
  Given a list or a place, each piece in it goes; given nothing (`null` or an empty list), nothing happens. A rule that
  means a move only, not a removal, tests `to != null`.
- `create` fires `moved` with `from = null`.

Unlimited supplies, generated tokens and markers no longer need a pre-counted pile.
Limited supplies stay what they were: a zone with a fixed number of pieces in it.

### 14.3 Sets

`intersect(a, b)` and `union(a, b)` (both keep first-seen order, no duplicates) join the list
functions; `distinct` and `without` exist. Piece
properties may be lists (`"symbols": ["sun","key","leaf"]`), so "the one symbol these two
cards share" is `first(intersect(a.symbols, b.symbols))`.

### 14.4 A piece face can be made of parts

A piece look may carry `parts`: an expression giving a list of values, plus optional
`partImage` / `partLabel` lambdas:

```jsonc
"view": { "card": { "parts": "card.symbols", "partImage": "s => s", "partLabel": "s => s" } }
```

The projection adds `parts: { value, label, image }[]` to the `CardView` (only when the
viewer can see the face). The renderer lays parts out itself (no coordinates to author).
When the viewer has a legal action with a parameter whose candidates include a part's
value, the part is a tap target for that value — so "tap the matching symbol" needs no
extra design work, and a keyboard/screen-reader user gets the same choices as a list.

### 14.5 Races are fair and stale taps are harmless

In a `turns` phase with several active players the server applies actions strictly in
arrival order, one at a time. An action that lost the race fails its `require` and is
rejected with the action's own message; nothing else happens to that player unless the
game's rules say so (a designer who wants a penalty for wrong guesses writes an action
whose `require` is loose and whose `effect` checks and penalises). No clock is involved;
timed rounds remain a later milestone (13.6).

### 14.6 Example games (original designs)

| Id | What it proves |
|---|---|
| `magpie` | Race with no turns, many-symbol faces, tap-a-part choices, sets |
| `lemonade-row` | Private structure of pieces on pieces, joint reveal, structure-driven permissions, training (swap a piece for another from a limited supply), first-to-achieve bonuses, `create`/`destroy` for demand markers |

## 15. Breadth additions from the mechanics audit

`docs/specs/mechanics-coverage.md` checks the model against 120 tabletop mechanics. This
section adopts its highest-ranked general additions. Everything here is a building block;
none of it is specific to a game, a shape or a genre.

### 15.1 Richer choices

An action may have up to 6 parameters. Each parameter has a `kind`:

| `kind` | The player gives | Fields |
|---|---|---|
| `"pick"` (default) | one candidate | `from` |
| `"pickMany"` | a set of candidates (no repeats, order ignored) | `from`, `min`, `max` (expressions; defaults 1 and `count(from)`) |
| `"order"` | some or all candidates in a chosen order; with `start` in place of `from`, picks that each depend on the one before (29.2) | `from`, `min`, `max` |
| `"number"` | a whole number | `min`, `max` (expressions, both required, span ≤ 1,000,000) |
| `"text"` | a short line of text | `maxLength` (1–80, default 40), optional `oneOf` (expression: a list of allowed words, compared case-insensitively) |

- In rules the value is a piece/place/value (`pick`), a list (`pickMany`, `order`), a
  number or a string. Text is trimmed, has control characters removed and is never
  interpreted as anything but text.
- `require`s see all parameters as before, so "these cards must form a run", "the bid must
  beat the high bid" and "the word must use your letters" are ordinary conditions.
- **Legal actions.** Enumerating every subset or number is impossible, so `LegalAction`
  becomes a description when an action has a non-`pick` parameter:
  `{ type, label, params: {…picks so far…}, inputs: [{ name, label, kind, candidates?, min?, max?, maxLength? }] }`.
  Actions made only of `pick` parameters keep being listed one per combination, as now.
  The engine guarantees an action is listed only if at least one completion passes every
  `require` when that can be established within a search budget (2,000 candidate
  completions); otherwise it is listed and may be rejected on submission.
- Text helpers: `length(s)`, `lower(s)`, `upper(s)`, `letters(s)` (list of one-character
  strings), `join(list, sep)`, `startsWith`, `endsWith`, `containsText`.
- Text typed by players is shown to other players only through `log` or a variable the
  rules put it in, and is always rendered as plain text.

### 15.2 Rules that live on pieces, and modifiers

Pieces can carry behaviour, so two hundred different cards do not need two hundred `if`s.

```jsonc
"components": [{ "id": "cards", "kind": "card",
  "abilities": {                                   // defaults for every piece of this type
    "onPlay": "",                                  // a script; `self` is the piece, `me` the acting player
    "worth":  "1" },                               // an expression
  "items": [
    { "id": "thief",  "abilities": { "onPlay": "move(last(next(me).hand), me.hand);" } },
    { "id": "banker", "abilities": { "worth": "count(me.hand)" },
      "rules": [ { "on": "turn", "if": "owner(self) == current", "do": "current.coins += 1;" } ],
      "modifiers": { "cost": "v => v - 1" } } ] }]
```

- **Abilities** — `run(piece, "name")` runs a script ability (extra arguments are bound as
  `args`); `ask(piece, "name")` evaluates an expression ability. A missing ability runs
  nothing / gives `null`. Abilities are declared per type (defaults) and per item (overrides).
- **Piece rules** — a piece's `rules` use the events of 13.4 and are live only while the
  piece is in a place whose zone/board is marked `"live": true` (for example the "in play"
  area; hands and decks normally are not). `self` is the piece. They run after the
  definition's own rules for the same event, in the order the pieces entered their places.
- **Modifiers** — `modified("cost", base)` (optionally `modified("cost", base, subject)`
  with `subject` bound in the modifier) passes `base` through the `cost` modifier of every
  live piece, in the same order. This is how a piece changes another rule: the rule asks.
- `owner(piece)` — the player who owns the place the piece is in (or `null`).
- Abilities, piece rules and modifiers obey every existing limit and the `random` ban in
  pure contexts (`ask`, `modified`).

### 15.3 Clocks

- `startTimer("name", seconds)` (1–86,400), `cancelTimer("name")`, `timeLeft("name")`
  (whole seconds, `null` when not running). A rule with `"on": "timer", "timer": "name"`
  fires when it runs out.
- A phase may set `"timeLimit": <expression in seconds>` and a rule `{ "on": "timeout", "do": "<script>" }`; the
  clock starts on entry and restarts when the active players change. In a `simultaneous`
  phase, running out resolves the submissions that are in.
- **How time enters a deterministic engine.** `Apply` takes the current time as an input.
  Timers are stored as due times in the state. Any connected player's client sends the
  built-in action `{ "type": "$tick" }` when a timer it can see is due; the engine fires
  every timer whose due time has passed (in due order) and rejects a tick that fires
  nothing. A game with nobody connected simply waits. No background service is needed.
- Projection: `timers: { name, dueAt (ISO time), label }[]` and `phaseDueAt`.
- The simulator advances a virtual clock when no player has a legal action or at random.

### 15.4 Options, and boards that grow

- **Options** — `"options": [ { "id": "length", "label": "Game length", "kind": "choice",
  "choices": [{ "value": "short", "label": "Short" }, …], "default": "short" } ]`; kinds
  `choice`, `number` (`min`, `max`) and `toggle`. The host sets them when creating the
  room; rules read `option.length`. Options may be used in `setup`, `generate` settings,
  component `count`s, and anywhere else an expression is allowed. Room options carry them
  as `{ definitionId, definition, options }`; unknown or out-of-range values fall back to
  the default.
- **Growing boards** — `addSpace(board, id, props)`, `addLink(board, a, b, props)`,
  `removeSpace(space)` (must be empty; removes its links), `removeLink(link)`. Spaces added
  in play take drawing positions from `x`, `y` in `props` when given, otherwise the
  renderer lays them out. Limits of 12.1 apply to the running total.

### 15.5 Standing prohibitions

A rule with `"on": "check"` is evaluated in step 1 of the cycle for every action (or only
the one named in `action`): `{ "on": "check", "if": "<condition>", "deny": "message" }`
rejects the action when the condition is true. `me`, `action` and the action's parameters
are bound. Piece rules (15.2) may be `check` rules, which is how a piece in play forbids
something. Replacing or interrupting an effect part-way through is not supported; games
that need a response window use `enter` / `leave`.

### 15.6 Maps

`map()` makes an empty map; `put(m, key, value)` returns a new map; `m[key]` / `get(m, key)`
reads (`null` when absent); `keys(m)`, `values(m)`, `has(m, key)`. Keys are strings, numbers,
players, pieces or places (stored by key). Variables may hold maps.

### 15.7 Still later (recorded in the audit, not in this section)

Automated opponents, per-viewer visibility on every place and private notices, undo,
spectators and seat replacement, state carried between plays, replacing an effect mid-way, and anything physical.
(*Superseded in part: undo is now specified in 20.2, and the simulator's bots are described in 17 (clocks and simulator).*)

## 16. Games, variants, expansions and tables

### 16.1 A game is rules; a table is one play of it

- A **game** (definition) holds everything about how to play: pieces, places, flow, rules,
  look and art. It has no players and no progress.
- A **table** (room) is one play. When a table is created the platform resolves the chosen
  variant (16.2–16.3) into one complete, normalised definition and stores that snapshot
  with the table, next to the table's own state (where every piece is, values, whose turn,
  random seed). From then on the table never looks at the game again.
- So editing, unpublishing or deleting a game never changes or breaks a table in progress,
  any number of tables of one game run at once, and two tables of the same game may be
  playing different variants.

### 16.2 Variants inside one game

Anything in a definition that has an `id` — a piece type, a single item in it, a zone, a
board, a space or link, a variable, an action, a phase, a rule, a procedure, an ability —
may carry `"when": "<expression>"`. (*Superseded in part: see 17, "Options, variants and expansions". `when` is read only on the elements of the listed arrays, not on abilities or modifiers.*) It is evaluated once, when the table is created, with
only `option.*` and `playerCount` available; when false the element is left out as if it
had never been written. Options (15.4) are what the host chooses, so:

```jsonc
"options": [ { "id": "harbour", "label": "Harbour buildings", "kind": "toggle", "default": false } ],
"components": [ { "id": "buildings", "items": [
  { "id": "mill" },
  { "id": "lighthouse", "when": "option.harbour" } ] } ],
"rules": [ { "id": "harbourBonus", "when": "option.harbour", "on": "always", "if": "…", "do": "…" } ]
```

"More buildings", "advanced rules", "two-player changes" and "short game" are all this one
mechanism. The validator checks the definition with every toggle off, every toggle on, and
each choice value once (not every combination), and reports which setting a problem
belongs to. The simulator takes option values.

### 16.3 Expansions as separate games

A definition may declare `"extends": "<definition id>"`. It is then an **expansion**: it
cannot be played alone. Its sections are merged onto the base when a table is created:

- an element whose `id` is new is added (after the base's elements of that section);
- an element whose `id` exists in the base replaces it whole;
- `"remove": ["section/id", …]` takes base elements out;
- `options`, `assets` and `style` merge the same way (an expansion brings its own art);
- several expansions apply in the order the host ticked them; an id added by two of them
  is an error reported before the table is created.

An expansion may be written by someone other than the base game's owner if the base allows
copying; it is listed under the base game, and its own sharing settings decide who may
use it. If a base game changes so that an expansion no longer validates against it, the
expansion is flagged and cannot be chosen until fixed. That check, made when the base is
saved, is of the expansion's default setting only (one compile for each expansion); its
other settings are checked when the expansion itself is saved and when a table is set up
with it. `when` (16.2) applies after merging.

### 16.4 Platform surface

- `POST /api/designer/definitions/{id}/play` takes `{ options?: {…}, expansions?: [ids] }`.
- `GET /api/designer/definitions/{id}` adds `options` (declared options) and
  `expansions: [{ id, name, ownerName, isValid }]` the caller may use.
- Room options become `{ definitionId, expansionIds, options, definition: <resolved> }`.
- Results and rankings are recorded against the base game; the variant used is kept with
  the result so rankings can later be filtered.
- Engine facade: `GameEngine.Resolve(baseJson, expansionJsons[], options, playerCount)`
  → resolved definition or diagnostics.

## 17. Settled details (decided while implementing sections 8, 11-13)

These close points the sections above left open. Each is covered by a test.

**Boards and styling**

- Contrast warnings (8.3) are only given when both colours of a pair are set; an unset colour has no default to judge.
- Generated space labels: "row R, column C" for grid and hex, "space N" for a track. Hand-written spaces default to `x` 50, `y` 50, `w` 6, `h` 6. A link's `label` is optional; `view.link.label` overrides it.
- Space ids match `^[A-Za-z0-9_][A-Za-z0-9_,.\-]*$`. A board cannot be named like a built-in function (`map` is one).
- The track generator also accepts `perRow` (layout only, additive). The layout is a snake that starts at the bottom left. A track with `"loop": true` and no `perRow` is drawn as a ring instead: spaces clockwise around an oval from the bottom, and the view's board carries `"loop": true` so a client can mark the direction.
- `ray` stops before revisiting a space. `linked` has no duplicates. `space(board, row, col)` is accepted as a second form.
- Limits are 400 spaces and 800 links per board. A 15 by 15 orthogonal grid has 840 links, so it does not fit; raise `EngineLimits.MaxLinksPerBoard` if such a board is wanted.
- `SpaceView` and `LinkView` carry a `count` of the pieces on them.

**Pieces and projection**

- `reveal(piece, players)` clears a piece's hidden flag once every player is shown it, and `reveal(piece, "nobody")` clears its reveal flag. A hidden or revealed piece makes `cards.length` differ from `count`.
- Piece `props` in the projection include the current values of the piece's `vars`.
- Plain zones answer `.id`, `.label` and `.kind` (`"zone"`) like spaces do.

**Evaluation**

- `enter` does not run the covered phase's `left` rules. `leave` runs the leaving phase's `left` rules, then the `resumed` rules of the phase beneath. A `goto` set by a `left` rule applies after the transition in progress.
- Any phase change clears pending submissions.
- Phase depth 8 counts the current phase.
- Submitters missing from `resolveOrder` resolve afterwards in seat order. A skipped submission logs `<Name>'s '<label>' was skipped: <reason>`, read only by that player (41.4).
- Once `endGame` has run, queued events are dropped and nothing else is evaluated. `result.score` is evaluated when the game finishes.
- `next` and `prev` follow `order`; a player who has left `order` (eliminated) is placed by seat. `teammates` and `opponents` follow `teams`.
- A procedure used where a value is expected is an error that says so; procedures cannot recurse.
- State JSON gained `stack`, `order`, `teams`, `pieces` and `submissions`, and `result.scores`.

**Pieces on pieces, creating and destroying (section 14)**

- A "piece type" for `create` is a component set. `count: 0` declares a type that only `create` makes. A set with a `product`, or one made for each player, cannot be created from; this is an error in the validator when the type is written as text, and a rule error otherwise.
- New pieces start with their set's fixed properties and the starting values of its `vars`. Ids are `type#N`; `N` counts every piece ever created in the game and is never reused, even after a `destroy`.
- Each created piece fires `moved` with `from` null, and triggered rules see it like any other move, so they count towards the limit of 200 triggered firings per action. A rule that must run once per batch should act on the batch (or `create` fewer pieces per action).
- `destroy` works on any piece, including those from the definition. Moved events still waiting for a destroyed piece are dropped;
  the one for its removal (no `to`) follows.
- State gains a `supply` object (`spawned`, `created`, `destroyed`) only once a game has created or destroyed something, so the state of other games is unchanged. Places on pieces appear in `zones` as `on@<pieceId>` only while they hold something.
- Stacking depth counts the outermost piece (8 pieces in all). Moving a stack counts what it carries. A stored state that stacks pieces in a loop, or deeper than 8, is refused.
- The place on a piece answers `id` (the piece's id), `kind` (`"piece"`) and no `label`.
- What lies on a piece is shown to a viewer whenever the outermost piece is shown by its place. `reveal` on the carried piece still applies.
- List-valued piece properties are flat lists of text, numbers or true/false. They are fixed properties, not values under `vars`.
- `partLabel` and `partImage` are the only expressions allowed to be a lambda outside a call; `card` is bound inside them as well. A face has at most 100 parts. `partImage` gives an asset name like `image` does; `partLabel` defaults to the value as text.
- Races needed nothing new: with `active: "all"` in a `turns` phase the second of two competing actions is rejected by its own `require` (tested with `SymbolRace`).

**Naming, list helpers and races (author requests)**

- A game with no pieces, or only per-player sets, is fine: the validator no longer warns "The game has no components".
- An id (zone, board, variable, procedure, parameter, function) may share its name with a built-in *function*, because functions are only used with brackets: `count` can be a variable and `count(list)` still calls the built-in. Names of built-in values (`me`, `current`, ...) and built-in commands (`move`, `log`, ...) are still refused, as is a clash between two things the designer wrote. When the designer's own *function* has a built-in's name, theirs wins everywhere in that game and the validator warns at the function's `id`; this means a built-in added later can never change an existing game. Locals that share a built-in function's name no longer draw the "hides" warning.
- `flatten(lists)` joins a list of lists (or zones) into one list. `allOn(piece)` lists what lies on a piece at every depth, each piece followed by what it carries. `groups(spaces, s => test, l => test)` keeps the spaces that pass the first test and splits them into connected groups (links in either direction join; only links that pass the optional second test, so `l.kind` can leave out corner steps; spaces must be on one board); groups are ordered by their first space and list their spaces in the order given.
- A pick that lost a race is reported with the action's `stale` text, or "Too late — that is no longer available." when several players may act in a `turns` phase; otherwise it is "not a valid choice" (tested).
- Every expression slot already accepts rule text, a parsed tree, or a plain number; part lambdas (`partLabel`, `partImage`) accept text or a `lambda` tree. The same holds for the slots 15.2 adds (see below).
- `tools/gamecheck` takes `--log` to print the last game's log even when all games finished.

**Rules on pieces (15.2)**

- A component set may carry `abilities` (name to script or expression), `rules` and `modifiers`, and may list `items`: kinds of piece inside the type, each with `id`, `count` (default: the set's own `count`), `props`, and its own `abilities`, `rules` and `modifiers`. Pieces made from an item have the set's properties, the item's laid over them, and a fixed property `item` holding the item id (you may not define `item` yourself). Product combinations multiply with items. A set with `count: 0` and items makes pieces only through `create`.
- Abilities and modifiers of an item replace those of the set with the same name; rules add up (the set's first, then the item's). Piece rules may omit `id` (they are named `<set>.<item>.rule<n>`); ids of piece rules must be unique among piece rules.
- An ability written as text is a script when it parses as one (empty text is an empty script) and an expression otherwise. A parsed tree is a script when it is an array and an expression otherwise (an object, or a plain number or true/false). Modifiers are lambdas, as text or as a `lambda` tree. The normalized form keeps abilities as trees, so it loads again to the same thing.
- `run(piece, "name", args...)` runs a script ability and `ask(piece, "name", args...)` reads an expression ability. `self` is the piece and `args` the extra values. Abilities see none of the caller's local names (like procedures), count as nested calls, and may not use `random` when they are expressions. A piece without the ability does nothing (`ask` gives nothing); using the wrong one of `run` and `ask` is a rule error. A literal name that no type or item declares is a validation error for `run` and `ask`, and a warning for `modified`.
- `modified("name", value, subject?)` passes the value through the modifier of that name on every live piece, in entry order; `self` and `subject` are bound in the modifier. `owner(piece)` is the player whose place the piece is in, looking through whatever it is stacked on.
- A piece is live when the zone or board it is in has `"live": true`; a piece on another piece is live where the outermost piece is. Piece rules run after the definition's rules for the same event, in the order the pieces entered their places (ties in definition order); a rule whose piece was destroyed or left play earlier in the same event is skipped. `check` and `always` rules on pieces work the same way.
- State keeps the order pieces entered places as `entered` (piece id to a rising number), only in games where some type or item has rules or modifiers, only when non-empty, and only changed when a piece changes place. Pieces that never moved come first, in definition order.
- `create("set/item", place)` makes a piece of an item; naming just the set is an error when the set has items. The state's `supply.created` entries gain `item` when there is one.
- A `function` or an action parameter may share a built-in command's name (a function or parameter only appears in expressions); variables, zones, boards and procedures may not.
- Function bodies, derived variables and procedures cannot see action parameters, so a function parameter that shares an action parameter's name no longer draws the "hides" warning.

**Standing rules and pending phase changes (trap)**

- Standing rules are evaluated (step 4) before a pending `goto`, `enter` or `leave` is applied (step 5). A rule that ends a round with `goto("next")` therefore does not stop other standing rules from seeing the state that is still in the old phase, and a standing rule that is true in the old phase keeps firing until it makes its own condition false. Recommended pattern: have the standing rule's `if` include the phase (`phase == "play" and ...`) and have its `do` change something that makes the condition false (or move on with `goto`, which is applied once the standing rules are quiet), so that it fires once and the phase change then takes over.

**How spaces look, and merging into generated boards**

- A space may carry `color` (a palette name or `#rgb` / `#rrggbb`) and `image` (an asset name listed in `assets`). A board may carry `"view": { "space": { "color", "image", "label" } }`: expressions with `space` bound, evaluated per viewer when the board is projected. An expression that gives nothing usable (null, or a colour or asset that does not exist) leaves the space's own value in place; `label` replaces the space's label when it gives a value. `SpaceView` carries `color` and `image` (asset id), both null when unset.
- A hand-written `spaces` entry whose id matches a generated space merges into it: whatever the entry states (label, x, y, w, h, outline, color, image) replaces the generated value, and its `props` are added over the generated ones (so `row` and `col` stay). The same holds for `links` by id (from, to, kind, label, oneWay, place, props). A link written without an id whose `from-to` equals a generated link's id also merges. Two hand-written entries with one id remain an error.

**Counts that depend on the table**

- A set's `count` (and an item's) may be an expression instead of a number. Only `playerCount` and the built-in functions may be used in it: no variables, zones, boards or the designer's own functions. It is worked out once, when the table is created, for shared and per-player sets alike, and must give a whole number from 0 to 2,000. The validator works it out for every player count the game allows and reports a count that fails or makes more than 2,000 pieces in all. `option.*` joins the names allowed here with the options work (15.4).
- An item without its own `count` uses its set's (number or expression). The normalized definition keeps an expression count as an expression, so a stored table builds the same pieces again.

**Speed (no change in behaviour)**

- Names and calls are resolved once per node and remembered; a lambda called over a list reuses one scope; `ray` only remembers visited spaces on boards where links of that kind can run in a circle; `count`, `first` and `last` read a zone without copying it. Every result, state and step count is unchanged (a 200-game Reversi run takes about half the time).



**Options, variants and expansions (stage D, sections 15.4 and 16)**

- `when` is honoured on elements of these arrays only: top-level `components`, `zones`, `boards`, `vars`, `functions`, `procedures`, `phases`, `rules`, `actions`; a component's `items` and `rules`; a board's `spaces` and `links`. It is not read on `require` entries (which use `when` as their own condition), abilities, modifiers or options. It sees `option` and `playerCount` only. Entries whose `when` is false are dropped, along with phase `actions` and `style.boards` entries that name them.
- A `when` on a hand-written space or link entry of a generated board works: the resolver drops the entry before the generated board is merged. `option.*` works in `count` expressions (stage C deferrals closed).
- `option` is a reserved name only in games that declare options. `option.x` for an unknown option, or bare `option`, is an error. A value from the host that is the wrong type or out of range falls back to the option's default. The resolved definition holds each option's chosen value as its `default`.
- Merging an expansion: it must have `extends`; a base with `extends` is rejected; an expansion validated alone reports an error at path `extends`. `remove` (entries such as `rules/fifty` or `components/type/item`) is applied first. Elements with a new id are added after the base's, elements with an existing id replace it in place, and two expansions adding the same new id is an error. `setup` is appended (text joined with a newline, otherwise the lists are joined). `style`, `view` and `result` are overlaid; `assets` merge by name; `options` merge by id. Only `meta.minPlayers` and `meta.maxPlayers` are taken from an expansion.
- Two stages: `GameEngine.Merge` joins and bakes options but keeps every `when`; `GameEngine.Resolve` also decides the `when`s for a player count and compiles. A `CompiledGame` whose `when` reads `playerCount` reports `DependsOnPlayerCount` and builds its table for the real seat count. The platform therefore stores the merged definition (with its `when`s) in the room in that case, and the normalized one otherwise.
- `GameEngine.Validate` checks a settings matrix: all toggles off and all on, each non-default choice, the smallest and largest number, and each other player count when a `when` reads `playerCount`. Every scenario must be clean. Problems from a non-default scenario are prefixed `With <setting>: ` and carry `Diagnostic.Setting`. Their paths refer to the resolved definition. `GameEngine.Compile` checks only the default setting.
- Growing boards: `addSpace(board, id, props?)`, `addLink(board, from, to, props?)`, `removeSpace(space)` (the space must be empty; its links go too) and `removeLink(link)`. `props` is a map built with `put(map(), "k", v)`. The edits live in the state under `boardEdits` (written only when there are any), so a saved game replays them. A board may have up to 3,000 links (was 800), enough for a 19 by 19 grid with diagonals.
- Platform: a room's options are `{ definitionId, expansionIds, options, definition }`. Example expansions extend the example's platform id (`"extends": "example-pig"`).

**Clocks, trace, explain and seed (stage E, section 15.3 and the builder's Try it)**

- **Time is an input.** `GameEngine.Apply(game, state, player, action, DateTimeOffset now, limits?, trace: false)` and `GameEngine.CreateInitialState(game, players, seed, DateTimeOffset now)` take the time; the engine never reads the system clock. The overloads without a time still work for every game without clocks; a game that starts a timer or has a phase `timeLimit` and is given no time refuses with "the host must tell the engine the current time" (an `InvalidOperationException` at creation, a rule-error rejection in `Apply`). The state remembers the latest time it was given and never goes back: an earlier `now` than the stored one is ignored, so a replayed or reordered call cannot rewind a clock. The same state, action and time always give the same result.
- **State.** `clock: { now, phaseDue?, phaseActive?, timers: [ { name, due, label } ] }`, times in milliseconds since 1970, written only while a timer or phase limit is running (other games' state is unchanged). Timers are listed by due time, then name. When the game ends all timers and the phase limit are dropped.
- **Commands and functions.** `startTimer(name, seconds, label?)`: name is text of 1-40 characters, seconds a whole number 1 to 86,400, label (default: the name) up to 40 characters; starting a running timer restarts it from the time the game was last told; at most 20 timers run at once. `cancelTimer(name)` does nothing for a timer that is not running. `timeLeft(name)` gives whole seconds rounded up (never negative) measured at the time the game was last told, or nothing; a view therefore shows `timeLeft` as of the last action or clock check, and clients count down from the due times in `timers`. All three work anywhere a command or function works (`timeLeft` also in views and requirements).
- **Rules.** `{ "on": "timer", "timer": "name", "do": ... }` runs when the timer runs out; `timer` is bound to the name. Rules on pieces may use it too. A timer that runs out is removed before its rules run, so a rule that wants a repeating timer calls `startTimer` again (the new time is counted from the time of the clock check, not from the old due time, so a late check never loops). The validator warns when no script starts a timer of that name (skipped when some `startTimer` has a computed name) and errors on literal seconds or names out of range.
- **Phase limits.** `timeLimit` (expression in seconds, evaluated with no names but variables and functions; nothing means no limit) and a `timeout` rule (35.3). The clock starts when the phase becomes the current one (also when `leave` resumes it) and starts again whenever the set of players who may act changes (typically each turn); it does not restart when the same players keep acting. When it runs out: in a `simultaneous` phase the submissions that are in are resolved first (in `resolveOrder`, then the `resolved` rules, even with none in), then the `timeout` rules run; then standing rules and a requested phase change are handled as usual, and if the phase did not change the clock starts again. A `timeout` rule on a phase without `timeLimit` is an error; `timeLimit` with neither a `timeout` nor a `resolved` rule is a warning.
- **`$tick`.** The built-in action `{ "type": "$tick" }` (no params; any params are ignored) is accepted from any seated player and rejected with "Nothing is due yet." unless a timer or phase limit is due at the time the host gave. It fires what is due in due order (a tie: the phase limit, then timers by name), running steps 3 to 6 of the cycle after each, at most `EngineLimits.MaxTimerFirings` (50) per check. ~~Ordinary actions do not fire due timers; only a clock check does.~~ (Superseded by 20.6: every action first fires what has run out.) It is never listed in `legalActions`.
- **Projection.** `timers: { name, label, dueAt }[]` (ISO 8601 UTC with milliseconds, only when some run) and `phaseDueAt` (only when the phase limit is running). Clocks are public to every viewer.
- **Simulator.** Games without clocks are simulated exactly as before (the virtual clock draws nothing from the bots). While any clock runs, the virtual clock starts at 2030-01-01 UTC, each bot action takes 1 to 8 seconds (drawn from the bots' own stream), whatever has run out is fired by a `$tick` from the first player before the next action, and when nobody has a legal action but a clock is running time jumps to the earliest due time (so "waiting it out" is not a dead end). Same seed, same games.
- **Platform.** `CustomGameModule` passes the server's own `TimeProvider` time to `CreateInitialState` and `Apply`; a client cannot choose the time. Clock checks are limited to one a second (a quicker one is rejected with "Clock checks are limited to one a second."; what counts is settled in 20.6); the engine rejects one when nothing is due. `POST /api/designer/preview` uses virtual time: the game starts at the moment of the request and each action may carry `afterSeconds` (0 to 604,800, default 0, since the action before); the response carries `now`, the virtual time after the last applied action.
- **Trace.** `ApplyResult.Trace` (`IReadOnlyList<TraceEntry>`, null unless `trace: true`) is `{ step, kind, text, ruleId?, path? }` in the order the cycle did things, also for a rejected action (up to the refusal). Steps and kinds: `check` (`accepted`, `refused`, `require`, `denied`, `tick`), `do` (`effect`, `submission`, `resolve`, `skipped`, `timer`, `timeout`, and `rule` for a `resolved` or `timeout` rule), `react` (`rule`), `settle` (`rule`), `advance` (`goto`, `enter`, `leave`, and `rule` for an `entered`, `left` or `resumed` rule), `finish` (`gameOver`, `clock`, `error`). `path` is the JSON path in the definition that was loaded (for a resolved game, the resolved definition): `actions[i]`, `actions[i].effect`, `rules[i]` or a piece rule's path, `phases[i]`, `phases[i].timeLimit`, `actions[i].require[j].when`, `rules[i].if` for a check rule. Only rules that fired are listed, not rules whose `if` was false. The preview endpoint returns them flattened as `{ index, seat, step, kind, ruleId, path, text }`, `index` being the action's position in the request.
- **Explain.** `GameEngine.Explain(game, state, playerId, actionId = null)` returns `ActionExplanation { Action, Label, Available, Kind?, Reason?, Path?, RuleId?, Param? }` for every action the current phase lists (or just the named one, even when not listed). `Kind`: `over`, `notInPhase`, `notActive`, `noCandidates` (with `Param`: the label of the parameter with nothing to choose), `require` (`Reason` is the requirement's message, `Path` its `when`), `denied` (`RuleId`, `Path` the rule's `if`), `error`. An action with parameters is available when some combination passes (at most 300 combinations are tried); otherwise the reason is the first refusal met. For every example game it agrees with `GetLegalActions`. The preview endpoint returns, per seat, `{ seat, action, label, available, kind, reason, path, ruleId, param, text }`.
- **Seed.** `CreateInitialState` already took an explicit seed; `GameEngine.ReadSeed(state)` reads it back from a stored state.
- **Simulation reports** gain `FirstGameLog` (every line the first game logged, at most 5,000, not just the last 50) and `EndReasons` (how many games each rule, action or phase script ended: `rule 'win'`, `action 'call'`, `phase script 'main'`, `time limit of phase 'spot'`); `gamecheck` prints both and labels its sample as the first game's.

**Findings from the honeycomb-hollow author**

- A property read such as `b.points` no longer counts as a call to a derived variable called `points` when some piece type or item has a property of that name (so `points` can be both). A true cycle between derived variables with no such piece property is still an error.
- The "hides an action parameter" warning is given only inside the action that has the parameter (its parameter lists, requirements and effect, and check rules that name it); a `var goods` in another action no longer warns.
- A modifier may be written `{ "apply": "v => ...", "owner": true }`: it then only applies where `owner(self)` is the `subject` given to `modified`. Plain lambdas are unchanged. The subject may be a map, whose fields are read as `subject.name`; `map.name` now works for any map value.
- `number` inputs do not consult `check` rules when listing ranges: `min` and `max` are the declared range, and a number that a `check` rule refuses is refused when it is sent (the same message as for any refused action). An author who wants the range trimmed writes it into `max`.

## 18. Table layout (how a game arranges itself on screen)

Playtests of the heavier games showed that a table with a map, two markets, several piles
and three values per player becomes one very long column. The designer decides the
arrangement; the engine only validates and passes it through.

### 18.1 What is shown

Every zone, board and variable may set `"display"`:

| `display` | Effect |
|---|---|
| `"pieces"` (default for zones and boards) | drawn in full |
| `"count"` | one compact line or chip: label and number of pieces |
| `"none"` | not drawn at all (supplies, discard heaps, bookkeeping values); still in the game and still usable by rules |

For variables the values are `"value"` (default), `"none"`. `display` never changes who may
*see* something (that is `visibility`); a hidden thing is simply not sent, an undisplayed
thing is sent but not drawn unless it becomes a target of a legal action, in which case the
renderer shows it for as long as it can be chosen.

### 18.2 Where things go

```jsonc
"table": {
  "areas": [                                   // desktop/tablet: a 12-column grid, rows grow to fit
    { "show": "valley",   "col": 1, "row": 1, "w": 8, "h": 2 },
    { "show": "coalMarket","col": 9, "row": 1, "w": 4 },
    { "show": "gasMarket", "col": 9, "row": 2, "w": 4 },
    { "show": "me",        "col": 1, "row": 3, "w": 8 },
    { "show": "players",   "col": 9, "row": 3, "w": 4 },
    { "show": "log",       "col": 9, "row": 4, "w": 4 } ],
  "phone": ["status", "valley", "me", "coalMarket", "gasMarket", "players", "log"],
  "playerPanel": ["money", "generators", "fuel"],   // order of values and zones inside each player's panel
  "group": [ { "label": "Markets", "show": ["coalMarket", "gasMarket"], "tabs": true } ]   // Superseded: see 18.4, a group needs an "id"
}
```

- `show` names a shared zone, a board, a `group`, or one of the built-in areas `status`
  (phase, prompt, shared values), `me` (the viewer's own panel), `players` (everyone
  else), `log`, `actions` (the action bar; by default it follows `me`).
- `col`/`row` are 1-based; `w` defaults to 12 and `h` to 1. Areas may not overlap
  (validator error; *Superseded: see 18.4, overlaps only warn*). Anything displayable that no area names is appended after the last
  row in definition order, so a partial layout never hides anything.
- `phone` is the top-to-bottom order below 700 px; anything not listed follows. Without
  `phone`, areas are ordered by row then column, with `me` moved directly after the first
  board or shared zone.
- `group` shows several things in one area, as tabs when `tabs` is true, otherwise stacked.
- With no `table` at all the renderer keeps its automatic layout.

### 18.3 Projection

```ts
interface CustomView { /* … */ table?: TableView }
interface TableView {
  areas: { show: string; col: number; row: number; w: number; h: number }[]
  phone: string[] | null
  playerPanel: string[] | null
  groups: { id: string; label: string; show: string[]; tabs: boolean }[]
}
// ZoneView, BoardView and VarView each gain `display`.
```

The builder's "Arrange" mode edits exactly this: drag areas on the 12-column grid, resize
them, choose what each shows, set a thing to full / count / hidden, and reorder the phone
list — each with a keyboard and menu equivalent.

### 18.4 Settled details (decided while implementing)

- **Groups need an `id`.** Areas, `phone` and other groups name a group by `id`; `label` defaults to the id and `tabs`
  to false. A group with no id, or an id equal to a zone, board, shown per-player value, built-in area or earlier group,
  is ignored with a warning. In a definition the key is `group`; in the projection it is `groups`.
- **`display` is sent only when it is not the default** (`pieces` for zones and boards, `value` for variables), on
  `ZoneView`, `BoardView` and `VarView` (player values included). Normalizing writes it under the same rule.
- **Everything about a layout is a warning except its shape.** Unknown names, an area for a per-player zone, a name used
  twice, a missing or non-numeric `col`/`row`, overlaps and off-grid areas (col 1-12, row 1-60, `w` 1-12, `h` 1-24,
  `col + w - 1 <= 12`) only warn. Errors: `table` not an object, `areas`, `group`, `phone`, `playerPanel` or a group's
  `show` not a list, and a `display` value outside its list.
- **What is passed on.** Areas that name something unknown, name a thing already placed, or lack a usable `col` and
  `row` are left out (the renderer would place them automatically anyway). Overlapping and off-grid areas are kept
  exactly as written, so the renderer is the one place that decides how to recover. `w` (12) and `h` (1) are filled in.
  `phone` and `playerPanel` are `null` when not written; unknown and repeated names are dropped from them.
- **`playerPanel` names** are per-player zones and per-player values that are shown (`show: true`). Group members and
  `phone` names are shared zones, boards, groups and the built-in areas. Per-player zones are never `show` targets.
- **`when` applies to `areas` and `group` entries** like any other element (evaluated once when the table is created),
  and an expansion's `table` is overlaid on the base's key by key (a list it writes replaces the base's list).
- **`view.card.mark`** is a text expression like `detail`: when it gives a non-empty text the face carries a small corner
  mark, and the text is part of the piece's accessible name.
- **`view.card.detail`** is a text expression, evaluated like `label` with `card` bound, projected on each `CardView` as
  `detail` only when it gives a non-empty text. The renderer shows it on focus, hover or tap, apart from the label.
  A `detail` containing a line break is also drawn on the face, a line each under the label, when all of it fits.

- **Superseded for games that opt in: see section 23.** When `table.widgets` is present the renderer uses only the widgets;
  `areas`, `group`, `phone` and `playerPanel` are still loaded and passed on (with one warning) but not drawn from.

## 19. Art-led games (sheets, full-art faces, icons, bigger boards)

Many games are loved for how they look. Section 8 lets a game use single images; this
section makes it practical to build a game whose pieces and boards are mostly artwork.
Everything here is presentation only and never affects rules.

### 19.1 Sheets

One uploaded image can hold many faces in a grid (a whole deck, a tile set, a set of icons).

```jsonc
"assets": [
  { "name": "deck", "id": "<assetId>", "sheet": { "cols": 13, "rows": 4 } },   // 52 cells
  { "name": "icons", "id": "<assetId>", "sheet": { "cols": 8, "rows": 1, "names": ["coin","wood","ore"] } }
]
```

- `sheet.cols` and `sheet.rows` are 1–40; a sheet has at most 400 cells. Cells are equal
  rectangles, numbered from 0, left to right then top to bottom. Optional `gap` and
  `margin` (pixels in the source image, default 0). Optional `names` gives cells names
  (same character rules as asset names); unnamed cells are addressed by number.
- Anywhere an asset name is accepted, a cell is written `"deck#17"` or `"icons#coin"`.
  `view.card.image`, `partImage`, a space's `image`, `style.cardBackImage` and the new
  icon slots accept it. A cell number out of range, or an unknown cell name, shows no
  image (a validation error when it is a literal in `style` or on a space).
- Projection: wherever the view carried an asset id string for an image it now carries
  an `ImageRef`: `{ id: string, cell?: { col, row, cols, rows, gap, margin } }`. `cell`
  is absent for a plain image. (This replaces the bare id string in `CardView.image`,
  `PartView.image`, `SpaceView.image`, `StyleView.backgroundImage`,
  `StyleView.cardBackImage` and `StyleView.boards[id].image`.)

### 19.2 Full-art faces

```jsonc
"view": { "card": { "image": "\"deck#\" + card.index", "face": "art" } }
```

- `face` is `"art"` (the image fills the whole face; the label is not drawn but remains
  the accessible name and the fallback if the image fails), `"framed"` (image with the
  label beneath it) or `"plain"` (today's behaviour; the default). It may be an
  expression returning one of those words.
- `view.card.back` is an expression giving the image for the piece when the viewer cannot
  see its face (per piece type card backs); `style.cardBackImage` remains the default.
- `view.card.backLabel` is a text expression written on the back of a piece the viewer is not shown (like `back`, it sees
  the piece itself, so it should say only what may be known). A place's view carries `backLabel` when all its unseen pieces say the same.
- `view.card.size` is `"s" | "m" | "l" | "xl"` or an expression returning one (default
  `"m"`); it scales the piece relative to its zone's base size. A component set may also
  state `aspect` as today.
- `index` is a fixed property on every piece: its position within its component set
  after `product` expansion, from 0. It is what a deck uses to pick its cell in a sheet.

### 19.3 Icons for values and words

- A variable may carry `"icon": "icons#coin"`. The view's `VarView` gains
  `icon?: ImageRef`; the renderer draws the icon with the number and keeps the label as
  the accessible name.
- `style.icons` maps a word to an image: `{ "coin": "icons#coin" }`. In labels, log lines,
  prompts and piece `detail`, the token `:coin:` is drawn as that icon with the word as
  its alternative text. Projection: `StyleView.icons: Record<string, ImageRef>`.

### 19.4 Boards as pictures

- `style.boards[id]` gains `"fit": "contain" | "cover" | "tile"` (default `contain`; `tile` repeats the picture under the spaces, each copy two spaces square, so it suits a board that grows),
  `"showSpaces": "always" | "hover" | "never"` (default `always`; with `never` or `hover`
  spaces are still focusable and targetable, and get a visible outline on focus, on hover
  and whenever they are legal targets), `"showLinks": boolean` (default `true`) and
  `"showLabels": boolean` (default `true`).
- A board's coordinate space is its picture: hand-placed spaces state `x`, `y` (and `w`,
  `h`) as percentages of the picture, as today. The board keeps the picture's aspect ratio.
- A zone may also carry a picture: `style.zones[id] = { "image": "player-mat", "fit" }` —
  the zone's pieces are laid out over it (a player mat, a market board).

### 19.5 Limits and storage

- One image: 3 MB. Images per game: 120. Total per game: 40 MB. Per owner: 200 MB.
  Pixel size at most 4096 × 4096 (checked from the header on upload, without decoding the
  whole image). Every size the file states is held to that: a WebP's canvas and the one image on it (a canvas with no
  image, or with one whose size cannot be read, is refused), and a JPEG has one frame (a second is refused). A JPEG may
  have at most 32 scans and 512 parts before its end; more is refused, since each scan is a pass over every pixel for
  whoever shows it. `GET /api/assets/{id}` answers `Content-Disposition: inline` with the picture's own name and type as
  the file name. Types are still (not animated) PNG, JPEG and WebP; no SVG, no GIF. A stored picture is rebuilt from a fixed list of parts, and every other part is left out without being known by name (EXIF, XMP, IPTC, comments, thumbnails, colour profiles, C2PA and whatever comes next). JPEG: a JFIF header written again without its thumbnail, Adobe's 12-byte colour transform, the tables (`DQT`, `DHT`, `DAC`), the frame, `DRI`, the scans with their restart markers, and the end; of EXIF only an orientation other than upright, written as a new 34-byte block. PNG: `IHDR`, `PLTE`, `tRNS`, `gAMA`, `sRGB`, `cHRM`, `IDAT`, `IEND`. WebP: `VP8X` (its flags cleared except transparency), `ALPH`, and the first `VP8 ` or `VP8L`. Colour profiles (`iCCP`, `ICCP`, JPEG `APP2`) are left out because their text can name a device; a wide-gamut picture is then shown as sRGB. The rebuild comes before the size is read, and a file not built as its type says is refused (400) and nothing is stored: a part that runs past the end of the file, a PNG whose first chunk is not a 13-byte `IHDR` or that has no `IDAT` or `IEND`, a JPEG with no frame before its scan or no scan, a WebP that does not start with its image or a 10-byte `VP8X` or holds no image. A WebP whose last chunk lacks its padding byte is accepted and padded; a JPEG cut off inside its last scan is given its end. A file ends where its picture does: whatever follows the first end of a JPEG, the `IEND` of a PNG or the length a WebP gives for itself is dropped.
- Upload response and the asset list gain `width` and `height`. `PUT
  /api/designer/definitions/{id}/assets/{assetId}` replaces an image's bytes in place
  (same id and name), so art can be improved without touching the rules.
- Asset responses carry a strong `ETag` and `Cache-Control: private, no-cache`, so a
  replaced image shows at once and an unchanged one costs a 304.
- Example games may ship art: files under `Examples/art/<gameId>/<name>.<ext>` are seeded
  as that example's assets.

### 19.6 Settled details (decided while implementing)

**Definition**
- A manifest entry may state its pixel size: `{ "name", "id", "width", "height", "sheet"? }` (both or neither, positive). The designer copies
  them from the upload response; the seeder writes them for example art. They are what lets the projection send a board picture's shape and a
  padded sheet's pixel size without waiting for the image. A replaced image (`PUT`) changes its size in the asset list but not in the manifest:
  the designer updates the entry.
- Sheet limits: `cols`, `rows` 1-40, at most 400 cells, `gap` and `margin` 0-4096. `names` are checked like asset names and may not be only digits
  (a number always means the cell with that number); at most one per cell; unnamed cells are addressed by number.
- An image text is `name` or `name#cell`. Literals in `style`, a space's `image` and a variable's `icon` are checked (unknown asset,
  `#cell` on a non-sheet, no such cell are errors with the JSON path); values that come from expressions, and the `image` given to `addSpace`, are not, and give no image when wrong.
- `view.card.face` / `size` literals are checked against their words; an expression giving another word means `plain` / `m`.
- `index` is built in on every piece: its position among the pieces its piece type makes, counting across items in item order, from 0, restarting
  for each player's own pieces. Pieces made during play (`create`) get the position of their item in the type, or 0. A property the designer
  declares called `index` wins. It is not part of the projected `props`, and is not used in the default label.
- `style.zones` keys are zone ids (a per-player zone's picture is used for every player's copy); removing a zone with an expansion removes its
  picture; `style.icons` words are 1-40 characters of `a-z 0-9 - _`.
- Expansions: `assets` merge by name (a replaced entry replaces its sheet too), `style` merges key by key including `icons`, `boards` and `zones`.

**Projection** (all `ImageRef`s are `{ id, cell? }`; `image` slots are `null` when there is no picture)
- `cell` is `{ col, row, cols, rows, gap, margin }`, plus `width` and `height` (pixels of the whole sheet) when `gap` or `margin` is not 0 and the
  manifest states the size.
- Written only when not the default: `CardView.face` (not `plain`), `size` (not `m`), `back`; `VarView.icon`; board style `fit` (not `contain`),
  `showSpaces` (not `always`), `showLinks` / `showLabels` (only `false`); zone style `fit` (not `contain`). Always written: `StyleView.icons`
  and `zones` (possibly `{}`), board style `image` and `showGrid`.
- `ZoneView.back` is the common back of the zone's pieces (`view.card.back` for each piece); omitted when the zone is empty, when no
  `view.card.back` exists, when it gives no picture, or when the pieces do not all agree, so the renderer uses `style.cardBackImage`.
  `view.card.back` sees the piece, so it should depend only on what its type reveals (a hidden piece's other properties must not be used).
- `BoardView.aspect` is the picture's width over height when the board's style image is a whole image (not a sheet cell) whose size the manifest
  states; otherwise the board's own `aspect`.

**Storage and API**
- `GET /api/assets/{id}` answers `If-None-Match` (strong tag = SHA-256 of the bytes; weak `W/` forms and `*` match) with `304` and no body,
  after the same access check as a full answer, so a stranger still gets `404`. Headers: `ETag`, `Cache-Control: private, no-cache`, `nosniff`,
  `Content-Security-Policy: sandbox`, `Cross-Origin-Resource-Policy: same-origin`.
- The per-game upload lock also covers `PUT`. Replacing gives back the old file's space before the 40 MB per game check; the 200 MB per owner check
  counts against whoever uploaded the image (`OwnerId`), and is skipped for administrators, like uploads.
- Image size is read from the header (PNG IHDR; GIF logical screen; JPEG first start-of-frame; WebP VP8, VP8L and VP8X). A file whose header cannot
  be read, or that is over 4096 on a side, is a `400`. Art uploaded before sizes were kept is measured the first time its game's art is listed.
- Example art: `src/Meepliton.Engine/Examples/art/<exampleId>/<name>.<png|jpg|webp|gif>`, embedded in the engine assembly
  (`ExampleDefinitions.ArtFor`). The seeder stores each as asset `<definitionId>-art-<name>` (owner `example`, so it counts against nobody),
  rewrites the manifest `id` (and adds `width`/`height`) of the entry with that name, updates a row when the bytes' hash changes and removes rows
  whose file is gone. The pictures are generated by `tools/art/*.cjs`.

## 20. Turn comfort: confirmations, ending your turn, and undo

Table games let you hover over a move, change your mind, and say "done". These are
engine features so every game gets them the same way; a designer only switches them on.

### 20.1 Confirm before acting

```jsonc
{ "id": "discardHand", "label": "Discard your hand", "confirm": "\"Discard all \" + count(me.hand) + \" cards?\"" }
```

- `confirm` on an action is `true` (a standard question naming the action and what was
  picked) or a text expression evaluated for the acting player with the action's
  parameters bound. The legal action carries `confirm: string` in the view; the client
  must show it and get a yes before sending. It is presentation: the engine does not
  require a second message (a client that skips it only skips its own safety net).
  *Superseded: see 20.5 and 20.6. The engine now holds the action and asks the question itself, as a prompt, so a client cannot skip it.*
- Each player also has a personal "Ask me before every move" setting kept by the client;
  it needs nothing from the game.
- `"confirm": "last"` is shorthand used on a phase or the game (`meta.confirm`): ask only
  when the action would end the player's turn or the game. (See 20.6 for how it decides, for `"confirm": false` on an action as an opt-out, and for `"confirm": "none"` on a phase.)

### 20.2 Undo

```jsonc
"meta": { "undo": "turn" }        // "none" (default) | "step" | "turn"
```

- With undo on, the engine keeps checkpoints for the player who is acting. `step` allows
  taking back the last action only; `turn` allows stepping back, one action at a time, to
  the start of the player's current turn (the moment they last became the only active
  player, or the phase was entered).
- The built-in action `{ "type": "$undo" }` appears in that player's legal actions (view:
  `undo: { available: true, label: "Take back: Play 7♠", steps: n }`) while a checkpoint
  exists. It restores the state from before their last action — pieces, values, log,
  timers and the random stream — and removes that action's log lines. *Superseded in part: see 20.6. The clock is kept, not restored, and the log gains the line "X took back: …".*
- A checkpoint is dropped, and with it every earlier one, as soon as the action could not
  honestly be taken back, which the engine detects by itself:
  - the action (or a rule it set off) used randomness: `shuffle`, `random`, or
    drawing from a place whose order the player cannot see;
  - it showed the player something they could not see before (a piece or value newly
    visible to them);
  - another player acted, submitted, or was asked something; or the active player changed;
  - a timer fired, or the game ended;
  - the action is marked `"undo": false` by the designer (a committed bid, say).
  An action marked `"undo": true` cannot override the automatic reasons.
- In `simultaneous` phases a player may take back their own submission until everyone has
  submitted (this exists today as re-submission; `$undo` withdraws it). *See 20.6: undo marks are not kept in simultaneous phases; the submission is withdrawn instead.*
- Checkpoints live in the room state (server side, never in a view), at most 30 per
  player turn and within the state size limit; when the limit is hit the oldest are
  dropped. Undo never crosses a turn boundary and is not a history browser.
- Results and rankings are unaffected: only the final state counts.

### 20.3 Ending your turn yourself

```jsonc
{ "id": "main", "active": "current", "endTurn": "manual", "actions": ["build", "trade", "buyCard"] }
```

- `endTurn` on a phase is `"auto"` (default: the turn passes when the rules pass it) or
  `"manual"`. With `manual`, when an action or rule would hand the turn on (an assignment
  to `current`, a `goto`, `leave` or `advance` that changes who is active, or `finish`),
  the engine holds that change as *pending*, and the player gets exactly two legal
  actions: `{ "type": "$endTurn" }` ("End turn") and, if undo allows, `$undo`. Nothing
  else may be done while a change is pending. On `$endTurn` the held change is applied,
  then `on: "turn"` rules and standing rules run as usual.
- A phase may also offer ending early: `"endTurn": { "mode": "manual", "anytime": true,
  "do": "current = next(me);" }` adds "End turn" as a normal choice at any point of the
  turn, running `do`.
- Rules that should wait for the end of the turn use `on: "turn"` (they already run when
  the turn changes). Standing (`always`) rules keep running after every action so the
  table stays truthful; a designer who wants a standing rule to wait writes
  `"settle": "turnEnd"` on it, and it is then checked only when the turn is handed on.
- View: `pendingEnd?: { label: string }` for the acting player while a change is held
  (e.g. "Your turn is done"), and other players see "… is finishing their turn". *Superseded: see 20.6. `pendingEnd` is dropped; the built-in "End turn" prompt replaces it.*
- `endTurn` belongs on a phase. It is not a key of `meta`. From a script, `endTurnNow()` ends the turn (20.6).
- With `manual`, a phase time limit applies the held end and runs no `timeout` rule (20.6).
- A phase time limit (15.3) still applies; on timeout a pending end is applied.

### 20.4 What the table shows

- A confirm dialog (or an inline "Yes, do it / No" bar on phones) with the game's wording.
- "Take back" and "End turn" in the action bar, always in the same place, with keyboard
  shortcuts announced in their accessible names; "End turn" is the default action when a
  change is pending. *Superseded: "End turn" is now the built-in prompt of 20.5 and 20.6, with the choices "End turn" and "Take back".*
- Other players see moves as they happen (they are real); when a move is taken back the
  table shows it reverting and the log says "Bob took back a move" (Bob alone reads which: 41.4).

### 20.5 Prompts: the game asks, a player answers (supersedes 20.1's client-only confirm)

A confirmation is not a special feature. It is the game putting something in front of a
player and waiting for a click — which is just another action. Prompts are that general
mechanism; "Are you sure?", "End turn", "Choose a card to discard", "Use your building's
power?" and "Which of these two do you keep?" are all prompts.

```jsonc
"prompts": [
  { "id": "sure",                                   // asked with prompt(me, "sure", "discard your hand"); the first form shown here, ask(me, "sure", { what: ... }), was superseded, see 20.6
    "text": "\"Really \" + what + \"?\"",
    "choices": [ { "id": "yes", "label": "Yes", "do": "resume();" },
                 { "id": "no",  "label": "No",  "do": "cancel();" } ] },
  { "id": "keepOne",
    "text": "\"Keep one of these\"",
    "pick": { "from": "me.offer", "count": 1 },     // the choices are pieces, shown as pieces
    "do": "move(picked, me.hand); move(me.offer, discard);" },
  { "id": "usePower",
    "text": "\"Use \" + building.label + \"?\"",
    "show": "building",                             // a piece drawn with the question
    "choices": [ { "id": "use", "label": "Use it", "do": "run(building, \"power\");" },
                 { "id": "skip", "label": "Not now" } ],
    "timeLimit": "20", "onTimeout": "skip" }
]
```

- **Asking.** The command `prompt(player, "id", { args })` (*Superseded: see 20.6, arguments are positional, matched to the prompt's `params`*) (in any effect, rule, routine or
  piece ability) puts a prompt on that player's stack and the rest of the current script
  keeps running to its end as usual; scripts never pause mid-statement. To ask *before*
  something happens, the asking action does only the asking and the prompt's choice does
  the work. `prompt(players, …)` asks several players at once (each answers their own).
- **While a prompt is open** for a player, their only legal actions are that prompt's
  choices (plus `$undo` when allowed). Other players' turns wait if the prompt is marked
  `"blocks": true` (default) and carry on if `false`. Prompts stack: an answer may ask again;
  the newest is answered first.
- **Answering** is an ordinary action: `{ "type": "$answer", "params": { "prompt": "<instance id>",
  "choice": "yes" } }` or with `picked` for a `pick` prompt (the same input kinds as 15.1:
  pick, pickMany, order, number, text; *the text input is declared with the key `entry`, see 20.6*). The choice's `do` runs with the prompt's args, the
  answer, and `me` bound; then React / Settle / Advance run as after any action.
- **Choices can be pieces.** `pick` shows real pieces from a place (or a list) as the
  things to click; `show` draws a piece or a place beside the question. A choice may carry
  `image` (an asset or sheet cell, section 19) so a prompt can be all artwork.
- **Held actions (confirmation).** `"confirm": <text or true>` on an action is shorthand:
  when the player takes the action the engine checks it is legal, holds it (nothing
  happens yet), and opens a built-in yes/no prompt with that text. "Yes" runs the held
  action exactly as if it had just been taken (it is re-checked; if it is no longer legal
  the player is told and nothing happens *Superseded: see 20.6, the player is told the reason and the prompt stays open*); "No" drops it. `resume()` and `cancel()` do the
  same from a designer's own prompt opened with `hold("promptId", { args })` (*positional values, see 20.6*) as the first
  statement of an action's effect. `meta.confirm: "last"` keeps its meaning using this.
- **Ending a turn** (20.3) is the same idea: the pending change is a built-in prompt
  whose choices are "End turn" and, when allowed, "Take back". A designer may replace it
  with their own prompt (`"endTurn": { "mode": "manual", "prompt": "myDone" }`).
- **View.** `prompts: [{ id, promptId, text, show?, choices: [{ id, label, image? }] | input,
  dueAt? }]` for the asked player (newest first); other players get
  `waitingOn: [{ player, text? }]` where `text` is present only if the prompt is declared
  `"public": true`. A prompt never shows a player anything they could not otherwise see
  unless the designer's own script reveals it.
- **Undo** treats an answer like any other action; opening a prompt for another player
  ends the asker's ability to take back.
- **Limits.** At most 20 open prompts per player and 200 in the room; a prompt nobody can
  answer (no choices, empty pick) is closed at once and its `onEmpty` script, if any, runs.
- Clocks: `timeLimit` / `onTimeout` (a choice id or a script) per prompt, using 15.3.

### 20.6 Settled details (decided while implementing)

- `prompt(player, "id", values...)` takes its arguments positionally, matched to the prompt's `params`. The language has no map literal, so the `{ args }` form is not used. The validator checks a literal prompt id exists and the value count equals `params`.
- A text-entry input is declared with the key `entry` (`text` is the question text).
- The command for ending your own turn from a script is `endTurnNow()`, because games may already have a procedure called `endTurn`.
- A pick input with no count (or count 1) is a single choice and is listed as one `$answer` per candidate with params `{ prompt, picked }`. Other inputs are listed once with an `inputs` description.
- `hold("prompt", values...)` must be the first statement of an effect. The cycle intercepts it before the effect runs. `resume()` re-checks the held action and runs it, `cancel()` drops it. At "Yes" a held action that is no longer legal is refused with the reason, and the prompt stays open (see 20.5), so the player can answer No or try again.
- A held action whose question cannot be asked (a `pick` with nothing to pick from) is not held: the question's `onEmpty` runs and then React, Settle and Advance follow, as after any script. The held action itself does not run (no `acted` event) unless `onEmpty` calls `resume()`, which re-checks it and lets it go ahead; `cancel()` or nothing drops it. With no `onEmpty` the move is accepted and nothing happens.
- A question that runs out of time does everything its `onTimeout` asks for, exactly as if the player had given that answer: `resume()` re-checks the held action and runs it, `cancel()` drops it, `endTurnNow()` hands the turn on. A held action that is no longer allowed is dropped and the clock check still counts (the question is closed either way). Each question that runs out is dealt with on its own, so several running out in one clock check never get in each other's way.
- An action's `confirm` text that works out to `""` or nothing (null) is not shown blank: the standard question is asked instead (without "This ends ..." unless `confirm: "last"` says so).
- `"confirm": false` on an action is an explicit opt-out: the action is never held by `meta.confirm: "last"` or a phase's `confirm: "last"`. Leaving `confirm` out means "follow the game or phase".
- A stored `place` value (a variable or a list of places) that names a board space or link that has since been removed reads as nothing (null), and as a null item inside a list, instead of a place that no longer exists.
- A number range written with plain numbers (prompt `number` or action number parameter) that is wider than 1,000,000 is a validation error ("A number range can be at most 1,000,000 wide ..."). A range worked out from game values is still checked when asked and is a rule error then.
- A bot (simulator) answering free text keeps to `maxLength` and, when `oneOf` is given, picks one of those words.
- `confirm: "last"` (meta or phase) dry-runs the action on a copy of the state to see whether it would end the game or the player's turn. Only then is the standard confirm prompt asked.
  - The question never depends on randomness or on anything the player has not seen. The copy has the same random stream and the same hidden pieces as the real game, so its answer is what will really happen. When the dry run used randomness, or moved or showed a piece the player could not see, nothing is predicted: the plain question ("Roll the die?") is asked every time the action is taken, with no "This ends ..." clause, whether or not the turn would end. A game where rolling may lose the turn therefore asks before every roll; a designer who does not want that sets `"confirm": "none"` on the phase or leaves `confirm: "last"` off.
- Manual end of turn: while a phase with `endTurn: "manual"` has a sole active player, changes of current player, `endGame` and phase changes are recorded as a hold instead of applied, and standing rules are paused. `current` still reads the old value. The first phase change is held only if it changes who is active; once a hold exists all later ones are held. A phase time limit applies the held end and skips the phase's `timeout` rules.
- `pendingEnd` is dropped. The built-in `$endTurn` prompt ("End turn" / "Take back") replaces it. "Take back" is routed to undo.
- `settle: "turnEnd"` standing rules run only when the turn was handed on.
- Undo marks live in the room state under `undo` and are never projected. They are dropped when: the random counter changed, the game ended, the action was `$tick` or `$endTurn`, the action says `"undo": false`, the phase is simultaneous, another player now has a prompt open, the active set was not exactly the actor before and after, or the actor learned something (a piece became visible to them, also when the same move hid it again and left them a glimpse of it (41.6), a piece they could not see moved, or a script read something they cannot see; see below). At most 30 marks are kept (1 in `step` mode); the oldest are dropped first when the state is too large.
- "Learned something" also covers values (20.2: "a piece or value newly visible"). While a move runs, the interpreter notes whether a script looked at something the acting player cannot see, and a move that did cannot be taken back (nor the moves before it):
  - a piece the player could not see when the move began, held as a value by a script (`last(deck)`, the item of a `filter` or `foreach` over a hidden place, a hidden piece picked as a parameter and then named in the effect), one of its properties, or one of its abilities;
  - a list of such pieces given by a function (`filter(deck, c => true)`);
  - a variable with `"visibility": "hidden"`, or another player's `"visibility": "owner"` variable.
  - What was read may reach the player as a public value, a log line, the words of a question or just which way an `if` went, so the read itself is what counts, wherever the result goes and whether or not it is used. This holds for a move that only asked a question too (its words may come from hidden data).
  - Not counted: how many pieces a hidden place holds (`count(deck)`), moving pieces without naming them (`move(place, …)`, `move(take(reverse(place), n), …)`; a hidden piece that moves is caught by the location check), a piece the player could see when the move began (also after the move itself put it out of sight), a piece made during the move, and anything read while the move was checked (`require`, `from`, check rules): that is already told by which moves are on offer.
  - The same note is taken in the dry run of `confirm: "last"`: a move that read hidden things gets the plain question, every time.
- Nobody acts after a deadline (15.3). Every action carries the host's time, and before an action other than `$tick` is looked at, everything that has run out by then (timers, the phase time limit, questions with a time limit) fires exactly as `$tick` would fire it, earliest first, each followed by React, Settle and Advance. The action is then judged against the game as it stands:
  - a player whose turn just timed out is told "It's not your turn."; an answer to a question that just ran out is told "That question is no longer open.";
  - an action that is still allowed goes ahead in the same step, and the stored state holds both what fired and the action. It cannot be taken back, and neither can the moves before it (a timer fired);
  - a refused action stores nothing, as always: what was due stays due and fires with the next action or clock check;
  - `$undo` is refused with "Time has run out, so that can no longer be taken back." while something is due;
  - an action from someone who is not seated fires nothing.
  - `$tick` is still what makes a deadline take effect when nobody acts; it is unchanged, and is still refused with "Nothing is due yet." when nothing has run out.
- The host's limit on clock checks (`CustomGameModule`): at most one `$tick` a second that fired something per room, and at most one `$tick` a second looked at per player. A check that was refused does not count against the room, so a check sent just before a deadline cannot make another player's check at the deadline "too soon".
- Taking back never buys time. A move cannot be taken back (nor the moves before it) when it started a clock: it started a timer or started one again, it asked a question that has a `timeLimit`, or a phase time limit began to run (a new phase, or the same phase with other players to act). Taken back and done again, each would get its full time once more. Stopping a timer can be taken back: the timer returns with the due time it always had, and fires at once if that has passed. A move made while clocks run, which starts none, can be taken back as before.
- Taking back keeps the clock, never lowers the log counters, bumps the turn counter, and adds the log line "X took back a move" (only the one who made the move reads which: 41.4). A confirmed prompt answer makes the mark the state before the question was asked. Simultaneous phases withdraw the submission.
- Bots never use `$undo`; they do answer prompts. The action log endpoint hides taken-back moves from everyone but the actor.
- The view field `undo` is `null` for non-actors. Prompt entries carry `param` (`"choice"` or `"picked"`) naming the answer parameter to send.

## 21. Properties with declared values, change rules on anything, and input mappings

Game-studio tools work from one idea: every thing has properties, each property has the
values it may take, and rules run when a value changes; player input arrives through
gestures and keys. The engine already had the core of this (values, piece state, rules on
`changed` / `moved`); this section makes it uniform.

### 21.1 Declared properties

*Where a value is declared is section 33.1: one `vars` list on every thing. This section keeps what a declaration may say.*

- `type` is `number` (optional `min`, `max`, `step`, `clamp`), `choice` (`values`, optional
  `labels`), `toggle`, `text` (optional `maxLength`), `player`, `piece` (optional `kind`),
  `place`, `list` (`of` another type, optional `max`) or `any` (the default when an entry
  gives only a bare `initial`).
- Assigning a value outside the declaration is a rule error (`clamp: true` on a number
  pins it to the range instead). The validator checks literals and initial values.
- The catalog and the builder use the declaration: a `choice` gets a dropdown wherever it
  is compared or set, a number gets a bounded field, and "cycle to the next value"
  (`next(thing.prop)` / `prev`) works on choices and bounded numbers, whatever the thing is.

### 21.2 Change rules on anything

```jsonc
{ "on": "changed", "of": "units.wounded", "if": "new == true", "do": "…" }   // piece state
{ "on": "changed", "of": "player.morale", "if": "new == 0", "do": "…" }      // same as var: "morale"
{ "on": "changed", "of": "market.open" }                                       // a place's value (a zone, a space or a link)
{ "on": "changed", "of": "count(discard)", "if": "new == 0", "do": "…" }      // a watched expression
```

- `of` names a declared property of a kind of thing; the rule fires after any thing's
  value of that property changes, with `thing` (the piece / player / place / space),
  `old` and `new` bound. `var: "x"` remains as shorthand.
- `of` may instead be a *watched expression* (at most 40 per game, each cheap): it is
  re-evaluated at the end of React, and the rule fires when its value differs from the
  last time it was evaluated. This covers "when the pile runs out", "when anyone's hand
  reaches 7", "when the number of towns owned changes".
- A **worked-out value** (a variable with `compute`) is watched by its name like a stored one, `"of": "player.total"` or
  `"of": "left"`: nothing stores it, so it is a watched expression underneath (and counts as one of the 40).
- A watched expression that speaks of **`player`** (`player.total`, `count(player.hand) >= 7`) is worked out for each
  player, and the rule fires once for each player whose value is no longer what it was, in seat order, with `player` and
  `thing` (that player), `old` and `new`. `"if": "new > 21"` therefore runs the rule once, at the move that takes a total
  over 21, for that player only. Its last values are kept as one list in seat order (`"watched": { "bust": [17, 0] }`),
  and each player's value has the 2,000 steps to itself. `me` stays an error in a watched value (the message points at
  `player`).
- Changes made during setup do not fire change rules. Assigning the same value is not a
  change. The cascade limits (200 triggered firings) apply as for every rule.
- Piece rules (15.2) may use `on: "changed"` with `of` naming one of their own properties.

### 21.3 Input mappings

Players never send raw mouse or keyboard events: the server decides every move, so input
always arrives as "this player wants to take this action". A designer maps gestures and
keys onto actions; the table offers them only when the action is legal.

```jsonc
"actions": [
  { "id": "play", "params": [ { "name": "card", "kind": "pick", "from": "me.hand" } ],
    "input": { "drag": { "piece": "card", "to": "discard" }, "key": "Enter" } },
  { "id": "move", "params": [ { "name": "unit", … }, { "name": "to", … } ],
    "input": { "drag": { "piece": "unit", "to": "to" } } },
  { "id": "endTurn", "input": { "key": "e" } },
  { "id": "rotate", "params": [ { "name": "tile", … } ], "input": { "key": "r", "gesture": "doubleClick" } }
]
```

- `drag`: dragging the piece named by one parameter onto the place, space or piece named
  by another parameter (or onto a fixed place id) takes the action with those values.
  Valid drop targets light up while dragging. Every drag has a click path (pick, then
  pick) and a keyboard path; drag is never the only way.
- `key`: a single key (letters, digits, `Enter`, `Space`, arrows) takes the action when it
  is legal and unambiguous; with parameters it applies to the focused or selected piece.
  Keys reserved by the platform or the browser are refused by the validator. The table
  shows the key beside the action and lists all keys under "Keys for this game".
- `gesture`: `"doubleClick"` or `"longPress"` on the piece named by the first parameter.
- `button: true`: the action is taken from its button. Pressing it either takes it (nothing to
  choose) or arms it, and only then are the spaces it offers clickable. Without it, an action
  whose parameters are on the table is taken by clicking them. A refusal of every choice for
  one reason is shown once, on the button's name.
- `hover` is not an action: `view.card.detail` (17/18) and `view.space.detail` give the text
  shown on hover, focus or tap.
- View: each legal action carries `input?: { drag?, key?, gesture? }` resolved to the
  parameter names; the client does the rest. Nothing here changes rules or legality.

### 21.4 Settled details

- A `vars` entry is declared when it carries `type`. A bare `initial` means `any`, exactly as before.
- When `initial` is left out: a number starts at `min`, else 0, pinned into range; a choice at its first value; a toggle false;
  text ""; a list []; everything else null.
- Null is allowed only when `initial` is null.
- Numbers are whole numbers. `clamp` pins to min/max only; a wrong `step` is always an error.
- Default `text.maxLength` is 200 (at most 1000). A `list` cannot hold lists; its `of` is a type name or a declaration, and
  its `max` is the most values it may hold (1 to 1000).
- A `place` value is stored as its key and read back as the place.
- `next(x.p)` and `prev(x.p)` wrap around; on a value with no declaration they mean players, as before.
- Fixed `props` do not take declarations yet.
- A board's `vars` are values of each space, or of each link with `"on": "link"`; a space's or link's own `initial` gives only
  starting values. Boards themselves have no values. A zone's `vars` are values of the zone (of every player's copy of a
  player zone).
- Who sees a place's value is its `visibility` (33.2). `market.state.open` is the same as `market.open`.
  A place's values appear in the state under `places` (only those that differ from their start) and in the view as `state` on
  the zone or space (only when it declares some).
- `piece` values are masked like ids in legal actions. So is every other projected value, declared or not: wherever a view shows the value of a variable, of a piece's `state` or of a place's `state`, the id of a piece the viewer cannot see is replaced by its `~` token, also inside lists and maps (values and keys). A value written the old way, with no `type`, can hold a piece just the same (`hint = last(deck)`), and ids follow definition order, so an id names the card. Ids of pieces the viewer can see are sent as they are. The stored state always keeps the real ids. A text value that happens to equal the id of a hidden piece (`"c4"`) is masked too; keep such text in a form that is not a piece id.
- The validator checks literals against every declaration of that name: assigning a literal that fits none is an error;
  comparing with one is a warning. A name that is also a fixed property somewhere is left alone.
- How `of` is resolved:
  1. On a piece rule, a bare name is one of the piece's own properties.
  2. Otherwise a bare name is a global; `player.x` and `game.x` are variables; `set.x`, `zone.x` and `board.x` are properties.
  3. Anything else is a watched expression.
  - Properties with no `type` can be watched. Piece rules cannot watch expressions.
- Change rules bind `thing`, `old` and `new`, and fire once for each change, in the order the changes happened.
  - `thing` is the piece, the place (the zone, a player's copy of a player zone, or the space) or the player; for a global
    variable it is nothing. `player` is bound as well for a player variable; `old` and `new` are read the way rules read the
    value (a stored place is the place).
  - A bare name in `of` may also be a player variable (`of: "morale"`). `x.state.p` is the same as `x.p`
    for every kind word. When a kind word is also the name of a shared variable (`leader.score`), `of` is a watched
    expression.
  - A kind word without that value is an error at `rules[i].of`: `'units' has no changeable property 'hp'; add it under
    its 'vars'.` (`There is no player variable 'luck'.` for `player.` and `game.`). A bare name that is nothing is `Unknown name 'zzz'.`
  - A change is only recorded when some rule watches that value of that kind of thing (33.1), so a game that watches
    nothing does no work for it.
  - A change is dropped, and fires nothing, when its piece is destroyed or its space is taken off the board before it is
    reacted to.
  - A rule on a piece that names one of its own values hears only about its own piece, and only while the piece is in a live
    place (15.2). Written as `units.wounded` it hears about every piece of the type.
- A game that calls `endGame` during `setup` is over at once: its phase is the first phase (which is not entered, so its `entered` rules do not run), the view shows the result, and no actions are legal.
- "Setup" means the `setup` script only. Its variable and property changes fire nothing; `moved` still fires.
  Rules that run because setup moved a piece, and the first phase's `entered` rules, come after setup: what they change fires.
- A watched value is checked after each React round in which a script ran, in definition order. A change made and undone
  within one round does not fire.
  - "A script ran" is read widely: the values are worked out again whenever React has nothing left to do and anything was
    done since the last time (an effect, a rule, a phase change, a held turn handed on, a clock running out, an answer).
    Every action starts that way, so a change made outside the cycle (a move taken back, a withdrawn choice) is seen by the
    next action.
  - All watched values are worked out first, then the rules of those that changed fire in definition order, each with the
    `old` and `new` found then. They are checked again after those rules ran. Standing rules wait until no watched value
    changes. Nothing is checked once the game is over.
  - A watched value belongs to the game, not to a player or an event: `me` and `random` are validator errors in it, and it
    sees no event names. Its rule sees `old` and `new` (no `thing`). Only the game's own `rules` may watch an expression.
- The first value seen is the baseline (taken right after setup). It is stored in `watched`, never shown to players, and
  restored by undo.
  - State: `"watched": { "<rule id>": value }`, in rule order, only in games that watch something; it is part of every undo
    mark. A stored state with no value for a rule takes the first value it works out as the baseline, without firing.
  - The value is kept the way values travel: a place is its key, a piece or player its id. It must be storable (a number,
    text, true/false, or a list or map of those); a board is a rule error.
- A watched value may take at most 2,000 steps; at most 40 rules may watch an expression. Firings count towards the
  200 triggered-rule limit.
  - The 2,000 steps are for each time one value is worked out, and also count towards the action's 100,000. Going over
    rejects the action: `The watched value of rule 'x' took more than 2,000 steps; watch something simpler.` An error in
    the expression rejects it with `The watched value of rule 'x' could not be worked out: …` (at game creation, the game
    cannot be set up). The limits are `EngineLimits.MaxWatchSteps` and `MaxWatchedExpressions`.
- Two bundled examples use this section. Checkers declares `king`, `chain` and `quiet`, crowns through a rule on
  `men.king` (the effect sets the value; the rule puts the crown on and writes the log line, so "… is crowned a king!" now
  follows the line for the move), and drags a piece to where it lands. Crazy Eights declares the suit to match as a choice,
  watches `count(deck)` to say when the draw pile is empty, and maps a drag onto the discard pile, a double click, and the
  keys `d` and `p`.
- Keys are one lower-case letter or digit, Enter, Space or an arrow. `z`, Escape, Tab and `?` are reserved.
- A drag's `to` is a parameter, a shared zone id, or `board@space`.
- A gesture names its piece as the first parameter; the view sends `{kind, piece}`.

---

## 22. Editor data: the `builder` key

An optional root key, `builder`, lets the no-code block builder keep its own notes inside a game definition (which visual
block produced which rules, with what settings, and the typed inputs of calculations). The engine does not read inside it.

- It must be an object when present (`null`, a list, text or a number is an error). Its size is limited to 128 KB
  (`EngineLimits.MaxBuilderBytes`) and its nesting to 120 levels, the same as rule trees; both give an error in plain words
  on the path `builder`. It still counts towards the 256 KB limit on the whole definition.
- It raises no "Unknown property" warning, and nothing in it is loaded, bound, normalized or run. It is therefore absent from
  the normalized definition, the content hash, the starting state, the stored definition of a table and every player view.
  Two definitions that differ only in `builder` give the same hash, the same starting state and the same views.
- Merging (16.3) drops it: neither the base game's nor an expansion's `builder` reaches the merged definition.
- The designer saves and returns it unchanged for anyone who can edit the game, and "make a copy" keeps it. An expansion
  starts without one.
- Setup statements (and any other AST node) may carry an `id` such as `"bld:b3:0"` (1.3). It is kept in the normalized AST and
  ignored when playing. Rule text has no place for an id, so `/format` accepts nodes with ids but prints them without, and
  `/parse` gives none; ids live in the AST form only.

## 23. The free table: `table.widgets`

A game may arrange its table as a list of **widgets**: rectangles on a square-cell grid, each showing one thing the player
view already contains (a board, a zone, a value, the turn line, the log, the action bar, a note, a picture). It is the
designer's choice per game: a definition without `table.widgets` loads, normalizes, hashes, starts and projects exactly as
before. Like all of `table`, widgets are **presentation only**: never read by rules, setup, state, legal actions or what a
view contains. The automatic arrangement for games with no widgets, the phone derivation and how a designer arranges the table by hand are
in 41.5.

### 23.1 Shape

```jsonc
"table": {
  "widgets": [
    { "id": "hand", "type": "zone", "of": "hand", "seat": "me", "label": "Your hand", "frame": "panel", "fit": "scroll", "layer": "back",
      "wide":  { "x": 1, "y": 13, "w": 16, "h": 6 },     // or "hide"
      "phone": { "x": 1, "y": 9,  "w": 8,  "h": 5 } }    // optional: rectangle, "hide", or absent
  ]
}
```

| Key | Meaning |
|---|---|
| `id` | Required, unique among widgets, 1-40 characters from `A-Za-z0-9_-`. |
| `type` | `board`, `zone`, `tabs`, `me`, `players`, `value`, `values`, `turn`, `title`, `clock`, `log`, `actions`, `button`, `text`, `picture`. |
| `of` | `board`: a board id. `zone`: a zone id (shared, or per-player). `value`: a variable id (global, or per-player). `button`: an action id, or `$undo` / `$endTurn`. Not used by other types. |
| `seat` | `zone` and `value` only: `me`, `others` or `all`. Meaningful only for a per-player zone or variable, where it defaults to `me`. |
| `label` | Heading text, or `false` for no visible heading. |
| `frame`, `fit`, `layer` | `panel` or `plain`; `fit` or `scroll`; `back` or `front` (absent: normal layer). Defaults belong to the renderer. |
| `wide`, `phone` | A rectangle `{ x, y, w, h }`, or `"hide"` (not drawn in that layout), or absent. |
| `show` | `tabs`: shared zone and board ids. `me` and `players`: per-player zone and variable ids. `values`: shared variable ids. Order is kept; an absent list means "all". |
| `status` | `turn` only: false hides the status line. |
| `text` | `text` only, at most 1,000 characters. |
| `image`, `alt` | `picture` only: an asset (`name` or `sheet#cell`, as everywhere in `style`), and its description (empty for a decoration). |
| `when` | Like every element (15.4, 16.2): worked out once, when the table is created, from the options and `playerCount` only, then removed. |

Grids: **wide** is 24 columns (`x` 1-24, `w` 1-24, `x + w - 1 <= 24`, `y` 1-400, `h` 1-80). **Phone** is 8 columns (`x` 1-8,
`w` 1-8, `x + w - 1 <= 8`, `y` 1-600, `h` 1-80). Cells are square in both. At most 150 widgets.

### 23.2 What is an error, what is a warning

- **Errors (shape and size only):** `table.widgets` is not a list; more than 150 widgets. `null` means "no widgets".
- **Warning, widget dropped:** not an object; `id` missing, malformed or already used by an earlier widget; `type` missing.
- **Warning, widget kept:** an unknown `type` (a newer client may draw it; this one draws nothing; only `of` and the common keys
  are kept); `of` naming something that does not exist, or missing where the type needs one (the renderer draws nothing and
  the builder shows a "Missing" ghost to delete); `seat` or other keys that do not belong to the type, and bad values for
  `seat`, `label`, `frame`, `fit`, `layer`, `status`, `text`, `image`, `alt` or `show` (the key is dropped, the widget stays);
  unknown names in `show` (dropped); an `image` that names no asset; text over 1,000 characters (cut).
- **Warning, rectangle fixed:** a number that is not whole is rounded; a rectangle outside its grid is clamped into it (`w`
  and `h` first, then `x`, moved left if `x + w - 1` is too far right, then `y`) and the warning says where it went. A
  rectangle missing any of `x`, `y`, `w`, `h` (or not an object or `"hide"`) is dropped: the widget is then "absent" in that
  layout and the renderer places it.
- **Warning, overlap:** two normal-layer widgets (no `layer`) sharing cells in the same layout, wide or phone. `back` and
  `front` widgets may overlap anything. Both are kept as written.
- **Beside the old settings:** `areas`, `group`, `phone` or `playerPanel` together with `widgets` give one warning,
  "Ignored: the table uses widgets"; they are still loaded and passed on.

### 23.3 Normalizing, hashing, projecting

- `table.widgets` is written after `groups`/`group`, **only when the definition has the key**, each widget with only the keys
  it was written with after the fixes in 23.2, in this order: `id`, `type`, `of`, `seat`, `label`, `frame`, `fit`, `layer`,
  `wide`, `phone`, `show`, `status`, `text`, `image`, `alt`. One default is filled in: a per-player `zone`/`value` with no
  `seat` gets `"seat": "me"`. A key whose value was invalid is gone. `"hide"` stays `"hide"`; `"label": false` stays false.
  An empty list stays an empty list ("the designer deleted everything"). Normalizing the result again changes nothing.
- The normalized definition is hashed and stored like any other part of `table`, so a running table keeps its layout.
- The player view's `table` gains `widgets` (same shape, same order) **only when the definition has the key**. One
  difference: a picture's `image` is sent as the asset reference every other view image uses (`{ "id", "cell"? }`), and left
  out when it names no asset. A widget carries no game data: it names things, the view already holds what they show, and
  hidden or owner-only zones are masked exactly as without the widget. Two games that differ only in `table.widgets` have the
  same starting state apart from the embedded definition, the same state after any actions, and the same views apart from `table`.

```ts
interface TableView { areas: ...; phone: ...; playerPanel: ...; groups: ...; widgets?: WidgetView[] }
type WidgetRect = { x: number; y: number; w: number; h: number }
interface WidgetView {
  id: string; type: string                         // type is a plain string: unknown types are passed on
  of?: string; seat?: 'me' | 'others' | 'all'
  label?: string | false; frame?: 'panel' | 'plain'; fit?: 'fit' | 'scroll'; layer?: 'back' | 'front'
  wide?: WidgetRect | 'hide'; phone?: WidgetRect | 'hide'
  show?: string[]; status?: boolean; text?: string
  image?: { id: string; cell?: unknown }; alt?: string
}
```

### 23.4 Options and expansions

`when` is allowed on `table.widgets` entries (a widget for a rule option, a different layout per player count). An
expansion's `table` is overlaid key by key (18.4): one that writes `widgets` replaces the base's list as a whole; one that does
not keeps the base's, and what it adds appears through the renderer's safety net, not through the engine. To add one widget
an expansion must repeat the list.

## 24. Lists of moves that are cut short, and limits that never depend on the machine

### 24.1 A list of moves says when it is not complete

The list of a player's legal moves holds at most 500 (`EngineLimits.MaxLegalActions`) and is worked out within the action
step budget (100,000). Before this section both limits cut the list silently.

- **What is cut.** `count`: the list holds 500 moves and at least one more legal move exists (or could not be ruled out before
  the step budget ran out). `steps`: the step budget ran out before the list held 500. A list of exactly 500 moves with nothing
  left over is complete and is not marked. The same holds for the candidates of one input (`inputs[].candidates`, 15.1) and for
  the pieces a question offers (20.5): more than 500 candidates marks the list `count`.
- **A move that is not listed can still be played.** `Apply` checks the move that was sent against its own parameters'
  candidates and requirements, never against the list. A cut list hides moves from players and bots; it forbids none.
- **Engine.** `GameEngine.ListLegalActions(game, state, playerId, limits?)` returns
  `LegalActionList { Actions, Cut, Message }`: `Cut` is `null`, `"count"` or `"steps"`; `Message` is a sentence for people, null
  when `Cut` is null. `GetLegalActions` is unchanged and returns `Actions`.
- **View.** `legalActionsCut: "count" | "steps"` is written right after `legalActions`, **only when that viewer's list was cut**.
  A view of a complete list is byte-for-byte what it was. It says something about the viewer's own choices only.
- **Order of the list** is unchanged: actions in the phase's order, candidates in the order `from` gives them, the first
  parameter varying slowest. The first 500 are therefore always the same 500 for the same state.
- **Simulator and gamecheck.** `SimulationReport.ListingCuts` counts the lists cut by `count` that the bots were given. It is
  not a failure (the games go on) and `gamecheck` prints one `note:` line when it is above zero. A list cut by `steps` is, as
  before, a limit hit: it is reported in `RuleErrors` and `LimitHits`, and the simulated game stops.
- **Validator.** A warning on `actions[i].params` when the leading `pick` parameters of an action can multiply to more than 500
  combinations. Only sizes that can be read off the definition count: `spaces(board)`, `links(board)`, `players`, `order`, a written-out list, `range` between two written numbers, and any of those inside
  `filter`, `sortBy`, `reverse`, `distinct`, `without` or `take`. A parameter whose size cannot be read off counts as one, and
  the warning needs at least two countable parameters, so it is never given on a guess. None of the bundled examples draws it.
- Rule errors met after the list is full are not reported (combinations past the cap were never examined before either).

### 24.2 No clock inside the engine

- The 250 ms wall-clock limit of section 2 is **removed** (`EngineLimits.MaxWallClock` no longer exists, and `Budget` holds no
  timestamp). It was checked every 1,024 steps on every path that runs rules: `Apply`, game creation, listing moves, `Explain`
  and views. A move that took 200 ms on one machine and 300 ms on another was accepted on the first and rejected on the second
  with "the action took longer than 250 ms", which breaks 3 ("the same definition, players, seed and action sequence must
  produce byte-identical state").
- **Steps are the only measure.** Every limit that can reject a move, cut a list or end a search is a count: interpreter steps
  (100,000 per action, shared by everything the action sets off), phase changes, rule firings, watched-value steps, the search
  budget of 15.1 (2,000 completions) and the trail search bound of 28. The same state and the same action therefore always
  give the same answer.
- The engine reads no clock at all. Time for timers is an input (17, "Time is an input").
- **Hosts may still time out a request** (the preview endpoint's 2 seconds, the simulate endpoint's 10 seconds, `gamecheck`'s
  60 seconds per player count). Those cancel a request that produces no stored state; they never decide whether a move in a
  room is legal.
- Work that built-in functions do in one call is charged in proportion to its size (list functions per item, board searches
  per link looked at), which is what keeps 100,000 steps a bound on real work.

## 25. Values on links

A link holds values exactly as a space does. They are declared in the board's `vars` with `"on": "link"`, and one link's own
starting values are its `initial` (33.1); they are the values of **every link of that board**, whether or not the link is a
place, generated, hand-written or added in play. A hand-written link that merges into a generated one (17) may give `initial`;
its values are laid over the generated link's.

### 25.2 In rules

- **Read and assign:** `l.owner`, `l.built += 1;` (`l.state.built` is the same as `l.built`). A link reads `id`, `label` and
  `kind` first, then its fixed `props`, then its values; a name it has none of reads as nothing (null), as on a space.
  Assigning a name the board does not declare is a rule error ("declare it under 'vars'"), as is assigning to a link that has
  been removed.
- **Change rules (21.2):** `{ "on": "changed", "of": "map.owner", ... }` fires for every link of `map` whose `owner` changes,
  with `thing` bound to the link. A name belongs to the spaces or to the links of a board, never both (ids in one `vars` list
  are unique), so `board.name` needs no extra word. A change is dropped when its link is removed before it is reacted to.
- `removeLink` (and `removeSpace`, for the links it takes with it) forgets the link's values. A link added in play with
  `addLink` starts from the declared values; `addLink`'s map may not set a name that is a changeable value (rule error: set it
  after adding).

### 25.3 State, undo, view

- **State.** Link values live in `places`, next to the values of zones and spaces, under the link's key `"<board>@~<link>"`
  (the key a link has as a place, used here for every link). Only values that differ from their start are written, so a link
  set back to its start disappears and `places` itself is absent when nothing differs. **Order of `places`:** zones (player
  zones per seat), then for each board its spaces and its links that are places, as always; then for each board that declares
  link values, its other links in board order. Inside one entry, values are in declared order.
- A key that is absent means "all at their start"; one that names neither a place nor a link of the board refuses the state.
- **View.** A `LinkView` gains `state: Record<string, Json>` with the link's values in declared order, **only on a board that
  declares link values**, written after `drawn`; a value the viewer is not shown is left out (33.2), and the id of a piece the
  viewer cannot see is masked with its `~` token, as in every projected value. A link that is in no view (neither drawn nor a
  place, 12.4) shows no values: keep it drawn, or make it a place, when players must see them.

### 25.4 Drawing one link

`"draw": true | false` on a link says whether that link is drawn as a line, whatever the board's `drawLinks` says; left out,
the link follows the board. `LinkView.drawn` is now this per-link answer (it was the board's `drawLinks` on every link), and a
link is left out of the view only when it is neither drawn nor a place. `draw` is written in the normalized form after `place`,
only when the link states it. `addLink`'s map accepts `draw`. Generated sides (27) use it so that a board's sides are drawn
while its cell-to-cell links are not.

## 26. Holes: switching generated spaces and links off

A generator makes a full rectangle. `off` takes pieces of it out, so a map can have any outline and holes in it.

```jsonc
{ "id": "fen", "generate": { "kind": "hex", "rows": 5, "cols": 5 },
  "spaces": [ { "id": "0,4", "off": true }, { "id": "2,2", "off": true, "when": "option.lake" } ],
  "links":  [ { "id": "1,0-1,1", "off": true } ] }
```

- **A `spaces` entry with `"off": true`** names a generated space by `id`. That space is not made, and neither is any link that
  touches it. It has no place key, holds no pieces, is in no view and is found by no function: `space`, `cell`, `go`, `linked`,
  `ray` and the path functions behave as at the edge of the board (`ray` stops at a hole).
- **A `links` entry with `"off": true`** names a generated link by `id` (or by `from` and `to`, which give the id `from-to`). Only
  that link goes; its spaces stay. Generated grid, hex and track links are one-way, one per direction (12.1), so a wall between
  two cells takes two entries.
- **Nothing else changes.** Every other space and link keeps its id, label, position, size, properties and its place in the
  order of `spaces(board)` and `links(board)`. The board's `aspect` is unchanged.
- `rows(board)` and `cols(board)` are still "from the smallest `row` / `col` left to the largest", so they shrink only when a whole
  first or last row or column is switched off.
- **Errors.** `off` on an id the generator does not make, or that was already switched off (path `…spaces[i].off`: "not one the
  generator makes"; a hand-written space or link is simply left out instead); the same id in an `off` entry and another entry
  ("Duplicate space id"); `off` that is not true or false; an `off` link with neither `id` nor `from` and `to`. A hand-written
  link to a switched-off space is "Unknown space".
- **Warning.** An `off` entry says only which one: any other key on it (`label`, `props`, …) is ignored with a warning naming it.
  `"off": false` is the same as leaving `off` out.
- **`when`** (16.2) works on an `off` entry like on any element of `spaces` and `links`: when it is false the entry is dropped
  and the space stays. This is how one definition holds several maps.
- **Limits.** The generator's cells must fit a board before anything is switched off (`rows × cols` ≤ 400); the board's and the
  game's totals of spaces and links are counted after.
- **In play.** A switched-off id is free: `addSpace(board, "0,4")` may add a space with that id later (15.4). `removeSpace` and
  `removeLink` are unchanged; they are for changes during play and are stored in the state, `off` is part of the definition.
- **Normalized form.** `off` entries are written as `{ "id": "…", "off": true }` and nothing else, after the other entries of
  `spaces` (and of `links`), in the order written. Normalizing the result again changes nothing. A board with no `off` entry is
  byte-for-byte what it was.
- **State and view.** Nothing new: a switched-off space is simply absent from `zones` and from `BoardView.spaces`.

## 27. Corners and sides on generated boards

Pieces often sit not in a cell but on a corner where cells meet, or along a side between two corners: buildings and roads,
fences and walls, stones on the points of a grid. The `grid` and `hex` generators can write these out. They are ordinary
spaces and links (12.1); nothing in the engine knows what a corner is.

### 27.1 Shape

```jsonc
"generate": { "kind": "hex", "rows": 5, "cols": 5, "corners": true, "sides": true }
```

- `corners` (default false): one space for every corner of the cells, and one hidden link from each cell to each of its corners.
- `sides` (default false): one link between the two corners of every side of a cell. `sides` needs `corners` (error at
  `generate.sides`). Both are errors on a `track` ("Only grid and hex boards have corners and sides").
- **Normalized form:** `corners` and `sides` are written after `cols` (after `diagonals` on a grid), each **only when true**.

### 27.2 What is generated

**Corners.** Id `v<a>,<b>`, where `a` and `b` are whole-number lattice coordinates worked out from the cells (never from rounded
positions), so a corner has one id whichever cell it is reached from:

| Board | `a` | `b` | Corners of cell (`r`, `c`), clockwise |
|---|---|---|---|
| `grid` | lattice row, 0 … `rows` | lattice column, 0 … `cols` | from the top left: `v r,c` · `v r,c+1` · `v r+1,c+1` · `v r+1,c` |
| `hex` | the zigzag line of corners, 0 … `2·rows+1`, from the top | half hex widths from the left edge, 0 … `2·cols+1` | with `x = 2c + 1` (`+ 1` on odd rows), from the top: `v 2r,x` · `v 2r+1,x+1` · `v 2r+2,x+1` · `v 2r+3,x` · `v 2r+2,x-1` · `v 2r+1,x-1` |

- A corner space has the fixed property `corner: true` (cells have no `corner` property, so it reads as nothing), label
  `"corner <a+1>, <b+1>"`, outline `"point"` and no `row` or `col` (so `space(board, row, col)`, `rows` and `cols` see
  cells only). Its position is the exact corner of its cells' outlines, rounded to two decimals like every generated position;
  its size is 0.3 of a cell's width, the same on both axes.
- Corner spaces come after the cells in `spaces(board)`, ordered by `a`, then `b`.

**Cell-to-corner links.** Kind `corner`, id `<cell id>-<corner id>` (for example `0,0-v0,1`), from the cell to the corner,
two-way, not a place, never drawn (`draw: false`), so they are in no view. They come after the cell-to-cell links, cell by cell,
each cell's corners clockwise as in the table.

**Sides.** Kind `side`, id `<from>-<to>` with the two corner ids in lattice order (`a`, then `b`; for example `v0,1-v1,2`),
two-way, **a place** (`place: true`, key `"<board>@~<id>"`) and **drawn** (`draw: true`) whatever the board's `linkPlaces` and
`drawLinks` say. They come last in `links(board)`, ordered by `from`, then `to`.

A hand-written entry with the id of a generated corner or side merges into it like into any generated space or link (17): that
is how a corner gets a label, a colour or a property (a harbour), and a side a property (a river). Sides take the board's
link values (25) like every link.

### 27.3 Asking about them

No function is specific to corners or sides. The kinds do the work:

| Question | Expression |
|---|---|
| The corners of a cell (clockwise) | `linked(cell, "corner")` |
| The cells at a corner (board order) | `linked(corner, "corner")` |
| The corners one side away | `linked(corner, "side")` |
| The sides at a corner | `linksAt(corner, "side")` |
| The two corners of a side | `ends(side)` |
| The one or two cells a side runs along | `beside(side, "corner")` |
| The sides of a cell | `linksWithin(linked(cell, "corner"), "side")` |
| The side between two cells | `linksWithin(intersect(linked(a, "corner"), linked(b, "corner")), "side")` |

Functions added or widened for this, all general (they work on any board, hand-drawn ones included):

| Function | Result |
|---|---|
| `s.corner` | True on a corner space (generated, or marked so by hand); a cell has `row` and `col` and no `corner` |
| `links(board, kind)` | `links(board)` narrowed to one kind (`kind` is optional) |
| `linksAt(space, kind)` | `linksAt(space)` narrowed to one kind (`kind` is optional) |
| `beside(link)` / `beside(link, kind)` | The spaces one link away from **both** ends of the link (optionally only along links of that kind), not counting the ends, in the order the link's `from` end lists them |
| `linksWithin(spaces)` / `linksWithin(spaces, kind)` | The links whose two ends are both among the given spaces (of one board), in board order |

Things to know on a board with corners:

- `spaces(board)` is cells **and** corners: `filter(spaces(board), s => s.corner == true)` is the corners, `s => s.row != null` the cells.
- `linked(s)`, `distance`, `reachable` and `groups` follow every link, so without a kind
  or a test they step from a cell onto its corners. Name the kind (`linked(cell, "e")`), or test the link or space.
- Pieces sit on a corner as on any space (`move(hut, corner)`) and on a side as on any link that is a place (`move(road, side)`,
  `count(side) == 0`, `spaceOf(road)` gives the side).
- A parameter's label for a corner is its label; for a side, `"corner 1, 2 – corner 2, 3"` (12.4).

### 27.4 Corners, sides and holes

When cells are switched off (26): a generated corner that no remaining cell has is removed with its links, and a generated side
that no remaining cell runs along is removed. A corner or side on the edge of a hole stays, because a remaining cell still has
it. What remains keeps its id, position and order (ids are lattice coordinates, not counters). A corner or a side can also be
switched off by hand like any generated space or link; switching a corner off takes its sides with it.

### 27.5 View

Nothing is added to the shape of the view; corners and sides arrive through what is already there.

- A corner is a `SpaceView` with `outline: "point"` (a new value of `outline`), its centre in `x`, `y` and its size in `w`, `h`.
  `"point"` means: a small round target drawn **above** the area spaces of the board. It is also accepted on hand-written
  spaces and by `addSpace`.
- A side is a `LinkView` with `kind: "side"`, a `key` (it is a place), `drawn: true`, `from` and `to` naming its two corner
  spaces, `count` and `cards`, and `state` when the board declares link values (25.3). The renderer draws it as the segment
  between its two corners' centres and makes that segment the click target for the key.
- Cell-to-corner links are not in the view (12.4: neither drawn nor a place).

### 27.6 Limits

No limit is raised. Corners count towards the 400 spaces of a board and the 2,000 of a game, and corner links and sides towards
3,000 and 12,000 links, because the state keeps a key for every space and every link that is a place, and every view lists
them. What fits: a square board up to 13 × 13 (169 cells + 196 corners), a hex board up to 10 × 10 (100 cells + 240 corners).
A 5 × 5 hex board with corners and sides has 25 cells, 70 corners, 94 sides and 150 cell-to-corner links: 95 spaces and well
under 400 links. A bigger board says "A board can have at most 400 spaces (this one has 481)".

## 28. Trails that a space can break, and a trail search with a fixed bound

"The longest road" is a general question about any network: the heaviest route through a set of links that uses no link twice.
Two things were missing. A space on the way could not break the route (a rival's piece on a junction cuts a road in two), and
the search refused more than 60 links outright while having no bound of its own on a looped network below 60.

### 28.1 Shape

`longestTrail(links, l => int)` and `longestTrail(links, l => int, s => yes/no)`.

- `links`: a list of links of one board ("longestTrail() needs links from a single board."; anything that is not a link is a
  rule error). A link named more than once counts once, at its first position. An empty list gives 0.
- The second argument gives each link's weight, asked once per link, in list order. Weights may be any whole number.
- The third argument is optional. It is asked once for each space the links touch, in the order the links first name them
  (`from` before `to`), and answers whether a trail may **pass through** that space.
- The result is a whole number, never less than 0 (a trail with no links weighs 0).
- A one-way link is walked from `from` to `to` only, as before.

### 28.2 What breaks a trail

- A trail is a walk from space to space along the given links that uses no link twice. It may visit a space more than once.
- A space that fails the third argument can be the **first** or the **last** space of a trail but never one in the middle: a
  trail that arrives there ends there. So a blocked junction splits a road into the parts on either side of it, and each part
  still counts up to and including the link that reaches the junction.
- A loop that leaves a blocked space and comes back to it is a trail (it starts and ends there).
- Without the third argument every space can be passed, which is the behaviour before this section; every existing definition
  gives the same result as before.
- The usual use: `longestTrail(filter(links(map, "side"), l => l.owner == me), l => 1, s => count(s) == 0 or owner(last(s)) == me)`.
  The test is an ordinary expression, so "what blocks" is the game's business: a piece, a declared value on the space, a
  property.

### 28.3 The bound

- There is no cap on the number of links other than how many a board can have.
- The search is depth-first and tries starting spaces in the order the links first name them, and at each space the links in
  list order. One **search step** is one arrival at a space (including each start).
- One call takes at most **10,000 search steps** (`EngineLimits.MaxSearchSteps`, the one bound of every trail search: 34.2). When the bound is reached the search stops
  and the call gives **the best weight found so far**. That is always the weight of a real trail, so it is never too high; it
  may be lower than the true longest.
- **The move is not rejected** and nothing is reported to the player. The step count depends only on the links, their order
  and the test, so the same state gives the same answer on every machine and on every replay.
- Each search step is also one interpreter step of the action (100,000, section 2). Several calls in one move, one per player
  say, therefore fit: four calls at the bound use 40,000. If the action's own budget runs out the action fails with the
  step-limit error as for any other work, which is equally deterministic.
- What fits inside the bound, measured on every side of a generated board taken as one network with no blocked space (the
  worst case: one owner, every loop closed): 19 links (hex 2 × 2) take 4,286 steps and 12 links (grid 2 × 2) 2,069; 17 links on
  a grid 2 × 3 need 17,524 and are cut, as is anything denser. Real networks are far sparser than a full lattice: the
  ridge-lines example never passes 129 steps in 3,600 calls. Fifteen links on a hex map close at most
  three loops, which is part of the 19-link case, so a game with about that many roads per player is searched in full.
- **Seeing it.** `Apply` with `trace: true` adds one entry with step `finish` and kind `searchCut` when a search stopped at the
  bound during the move, saying how many times. `SimulationReport.SearchCuts` counts them over the simulated games and
  `gamecheck` prints a `note:` line when it is not 0; it is not a failure. Searches made while listing moves, explaining
  or building a view are cut the same way but not reported.
- Nothing is stored: the count of cuts is not part of the saved state, the view or the content hash.

---

## 29. Routes: the path itself, and an order a player walks pick by pick

`distance` says what the cheapest way costs but not which way it is, and a player could not choose a way through a network:
only single spaces or links. Both are general questions about any board of spaces and links (a delivery over track, a ship's
course, a pipe, a knight's tour, a piece that jumps and jumps again).

A chosen route is **an `order` in which what may be picked next depends on the picks so far**: an `order` with a `start`
(29.2).

### 29.1 Functions

| Function | Result |
|---|---|
| `route(from, to, l => cost)` | The links of the cheapest route from one space to another, in walking order; `[]` from a space to itself; `null` when there is none |
| `trail(start, links)` | The spaces a list of links passes when walked from `start`, the start first (one more than the links); `null` when the links do not follow on from one another |

- `route` takes the same arguments as `distance`, makes the same checks with the same messages, and finds the same cost:
  `sum(route(a, b, f), f)` equals `distance(a, b, f)`. Among routes of equal cost the one found first is given: spaces are
  settled in order of cost and then in the order they were reached, and links are tried in the board's link order. The same
  state gives the same route on every machine.
- **A cost of nothing closes the link.** When the cost lambda gives `null` for a link, that link cannot be used, in `route`
  and in `distance` alike. A negative cost is a rule error.
- A one-way link is walked from `from` to `to` only.
- `trail` walks each link from the space reached so far to its other end. A link that does not touch that space, a one-way
  link taken backwards, or anything that is not a link of the start's board gives `null`. `trail(s, [])` is `[s]`.
- Each link looked at costs one interpreter step.

### 29.2 A walked order: `start`

```jsonc
{ "name": "path", "label": "Route", "kind": "order",
  "start": "spaceOf(cube)",                // required: where the walk starts (in place of an order's "from")
  "via": "l => l.owner != null",           // optional: which links of the start's board may be used
  "stop": "s => s.town == true",           // optional: positions a walk may arrive at but not leave
  "end": "s => s.color == cube.color",     // optional: positions a walk may finish at
  "min": 1, "max": "me.engine",            // optional: fewest and most picks
  "revisit": false }                       // optional: may a position be passed more than once

{ "name": "jumps", "kind": "order", "start": "spaceOf(piece)", "next": "s => landings(s)" }   // the game's own steps
```

| Key | Meaning | Default |
|---|---|---|
| `start` | Expression giving the position the walk starts at: a board space, or with `next` any value. `null` means there is nothing to choose (29.4) | required |
| `via` | Lambda over a link: true when the walk may use it. Asked once per link | every link |
| `next` | In place of `via`: lambda over a position giving the list of values that may be picked from it. **The value picked is the position reached.** Asked once per position | the board's links |
| `stop` | Lambda over a position. A walk that arrives there ends there. The start may always be left | nothing stops |
| `end` | Lambda over a position: true when a walk may finish there | anywhere |
| `min` | Fewest picks, a whole number of 0 or more | 1 |
| `max` | Most picks. Never more than **60** (`EngineLimits.MaxRouteLinks`); a larger value counts as 60 | 60 |
| `revisit` | `true`: a position may be passed any number of times. `false`: every position, the start included, at most once | `false` |

- Without `next` the picks are links of the start's board, walked from the space reached to their other end (a one-way link
  forwards only). With `next` they are whatever the game gives: spaces to land on, cards that may follow a card, numbers.
- The same link, and with `next` the same value, is never picked twice, whatever `revisit` says.
- `next` sees the game as it is before the move, not as the picks so far would leave it: a rule such as "the piece jumped is
  gone, so it cannot be jumped again" is the action's own `require`, checked on the whole walk.
- `via`, `next`, `stop` and `end` are written as lambdas ("'via' is a test written as a lambda, like l => l.built."; "'next' is
  written as a lambda that gives what may be picked from a position, like s => linked(s)."). They see the acting player and
  the parameters before this one. `via` and `next` together are an error. On anything but an order with a `start` each is
  ignored with a warning ("'stop' only applies to an order with a 'start' and is ignored."), as is `revisit`; `from` and
  `start` together are an error.
- Rule errors while working the choice out: "The 'start' of '<label>' must give a board space, not <type>." (without `next`),
  "The 'via' of '<label>' must give true or false." (and `stop`, `end`), "The min of '<label>' must be a whole number." (and `max`).
- **Value.** In rules the parameter is the list of picks in walking order: links (usable with `trail`), or with `next` the
  positions reached.
- **Wire.** The player sends the picks as any `order` is sent: link keys (`"<board>@~<link>"`, 25) as in
  `{ "path": ["map@~ab", "map@~bc"] }`, or with `next` the values (a space as its key, `"grid@3,2"`).
- A prompt takes the same input as `"order": { "start": …, "via": …, … }`; its value is `picked` (20.5).

### 29.3 Checking a route that was sent

A sent route is judged **exactly, by walking it**: no search is involved, so the answer never depends on a bound. Checks, in
order, with the message of the first that fails:

| Check | Message |
|---|---|
| `start` gave nothing, or `min` is above `max` | "There is no route to choose for '<label>'." |
| Not a list | "Choose a list of links for '<label>'." |
| Length outside `min` to `max` | "'<label>' must be from <min> to <max> links long." |
| Then for each link in turn: it is not a link of the board | "That is not a link '<label>' can use." |
| … it leaves a `stop` space that is not the start | "'<label>' cannot go on past <space label>." |
| … it does not touch the space reached so far, or is one-way the other way | "'<label>' must go on from <space label>." |
| … it touches that space but fails `via` | "That is not a link '<label>' can use." |
| … it was used already | "'<label>' cannot use the same link twice." |
| … it arrives at a space already passed, without `revisit` | "'<label>' cannot pass <space label> twice." |
| With `next`: a pick is not among what `next` gives where the walk stands; a pick comes twice | "That is not a valid choice for '<label>'."; "Choose each item only once for '<label>'." |
| Finally: the last space fails `end` | "'<label>' cannot finish at <space label>." |

The action's own `require` list is then checked as for any action.

### 29.4 Listing, and the bound

- **The steps.** Two nearest-first searches (34.2), out from the start and back from the ends, give the **steps**: every pick that a
  walk of at most `max` picks from the start can take without leaving a stop, and from whose far end a position that passes `end`
  is still near enough. Without `revisit`, steps back into the start are left out. The work grows with the number of links,
  never with the number of routes; every link looked at is one interpreter step. The steps are a superset: every legal route
  is made of them, but not every chain of steps is a legal route (a space may come twice). The client rules of 29.5 and the
  check of 29.3 settle that.
- **Is the action offered?** With no step and no empty route allowed, it is not. Otherwise routes are tried depth-first, steps
  in the order found, shorter prefixes first, until one passes every requirement of the action. One **search step** is one
  step taken; at most **10,000** are taken for one parameter (`EngineLimits.MaxSearchSteps`), each also one interpreter step.
  If a passing route is found the action is listed. If all routes were tried and none passes, it is not. **If the bound is
  reached first the action is listed** (unproven): a player may then build a route that is refused with the game's own
  message. A move is never refused, and nothing is left out, on a basis that depends on the machine.
- The route is listed as **one** legal action with an input (below), whatever the number of routes: it cannot fill the
  500-action list.
- **Bots** build a route by a random walk with the seeded generator: at each space they choose evenly among the steps open to
  them and, when the route may finish here, finishing. A walk that ends where it may not finish is thrown away and another is
  drawn, within the usual 40 attempts per action; after that the route the listing found is used.

### 29.5 View

A walked order's input is written like the other inputs of 15.1, with these keys after `name`, `label` and `kind` (which is
`"order"`; it has `steps` where a plain order has `candidates`):

```jsonc
{ "name": "path", "label": "Route", "kind": "order", "min": 1, "max": 4,
  "from": "map@a",
  "steps": [ { "link": "map@~ab", "from": "map@a", "to": "map@b", "label": "A – B" },
             { "link": "map@~bc", "from": "map@b", "to": "map@c", "label": "B – C" } ],
  "stops": ["map@c"],
  "ends": ["map@c", "map@d"],
  "revisit": true }
```

- `min`, `max`: the number of picks, after the cap. `from`: the key of the starting space (with `next`, of the starting value).
- `steps`: in the order found. A two-way link that can be walked both ways appears twice, once per direction. `label` is
  the link's label. With `next`, `link` is the value to send (the position reached, so it equals `to`). At most 500 steps are written; beyond that the list is cut and `legalActionsCut` is `"count"` (24.1).
- `stops`: the spaces among those reached that end a route. Always present, possibly empty.
- `ends`: the spaces among those reached where a route may finish. **Absent** when the parameter has no `end` (anywhere).
- `revisit`: written only when `true`.
- **Building the route in a client.** Keep the list of links picked and the space reached (first `from`). The links that may
  be picked next are the `steps` whose `from` is the space reached, whose `link` is not yet picked, whose `to` has not been
  passed (unless `revisit`), provided the space reached is not in `stops` (unless nothing is picked yet). The route may be
  sent when its length is at least `min` and the space reached is in `ends` (or there is no `ends`). Stop at `max` links.
  The server checks again (29.3), so a client that offers too much only earns the player a refusal.
- With `next`, a position that is a piece the viewer cannot see is written as its `~` token wherever it stands (`from`,
  `link`, `to`, `stops`, `ends`), labelled by its place ("a hidden piece in Ann's Hand") like a hidden candidate (20.6); the
  picks are sent back as those tokens.
- The input tells a viewer nothing they could not work out from `via`, `stop` and `end`, which they may already evaluate
  through legal actions. Like any candidate list it is evaluated for the viewer, so a test that reads something the viewer
  cannot see shows through it: write the tests over things the player can see (the validator's hidden-read warnings of 20.6
  apply to these slots as to `from`).

### 29.6 Normalized form, hashing, limits, expansions

- Parameter key order: `name`, `label`, `kind`, `from`, `start`, `min`, `max`, `oneOf`, `via`, `next`, `stop`, `end`, `revisit`.
  Absent slots are not written; `revisit` only when `true`. Slots are written in the tree form like every expression.
- Limits: 60 picks per walk, 10,000 search steps per parameter when listing, 500 steps in a view.
- Nothing is stored for a route beyond the action's parameters where those were stored already (a held action, a submission).

---

## 30. Amounts: choosing how many of each kind

"Pay two wood and a clay", "take any three goods", "bid so many of each colour" are one choice: **a whole number for each of
some kinds**. It is the fourth cardinality of the one choice concept, next to one (`pick`), a set (`pickMany`) and a sequence
(`order`), and uses their keys: `from` for what is chosen among, `min` and `max` for how much in all.

### 30.1 The `amounts` parameter

```jsonc
{ "name": "pay", "label": "Payment", "kind": "amounts",
  "from": "kindsOf(\"goods\", \"kind\")",                       // required: the kinds
  "each": "k => count(me.hand, c => c.kind == k)",          // the most of one kind
  "min": 2, "max": 2 }                                           // what the amounts add up to
```

| Key | Meaning | Default |
|---|---|---|
| `from` | Expression giving the list of kinds: text or numbers, no two alike, at most **40** (`EngineLimits.MaxAmountKinds`) | required |
| `each` | The most of one kind: one expression for all kinds, or a lambda over the kind. Or `{ "min": …, "max": … }`, each written either way, to give a least as well | least 0; most = `max` |
| `min` | The least the amounts may add up to | 0 |
| `max` | The most they may add up to | the sum of the most of every kind |

- One of `each` (with a most) and `max` is required: "An 'amounts' parameter needs an 'each' (the most of one kind) or a
  'max' (the most they may add up to)."
- A kind is a plain value. It may be a piece type's id, the values of a property (`kindsOf`, 30.4), or a list written out:
  `"[\"wood\", \"clay\"]"`. Pieces and places are not kinds.
- Rule errors while working the choice out: "'<label>' offers <n> kinds; the most is 40.", "The kinds of '<label>' must be
  text or numbers (not pieces or places), but one is <type>.", "The kinds of '<label>' name '<kind>' twice.", "The most of
  a kind of '<label>' must be a whole number." (and "least of a kind", "min", "max"), "'<label>' allows more than 1,000,000
  of one kind."
- A least below 0 counts as 0. The total range actually open is `max(min, sum of leasts)` to `min(max, sum of mosts)`.
- `each` on a parameter of another kind is ignored with a warning.
- **Value.** In rules the parameter is a map from kind to number holding **every** kind, with 0 for those not given (a map keeps its
  keys in its own fixed order, numbers before text). `get(pay, "wood")`, `keys`, `values` and `sum(values(pay), n => n)` work on it.
- A prompt takes the same input as `"amounts": { "from": …, "each": …, "min": …, "max": … }`; its value is `picked`.

### 30.2 Wire form and checks

The player sends a plain object from kind to whole number; kinds left out are 0: `{ "pay": { "wood": 1, "reed": 1 } }`.
A number kind is written as its digits. Where an action's parameters are stored or shown back (a held action, a submission,
`mySubmission`), the value is written in the stored form of a map, `{ "$map": [["clay", 0], ["reed", 1], ["wood", 1]] }` (every kind, in the map's own order).

| Check | Message |
|---|---|
| Not an object | "Give an amount for each kind of '<label>', like { "wood": 2 }." |
| A kind that is not in `from` | "'<kind>' is not one of the kinds of '<label>'." |
| An amount that is not a whole number | "The amount of '<kind>' must be a whole number." |
| No total is possible at all | "There is nothing to choose for '<label>'." |
| An amount outside the range of its kind | "'<label>' takes from <least> to <most> of '<kind>'." |
| The sum outside the total range | "'<label>' must add up to exactly <n>." or "'<label>' must add up to between <min> and <max>." |

A fraction, or an object nested deeper, is refused as a malformed action like any other malformed parameter.

### 30.3 Listing, bots and view

- The parameter is listed as **one** legal action with an input. The action is offered when some set of amounts passes its
  requirements: sets are tried in a fixed order (the first kinds lowest first) within the completion budget of 15.1; when the
  budget ends first the action is listed unproven, as there.
- **Bots** draw the total evenly from the totals that are open, give every kind its least, and hand the rest out one unit at
  a time to a kind drawn evenly from those that can still take one, so no kind is favoured by its position. All draws come
  from the seeded generator.
- **View.** The input carries the kinds as candidates, each with its own range, and the total range as `min` and `max`:

```jsonc
{ "name": "pay", "label": "Payment", "kind": "amounts",
  "candidates": [ { "value": "wood", "label": "wood", "min": 0, "max": 0 },
                  { "value": "clay", "label": "clay", "min": 0, "max": 2 },
                  { "value": "reed", "label": "reed", "min": 0, "max": 2 } ],
  "min": 2, "max": 2 }
```

  `min` and `max` on a candidate are written only for an `amounts` input. The ranges are evaluated for the viewer, so a
  range that counts the viewer's own hidden hand is theirs to see; do not write a range over something they cannot see.

### 30.4 Functions

| Function | Result |
|---|---|
| `tally(list, x => key)` | A map from key to how many items of the list (or place) give that key. Keys must be text or numbers. `tally([], x => x)` is the empty map |
| `kindsOf(type, property)` | The different values the pieces of a type have for a property (fixed, or the declared default of a changeable one), in the order of the definition |
| `pieces(type)` | Every piece of a type wherever it is (on any place or board), in the order of the definition. Destroyed pieces are not listed |
| `hasAmounts(place, amounts)` / `hasAmounts(place, amounts, property)` | True when the place holds, for every kind in the map, at least that many pieces of the kind |

A piece's **kind** is its type's id, or with a property named, the value of that property (text or a number; a piece with
any other value is of no kind). `hasAmounts` counts as looking at every piece of the place for the undo rule of 20.6, so
asking it about a place the player cannot see ends what they can take back.

### 30.5 Moving amounts

`moveAmounts(from, to, amounts);` and `moveAmounts(from, to, amounts, property);`

- For every kind in the map, that many pieces of the kind move from one place to the top of the other, taking **the lowest
  pieces of the kind first**; the pieces arrive in the order they lay in. Kinds with 0 move nothing.
- **All or nothing.** When the place holds too few of any kind nothing moves and the action fails with "moveAmounts(): the
  place does not hold those amounts." The message names neither a kind nor a number, so it tells nothing about a hidden
  place. Guard with `hasAmounts` in a requirement when the place is the player's own.
- The script never holds the pieces as values, so like `move(place, …)` this is **moving without looking**: it does not by itself
  count as reading hidden pieces. The ordinary rule still applies to the result: a piece that moves out of a place the
  acting player could not see into, or becomes visible to them, ends what they can take back (20.6). Paying from your own
  hand into a place you can see into, or a hidden bank, can be taken back.
- Each piece moved raises the usual `moved` event. Amounts must be whole numbers of 0 or more ("moveAmounts(): the amount
  of '<kind>' must be a whole number, 0 or more.").
- Taking from another player's hidden hand shows the pieces only to those who can see the place they arrive in. No view,
  log line or trace entry of the engine names them.

### 30.6 Normalized form, hashing, limits, expansions

- Parameter key order: `name`, `label`, `kind`, `from`, `min`, `max`, `each`. `each` is always written as an object with
  `min` and then `max`, whichever are present, whatever form it was given in.
- A definition without an amounts parameter normalizes and hashes as before. The functions and the command change no
  normalized form; the catalogue lists `moveAmounts` after `endTurnNow`.
- Limits: 40 kinds, 1,000,000 of one kind.
- Nothing new is stored in the state.

---

## 31. Decisions open out of turn: a phase's `also` list

A phase says who holds the turn (`active`) and what they may do (`actions`). Some decisions are open to a seat that does
**not** hold the turn: offering a trade, playing a reaction, calling out. That is the same thing as a question asked with
`"blocks": false` (20.5), except that the player opens it themselves. It is declared on the phase and follows the rules a
non-blocking question already has; nothing about the turn is new.

### 31.1 Shape

```jsonc
{ "id": "main", "actions": ["build", "accept", "pass"],
  "also": [ { "actions": ["offer"] },
            { "who": "filter(players, p => p.guard > 0)", "actions": ["block"] } ] }
```

| Key | Meaning | Default |
|---|---|---|
| `also` | A list of entries | none |
| `who` | Expression giving a player or a list of players: who the entry is open to | every player |
| `actions` | Ids of actions, at least one. They need not be in the phase's own `actions` | required |

- An entry is **never** open to a player who is active in the phase, whoever `who` names: an active player has the phase's
  own `actions`. To let the active player do the same thing, list the action there too.
- `who` belongs to the game, not to a viewer: `me` in it is an error ("'me' cannot be used in a side move's 'who': it says
  who may act, so there is no acting player yet. Use 'current'."). It is evaluated on the state as it is when asked.
- A player's side actions are those of every entry open to them, in the order written, each once.
- Errors: "'also' must be a list of entries like { "who": "opponents(current)", "actions": ["offer"] }.", "Unknown action
  '<id>'.", "An entry of 'also' needs at least one action.", and on a simultaneous phase "A simultaneous phase has no side
  moves: everybody who may choose is already active."
- Warning: an action in `also` that has a `confirm` or starts with `hold()` ("Side action '<id>' asks a question first, and
  nobody can move until it is answered: a player whose turn it is not could hold the game up."), because a held action's
  question blocks (20.5).
- An action used only in `also` counts as used.

### 31.2 What a side move does

A move by a non-active player with one of their side actions is called a side move.

- It runs the **whole** evaluation cycle of section 13: checks, effect, triggered and standing rules, settling, the end of
  the game. In it `me` is the player who moved; `current` is not touched by the engine.
- **The turn does not move** unless the action's own effect or a rule moves it. A phase's manual end of turn (20.3) stays
  with the active player: a side move never raises the end-of-turn hold, never counts as "the last move of the turn", and
  with `meta.confirm: "last"` the side player is never asked whether to end a turn.
- **The phase clock is not started again** (it starts again only when the set of active players changes, 15.3).
- **Blocking questions come first.** While any blocking question is open (a `prompt` that blocks, a confirmation, the
  end-of-turn hold) nobody makes a side move: "Waiting for <name> to answer." or, for the player asked, "Answer the open
  question first." A question the side move itself asks with `prompt(me, …)` goes to the side player.
- **Undo (20.2, 20.6).** The rule is the one for any accepted move by a player who is not the one active player: **all marks
  are thrown away and none is made.** So the active player cannot take back anything from before the side move (going back
  would wipe out what the other player did, and what they offered is information the active player has now seen), and the
  side player has nothing to take back. Moves the active player makes afterwards can be taken back as usual, back to the
  side move and no further.
- Refusals: for an action that is in the phase but not open to this player, "It's not your turn."; for an action the phase
  does not have at all, "That action isn't available right now."; an active player sending an action that is only in `also`
  gets the latter. When a picked value is no longer a candidate, a side move is refused with the action's `stale` message or
  "Too late — that is no longer available." (two players may reach for the same thing).
- With `trace: true` a side move adds an entry with step `check` and kind `also`.

### 31.3 Legal actions and view

- A non-active player's legal actions are exactly their side actions, listed like any others (parameters, inputs, the
  500 cap of 24.1). They are never offered `$endTurn`, and `$undo` never.
- Each such action carries `"also": true`, written last, after `inputs`:

```jsonc
{ "type": "offer", "label": "Offer a swap", "params": {}, "paramLabels": {}, "inputs": [ … ], "also": true }
```

  The key is absent on every other action, so existing views are unchanged. A client should show these apart from the
  moves of the turn ("while you wait"), and must not present them as the player's turn. `LegalAction.Also` is the same flag.
- The active player's list is unchanged by `also`. The game being over, or a blocking question, empties every list as before.
- `Explain` for a non-active player covers their side actions, and gives "It's not your turn." for the rest.
- Visibility is unchanged: a side move's effects, log lines and questions follow the ordinary rules of who sees what.

### 31.4 Bots

When a phase has `also`, the simulator gathers the moves of the active players and, apart from them, the side moves of
everybody else, in seat order.

- If no active player can move and there are side moves, one is taken.
- Otherwise a side move is taken **one time in four**, and never more than **three in a row**; the count starts again with
  each move that is not a side move. So a game whose turn-holder can always move goes on, however many side moves are open.
- A game in which only side moves are ever possible is bounded by the simulator's usual limit on actions.
- The extra random draw is made only in phases with `also`, so every existing game plays the same games for the same seed.

### 31.5 Normalized form, hashing, state, expansions

- `also` is written in a phase after `endTurn` and before `actions`; each entry is `who` (when given) then `actions`. A phase
  without it is written as before, so existing content hashes do not change.
- **Nothing is stored.** The state has no key for side moves; a state saved before this section loads and plays unchanged.
- An expansion that removes an action removes it from every `also` list as well as from `actions`; an entry left with no
  action is an error of the merged definition.
- No change is needed outside the engine: the custom game module and the hub pass any seated player's action to the engine,
  which decides.

---

## 32. The schema version; the one place container

### 32.1 `schemaVersion`

`schemaVersion` is **5**, and it is the only version the engine reads. A definition that states another number is an error at
`schemaVersion`: for a number below 5 it says "This game was written in an older format (schemaVersion N). This build reads
schemaVersion 5 only.", and nothing else of that definition is read. An expansion is held to the same rule; one that states no
`schemaVersion` is read as the version its base states.

- The normalized form, and so `ContentHash`, is written in version 5. A new table stores that normalized form.
- A table already in play keeps the definition it stores, byte for byte (`LoadFromState` compiles a copy to run it, and
  `ContentHash` is the hash of what is stored). The state's own `engine` number is 1.
- `builder` is editor data the engine never reads or changes.

In the prose of this document a "global" is a shared variable, and a `route` is a walked order. Rule text uses `game.x`,
`player.x`, and the view's `globals` list keeps its name.

### 32.2 One place container

A **place** holds an ordered stack of pieces. Places come in **containers**: a zone is a container with one place, a board
is a container with a place for each space and for each link that takes pieces. (A piece is also a place, 14.1; it has no
declaration, belongs to its piece, and is seen as the place its outermost piece is in.) Every container, and every variable,
takes the same two settings, read by one loader and answered by one rule:

| Setting | Values | Meaning |
|---|---|---|
| `scope` | `"shared"` (default), `"player"` | Whose it is: one copy for the table, or a copy for each player. Also on `vars` and `components`. |
| `visibility` | `"public"` (default), `"owner"`, `"hidden"`, `"top"` | Who sees the pieces (or the value): everyone; only the owner (`scope: "player"` only); nobody; everyone, the top piece of each place only (not on variables). |
| `counts` | `"public"` (default), `"owner"`, `"hidden"` | Who is told how many pieces each place holds (33.2). Containers only. |

Containers also share `live` (15.2), `display` (18.1) and `vars` (33.1). Unless `counts` says otherwise, on a board that is
not public a viewer is told *where* pieces are, not *which*.

```jsonc
"boards": [ { "id": "mat", "label": "Mat", "scope": "player", "visibility": "owner",
              "generate": { "kind": "grid", "rows": 2, "cols": 2 } } ]
```

- **Keys.** A container's key is its id, or `id|<player>` for one player's copy. A zone's place has the container's key;
  a space is `<container key>@<space>`, a link `<container key>@~<link>`: `mat|<player>@0,1`. State `zones`, place values
  and `boardEdits` (keyed by container key) use these. A board key is split at the first `|`, a place key at the last `@`.
- **Rules.** A per-player container is named through its player, exactly as a player zone is: `me.mat`, `p.mat`,
  `spaces(me.mat)`, `space(p.mat, 0, 0)`. A bare `mat` is an error that says to say whose. `owner(place)` is the player (34.3).
  A board that grows (15.4) grows one player's copy.
- **View.** One `BoardView` for each copy, in declared order then seat order. A player's copy carries `key` and `owner`; a
  shared board carries neither. `visibility` is sent when it is not public, and then a space's or link's `cards` is `null`
  for a viewer who may not look (`count` is still sent). On the free table (23) a per-player board takes `seat` as a
  per-player zone does.
- **Not added.** Team-owned containers, and boards declared on a piece type, are not part of this.

---

## 33. One value declaration and one visibility rule

### 33.1 One value declaration

A **value** is a named value on a thing. Every thing declares its values the same way, in a `vars` list read by one loader:
the definition's `vars` are the game's (`scope: "shared"`) and each player's (`"player"`); a piece type's are each piece's; a
zone's are the zone's; a board's are each space's, or each link's with `"on": "link"`.

```jsonc
"vars":       [ { "id": "score", "scope": "player", "initial": 0, "label": "Score", "show": true } ],
"components": [ { "id": "units", "zone": "box", "scope": "player",
                  "vars": [ { "id": "king", "initial": false },                                    // bare start: any value
                            { "id": "rank", "type": "number", "min": 1, "max": 9, "visibility": "owner" } ] } ],
"boards":     [ { "id": "sea", "scope": "player", "visibility": "owner", "counts": "owner",
                  "vars": [ { "id": "shot", "type": "choice", "values": ["none", "miss", "hit"] },
                            { "id": "toll", "on": "link", "initial": 2 } ],
                  "spaces": [ { "id": "a", "initial": { "shot": "miss" } } ] } ]                    // one space's own start
```

- **An entry** is `id`, then a bare `initial` or a declaration with `type` (21.1, 21.4), then `visibility` (33.2). `label`,
  `show`, `display` and `icon` are read on the definition's own list. `compute` (37) is read everywhere but on a link.
  `show` only chooses what the table draws; who may read the value is `visibility`.
- **Names.** Ids in one list are unique; a fixed property's name, or `id`, `label`, `kind`, `state` on a place, is an error.
- **In rules** one path reads and one writes: `x.name` and `x.name = v`, where `x` is nothing (the game), a player, a piece or
  a place. `next(x.name)` / `prev` step a declared choice or bounded number on any of them.
- **One change event.** `{ "on": "changed", "of": … }` hears every value alike (`weather`, `player.nerve`, `units.rank`,
  `sea.shot`, 21.2), with `thing` (nothing for the game), `old` and `new`, and `player` for a player's value.
- **State and view keep their keys**: `vars.g`, `vars.p`, `pieces[id].state`, `places[key]`; `props` on a piece, `state` on a
  place. The normalized form writes a nested list only when it has entries, and in an entry only what is not the default.

### 33.2 One visibility rule

Who is shown a thing is one question with one answer, `Sight.Shows(visibility, owner, viewer)`: `"public"` everyone,
`"owner"` the player it belongs to, `"hidden"` nobody (`"top"`: everyone, the top piece only).

| Asked of | Setting | Belongs to | A viewer who is not shown it gets |
|---|---|---|---|
| The pieces in a place | container `visibility` | the player whose copy the container is | `cards: null` |
| How many pieces a place holds | container `counts` | the same | `count: null` (with a hidden `visibility`, *where* pieces are is hidden) |
| A value | its `visibility` | the player; a piece's `owner`, else the player whose place it is in; the player whose copy a place is in | the name left out of `vars`, `globals`, `props` or `state` |

- **`reveal`** (one piece, or each piece of a list or place) sets a piece's own exception to that answer, forgotten when the piece moves to a different
  place: `reveal(piece, "nobody")` hides it from everybody; `reveal(piece, players)` shows those players the piece *and its values*
  whatever the settings say; showing a hidden piece to some players leaves it hidden from the rest, and showing it to every player ends that. `reveal(piece, "nobody")` takes back every showing, and `reveal(piece, "place")` clears both. The same function answers: the setting first, then the exception.
- **`"faceDown": true`** on a component set starts each of its pieces as `reveal(piece, "nobody")` would leave it (also pieces made by `create`); it is forgotten like any other exception when the piece moves.
- **`canSee(player, piece)`** is true when that player is shown the piece: by its place, or by a `reveal`.
- **`"owner"`** needs an owner: a player's value, a piece's value, or a value or `counts` of a per-player zone or board.
- **Looks** (`view.card`, `view.space`, `view.link`, `view.status`, and a derived value (`compute`) as a view shows it) are
  worked out for their viewer, from what that viewer sees and nothing else, in every game (not only one that declares
  something hidden):
  - a value they are not shown reads as nothing;
  - a place holds only the pieces they see, whatever its `counts` say: a hand that is the owner's, a hidden deck, and a
    public place with one piece turned face down (`reveal(piece, "nobody")`) all read without the pieces the viewer cannot
    see. `count(place)` is still the true count when the viewer is told it (and the count of what they see when not);
  - a piece they are not shown that is reached another way (kept in a variable) has no properties, values or abilities
    (each reads `null`), and asking where it is (`zoneOf`, `spaceOf`, `holder`, `owner`) fails, so the look shows nothing.

  A **worked-out value** (`compute`) whose working met any of these (a value or count not shown, a piece left out of a
  place, a piece not shown) is given to that viewer as `"?"`, never as a total of the part they do see; a look that reads it
  reads `"?"` too. So `sum(player.hand, c => c.points)` is the whole total to the hand's owner and `"?"` to everybody else,
  and becomes the true total for everyone the moment the pieces are shown. How many pieces a place holds stays known when
  the viewer is told the count. A value that should not be shown at all takes a `visibility` of its own (`"owner"`,
  `"hidden"`). To publish a summary of private things, keep it in a public value that rules update. Other rules read
  everything, a derived value read by a rule included; a move that read what its player is not shown cannot be undone (20.2).
  The one look that is not filtered is `view.card.back`: a back is what a piece shows to those who do not see it, so it is
  worked out from the piece as it is. Whatever a back reads is public.
- **Not filtered.** The `from`, `require` and labels of a player's moves are worked out for that player and only sent to
  them, reading everything (the validator's hidden-read warnings of 20.6 apply). A log line and the text of a public
  question are text made when the rule ran, the same for everybody: a rule that logs a private value has published it.
- **The trace** names a place whose counts are not public by its board only, and a non-public value without old and new.
- **Not added.** `"everyone but the owner"`, team visibility, values on a board itself, and a private log line.

---

## 34. One search; one name for each question

### 34.1 (removed)

Section 34.1 held the old spellings of built-in functions and commands. The engine reads only the names in the catalog; a
call to any other name is an error ("Unknown function 'x'." or "Unknown command 'x'.").

### 34.2 One search

Every path and group question is one of two searches (`Runtime/Search.cs`); the caller says what the steps out of a position are.

- **Nearest first** (`Search.Nearest`): positions settled once each, in order of cost and then of discovery. Behind
  `distance`, `route`, `reachable`, `groups` and the steps of a walked order (29.4). Every step looked at is one interpreter step.
- **Trails** (`Search.Trails`): every walk that takes no step twice, depth first. Behind `longestTrail` (28) and the listing
  of a walked order (29.4), under one bound, `EngineLimits.MaxSearchSteps` (10,000).

### 34.3 Where a piece is, and whose

- `owner(x)` takes a piece or a place and gives the player whose place it is (a piece on a piece: the place its outermost
  piece is in), or `null`. `piece.owner` is a different thing: the player a `scope: "player"` piece was made for.
- Three functions still say where a piece is, because they answer in three forms and each gives nothing where another
  answers: `zoneOf(piece)` is the key of its place as text (also for a space, `mat@0,1`, and a piece, `on@c1`); `spaceOf(piece)`
  is the space or link as a value, and `null` in an ordinary zone; `holder(piece)` is the piece it sits on, or `null`.
- `owner(piece)` for a piece on another piece gives the player of the place the outermost piece is in.
- These three are not folded into one: a space has `.id` and `.kind`, but each fold would be a conditional
  that works the piece out twice.

### 34.4 (removed)

Section 34.4 described rewriting an older definition for today. There is no older format to rewrite.

## 35. One order, directions, one rule model (`schemaVersion` 5)

Version 5 has two functions (`directions`, `turn`), one place property (`s.board`) and one board key (`directions`).

### 35.1 One order

There is one kind for a list picked in sequence, `order`, in two forms that share nothing but the name:

- **With a `start`** it is the walk of 29: each pick depends on where the last one led (`RouteDomain`).
- **Without**, it is a `pickMany` whose order matters: any `min` to `max` of the candidates in `from`, in any sequence. It
  is listed, checked and drawn at random by the code that serves `pickMany`; the one difference is that the picks reach the
  rules in the order sent, not in the candidates' order.

For both `pickMany` and an order without a start:

- **Picks are told apart by where they stand among the candidates**, not by value: with `"from": "[3, 3, 5]"` the answer
  `[3, 3]` is two picks, and `1` and `"1"` are two candidates. A value sent more often than it is on offer gets "Choose
  each item only once for …".
- **Checks**, in order: a list ("Choose a list of items for …"), the count ("Choose exactly N for …", "Choose between N and
  M for …", "There is nothing valid to choose for …"), then each pick ("That is not a valid choice for …", "Choose each
  item only once for …"). An answer wrong in count and in a pick gets the count message.
- **Listing** tries the smallest picks first, each size in the candidates' order (for an order: every sequence of it), until
  one passes the action's requirements, within the 2,000 completions of 15.1. No call is nested however long the pick, and
  every candidate looked at or given is one interpreter step.
- **Bots** draw the number of picks evenly from `min` to `max`, then that many candidates without putting any back.
- **View**: `candidates`, `min`, `max` (at most 500 candidates, 24.1), and no route keys (those are a walked order's, 29.5).

### 35.2 Directions

A direction is the `kind` of a link. Moving in one is `go(s, kind)` and `ray(s, kind)` on any board; nothing reads `row` and
`col` to move any more.

- **`s.board`** is the board a space or link is on (a property like `s.id`; a space's own `board` prop or value wins).
- **`ray(s, step)`** also takes a step of its own, `ray(s, x => space(x.board, x.row + 2, x.col + 1))`: the spaces reached by
  repeating it until it gives nothing or a space already passed, at most 400.
- **`directions(board)`** is the board's directions in the order they turn, clockwise: `n, e, s, w` on a generated grid
  (`n, ne, e, se, s, sw, w, nw` with diagonals), `ne, e, se, sw, w, nw` on a hex board, `next, prev` on a track. A board built
  by hand says its own with `"directions": ["up", "right", …]` (link kinds, each once); a generated board may too. It is
  normalized only when it differs from the generator's.
- **`turn(board, direction, steps)`** is the direction that many steps on round that list, wrapping; negative turns the other
  way. An unknown direction is an error: `turn(): "left" is not one of the board's directions (n, e, s, w).`
- **Facing** is therefore a value and these two functions: `piece.facing = turn(grid, piece.facing, 1)` turns right,
  `go(spaceOf(piece), piece.facing)` is the space ahead, `turn(grid, piece.facing, count(directions(grid)) / 2)` is behind.
- **A board is a list of its pieces**: `count(board)`, `filter(board, c => …)`, `any(board, …)` see every piece on its spaces
  (in board order) and then on its links.

### 35.3 One rule model

Everything a game does when something happens is a **rule**: `{ "id", "on", "if", "do" }`. What happens to a phase is five
more events, and what a phase does on them is a rule written on it.

| `on` | Runs |
|---|---|
| `"entered"` | when a phase becomes current through `goto`, `enter` or as the first phase |
| `"left"` | when `goto` or `leave` ends it (not when `enter` covers it) |
| `"resumed"` | when `leave` uncovers it |
| `"resolved"` | after a simultaneous phase's submissions were resolved |
| `"timeout"` | when its `timeLimit` runs out (not while a turn is held to be ended, 20.6) |

```jsonc
"phases": [ { "id": "deal", "rules": [ { "on": "entered", "do": "shuffle(deck); goto(\"play\");" } ] } ],
"rules":  [ { "id": "tidy", "on": "left", "phase": "play", "do": "move(table, discard);" } ]
```

- **On a phase**, `rules` holds only these five events and each rule is about that phase. `id` is optional (default
  `<phase>.<on>`), `if` is allowed, and there may be several for one event: they run in the order written.
- **Anywhere else** (the definition's `rules`, a piece type's or an item's `rules`) the same events may be heard, for every
  phase or only the one named in `"phase"`. A piece's rule runs only while the piece is in a live place (15.2), with `self`.
- **Order** for one event: the phase's own rules, the definition's, then those of pieces in play. They run at once (13.5 step 5; step 2 for `resolved`); what they change joins the queue. They bind no names (`me` is `null`).
- **Checks** keep their sense: a phase with no actions needs an `entered` rule that moves on; a simultaneous phase needs no
  rule to end a round (one that goes nowhere else starts the next, 35.3); `resolved` and `timeout` rules on a phase need `mode: "simultaneous"` and
  `timeLimit`; a `timeLimit` with no `timeout` rule is a warning.
- **`changed` names what it watches in `of`**, always (21.2).
- **Trace**: every rule that ran for a phase event is `{ step: "advance" | "do", kind: "rule", ruleId, path }`, with the
  rule's own path (`phases[i].rules[j]`). The reason a
  game ended reads `phase script '<phase>'` for a rule written on the phase, and `rule '<id>'` otherwise.
- **Not folded**: a prompt's `do` / `onEmpty` / `onTimeout` (20.5) and `endTurn.do` (20.3) belong to one question or one
  held turn and bind its answer.

## 36. Acting alone, winners against a reference, a worth that depends on the rest, many decks, a new round

Five things a dealer game needs (`docs/ui-plans/designer-journey-blackjack.md`), and what each is written with. One is an
addition (36.3); the others are what the format already had, written down so that every editor writes them the same way.
`src/Meepliton.Tests/Engine/Fixtures/blackjack.json` uses all five and nothing else.

### 36.1 Something acts by itself until a condition holds

A standing rule (13.4): its `if` is the condition to go on, its `do` is one step. It fires again and again within the one
action until the `if` is false, before any pending change of phase is applied (13.5 runs step 4 before step 5), and at most
50 times (the standing-rule limit; the action is refused beyond it).

```jsonc
{ "id": "dealerDraws", "on": "always", "if": "phase == \"dealer\" and dealerTotal < 17 and count(deck) > 0", "do": "move(last(deck), dealer);" }
{ "id": "refill",      "on": "always", "if": "count(market) < 5 and count(stock) > 0",                        "do": "move(last(stock), market);" }
```

What happens once it has stopped is the next thing in the cycle: a later standing rule, or the phase the `entered` rule
already asked for (`"do": "foreach (c in dealer) { reveal(c, \"place\"); } goto(\"result\");"`: the dealer draws, then
`result` is entered).

### 36.2 Several winners, judged against a reference value

`endGame` takes any list of players, so the judgement is a `filter`; an empty list is a game nobody won.

```jsonc
"endGame(filter(players, p => p.total <= 21 and (dealerTotal > 21 or p.total > dealerTotal)));"
"endGame(filter(players, p => p.score >= target));"
```

### 36.3 A piece whose worth depends on the rest: `sum` with a limit

`sum(list, x => worth, limit)`: with a third argument the expression may give, for any item, a **list of numbers the item
may count as** in place of one number. The total is the largest that does not pass `limit`; when every choice passes it,
the smallest total there is.

```jsonc
"compute": "sum(player.hand, c => c.rank == 1 ? [1, 11] : min(c.rank, 10), 21)"   // an ace is 1 or 11
"compute": "sum(me.meld, c => c.wild ? range(1, 13) : c.rank, target)"              // a wild is whatever fits best
```

- Without a limit nothing changes: a list for an item is the error it was (`sum() needs a number, not a list`).
- An item's list must hold at least one number; numbers may be negative; equal numbers count once.
- Every total looked at is one interpreter step. While no choice is negative, totals already over the limit are dropped
  as they appear, so the cost is at most the number of items times the limit.
- A worth that depends on the rest but is not a choice (a tile worth double next to water) needs no limit: it is the
  expression itself, `sum(tiles, t => any(linked(spaceOf(t)), s => s.water) ? t.points * 2 : t.points)`.

### 36.4 Many identical decks in one pile

A piece type's `count` is how many copies of each combination there are, and may read an option (15.4):
`"options": [ { "id": "decks", "kind": "number", "min": 1, "max": 8, "default": 1 } ]`, `"count": "option.decks"`. Every copy
is its own piece with its own id (2: copies of a combination are consecutive), so eight decks are 416 distinct cards in
one place, shuffled, hidden and moved like any others (limit: 2,000 pieces).

### 36.5 A new round

`move(place, place)` moves everything in a place, and a piece that changes place forgets its `reveal` (33.2). A round is
therefore a procedure, called from the `entered` rule of a phase that a later `goto` returns to:

```jsonc
"procedures": [ { "id": "deal", "params": [], "body":
  "foreach (p in players) { move(p.hand, deck); p.done = false; } move(dealer, deck); shuffle(deck); foreach (p in players) { move(take(reverse(deck), 2), p.hand); } move(last(deck), dealer); reveal(last(dealer), \"nobody\"); move(last(deck), dealer); order = filter(players, p => not p.done); current = first(order);" } ],
"phases": [ { "id": "deal", "rules": [ { "on": "entered", "do": "deal(); goto(\"play\");" } ] } ]
```

Dealing in an `entered` rule and not in `setup` means the first hand and every later one are the same rule, and that
`changed` rules hear what the deal changes (setup's changes are not heard, 21.2).

**Finished for this round** is a player value (`done`) and the turn order: the move sets `me.done = true`; one rule takes that player
out (`{ "on": "changed", "of": "player.done", "if": "new == true", "do": "order = filter(order, p => p != player); if (current == player) { current = next(player); }" }`);
and when the last one is out the turn passes to nobody (13.5), which the game hears:
`{ "on": "turn", "if": "current == null and phase == \"play\"", "do": "goto(\"dealer\");" }`.

### 36.6 Shapes the builder writes

The builder writes these with the format above. They add nothing to it.

**A shared place that keeps drawing, with no phase of its own.** When the last player is finished for this round,
`current` is `null`. A `turn` rule with `current == null` turns the place's pieces face up. A standing rule draws one
piece while `current == null`, the total is below its number and the pile is not empty. A second standing rule, with the
same test negated, ends the game.

**A shared place that fills.** Each player has a value `played` (`"type": "piece"`, starting `null`). One `acted` rule,
with `"if": "count(row) > count(players, p => p.played != null)"`, sets `me.played = last(row)`. When every player has a
`played` piece, it picks the winner with `maxBy` (the highest number, of the first piece's suit when suit counts). The
winner either scores, and the pieces move to a shared discard place, or takes the pieces into a place of their own. The
rule then clears every `played` and sets `current = winner`.

**A turn in two ordered steps.** Two phases, and two `acted` rules placed before the other rules:

```jsonc
{ "id": "after_play",  "on": "acted", "if": "phase == \"play\" and current != me and contains(order, me)", "do": "current = me; goto(\"stage\");" },
{ "id": "after_stage", "on": "acted", "if": "phase == \"stage\" and current != me", "do": "goto(\"play\");" }
```

The moves themselves do not change. A move that would pass the turn after the first step keeps it and goes to the second.
(When no move of the first phase passes the turn or finishes the player, `after_play` leaves out `current != me`.)

**A move with several destinations.** `to` is a `pick` from a list of the places, and what differs between them is told
apart by it. A cost or a limit of one destination is a `require` that passes for the others; the place's own limit rule
is then scoped away from the move.

```jsonc
"params":  [ { "name": "card", "from": "me.workers" }, { "name": "to", "from": "[area, area2]" } ],
"require": [ { "when": "to != area or count(area) < 1", "message": "Forest is full." } ],
"effect":  "move(card, to);\nif (to == area) {\n  me.Wood += 2;\n}\n..."
```

**What arriving does, and what it costs.** One row is one statement after the move: `x += n;`, `x = n;`,
`x += otherValue;`. A row that takes away also adds a `require`, one per value and destination with the rows summed
(`me.Wood >= 2`, "Needs 2 Wood."). Without that test, a value with a `min` is written `x = max(x - n, min);`.

**For each.** The amount is a count, times the row's number when it is not 1: `me.Score += 2 * count(me.hand);`. Next to
the space landed on: `sum(linked(to), n => count(n, x => x.owner == me))`. On a square grid, "all 8" (or a grid with
diagonal links, for the 4 sides) is a `filter(spaces(board), ...)` on row and column distance instead of `linked`. In
everyone's place: `count(flatten(map(players, p => p.tiles)))`. `x.kind == "..."` is added when there is more than one
piece type.

**Placing onto a board.** The move's `to` is a `pick` of spaces, filtered by where it may go, with
`"input": { "drag": { "piece": "card", "to": "to" } }`:
`filter(spaces(board), s => count(s) == 0 and any(linked(s), n => any(n, x => x.owner == me)))` is "an empty space next
to one of their own"; "next to any piece" tests `count(n) > 0`; "any empty space" keeps only the first test.

**A roll or a button.** An action with no `params`. A roll sets `face` with `random`, logs it, writes the rows that
always happen (`add the roll` reads the face), then one `if` for each face test. A turn that goes on writes nothing
after. When a face ends the turn and the turn would otherwise pass or finish, that last step is inside `if (not (...))`.

```jsonc
"effect": "last(dice).face = random(1, 6);\n...\nTurntotal += last(dice).face;\nif (last(dice).face == 1) {\n  Turntotal = 0;\n  current = next(me);\n}"
```

**A new round.** A shared counter and a standing rule that fires when the round is over (`not any(order, p => canAct(p))`,
or `current == null` for "everyone is finished") and, with a last round, `round < n`. It sends moved pieces back, sets
every `done` to false and restores `order` when players can be finished, adds 1 to the counter, and ends the game if
still nobody can act. The skip rule of 13.5 is guarded by `any(order, p => canAct(p))`. "Ends after round n" is a second
rule: `round >= n and` the same round-over test.

**Roll, then move along a track.** A shared toggle records that the player has rolled. The roll action requires it to be
off, sets each die's `face` with `random`, and switches it on; if no piece can then move, it switches it off and passes
the turn. The move action requires it to be on, and its `piece` parameter lists only the player's pieces not yet on the
last space. The piece goes forward by the roll (a piece off the track counts as position -1) and stops on the last space.
Another player's pieces on the landing space go back to their owner's supply, except on the last space, which is safe.
The action switches the toggle off and passes the turn. A standing rule ends the game when all of one player's pieces are
on the last space.

**Ending when nobody can act.** The draw action has `"require": [{ "when": "count(deck) > 0", ... }]`, so it stops being a
move when the pile is empty. The two standing rules of 13.5 (`nobodyCanAct`, then `skipWhoCannot`) end a blocked game and
skip a player with no move.

---

## 37. Worked-out values on pieces, places and spaces

A `vars` entry of a piece type, a zone or a board (its spaces) may have `compute`, like one of the game or a player:

```json
"components": [ { "id": "card", "zone": "deck",
    "vars": [ { "id": "beatsPile", "label": "Beats pile", "compute": "self.points > pile.top" } ] } ],
"zones": [ { "id": "pile", "scope": "shared", "vars": [ { "id": "top", "compute": "count(self) == 0 ? 0 : max(map(self, c => c.points))" } ] } ]
```

- **`self`** is the piece, the zone (a player's own copy of it) or the space. It is read like any value: `this.beatsPile`,
  `pile.top`, `me.hand.total`, `space(map, "a").held`. `placeOf(piece)` gives the place a piece is in, to count or look through.
- **Nothing is stored.** It is worked out when read and cannot be assigned. `type` and `values`, if given, say what it gives
  for an editor; the engine does not check them.
- **Cycles** are refused at load where the holder is certain: `self.x`, `pile.x`, `me.hand.x`, and `x.name` in a lambda over
  `pieces("card")` or a set filtered to `x.kind == "card"`. Same-named values of other things are not a cycle. A loop through
  a piece reached any other way (`sum(pile, x => x.strength)`) fails in play at the limit of 64 nested calls.
- **No change event.** A `changed` rule on a worked-out value of a piece or place is an error; listen to what it is worked
  out from. (One of the game or a player is watched as before, 21.)
- **In a view** it is worked out as that viewer sees the table, and is `"?"` when that is not enough to work it out (33.2):
  a total over a closed hand is never a total of nothing. To tell nobody else the value at all, give it `"visibility": "owner"` or `"hidden"`. Each is worked out once for a
  view, and counts against its step budget.
- A view that ran out of its step budget while being drawn says `"valuesCut": true`; what was not worked out is missing.
- A place value with a `label` is also named in the view: `"stateLabels": { "top": "Top points" }` beside `state`.

## 38. Nothing is safe to read

A rule may point at a piece or space that is not there: the top of an empty place, `maxBy` of an empty list, `space(board, …)`
off the board. Using such a value does not stop the game:

| Written on nothing | Result |
|---|---|
| `nothing.prop` | nothing |
| `count`, `filter`, `any`, `first`, `last`, `maxBy` and every other list function | as for an empty list |
| `spaceOf`, `placeOf`, `owner` | nothing |
| `<`, `<=`, `>`, `>=` with nothing on either side | false |
| `move(nothing, place)`, `move(piece, nothing)` | nothing moves |
| `nothing.prop = value` | nothing is set, and `value` is not worked out (so `p.gold += 1` on nobody does nothing) |

`==` and `!=` are unchanged (nothing equals only nothing). Arithmetic with nothing is still a rule error.

## 39. Starting on a player's own board; boards that grow

### 39.1 Per-player pieces start on their owner's copy of a board

A space key of a board with `"scope": "player"` is written without an owner (`"plot@0,0"`), as on a shared board, where a
**per-player** component set names its starting place (`zone`, or an item's `at`). Each player's pieces then start on that
space of the player's own copy (`plot|<player>@0,0`). A shared set may not start on such a board
("… is a space of a board each player has, so only per-player pieces can start there").

Uses: a marker that starts on the first square of each player's own track; a home piece in the corner of each player's mat.

### 39.2 `generate.grows`

```json
{ "id": "land", "generate": { "kind": "grid", "rows": 1, "cols": 1, "diagonals": true, "grows": true } }
```

A `grid` or `hex` board with `"grows": true` has no fixed size. Whenever a piece is put on one of its cells (`move`,
`create`, or a piece that starts there), every cell around that cell that is not there yet is made: a space with the id
`"<row>,<col>"` and the props `row` and `col`, linked both ways to each neighbour that exists, by the same kinds of link
the generator writes (`n`, `e`, …, the diagonals when the grid has them). Rows and columns left of or above the first
cell are negative. So the empty cells of the board are exactly the positions next to an occupied or already-made cell,
and a rule needs nothing new to offer them: `filter(spaces(land), s => isEmpty(s))`.

- Growth is recorded like `addSpace` and `addLink` (15.4) and undone with the move that caused it. It stops silently at the
  limits of 12.1: no more than 400 spaces on a board.
- The board is laid out afresh whenever it has grown: `x`, `y`, `w`, `h` and `aspect` cover the rows and columns it now
  has, so the picture always fits and stays centred, and a cell's `label` counts from the top left as it now is
  ("row 2, column 2"). Ids, `row` and `col` never change.
- Position functions (`go`, `ray`, `linked`, `distance`, `groups`, `directions`, `turn`) read the grown board like any other.
- `grows` with `track` or with `corners` is an error.

Uses: a land laid tile by tile; a word grid that spreads from its first word; a hive of hex pieces with no board under
it; a tableau each player builds outward on a board of their own (`"scope": "player"`).

## 40. Faces that show a piece's own properties; shapes; surfaces; the cover

Presentation only, like sections 8, 12.3 and 19: nothing here is read by a rule.

### 40.1 `view.card.shows`

A face can be laid out from the piece's own values instead of one label or one picture. `shows` is a list (at most 12);
each entry says where on the face, how it is drawn, and the value:

```jsonc
"view": { "card": { "shows": [
  { "at": "top-left", "as": "badge",   "value": "card.cost" },
  { "at": "top",      "as": "text",    "value": "card.name" },
  { "at": "center",   "as": "image",   "value": "card.picture" },
  { "at": "bottom",   "as": "symbols", "value": "card.coins", "image": "\"coin\"" },
  { "at": "face",     "as": "color",   "value": "seatColor(card.owner)" }
] } }
```

| `at` | `face` (the whole face), `top`, `center`, `bottom` (bands), `top-left`, `top-right`, `bottom-left`, `bottom-right` (corners). Default `center`. |
|---|---|
| `as` | `text`, `badge` (short text in a disc), `symbols` (a whole number: that many marks, each drawn as `image` when it names a picture), `color` (a palette name or `#rgb` / `#rrggbb`), `image` (an asset name or `sheet#cell`). Default `text`. |
| `value` | An expression with `card` bound, like every other look. |

- An entry whose value is nothing, empty text, 0 symbols, not a colour, or names no picture is left out for that piece. So
  one `shows` list serves several kinds of piece: an entry asks only the kinds that have the value.
- Several entries may share a place; they are drawn in list order.
- Projection: `CardView.shows?: { at, as, text?, count?, color?, image? }[]`, written only when the definition has
  `shows`, and only for a face the viewer sees. `symbols` carries `count` (at most 20) and `text` (the whole number);
  `image` is an `ImageRef`.
- An `image` entry's `text` is the picture's name in words. A piece's accessible name is `label`, then the words and
  picture names on its face that neither `label` nor `detail` already says.
- `label` stays the accessible name and the fallback; `detail` stays the longer text. When a piece has `shows`, the
  renderer draws them in place of the label. `image` with `face: "art"` (19.2) is the same as one `image` entry at `face`.

Uses: a card with its cost in a corner and its name on a band; a tile coloured by its terrain; a die showing its value as
pips; a pawn in its owner's colour; a token with a picture chosen by one of its properties.

### 40.2 More shapes

`view.card.shape` (12.3) also takes `wide` (rect, 140), `token` (round, 100), `block` (rect, 100), `pawn` (rect, 75) and
`die` (rect, 100). The projection writes `CardView.shape` whenever the look names a known shape, so the renderer can draw
its thickness or silhouette. `outline` and `aspect` still override the preset.

### 40.3 Surfaces and typefaces in the theme

- `style.theme.pattern` is how the table's surface is drawn, and `style.theme.backPattern` how the back of a piece is
  drawn when it has no picture: one of `plain`, `felt`, `linen`, `wood`, `paper`, `slate`, `dots`, `stripes`, `diamonds`,
  `weave`. Each is drawn by the renderer from the theme's own colours (`background`, `cardBack`); another word is an error.
- `style.theme.font` also takes `rounded`, `slab`, `hand`, `poster` and `classic`.

### 40.4 The cover

`style.cover` is an asset name (checked like `backgroundImage`): the picture shown for the game where games are listed.
It is in the normalized definition and not in a player's view. The designer list (`GET /api/designer/definitions`) gives
each game's `cover` as an asset id, or null.

## 41. Board and place looks; a space's written name; values drawn as things; a line in the log for every move

### 41.1 `style.boards.<id>` and `style.zones.<id>`

A board's style takes five more keys. Each is written to the normalized definition and to a player's view only when it is
not the default.

| Key | Values | Default | Meaning |
|---|---|---|---|
| `shape` | `filled`, `outline`, `round` | `filled` | How an empty space is drawn. `showGrid: false` (section 19.4) still means "not at all". |
| `labelAt` | `below`, `above`, `center` | `below` | Where a space's words go: along its bottom edge, its top edge, or in its middle. On a map of named places, the plate under, over or on the space. |
| `area` | `[x, y, w, h]` | `[0, 0, 100, 100]` | Where the spaces lie on the board's picture, in percent of the picture: a space at `sx, sy` is drawn at `x + sx * w / 100`, `y + sy * h / 100`, and its size is scaled by `w` and `h`. `x`, `y` are -100 to 100; `w`, `h` are 5 to 300. Anything else is an error at `.area`. |
| `frame` | boolean | `true` | Whether the board is drawn in a frame. |
| `title` | boolean | `true` | Whether the board's name is written above it. When false the name is still the board's accessible name. |

A zone's style takes `frame` (default `false`: a tray drawn round the place) and `title` (default `true`), with the same rules.

### 41.2 `view.space.name`

`boards[].view.space.name` is an expression like `label`, with `space` in scope. `label` is what a space is called aloud;
`name` is what is written on the board when that should be less (a place's name without what it pays). A space's view has
`name` only when it differs from `label`. A table writes `name` when it is there, and `label` otherwise.

### 41.3 `display` on a number

A variable's `display` is one of `value` (the default), `none`, `die`, `track`, `tokens`. The last three apply to whole
numbers of zero or more; anything else is drawn as `value`.

- `die`: a die face with the pips of 1 to 6, or the figure for other numbers.
- `track`: steps from the variable's `min` (else 0) with a marker on the value. The view carries `min` and `max` when the variable has them; with no `max` a table
  ends the track at the next ten.
- `tokens`: that many tokens, drawn with the variable's `icon` when it has one, with the figure beside them.

The value's label and words are unchanged and remain its text alternative.

### 41.4 The log

When a game's definition has no `log` command anywhere, the engine writes one line for every accepted move, as a short
sentence: `<player's name>: <the action's label>`, then a space and the first thing chosen, then the rest (only parameters
that pick a piece, several pieces, or an order; at most six). A place that follows something else is where that went, so it
follows ` → `; anything else follows `, `. A link is named by its two ends (`Harbour – Mill`), a space by its label, a zone by
its label. The mover's own name is not repeated on their pieces (`Bob: Slide Stone → row 3, column 2`, not `Bob's Stone`).
A typed number or word is never written.

**Who reads what.** The same rule holds in every game; there is no kind of game in which it is relaxed, and nothing about
the definition is looked up to apply it.

- **The mover** reads the line above. A piece is named as their own view shows it, after the move or, when the move took it
  out of their sight, before it; one they saw at neither time is not named (when none of what was chosen may be named the
  line ends ` (a hidden piece)`).
- **Everyone else, onlookers included, reads a line worked out from three things only: their own view (section 3) before the
  move, their own view after it, and the mover's name.** It never holds the action's name, what was chosen or typed, or why
  something was refused. Two tables that look the same to a reader therefore give that reader the same line, whatever differs
  out of their sight. This holds for every accepted move, including one that only asked or answered a question (the mover
  reads nothing for those), so that whether a line appears says nothing either.

  The line is `<mover>: <change>; <change>; …`, or `<mover> acted` when the reader saw nothing change. Pieces come first,
  then the other changes. The whole line is at most 600 characters (clauses are dropped from the end until it is, and
  ` +<n> more`, after `; `, counts them), each name at most 24, with runs of white space written as one space. A client may
  fold a long line behind "+N more".
  - pieces: `<piece>, <from> → <to>` for one the reader sees in both places (`Player 1: Pawn, Path 1 → Path 4`);
    `<piece> → <to>` for one that came into their sight; `<piece> left <from>` for one that went out of it; `<piece> turned face down` for one that went out of sight where it lies (its place now counts one more piece it does not show). A piece is named
    by its label in the reader's view; a player's place is `<player>'s <place>`. Several pieces that went the same way are
    one clause, `<n> pieces`.
  - values and counts: `<name> <old> → <new>` for a shown value (a player's is `<player>'s <name>`), a place's or a piece's
    value, and the count of a place whose pieces the reader does not see. A value that holds a player, a piece or a place is
    written by the name the reader's view gives it, never by an id (a piece they do not see is `a hidden piece`); a choice by
    its label; an empty text or no value is `nothing`; a list or a map is `<name> changed`.
  - `stage <label>` when the phase changed, then `<player>'s turn` when the current player changed.
  - The mover's own name is not said twice: their places, values and pieces go without `<player>'s`
    (`Player 2: Points 3 → 4`, `Ann: Fox, Hand → Table`).
- **Time that ran out is nobody's move.** What a timer, a time limit or a question's time limit did when it ran out (15.3) is
  one line that every reader, the one whose clock check found it included, gets worked out the same way from their own two
  views, with `Time ran out` where the mover's name would be: `Time ran out: n 0 → 1`, or just `Time ran out` when they saw
  nothing change. When it is found by a player's action instead of a clock check, that line comes first and the action's own
  line, worked out from the table as it stood after the time ran out, second.
- **What choices made together bring about is nobody's move** (16). The last choice to be locked in reads like every other
  one: its maker reads what they chose, everyone else `<name> acted`. A second line follows for what carrying all the choices
  out changed, worked out for every reader, the last chooser included, from their own two views, with `Everyone chose` where
  the mover's name would be: `Everyone chose: stock 1 → 0`, or just `Everyone chose` when they saw nothing change.
- **A choice that was skipped** when choices resolve (16) is read only by the player who made it:
  `<name>'s '<action>' was skipped: <reason>`. Nobody else gets a line for it: that a choice could not be carried out can say
  what it was. Each reader's `logTotal` counts only the lines that reader was given.
- **"Took back"** is `<name> took back a move` for everyone but the one who took it back, who reads
  `<name> took back: <the move, in their own words>`.

A game that writes its own log lines gets none of these: what its `log` commands write is the designer's, and everyone reads it.
Whether it does is read from the checked rules (a `log` command somewhere in them), never from how the definition is spelled.

**Nothing is decided by spelling.** The engine and the host never search the text of a stored definition or state. A table's
state comes back from the database with other spacing and its keys in another order; the game loaded from it behaves, hides
and logs exactly as before. `when`, `options` and `extends` are found as keys of the parsed definition.

What a move showed and hid again in one step is in 41.6.

### 41.5 What the table does by itself (renderer, no format keys)

These are rules of the table that draws a view. They add nothing to a definition.

- **One grid.** Every table is drawn on the grid of section 23, whether `table.widgets` was written or not. The wide grid
  fits fourteen rows into the window; a table with more rows scrolls. A game with no `table.widgets` (and no section 18
  `areas`) gets the **automatic arrangement**, as ordinary widget rectangles: one `actions` strip on row 1 (it says whose
  turn it is and carries the settings cog; there is no separate `title` or `turn` widget); with boards, the boards on the
  left at full height, sized by their shape (the others' copies of a per-player board beside the viewer's own), with a
  column beside them for `me`, `players`, heaps, shared values and the log, shared rows under the boards and the viewer's own places (`zone`, `seat: "me"`) along the
  bottom edge; without boards, `players` across the top, the shared places centred in the middle, and `me`, the viewer's own
  places and the log along the bottom. It depends on how many players are seated.
- **Phone.** A layout with no `phone` keys is derived from the wide one, in this order: `actions`, the compact header
  (`title`, `clock`, `turn`, `values`), zones of the others, `players`, shared boards/zones/tabs, the viewer's own zones,
  `me`, `log`, the rest. `actions` is 8x2 and wraps onto two lines; `me` and `players` are always 8 wide. Others'
  copies of a per-player board follow `me`. A phone row is as tall as what is in it: a derived layout's `h` only orders,
  an arranged one's `h` is a minimum, and nothing but the log scrolls inside a box; a fan of pieces wraps.
- **The strip.** An `actions` widget one row high on row 1 grows downwards when it has more to show (many choices, the
  result), moving the table down; it never covers it.
- **Pieces fit their place.** A `zone` widget draws its pieces as large as its rectangle allows (a row wraps to at most
  three lines; a fan overlaps, up to half a piece, before it shrinks). Nothing scrolls sideways inside a place.
- **Seats.** `players` and `me` draw each player as a plate: an initial in the seat's colour with the seat number, the
  name, the shown values, and for a place whose pieces the viewer may not see, up to five backs and the count.
- **Marks.** A shown value whose declared type is `player`, `piece` or `place` and that holds one marks that player's
  seat, that piece, or that zone, space or link with the value's label (a text badge and an outline, never colour alone).
  The value itself is still drawn where the layout puts it.
- **Surface.** A board with no picture is drawn on a textured mat in the table's colours; because it is drawn per plane it
  extends as a growing board grows. Spaces of `shape: "outline"` are drawn as wells pressed into the mat.
- **Arranging.** A host may pass the table an `arrange` callback (Studio's Table view does). The table then draws a handle
  over every widget; moving or resizing one keeps it in the grid, swaps it with a neighbour it is dropped on when the place
  it left is free, and otherwise pushes what it lands on straight down. Nothing overlaps. The callback receives the whole
  list with every widget's place on the screen being arranged (`wide` or `phone`); written into `table.widgets` it is the
  arrangement. Until a `phone` place is written the phone layout stays derived.

### 41.6 What a move showed and hid again (`glimpsed`)

A `reveal` can show a face that the same move takes back, as when two tiles that do not match are turned down again. The
view then carries, until the next accepted move, `glimpsed: { seq, pieces: [{ at, card }] }`: for each piece that `reveal`
brought into **this viewer's** sight during the move and that they do not see now, the place it was at and the card as
their own view drew it at that moment. A piece that lies on a piece `reveal` showed comes into sight with it and is kept
the same way. What setting up showed and hid is there in the first view. A viewer who never saw a face is given nothing
about it, and an onlooker is never given any.

A glimpse is a face, never a piece to follow, and it tells a viewer nothing they were not shown:

- **No identity.** The card's `id` is `glimpsed-<n>`, where `n` is its position (from 0) in this viewer's own list as it
  is drawn. `at` is the outermost place: for a piece lying on another, the place that piece is in, never the piece. The
  card has no `on`, and its `props` leave out every value declared as a piece or a list of pieces, and any other value
  that holds a piece id. They are left out, not replaced by tokens.
- **Nothing of where it went.** There is no word on whether the piece is still at `at`. One that was hidden and then moved
  out of sight reads exactly like one turned down where it lay.
- **Each viewer apart.** At most 12 pieces are kept **for each viewer** of one move, counted over that viewer's own faces
  alone. `seq` is the viewer's own count: it goes up by one for each move that showed **that viewer** something, and never
  goes down, also not when a move is taken back. So a viewer's ids, `seq` and list are the same whatever anyone else was
  shown in the same move or in the moves before.
- **No take-back.** A move that left its mover a glimpse showed them something: it cannot be taken back, nor the moves
  before it (20.6).

The automatic log names the faces in the reader's line, in one wording whatever became of the pieces:
`turned Sun, Moon face up, then face down`. Each face is said once: what a timer showed is in the line of the time that
ran out, not again in the line of the move that found it, and a line never repeats what the move before showed. The table
shows each face again for about a second and a half (any click ends it) before drawing the state after; with reduced
motion it does not, and the log line is what says it.
