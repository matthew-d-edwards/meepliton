# Rules menu audit: where every dropdown entry comes from

> **History.** It names files that no longer exist (`blocks/CanDo.tsx`, `sentence/defaults.ts`, `drawer/whenModel.ts`). The code is the source of truth.

Date 2026-12-21. Live app (localhost, account rick), one scratch game made from **New game → Blank**. Every menu was opened in the blank game, then again after each of: a deck with a number column (Deck → Presets "Numbers 1 to 10"), an 8×8 grid board, a player value (Score), a second player value (Coins) and a game value (Pot), Dice, a second stage. Then a Hand, a Pile and per-player Tokens were added for the six sentences. Code read to confirm: `sentence/defaults.ts`, `sentence/slotTypes.ts`, `sentence/env.ts`, `sentence/patterns.ts`, `rules/events.ts`, `rules/RuleUnit.tsx`, `rules/addWhen.ts`, `drawer/RulesAdd.tsx`, `drawer/whenModel.ts`, `blocks/GameEnd.tsx`, `blocks/CanDo.tsx`, `blocks/mech/*`, `ActionMenu.tsx`. Screenshots: [rules-menu-audit/](rules-menu-audit/).

Class key: **a** made by the designer and says so · **b** made by the designer, link not visible · **c** built-in, clear · **d** built-in, unclear · **e** offered but cannot work in this game (dead) · **f** needed for a simple game, missing or hidden.

## 1. The finding in one paragraph

The game already has an object model, but only on the **Board & pieces** side panel: select a piece set and its **Can do** tab offers Move / Play / Draw, and its **When** row offers Played / Play only if / Arrives / Leaves / Changes ([07](rules-menu-audit/07-hand-object-can-do-and-when.png)). A value offers Reaches / Changes. The **Rules** menus ignore that model. "Add step", "Add condition" and "When" are fixed lists of verbs in `defaults.ts` and `events.ts`. They are the same in setup, a move, a When rule and a stage rule, and they are filled by guessing "the first shared place", "the first value" and "the first pick". So the designer sees verbs with no object ("Add to a value", "Shuffle a place"), objects they never made ("Choice", "the roll", "p"), and objects they made that do nothing (the Die). Four separate systems make rules: the step menu, Mechanics, Can do, and the Game end tiles. Each one has its own words.

## 2. Menus, entry by entry

### 2.1 Rules header "Add ▾" (`drawer/RulesAdd.tsx`)

| Entry | From | Class | Problem | Fix |
|---|---|---|---|---|
| When… | fixed | d / e | Always makes "When a piece moves" (`addWhen.ts` `whenId`), even with no pieces. The title is the id and never follows the event: a turn rule keeps the title "When a piece arrives" | Open the object-first When menu (§6 fix 2). Make the title from the event, and remake it whenever the event changes |
| Move | fixed | c | Always "New action". Five moves with the same name appeared in "Which move" | Name the move from its first step ("Draw", "Play Piece") |
| Step | fixed | d | Makes a **stage**. "Add step" everywhere else makes a statement | Rename to "Stage" |
| Question / Value / Calculation | fixed | c | Value has both "Name" (id) and "Label" ([08](rules-menu-audit/08-value-object-name-and-label.png)) | One name field |
| Mechanic | fixed | c | The same as the stage's "Mechanic" button. A parallel system to the step menu | Keep in one place (§6 fix 9) |

### 2.2 "Add step", top level (`defaults.ts` `stepStartersRaw`), the same in setup, move, When rule and stage rule ([01](rules-menu-audit/01-blank-add-step-menu.png))

| Entry | From | Class | Problem | Fix |
|---|---|---|---|---|
| Move… › | fixed | d | A verb with no object. Its children change wording as things are added | Becomes the actions of each place or piece (§5) |
| Change a value… › | fixed | d | Does not list the values. Picks the first one and the designer changes the chip | One row per value: "Score › add / take away / set" |
| Pass the turn to the next player | fixed | c / e | Offered in Game start setup, where no turn exists yet | Hide in setup. Put it under Players |
| Do something only if… / Do one thing if…, otherwise another | fixed | c | Starts as "1 is 1" when nothing exists ([04](rules-menu-audit/04-blank-steps-as-built.png)). "Only if" and "then:" are set in a code font | Merge into one "If…" whose "otherwise" is added later. Start empty |
| Repeat… › | fixed | d | "For each player [p] in [all players]:" shows the variable name as an edit box | Hide the name and say "each player" |
| Dice and notes… › | fixed | d | Groups three unrelated steps | Roll goes under the Die, Remember goes under Values, Log goes under Game |
| Game and stages… › | fixed | c | "End the game;" ends in a semicolon. "Go to another stage" is offered with one stage and then loops Play into itself ("Play ↵ again") | Hide "Go to" until a second stage exists |
| Ask a question… › | fixed | e | Disabled, with the hint "Add one from the Add tab". There is no Add tab | Only list it when a question exists. Otherwise one row "New question…" |

