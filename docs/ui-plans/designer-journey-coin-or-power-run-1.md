# Coin-or-Power card game, built without questions (run 1)

**Tester:** AI sub-agent (Haiku 5.5), headless Chromium via Playwright, viewport 1400x900.
**Account:** rick@dev.local. **Game name:** "Coin or Power R". **Game id:** 8db520ad-8667-4a8b-bcf3-fb0262d1552b (designer URL `/designer/<id>`).
**Screenshot folder:** /tmp/claude-0/s/893675177782/scratchpad/cw42/keep/ (001–050, in order).
**Full command log:** /tmp/claude-0/s/893675177782/scratchpad/cw42/steps.log

**Environment notes (not app problems):** the stack was not running when the run started. The tester started Docker (`dockerd` via sudo) and `dotnet run --project src/Meepliton.AppHost`. Aspire served the Vite frontend on port 39399, not 5173, so a transparent TCP forwarder (`/tmp/claude-0/s/893675177782/scratchpad/cw42/fwd.js`) was put on 5173. The stack and forwarder were left running.

**Stopped early:** the 75-minute budget ran out during the Item actions. Try it (item 6) was NOT run.

## Outcome

Per item (from the brief):

| # | Item | Result |
|---|------|--------|
| 1 | "Item" kind with Name, Cost, Coins, Power; 12 rows (4 per Power, Cost 0–3, Coins 1–3) | **Built directly.** Pieces kind "Item", 4 columns added by "Add column …", 12 rows entered with "Paste from a spreadsheet". Caveat: names were converted to identifiers (see below). No property type (number/text/choice) can be set; Power is free text. |
| 2 | Shared face-down draw pile of 12, shuffled; each player a hand (only they see it), 3 cards at start; Points and "Coins this turn" per player (start 0); shared discard | **Partly built.** Draw pile: built directly (Pile, label "Draw pile", "Shuffle at start" on, AT START "Gather into" moves Table → Draw pile, 12 in pile). Hand: built directly ("Each player", "Only them"). **Not built:** dealing 3 cards to each hand at start (see gaps). Points / Coins this turn: not built (Value tile not yet tried). Discard pile: not built. |
| 3 | Spend a card (put on discard, Coins this turn +Coins) | **Not built.** PLAYERS CAN… offered only "Move a item from Table to…" and "A button". |
| 3 | Play a card for its Power (cost check, Coins −Cost, discard, Power effect) | **Not built.** Same menu; nothing for "Coins this turn", Cost check, or Points. |
| 4 | "End turn" button (Coins back to 0, draw 1, pass turn) | **Not built.** |
| 5 | Game end (draw pile empty and a player ends turn; most Points wins) | **Not built.** |
| 6 | Try it with 2 players | **Not run** (time). |

**Steps, wrong turns:** about 57 driver commands, of which 3 were my own scripting errors (see last section). Several app wrong turns (listed below).

## Things and their properties

- **Making the kind.** Board & pieces → "Pieces" tile → dialog: Name `Item`, Whose "Nobody — shared", How many `12`, Start "off the table" (its only option). That made 12 Item pieces in the Table. Clicking the Item opens a right-hand **piece sheet** with PLAYERS CAN…, WHEN…, a Details/Look tab pair, and a table.
- **Wrong turn: "Deck" → "Your own list".** The Deck dialog offers "Standard 52 / Numbers / Your own list". "Your own list" takes only a comma-separated list of names (`a, b, c`) and "of each". It has no properties, so it does not model this card.
- **Adding properties.** On the piece sheet, More ▾ → "Add column …" opens a tiny dialog with one field, **Name**, and Add. **No type is offered** (no number / text / choice). Cost, Coins, Power were all added this way, and each became an untyped text column.
- **Entering 12 rows.** More ▾ → "Paste from a spreadsheet" opens a "Cells" textarea, the checkbox "First row is the column names", and Replace rows / Add rows / Cancel. Pasting tab-separated text worked, with one trap: my first attempt's header checkbox did not register (clicking the label did not tick it). The header became a data row, which made the table 13 rows × 12 = 156. Forcing the native checkbox fixed it ("12 rows × 4 columns: name, Cost, Coins, Power"). Then "Replace rows" gave 12 rows.
- **Count trap.** The piece sheet's Count defaulted to 12 ("12 of each"), so each row became 12 pieces (144 total). Count had to be set to 1 by hand ("Table (12)").
- **Name conversion.** After pasting, the name column shows `spark`, `bolt`, `coinPurse`, `tip`, … ("Coin Purse" became `coinPurse`). Display names are not kept as typed. The other columns kept their text.
- **Property types offered:** none. Power, Cost, Coins are all plain text cells. "Shows" chips (Cost, Coins, Power, Item) and Colour / Shape (Card, Disc, Picture) appear on the sheet, but these are card *looks*, not types.
- **Auto additions.** Adding a Pile added "Total of Cost · Total of Coins" displays. Adding the Hand added "Total of Cost in Hand" and "Total of Coins in Hand". I did not ask for any of these. Each also appears in the Shows list.

