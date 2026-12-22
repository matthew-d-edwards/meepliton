# UI plan: rules on the things, the turn as a picture (Workshop, rules pass)

> **History.** Written before later passes; it names files that no longer exist (`FlowStrip.tsx`, `blocks/CanDo.tsx`, `blocks/MechanicLibrary.tsx`, `sentence/defaults.ts`). The code is the source of truth.

Status (checked against the code, 2026-12-18): mostly built. Built: the Turn picture (`flow/FlowStrip.tsx`, `flowModel.ts`,
`nextModel.ts`) with a step panel (Who, Clock, Next), When ▸ If ▸ Do cards (`rules/RuleUnit.tsx`, `events.ts`, `addWhen.ts`)
and Move cards, typed slots (`sentence/slotTypes.ts`), one Add menu in Rules (`drawer/RulesAdd.tsx`: When…, Move, Step,
Question, Value, Mechanic), the mechanics library (Deal, Draw up to, Tricks, Secret pick, Take turns, Points per piece, Bid),
Game end and Winner tiles with Hand-made recognition, the Index with filter chips, the Question drawer with Asked by,
Fine-tune as one fold per card, `problemWords.ts` with Show and fix buttons, Can do listing existing moves, and a Range
control on the move painter. Not built, or not found in the code: the Roll and move and Auction order mechanics (race
stays a one-shot starter in `recipes.ts`), the "fired N×" and "Never fired" badges and Open links on Try it's What happened,
and the optional declarative `next` key (step 12). Not checked: each task's click targets. Original header: owner ux. Builds on `workshop-make-by-doing.md` (builder blocks, verbs, mechanics library,
turn-flow picture, value builder) and `workshop-free-table.md` (one palette, small toolbar, drawer as the only deep
editor, no "⋯", a "When" row in Can do). It finishes the parts of those plans that touch rules and replaces the
Rules section's list-of-arrays model. Evidence: a first-time-designer run of six tasks on the live build (17 Dec 2026),
screenshots in `/tmp/claude-0/s/893675177782/scratchpad/rules-review/` (scratch; copy any you want to keep).

What of make-by-doing is built: piece sheet, `builder` key, blocks core, Game end / Winner tiles, board shapes and paint,
setup by placing, Can do with Move / Play / Draw / Promote. Not built: recipes as blocks (recipes are still one-shot),
the turn-flow strip (the Rules list replaced it), value builder and "by player count", the mechanics library, "blocks
first" in Rules (a verb block shows as an ordinary action card).

---

## 1. Verdict (ranked)

1. **The sentence editor is a programming language with dropdowns.** Every slot starts with a "kind" select of 37 to 87
   entries ("the remainder after dividing", "the cheapest route cost from", "the result of stepTargets"). Rules read as
   "the space the smaller of (at (remembered) plus steps (remembered)) and (the number of every space of Track minus 1)".
2. **The real logic of most games is still typed code.** Choices are "Something else, written as a rule":
   `hasJump(me) ? [] : filter(mine(me), c => not isEmpty(stepTargets(c)))`. Summaries quote ids: "Only if jumpTargets
   for the chosen piece is not empty", "Only if hasPlay for you is not true".
3. **There is no single "When ▸ If ▸ Do" unit.** An event, its condition and its effect sit on different objects. "When
   this is done..." makes a detached rule (`afterPlayCard`) under "Other rules" that cannot see the card that was played.
4. **Too many near-duplicate ways in.** There are 5 ways to add a condition and 4 to add an action. Rules come from
   recipes (one-shot), verbs (blocks), end tiles (blocks), "⋯" items (one-shot) and Add ▾ (blank). Each has its own lifecycle.
5. **The stage list lies about the flow.** The list says "Stages, in the order they run", but stages change through
   `goto(...)` in scripts. "Add a stage before this" makes a stage that never runs, plus an error written in engine terms.
6. **Generated and hand-made logic look the same and do not know about each other.** Can do does not show checkers'
   existing Move and Jump, so adding Move makes a second Move. The Winner tiles do not light up for an end rule that
   already exists.
7. **Whole game families have no path:** trick-taking, follow suit, "secret pick then reveal". The simplest test, "the
   played card's rank is 2", hides behind a template called "A piece matches the top piece of a place".
8. **Forms are stacked on top of sentences.** Stage settings shows the sentence cards and then "Stage details" with the
   same fields again as "Not set. Edit". A question's "Who answers" box cannot choose who answers.
9. **The feedback loop is open.** Problems read "Error in Rules, phases[4]: ... onEnter must move on with goto(...)". A
   disabled tile keeps its reason in a hover tooltip. Try it says "'Roll the die' ran its effect".
10. **Mechanical faults add to the confusion.** Add ▾ opens off the right edge at 1440. Focusing a field scrolls the page
    under the top bar. Two buttons are both named "Actions for Play". "+ or another" is announced as "Or another condition".

---

## 2. Findings

Clicks count every press or choice. "Guess" means a term or entry I had to guess at.

