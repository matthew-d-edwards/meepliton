# UI plan: Workshop in sections

Status: proposed (ux). Scope: `apps/frontend/src/platform/designer/workshop/**`, one prop on `packages/ui` `AppShell`. No data model, API or `GameDefinition` changes.

Owner feedback: "it is very difficult to use or see anything ... break it down into sections [so] things like rules and the board have more real estate."

Evidence (1366×768): site header (60 px) + Workshop toolbar of eight glowing uppercase buttons (115 px) + example banner (70 px) = about 255 px before content. Then three columns at once (outline 290 px, table + flow strip, inspector 360 px). The table shows two rows of a checkers board. Rules are edited in the 360 px inspector. At 390 px wide, about 430 px of chrome comes before the table.

---

## 1. Principles

1. **One job per screen.** Only one section is visible at a time. Its main area gets everything below a 48 px bar.
2. **The work is the biggest thing.** In Board & pieces the board fills the screen. In Rules the sentence cards are, after the board, the widest thing on any screen.
3. **Details appear when asked for.** The inspector becomes a drawer that opens when you select something and closes with Esc. It is never a permanent column.
4. **One loud thing.** Only "Play" glows. Everything else is quiet: sentence case, no pulse, no text-shadow.
5. **Readable first.** Body text is 16 px, nothing is under 13 px, and spacing is generous. Hints use `--text-primary`, never `--text-muted`.
6. **Every empty screen says what to do next**, with one button that does it.
7. **Nothing lost.** Undo, history, autosave, palette, problems, drag and drop, menus, keyboard paths and classic view all keep working. Only where things sit changes.

**Removed from the default view** (still reachable):
- The site header on `/designer/:id` (focus mode). Back, the theme and the account are reached through the bar.
- The History, Find, Game ⋯ and Classic view buttons. They move into the bar's "More" menu, and the palette stays on Ctrl K.
- The example banner, which becomes a chip.
- The Outline/Add rail tabs. Each section shows only its own list and its own "Add" menu.
- The flow-of-play strip. It becomes the stage list in Rules.
- The VariantBar above the table. It moves into Try it as "Try with these settings".
- The per-row "⋯" buttons at rest.
- The "Selected" tag text. The selected state becomes an outline plus `aria-selected`.

---

## 2. The shell

### Top bar (48 px, `.dz-bar`)

```
[←] Checkers  [Example · Make a copy]  ✓ Saved   [↶][↷]  [▲ 2]            [ Play ]  [⋯]
```

