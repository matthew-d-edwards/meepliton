# Mechanics survey: rondels, changing boards, player mats and more

**Status:** analysis, not started · **Date:** 2026-12-18

Extends `benchmark-coverage.md`, `heavy-games-gaps.md` (G1–G8, B1–B12) and `mechanics-coverage.md`. Sections are
`engine-core-format.md`'s.

**V** (verdict): **A** today, **B** awkward, **C** needs an addition (E1–E8). **Block**: the builder block that removes
Fine-tune text (M1–M10); "—" when existing cards do.

## 1. Rondel and cousins

| Mechanic | V | How | Block |
|---|---|---|---|
| Rondel: 1–3 steps free, pay per extra, act where you land | A | Looped `track` (12.1); steps `(to.index - from.index + n) % n`; cost in `require`. Each space holds an action-tile piece whose `onLand` ability runs (15.2, as `honeycomb-hollow`) | M3 |
| Action track (cost rises along it) | A | Same, no `loop` | M3 |
| Time track: furthest back goes next, last arrived first | A | `on: "turn"` rule: `current = top(first(filter(spaces(time), s => not isEmpty(s)))).owner` (stacks keep arrival order, 7.1) | M3 |
| Mancala sowing | A | `foreach` over `range`, `go(s, "next")`, `moveTop`; text only | M6 |
| A step that asks, then continues | B | Scripts never pause (20.5); one phase per step. E2 | M10 |

Table: a ring track (hand-placed today; a `layout: "ring"` generator option is presentation only).

## 2. Boards that change

| Mechanic | V | How | Block |
|---|---|---|---|
| Rotate a tile with what is on it | A/C | `rotation` state and `on(tile)` (11.2, 14.1; `hedgerows`). Drawing is quarter turns only (`CardAppearance.cs` takes rotation mod 4): hex tiles need E4 | — |
| Rotate a board section with pieces and space values | B→C | Today: a `moveAll` cycle through a buffer zone per orbit (orbits by `row`/`col` arithmetic), space `state` (21.4) copied by hand: ~30 lines, wrong on hex. E3 + E4: two lines | M6 |
| Slide a row; pieces wrap or fall off | B→C | Ordered `moveAll` walk today; E3 with spill to a supply | M6 |
| Flip two-sided tiles | A | Toggle state (21.1), `view.card.image` by side, a function picking front/back props; secrets by `hide` (13.6) | — |
| Modular board, random orientation | B→C | `setup` writes shuffled templates into space `state`, then turns each section (the orbit text above, or E3 + E4) | M6 |
| Board grows | A/B | `addSpace`/`addLink` (15.4, 17); the designer computes positions and neighbour links per geometry. E8 | — |
| Board shrinks or sinks | A | `destroy` its pieces, `removeSpace`; or a `sunk` value | — |
| Moving obstacles, gravity | A | Rule-moved piece plus `check` (15.5); `ray` to last empty (`four-in-a-row`) | — |

## 3. A mat per player

| Mechanic | V | How | Block |
|---|---|---|---|
| Personal board: slots, tracks, upgrade spots | B→C | Boards are shared only (12.1). Today: one hand-drawn board per seat with `when: "playerCount >= n"` (16.2), rules filtering by a `seat` prop; the board widget has no `seat` (23.1). E1 | M1 |
| Uncover a bonus when a piece leaves | A (with E1) | Slot prop `bonus`; `moved` rule with `isEmpty(from)`; derived value sums bonuses (13.6) | M1 |
| Asymmetric mats and powers | A/B | Faction piece with abilities and modifiers in a `live` zone (15.2); `setup` writes mat values from it. Different mat shapes need separate boards | M1 |
| Tableau / engine | A | `live` player zone, `modified` (`honeycomb-hollow`) | Power cards |
| Polyomino grid: fit, turn, flip, no overlap, score rows and gaps | B→C | Today: offsets as a flat number list (list props are flat, 17), quarter-turn maths with `step`, covered cells in space `state`, coloured by `view.space.color`; hex impossible. E4 makes a shape a list of direction paths; E5 draws it whole | M7 |

Table: `board` widget with `seat: me / others / all` (E1); a piece drawn across cells (E5).

## 4. Placement and allocation

