# Spec: Engine Core for Data-Driven Games

**Status:** Draft (round 1)
**Date:** 2026-12-17
**Authors:** analyst (round 1); architect to challenge in round 2

## Problem

Every Meepliton game today is hand-written C# (`src/games/Meepliton.Games.*`) plus a hand-written React module (`apps/frontend/src/games/*`, registered one line at a time in `apps/frontend/src/games/registry.ts`). Only developers can add a game, and each one reimplements the same ideas (shuffled decks, hidden hands, turn order, scoring) from scratch. The owner wants Meepliton to become a place where non-coders create any board or card game from shared building blocks. Before any editor, AI authoring tool or catalog can exist, the platform needs a **game definition format** and a **deterministic interpreter** that can run a game from data alone. This spec covers only that core.

## Solution

### Overview

Introduce a game definition (a versioned, serialisable document: components, zones, setup, turn structure, actions, rules, scoring, end conditions, plus a visibility policy and minimal presentation hints) and an **engine** library that interprets it. The engine is a pure library (`Meepliton.Engine`, no ASP.NET, no DB) with these operations:

- `Validate(definition)`: static checks (schema, references, type-check of expressions, termination heuristics, per-player-count sanity). Returns structured diagnostics with source locations.
- `CreateInitialState(definition, players, options, seed)`.
- `GetLegalActions(definition, state, playerId)`: enumerates or describes currently legal actions (needed for bots, UI highlighting and MCP).
- `Apply(definition, state, action, playerId)`: returns new state, events and effects, or a rejection reason. Fully deterministic given state (the RNG state lives inside the state).
- `Project(definition, state, playerId)`: per-player view honouring visibility rules.
- `Simulate(definition, botPolicy, seeds, limits)`: plays N games with random bots, returns outcome statistics, stuck/deadlock detections, step-limit hits, average length.
- `Inspect(definition, state/trace)`: step-by-step trace of which rules fired, why an action was rejected, and state diffs.

A single platform module, `DataGameModule`, adapts the engine to `IGameModule`/`IGameHandler`. It loads the definition for the room, runs the engine and stores engine state in the existing opaque `rooms.game_state` JSONB (ADR-004, ADR-009). Existing hand-built modules are untouched.

### Role of Hyperbee.XS and Parlot

- **Parlot** is the parsing foundation for the textual form of rules (and for the expression sub-language). It produces the canonical AST (see below).
- **Hyperbee.XS** supplies the expression-script language and its expression-tree compilation. Proposal: use XS as the *grammar and semantics basis* for rule expressions (conditions, value computations, small effect statements) but run them through a **restricted dialect**: a whitelist of node types and a whitelist of engine-provided functions only. No member access on arbitrary .NET types, no `new`, no reflection, no loops without bounds, no static calls outside the whitelist. Compilation to .NET expression trees (and then delegates) is an optimisation, not a requirement; an interpreter over the same AST must exist (see open questions on sandboxing and on whether compilation is worth it at all given the threat model).
- XS's role is therefore **expression evaluation inside rules**. The overall game structure (zones, phases, actions) is declarative data, not XS script.

### Canonical representation: AST first, text and blocks are views

Proposal: the **canonical form is a typed JSON AST** (rule nodes with a `type`, typed slots, stable node ids and a definition `schemaVersion`). Text (XS-flavoured, parsed with Parlot) and blocks (Scratch-style) are two projections of that AST:

- Text -> AST via Parlot; AST -> text via a pretty-printer. Round-trip must be lossless modulo whitespace and comments (comments are AST nodes or trivia attached to nodes).
- Blocks <-> AST is one-to-one by construction: each AST node type has a block shape (name, slot types, colour category). The AST node type catalogue is therefore also the block palette. This forces the rule vocabulary to stay finite, typed and friendly.
- Rationale for AST over text as canonical: (a) block editors and MCP tools can patch nodes by id without reparsing, (b) storing text would make the block editor depend on the parser's error recovery, (c) diffs and versioning are structural. Cost: the AST schema becomes a long-lived public contract; hand-editing JSON is not the intended text experience (text view exists for that).

