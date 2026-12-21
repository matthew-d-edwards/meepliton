# Benchmark coverage: proving the platform with original stand-in games

**Status:** living checklist · **Updated:** 2026-12-18

The owner named six well-known games as the bar the platform must clear. Those titles are
not recreated here. Each is represented by an **original game** that must exercise every
mechanic the well-known game depends on. Mechanics are what prove a generic platform;
maps, card lists, names and art are not needed for that proof.

Legend — **Sim**: passed 200 random games at every player count with no dead ends, limit
hits or rule errors (`tools/gamecheck`). **Site**: played to the end through the real site
with dev accounts. **Builder**: re-created or edited in the game builder. Blank = not yet.

Rule spellings in this file are those of `schemaVersion` 5 (`engine-core-format.md` 32 to 35). The older names
(`pathCost`, `spread`, `holderPlayer`, `isEmpty`, `countWhere`, `moveTop`) are now `distance`, `reachable`, `owner`,
`count(x) == 0`, `count` and `move(take(...))`.

## 1. Symbol-spotting race → `magpie`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| No turns; everyone may act at once | `turns` phase, `active: "all"` | ✔ | ✔ | |
| Cards with many symbols; any two share exactly one | list-valued property, `parts` faces, a generated 31-card deck | ✔ | ✔ | |
| First correct claim wins; late claims fail harmlessly | `require` on the current centre card; engine applies in arrival order | ✔ | ✔ | |
| Tap a symbol on a card | part targets in the renderer | n/a | ✔ | |
| Penalty for a wrong call | loose `require`, effect penalises | ✔ | ✔ | |
| Timed rounds | phase `timeLimit` and a `timeout` rule on the phase (15.3, 35.3); the example has a ten-minute round clock | | | |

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
| Draw a tile and lay it on an empty space next to a tile already down | a fixed six-by-six grid; the choice list is "empty spaces with a tile beside them" (`filter` over `spaces`, `any` over `linked`) | ✔ | ✔ | |
| Tiles of one kind that touch make one stretch | `reachable` with a "same kind" test on the space | ✔ | ✔ | |
| Place a follower on a tile to claim its stretch | piece on piece (`on(tile)`); one follower per stretch, only while the stretch is still short | ✔ | ✔ | |
| Score a stretch when it reaches its size; return the follower | a count of the stretch, a triggered step after each tile | ✔ | ✔ | |
| End-game scoring of unfinished stretches | standing rule | ✔ | ✔ | |

Hedgerows used to match tile edges, turn tiles and grow its board with `addSpace`. It no longer
does: those shapes have no menu in the Workshop, so the example was rebuilt to use only shapes it
offers. (The engine still supports edges, rotation and growing boards; see 11 and 15.4.)

## 4. Auction, market and power network → `brownout`

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Turn order recalculated from standings each round | assignable `order` | ✔ | ✔ | UI + text: the stage is built by UI, the `sortBy` step is text |
| Auction until one bidder remains, inside a turn | `enter` / `leave` nested phase | ✔ | ✔ | UI + text: stages, who acts and allowed actions by UI; the `enter`/`leave` steps sit inside text effects |
| Open bids of any amount | fixed-step raises today; `number` input (15.1) not yet used in `brownout` (see `honeycomb-hollow`) | part | part | part: rebuilt with the same fixed raises (1, 2, 5, 10) as the original; a typed bid was not tried |
| Market whose price rises as stock falls | price ladder boards + function | ✔ | ✔ | UI + text: both ladders drawn and priced by UI; the price and fill-up formulas are text |
| Reverse turn order for buying and building | `reverse(order)` | ✔ | ✔ | text: `reverse(order)` lives in a routine |
| Cheapest connection cost across the network | `distance` over weighted links | ✔ | ✔ | UI + text: 14 towns and 28 priced links drawn by UI; `distance` is text |
| Limited capacity per town, opening up with player count | space property + player count | ✔ | ✔ | text: a calculation and a condition |
| Fuel storage limits and burning | counts on places | ✔ | ✔ | UI + text: fuel pieces and places by UI; limits are a calculation and a routine in text |
| Payout table by towns powered | function | ✔ | ✔ | text: a list lookup in a calculation |
| Secret simultaneous choice of which generators to run | `simultaneous` phase; a "several things" pick (`pickMany`) from your own generators, an allowed-if that you hold the fuel, an effect that burns it and lights the towns | ✔ | ✔ | UI + text: the stage and its mode by UI; the reveal order and after-all steps are text |
| Game phases that change the rules mid-game ("steps") | variables read by rules | part | part | part: a final-round flag set by a text rule |
| Regional maps / choosing regions at setup | options and `when` (16.2); `brownout` declares no options yet | | | not built (the original declares no options either) |

