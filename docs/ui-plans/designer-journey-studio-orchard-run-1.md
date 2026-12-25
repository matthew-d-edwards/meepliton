Finished with a winner
Dressed: partly

# Designer journey: "Orchard 1" (run 1, first-time user, browser only)

Scope: Playwright headless, 1400x900, signed in as matt@dev.local. The game was named "Orchard 1" (I read "Orchard N" as a run number). Repo source and docs were not read. Pictures were generated as PNGs by a throwaway Node script in the scratchpad and uploaded.

## Steps taken: rules

1. Sign-in page, then lobby, then "DESIGN A GAME". Designer page has "NEW GAME" and "My games".
2. "NEW GAME" opened a dialog titled "New game": Name box, "Players" 2 to 4, CANCEL / CREATE. No "blank" choice was visible; the examples are a separate list. Entered Orchard 1, players 2 to 2, CREATE.
3. Editor opened with left column Game / Player, "STAGES + Stage" (shows "Play"), "PIECES + Piece kind", "PLACES + Place". Right column "Try it".
4. "+ Piece kind" showed an inline box "Piece kind name" with ADD. Typed Fruit.
5. Editor then showed "1 problem: Fruit has no starting place — choose one under Fruit". I did not know places came first.
6. "+ Place" form: Place name; Laid out (stacked, side by side, overlapping, square grid, hex grid, ring, spaces I link myself); How many ("one, shared" / "one for each player"); Who sees the pieces (everyone / only its player / nobody); Add.
7. Created Crate (stacked, one shared, nobody), Stand (side by side, one shared, everyone), Basket (stacked, one for each player, only its player).
8. Basket came out as "overlapping" even though I picked stacked. I re-clicked "stacked" and it held. I did not work out why.
9. Fruit > "Starts in" (choose a place / New place… / Crate / Stand / Basket) set to Crate. Ticked "Starts face down".
10. Fruit > "New property": Kind, Type = text, ADD. Then Worth, Type = number (default), ADD.
11. Rows: "+ Row", "Paste rows" (a textarea with ADD ROWS). Typed row 1 as Apple / 1, then pasted 17 tab-separated lines. Counter then read "18 pieces". Read back every row: 6 Apple=1, 6 Pear=2, 6 Plum=3.
12. Player > "New property": Score, Type number, Starts at 0. Table column "On the table" offers no / a number / a die / a track / tokens (defaulted to a number).
13. Fruit > "New method": Sell, "players do this with a Fruit from" Basket, ADD. A "▾ Sell" block appeared with "choose [a Fruit from Basket] [one I choose]" and a "+ new line" dropdown.
14. Sell line 1 via "+ new line" > Move; set "this Fruit" to "Stand".
15. Sell line 2 > Add; target "my Score"; amount "this Fruit's Worth". Reads "Add this Fruit's Worth to my Score".
16. Sell line 3 > If; condition "Fruits in Crate" with "there is a"; then > Move; "the top of Crate" to "my Basket".
17. Sell line 4 > If; "Fruits in my Basket", "there is no"; then > End the game, "whoever has the most Score (ties share)".
18. Sell line 5 > End the turn. The editor then printed the whole rule as a numbered list.
19. Game > "▸ Game starts" > Shuffle, Crate. Then For each, "each player", with three nested "Move the top of Crate to each player's Basket".
20. I accidentally added a second Shuffle line. Removed it with the × on that line. Nothing else needed.
21. Try it (Players 2, Seat dropdown). Clicking a card in your Basket sells it at once when it is the only legal choice. Dealt 3 each; Crate counted 12.
22. Played 17 sales alternating seats (Seat dropdown). The game showed "Game over. Winner: Player 1 — Player 1 Score 18, Player 2 Score 16". The 34 points and one Pear left in Player 2's Basket add up.

## Steps taken: looks

