# Parts list: the smallest building blocks behind every catalog game

**Status:** analysis; merges 1, 2, 4 (phases), 5 and 6 and the Direction part are built (`schemaVersion` 5); the rest is open · **Date:** 2026-12-18 · **Statuses updated:** 2026-12-18 against `engine-core-format.md` sections 32 to 35

Inputs: `catalog/cards-dice-classics.md` (CD), `catalog/boards-maps-tiles.md` (BM), `catalog/economy-structure.md` (EC),
`engine-building-blocks.md` (EBB), `engine-core-format.md` (§ numbers below are its own), `mechanics-survey.md` (E1–E8),
`heavy-games-gaps.md` (G1–G8). Atom ids are prefixed with their catalog: CD-C3 is "Pick an amount" in the cards catalog.

**Counting.** The catalogs hold 88 + 100 + 83 = **271 rows** (EC has 83 rows, not 79). 59 titles appear in two catalogs and
one (Oware) in all three, so there are about **212 distinct games**. Counts below are rows unless marked "distinct".

---

## 1. The parts

98 catalog atoms reduce to **24 parts**. 80 atoms fold into a part, 15 are recipes (section 2) and 3 are platform work (section 5).

| Group | Parts | Count |
|---|---|---|
| Things | Piece, Value, Look | 3 |
| Places | Place, Board | 2 |
| Relations between places | Link, Direction, Path, Group, Shape | 5 |
| Choices | Choose, Window | 2 |
| Flow | Order, Phase, Move, Set, Chance, Trigger, Queue, Clock, End | 9 |
| Structure | Team, Variant, Campaign | 3 |

### 1.1 Things

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Piece** | A physical object that is always in exactly one place. Cards, tiles, dice, meeples, stones, dominoes and markers differ only in parameters | type and item; faces (each with printed values) and which face is up; owner; fixed and changeable values; abilities (its own rule text); shape (see Shape); facing (see Direction) | CD-A1, BM-A1, BM-A5 tile (sides carry values), BM-A3 orientation (facing value), EC-V7 tag on item (a value on a piece). A die is a piece whose up face is set by Chance | Hearts, Carcassonne, Can't Stop, Root |
| **Value** | A named value on an owner: a number, a choice, text, a list or a table | owner (game, seat, team, piece, place, link); type and range; fixed, changeable or worked out (a formula); who sees it | CD-A2, BM-A8, EC-V1, EC-V2 track when only the number matters, EC-V3 price ladder (value plus a fixed table), EC-V6 derived, BM-Q3 tally (a worked-out value), CD-A5 reference data (a fixed list or table value, hidden if needed) | Poker chips, Power Grid prices, Terra Mystica power bowls, Yahtzee scoresheet |
| **Look** | How a thing is drawn for one viewer | image or sheet cell; colour; label; detail; outline; size in spaces; rotation in direction steps; parts; back | No catalog atom (presentation). Needed so a hex tile is drawn turned and a polyomino across cells | Every game |

### 1.2 Places

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Place** | A spot that holds an ordered stack of pieces | whose (shared, each seat, each team, on a piece); who sees (everyone, owner, everyone but owner, team, nobody, top only, count only); order (kept, shuffled, player-arranged); limit; live (abilities of pieces here are switched on) | CD-B1 collection (deck, hand, bag, row, market, trick, pot, supply, wall), CD-B3 personal instance (whose = each seat), BM-P4 slot (limit 1 plus an accept rule), BM-A4 stack and BM-P6 level (stack order), BM-A6 container piece (whose = on a piece), BM-A7 and EC-V8 hidden source (hidden place plus Chance) | Dominion decks, Bohnanza hand order, Camel Up stacks, Hanabi hands |
| **Board** | A set of places joined by links | preset (square grid, hex grid, track, loop, drawn map); size; corners and sides; holes; whose (shared or each seat); who sees; extent (fixed, grows, shrinks, windowed); directions | CD-B2, BM-P1 lattice, BM-P2 graph, BM-P3 sequence (track, rondel, race loop, score track), BM-P5 extent rule, EC-V2 track when its spaces carry effects. A mat, scoresheet or personal grid is a Board with whose = each seat | Catan, Ticket to Ride, Azul walls, Patchwork time track |

### 1.3 Relations between places

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Link** | A connection between two places | kind (a direction or a type such as rail, door, wormhole); one-way; values (owner, length, cost, built); may hold pieces | BM-P2 edges and routes, BM-P7 adjacency kind (orthogonal, diagonal, corner, through a door, wormhole, secret passage) | Scotland Yard ticket types, Quoridor walls, Dots and Boxes, Catan roads |
| **Direction** | The turning order of a board's link kinds, so things can face, turn, mirror and walk a pattern | the cycle of kinds (4, 6 or 8); turn by n steps; mirror | BM-P8, the turning half of BM-A3 | RoboRally facing, Cascadia tile turning, Onitama move cards, Labyrinth |
| **Path** | A walk over links | straight (one kind until blocked: a line or ray); exists; reachable within n; cheapest; longest without reusing a link; chosen by a player; link test and space test | BM-P9 distance, BM-P10 ray, BM-Q2 path; line-of-N and flanking checks | Chess sliding, Gomoku five in a row, Power Grid connection cost, Ticket to Ride longest route |
| **Group** | The connected set of places that pass a test, and what is around it | test; boundary; touches which edges; encloses which places; region membership | BM-Q1 group, BM-P11 containment (a region is a group or a value on its spaces) | Go capture and territory, Hex connection, Carcassonne cities, Kingdomino areas |
| **Shape** | A set of relative places a piece covers, or a pattern to look for | cells (or sides) as direction paths; may turn; may flip | BM-A2 footprint, BM-Q4 pattern (a shape test at each place and turn) | Blokus, Battleship ships, Cascadia wildlife patterns, Descent large monsters |