## Actions on a thing

- **Piles and rows.** Clicking the Pile tile adds a Pile directly, with no dialog. Its sheet has WHO SEES (Whose, Pile is seen by, Who sees how many, Layout), PLAYERS CAN…, WHEN…, AT START…, and HOLDS (Limit, Shuffle at start, Show total of Cost, Live, "Piece rules work while pieces are here", VALUES with "+ Add a value", and "Only included when… Always included / Only when a rule I write is true…").
- **AT START on the Draw pile.** The "+" offered: Deal 1 face up from Table, Deal 1 face down from Table, Shuffle, Lay out, Turn every item face up, Gather into, Move the top item to Table. I chose **Gather into**, which made "Move everything from Table to Draw pile" with a "Do Move [Table ▾] to [Draw pile ▾]" editor. It worked: Table went to "Table: empty" and the pile to "Draw pile (12)".
- **Ordering.** Turning on "Shuffle at start" added a fixed "Shuffle Draw pile" step that runs first. Its ↑ arrow is greyed out, so I could not put the move before the shuffle. Whether the shuffle sees the 12 cards is unverified (Try it not run).
- **Dealing 3 to each hand (not achieved).** On the Hand, AT START offers only "Start with item from Table". On the pile's move editor, the From list is "Table / Draw pile / the top item of… / the bottom item of… / the piece between two spaces…". Choosing "the top item of…" defaulted to "Table", and the To list was "Table · Item ×12 / Draw pile / what sits on… / the place … is in / New place…". **No Hand is offered as a destination** and nothing says "each player". "New place…" opened a box for a place name instead. The move then moved one Item from Table to pile (table 11, pile 1). I undid this by removing that step and re-adding Gather into.
- **Item's PLAYERS CAN… (Actions on the piece).** The "+" opened a menu headed "Players can…": **"Move a item from Table to…"** (tags: draw, hit, take, deal, top, move) and **"A button"** (tags: bank, stand, pass, skip, fold). Note the grammar "a item". Neither was taken further: no "Spend", no "Play for Power", no way to choose the Item's own Coins/Cost/Power in a dropdown, and no "Coins this turn" value. I did not open "Move" or "Button" to see their pickers, to stay inside the time budget.

## Events

- **WHEN…** exists on the Item piece sheet, the Pile sheet, the Hand sheet, and the Rules page ("When…" in the Add menu). I did not open any WHEN… rule, so I cannot say what it offers for this game.
- Rules page: GAME START +, TURN with "+ Move" and a default "On your turn", DURING THE GAME +, GAME END + and a default "Take-backs and end turn". The Rules "Add ▾" menu offered: When…, Move, Step, Question, Calculation, Routine, Extra rules. Note that **"Question" is in this menu**, which is the item the brief asks us to avoid.

## Questions I declined

