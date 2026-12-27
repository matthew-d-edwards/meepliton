# Walkthrough: "Meadow Tiles 1" from Blank

- **Tester:** cw68 (first-time-designer walkthrough agent; had not read the code, docs or specs; browser only)
- **Account:** matt@dev.local (walkthrough login; password not recorded here)
- **Game id:** b35201b3-5034-4623-8b27-df4c3d776fd0 (Workshop URL: http://localhost:5173/designer/b35201b3-5034-4623-8b27-df4c3d776fd0)
- **Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw68/keep/ (001–126, numbered in order)

## Outcome

Finished with a winner

Caveats: the game finished in Try it with "Game over. Winner: Player 2 / Player 1 — Score 11 / Player 2 — Score 12" (screenshot 118). It is not the game in the brief, in four ways: the board is a fixed 5×5 grid that does not grow, the starting middle tile is not seeded, placement is allowed on any empty space (no "must touch a tile" rule), and tiles cannot be coloured by kind (see Stumbles 9–10). Scoring is 1 point per same-kind neighbour, enforced through the For-each / If "next to it any way" line on each kind's Place method.

## Effort

- **Clicks:** roughly 400 across the whole run (estimate; not counted exactly). Roughly 60 of those were spent on Try it play (about 16 turns, draw + choose + place per turn).
- **Scripting mistakes:** 8 (listed below, separate from app problems).
- **Minutes:** about 75 of wall time (estimate; not timed exactly).

## Stumbles, in order

1. **Doing:** Clicked "DESIGN A GAME" to start (scripted click).
   **Saw:** Nothing happened on the first try (scripting error; see Scripting mistakes).
   **Expected:** A "New game" dialog.
   **Tries:** 1: button selector. 2: text selector → New game dialog opened (screenshot 005).

2. **Doing:** Created the game with Players 2.
   **Saw:** Editor with an empty Game tab (screenshot 007).
   **Expected:** Some guidance on what to add first.
   **Tries:** 1 — the page offers no first-step prompt; I added a Place first.

3. **Doing:** Added a Bag, Hand and Board as places.
   **Saw:** "+ Place" added a place with a name field; Bag became a shared stacked place (screenshot 013).
   **Expected:** Clear default for whether a place is shared or per player.
   **Tries:** 1 — worked; the Hand needed "one for each player" set separately.

4. **Doing:** Set Board to a square grid.
   **Saw:** "square grid" is a fixed 5 rows × 5 columns (screenshot 015). The growing board from the brief does not exist as an option; "spaces I link myself" needs every space defined by hand.
   **Expected:** A board that grows as tiles are placed.
   **Tries:** 2 — checked the grid options; kept the fixed 5×5 grid.

5. **Doing:** Added Grass, Water and Flowers piece kinds with counts 6, 5, 5 (16 in total).
   **Saw:** Bag shows "BAG (16)" (screenshot 019–028).
   **Expected:** Works as stated.
   **Tries:** 1 — worked.

6. **Doing:** Wrote the Draw method for each kind.
   **Saw:** Draw: "choose a Grass from Bag, one I choose", then "Move this Grass to my Hand" (screenshot 028–031). The player can pick any tile in the bag, not the top tile.
   **Expected:** Drawing takes the top tile from the bag (or a random one).
   **Tries:** 2 — looked for a "top" or "random" option; only "one I choose" exists.

7. **Doing:** Wrote the Place method for Grass: choose a Grass from Hand; choose a space on Board ("Any space"); move; then score.
   **Saw:** "Any space" with "+ test" (screenshot 036). The test is the only way to restrict a space, and it has no "touches a tile" option.
   **Expected:** A way to require the chosen space to touch an existing tile.
   **Tries:** 3 — tried "next to" in the space test; the options are per piece kind or "this Grass"/"it", not "any tile". Left placement unrestricted (a deviation from the brief).

8. **Doing:** Scoring: For each Grass on Board → If the chosen space is next to it any way → Add 1 to my Score (screenshots 038–052).
   **Saw:** This works; the "+ line in For each" and "+ where" grammar reads clearly. The "+ where" filter offers only player and game properties, not pieces.
   **Expected:** Works as stated.
   **Tries:** 2 — the For-each filter was not needed; scoring worked in Try it.

9. **Doing:** Set up the game end: "a turn starts" → If there is no Grass in Bag and there is no Waters in Bag and there is no Flowers in Bag → End the game, who wins.
   **Saw:** Picker reads "Waters in Bag" and "Flowerss" in places ("several Grasss from Bag"). The "number of pieces in Bag" option reverted to "pieces in the current player's Hand" every time I picked it; I used three per-kind checks instead (screenshot 069–072).
   **Expected:** A simple "bag is empty" test.
   **Tries:** 4 — tried the count option three times; then per-kind checks joined with "+ and".

10. **Doing:** Applied a theme and tile colours by kind (Look).
    **Saw:** Theme buttons (Felt, Parchment, Slate, Harbour, Orchard, Ember, Meadow, Dusk, Chalk, Clay) apply to the whole game (screenshot 119: Try it turns green). The per-kind Look has only Shape, Size and Back. "Its face shows" → "Show something more" gives "Its own picture … as a picture" only, with picture upload slots (screenshots 121–123). There is no colour option per kind.
    **Expected:** Pick a colour per kind (for example Grass green, Water blue, Flowers pink).
    **Tries:** 3 — Look per kind; face options; the dropdown list (only "Its own picture" / "The same on every one" and "a picture"). Colour by kind was not done.

11. **Doing:** Play in Try it.
    **Saw:** Seat labels flip between "Player 1", "Player 2" and "You"; it is hard to see whose turn it is. Turn prompt reads "Draw: choose a flowers" (screenshot 110, 116), a grammar issue. Bag counts went down correctly, Hand showed the drawn tile, and scores updated on adjacency (Player 1 reached 11, Player 2 reached 12).
    **Expected:** A clear turn indicator and correct grammar.
    **Tries:** Played all 32 log entries to "Game over" with no stuck steps.

12. **Doing:** Opened the Table view and moved one part.
    **Saw:** Table lists Moves, Board, You, Other players, Bag, Log, Hand (mine) as draggable parts (screenshot 124). Dragging the Bag moved it right and showed a toolbar with arrows, Narrower, Wider, Shorter, Taller and Done (screenshot 125). Clicking Done kept the new position (screenshot 126). Clicking Done also seemed to select the Log part (yellow outline) — minor.
    **Expected:** The move sticks; Done closes the toolbar.
    **Tries:** 1 — worked.

## The 5 worst problems

1. **The board cannot grow.** Only a fixed square grid (5×5) or hand-defined spaces are offered, so the brief's growing board cannot be built (screenshot 015).
2. **"Next to an existing tile" cannot be enforced on placement.** The space test only offers per-kind or "this Grass"/"it" pieces, so any empty space is legal (screenshot 036). The core rule is missing; the game is not the one described.
3. **Draw cannot take the top tile.** The only option is "one I choose" from the bag, so the bag's order and randomness are lost (screenshots 028–031).
4. **"Number of pieces in Bag" silently becomes "pieces in the current player's Hand".** The bag-empty test had to be built from three per-kind checks (screenshots 069–072).
5. **No colour by kind.** The theme is global; the per-kind Look offers only shape, size and back, and the face only offers pictures (screenshots 119–123).

## What was easy

- Creating the game and adding places (Bag, Hand, Board) was quick (screenshots 007–015).
- Piece kinds with counts that add up to 16 were clear (screenshots 019–028).
- The For-each → If → Add 1 to my Score scoring line worked first time and reads well (screenshots 050–052).
- Try it was reliable: draw, choose, place and score all behaved as written across 32 log entries, and it ended with a winner (screenshot 118).
- The Table view's drag-and-move worked, and Done kept the position (screenshots 124–126).
- Themes applied instantly and the Try it panel changed colour (screenshot 119).

## Scripting mistakes (not app problems)

1. Used `button:has-text("DESIGN A GAME")`; the control is not a button → switched to text lookup.
2. Searched for "NEW GAME" in lowercase; the CSS uppercases it → used a case-insensitive match.
3. Typed "Bag" into the piece-kind name box instead of the place box → restored "Tile" and used + Place.
4. Typed "Draw" into the New property box instead of the method box → cleared and retyped.
5. Clicked × on a piece-kind form, which closed it and lost the name → re-entered.
6. Clicked Delete on the Draw method instead of Place; the Undo banner restored Draw → corrected.
7. Used `hasText`/`first()` to pick select options, which hit the wrong dropdown several times → switched to option-text lookup.
8. Scroll on the editor did nothing until the pointer was moved over the editor first → moved the mouse, then scrolled.