23. LOOK row: "Orchard" theme (other choices Felt, Parchment, Slate, Harbour, Ember, Meadow, Dusk, Chalk, Clay). It also switched Typeface to Slab, Table surface to Paper and Back pattern to Dots, unasked.
24. PICTURES: "Add pictures" is a file input inside a label. A Playwright click on the visible label was blocked by an overlapping label (st-drop), so I set the file input directly. All five PNGs were added in one go, with a banner "Added apple, pear, plum, cardback, tablecover  OK".
25. Fruit > "Its face shows": Kind, "as a picture", "in the whole face". The mapping Apple→apple, Pear→pear, Plum→plum was filled in by matching names.
26. "Show something more": a new row came in as "Kind as a badge, top right". It showed the word "Apple", not a number. I changed that row's property to Worth. The badge then shows 1, 2 or 3.
27. Fruit "Back of Fruit: no picture" (a button with a popup): No picture, apple, pear, plum, cardback, tablecover, Upload. Chose cardback.
28. Game: "Table picture" = tablecover; "Back of every piece" = cardback; "Cover" = apple (my choice of box art).
29. Player > Score "On the table" = a track. Blank from/to gave a 0-10 track that would clip, so set 0 to 36.
30. Top bar "Table" opened the table layout: Players, Seat, Restart, New shuffle, Desktop / Phone / Automatic, "Add others'…", and the text "Drag to move, drag a corner to resize, or use the arrow keys." Moved the Crate with arrow keys (about +200, +100 px). Mouse-dragged the Log box 100 px. The Crate position survived a reload.
31. Phone button: stacked single column. Inspected it; see issues below.

## Confusions (quoted on-screen words)

- "Filled in: typed for each piece / changes in play / worked out". Nothing explains what "changes in play" means for Score, so I kept the default.
- Two selects both match a plain "Type" label ("Type" and "Filled in" share the same label text), so there is no clear accessible name for them.
- "Paste rows": no hint about the column separator. I guessed tab; it worked.
- Sell's "+ new line" dropdown: an incomplete line ("Needs what moves", "Needs a value", "Needs who wins") is not kept. On reload it disappears with no warning. I lost draft lines twice before I learned this.
- "Add … to my Score": the amount select is a bare "…" until the target is chosen. It is not obvious that "this Fruit's Worth" is the amount.
- "my Basket" exists outside For each, but inside "Game starts" the choice is "each player's Basket" / "the current player's Basket". Finding the right one took trial and error.
- "Show something more" pre-fills a second row as Kind (badge). A newcomer would not expect the badge to show the word, and nothing says so.
- Sell block is expanded straight after creation, but collapses to "▸ Sell" after a reload, so the steps look gone until you click it.
- "Basket" > "only its player" is greyed out until "one for each player" is picked. No note says why.
- "Score on the table > a track" defaulted to a 0-10 track with blank from/to. Nothing hints that 10 is too low for a score that can reach 36.
- Lobby: 43 "CREATE ROOM" buttons with the same label, one per game card. My first click on what I thought was Orchard's card created a real room for Chameleon Market (code 2WKSRH). CREATE ROOM does not ask for confirmation.

## Things that looked wrong, ugly, clipped or overlapping

- Table layout (Desktop): the "Moves" label covers the "Your turn" pill.
- Table layout: the "Basket (mine)" label covers the "BASKET (3)" heading, and the "Choose" badge sits on the frame edge.
- Table layout: "Sell: choose a piece" is cut at the right edge of the Moves box.
- Table layout: the Log box is at about y=1135 at this viewport, below the fold, so it needs scrolling.
- Phone view: "Moves" covers "Your turn" ("our turn" is visible). "Other players" covers the Player 2 avatar. The Crate panel is narrow with a large empty grid beside it.
- Try it panel: "Choose" overlaps the "BASKET (3)" heading.
- Editor: the "Add pictures" label is overlapped by a drop zone, which blocks clicks.
- The art is my own crude coloured shapes, so the look is "dressed" in form but not in quality. The table cover is small in the editor preview.

## Could not do / what I tried

- Real room, one turn: "CREATE ROOM" on the Orchard 1 card made room K8UEWU ("NEED 1 MORE PLAYER"). It needs a second account. The join link asks for sign-in. Opening the join link as Matt only redirected back into the same room. I found no bot or "start with one player" option. I did not create or guess accounts. The room K8UEWU and the accidental room 2WKSRH (Chameleon Market, created by my mis-click) are still open. Please close them; I had no tool to close them.
- Lobby thumbnails: did not check how the cover looks in the lobby.

## Not checked

- Ties in "whoever has the most Score (ties share)".
- "Players can take back their move", Undo/Redo, Step back, Restart in the editor (only New shuffle and seat switching were used).
- "Who sees Score" (left at "everyone"), "Chosen before play" settings, Rulesets, Methods on Player, Fruit arrives/leaves events, extra Stages.
- Real phone-sized viewport. I only used the Phone mode of the table layout inside the 1400x900 window.
- Dark mode, keyboard-only use, screen reader names, the "Automatic" table layout.
- Whether the Try it game matches the real room (the room was not played).
