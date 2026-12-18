# UI plan: the free table (Workshop, third pass)

Status (checked against the code, 2026-12-18): built. Contract section 23 and the engine; `FreeTable`, `Tray`, derived layouts and
the stage gear button in `games/custom`; the Workshop's one canvas with Desktop | Phone, Auto | Custom, Reset and Tidy; the
toolbar; the Box; the one palette (`palette/Palette.tsx`); the drawer with tabs and no "⋯". `PlaceFrame`, `PhoneLayout`,
`ShapeMenu` and `AddMenu` are gone. Differs from the plan: the palette has two groups, **Table parts** and **Game things**
(no Pieces or Rules group; Rules has its own **Add** menu); the toolbar has an extra **Whose** pick for per-player places;
the board drawer's tabs are Paint, Set up, Details and Look, with Can do on pieces and places only. Not checked here: skip
links, the Order aid, and Ctrl+D on widgets. Build step 11 (docs) is done by this status and `docs/designer-guide.md`.
Original header: owner ux. Builds on `docs/ui-plans/workshop-make-by-doing.md` (builder blocks, Can do) and replaces
the table-layout parts of `docs/ui-plans/workshop-sections.md` and contract section 18.2 for games that opt in.

Words used in this plan, kept apart on purpose:

- **widget**: one rectangle on the table grid (a board, a pile, the turn line, the log). Format key `table.widgets`.
- **block**: a builder block from `builder.blocks` (contract section 22, `blocks/blockModel.ts`). Not touched here.
- **layout**: one of the two grids, `wide` (desktop and tablet) or `phone`.
- **tray**: the safety net that appears only when something playable has no widget (section 4.4).
- **Box**: the strip under the Workshop canvas that holds things in the game that are not on the table.

---

## 1. Verdict and principles

The owner is right on all three counts. The table today is a fixed skeleton (`CustomGame.tsx` always builds status, me,
players, log and actions, then `tableLayout.ts` slots shared zones into a 12-column grid around them), and the Workshop
has four separate canvases (Select, Paint, Layout, Set up) plus five kinds of "⋯" menu that each show a different list. The
fix is one table made only of widgets, edited directly on one canvas, with one palette to add and one small toolbar to act.

Principles:

1. **The table is only widgets.** Nothing is drawn that the designer did not place, except the tray (4.4) when play would
   otherwise be stuck, and the live region for screen readers.
2. **What you see in the Workshop is what players get.** The canvas is the real renderer (`FreeTable`) in edit mode.
3. **Two layouts, one set of widgets.** Each widget has a wide rect and a phone rect (or is hidden in either). The phone
   rects are derived from the wide ones until the designer touches the phone layout.
4. **One way to add, one way to act, one place for depth.** Palette to add. Click to select. Toolbar of at most four
   buttons on the selected widget. Drawer for the deep editor of that one thing. No "⋯" menus.
5. **Layout never touches rules.** Widgets only arrange what the player view already contains. They are not read by rules,
   setup, legal actions or projection filtering.
6. **One or two words per control.** No prose panels, no help paragraphs; `InfoButton` only where a gesture is not obvious.

---

## 2. Inventories

### 2.1 B: parts the table draws without being asked

