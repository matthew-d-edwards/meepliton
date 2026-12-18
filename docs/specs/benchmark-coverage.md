# Benchmark coverage: proving the platform with original stand-in games

**Status:** living checklist · **Updated:** 2026-12-17

The owner named six well-known games as the bar the platform must clear. Those titles are
not recreated here. Each is represented by an **original game** that must exercise every
mechanic the well-known game depends on. Mechanics are what prove a generic platform;
maps, card lists, names and art are not needed for that proof.

Legend — **Sim**: passed 200 random games at every player count with no dead ends, limit
hits or rule errors (`tools/gamecheck`). **Site**: played to the end through the real site
with dev accounts. **Builder**: re-created or edited in the game builder. Blank = not yet.

## 1. Symbol-spotting race → `magpie`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| No turns; everyone may act at once | `turns` phase, `active: "all"` | ✔ | ✔ | |
| Cards with many symbols; any two share exactly one | list-valued property, `parts` faces, a generated 31-card deck | ✔ | ✔ | |
| First correct claim wins; late claims fail harmlessly | `require` on the current centre card; engine applies in arrival order | ✔ | ✔ | |
| Tap a symbol on a card | part targets in the renderer | n/a | ✔ | |
| Penalty for a wrong call | loose `require`, effect penalises | ✔ | ✔ | |
| Timed rounds | phase `timeLimit` and `onTimeout` (15.3); the example has a ten-minute round clock | | | |

## 2. Route claiming on a map → `ridge-lines`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Hand-drawn map; routes are places you can claim | spaces + links with `place: true` | ✔ | ✔ | |
| Face-up card market and blind draw | row zone + deck, refill rule | ✔ | ✔ | |
| Pay matching cards to claim a route (length, colour, doubles) | action with `require` over hand | ✔ | ✔ | |
| Secret goal cards, scored or penalised at the end | owner-visible zone, `reachable` over owned links | ✔ | ✔ | |
| Longest continuous trail bonus | `longestTrail` | ✔ | ✔ | |
| End trigger then a final round | standing rule + counter | ✔ | ✔ | |
| Keep/return goals from a draw (choose several) | `pickMany` (15.1); not used in `ridge-lines` yet (only `honeycomb-hollow` uses it) | | | |

## 3. Tile laying → `hedgerows`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Draw a tile, rotate it, edges must match neighbours | piece `state` rotation, edge properties, link kinds | ✔ | ✔ | |
| Board grows from the tiles placed, no fixed edge | starts as the green's space; after each tile a procedure `addSpace`s the missing neighbours and `addLink`s all four sides both ways (kinds `n`/`e`/`s`/`w`); spaces named `row,col`, laid out at x = col, y = row | ✔ | | |
| Place a follower on a tile to claim a feature | piece on piece (`on(tile)`) | ✔ | ✔ | |
| Score a feature when completed; return the follower | `spread`/`groups`, triggered rule | ✔ | ✔ | |
| End-game scoring of unfinished features | standing rule | ✔ | ✔ | |
| Unplaceable tile is discarded and redrawn | effect loop | ✔ | ✔ | |

## 4. Auction, market and power network → `brownout`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Turn order recalculated from standings each round | assignable `order` | ✔ | ✔ | UI + text: the stage is built by UI, the `sortBy` step is text |
| Auction until one bidder remains, inside a turn | `enter` / `leave` nested phase | ✔ | ✔ | UI + text: stages, who acts and allowed actions by UI; the `enter`/`leave` steps sit inside text effects |
| Open bids of any amount | fixed-step raises today; `number` input (15.1) not yet used in `brownout` (see `honeycomb-hollow`) | part | part | part: rebuilt with the same fixed raises (1, 2, 5, 10) as the original; a typed bid was not tried |
| Market whose price rises as stock falls | price ladder boards + function | ✔ | ✔ | UI + text: both ladders drawn and priced by UI; the price and fill-up formulas are text |
| Reverse turn order for buying and building | `reverse(order)` | ✔ | ✔ | text: `reverse(order)` lives in a routine |
| Cheapest connection cost across the network | `pathCost` over weighted links | ✔ | ✔ | UI + text: 14 towns and 28 priced links drawn by UI; `pathCost` is text |
| Limited capacity per town, opening up with player count | space property + player count | ✔ | ✔ | text: a calculation and a condition |
| Fuel storage limits and burning | counts on places | ✔ | ✔ | UI + text: fuel pieces and places by UI; limits are a calculation and a routine in text |
| Payout table by towns powered | function | ✔ | ✔ | text: a list lookup in a calculation |
| Secret simultaneous choice | `simultaneous` phase | ✔ | ✔ | UI + text: the stage and its mode by UI; the choice list, reveal order and after-all steps are text |
| Game phases that change the rules mid-game ("steps") | variables read by rules | part | part | part: a final-round flag set by a text rule |
| Regional maps / choosing regions at setup | options and `when` (16.2); `brownout` declares no options yet | | | not built (the original declares no options either) |

