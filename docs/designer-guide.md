# Designer guide: make a board or card game without code

This guide is for people who want to build a game on Meepliton and cannot write code. You build in the **Workshop**. You never have to read or write the game's underlying text.

Open **Game designer** from the menu, then choose **New game**. Start from a starter or from a copy of an example.

## The six sections

| Section | What it is for |
|---|---|
| **Game** | Name, description, number of players, starters |
| **Board & pieces** | The table: boards, places, pieces and where everything sits |
| **Rules** | The turn, what players can do, when things happen, how the game ends |
| **Look** | Pictures, faces, colours, background, icons, boards and mats |
| **Try it** | Play your game from every seat |
| **Share** | Who can see it, options and add-ons, play with friends |

## What a game is made of

- **Pieces** are the things you play with: cards, tokens, tiles, dice.
- **Places** are where pieces sit: a draw pile, a hand, a discard pile. A place belongs to the whole table or to each player.
- **Boards** are places made of spaces joined by links: a grid, a hex board, a track or a ring.
- **Values** are numbers or words the game remembers, such as a score.
- **Moves** are what players can do: draw, play a card, pass.
- **Steps** are the parts of a turn. Each step says who acts and which moves are allowed.

## Make a card game in ten clicks

1. In **Game**, pick a card game starter.
2. Open **Board & pieces**. The table is already set out.
3. Select the deck. A drawer opens on the right with the cards' **Sheet**. Add a column, such as `rank`, and fill it in.
4. Select the deck, open **Can do** and press **Play** or **Draw**. Answer the few questions it asks.
5. In **Rules**, choose **Add**, then **Mechanic**, then **Deal**. Say how many cards each player gets.
6. In **Rules**, open **Game end and scoring**. Pick when the game ends and who wins.
7. Open **Try it** and play a round.

If something goes wrong, press **Undo**. Every change is one undo step.

## Put things where you want

The table is a grid of **widgets**. A widget is one box on the table: a board, a pile, the turn line, the log, a note or a picture. Nothing appears on the table unless you put it there.

- **Add.** Open the palette. **Table parts** (Title, Turn, Players, You, Log, Actions, Clock, Values, Button, Text, Picture, Tabs) are only things to show. **Game things** (Board, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value) also make the thing in your game. Drag an item onto the table, or click it.
- **Move and resize.** Drag a widget, or drag its edges. With the keyboard, press Space to pick one up, then use the arrow keys.
- **Toolbar.** Select a widget to see its few buttons: **Edit**, **Count** (show only how many), **Off** and **Delete**. **Off** takes it off the table but keeps it in your game. **Delete** removes it from the game.
- **The Box.** Everything in your game that is not on the table sits in the **Box** under the table. Drag a chip from the Box onto the table to put it back.
- **Desktop and Phone.** Each has its own layout. The desktop grid is 24 columns wide. The phone grid is 8. The phone layout says **Auto** until you change it, then **Custom**. **Reset** takes it back to automatic.
- **Tidy** packs the widgets upward to close gaps.

### The drawer

Select a thing to edit it in the drawer. Every thing has the same few tabs.

| Thing | Tabs |
|---|---|
| Place | Details, Can do, Look |
| Piece | Sheet, Can do, Look |
| Board | Paint, Set up, Details, Look |

- **Paint** draws the spaces and colours of a board. **Set up** places pieces where the game starts.
- **Can do** shows what players can do with the thing, as tiles such as Move, Play and Draw.
- The drawer's footer has **Used in** (where the thing is used), **Copy** and **Delete**.

## Make a rule

In **Rules**, the **Turn** is a picture of play: a start, your steps in order, and an end. Select a step to see:

- **Who**: one player at a time, everyone in any order, or everyone secretly and then reveal.
- **Clock**: a time limit, or off.
- **Moves**: what players can do in this step.
- **Next**: where play goes after the step.

A rule is a card that reads **When**, **If**, **Do**: when a card is played, if its rank is 2, the next player draws two. Choose **Add**, then **When…**, and fill in the three parts. Every part is a menu or a number, with no typing.

**Add** also makes a **Move**, a **Step**, a **Question** or a **Value**.

