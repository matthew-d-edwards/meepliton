# Designer guide: make a board or card game without code

This guide is for people who want to build a game on Meepliton and cannot write code. You build in the **Workshop**.

Open **Game designer** from the menu, then choose **New game**. Type a **Name**. Under **Start from**, choose **Blank** or a copy of an example. With **Blank**, also set the fewest and most players. Press **Create**.

## The six sections

| Section | What it is for |
|---|---|
| **Game** | Name, description, number of players |
| **Board & pieces** | The table: boards, places, pieces |
| **Rules** | The turn, what players can do, what happens, how the game ends |
| **Look** | Pictures, faces, colours, background, icons, boards and mats |
| **Try it** | Play your game from every seat |
| **Share** | Who can see it, options and add-ons |

## What a game is made of

- **Pieces** are what you play with: cards, tokens, tiles, dice.
- **Places** are where pieces sit: a draw pile, a hand, a discard pile. Each player can have their own, such as a hand.
- A **shared row** is a place that belongs to nobody, such as a market or a dealer's cards.
- **Boards** are spaces joined by links: a grid, a hex board, a track or a ring.
- **Values** are numbers or words the game remembers, such as a score.
- **Moves** are what players can do: draw, play a card, roll.
- **Steps** are the parts of a turn.

## How you work

1. **Make a thing:** a deck, a hand, a track, a die, a value.
2. **Answer its question.** Answers are often filled in. The ticked lines are what will be added. Press **Add**, **Yes** or **Add this move**.
3. **Try it** on the table.
4. **Change it.** Press a line in **Rules**, or select a thing on **Board & pieces**. **Undo** takes back one step.

**Not now** closes a question. Anything the game still needs is counted in the top bar as **to sort out**, with a button that asks again.

## The move question

Open it from a thing's **Players can…** list, from **Add a move**, or by clicking a pile or piece in **Try it**.

| Part | What you answer |
|---|---|
| **to** | Where the piece goes: a place (your own included), a shared row, a track or a grid or hex board |
| **on** | For a grid or hex board: **any empty space**, **next to one of their own** or **next to any piece** |
| **Only one piece per space** | On by default |
| **or to** | More places the player may choose instead. Offered when the pieces come from a player's own place, or when you pick both places |
| **When it arrives** | What changes. See below |
| **Name** | What the button says |
| **then their turn** | **ends**, **goes on** or **ends, finished for this round** |

With **goes on**, you also say what ends the turn: **…until they press** a button, or their total going over a number.

A move from your own cards also asks **Which cards may be played?**

If a shared place is dealt from a pile at the start, a tick box offers to refill it after each take.

**Finished for this round** means a player takes no more turns in this round.

### When it arrives

Press **+ add** on a place. Each row changes one value:

| Choose | Effect |
|---|---|
| **add** | Adds a number. Use a minus number to take away |
| **set to** | Sets the value to a number |
| **add** and a value's name | Adds another value, such as **add Turn total** |
| **for each** (tick box after **add**) | Multiplies by the pieces you count: **their own**, **any** or **another player's**, **next to it (4 sides)**, **around it (all 8)** or in a place |

A row that takes away has a ticked box **only with at least** that much. A player without enough cannot choose that place.

## Dice and buttons

Click a die in **Try it**. It asks **Let players roll Die?**

- **What it does** happens on every roll. Besides the choices above there is **add the roll**.
- **+ if the roll is…** adds a row for some faces: **If the roll is** a number, **exactly**, **at least** or **at most**. Tick **and their turn ends** if it should.
- **then their turn**: the usual three answers. Press **Add this roll**.

The **Button** tile on **Board & pieces** makes a button such as "Bank". Give it a **Name**, add rows under **Pressing it**, then press **Add this button**.

## Ending the game

Press **Add an end rule** in the top bar, or **+** under **Game end** in **Rules**. The list shows only endings your game can have, such as an empty hand or a full board.

**A new round starts — the game ends after N rounds** gives you rounds. A new round starts when nobody can act. Choose **When** to use **Everyone is finished** instead. Pieces that moves have moved go back to where they started. Set **After round** to choose how many.

Then **Who wins?** offers answers such as **Most Score**, **Highest total**, **No winner** or **Choose the winner later**. A game has one winner rule, used by every ending.

If a draw pile can run out, press **Choose what happens** in the top bar.

## Try it