**Builder run, `brownout` (2026-12-17).** Rebuilt from a blank game using only the Workshop in a
browser: 4 piece types (16 generators entered one by one), 7 places, 3 boards (the 14-town valley
with 28 priced links, two price ladders), 19 values, 8 stages, 11 actions, 2 rules, theme colours,
table layout, a tabbed Markets group and the phone order. Problems button: no problems. Played to
"Game over" on a real table (bob, jan, rick, twice). `tools/gamecheck` on the saved definition gave
exactly the original's figures at 2, 3 and 4 players (30/30 finished; 179.9, 243.7 and 305.5
actions on average).

It is **not** a no-code build. Text was typed in 83 places (21 calculations, 11 action effects,
9 stage hooks, 9 action conditions, 8 computed values, 7 look formulas, 6 routines, 5 action
choice lists, 4 rule parts, 2 setup/score, 1 reveal order). Four of those conditions were later
found to be reachable by cards. After three Workshop fixes (a "Choices come from" picker,
calculations with their inputs usable inside sentence cards and routine steps, and a sentence card
for computed values) 15 of the 83 were redone without text, leaving 68. Still text: every
calculation, every script that uses a list function, a lambda, `var` or `else`, setting a yes/no
value to yes or no, and the status line. The definition id is local to the dev database, so it is
not linked here.

## 5. Company structure → `lemonade-row`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Private structure of your own pieces, who works under whom | pieces on pieces, owner-only place | ✔ | ✔ | |
| Everyone reveals together | "ready" flag + standing rule | ✔ | ✔ | |
| The structure decides your actions this round | per-piece `used` state, action per piece type | ✔ | ✔ | |
| Turn order from empty slots | assignable `order` | ✔ | ✔ | |
| Hiring and training from limited supplies | shared zones with fixed counts | ✔ | ✔ | |
| Demand created and consumed on a street map | `create` / `destroy`, distance | ✔ | ✔ | |
| Cheapest seller within reach wins the sale | computed comparison, tie-breaks | ✔ | ✔ | |
| Wages; unpaid staff leave | round-end procedure | ✔ | ✔ | |
| "First to achieve" milestones with permanent effects | player values read by other rules | ✔ | ✔ | |
| Bank runs out → game ends | shared value + standing rule | ✔ | ✔ | |
| Unique staff powers on cards | abilities and modifiers (15.2); not used in `lemonade-row` yet | | | |
| Add-on modules and extra cards | variants and expansions (16); `lemonade-row` has none yet | | | |

## 6. Role selection and buildings → `honeycomb-hollow`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Pick a role; everyone performs it in order from the picker; the picker gets a privilege | job pieces (`items`), one phase per job, a `queue` list, `me == chooser` | ✔ | ✔ | |
| Unpicked roles gain a bonus each round | `state` values on the job pieces | ✔ | ✔ | |
| Rotating start player | assignable `order` | ✔ | ✔ | |
| Buildings bought from a shared supply, each with a unique power | `items` with `abilities`, piece `rules` and `modifiers`; owned buildings sit in a `live` player zone | ✔ | ✔ | |
| A building changes a number another rule uses (cost, yield, storage, sale price, points) | `modified("name", base, subject)` with `holderPlayer(self) == subject` | ✔ | ✔ | |
| A building reacts to events (a rival delivers; a round starts) | piece rules `on: "acted"` and `on: "changed"` | ✔ | ✔ | |
| A building forbids something to rivals | piece rule `on: "check"` | ✔ | ✔ | |
| A building does something once when bought | `run(building, "onBuild")` | ✔ | ✔ | |
| Final scoring with building bonuses | `ask(building, "bonus")` in a derived variable and `result.score` | ✔ | ✔ | |
| Production onto a personal board with limited spaces, from limited stock | jar pieces moved to a player zone, capped by a function (itself modified) | ✔ | ✔ | |
| Sell any number of goods for money, limited demand per round | `number` input (15.1) | ✔ | ✔ | |
| Constrained shipping (one kind per crate, no kind in two crates, crates fill) | `pickMany` input (15.1), `require`s, board spaces with capacity | ✔ | ✔ | |
| Several limited supplies, any of which triggers the end, then the round is finished | standing rule + flag | ✔ | ✔ | |
| Workers placed on buildings and fields to activate them | pieces on pieces — not in this game | | | |
| Forced shipping and spoilage of what cannot be stored | not in this game (delivering is optional; over-production is simply not made) | | | |
| More buildings as an add-on | expansion (16.3); `honeycomb-hollow` has none yet (the only example expansion is `pig-coin-rush`, for `pig`) | | | |

