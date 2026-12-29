# Designer guide: make a board or card game without code

You build a game in the **Studio**: open **Game designer**, press **New game**, name it. Everything is done on the screens. Nothing here needs code.

## What a game is made of

A game is a list of **objects**. Every object has the same three parts.

| Part | What it is |
|---|---|
| **Properties** | Values the object holds: a number, text, yes/no, a word from a list, a player, a piece, a place or space |
| **Methods** | What a player can do with it. A method is a button, or a press on a piece |
| **Events** | What the object listens for: the game starts, a turn starts, a stage starts or ends, a property changes, a piece arrives or leaves, an event you named |

A method or an event runs a **ruleset**: a numbered list of lines, read top to bottom.

The objects are in the list on the left.

| Object | Use it for |
|---|---|
| **Game** | Player count, teams, values of the whole game, settings chosen before play, buttons anyone can press, shared rulesets |
| **Player** | Values every player has (Coins, Score) |
| **Stages** | Parts of a round. Each stage says who acts and which methods are allowed |
| **Pieces** | A kind of piece (Card, Tile, Worker). Its rows are the pieces; its columns are their properties |
| **Places** | Where pieces are: a pile, a row, a hand, a board |

**+ Stage**, **+ Piece kind** and **+ Place** make the thing at once, open its page and select its name, ready to type. The name is the page's heading: press it to rename.

On a phone the same three areas are tabs: **Objects**, **Edit**, **Try it**.

## Pieces

Press **+ Piece kind**. Add a property for each thing that differs between pieces (Worth, Colour). Add pieces one at a time with **+ Piece**, or all at once: give a number property **from** and **to**, and **of every** makes one for each value. A kind with no properties just asks **How many**.

**Starts in** says where the pieces are when the game begins. Choose **a new place each player has** when every player gets their own. For pieces that start on a board, tick **one set for each player** instead. Shared pieces on a board have **One on each space, in order**, with a tick for **shuffled when the game starts**.

**Starts face down** lasts until the piece is turned up or moved. After a move, the place's **Who sees the pieces** decides. So a deck that takes cards back should be seen by **nobody**.

## Places

Press **+ Place**, then choose:

- **Spaces**: none (a pile, side by side, or a hand), a row or grid of squares, a hex grid, a ring, or ones you link yourself. A row of five spaces is **a row or grid of squares** with 1 row and 5 columns. A property painted on spaces gives each its own value, and rules can read it ("the chosen space's Worth").
- **Who has one**: everyone shares one, or each player has their own.
- **Who sees it**: everyone, only its player, nobody. Pieces nobody may see show their backs and a count.

A place with spaces is a board. Any place, a board too, can be one that **each player has their own** of: the table draws yours large and the others' beside it, and rules say "my Plot" or "each player's Plot". A piece kind with one set for each player can start on a space of its player's own board.

Lay a place out as a **square grid that grows** (or a hex grid that grows) and it has no fixed size; choose what it **starts with one** of in the middle: whenever a piece lands on a space, the empty spaces around it appear and can be chosen next.

On a linked board press **+ space**, tick **link two spaces** and press both; type a link's cost on its line. A board's spaces can have properties too: painted on (set by pressing spaces) or changing in play.

A link can have properties as well: choose **On: each link** (a number, a yes/no, a player who owns it). A method can ask for **a link on** the board, rules Set the chosen link's properties, and a value can count links, find **the longest chain of** links, or test that one space **is joined to** another **through links where…**. A link whose property is a player is drawn in that player's colour.

In a game with a square board, a piece kind with four fixed properties for its sides can be turned: open **Sides that turn**, say which property is up, right, down and left, and press **Add Turned and Facing**. Rules add 1 to Turned to turn it, and read Facing up, right, down and left to see what now points each way.

## Properties

Type the name and press Enter. Choose the **Type**. **Value** is one of:

- **set by rules**: give it a starting value. A word from a list can start as **nothing**, be set to **nothing** and be tested for it (the suit led, until someone leads).
- **worked out from…**: you write how it is worked out once, and it is always up to date (a price that falls as a pile empties).

Tick **On the table** to show it to the players.

A player property also has **Who sees it**, for hidden choices:

- **everyone (choices made at once: once all are in)**: when everyone acts at once, nobody sees a choice until all have chosen.
- **only its player, never shown**.