**Try it** is the real table, played from every seat.

- A choice you are not allowed stays in the list with the reason, such as "Needs 2 Wood."
- **What happened** lists what your last move did. Press the pencil on a line to open the rule. **Why can't I…?** in the same panel says why each move is or is not possible.
- **Edit** makes a click open a thing instead of playing it. You can also drag a piece somewhere no move allows yet: the move question follows. Press **Done** to leave.
- **Same cards again**, **New shuffle**, **Step back** and **Play it out** help you test.
- It checks whether the game can get stuck. **Show one** plays an example.

## Worked examples

Eight games, each built from **Blank**. These are build records, so they also note problems met on the way.

| Game | Shows |
|---|---|
| [Blackjack](ui-plans/build-steps-blackjack.md) | Hit or stand, a dealer that plays by itself |
| [Trick-taking](ui-plans/build-steps-tricks.md) | Follow suit, highest card takes the trick |
| [Pawn race](ui-plans/build-steps-pawn-dash.md) | A track, a die, sending pawns back |
| [Shedding](ui-plans/build-steps-shed.md) | Match suit or rank, or draw |
| [Market row](ui-plans/build-steps-market.md) | Take a face-up card, refill |
| [Worker placement](ui-plans/build-steps-fields.md) | Several places, costs, rounds |
| [Push your luck](ui-plans/build-steps-dice.md) | Roll rows, a Bank button |
| [Tiles on a grid](ui-plans/build-steps-grid.md) | Placing on a board, scoring neighbours |

## Put things where you want

The table is a grid of **widgets**. A widget is one box on the table: a board, a pile, the turn line, the log, a note or a picture.

- **Add.** **Table parts** only show things. **Game things** also make the thing in your game. Drag a tile onto the table, or click it.
- **Move and resize.** Drag a widget, or drag its edges. With the keyboard, press Space to pick one up, then use the arrow keys.
- **Toolbar.** Select a widget to see **Edit**, **Count** (show only how many), **Off** and **Delete**. **Off** takes it off the table but keeps it in your game. **Delete** removes it.
- **The Box.** Things in your game that are not on the table sit in the **Box** under it. Drag one back onto the table.
- **Desktop and Phone.** Each has its own layout. **Phone** says **Auto** until you change it, then **Custom**. **Reset** takes it back.
- **Tidy** closes gaps.

### The drawer

Select a thing to edit it in the drawer on the side.

| Thing | Tabs |
|---|---|
| Place | Details, Look |
| Piece | Details, Look |
| Board | Paint, Set up, Details, Look |

- A piece's **Details** lists each piece and its columns, such as `rank`.
- **Paint** draws a board's spaces. **Set up** places pieces where the game starts.
- **Used in** shows where the thing is used. **Copy** and **Delete** are beside it.

A thing also has its own rules:

| List | What it holds |
|---|---|
| **Players can…** | Moves, such as draw, play or move |
| **When…** | Rules that react, such as a card arriving |
| **At start…** | What happens when the game starts, such as shuffle or deal |

Press **+** on a list and choose a line.

### Values

A piece, a place or a board keeps its values in one list. Press **+ Add a value**. Each value has a name and a kind, such as a number, a choice or yes/no. On a board, a value can belong to **Spaces** or **Links**.

### Who sees a place or board

| Setting | Choices | What it does |
|---|---|---|
| **Whose** | Nobody — shared, Each player | One for the table, or one for each player |
| **Seen by** | Everyone, Only them, Top only, Nobody | Who sees the pieces. **Only them** is for **Each player**. **Top only** shows everyone the top piece. |
| **Who sees how many** | Everyone, Only them, Nobody | Who is told how many pieces it holds |

On a board that not everyone sees, players still learn where pieces are, but not which pieces they are.

In **Try it**, hidden cards in another seat have a **who sees?** button. It changes the same setting.

A total that adds up hidden values shows nothing to a player who cannot see all of them.

## Change the rules

**Rules** shows the whole game on one page, in play order. Press a line to open and change it.

1. **Game start**: shuffling and dealing.
2. **Turn**: each step and its moves.
3. **During the game**: rules that react to things.
4. **Game end**: when it ends, who wins, and **Take-backs and end turn**.
5. **Values**, **Questions**, and **Calculations and routines**.

**Add** at the top makes a **When…**, a **Move**, a **Step**, a **Question**, a **Calculation**, a **Routine** or one of the **Extra rules**.