### Mechanics

**Add**, then **Mechanic**, opens ready-made parts. Each asks a few questions and keeps its settings, so you can change them later.

| Mechanic | What it does |
|---|---|
| Deal | Gives every player the same number of pieces when the game starts |
| Draw up to | Refills a hand to a set size |
| Tricks | Play a card each, follow suit, the winner takes the trick |
| Secret pick | Everyone picks in secret, then all are revealed |
| Take turns | Sets the order of play |
| Points per piece | Scores each piece by a number you give it |
| Bid | Players bid, and the highest wins |

### Game end and scoring

Choose **Game end and scoring** to pick when the game ends (such as a pile or hand running empty, a score reaching a number, or after some turns) and who wins (most, fewest or points per piece). A rule you wrote by hand that already does this shows as **Hand-made**.

### Questions

A **question** is the game asking a player something and waiting. Add one with **Add**, then **Question**. Choose who answers and what the answers are, then say what each answer does. Open **Asked by** to see which rules ask it.

### Taking moves back and ending turns

Under **Turn comfort** in Rules, choose whether players can take moves back and how a turn ends. A move cannot be taken back if it used chance, showed the player something new or started a clock.

### Index

The **Index** lists every rule, value and question in one place. Use its filters to find one. Calculations and routines appear under **Fine-tune**.

### Fine-tune

Each rule card has one **Fine-tune** fold. It is the only place that shows the rule as text or blocks. Most games never need it. Use it when a rule is too unusual for the cards.

## What still needs Fine-tune

Some common things are not ready-made yet:

- **Roll and move along a track** is a starter on the **Game** screen, not a mechanic. It writes ordinary rules once. Change the track length later by editing those rules in Fine-tune.
- **Auction order** (who bids first) is not a mechanic. Bid gives you the bidding. Turn order from a value, such as fewest towns first, needs Fine-tune.
- **Deal** works only at the start of the game. Dealing again each round needs a rule.
- **Rounds, push your luck, drafting and tile matching** are not mechanics. Build them from When cards, or use Fine-tune.
- **A Move you wrote by hand** is shown as **Hand-made**. Pressing a Move tile asks whether to replace it or add alongside.

## Fix a problem

The button at the top says "No problems", or counts them. Open it to see each problem as a plain sentence about a named thing.

- **Show** takes you to the thing and highlights the part to change.
- Some problems also have a button that fixes them, such as **Connect** for a step nothing leads to.

A disabled tile says why, under the tile. A step that nothing leads to is marked **Not reached**.

The Workshop also checks whether a game can get stuck. **Show one** plays out an example.

## Add art

Open **Look**. Each tile opens one job.

- **Pictures**: add, rename and replace pictures. You can drag them in, paste them or choose files.
- **Faces**: choose Plain, Picture with name, or Full picture for a piece.
- **Colours** and **Background**: set the look of the table. **Match my art** takes colours from a picture and warns about words that are hard to read.
- **Icons**: give a word such as `:coin:` a small picture. Type it in any label, question or message.
- **Boards**: place spaces by hand on a picture.
- **Mats**: put a picture behind a place.

Pictures can be PNG, JPEG, WebP or GIF. A picture sheet cuts one image into a grid, such as a whole deck.

## Try it

Choose **Try it** to play the real table from every seat. Under the table:

- **What happened** lists what your last move did, step by step. Select a line to jump to the rule.
- **Why can't I...?** shows, for each seat, every move and whether it is possible now. For a move that is not, it says why.

## Options and add-ons

In **Share**, an **option** lets the host choose before a game starts: a toggle, a list of choices or a number. Anything you add can be switched on or off by an option. An **add-on** is a separate game that extends another. It holds only what it adds or replaces.

## Share and play with friends

Choose **Play now** (or **Save and play** if you have unsaved changes). You get a join code to send to friends.

In **Share**, a game is **Private** (only you and people you add) or **Public** (anyone with an account can find it in the lobby). A game with problems cannot be made public. Add people as **Editor** (can change the game) or **Tester** (can only play). You can also allow copies.

Games that people are already playing keep working if you edit or delete the game.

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
