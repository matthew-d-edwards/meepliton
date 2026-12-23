# Object model review: things, properties, actions, events

**Date:** 2026-12-23 · **Status:** review, nothing built.
**Question:** what is the smallest set of building blocks that could build all our games through the UI alone?
**Builds on:** [engine-building-blocks.md](engine-building-blocks.md) (same nouns, reached from the engine side), [heavy-games-gaps.md](heavy-games-gaps.md), [rules-on-the-thing.md](../ui-plans/rules-on-the-thing.md).
UI paths are under `apps/frontend/src/platform/designer/workshop/` unless they start with `../`.

**How it was measured.** Scripts read 29 definitions: the 20 in `src/Meepliton.Engine/Examples/` and the nine games in `__built__/` (seven other files there are variants, left out). Counts marked **M** are measured. **J** is my judgement from reading the rule text. "20+9" means examples + built games.

**A caution about the nine.** The `__built__` files are written by a test that calls the question code (`builtGames.test.ts`), not saved from a browser. Newcomer walkthroughs of the same games are in `docs/ui-plans/designer-journey-*`.

## 1. The short answer

- The model is four words: **Thing, Property, Action, Event**. Turns, stages, scores, legal moves and winning are all properties, or conditions on properties.
- The engine already works this way. The main hole is that **only the game and players can have worked-out properties**. Pieces and places cannot, so games fall back on named formulas ("functions").
- The Workshop has the right parts (the piece sheet; "Players can… / When…" on each thing), but its easy path is a set of questions shaped by a few known games.
- In the nine built games, questions wrote **15 of 15 actions, 21 of 21 functions and 20 of 25 rules** (M). The other five are four place limits and one turn rule. So nothing yet shows that a newcomer can build an action from the basic parts.
- **None of the 29 games has a card that can be spent as money or used for its effect** (J). We have not tested the owner's own example.

## 2. Inventory

### 2.1 Properties on pieces

Labels (`kind`, `name`, `title`, `art`) are not counted as properties here.

| Measure (M) | Result |
|---|---|
| Piece definitions with 0 / 1 / 2 / 3 / 4 / 5+ properties | 22 / 57 / 12 / 62 / 16 / 8, of 177 |
| Most on one piece | 7 (lemonade-row staff: role, tier, wage, slots, power, works, used) |
| Value types used | Text (24 games), number (14), list (2), yes/no (1). Type names and labels are included in this row |
| Properties that change during play | 14 games (11+3) |
| Games with fixed properties typed in as data | 19 (12+7) |
| Separate piece types where rows in one table would do | dominoes 28, magpie 31, brownout 16, hedgerows 15, ridge-lines 14 goals |

### 2.2 Is a card's difference data or code?

"Code: this card" counts rules that name one item or title. "Code: this category" counts rules that compare a property with a fixed word, such as `kind == "tea"`.

| Game | Data cells | Code: this card | Code: this category |
|---|---|---|---|
| crazy-eights | 104 | 0 | 6 |
| brownout | 66 | 0 | 0 |
| dominoes | 56 | 0 | 0 |
| euchre | 48 | 0 | 5 |
| lemonade-row | 48 | 3 | 10 |
| honeycomb-hollow | 47 | 2 | 0 (12 buildings carry their own powers) |
| ridge-lines | 47 | 0 | 5 |
| hedgerows / magpie / night-market | 45 / 31 / 17 | 0 | 1 / 0 / 4 |
| fenlight | 5 | 10 | 3 |
| Other nine examples | 4 or fewer | 0 | 5 in tidepools, 1 in snakes-and-ladders |
| Built: three card games / market | 156 each / 10 | 0 | 0 |
| Built: other five | 0 or 1 | 0 | 2 each in pawn-dash and trail |

Differences are mostly data. Rules name a single card in only three games. **A table is the right way to enter cards.**

### 2.3 How many ways can one thing be used?

Actions that take the same kind of piece as a choice (J, from the measured parameter lists):

