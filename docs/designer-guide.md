# Designer guide: make a board or card game without code

This guide is for people who want to build a game on Meepliton and cannot write code. You build in the **Workshop**.

Open **Game designer** from the menu, then choose **New game**. Type a **Name**. Under **Start from**, choose **Blank** or a copy of an example. With **Blank**, also set the fewest and most players.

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
- A **shared row** is a place that belongs to nobody, such as the pile in the middle or a dealer's cards.
- **Boards** are spaces joined by links: a grid, a hex board, a track or a ring.
- **Values** are numbers or words the game remembers, such as a score.
- **Moves** are what players can do: draw, play a card, pass.
- **Steps** are the parts of a turn. The Workshop also calls a step a **stage**.

## How you work

1. **Make a thing:** a deck, a hand, a track, a move.
2. **Answer its question.** The Workshop asks when it needs to know, with an answer often filled in. Read the ticked lines: they are what it will add. Then press **Add** or **Yes**.
3. **Try it** on the table.
4. **Change it.** Press a line in **Rules**, or select a thing on **Board & pieces**. **Undo** takes back one step.

A question you leave is not lost. The top bar shows what is still **to sort out**, with a button that asks again, including who wins a trick.

**Finished for this round** means a player takes no more turns in this round: they stood, went over or passed.

## Example 1: Blackjack

Each player hits or stands. Then a dealer plays by itself.

1. **New game**: **Blank**, 1 to 5 players, **Create**.
2. **Board & pieces**, **Deck**. Set 2 decks. Choose **Number cards count their number**. J, Q and K count 10. An Ace counts 1 or 11, with a best total of 21. Press **Add**.
3. **Try it**. Click the draw pile. It asks **Let players draw from Draw pile?** Set **Name** to `Hit` and **then their turn** to **goes on**. In **…until they press**, type `Stand`. Leave **or their Total of points goes over** ticked, with 21. Set **Their hand is seen by** to **everyone**. Press **Yes**.
4. In **Try it**, click the draw pile, then **Draw pile: At start…**. Under **At start…**, press **+** and choose **Deal**. Change the number to 2.
5. **Board & pieces**, **Hand**. Choose **Nobody — shared**, name it `Dealer`, press **Add**.
6. On the Dealer's panel, under **At start…**, press **+** and choose **Deal 1 face down from Draw pile**.
7. It asks **Does Dealer play by itself after the players are finished?** Leave 17 and press **Yes**.
8. Then it asks **When Dealer stops: who wins?** Choose **Everyone who beats Dealer's total**.
9. Under **At start…**, press **+** again and choose **Deal 1 face up from Draw pile**.
10. **Try it** and play a hand. **Draw** at the end means nobody beat the dealer.

## Example 2: a trick-taking game

Play one card each. Follow suit if you can. The highest card takes the trick.

1. **New game**: **Blank**, 3 to 4 players, **Create**.
2. **Board & pieces**, **Deck**. Choose **High card: 2 low … Ace high** and press **Add**.
3. **Rules**. Under **Game start**, press **+** and choose **Draw pile**, then **Deal (adds a Hand)**. Each player gets 5.
4. Under **Turn**, press **+ Move** and choose **Play a card from Hand**.
5. In the question, keep **A new shared row** called `Played`. Choose **Must match the suit of the first card in Played, if they can**. Press **Yes**.
6. It asks **When every player has put one card in Played**. The answers are filled in: the highest card of the first card's suit wins it, and that player scores 1 and plays next. Press **Yes**.
7. It asks **Who wins?** for when every hand is empty. Choose **Most Score**.
8. **Try it** and play a few tricks.

## Example 3: a pawn race

Roll, then move one of your pawns. Land on another pawn to send it back.

1. **New game**: **Blank**, **Create**. It starts with 2 to 4 players.
2. **Board & pieces**, **Track**. Keep 20 spaces and press **Add**.
3. **Pieces**. Set **How many** to 2 and press **Add**. They are for **Each player** and start off the table.
4. On the piece's panel, under **Players can…**, press **+** and choose **Move a piece along Track**.
5. Under **Landing on another player's piece**, choose **Sends it back to where it started**. Press **Yes**. This also adds a die, a **Roll** button and passing when no piece can move.
6. Press **Add an end rule** in the top bar, or **+** under **Game end** in **Rules**. Choose **All of a player's pieces are on the last space of Track**.
7. **Try it**: press **Roll**, then click a pawn.

## Example 4: a shedding game

Match the suit or rank of the top card, or draw. First empty hand wins.

1. **New game**: **Blank**, **Create**.
2. **Board & pieces**, **Deck**, **High card: 2 low … Ace high**, **Add**.
3. **Hand**, **Add**. Each player gets one that only they see.
4. **Rules**. Under **Game start**, press **+** and choose **Draw pile**, then **Deal**. Each player gets 5.
5. Press **+ Move** and choose **Play a card from Hand**. Make a new shared row called `Discard pile`. Set **Name** to `Play a card`. Choose **Must match the suit or rank of the last card in Discard pile**. Press **Yes**.
6. Under **Game start**, press **+**, then **Discard pile**, then **Deal 1 face up from Draw pile**.
7. Press **+ Move** and choose **Draw from Draw pile**. Choose **Another thing they can do, instead of Play a card**. Name it `Draw a card` and press **Yes**.
8. Under **Game end**, press **+** and choose **A player's Hand is empty**.
9. The top bar says the draw pile can run out. Press **Choose what happens**, then **They can no longer draw**.
10. Choose **Fewest cards in Hand wins** for when nobody can do anything.
11. **Try it**. A card you cannot play is dimmed. Click it to see why.