### Building blocks (vocabulary)

| Block | Meaning |
|---|---|
| Component types | Card (with typed properties, e.g. suit/rank), token, tile, piece, die (n sides), counter/track. Definitions list component *kinds*; instances are created at setup. |
| Zone | Named container of component instances with an ordering mode (ordered stack, unordered set, grid cell, slot). Ownership scope: shared or per-player (instantiated per seat). |
| Deck / hand / discard / market | Zones with presets (default ordering and visibility); not distinct engine concepts. |
| Board | A **graph** of nodes and edges is the single underlying structure. Grid, hex and arbitrary graph (Catan vertices/edges, Power Grid network) are generators/presets that create nodes, edges and coordinates, so adjacency queries are uniform. Pieces sit on nodes or edges. |
| Counter / track | Named numeric value, global or per player, with optional min/max and clamping. |
| Dice | Roll N dice of sizes via the seeded RNG; result stored in state and recorded as an event. |
| Visibility | Per zone and per property: public, owner-only, hidden-from-all (face down), or custom predicate; count of hidden zone contents is always visible unless declared otherwise. Drives `Project`. |
| Turn structure | A hierarchy of **flow nodes**: game > round > phase > turn > step, with sequencing, repetition and conditional branching. Active player set per node: one player, all players (simultaneous), or a computed ordered list (turn order recalculated). |
| Actions | Named player-initiated moves with typed parameters, a precondition (expression), and an effect (list of statements). Parameters can be selections from computed legal sets (a card in hand, a node on the board). |
| Triggers/events | Reactions to engine events (card moved, counter changed, phase entered) for rules like "when a player reaches 10 points". |
| Sub-games | Reusable flow fragments with their own participants and inputs: **auction**, **trade**, **bidding** as library flows rather than ad-hoc rules. |
| End and scoring | End conditions evaluated at defined checkpoints; score formulas; final ranking and winner(s) mapped to `GameOverEffect`. |
| Randomness | One seeded PRNG (algorithm specified, platform-independent), seed chosen at room start and stored inside state. Shuffle and dice only through it. |

### Rule language scope (simple but able to express complex systems)

Statement-level vocabulary is small (move component, set/add counter, shuffle, roll, deal, set active players, goto flow node, emit event, end game, call sub-flow), plus pure expression vocabulary (arithmetic, comparison, boolean, zone queries such as count/filter/any/all/max-by, board queries such as neighbours/path/connected-component, aggregate over players). Every loop is bounded by iterating a finite collection or a declared max. There are no user-defined recursion and no unbounded `while`.

### Limits and determinism

- Per `Apply`: maximum evaluation steps, maximum state growth (components, bytes), maximum wall-clock time (cancellation token), maximum flow transitions without player input (to catch auto-advance loops). Exceeding any limit rejects the action with a clear "rule limit exceeded" reason and leaves state unchanged.
- Determinism: same definition version + same state + same action = byte-identical new state. No DateTime, no Random.Shared (note: existing modules use `Random.Shared`, e.g. `LoveLetterModule.cs` line ~646 and `SushiGoModule.cs` line ~626; the engine must not copy that), no dictionary-ordering dependence, no floating point in rule arithmetic (integers and fixed-point only; see open questions).
- State serialisation: engine state is plain JSON (no delegates, no object references). Instances have stable string ids. This is what lets state live in `rooms.game_state`.

### Platform integration

The key mismatch: the platform maps one `GameId` to one `IGameModule` and one `IGameHandler`, discovered once by Scrutor (ADR-005), and the frontend registry maps `gameId` to a lazy import (`registry.ts`). A data-driven game has many game ids. This spec proposes (for architect challenge):

