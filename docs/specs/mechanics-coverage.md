# Mechanics coverage audit

**Status:** Analysis for the owner and architect. Not a build contract.
**Date:** 2026-12-17
**Audited against:** `docs/specs/engine-core-format.md`, sections 1 to 14 (sections 12, 13 and 14 are the current model).

## Why this exists

The vision is a one-stop shop where designers make all sorts of tabletop games without code, instead of every game being coded separately. The owner has twice said the design was too concrete and shape-focused. So this audit starts from mechanics, not from games or board shapes, and asks one question per mechanic: can a non-coder express it with the constructs the contract actually defines?

## How to read the verdicts

- **Covered** means I can name the constructs that express it, and a designer would not need tricks.
- **Awkward** means it is possible, but only with a workaround a non-coder would struggle to find or maintain. The reason is given.
- **Missing** means the contract has no way to express it. What is missing is stated.

Where the contract says "later milestone" (clocks, section 13.6), I count it as Missing. I only credit constructs that are written down.

## Result at a glance

120 mechanics: **53 Covered, 38 Awkward, 29 Missing**.

| Group | Rows | Covered | Awkward | Missing |
|---|---|---|---|---|
| A. Turn structure and timing | 11 | 7 | 2 | 2 |
| B. Hidden information and deduction | 11 | 7 | 2 | 2 |
| C. Card play | 12 | 6 | 5 | 1 |
| D. Placement and movement | 18 | 11 | 5 | 2 |
| E. Economy | 13 | 5 | 7 | 1 |
| F. Chance | 4 | 3 | 1 | 0 |
| G. Conflict and interaction | 7 | 4 | 2 | 1 |
| H. Co-operative, team and campaign play | 9 | 2 | 4 | 3 |
| I. Real-time and dexterity | 5 | 2 | 0 | 3 |
| J. Communication and party | 9 | 2 | 2 | 5 |
| K. Scoring, ending, powers and setup | 8 | 4 | 3 | 1 |
| L. Platform and input mechanics | 13 | 0 | 5 | 8 |
| **Total** | **120** | **53** | **38** | **29** |

The pattern is clear. Everything built from pieces, places, links, values and flow is in good shape. The weak spots are not shapes at all. They are **kinds of input** (anything other than picking one or two items from a short list), **time**, **rules that live on pieces or modify other rules**, **setup that varies**, and **session features** (undo, spectators, bots).

---

## 1. The taxonomy

### A. Turn structure and timing

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Fixed rotating turns | `turns` phase, `active: "current"`, `current = next(current)` | **Covered** |
| Bid-for or chosen turn order | assignable `order`, `sortBy`, set in `onEnter` | **Covered** |
| Action points per turn | player variable, action `require`, a `changed` rule that ends the turn | **Covered** |
| Simultaneous planning then joint reveal | `simultaneous` phase, `afterAll`, `resolveOrder` | **Covered** |
| Free-for-all, anyone acts in any order | `turns` phase with `active: "all"` or a list of players | **Covered** |
| Extra turns, skipped turns, turn stealing | assignable `current`, `on: "turn"` rule, `without(order, p)` | **Covered** |
| Round structure (income, upkeep, clean-up) | ordered phases, `onEnter`, `onExit`, `goto`, `procedures` | **Covered** |
| Interrupt or react during another player's action | `enter` / `leave` response phase with `active` set to the responders; but rules only run after the effect has happened, so the reaction cannot stop or change it | **Awkward** (designer must split the original action into two steps by hand) |
| Stack of responses resolved last-in-first-out | phases stack to depth 8; the pending items would sit in a place as pieces, but nothing runs a piece's own effect (see Gap 2) | **Awkward** |
| Real-time or timed turns, countdowns | none; section 13.6 defers clocks | **Missing** (no server clock, deadline or timeout event) |
| Asynchronous play over days, with turn reminders and skip-on-timeout | none; no timeout event, no notification hook in the contract | **Missing** |