| Mechanic | V | How | Block |
|---|---|---|---|
| Worker spots, blocking | A | `require isEmpty` or capacity | M2 |
| Bumping | A | `move(w, w.owner.supply)` (`owner`, 7.1) | M2 |
| Retrieving | A | Round-end `foreach` with `filter(s, w => w.owner == p)` | M2 |
| Dice as workers, manipulation | A | Dice pieces with a `face` state set by `random` (21.1); "+1 for a coin" is an action on the die | M2 |
| Action points | A | Player value plus a `changed` rule | B8 |

## 5. Decks, bags, hands, programming

| Mechanic | V | How | Block |
|---|---|---|---|
| Personal deck, reshuffle when empty | A | Per-player zones; the draw loop refills from discard with `shuffle`. "Draw up to" has no reshuffle | M4 |
| Market buy, trash | A | Row zone with refill; `destroy` | M5 |
| Bag building | A | As decks | M4 |
| Simultaneous drafting | A | `simultaneous` + `afterAll` passing (`night-market`) | M4 |
| Multi-use cards | A | A mode parameter or one action per use; an ability per use | — |
| Programming, then resolve | A/B | `simultaneous` phase with an `order` input (15.1) into an owner zone; `afterAll` resolves step by step with `run`. A step that asks needs E2 | M10 |

## 6. Scoring, structure, social

| Mechanic | V | How | Block |
|---|---|---|---|
| Majority with tie rules | A | `countWhere` per region (14.3); ties in a function | M8 |
| Tech tree, contracts | A | Card prop `needs`; `require all(card.needs, …)`; `pickMany` payment | M9 |
| Variable end trigger, finish the round | A | Flag plus round end (`brownout`) | B12 |
| Co-op vs scripted deck | A/B | Threat phase, event abilities; a loss records as a draw (10): E7 | — |
| Hidden roles, traitor; shared-incentive scoring | A | Owner-visible values, `p.team`, `result.score` (13.6) | — |
| Legacy (carried to the next play) | C | A table sees only its snapshot (16.1). E6 | — |
| Real-time rounds | A | `timeLimit`, timers (15.3; `magpie`) | Step Clock |

## 7. Also needed for a one-stop shop

- **Private notices** ("look at the top three") and **"everyone lost"** (E7).
- **Asking mid-resolution** for event chains and scripted opponents (E2).
- **A solo automa choosing by priority** (bots are random). L-sized; later.

## Engine additions beyond G1–G8 (ranked)

Risk to determinism (D), hidden information (H), undo (U), saved rooms (S).

| # | Addition | Size | Risk |
|---|---|---|---|
| E1 | **Player boards.** `boards[].scope: "player"`: one copy per seat, keys `<board>\|<player>@<space>`; `p.mat` is a player's copy; `visibility: public \| owner`; board widget gains `seat` | M | H: mask like owner zones; S: new key form only in new games |
| E2 | **Agenda.** `later("procedure", args…)` queues a call; at Advance (13.5) the next runs only when no blocking prompt is open. FIFO, ≤ 200 per action | M | U: part of undo marks; D: stored only when used |
| E3 | **`permute(from, to, values?)`.** Lifts all contents of each `from[i]` at once, drops them on `to[i]` (repeats allowed, so spill goes to a supply); `values` also moves declared space `state`; `moved` in list order | S | D: order fixed by the list; H: decide whether `hide`/`reveal` survive |
| E4 | **Board directions.** `boards[].directions`: cyclic order of link kinds (generators fill it). `turnKind(k, n)`, `mirrorKind(k)`, `walk(s, path)`, `turned(s, centre, n)`; piece `rotation` drawn in the board's steps | S–M | D: pure; S: drawing changes only on opt-in |
| E5 | **Pieces drawn across spaces.** `view.card.covers` gives spaces; the renderer outlines the piece across them | S | none |
| E6 | **Carried record.** `meta.carry`; start a table from a finished one; `carried` map read in `setup`, `carry(map)` at game end; stored like options; ≤ 8 KB | M–L | S: new table input; H: public to the table |
| E7 | **Outcomes and notices.** `endGame([], "lost")`; `tell(player, text)` private log | S | H, U: a notice counts as "learned something" (20.6) |
| E8 | **`grow(space, kind)`.** Adds a space where a link of that kind leads, positioned from existing links, linked by E4's directions | M | D: integer positions |

## Builder blocks (ranked by families unlocked)

