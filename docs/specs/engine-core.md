# Spec: Engine Core, Designer and Proof-of-Concept Games

**Status:** Agreed
**Date:** 2026-12-17
**Authors:** analyst + architect

Companion: [engine-core-format.md](engine-core-format.md) is the normative reference for the rule language, definition format, state and projection shapes, engine API, endpoints and block mapping. This document says what we build and how we know it works; it does not repeat the format.

## Problem

Every Meepliton game is hand-written C# plus a hand-written React module, so only developers can add games, and each game reimplements decks, hidden hands, turn order and scoring. The owner wants a site where non-coders create any board or card game from shared building blocks, with simple rules that still scale to complex games. That needs a game definition format, a safe interpreter for it, and a way to author, test and play definitions without writing code.

## Solution

**Engine.** A pure library (`Meepliton.Engine`, BCL and Parlot only) validates and runs a game *definition*: components, zones, variables, a flat phase state machine, actions with requirements and effects, and a view section for labels and colours. It offers validate, create state, apply action, per-player projection, legal-action listing, simulate (random-play statistics), text parse/format, and a catalog of every operator, function and command.

**Rule language.** The canonical form is a small JSON AST. A C-like text syntax (a strict subset of Hyperbee.XS-style syntax, parsed with Parlot) and Scratch-style blocks (Blockly) are two views of it. Anywhere a rule is expected, a JSON string is treated as source text. Rules run only in the engine's own budgeted tree-walking interpreter: integer-only, no .NET access, finite loops only, seeded SplitMix64 randomness held in state, byte-identical determinism.

**Platform.** One module, `custom` ("Custom game"), hosts the engine inside the unchanged `IGameModule` / `IGameHandler` / `GameContext` / `GameResult` contracts. A room's state embeds a normalized snapshot of its definition, so rooms survive later edits and deletes and the module needs no database access. Clients receive a per-player projection (`CustomView`), never the definition or hidden cards. Definitions live in one new table, `game_definitions`, behind `/api/designer` endpoints for sign-in users. Examples are seeded at startup.

**Generic renderer.** One React module renders any `CustomView`: zones by layout, cards from view labels and colours, variables, log, a list of legal actions with parameter picking, and winners. Games in this session look functional, not themed.

**Designer.** A lazy-loaded `/designer` area: a list of my definitions and examples, forms for structure (meta, components, zones, variables, phases, actions), Scratch-style blocks (Blockly, block types generated from the catalog) for rules, a text view, and a JSON tab as escape hatch. Validate shows located diagnostics; Simulate shows statistics; Play creates a room from the definition.

**Proof of concept.** Crazy Eights and Euchre ship as seeded example definitions (data only, no game-specific code). Euchre is the hard test: trump, left bower, follow suit, partnerships, going alone.

## User stories

- As a signed-in user, I want to build a card game from forms and blocks, without code, so I can play my own idea.
- As a designer, I want instant, located error messages and a simulation report so I can find broken rules before inviting friends.
- As a designer comfortable with text, I want to read and edit rules as text and see the same rules as blocks.
- As a player, I want to join a custom game like any other and see only what I am allowed to see.
- As the owner, I want rules from any signed-in user to be unable to harm the server or leak hidden information.

## Acceptance criteria

**Engine**
- [ ] AC1 Given a definition with an unknown zone, an ill-typed or unknown-function expression, a name collision, a cyclic function graph, or a phase with neither actions nor a `goto`, When validated, Then the result has errors with a path (and line/column for text), and the definition cannot be played.
- [ ] AC2 Given the same definition, players, seed and action sequence, When run twice, Then every state is byte-identical, including shuffles.
- [ ] AC3 Given a rule that would loop, grow without bound or run too long, When an action triggers it, Then it is rejected with a "limit exceeded" message, state is unchanged, and Simulate reports it.
- [ ] AC4 Given rule text that tries .NET type access, `new`, member calls, reflection or an unknown function, When parsed or validated, Then it is rejected and can never execute.
- [ ] AC5 Given any valid definition (both examples included), When rules are printed to text and re-parsed, Then the AST is equal ignoring ids; And text and blocks round-trip through the block mapping without loss.
- [ ] AC6 Given a game in progress, When projected for player A, Then A sees their own owner-visible cards, only counts for hidden zones, only the top card of `top` zones, and the response contains no definition or generator state; And the stored room state still holds everything.
- [ ] AC7 Given a rejected action (wrong turn, card not a candidate, unmet requirement), When submitted, Then the player gets the requirement's message and state is unchanged.
- [ ] AC8 Given 1,000 random-play games of an example, When Simulate runs with its caps, Then it finishes within the 10 s cap (or reports how many completed) and returns win rates by seat, average length, dead ends, limit hits and rule errors.

