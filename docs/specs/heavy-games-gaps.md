# Heavy games: engine and builder gaps

**Status:** analysis, not started · **Date:** 2026-12-18

Families: hex-island settling and trading, and railway-style network building and delivery. Mechanic-by-mechanic tables
are in `benchmark-coverage.md` (sections 7 and 8). Section numbers below are those of `engine-core-format.md`. No published
game's names, maps, cards or numbers are used.

## Engine gaps (G)

Each addition is a general building block, not a feature for one kind of game.

**G1. Corners and sides on generated boards.** Generators make cells and cell-to-cell links only (12.1). Today corners
mean hand-drawing about 70 spaces and 250 links. Sketch:

```jsonc
"generate": { "kind": "hex", "rows": 5, "cols": 5, "corners": true, "sides": true }
```

- `corners`: one space per lattice corner (ids `v1`… in reading order, prop `corner: true`), joined to its cells by hidden
  two-way links of kind `corner`.
- `sides`: a drawn link of kind `side` between neighbouring corners, which is a place (`board@~s12`).
- No new functions: `linked(cell, "corner")`, `linked(corner, "corner")`, `linked(corner, "side")`, `linksAt` (12.2).
- The same flags on `grid` give fences, walls and intersections; nothing here is hex-specific.

**G2. Removing generated spaces.** `{ "id": "0,4", "off": true }` drops a generated space with its links (and corners and
sides touching only removed cells). The Workshop's "Off" brush today only hides the outline (`boardEdit/tools.ts`); the space
stays in play.

**G3. Side moves outside your turn.** Making everyone active (13.2) costs the turn player manual end of turn and undo (both
need a sole active player, 20.6), restarts the phase clock, and lets bots trade endlessly. Sketch:

```jsonc
{ "id": "main", "active": "current", "endTurn": "manual", "actions": ["build", "buy", "roll"],
  "side": { "who": "opponents(current)", "actions": ["offer", "accept", "withdraw"] } }
```

- Applied in arrival order (14.5); they change neither the active players, the phase clock nor a held end of turn.
  `current` is unchanged; `me` is the side player. Not in `simultaneous` phases or under a blocking prompt.
- A side move ends the turn player's undo, as any other player's move does (20.6). Bots weight side moves low.

**G4. Amounts input (`counts`).** Offers and mixed payments need "how many of each kind"; a pick cannot say "2 clay" when
the clay is in a rival's hidden hand. Sketch:

```jsonc
{ "name": "want", "kind": "counts", "of": "[\"reed\",\"peat\",\"eel\",\"clay\",\"wax\"]",
  "max": "k => 9", "total": { "min": 1, "max": 9 } }
```

The value is a map key → number (15.6), listed as an input description like `number` (15.1); prompts accept it too.

**G5. `longestTrail` that a space can break.** `longestTrail(links, l => 1, s => passable)`: a trail may end at a failing
space but not pass through it. The search is exhaustive (≤ 60 links) and running over budget rejects the move (1.7), so a
standing rule using it could make a game unplayable; gamecheck needs a looped-network test.

**G6. Values on links.** Spaces and zones hold declared values (21.1); links cannot (`GameModel.PlaceDecls`). Sketch:
`boards[].linkState` declared like `state`, used as `l.owner`, `l.built`, watchable, stored under `places` by link key.
Covers multi-turn building, ownership and tolls without stand-in pieces.

**G7. Routes.** `pathCost` and `reachable` give a cost or a set, never the path, and the player's chosen path decides who
scores. Sketch:

- `trail(start, links)`: the spaces passed in order, or null when the links do not chain from `start`.
- Parameter kind `route`: `{ "kind": "route", "from": "spaceOf(cube)", "via": "l => l.built == l.length", "max":
  "me.barge", "stop": "s => s.color == cube.color" }`; value is a list of links chosen one at a time on the map; `stop`
  spaces end a route and cannot be passed. Listing uses a bounded search over (space, steps), polynomial on big maps.

**G8. Silent listing cut-off.** Listing stops at 500 moves or the shared 100,000-step budget (`LegalActions.Full`) with no
warning, so a pick × pick move on a big map (cube × town) loses moves unseen. Report it in `problems` and gamecheck; warn in
the validator. The 250 ms wall-clock limit can also pass a move on one machine and fail it on another.

Everything else in both families is expressible today; see the tables.

## Builder gaps (B)

Each removes Fine-tune text (`workshop/blocks/mech/`, `boardEdit/`).