### 2.3 "Move…" submenu: what was listed at each point

| Entry (exact words) | Blank | After deck | After dice | After hand + pile | From | Class | Problem |
|---|---|---|---|---|---|---|---|
| Play a piece to a place / Play Choice to Draw pile / Play Piece to Pile | fix "New pile" | "Play **Choice** to Draw pile" | — | "Play Piece to Pile" | `handed` = first pick; `to` = first other shared place | b / e | Before the hand existed the pick "Choice" came from nowhere and played back into the deck it is in |
| Gather a place into another / Gather Pile into Draw pile | fix | generic | — | names | first two shared places | b | Guesses which places |
| Put the piece on a space / Put a piece on a space | "Needs a board" | — | — | enabled | boards ≥1 | **e** | Makes "Move Piece to [Choose]". The "to" menu has **no spaces** ([14](rules-menu-audit/14-s5-move-to-has-no-spaces.png)). It works only after a space pick is made by hand |
| Lay out pieces from a pile / Lay out 3 from Draw pile to Pile | — | "Lay out cards…" | "…pieces…" | names | stock + first other | b | Noun flips from card to piece when Dice are added |
| You draw / Next player draws / Next player draws 2 from Draw pile | missing | missing | missing | shown | stock + first player place | a | Good. It is missing until a hand exists, with no hint |
| Deal to each player / Deal 5 from Draw pile to each Hand | fix "New hand" | — | — | names | stock + hand | a | OK |
| Shuffle a place / Shuffle Draw pile | — | names | — | — | first place | b | Only the first place is offered |
| Remove the piece / Remove Choice / Remove a piece | — | — | — | — | first pick | b / e | Disabled in setup ("Needs a pick") with no way out |
| Move to a place | always | — | — | — | fallback | d | The only general move. Its "to" slot never lists spaces |

### 2.4 "Add condition" (`defaults.ts` `conditionStartersRaw`, cap 8 then "More…") ([02](rules-menu-audit/02-blank-condition-menu.png))

| Entry | Appears when | Class | Problem | Fix |
|---|---|---|---|---|
| Any of a list… / Every one of a list… / None of a list… | always (list = players) | d | The only entries in a blank game. They are abstract | Move to the end under "Work out" |
| Choice's value is… | a pick and a column exist | b | "Choice" is an unnamed pick with no source | Name picks from their source. Hide a pick that has no source |
| Choice's value is the same as Draw pile's top card | pick + column + a place | b / f | Always the **stock** place (`somePlace`), never the move's destination. It cannot be changed to "Pile" afterwards (§4, sentence 2) | One row per place: "… same as top of ⟨place⟩" |
| Draw pile is empty / is not empty | a place exists | a | Only the first place is offered | One row per place, under that place |
| Your score is at least… | a number value exists | a / **b** | In When rules the node is rebound to `current` but the label still says "Your" (`rebindStarters` only relabels draw entries) | Relabel too ("The current player's score") |
| Choice's kind is… | after Dice | e | `kind` is a hidden column the Dice/Tokens buttons add | Do not offer columns the designer did not make |
| Any player has an empty Hand | a player place exists | a | OK | — |
| Board is full | a board exists | a | Offered with no pieces able to go on spaces | Only when a piece can be put on a space |
| Any player has 3 in a line on Board | board + per-player pieces | a | Good. There is no "you have 3 in a line" (the `line` pattern exists but has no menu entry) | Add "⟨player⟩ has N in a line" under the player |
| ⟨Space⟩ is empty / has a piece / has one of yours | only with a space pick | f | Not offered for "a space" in general, so "only on an empty space" is hard to find | Under each space pick and space subject (it already exists) |