### B. Hidden information and deduction

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Private hand | player zone with `visibility: "owner"` | **Covered** |
| Hand visible to everyone except its owner | zone visibility has only `public`, `owner`, `hidden`, `top`; the workaround is `reveal(piece, opponents(...))` re-applied by a `moved` rule, because moving a piece clears reveals | **Awkward** |
| Secret role or identity | player variable with `visibility: "owner"`, `reveal` | **Covered** |
| Hidden traitor or secret team | owner-visible role variable, assignable `p.team`, `teammates` | **Covered** |
| Secret code with feedback (deduction) | hidden variable (`visibility: "hidden"`) read by a function in an action `effect` | **Covered** |
| Hidden pieces on a shared board | `hide`, `reveal`, `unhide` | **Covered** |
| Hidden movement (secret location) | owner-visible variable holding a space id, `space(board, id)`, `distance` | **Covered** |
| Fog of war (each player sees only part of the board) | spaces are always shared and public; only pieces can be hidden, not terrain, props or the existence of a space | **Missing** (visibility per player on spaces and properties) |
| Private information given by the game ("you learn this") | `log` is public only; an owner-visible variable can act as an inbox but the renderer shows nothing | **Awkward** (needs a private log or notice) |
| Face-down claim then challenge (bluffing) | `hide`, a claim variable, `enter` a challenge phase, `reveal` | **Covered** |
| Private notes and deduction sheets | none | **Missing** (per-player private scratch area) |

### C. Card play

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Trick-taking with following suit | `require` on the led suit, `top`, trump variable, `maxBy`, `current` set to the winner | **Covered** |
| Drafting and passing hands | `simultaneous` phase, `moveAll` between player zones, `next(p)` | **Covered** |
| Deck building | zones, `shuffle`, `moveAll` for reshuffle, `moveTop`, `isEmpty`; the structure is fine, but the many unique card effects are not (see Gap 2) | **Awkward** |
| Bag or pool building and drawing | `shuffle`, `moveTop` from a hidden zone | **Covered** |
| Hand limit and discarding down | `enter` a discard phase, standing `always` rule on `count(me.hand)` | **Covered** |
| Melding sets and runs (choose several cards at once) | actions take 0 to 2 parameters, each one a single candidate; the workaround is a staging zone plus a "confirm meld" action | **Awkward** |
| Shedding (first to empty the hand wins) | standing `always` rule calling `endGame` | **Covered** |
| Climbing (beat the last play with the same number of cards) | rank parameter plus count parameter, compared with `top(table)`; works only because two parameters happen to be enough | **Awkward** |
| A card with its own unique effect text | piece `props` are scalars and lists only; an effect has to be an `if` chain keyed on the card's id inside a function | **Missing** (scripts or rules owned by a piece) |
| Very large card pools (hundreds of distinct cards) | 2,000 pieces, 256 KB definition, `product` sets for regular cards only | **Awkward** (limits, and each distinct card needs its own effect) |
| Cards carrying attachments or counters | `on(piece)`, `create`, `destroy`, `holder` | **Covered** |
| Event or crisis deck where each card does something different | `shuffle`, `top`, then an `if` chain by card id | **Awkward** (same cause as unique effects) |

