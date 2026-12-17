# UI plan: The game builder ("Workshop")

Status: proposal, for a frontend developer to build. Replaces the tabbed form editor at
`apps/frontend/src/platform/designer/` over several phases (section 10). Builds on
`docs/ui-plans/custom-games.md` (Screen 2) and the model in `docs/specs/engine-core-format.md`
sections 12 to 16. Author: UX. Needs an `architect` check on the new preview endpoint (section 6.3)
and a `ally` review of each phase before it ships.

British spelling throughout. All colours, spacing, radii and fonts come from the tokens in
`packages/ui/src/styles/tokens.css`. No inline styles. Platform components use global class names.

---

## 0. What is wrong today

Looking at the current screenshots (`designer3/01-choices-1280.png`, `pt/des-slot-open.png`):

- The Rules tab is one very long page of seven stacked sections (Setup, Stages, Actions, When
  something happens, Always true, Reusable steps, Helpers, Scoring), each with an "Add a ..." bar.
  A designer must already know the engine's vocabulary ("Always true", "Reusable steps", "Helpers") to
  know which bar to press.
- Nothing shows the game. You edit a definition blind and go to a separate Test tab to see it.
- A rule is a name, an "available names" strip and a code box that reads `me.coins = me.coins - amount;`.
  The Blockly editor opens inline in a cramped box, one rule at a time, and blocks cannot move between rules.
- Order, links and structure are all done with up/down arrow buttons and a cross.
- Problems live in one panel, away from the thing that has the problem.
- A first-time designer faces eight tabs and an empty page.

The model underneath is good (six generic kinds of thing, one evaluation cycle). The job is to give it a
face that matches how designers think: "what is on the table, what can players do, what happens when".

---

## 1. The core idea

**Build the game by working on the table.** The middle of the screen is the real table, drawn by the real
renderer (`apps/frontend/src/games/custom/**`) from a live preview of the unsaved definition, so what you
see is what players get. Around it sit three things: a **palette** of things to add (left), an **inspector**
for whatever is selected (right), and a **flow strip** (bottom) that always shows the stages of play and
what players can do in each. Everything you can select, on the table or in the outline, has the same
**"+ / right-click / ⋯" action menu**, phrased as intentions ("When this is played ..."), and picking one
writes the rule for you and lands you on a **sentence card** that you finish by tapping the blanks. Blocks and text are a
click deeper on the same card, never a different place. A **Try it** switch turns the same canvas into a
playable table (any seat, step back, see why something was refused, see which rules fired) without making a room.

Why canvas-first rather than keeping tabs and adding a preview pane: the owner wants non-coders making games, and
non-coders think spatially ("the deck goes here, each player has a hand there"). But a pure canvas fails for a
150-piece, 60-rule game, so three things are non-negotiable: the outline (a searchable tree of everything,
the canvas is only one view of it), the rulebook (rules are not on the table, so they get their own list
grouped by event), and the command palette. The canvas is the friendly front door; the outline and rulebook are
what scale.

Principle list that every decision below follows:

1. One source of truth: the `GameDefinition` JSON. Every view (canvas, outline, sentences, blocks, text, JSON) is a
   view of it, edits go through one command layer (section 7.6), and everything undoes.
2. Nothing is shape-specific. "Zone", "board", "track" are all *places*; a grid is a place with spaces. The
   palette offers presets, the inspector shows generic properties.
3. Say the intention, write the rule. Designers should rarely need to know which kind of rule they are making.
4. Every pointer gesture has a keyboard and menu twin.
5. Problems appear on the thing that has them.

---

## 2. Layout

### 2.1 Vocabulary shown to designers

Keep the engine words out of the surface. Map once in a `phrasebook.ts` and use it everywhere:

| Engine | Designer sees |
|---|---|
| component / piece type | **Piece** (a "kind of piece"; individual copies are "copies") |
| zone, board space | **Place** (a **Space** when it is on a map or grid) |
| link | **Connection** |
| variable | **Value** ("score", "coins") |
| phase | **Stage** |
| action | **Thing players can do** (button label: "Action") |
| rule `on:moved/changed/acted/turn` | **When ...** rule |
| rule `on:always` | **"As soon as ..."** rule (also called a check) |
| procedure | **Routine** |
| function | **Calculation** |
| options / variants / expansions | **Options**, **Variants**, **Expansions** |

The word "Always true" disappears. "As soon as the score reaches 10 -> the game ends" is what a person says.

### 2.2 Desktop (> 1100px): four regions

```
+--------------------------------------------------------------------------------------------+
| <- All games  Harbour Town  [Saved 2s ago]  [Undo][Redo][History v]   (Build | Try it)  [Share][Publish] |
|  [Search or command...  Ctrl+K]                                                  Problems: 2 !  |
+---------------+----------------------------------------------------+-----------------------+
| PALETTE/OUTLINE|                 CANVAS  (the table)               | INSPECTOR             |
| [Add | Outline]|  +---------------------------------------------+  |  Selected: Coin (piece)|
|                |  |   [ Market ]    [ Deck 52 ]   [ Discard ]   |  |  Name   [Coin       ] |
| PIECES         |  |                                             |  |  Look   [img][colour] |
|  + New piece   |  |  [ Harbour map  ........................ ]  |  |  Copies [ 40 ]        |
|  Coin   x40    |  |  [ . . . . . . . . . . . . . . . . . . . ] |  |  Starts [ Bank v ]    |
|  Ship   x12    |  |                                             |  |  Properties           |
|  Crate  x30    |  |  South seat: [Hand] [Tableau] [Score 0]     |  |  Rules about it (2)   |
| PLACES         |  +---------------------------------------------+  |   "When played ->..." |
|  + New place   |  seat / zoom / grid toggles:  [Seat: South v]     |  [ + Add rule... v ]  |
|  Market, Deck  |                                                    |  Where is this used?  |
| VALUES         +----------------------------------------------------+  Problems (1)         |
|  score, coins  |  FLOW STRIP  (stages, left to right)               |                       |
| RECIPES  >     |  [Setup] -> [ Draft: everyone picks ] -> [ Play ] -> (End)                   |
| OPTIONS  >     |             Pick card   Pass       Buy  Move  Pass    "Score >= 10"          |
+---------------+----------------------------------------------------+-----------------------+
```

Regions and what lives where:

| Region | Width | Contents |
|---|---|---|
| **Top bar** | full | Back link, name, save state, undo/redo/history, Build / Try it switch, search/command box, problem count button, Share, Publish. |
| **Left rail** | 280px, collapsible | Two tabs: **Add** (palette: presets and recipes to drag in) and **Outline** (searchable tree: Pieces, Places, Values, Stages, Rulebook, Options and variants, Art, Scoring). The outline is the "everything" view; it is what scales. |
| **Canvas** | flexible | The real renderer, in edit mode (section 2.5). Seat picker (whose view of the table), zoom, fit. Selection ring, drop targets, problem badges. |
| **Inspector** | 340px, collapsible | The selected thing, with sections. Always ends with "Rules about this", "Where is this used?", "Problems". Nothing selected: shows **the game** (name, players, how it ends, who goes first, options). |
| **Flow strip** | bottom, 140px, expandable to 50% | Stages as chips on a path, each listing its actions as small chips; end conditions at the right. Selecting a stage selects it in the inspector. Expand to a full **Rulebook** view (section 4.5). |

Why the flow strip is always visible and not a tab: the main design failure today is that stages, actions and rules are
three separate sections far apart on a long page. Designers lose the thread of "what happens in a turn". The flow strip
is the thread.

The canvas is not the only way in. Under the strip, a **Rulebook** toggle swaps the canvas for a full-height list of all rules
grouped as: *At the start*, *In each stage*, *When ... happens*, *As soon as ...*, *Routines*, *Calculations*, *Scoring and ending*.
That is where the 60-rule game lives day to day.

### 2.3 Tablet (700 to 1100px)

```
+--------------------------------------------------------------+
| <- Harbour Town [Saved]  [Undo][Redo] (Build|Try it) [Search][...] |
+--------------------------------------------------------------+
|  CANVAS (full width)                                  [+ Add]|
|                                                  [Outline]    |
|                                                              |
+--------------------------------------------------------------+
|  FLOW STRIP  [Setup] -> [Draft] -> [Play] -> (End)           |
+--------------------------------------------------------------+
   Palette/Outline = left drawer (320px, overlays canvas)
   Inspector       = right drawer (360px) opens on selection, closes with Escape/Done
```

Both side regions become drawers that overlay the canvas. Only one is open at a time. A selected object opens the
inspector drawer automatically; "Done" or Escape returns focus to the object on the canvas. Drawers do not shift the
canvas (no re-layout jank, and the preview keeps its scale).

### 2.4 Phone (< 700px)

```
+-----------------------------+
| <- Harbour Town  [Saved] [⋯]|
| (Build | Try it)   [Search] |
+-----------------------------+
|                             |
|   CANVAS (full width,       |
|   pinch to zoom, one seat)  |
|                             |
+-----------------------------+
| FLOW: [Setup][Draft][Play]> |   <- one row, horizontal scroll, snap
+-----------------------------+
| [ Table ][ Rules ][ Things ]|   <- bottom tab bar, 56px
|                  ( + ) FAB  |   <- opens Add sheet
+-----------------------------+
```

- Bottom tab bar swaps the main area: **Table** (canvas), **Rules** (rulebook list), **Things** (outline).
- The **(+) floating button** opens a bottom sheet with the Add palette (large rows, 56px) and recipes. This is the phone replacement for dragging from the palette.
- Selecting something opens the inspector as a **bottom sheet** at 60% height, draggable to full height via a handle
  (the handle is a button with keyboard support, `aria-label="Resize panel"`). The canvas stays visible above.
- Drag and drop on phone is only used for reordering within a list, with an explicit drag handle (touch-action
  none on the handle only, so scrolling still works). Everything else on phone uses menus ("Move to ...").