### 1.4 Choices

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Choose** | A player supplies a value from what is offered | from; how many (one, a set, an order, a number, how many of each kind, words); next (what may follow, given what is chosen: routes, jump chains, sowing); conditions | CD-C1, CD-C2, CD-C3, CD-C4, CD-C6 text, CD-A6 player-made text, EC-D1, EC-D2, EC-D3, EC-D7 (text) | Bridge bidding, Catan payment, Five Tribes path, Codenames clue |
| **Window** | Who may choose what right now | who (current, a list, everyone, anyone first); staging (at once, held for "are you sure", secret until all are in); holds the turn or not (out-of-turn move); blocks others or not; time limit | CD-C9 race, CD-D2 simultaneous commit, CD-D3 interrupt window, CD-D5 real-time, EC-D4 secret commit, EC-F4 simultaneous step, EC-F5 interrupt window | 7 Wonders draft, Coup challenge, Dobble, Mahjong claims |

### 1.5 Flow

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Order** | The sequence of seats still playing and whose turn it is | start; direction and reversal; skip; worked out from values (by score, by track, by bid); remove a seat | CD-D1, EC-F2, EC-F3 actor kinds (a non-player entry is a seat run by rules) | Uno reversal, Power Grid order, Patchwork time track, Love Letter elimination |
| **Phase** | A named stage of play; stages loop as rounds and nest | steps; entry and exit; nested stages (match, hand, trick, turn); a stage opened on top of another and closed | CD-D7 nested rounds, EC-F1 phase sequence, CD-D6 timed phase (with Clock), EC-S8 match wrapper inside one table | Hearts hands, Brass eras, Puerto Rico roles, Agricola harvest |
| **Move** | Change where pieces are | from, to, how many; top or bottom; carry what is on top; make or remove pieces; add or remove places; many places at once (slide a row, turn a section) | BM-O1 put, BM-O2 move, BM-O3 remove, BM-O5 reshape board | Mancala sowing, Labyrinth push, Pandemic outbreaks, Forbidden Island sinking |
| **Set** | Change a value | assign, add, cycle to the next choice; flip a face; turn a facing; reveal or hide | BM-O4 set property | Othello flips, Splendor discounts, Stratego reveal, Mr Jack lamps |
| **Chance** | Randomness | shuffle; roll (set a die's face); draw blind; random number | CD-C5 randomise, EC-S3 variable setup (setup plus Chance) | Backgammon, Catan layout, Quacks bag, Dominion reshuffle |
| **Trigger** | When something happens, or whenever something is true, or never while something is true, do, deny or modify | event (moved, changed, acted, turn, timer, stage entered or left); condition; do, deny or modify a value; scope (game, or a piece while it is in a live place) | CD-D10 and EC-F9 rules in play, BM-Q5 legal fit (a deny rule), card abilities and modifiers | Fluxx rules cards, Snakes and Ladders, Splendor nobles, Munchkin |
| **Queue** | Pending effects resolved in order, pausing while a player answers | first in first out or last in first out (a stack); who may respond between entries | EC-F6 effect queue, BM-O6 queue and resolve, the stack of CD hard cases | Wingspan power chains, RoboRally registers, Magic stack, Gloomhaven monster turns |
| **Clock** | Time that runs out | on a game, stage, turn, question or seat; what happens at zero | CD-A4 timer, EC-F7 timer | Chess clock, The Mind, Space Alert, Magic Maze |
| **End** | When play stops and how it came out | conditions (threshold, pile empty, round count, one left, passes in a row; at once or at round end); outcome (winners, everyone loses, draw, ranking, scores) | CD-D11, EC-F8 | Pandemic loss, Ticket to Ride final round, Hearts score limit, Coup |

### 1.6 Structure

| Part | Definition | Parameters | Absorbs | Serves |
|---|---|---|---|---|
| **Team** | Seats grouped to share a result, values, places or information | fixed, seat parity, or formed in play; hidden or known membership; shared values and places | CD-A3 (the grouping half), EC-S1 (the team half) | Bridge, Dou Dizhu, Codenames, The Resistance |
| **Variant** | A change to the game chosen before play | options; player-count changes; expansions and modules; scenario (a variant that sets board, goals and rules) | EC-S4 module, EC-S5 scenario, Sushi Go Party menu | Dominion kingdoms, Catan "starter" layout, Gloomhaven scenarios, 7 Wonders expansions |
| **Campaign** | A record that outlives one table and is read when the next starts | what carries over; who may edit it; branching and unlocks; several tables ranked together | EC-V9 persistent record, EC-S6 campaign, EC-S8 across tables | The Crew missions, Gloomhaven, Arkham Horror LCG, poker tournaments |

### 1.7 Merges made between the catalogs

Same idea, different names; each pair below is one part with a parameter.

| Catalog names | One part | The parameter that differs |
|---|---|---|
| CD-A2 Counter, BM-A8 Numeric store, EC-V1 Counter, EC-V3 Price ladder, EC-V6 Derived value | Value | type; fixed, changeable or worked out |
| EC-V2 Track | Value or Board | Board only when the track's spaces have effects or markers interact (Can't Stop, Patchwork) |
| CD-B1 Collection, BM-P4 Slot, BM-A4 Stack, BM-A7 source, EC-V8 Hidden pool | Place | limit, order, who sees |
| CD-B3 Personal instance, BM-A6 Container piece | Place or Board | whose: each seat, or on a piece |
| CD-B2 Grid, BM-P1 Lattice, BM-P2 Graph, BM-P3 Sequence | Board | preset |
| BM-P9 Distance, BM-P10 Ray, BM-Q2 Path | Path | straight or searched; exists, cheapest, longest |
| BM-A2 Footprint, BM-Q4 Pattern | Shape | placed by a piece, or searched for |
| CD-C1–C4, C6, EC-D1–D3 | Choose | how many |
| CD-C9, CD-D2, CD-D3, CD-D5, EC-D4, EC-F4, EC-F5 | Window | who, staging, holds the turn |
| CD-A4 Timer, EC-F7 Timer, CD-D6 Timed phase | Clock (plus Phase) | what it is on |
| CD-D10 Rules as data, EC-F9 Rules-in-play, BM-Q5 Legal fit | Trigger | do, deny or modify |
| EC-F6 Effect queue, BM-O6 Queue and resolve | Queue | first in first out or stack |
| CD-A5 Reference data | Value | fixed table, maybe hidden |