**Chosen before play** (on Game) are settings: yes/no, a number, or one of a list. Whoever starts a table chooses them. A method or a row can be in the game **only when** a setting has a value: that is how a variation or an add-on is made.

## Methods

Type a name under **Methods**. A method on Game is a button. A method on a piece kind is a press on a piece **From** a place. To have it choose a second thing, press **+ and…** beside the first choice. On a button, press **+ ask for…**.

- **It can ask for**: a piece or several pieces from a place, a space or a link on a board, a number, a player, one of a list, one of the places. A rule under the choice (**Which piece**, **Which player**) says what may be chosen.
- **Ask to confirm**: the player answers yes or no first.
- **Players can take back their move until the turn ends** is a tick on Game.

## Lines

Add a line with **+ line in …**. Each line is a sentence made of dropdowns that list only what your own objects provide.

| Line | Does |
|---|---|
| **If…** | Tests something, then does what follows (**then…**, **then also…**). **+ and**, **+ or**, **+ otherwise**, **+ otherwise if**. Tick **stop here** to end the ruleset there |
| **Refuse…** | Stops the method with a reason the player sees. Refuse lines are checked first |
| **Set**, **Add**, **Subtract** | Change a property |
| **Move** | Move a piece, the top of a place (**how many** says how many), or everything in a place or on a board, to a place or space. **its owner’s** Supply sends each back to whoever owns it. **each player’s** Hand deals that many to everyone; it is not offered for everything in a place |
| **Remove** | Take a piece out of the game |
| **Turn face up or down**, **Shuffle** | Turn pieces face up (for everyone or one player) or face down; shuffle a place |
| **For each** | Repeat lines for each player, piece or space, with a filter, or for each place that has a value of one name (each place with Points). A board can be gone through by what its spaces have: **each row of Field**, each column, each value you painted; a **+ where** inside compares a space's row with **that row**. A method can ask the player for one of the places, and **the only player with the most…** pieces in a place wins it |
| **Run** | Run another ruleset |
| **Raise** | Make a named event happen; every object listening for it runs its ruleset |
| **Go to stage** | Change stage |
| **End the turn** | Choose who is next: the next player, or any player you can name (**who played the highest…**) |
| **A player loses** | Put one player out |
| **End the game** | Say who wins: a player, whoever has the most or least of a property, or **the team with the most** of a player property |

Values can be counted and worked out in the line: **a random roll from … to …**, the number of, the total of, the highest, the lowest, +, −, ×, the steps between two spaces, the biggest group of spaces that match. If a list property holds whole numbers and you need it in a sum, pick it and choose **make it a number**.

Conditions are the same everywhere: in **If**, **Refuse**, and after **+ where** on any set. **+ and** and **+ or** add a test; mixing them brackets the last one.

A line that is not finished says **Needs…** and what it needs. Lines run top to bottom, and a line is marked when the order defeats it: it reads a place emptied above it, or ends the game before what it goes by has changed. A branch that leaves the turn open while another ends it says **Turn stays**, with **+ End the turn** beside it.

In rules, a space's **row** and **column** count from 0: the top left space is row 0, column 0. Screens name the same space "row 1, column 1".

## Stages

A game starts with one stage. Add more with **+ Stage** when a round has parts (bid, buy, build). In each stage choose who acts (the current player in turn, anyone in any order, everyone at once).

The stage's page lists every method, open to edit. Tick the box beside each one the stage allows. **+ method on Game**, or **+ method on** a piece kind, makes a new one there. A method with no lines is marked **Does nothing yet**.

If the player whose turn it is has nothing they can do, the turn passes on and the log says so. Add **the current player can do nothing** on the Game page to do something else. For a piece in a shared place (a trick, a market), **who played** it names the player who last moved it.

## Teams

On Game, choose **partners sit opposite**. The game is then for 4 players. Rules can say "my partner" and "my partner's Pile". To score by team, keep the score on a player property and show it **On the table**: the table shows each team's total. End with **the team with the most** of that property.

## How it looks

A look is set on the thing it belongs to, under **Look** in its Properties. Try it shows every change as you make it.