| Uses | Games |
|---|---|
| 6+ | lemonade-row staff (assign, unassign, brew, advertise, hire, train); fenlight goods (7 actions pay with them, plus a swap) |
| 3 | brownout generator (put up for auction, scrap, run) |
| 2 | checkers piece (step, jump); crazy-eights card (play, play as wild); honeycomb-hollow jar (sell, deliver) |
| 2, indirectly | euchre card (play; discard when asked); ridge-lines card (take; spent as payment) |
| 0 or 1 | The other 21 games |

### 2.4 Things

| | Games (M) |
|---|---|
| Pieces | 29 (one inherits its die from the game it extends) |
| Places outside a board: shared / one per player | 28 / 24 |
| Seen by: everyone / nobody / owner only / top piece only | 27 / 16 / 9 / 4 |
| Boards | 15: square grid 6, hand-drawn 5, hex 2, track 2 |
| Links with their own facts or values | 3: brownout, cut-and-carry, ridge-lines |
| Values on a space or link that change | 2: fenlight, cut-and-carry |
| Dice | 6: pig, pig-your-way, snakes-and-ladders and three built |
| Values: on the game / on each player; worked out (`compute`) | 23 / 23; 10 |

### 2.5 Events

| Event in the engine | Games | Note |
|---|---|---|
| `always` + a condition | 27 (41 rules) | "As soon as this is true". By far the most used |
| Stage entered | 7 | |
| Stage resolved (all secret choices are in) | 4 | brownout, cut-and-carry, night-market, ridge-lines |
| Something changed | 3 | checkers, crazy-eights, blackjack |
| Something was chosen (`acted`) | 3 | Built games only |
| Something moved | 2 | snakes-and-ladders, market |
| Not allowed (`check`) | 2 | fields, market: "this place is full" |
| Turn started; time ran out; stage resumed; rules on a piece | 1 each | blackjack; magpie; brownout; honeycomb-hollow |

Most reactions are not events today. They sit inside a long action: 26 games set whose turn it is by hand (67 times).

### 2.6 Player input

| Input | Games |
|---|---|
| Pick one thing | 22; 12 games have an action with two picks |
| Button only | 20 have at least one |
| Drag / click or double-click / key | 6 / 5 / 6 |
| Pick several / a number / an ordered path / amounts of each kind | 2 / 2 / 1 / 1 |
| Everyone acts at once | 5; secret until all are in: 4 |
| Another player answers in the middle of a move | 2: euchre, honeycomb-hollow |
| Acting outside your turn | 2: cut-and-carry, fenlight |

### 2.7 What rules do and what they look at

| Does | Games | Looks at | Games |
|---|---|---|---|
| Write to the log | 29 | Things that match a condition | 28 |
| End the game | 29 | Count | 25 |
| Set a property | 27 | Is there any / are all | 24 / 7 |
| Move | 26 | Top or first / last | 24 / 22 |
| Set whose turn | 26 | Highest or lowest (`max`, `min`) | 15 / 10 |
| Only if | 24 | Total | 14 |
| For each | 22 | Next to, in a direction, connected, distance | 11 |
| Shuffle / random number | 14 / 12 | A connected group, a path or a distance | 7 |
| Go to a stage | 9 | If–else inside a value | 20 |
| Shared routine | 8 | A named formula | 24 |
| Make or remove a piece | 3 | Recursion | 0 (not allowed) |
| Ask another player | 2 | Card powers (`modified`, `ask`) | 1 |

### 2.8 The 190 functions, by purpose

| Purpose (J) | Examples | Built | Games |
|---|---|---|---|
| A fact about a thing ("towns this player has") | 50 | 4 | 16 |
| Where or what is legal | 39 | 4 | 13 |
| Part of a score | 24 | 6 | 12 |
| Words or colours to show | 19 | 0 | 8 |
| Connected group, line or trail | 15 | 0 | 5 |
| Cost or price | 9 | 0 | 4 |
| Fixed list or number | 7 | 0 | 6 |
| Who wins | 0 | 7 | 7 |
| Lookup table | 4 | 0 | 4 |
| Turn order | 2 | 0 | 2 |
| **Total** | **169** | **21** | |

## 3. The model

### 3.1 One page