| # | Block | Settings | Families |
|---|---|---|---|
| M1 | Player mat | who sees it; slots that uncover a bonus; tracks with min/max | 3, 4, 5, 1 |
| M2 | Action spaces | workers (pieces or dice); per space 1 / any; occupied: blocked / bump (pay N); recall at round end | 4, 1, 6 |
| M3 | Wheel | track; free steps; cost per extra step and the value paying; turn order "furthest back" | 1, 2 |
| M4 | Deck cycle | deck/hand/discard; draw N at turn end; reshuffle; draft pass left/right | 5 |
| M5 | Market row | source; size; refill; price per slot sliding down | 5, 6, 3 |
| M6 | Shift or turn spaces | spaces (row, column, block brush); turn or slide by N; wrap or spill place; carry values | 2, 1 |
| M7 | Fit a shape | mat; turn/flip allowed; touch rule; points per full row, minus per gap | 3 |
| M8 | Majority | regions; 1st/2nd points; ties split / all / none | 6, 4 |
| M9 | Needs to take | what is needed; where the card goes; reward | 6, 3 |
| M10 | Resolve in order (E2) | plan place; steps; interleave players or not; ask per step | 5, 6 |

## Stand-in games (original, 2–4 players)

### `tidewheel` — smokehouse guilds on a harbour wheel

1. A wheel of 8 spaces with action tiles: Net, Salt, Smoke, Sell, Hire, Build, Tithe, Mend.
2. Each mat has three goods tracks (0–6), five cottage slots printed with bonuses, four crew slots.
3. Move your boat 1–3 spaces clockwise free; each further space costs 1 coin (max 6).
4. Do the landing tile's action; crew cards on your mat may modify it.
5. Build: move a cottage to an empty quay; its slot's bonus is now yours.
6. Sell smoked fish at the price marker, which slides down one per sale and resets each round.
7. Hire: take one of three crew cards (refilled row) into a crew slot.
8. Passing Tithe pays your uncovered coin bonuses.
9. A fifth cottage built or an empty fish bag finishes the round.
10. Score coins ÷ 3, crew points, quay majority per district (5/2, ties split down).

E1 (hand-drawn mats today), E3; M1, M3, M5, M8.

### `turning-garden` — keepers of a sinking stone garden

1. A 6 × 6 garden of four 3 × 3 sections; set-up deals terrain templates and turns each randomly.
2. Each round all secretly order two of five action cards; they resolve in turn order.
3. Lantern: place yours on an empty non-pond cell.
4. Turn a section a quarter, with lanterns and cells (not the last turned); the card asks which way.
5. Slide a border row or column; lanterns pushed off go home; cells wrap.
6. Flip a sand cell to moss or back.
7. A lantern moved onto a pond sinks.
8. A tide card then sinks a border cell: its lanterns are lost, the space removed.
9. Each round score your largest lantern group, +1 per lantern on moss.
10. After 6 rounds the top score wins; if 10 cells sink first, everyone loses.

E2, E3, E4, E7; M6, M10.

### `kiln-shelves` — potters loading personal kilns

1. Each player has a 5 × 5 shelf mat and a deck of 6 glaze cards (hand 3).
2. Each round deal 4 pot tiles (1–5 cells) each; draft all at once, keep one, pass left.
3. The furthest-back marker on the firing track acts next; ties: last to arrive.
4. Shelve a pot, turned or flipped, inside the grid, no overlap; advance by its size.
5. Or discard glazes matching an order in the shared row of 4; take it; advance 2.
6. After an order, buy a glaze from a market row of 4 into your discard, or trash one.
7. Some glazes need another card already in your deck.
8. Draw to 3 at turn end, reshuffling when empty.
9. A marker past 20 ends it: orders, +2 per full row or column, −1 per gap.

E1, E4, E5; M1, M3, M4, M5, M7, M9.

Not covered by the three: bumping, dice placement, traitor, legacy, real-time.

## Not settled by reading

- Whether `distance`/`pathCost` honour `oneWay` on a looped track (rondel cost by `index` avoids the question).
- Whether a `simultaneous` phase accepts an `order` input in practice (nothing tests it).
- How added spaces without `x`,`y` are laid out (15.4), especially on hex.
- Listing a polyomino placement: pot × 25 cells × 8 orientations exceeds 500 moves (G8); a turn-then-place action avoids it.