| Task | What happened | Root cause in the design | Files | Shots |
|---|---|---|---|---|
| 1 Race from blank | Rules › Add ▾ (menu clipped off-screen) › Choose a recipe › "Roll a die and move along a track" › Add: **5 clicks**, and it plays. The blank template's leftovers stay ("Score a point" action, "First to 5 points wins", 3 "card" pieces; pawns draw as "ca-rd"). Deleting the leftover takes 3 more clicks (⋯, scroll to the bottom, "Delete anyway"). The generated move reads as quoted in §1.1. The recipe is one-shot, so changing the track length later means editing that formula. Try it: "Player 1's 'Roll the die' ran its effect." | Recipes write raw rules and keep no settings (make-by-doing step 6 not built). A blank game is not blank. Words are generated 1:1 from the expression tree. | `recipes.ts`, `RecipeDialog.tsx`, `sentence/words.ts`, `TryInsight.tsx` | `t1-02-add-menu.png`, `t1-06-what-happens.png`, `t1-10-try.png`, `t1-12-what-happened.png` |
| 2 Trick-taking from blank | Card game starter (1), then Rules. Follow suit: the condition menu offers 5 templates ("A place is empty", …), none fits. "Blocks or text" opens a 99-block Blockly that overflows its card. Led suit, trick winner ("largest rank among the led suit"), giving the trick to the winner and the winner leading next each need a value, a calculation and steps. **Could not be done without typing.** The draw rule shows "Only if not some c in your Hand has: …". | No mechanic for tricks. Conditions are expression templates, not questions about things. There is no notion of "the card that leads". | `sentence/Steps.tsx` (`CondLines`), `sentence/defaults.ts`, `blocks/registry.ts` | `t2-03-play-only-if.png`, `t2-04-or-another.png`, `t2-05-blocks-or-text.png` |
| 3 Checkers: kings move 2; capture again | The Move action's choices are code (`stepTargets(piece)`). `stepTargets` reads "the space reached from the space that holds the given c along that player links for each k in the result of dirs". `dirs` is a list of words "ne nw se sw". Other path: Board › men › Can do › Move. **One click adds a second Move** ("Move men") next to the hand-written Move and Jump, plus 6 calculations (`menOffsets`…). The painter paints leaps ("2 up, 2 left"), not "up to 2 along a line", so kings would hop over pieces. **12+ clicks, wrong result.** "Capture again" already exists but is only found by opening Jump's "and 9 more steps" or the value "Piece that must keep jumping". | Hand-made logic is reached through calculations named by ids. Can do lists only blocks, not the moves the thing already has. The painter has no "range" control. Generated helpers flood the lists. | `RuleCard.tsx`, `RulesList.tsx`, `blocks/CanDo.tsx`, `blocks/mech/verbs.ts`, `blocks/MovePainter.tsx`, `tabs/ParamEditor` via `RuleCards.tsx` | `t3-01-rules.png`, `t3-03-choices-code.png`, `t3-04-calc-steptargets.png`, `t3-08-cando.png`, `t3-12-rules-after-verb.png` |
| 4 Crazy Eights: a 2 makes next draw two; score at end | Through ⋯ "When this is done...": an empty `afterPlayCard` rule. "A piece matches…" is disabled with "Needs a piece the player chose, or one that moved." (an `acted` rule binds only `me`, `action`). Through Play's steps: expand, Add step, "Do something only if…" (adds a stray "Draw pile is not empty" and a stray "Write That happened."), Add condition, "A piece matches the top piece of a place" (**guess**), change the right side to "a particular one", 2, inner Add step, "Move the top piece…", type 2, pick "the next player's Hand" from **84** entries, remove Write: **12 clicks, 3 guesses**. The new step lands after "Pass the turn". Score: "Most", "Fewest" and "Points per piece" are greyed with no visible reason (tooltip "Give a piece a number property first"). Final score is a bare number slot with 87 kinds. "Hand empty" is not lit although `emptyHand` ends the game. | No "When played" event tied to the card. Templates seed junk. Value slots have no type. Tiles do not read hand-made rules. Reasons hide in `title`. | `menus.ts` (`whenActionDone`), `commands.ts`, `sentence/defaults.ts`, `sentence/Formula.tsx`, `blocks/GameEnd.tsx`, `sections/RulesSection.tsx` (`FinalScore`) | `t4-02-when-done.png`, `t4-03-add-condition.png`, `t4-09-draw-two-built.png`, `t4-10-final-score.png` |
| 5 Brownout: auction order; new stage | Auction order lives in stage 1 "Turn order" (listed as "nothing to do yet") › Stage settings › When the stage starts › step 2: "Set the players in turn order to … sorted, smallest first, by p's ( 0 minus ( ( how many items are in the result of sites for p … times …" six brackets deep. Found in 3 clicks only because I knew to look there; **changing it is not feasible**. New stage: ⋯ › "Add a stage before this": **2 clicks** make an unreachable stage and "Error in Rules, phases[4]: Phase 'stage' has no actions, so its onEnter must move on with goto(...), enter(...), leave() or end the game." Focus scrolled the page under the top bar. | The flow is scripts (`goto("fuel")`) but the screen shows array order. Problems are engine strings keyed by JSON path. | `RulesList.tsx`, `menus.ts` (stage), `commands.ts` (`addStage`), `CheckPanel.tsx` | `t5-03-turnorder-onenter.png`, `t5-05-new-stage.png`, `t5-06-problem.png` |
| 6 Simultaneous pick, question to another player, timer | **Simultaneous:** Add stage, ⋯, "Everyone chooses at once", ⋯, "Add something players can do here", "Play a card": **6 clicks**. Nothing leads to the stage. The added Play still "Pass[es] the turn to the next player". Reveal means typing steps into "After everyone has chosen". **Question:** Add ▾, "Question: yes or no", ⋯, "Ask it from an action...", action, then change "you" to "the next player" in the inserted step: **6 clicks**. The question's own "Who answers" box only has "Others wait" and "Others can see it". **Timer:** ⋯, "Give it a time limit": **2 clicks**. It lands in a second "Stage details" form under the sentence cards, with "Not set. Edit" code boxes for "When time runs out". | Stage behaviour is a property sheet, not a choice of step type. The question model asks `me`/`current` (`promptModel.ts`) and does not show who answers. The old form (`StageFields`) is still mounted under the new cards. | `RuleCards.tsx` (`StageSentenceView` + `StageFields`), `ComfortCard.tsx`, `PromptCards.tsx`, `promptModel.ts` | `t6-01-simul.png`, `t6-04-timelimit.png`, `t6-05-question.png` |
| Phone (390) | Steps stack into one tall column of selects. The six-bracket sort runs over two screens. The action menu fills the whole screen with Delete below the fold. The header "⋯" is cut off at the right edge. | Same causes, and the sentence layout does not reflow into chips. | `sentence/formula.css`, `sections/rules.css`, `WorkshopBar.tsx` | `m1-01-roll-steps-390.png`, `m2-01-action-menu-390.png`, `m3-01-brownout-order-390.png` |