> **Thing.** The game, a player, a piece, a place. A place holds pieces. A board is places joined to their neighbours. A card, die or token is just a piece.
>
> **Property.** A named value on a thing. A thing can have as many as you like.
> - It is a **number, yes/no, choice, text or another thing**, and it can hold **several** values.
> - It is **fixed** (typed in a table, one row per card), **changing**, or **worked out** (a count, total, highest or test of other properties).
>
> **Action.** Something a player can do with a thing. A thing can have as many as you like.
> - **Who** may do it, **when** it is allowed, and **what happens**.
> - It may need a second thing: "play this card *onto* a space", "buy *with* these cards".
>
> **Event.** *When* something becomes true, moves, changes, starts or ends: **what happens**.
>
> **What happens** is a list: **Move, Set, Shuffle or roll, End the game**. Each line can have an "only if" and can apply to every thing that matches.

Nothing else is needed for the basics. Turn, stage and winner are not new words:

- **Whose turn** and **stage** are changing properties of the game. "Next player" and "go to stage" are Set.
- **A legal move** is the "when it is allowed" of an action, asked about each candidate.
- **A score** is a property of a player. **Winning** is an event that ends the game.
- **Making or removing a piece** is Move, from or to the box.
- **The log** is written by the game itself, from each line that runs.

### 3.2 What each part covers

| Part | Games | Engine today |
|---|---|---|
| Thing: piece / place / board | 29 / 29 / 15 | `components`, `zones`, `boards` |
| Property: fixed on a piece | 19 | `props`, `product`, `items` |
| Property: changing | 29 (J, counting turn) | `vars` on the game, players, pieces, places, links |
| Property: worked out | 24 | `compute` (game and players only); everything else is `functions` |
| Action | 29 | `actions`: `params`, `require`, `effect` |
| Action with a second thing | 12 | A second entry in `params` |
| Event: becomes true | 27 | `always` |
| Event: a stage or turn starts or ends | 9 | Stage rules, `turn` |
| Event: changes / moves | 3 / 2 | `changed`, `moved` |
| What happens: Move / Set / Shuffle or roll / End | 26 / 27 / 22 / 29 | Commands |

### 3.3 Where the 169 example functions go (J)

| Becomes | Count | Share |
|---|---|---|
| A worked-out property of one thing (player 47, game 14, piece 11, place 11) | 83 | 49% |
| A worked-out property with **one value per player** ("does this player touch this corner?") | 34 | 20% |
| How a thing looks (its name, symbol, colour) | 19 | 11% |
| A small table (4) or a choice list (4) | 8 | 5% |
| Turn order | 2 | 1% |
| A property that depends on some other second thing | 11 | 7% |
| Depends on three things, or on a list handed to it | 12 | 7% |

Many of the 39 "legal" functions would not need a name at all: they become the condition on the action. The last two rows are the true hard part. Seven of the 12 are about lines and groups, so built-in "in a line with" and "connected to" words should remove most of them.

### 3.4 What the model needs that the engine lacks

| Need | Today | Size |
|---|---|---|
| Worked-out properties on pieces, places and links | An error (§33.1): only the game and players | Medium |
| One value per player on a place or piece | A function with two inputs | Medium. Could compile to a function |
| A type and allowed values for fixed properties | Not declared (§21.4), so menus must guess from the data | Small |
| A small lookup table | A list inside a formula | Small |

### 3.5 Left out on purpose

Each stays in the engine and can be added later without changing the four words.

| Left out | Games | Which |
|---|---|---|
| Secret choices, shown when all are in | 4 | brownout, cut-and-carry, night-market, ridge-lines |
| Asking another player in the middle of a move | 2 | euchre, honeycomb-hollow. Often a short stage does the same job |
| Acting outside your turn | 2 | cut-and-carry, fenlight |
| Picking several things / typing a number | 2 / 2 | brownout, honeycomb-hollow / cut-and-carry, honeycomb-hollow |
| Paying with a mix of kinds | 1 | fenlight |
| Tracing a route | 1 | cut-and-carry |
| Cards that bend a rule ("costs 1 less") | 1 | honeycomb-hollow |
| Table options / extending another game | 2 / 1 | fenlight, pig-your-way / pig-coin-rush |
| Teams, clock, a stage inside a stage | 1 each | euchre, magpie, brownout |

