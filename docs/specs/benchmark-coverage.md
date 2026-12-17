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
| Timed rounds | clocks (15.3) | | | |

## 2. Route claiming on a map → `ridge-lines`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Hand-drawn map; routes are places you can claim | spaces + links with `place: true` | ✔ | ✔ | |
| Face-up card market and blind draw | row zone + deck, refill rule | ✔ | ✔ | |
| Pay matching cards to claim a route (length, colour, doubles) | action with `require` over hand | ✔ | ✔ | |
| Secret goal cards, scored or penalised at the end | owner-visible zone, `reachable` over owned links | ✔ | ✔ | |
| Longest continuous trail bonus | `longestTrail` | ✔ | ✔ | |
| End trigger then a final round | standing rule + counter | ✔ | ✔ | |
| Keep/return goals from a draw (choose several) | `pickMany` (15.1) | | | |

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
| Turn order recalculated from standings each round | assignable `order` | ✔ | ✔ | |
| Auction until one bidder remains, inside a turn | `enter` / `leave` nested phase | ✔ | ✔ | |
| Open bids of any amount | fixed-step raises today; `number` input (15.1) pending | part | part | |
| Market whose price rises as stock falls | price ladder boards + function | ✔ | ✔ | |
| Reverse turn order for buying and building | `reverse(order)` | ✔ | ✔ | |
| Cheapest connection cost across the network | `pathCost` over weighted links | ✔ | ✔ | |
| Limited capacity per town, opening up with player count | space property + player count | ✔ | ✔ | |
| Fuel storage limits and burning | counts on places | ✔ | ✔ | |
| Payout table by towns powered | function | ✔ | ✔ | |
| Secret simultaneous choice | `simultaneous` phase | ✔ | ✔ | |
| Game phases that change the rules mid-game ("steps") | variables read by rules | part | part | |
| Regional maps / choosing regions at setup | options and `when` (16.2) | | | |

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
| Unique staff powers on cards | abilities and modifiers (15.2) | | | |
| Add-on modules and extra cards | variants and expansions (16) | | | |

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
| More buildings as an add-on | expansion (16.3) | | | |

Site tick basis: one three-player game played to the end through the real site with random legal clicks (482 clicks, no page errors). That shows the game runs and finishes in the real UI; it does not confirm each building power was seen on screen.

## What this checklist is for

A row is only finished when all three columns are ticked. Rows marked "part" or blank in
**Sim** point at engine work still to land (sections 15–16). The **Builder** column is
empty everywhere on purpose: none of these games has yet been built through the new
builder, which is the real test of "no code".