### D. Placement and movement

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Area control or majority | `count`, `countWhere`, `maxBy` over a space's pieces, `on: "always"` or phase `onEnter` for scoring | **Covered** |
| Worker placement | spaces as stacked zones, `require` on `isEmpty` or a capacity, `moveAll` to recall | **Covered** |
| Tile laying with edge matching | `state` with `rotation`, `go` / `linked`, `moved` rules, `spread` | **Covered** |
| Layout that grows without a fixed edge | boards are limited to 400 spaces and cannot gain spaces during play; the workaround is a very large mostly empty grid | **Awkward** |
| Board assembled at setup or grown in play (random map tiles, explored rooms) | `generate` and hand-written spaces are fixed in the definition; no command makes a space or link | **Missing** (creating spaces and links at setup or in play) |
| Route or connection claiming | `linkPlaces: true`, `linksAt`, `pathCost`, `longestTrail` | **Covered** |
| Network building with cost by distance | `pathCost`, `reachable`, `distance` | **Covered** |
| Connections that come into existence when built | links are fixed; the workaround is to pre-declare every possible link as a place and put a piece on it | **Awkward** |
| Pattern building (match a shape of pieces) | `line`, `ray`, `around`, `spread`; there is no shape-match primitive, so arbitrary patterns need nested `foreach` | **Awkward** |
| Grid movement, orthogonal or diagonal | `grid` generator, `go`, `ray`, `step`, `line` | **Covered** |
| Hex movement | `hex` generator, `linked`, `go` | **Covered** |
| Point-to-point movement | graph `spaces` and `links`, `linked`, `distance` | **Covered** |
| Area movement with movement points and terrain | `pathCost` with a lambda over link or space `props`, `reachable` | **Covered** |
| Jump, capture and multi-step moves | `ray`, `go`, mandatory capture via `require`, repeating action in a `turns` phase | **Covered** |
| Line of sight, range and cover | only `ray` along link kinds and `distance`; no geometry | **Awkward** |
| Free positioning and measuring (no grid) | places are the only positions; no coordinates on pieces, no distance between them | **Missing** (numeric position on a piece, distance function) |
| Pick up and deliver | `on(piece)` for cargo, `move`, `holder` | **Covered** |
| Programming moves (queue instructions, then execute) | ordered list in a zone `on(robot)`, built over several `turns` submissions, executed by `foreach`; a `simultaneous` submission is only one action, so private multi-step planning needs the "owner-visible place plus ready flag" pattern | **Awkward** |

### E. Economy

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Open ascending auction | `turns` phase, `active: "filter(order, p => not p.passed)"`, bid variables, standing rule when one bidder remains | **Covered** |
| Sealed-bid auction (first or second price) | `simultaneous` phase, `afterAll`, `sortBy`, `maxBy` | **Covered** |
| Descending-price auction | needs the price to fall over time; without a clock a player must press "lower" by hand | **Awkward** (needs Gap 3) |
| Auction of bundles of lots | the bid is a subset of items, and a parameter cannot be a subset | **Awkward** (needs Gap 1) |
| Bid or enter an arbitrary amount | `range` is limited to 1,000 values and legal actions to 500 per player; larger or open-ended numbers cannot be enumerated | **Awkward** |
| Market with changing prices (supply and demand) | variables and list variables, `changed` rule, `setAt` | **Covered** |
| Stock or share holding | one variable per company per player must be declared by hand; there are no records or maps, so a dynamic number of companies cannot be modelled | **Awkward** |
| Fixed trade offers (propose, accept or refuse) | propose action, `enter` a response phase with `active` set to the target; one item each way because of the two-parameter limit | **Awkward** |
| Open-ended negotiation, promises, side deals | none; no chat control, no multi-item offer | **Missing** |
| Loans, debt, interest | player variables, `on: "turn"` rule, `compute` | **Covered** |
| Income and upkeep | phase `onEnter` with `foreach` over `players` | **Covered** |
| Engine building (things that compound) | permanent bonuses can only live as variables read through functions; each new kind of bonus must be threaded by hand into every rule it touches | **Awkward** (needs Gap 2) |
| Fractions, ratios and percentages | integers only, floor division; designers must scale by hand | **Awkward** |

### F. Chance

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Dice of any count, sides or custom faces | `random(min, max)`, `at(faces, random(0, n-1))`, `repeat`, `range` | **Covered** |
| Dice pool and dice allocation | dice as pieces with `state` for the face value, `sortBy`, actions that take a piece parameter | **Covered** |
| Push your luck, press tests, bust | variables plus a "stop" action; `random` in `effect` | **Covered** |
| Roll until a condition, exploding dice | there is no `while`; a bounded `foreach` over `range` can approximate it | **Awkward** |