**Fit (J):** the basics alone cover 19 of 29 games: all nine built ones, plus checkers, crazy-eights, dominoes, four-in-a-row, hedgerows, lemonade-row, pig, reversi, snakes-and-ladders and tidepools. "Fit" means nothing outside the model is needed; it does not mean easy.

**Watch this one:** the owner's "cards as money" example needs *picking several things*, which only two of our games use. I would put it first on the list to add. Section 6.1 shows a way round it.

## 4. The model against today's UI

### 4.1 Part by part

(a) through a question · (b) through the ordinary editors · (c) not at all

| Part | Today | Where |
|---|---|---|
| Make a piece, place or board | a, b | `MakePrompt.tsx`, `drawer/` |
| Fixed properties in a table, own columns, several values in a cell | b | `sheet/PieceSheet.tsx`, `sheet/sheetModel.ts` |
| Changing properties | a, b | `../tabs/ValueList.tsx`, `drawer/ValueDetails.tsx` |
| Worked out, on the game or a player | b: count or total by menu, the rest in a formula box | `total.ts`, `../tabs/ValueList.tsx` |
| Worked out, on a piece or place | **c** | The engine refuses it. The way round is a "calculation" (`rules/RuleCards.tsx`) |
| Action on a thing | a, b | `drawer/ThingRules.tsx` "Players can…", `rules/MoveCard.tsx` |
| When it is allowed | b | "Only if" in `rules/MoveCard.tsx`, `sentence/Steps.tsx` |
| Second thing, several things, amounts | b | `../tabs/ParamEditor.tsx` (`amounts` is offered now; heavy-games-gaps.md says it is not) |
| Event, and what happens | b | `rules/events.ts`, `drawer/ThingRules.tsx` "When…", `sentence/Steps.tsx`, `sentence/Formula.tsx` |
| Neighbours, lines, groups | b in part | `sentence/patterns.ts` (17 fixed patterns) |
| Who wins | a, b | `blocks/mech/winner.ts`, `sentence/Steps.tsx` |

**Most of the model is already reachable.** What is missing is one front door to it, and worked-out properties on every thing.

### 4.2 How much of each example can be built today?

Every action, rule and function of the 20 examples was drawn with the Workshop's own editor code.

- **Opens** (M): the whole thing shows as menus, with no "Read only" or "kept as it is" part. This is the ceiling: it shows a rule can be *edited*, not that anyone could *make* it.
- **Short** (M; the cut-off is mine): it opens and needs 15 menus or fewer, log lines left out. This is my honest stand-in for "a designer could build this".

Not covered: limits and amounts on picks, looks, card powers, routines.

| Game | Parts | Opens | Short | What blocks it most (J) |
|---|---|---|---|---|
| checkers | 14 | 100% | 71% | Jump chains; "can this piece jump?" is a fact about a piece |
| reversi | 13 | 100% | 69% | Runs of pieces in a line, four functions deep |
| hedgerows | 17 | 88% | 59% | Connected areas; tokens standing on tiles |
| brownout | 35 | 100% | 54% | Auction flow; cheapest route; stages inside stages |
| crazy-eights | 12 | 100% | 50% | "Can this card be played?" is a fact about a card |
| night-market | 18 | 94% | 50% | 13 scoring formulas; secret choice |
| ridge-lines | 24 | 79% | 50% | Which routes a hand can pay for |
| magpie | 4 | 75% | 50% | The symbol two cards share; no turns |
| dominoes | 11 | 82% | 45% | Which end a tile fits; turning a tile |
| honeycomb-hollow | 22 | 59% | 45% | Card powers; several picks; long actions |
| cut-and-carry | 22 | 73% | 41% | Traced route; tolls; loans |
| fenlight | 47 | 70% | 34% | Paying with a mix; trade offers; corner and side tests |
| tidepools | 16 | 50% | 31% | Neighbour scoring; colony size |
| four-in-a-row | 8 | 62% | 25% | Dropping to the lowest space; four in a line |
| lemonade-row | 25 | 56% | 20% | Staff under managers; very long resolve steps |
| euchre | 16 | 62% | 19% | One action does the trick, hand and score |
| pig | 3 | 100% | 0% | Three medium-long rules |
| pig-your-way | 5 | 100% | 0% | The same, times options |
| pig-coin-rush | 2 | 0% | 0% | Changes another game |
| snakes-and-ladders | 3 | 33% | 0% | Roll, move and bounce in one action |
| **All** | **317** | **77%** | **42%** | |