- The block editor opens as a **full-screen sheet** with its own header (Back, rule name, Undo). Never inline.
- Try it on phone is full screen with a collapsible bottom bar for seat, step back and trace.
- Every target is at least 44px. The canvas is the only place smaller things appear, and everything on it also has
  an outline row.

### 2.5 Canvas edit mode: how the real renderer is used

The renderer must not be forked. Add one optional, platform-owned wrapper in the designer (`CanvasHost.tsx`) that:

- renders `CustomGame` with a `view` produced by the preview endpoint (section 6.3) for the selected seat;
- supplies an **edit overlay** through a new optional React context (`EditHostContext`) that the renderer reads in `ZoneView`, `BoardView`, `Cards` and `PieceTree`. When absent (every real game) nothing changes. When present it adds, per zone, space and card: a
  `data-dz-kind` / `data-dz-id` attribute, a click-to-select handler, a drop-target registration, and a badge slot;
- never interprets game state itself (the boundary rule: platform chrome knows nothing about game rules).

Because the preview shows the *start* of the game, a designer sees real shuffled cards in real zones, not mock-ups. Empty
places draw an obvious dashed "Empty: Discard" placeholder in edit mode only so they can be selected and dropped onto.
Hidden information (other players' hands) is shown as the selected seat sees it, with a **"See everything"** toggle in edit
mode that asks the preview endpoint for the full state.

Where a place has no position yet (zones in the generic renderer are laid out by the renderer), the canvas offers an
**arrange mode** (section 3.3): zones snap to a coarse layout grid and the definition gains a `layout` hint per place.
(Needs a small spec addition: `zones[].layout { area, order }` or equivalent; flagged in section 10 risks. Phase 1 does not
depend on it.)

---

## 3. Direct manipulation

### 3.1 Rules of the road

- Selection is the primary verb. Click, tap or Enter selects; Escape clears. The inspector follows selection.
- Everything draggable has a visible **drag handle** (six dots) in lists and a lifted-card look on the canvas.
- Drag starts after 6px of movement (mouse), or after a 250ms hold (touch, only on a handle).
- While dragging, every valid drop target glows `--neon-cyan` with a dashed edge, invalid ones dim. A one-line caption near the
  pointer says what the drop will do: "Start in: Market" or "Allow in: Play stage". Never colour alone: valid targets also get a
  label chip and the caption.
- Dropping always performs a single command (undo is one step) and the live region announces it:
  "Added Coin: starts in Market. Undo with Control Z."
- **Every drop has a menu twin** (3.4) and **a keyboard twin** (3.5).
- Library: use `@dnd-kit/core` and `@dnd-kit/sortable` (keyboard sensor, pointer sensor with activation constraints, announcements
  API). Do not hand-roll. Add dnd-kit's `Announcements` strings in plain English as listed below.

### 3.2 Drag table

| Drag this | Onto this | Meaning in the definition | Keyboard / menu twin |
|---|---|---|---|
| **Piece** (palette or outline) | a **Place** on canvas or outline | "These start here": adds a `setup` step that creates N copies of the piece in that place (N from a small popover that appears, default 1; for pieces with `copies` set, uses all). The step is stored as a *setup entry*, shown in the place inspector under "Starts with". | Piece menu: "Put some in ... > (place list)". Place menu: "Add pieces that start here ..." |
| **Piece** | a **Player area** (hand, tableau of a seat) | Same, but dealt per player: "Each player starts with N". | Piece menu "Deal to each player ..." |
| **Piece** | the **empty canvas** | Creates a place of default kind at that spot and starts them there. | Add menu "New place with these ..." |
| **Piece** (a copy on canvas) | another **Place** | Edits the starting arrangement (Setup preview): moves the setup step; it does not create a rule. The inspector says "Starting position changed". Only in Build mode; in Try it a drag is an attempt at a game move. | Selected copy > menu "Move to ..." |
| **Place preset** (palette: Pile, Hand, Row, Grid, Track, Map, Tableau) | the **canvas** | New place at drop position (layout hint). Presets fill sensible properties (visibility, stacked or spread, grid size). | Add > Place > (preset); it appears at the next free position and is selected |
| **Space** (on a map editor) | the map | Moves the space (x, y as percentages). | Arrow keys nudge 1%, Shift+arrows 5%; "Position ..." number fields in inspector |
| **Space** | another space with **Alt** held, or the "Connect" tool | New connection from the first to the second. | Space menu "Connect to ..." > pick space(s) |
| **Place or piece** (outline row) | another row | Reorder within parent. Never reparent except where meaningful (a piece into a "Group"). | Row menu "Move up / down / to top / to bottom / to position ..." and `Alt+Up/Down` |
| **Action** (from the Actions list in palette or another stage) | a **Stage** chip in the flow strip | "Allowed in this stage": adds the action id to `phases[].actions`. Dropping with Shift held moves it from its current stage; otherwise it is added (also allowed). | Action menu "Allow in stage ..." (checkbox list of stages); stage menu "Add something players can do here > Use existing ..." |
| **Stage** chip | another position in the strip | Reorders the stage list (the first one runs first after setup). A tooltip warns "Stages move by rules too (go to ...). Reordering changes where the game starts." | Stage menu "Move earlier / later"; `Alt+Left/Right` |
| **Action chip** inside a stage | another stage | Moves it (remove from one `actions`, add to other). | Chip menu "Move to stage ..." |
| **Rule card** | another position in the rulebook | Reorders (rule order is definition order, which matters for triggered rules) | Card menu "Move up / down / to ..."; `Alt+Up/Down` |
| **Rule card** | a **different event group** | Changes its trigger, with a confirm toast ("Now runs when a value changes. You'll need to pick which value.") and a problem badge until the missing detail is set. | Card menu "Change when this runs ..." |
| **A block of steps** (a step in the sentence card or a block stack in Blockly) | another rule card, or another action's "What happens" | Moves the steps. Names bound in the source rule (e.g. `piece`, `to`) that are not bound in the target are flagged immediately with a one-click fix ("Use `me` instead"?) or a problem badge. Alt/Option held = copy. | Step menu "Move to ... > (rule list)" and "Copy to ..." |
| **A step** | inside the same rule | Reorders. | `Alt+Up/Down`; menu "Move up/down" |
| **A piece, a place, a value** from outline | a **slot** in a sentence card or a field | Fills the slot with that name (a "chip"). | Slot popover is a searchable list; pressing Enter on a chip in the outline while a slot is focused ("Use here") |
| **A value chip** | a sentence slot | Same as above. | Same. |
| **An image file from the desktop** | a **piece** on canvas, or piece row/art well in inspector | Uploads asset (existing `uploadAsset`) and sets the piece's `view.card.image`. Dropping many files on the Art list creates assets only. Dropping a file on a *place* sets its background. Dropping onto the empty canvas sets the table background (`style`). | Inspector "Picture ... > Upload / Choose from library"; paste an image (Ctrl+V) when a piece is selected |
| **A spreadsheet / CSV file** onto the Pieces outline | the list | "Import pieces": opens a mapping dialog (columns to name, copies, properties). | Outline "Import ..." button |
| **A recipe** (gallery) | a place, a stage, or the canvas | Applies the recipe (section 5) with the target pre-filled as its main parameter. | Recipe card "Use ..." opens the parameter form |
| **Multi-selection** (several pieces) | a place | One "starts here" step per piece type, or a single grouped step. | Same menu on a multi-selection |

### 3.3 The canvas: layout and arrangement

- **Arrange** is a toggle in the canvas toolbar. In arrange mode places show resize handles and can be moved on a 12-column snap
  grid. It writes the place's `layout` hint (to be added to the spec). Outside arrange mode, clicks select, they do not move.
- Map spaces are always directly movable in the map editor (a focused view of the board: double-click a board place), keeping the existing
  `BoardEditor` code and interaction.

### 3.4 The "Move to ..." menu twin

Every drag has a plain menu command that opens a small searchable dialog ("Move Coin to ...", a list of valid targets with
a short description, Enter confirms). This is the primary path for touch and keyboard users, and also what a screen reader user
will use. The dialog is the same component for every move (`MoveToDialog`) with props `{ what, targets, onChoose }`.

### 3.5 Keyboard twin for drag

For lists and for the canvas, use the dnd-kit keyboard sensor with these standards (all announced in the live region):

- Focus a handle or item. **Space** picks it up: "Picked up Coin. Press arrow keys to choose a place, Space to drop, Escape to cancel."
- **Arrow keys** move between valid drop targets (in DOM order; spatial order on the canvas). Announce: "Over Market. Coin will start here."
- **Space** drops: "Dropped. Coin now starts in Market." **Escape** cancels: "Cancelled. Coin is back where it was."
- **Alt+Up/Down/Left/Right** on any list item moves it directly without a pick-up phase, announcing the new position ("Rule 3 of 12").
- **Ctrl+X / Ctrl+C / Ctrl+V** work as a cut/paste clipboard for pieces, steps and rules: "Cut Coin. Move to a place and press Control V to start Coin there." A visible "Clipboard: 2 pieces [Clear]" chip appears in the top bar so the state is not hidden.
- A single `Move to ...` command is on every item menu (section 4). This is what meets WCAG 2.5.7 (Dragging Movements): a single-pointer, non-dragging alternative exists for everything that drags.

### 3.5.1 Announcements to write (starter list)

| Event | Text |
|---|---|
| Pick up | "Picked up {name}. {instructions}" |
| Over | "{name} is over {target}. Dropping will {effect}." |
| Drop | "{name} dropped. {result}. Press Control Z to undo." |
| Cancel | "Move cancelled." |
| Reorder | "{name} moved to position {n} of {total}." |
| Invalid | "Cannot drop here: {reason}." |

---

## 4. Action menus

### 4.1 One menu, three ways in

Every selectable thing (on canvas, in outline, in flow strip, in the rulebook) has the **same menu**:

- a **"⋯" button** (`aria-label="Actions for {name}"`, 44px) on every row and in the inspector header;
- **right-click** (and long-press on touch) opens the same menu at the pointer;
- the **"+ Add rule" button** in the inspector opens the *Add* sub-menu only;
- **Shift+F10 / the Menu key** opens it from the keyboard; **Ctrl+K** also finds every menu entry by name for the selected thing
  ("Selected: Coin. > When this is played ...").

Menu anatomy (one component, `ActionMenu`): a group "Add", a group "Change", a group "Organise", and a group "Remove". The first group is the
intention list below. The remaining groups are always the same:

```
+------------------------------------------+
|  Coin  (piece)                            |
|------------------------------------------|
|  ADD A RULE                               |
|  >  When this is played ...               |
|  >  Only allow playing this if ...        |
|  >  Give it a power                       |
|  >  Score it at the end                   |
|  >  When this arrives somewhere ...      |
|  >  Hide it from other players           |
|------------------------------------------|
|  Rename...         F2                     |
|  Picture...                               |
|  Duplicate         Ctrl+D                 |
|  Move to ...                              |
|  Where is this used?                      |
|------------------------------------------|
|  Delete            Del                    |
+------------------------------------------+
```

Entries are verbs phrased as what the designer wants. Entries that need a missing piece of the game are
**not hidden** (hidden things cannot be learned); they are shown with a short reason ("Needs a stage first. Add one?") and activating
them does the prerequisite in one step.

### 4.2 What picking an entry does (the contract)

Every entry runs a **`Creator`**: `(definition, target, params?) -> { patch, focus }`, where `patch` is a set of commands for the command layer (one undo
step) and `focus` says where the designer lands. The landing rule is always the same:

1. The new rule or action appears as a **sentence card** in the inspector (and is scrolled into view in the rulebook), expanded, with the first unfilled slot
   focused and its picker open.
2. The thing it concerns on the canvas pulses once (suppressed with reduced motion; a persistent outline appears instead).
3. A toast with **Undo** and **Show in rulebook** appears; the live region announces "Added rule: when Coin is played. Choose what happens."

If the creator needs one answer to be useful (a number, a place), it asks it as an **inline popover on the new card**, never a separate dialog.

### 4.3 Menus per kind of thing, and what each entry writes

Names in `{braces}` are bound names the creator pre-fills. "Event" refers to `rules[].on`. Fragments are abbreviated;
the exact shape is section 13 and 15 of `engine-core-format.md`.

#### Piece (a kind of piece, e.g. "Coin" or a card type)

| Menu entry | Writes | Lands on |
|---|---|---|
| **When this is played ...** | An *action* `play{Piece}` (`label: "Play {piece}"`) with a choice `card` from `me.hand` filtered to this piece type; the designer's steps go in the action's `effect` ("What happens"). The action is added to the stage you are in (or the only stage). Sentence card: "When a player plays {Piece} -> [add a step]". | New action card, "What happens" step picker open |
| **Only allow playing this if ...** | A `require` entry on that piece's play action (creates the action first if absent). Sentence card "Players may only play {Piece} if [condition]". The condition picker offers phrases ("it is my turn", "I have at least N of ...", "the place is empty"). | `require` slot |
| **When this arrives somewhere ...** | Triggered rule `{ on: "moved", if: "piece.type == '{piece}'" , do: "" }` with `piece`, `from`, `to` bound. Sentence: "When a {Piece} moves from [anywhere] to [anywhere] -> ..." | Slot "to [place]" |
| **When this leaves a place ...** | Same as above with `from` pre-filled blank. | Slot "from" |
| **Give it a power** | An *ability* on the piece (section 15 abilities on pieces): a name, a "when it can be used" choice (on your turn / when played / any time), a cost slot, an effect. Written as a piece-level ability whose id is `power{Piece}` and surfaced as an action while the piece is in a place where it can be used. Card: "{Piece} power: *Name* - once per turn - [pay: nothing] -> [add a step]". | Power name field |
| **Score it at the end** | A line in `result.score` (and a standing check if the game ends by score): Sentence "At the end, each {Piece} you own is worth [N] points" -> adds `count(me.owned of type) * N` to the score; if scoring is not yet set, also adds "Game ends" prompt to the game menu. | Slot N |
| **Hide it from other players** | Sets `visibility` / a `hide(piece)` in setup: "Hidden from others until [revealed ...]". Adds the card's per-piece visibility as setup step; offers "Reveal it when [event]" as follow-up. | Visibility popover |
| **Put some on the table ...** (also Place menu) | A setup step, same as the drag onto a place. | Popover: how many, where |
| **Deal to each player ...** | `setup` step "deal N of {Piece} to each player's {hand}". Prefers the *Deal* recipe (section 5). | Popover |
| **Give it numbers or traits** | Adds a property (`props`) from a list: "Cost", "Points", "Colour", "Suit", custom. | Property row |
| **Make it stack on other pieces** | Enables pieces-on-pieces (section 15) for this piece type: it may carry other pieces. | Inspector toggle |
| **Different look when ...** | Adds an expression to `view.card` (face down, rotated if used). Sentence: "Show {Piece} face down when [condition]". | Condition slot |

#### Place (zone or board, e.g. "Market", "Hand", "Harbour map")

| Menu entry | Writes | Lands on |
|---|---|---|
| **When something arrives here ...** | `{ on: "moved", if: "to.id == '{place}'", do: "" }` with `piece`, `from`, `to` bound. | Step picker |
| **When something leaves here ...** | Same with `from.id`. | Step picker |
| **Players can take from here** | An action `takeFrom{Place}` with `choice piece from {place}` (count 1 by default; "How many?" popover) and `effect: move(piece, me.hand)`. Added to the current stage. | Choice card, "Put it in [a place]" slot |
| **Players can put things here** | Action `putIn{Place}` with a choice from `me.hand`, effect moves to the place; offers "Only if ..." | Card |
| **Players can move things from here** | Action with source this place, destination choice among linked spaces (for boards) or places. | Card |
| **Hide it from other players** | `visibility: "owner"` (hand) or `"hidden"`; with explanatory text "Only {owner} sees what is here." | Visibility popover |
| **Show only the top card** | `stacked: true` / `showTop` setting (whatever the zone property is called). | Toggle |
| **Limit how many fit** | A `require` on actions moving into this place: "at most [N]"; plus standing rule offer "When it is full -> ...". | N slot |
| **Refill when empty** | Triggered rule `{ on: "moved", if: "count(from) == 0", do: "" }` and the *Refill* recipe's params prefilled. | Source place slot |
| **Set it up with ...** | Same as the "starts here" drop. | Popover |
| **Shuffle it ...** | Adds a step `shuffle({place})` to a chosen moment: setup (default), "each time something arrives", "at the start of each round". | Moment picker |
| **Turn it into a map/grid/track** (board presets) | Sets `generate` on the board (rows, cols, count). | Inspector section |
| **Connect to ...** (spaces) | New connection(s); kind free text; one-way checkbox. | Link row |
| **When a piece lands on this space ...** (spaces) | Triggered `moved` rule with `to.id == '{space}'`. Example: "ladders". | Step picker |

#### Value (a variable, e.g. "score", "coins", "round")

| Menu entry | Writes | Lands on |
|---|---|---|
| **When this reaches ...** | Rule `{ on: "changed", var: "{value}", if: "new >= [N]", do: "" }`, with `player`, `old`, `new` bound for per-player values. Sentence: "When a player's {score} reaches [10] -> ...". | N slot |
| **When this changes ...** | `on: "changed"` rule with no condition. | Step picker |
| **Highest wins / Lowest wins** | Sets the game's *result*: scoring `result.score = player.{value}` and the winners rule (a standing check "As soon as the game ends -> highest {value} wins"). Asks "Ties: share the win / break by [value]" inline. | Tie-break slot |
| **First to reach N wins** | Standing rule `{ on: "always", if: "any(players, p => p.{value} >= N)", do: "endGame(...)" }`. | N slot |
| **Start at ...** | Initial value (`init`), per player if it is per-player. | Number field |
| **Make it private / public** | `visibility` field. | Radio |
| **Calculate it from other things** | Turns it into a derived value (`compute`); opens a calculation card. | Expression slot |
| **Show it on the table** | Adds it to the header/player panel display. | Toggle |
| **Change it when ...** | Opens a two-step popover "When [event] -> change {value} by [N]" and writes the matching triggered rule. | Event picker |

#### Stage (a phase)

| Menu entry | Writes | Lands on |
|---|---|---|
| **Add something players can do here** | Opens a sub-menu: **Use an existing action...**, **Take cards**, **Play a card**, **Move a piece**, **Pass**, **Something else (blank)**. Each creates an `action` and adds its id to `phases[n].actions`. | Action card |
| **Who acts here?** | Sets `active`: "The current player", "Everyone", "Everyone who has not passed", "Custom ..." (sentence). | Popover |
| **Everyone chooses at once** | `mode: "simultaneous"`; shows a hint card "Players choose secretly, then all choices resolve in turn order". Adds optional "After everyone has chosen -> ..." (`afterAll`). | `afterAll` step |
| **Give it a time limit** | Clock on the stage (section 15 clocks): "Each player has [90] seconds. When time runs out -> [skip their turn / do this]". | Seconds slot |
| **When this stage starts ...** | `onEnter` step list, shown as a sentence "When this stage starts -> ...". | Step picker |
| **When this stage ends ...** | `onExit`. | Step picker |
| **Go to the next stage when ...** | Standing-style rule: `{ on: "always", if: "[condition]", do: "goto('{next}')" }`. The condition picker includes "everyone has passed", "the deck is empty", "N rounds have passed". | Condition slot |
| **Add a stage after this** / **Add a stage before this** | New stage, with prompt and an empty action list; menu pre-filled "Name this stage". | Name field |
| **Duplicate**, **Move earlier / later** | As usual. | |

#### The game (the top-level thing, shown when nothing is selected, and in the top bar's "Game" menu)

| Menu entry | Writes | Lands on |
|---|---|---|
| **How does it end?** | Opens a chooser: **First to a score**, **When the deck runs out**, **After N rounds**, **When someone empties their hand**, **When nobody can move**, **Something else**. Each writes a standing rule + `endGame` fragment (shared with the matching recipe). | The new rule card |
| **Who wins?** | Highest/lowest value, last player standing, team result. Sets `result.score` and the `endGame` winner expression. | Card |
| **Who goes first?** | `setup`: "The [youngest/random/host/seat 1] player starts" writes `current = ...`. | Popover |
| **What order do players take turns in?** | "Clockwise", "Highest {value} first", "Anticlockwise", "By a rule". Writes `order`/`next` logic and a *turn* rule. | Popover |
| **How many players?** | `meta.minPlayers/maxPlayers`, with a hint "Seats change the table". | Number fields |
| **Add teams** | `meta.teams: "seatParity"` or by choice. | Toggle |
| **Add an option players can switch on/off** | New option and sets "Only included when ..." on things you pick next (see section 8). | Option card |
| **Add a variant / expansion** | Section 8. | |

#### Rule, action and step (the sentence cards themselves)

| Menu entry | Writes |
|---|---|
| **Add a condition ("only if ...")** | `if` / `require` gains a condition slot |
| **Add another step** / **Add a step: ... (Move something, Change a value, Draw, Shuffle, Say something, End the game, Go to stage ...)** | A step appended to `do`/`effect` |
| **Run this rule only in option ...** | Adds "Only included when" (existing feature, preserved) |
| **Turn into a routine** | Extracts the selected steps into a `procedure` with params = the bound names used; replaces them with a call |
| **Show as blocks / text** | View switch (section 5) |
| **Copy / Duplicate / Move to ...** | As above |

### 4.4 Cross-cutting rules for menus

- Everything is reachable via search: Ctrl+K lists all menu entries for the selection first, then global commands.
- Menus are `role="menu"` with `menuitem`s, arrow-key navigation, type-ahead, Escape returns focus to the trigger, and sub-menus open
  with Right arrow. On phone the same menu renders as a **bottom sheet** with 48px rows.
- Disabled entries use `aria-disabled` (still focusable) and show the reason as the description, never silently disappear.
- The text of each entry is the intention. The id of the underlying `Creator` is not shown.

### 4.5 The Rulebook (the 60-rule view)

A full-height list, grouped (with counts and collapse), with a filter chip row: *All, Needs attention, Used by [selection], Option-only, Recently changed*.
Each rule is one sentence card in collapsed form (one line) and expands in place. Cards can be dragged between groups, filtered by the
selected piece or place ("Rules about Coin"), and sorted by definition order. A **map mode** (Phase 5) draws a small graph of "this rule can start that
rule" to find loops (triggered rules that cause each other), a major bug source in section 13.5.

---

## 5. Rules that read as sentences

### 5.1 The sentence card

The default view of any rule, action, ability or check is a **sentence card**. The card is a form disguised as a sentence: every
underlined word is a slot, every slot is a button with a picker.

```
+----------------------------------------------------------------------------------+
| ::  WHEN  [a piece] moves onto [a space] [with a jump]             [⋯]  (!)       |
|        |-> then                                                                    |
|          1. [Move] [that piece] to [the space it jumps to]                  [⋯]   |
|          2. [Change] [score] of [its owner] by [+1]                         [⋯]   |
|          [+ Add a step]                                                          |
|        Only if [the piece is mine]                      [+ Add a condition]       |
|  ---------------------------------------------------------------------------   |
|  Runs: after any move.   Uses names:  piece  from  to      [Blocks] [Text] [Test]|
+----------------------------------------------------------------------------------+
   (!) = problem badge; hover or focus shows the message and the one-click fix
```

Parts:

- **Handle** `::` (drag; the card also has Alt+arrow reorder).
- **Trigger sentence**: "When {thing} {verb} ..." the first line, built from `on`. Slots depend on the event:
  - moved: piece (any / of kind ...), from (anywhere / place ...), to (anywhere / place ...)
  - changed: value, optional condition on `old`/`new`
  - acted: which action (any / ...)
  - turn: "When the turn passes to [anyone / the next player]"
  - always: "As soon as [condition]"
- **Condition line** ("Only if ...") is a stack of conditions joined by "and"; "or" via a menu. Each is a sentence with slots.
- **Steps** are numbered and each is one line. Each step type is a **template** with slots (the catalogue below).
- **Footer** shows the bound names available ("piece, from, to") as chips. A chip can be dragged into a slot or activated with Enter while a slot is focused.
- **View switch** (`Sentences | Blocks | Text`), per card, remembered per designer.

### 5.2 Slots, chips and pickers

- A slot is a `button` styled as an underlined chip (never gold, which is reserved for "important"; use
  a neutral surface with a kind icon plus text: piece (diamond), place (square), value (hash), player (person), number (#), text (T). Colour is never the only signal.)
- Activating a slot opens a **picker popover** (or bottom sheet on phone) with: a search box, sections "Names in scope" (bound names, top), "Pieces", "Places",
  "Values", "Players", "Calculations", and a bottom row "Write an expression ...".
- The picker for a number slot: a stepper, plus "A value ...", "Count of ...", "Random ...", "Calculation ...".
- Picking a *composite* (e.g. "the number of cards in [Market]") opens a nested sentence (an expression sentence), up to 2 levels; beyond that it shows
  "custom expression" which opens the expression editor (blocks or text).
- Every picker is keyboard-first: type to filter, arrows, Enter selects, Escape closes and focus returns to the slot.
- Slots that reference a name that no longer exists show a **broken chip** (dashed edge, the word "missing" and an icon) and a fix menu: "Pick another / Recreate {name}".

### 5.3 The step catalogue (templates)

Each is the *phrasebook* of one AST shape. Phase 2 ships at least these:

| Step sentence | Underlying |
|---|---|
| Move [piece(s)] to [place] (top / bottom / shuffled in) | `move(x, z)` |
| Draw [N] from [place] to [place/player's hand] | `draw`/`move` loop |
| Deal [N] to each player | `dealHand(n)` style routine or loop |
| Change [value] of [player] by [N] / set to [N] | assignment |
| Shuffle [place] | `shuffle` |
| Reveal [piece] to [players] / Hide [piece] | `reveal` / `hide` |
| Say [text] in the log | log step |
| If [condition] then [steps] otherwise [steps] | `if` |
| For each [thing] in [list] do [steps] | `forEach` |
| Pass the turn to [player / next player] | `current = ...` |
| Go to stage [stage] / Start stage [stage] and come back | `goto`, `enter`/`leave` |
| End the game, winners: [players] | `endGame` |
| Run [routine] with [inputs] | procedure call |
| Start a timer [name] for [N] seconds | clocks |
| Roll [dice N sides] into [value] | `random` |

If a step does not match a template, the card shows it as **"Custom step"** with the code excerpt and an "Edit as blocks / Edit as text" button. The
rest of the card still reads as a sentence. This hybrid is the key: a rule is never all-or-nothing in sentence mode.

### 5.4 Keeping three views in sync

- The stored truth is the expression/step **text** already in the definition (`do`, `effect`, `require`, `if`); blocks and sentences are parsed from it
  using the existing AST work (`blocks/blocklyAst.ts`, `evalExpr.ts`) and the server's parser.
- **Sentences <-> Text <-> Blocks all round-trip**: any edit writes through `ExprAst -> text` (canonical formatting) and then the other views re-parse.
- A **`parseStatus`** per rule: `ok` (all three views available), `partial` (sentences show Custom steps; blocks and text work), `text-only` (blocks cannot
  represent it; shown with an explanation, existing behaviour).
- Only one view of a card is mounted at a time; switching keeps selection (the selected step stays selected).
- Formatting: the canonical printer is the *only* writer, so switching views never produces diffs the designer did not make. Comments the designer typed in
  text mode are preserved in the stored text and shown as a step note in sentences ("Note: ...").

### 5.5 The block editor ("Scratch-style depth")

The existing `BlocklyEditor.tsx` is kept and re-housed:

- **Where:** a docked, **full-height panel** that replaces the canvas area (the canvas collapses to a thumbnail strip with the seat picker) when a card goes "Show as blocks".
  Header: rule sentence in one line (editable slots stay), view switch, Undo, "Close" returns to the sentence card. On tablet it is a full-width overlay; on phone, a full-screen sheet.
- **Palette:** the toolbox gets a **search box at the top** ("Find a block"), recently used blocks, and the colour categories are given **text labels and icons** (not colour
  only). Categories renamed to the designer vocabulary (Pieces, Places, Values, Players, Maths, Decisions, Lists, Routines).
- **Between rules:** the workspace can show **several rules at once** (pin a second rule beside the first in a split) so blocks can be dragged between them. The drop
  maps to the same "move steps" command as in 3.2, with the bound-names check.
- **Bound names** appear as a fixed strip of draggable "variable" blocks at the top of the workspace (piece, from, to, me, ...), instead of the user having to know
  they exist.
- **Keyboard:** Blockly's keyboard navigation plugin (`@blockly/keyboard-navigation`) must be wired in and documented in an in-panel "Keyboard help" dialog. Where Blockly
  cannot do an operation by keyboard, the text view and the sentence cards remain the accessible path, and this is stated in the help.
- **Why not make blocks the default?** The audience includes people who find blocks fiddly for simple rules; a one-line sentence is faster to read and edit for 80%
  of rules. Blocks are the place to go for loops, nested conditions and anything custom.

---

## 6. Recipes, first run, and live play

### 6.1 Recipes (building blocks, not genre templates)

A **recipe** is a parameterised fragment: some pieces, places, values, actions and rules, plus a form. Applying it writes ordinary definition content
that the designer then owns (no link back to the recipe; a small "Made from: Deal N to each player" note remains in the card for reference). Recipes
never carry a genre ("trick-taking game", "worker placement"). They are small, generic, and composable. Recipes live in the palette's **Recipes** section, in a searchable gallery
(each card: name, one-line description, a thumbnail of what it adds, "Use").

Parameter forms are generated from a recipe's declared params (`piece`, `place`, `value`, `number`, `player-count`, `choice`), with pickers that offer **"Create a new
one"** inline so a designer is never blocked on a missing piece or place.

Initial gallery (each lists what it creates):

| Recipe | Parameters | Creates |
|---|---|---|
| **Deal N to each player** | kind of piece, from place, hand place, N | Hand place per seat (owner-visible) if absent; a setup step (shuffle then deal) |
| **Take turns clockwise** | stage to apply to | Stage `active: current`; a `turn` advance step at the end of the action; sets `order` |
| **Take turns by a value (lowest first)** | value | A turn-order step using `order = sortBy(...)` |
| **Everyone picks at once, then reveal** | action, place for chosen cards | Stage in `simultaneous` mode, hidden choice, `afterAll` reveal step |
| **Draw to refill your hand** | hand place, draw place, hand size N | Rule on turn end: draw until hand is N; recycle discard when empty (optional param) |
| **Draw a card** (one action) | draw place, hand place | An action "Draw" in a stage |
| **Play a card from your hand** | hand place, target place, optional condition | Action with choice from hand and effect |
| **Most points wins** | value | Scoring and an `endGame` winner expression |
| **First to a score wins** | value, N | Standing rule |
| **First to empty their hand wins** | hand place | Standing rule with `endGame` |
| **Game ends when the deck is empty** | place | Standing rule |
| **Game lasts N rounds** | N | `round` value, a turn rule incrementing it, end rule |
| **Bid for it** | currency value, what is sold | A stage with simultaneous or open bidding, resolution step |
| **Move along a track by a roll** | track place, dice | Track board (generated), roll action, move step, optional "ladder" rule hook |
| **Claim a link by paying cards** | board with connections, card kind | Action with choice of link and cards matching, effect moves cards and marks the link |
| **Place a tile next to another** | tile kind, board | Action with `require` "touches an existing tile", effect places it |
| **Capture by jumping** | board | Move action with `ray`/`go` path rule |
| **Roll dice and add them up** | N dice, value | Roll action |
| **Trade with another player** | values or pieces | Multi-actor stage with propose/accept |
| **Hidden role** | role pieces, deal | Owner-only value per player and reveal rule |
| **Count a set** (scoring) | piece kind, points table | Scoring step: sets of N score X |
| **Spot the match** (race) | cards, symbol property | All-players stage, first valid action wins (no turn order) |

(The last row shows why recipes must stay generic: it uses `turns` mode with several active players, section 13.2.) The gallery is
data (`recipes/*.json` files with a small template language), not code, so new recipes can be added without a release and, later, by users ("Save selection as recipe").

### 6.2 Guided first run

A full-screen stepper shown when a designer makes a new game (and reachable later via "Guide me" in the Game menu). Four short steps, each with an example
and a "Skip" link, and each ends with a live canvas so the designer sees the effect immediately. It produces a **playable draft** and drops the designer into the workspace.

```
 1  What are you making?          2  What is on the table?      3  What does a turn look like?   4  How does it end?
 ( ) A card game                   Pieces:  [+ Cards: 52   ]      Each turn a player can:        ( ) First to N points
 ( ) A board game (grid)           [ ] Dice [ ] Tokens [ ] Board   [x] Draw a card                ( ) Empty your hand
 ( ) A race along a track          Places:  [x] Deck [x] Hands     [x] Play a card                ( ) Deck runs out
 ( ) A game with hidden picks      [x] Discard [ ] Market         [ ] Move a piece               ( ) After N rounds
 ( ) Something else                Players: [ 2 ] to [ 4 ]         [ ] Pass                       ( ) Something else, I'll add it
```

- Step 1 is a *seed* only (it chooses a starting set of suggestions, never locks anything and never limits step 2 to a genre).
- Step 2 creates pieces and places (using the Deal recipe if hands are ticked). It shows the table as it will be after each tick.
- Step 3 creates actions in a single stage and, with "Take turns clockwise", the turn rule.
- Step 4 applies the matching end recipe.
- The result is validated, and **Try it** opens automatically on the first turn with a coach mark: "Press an action to play a turn."
- "Done" is never blocked by missing content: a draft with one place and no rules still opens (with a clear "Add something players can do" empty state on the flow strip).

Empty states everywhere teach: an empty flow strip shows "Players cannot do anything yet. [Add something players can do]". An empty rulebook shows three recipe cards.

### 6.3 Live play while building ("Try it")

`Build | Try it` is a switch in the top bar. In Try it the **same canvas** becomes a playable table; the left rail becomes the **Seats and history** panel; the inspector becomes the **Why and trace** panel. Nothing is saved to a room, nothing is shared.

```
+----------------------------------------------------------------------------------------------+
| Harbour Town   (Build | [Try it])    Seat: [South v]  [<- Step back] [Restart] [Same shuffle: on]|
+----------------+--------------------------------------------------------------+---------------+
| SEATS          |                  THE TABLE (real renderer, live)             | WHAT HAPPENED |
| (o) South  your|     [Market] [Deck 41] [Discard 3]                           |  Move 7: South|
|     turn  12   |     ........                                                 |  played Ship  |
| ( ) West       |     South hand: [c][c][c][c]                                 |   + Rule 'dock'|
| ( ) North      |                                                              |     fired:     |
| [ ] Play all   |   Action bar: [Play] [Draw] [Pass] ...                       |     score +2   |
|     seats      |                                                              |   + Rule 'full'|
| HISTORY        |   Not allowed? "Buy: needs 3 coins. You have 2."  [Show rule]|     did not    |
|  1 South Draw  |                                                              |     fire (if..)|
|  2 West  Play  |                                                              | [Why not?   v] |
|  ...  [Jump]   |                                                              | [Copy a bug    |
|                |  Legal now: 4 actions                  [Show all actions]    |  report]       |
+----------------+--------------------------------------------------------------+---------------+
```

Features:

- **Any seat, instantly.** Seat radio buttons switch the viewpoint (including `Play all seats` where the acting seat is automatically shown after every move, so one person can test alone). The table shows exactly what that seat would see.
- **Step back / forward / jump to move N / restart.** Because the state is a pure function of (definition, seed, actions list), back and jump are replay, not mutation.
- **Same shuffle toggle.** Restart with the same seed (reproducible) or a new seed. The seed is shown and editable ("Seed 4821") and is saved with a bug report.
- **Why is this not allowed?** Any greyed action or refused drop shows a reason inline ("Needs 3 coins; you have 2"). The preview returns, per refused/disabled action, which `require` failed (its path and its rule sentence). "Show rule" jumps the editor to that card. A "Why not ...?" menu in the right panel lists every action in the stage and why each is or is not available now.
- **Trace.** After each move the right panel lists which rules fired in order, with their bound names ("rule `ladder` fired: piece=ship, from=3, to=14, move ship to 28") and which rules were checked but did not fire (grouped, collapsed). Clicking an entry selects the rule card. Loops (limit hit) are shown clearly: "This rule fired 200 times and was stopped. Tap to see the first 5."
- **Edit while playing.** Selecting a rule from the trace and editing it keeps the Try it session: the definition is re-evaluated by replaying the same actions. If an action in the list is no longer legal, replay stops at that move and shows "Move 7 is not allowed any more. [Undo the edit] [Keep going from move 6]".
- **Scripted tests** ("Test games" from the existing Test tab) become saved **scenarios**: a name, seed, option settings and an action list that can be replayed. "Save this play as a scenario" is a button. Scenario results are shown as green/red chips in the top bar (non-colour: with a check or cross symbol).
- Try it respects options and variants: an option switcher in the left panel ("Preview as") replaces the existing PreviewBar.
- On phone, Try it is full-screen; seat picker, step back and trace are under a bottom bar with three buttons.
- Accessibility: moves announce through a live region the same way real game play does (reuse the renderer's announcements); the trace is a plain list (not a tooltip) and is announced as a summary ("3 rules fired") with details on demand.

#### What the backend must provide

A **stateless preview endpoint**. Everything needed to replay is sent every time; the server keeps nothing. That keeps it cheap to scale, safe (nothing is persisted),
and easy to test.

```
POST /api/designer/preview            (authenticated; rate limited; no room is created)
Request {
  "definition": { /* the unsaved GameDefinition, validated like a save but not stored */ },
  "options":    { "harbour": true, "length": "short" },        // option values to apply (as in Preview as)
  "players":    3,                                              // seat count, within meta limits
  "seed":       4821,                                           // integer; same seed = same shuffle
  "actions": [                                                  // ordered; each is what a seat did
     { "seat": 0, "action": "play", "params": { "card": "c12" } },
     { "seat": 1, "action": "pass", "params": {} }
  ],
  "upTo":       7,                                              // optional; evaluate only first N actions (step back)
  "viewSeat":   0,                                              // whose view to project; null = "see everything" (design mode only)
  "include":    [ "view", "legal", "trace", "why" ]            // what to return, so cheap calls stay cheap
}

Response 200 {
  "ok": true,
  "diagnostics": [ { "path": "rules[2].do", "severity": "error", "message": "..." } ],   // same shape as save validation
  "applied": 7,                                                   // how many actions were applied before stopping
  "stoppedAt": null,                                              // or { "index": 5, "reason": "not allowed", "failedRequire": "actions.buy.require[1]" }
  "view":  { /* CustomView for viewSeat: exactly what the renderer needs */ },
  "legal": [ { "seat": 0, "action": "play", "label": "Play", "params": { /* candidates */ } } ],
  "why": [                                                        // one per action listed in the current stage, for the 'Why not' panel
     { "action": "buy", "available": false,
       "failed": [ { "path": "actions[1].require[0]", "sentence": "You need at least 3 coins", "bound": { "me.coins": 2 } } ] }
  ],
  "trace": [                                                      // one entry per applied action
     { "index": 6, "seat": 0, "action": "play", "events": [
         { "kind": "action", "name": "play" },
         { "kind": "rule", "id": "dock",  "on": "moved", "fired": true,  "bound": { "piece": "ship#4", "from": "hand", "to": "m@3" }, "changes": [ "score: 4 -> 6" ] },
         { "kind": "rule", "id": "full",  "on": "always", "fired": false, "because": "if was false" },
         { "kind": "phase", "from": "play", "to": "play" } ],
       "limitHit": null } ],
  "over": null,                                                   // or { "winners": [...], "scores": {...} }
  "elapsedMs": 18
}
Response 400 { "ok": false, "diagnostics": [...] }               // definition not valid enough to start
```

Needs from the engine (call out to `architect`):

1. Evaluate a definition without it being saved or having a `definitionId` (validate and compile in memory).
2. Deterministic RNG from a seed, identical across calls.
3. A **trace recorder** in the evaluation cycle (section 13.5) that logs rules *checked* and *fired*, with the names bound, and the changes made, behind a flag so real games pay nothing.
4. `failedRequire` details (path and pre-rendered *sentence* and bound values) from the check step. The sentence is generated on the client from the AST path; the server needs only the path and the bound values.
5. A "see everything" projection for the designer only (not allowed in real rooms).
6. Budget limits (max 500 actions per call, 2s CPU) and 429 handling; the client debounces and cancels in-flight calls.

Also (cheap and valuable): `POST /api/designer/preview/explain` is **not** needed; keep it to one endpoint.

Client side: a `usePreview` hook owns `{ seed, actions[], upTo, viewSeat }`, debounces edits (300ms), cancels superseded requests, and keeps the last good view on
screen while a new one loads (never flash empty). Build mode calls the same endpoint with `actions: []` for the starting table (one cheap call per edit).

---

## 7. Scale and housekeeping

### 7.1 Search and command palette (Ctrl+K)

One input in the top bar, also `Ctrl+K` / `Cmd+K` / `/` (when not typing). Results are grouped and ranked: **Selected thing's menu**, **Things** (pieces, places, values, stages,
actions, rules, routines, calculations, options, assets), **Commands** ("Add a piece", "Apply recipe ...", "Open JSON", "Try it", "Publish"), **Help**. Each result shows its kind icon, name, and a snippet
(for rules: the sentence). Enter goes there (selects and scrolls on canvas/outline/rulebook). Typing `>` shows commands only, `#` things only, `@` pieces only. Built as a `combobox` + `listbox` (ARIA 1.2).
A search over 150 pieces and 60 rules is done client-side over a prebuilt index (the definition is small).

### 7.2 Multi-select and bulk edit

- Outline and canvas support Shift-click range, Ctrl/Cmd-click toggle, `Ctrl+A` in a list, rubber-band on the canvas, and a **"Select all pieces matching ..."** filter
  (by property, by place, "all with no picture", "all unused").
- With more than one thing selected the inspector shows only the **shared** properties (name prefix/suffix, copies, picture, properties, visibility, abilities, "Starts in"). Mixed values show "(mixed)" with a text label, not
  just a dash.
- The existing **items table** (`ItemsEditor.tsx`) is kept and becomes the **Pieces table view** (toggle on the Pieces outline: *List | Table*): a spreadsheet-style editor for 150 pieces with columns for properties, copy
  and paste of cells, fill-down, CSV import and export, sort and filter. Bulk "Add an ability" (the existing bulk-ability dialog) is re-housed as a bulk menu entry.

### 7.3 Duplicate

`Ctrl+D` on any thing. Names are auto-incremented ("Coin 2"). For a piece it offers "also duplicate rules about it"; for a stage "with its actions (copies)" or "sharing the same actions". For a rule, duplicates the sentence.

### 7.4 Rename everywhere

`F2` renames inline. A **rename** is a command that rewrites every reference in the definition by AST (not text replace), showing a one-line preview and an Undo:
"Renamed `coins` to `gold` in 14 places [Show] [Undo]". If the new name clashes it is refused with a reason. The rename check also runs on rules in text mode (only whole identifiers).
Needs a client-side reference index (section 7.5) and, for safety, server validation after.

### 7.5 Where is this used? and unused warnings

- A **reference index** is built from the definition (every expression is parsed once, results cached by text): `uses[name] -> [ {path, kind, snippet} ]`.
- Inspector section **"Where is this used?"** lists each use as a clickable row (rule sentence or action), grouped by kind. Clicking selects it. Count appears on the section header, and in the outline as a quiet number.
- **Unused things** (a piece with no copies placed or referenced, a value never read, an action in no stage, a stage nothing leads to, an option nothing uses) show an **"Unused"** text label (not just a faded row) with the menu entries "Delete" and "Show why". They are
  *warnings*, never blocking, and can be silenced per item ("This is intended").
- **Delete with uses** is guarded: "Coin is used in 14 places. [Show them] [Delete and fix what I can] [Cancel]". "Fix" replaces with a missing-name chip so nothing silently disappears.

### 7.6 Undo, redo and history

- All edits go through a **command layer** (`applyCommand(def, cmd) -> def'`, commands are small JSON-patch-like operations with a label: "Rename coins to gold", "Add piece Coin"). The editor holds `past[]` and `future[]` (cap 200).
- **Ctrl+Z / Ctrl+Shift+Z** and the top-bar buttons. Buttons show the label as a tooltip and as accessible name ("Undo: Rename coins to gold").
- **History** drop-down: the list of the last 50 commands with timestamps; click to jump back (previews first: the canvas shows that state, "Restore this version" commits it as a new history entry; this is non-destructive).
- **Named versions** ("Before I added expansions") are stored as save points (client-side labels backed by the existing revision field; Phase 5).
- Text typing in an input coalesces into one command per pause (500ms) so undo is useful.
- Undo respects the current selection: after undo, the changed thing is selected and announced ("Undid: Rename coins to gold").

### 7.7 Autosave and conflicts

- Autosave every 2s after the last change (debounced), and on blur. The top bar shows `Saved 2s ago` / `Saving...` / `Offline: changes kept here` as **text with icon**, never colour alone. Keep `Ctrl+S`.
- Saves send the base `revision`. On a 409 conflict: a non-blocking banner "Someone else changed this game. [See what changed] [Keep mine] [Take theirs] [Merge ...]". "See what changed" shows a list of changed things by name (pieces, rules, stages) from a structural diff, not a JSON diff. Where the two sides changed *different* things, **Merge** applies both
  automatically and says so. Where they changed the same thing, the designer chooses per item.
- Keep the existing safeguards: `beforeunload` when unsaved, read-only mode for viewers, and the editor/owner roles.
- Local recovery: a copy of the latest unsaved definition is in `localStorage` per game; if present on load and newer than the server's, offer "Restore unsaved changes".
- Presence (phase 5, optional): who else has the game open, with a soft per-thing "someone is editing this rule" label. Not full live co-editing.

### 7.8 Problems shown on the thing that has them

- The server's diagnostics (path-based) are mapped to things by the existing `tabForPath`-like function, now `thingForPath(path) -> { kind, id }`.
- **Badges** (icon + count + text in the accessible name: "2 problems") appear on: the canvas object, its outline row, the flow strip stage or action chip, the rulebook card, and each slot inside a sentence card (underline in the error style plus an icon; the message shown under the card).
- Colour is not the only cue: error = filled triangle icon + "Problem", warning = outlined triangle + "Warning". Both have `aria-label`s.
- The **Problems** button in the top bar opens a list (the existing panel, re-housed) with *Fix* buttons where one exists, and "Next problem" (`F8`) cycling.
- **One-click fixes** (a `Fix` registry keyed by diagnostic code, each returning commands): create the missing piece/place/value a rule mentions; remove the reference; add the action to the stage that lacks it; "Use `me` instead of `player` here"; add a condition that
  stops a standing rule re-firing; change a trigger to the right event; set the missing player count; make a name unique. Diagnostics without a fix show a plain-English explanation and a "Show me" jump.
- The designer is never blocked from editing by problems, only from **Publish** (Try it still runs on warnings, and on errors tries as far as it can and says where it stopped).

---

## 8. Variants, expansions, art, sharing, testing: where they live

| Concern | Today | In the Workshop |
|---|---|---|
| **Options** (switches that change the game) | Tab "Options & variants" | **Game inspector > Options** (select nothing, or choose "Game" in the outline). Plus: **every thing's menu** gets "Only include when ..." which opens an option picker (existing feature). The options themselves are listed in the outline under **Options and variants**; each option row shows "N things depend on this" and the "Where is this used?" list. A chip row on the **top of the canvas** ("Preview: Harbour buildings [on] / Length [Short]") replaces the Preview-as bar and sits in both Build and Try it. Things that exist only under an option show an **"Option: Harbour buildings"** text tag and are dimmed *with the tag* (not just dimmed). |
| **Variants** (named bundles of option values: "Short game", "Expert") | In options tab | A "Variants" list under Options in the outline; each variant is a small card "Short game = Length: short, Rounds: 6", with a **"Try this variant"** button that opens Try it with it set. |
| **Expansions** (a game that extends a base) | Option tab + `extends` + base-elements view | **Outline shows two layers**: "From the base game: Harbour Town (read-only)" and "This expansion". Base things show a lock icon and the words "Base game". Their menu has **"Replace in this expansion"** and **"Remove in this expansion"** (existing `replace`/`remove` behaviour), and the canvas shows base things with a thin dashed edge. Adding a piece in an expansion offers "Add to the base game's stage" via stage menus. Keeps the existing `expansion.ts` merge logic. |
| **Art** | "Look & art" tab (art manager, parts preview, theme) | **Picture** is a property in the piece inspector (drop zone, upload, library, "Draw with shapes": the existing parts preview). The **Art library** is a section in the outline listing assets with where each is used, drag from there onto pieces or places. **Table look** (colours, fonts, background, card back) is a section of the **Game inspector > Look**, applied live on the canvas. Bulk art: drop many files on the Art library, then "Match files to pieces by name" (a mapping dialog). |
| **Sharing** | "Sharing" tab (roles, links) | **Share** button in the top bar opens a **dialog** (not a tab): people and roles, a link, "Anyone with the link can play / edit". Publish status next to it. Visible only to owner/editors as today. |
| **Testing** | "Test" tab (test games / simulations) | **Try it** is the first-class mode (6.3). "Scenarios" (saved scripted plays) and "Simulate 100 random games" (existing simulation, shows a summary: win rates by seat, average length, games that got stuck, rules never fired) sit under **Try it > Scenarios** and the Publish checklist. |
| **JSON** | "JSON" tab | Stays: **Game menu > View or edit the JSON** opens a full-height panel, as an expert path. It is the same document; edits validate and apply as one undoable command. Download/upload remain. |
| **Publish** | Play now | Publish dialog with a **checklist**: no problems, at least one Try it game played to the end, a description, player count, art for every piece (warning). |

---

## 9. Accessibility (non-negotiable)

Following `docs/ui-plans/custom-games.md` 2.8 and WCAG 2.2 AA:

**Operation**
- Every function is keyboard-operable: the canvas, outline, rulebook, flow strip, sentence cards, all pickers, menus and Try it. Nothing needs a mouse, a long press or a drag.
- **2.5.7 Dragging Movements:** every drag has a single-pointer alternative via the "Move to ..." dialog and the item menus (section 3.4), and a keyboard path (3.5).
- **2.5.8 Target Size:** 44 x 44px minimum for every touch target on tablet and phone (handles, chips, menu buttons, slot buttons, badge buttons). On desktop 32px minimum with 44px for icon-only buttons.
- **Roving tabindex** inside composite widgets (outline tree: `role="tree"`; rulebook: `role="list"` with one tab stop per card; flow strip: `role="toolbar"` or `listbox`, arrow keys move between stages/actions). Tab order across regions: top bar, rail, canvas, flow strip, inspector. A **"Skip to ..." list** at the top (Skip to canvas / inspector / rulebook / flow).
- Landmark roles: `banner`, `navigation` (outline), `main` (canvas or rulebook), `complementary` (inspector), `region` with names for the flow strip and Try it panels.
- **Region switch shortcuts:** `F6` / `Shift+F6` cycle regions. A `?` key opens "Keyboard shortcuts".
- Shortcut keys never clash with typing (only when focus is not in an input) except `Ctrl/Cmd` combinations, and every single-key shortcut can be turned off (WCAG 2.1.4).

**Focus management**
- Opening a picker, menu or dialog moves focus into it; Escape closes and returns focus to the trigger. Dialogs trap focus and have a visible title and `aria-labelledby`.
- After a Creator runs (4.2) focus goes to the first unfilled slot of the new card. After delete, focus goes to the next sibling (or the parent if none). After undo, focus to the changed thing.
- Selection and focus are different: arrow keys move focus in lists; Enter or Space selects. The currently selected row has `aria-selected` plus a visible **outline** and a text-tag; focus has a **gold (`--accent`) 2px outline with 2px offset**, different from the cyan selection style so that both are distinguishable.
- Drawers and sheets return focus to the opener on close.

**Names and announcements**
- Every icon-only button has an `aria-label` naming the target ("Actions for Coin", "Delete rule: when a piece moves", "Copy join code").
- One polite live region (`role="status"`) for results (saved, added, moved, undone, problems count) and one assertive region (`role="alert"`) for blocking errors only. Messages are short and name the thing and the place. Debounced so typing does not spam (problem counts announce at most once per 2s).
- Canvas objects are real elements (buttons) with accessible names that include kind, name and location: "Coin, piece, 40 copies, starts in Bank, 1 problem". The canvas has an equivalent **outline** so nothing is visual-only.
- Pickers expose the search combobox correctly (`aria-activedescendant`, `aria-expanded`, result count announced: "6 results").
- Drag and drop announcements as in 3.5.1.

**Non-colour state**
- Selection: outline + a "Selected" tag in the inspector heading. Valid/invalid drop: captions and icons plus colour. Problems: icon + word. Option-only things: text tag. Unused: text tag. Broken names: dashed edge + the word "missing". Block categories: icon + label. Save state: text. Scenario pass/fail: tick and cross icons.

**Motion**
- `prefers-reduced-motion`: no pulses, no spring animations on drop; drag lift uses a static shadow; panels appear without slide (opacity only or instant). Auto-scroll while dragging is replaced by explicit scroll buttons. Default transitions otherwise: hover 200ms ease, panels 320ms cubic-bezier(0.4,0,0.2,1).
- No content flashes more than 3 times per second; the "problem pulse" is one pulse.

**Contrast and tokens**
- **`--text-muted` fails contrast on the dark surfaces. Do not use it for any real text** (labels, hints, counts, captions, placeholder text, disabled-reason text). Use `--text-primary` for body and `--text-bright` for emphasis. `--text-muted` is acceptable only for purely decorative glyphs and the dividers between items, never for something a user must read. Where the existing designer uses a muted hint style, migrate to `--text-primary` at a smaller size or lower weight.
- Verify before committing any custom or overridden token value: text >= 4.5:1 (>= 3:1 for large text and for UI component edges and icons); `--accent` gold focus ring on `--surface-raised` >= 3:1; cyan edges >= 3:1 (non-text contrast, WCAG 1.4.11). Record the ratios in `designer.css` comments or the PR.
- Neon glows are decoration only; never the sole cue.

**Other**
- Text spacing, zoom to 200% and reflow at 320 CSS px must work (no horizontal scroll on the phone layout apart from the canvas and the flow strip, which are scrollable regions with keyboard access: `tabindex="0"`, labelled).
- Plain English copy at a reading age around 12; no jargon on the surface (see the vocabulary table, 2.1); `ally` signs off the copy.
- Blockly: use the keyboard navigation plugin and its screen-reader strings; document its limits and keep the sentence and text views as the accessible equivalents. Block categories have text labels.
- Test with: keyboard only, NVDA or VoiceOver, 200% zoom, a phone in portrait, `prefers-reduced-motion`, forced colours (the high-contrast mode: selection and focus rely on outline, not box-shadow alone).

---

## 10. What to build first

### 10.1 Phases

Each phase ships on its own, is keyboard-complete, and is reviewed by `architect`, `tester`, `ally` and `docs` before it goes out.

**Phase 1: Workshop shell, live table, outline, menus.** Clearly better than today without any drag-and-drop.
- New layout (section 2): top bar, left rail (Outline + Add), canvas, inspector, flow strip. Tablet drawers and phone tabs.
- **Preview endpoint, starting view only** (`actions: []`, `include: ["view"]`, plus `diagnostics`). Canvas draws the real renderer in edit mode with selection and badges (`EditHostContext`, no drop targets yet).
- Outline with search and selection, the inspector re-housing every existing form (piece editor, place editor, board/map editor, value editor, stage editor, options, art, scoring, JSON) with the existing components.
- **Action menus** (section 4) for piece, place, value, stage, game, **writing rules as today's text rules** with the right event and names prefilled and landing in the existing slot editor. (The sentence view arrives in Phase 2; the menus are the big win already.)
- Flow strip (read and select, reorder via menus and Alt+arrows).
- Command palette (Ctrl+K), problems badges on things, top-bar problems list with "Show me".
- Command layer with undo/redo and the history list; autosave; conflict banner.
- Reorder everywhere by menu and Alt+arrows (dnd-kit handles can follow in Phase 4).
- Keep the old tabbed editor reachable behind "Classic editor" (a toggle in the Game menu) until Phase 3 so nobody is stuck.

**Phase 2: Sentence rules and recipes.**
- Phrasebook, sentence cards with slots, pickers and the step catalogue (5.1 to 5.3); Custom-step fallback; parse status; Sentences/Text/Blocks switch per card (blocks still inline in the card or as a full-height panel).
- Rulebook view with grouped list and filters.
- Recipes gallery (about 10 of the table) and the guided first run.
- Reference index: where-used, rename everywhere, unused warnings.

**Phase 3: Try it.**
- Full preview endpoint (seed, actions, up-to, legal, why, trace). Backend trace recorder.
- Try it mode, seats, step back, restart, same shuffle, why-not, trace, scenarios (migrating the Test tab), "Preview as" chips.
- Remove the Classic editor once Phase 3 is stable.

**Phase 4: Direct manipulation.**
- dnd-kit across outline, flow strip, rulebook, canvas: all rows of the drag table (3.2), keyboard twin, `MoveToDialog`, cut/copy/paste clipboard, announcements.
- Image drop onto pieces; arrange mode and `layout` hints (needs the small spec addition and renderer support for layout hints).
- Multi-select, bulk edit, pieces table view with CSV import/export.

**Phase 5: Depth and scale.**
- Full-height docked block editor with split view and block moves between rules, searchable palette, bound-name strip, keyboard plugin.
- Rule relationship map and loop warnings; named versions; structural merge on conflict; presence; user-saved recipes; more recipes; "Simulate 100 games" summary.

### 10.2 Kept, re-housed, replaced

| Existing code | Fate |
|---|---|
| `useDefinitionEditor.ts` (load, save, revision, diagnostics, conflict) | **Kept**; grows the command layer (undo/redo, coalescing). |
| `api.ts`, `context.ts` (`DesignerContext`, `useFieldDiagnostics`, `fieldId`) | **Kept**; add `thingForPath`; `tabForPath` retired in Phase 3. |
| `slots/RuleSlot.tsx`, `RuleFields.tsx`, `LambdaField.tsx`, `WhenControl.tsx`, `InsertMenu.tsx` | **Re-housed** in the inspector and rule cards (Phase 1); `InsertMenu` evolves into the step catalogue and slot pickers (Phase 2). |
| `blocks/*` (Blockly, toolbox, `blocklyAst.ts`, theme) | **Kept**; moved to a docked panel; toolbox renamed and given search. |
| `tabs/BoardEditor.tsx`, `boardGen.ts` | **Kept** as the map editor opened from a board place. |
| `tabs/ItemsEditor.tsx`, `BaseElements.tsx`, `kv.tsx`, `ParamEditor.tsx`, `BehaviourEditor.tsx` | **Kept**, wrapped as inspector sections / the pieces table view. |
| `tabs/OptionsTab.tsx`, `OptionControls.tsx`, `options.ts`, `expansion.ts` | **Kept**; options/variants UI moved to the Game inspector and outline; `PreviewBar.tsx` becomes the chip row. |
| `tabs/LookTab.tsx`, `ArtManager.tsx`, `PartsPreview.tsx` | **Kept**; split between the piece's Picture section, the Art library and Game > Look. |
| `tabs/TestTab.tsx` | **Replaced** by Try it and Scenarios in Phase 3. |
| `tabs/SharingTab.tsx` | **Re-housed** in the Share dialog. |
| `tabs/JsonTab.tsx` | **Re-housed** as a panel. |
| `ProblemsPanel.tsx`, `badges.ts` | **Extended** (badges on things, fixes registry). |
| `tabs/BasicsTab.tsx`, `tabs/PiecesTab.tsx`, `tabs/RulesTab.tsx` and `DesignerEditorPage.tsx` tab frame | **Replaced** (content is reused; the long-page layout goes). |
| `TableSetup.tsx`, `DesignerListPage.tsx` | **Kept**; the list page gains "New game > Guide me / Start blank / From a recipe". |
| `games/custom/**` renderer | **Kept**, with a small, optional `EditHostContext` read-through; no fork. Real games unaffected. |
| `ui.tsx`, `fields.tsx`, `designer.css` | **Kept**, gradually moved onto shared components in `packages/ui/src/` where used by 2+ places (menu, dialog, picker popover, bottom sheet, badge, toast), after `architect` confirms they carry no game knowledge. |

New shared platform components (owned by UX, generic props only, no game knowledge): `ActionMenu`, `Popover/Picker`, `BottomSheet`, `Drawer`, `StatusBadge`, `LiveAnnouncer`, `MoveToDialog`, `CommandPalette`. Exported from `packages/ui/src/index.ts`; no game is required to import them.

### 10.3 Risks

| Risk | Mitigation |
|---|---|
| **Edit mode inside the renderer** leaks designer concerns into game code. | A single optional context, read in a handful of components; no effect when absent; review by `architect`; snapshot tests for the normal renderer. |
| **Preview latency** makes the canvas feel laggy. | Stateless endpoint with `include` flags, debounce and cancel, keep last good view; target p95 < 150ms for start-of-game. If the server round trip is too slow, evaluate a WASM or TS port later (not now). |
| **Preview endpoint abuse** (runs arbitrary user rules on the server). | Authenticated, rate-limited, CPU/step budgets, same sandbox and limits as real play (200 and 50 firings). |
| **Sentence parser only covers common shapes**, giving a patchy feel. | Custom-step fallback inside a sentence card; telemetry-free: add a "this should read better" feedback button writing to the owner list; grow the phrasebook from the owner's own games. |
| **Round-tripping three views** causes surprising rewrites. | One canonical printer, tests that `text -> AST -> text` is stable for all fixtures in `fixtures/`; comments preserved. |
| **Drag and drop accessibility** is easy to get wrong. | Menu twin built first (Phase 1), dnd-kit with keyboard sensor, `ally` review before Phase 4 ships; scripted keyboard tests. |
| **Layout hints** need a spec change that the engine does not yet have. | Phase 4 only; Phase 1 to 3 rely on the renderer's own layout; make the hint optional and ignored by real games that do not read it. |
| **Recipes that bake in assumptions** (names clashing with existing pieces). | Name-clash resolution in the parameter form ("Use existing / Create new"); recipes only add, never overwrite; one-step undo. |
| **Too many menu entries** overwhelm beginners. | Menus group and rank by likelihood; "More ..." submenu for advanced items; first-run coach marks; advanced items still searchable. |
| **Scope: five phases is a lot.** | Phase 1 is shippable alone and is a visible improvement; each phase has its own acceptance checklist; the Classic editor remains until Phase 3 so nothing regresses. |
| **Phone usability** of a complex editor. | Honest scope: phone supports *viewing, small edits, recipes and play*; large editing (bulk, blocks) is best on tablet or desktop and says so once, kindly. |
| **Blockly keyboard accessibility is limited.** | Sentence and text views are the accessible path; document it; track Blockly's plugin. |

### 10.4 Acceptance checklist per phase (every phase)

```
[ ] Works at 375px, 768px and 1280px
[ ] Every action is possible by keyboard alone; every drag has a menu twin
[ ] No hex values, no inline styles; tokens only; Orbitron/Share Tech Mono/Outfit all present
[ ] No real text in --text-muted; contrast measured and recorded
[ ] All icon-only buttons have aria-labels; 44px touch targets
[ ] Reduced motion honoured
[ ] Undo works for every new command
[ ] architect, tester, ally and docs have run, and "Must fix" items are resolved
```

---

## Appendix A. Tokens and styling notes

- Surfaces: canvas area `--surface-base`; rails and inspector `--surface-raised`; popovers and menus `--surface-float`; drawers/sheets and dialogs over `--surface-overlay`.
- Interactive affordances (slot buttons, menu hover, drop targets) use `--neon-cyan` edges with `--glow-sm`; the **primary** call to action per view (Try it, Publish, Use recipe) uses `--neon-magenta` and `.btn-primary`; gold (`--accent`) is reserved for the focus ring and "important" (the selected stage in the strip, the current step in Try it).
- Fonts: Orbitron for region titles, buttons and badges; Share Tech Mono for ids, bound names, numbers and trace; Outfit for sentences, descriptions and help text.
- Content wrappers above the atmospheric background use `position: relative; z-index: 1`.
- New CSS lives in `designer.css`-style global classes with a `dz-` prefix (platform component convention); no CSS Modules there.

## Appendix B. Open questions for the owner

1. Is a `layout` hint on places acceptable as a spec addition (section 3.3)? Phase 4 depends on it for canvas arrangement.
2. Should designers be able to share their own recipes with others (a public gallery), or is that future work?
3. How much of the trace is it fine to show non-designers who open a shared game in Try it (they may see rule names and hidden state)? Proposal: only editors see "See everything" and the trace.
4. The ability format in section 15 should be double-checked against the "Give it a power" creator before Phase 1 menus are written; that entry may land in Phase 2 if it needs more than a simple fragment.

---

## Frontend review (phase 1)

Written by the frontend developer. Note: this section was added after the first build pass, not before it.

**Built as specified:** Workshop shell at `/designer/:id` (Outline/Add left, live table centre, inspector right, flow strip below; drawers at tablet and phone widths); the real renderer fed by `POST /api/designer/preview` with a seat switcher, the last good table kept on screen with a note when the game is broken; one action menu (the "..." button, right click, Menu key / Shift+F10, command palette) on every kind of thing; inspector re-housing the existing editors; dnd-kit drag and drop with a "Move to..." menu twin and Alt+arrow reordering; Ctrl+K palette; undo/redo with a history list; autosave; problem badges on the Outline, flow strip and table.

**Changed, and why (contract wins over the plan):**
- "These start here" writes `components[].zone` (plus `perPlayer` for player places), not a `setup` step. Section 12/17 make the starting zone a field of the piece type.
- "Give it a power" writes a named entry in `abilities` (section 15.2). The plan's "action `power{Piece}`" does not exist in the contract; abilities are run by rules with `run(piece, "name")`.
- "Never allow ..." writes `{ on: "check", deny }` (section 15.5). The plan called this an "always" rule; `always` is the standing (win/clean-up) kind. Note: the live engine at the time of writing still rejects `check` and `timer` rules.
- Pieces are told apart in rules by `piece.kind` (the piece type id). Pictures per piece are `props.image` plus `view.card.image = card.image`; places have no picture field in the contract (only boards and the table do).
- Options use `when` and `option.*` (section 16.2); parameter kinds are pick, pickMany, order, number, text (15.1).
- Drops are "drop a thing on a thing" (one table in `dnd.ts`), not dnd-kit sortable lists; reorder = drop on a row of the same kind, or Alt+arrows.
- Canvas drop targets are measured overlays over the renderer's own elements; the renderer only gained a data-attribute context (`EditHostContext`), no drop logic.

**Deferred:** sentence cards and recipes (phase 2), Try it / trace (phase 3), arrange mode and layout hints, multi-select, CSV import, Blockly split view. Menu entries left out: Score it at the end, Hide it from other players (per piece), Make it stack, Different look when, Players can move things from here, Limit how many fit, Refill when empty, Turn into a map (use the board editor), Connect to..., Change it when..., Who goes first, turn order, Turn into a routine, rename-everywhere (rename edits the id only), delete-with-uses guard (delete is one undoable step), multi-select.
