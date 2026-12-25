# Art pass: findings

What the 22 pinned Workshop games look like after the second art pass, judged from screenshots of each mid-play in a real
room (1400 x 900 at 2x, two dev accounts; Pairs with four). The first pass left 13 real and 9 close.

Verdicts: **real** (reads as a produced game), **close** (dressed, with a named gap), **no**.

## Each game

| Game | Verdict | What kept it close | What changed |
|---|---|---|---|
| Coin or Power | real | | Points on a track |
| Relay | real | | Score on a track |
| Gem Dash | real | | Score counted out in gems |
| Tally | real | One symbol and two numbers on flat colour | 16 printed cards: indices in two corners, flame or drop pips laid out as cards lay them; score track |
| Harvest | real | | Score track |
| Hop | real | | |
| Lead | real | | Score track |
| Keeper | real | Dice and panels only | A table picture, the pool on a felt mat, shelves in trays. Still the plainest: the guarded shelf is named in a pill, not marked on the table |
| Offer | close | (was real) | Stand and shelves in trays, coins counted out. Judged again it is sparse: one or two cards on a large stand, the bin apart. Needs a layout pass, not art |
| Ring | real | No board picture: a loop could not take one | A market ring board drawn to the engine's loop layout; what a stop pays is coins lying on it; coins counted out |
| Reveal | real | A number on a disc | Chip faces: rim inlays, stars, numeral, over the owner's colour; trays; score track |
| Swap | real | | |
| Mill | real | One field for all plots; the die a number in a pill | Six plots, each its own crop with the die face that makes it yield; the die is a die that tumbles; grain is sacks |
| Reach | real | | Nine named towns laid out as a map, houses by each, coins counted out |
| Rounds | real | Small coins on a wide card | Four goods on a market stall with a price tag; coins counted out; score track |
| Patch | real | | Score track |
| Pairs | real | Seen only in Try it; stars and badges | Six printed suits (sun, moon, star, gem, crown, flame); played in a room by four accounts; team score on a track |
| Trail | real | Same loop gap as Ring | A country trail board; step cards are a path with that many footprints; score track |
| Snatch | real | | |
| Plots | real | | Score track |
| Lines | real | Plates such as "1 Prize 0" crowding | Eight named ports laid out by hand; the prize is coins on the space; labels on crossing routes move apart |
| Spread | close | (was real) | Empty spaces are outlines. A board that grows cannot have a picture under it, so the land is tiles on plain felt |

20 real, 2 close, 0 no.

## What was added

Each is a general look option, set on the object's panel, and used by unrelated games.

- **A board's picture under any board** (`area`, format reference 41.1): Ring and Trail (engine-laid loops), Lines and Reach (hand-drawn maps). The editor shows the picture with the spaces over it; map spaces are dragged or nudged with the arrow keys, engine-laid spaces are fitted with four numbers.
- **How spaces are drawn** (filled, outline, round, none) and **where their words go**: Spread (outline), Ring and Lines (none).
- **What a space shows** (words, a picture for each value, nothing) and **a written name apart from the spoken one**: Ring (gain as coins), Lines (prize as coins, "Harbour").
- **Names for map spaces**: Lines, Reach.
- **A place in a tray, with or without its name**: Reveal, Mill, Rounds, Offer, Keeper.
- **A number as a die, a track or tokens** (41.3): die in Mill; track in Tally, Pairs, Trail and seven more; tokens in Ring, Lines, Reach, Rounds, Offer, Gem Dash, Mill.
- **Motion**: pieces slide to where they are moved and turn over as they are dealt from a pile; off under reduced motion. Every game.
- **The room follows the game's theme** (sub-navigation, page, game over); the platform's turn banner is not drawn over a themed table, which has its own. The debug bar shows only to an admin host who adds `?debug`.
- **A game log line for every move** (41.4). Chosen over removing the log: a table of friends needs "what just happened", and the engine can say it without the designer writing anything.
- **A pictured piece does not list its values beside it**; they stay as its text alternative.

## What we are still missing, ranked

1. **Layout of places.** Offer and Coin or Power are a few cards on a wide empty table. It would take: places that size to what they hold, and a "centre the table" default.
2. **A picture under a board that grows** (Spread). It would take: a tiling picture, repeated per space.
3. **The log names a link badly** ("Bob: Claim, Map"). It would take: the default line naming the two ends of a chosen link.
4. **A marker for a place a rule points at** (Keeper's guarded shelf). It would take: a place-valued property shown as a mark on that place.
5. **Art is one hand.** All 22 share one icon style and cover layout. A designer can upload their own today.
6. **No SVG upload, and no crop or resize in the library.**
7. **Rows on a phone scroll inside themselves** (Mill's lots): playable, with no sideways scroll of the page, but a cut-off piece is the only hint.
8. **The platform header stays navy** above every themed room.
9. **A die that is rolled by hand** (a button on the die). Today a rule rolls it and the die shows it.

## Not verified

- Screen reader output (labels, details and live announcements are unchanged in kind; not listened to).
- Motion and the die's tumble by eye: confirmed by counting the animations started in a real room (and none with reduced motion), not watched.
- The fit numbers for an engine-laid board were tested in the model and used at their defaults by Ring and Trail; a picture needing an offset was not tried in the browser.
- Text contrast of track and token figures under every theme (they use the theme's own text and accent colours; the themes are tested at 4.5:1).