**Read the zeros with care.** They mean "written as a few long actions". A newcomer agent built a dice game much like pig in about 50 clicks and typed fields, through questions (`designer-journey-dice-run-2.md`). Splitting long actions into action + events would raise Short in every game.

By type: functions open 131 of 169 (middle size 10 menus), actions 67 of 90 (24 menus), rules 47 of 58 (21 menus). Size is a bigger problem than missing features.

## 5. Today's blocks and questions

### 5.1 Block kinds (20)

**i** = genuine basic part · **ii** = shortcut for plain lines · **iii** = belongs to one family of games

| Block | | The same thing in plain lines |
|---|---|---|
| `move` | i | An action on a piece. The board painter for steps, slides and jumps is worth keeping |
| `press` | i | An action on a die or a button |
| `place` | ii | When the game starts: move each player's pieces to a space |
| `end.empty` | ii | When a place has 0 pieces: end the game |
| `end.reach`, `end.turns` | ii | When a player's Score is 50 or more, or Turns taken reaches 10: end the game |
| `end.all`, `end.line` | ii | When all of a player's pieces are on Finish, or a piece is in a line of 4 of its owner's: end the game |
| `end.nobody`, `end.full` | ii | When no player can do anything, or no space on Board is empty: end the game |
| `round` | ii | When every player's Hand is empty: move…, set Round to +1 |
| `win` | ii | End the game: the player with the highest Score wins |
| `verb.promote` | ii | When a piece arrives on the far row: set its King to yes |
| `mech.reveal` | ii | An action in a stage where everyone acts, then an event when all have chosen |
| `mech.turns` | ii | After an action: set whose turn to the next player |
| `mech.bid` | ii | An action with a number: set your Bid |
| `end.finished` | iii | When every player's Done is yes: end the game |
| `mech.over` | iii | When Total goes over 21: set Done to yes |
| `mech.keep` | iii | While Total is under 17: move the top card to the dealer |
| `mech.fill` | iii | When every player has played a card: the highest takes them |

Every (iii) block can also be said in plain lines. What makes it (iii) is that its words and defaults come from one kind of game.

**How much is it?** `blocks/mech/` is 1,796 lines (M): (i) 755, 42%; (ii) 654, 36%; (iii) 184, 10%; shared plumbing 203, 11%.
`end.finished` sits in `end.ts`, so its lines count under (ii). The rest of `blocks/` (1,832 lines) mostly tracks which rules a block owns. If blocks write plain lines and then let go, much of that can go too (J).

**On "is the engine becoming a blackjack engine?"** The engine, no: its rule language is general, and it runs 20 varied games. The Workshop's easy path, partly yes: the card preset fills in a limit of 21 and a stopping total of 17, and three block kinds exist for draw-to-a-total games.

### 5.2 Questions: could the designer just do it on the thing?

Step counts are J, for the model in section 3.

| Question | Steps: question / on the thing | Verdict |
|---|---|---|
| New place, piece, die, value, track or grid (`MakePrompt.tsx`) | 1 / 1–2 | **Drop.** The answers are the thing's own properties |
| New deck: card values, limit 21, stop 17 (`makeModel.ts`) | 1 / 2 | **Drop.** Open the empty table. Keep "fill with a standard deck" as one item inside it |
| Add a move (`OfferPrompt.tsx`) | 1 / 2–3 | **Drop.** This is the one that steers most: it also adds a stop button, a limit, a skip rule and a total |
| Deal to a hand (`AfterAll.tsx`, deal) | 1 / 1 | **Drop.** "When the game starts: move 5 cards" |
| Does the dealer play by itself? (`AfterAll.tsx`) · When everyone has played one card… (`FillAsk.tsx`) | 1 / 2–3 | **Drop.** Each belongs to one family of games |
| Who wins? (`AfterAll.tsx`, wins) | 1 / 1–2 | **Drop** as a question. It is the "who" on End the game |
| The pile ran out: what now? (`AfterAll.tsx`) | 1 / 1–2 | **Change to a plain warning** that links to the place. Don't offer answers |
| Nobody can move (`stuckCheck.ts`) | – | **Keep the check**, as a warning. It finds real dead ends |
| Questions put to players in play (`PromptCards.tsx`) | – | Not a builder question. Rare: see 3.5 |