---

## 2. Not parts: recipes

Each is a builder recipe filled in from section 1, never an engine feature.

| Mechanic | Composition |
|---|---|
| Open auction | Phase + Order (bidders still in) + Choose (number above the high bid, or pass) + Value (high bid, high bidder) + End of phase when one is left + Move/Set payment |
| Sealed bid | Window (secret until all in) + Choose (number) + worked-out Value (highest) |
| Once-around, all-pay, Dutch auctions | Open auction with one pass of Order / every bidder pays / Clock lowering a price Value and Window "anyone first" |
| Trick | shared Place (trick) + Order (leader = last winner) + Choose (card, must follow suit) + worked-out Value (winner by trump and rank) + Move to the winner's pile |
| Climbing and shedding | Choose (set) + Trigger deny (must beat the last combination) + End (hand empty) |
| Meld (rummy) | Choose (set) + condition (set or run) + Place per seat or team |
| Worker placement | Board or Places as action spaces (limit) + Move worker + Trigger on arrival runs the space's ability + Phase recall |
| Bumping | Worker placement where Move sends the occupant to its owner's Place |
| Rondel or action wheel | looped track Board + Choose (steps) + cost Value + space ability |
| Deck-building | per-seat Places (deck hidden, hand owner, discard) + Chance (shuffle when empty) + market Place + Move on buy |
| Bag-building | Deck-building with a bag Place drawn blind |
| Drafting | Window (secret) + Choose (one from hand) + Move the rest to the next seat's hand (Order) |
| Role selection | Choose (role piece from a shared Place) + Phase where every seat acts + bonus Value |
| Action points | Value + repeated Choose + Trigger (at 0 the turn ends) |
| Set collection | worked-out Value over a Place (tally by kind) |
| Area majority | Group or region + tally + ranking with tie rule |
| Area control, conquest | Board regions + Move units + Chance or compare + Move remove |
| Route claiming | Link owner Value + Choose (link) + payment (how many of each kind) + Path (connected, longest) |
| Network building | Link owner + Path (connected to your own) |
| Pick-up and deliver | Choose (route) + Move goods + Trigger on arrival + Value per link owner |
| Roll and move | Chance + Path (n steps along a track) + Trigger on landing |
| Roll-and-write, flip-and-write | Chance or shared card + per-seat Board (sheet) + Choose (space) + Set mark |
| Push your luck | Chance + Choose (go on or stop) + temporary Value + bust condition |
| Dice placement, dice as workers | die Pieces + Worker placement |
| Mancala sowing | Move one at a time along a looped Path + Trigger capture on the last |
| Tile laying with edge matching | Piece (side values) + Direction (turn) + Board grows + deny unless sides match across each Link |
| Polyomino placement | Shape + Direction + deny on overlap |
| N in a row, flanking, custodial capture | Path straight + condition on owners |
| Enclosure capture, territory | Group + boundary + Move remove |
| Connection win | Group touching two named edges |
| Stacking and climbing | height Value on a space + deny on height difference |
| Sliding row, turning section | Move many places at once |
| Exploration | Board grows + Chance (draw a tile) + Direction (turn it) |
| Hidden movement | position Value seen by its owner + Trigger reveal on set rounds + Path legality |
| Programmed movement | Window (secret) + Choose (order) + Queue |
| Simultaneous orders | Window (secret) + Queue resolution + worked-out support |
| Engine, tableau | live Place + Trigger (abilities, modifiers) |
| Take-that | Choose (target seat) + Move or Set |
| Bluff, claim and challenge | Choose (claimed value) + Window (others may challenge, out of turn) + Set reveal + compare |
| Vote, judge | Window (secret) + Choose (candidate) + tally |
| Trade, negotiation | Window (out-of-turn offers) + Choose (how many of each kind, given and wanted) + question to the target + Move on accept |
| Market with moving prices | Value + fixed table + Set on buy |
| Stocks and shares | per-seat Value per company + worked-out controller |
| Conversion | Move or Set paying one kind for another, any time (Window) |
| Loans | Value + Trigger at round end |
| Contracts, objectives | Piece with a condition + worked-out Value + End scoring |
| Awards (longest road, largest army) | worked-out Value + holder Value kept until beaten |
| Production on a roll | Chance + space Value + Link adjacency + Move goods |
| Hand limit | deny or Trigger on count |
| Catch-up | Order worked out from scores |
| Elimination | Order remove + End |
| Co-operative | Team (all seats) + End (everyone wins or loses) + event deck |
| Hidden role, traitor | role Piece in an owner Place + Team (maybe hidden) + End per team |
| Asymmetric faction | role Piece with abilities and modifiers in a live Place (EC-S2, CD-D9) |
| Scripted opponent | Phase with no human choices + event deck + abilities + Queue (CD-D12, EC-S7) |
| Narrated night phase | Phase + Window to a subset + Set reveal to one seat (CD-D8) |
| Report a physical result | Choose (result) + question to an opponent to agree (CD-C12) |
| Free-text answers compared | Window (secret) + Choose (words) + group equal answers + Vote on the rest |
| Code-breaking, deduction | hidden Value + worked-out feedback (Mastermind, Battleship answers, Clue showing) |
| Variable setup | setup Phase + Chance + Variant (EC-S3) |
| Real-time race | Window (anyone first) + Clock |