### 2.5 Slot menus (`slotTypes.ts` `slotItems` = BUILDERS + `thingEntries` + `calcEntries` + `newEntries`, cut to `MENU_CAP` = 12)

| Slot | Entries seen (headings in bold) | Class | Problem | Fix |
|---|---|---|---|---|
| Pick "From" (blank) ([03](rules-menu-audit/03-blank-pick-from-menu.png)) | **Players** all players, the other players, the players in turn order · **Type in** a list… · **Work out** only those that…, sorted by a value…, a value for each one…, the first few…, all but the first few…, in the opposite order…, the spaces in a line from… · **New** New place… | d / e | Players come first. "all players" and "the players in turn order" look the same. "the spaces in a line from…" is offered with no board | List the game's objects first (Places, Board spaces, Players). Hide board patterns when there is no board |
| Pick "From" (later) | adds **Places** Draw pile · cards ×10, your hand, the current player's hand, **the Hand of the next player**, Pile · **Calculations** Game winners · of P | b | Grammar varies between rows. "Game winners · of P" is an internal calculation that the "Most" tile made. "every space of a board" was **pushed past the cap** and was found only by typing "space" | Hide calculations the tiles made. Never cap away the only entry for a kind of object (spaces) |
| Move "what" | **Picks** Choice · **Top of** Draw pile · **Work out** the top piece of…, the bottom piece of… · **New** New pick… | a / d | "Top of: Draw pile" and "the top piece of…" are two routes to the same thing | Keep one: "Top of ⟨place⟩" for every place, including player places |
| Move "to" | **Places** … · **Work out** what sits on…, the place … is in · **New** New place… | **f** | No **Spaces** heading even with a board. There is no "New pick… (space)" | Add a Spaces heading: space picks, "space ⟨piece⟩ is on", "space reached from…" and New pick (space) |
| Number (die sides, amounts) | **Picks** Choice's value, Choice's sides · **Players** the number of players · **Values** your score, the current player's score, your coins, …, Pot · **Type in** a number · **Work out** by player count, plus, minus, times, how many are in…, the total of…, if…then…otherwise · **New** value / pick / calculation | b | Both "your score" and "the current player's score" are listed inside a move (they are the same there). The Work out entries vanish as Values grow (cap) | Inside a move show "your …" only. Keep Work out always reachable |
| Player ("Who wins") | you, the current player, the next player, the previous player, the first of all players, a random player, New pick… | c / d | In an "A move is done" rule, "you" means the player who did the move, but the menu never says so | Use the event's words ("the player who did it") |
| Compare, left | **Picks** Piece's value, kind, sides, Piece · **Steps above** the roll · **Players** the number of players, you, the current player, … · **Work out** how many are in…, the value named… | d / e | Players are offered in a number comparison. "the value named…" is opaque. "the roll" appears with no link to the Die | Filter by type. Drop "the value named…" (show columns per object instead) |
| Compare, right (like-filter) ([10](rules-menu-audit/10-s2-right-side-menu-no-top-of-pile.png)) | **Picks** Piece's value, Piece's sides · **Values** … · **Type in** a number · **New** … | **f** | The same-name filter removes every Work out entry, so "top card of Pile's value" cannot be reached. One slot has two buttons ("1 ▾" and "▾") that open different menus | Add "Top of ⟨place⟩'s ⟨column⟩" rows for each place and each column. Use one button |

### 2.6 "When" event menu (`rules/events.ts` `EVENT_MENU`, `RuleUnit.tsx` `WhenRow`)

| Entry | Extra select | Class (blank game) | Problem | Fix |
|---|---|---|---|---|
| A piece arrives at / A piece leaves | Which place: **shared places only** | e (no pieces) / f | Hands and board spaces cannot be chosen | List every place: shared, "each player's Hand", and board spaces |
| Any piece moves | — | e | — | Under each piece set |
| A piece lands on a space with ⟨prop⟩ | only if spaces have props | f | Hidden for a plain board | "A piece lands on ⟨Board⟩" with no prop needed |
| A move is done / A player tries a move | Which move: Any move, New action ×5 | b | The moves cannot be told apart | Name moves (fix 8) |
| A value changes | values + "A count or calculation..." | a / d | "A count or calculation..." opens Fine-tune-like text | Under each value. "Becomes empty" under each place |
| The turn passes on | — | d | This is the only "start/end of turn" event. It does not fire for the first player's first turn | §3 |
| A clock runs out | typed clock name | **e** | No step can start a clock: `startTimer` is not in the step menu | Hide until a clock exists |
| It becomes true that | — | c | OK | — |
| The stage starts / ends / is back in play | Which stage: Any stage, … | c | Also reachable from the stage's own "Add rule". Two routes | Keep only under the stage |
| Everyone has chosen / Time runs out | — | **e** | Shown in game rules when no stage is "Everyone secretly" or timed | Filter with `phaseEventsFor` (already done for stage rules) |
| Stage "Add rule" select | — | d | Shows 5 **empty group headings** (Something moves, Something changes, Time, Becomes true, Refuse) | Drop groups that have no entries |