**Recommendation: drop them all as the way in.** Dropping costs about one to two extra steps each and removes the steering. The checks behind them are worth keeping.

## 6. Worked builds in the model

**★** marks a step that needs something the basic page (3.1) leaves out, or that the engine cannot do yet. These builds were written on paper, not run.

### 6.1 A made-up card game: cards as money or as effects

*Two to four players run a harbour. Each card has a cost, a money value and an effect. Discard it for its money, or play it for its effect. Money buys more cards. First to 20 points wins.*

1. **Things and properties.** Add a piece type: **Card**.
2. Give it properties: **Cost** (number), **Money** (number), **Effect** (choice: Draw, Points, Take coins), **Amount** (number), **Text** (text).
3. Fill in the table, one row per card:

| Name | Copies | Cost | Money | Effect | Amount | Text |
|---|---|---|---|---|---|---|
| Rope maker | 6 | 1 | 1 | Draw | 2 | Draw 2 cards |
| Lamp oil | 6 | 2 | 2 | Points | 1 | Gain 1 point |
| Night ferry | 4 | 3 | 1 | Take coins | 2 | Each rival loses 2 coins |
| Harbour bell | 3 | 5 | 3 | Points | 4 | Gain 4 points |

4. Add places: **Deck** (nobody sees it), **Shop** (everyone, fits 4), **Discard** (everyone), **Hand** (one each, only its owner sees it).
5. Give each player **Coins** and **Points** (numbers, start at 0). Give the game **Plays left** (number).
6. **Events.** When the game starts: shuffle Deck; move 5 cards to each Hand; move 4 cards to Shop.
7. When a turn starts: set Plays left to 2; set the player's Coins to 0.
8. When Shop has fewer than 4 cards: move the top card of Deck to Shop.
9. When Deck is empty: move all of Discard to Deck; shuffle it.
10. **Actions on Card.** **Use as money.** Allowed: it is in your Hand, Plays left is over 0. Happens: your Coins + its Money; Plays left − 1; move it to Discard.
11. **Play for its effect.** Allowed: the same. Happens:
    - only if Effect is Draw: move Amount cards from Deck to your Hand
    - only if Effect is Points: your Points + Amount
    - only if Effect is Take coins: every other player's Coins − Amount, not below 0
    - Plays left − 1; move it to Discard
12. **Buy.** Allowed: it is in Shop, its Cost is no more than your Coins. Happens: your Coins − its Cost; move it to your Hand.
13. **Finish.** Action on the game, **End turn**: set whose turn to the next player.
14. When a player's Points are 20 or more: end the game; that player wins.

**14 steps, 0 ★.** Three things to notice:

- A new card is a new row. A new *kind* of effect is one more choice and one more "only if" line. No card is ever named in a rule.
- Coins as a running total avoids "pick several cards to pay". Paying straight from the hand would be ★ (pick several).
- As written, Take coins does little, because rivals' Coins go back to 0 on their turn. The designer would find that by playing, and fix it by deleting one line in step 7. Balance is theirs to decide.

### 6.2 euchre (partnership trick-taking with a bid for trump)