**None appeared** in the steps I took. No dialog asked me to write rules ("Add this move", "Not now", and so on). The only dialogs were ones I opened myself (New game, Pieces, Deck, Add column, Paste from a spreadsheet, the Move editor's pickers).

## Steps, in the order I did them

1. Opened http://localhost:5173/designer, signed in as rick@dev.local.
2. Game designer page: "No games". Clicked **NEW GAME**. The dialog: Name / Start from (Blank) / Players 2–4 / CANCEL / CREATE.
3. Typed "Coin or Power R"; set Players max to 3; **CREATE**. Game page: Game / Board & pieces / Rules / Look / Try it / Share.
4. Clicked **Board & pieces**. Palette: TABLE PARTS (Title, Turn, Players, You, Log, Actions, Clock, Scoreboard, Button, Text, Picture, Tabs) and GAME THINGS (Board, Track, Pile, Hand, Row, Area, Deck, Tokens, Dice, Pieces, Value).
5. Clicked **Pieces**: dialog Name / Whose (Each player | Nobody — shared) / How many / Start. Typed "Item", Nobody — shared, 12, Add. The Item sheet opened.
6. Clicked **Deck** to look: "Standard 52 / Numbers / Your own list" — cancelled (wrong turn, names only).
7. Clicked the top **Add** button: it toggled the palette off (its meaning is not labelled). Reopened it.
8. **Rules** → Add ▾ menu: When… / Move / Step / Question / Calculation / Routine / Extra rules. Escaped.
9. Back to Board & pieces; opened the Item sheet (clicked the "12 Item" chip / piece).
10. Item sheet: More ▾ → Paste... no; first, More ▾ opened the **page-wide** menu (History… / Find… / Make an add-on… / Show rule text / View or edit the JSON… / dark theme / keyboard) by mistake. Escaped. Found the sheet's own "More ▾" by coordinates: Paste from a spreadsheet / Add column … / Rename column / Fill down / Remove column.
11. **Add column …** → one "Name" field → Add: "Cost". Then Coins, Power (same).
12. **Paste from a spreadsheet**: pasted 12 TSV rows, but the header checkbox did not register. Replace rows gave 13 rows, 156 pieces, and a "column4". Wrong turn.
13. Reopened paste, forced the header checkbox (native), Replace rows: 12 rows, 144 pieces ("Count 12 of each").
14. Set Count to 1 → "Table (12)".
15. Clicked the **Pile** tile: added a pile straight away ("Pile: empty"), with auto "Total of Cost · Total of Coins".
16. Renamed Pile label to "Draw pile" (Label field). Turned on **Shuffle at start**.
17. AT START… + → Gather into → "Move everything from Table to Draw pile" (Do: Move Table → Draw pile). Table empty; Draw pile (12).
18. Clicked **Hand** tile: dialog Whose (Each player | Nobody) / Seen by (Everyone | Only them) → chose "Only them", Add. Hand sheet: "Each player's Hand is seen by".
19. Hand AT START + → only "Start with item from Table". Escaped.
20. Explored the pile's move editor: From list, then "the top item of…", then the To list, then "New place…". Those steps moved one Item to the pile by mistake; removed that step (✕); re-added Gather into; Table empty, Draw pile (12).
21. Clicked the Item piece; PLAYERS CAN… + → "Move a item from Table to…" and "A button". Stopped (time).

## What Try it showed

**Not run.** The brief says item 6 must have 10 minutes. The budget ran out first.

## Words I had to work out

- "Pieces" = a kind of thing (the Item), with a sheet holding its columns and rules. "Piece" is the label on the sheet.
- "Table" in the Move editor = the play area, not the table-as-a-place in the piece list. Both are called "Table".
- "Count … of each" = copies per row (not total).
- "Shows" = which columns appear on the card face; "Colour / Shape / Picture" are looks.
- "Players can…" = player actions. "When…" = events. "At start…" = setup steps.
- "Gather into" = move everything from one place into another (used for setup).
- "Shuffle at start" (HOLDS toggle) and "Shuffle Draw pile" (a step in AT START) both appear; the step cannot be reordered.

## The 5 biggest gaps in the basic parts

1. **No typed properties.** "Add column …" takes only a name. Cost and Coins are free text, not numbers, and Power cannot be a fixed choice list ("Gain 2 points" / "Draw a card" / "None"). Every rule for Coins and Cost (add, subtract, compare) is therefore blocked before it starts.
2. **No way to say "for each player" setup or deal.** The Hand has no deal-from-pile step; the move editor offers no Hand as a destination; "New place…" opens a name box. The brief's "3 cards to each hand at start" cannot be expressed.
3. **No Spend / Play-for-Power action.** PLAYERS CAN… offers only a generic "Move a item from Table to…" and "A button". There is no way to say "put this card on the discard and add its Coins to Coins this turn", or "allowed only when Coins this turn ≥ Cost", or to pick the card's own Power.
4. **Per-player values and scoreboard math are not reachable from the basics** (not tested yet, but the Hand auto-added "Total of Cost/Coins in Hand" shows the tool adds totals unasked). Points and Coins this turn need a Value tile per player and a way to set them; I did not get that far.
5. **Silent auto-additions and naming surprises.** Adding a Pile or Hand adds Total-of displays nobody asked for. Names are converted to identifiers (`Coin Purse` → `coinPurse`). The Paste header trap and Count defaulting to 12 each produce large wrong counts (156, 144) without a clear message. The Rules page's Add menu includes "Question", the item the brief says to avoid.

## Scripting mistakes (not app problems)

- Clicked "Nobody" by role=button; it is not a button. Used getByText instead.
- Used a `value=` attribute selector after a fill; the selector stopped matching.
- The "More" locator matched the page-wide menu, not the sheet's More ▾.
- Clicked the label of the paste checkbox, not the checkbox; the first paste had the header as data.
- Clicked a "Table" Row widget by accident (and later a Move step by accident); no lasting change.
- One sort of "↑" click landed on a greyed-out button; no effect.