- **Game**: pick a theme or set its colours (table, panels, text, accent, pieces, backs), a typeface, the table's surface and the pattern on backs. Give it a table picture, a back for every piece, a cover and one line for the lobby. **Pictures** holds the game's pictures: add several at once (choose, drop or paste PNG, JPEG or WebP; what a camera notes about a photo, such as where it was taken, is removed), rename, replace or delete them. A picture something shows cannot be deleted until that is changed.
- **Piece kind**: its shape (card, wide card, tile, token, block, pawn, die), its size and its own back. **Its face shows** lists what is on the face: a property, its owner, its own picture or something the same on every piece, shown as words, a badge, that many symbols, a colour or a picture, in a band, a corner, the middle or the whole face. A property shown as a picture or a colour has one for each of its values; a picture named after a value ("lamp" for Lamp) is found by itself.
- **Place**: the picture under it, **In a frame** to set it in a tray, **Write its name** to show or hide its name.
- **Board**: the picture under it, its frame and name. **Repeats** makes the picture the ground, copied under the spaces; use it for a board that grows. **Its spaces are drawn** filled, as outlines, round or not at all (pieces then sit on the picture). **Their words go** below, above, in the middle, or are not written. **Its spaces show** lists what its spaces have: each as words, as a picture for each value (pictures named after the value are found by themselves), or as nothing. Once a board has a picture, the picture is shown with the spaces over it. On a map you drew, drag each space to its spot, or focus it and use the arrow keys (Shift for bigger steps); type a name for each space in the list above. On a grid, hexes or a loop, set where the spaces start and how much of the picture they take.
- **A number of the game or a player**: **On the table** as a number, a die, a track or tokens, with a picture of its own beside it or as the token.

Pieces slide to where they are moved and turn over as they are dealt; not for anyone who has asked their device for less motion. Every move is written in the game log. The player who moved reads what they did and chose; everyone else reads only what they saw change at their own table.

If a move turns a piece face up and then face down again, those who saw it see it briefly, and the log says so. A typed number outside its range is refused, and the message gives the range.

## The table

Every game's table is one grid: 24 columns on a desktop, 8 on a phone. Each thing on it is a rectangle: the strip of moves,
each board, each shared place, your own places, your seat, the other players' seats, shared values, the log.

You do not have to arrange anything. A new game arranges itself: the strip across the top, boards big on the left with the
seats and log beside them (or, with no board, the other players across the top and the shared places centred), and your
own hand along the bottom edge. Pieces are drawn as large as their rectangle allows. On a phone each rectangle is as tall as what is in it, so nothing is cut off.

To change it, press **Table** in the top bar. The table fills the page with a dashed handle over each thing.

- **Move**: drag a handle, or focus it and press the arrow keys.
- **Resize**: drag the yellow corner, or focus it and press the arrow keys.
- **Hide**: the Hide button on a handle. A hidden thing gets a **Show** button in the bar.
- **Desktop / Phone**: two arrangements. The phone one follows the desktop one until you move something on Phone.
- **Automatic**: gives up your arrangement for that screen and lets the table arrange itself again.
- **Add others'…**: puts the other players' copies of a place (their hands, their tableaux) on the table as one rectangle
  of its own, instead of inside their seats.

Dropping a thing on a neighbour swaps the two when there is room; otherwise what it lands on moves down. Nothing can
overlap. Each place you have per player appears as "(mine)"; the others' are in "Other players" unless you add them.
Press **Table** again to go back to playing in Try it. Undo works on every move.

Three things the table does by itself:

- A value that holds a player, a piece or a place (the dealer, the guarded shelf, the last card played) marks that seat,
  piece or place on the table with its name.
- A board with no picture sits on a textured mat that grows with the board.
- A move writes a sentence in the log for the player who made it: "Bob: Claim Harbour – Mill". Everyone else reads what they saw change: "Bob: Coins 3 → 2; Alice's turn".

## Try it

The table on the right plays the game as you build it. Choose the number of players and the settings, switch **Seat** to play each player, **Step back** to undo a move, **New shuffle** for a new deal.

## Play with friends

Your game saves by itself. Go back to **Games**, and press **Play** on the game's card. If the game has settings you choose them, then share the room code or link. Set the game to **Public** to let everyone in the group start a table.

## What it cannot do yet

- Choosing one face-down piece by where it lies: hidden pieces are offered as a list of buttons, not as backs to press.
- Turning a piece on a hex grid.

## Checking a game

`dotnet run --project tools/gamecheck -- <file> 100` plays 100 random games of a definition for each player count and reports dead ends and rule errors.