1. **Things and properties.** Card, with **Suit** (choice) and **Rank** (choice, in order). Fill the 24-row table.
2. Places: Deck, Turned card, Buried, Hand (one each), Played (one each).
3. Game properties: **Trump**, **Turned suit**, **Led suit** (choices, may be empty), **Dealer**, **Maker** (players).
4. Player properties: **Side** (1 or 2, by seat), **Tricks**, **Points**. Sides stand in for teams. ★ if the game should show and score teams as one.
5. A small table: each suit's **partner suit**. ★ (small table)
6. Card, worked out: **Acts as suit** = Trump if it is the jack of Trump's partner suit, otherwise Suit. ★ (worked out on a piece: the engine cannot)
7. Card, worked out: **Power** = 100 for the jack of Trump, 99 for the other jack, 50 + rank for Trump, rank if it follows Led suit, otherwise −1. ★ (same)
8. **Stages and dealing.** Stages: Deal, First bid, Second bid, Dealer discards, Play.
9. When the game starts: set Dealer to a random player.
10. When Deal starts: gather and shuffle; move 5 to each Hand and 1 to Turned card; clear Trump, Maker, Led suit and Tricks; set Turned suit; go to First bid.
11. When a bid stage or Play starts: set whose turn to the player after Dealer.
12. **Bidding.** Action **Order it up** (First bid): Trump = Turned suit; Maker = you; move Turned card to the Dealer's Hand; go to Dealer discards.
13. When Dealer discards starts: set whose turn to Dealer.
14. Action **Discard** on Card (Dealer discards): move it to Buried; go to Play.
15. Action **Name trump** (Second bid), with a suit that is not Turned suit: set Trump and Maker; go to Play.
16. Action **Pass**: if you are not Dealer, next player; if you are, go to Second bid, or make the next player Dealer and go to Deal.
17. **Play.** Action **Play** on Card. Allowed: Led suit is empty, or it acts as Led suit, or nothing in your Hand does. Happens: move it to Played; if Led suit is empty, set it; next player.
18. When all four have played: the player with the highest Power gets +1 Tricks and the turn; move all Played to Buried; clear Led suit.
19. Game, worked out: **Maker side's tricks** = total Tricks of players whose Side is the Maker's.
20. When all Hands are empty in Play: the maker's side gets 1 (3 or 4 tricks) or 2 (5 tricks), otherwise the other side gets 2; next Dealer; go to Deal.
21. When a player's Points are 10 or more: end the game; everyone with 10 or more wins.

**21 steps, 4 ★** (4, 5, 6, 7). Today it is 4 actions, 5 rules and 7 functions. The one long "play a card" action becomes steps 17, 18 and 20. Order matters: 18 must finish before 20 is checked.

### 6.3 fenlight (hex settling and trading): the heaviest, 21 actions and 25 functions

1. **Setup.** Hex board with corners and sides as places. Each hex: **Good** (choice), **Number**. Each shore corner: **Jetty** (choice).
2. Five goods as pieces with **Good**; a Bank; a Hand for each player.
3. Hut, Hall and Plank pieces with **Worth** (1, 2, 0); a supply of each per player. A Heron.
4. Charm cards with **Effect** (choice) and **Fresh** (yes/no); a Charm deck, and a Charms place per player.
5. A price table: what a plank, hut, hall and charm cost in each good. ★ (small table)
6. Game properties: **Roll**, **High tide**, **Charm played**, the **Longest trail** and **Most kinds** holders, and **Goal**, chosen when a table is made. ★ (table options)
7. Player properties: **Owes**, **Free planks**.
8. **Worked out.** Corner, per player: **Reaches** = one of that player's planks touches it. ★ (value per player)
9. Corner: **Open** = empty, and every corner beside it is empty. ★ (worked out on a place)
10. Side, per player: **Can take a plank** = empty, and touches that player's plank or building. ★ (value per player)
11. Hex, per player: **Yield** = total Worth of their buildings on its corners, doubled on a shore hex at high tide, 0 at low tide. ★ (value per player)
12. Player: **Swap rate** for each good (4, 3 or 2). ★ (depends on a second thing)
13. Player: **Visible points**, **Total**, **Kinds touched**, **Trail length**. ★ (longest trail needs a built-in word)
14. **Stages.** Found a hut, Found a plank, Roll, Give back, Move heron, Steal, Main, Free planks.
15. Turn order in the founding stages goes up, then back down. ★ (turn order)
16. When a founding plank is placed: the second one gives its hut's first goods; go to the next founder, or to Roll after two goes each.
17. **Actions.** Found a hut on an Open corner; Found a plank on a side beside it.
18. Roll: set Roll and High tide. On a double, set Owes to half of each hand over 8, then go to Give back or Move heron. Otherwise hand out goods and go to Main.
19. Hand out goods: for each hex with that Number and no Heron, move its Yield in its Good from Bank to each player, as far as Bank can pay.
20. Give back: choose Owes goods. Everyone who owes may act. ★ (mix of kinds)
21. Move heron to an empty hex and swap the two hexes' Numbers; Steal a random good from a player with a building there.
22. Build a plank, hut or hall, and Buy a charm: allowed if you can pay; the goods go to Bank. ★ (mix of kinds)
23. Swap with the bank at your Swap rate.
24. Play a charm: one action on Charm, with an "only if" line for each Effect. This replaces four actions.
25. One charm also asks which goods to take. ★ (mix of kinds)
26. Free planks: place one, or stop.
27. Offer a trade: goods to give and goods to want. ★ (mix of kinds, remembered on the player)
28. Take an offer, by any player; Withdraw. ★ (acting outside your turn)
29. End turn: clear Fresh, Charm played and offers; next player; go to Roll.
30. **Awards and winning.** When a player's Trail length is 5 or more and beats the holder's: they become the holder. The same for Kinds touched, from 4.
31. When the current player's Total reaches Goal: end the game; they win.

