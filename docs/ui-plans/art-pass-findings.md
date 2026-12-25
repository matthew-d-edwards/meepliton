# Art pass: findings

What the 22 pinned Workshop games look like after the fourth pass (fit at every width), judged from screenshots of each
mid-play in a real room: 1400 x 900 at 2x and 390 x 844 at 2x (whole page), two dev accounts (Pairs with four). The third
pass left 22 real at both widths.

## Fixed in the fourth pass

- **Phone rows are as tall as their content.** Clipped dice, won pieces, seats, value chips and pouches (Keeper, Snatch,
  Pairs, Trail, Swap, Harvest) and empty stretches (Rounds) were one cause: fixed square rows.
- **Per-player boards** (Plots, and any game with one): beside mine on a desktop, under my things on a phone.
- **A repeating ground** (`style.boards[id].fit: "tile"`, **Repeats** in the board's Look): Spread.
- **Pieces fit:** a piece never larger than its space (Spread, Plots); a hand measured with its travelling pieces or their
  detail boxes came out tiny (Coin or Power, Lead); a fan is covered at most by half; a phone fan wraps.
- **A board a little too wide for a phone** (under a fifth) is shown whole instead of panning (Trail, Patch).

## What was added in the third pass

Each serves unrelated games; none is an option the designer must set.

- **One grid for every table** (format reference 23, 41.5). The panel stack is gone. Automatic arrangement by default; used by all 22.
- **The Table view** in the Workshop: drag, corner-resize or arrow-key any rectangle, for Desktop and for Phone; Hide, Show,
  Automatic, Add others'. Tried on Tally (rearranged, then played in a room at both sizes) and Snatch (others' Won pile).
- **Pieces fit their place**: Tally's cards and Keeper's dice; Reveal's chips and Mill's tiles.
- **Seats**: avatar in the seat colour with the seat number, values, hidden hands as backs with a count. Lead (hand of cards), Relay (rack of discs).
- **One strip** for turn, prompt, moves and the cog; it grows in place. Patch (many choices), every game at game over.
- **Marks** for what a value points at: Keeper (guarded shelf, keeper), Lead (best card, best player), Swap (offered, wanted).
- **A mat under a board with no picture**: Spread (growing), Hop and Gem Dash (plain grids).
- **Log sentences** (41.4): Lines (links by their two ends), Hop and Plots (a piece → a space).
- **The site header collapses** to the slim themed bar in a themed room; the cog is in the strip. Every game.
- **Phone**: strip first on two lines, the others, the table, my places, me, the log. No sideways scrolling of the page or of a hand.

## What we are still missing, ranked

1. **Illustration.** Every picture is code-drawn in one hand. A storefront game has a painted board, a cover and card art by
   an illustrator. It would take: a designer's own files (PNG upload works today; SVG upload does not), or a hook to an
   image generator behind the existing asset library. No code here can reach it.
2. **Empty places** are dashed slots. A produced game prints the place's outline on the table (a card-shaped well with its name). It would take: a drawn slot per layout, in the theme.
3. **Open felt** round a small card game on a desktop (Tally, Lead, Rounds). It would take: hand-written arrangements, or an automatic one that draws shared piles larger.
4. **Cells of a growing board are not square**, so square tiles leave a margin and the ground is slightly stretched. It would take: the frame keeping one space's shape.
5. **Per-game tuning.** No pinned game has a written arrangement.
6. **No crop or resize in the asset library; a die cannot be rolled by pressing it.** Unchanged.

## Not verified

- Screen reader output of the Table view and of marks (labels and the spoken position are in the DOM and tested by role and name; not listened to).
- Touch dragging in the Table view (pointer events with capture; driven with a mouse only).
- Fourth pass: a hand-written phone arrangement in a room (only the automatic one and the Table view were looked at); other widths than 390 and 1400.
- Reduced motion, forced colours and 4.5:1 contrast of the new marks, handles and seat plates under every theme (they use the theme's accent with its on-accent colour; not measured per theme).
- Rooms with 5 or 6 players, and tables wider than 1400 px or between 700 and 1000 px.
- The six engine examples that use section 18 `areas`, in a room.
- No architect, accessibility, tester or cold-walkthrough review was run on this pass.