A rule reads **When**, **If**, **Do**. A move reads **Player chooses**, **Only if**, **Does**.

Select a step to set **Who** (one at a time; everyone, any order; or everyone secretly), a **Clock**, and **Next** (where play goes, if there is more than one step).

### Chips and the Picker

A **chip** is a small button in a rule that shows its current choice: who, how many or where. Press it to open the **Picker**. Type in **Find** to search everything. Press Enter to choose, Escape to go back.

A number box accepts a sum: numbers, your value names, `+`, `−`, `×`, `÷` and brackets. For example `your score + 2 × bonus`.

A **calculation** is a named sum you can use in many rules, such as "Hand value".

### Rules for a step

Open the step and its **Rules** fold. Choose **When**:

| When | It runs |
|---|---|
| **The stage starts** | When play arrives |
| **The stage ends** | When play leaves |
| **The stage is back in play** | When a paused step comes back |
| **Everyone has chosen** | After secret picks are carried out |
| **Time runs out** | When the clock runs out |

Rules for one event run in the order you list them.

### Extra rules

| Part | What it does |
|---|---|
| When everyone has played | The highest card wins the trick |
| Keep drawing | A shared row draws by itself up to a total |
| Secret pick | Everyone picks in secret, then all are shown |
| Take turns | The next player goes after an action |
| Bid | Each player names a number |

### Questions

A **question** is the game asking a player something and waiting. Add one with **Add**, then **Question**.

### Rule text

Most games never need it. To see the text behind a rule, open the **More** menu and choose **Show rule text**. Use it when a rule is too unusual for the cards.

## What it cannot do yet

- A game has one winner rule, not one for each ending.
- Moves along a track, or from one board space to another, have no **When it arrives** rows.
- **If the roll is** rows are for rolls, not for other moves.
- A new round does not deal again or set values back.
- A new board starts at 8 by 8. Change the rows and columns afterwards.
- Dragging in **Try it** to make a move needs a mouse. With a keyboard, use **Add a move**.
- Trading between players, loans, and "a set number of moves, then pass".
- Auction order, meaning who bids first.
- Drafting and tile matching are not ready-made. Build them from **When…** rules, or use rule text.
- Payment picks, where a player chooses how many of each kind (2 clay and 1 reed). Open **Fenlight** from the examples to see one. You cannot add a new one from scratch.

## Fix a problem

The top bar counts what is left **to sort out**: problems and unfinished choices. Press the count to read each one. A tick means there are none. Many have a button that fixes them.

## Add art

Open **Look**.

- **Pictures**: add, rename and replace. Drag them in, paste them or choose files.
- **Faces**: Plain, Picture with name, or Full picture.
- **Colours** and **Background**. **Match my art** takes colours from a picture and warns about hard-to-read words.
- **Icons**: give a word such as `:coin:` a small picture.
- **Boards**: place spaces by hand on a picture.
- **Mats**: put a picture behind a place.

Pictures can be PNG, JPEG, WebP or GIF. A picture sheet cuts one image into a grid, such as a whole deck.

## Options and add-ons

In **Share**, an **option** lets the host choose before a game starts: a toggle, a list or a number. An **add-on** is a separate game that extends another.

## Share and play with friends

Choose **Play now** (or **Save and play**). You get a join code to send to friends.

In **Share**, a game is **Private** (only you and people you add) or **Public** (anyone with an account can find it). A game with problems cannot be made public. Add people as **Editor** (can change it) or **Tester** (can only play).

Games already being played keep working if you edit or delete the game.

## Limits

| What | Limit |
|---|---|
| Players | 1 to 8 |
| Pieces in one game | 2,000 |
| Spaces on one board | 400 |
| Links on one board | 3,000 |
| Widgets on one table | 150 |
| Size of the game's text | 256 KB |
| Picture size | 3 MB each, 4,096 by 4,096 pixels |
| Pictures per game | 120 (40 MB in total) |
| Pictures per owner | 200 MB in total |
| Cells in one sheet | 400 (at most 40 by 40) |
| Open questions | 20 per player |
| Timers running at once | 20 |
| "When this changes" rules that watch a count | 40 per game |

If you hit a limit, the Workshop says which one and what to change.

For the exact rules behind all of this, see [the engine contract](specs/engine-core-format.md).