**31 steps, 14 ★.** Six (8 to 13) are about worked-out properties. Four (20, 22, 25, 27) are paying or trading with a mix of kinds. The steps stay readable, but several hold two to four actions, so the true amount of work is larger than 31 suggests.

## 7. Recommendation

### 7.1 The mental model, on one screen

```
Everything is a THING: the game, players, pieces, places.
Things have PROPERTIES: numbers, yes/no, choices, text, other things.
   Fixed (in a table), changing, or worked out.
Things have ACTIONS: what players can do with them.
   Who, when allowed, what happens.
Things have EVENTS: when this is true, that happens.
"What happens" is: move, set, shuffle or roll, end the game.
```

### 7.2 What to do, in order

| # | | What | Rough size (J) |
|---|---|---|---|
| 1 | Prove | Build 6.1 in today's Workshop with every question closed. Write down each place it stops | Small. Do it before anything else |
| 2 | Keep | The engine and rule language; the piece table (`sheet/`); "Players can… / When…" (`drawer/ThingRules.tsx`); the step editor's menus; Try it; the stuck check | – |
| 3 | Rework | One properties list, the same on every thing: name, type, fixed / changing / worked out | Medium |
| 4 | Rework | Engine: worked-out properties on pieces and places, then one value per player | Medium, engine and UI |
| 5 | Rework | Actions as a list on the thing, each with who / when allowed / what happens. Several per thing is normal | Medium; most parts exist |
| 6 | Delete | The questions in 5.2, the 21 / 17 presets, and `mech.keep`, `mech.over`, `mech.fill`, `end.finished` | Medium. The nine built games and their tests must be redone |
| 7 | Rework | The (ii) blocks become ready-made lines: they add visible lines and then own nothing | Medium to large; removes much of `blocks/` |
| 8 | Add | Picking several things to pay with; then "in a line" and "connected" as ordinary words | Medium |
| 9 | Prove | Rebuild from Blank: 6.1, then checkers, then euchre, with a newcomer each time | – |

Nothing is deployed, so none of this needs old games to keep working.

### 7.3 The five riskiest questions for the owner

1. **How does someone write a worked-out property without typing a formula?** 83 functions fit "one property of one thing", but many are more than a count or a total. A handful of shapes (count, total, highest, yes if…, table) might cover most. That is untested.
2. **How is "allowed" described for spaces?** In words ("empty and next to one of yours"), painted on a small board, or both? The painter handles steps and jumps, not "touches my road".
3. **When one card has several uses, how does a player say which one they mean?** Engine and model allow it. What a click or drag should do is open.
4. **Without questions, does a blank thing leave a newcomer stuck?** Recent walkthroughs succeeded *with* questions. Dropping them is right for generality, and it is the change most likely to make first use harder.
5. **How far must "UI only" reach?** The basics fit 19 of 29 games. Is that enough for a first version, or must the heaviest game be buildable?

### 7.4 What not to do

- Don't add another block or question to get one more game through.
- Don't copy a full game-studio tool: no scripts, layers, animation timelines or free movement.
- Don't assume a deck, suits, ranks, a dealer, a hand or a turn in any starting screen.
- Don't add the section 3.5 items before the basics are proven.
- Don't count "the editor can show it" as "a designer can build it". That is the gap between 77% and 42%.
- Don't use the nine built games as proof of the new model. Questions made them.