| | Addition | Replaces text for |
|---|---|---|
| B1 | Board drawer: "Corners" and "Sides" switches, an Off brush that removes (G2), and painting values on spaces such as terrain and number | island shape, corner and side boards, tile values |
| B2 | Can do → **Build**: a piece from your supply onto a space or link; touch your own, keep N apart, cost, build over turns (G6) | distance rule, road adjacency, multi-turn track |
| B3 | Mechanic **Produce on a roll**: dice, matching space value, who collects (by link kind), amount per piece type, blocker | production |
| B4 | Mechanic **Trade**: offers, counters, accept (G3, G4); bank ratios improved by owned marked spaces | all trading |
| B5 | Mechanic **Leader award**: per-player calculation (trail, G5), minimum, points, tie keeps holder | longest road, largest army, most deliveries |
| B6 | **Take turns**: a "snake" order for a set-up round | snake placement |
| B7 | Mechanic **Auction**: open bidding until one player is left, and what the winner gets | first-player auction (`brownout` still uses text) |
| B8 | Mechanic **Action rounds**: N moves per turn from a menu, then the round ends | three-action turns |
| B9 | Mechanic **Deliver**: a piece travels a route (G7) to a matching space, pays each link owner | deliveries |
| B10 | Mechanic **Loans**: borrow when short or at any time, interest per round, points lost at the end | debt |
| B11 | Calculation card **Look up in a table** (value to value) | income track, payout tables |
| B12 | Game end **N places empty** | end trigger |

## Stand-in 1: `fenlight` (hex settling and trading)

Lantern-keepers settle a reed fen. 3–4 players. Board: 5 × 5 hex fen, 3 cells removed for open water (22 beds), corners and
sides on (about 70 corners, 95 sides).

1. Beds: reed, peat, eel, clay, wax, plus 2 barren mires. Beds and 20 number discs (2–10) are shuffled on at set-up; a
   "starter fen" option fixes them.
2. In snake order each player places a hut on a corner and a boardwalk on a touching side, twice; the second hut collects
   from its beds.
3. No two buildings on neighbouring corners.
4. Roll a d6 and a d4: each bed showing the sum pays 1 per adjacent hut, 2 per hall, unless the heron stands on it.
5. Doubles produce nothing: anyone over 8 cards gives back half (their choice); you move the heron and take a random card
   from a player beside it.
6. Build boardwalk, hut, hall (upgrade) or a charm card, each for its own mix of goods.
7. During your turn anyone may post give/want offers or counter; any eligible player accepts; every trade includes you;
   offers lapse when your turn ends.
8. Bank 4:1; a coastal jetty gives its owner 3:1, or 2:1 in its kind.
9. Charms are hidden, playable from your next turn, one per turn: Heron-shoo, Boardwalk crew, Market day, Lantern song
   (hidden point), Tithe (each rival gives you a card of their choice).
10. Longest boardwalk (≥ 5, broken by a rival building) and Most herons shooed (≥ 3), 2 points each, pass only on a strict
    beat.
11. First to 11 points on their own turn wins.

Pieces: 22 beds, 20 discs, 100 goods cards, 24 charms, heron, 2 awards, 6 jetties; each player 5 huts, 4 halls, 14
boardwalks. Uses G1–G5.

## Stand-in 2: `cut-and-carry` (network building and delivery)

Canal companies dig cuts between market towns and carry crates by barge. 2–5 players. Board: 36 towns (6 grey, 30 in five
colours), about 80 canal links of length 1–3, some over hills.

1. Each coloured town gets 2–3 crates from a bag of 100; each player keeps 1 of 2 secret patron cards.
2. Each round opens with an open auction for start player.
3. Then 3 action rounds in turn order: Dig, Deliver, Upgrade barge, Found a wharf (grey town gains a colour and 2 crates),
   or Take a contract.
4. Dig up to 3 segments (2 each, 4 on hills); a link may stay unfinished between turns, and only its digger continues it.
5. Deliver one crate over finished links, at most your barge class (1–6), ending at the first town of its colour; each
   link's owner scores 1.
6. Upgrade: new class × 2.
7. Short of money at any moment, even off-turn: take a note for 5; 1 interest per round, −1 point at the end.
8. Round-end income from a track rising to +8 at 20 points, falling to +2 near 50.
9. Contracts are one-off bonuses (free hill segment, +1 delivery link, free upgrade).
10. First-to awards: link into the capital, barge class 4, a 5-link delivery.
11. Patrons score at the end (e.g. your links joining two named towns).
12. The game ends after the round in which the 5th town (4 with 2–3 players) runs out of crates.

Pieces: 100 crates, 30 contracts, 12 patrons, 3 awards, 6 wharves; each player 40 segments and a barge marker; notes are
created (14.2). Uses G3, G6–G8.

## Order of work

Risk is to determinism (D), hidden information (H) and undo (U).

