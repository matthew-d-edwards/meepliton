# Heavy games: engine and builder gaps

**Status:** both stand-ins built and playtested; engine gaps closed; builder gaps and a short list of recipe gaps remain · **Updated:** 2026-12-18

Families: hex-island settling and trading, and railway-style network building and delivery. Mechanic-by-mechanic tables
are in `benchmark-coverage.md` (sections 7 and 8). Section numbers below are those of `engine-core-format.md`. No published
game's names, maps, cards or numbers are used.

The analysis written before building named eight engine gaps (G1 to G8) and twelve builder additions (B1 to B12). Both original stand-ins
were then built as data only: `fenlight` (`src/Meepliton.Engine/Examples/fenlight.json`) and `cut-and-carry`
(`src/Meepliton.Engine/Examples/cut-and-carry.json`). Rule spellings are those of `schemaVersion` 5.

## Engine gaps (G): closed

Each addition was a general building block, not a feature for one kind of game.

| | Gap | Closed by |
|---|---|---|
| G1 | Corners and sides on generated boards | 27: `corners` and `sides` on a generator; `linked(cell, "corner")`, `linked(corner, "side")` |
| G2 | Removing generated spaces | 26: holes switch generated spaces and their links off |
| G3 | Side moves outside your turn | 31: a phase's `also` list; they leave the turn player's undo and clock alone |
| G4 | Choosing how many of each kind | 30: the `amounts` parameter and `moveAmounts` |
| G5 | A trail that a space can break | 28: `longestTrail` with a space test and a fixed bound |
| G6 | Values on links | 25: a board's `vars` with `"on": "link"` |
| G7 | Routes: the path itself | 29 and 35.1: `route`, `trail` and a walked `order` with a `start` |
| G8 | Listing cut short with no warning | 24.1: a list of moves says when it is not complete |

Other gaps closed since the analysis:

- **Several pieces on one space.** A board space can hold several pieces. The table draws them side by side.
- **Stage start, end and timeout events.** A stage's rules are ordinary rule cards with the events `entered`, `left`, `resumed`,
  `resolved` and `timeout` (35.3). There is no separate stage-hook editor.
- **Status and derived values and hidden information.** A look, a status line or a derived value is worked out for its viewer, and
  reads nothing for a value that viewer may not see (33.2). A public total of private values cannot leak.
- **One place container and one value declaration** (32 and 33): per-player boards (player mats), one `vars` list on every thing,
  and one rule for who sees what.

## Builder gaps (B)

Each addition would remove Fine-tune text (`workshop/blocks/mech/`, `boardEdit/`). The status of B1 to B12 is **unconfirmed** unless
stated; this file was not re-checked against the builder item by item. One gap is confirmed: **the builder cannot create payment
picks (`amounts`)**. Players can open and play `fenlight`, but a designer cannot add a new payment pick without Fine-tune.

| | Addition | Replaces text for |
|---|---|---|
| B1 | Board drawer: "Corners" and "Sides" switches, an Off brush that removes (G2), and painting values on spaces such as terrain and number | island shape, corner and side boards, tile values |
| B2 | Can do → **Build**: a piece from your supply onto a space or link; touch your own, keep N apart, cost, build over turns (G6) | distance rule, road adjacency, multi-turn track |
| B3 | Mechanic **Produce on a roll**: dice, matching space value, who collects (by link kind), amount per piece type, blocker | production |
| B4 | Mechanic **Trade**: offers, counters, accept (G3, G4); bank ratios improved by owned marked spaces | all trading |
| B5 | Mechanic **Leader award**: per-player calculation (trail, G5), minimum, points, tie keeps holder | longest road, largest army, most deliveries |
| B6 | **Take turns**: a "snake" order for a set-up round | snake placement |
| B7 | Mechanic **Auction**: open bidding until one player is left, and what the winner gets | first-player auction (`brownout` still uses text) |
| B8 | Mechanic **Action rounds**: N moves per turn from a menu, then the round ends | three-move turns |
| B9 | Mechanic **Deliver**: a piece travels a route (G7) to a matching space, pays each link owner | deliveries |
| B10 | Mechanic **Loans**: borrow when short or at any time, interest per round, points lost at the end | debt |
| B11 | Calculation card **Look up in a table** (value to value) | income track, payout tables |
| B12 | Game end **N places empty** | end trigger |