- **←**: a link with `aria-label="Back to all games"`. It keeps the existing unsaved-changes guard.
- **Game name**: `h1`, Orbitron 16 px. Expansions add a quiet chip "Add-on to {base}".
- **Chip** (read-only only): "Example · Make a copy", "Tester · view only" or "View only". When a copy is allowed, the chip is a button that runs `makeCopy()`.
- **Save state**: same text as today in mono 13 px, with no border.
- **Undo and redo**: icon buttons. They keep today's `aria-label`s ("Undo: {label}"). The tooltip shows the shortcut.
- **Problems badge**: shows "▲ 2" / "✓". Its aria-label is "2 problems, open list" / "No problems". It opens the existing popover (`ProblemsList` + `CheckList`), unchanged.
- **Play**: the only `.dz-cta`. It reads "Save and play" when there are unsaved changes, as today.
- **⋯ More** (`aria-label="More"`). It is a menu built with the existing `ActionMenu` and holds:
  - History… (opens today's history popover, anchored to the bar)
  - Find or do anything (Ctrl K)
  - Make an add-on…
  - View or edit the JSON…
  - Switch theme
  - Classic view
  - Keyboard shortcuts
- **Recovery** ("Unsaved changes were kept on this device") stays a full-width alert under the bar, because it is rare and urgent. The stuck-game banner moves into the problems popover and onto the Try it section.

### Rail (`.dz-sections`, a `nav aria-label="Workshop sections"`)

Above 1100 px the rail is 88 px wide with icon + word stacked. From 700 to 1100 px it is 64 px wide with the icon and a word in 13 px. Below 700 px it becomes a horizontally scrolling tab row under the bar, 44 px tall, word only.

| # | Label | Shows | Thing kinds owned | Definition roots |
|---|---|---|---|---|
| 1 | Start | basics, starters, recipes, checklist | `game` | `meta` |
| 2 | Board & pieces | table canvas, things list, Arrange | `piece` `place` `board` `space` | `components` `zones` `boards` `table` |
| 3 | Rules | stages, actions, rules, values, questions, routines, calculations, setup, scoring, turn comfort | `stage` `action` `rule` `prompt` `value` `routine` `calc` | `phases` `actions` `rules` `prompts` `vars` `procedures` `functions` `setup` `result` |
| 4 | Look | art, faces, colours, icons | – | `style` `view` `assets` |
| 5 | Try it | test table, insight, check | – | – |
| 6 | Share | who can see it, options, add-ons | `option` | `options` `extends` `remove` |

Each rail item is a `Link` with `aria-current="page"`. Sections are places, not tabs, and the URL records them. A section shows a small dot when it holds problems: a `ProblemBadge` with a count, plus "{n} problems" in the link's accessible name.

### Routing: `?section=`

- `?section=start|board|rules|look|try|share`, plus `&thing={kind}:{id}` (the existing `thingKey`). For example `/designer/abc?section=rules&thing=action:nominate`.
- With no `section` param, the Workshop opens the last section used for this game, or Start for a blank game. Start shows the starter cards inline, which retires the dialog.
- `?view=classic` is untouched: `DesignerEditorPage` checks it first.
- Use `setSearchParams(..., { replace: true })` for section and thing changes. Browser Back then leaves the Workshop instead of stepping through sections, which would bypass the leave guard and surprise people. Copying the URL still deep-links.

### One selection, owned by a section

- New `sections.ts` exports:
  - `SECTION_OF_KIND: Record<ThingKind, SectionId>`
  - `sectionForPath(path)`, which matches the root prefix from the table above, with `meta.undo`/`meta.endMode` going to Rules (turn comfort)
  - `SECTION_META` (id, label, icon, shortcut).
- `select(t, focus?)` keeps its signature. If `SECTION_OF_KIND[t.kind]` differs from the current section, it switches section first and announces "Opened Rules." Every existing caller then lands in the right place: outline rows, table clicks, uses lists, delete guard, palette, Try-it "go to rule" and menu entries.
- `jumpToProblem(path)` calls `select(thingForPath(d, path), path)`, so it switches section for free. Paths with no thing (`style.*`, `view.*`, `assets`, `options`, `setup`, `result`) are routed by `sectionForPath`, and the existing focus-request effect then focuses the field. F8 "next problem" works across sections the same way.
- There is one global `selected`. Each section also remembers its own last selection (`lastBySection`). Coming back to Rules restores the stage you were on, and Board & pieces keeps its drawer target.

### Undo and history

`useHistory` stays global and in memory, so undo crosses sections. After undo or redo, if the changed thing lives in another section, the toast offers a "Show" link that calls `select()`. The view does not jump on its own, because that is disorienting. History entries do not store the section.

### Command palette

`CommandPalette` is unchanged. Add six "Go to {section}" entries with their shortcuts, and make art and Arrange commands switch section first (Look; Board & pieces + Arrange on). The "For {selected}" menu group already follows the selection.

### Persisted per game per browser

One localStorage key, `meepliton.workshop.ui.{id}`, holds JSON:
`{ section, lastBySection, drawerOpen: boolean, rulesExpanded: string|null, boardListOpen: boolean }`.
Existing keys (`starter`, `recover`) stay. Undo history is not persisted, as today. Storage failures are ignored, as today.

---

## 3. Sections

Shared frame (1366×768): bar 48, rail 88, main 1278×720. A drawer, when open, takes 400 px on the right and pushes the main area (it does not overlay) above 1100 px. Below 1100 px the drawer is an overlay dialog: 420 px, or full width under 700 px.

### 3.1 Start

```
1366                                                      390
[bar ........................................................]   [bar ..................]
[rail]  Start                                                     [Start|Board|Rules|Look…]
 Start   ┌ The basics ──────────────┐  ┌ What is left to do ─┐    The basics
 Board   │ Game name  [Checkers   ] │  │ ✓ Name the game     │    [Game name        ]
 Rules   │ Short description        │  │ ✓ Add pieces        │    [Description      ]
 Look    │ [......................] │  │ ✓ Add a board/place │    Players [2] to [2]
 Try it  │ Players [2] to [2] Teams │  │ ○ Say how it ends → │    What is left to do
 Share   └──────────────────────────┘  │ ○ Try it once     → │    ○ Say how it ends →
         Add a ready-made pattern       └─────────────────────┘    Ready-made patterns
         [Deal cards][Take turns][Draw][Score][Bid][Roll a die]    [Deal cards] [Take turns]…
```

- **Reuses:** `tabs/BasicsTab.tsx` (inline, not in a `Fold`), `recipes.ts` `STARTERS`/`RECIPES`, `RecipeDialog.tsx` (opened with `initial` = the tile's recipe id).
- **New:** `sections/StartSection.tsx` and `StartChecklist.tsx`, which derives everything from `def`, `diagnostics` and a "tried it" flag, with no stored state. The items:
  - Name the game: `meta.name`.
  - Add pieces: `components.length`.
  - Add a board or a place: `zones`/`boards`.
  - Give players something to do: some stage has `actions`.
  - Say how the game ends: the definition contains an `endGame` step.
  - Fix problems: 0 errors.
  - Try it once: the session has tried it.

  Each open item is a link that calls `select()` or switches section. It is a list with `✓`/`○` in text, never colour alone.
- **Blank game:** "How would you like to start?" shows the four `STARTERS` as large cards here, in place of the dialog. "Not now" hides them, using the existing `starter` key.
- **Labels:** "The basics", "What is left to do", "Add a ready-made pattern", "How would you like to start?".

### 3.2 Board & pieces

```
1366
[bar ................................................................................]
[rail] Board & pieces  [Add ▾]  [Arrange]   Seat [1|2]  [Shuffle]     [Things ◧]
       ┌───────────────────────────────────────────────────┐ ┌ Details ──────[×]┐
       │                                                   │ │ ◆ Piece  men  [⋯]│
       │        the live table, full height                │ │ Name [men      ] │
       │        (board 8×8 fully visible)                  │ │ Starts in …      │
       │                                                   │ │ Rules about this │
       └───────────────────────────────────────────────────┘ └──────────────────┘
390
[bar] [tabs]
Board & pieces  [Add ▾] [⋯ Arrange, seat, shuffle]
┌ table, full width, scrolls ┐
└────────────────────────────┘
[ Things (6) ▴ ]  ← bottom sheet handle; the drawer opens as a full-width sheet
```

- **Reuses:** `TableCanvas.tsx` (whole main area; `.dz-table-box` loses its `min-height:160px` cap and fills), `ArrangePanel.tsx` (Arrange replaces the canvas, as today), `Inspector.tsx` (drawer body), `LeftRail.tsx` `Outline` filtered to piece/place/board ("Things" panel, a 260 px collapsible list left of the canvas, closed by default above 1100 px when the drawer is open, so main stays ≥ 700 px), `AddPalette` items for pieces and places (shown in the "Add" popover, still draggable onto the canvas).
- **New:** an `Outline` prop `kinds?: ThingKind[]`, an `AddPalette` prop `groups?: string[]`, and `sections/BoardSection.tsx`.
- **Toolbar:** "Add", "Arrange", "Seat 1/2" as a segmented control, "Shuffle again", "Things".
- **Empty state:** "Nothing on the table yet. Add a board, a deck or a place to start." with [Add a board] [Add a deck of cards] [Add a place].

### 3.3 Rules

```
1366
[bar ................................................................................]
[rail] Rules                                          [Add ▾]
       ┌ Turn order ──────┐ ┌ Stage 2 · Auction ──────────────────────────[⋯]┐
       │ ▶ Game start     │ │ When the stage starts: Reveal a generator.  [Edit]│
       │ 1 Turn order     │ │ ┌ Put up for auction ─────────────────────[⋯]┐ │
       │ 2 Auction      ● │ │ │ The player chooses Generator.               │ │
       │ 3 Building       │ │ │ Only if  [it is your turn] and [...]        │ │
       │ 4 Supply         │ │ │ What happens  1. Move Generator to …        │ │
       │ ▶ Game end, score│ │ │ How players do it · Turn comfort  [More ▾]  │ │
       │ Other rules (4)  │ │ └─────────────────────────────────────────────┘ │
       │ Values (6)       │ │ ▸ Sit out the auction  · ends your turn         │ │
       │ Questions (1)    │ │ ▸ Raise the bid · only if you can pay           │ │
       │ Routines (2)     │ │ [+ Add something players can do here]           │ │
       └──────────────────┘ └──────────────────────────────────────────────────┘
390: list screen →  tap "2 Auction" → detail screen with "‹ All rules" back button; cards full width.
```

- **Left list** (280 px, `nav aria-label="Rules"`). New `RulesList.tsx` is built from `listThings` + `def.phases`. In order:
  - "Game start" (the `setup` script)
  - stages, numbered, draggable to reorder (dnd `thing` data, as in `FlowStrip`)
  - "Game end and scoring" (`result.score`, plus rules that `endGame`)
  - "Turn comfort" (game-level `ComfortSettings`)
  - collapsible groups: "Other rules" (changed/always/turn/moved rules), "Values", "Questions", "Routines", "Calculations"

  Rows use the same roving tabindex and arrow keys as `Outline` (lift `nav()` into a shared hook, `useRovingList`).
- **Main area, a stage:**
  - The header shows `StageSentenceView` collapsed to plain-language summaries. "Advanced: name, who acts, clock" stays an `Advanced` details element.
  - Below it come the stage's actions as `RuleCard`s. Collapsed, a card shows the title plus a one-line summary (from `plainWords()` on the first `require`, plus "N steps").
  - Exactly one card is expanded at a time (`rulesExpanded`), rendering `ActionSentenceView` at full width.
  - Rules with `on:'acted'` for one of these actions are listed under that action's card as "Also when this happens", and open in place.
- **Main area, any other item:** the matching existing view at full width (`RuleSentenceView`, `PromptSentenceView`, `RoutineSentenceView`, `CalcSentenceView`, `VarFields`, `ScriptCard` for setup, `ExprSlot` for score).
- **No drawer in Rules.** `UsedBy` renders at the bottom of the main area as "Where is this used?".
- **Drop targets:** a stage row accepts action drags (moves an action into the stage, the existing `planDrop`). "Not in any stage" appears in the list during an action drag (the existing `unassign` drop).
- **Reuses:** `RuleCards.tsx`, `sentence/**`, `PromptCards.tsx`, `ComfortCard.tsx`, `InputMapping.tsx`, `WatchValue.tsx`, `tabs/PiecesTab` `VarFields`, `FlowStrip.tsx` drag code (moved into `RulesList`). `FlowStrip` is deleted at the end.
- **Empty states:**
  - No stages: "Your game has no turns yet. Add a stage: a part of a turn, like Draw or Play." [Add a stage]
  - Empty stage: "Players cannot do anything here yet." [Add something players can do here] [Allow an existing action ▾]
- **Labels:** "Turn order", "Game start", "Game end and scoring", "Turn comfort", "Other rules", "Values", "Questions", "Routines", "Calculations", "Add something players can do here".

### 3.4 Look

```
1366
Look
┌ Art library ───────────┐ ┌ Pieces' faces ───┐ ┌ Table and colours ─┐
│ 12 pictures  [Open]    │ │ [Give a piece …] │ │ [Background, col…] │
└────────────────────────┘ └──────────────────┘ └────────────────────┘
┌ Icons ───┐ ┌ Picture boards ┐ ┌ Mats ┐      Table layout → "Arrange in Board & pieces"
How pieces look / status line / links (LookTab sections, full width below)
390: same tiles, one column.
```

- **Reuses:** `art/ArtHost.tsx` and every `art/*Dialog.tsx`, opened by the tiles through the existing `openArt()`, unchanged. `tabs/LookTab.tsx` is rendered inline below the tiles.
- **New:** `sections/LookSection.tsx` (tiles + LookTab).
- **Table layout** is not duplicated here: a link switches to Board & pieces with Arrange on. Arrange needs the full canvas, and two homes for one tool means two places to look.
- **Empty state:** "No pictures yet. Drop pictures anywhere on this page, or [Add pictures]." The existing `handleFiles` paste and drop route applies.

### 3.5 Try it

```
1366
Try it   Players [2▾]  Seat [1|2]  [Step back] [Start again] [New shuffle] [Let time pass ▾]
         Try with: [Variant ▾] [Add-ons ▾]                                   Move 4
┌ test table, full width/height ──────────────────────────┐ ┌ What happened ─[×]┐
│                                                         │ │ Why can't I…?     │
└─────────────────────────────────────────────────────────┘ └───────────────────┘
          [Check the game]  [Can it get stuck? ▸]
390: toolbar collapses to Seat + [Step back] + [⋯]; insight is a bottom sheet "What happened (3)".
```

- **Reuses:** `TryTable.tsx` and `useTry.ts`, entered automatically. The section *is* trying, so "Stop trying it" is removed: leaving the section stops. Also `TryInsight.tsx` (`WhatHappened`, `WhyNot`) in the right drawer, `VariantBar.tsx` (as "Try with"), `CheckPanel.tsx` and the stuck banner, and `tabs/TestTab.tsx` (in "Check the game", folded).
- **New:** `sections/TrySection.tsx`. The time controls move into a "Let time pass" menu, so they no longer take three buttons.
- **Jump-to-source:** the existing `jumpToSource` → `select()` switches to Rules. The toast offers "Back to Try it", and the try session is kept: `useTry` state stays mounted in `WorkshopPage`.

### 3.6 Share

```
Share
┌ Who can see and play it ────────┐ ┌ Options players choose ───────────┐
│ SharingTab                      │ │ OptionsTab (options, expansions)   │
└─────────────────────────────────┘ └────────────────────────────────────┘
            [ Play now ]   [Make an add-on…]
390: one column.
```

- **Reuses:** `tabs/SharingTab.tsx` (only when `canShare`; otherwise the text "Only the owner and editors can change who sees this game.") and `tabs/OptionsTab.tsx`. Selecting an `option` thing scrolls to it.

---

## 4. Visual rules

All rules live in `workshop.css` under `.dz-workshop` (builder-scoped). No new colours and no hex values.

- **Type scale:**
  - bar title: Orbitron 16 / 600
  - section title `h2`: Orbitron 20
  - card title: Outfit 18 / 600
  - body and fields: Outfit 16 / 1.5
  - secondary and hints: Outfit 14, `--text-primary`
  - metadata, counts, save state: Share Tech Mono 13

  Buttons, rail words and field labels use Outfit 15 / 600 — a deliberate builder-scoped exception to the platform rule that buttons use Orbitron (Orbitron stays for the title, section headings and Play); owner to confirm. No `text-transform: uppercase` inside the builder. Delete `.dz-rail-group`, `.dz-actionmenu-group` and `.dz-cmd-group` uppercase. Letter-spacing is 0 except on Orbitron titles (.02em).
- **Spacing:** main padding `--space-6`, gaps between cards `--space-4`, card padding `--space-4`, rows 44 px minimum. Form max width 720 px, centred in Start, Look and Share. Rules cards max width 880 px.
- **Buttons:**
  - **Primary (`.dz-cta`)**: exactly one per screen. It is "Play" in the bar, or the empty-state action when Play is not on screen. Magenta border + `--glow-sm` magenta, label `--text-bright` (not magenta text: see contrast), no idle pulse animation.
  - **Quiet (`.dz-quiet`)**: transparent, 1 px `--edge-strong` border, `--text-bright` label, hover `--surface-float`, no glow and no text-shadow.
  - **Icon (`.dz-icon-btn`)**: 36 px visual, 44 px hit area, no border at rest.
  - Inside `.dz-workshop`, `.btn-secondary` and `.btn-primary` that are not `.dz-cta` are restyled to quiet. This is one override block, so the shared tabs (`BasicsTab`, `OptionsTab`…) calm down without edits.
- **Glow is allowed** only on `.dz-cta`, the `:focus-visible` ring (2 px `--accent` + `--glow-sm --accent-glow`) and a valid drop target during a drag (cyan). Selected rows get a 2 px `--neon-cyan` left bar with no glow.
- **Row actions:** the `⋯` button stays in the DOM and keeps its roving tabindex, but `opacity:0` at rest. It shows on `:hover`, `:focus-within` and `[aria-selected=true]`. With `@media (hover:none)` it shows only on the selected row. Right-click, long press, the Menu key and Shift F10 keep working (`menuTriggerProps`). Drag handles follow the same rule.
- **Density:** one line per row (name + muted summary). Problem badges are text + symbol.
- **Themes:** everything is tokens, so both themes work. Check both in every acceptance screenshot.
- **Contrast** (computed from `tokens.css`):
  - `--text-muted` fails as text in both themes: about 2.7:1 dark and 3.9:1 light. Never use it for text in the builder.
  - `--neon-magenta` on `--surface-raised` (light) is about 3.7:1, which fails for normal text. Use it for borders and glow only.
  - `--neon-cyan` (about 7.8:1) and `--accent` (about 8:1) pass as text.

---

## 5. Accessibility

- **Landmarks:**
  - Bar: a `header` with no `role="banner"`. Today the Workshop and AppShell both claim banner. In focus mode the bar is the only header, so it can keep banner.
  - Rail: `nav "Workshop sections"`.
  - Section: `main` with `aria-labelledby` its `h2`.
  - Rules list: `nav "Rules"`.
  - Drawer: `aside "Details: {name}"` when docked, `role="dialog"` with `aria-modal` when overlaid.

  The skip links become "Skip to the section" and "Skip to details".
- **Switching sections:**
  - From a rail click or keyboard activation: focus moves to the section `h2` (`tabIndex=-1`), and the polite region announces "{Section}. {n} problems here." when there are problems.
  - From `select()` switching section: focus goes to the requested field, or the thing's row or card, as `focusRequest` does today.
  - `document.title` becomes "{Section} · {Game} · Workshop".
- **Drawer:**
  - It opens on selection without stealing focus when docked, and announces "Details for {name}. Press F6 to go there."
  - F6 / Shift F6 cycle bar → rail → section → drawer.
  - As an overlay it takes focus (its close button) and traps it.
  - Esc or [×] (`aria-label="Close details"`) closes it and returns focus to the selected thing's `[data-dz-focus]`, or the opener.
- **Shortcuts:**
  - Ctrl Shift 1–6 for the sections on every platform. Never Cmd: Cmd Shift 3/4/5 are macOS screenshots, and Alt 1–9 switch browser tabs on Windows and Linux.
  - Existing: Ctrl K, Ctrl Z / Shift Z / Y, Ctrl S, F8, F2, Ctrl D, Delete.
  - No single-key shortcuts.
  - "Keyboard shortcuts" in the More menu lists them all.
  - The `inRegion` check in `WorkshopPage` gains `.dz-rules-list, .dz-rules-main, .dz-drawer`.
- **Announcements:** keep the single polite region. Add section changes and drawer open. Toasts stay non-live, as today.
- **Targets:** keep `.dz-tap` 44 px. Under `(pointer:coarse)`, icon buttons, rail items, tabs and card headers are all ≥ 44×44.
- **Reduced motion:** the drawer slide and card expand use `320ms cubic-bezier(0.4,0,0.2,1)`, and hovers use `200ms ease`. All are 0 ms under `prefers-reduced-motion`. No idle pulse anywhere in the builder.

---

## 6. Build order

Each step ships alone, leaving the Workshop working. Screenshots are taken at 1366×768 and 390×844, in dark and light, on `example-checkers` and `example-brownout`.

1. **Calm visuals**
   - Files: `workshop.css`, `art/art.css`. Adds the builder-scoped button override, type scale, no uppercase, hover-revealed `⋯`, and drops the `Selected` tag text in `LeftRail.tsx`/`Inspector.tsx`.
   - Accept: the current layout with quiet buttons, only Play glowing, and 16 px body.
2. **Slim bar + focus mode**
   - Files: `WorkshopPage.tsx` (header JSX → new `WorkshopBar.tsx`), `packages/ui/src/components/AppShell.tsx` (new `focus?: boolean` prop that omits the site header), `App.tsx` (pass `focus` on `/designer/:id` only), `icons.tsx` (undo, redo, more, back).
   - Accept: ≤ 48 px of chrome, the chip in place of the banner, everything in More works.
   - Ping `architect` for the AppShell prop.
3. **Section shell**
   - Files: new `sections.ts` and `SectionRail.tsx`, `WorkshopPage.tsx` (routing, `select()` switches section, persistence, shortcuts).
   - Each section initially renders today's centre + inspector filtered, so nothing is lost yet.
   - Accept: the URL round-trips, problems jump across sections, and focus lands on `h2`.
4. **Drawer inspector**
   - Files: `WorkshopPage.tsx` (one drawer at every width; the bottom bar is removed), `workshop.css`.
   - Accept: the drawer opens on select, Esc closes it and focus returns.
5. **Board & pieces**
   - Files: `sections/BoardSection.tsx`, `LeftRail.tsx` (`kinds`, `groups` props), `TableCanvas.tsx` (toolbar slimmed; the Try button removed).
   - Accept: the whole 8×8 checkers board is visible at 1366.
6. **Rules**
   - Files: `sections/RulesSection.tsx`, `RulesList.tsx`, `RuleCard.tsx`, `useRovingList.ts`, `FlowStrip.tsx` (deleted).
   - Accept: brownout's Auction stage with one expanded card, drag-reordering a stage by keyboard, and an action dragged into a stage.
7. **Try it**
   - Files: `sections/TrySection.tsx`, `TryTable.tsx` (props for embedded mode), `VariantBar.tsx`.
   - Accept: a full-size test table, step back, "Why can't I…?", and the jump to Rules and back.
8. **Start, Look, Share**
   - Files: `sections/StartSection.tsx`, `StartChecklist.tsx`, `LookSection.tsx`, `ShareSection.tsx`, `WorkshopPage.tsx` (the `gameSections` fold block is removed; the starter dialog moves inline).
   - Accept: a blank game shows the starters, and the checklist links work.

**Parallel work:** steps 1 and 2 can run in parallel (CSS vs JSX + AppShell). After step 4, steps 5, 6, 7 and 8 each own new files and touch disjoint existing files. Each adds one `case` in the `WorkshopPage.tsx` section switch, so put that switch in `sections/index.tsx` with one stub file per section in step 3, which avoids collisions.

After step 8, run `ally` and `architect` (the closure gate).

---

## 7. Risks and later

- **`WorkshopPage.tsx` is 1,085 lines** and every step touches it. Extract the bar (step 2) and the section switch (step 3) early, or the parallel steps will collide.
- **Losing the "see everything" overview.** The Outline no longer shows all kinds at once. Mitigations: the palette still finds anything, each section's list has search, and problem counts appear on the rail. Watch for complaints.
- **The table preview is the game's own renderer** (`CustomView`), not an editing canvas. "Board & pieces" can select what the renderer tags (`data-dz-tk`). Pieces kept in decks and hidden places are reachable only from the Things list, which is why that list stays.
- **The global quiet-button override** may hit dialogs that rely on `.btn-primary` emphasis (conflict dialog, delete guard). Review every `Dialog` in step 1. Keep `.btn-danger` as is.
- **Deliberately later:**
  - inline (non-dialog) art library
  - a true free-form board editor
  - resizable drawer width
  - per-section undo filtering
  - onboarding tour
  - persisting the try session across reloads