Site tick basis: one three-player game played to the end through the real site with random legal clicks (482 clicks, no page errors). That shows the game runs and finishes in the real UI; it does not confirm each building power was seen on screen.

## The 19 example games

Every example ships in `src/Meepliton.Engine/Examples/` and is seeded at startup. The first
six are the stand-ins above. The other twelve are small or classic games that each prove a
group of features on their own.

| Example | What it exercises |
|---|---|
| `magpie` | no turns, list-valued properties, part faces, phase time limit |
| `ridge-lines` | map board with claimable links, picture board, sheet art and icons, secret goals, `longestTrail`, simultaneous phase |
| `hedgerows` | tile rotation, a board that grows with every tile (`addSpace`, `addLink`), pieces on pieces, sheet art, undo, manual end of turn |
| `brownout` | nested auction phases, derived turn order, `pathCost`, simultaneous choice, confirmations, table layout |
| `lemonade-row` | pieces on pieces, `create` and `destroy`, distance on a map, round-end procedures, table layout |
| `honeycomb-hollow` | piece abilities, rules and modifiers, prompts, confirmations, undo, `number` and `pickMany` inputs, sheet art, icons, table layout |
| `pig` | dice, push-your-luck turn |
| `pig-your-way` | options (choice, number, toggle) and `when` |
| `pig-coin-rush` | an expansion of `pig` |
| `snakes-and-ladders` | generated track board, dice |
| `four-in-a-row` | undo, manual end of turn, table layout |
| `reversi` | grid board, undo, manual end of turn |
| `checkers` | undo, manual end of turn, change rule (`men.king`), drag input |
| `crazy-eights` | sheet art, declared choice value, watched expression (`count(deck)`), drag, double click and key inputs |
| `dominoes` | draw-until-you-can-play, passing |
| `tidepools` | placing on a board, group scoring with `groups` |
| `euchre` | teams, bidding, prompts, confirmations, table layout |
| `night-market` | simultaneous choice, passing hands, `confirm: "last"` |
| `cut-and-carry` | table widgets (the first example to write its own), values on links, routes chosen link by link over rivals' canals, side moves, a sealed turn-order bid, loans taken inside a payment, a piece carrying pieces (goods shown on a town), standing end rule |

## Built in the Workshop

Added 2026-12-17. Two games were built from start to finish through the Workshop with no
text editing at all: one small game ("Coin Garden duel") and one art-led game ("Gem Garden").
They are not stand-ins for the six benchmark games, so the **Builder** column below stays empty.
None of the six heavy stand-ins has yet been rebuilt through the Workshop.

## What this checklist is for

A row is only finished when all three columns are ticked. Rows marked "part" or blank in
**Sim** point at engine work still to land (sections 15–16). The **Builder** column is
empty everywhere on purpose: none of the six stand-in games has yet been built through the
Workshop, which is the real test of "no code".

## Planned: two heavier families (not built yet)

Added 2026-12-18 at the owner's request. Neither stand-in exists yet, so **Sim**, **Site** and **Builder** are empty
on every row. "How it is expressed" says what the engine can do **today**, citing the format reference
(`engine-core-format.md`) and an example that already does it. G-numbers are engine gaps and B-numbers builder
additions, both listed in `docs/specs/heavy-games-gaps.md`, which also holds the rules of the two stand-ins.