1. **Backend:** keep `IGameModule`/`IGameHandler` contracts unchanged for hand-built games. Add the Engine library and one `DataGameModule` host. For milestone 1, a data game is surfaced to the platform as a *registered game id* whose module instance is a `DataGameModule` bound to a specific definition (a small factory registers one module instance per bundled definition at startup). A true "any uploaded definition becomes a game at runtime" capability is later work and needs either a dynamic module registry or a contract change (open question).
2. **Definition storage:** M1 reads definitions bundled as files in the repo (e.g. embedded JSON). A `game_definitions` table (immutable versions) is the later home; the room must record `definitionId + version` (and a content hash) at creation so in-progress rooms survive definition updates.
3. **Options/setup:** `SetupOptions` (ADR-012) is generated from the definition's declared options (variants, partnership on/off, target score). Seed is generated by the module in `CreateInitialState`, not passed from outside (see open questions on replay).
4. **Hidden information:** `HasStateProjection => true`; `ProjectStateForPlayer` delegates to `Engine.Project` (ADR-010). Full state stays in the DB.
5. **Frontend:** one generic `DataGame` React component registered once (or per game id pointing to the same module) that renders from the **projected** state plus the definition's presentation hints and offers actions via `dispatch()` (`packages/contracts/src/GameModule.ts`: `GameContext.dispatch` is the only channel). It needs the definition (layout hints, action descriptors) and legal-action info; see "Generic renderer for M1".
6. **Effects:** engine end-game maps to `GameOverEffect(winnerId)` (`GameResult.cs`); a tie or co-op or team win needs a richer result (open question: `GameOverEffect` carries only one `WinnerId`).

### Generic renderer for M1 (minimal)

M1 renderer scope: table layout with named zones as labelled areas; cards drawn from a simple definition-provided face template (rank/suit text and colour, face-down back); counters as numbers; action bar listing currently legal actions for me, with click-to-select for card/zone/node parameters; turn indicator, scores, event log. No custom art, no drag and drop, no animation, no board canvas (hex/graph rendering deferred to M3). It is explicitly a functional, accessible UI, not a designer-grade one. Asset upload and themed skins are out of scope.

### Expressiveness check (format design only; M1 delivers Euchre only)