| # | Item | Size | Risk |
|---|---|---|---|
| 1 | G8 listing limits reported (problems, gamecheck, validator warning) | S | none |
| 2 | G6 values on links | S | U: must ride undo marks like place state; D: stored order of `places` |
| 3 | G2 `off` on generated spaces | S | none; layout only, at load time |
| 4 | G1 corners and sides; renderer draws corners and side places | M | D: ids must come from geometry with exact rounding, tested on both generators |
| 5 | G5 `longestTrail` through-test plus a looped-network budget test | S | D: the budget may reject a legal move on big networks; must be measured |
| 6 | G7 `trail()` and the `route` input, with step-by-step choosing on the map | M | H: routes through hidden-owner links must not leak; listing budget |
| 7 | G4 `counts` input for actions and prompts | M | bots need a fair random completion |
| 8 | G3 side moves | M–L | U: ends the turn player's undo; clocks; prompts; bot weighting; races (14.5) |
| 9 | B1, B2, B6, B12 (board, Build, snake order, end trigger) | M | none |
| 10 | B3, B4, B5 (produce, trade, award) | M each | B4 depends on 7 and 8 |
| 11 | B7–B11 (auction, action rounds, deliver, loans, table lookup) | M each | B9 depends on 6 |
| 12 | `fenlight`; gamecheck 200 games at 3 and 4 players; a looped-boardwalk stress game | M | |
| 13 | `cut-and-carry`; gamecheck at 2–5 players; record move and listing times | M | |
| 14 | Site playtests of both with dev accounts | S each | |
| 15 | Rebuild both in the Workshop, counting Fine-tune texts (as for `brownout`) | L | |

The MCP server (`mcp-server.md`) needs no new tool: new functions reach it through the catalog and `get_format_section`,
and `patch_game` edits definitions this size. Check `simulate_games` (10 s cap) against both stand-ins.

## Not settled by reading

- Whether a standing rule reading rivals' hidden point cards blocks all undo (20.6 "learned something").
- Steps taken by `longestTrail` on a looped network, and listing time on the canal map (nothing was run).
- Whether 200 simulated games fit the 10 s simulate cap.
- Whether the Question editor can set a pick count from a formula without Fine-tune (assumed not).

## Findings from building `fenlight`

`fenlight` (hex island, dice-fed beds, corners and sides, mixed-goods costs, anyone-can-trade, blocker piece,
longest chain, points target, 2 to 4 players) is written as data only: 25 functions, 3 procedures, 8 phases, about
11 KB of rule text in a 38 KB file, and a hand-placed `table.widgets` layout for desktop and phone. gamecheck, seed 7,
200 games per count: 2 players 200 of 200 finished, 491 actions on average, wins by seat 88/112; 3 players 200 of 200,
478 actions, 74/64/62; 4 players 200 of 200, 512 actions, 43/59/48/50. No dead ends, limit hits or rule errors.

What the engine did without help: generated hex board with `off` holes, corner and side places, `longestTrail`,
`amounts` for every payment, give-back and trade, `also` side moves for trades on anyone's turn, hidden charms with
`visibility`, per-space `vars` for the bed kind, number disc and shore flag.

Gaps and awkward spots, most costly first (cost is rule text the designer must write by hand):

1. **Trade has no building block.** Offers are two per-player maps (`offerGive`, `offerWant`), an `offer`, a `take`
   and a `withdraw` action, a clearing step in `done` and an `offerText` function. About 40 lines. A built-in "open
   offer to the table" would remove most of it.
2. **Cost shapes need functions.** "At least one of this kind, any others" (plank), "three different kinds" (hut) and
   "four goods including a tallow and an eel" (hall) are validated with hand-written predicates over the chosen
   amounts. `amounts` only knows per-kind `min`/`max` and a total; a `rules` clause such as "total 4, each at least,
   distinct kinds" would cover all three.
3. **Spots a player may build on are computed by frontier functions** (`hutSpots`, `hallSpots`, `plankSpots`,
   `openCorners`): neighbouring corners, a rival's building breaking a chain, "own network reaches here". Each is 6 to
   12 lines of set arithmetic. A `reaches` / `adjacent corners` helper over corners and sides would shrink them.
4. **Piece types are not names.** A rule cannot say `heron` for the piece type; it needs a shared var `heronPiece`
   set in setup. Same for any single-piece blocker.
5. **Number discs are assigned by a loop with `without(list, v)`.** There is no "deal these values to those spaces at
   random" in setup, so the disc layout costs a small loop and a throwaway list.
6. **A function parameter may not share the name of a function** (`total` had to become `tot`). The message is clear
   but the rule is easy to trip over.
7. **Tall amounts forms overflow their widget.** The offer form (two lists of five kinds with steppers) is taller than an
   8-row actions widget and scrolls inside it; browser automation sees the stepper as not stable while the page
   scrolls to it. Giving the actions widget 11 rows fixes the desktop table; the phone needs 8. The widget could size
   to its form.
8. **Phone board.** A board with corner and side targets is scaled so targets stay 44 px, so the phone board scrolls
   sideways; piece labels on corners and sides truncate (a round piece named Heron wraps to "He-ron").
9. **Board tooltips show raw var names** for space vars (`good`, `num`, `shore`) when a space has no `view.space` text;
   the label expression covers the visible text only.
10. **Amounts forms start at their minimums**, so a script or a player who wants a specific mix must step up one kind
    at a time; there is no "type a number" box in the form.
11. **Example fixtures live in two places** (`sentence/fixtures/example-asts.json`, generated; and
    `sentence/__fixtures__/example-asts.json`, a different shape with no generator). Adding an example means
    hand-converting the second. The golden test also demanded v1 and v2 goldens for every example; it now asks for them
    only for the 18 written before schema 3.