**The root causes behind the symptoms:**

- **R1 The sentence editor is an AST editor.** `Formula.tsx`, `Steps.tsx` and `env.ts` offer every function × every
  reachable value in every slot. Slots are not typed, so a "place" slot offers 84 entries.
- **R2 The Rules section shows the definition's arrays.** `RulesList` groups are `rules`, `vars`, `prompts`, `procedures`
  and `functions`, which is the engine's filing system, not the game's.
- **R3 Event, condition and effect are split.** An `acted` rule cannot see the action's picks. The Workshop makes those
  rules anyway.
- **R4 Three generators with three lifecycles.** `recipes.ts` (one-shot), `blocks/*` (regenerable) and `menus.ts`/
  `commands.ts` (one-shot, often blank).
- **R5 Flow is implicit.** Array order is shown, `goto` is what runs.
- **R6 Feedback is in engine words.** Problems, disabled reasons and the Try-it trace are not tied to a control on screen.

---

## 3. The mental model a non-coder needs

A designer should see **eight words**: Turn, Step, Move, Pick, When, Value, Question, Clock. "End" is a fixed place in the
Turn. Everything else becomes a plain control or is shown only in Fine-tune.

| Designer word | What it means on screen | Engine things it covers |
|---|---|---|
| **Turn** | The picture of play: Start ▸ steps ▸ End, with arrows | `setup`, `phases` order, `goto`/`enter`/`leave`, `order`, game end rules, `result` |
| **Step** | One box in the Turn. Its type is one of **One player at a time**, **Everyone, any order**, or **Everyone secretly, then reveal** | phase `active`, `mode`, `afterAll`, `resolveOrder`, `onEnter`/`onExit`/`onResume`, `endTurn`, `confirm` |
| **Move** | Something a player can do in a step (a button, a drag, a click on a thing) | action, `input`, `confirm`, `undo`, `effect` |
| **Pick** | What the player chooses for a move: a card, a space, some cards, a number, a word | action `params` (`pick`, `pickMany`, `order`, `number`, `text`), `from` |
| **When** | One rule card: **When ▸ If ▸ Do**. "When" is an event, a moment, or "becomes true" | `rules` (`moved`, `changed`, `acted`, `turn`, `timer`, `always`), action `require` (When *trying* ▸ If not ▸ Refuse), `check` rules, step start/end scripts, piece rules and abilities |
| **Value** | A number or word the game keeps, on the game, a player, a piece or a place. It can be **counted** (worked out) | `vars`, `compute`, component/zone `state`, declared properties, functions that give a value |
| **Question** | The game asks a named player and waits | `prompts`, `prompt()`, `hold()`, answers |
| **Clock** | A time limit on a step or a question, and what happens when it runs out | `timeLimit`, `onTimeout`, `startTimer`, timer rules |

**What must disappear from the designer's view** (Fine-tune and the JSON view only): calculation, routine, function,
parameter, effect, require, check, trigger, standing rule, phase, `afterAll`, "the result of", "the value named",
"(remembered)", "the given c", ids such as `stepTargets` and `afterPlayCard`, and brackets. A calculation the designer
needs becomes a **counted Value** with a name in words ("Towns", "Cheapest site"). A routine becomes a generated detail
of a block, or a Do step "Same as ‹When card›".

**The same words cover these families:**