## Put things where you want

The table is a grid of **widgets**. A widget is one box on the table: a board, a pile, the turn line, the log, a note or a picture.

- **Add.** **Table parts** only show things. **Game things** also make the thing in your game. Drag a tile onto the table, or click it.
- **Move and resize.** Drag a widget, or drag its edges. With the keyboard, press Space to pick one up, then use the arrow keys.
- **Toolbar.** Select a widget to see **Edit**, **Count** (show only how many), **Off** and **Delete**. **Off** takes it off the table but keeps it in your game. **Delete** removes it.
- **The Box.** Things in your game that are not on the table sit in the **Box** under it. Drag one back onto the table.
- **Desktop and Phone.** Each has its own layout. **Phone** says **Auto** until you change it, then **Custom**. **Reset** takes it back.
- **Tidy** closes gaps.

To let players put a piece onto a board, switch on **Edit** in **Try it** and drag one from its place onto a space. Choose which spaces take it (empty, next to their own, next to any piece) and what changes, for example +1 **for each** of their own tiles next to it.

### The drawer

Select a thing to edit it in the drawer on the side.

| Thing | Tabs |
|---|---|
| Place | Details, Look |
| Piece | Sheet, Look |
| Board | Paint, Set up, Details, Look |

- The **Sheet** lists each piece and its columns, such as `rank`.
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

**Add** at the top makes a **When…**, a **Move**, a **Stage**, a **Question**, a **Calculation**, a **Routine** or one of the **Extra rules**.

A rule reads **When**, **If**, **Do**. A move reads **Player chooses**, **Only if**, **Does**.

Select a step to set **Who** (one at a time; everyone, any order; or everyone secretly), a **Clock**, and **Next** (where play goes, if there is more than one step).

### Chips and the Picker

A **chip** is a small button in a rule that shows its current choice: who, how many or where. Press it to open the **Picker**. Type in **Find** to search everything. Press Enter to choose, Escape to go back.

A number box accepts a sum: numbers, your value names, `+`, `−`, `×`, `÷` and brackets. For example `your score + 2 × bonus`.

A **calculation** is a named sum you can use in many rules, such as "Hand value".

### Rules for a stage

Open the step and its **Rules** fold. Choose **When**:

| When | It runs |
|---|---|
| **The stage starts** | When play arrives |
| **The stage ends** | When play leaves |
| **The stage is back in play** | When a paused stage comes back |
| **Everyone has chosen** | After secret picks are carried out |
| **Time runs out** | When the clock runs out |

Rules for one event run in the order you list them.

### Extra rules

| Part | What it does |
|---|---|
| Draw up to | Refills a hand to a set size |
| When everyone has played | The highest card wins the trick |
| Keep drawing | A shared row draws by itself up to a total |
| Secret pick | Everyone picks in secret, then all are shown |
| Take turns | The next player goes after an action |
| Bid | Each player names a number |

### Questions

A **question** is the game asking a player something and waiting. Add one with **Add**, then **Question**.

### Rule text

Most games never need it. To see the text behind a rule, open the **More** menu and choose **Show rule text**. Use it when a rule is too unusual for the cards.

## What is not ready-made

- Trading between players, loans, and "a set number of moves, then pass".
- Auction order, meaning who bids first.
- Rounds, push your luck, drafting and tile matching. Build these from **When…** rules, or use rule text.
- Payment picks, where a player chooses how many of each kind (2 clay and 1 reed). Open **Fenlight** from the examples to see one. You cannot add a new one from scratch.

## Fix a problem

The top bar counts what is left **to sort out**: problems and unfinished choices. Press the count to read each one. A tick means there are none. Many have a button that fixes them.

**Try it** also checks whether the game can get stuck. **Show one** plays an example.

## Add art

Open **Look**.

- **Pictures**: add, rename and replace. Drag them in, paste them or choose files.
- **Faces**: Plain, Picture with name, or Full picture.
- **Colours** and **Background**. **Match my art** takes colours from a picture and warns about hard-to-read words.
- **Icons**: give a word such as `:coin:` a small picture.
- **Boards**: place spaces by hand on a picture.
- **Mats**: put a picture behind a place.

Pictures can be PNG, JPEG, WebP or GIF. A picture sheet cuts one image into a grid, such as a whole deck.

## Try it

**Try it** is the real table, played from every seat.

- **Edit** makes a click open the thing instead of playing it.
- **New shuffle** deals again. **Same cards again** repeats the last deal.
- **What happened** opens a panel. It lists what your last move did. Press a line to jump to the rule.
- **Why can't I...?** in the same panel says why each move is or is not possible.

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
