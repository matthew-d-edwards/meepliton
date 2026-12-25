# Art pass: findings

What the 22 pinned Workshop games look like after the third pass (layout and finish), judged from screenshots of each
mid-play in a real room: 1400 x 900 at 2x and 390 x 844 at 2x, two dev accounts (Pairs with four). The second pass left
20 real and 2 close. No pinned game's JSON changed in this pass: every table below is the automatic arrangement.

Verdicts: **real** (reads as a produced game), **close** (dressed, with a named gap), **no**.

## Each game

| Game | Verdict | Reason | What changed this pass |
|---|---|---|---|
| Coin or Power | real | Piles centred and large, hand along the bottom edge | Was a few cards on an empty table |
| Relay | real | Bag and row centred, rack and scored discs large at the bottom | Pieces scale to their place |
| Gem Dash | real | Board fills the height; seats and log beside it | An empty pouch is still a dashed slot under the board |
| Tally | real | Deck and pile centred at card size, hand along the bottom | Was small cards in a panel stack |
| Harvest | real | Field fills the height | Seats compact with the basket inside |
| Hop | real | Board fills the height | Log says "Slide Stone → row 4, column 3" |
| Lead | real | The best card and the best player carry a mark | Marks; hand along the bottom |
| Keeper | real on desktop, close on phone | Dice sit in the tray, the guarded shelf and the keeper are marked | On a phone the pool's six dice are clipped by the tray |
| Offer | real | Stack, stand and bin are one centred group at card size | Was sparse. The stand's tray is still wide when it holds one card |
| Ring | real | | Seats compact beside the board |
| Reveal | real | | Chips at full size, rack along the bottom |
| Swap | real | Offered and wanted pieces carry marks | Marks |
| Mill | real | | Lots and farm at tile size |
| Reach | real | | Log names towns with an arrow |
| Rounds | real | Market centred between stack and bin | An empty store is a dashed slot |
| Patch | real | | Row of tiles under the board; on a phone the board shows zoom buttons |
| Pairs | real | Three seats across the top with their piles, hand along the bottom | On a phone the three seats scroll inside their box |
| Trail | real | | Hand under the board |
| Snatch | real | Bag and middle large and centred, won pieces along the bottom | Was small pieces in panels |
| Plots | close | My stall's pieces are drawn small in their box; the other player's board is a thumbnail; seeds overflow their plot | Board fills the height |
| Lines | real | | Log says "Claim Harbour – Mill" |
| Spread | close | The land now lies on a textured mat with pressed wells that grows with it, but the mat is a pattern, not countryside | Was bare outlines on felt |

19 real, 1 real on desktop only (Keeper), 2 close (Plots, Spread), 0 no.

## What was added in this pass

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
2. **A tiling picture under a growing board** (Spread). The mat is a CSS texture. It would take: one picture repeated per space, set where the board's picture is set.
3. **Pieces on a mat on a phone** (Keeper's pool) are clipped when they wrap onto three lines. It would take: the mat sized to its box before the pieces are fitted.
4. **Pieces in a short row under a board** (Plots' stall) are fitted smaller than the box allows. It would take: measuring the frame without the piece's glow.
5. **Empty places** are dashed slots. A produced game prints the place's outline on the table (a card-shaped well with its name). It would take: a drawn slot per layout, in the theme.
6. **Other players' boards** are thumbnails in the column. It would take: arranging them by hand in the Table view (possible today), or a better default when there is room.
7. **Three or more opponents on a phone** scroll inside the seats box.
8. **Per-game tuning.** No pinned game has a written arrangement: all 22 rely on the automatic one. Hand-tuned tables would lift Plots, Rounds and Gem Dash further.
9. **No crop or resize in the asset library; a die cannot be rolled by pressing it.** Unchanged.

## Not verified

- Screen reader output of the Table view and of marks (labels and the spoken position are in the DOM and tested by role and name; not listened to).
- Touch dragging in the Table view (pointer events with capture; driven with a mouse only).
- Reduced motion, forced colours and 4.5:1 contrast of the new marks, handles and seat plates under every theme (they use the theme's accent with its on-accent colour; not measured per theme).
- Rooms with 5 or 6 players, and tables wider than 1400 px or between 700 and 1000 px.
- The six engine examples that use section 18 `areas`, in a room.
- No architect, accessibility, tester or cold-walkthrough review was run on this pass.