---

## 3. Against today's engine

### 3.1 Status of each part

| Part | Status | Where (§) | Near-duplicates and gaps |
|---|---|---|---|
| Piece | Present | 2, 7.1, 11.2, 14.1–14.4, 15.2, 17 (items), 21.1 | Faces are not declared (a flip is a toggle plus an image expression); fixed props take no declarations (21.4); no shape |
| Value | Present (merge 2 landed, `schemaVersion` 4 and 5, 33.1) | One `vars` list on the game, a player, a piece type, a zone and a board's spaces or links (33.1); fixed `props`/`product` 2; `options` 15.4; built-ins `order`, `p.team` 13.6 | One scope vocabulary, `shared\|player`: `global` is now `shared` (32.1). Visibility on every value (33.2). Not added: values on a board itself, values on teams (33.2). Whether `options` and fixed `props` were folded in: unconfirmed |
| Look | **Split** | `view.card` 2, 12.3, 14.4; `view.link` 11.4, 12.3; `view.space`, space `color`/`image` 17; `style.boards`/`style.zones` 8, 19.4 | Rotation in quarter turns only (11.2, 12.3); a piece cannot be hex-shaped or span spaces |
| Place | Present (merge 1 landed, 32.2) | One container with `scope`, `visibility` and `counts` for zones and boards (32.2, 33.2); `on(piece)` 14.1; one `reveal(piece, who)` (`hide` and `unhide` folded, 34.1) | No team scope; no "everyone but owner" (not added, 33.2); a piece-level `reveal` exception sits on top of the place's setting (33.2); limit is a `check` rule |
| Board | Present, per-seat boards landed (32.2) | generators 12.1; drawn maps 12.1; grows 15.4, 17; holes 26; corners and sides 27; `scope: "player"` boards (player mats) 32.2; board `directions` 35.2 | Not added: team-owned boards, boards declared on a piece type (32.2); no values on a board itself (33.2) |
| Link | Present | 12.1 (kind, `oneWay`, places), 25 (values), 27 (sides) | `nodes`, `edges`, `edgesAt`, `edgesBetween` and `region` no longer appear in the contract or the engine code; `neighbors` is `linked` (34.1) |
| Direction | Present (`schemaVersion` 5, 35.2) | a link's `kind`; `go`, `ray` 12.2; `directions`, `turn`, board `directions`, `s.board` 35.2 | `step`, `line`, `around` are gone (respelled, 34.1). A look still cannot be rotated by a direction (merge 3); a piece's facing is a value the game keeps |
| Path | Partly (merge 5 landed: one search, 34.2) | `go`, `ray` (a kind or a step of the game's own) 12.2, 35.2; `distance`, `reachable` 12.2; `longestTrail` 28; `route`, `trail` 29.1 | `pathCost` is `distance` with a cost; `reachable` takes a link test and a space test |
| Group | Partly (merge 5 landed) | `reachable` with a space test 12.2 (was `spread`); `groups` 17 | Boundary and enclosure are compositions |
| Shape | **Missing** (unconfirmed in engine code; nothing in the contract) | — | Offsets kept as flat list props (17) and covered cells in space values by hand. Direction (35.2) now exists, which Shape needed |
| Choose | **Split** | action params `pick/pickMany/order/number/text` 15.1; `route` 29.2; `amounts` 30.1; prompt inputs 20.5, `entry` 20.6; `confirm`/`hold` 20.5 | Merge 6 landed in `schemaVersion` 4: a route is an `order` with a `start` (29.2); since version 5 a plain `order` is that walk with anything not yet picked allowed next: one code path (35.1). `pickMany`, `amounts` and prompt inputs are still their own |
| Window | **Split** (wording only) | `active` and `mode` 13.2; `enter`/`leave` 13.3; races 14.5; prompts `blocks` 20.5; end-turn hold 20.3, 20.6; `also` 31 | Works as one concept; documented as five |
| Order | Present | 1.6, 13.6 | — |
| Phase | Present | 13.2, 13.3 (stack of 8, 17) | — |
| Move | Present (`move` takes a piece, a list or a place: `moveTop`, `moveAll` folded, 34.1) | 1.9; carry 14.1; `create`/`destroy` 14.2; `addSpace`/`removeSpace` 15.4; `moveAmounts` 30.5 | No "many places at once" (E3); `destroy` fires no `moved` (14.2) |
| Set | Present | assignment 1.3; `reveal` (`hide`, `unhide` folded, 34.1) 13.6; declared values and `next`/`prev` 21.1 | — |
| Chance | Present | `shuffle` 1.9; `random` 1.8; seeded state 3 | No `roll` command, although 20.2 lists one; a die is a value set by `random` |
| Trigger | Partly (merge 4 landed for phases in `schemaVersion` 5, 35.3) | rules 13.4, with the phase events `entered/left/resumed/resolved/timeout` 35.3; `timer` 15.3; `check` 15.5; `of` 21.2; piece rules, abilities, modifiers 15.2; prompt `do/onEmpty/onTimeout` 20.5; `endTurn.do` 20.3 | A piece can now react to a phase ending. Prompt hooks and `endTurn.do` are still not rule events; `destroy` still fires no `moved` |
| Queue | **Missing** (unconfirmed in engine code; nothing in the contract) | — | Scripts never pause (20.5). Workaround: one phase per step. `resolveOrder` (13.2) is a fixed queue that cannot ask. The one event model for phases (35.3) is in place, the prerequisite named in merge 4 |
| Clock | Present | 15.3, 17 (stage E), 20.6 | Three clocks over one mechanism (accepted). A per-seat bank is a recipe |
| End | Partly (no change found in the contract; unconfirmed in engine code) | `endGame` 1.9 (empty list is a draw, 1.7); `result.score` 13.6 | No "everyone lost"; `log` is public only (1.9), and a log line is the same for everybody (33.2), so no private notice (E7) |
| Team | Partly | `p.team`, `teammates`, `opponents`, `meta.teams` 1.6, 13.6 | No team-owned places, values or visibility; team scores are copied per player |
| Variant | Present | options 15.4; `when` 16.2, 17; expansions 16.3 | — |
| Campaign | **Missing** (unconfirmed in engine code; nothing in the contract) | — | A table sees only its own snapshot (16.1); E6 not in the contract |

Totals as first counted: Present 9, Present but split 6, Partly 6, Missing 3. After merges 1, 2, 5 and 6 and Direction, the rows above
no longer say "Split" for Value, Place, Board or Link, and Direction is Present. The totals were not recounted.

### 3.2 Merges (near-duplicates to fold), ranked

"Blocked" means the game cannot be expressed properly today; "simplified" means it can, with long hand-written rule text.

| # | Merge | Folds | Rows blocked → playable | Rows simplified | Size |
|---|---|---|---|---|---|
| 1 | **One place container** | zones, board spaces, link places and `on(piece)` all take `whose` (shared, each seat, each team, on a piece) and `who sees`; one scope vocabulary (`shared` vs `global`) | **22** (17 distinct): Azul, Sagrada, Agricola, Patchwork, Cascadia, Kingdomino, Take It Easy, Railroad Ink, Root, Scythe, Spirit Island, Orléans, Alhambra, Rolling Heights, Suburbia, Cartographers, Battleship | 6 (Skyjo, Welcome To, Carcassonne segments, Puerto Rico buildings, Terra Mystica ×2) | M–L |
| 2 | **One value declaration with one visibility** | `vars`, piece `state`, `props`, zone and board `state`, `linkState`, `options`; visibility on every value and place, including owner-only on a public space, everyone-but-owner, team; a log line with an audience | **3** (Battleship ×2, Stratego) | 16 (Hanabi ×2, Scotland Yard ×2, Werewolf ×2, One Night, Resistance ×2, Codenames ×2, Fury of Dracula, BSG, Dead of Winter, Mysterium, Betrayal) | M |
| 3 | **One look per thing** | `view.card`, `view.space`, `view.link`, `style.boards`, `style.zones`, space `color`/`image`; rotation in direction steps; size in spaces | 0 alone; it is how the 20 rows needing Direction or Shape get drawn | 20 | M |
| 4 | **One event model** (phases landed, 35.3; prompts and `destroy` open) | phase and prompt hooks become rule events; `destroy` is `moved` to nowhere | 0 | Prerequisite for Queue; pieces that react to a round ending (Wingspan, Terraforming Mars, Spirit Island) | S |
| 5 | **One search signature** | every Path and Group function takes the same optional link test and space test; deprecate `nodes/edges/edgesAt/edgesBetween`, `neighbors`, `region`; corners as a space kind, not `corner: true` | 0 | Builder gets one "connected" and one "route" block | S |
| 6 | **`route` into `order` with `next`** (landed: 29.2, 35.1) | 29.2 `route` becomes an `order` whose next candidates depend on the picks so far | 0 | 9 (Checkers, International Draughts, Chinese Checkers, Mancala ×3, Five Tribes, Hive, Can't Stop pairing) | S now, L later |
| — | Window | already one concept since `also` (31) | — | Documentation only | — |

Merges 1 and 2 alone resolve **15 rows** (all of whose needs are place scope and visibility).

**Status of each merge (2026-12-18).** Source: `engine-core-format.md` 32 to 35.

| # | Merge | Status | Where, and what is left |
|---|---|---|---|
| 1 | One place container | **Done** | 32.2: `scope`, `visibility`, `counts` on zones and boards; per-player boards. Not added: team-owned containers, boards on a piece type |
| 2 | One value declaration with one visibility | **Done**, with limits | 33.1 and 33.2. Not added: "everyone but the owner", team visibility, values on a board itself, a private log line |
| 3 | One look per thing | **Unconfirmed** | Nothing about it in 32 to 35; the contract's look keys (12.3, 18, 19) are as before |
| 4 | One event model | **Phases done; prompts and `destroy` open** | 35.3. Prompt `do`, `onEmpty`, `onTimeout`, `endTurn.do` and `destroy` are not folded |
| 5 | One search signature | **Done**, as far as the contract shows | 34.2: `Search.Nearest` and `Search.Trails`; `neighbors` is `linked` (34.1); corners are a generator option (27). Whether every Path and Group function takes the same two tests: unconfirmed |
| 6 | `route` into `order` | **Done** | 29.2 (version 3) and 35.1: one `order` kind, with or without a `start` |

### 3.3 Missing parts, ranked

**Status (2026-12-18).** Direction is **done** (35.2: a link's `kind` is a direction; `go`, `ray`, `directions`, `turn`; `step`, `line` and
`around` are gone). Queue, Shape, "everyone loses" with private notices, and Campaign are **not in the contract**; their status in engine
code is unconfirmed. The rows below are the original ranking.

| # | Part | Rows blocked | Rows improved | Games | Size |
|---|---|---|---|---|---|
| 1 | **Queue** | **21** (14 distinct) | Programmed and event games now written one phase per step | Dominion, Star Realms, Race for the Galaxy, Wingspan, Terraforming Mars, Dune: Imperium, Twilight Struggle, Spirit Island, Gloomhaven, Arkham Horror LCG, Colt Express, Cosmic Encounter, Munchkin, Mansions of Madness | M |
| 2 | **Direction** | **15** (12 distinct) | Tsuro, RoboRally, Onitama, Hive, Abalone; growing maps (E8 falls out of it) | Blokus, Age of Steam, Cascadia, Dorfromantik, Patchwork, Cathedral, Cartographers, Mage Knight, Eclipse, 18xx, Civilization, Sprawlopolis | S–M |
| 3 | **Shape** (needs Direction) | **11** (8 distinct) | Quoridor walls | Battleship, Blokus, Kingdomino, Patchwork, Cathedral, Cartographers, Descent, Sprawlopolis | M |
| 4 | **"Everyone loses" outcome and private notices** (End and Set parameters, E7) | 0 | **27** (21 distinct) co-op rows recorded as draws today | Pandemic, Hanabi, The Crew, The Mind, Spirit Island, Forbidden Island, Magic Maze, Mysterium | S |
| 5 | **Campaign** | 0 (single scenarios play) | 7 (Gloomhaven ×2, Descent ×2, Arkham, The Crew ×2); prerequisite for the 3 legacy rows in section 5 | Gloomhaven, The Crew, Arkham Horror LCG | M–L |
| 6 | Team ownership | 0 | ~12 (Bridge, Canasta, Tichu ×2, Codenames ×2, Resistance ×2, Dou Dizhu, Werewolf ×2, Pictionary) | | S–M |
| 7 | Move many places at once (E3) | 0 | 4 (Labyrinth, Forbidden Desert, Tzolk'in, Mr Jack) | | S |
| 8 | Large reference data | 4 (section 5) | | Scrabble, Boggle, Bananagrams, Trivial Pursuit | M |

### 3.4 Reconciling with `engine-building-blocks.md`

EBB's five merges are read as: 3.1 Property, 3.2 Place container, 3.3 Choice, 2.6 Open decision, 6 Look.

| EBB item | Since EBB | Verdict | Why |
|---|---|---|---|
| 3.2 Place container (EBB missing #2, refactor #5) | Done (32.2) | **Moved to first** | The largest single block: 22 rows across all three catalogs need a per-seat board. With 18 examples it looked like one family (player mats); with 271 rows it is the commonest gap |
| 3.1 Property | Done (33) | **Confirmed, second**; visibility (EBB 2.8) is folded in, not left as a side benefit | Visibility blocks 3 rows and simplifies 16; the catalogs show hidden information on almost every family |
| 6 Look | Not started | **Confirmed, third, tied to Direction and Shape** | Alone it blocks nothing; it is what lets 20 rows be drawn once Direction and Shape exist |
| 3.3 Choice | `amounts` landed in the reshaped form (30); `route` landed as its own kind (29), then became an `order` with a `start` (35.1) | **Amended, demoted to sixth** | No catalog game is blocked; the fold is done |
| 2.6 Open decision | `also` landed as EBB reshaped it (31) | **Closed** | One concept in behaviour already; remains as one documentation chapter ("Window") |
| Uniform events (EBB refactor #8) | Phases done (35.3); prompts and `destroy` open | **Added as fourth merge** | Queue, the first missing part, should be built on one event model |
| Agenda (EBB missing #1) | Not started | **Confirmed first** (as Queue) | 21 rows |
| Directions (#3), Footprints (#4) | Directions done (35.2); footprints: unconfirmed, not in the contract | **Confirmed, same order** | 15 and 11 rows; Shape needs Direction to turn |
| Dependent choice (#6) | Landed as a walked `order` (29.2, 35.1) | **Dropped from missing**; was merge 6, now done | Works today |
| Teams as owners (#7) | Not started | **Confirmed low** | 0 rows blocked |
| Persistence (#8) | Not started | **Raised to fifth** | Campaign games recur across catalogs (7 rows) and legacy needs it first |
| E7 outcomes and notices (mechanics survey) | Not started | **Raised into the top five** | 27 co-op rows record a loss as a draw; small change |

---

## 4. The builder palette

What a designer adds, in board-gamer words. Each maps to one part of section 1, so the builder and the engine share one
vocabulary. Settings are only those that change play.

| Add | Part | Settings that matter |
|---|---|---|
| **Pieces** (cards, tiles, tokens, dice) | Piece, Look | how many, or one per combination; faces and what is printed on them; owner (shared or each player); what it does when played; shape |
| **Piles** (deck, hand, discard, bag, row, supply) | Place | whose (shared, each player, each team); who sees (everyone, owner, everyone but owner, team, nobody, top only); shuffled or kept in order; limit |
| **Boards** (grid, hex map, track, drawn map, player mat) | Board, Link | shape and size; corners and sides; whose (shared or each player); grows or shrinks |
| **Values** (score, money, resources, life) | Value | whose (game, player, team, piece, space, link); range; who sees; worked out from |
| **Turns** | Order, Phase, Window | turn order (clockwise, snake, by score, by track); rounds and their steps; one at a time, everyone at once in secret, or first to act; moves allowed out of turn |
| **Moves** (what a player may do) | Choose, Move, Set, Chance | choose what (one, several, in order, a number, how many of each, a route, words); from where; only if; then do |
| **Rules** | Trigger | when, whenever or never; only if; then do; on a piece while it is in play |
| **Clock** | Clock | on the turn, step, player or game; what happens at zero |
| **Ending** | End | when (score reached, pile empty, rounds done, one left); finish the round or stop now; who wins (highest, lowest, a team, everyone loses) |
| **Teams** | Team | fixed, alternate seats, or formed in play; shared score; hidden or known |
| **Variants** | Variant | options; player-count changes; expansions |
| **Campaign** (later) | Campaign | what carries to the next game |

**Recipe shelf.** Each recipe fills in palette items and leaves its settings editable.

| Shelf | Recipes |
|---|---|
| Cards | Trick, Climbing, Meld, Deck-building, Drafting, Hand limit, Set collection |
| Dice and luck | Roll and move, Push your luck, Roll-and-write, Production on a roll, Dice as workers |
| Boards | N in a row, Flanking capture, Enclosure, Connection win, Area majority, Area control, Stacking, Sliding row, Exploration, Mancala sowing |
| Tiles and shapes | Edge matching, Polyomino placement, Pattern scoring |
| Networks | Route claiming, Network building, Pick-up and deliver, Longest route award |
| Economy | Open auction, Sealed bid, Market with moving prices, Stocks, Conversion, Loans, Contracts |
| Actions | Worker placement, Bumping, Rondel, Role selection, Action points, Programmed movement, Simultaneous orders |
| People | Trade, Bluff and challenge, Vote, Hidden role, Asymmetric faction, Take-that, Elimination, Catch-up, Co-operative |
| Opponents | Scripted opponent, Narrated night phase |
| Table talk | Free-text answers compared, Report a physical result, Real-time race |

---

## 5. Out of scope, or needing platform support beyond rules

Rows are those whose core needs the item; "assisted" rows play without it.

| Kind | Example games | Rows | Minimum support | Recommendation |
|---|---|---|---|---|
| Physical dexterity | Jenga ×2, Crokinole ×2, Pitchcar | 5 | "Report a physical result" recipe; no physics | **Never** simulate; recipe **do** |
| Measured movement on an open table | Warhammer 40,000, X-Wing | 2 | A free-position board (x, y, angle), ruler and template overlay, no validation | **Never** (a fine hex grid is the recipe) |
| Drawing | Pictionary, Telestrations | 2 | A canvas place: stroke sync, hidden prompt, ordered reveal | **Later** (platform widget) |
| Private talk and negotiation | Diplomacy ×2 (blocked); Resistance, Werewolf, Catan, Cosmic Encounter, Twilight Imperium, Pit, Monopoly (assisted) | 2 + ~14 | Room chat with channels the rules open and close by phase, team and role; promises never enforced | **Later** (OQ-02, tied to async play) |
| Dictionary and question content | Scrabble, Boggle, Bananagrams, Trivial Pursuit | 4 | Large author-supplied reference data stored as an asset outside the 256 KB definition, a lookup function; or a challenge vote | **Later** (licensing); vote recipe **do** |
| Unbounded card pools, decks built from a collection | Magic ×2, Pokémon TCG, Netrunner, KeyForge | 5 | Queue plus per-item abilities (a fixed starter set is then an ordinary game); a manual mode with free moves, shared log and no rule checks | **Never** as a whole; fixed sets after Queue; manual mode **later** |
| Legacy: permanent changes and sealed content | Pandemic Legacy, Risk Legacy, Charterstone | 3 | Campaign record plus content hidden until a trigger, held on the server | **Later**, after Campaign |
| Self-amending or unwritten rules | Nomic, Mao | 2 | A human arbiter seat that may impose penalties | **Never** |
| Document-driven and consumed puzzles | Sherlock Holmes Consulting Detective, Exit | 2 | Numbered entries as hidden pieces with a lookup; consumed components impossible | Sherlock **later**; Exit **never** |
| Heavy rule search | Chess ×2, Xiangqi, International Draughts, Advanced Squad Leader, Twilight Imperium ×2 (uncertain, counted as playable) | 0 + 7 uncertain | Measure check detection and forced-capture search against the 100,000-step budget; add a bounded search helper only if two families need it | **Do** the measurement first |
| Latency fairness in races | The Mind, Dobble, Set, Ghost Blitz, Egyptian Ratscrew, Nertz, Pit, Stock Ticker, Magic Maze | 0 (play today, 14.5) | A short tolerance window before "first valid claim wins" | **Later** |
| Matches across tables, duplicate deals | Bridge (duplicate), poker tournaments, Magic draft pods | 0 | Stored seed replay; ranking across tables (a kind of Campaign) | **Later** |
| Smart automated opponent | Scythe automa, solo modes | 0 | A bot that picks by a priority list (today's bots pick at random) | **Later** |
| Observers and game-master seat | Werewolf, poker, Mansions of Madness | 0 | Eliminated seats keep watching; a seat that sees everything and acts for non-player seats | **Later** (platform) |

Total rows needing a section 5 item for their core: **27** (23 distinct).

---

## 6. Coverage

| Stage | Rows (of 271) | Distinct (of ~212) |
|---|---|---|
| Expressible with today's engine | **188 (69%)** | 148 (70%) |
| After merges 1 and 2 only | 203 (75%) | 160 (75%) |
| After all merges plus the top five missing parts | **244 (90%)** | 189 (89%) |
| Needing a section 5 item | **27 (10%)** | 23 (11%) |

**How it was counted.** Every row of the three catalogs was read against the contract and given one bucket: today (A), blocked
until a merge or missing part (B), or needing section 5 (C). B rows carry tags; each B row's tags are all among merges 1–2 and
missing parts 1–3, which is why all 56 move to "after". Distinct counts take each title once, with the same bucket in every
catalog it appears in.

| Bucket | Rows |
|---|---|
| B (56) | CD 21, 22, 25 (Queue); CD 83 (place scope, visibility, Shape); CD 85 (Shape, Direction). BM 3, 14, 47, 48, 70, 99 (Direction); BM 9 (scope, Shape); BM 10 (scope, Direction); BM 12, 20, 21, 23, 28, 30, 93, 94, 95, 97, 98 (scope); BM 17, 19, 100 (Shape, Direction); BM 18, 22 (scope, Shape, Direction); BM 73, 81, 92 (Queue); BM 74 (Queue, Campaign); BM 75 (Shape, Campaign); BM 85 (scope, visibility, Shape); BM 88 (visibility); BM 91 (scope, Queue). EC 1830, Eclipse (Direction); Terraforming Mars, Wingspan, Race for the Galaxy, Dune: Imperium, Dominion, Colt Express, Twilight Struggle, Cosmic Encounter, Munchkin, Mansions of Madness (Queue); Arkham Horror LCG, Gloomhaven (Queue, Campaign); Spirit Island (scope, Queue); Orléans, Root, Scythe (scope); Descent (Shape, Campaign) |
| C (27) | CD 19, 30, 31, 32, 33, 53, 54, 55, 56, 57, 58, 67, 68. BM 72, 77, 78, 89, 90, 96. EC Pandemic Legacy, Risk Legacy, Charterstone, Diplomacy, Nomic, Magic draft, Sherlock Holmes, Exit |
| A (188) | Every other row |

**What is uncertain.**

- Nothing was written or run. "Expressible" means the contract has the parts; about 30 A rows would need long hand-written rule
  text (Mahjong, Bridge, Hive, Twixt, Diplomacy-style adjudication, Terra Mystica, Tigris and Euphrates, Labyrinth and others).
- 7 A rows are unproven against the step budget: Chess ×2, Xiangqi (check detection), International Draughts (longest forced
  capture with no recursion, 1.7), Advanced Squad Leader and Twilight Imperium ×2 (rule volume).
- Big-content games (Terraforming Mars, Race for the Galaxy, Dominion, Mage Knight) are B for Queue but also need hundreds of
  abilities written; "after" means the engine can hold them, not that they are cheap to build.
- Stratego is B on the assumption that a per-viewer look may not read a hidden value without leaking it; not verified.
- Talk-led games (Resistance, Werewolf, Codenames) are counted A on the assumption that players talk over voice outside the
  platform.
- Co-operative games are counted A although a loss is recorded as a draw (missing part 4).
- Bucket choices for single rows could move a few either way; the totals are a guide to within about ±10 rows.