## The two stand-ins

**`fenlight`** (hex settling and trading, 2 to 4 players). A hex fen with holes, corners and sides; two dice feed beds that pay
the huts and halls on their corners; a heron blocks a bed; boardwalks, huts and halls cost mixed goods; anyone may trade on the turn
player's turn; hidden charms; two 2-point lanterns for the longest boardwalk and the most kinds of bed touched; first to the target
(an option, 7 to 15) wins. Data only: 25 functions, 3 procedures, 8 phases, about 11 KB of rule text in a 38 KB file, and a
hand-placed `table.widgets` layout for desktop and phone. gamecheck, seed 7, 200 games per count: 2 players 200 of 200 finished,
491 actions on average, wins by seat 88/112; 3 players 200 of 200, 478 actions, 74/64/62; 4 players 200 of 200, 512 actions,
43/59/48/50. No dead ends, limit hits or rule errors.

**`cut-and-carry`** (network building and delivery). Canal companies cut links between towns, carry goods along a walked route,
pay tolls to rival owners, borrow with notes at any time (`also` side moves), bid secretly for turn order and take three moves a
turn. Goods age and spoil, canals silt up with traffic and are dredged. gamecheck figures for this game are not recorded here.

What the engine did without help in `fenlight`: generated hex board with holes, corner and side places, `longestTrail`, `amounts`
for every payment, give-back and trade, `also` side moves for trades on anyone's turn, hidden charms with `visibility`, and
per-space values for the bed kind, number disc and shore flag.

## Remaining gaps, ranked

Cost is rule text the designer must write by hand. Most costly first.

1. **No trade or offer recipe.** Offers are two per-player maps, an `offer`, a `take` and a `withdraw` action, a clearing step and a
   text function: about 40 lines. A built-in "open offer to the table" would remove most of it.
2. **Mixed-cost constraints on payments.** "At least one of this kind, any others", "three different kinds" and "four goods
   including a tallow and an eel" are checked with hand-written functions. `amounts` only knows per-kind `min` and `max` and a total.
3. **No "N moves, then pass".** `cut-and-carry` counts moves with a player value and a procedure. See B8.
4. **No credit or loan recipe.** Notes, interest and end-of-game penalties are hand-written. See B10.
5. **No "deal these values to those spaces" at setup.** Number discs and bed kinds are assigned by a loop and a throwaway list.
6. **Piece types are not names in rules.** A rule cannot say `heron` for a piece type; a shared value set in setup holds the piece.
   The same applies to any single-piece blocker.
7. **Payment forms overflow fixed-height widgets.** The offer form (two lists of five kinds with steppers) is taller than an
   8-row actions widget and scrolls inside it. Giving the widget 11 rows fixes the desktop table. The phone needs 8. The widget
   could size itself to its form.
8. **The builder cannot create payment picks.** See above.

Smaller points found while building `fenlight`:

- Spots a player may build on are found by frontier functions (6 to 12 lines each). A `reaches` or "adjacent corners" helper
  would shorten them.
- A function parameter may not share the name of a function (`total` had to become `tot`). The message is clear but the rule is easy to trip over.
- On a phone, a board with corner and side targets scrolls sideways, and piece labels on corners and sides truncate.
- Board tooltips show raw value names (`good`, `num`, `shore`) when a space has no `view.space` text.
- Amounts forms start at their minimums, and there is no "type a number" box in the form.
- Example fixtures live in two places (`sentence/fixtures/example-asts.json`, generated, and `sentence/__fixtures__/example-asts.json`,
  hand-converted). Adding an example means converting the second by hand. The golden test asks for version 1 and 2 goldens only
  for the 18 examples written before schema 3.

## Not settled by reading

- Whether a standing rule reading rivals' hidden point cards blocks all undo (20.6 "learned something").
- Steps taken by `longestTrail` on a looped network, and listing time on the canal map for each player count.
- Whether 200 simulated games fit the 10 s simulate cap of the MCP server (`mcp-server.md`).
- Whether the Question editor can set a pick count from a formula without Fine-tune (assumed not).
- How `cut-and-carry` performs under `tools/gamecheck` at 2 to 5 players (no figures are recorded).
- Neither stand-in has been rebuilt in the Workshop, so the Fine-tune text count is unknown.