### G. Conflict and interaction

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Take-that targeting an opponent | action parameter `from: "opponents(me)"` | **Covered** |
| Combat by comparing rolled or fixed values | `random`, `sum`, `maxBy`, `move` or `destroy` | **Covered** |
| Voting | `simultaneous` phase with a player parameter, `countWhere`, `maxBy` | **Covered** |
| Alliances and shared victory | assignable `p.team`, `teammates`, `endGame` with a list of winners | **Covered** |
| Team-shared resources | variables are only global or per player; a shared team pool must be kept on one teammate | **Awkward** |
| Eliminated players who stay and watch (or haunt) | `order = without(order, p)` removes them from turns, but there is no spectator or limited-role projection | **Awkward** |
| Defend, block, cancel or replace an event | triggered rules run only after the event; no "before" hook, no way to prevent or replace | **Missing** |

### H. Co-operative, team and campaign play

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Co-op against the game's own rules (scripted threat) | a "threat" phase whose `onEnter` uses `shuffle`, `random`, `create`; `endGame(players)` for a shared win | **Covered** |
| Automated opponent that makes decisions | can be written as a long script with `maxBy` over legal-looking choices; there is no player kind that "takes its own turn", no way to show its reasoning, and the simulator's bots are random | **Awkward** |
| Shared loss, ranks and scores in co-op | `endGame` with an empty list is a draw, and section 10 records a draw for everyone; there is no "everyone lost" outcome | **Awkward** |
| One against many (asymmetric roles) | role variable plus `require` on every action; actions and phases are global, not per role | **Awkward** |
| Semi-co-operative (shared fate, individual score) | `result.score`, `endGame` computed from scores | **Covered** |
| Legacy or campaign carrying state between plays | a room is pinned to one definition snapshot and one state; nothing survives into the next game | **Missing** |
| Scenarios and missions with their own goals | one scenario list in a variable and setup branching in `onEnter`; boards and piece sets cannot differ per scenario | **Awkward** |
| Limited communication rules in co-op | no control over chat or table talk | **Missing** |
| Solo play and bots that fill empty seats | no automaton player; only random bots in `Simulate` | **Missing** |

### I. Real-time and dexterity

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Speed race (first to react wins) | `turns` phase with `active: "all"`; actions applied in arrival order (14.5) | **Covered** |
| Pattern recognition (spot the match) | `parts` on a piece face, tap targets from action candidates, `intersect` | **Covered** |
| Timed rounds, cooldowns, continuous real-time action | none (see A) | **Missing** |
| Reaction time measured in fractions of a second | arrival order is the only measure; network latency makes finer measurement unfair | **Missing** |
| Physical dexterity (flick, stack, balance) | not representable | **Missing** (see section 3) |

### J. Communication and party

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Clue giving from a fixed vocabulary | action parameter `from` a list of allowed clues | **Covered** |
| Clue giving in the player's own words | no text input | **Missing** |
| Drawing and guessing | no drawing input, no stroke data | **Missing** |
| Word games (build, check or guess words) | no text input, no string functions beyond `+` and `str`, no word list to check against | **Missing** |
| Trivia with multiple-choice answers | question pieces with `props`, answers as action candidates | **Covered** |
| Large question banks | 2,000 pieces and 256 KB cap a bank; no way to load content separate from the rules | **Awkward** |
| Judging free-text answers (a judge picks the best) | no text submission, no way to create a piece from submitted text | **Missing** |
| Social deduction with discussion and votes | phases for day and night, `simultaneous` votes, hidden roles; the discussion itself is outside the engine | **Awkward** |
| Table talk and chat during play | not in the contract | **Missing** |