| Family | Built from |
|---|---|
| Turn-based (race, checkers) | One Step, one player at a time; Moves from Can do; When lands on / reaches |
| Simultaneous (lemonade-row, magpie) | Step type "Everyone secretly, then reveal"; Do on reveal |
| Auctions (brownout) | Mechanic block "Auction" that makes a Step "Everyone, any order" with Moves Bid and Pass; Value "High bid" |
| Trick-taking (euchre) | Mechanic block "Tricks" that makes Value "Led suit", Move "Play" with Pick from hand and a generated follow-suit check, and When "all have played" ▸ winner takes the trick, winner leads |
| Tile-laying (hedgerows) | Move "Place" with Pick a space; If "edges match" (a sheet column); When placed ▸ score |
| Engine-building (honeycomb, night-market) | Values on players and cards (sheet columns); Moves Buy/Play; card When-rules ("When played ▸ Do", that is `abilities.onPlay`) |

---

## 4. The rework, screen by screen

### 4.1 Where rules live

A rule lives on the thing it is about. The Rules section shows the Turn and an index, and is not where rules are
made from scratch.

| Thing (drawer from the free table) | Can do tab shows |
|---|---|
| Piece | **Moves** that use it: every action whose picks come from or land on it, block-made or hand-made (hand-made shows "Hand-made" and one plain line). Then the verb tiles. **When** row: Played · Arrives · Leaves · Changes |
| Place | Moves (Draw from here, Play onto here) and When: Arrives · Leaves · Runs out |
| Board / space kind | Moves; When: Lands on [kind ▾] (ladder, snake…) · Leaves |
| Value (drawer Details + Can do) | When: Changes · Reaches [N] · Ends the game at [N] (tile) |
| Player (from the `players`/`me` widget) | When: Turn starts · Turn ends · Has no moves |

**Example: Crazy Eights "+2".** Select the card type, then Can do › When › Played › If [rank] is [2] (chips from the sheet
column) › Do [Next player] draws [2]: **6 clicks**. It writes a `moved` rule (`piece`, `from`, `to` are bound) with
`to == discard and piece.rank == "2"`. No engine change is needed.

### 4.2 What the Rules section becomes: the Turn

```
1366×768
 Rules                                                         [+ Mechanic] [Index]
 ┌───────┐   ┌────────────────┐   ┌──────────────┐   ┌───────────────┐   ┌─────┐
 │ Start │──▸│ ① Turn order   │──▸│ ② Auction    │─+▸│ ③ Bidding     │──▸│ End │
 │ deal 5│   │ ⟳ auto         │   │ ◐ any order  │   │ ◐ any order   │   │ ★   │
 └───────┘   └────────────────┘   │ [Bid][Pass]  │   └───────────────┘   └─────┘
                                  └──────────────┘          ↺ next round
 ── Selected: ② Auction ───────────────────────────────────────────────────────────
 Who  (•) One at a time  ( ) Everyone, any order  ( ) Everyone secretly   Clock [ off ▾]
 Moves  [Bid ▸] [Pass ▸] [+ Move]          Next  [③ Bidding ▾] when [all passed ▾]
 When   ┌ Step starts ▸ Do  [Turn order: fewest Towns first ▾]                   ┐
        └ Step ends   ▸ Do  …                                         [+ When] ┘
```