### 7. Hex-island settling and trading → `fenlight` (planned)

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Board of hex tiles, number tokens on them | hex generator (12.1) plus space `state` for terrain and number (21.1, 21.4); `tidepools` uses the hex generator | | | Paint draws hexes; terrain and numbers as space values need B1 |
| Non-rectangular island | **awkward**: the generator only makes rows × columns; the Workshop's "Off" brush only hides the outline, so the space and its links stay and every rule must skip it by a painted property. Needs G2 (`off`) | | | needs B1 |
| Buildings on hex corners | **awkward**: no generator makes corners. Today a hand-drawn board (picture board, 12.1) of about 70 corner spaces plus 150 hidden cell-to-corner links, all placed by hand. Needs G1 | | | needs B1 |
| Roads on hex edges | **awkward**: same as corners; a side is a link between two corners with `place: true` (12.1). Needs G1 | | | needs B1 |
| Distance rule between buildings | `all(linked(c, "side"), n => isEmpty(n))` once G1 exists (12.2) | | | needs B2 |
| Two dice; every tile with that number pays each adjacent building | `random` + `foreach` over spaces and `linked(cell, "corner")` (1.8, 12.2); needs G1 for "adjacent" | | | needs B3 |
| Blocker piece stops a tile and steals a random card | a piece on a space (12.1); `random` pick from a hidden hand (1.8). Undo is correctly lost (20.6) | | | text only today |
| Discard half on a certain roll | `prompt(players, …)` with a `pick` whose `count` is an expression (20.5, 20.6), when resources are pieces; `honeycomb-hollow` uses prompts | | | partly: a Question, the count is text |
| Trade with the bank at 4:1, better through harbours | `pickMany` from your hand with a `require` (15.1) and a ratio function over owned harbour corners (or a modifier, 15.2) | | | needs B4 |
| Open offers, counter-offers, anyone may accept, during another player's turn | **awkward**: `active` = everyone in a `turns` phase (13.2) with `require me == current` on turn moves. That turns off manual end of turn and undo for the turn player (20.6) and floods the bots. "What I want" cannot be picked from others' hidden hands. Needs G3 (side moves) and G4 (amounts) | | | needs B4 |
| Development cards bought face-down, playable from next turn | hidden deck, owner-only zone, piece `state` holding the round bought (11.2, 21.1); round counter by an `on: "turn"` rule | | | text for the "not this turn" test |
| Hidden point cards that can end the game | owner zone read by a standing rule (13.4). Not checked: whether that read stops every move being taken back (20.6 "learned something") | | | |
| Longest road, broken by a rival building | **awkward**: `longestTrail` (12.2) cannot refuse to pass through a space; rival buildings must be faked by dropping links. Needs G5 | | | needs B5 |
| Awards that move between players | a single award piece moved to the new leader by a rule on `moved` (13.4); keeps the holder on a tie. `lemonade-row` has first-to awards that never move | | | needs B5 |
| Variable set-up | shuffle terrain and number pieces in `setup`, then place them (14.1, 1.9); options (15.4) for a fixed starter map | | | partly: Set up places fixed pieces only |
| Snake-order first placement | a `queue` list variable read by the phase, as in `honeycomb-hollow` (13.6) | | | needs B6 |

### 8. Railway-style network and delivery → `cut-and-carry` (built 2026-12-18, an original game; see `src/Meepliton.Engine/Examples/cut-and-carry.json`)

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Large map, towns of different colours | hand-drawn board, about 36 towns and 80 links (12.1); well inside 400 spaces and 3,000 links | | | picture board draws it; colours by Paint |
| Building a link over several turns, terrain costs | **awkward**: a link cannot hold values (21.4: "boards themselves have no changeable values", links none). Today: segment pieces on the link place, count them against `l.length`, owner from the pieces. Needs G6 | | | needs B2 |
| Goods seeded in towns | `create` or `moveTop` from a shuffled bag (14.2, 1.9); `lemonade-row` creates demand markers | | | Set up places fixed pieces only |
| Deliver along several links to a town of the cube's colour, not passing a matching town | **awkward**: `pathCost` and `reachable` give a cost or a set, not the path; the player must choose the path because owners score. Today: an `order` input over all links (15.1) with a long `require` testing that they chain. Needs G7 | | | needs B9 |
| One point to each link's owner | `foreach` over the chosen links (1.3) once the path exists | | | |
| Barge class limits how many links a delivery may use | player value read in the route's `max` (G7) | | | |
| Borrowing when money is short, interest each round, points lost at the end | signed integers, a procedure that borrows inside the paying move, a round-end procedure, `result.score` (13.6). Borrowing on another player's turn needs G3 | | | needs B10 |
| Income that rises then falls with score | a list lookup in a function; `brownout` pays out from a table | | | text: a calculation |
| Auction for first player each round | `enter` / `leave` bidding phase (13.3) as in `brownout` | | | UI + text, as in `brownout` |
| Three action rounds per turn from a menu | a phase counter and `current = next(current)` after each action (13.2, 13.6) | | | needs B8 |
| One-off operation cards | piece abilities run once (`run`, 15.2), as `honeycomb-hollow`'s buildings | | | Power cards (Workshop) |
| "First to do X" awards | player values and a standing rule, as `lemonade-row` | | | text |
| Secret personal goals | owner zone plus `reachable` over owned links, as `ridge-lines` | | | text |
| Game ends when N towns are empty | standing rule with `countWhere` (13.4, 14.3) | | | Game end has no "N places empty" choice |