**Builder run, `brownout` (2026-12-17; before the power plans were replaced by a pick of generators, so its calculation count is higher than the example's now).** Rebuilt from a blank game using only the Workshop in a
browser: 4 piece types (16 generators entered one by one), 7 places, 3 boards (the 14-town valley
with 28 priced links, two price ladders), 19 values, 8 stages, 11 actions, 2 rules, theme colours,
table layout, a tabbed Markets group and the phone order. Problems button: no problems. Played to
"Game over" on a real table (bob, jan, rick, twice). `tools/gamecheck` on the saved definition gave
exactly the original's figures at 2, 3 and 4 players (30/30 finished; 179.9, 243.7 and 305.5
actions on average).

It is **not** a no-code build. Text was typed in 83 places (21 calculations, 11 action effects,
9 stage hooks, 9 action conditions, 8 computed values, 7 look formulas, 6 routines, 5 action
choice lists, 4 rule parts, 2 setup/score, 1 reveal order). (At the time of the run a stage's start,
end and timeout steps were a separate "stage hook" editor. Since `schemaVersion` 5 they are ordinary rule cards, 35.3.) Four of those
conditions were later found to be reachable by cards. After three Workshop fixes (a "Choices come from" picker,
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
| A building changes a number another rule uses (cost, yield, storage, sale price, points) | `modified("name", base, subject)` with `owner(self) == subject` | ✔ | ✔ | |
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

## The 20 example games

Every example ships in `src/Meepliton.Engine/Examples/` and is seeded at startup. The first
six are the stand-ins above. The other twelve are small or classic games that each prove a
group of features on their own. The last two (`cut-and-carry`, `fenlight`) are the two heavier
families of sections 7 and 8.

| Example | What it exercises |
|---|---|
| `magpie` | no turns, list-valued properties, part faces, phase time limit |
| `ridge-lines` | map board with claimable links, picture board, sheet art and icons, secret goals, `longestTrail`, simultaneous phase |
| `hedgerows` | connected stretches of one kind (`reachable`), pieces on pieces, sheet art, undo, manual end of turn |
| `brownout` | nested auction phases, derived turn order, `distance`, simultaneous choice, confirmations, table layout |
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
| `cut-and-carry` | table widgets (the first example to write its own), values on links, routes chosen link by link over rivals' canals (a walked order), side moves, a sealed turn-order bid, loans taken inside a payment, a piece carrying pieces (goods shown on a town), standing end rule |
| `fenlight` | generated hex board with holes, corners and sides, dice production, mixed-cost payments and trades by `amounts`, open trading on anyone's turn (`also` side moves), a blocker piece, hidden cards, longest-chain award, hand-placed table widgets |

## Built in the Workshop

Added 2026-12-17. Two games were built from start to finish through the Workshop with no
text editing at all: one small game ("Coin Garden duel") and one art-led game ("Gem Garden").
They are not stand-ins for the six benchmark games, so the **Builder** column above stays empty.
None of the six heavy stand-ins has yet been rebuilt through the Workshop.

## What this checklist is for

A row is only finished when all three columns are ticked. Rows marked "part" or blank in
**Sim** point at engine work still to land (sections 15–16). The **Builder** column is
empty everywhere on purpose: none of the six stand-in games has yet been built through the
Workshop, which is the real test of "no code".

## Two heavier families: built as original stand-ins (2026-12-18)

Both stand-ins now exist as data-only definitions, were run through `tools/gamecheck`, and were played on the site.
They are original games: no published game's names, maps, cards or numbers are used. The mechanic lists below say how
each is expressed **today**, citing the format reference (`engine-core-format.md`). G-numbers (engine gaps) and
B-numbers (builder additions) refer to `docs/specs/heavy-games-gaps.md`, which says which are closed. **Builder** is
empty on every row: neither game has been rebuilt in the Workshop.

### 7. Hex-island settling and trading → `fenlight`

Sim figures (seed 7, 200 games per player count): 2 players 200 of 200 finished, 491 actions on average; 3 players 200 of
200, 478; 4 players 200 of 200, 512. No dead ends, limit hits or rule errors.

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Board of hex tiles, number tokens on them | hex generator (12.1) with per-space values for terrain, number and shore (33.1) | ✔ | ✔ | Paint draws hexes; painting space values is not yet in the builder (B1) |
| Non-rectangular island | holes switch generated spaces off with their links (26) | ✔ | ✔ | needs B1 |
| Buildings on hex corners, roads on hex edges | corners and sides on a generated board (27); a side is a link that holds pieces | ✔ | ✔ | needs B1 |
| Distance rule between buildings | `linked(c, "side")` over corners, with `count(x) == 0` | ✔ | ✔ | needs B2 |
| Two dice; every tile with that number pays each adjacent building | `random`, `foreach` over spaces and `linked(bed, "corner")`; 1 per hut, 2 per hall | ✔ | ✔ | needs B3 |
| Blocker piece stops a tile and steals a random card | a piece on a space; `random` pick from a hidden hand. Undo is correctly lost (20.6) | ✔ | ✔ | text only today |
| Discard half on a certain roll | a prompt with an `amounts` pick (30) | ✔ | ✔ | partly: a Question; the pick is text |
| Mixed-cost building and bank trade | `amounts` input with per-kind limits and a total (30); cost shapes are checked by hand-written functions | ✔ | ✔ | needs B4 |
| Open offers, counter-offers, anyone may accept, during another player's turn | `also` side moves (31): they leave the turn player's clock and undo alone | ✔ | ✔ | needs B4 |
| Development cards bought face-down, playable from next turn | hidden deck, owner-only zone, piece value holding the round bought | ✔ | ✔ | text for the "not this turn" test |
| Hidden point cards that can end the game | owner-visible zone read by a standing rule; visibility rules of 33.2 apply | ✔ | ✔ | |
| Longest road, broken by a rival building | `longestTrail` with a space that breaks the trail (28) | ✔ | ✔ | needs B5 |
| Awards that move between players | two 2-point lanterns (longest boardwalk, most kinds of bed touched) held by one player each and passed on a strict beat | ✔ | ✔ | needs B5 |
| Variable set-up | bed kinds and number discs are dealt in `setup` by a loop and a throwaway list (no "deal these values to those spaces" step); one option, "Points to win" (7 to 15, default 11) | ✔ | ✔ | partly: Set up places fixed pieces only |
| Snake-order first placement | not confirmed in the built game; the planned design was a `queue` list value read by the phase, as in `honeycomb-hollow` | | | needs B6 |

### 8. Railway-style network and delivery → `cut-and-carry`

Sim figures were not written into the docs; run `tools/gamecheck` at 2 to 5 players for current numbers.

| Mechanic | How it is expressed | Sim | Site | Builder |
|---|---|---|---|---|
| Large map, towns of different colours | hand-drawn board, 17 towns and 32 links (12.1); well inside 400 spaces and 3,000 links | ✔ | ✔ | picture board draws it; colours by Paint |
| Cutting a canal, terrain costs | values on links: `owner`, `built`, `silt` and a cost by terrain (25); a cut is paid in one move | ✔ | ✔ | needs B2 |
| Goods seeded in towns | `create` from a shuffled bag, topped up each round (14.2, 1.9) | ✔ | ✔ | Set up places fixed pieces only |
| Deliver along several links to a town that wants the goods, not passing one | a walked order (`order` with a `start`, `via`, `stop` and `end`, 29.2, 35.1): the player picks link by link | ✔ | ✔ | the builder cannot create a walk from scratch (unconfirmed) |
| Rivals pay the link owner | `foreach` over the chosen links charges a toll to each rival owner; the carrier scores a point per link | ✔ | ✔ | |
| Barge class limits how many links a delivery may use | player value read in the walk's `max` (`2 + me.barge`) | ✔ | ✔ | |
| Borrowing when money is short, interest each round, points lost at the end | notes: `borrow` and `repay` are `also` side moves (31); a round-end rule charges interest; notes count against the final score | ✔ | ✔ | needs B10 |
| Bid for turn order each round | a sealed, simultaneous bid of 0 to 4 coins, every bid paid, then `order` is sorted by bids | ✔ | ✔ | UI + text, as in `brownout` |
| Three moves per turn from a menu | a player value (`ap`) counted down by a procedure; "N moves then pass" has no building block | ✔ | ✔ | needs B8 |
| Goods age and spoil | a value on each good, raised at round end; spoiled goods are destroyed | ✔ | ✔ | text |
| Canals silt up with traffic | a link value raised by each delivery; a link at 3 silt cannot be used until dredged | ✔ | ✔ | text |
| Game ends after a round limit or when 5 towns hold no goods | a round-end rule sets a flag; a standing rule scores | ✔ | ✔ | Game end has no "N places empty" choice |

Not in the built game (they were in the plan): one-off operation cards, "first to do X" awards, secret personal goals, and an income
track that rises then falls. Round-end income is a flat 4 coins.
