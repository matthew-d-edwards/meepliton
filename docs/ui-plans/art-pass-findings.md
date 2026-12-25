# Art pass: findings

What the 22 pinned Workshop games look like after the art pass, judged from screenshots of each in a real room
(1400 x 900, two dev accounts; Pairs in the editor's Try it, because it needs four players and there are three accounts).

Verdicts: **real** (reads as a produced game), **close** (dressed, with a named gap), **no**.

## Each game

| Game | Look | Verdict | Why |
|---|---|---|---|
| Coin or Power | dark wood, poster type, 12 illustrated cards | real | Named pictures, cost and coin badges, own back |
| Relay | harbour blue, round tokens in three colours with a symbol each | real | Colour is never alone: flame, drop, leaf |
| Gem Dash | cave floor board, pawns, gem tokens | real | Board picture under the spaces; Mud is a flat brown square over it |
| Tally | slate, cards painted by colour with a symbol | close | Faces are a symbol and two numbers; names like "C1" are not shown |
| Harvest | garden beds board, crop tiles | real | Ten crop pictures, soil picture under the grid |
| Hop | wooden board, stone tokens | real | Checker board picture, tokens with depth |
| Lead | green felt, classic type, three suits | real | Rank badges, suit picture, own back |
| Keeper | slate, dice with pips | close | Dice read well; nothing but dice and panels, no art beyond the cover |
| Offer | parchment, illustrated curio cards | real | Eight named pictures |
| Ring | clay, pawns on a loop | close | No board picture: a loop's spaces are placed by the engine and a picture cannot be lined up to them |
| Reveal | dark red felt, chips in seat colours | close | Chips and a round back; every chip is a number on a disc |
| Swap | pale meadow, coloured blocks with symbols | real | Blocks look like wooden goods |
| Mill | paper, field tiles with a number | close | One field picture for all twelve plots; the die is a number in a pill, not a die |
| Reach | island map, pawns, roads | real | Map picture under hand-placed spaces; a held town is a flat colour over it |
| Rounds | dark diamonds, wide cards with coins | close | Coin symbols are small on a wide card |
| Patch | meadow board, road tiles, shrine | real | Each of 21 tiles has its own drawn picture |
| Pairs | dusk purple, star cards | close | Seen only in Try it; star counts and badges, own back |
| Trail | green linen, pawns on a loop, step cards | close | Same loop gap as Ring |
| Snatch | night blue, sun, moon and star tiles | real | Three pictures, large tiles |
| Plots | brown linen, a soil plot each, seed tokens | real | Per-player board picture, three seed pictures |
| Lines | sea chart map, pawns, routes | close | Map reads well; space plates such as "1 Prize 0" crowd where routes meet |
| Spread | green felt, road tiles on a growing grid | real | Each of 25 tiles has its own picture; no board picture, since the grid grows |

13 real, 9 close, 0 no.

## What is in place

- A face is a list of things it shows (`view.card.shows`, format reference 40): where, how, and a value. Pictures, colours,
  badges, words and repeated symbols are all entries of it.
- Seven shapes, drawn with depth and no art: card, wide card, tile, token, block, pawn, die.
- A theme (six colours, nine typefaces, ten surfaces, back patterns), a cover, a lobby line.
- A picture library for each game, and one picture picker used everywhere.
- Art for all 22: `tools/art/studio/make.cjs` draws it (46 original icons in `icons.cjs`), `push.cjs` uploads it.

## What we are still missing, ranked

1. **Boards the engine lays out cannot take a lined-up picture.** A loop or track (Ring, Trail) has no positions the
   designer can see or move. It would take: showing generated spaces in the board editor and letting them be dragged, or a
   "path" picture drawn by the table from the spaces themselves.
2. **Dragging map spaces onto a picture in the editor.** Asked for; not built. A map's picture lines up today only because
   the art was drawn from the spaces' positions. It would take: the board editor drawing the picture under its spaces and
   writing x, y on drag. Without it a designer's own map picture will not line up.
3. **Space and link looks.** A space can be tinted and labelled, not given a picture or a shape per value (a town, a
   prize). Held spaces are flat colour over the art. It would take: the same "shows" list for spaces.
4. **A die is not a thing.** A rolled number is a value in a pill (Mill). It would take: a way to show a game or player
   value as a piece (shape die) on the table.
5. **Labels on maps crowd** ("1 Prize 0"), and a link is still named "link 8 Prize 1 to 1 Prize 0". It would take: a
   space name apart from what it says, and placing plates clear of routes.
6. **A game log.** Workshop games write nothing in the log; it is now hidden when empty. It would take: a log line per
   method by default.
7. **The room chrome is the platform's.** The header, turn banner and debug bar above the table stay dark blue whatever
   the game's theme. It would take: the room page reading the game's theme.
8. **A turned tile's face still lists all its values in its details.** Not touched.
9. **Motion is light.** Pieces settle when they arrive and rise on hover; nothing travels from place to place or flips.
10. **Art is one hand.** All 22 share one icon style and cover layout. Real variety needs per-game illustration, which a
    designer can upload today.
11. **No SVG upload, and no crop or resize in the library.** Pictures must be made the right shape elsewhere.
12. **Four-player games cannot be room-tested here** with three dev accounts.

## Not verified

- Screen reader output of the new faces (labels and details are unchanged and carry the values; not listened to).
- Drag-and-drop and paste into the picture library (choosing files was run; drop and paste were not).
- Replace and delete of a picture in the browser (model tested; not clicked).
- Reduced motion (the rules are inside `prefers-reduced-motion: no-preference`; not run with the setting on).