- **The strip.** Start, each step, and End. Arrows come from `goto`/`enter`/`leave` written as a plain step id
  (`flow/flowModel.ts` reads them from every script). Where no `goto` exists, the arrow follows array order (the
  engine's default for the first step only, so it is drawn dashed with "?" until set). A step nothing leads to is grey
  with the word **Not reached** and a **Connect** button.
- **"+" on an arrow** inserts a step and rewrites the source step's literal `goto("x")` to the new step, and the new
  step's to `x`. If the arrow comes from a computed target (`goto(nextPhase)`), the "+" is replaced by "Fine-tune" and the
  reason in one line. Dragging a step changes its picture position only; reordering never changes flow silently.
- **The selected step** opens in the area below (a drawer at < 1100 px, full screen at < 700 px). It has four rows:
  Who (step type, three radio chips), Moves (chips that open the Move drawer), Next (target and a plain condition),
  When (step start, step end, on reveal, time out), and Clock as a chip. This replaces Stage settings, Stage details,
  "How a turn ends here", "Ask are you sure before" and the eight stage "⋯" items.
- **End** opens the existing Game end / Winner tiles plus "Final score". Tiles reflect hand-made end rules: a rule
  recognised as "hand empty" lights the tile with "Hand-made". The ones not recognised are listed as When cards.
- **Index** (toggle, like the free table's Box) is a flat searchable list of every When card, Move, counted Value and
  Question, filterable by chips [Moves] [When] [Values] [Questions] [Fine-tune only]. It replaces the "More" groups.
  Calculations and routines appear only under [Fine-tune only], named by their label.
- **Phone:** the strip becomes a vertical list of steps with arrows down; the selected step opens full screen.

### 4.3 One pattern for every rule: When ▸ If ▸ Do

```
┌ When  [a card is Played ▾]  from [Hand ⌖]                                       [⋮ Fine-tune] [✕] ┐
│ If    [its rank ▾] [is ▾] (2)                                          [+ and] [+ or]           │
│ Do    [Next player ▾] [draws ▾] [2 −+]                                                          │
│       [+ Do]                                                     fired 3× in Try it ▸            │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **The same card everywhere**: Can do › When, a step's When row, a Move's "Allowed if" (When *trying*), Index.
  A Move card is the same frame with **Picks ▸ Allowed if ▸ Do**.
- **Starting from an event**: [+ When] opens a short menu of 9 events in 3 groups: *Something moves* (played, arrives,
  leaves, lands on), *Something changes* (a value changes or reaches, a place runs out), *Time* (turn starts or ends,
  step starts or ends, clock runs out), plus **Becomes true** (a standing rule).
- **Starting from a thing**: its Can do › When tile pre-fills the When and its subject.
- **If** rows are *subject ▸ test ▸ value*:
  - **Subjects** are the event's own nouns first ("the card played", "where it went", "the player", "the next player").
    Then come their columns from the sheet ("its rank", "its suit"), then things picked with ⌖ on the canvas.
  - **Tests** depend on the subject's type: *is / is not* (choice: chips of the declared or column values), *at least /
    at most* (number: stepper), *is empty / has* (place), *has any … where …* (place + column + value).
  - **Values** are chips and steppers, never a free formula. "By player count" (2p/3p/4p) is on every number.
- **Do** catalogue: 14 verbs in 5 groups, each one line with chips:
  - **Pieces**: move, deal or draw N, flip, shuffle.
  - **Values**: add, take, set.
  - **Turn**: next player, this player again, go to step, repeat for each player.
  - **Ask**: a question.
  - **End**: end the game.
  Log lines are written automatically.
- **Removed from every card**: the "kind" select, "Remember … as …", brackets, "(remembered)", "Blocks or text"
  buttons (one Fine-tune per card instead), the Name field (the card title is the plain sentence; ids are made silently).

### 4.4 How conditions and effects are picked

- **Typed slots.** Each slot knows its type (place, piece, player, number, choice of [values], yes/no) and offers only
  sources of that type, at most about 12 at once. These are grouped "This rule" / "Things" / "Players", with a search field
  when there are more. A place slot in Crazy Eights offers 5 entries, not 84.
- **⌖ picks on the canvas.** It works in the drawer and in the step panel: the table dims, choosable things glow, and a
  click fills the slot. Keyboard: ⌖ then the same roving list as the slot.
- **Examples instead of abstractions.** The menu reads "rank is 2", "Hand is empty", "Score at least 10", using real names
  and real column values from the game, never "a value is at least a number".
- **Counted values.** "Count / Total / Most of [pieces ▾] in [place ⌖] where [column] is [value] for [player ▾]" is
  make-by-doing §5.1. A counted value gets a name in words and is then a normal subject everywhere. This is how
  "Towns", "sites" and "hasPlay" stop being ids.
- **Anything a slot cannot say** shows as one grey chip "worked out by hand" with Fine-tune. It is never shown as code
  in the card.

### 4.5 Mechanics library and recipes

- **[+ Mechanic]** in the Rules header, and the palette's Rules group from free-table step 9, open the library as tiles
  with filter chips [Turns] [Cards] [Board] [Money] [End].
- **Recipes become blocks** (make-by-doing step 6): Deal, Take turns, Draw, Play, Score, Bid and Roll-and-move gain
  `generate` and keep their settings. The one-shot recipe dialog goes away. Starters on the Game screen call the same
  blocks.
- **New blocks needed for the six tasks** (no engine change; each writes ordinary rules):
  - **Tricks**: deal N, must follow, trump none/fixed, winner leads, most tricks wins.
  - **Secret pick, then reveal**: what is picked, from where, reveal to [place].
  - **Roll and move**: die, track, exact finish, follow [kind] links.
  - **Auction order**: by [value ▾] fewest/most first, ties by [value ▾]. This is the Brownout tweak, as a block that
    replaces the hand-written step only when the designer asks.
- **A block in the Turn** shows as one card with its ≤ 4 controls and "Fine-tune", never as its generated actions.
  Generated calculations, actions and values carry the block's mark and are hidden from Index unless [Fine-tune only]
  is on (this ends the `menOffsets`… flood).
- **Move painter** gains **Range** [1 ▾ / up to N / any] for "slide up to N", so "kings move two" is one control.
- **Can do on a piece with hand-made moves.** The verb tiles show "Already: Move, Jump (hand-made)". Pressing Move asks
  [Replace them] / [Add alongside] / [Cancel]. It never silently adds a second Move.

### 4.6 Typed text and Blockly

Fine-tune is the only way in. It is one button per card (⋮ Fine-tune) and opens the text of that one rule in the drawer
at full width.
- Block-made rules open read-only with [Change the steps (stops the controls)], as make-by-doing §3.6.
- Hand-made rules open editable.
- Blockly is a toggle inside Fine-tune only. It is removed from every slot.

The "Something else, written as a rule" choice source goes. A pick that cannot be said shows "worked out by hand",
with Fine-tune.

### 4.7 The long "⋯" menus become a handful of grouped choices

The free table removes "⋯" for pieces, places and boards. Rule things map as follows:

| Old "⋯" items (menus.ts) | Become |
|---|---|
| Action: Allow in stage…, Ask the player to choose…, How players do it…, Ask "are you sure?" first, Never let players take this back, Only allow this if…, Never allow this when…, When this is done…, Ask a question first / when done…, Turn its steps into a routine | **Move drawer**, 4 tabs: **Picks** (add pick: one, several, in order, a number, a word) · **Allowed if** (one list of If rows; "never when" is the same row with "is not") · **Does** (Do steps; "then ask [question ▾]" is a Do verb) · **Feel** (input: drag/key/double-click; Ask first; Can take back). "Allow in step" is the step's Moves row. "Routine" goes to Fine-tune. |
| Stage: Add something players can do here, Who acts here?, Everyone chooses at once, Give it a time limit, When this stage starts/ends…, How a turn ends here…, Go to the next stage when…, Add a stage before/after, Move earlier/later | **Step panel** rows (Who, Moves, Next, When, Clock) and "+" on arrows |
| Rule: Ask the current player a question…, Turn its steps into a routine | Do verb "Ask [player ▾] [question ▾]"; Fine-tune |
| Question: Ask it from an action…, from a rule…, Add an answer, Give it a time limit | **Question drawer**: Asks [player ▾: this player / next / each other / all] · Answers (chips) · Clock chip · **Asked by** (list of the Do steps that ask it, with [+ Ask it from…] using the When card) |
| Value: When this reaches/changes…, First to reach a number wins, Use it as the final score, Change it when…, Start at…, private/public/show… | Value drawer: Details (start, who sees, shown) · Can do › When tiles · the End tile "Reaches N" |
| Game: How does it end?, Who goes first?, comfort items, Add a question/value/stage/action/routine/calc/always-rule | End box; Start box "First: [seat 1 ▾ / random]"; Comfort moves to Step › Feel and Game › Table; adding happens through the palette or Index [+] |
| Organise (Rename, Duplicate, Move to, Where used, Delete) | Drawer header name field; footer Copy, Used in, Delete (free table §5.5) |

`menus.ts` stays as the command palette's catalogue (Ctrl+K), so experts lose nothing.

### 4.8 Errors and Problems point at the control

- **One problem in plain words, attached to its control.** New `problemWords.ts` maps the engine messages
  (`DefinitionLoader`, validator) to one sentence and a **target**: a step, a Move tab, a When card row or a tile.
  "phases[4] has no actions … goto" becomes, on the step box, "**Not reached** · Nothing leads here [Connect]" or
  "**Stuck** · No moves and no Next [Set Next]".
- **Problems panel rows** read "‹Thing› · ‹what is wrong› [Show]". Show selects the step or opens the drawer tab and
  focuses the exact chip (paths map to `data-dz-slot` ids). No JSON paths on screen.
- **Disabled tiles say why under the tile** in small text ("Needs a number column") with a link that does it ("Add
  column"). A tooltip is not enough for keyboard or touch.
- **The run checker** (`gamecheck` through `simulateApi.ts`, `stuckCheck.ts`) adds "Never fired in 50 games" on a When
  card as a quiet badge.

### 4.9 Try it shows which rule fired

- The step that is now running is lit in the Turn strip (Rules) and in a mini strip on Try it's header.
- "What happened" lists the move, then each When card that fired by its sentence ("A 2 was played ▸ Bob draws 2"), each
  with [Open] to that card. "ran its effect" is removed.
- While a Try session is open, each card shows "fired N×" (§4.3 sketch). A Move refused shows the If row that refused it,
  highlighted in the card.
- Needs a fired-rule trace from the preview API. If `previewApi` does not already return rule ids per event, this is
  the one engine-side addition in this plan (step 9).

### 4.10 Text removed

- All sentence "kind" selects.
- The "Name" fields on rules, stages and actions (kept in Fine-tune and Advanced).
- "Stages, in the order they run…" (screen-reader text stays, rewritten), "Stage settings" and "Stage details".
- "Also when done" and its InfoButton.
- "No actions yet." with its info text, "Not used yet", "Choices (n)", "What does the player give?" and its tooltip.
- "Choose where the choices come from", "Gives back", "The result is", "Names passed in".
- Every "Blocks or text" and "Back to sentences".
- Recipe dialog paragraphs.
- "Turn comfort" as a list row.
- "Other rules / Values / Questions / Routines / Calculations" group headings.

Headings left: the step names, "Moves", "When", "Next", "Clock", "Picks", "Allowed if", "Does", "Feel".

---

## 5. What must not be lost

1. **Every rule kind stays reachable**, in plain controls or Fine-tune:
   - **Actions**: up to 6 picks of all 5 kinds, `require`, `effect`, `input`, `confirm`, `undo`.
   - **Phases**: `active` as an expression, `mode`, `onEnter`/`onExit`/`onResume`, `afterAll`, `resolveOrder`,
     `timeLimit`/`onTimeout`, `endTurn`, `confirm`, `enter`/`leave` stacking.
   - **Rules**: `moved`, `changed` with `var`/`of`/watched expression, `acted`, `turn`, `always` with `settle`,
     `check`, `timer`.
   - **Piece-level**: piece rules, abilities, modifiers.
   - **Questions**: prompts of every input kind, with `blocks`, `public`, `show`, `onEmpty`, time limits.
   - **Other**: procedures, functions, `compute`, `order`, teams, options with `when`, `result.score`, `endGame`.

   Index [Fine-tune only] lists any element no control can show, so nothing is orphaned.
2. **Existing games open unchanged** and are never rewritten on open. Recognising a hand-made end rule or a `goto`
   arrow is read-only. Rewiring happens only on an explicit edit, as one undo step.
3. **Generated rules stay regenerable** through `builder.blocks` (`sig`, "Edited by hand", Keep my edits / Reset).
   Fine-tune of a block rule detaches only after confirmation.
4. **Keyboard and screen reader**:
   - The Turn strip is one roving list (arrows between steps, Enter opens, Alt+arrows reorder the picture). The "+" on
     an arrow is a button "Insert a step between Auction and Bidding".
   - Each chip is a real button or select with a visible label in its accessible name.
   - ⌖ pick has a list equivalent.
   - Announcements: "Added When: a 2 is played".
   - Fix the found defects: duplicate "Actions for Play" names, "+ or another" vs "Or another condition", page scroll
     under the top bar.
5. **Phone**: the strip becomes a vertical list, panels and drawers go full screen, chips wrap, steppers replace typing,
   tap targets are ≥ 44 px, there is no horizontal scroll, and the header "⋯" is not cut off.

---

## 6. Build order

The free table owns `workshop/grid/**`, `palette/**`, `Inspector.tsx`, `sections/BoardSection.tsx`, `LeftRail.tsx` and
`menus.ts` in its steps 8–10. Its step 10 also touches `sections/RulesSection.tsx` (`ItemHeader` "⋯") and
`blocks/CanDo.tsx` (When row). The steps below avoid those files until free-table 10 has merged, except where marked
"after FT10".

**Model legend.** **R** = routine UI (sonnet). **S** = delicate state or model logic (strongest model). **E** = engine or
contract work.

| # | Step | Model | Owns | After | Prove in a browser (targets) |
|---|---|---|---|---|---|
| 1 | **Typed slots and context nouns.** The slot type comes from `env.ts`. Kind selects are replaced by typed menus of ≤ 12 grouped entries, values by chips and steppers, "by player count" on numbers. Template conditions are rewritten as subject ▸ test ▸ value. Fix the accessible name of "+ or another". | S | `sentence/Formula.tsx`, `sentence/Steps.tsx`, `sentence/Slots.tsx`, `sentence/env.ts`, `sentence/defaults.ts`, `sentence/formula.css`, new `sentence/slotTypes.ts` | now | T4 "+2" through Play › Does in **≤ 8 clicks, 0 guesses**; no select with > 15 entries on screen in Crazy Eights; 390 px has no select row wider than the screen |
| 2 | **Plain words.** Labels instead of ids in all summaries. Counted values and calculations are named by label. Brackets and "(remembered)" leave `words.ts`; unsayable parts become "worked out by hand". | R | `sentence/words.ts`, `sentence/plainText.ts`, `sentence/comments.ts`, `RuleCard.tsx` (summary lines only) | with 1 (1 does not touch these) | Checkers summaries contain no camelCase word; the roll move reads "Move your pawn [steps] spaces along Track (stops at the end)" |
| 3 | **When ▸ If ▸ Do card.** New `rules/RuleUnit.tsx` with the event menu (9 events) and the `moved`-rule writer for "Played/Arrives/Lands on". It replaces `RuleSentenceView`. The Move card frame (Picks ▸ Allowed if ▸ Does ▸ Feel) replaces `ActionSentenceView` and drops `StageFields`/`ActionFields` from view (Fine-tune only). | S | new `rules/RuleUnit.tsx`, `rules/MoveCard.tsx`, `rules/events.ts`, `rules/rules.css`; `RuleCards.tsx`; `InputMapping.tsx`; `ComfortCard.tsx` (action/stage parts) | 1 | T4 by a When card in **≤ 7 clicks**; an `acted` rule is never created for "when a card is played"; Try it shows the draw-two |
| 4 | **Turn strip and flow model.** `flowModel.ts` reads literal `goto`/`enter`/`leave` from all scripts into arrows, marks Not reached, and inserts a step by rewiring literal targets. `FlowStrip.tsx` draws them with keyboard reordering. Unit tests on all 18 examples. | S | new `flow/flowModel.ts`, `flow/flowModel.test.ts`, `flow/FlowStrip.tsx`, `flow/flow.css`; `RulesList.tsx` (strip replaces the stage rows) | now | T5: insert a step between Bidding and Scrap in Brownout in **≤ 3 clicks**, reached in Try it; the 18 examples draw with no false "Not reached" |
| 5 | **Rules section = Turn + step panel + Index.** The step panel holds Who, Moves, Next, When and Clock. Index with filter chips replaces the groups. End box. Remove Stage settings/Stage details duplication, the LooseView text and the group InfoButtons. | R | `sections/RulesSection.tsx`, `sections/rules.css`, `RulesList.tsx` (Index), `RuleCard.tsx` (ActionCard frame) | after FT10, 3, 4 | T6 simultaneous: new step "Everyone secretly", Move from hand, reveal to a place, reached from step 1, in **≤ 8 clicks**; timer in **2 clicks** with "When time runs out" as a When card |
| 6 | **Can do lists existing moves; When tiles open RuleUnit.** "Already: Move, Jump (hand-made)", the Replace/Add alongside choice, and a Range control on the painter. | R | `blocks/CanDo.tsx`, `blocks/MovePainter.tsx`, `blocks/mech/verbs.ts` | after FT10, 3 | T3: kings move up to 2 along a line in **≤ 6 clicks**, with no duplicate Move in the stage; checkers still plays in Try it |
| 7 | **Recipes become blocks; mechanic library; generated helpers hidden.** Deal, Take turns, Draw, Play, Score, Bid, Roll and move. The library tiles come with Tricks and Secret pick (one file each). | S per mechanic | `recipes.ts`, `RecipeDialog.tsx` (retired), `blocks/registry.ts`, new `blocks/MechanicLibrary.tsx`, `blocks/mech/{deal,turns,draw,score,bid,race,tricks,reveal,auctionOrder}.ts`, `blocks/blockModel.ts` (owner mark for Index) | 3 (cards), with 5 | T1 from a truly blank game in **≤ 5 clicks**, track length changed later in **2**; T2 trick skeleton in **≤ 10 clicks**, playable 2–4 players in Try it and through `tools/gamecheck` |
| 8 | **Problems in words, with a target; reasons under disabled tiles; Hand-made recognition for End tiles.** | R | new `problemWords.ts`, `CheckPanel.tsx`, `stuckCheck.ts`, `blocks/GameEnd.tsx`, `blocks/BlockCard.tsx` | 4 | T5 error reads "Not reached · Nothing leads here [Connect]" and Show focuses the step; T4 "Points per piece" says "Needs a number column [Add column]" and the link opens the sheet; "Hand empty" lit on Crazy Eights |
| 9 | **Try it trace.** Fired When cards in What happened with [Open], "fired N×" badges, a refused move highlights its If row. Engine part: if the preview response lacks rule ids per event, add them. | R + E | `TryInsight.tsx`, `useTry.ts`, `sections/TrySection.tsx`, `previewApi.ts`; engine: `Runtime` preview trace (only if missing) plus a contract note | 3 | Play a 2 in Crazy Eights: What happened shows "A 2 was played ▸ Player 2 draws 2 [Open]" |
| 10 | **Question drawer.** Asks [player ▾] (writes the `prompt()` target in the asking step), Asked by, Clock chip. | R | `PromptCards.tsx`, `promptModel.ts` | after FT10 | T6 question to the next player in **≤ 5 clicks** without touching a step dropdown |
| 11 | **Fine-tune as the only text path.** One button per card, read-only for block-made rules, Blockly behind a toggle, and "Something else, written as a rule" removed from pick sources. | R | `sentence/Cards.tsx`, `PickFrom.tsx`, `tabs/ParamEditor` usage in `rules/MoveCard.tsx` | 3 | Brownout and Checkers open; every hand-written rule reachable through Fine-tune; no code visible elsewhere |
| 12 | **Optional contract: declarative step flow** (`phases[].next`: `"id"` or `[{ if, to }]`, used when no script moved on). This lets computed flows (`goto(nextPhase)`) be drawn and edited. | E + S | `docs/specs/engine-core-format.md` (new §), engine `Phases` runtime, `DefinitionLoader`, tests; `flow/flowModel.ts` | 4, owner decision | Brownout's computed flow drawn with arrows; existing games unchanged (same `ContentHash` when absent) |

**Biggest improvement first:** step 1 (typed slots), with step 2 alongside. Every rule screen in every game uses them,
they need no other step, and they remove most of what the owner calls clumsy. Steps 3 and 4 come next. They can run in
parallel with each other and with free-table 8–9, because they own no shared files.

**Parallel map:**
- **Now:** 1 ‖ 2 ‖ 4 ‖ FT8–9.
- **Then:** 3 (after 1).
- **After FT10:** 5 ‖ 6 ‖ 10.
- **Any time after 3–4:** 7 ‖ 8 ‖ 9 ‖ 11.
- **Last:** 12, only if approved.

**Acceptance for the whole pass:** all six tasks above at 1440 and 390 by a person who has not seen the code, with no
typed expression and the click targets in the table.

---

## 7. Open questions for the owner

1. **Rename the "Rules" tab to "Turn"?** Default: keep "Rules" (people look for it). Its content becomes the Turn picture
   and Index.
2. **Example games:** never convert them to blocks. Their hand-made rules show as plain When cards where words exist and
   as "worked out by hand" with Fine-tune elsewhere. Default: yes, no conversion. A later "Rebuild with blocks" is
   offered only per mechanic.
3. **Flow arrows from scripts only, or add a `next` key to the format (step 12)?** Default: scripts only first. Add `next`
   if more than 3 of the 18 examples cannot be drawn.
4. **Hide calculations and routines from the main list** (visible only in Index [Fine-tune only] and in "Used by")?
   Default: yes. A designer-made counted value stays visible as a Value.
5. **Blockly in the Workshop:** keep it as a toggle inside Fine-tune, or drop it there and keep it only in the classic
   editor? Default: a toggle inside Fine-tune for one release, then drop it if nobody uses it.
