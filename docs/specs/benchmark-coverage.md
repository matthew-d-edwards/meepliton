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
| Board grows from the tiles placed | generated grid as table today; `addSpace` (15.4) later | | | |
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

## The 18 example games

Every example ships in `src/Meepliton.Engine/Examples/` and is seeded at startup. The first
six are the stand-ins above. The other twelve are small or classic games that each prove a
group of features on their own.

| Example | What it exercises |
|---|---|
| `magpie` | no turns, list-valued properties, part faces, phase time limit |
| `ridge-lines` | map board with claimable links, picture board, sheet art and icons, secret goals, `longestTrail`, simultaneous phase |
| `hedgerows` | tile rotation, pieces on pieces, sheet art, undo, manual end of turn |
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