**Platform**
- [ ] AC9 Given a handler exception or malformed action JSON in any game, When dispatched, Then the dispatcher returns a rejection rather than a 500, and `/rooms/{id}/start` returns 400 with the message on `ArgumentException`.
- [ ] AC10 Given any game room, When `GET /api/rooms/{id}` is called, Then it returns the caller's projected state, no game options, and the correct game name and player limits (from the definition for custom rooms).
- [ ] AC11 Given the existing hand-built games, When the engine and custom module are added, Then no contract, existing table or registry entry changes behaviour and existing tests pass.
- [ ] AC12 Given a room started from definition revision 3, When the definition is edited or deleted, Then the room continues unchanged.
- [ ] AC13 Given a user who is not the owner, When they edit or delete a definition, or edit with a stale revision, Then they get 403 or 409 respectively; examples are read-only and copyable.
- [ ] AC14 Given a fresh environment, When the API starts, Then both example definitions exist, are valid, and are marked as examples.

**Renderer and designer**
- [ ] AC15 Given a custom room, When a player opens it, Then the generic renderer shows zones, their own hand, other hands as counts, shown variables, log and current turn, and every action is performed through `dispatch()` only.
- [ ] AC16 Given legal actions for the viewer, When the player picks one (choosing parameters step by step where needed), Then the action is sent and the view updates; non-active players see no action controls.
- [ ] AC17 Given a signed-in user in the designer, When they copy an example, edit a rule in blocks, text, forms or JSON, Then the other views reflect the change and Validate shows diagnostics that link to the offending field or block.
- [ ] AC18 Given a valid definition, When the designer clicks Play, Then a room is created and the user lands in it with a join code; Given an invalid one, Then Play is refused with diagnostics.
- [ ] AC19 Given the designer, When used with keyboard only, Then forms, validate, simulate and play are fully operable, and the Blockly workspace is not the only way to edit a rule (text and JSON tabs exist).

**Proof-of-concept games**
- [ ] AC20 Given 2 to 5 players in Crazy Eights, When they play a full game, Then matching, wild eights with suit choice, drawing, and the first empty hand winning all work and game over names the winner.
- [ ] AC21 Given 4 players in Euchre, When they play full games, Then bidding rounds, trump, left bower, follow-suit enforcement, partnership scoring, euchres, going alone and first team to 10 all work, and teammates share the winning result (game over names the highest-scoring winner seat; both partners listed in `result.winners`).
- [ ] AC22 Given each example, When 200 simulated games run for each supported player count, Then no dead ends, limit hits or rule errors are reported.
- [ ] AC23 Given the local test users, When a tester plays both examples to completion through the real UI, Then no hidden card is ever visible to the wrong player.

## Architecture decisions

- **AD-1 Rules never run through Hyperbee.XS (owner to confirm).** XS compiles to LINQ expression trees with `new`, member access, try/catch, loops and a runtime NuGet/assembly loader; it has no sandbox hooks, compiled delegates cannot be pre-empted, it pins Parlot 1.3.6 (current 2.5.1), and Hyperbee.Expressions brings Microsoft.Extensions 11.0.0 into a .NET 10 host. Any signed-in user may author rules, so rules are untrusted. The engine owns a small JSON AST and a budgeted interpreter; Parlot parses the text view; text syntax is a strict subset of XS-style syntax so XS users feel at home. XS may return later as an optional trusted fast path (AST to expression tree, generated by us, for first-party or offline use).
- **AD-2 Canonical form is the JSON AST;** text and blocks are views; a JSON string in a rule slot is source text.
- **AD-3 Every limit is a security boundary,** enforced by the interpreter: steps, phase chain, components, definition size, state size, wall clock, legal-action enumeration. Integer-only arithmetic; SplitMix64 stored in state.
- **AD-4 No contract changes.** `IGameModule`, `IGameHandler`, `GameContext`, `GameResult` and TS `GameModule` are untouched. One Scrutor-discovered module, `custom`. The room state pins a normalized definition snapshot. The client gets a projection, never the definition.
- **AD-5 Flat phase state machine** (phases with onEnter, actions, explicit `goto`, assignable `current`) instead of a round > phase > turn > step hierarchy. It covers both examples; richer flow arrives as sub-flows in later milestones.
- **AD-6 Results:** the engine writes `result.winners` into state; the module emits the existing `GameOverEffect` (single winner id, or null for a draw). A ranking effect waits for the rankings milestone.
- **AD-7 One table, `game_definitions`,** this session. A versions table belongs to the publishing milestone because rooms are already pinned by snapshot.
- **AD-8 Platform fixes folded in:** `GameDispatcher` turns handler exceptions into rejections (closes the 2026-06-16 owner TODO); `/rooms/{id}/start` returns 400 on `ArgumentException`; `GET /api/rooms/{id}` returns the caller's projection and omits options (it currently leaks hidden state for every projection game).
- **AD-9 Designer:** Blockly (Apache-2.0, lazy-loaded), block types generated from the engine-served catalog; forms for structure; JSON tab as escape hatch. The catalog is the single source for validator, palette and the later MCP server.