| Part today | Where | Becomes |
|---|---|---|
| Game title `<h2>{view.name}` | `components/GameHeader.tsx` | `title` widget |
| Phase pill (`phaseLabel`) | `GameHeader.tsx` | part of `turn` widget |
| Status line (`view.status`) | `GameHeader.tsx` | part of `turn` widget (option `status: false` hides it) |
| Shared values chips (`globals`) | `GameHeader.tsx` | `values` widget (all shown globals) or `value` widget (one) |
| Turn line, "Watching.", diamond, phase prompt hint | `GameHeader.tsx`, `CustomGame.tsx` turnText | `turn` widget |
| Simultaneous round status | `components/RoundStatus.tsx` | part of `turn` widget |
| Clocks (timers, phase limit) | `components/Clocks.tsx` | `clock` widget; prompt clock stays inside the question |
| Table settings (Ask before every move, Keyboard shortcuts) | `PromptPanel.tsx` `TableSettings` | player chrome: one "Table settings" button (gear, 44 px) at the stage's top-right, outside the grid |
| "Keys for this game" | `components/KeysPanel.tsx` | inside the same Table settings popover |
| My panel ("You (name)", my values, my zones) | `PlayerPanels.tsx` `MyArea`, `PlayerBody.tsx` | `me` widget; or split into `zone`/`value` widgets with `seat: "me"` |
| Other players' panels, teams, collapse on phone | `PlayerPanels.tsx` `OpponentPanel`, `CustomGame.tsx` | `players` widget; or `zone`/`value` with `seat: "others"` |
| `playerPanel` order | `PlayerBody.tsx`, `table.playerPanel` | `show` list on the `me` / `players` widget |
| Game log (collapsible) | `components/LogPanel.tsx` | `log` widget |
| Action bar, hint "Choose a card to…", Cancel | `components/ActionBar.tsx` | `actions` widget |
| Input form | `components/InputForm.tsx` | `actions` widget; tray fallback |
| Questions (prompts), "Do this?" confirm | `components/PromptPanel.tsx` | `actions` widget; tray fallback |
| Undo / End turn | `PromptPanel.tsx` `TurnControls` | `actions` widget; `button` widget may target `$undo` / `$endTurn`; tray fallback |
| "Waiting for…", "No moves available", "looks stuck" | `CustomGame.tsx` footer | `actions` widget (one line); stuck notice also in tray |
| "You chose X, waiting for N" (simultaneous) | `CustomGame.tsx` | `actions` widget; tray fallback |
| Rejection notice + OK | `CustomGame.tsx` `notice$` | tray toast (always, it is feedback on the player's own act) |
| Game over: winners, scores, lobby links | `components/GameOverPanel.tsx` | `actions` widget shows it; if no `actions` widget, a result dialog (4.4) |
| About strip (piece detail on focus) | `components/Detail.tsx` `AboutStrip` | unchanged floating dock outside the grid |
| Count chips for `display: count` | `components/CountChip.tsx` | the zone/board widget with `display: count` |
| Groups (tabs / stacked) | `GroupBlock.tsx`, `table.group` | `tabs` widget |
| Promoted things (hidden zone that becomes choosable) | `TableLayout.tsx` `promoted`, `display.ts` | drawn in its widget if it has one, else in the tray |
| Docked/sticky action bar, `--dock-h` | `TableLayout.tsx`, `layout.module.css` | gone; tray is the only sticky thing |
| Old no-`table` layout (`styles.main/.side`) | `CustomGame.tsx` second return branch | gone; derived widgets (6.1) |
| Screen-reader live region | `CustomGame.tsx` `eventText` | stays, always, outside the grid |

### 2.2 C: every way to add, select, edit and act in the Workshop today

| Entry point | File | What it does | Problem |
|---|---|---|---|
| Header `Add ▾` (Board section) | `sections/AddMenu.tsx` → `LeftRail.tsx` `AddPalette` groups Pieces, Places | adds piece sets and zones; Places include Grid board, Track, Map | boards are also in `+ Board`; two ways, two shape lists |
| `+ Board ▾` | `boardEdit/ShapeMenu.tsx` | Grid, Hex, Track, Ring, then switches to Paint | different shapes from the Places list (no Hex/Ring there, Map only there) |
| Empty-table pair `+ Board` / `Add` | `sections/BoardSection.tsx` | same two menus again | |
| Header `Add ▾` (Rules section) | `RulesSection.tsx` → `AddPalette` 6 groups | adds stages, rules, questions, inputs, comfort settings | "Turn comfort" toggles settings, it adds nothing; "How players do it" is disabled unless an action is selected |
| `AddPalette` "Art" group | `LeftRail.tsx` | opens art dialogs | same as Look tiles and "Give it a picture…" menu item |
| Tool switch Select / Paint / Layout / Set up | `sections/BoardSection.tsx` | swaps the whole canvas for `TableCanvas`, `BoardEditor`, `PlaceFrame`, `SetupEditor` | four canvases for one table; Layout boxes are not the table; selection in Layout is local (`sel`), the drawer does not follow |
| Layout bar: Tidy, Reset, Phone layout, selection steps ◀▲▼▶ ↔ ↕, Show select | `boardEdit/PlaceFrame.tsx` | move, resize, display | step buttons duplicate keys and menu; "Show" duplicates the box menu |
| Layout box "⋯": Move ×4, Wider/Narrower/Taller/Shorter, What to show here, Put in a group with…, Tabs, Ungroup, Let the table place it | `PlaceFrame.tsx` `menuEntries` | | a different "⋯" from every other "⋯"; no Delete, Rename or Edit |
| Phone layout panel: phone order, panel order, Values shown | `boardEdit/PhoneLayout.tsx` | | third place to hide values; order list cannot be seen as a phone |
| Look "Table layout" button | `sections/LookSection.tsx` | jumps to Board and turns on Layout | layout reachable from two sections |
| Things list (toggle) with drag handle, row "⋯", right-click | `LeftRail.tsx` `Outline`, `OutlineRow` | select, menu, drag onto stages | duplicates the canvas; a second selection surface |
| Thing "⋯" menus (28+ entries for pieces/places/boards: Rename…, Give it a picture…, Duplicate, Where is this used?, Delete, When this is played…, Give it a power, Use a sheet…, Hide it from other players, Give some to each player…, Players can take from here, Shuffle it when the game starts, Limit how many fit, Set it up with…, …) | `menus.ts` `buildMenu`, `ActionMenu.tsx` | | long sentences; mixes settings, rules and art; same list opened from Outline, Inspector header, Rules item header, table right-click, board space right-click, Shift+F10 |
| Inspector header "⋯" | `Inspector.tsx` | same menu | duplicate of the row "⋯" |
| Inspector tabs Sheet / Can do, folds Advanced, Rules, Used by | `Inspector.tsx`, `blocks/CanDo.tsx` | deep edit | good; keep |
| Rules item header "⋯", Add action, Add a stage, Used in fold | `sections/RulesSection.tsx` | | third copy of the menu; second "Used in" |
| Table right-click / Enter on a piece | `TableCanvas.tsx` `onContext` | select + menu | fine, but opens the long menu |
| Space right-click | `boardEdit/BoardEditLayer.tsx` | menu on spaces | |
| Seat, Shuffle, Zoom; phone "⋯ Tools" | `sections/BoardTools.tsx` | preview controls | keep |
| Command palette (Ctrl+K) | `CommandPalette.tsx` | searches things, commands and the selected thing's menu | keep as the expert path |
| Look tiles (Pictures, Faces, Sheets, Colours, Background, Icons, Boards, Mats) + Fine tuning | `sections/LookSection.tsx` | art dialogs | keep; remove "Table layout" button |
| Game end tiles (Ends when, Winner) | `blocks/GameEnd.tsx` | builder blocks | keep; same tile pattern as Can do |
| Starters, recipes | `RecipeDialog.tsx`, `sections/StartSection.tsx` | | keep |

---

## 3. Format

### 3.1 Shape (new contract section 23, "The free table")

Lives inside the existing `table` key as `table.widgets`. When `widgets` is present, `areas`, `phone`, `group` and
`playerPanel` are not used by the renderer (they are still loaded and passed through, with one warning).

```jsonc
"table": {
  "widgets": [
    {
      "id": "w1",                       // required, unique, 1-40 chars [A-Za-z0-9_-]
      "type": "zone",                   // see table below
      "of": "hand",                     // zone, board, var or action id, per type
      "seat": "me",                     // per-player things only: "me" | "others" | "all"; default "me"
      "label": "Your hand",             // optional heading text; false = no heading (still the accessible name)
      "frame": "panel",                 // "panel" (default) | "plain"
      "fit": "scroll",                  // "fit" (scale to fit, keep aspect) | "scroll"; default by type
      "layer": "back",                  // optional: "back" | "front"; absent = normal
      "wide":  { "x": 1, "y": 13, "w": 16, "h": 6 },   // or "hide"
      "phone": { "x": 1, "y": 9,  "w": 8,  "h": 5 }    // optional: rect, "hide", or absent
    }
  ]
}
```

| `type` | `of` | Other keys | Default `fit` | Default wide size |
|---|---|---|---|---|
| `board` | board id | | fit | 14×(aspect) clamp 8-24 |
| `zone` | zone id (shared, or per-player with `seat`) | | scroll | pile 4×5, row 12×5, fan 16×5 |
| `tabs` | | `show: [zone/board ids]` | scroll | 12×8 |
| `me` | | `show: [per-player zone/var ids]` (order; absent = all) | scroll | 14×7 |
| `players` | | `show` as above | scroll | 8×10 |
| `value` | var id (global, or per-player with `seat`) | | fit | 4×2 |
| `values` | | `show: [global var ids]` (absent = all shown) | fit | 12×2 |
| `turn` | | `status: bool` (default true) | fit | 12×2 |
| `title` | | | fit | 8×2 |
| `clock` | | | fit | 4×2 |
| `log` | | | scroll | 8×8 |
| `actions` | | | scroll + pop-out (4.3) | 14×4 |
| `button` | action id, or `$undo` / `$endTurn` | | fit | 4×2 |
| `text` | | `text` (≤ 1000 chars, rich-text icons allowed) | scroll | 6×2 |
| `picture` | | `image` (asset ref), `alt` (empty = decorative) | fit | 6×6, `layer: "back"` |

`display` on zones, boards and vars (18.1) keeps its meaning: `count` draws the widget as a count chip, `none` means the
thing has no widget and is off the table.

Grids: **wide** is 24 columns (x 1-24, w 1-24, x+w-1 ≤ 24, y 1-400, h 1-80). **Phone** is 8 columns (x 1-8, w 1-8,
y 1-600, h 1-80). Cells are square in both (row height = column width). At most 150 widgets.

**Derived vs customised phone.** The phone layout is *customised* when at least one widget has a `phone` key; otherwise
every phone rect is derived (6.2). In a customised layout, a widget without `phone` is placed by the "new widget" rule
(6.3). "Reset phone" removes every `phone` key. `"hide"` in either layout hides the widget there only.

**Overlap.** Normal-layer widgets must not overlap in the same layout (warning; the renderer draws them as written, later
on top). `back` and `front` widgets may overlap anything: `back` under, `front` over (a score badge on a board corner).

### 3.2 Worked example: a card game (Crazy-Eights-like)

```jsonc
"table": { "widgets": [
  { "id": "title",  "type": "title",                       "wide": { "x": 1,  "y": 1,  "w": 8,  "h": 2 }, "phone": "hide" },
  { "id": "turn",   "type": "turn",                        "wide": { "x": 9,  "y": 1,  "w": 16, "h": 2 } },
  { "id": "deck",   "type": "zone",   "of": "deck",        "wide": { "x": 1,  "y": 3,  "w": 4,  "h": 5 } },
  { "id": "pile",   "type": "zone",   "of": "discard",     "wide": { "x": 5,  "y": 3,  "w": 4,  "h": 5 } },
  { "id": "suit",   "type": "value",  "of": "trump",       "wide": { "x": 9,  "y": 3,  "w": 4,  "h": 2 } },
  { "id": "others", "type": "zone",   "of": "hand", "seat": "others", "label": "Hands", "wide": { "x": 13, "y": 3, "w": 12, "h": 5 } },
  { "id": "hand",   "type": "zone",   "of": "hand", "seat": "me", "label": "You", "wide": { "x": 1, "y": 8, "w": 16, "h": 6 } },
  { "id": "score",  "type": "value",  "of": "score", "seat": "all", "wide": { "x": 17, "y": 8, "w": 8, "h": 3 } },
  { "id": "draw",   "type": "button", "of": "draw",        "wide": { "x": 17, "y": 11, "w": 4, "h": 2 } },
  { "id": "act",    "type": "actions",                     "wide": { "x": 1,  "y": 14, "w": 16, "h": 4 } }
] }
```

No log, no players panel: the designer did not want them. Phone is derived (6.2): turn, suit (a shared value is part of
the compact header), deck|pile side by side, hand and act (the viewer's own zone, then `actions`), others, then the rest
(score, draw).

### 3.3 Worked example: a board game (Checkers-like) with a custom phone

```jsonc
"table": { "widgets": [
  { "id": "board", "type": "board", "of": "board", "wide": { "x": 1,  "y": 1, "w": 16, "h": 16 }, "phone": { "x": 1, "y": 3, "w": 8, "h": 8 } },
  { "id": "turn",  "type": "turn",                 "wide": { "x": 17, "y": 1, "w": 8,  "h": 3 },  "phone": { "x": 1, "y": 1, "w": 8, "h": 2 } },
  { "id": "caps",  "type": "players", "show": ["captured"], "wide": { "x": 17, "y": 4, "w": 8, "h": 6 }, "phone": { "x": 1, "y": 11, "w": 8, "h": 3 } },
  { "id": "undo",  "type": "button", "of": "$undo", "wide": { "x": 17, "y": 10, "w": 4, "h": 2 }, "phone": { "x": 1, "y": 14, "w": 4, "h": 2 } },
  { "id": "log",   "type": "log",                  "wide": { "x": 17, "y": 12, "w": 8, "h": 5 },  "phone": "hide" },
  { "id": "felt",  "type": "picture", "image": "felt", "alt": "", "layer": "back", "wide": { "x": 1, "y": 1, "w": 24, "h": 16 }, "phone": "hide" }
] }
```

No `actions` widget: moves are made on the board; a question or the game-over result goes to the tray (4.4).

### 3.4 Engine: loader, validator, projection, hash

Files: `src/Meepliton.Engine/Model/Table.cs` (add `TableWidget`, `WidgetRect`), new
`Model/DefinitionLoader.Widgets.cs`, `Model/DefinitionLoader.Table.cs` (allow the key), `Model/Normalizer.Table.cs`,
`Runtime/Projection.cs` `WriteTable`, `Resolution/Variants.cs` (`when` on `table.widgets` entries).

- **Errors (shape only):** `table.widgets` not a list; more than 150 widgets (`EngineLimits.MaxWidgets`).
- **Warnings, widget dropped:** not an object; missing/invalid/duplicate `id`.
- **Warnings, widget kept and passed through:** unknown `type` (renderer draws nothing; newer client may); `of` names a
  missing zone/board/var/action (renderer draws nothing; Workshop shows a "Missing" ghost to delete); `seat` on a shared
  thing (ignored); per-player `of` without `seat` (normalized to `"me"`); `show` entries that are unknown (dropped);
  text over 1000 chars (cut); unknown keys.
- **Warnings, rect fixed:** non-integer or out-of-range rect values are clamped into the grid during normalization; an
  unusable rect (missing x or y) becomes absent: `wide` absent means "place by the new-widget rule", `phone` absent
  means derived/new-widget rule. Overlaps of normal widgets: warning only.
- **With `areas`/`group`/`phone`/`playerPanel` also present:** one warning "Ignored: the table uses widgets."
- **Normalized and projected** exactly as written after the fixes above, defaults not filled (the renderer owns
  defaults). Projection: `TableView.widgets?: WidgetView[]`, present only when the definition has widgets.
- **Hash and play.** `table` is already part of the normalized definition, so widgets are in the content hash like
  `style` and section 18 areas (a stored room snapshot keeps its layout). Widgets never enter `GameModel` rules, state,
  legal actions or visibility. Tests: two definitions differing only in `table.widgets` give byte-identical starting
  state and identical views apart from `table`; a widget naming a hidden zone does not add anything to any view.
- **Expansions.** `table` is overlaid key by key (18.4): an expansion that writes `widgets` replaces the list; one that
  does not keeps the base's, and its new shared zones appear through the safety net (4.4).

Frontend types (`apps/frontend/src/engine/types.ts`): `WidgetDef`, `WidgetRect`, `TableDef.widgets?`, `TableView.widgets?`.

---

## 4. The played table

New `games/custom/components/FreeTable.tsx` replaces `TableLayout.tsx` and the second (no-`table`) branch of
`CustomGame.tsx`. Input: the widget list (from the view, or derived per 6.1), the view, and a `TableModel` computed by a
new `useTableModel` hook extracted from `CustomGame.tsx` (turn text, footer state, picker, prompts, clocks, focus refs).

### 4.1 Choosing the layout and scaling

- The stage is a size container. **Phone layout when the stage is narrower than 43.75rem** (700 px at default text
  size), wide layout otherwise. Tablets in portrait (768-834 px) and landscape get wide; a phone in landscape (< 700)
  gets phone. Because the line is in rem, 200 % text zoom on a laptop switches to the phone layout: that is the reflow path.
- Wide: `grid-template-columns: repeat(24, 1fr)`, `grid-auto-rows: var(--cell)` with `--cell: calc(min(100cqi, 1400px) / 24)`;
  the grid is centred at max 1400 px. Phone: 8 columns, `--cell: calc(100cqi / 8)`. No grid gap (the square maths stays
  exact); each widget pads itself by `var(--space-1)`. Rows below the last widget do not exist; the page scrolls
  vertically, never horizontally.
- Position: each widget gets `--x --y --w --h` custom properties; CSS does `grid-column: var(--x) / span var(--w)`.
  Setting custom properties is the one style attribute allowed (same as today's grid code); no other inline styles.

### 4.2 Inside a widget

- `fit` (board, picture, value, turn, button, clock, title): content scales to the box keeping its aspect. A board whose
  spaces would drop below 32 px on a touch screen switches to `scroll` with pan and the existing zoom buttons instead.
- `scroll` (zones, players, me, log, text, tabs): the box keeps its size; content scrolls inside with a visible scrollbar,
  `overscroll-behavior: contain`, and the scroll region is focusable (`tabindex="0"`, labelled) only when it overflows.
- Per-player widgets: `seat: "me"` draws the viewer's own; for a spectator it draws nothing and the box collapses to its
  heading. `seat: "others"` draws one mini-panel per other player (name, team mark, turn tag, the thing) in a wrapping
  flow, min width 10rem, teammates first with the existing "Your team / Opposing team" headings. `seat: "all"` puts the
  viewer first. Owner-only zones of others show backs or counts exactly as the view already projects them.
- Highlight: a widget that holds something choosable right now gets the existing actionable glow on its frame (plus a
  text badge "Choose", not colour alone).

### 4.3 The actions widget

Holds, in this order: question or form or "Do this?", action bar, Undo/End turn, waiting line, simultaneous "You chose".
When its content is taller than its box (a form with three inputs in a 4-row box), it **pops out**: the panel grows
upward/downward as an anchored overlay above other widgets (max 70 % of the viewport, scrolls inside), returns when
done. Game over: the result panel replaces its content and pops out the same way.

### 4.4 The tray: what stays reachable with no widget

The tray is one component (`components/Tray.tsx`): on wide, docked at the bottom centre (max 40rem); on phone, a bottom
sheet. It is **absent while nothing needs it**. It appears when any of these is true and no widget covers it:

| Need | Covered by | Tray shows |
|---|---|---|
| Ordinary actions with no on-table target (Pass, Draw from a hidden deck) | `actions`, or a `button` for that action | the action buttons |
| A question, form or "Do this?" | `actions` | the question / form |
| Undo or End turn available | `actions`, or a `button` with `$undo`/`$endTurn` | the two buttons |
| Something choosable with no widget (hidden zone promoted, my hand with no widget) | a widget showing it | that thing, drawn as a zone |
| Game over | `actions` | result dialog (modal, focus to heading, lobby links) |
| It is my turn and there is no `turn` widget | `turn` | a one-word "Your turn" chip only |
| Rejection notice | (always) | toast with OK |
| A shared zone/board with `display` not `none` and no widget (expansions, hand-edited JSON) | (never; appended) | not the tray: appended at the bottom of the grid by the new-widget rule |

Always present regardless of widgets: the polite live region, the keyboard shortcuts (`useKeyShortcuts`, Z for take back),
the About dock, the Table settings button, and two skip links at the top of the stage: "Skip to actions" (to the
`actions` widget, else the tray, else the first widget with something choosable) and "Skip to your hand" (first
`seat: "me"` or `me` widget).

### 4.5 Reading and focus order

DOM order is the **reading order of the active layout**: widgets sorted by top edge, then left edge, then `id`; a
`front` widget is read right after the normal widget under its top-left cell; `back` pictures with empty `alt` are
`aria-hidden`. Each widget is a `<section aria-label>` (its `label`, or the thing's label, or the type word). Tab order
follows the DOM. The tray is last in the DOM, reached by the skip link. Because DOM order follows visual order per
layout, keyboard focus never jumps against what is seen.

---

## 5. The Workshop: one canvas, one palette, one toolbar, one drawer

### 5.1 Board section layout

```
┌ Board ─────────────────────────────────────────────────────────────┐
│ [+]   Desktop|Phone   Seat 1 2 3   Shuffle   Fit − +   Tidy   (Phone: Auto|Reset) │
├────────┬───────────────────────────────────────────────────┬───────┤
│Palette │   canvas: FreeTable in edit mode, widget frames   │Drawer │
│(≥1100) │                                                   │       │
├────────┴───────────────────────────────────────────────────┴───────┤
│ Box: [Cards] [Tokens] [Supply (off)] [Discard (off)]               │
└────────────────────────────────────────────────────────────────────┘
```

- The canvas is the live preview drawn by `FreeTable` with `edit` on: each widget's content is `inert`; a frame button
  over it takes the pointer and keyboard. Faint grid dots show while dragging only.
- **Desktop | Phone** switch: Desktop draws the wide layout at a 1280 px reference width scaled to fit (existing
  `useStageScale`); Phone draws the phone layout in a 390 px frame. Next to it, on Phone only, a status word **Auto** or
  **Custom**, and **Reset** when Custom.
- **Tidy** rebuilds the wide layout from the default template (6.1), one undo step.
- **Box** (replaces the Things list): chips for every piece kind, and every shared place/board that is off the table
  (`display: none`), and per-player zones that no widget shows. Click selects (drawer opens). Drag a chip onto the grid
  to put it on the table.

### 5.2 Palette (the only "add")

One `[+]` button. ≥ 1100 px: a slim left rail that stays open (collapsible). 700-1100: a popover panel. < 700: a FAB
bottom-right opening a bottom sheet. Items are icon + one or two words. Every item: drag onto the grid (drop at the
pointer cell), or click / Enter (drop at the first free spot at default size, scrolled into view and selected), or
Space to pick up and arrow keys to choose the cell (existing `dndKit` keyboard sensor).

| Group | Items | What a drop makes |
|---|---|---|
| Table | Board, Deck, Pile, Row, Hand, Area, Value, Text, Picture, Button, Turn, Title, Players, You, Log, Actions, Clock, Tabs | the thing (zone/board/var) where needed, plus its widget; drawer opens on its first tab (Board opens with Shape: Grid/Hex/Track/Ring/Map) |
| Pieces | Cards, Tokens, Dice, Piece | a piece set; dropped on a place or board widget it starts there; clicked, it goes to the selected place or the first shared one; drawer opens on Sheet |
| Rules (Rules section only) | Stage, Action, Question, Rule, Calc, Routine, Recipe | as today's palette items |

Removed from the palette: Art (Look owns it), Turn comfort (Rules > Turn card, `ComfortCard.tsx`), How players do it
(action drawer > Input, `InputMapping.tsx`), the long "Deck of 52 playing cards"-style labels (descriptions become
`title` tooltips).

### 5.3 Select

- Click (or Tab to) a widget frame: the widget is selected; the global `ws.selected` becomes its thing (board, place,
  value, action) or `{ kind: 'widget', id }` for table-only widgets. The drawer follows.
- Click again inside a selected zone/board widget: drills in, selects the piece kind under the pointer (or the space);
  Esc goes back up one level, then clears.
- Long-press on touch = select and show the toolbar. Right-click and Shift+F10 = the toolbar's actions as a short menu.

### 5.4 The toolbar on the selected widget

A small bar attached to the top edge of the widget frame (flips below when at the top of the canvas; on phone it is a
bar pinned to the bottom of the canvas). Plus 8 resize handles (corners and edges) with 44 px touch hit areas, and the
frame itself drags to move.

| Widget | Buttons (max four) |
|---|---|
| board, zone, tabs | **Edit** · **Count** (toggle Full/Count) · **Off** (off the table, into the Box) · **Delete** (from the game) |
| value | **Edit** · **Off** · **Delete** |
| button, text, picture, title, turn, log, actions, me, players, clock, values | **Edit** (only when it has settings) · **Delete** |
| missing (dangling `of`) | **Delete** |

On Phone, **Off** reads **Hide** and only sets `phone: "hide"`; Desktop **Off** sets `display: none` (shared things)
or `wide: "hide"` (table-only widgets). Delete of a thing is one undo step and announces "Deleted Deck. Undo: Ctrl+Z".

Move/resize rules: snap to whole cells; a normal widget dropped onto others pushes them straight down by the overlap
(no animation under reduced motion); `back`/`front` widgets never push. Layer is set in the drawer (Look: Behind /
Normal / In front).

### 5.5 The drawer (the only deep editor)

Header: kind icon, the name as an editable field (this is Rename), close. No "⋯". Footer: **Used in** fold, Copy,
Delete. Tabs per kind:

| Kind | Tabs |
|---|---|
| piece | Sheet · Can do · Look (+ Advanced fold inside Sheet, as today) |
| place | Details · Can do · Look |
| board | Paint · Can do · Look (Paint focuses the canvas on the board; brushes in the drawer: Spaces and Pieces; painting pieces is setting up) |
| value | Details |
| action | Details · Input |
| table-only widget | Details (label, frame, fit, layer, text/picture/action) |

Can do keeps `blocks/CanDo.tsx` and `MovePainter.tsx` as built; it gains a "When" row of tiles (Played, Arrives,
Leaves, Changes) that replaces the "When this… …" menu items.

### 5.6 What each old "⋯" item becomes

| Menu item (menus.ts) | Becomes |
|---|---|
| Rename… | drawer header name field |
| Duplicate | drawer footer Copy; Ctrl+D on a selected widget |
| Delete | toolbar Delete, drawer footer Delete, Delete key |
| Where is this used? | drawer footer Used in |
| Give it a picture…, Use a sheet…, Put it on a picture board…, Place it on the picture… | drawer Look tab |
| Give it a power, Give it numbers or traits, Give it a changeable value… | drawer Sheet (columns and Powers) |
| When this is played / arrives / leaves / reaches / changes…; When something arrives / leaves here… | Can do > When tiles |
| Players can take from here / put things here | Can do > Draw / Play |
| Give some to each player… | Can do > Deal tile (new verb, small) |
| Hide it from other players, Show only the top piece, Shuffle it when the game starts, Limit how many fit | place Details (Seen by: All/Owner/Top/None; Shuffle; Limit) |
| Set it up with…, Put some on the table… | board Paint > Pieces brushes; place Details > Start with |
| Move to… | drag the piece chip from the Box onto a place |
| Only with option… | drawer Details > Option |
| Stage / action / question / rule items | unchanged content, reached from the Rules list and the drawer; no "⋯" |
| Layout box: Move/Wider/…/Taller | drag, handles, arrow keys |
| Layout box: What to show here | toolbar Count / Off |
| Layout box: Put in a group with…, Tabs, Ungroup | palette Tabs widget; drag a place widget onto a Tabs widget to add it; Details > members |
| Layout box: Let the table place it | gone (no automatic placement of chosen widgets) |

`menus.ts` remains as the catalogue behind the command palette only, so nothing is lost for expert users.

### 5.7 Removed or merged

- Tool switch Select / Paint / Layout / Set up (`BoardSection.tsx`): removed. Layout is always on; Paint and Set up are
  the board's Paint tab.
- `boardEdit/PlaceFrame.tsx`, `boardEdit/PhoneLayout.tsx`, `placeFrame.css`: deleted. `arrangeModel.ts`: deleted; its
  `materialise`/`autoArrange` logic moves into derivation (6.1).
- `boardEdit/ShapeMenu.tsx`, `sections/AddMenu.tsx`, `AddPalette` in `LeftRail.tsx`: replaced by `palette/Palette.tsx`.
- Things list (`Outline` in the Board section) and its toggle: replaced by the Box. `Outline` stays for Rules.
- Every "⋯" button (Outline rows, Inspector header, Rules item header, Layout boxes): removed.
- Look "Table layout" button: removed. `SectionProps.table.arranging/setArranging/arrange`: removed.
- Phone "⋯ Tools": becomes an overflow for Seat/Shuffle/Zoom only, labelled "View".

### 4.6 Derived layouts hug their content

A drawn box is exact; a derived one is not drawn, so it has no box to honour and must not invent one.

- **Exact (hand-made).** `table.widgets` written by a designer, on wide, and on phone when any widget has a `phone` key:
  the grid of 4.1, the box is the box, content scales (`fit`) or scrolls (`scroll`) inside it.
- **Hugging (derived).** A game with no `table.widgets` (wide), and the automatic phone layout of any game (no `phone` key):
  every widget is exactly as tall as what it shows (auto-height, `data-flow="true"`). The rects of 6.1 and 6.2 are kept for
  the Workshop (it writes them on a first edit) and for the order; the table only reads the order, the type and, on the phone,
  the width (4 or 8 of 8 columns: two small things in a row, a lone one takes the row and sits centred).
- **Wide lanes** (`flow.ts`). Left, the main area: boards and shared places (heaps first when there is no board), then your
  area, then the actions, so what you do sits against what you hold. Right, a compact column: the title as a one-line caption
  over the turn line, the values, shared heaps (when there is a board), counts, the other players, the log. With no board the
  log closes the main area. A heap sits centred in a box that shares its line. DOM order is head, main, side.
- **Stability.** Nothing is fitted to a measured box, so nothing jumps as cards are played: a hand or zone grows its box and
  scrolls past 36rem or 70% of the screen; the log scrolls past 14rem; the other players never scroll. A board takes its
  column's full width, at most 75% of the screen height; a board that does not fit shows zoom buttons, one that fits none.

---

## 6. Migration and derivation

All derivation is TypeScript in `games/custom/widgets/derive.ts`, used by the renderer when the view has no `widgets`
and by the Workshop the first time a layout is edited (it then writes the result into the definition). The engine never
derives. Input is an **inventory** built from either a view or a definition, so both give the same result:
boards (id, cols, rows, display), shared zones (id, layout, display, order), per-player zones and vars (shown), shown
globals, whether timers exist, whether the game has prompts/undo/end turn, and the section 18 `table` if any.

### 6.1 Wide layout

Height of a widget by type, for width `w` (wide cells): board `clamp(round(w × rows ÷ cols), 3, 24)` (a wide strip of a board stays a strip: a 3:1 board at 8 wide is 3 rows); zone pieces 5;
zone count 2; tabs 8; me 7; players 10; log 8; actions 4; title, turn, values, clock 2.

**Case A: no `table` at all (12 of 18 examples).** Rows top-down:
1. y 1: `title` x1 w8; `turn` x9 w12 (w16 without timers); `clock` x21 w4 if timers. "Timers" is a fact of the definition
   (a phase `timeLimit` or a `timer` rule), never of the moment: a running clock must not move the layout mid-game. From a
   view alone the clock is not added (a view shows a clock only while one runs); a caller with only views passes a latch
   (`timersSeen`: true once any view of the room carried a timer) to `inventoryFromView`, so the layout changes at most
   once in a room's life and never back.
2. y 3: `values` x1 w24 if any shown globals (then the main band starts at 5, else 3).
3. Main band, left column x1 w16, stacked in definition order: each board; then the shared zones. A pile-like zone (layout
   `pile`, not `count`: a deck, a discard) is one card wide, **w4 h5**, and neighbouring piles share a row (four to a row,
   then the next row). A row, fan or grid of pieces is **w16 h5**, or, when it follows piles that leave 8 or more columns,
   the rest of that row (a checkers `captured` row sits at x5 w12 next to the `crownBox` pile). If piles are the last
   zones and leave 8 or more columns, `actions` (h5) takes that space. Then `me` (h7), then `actions` (h4) unless it
   already sits beside the piles. Right column x17 w8: count zones two to a row (w4 h2 each), then `players` (if
   maxPlayers > 1), then `log`. Both columns end on the same row: when the left column is longer the `log` grows by the
   difference (at most 8 rows), when the right one is, `me` grows (at most 6). Without any board or zone, `me` and
   `actions` start the left column.

**Case B: section 18 `table` present (6 examples).**
1. Run today's `resolveTable` with built-ins status, me, players, log (+ actions if placed) and no promoted items.
2. For each cell in (row, col) order: `x = 2·(col−1)+1`, `w = 2·w`. Map: `status` → `title` h2, `turn` h2, `values` h2
   (if globals), `clock` h2 (if timers), stacked inside the cell's columns; group → `tabs` with its members and `tabs`
   flag; others → their type. Legacy `h` is ignored (it only spanned auto rows).
3. Place by **skyline packing**: keep `top[1..24] = 0`; each widget gets `y = max(top[x..x+w−1]) + 1`, then
   `top[x..x+w−1] = y + h − 1`. This keeps columns and order and packs upward like today's `packColumns`.
4. If `actions` was not placed, insert it under `me` (same x, w; h 4) and push everything below in those columns down 4.
5. `playerPanel` becomes the `show` list of `me` and `players`.

### 6.2 Phone layout (derived)

1. Order, in groups; inside a group the wide reading order (y, x, id) of widgets not hidden on wide:
   (a) the compact header: `title`, `clock`, `turn`, `values`, then shared `value` widgets (no `seat`, not `front`/`back`);
   (b) every shared board, zone and tabs widget (no `seat`); (c) the viewer's own zones (`seat: "me"`); (d) `me`;
   (e) `actions`; (f) zones of the others (`seat: "others"`); (g) `players`; (h) `log`; (i) anything else (buttons,
   text, pictures, per-seat values, `front` widgets). If section 18 `phone` exists (Case B), its widgets lead in its own
   order (with `status` expanded as in 6.1) and the rest follows these groups.
2. Width: `pw = 4` when wide `w ≤ 8` and `h ≤ 3` (values, buttons, clocks, counts; not a board wider than 4) or when a zone is
   `w ≤ 4` wide (a pile: two decks sit side by side), else `pw = 8`.
3. Height: `fit` widgets keep aspect, `ph = clamp(round(pw × h ÷ w), 2, 40)`; `scroll` widgets `ph = clamp(h, 2, 8)`;
   `pw = 4` widgets `ph = h`.
4. Place in order: a `pw = 4` widget goes to x5 on the previous row if the previous widget is a `pw = 4` at x1;
   otherwise x1 at `y = bottom + 1`.

### 6.3 New widget in the other layout

- Added on Desktop while Phone is Custom: phone rect = 6.2 steps 2-3 for its size, x1, `y = bottom + 1`. The Phone switch
  shows a dot until the designer visits Phone.
- Added on Phone: wide rect = default size at the **first fit** (scan y from 1, x from 1, first position where it
  overlaps no normal widget), else at the bottom. While Phone is Auto, adding on Phone first materialises the derived
  phone layout (it becomes Custom), then places the new one at the drop cell.
- Any widget with no usable rect in a layout (hand-edited JSON) uses the same rules.

### 6.4 Workshop first edit

Opening the Board section never writes anything. The first move/resize/add/delete on a game without `widgets` writes the
derived wide list (and nothing for phone, which stays Auto), in the same undo step as the edit, and removes `areas`,
`group`, `phone`, `playerPanel` from `table`. Example games are left as they are (derived at render).

---

## 7. Accessibility

- **Keyboard on the canvas:** widget frames are one roving tab stop (arrow keys between frames by reading order when
  not grabbed). Enter = Edit (drawer, focus to its first tab). Space = grab: arrows move one cell, Shift+arrows resize
  (from bottom-right), Ctrl+arrows move 4 cells; Space or Enter drops, Esc cancels. Delete = Delete. Each change
  announces "Hand: column 1, row 13, 16 by 6" (and "pushed Log down"). Every drag has these key twins; no step-button bar.
- **Touch:** frame drag after 250 ms hold (so the canvas still scrolls); handles have 44 px hit areas; toolbar buttons
  ≥ 44 px; palette FAB 56 px; bottom-sheet items ≥ 44 px.
- **Reading order** as 4.5; the Workshop lists it under Phone view as numbers on frames when "Order" is pressed (read-only aid).
- **Reduced motion:** no push/pop-out animation; snap instantly; pop-out appears without transition.
- **Text scaling:** the rem breakpoint sends 200 % zoom to the phone layout; widget content uses rem; `scroll` widgets
  never clip without a scrollbar; `fit` text widgets (turn, value, title) wrap and scroll rather than shrink below 0.875rem.
- **Not colour-only:** selected frame = 2 px outline plus toolbar; drop target = dashed outline plus "Here" label;
  invalid = icon plus words; choosable widget = glow plus "Choose" badge; Auto/Custom are words.
- **Focus:** after Delete, focus to the next frame in reading order (or the canvas); after drop from palette, focus to
  the new frame; after closing the drawer, back to the frame. Focus outlines use `--accent` (gold) with the existing
  `--g-ring-*` on the table.
- **Hidden information:** widgets can only name things; what they draw comes from the player's projected view. A widget
  on another player's owner-only zone shows backs/count. Tests assert this per seat.
- Contrast: toolbar on `--surface-float`, labels `--text-bright`; check the frame outline against board art with
  `forced-colors` support (`Highlight` outline).

---

## 8. Build order

Each step is mergeable alone, owns the files listed, and ends with a browser check on the real stack
(`dotnet run --project src/Meepliton.AppHost`, a real room, a phone-width window or device). **S** = strongest model
(engine/contract or delicate state); **R** = routine UI (sonnet is fine).

| # | Step | Model | Owns | Can run with | Prove in a browser |
|---|---|---|---|---|---|
| 1 | Contract §23 + engine: load, validate, normalize, project `table.widgets`; `when` on widgets; tests | S | `docs/specs/engine-core-format.md` (§23, note in §18), `src/Meepliton.Engine/Model/Table.cs`, `Model/DefinitionLoader.Widgets.cs` (new), `Model/DefinitionLoader.Table.cs`, `Model/Normalizer.Table.cs`, `Runtime/Projection.cs` (WriteTable only), `Resolution/Variants.cs`, `EngineLimits`, `src/Meepliton.Tests/Engine/TableWidgetTests.cs` (new) | 2 | Paste the 3.2 example into a game via the Workshop JSON path, open a room: view JSON (devtools) carries `widgets`; validator shows warnings for a bad `of`; all 18 examples still open |
| 2 | Types + pure derivation and layout maths with unit tests | S | `apps/frontend/src/engine/types.ts` (widget types only), `games/custom/widgets/derive.ts`, `widgets/phone.ts`, `widgets/order.ts`, `widgets/inventory.ts`, `widgets/*.test.ts` | 1 | Vitest only: snapshot the derived wide and phone layouts for all 18 examples and review them by eye |
| 3 | Extract `useTableModel` from `CustomGame.tsx` (no visual change) | S | `games/custom/components/CustomGame.tsx`, `games/custom/useTableModel.ts` (new) | 1, 2 | Play Crazy Eights, Euchre, Brownout in two browsers: questions, forms, undo, end turn, game over, rejection, focus return all behave as before |
| 4 | Widget components | R | `games/custom/widgets/*.tsx` (Title, Turn, Values, Value, Clock, Text, Picture, Button, Log, Me, Players, SeatZone, Tabs, Actions), `widgets/widgets.module.css` | after 3 | Unit render tests per widget (seat me/others/all, spectator, count display); browser proof happens in step 5 |
| 5 | `FreeTable` + `Tray`, switch the renderer; delete old layout code | S | `components/FreeTable.tsx`, `components/Tray.tsx`, `free.module.css`, remove `TableLayout.tsx`, `tableLayout.ts` (keep `resolveTable` moved into `widgets/derive.ts`), `layout.module.css`, old branch in `CustomGame.tsx` | after 2-4 | All 18 examples at 375, 768, 1280 px: nothing missing, no horizontal scroll; a game with no `actions` widget still lets you answer a question, take back, see the result; 200 % zoom switches to phone; screen reader reads widgets in visual order |
| 6 | Move Table settings and Keys to a stage gear button | R | `components/PromptPanel.tsx` (`TableSettings`), `components/KeysPanel.tsx`, `components/TableSettingsButton.tsx` (new) | 5 | Toggle both settings on a phone; Esc closes; focus returns |
| 7 | Workshop grid model (pure): add, move, resize, push, hide per layout, materialise, reset phone, delete-with-display | S | `workshop/grid/gridModel.ts`, `grid/gridModel.test.ts` | 4-6 | Vitest; undo of each op restores the exact definition |
| 8 | Workshop canvas: frames, drag/resize/keys, toolbar, Desktop/Phone switch, Tidy/Reset, Box | R (frames) / S (drag+push) | `workshop/grid/GridCanvas.tsx`, `grid/WidgetFrame.tsx`, `grid/WidgetToolbar.tsx`, `grid/LayoutSwitch.tsx`, `grid/Box.tsx`, `grid/grid.css`, `sections/BoardSection.tsx`, `sections/BoardTools.tsx`; delete `boardEdit/PlaceFrame.tsx`, `boardEdit/PhoneLayout.tsx`, `placeFrame.css`, `arrangeModel.ts`, `TableCanvas.tsx` | after 5, 7 | Make a card game from blank: drop Deck, Hand, Turn, Actions; drag, resize, delete Log; switch to Phone, move Hand, Reset; play it in Try it and on a real phone: table matches the canvas |
| 9 | One palette | R | `workshop/palette/Palette.tsx`, `palette/items.ts`, `palette.css`, `LeftRail.tsx` (remove `AddPalette`), `sections/AddMenu.tsx` (delete), `boardEdit/ShapeMenu.tsx` (delete), `sections/RulesSection.tsx` (header add only), `dnd.ts` drop handling for widgets | after 8 | Add every Table item by click, by drag, by keyboard Space-arrows; Board asks shape in the drawer; FAB sheet on a phone |
| 10 | Drawer tabs and no "⋯" | R | `Inspector.tsx`, `blocks/CanDo.tsx` (When row), `boardEdit/BoardEditor.tsx` + `SetupEditor.tsx` merged into Paint tab, `sections/RulesSection.tsx` (`ItemHeader` ⋯), `LeftRail.tsx` (`OutlineRow` ⋯), `ctx.ts` (`openMenu` → toolbar menu), `menus.ts` (palette-only), `sections/LookSection.tsx` (remove Table layout) | after 8 (Inspector parts can go with 9) | Every 5.6 row: do it in the new place; right-click shows the toolbar actions only; command palette still finds "Shuffle it when the game starts" |
| 11 | Docs and copy | R | `docs/designer-guide.md`, `docs/requirements.md` (ADR note), this plan's status | after 10 | Read the guide against the live build |

Steps 1-2 can start now in parallel. 3 is the riskiest refactor; it lands with zero visual change. Reviews per CLAUDE.md
(architect, tester, ally, docs) run after 5 and after 10.

---

## 9. Open questions for the owner (with defaults)

1. **Delete on a deck or board on the table: delete it from the game, or only take it off the table?** Default: two
   buttons, **Off** (keeps it, goes to the Box) and **Delete** (removes it; undo works).
2. **Grid size: 24 columns on desktop and 8 on phone, square cells?** Default yes. A 10×10 board is then just under half
   the desktop width.
3. **Tablets get the desktop layout (anything 700 px and wider)?** Default yes; only phones get the phone layout.
4. **Table settings (Ask before every move, keyboard shortcuts) leave the game layout and sit behind one gear button?**
   Default yes; they are the player's, not the game's.
5. **The 18 example games: leave them on the automatic (derived) layout, or hand-place widgets for them?** Default:
   leave derived; hand-place Euchre and Brownout later as showcases.