**Euchre** (M1 deliverable). Hardest mechanic: trick-taking with trump, follow-suit enforcement, "left bower" (the jack of the same colour as trump counts as trump) and partnerships with hidden hands.
- Cards with properties `suit`, `rank`; per-player `hand` zones visible to owner only; `kitty`/`upcard` zone partially visible (top face-up).
- Left bower needs a *derived property* (effective suit/rank relative to a game variable `trump`), so the format must support computed card properties as expressions over game variables.
- Follow-suit: action precondition = card is in hand AND (card's effective suit equals led suit OR no card in hand has led suit).
- Trick winner: max-by over trick zone with ordering expression (trump above led suit above other).
- Teams: players have a `team` attribute (seat-parity preset), scores per team, `makers`/`alone` flags; dealer rotation; bidding round 1 (order up) and round 2 (name trump) are small flow phases with pass/choose actions.
- Covered by: cards, zones, visibility, derived properties, flow (round > bidding > tricks), counters, team grouping, end condition (first team to 10).

**Catan** (check only). Hardest mechanic: the **robber / 7 roll** sequence combined with vertex-edge adjacency and player trading.
- Board: hex generator produces hex nodes plus vertex and edge nodes in the single graph; vertex-to-hex and edge-to-vertex adjacency are graph queries. Placement preconditions (distance rule, road connectivity, longest road via path query) use board queries.
- Production: roll dice -> for each hex with matching number, for each adjacent settlement/city, give resources (bounded iteration over graph).
- Robber on a 7: flow sub-step in which *every* player with >7 cards must discard (simultaneous active-player set, each choosing a subset), then the active player moves the robber, then steals from an adjacent player (hidden-hand random draw).
- Trading: player-to-player offers are the **trade sub-flow** (offer, counter, accept, validated atomic exchange) and bank/port trades are ordinary actions with ratios from board data.
- Gaps to confirm: "longest road" needs a path-length query primitive; development card deck with hidden unplayed VP; `Knight` largest-army tracked with counters and triggers. These are standard queries, but the primitive list needs architect sign-off.

**Power Grid** (check only). Hardest mechanic: **network building with connection costs** (cheapest route between cities, shortest-path pricing against own network) plus the resource market with dynamic pricing and per-round turn-order recalculation.
- Network: board graph with weighted edges; "cost to connect city X" = min over owned cities of shortest weighted path + slot price. Requires a **weighted shortest-path query** primitive. Step progression (step 1/2/3) is a global counter with triggers that change rules (slots per city, market refill).
- Auction: auction sub-flow (open ascending bid among eligible players, pass removes you, winner pays, loser order rules).
- Resource market: ordered priced slots modelled as zones with a price table; buying cost is computed by taking N units from cheapest slots (expression over the ordered zone); replenishment by table lookup depending on step and player count (lookup tables are definition data).
- Turn order recalculation each round: *sort players by expression* (cities, then top plant) and set the active player list; later phases iterate in **reverse** order (flow nodes need ordered-player iteration with direction).
- Gaps to confirm: integer-only arithmetic is fine here; plants as cards with market ordering; the "power plant market" with rule-driven discard.

### Readiness test: re-express Love Letter as pure data

Candidate: **Love Letter** (`src/games/Meepliton.Games.LoveLetter/LoveLetterModule.cs`). Why it is the best candidate:
- It uses exactly the M1 vocabulary: a single shuffled deck, hidden per-player hands, a discard zone, counters (tokens of affection), rounds with elimination, and a targeted card effect per card type (`Guard`, `Priest`, `Baron`, `Handmaid`, `Prince`, `King`, `Countess`, `Princess` in `ApplyPlayCard`).
- Rules are small enough to compare against the hand-written module action by action (actions: `StartGame`, `PlayCard`, `AcknowledgePriest`, `StartNextRound`).
- It has per-player projection already (`HasStateProjection`, `ProjectForPlayer`), so visibility parity is directly testable.
- It stresses things Euchre does not: target selection among other players, protection/status effects, forced discard, reveal-to-one-player-only effects (Priest), mid-round elimination, and end-of-round comparison.
- Alternatives considered: Sushi Go (simultaneous pick and pass, good for the simultaneous-actions check but passes hands which is a weaker check of targeting), Coloretto (row-taking, simpler), Coup (bluffing/challenge flow, richer but heavier). Sushi Go is the best second readiness candidate for simultaneous play.
- Readiness definition: given the same deck order injected through a test seed/override, the data-driven Love Letter and the hand-written module produce the same winners and the same projected state for each player across a scripted sequence of actions. The data version is NOT shipped to replace the hand-built module; it exists as a parity test.

## Acceptance criteria

- [ ] **AC1 Definition validation.** Given a definition with an unknown zone reference, an ill-typed expression, or an action with no reachable end condition, When `Validate` runs, Then it returns diagnostics with node id/source location, severity, and message, and the definition cannot be started as a room.
- [ ] **AC2 Determinism.** Given the same definition version, players, options, seed, and action sequence, When the engine runs twice (including on different machines/runtimes), Then every resulting state is byte-identical and every shuffle/dice result matches.
- [ ] **AC3 Fully enforced rules.** Given Euchre in progress, When a player plays an off-suit card while holding the led suit, plays out of turn, or plays a card not in their hand, Then the action is rejected with a human-readable reason and state is unchanged.
- [ ] **AC4 Hidden information.** Given Euchre in progress, When state is projected for player A, Then it contains A's hand, only the *count* of other hands, no deck order, and public zones (trick, upcard); And the stored `rooms.game_state` still contains the full state.
- [ ] **AC5 Limits.** Given a definition containing a rule that would loop or grow state without bound, When an action triggers it, Then the engine aborts at the configured step/time/size limit, rejects the action with a "rule limit exceeded" reason, leaves state unchanged, and `Simulate` reports the offending rule.
- [ ] **AC6 Sandboxing.** Given a rule expression that attempts .NET type access, reflection, file/network access, or an unknown function, When the definition is validated or parsed, Then it is rejected at parse or validate time and can never reach execution.
- [ ] **AC7 Canonical round trip.** Given any valid definition (Euchre included), When it is rendered to text and re-parsed, Then the resulting AST is equal to the original (modulo trivia); And every AST node type used has a registered block shape (so a block editor can later be built without new engine work).
- [ ] **AC8 Euchre end to end.** Given 4 players (two partnerships) in a room created from the Euchre definition, When they play a full game (deal, bidding rounds, tricks, scoring including "going alone" and euchre points) through `dispatch()` in the generic renderer, Then a team reaching 10 triggers game over with correct winners via `GameOverEffect`.
- [ ] **AC9 Simulation and inspection.** Given a valid definition, When `Simulate` runs 1000 games with random bots, Then it completes within a documented time budget and reports win rates, average length, dead-ends (no legal action for the active player) and limit hits; And `Inspect` on any action returns the rules fired and state diff.
- [ ] **AC10 Versioning.** Given a room started on definition version 3, When version 4 is published, Then the in-progress room continues on version 3 (identified by definition id, version and content hash stored with the room) and new rooms use version 4.
- [ ] **AC11 Coexistence.** Given the existing hand-built games, When the engine and `DataGameModule` are added, Then no hand-built module, contract (`IGameModule`, `IGameHandler`, `GameContext`, `GameResult`), table, or frontend registry entry changes behaviour; And their tests still pass.
- [ ] **AC12 Readiness parity.** Given the data-driven Love Letter and the hand-written `LoveLetterModule` with the same injected deck order and the same scripted actions, When both are run, Then winners, round outcomes and per-player projected states match.

## Architecture decisions (proposals; architect to rule)

- **AD-1 Pure engine library.** `Meepliton.Engine` has no dependency on `Meepliton.Api` or the DB; `DataGameModule` is the only adapter. (Consistent with ADR-005/013: games depend on `Meepliton.Contracts` only.) Alternative: put the engine in `Meepliton.Contracts`; rejected as it bloats the contracts every game references.
- **AD-2 Canonical form is a typed JSON AST** with stable node ids; text (Parlot) and blocks are views. Definition document carries `schemaVersion`.
- **AD-3 XS as restricted expression dialect.** Reuse XS grammar/semantics for expressions with a whitelist; structure is declarative data.
- **AD-4 State is plain JSON with an embedded PRNG state** (seed and counter). The engine is a pure function of (definition, state, action).
- **AD-5 One graph primitive for all boards** (grid and hex are generators), to keep Catan/Power Grid expressible without new engine concepts.
- **AD-6 Sub-flow library for auction, trade, bidding** instead of generic rules; they are the commonest hard-to-express patterns.
- **AD-7 Definitions are immutable, versioned, content-hashed;** a room pins one.
- **AD-8 No contract changes in M1 if avoidable;** `DataGameModule` fits the existing `IGameModule`/`IGameHandler`. Anything that requires changing the contracts (dynamic game ids, multi-winner results) must be flagged as a separate decision with blast radius.
- **AD-9 Validate/Simulate/Inspect are library operations,** returning plain serialisable result types so MCP and a block editor can call them later without engine changes.

## Constraints the core must satisfy for later work (not built here)

- **Definition versioning** (above) and a stable, documented **schema** (JSON Schema generated from AST types) for MCP and block editor.
- **Stable node ids** and structured diagnostics with node-id locations, so an editor can highlight errors and an MCP tool can patch.
- **Machine-readable action descriptors** from `GetLegalActions` (parameter types and candidate values), so bots, MCP simulation and UI share one source.
- **Headless operation:** every engine operation runs with no UI or platform services, deterministically, with limits configurable by the caller (the MCP server will use lower limits; the platform higher).
- **Asset references** are opaque ids/URLs in presentation hints; the engine never fetches them.
- **Lifecycle (beta/release), ranking and scoring:** the engine outputs a structured final result (scores per player/team, ranking) richer than `GameOverEffect(winnerId)`, so rankings can be built later.
- **Security:** because designers are untrusted in the long run, every limit and whitelist in this spec is a platform security boundary, not a nicety.

## Milestones (proposal)

- **M0 Engine skeleton:** AST schema, Parlot text grammar, restricted expression evaluator, state/PRNG, validate, no UI. Unit tests plus simple toy definition.
- **M1 Euchre:** cards, zones, visibility, derived properties, flow (rounds/phases/turns), teams, counters, end condition, `DataGameModule`, bundled definition, generic renderer (minimal), `Simulate` with random bots, `Inspect` basics. Readiness test: Love Letter parity (AC12) in M1 or M1.5.
- **M1.5 Readiness:** Love Letter data definition and parity test; Sushi Go for simultaneous actions (optional).
- **M2 Structure depth:** simultaneous action sets, auction and trade sub-flows, ordered-player iteration, lookup tables. Check against Power Grid auction slice.
- **M3 Boards:** graph primitive with grid/hex generators, shortest-path and connectivity queries, board renderer. Check against Catan and Power Grid network slices.
- **M4 Full benchmarks (optional):** Catan and Power Grid definitions, to validate the format rather than ship.
- Later (separate specs): MCP server, block editor, definition storage and publishing lifecycle.

## Out of scope

- Editor UI (block or text), MCP server, asset upload and skinning, publishing/beta/release lifecycle, catalog and promotion, ratings, rankings, player scoring history.
- Arbitrary user-uploaded code execution of any kind.
- Replacing or migrating existing hand-built games.
- Realtime AI opponents beyond random bots for simulation.
- Dynamic game-id registration at runtime (unless the architect decides it is required for M1).
- Undo (platform leaves undo to games per ADR-009; engine may add it later as an engine-level capability since state is pure data).

## Implementation hints

- Backend (agent: backend): new `src/Meepliton.Engine/` library plus `src/games/Meepliton.Games.Data/` (the `DataGameModule` host and bundled definitions). Engine tests as a separate xUnit project with golden-file determinism tests. Reuse JSON options (camelCase) from `ReducerGameModule.cs`; apply `[JsonConverter(typeof(JsonStringEnumConverter))]` to all enums per the game-module skill. Spike first: can XS be restricted to a whitelist or must we wrap it (see open questions)?
- Frontend (agent: frontend, ux): single generic `DataGame` component under `apps/frontend/src/games/` fed by `GameContext<TState>` (`packages/contracts/src/GameModule.ts`); the definition's presentation hints must reach the client (via state or a definitions endpoint; open question). `/ui-design` before building the renderer.
- CI (agent: devops): none for M1 if the definition store is file-based; a `game_definitions` migration later.

## Open questions for architect

1. **Sandboxing XS.** Can Hyperbee.XS be constrained to a whitelist (node types, functions, no member access on arbitrary types, no `new`, no static calls) cleanly, or must the engine own its own expression AST and only borrow XS's grammar? Is compiling to .NET expression trees acceptable from a security and memory standpoint (collectible assemblies, delegate caching per definition version) or should the engine interpret the AST directly? What is the threat model: friends only (M1) versus public designers (later)?
2. **Step and time limits.** Where do we enforce them in an expression-tree compiled design (no instruction counter)? Cooperative step counters injected at compile time versus a tree-walking interpreter with a budget? Per-action wall-clock via cancellation, plus memory growth limits?
3. **Determinism and numerics.** Which PRNG (algorithm, serialisable state)? Is integer-only arithmetic acceptable (Power Grid and Catan need none, but scoring ratios may)? How do we guarantee ordering determinism (JSON object key order, set iteration)? How do we make tests inject a deck order (needed for AC12)?
4. **State shape and size.** Per-instance component records with ids versus compact representations (zones as ordered id arrays plus a component table). What is the acceptable state size at Catan/Power Grid scale given that projection costs N serialise cycles per action (ADR-010)? Is re-parsing `JsonDocument` per action fine?
5. **One module, many games.** Scrutor discovers one `IGameModule` per `GameId` (ADR-005, `registry.ts` is keyed by `gameId`). Should M1 register one `DataGameModule` instance per bundled definition (factory at startup), or does the platform need a contract change (e.g. a module provider that can enumerate dynamic games, or a `GameContext.DefinitionRef`)? Note `GameContext` carries only `RoomId`, not a game id/definition version; how does the handler find the right pinned definition version? Blast radius on the dispatcher?
6. **Where do definitions and pinned versions live?** M1 bundled files vs a `game_definitions` table with immutable versions. Does the room record definition id/version/hash in a new `rooms` column (migration) or inside the opaque state blob (no migration, but the engine, not the platform, owns versioning)? Preference?
7. **Definition delivery to the client.** The generic renderer needs presentation hints and action descriptors. Embed in projected state (bigger payload every action), fetch once via a new REST endpoint, or ship the definition through the frontend bundle for bundled games in M1?
8. **Legal action enumeration.** Is `GetLegalActions` (needed for bots/UI/MCP) feasible for games with large parameter spaces (Catan placements) by lazy/parameterised descriptors rather than full enumeration? Does it impose constraints on how actions/preconditions are expressed (e.g. generators over finite candidate sets)?
9. **Result richness.** `GameOverEffect(string? WinnerId)` (`GameResult.cs`) cannot express team wins, ties or rankings. Extend `GameEffect` with a new sibling effect (additive, non-breaking) or keep the engine result inside state and map only a representative winner in M1?
10. **Simultaneous actions.** The dispatcher is request-response per action with `StateVersion` (`GameDispatcher.cs`). Is "pending actions per player, resolve when all submitted" in state enough for simultaneous phases (Sushi Go style hidden picks), and is there an optimistic-concurrency risk when several players dispatch at once?
11. **Canonical AST and text fidelity.** Is a JSON AST with an XS-flavoured pretty-printer acceptable, or should text be canonical and AST derived? What do we do about comments/formatting round trip, and about definition-level (non-expression) structure in text form (is that XS too, or a separate declarative syntax, e.g. YAML-like, parsed by Parlot)?
12. **Namespace/project placement and naming.** `Meepliton.Engine` as a new top-level project plus `Meepliton.Games.Data`? Confirm that games depending only on `Meepliton.Contracts` (CLAUDE.md, game-module skill) is satisfied or needs an explicit exception for Engine.
13. **Hidden-information edge cases.** Is a declarative visibility policy (zone/property level plus count-only) enough, or do we need event-level visibility (Priest reveals a card to one player only; Catan steal reveals to two) and an "information known by player X" memory in projected state?
14. **Readiness test ownership.** Love Letter parity needs the hand-written module to accept an injected deck order (it uses `Random.Shared`). Acceptable to compare via a state-snapshot/scripted test seam that does not modify the existing module (e.g. test sets up post-shuffle state), or do we allow a minimal change to `LoveLetterModule`?
15. **Licensing and dependency risk.** Hyperbee.XS and Parlot versions, licence compatibility, and .NET 10 support; and what happens if the owner's XS API changes (we pin the version and own an adapter layer?).

Owner decisions that may be needed (to be raised after architect round, not yet in `docs/owner/TODO.md`): threat model and designer trust level for M1; whether data-driven games should be listed alongside hand-built ones in the lobby from day one; naming of the module ("custom games").