### 2.7 Game end and scoring (`blocks/GameEnd.tsx`, `blocks/mech/end.ts`) ([06](rules-menu-audit/06-blank-game-end-tiles.png), [12](rules-menu-audit/12-s3-pile-empty-most-built.png))

| Entry | Class | Problem | Fix |
|---|---|---|---|
| Pile empty, Hand empty, Reaches a number | a | Good: "Needs a pile · Add pile" | Keep as the model for the other menus |
| After some turns | c | OK | — |
| In a line ("Needs a piece each player has"), Board full ("Needs a board") | e | No fix link. Making per-player pieces needs a checkbox whose label is hidden under "Starts in" | Add fix links |
| Most / Fewest / Points per piece | a | Most makes a calculation "Game winners" that later shows in pick menus | Hide made calculations |
| Whoever ends it | c | Ticked by default in a blank game where nothing ends it | Leave it unticked |

### 2.8 Other surfaces that make rules

| Surface | Entries | Class | Problem |
|---|---|---|---|
| Mechanics dialog ([05](rules-menu-audit/05-mechanics-dialog.png)) | Turns / Cards / Score: Deal, Draw up to, Tricks, Secret pick, Take turns, Points per piece, Bid | c | A fourth way to make moves, with its own words |
| Object "Can do" (piece set) | Move ↗, Play ▶, Draw ▼; When: Played, Play only if, Arrives, Leaves, Changes | a | **The right model, in the wrong place.** The Rules tab never offers these |
| Object "Can do" (place) | Play, Draw; When: Arrives, Leaves, Changes; existing rules listed by id ("pileEmpty") | a / b | The panel header shows the id "hand", not "Hand" |
| Board & pieces → **Dice** | makes set "piece" = die1, die2 (sides 6) **in Draw pile** | **e** | The dice are shuffled into the card deck. Nothing can roll them. "Roll a die" is `random(1,6)` and ignores them. Adding them renames every "card" to "piece" in the menus and adds a hidden `kind` column |
| Board & pieces → Tokens | 10 tokens **in Draw pile** | e | Also go into the deck by default |
| Turn comfort | How a turn ends, Ask "are you sure?" | c | The same two settings sit on every stage |

## 3. What each addition changed (diff of all menus)

| Added | New entries | Gone / changed |
|---|---|---|
| Deck (Numbers 1 to 10) | Condition: "Choice's value is…", "…same as Draw pile's top card", "Draw pile is (not) empty". Move…: "Play Choice to Draw pile", "Shuffle Draw pile", "New hand" fix. Pick From: Places "Draw pile · cards ×10". Number slots: "Choice's value" | Asked "suit, rank are still used · The game · Replace anyway" with no rule visible |
| Board 8×8 | Condition: "Board is full". Move…: "Put Choice on a space" enabled. Pick From: "every space of a board", "every piece on a board". End: In a line now "Needs a piece each player has" | "the first few…", "all but the first few…" fell out of Pick From (cap). Move "to" unchanged: **no spaces** |
| Score (each player) | Condition: "Your score is at least…" (+ "More…" overflow). Number slots: your score / the current player's score | "Every one / None of a list…" pushed into More…. Change a value… is still generic |
| Coins, Pot | Number slots: your coins, the current player's coins, Pot | plus / minus / times fell out of the number menu (cap) |
| Dice | Condition: "Choice's kind is…". Number slots: "Choice's sides". Draw pile detail "cards ×10, piece ×2" | Every "card" became "piece". **No die entry anywhere** |
| Second stage | "Go to stage" and the When "Which stage" list it | Nothing else |