## Expressiveness check

| Game | Covered by this session | Still needs | Delivered by |
|---|---|---|---|
| Crazy Eights | Fully (example) | nothing | this session |
| Euchre | Fully (example): derived values via functions, follow suit, `seatParity` teams, teammates carry the score | nothing | this session |
| Catan | Components, dice via `random`, resource counts, turn order | graph board with hex/vertex/edge generators and adjacency/path queries, player trading and offers, simultaneous discards on a 7, hidden-card steal | M2 sub-flows (trade, simultaneous), M3 boards |
| Power Grid | Resource counts, per-round sorting, reverse iteration via `reverse` and `sortBy` | weighted-graph network pricing, auction sub-flow, priced market slots and lookup tables, step triggers | M2 (auction, tables, triggers), M3 boards |

Catan and Power Grid are expressiveness targets only. They are commercial games; publishing recreations on a public site is a licensing question for the owner, which is why the examples are traditional games.

## Out of scope (this session)

Sub-flows (auction, trade), triggers, simultaneous pending actions, graph/hex boards, per-component reveal, step-by-step Inspect (Simulate reports cover it), team variables, Love Letter parity test, XS trusted fast path, MCP server, asset upload and themed skins, publishing, versions table, beta/release lifecycle, catalog and promotion, rankings and scoring history, undo, AI opponents beyond random play in simulation, dynamic game-id registration.

## Later milestones

- **M2 Structure depth:** simultaneous pending actions, auction and trade sub-flows, triggers, lookup tables, Love Letter parity test, Sushi Go.
- **M3 Boards:** graph primitive with grid/hex generators, path and connectivity queries, board renderer, Catan and Power Grid benchmark definitions.
- **M4 MCP server:** engine catalog, validate, simulate and patch-by-id tools for people's own AI.
- **M5 Publishing:** versions table, beta/release lifecycle, promotion and ranking of games, ranking effect for players.
- **M6 Assets and skins:** asset upload, themed rendering, drag and drop.
- **M7 Optional:** XS trusted fast path; step-by-step Inspect; team variables.

## Owner decisions to confirm

Defaults were chosen by the session owner while you were away; each is also in `docs/owner/TODO.md`.

1. XS is not on the runtime path for untrusted rules (AD-1). Confirm, or discuss an XS "safe mode".
2. Game id `custom` and name "Custom game" are permanent in room rows once merged.
3. Any signed-in user may author definitions.
4. Example definitions are seeded in every environment, including production.
5. New frontend dependency: Blockly.
6. Catan and Power Grid are commercial; publicly publishing recreations is a licensing question (examples are traditional games).

## Implementation hints

- **Backend (backend):** `src/Meepliton.Engine/` (library) with its own xUnit project including golden determinism tests; `src/games/Meepliton.Games.Custom/`; designer endpoints, `game_definitions` migration and example seeding in the API; dispatcher and room-endpoint fixes. Enums need `JsonStringEnumConverter`; keep camelCase on the wire. Build order: engine and tests, platform glue, examples, then UI.
- **Frontend (frontend, ux):** `apps/frontend/src/engine/types.ts`, `apps/frontend/src/games/custom/` (one registry entry) and lazy `apps/frontend/src/platform/designer/`. Run `/ui-design` on the renderer and designer before building; focus on keyboard operation and non-colour cues for card colours (ally).
- **CI (devops):** one migration; add Engine tests to the build.
- **Review gates:** architect, tester, ally and docs per the story closure gate. Because rules are untrusted, tester should include hostile-definition tests (huge ranges, deep nesting, cycles, long strings).