### K. Scoring, ending, powers and setup

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Victory points | player variables with `show: true`, `result.score` | **Covered** |
| Set collection scoring | `distinct`, `countWhere`, `intersect`, final phase `onEnter` | **Covered** |
| Race to a threshold, sudden death | standing `always` rule calling `endGame` | **Covered** |
| Variable goals (objective cards worth different things) | goal pieces with `props` for data, but each goal's test is different logic and cannot live on the goal (Gap 2) | **Awkward** |
| Variable player powers (permanent upgrades, faction abilities) | player variables read by `require` and `compute`; powers that add or alter an action cannot be attached to the player or card | **Awkward** |
| Asymmetric setups (each side starts differently) | `setup` with `if` on a role variable; `perPlayer` component sets are identical for every player | **Awkward** |
| Modular setup and expansions (add content, swap parts) | one fixed definition; no options and no combining of definitions | **Missing** |
| Chain reactions and cascades (clear, fall, refill) | triggered rules on `moved` and standing `always` rules, with the firing limits in 13.5 | **Covered** |

### L. Platform and input mechanics

| Mechanic | Expressed with the current contract | Verdict |
|---|---|---|
| Undo and take-backs | not in the engine; the module contract leaves undo to each game, and a data game has no way to offer it | **Missing** |
| Spectators | `Project` takes a player id; there is no spectator projection | **Missing** |
| Full game history and replay | `log` keeps the last 50 lines; no stored action list exposed | **Missing** |
| Rich card faces (title, cost, icon rows, body text) | `view.card` is a label, colour, image, outline, aspect, rotation and `parts`; no layout of several text fields | **Awkward** |
| Rules help and tutorials inside the game | only the per-phase `prompt`; no rules text, no guided first game | **Missing** |
| Options chosen when the room is created (length, variant, handicap) | room options carry only the definition; none are declared for the host to choose | **Missing** |
| Reconnect, replace or drop a player mid-game | not specified | **Missing** |
| Structured values (records, maps) | values are null, bool, integer, string and list only; vectors of vectors work, keyed lookups do not | **Awkward** |
| Choose any number of items (discard several, select a group) | an action parameter is one candidate; maximum two parameters | **Missing** |
| Arrange items in an order (put these cards in sequence) | no ordered-selection parameter | **Missing** |
| An action with three or more choices (move which piece, along which path, to attack what) | maximum two parameters; the workaround is a chain of actions using pending variables | **Awkward** |
| Rules that modify other rules (all costs reduced, a limit raised) | every rule that could be modified must call the same function that reads the modifiers; nothing collects modifiers automatically | **Awkward** |
| Granting a player a new action mid-game | phases list actions globally; a designer lists the action everywhere and guards it with `require` | **Awkward** |

---

## 2. Gaps that matter

Ranked by how many well-known kinds of game each one blocks. Every fix is a general building block. None is tied to one game or one shape.

### Gap 1. Inputs beyond "pick one or two candidates"

**What is missing.** An action can take at most two parameters, each one chosen from a finite list of candidates (at most 500 legal actions per player). There is no way to choose any number of items, to enter a number from a large range, to put items in order, to type text, or to choose more than two things at once.

**What it blocks.** Melding and set-playing card games, bundle auctions, open numeric bids and estimates, multi-item trade offers, programming-style planning, word games, clue giving in free words, typed trivia answers, judging free answers, any move that needs piece, route and target together.

**Smallest general addition.** Widen the parameter model so a parameter has a **kind**:

- `pick` (today's behaviour);
- `pickMany` with a minimum and maximum count, validated by `require` over the chosen list;
- `number` with minimum and maximum expressions, no enumeration (the legal-action list shows it as an input, not 500 buttons);
- `order` (pick several and arrange them);
- `text` with a maximum length.

Raise the cap on parameters to about six. Add text functions (`length`, `lower`, `contains` on text, `split`) and a way to ship a word list as data for `text` checks. `create` gains the ability to set a text property on a new piece so submitted words can appear on the table.

### Gap 2. Rules that live on pieces, and rules that modify other rules

**What is missing.** A piece has data (`props`, `state`) but no behaviour. The only way to give a thousand different cards different effects is a giant `if` chain keyed on id, which no designer will maintain. Standing modifiers ("while this is in play, costs fall by one") have to be threaded by hand through every rule that might be affected.

**What it blocks.** Deck builders, engine builders, event or crisis decks, objective cards, hero and faction powers, upgrade systems, any card-driven game with unique text, expansions.

**Smallest general addition.**

1. A piece type may declare **named abilities**, each an expression or script with `self` bound (`onPlay`, `onScore`, and any name the designer chooses). A command `run(piece, "name")` and an expression `ask(piece, "name", args)` invoke them.
2. A piece type may declare **rules** that are live only while it is in a named kind of place ("in play"), using the same `on` events as section 13.4, with `self` bound.
3. The definition declares **hooks** (for example "cost"); any piece in play may contribute a modifier expression to a hook; `hook("cost", base, args)` folds them in a defined order. This also answers "rules that change other rules".

Nothing here adds a new engine concept. It is rules (section 13) with an owner.

### Gap 3. Clocks and real time

**What is missing.** No server clock, so no timed turns, timed rounds, cooldowns, descending-price sales, turn timeouts for slow players, or real-time games that are not a pure race.

**What it blocks.** Party and word games with a countdown, speed and reflex games beyond a first-to-react race, descending auctions, any game with a "turn timer" option, asynchronous play (skip or auto-pass after a day), real-time strategy-lite.

**Smallest general addition.** A server-authoritative **timer** value: `startTimer(id, seconds)`, `cancelTimer(id)`, a read-only `remaining(id)` in the projection (the client counts down, the server decides), and a new rule event `on: "timer"` bound to the timer id. Phases gain an optional `timeLimit` with `onTimeout`. For determinism, the server records the timer firing as an event in the action stream, so replays still work. No continuous simulation is needed.

### Gap 4. Variable setup: options, scenarios, expansions and dynamic boards

**What is missing.** A definition is one fixed game. The host cannot choose a length, variant or scenario. Boards cannot be assembled at setup (random map tiles) or grow in play (explored rooms, built roads), and there is no way to combine a base game with an expansion.

**What it blocks.** Scenario and mission games, modular and randomised boards, exploration games, expansions and variant rules, handicaps, house rules.

**Smallest general addition.**

1. A definition can declare **options** (choice, whole number, yes or no) that the host sets when creating the room; they are read-only built-in values (`option("length")`), usable in `setup`, `generate` settings and `require`.
2. Spaces and links become creatable like pieces: `createSpace(board, id, props)`, `createLink(...)`, and `destroySpace`. Setup may call them; so may play.
3. A definition may list **modules** (other definitions or fragments) merged at start, with a validator check for id clashes.

### Gap 5. Interrupts, prevention and replacement

**What is missing.** Rules only react after something has happened. A player cannot cancel, redirect or soften an event before it takes effect, and there is no first-class priority order for competing responses.

**What it blocks.** Counter-play cards, blocking and dodging, damage prevention, shields, "instead" effects, reaction windows with priority, stack-style resolution.

**Smallest general addition.** A **before** event for each existing event kind (`on: "before-moved"`, `"before-changed"`, `"before-acted"`) whose rule may `prevent()` the event or `replace("script")` it, plus a defined order (response phase `active` list order is the priority). This keeps one evaluation cycle: the Check step in 13.5 gains a Before step.

### Gap 6. Structured values

**What is missing.** Values are integers, strings, booleans and lists. There are no records or maps, and variables are only global or per player.

**What it blocks.** Stock and portfolio games, per-resource inventories, per-company or per-region tracks, team pools, any game with "a table of values keyed by something".

**Smallest general addition.** A **map** value (`map`, `get(m, k)`, `put(m, k, v)`, `keys(m)`, `has(m, k)`), allowed in variables, nested to a small depth, and a **team** scope for variables and places (one value shared by all players with the same team value).

### Gap 7. Automated players and solo play

**What is missing.** No player that takes its own turn, so no solo variants, no automated opponent with visible choices, no bot filling an empty seat, and only random bots in simulation.

**What it blocks.** Solo modes, co-op against an automated opponent with rules of its own, tutorials, filling a four-player game with two people, balance testing beyond random play.

**Smallest general addition.** A player **kind** `automaton` declared in the definition: when it is active, the engine runs a designer-written `decide` script or picks the legal action maximising a designer-written scoring expression (`botScore`), with a fixed random source. The same mechanism gives better simulation bots.

### Gap 8. Visibility everywhere, and private messages

**What is missing.** Visibility is a property of zones, variables and individual pieces. It is missing from spaces, from the existence of a place, and from messages. There is no "visible to everyone but the owner", and the log is public only.

**What it blocks.** Fog of war and exploration, hands held facing outward, private messages from the game, per-player maps.

**Smallest general addition.** Add `visibility` to spaces and links, add `others` as a zone and variable visibility value, and add `tell(players, text)` which writes to a per-player private log shown in the projection.

### Gap 9. Session features: undo, spectators, replay, reconnect

**What is missing.** The engine is deterministic and stores a definition, seed and actions, but none of that is used to offer undo, a spectator view, a replay, or seat replacement.

**What it blocks.** Take-backs in casual and teaching games, spectating and streaming, post-game review, resuming after a drop-out.

**Smallest general addition.** Keep the action list with the state. Add a spectator projection (a viewer with no seat sees what a non-player may see). Add an optional per-game `undo` setting (`"none"`, `"own-turn"`, `"by-vote"`) that rebuilds state from a prefix of the action list, refusing to undo past a point where hidden information was revealed. Add `replacePlayer(room, old, new)` at platform level.

### Gap 10. Campaign and legacy state between plays

**What is missing.** Nothing survives between games. A room is pinned to one snapshot and one state.

**What it blocks.** Campaigns, legacy-style games, persistent characters, leagues with carried-over standings.

**Smallest general addition.** A per-**group** persistent record (a small JSON value owned by a group of players or a campaign id) that `endGame` may write (`saveCampaign(record)`) and `setup` may read (`campaign()`), plus permission for a definition to carry versioned changes (a new rule unlocked by a past result). The platform stores it; the engine only reads and writes a value.

### Gap 11. Presentation of rich pieces, and rules text

**What is missing.** A piece face is one label, one colour, one image and parts. There is no multi-field card layout (title, cost, icons, body text), and no place for rules text or a tutorial.

**What it blocks.** Designer-friendly card games with real card text, readable reference cards, teaching.

**Smallest general addition.** A face made of named **fields** (`title`, `cost`, `text`, `icons`) with a fixed set of layout slots the renderer arranges, and a `help` block on the definition (sections of text, shown from the table).

### Gap 12. Scale

**What is missing.** 2,000 pieces, 400 spaces, 512 KB of state and 256 KB of definition. Games with large numbers of identical tokens, large maps, or large content banks cannot fit.

**What it blocks.** Large map games, big question banks, money or token counting by piece, grand-scale games.

**Smallest general addition.** **Bulk pieces**: a place may hold a *count* of a piece type rather than individual pieces (a "pile of 50 coins" is a number per type). Separate large **data tables** (question banks, name lists) from the rules so they do not count against the definition size and are loaded by id.

### Smaller gaps

- **Outcome kinds.** Add `endGame` outcomes beyond a winners list: `everyoneLost`, and ranked placings, so co-op losses are not recorded as draws.
- **Per-role actions.** Allow a phase to list different actions for different players (by an expression), so one-against-many games do not guard every action with `require`.
- **Per-player setup.** Allow `perPlayer` component sets to vary by an expression (faction), so asymmetric setups are data, not an `if` chain.
- **Bounded loops.** A `repeatUntil(max, cond)` statement with a mandatory maximum would make "roll until" and "explode" natural without breaking termination.
- **Fixed-point numbers.** Helpers such as `ratio(a, b, scale)` so percentages do not need hand scaling.
- **Geometry.** Optional integer coordinates on pieces and `distanceBetween(a, b)` for free-position games.
- **Chat rules.** Per-phase chat channels (`all`, `team`, `none`, `fixed phrases`) for co-op and social deduction.
- **Reorder own hand.** An owner-only reorder command for private zones.

---

## 3. Things that will never fit, and that is fine

The platform runs in a browser over the network, with a server that decides. Some tabletop mechanics depend on things that are not there.

- **Physical dexterity.** Flicking, balancing, stacking, building a tower, steady hands. A screen cannot judge them.
- **Precise reaction timing.** Network latency makes millisecond contests unfair. Coarse "first to tap" races work (14.5); a stopwatch-accurate duel does not.
- **Physical props and senses.** Real dice rolled on a table, hidden objects held in a bag, voices, bluffing face to face, smell, touch.
- **Open-ended referee play.** A human referee inventing rulings from nothing. The platform can support a designated judge who picks among submissions (after Gap 1), but not free invention without rules.
- **Heavy simulation.** Physics, real-time strategy with thousands of moving units, and strong game-playing artificial intelligence. Automata (Gap 7) are scripted, not searched.
- **Real money.** Wagering and prizes are out of scope for this platform.
- **Location and camera.** Games that depend on where a player is standing, or on a camera.

None of these is a flaw in the engine. They define where the engine stops.

---

## 4. Recommended additions, in priority order

1. **Richer action inputs** (Gap 1): parameter kinds `pickMany`, `number`, `order`, `text`; up to about six parameters; text functions and word lists.
2. **Rules owned by pieces, with modifier hooks** (Gap 2): named abilities, in-play rules and `hook(...)`.
3. **Server timers** (Gap 3): `startTimer`, `on: "timer"`, phase `timeLimit` and `onTimeout`.
4. **Game options and creatable spaces and links** (Gap 4): host-chosen options, `createSpace` and `createLink`, module merging.
5. **Before-events with `prevent` and `replace`** (Gap 5).
6. **Map values and team-scoped variables** (Gap 6).
7. **Automaton players and better simulation bots** (Gap 7).
8. **Per-viewer visibility on every place, `others` visibility and private notices** (Gap 8).
9. **Session features: action list kept, spectator projection, optional undo, seat replacement** (Gap 9).
10. **Campaign record plus richer outcomes and card-face fields** (Gaps 10 and 11, with the "everyone lost" and placings outcome from the smaller gaps), grouped as one late milestone because each is small once the earlier items exist.

Gap 12 (scale) and the smaller gaps should be picked up opportunistically as the above land, because several of them become simple once structured values, creatable places and piece-owned rules exist.

## 5. Notes for the architect

- Gaps 1, 2 and 5 touch the evaluation cycle in section 13.5 and the action envelope in section 3. They should be designed together, because "what an action takes" and "what can intercept it" share the same Check step.
- Gap 3 is the only addition that needs new server behaviour (a scheduler). The other additions are engine-only, so they can ship earlier.
- Gaps 4 and 10 both write to what a room starts from. Decide early whether options, modules and campaign records are all part of one "start-of-game input" object, so the snapshot rule ("a room is pinned to the exact game") stays simple.
- All of the above keep the six-concept model of section 12. Piece-owned rules are rules with an owner. Timers are an event source. Options are read-only values. Creatable spaces are places. Automata are a kind of player. None of them add a per-game or per-shape feature.