## 4. Triggers: wanted vs engine vs UI

Engine reference: `docs/specs/engine-core-format.md` §13.4, §15.2, §15.3, §15.5, §21.2.

| Wanted | Engine supports? | UI path today | Verdict |
|---|---|---|---|
| Start of game | yes: `setup`, then first stage `entered` | Rules → Game start (steps); also When → The stage starts | OK, but two routes |
| Start of my turn | partly: `turn` fires after `current` changes (not for the first player's first turn) | Add ▾ → When… → "The turn passes on" | Works but misworded. Misses turn 1 |
| End of my turn | same `turn` (`previous` bound) | same entry; the menu says "the player whose turn just ended's score" | Same event for both. Not discoverable |
| Start / end of round | no round concept; can be written as `turn` + `current == first(order)` | none | **Missing (f)**. A pattern only, no engine change |
| After a specific move | yes: `acted` + `action` | When → A move is done → ⟨move⟩ | Works. Unnamed moves cannot be told apart |
| Before a move (refuse) | yes: `check` | When → A player tries a move; or the move's "Allowed if" | Two routes. The When one is unclear |
| A value changes | yes: `changed` | When → A value changes → value; value panel "Changes" | OK |
| A value reaches N | yes: `changed` + `if new >= N`, or `always` | value panel "Reaches"; When → A value changes + "The new value is…"; end tile "Reaches a number" | Three routes. "Reaches" is not in the When menu |
| A place becomes empty | yes: watched `count(x)` or `always` | When → It becomes true that + "Draw pile is empty"; or "A count or calculation..."; end tile "Pile empty" | Works only indirectly |
| A piece enters a place | yes: `moved` (`to`) | When → A piece arrives at ⟨shared place⟩ | **Player places missing** |
| A piece enters a space | yes: `moved` (`to` is a space) | only "lands on a space with ⟨prop⟩" (needs props), or the space panel "Lands on" | **Missing from When** for a plain board |
| A piece leaves | yes | When → A piece leaves | OK |
| A card is played (its own effect) | yes: abilities `onPlay` (§15.2) | piece panel "Played" | Only on the object panel |
| A clock runs out | yes: `timer` | When → A clock runs out (typed name) | **Dead**: no step starts a clock |
| Everyone has chosen / stage time runs out | yes: `resolved` / `timeout` | listed always in game rules | Dead unless the stage is secret or timed |

## 5. Object model for menus

### 5.1 Every object a designer can make

E = engine supports, U = UI offers in the Rules menus today, P = only on the object panel (Board & pieces). ✓ yes, ✗ no.

| Object | Properties to read | Actions (steps) | Events (triggers) |
|---|---|---|---|
| **Game** | players, number of players, turn order, current player, options (E✓ U✓ "Players" heading) | end the game E✓ U✓ (Game and stages…). Log E✓ U✓. Start a clock E✓ **U✗** | starts E✓ U✓ (Game start). Always-true E✓ U✓. Clock runs out E✓ U dead |
| **Player** | name, seat, seat colour, own values, own places, opponents/teammates E✓ U✓ (spread over Players/Values/Places) | pass turn to E✓ U✓ (next player only). Set a value E✓ U✓ (generic) | turn starts/ends E✓ U✓ ("The turn passes on"). Round E✗ U✗ |
| **Stage** | who acts, mode, time limit (E✓, set on the stage card, not readable in rules) | go to E✓ U✓. Enter/leave (stacked) E✓ **U✗** | starts / ends / back / everyone chose / time runs out E✓ U✓ (two routes) |
| **Move** | its picks, who did it, which move E✓ U✓ (Picks heading) | allow only if E✓ U✓ (Allowed if). Go ahead / cancel (in a question) E✓ U✓ | done E✓ U✓. Tried E✓ U✓ (labels unclear) |
| **Piece set** (deck, tokens) | designer columns E✓ U✓ (as "⟨pick⟩'s ⟨column⟩"). Count E✓. Hidden `kind` E✓ U shown wrongly | none of its own (acts through places) | played (ability) E✓ P only. Its values change E✓ P only |
| **Piece** (one: a pick, an event's piece, top of a place) | columns, owner, place it is in, space it is on E✓ U✓ (Work out) | move to a place E✓ U✓. Put on a space E✓ U half (no spaces in "to"). Remove E✓ U✓ | moves / arrives / leaves E✓ U✓ (shared places only) |
| **Place** (pile, hand, area) | pieces, count, top/bottom, empty E✓ U✓ (Places, Top of) | shuffle, deal, draw, lay out, gather E✓ U✓ (presets guess which place) | arrives / leaves E✓ U✓ (shared only). Becomes empty E✓ U indirect |
| **Board** | spaces, pieces on it, directions, full, N in a line E✓ U✓ (Work out, conditions) | add/remove spaces E✓ **U✗** | none |
| **Space** | empty, has one of yours, top piece, own values, neighbours E✓ U✓ (only via a space pick) | receive a piece E✓ U half | lands on / leaves E✓ P only (When needs a prop) |
| **Die** | sides E✓ (as a piece column) | roll E✓ (`random`) U✓ but **not linked to the die** | none. The Dice button makes pieces in the Draw pile |
| **Value** (game / each player) | current value E✓ U✓ (Values) | add / take away / set E✓ U✓ (generic, first value) | changes E✓ U✓. Reaches N E✓ P only |
| **Question** | the answer E✓ U✓ | ask E✓ U✓ | answered (the answer's steps) E✓ U✓ |

### 5.2 Proposed menu rule

1. Every rules dropdown (Add step, When, Add condition, and each slot) has two levels: **object → that object's actions / events / properties**. The first level lists only objects the game has, by the designer's name, under the kind headings the Outline uses (This move/This event first, then Places, Pieces, Board, Values, Players, Stages, Game).
2. An object row is shown only if it offers at least one entry that fits the slot (a step menu lists objects that have actions, a When menu lists objects that raise events). Nothing is listed that no object provides.
3. Built-in objects are always there: Game, Players (you / each player / next), every Stage, the current Move. Things made later (picks, remembered values, calculations, questions, other rules) are added under the object they belong to, or under "This move" / "This event".
4. Each object's entries come from one table per kind (`objectMenu.ts`, §6 fix 1). The object panel's Can do / When tiles and the Rules menus read the same table, so the two cannot disagree.
5. If a kind has no object yet, the step and When menus show one row "Make a ⟨kind⟩…" at the end. Clicking it opens Board & pieces. Slot menus do not show it.
6. Type in and Work out stay last, under their own headings, and are never cut by the cap.

### 5.3 What fits, what moves, what goes

| Today | Verdict |
|---|---|
| Object panel Can do / When tiles (`whenModel.ts` `whenTiles`, `CanDo.tsx`) | **Fits.** Becomes the source table |
| Game end tiles with "Needs X · Add X" | **Fits** (the fix-link pattern) |
| Slot menu headings Picks / Places / Top of / Values / New (`slotTypes.ts` `H`) | Fits as the first level. Make "Top of" a property of each place |
| Move… presets (draw, deal, lay out, gather, shuffle) | **Regroup** under the place they act on ("Draw pile › Shuffle / Deal 5 to each Hand / You draw 1") |
| Change a value… (add / take away / set) | Regroup under each value |
| Dice and notes… | Split: Roll under each Die, Remember under This move, Log under Game |
| Game and stages… | Split: End the game under Game, Go to under each Stage |
| Condition starters | Regroup as each object's tests ("Draw pile › is empty", "Score › is at least") |
| EVENT_MENU groups (Something moves / changes / Time / Becomes true / Refuse / A stage) | **Delete** the groups. Events go under objects |
| Any / Every / None of a list… as top entries | Move to Work out |
| "the value named…", "a value for each one…", "the place … is in" | Delete from the short menus (find by typing only) |
| Hidden `kind` column, made calculations ("Game winners"), unnamed pick "Choice" | Delete from menus |
| Mechanics dialog | Keep only for multi-part presets (Tricks, Secret pick, Bid). Drop Deal / Draw up to / Take turns, which duplicate object actions and stage settings |
| Stage events in the game-level When menu | Delete. Keep them on the stage's own Add rule |

## 6. Six sentences

| # | Sentence | Click path (from a game with the needed things) | Clicks | Reads once built | Verdict |
|---|---|---|---|---|---|
| 1 | Draw a card from the deck into your hand | (Board & pieces → Hand, 1) · Rules → stage → **Add move** → **Add step** → **Move…** → **You draw from Draw pile** | 4 (+1) | "New action · You draw [1] from [Draw pile]". The hand is never named ([09](rules-menu-audit/09-s1-draw-built.png)) | Works. Unnamed move, half sentence |
| 2 | Play a card from your hand to the pile only if its number is higher than the top card of the pile | Add move → Add a pick → From ▾ → your hand (pick auto-named "Piece") → Add step → Move… → Play Piece to Pile → Add "allowed if" → Add condition → "Piece's value is the same as Draw pile's top piece" | 10, then **stuck** | "Piece's value is [the value of the top piece of Draw pile]". That chip cannot be changed to Pile, and its menu has no "top of" ([10](rules-menu-audit/10-s2-right-side-menu-no-top-of-pile.png), [11](rules-menu-audit/11-s2-allowed-if-stuck-on-draw-pile.png)). The move summary says "…and worked out by hand" | **Stuck** at "top card of the pile" |
| 3 | When the deck is empty, the game ends and the highest score wins | Rules → Game end and scoring → **Pile empty** (Place: Draw pile) → **Most** (of Score) | 2 | "Pile empty · Place Draw pile", "Most of Score" ([12](rules-menu-audit/12-s3-pile-empty-most-built.png)) | **Works, clear** |
| 4 | At the start of your turn, gain 1 coin | Add ▾ → When… → event select "The turn passes on" → Add step → Change a value… → Add to a value → value chip → the current player's coins | 8 | "When The turn passes on · Do Add 1 to the current player's coins" ([13](rules-menu-audit/13-s4-turn-passes-coins-built.png)). Title stays "When a piece arrives" | Works. Wrong title. Turn 1 missed |
| 5 | Roll the die and move your pawn that many spaces | Add move → Add step → Dice and notes… → Roll a die → Add step → Move… → Move to a place → "to" ▾ | 8, then **stuck** | "Roll a die with [6]", "Move [the top piece of Draw pile] to [your hand]". "To" offers no spaces ([14](rules-menu-audit/14-s5-move-to-has-no-spaces.png)). No step moves N spaces. The Die object is not used | **Stuck**: no "N spaces along", no link to the die |
| 6 | After you place a marker, if you have 3 in a line you win | Board & pieces → Tokens + hidden "Each player gets their own set" (2) · Add move → Add step → Move… → Put a piece on a space (→ "Move Piece to [Choose]", dead) → Add a pick → From ▾ → type "space" → every space of a board → "to" ▾ → Space · Add ▾ → When… → "A move is done" → Which move (5× "New action") → Add condition → "Any player has 3 in a line on Board" → Add step → Game and stages… → End the game | ~21 | "When A move is done [New action] · If any player has [3] in a line on [Board] · Do End the game; one player wins [you]" ([15](rules-menu-audit/15-s6-line-win-built.png)) | Works only by typing to search past the cap. No "only on an empty space". Reads "any player", not "you" |

## 7. Ordered fix list

Each fix is for one Sonnet builder. File paths are under `apps/frontend/src/platform/designer/workshop/`.

1. **Object-driven "Add step".** New `sentence/objectMenu.ts` exports `objectsOf(env): ObjectRow[]` (`{ kind, id, label, detail }` for Game, each Player ref, each place, each piece pick / event piece, each board, each value, each stage, each die) and `actionsOf(env, obj): Starter<Stmt>[]`. Move every `stepStartersRaw` entry in `sentence/defaults.ts` into `actionsOf`, keyed by object kind:
   - place: Shuffle; Deal N to each ⟨player place⟩; ⟨who⟩ draws N into ⟨player place⟩; Lay out N to ⟨other place⟩; Gather into ⟨other place⟩. Generate one row per **actual** target place, not the first one.
   - piece: Move to ⟨place⟩; Put on ⟨space⟩; Remove.
   - value: Add / Take away / Set.
   - player: Pass the turn to.
   - stage: Go to (only when ≥2 stages).
   - game: End the game; Write in the log.
   - die: Roll (§ fix 6).

   `ActionMenu` shows objects as level 1 and actions as level 2. "If…", "Repeat for each…" and "Remember…" stay as three flat rows at the end. An object with no actions is not listed. Setup has no "you": hide player-relative rows there.
2. **Object-driven "When…".** Replace `EVENT_MENU` groups in `rules/events.ts` with `eventsOf(def, obj)` built from the same object list:
   - place: arrives / leaves / becomes empty (a watched `count(x)`).
   - piece set: moves / is played.
   - board: a piece lands on a space.
   - value: changes / reaches N.
   - move: is done / is tried.
   - player: turn starts / turn ends.
   - stage events: only in the stage's own Add rule.

   `RulesAdd.tsx` "When…" opens this menu instead of making a fixed "moved" rule. Hide events that cannot fire: the clock entry with no `startTimer`; resolved/timeout through `phaseEventsFor`. Generate the rule title (`addWhen.ts` `whenId`) from the chosen event, and regenerate it when the event changes unless the designer renamed it. Include player places and board spaces in "arrives".
3. **Conditions as object properties.** `conditionStartersRaw` returns tests grouped by object: one "is empty" per place, one "is at least" per value, one "⟨column⟩ is…" per piece column, and "same as top of ⟨place⟩" **for every place**, not `somePlace`. Fix the label rebinding: build labels after `rebindMe`, so a When rule reads "The current player's score". Do not offer the hidden `kind` column.
4. **Slot menus.** In `slotTypes.ts` `thingEntries`:
   - for 'number' and same-domain compare slots, add `get(last(place), col)` for each place × number/text column, as "Top of ⟨place⟩'s ⟨column⟩";
   - stop the like-filter from removing those;
   - remove Players from number/bool compare slots unless the type is player;
   - in `visibleItems` reserve one row per heading that has entries, so a heading (Spaces) is never cut;
   - hide `def.functions` whose id was made by a tile (`gameWinners`) and params with an empty `from`.
5. **"to" slot gets spaces.** `thingEntries(env,'place')` also lists space picks, "the space ⟨piece⟩ is on", and New pick (space). The "Put … on a space" starter (`defaults.ts` `onSpace`) creates the space pick `spaces(board)` itself when none exists.
6. **Die is an object.** Board & pieces → Dice (`commands.ts` / palette `items.ts`) makes a die set in its own place (not `deck`), with `sides`. `actionsOf(die)` gives "Roll ⟨die⟩" = `var roll = random(1, die.sides)`. The roll shows under "This move" as "⟨Die⟩'s roll". Add a "Move ⟨piece⟩ N spaces along ⟨board⟩" action for track boards (a pattern over `space(track, index + n)`; no engine change).
7. **Default places.** Tokens and Dice do not start in the Draw pile. Make a new place for them, and for per-player sets the player place. Show the "Each player gets their own set" checkbox label (now `sr-only` behind "Starts in").
8. **Names.**
   - Name a new move from its first step ("Draw", "Play Piece").
   - Name a pick from its source ("Card", "Space").
   - Rename Add ▾ "Step" to "Stage".
   - Use one name field for values.
   - Object panel headers show the label, not the id.
   - "Used in"/panel lists show rule titles, not ids ("pileEmpty").
9. **Merge surfaces.**
   - The Mechanics dialog keeps only multi-part presets.
   - Stage events live only on the stage.
   - "How a turn ends" lives only on the stage. Remove Turn comfort, or the reverse.
   - Remove "Change when" on the value panel if it duplicates When.
10. **Small text fixes** in `sentence/defaults.ts`, `Steps.tsx`:
    - "Add one from the Add tab" → offer "New question…".
    - Drop the ";" after "End the game".
    - Hide the "p" box in For each.
    - "Only if/then:" in the body font.
    - Start conditions empty, not "1 is 1".
    - "the player whose turn just ended's score" → "the previous player's score".
    - "the Hand of the next player" → "the next player's Hand".
    - Drop empty optgroups in the stage rule select.
    - Don't tick "Whoever ends it" by default.
11. **Turn and round events** (patterns only):
    - "turn starts" = `turn` rule plus the same steps in the first stage's `entered`, so turn 1 counts.
    - "round starts" = `turn` with `current == first(order)`.

## 8. Not checked

- Phone layout; keyboard-only use of the menus.
- The "Question" and "Calculation" editors; prompts; clock steps in Fine-tune.
- Whether "is more than" was saved in sentence 2: the select showed "is" after my change, and I did not retry it.
- Playing any of the six sentences in a room.
- Board-object Can do (the click did not open its panel).
- Hex/track boards.
- Space object tiles: read from code only (`whenModel.ts`), not opened.
