# UI plan: Custom games (generic renderer and game designer)

**Status:** ready to implement
**Date:** 2026-12-17
**Sources:** `docs/specs/engine-core-format.md` (sections 2, 3, 5, 6), `apps/frontend/src/engine/types.ts`
**Owners:** renderer = game UI (CSS Modules, `apps/frontend/src/games/custom/`); designer = platform chrome (global class names prefixed `dz-`, `apps/frontend/src/platform/designer/designer.css`)

Global rules for both screens: tokens only (no hex, no px colours), spacing from `--space-*`, radii from `--radius-*`, three fonts, no inline styles, hover transitions 200ms ease (`--dur-base`), panel animations 320ms (`--dur-slow` with `--ease-out`), tap targets at least 44px on touch, `position: relative; z-index: 1` on content wrappers, visible `:focus-visible` using the gold ring (`outline: 2px solid var(--accent); outline-offset: 2px`). Honour `prefers-reduced-motion` (the global rule already does; do not add JS animation).

Contrast warning (applies to both screens): `--text-muted` (#3d5a78) on `--surface-base` is about 2.9:1 and fails AA. Use `--text-primary` for any text a user must read (labels, hints, counts, metadata). `--text-muted` is for decorative separators and disabled states only. Verify any new pairing before committing.

---

## Screen 1: Generic game renderer

### 1.1 Module shape

- `apps/frontend/src/games/custom/index.tsx` exports `GameModule<CustomView>` with `gameId: 'custom'`, `Component: CustomGame`. Registered in `registry.ts`; `theme` omitted (platform default dark).
- The lobby must hide `gameId === 'custom'` from "New game" (see 2.1).
- Components (all in `components/`, styles in `styles.module.css`):

| Component | Responsibility |
|---|---|
| `CustomGame` | Root. Derives all view-models, owns selection state, renders the sections below in order |
| `GameHeader` | Name, phase label, status line, turn chip, prompt |
| `TableArea` | Shared zones |
| `ZoneView` | One zone: label, count, cards in its layout. Used by table, opponents and me |
| `CardFace` | One text card. Renders as `<button>` when `selectable`, otherwise `<div role="img">`-free plain element (see 1.6) |
| `CardBack` | Back + count for hidden zones |
| `OpponentPanel` | Name, team marker, shown vars, their zones |
| `MyArea` | My vars and my zones |
| `ActionBar` | Action buttons and the narrowed-choice buttons |
| `LogPanel` | Collapsible log |
| `GameOverPanel` | Winners and lobby link |
| `useActionPicker` (hook, `useActionPicker.ts`) | Pure derivation of selection state from `legalActions` (see 1.4). Unit-testable |

Dispatch: `dispatch({ type, params } satisfies CustomAction)`. No other API calls. The room page already shows the rejection toast; the renderer does not duplicate it.

### 1.2 Layout (mobile first, 375px baseline)

Single column, top to bottom:

```
GameHeader            (sticky below platform header? No - scrolls; turn chip stays in RoomPage's TurnIndicator)
TableArea             shared zones
OpponentPanel x N     compact cards
MyArea                my zones, hand fan at the bottom of the content
ActionBar             sticky to viewport bottom on < 700px
LogPanel              collapsed by default < 700px
GameOverPanel         replaces ActionBar when result != null
```

- Root: `.root { display:flex; flex-direction:column; gap: var(--space-4); padding: var(--space-3); padding-bottom: calc(var(--space-12) + var(--space-8)); }` (room for the sticky bar).
- `ActionBar` below 700px: `position: sticky; bottom: 0; background: var(--surface-overlay); border-top: 1px solid var(--edge-strong); padding: var(--space-3); z-index: 2;` buttons wrap, `flex: 1 1 calc(50% - var(--space-2))`, `min-height: 44px`.
- 700 to 1100px: two columns via grid. Left column (about 2fr): header, table, my area, action bar (not sticky). Right column (1fr): opponents stacked, then log (always open, `max-height: 40vh; overflow:auto`).
- Above 1100px: same as 700 to 1100, container `max-width: 1100px; margin: 0 auto`. Opponents in the right column wrap in a 1-column list; with 4 or more opponents use `grid-template-columns: repeat(2, 1fr)`.
- No horizontal page scroll at 375px. A `fan` or `row` with many cards scrolls horizontally inside its own container (`overflow-x: auto; scroll-snap-type: x proximity;` with `overscroll-behavior-x: contain`) and has `tabindex="0"` plus `role="group"` and `aria-label="{zone label}, {count} cards, scrollable"` so keyboard users can scroll it.

### 1.3 Header

- Row 1: game name (`--font-display`, `.95rem`, `--text-bright`) and phase label as a pill (`--font-mono`, `border: 1px solid var(--neon-cyan)`, cyan text).
- Row 2: `view.status` (`--font-mono`, `--text-primary`) when non-null. Globals with `show: true` render as inline `label: value` chips (`--font-mono`).
- Row 3, turn line: `Your turn` (gold, `--accent`, bold, with a small filled diamond glyph so it is not colour-only) when `me` is in `activePlayerIds`; otherwise `{Name}'s turn` for `currentPlayerId`; for `active: "all"` phases with others still to act, `Waiting for {n} player(s)`. After game over: `Game over`.
- Row 4: `prompt` (`--font-body`, italic not used; `--text-primary`) only shown when I am active.
- The header's text block is `aria-live="polite"` with `aria-atomic="true"` and holds only: phase label + turn line + prompt. Status and var chips are outside the live region (they change too often and would be noisy).

### 1.4 Interaction model (the core of this screen)

State: `selected: Array<{ param: string; value: Json }>` (ordered, at most the action's param count, 0 to 2), held in `CustomGame` with `useState`; reset to `[]` whenever `legalActions` identity/content changes (compare a joined key `type|JSON(params)`), on dispatch, and on Escape.

Derivation (`useActionPicker`):

1. `candidates` = `legalActions` filtered so that for every selected `{param, value}` pair, `action.params[param]` deep-equals `value`.
2. `selectableByCard`: a map `cardId -> true` for every card whose id (a string) equals the value of ANY param of ANY candidate action. Card ids are matched by string equality; non-card params (player ids, numbers, strings) never match a rendered card unless a card id happens to be a value, which is fine.
3. If the user clicks a selectable card, find the param name(s) under which that id occurs in candidates. If it occurs under exactly one param name, append `{param, value: id}`. If it occurs under several param names (rare), treat it as the first param in definition order (the order of keys in `params`).
4. After appending, recompute `candidates`. If exactly one candidate remains AND all of its params are fixed by selection, dispatch it immediately. Otherwise render the choice buttons (below). Never dispatch when more than one candidate remains.
5. A selected card gets the "selected" style; clicking it again, or the "Cancel" button, removes the last selection (undo one step). Escape clears all.

Action bar content, derived from `candidates`:

- **Bare actions**: candidates whose `params` is empty. One button each, label = `label`. Examples: "Draw", "Pass", "Order up".
- **Fully-determined by label**: candidates with params but with no card-bound param (none of its param values are rendered cards) are also shown as buttons, label = `label` plus `": " + paramLabels` joined by ", " (for example "Name trump: hearts"). These dispatch on click.
- **Card-bound actions** (some param value is a visible card id): these are not buttons until a card is picked. Before any selection they are represented solely by the highlighted cards. Show a hint line above the bar: `Choose a card to {label}` built from the distinct action labels (for example "Choose a card to Play").
- **After a card is picked and more than one candidate remains**: show a group heading `{action label}: {selected card label}` and one button per remaining candidate, label = remaining (unselected) params' `paramLabels` joined by " / " style entries (for example "clubs", "diamonds", "hearts", "spades"). Group buttons by action `type` (one `role="group"` with `aria-label="{action label} options"` per type) when more than one type remains. Buttons that differ only in a player param show the player name.
- A `Cancel` button (`btn-secondary btn-sm`, 44px tall on mobile) is shown whenever `selected.length > 0`.
- Button classes: reuse the global `.btn .btn-secondary` for choices. Decision: all action-bar buttons are `.btn-secondary` (cyan = interactive); `.btn-primary` (magenta) is used only for "Back to lobby" in the game-over panel.

Card state styling (`CardFace`, CSS Module):

- Base: `background: var(--surface-float); border: 1px solid var(--edge-strong); border-radius: var(--radius-md); font-family: var(--font-display); min-width: 56px; min-height: 80px; padding: var(--space-2);` label centred, wraps (`overflow-wrap: anywhere`), `.8rem`. Minimum 44px in both axes is satisfied.
- Palette colour is applied via `data-color` attribute selectors in the module, mapping to tokens: `red` -> `--status-error`, `dark` -> `--text-primary`, `blue` -> `--neon-cyan`, `green` -> `--status-success`, `gold` -> `--accent`, `plain` -> `--text-bright`. Colour is applied to the label text and a 3px top border. Because colour must not carry meaning alone, the label already contains the rank/suit text (cards are text-based), so nothing is lost for colour-blind users.
- Selectable: `border-color: var(--neon-cyan); box-shadow: var(--glow-sm) var(--neon-cyan); cursor: pointer;` hover lifts 2px (200ms ease). A small "ready" tick is not needed; selectable cards are real buttons and are the only ones in the tab order.
- Selected: `border-color: var(--accent); box-shadow: var(--glow-sm) var(--accent-glow); transform: translateY(calc(var(--space-2) * -1));` plus `aria-pressed="true"`.
- Not selectable while I am active and legal actions exist: `opacity: .7` (still readable; do not drop below this).
- Focus: gold focus ring (see global rules).

### 1.5 Zones

`ZoneView` renders a `<section aria-labelledby>` with a heading (`--font-mono`, `.7rem`, label plus count: "Deck (24)").

| Case | Rendering |
|---|---|
| `cards === null` (hidden to me) | `CardBack` stack: one back tile with `count` shown large; `aria-label="{label}: {count} cards, face down"`. Empty: dashed outline `Empty` |
| `visibility: 'top'` | Top card face (`cards[0]`) plus a count badge; `aria-label` includes "top card {label}, {count} cards" |
| `layout: 'pile'` | Stacked look: top card only visible, with a count badge and up to two offset ghost edges (pure CSS, `box-shadow`) when `count > 1`. Public pile with `cards` shows `cards[cards.length-1]` as the top |
| `layout: 'row'` | Flex row, `gap: var(--space-2)`, wraps on desktop, scrolls horizontally on mobile |
| `layout: 'fan'` | Overlapping row: `margin-left: calc(var(--space-6) * -1)` between cards, the focused/hovered/selected card pops forward (`z-index`) and is not clipped. Overlap is fixed at `calc(var(--space-3) * -1)` on 56px-wide cards, leaving 44px exposed per card (tap target met); the container scrolls horizontally when cards overflow |
| Empty visible zone | Dashed outline with "Empty" |

Table area: shared zones in definition order, in a flex-wrap row; piles side by side, rows/fans full width. `owner` zones belonging to opponents are never in the table area; they are in that opponent's panel.

Opponents (`OpponentPanel`): card with name, then a team marker, then `vars` as `label: value` pairs (`--font-mono`), then that player's zones. Hidden zones show a back plus count; public zones (for example "played") show the faces. The panel for the current player has a cyan border and the text "Taking turn" (not colour-only). Disconnected state is the platform's concern; not shown here.

Me (`MyArea`): heading "You" plus my name, my vars, my zones. My hand zone uses the zone's own layout (typically `fan`). My area is last before the action bar so the hand is nearest the thumbs.

### 1.6 Teams (seatParity)

- `PlayerView.team` is 0, 1 or null. When non-null, render a team marker next to each name: a shape plus a letter, never colour alone. Team 0 = "Team A" with a filled circle glyph; team 1 = "Team B" with a filled square glyph. The text "Team A"/"Team B" is always visible (small, `--font-mono`), with the accent colour as reinforcement only (team A `--neon-cyan`, team B `--neon-orange`).
- Teammates are paired visually: opponents are sorted so that players on my team appear first, and the opponent list is wrapped in two sub-groups with headings "Your team" and "Opposing team" when teams are in play (only when at least 2 players on the table have a team). A teammate panel gets a left border in the team colour in addition to the label.
- Screen readers: the panel heading reads "{Name}, Team A, your teammate".

### 1.7 Roles, names and announcements

- `CardFace` selectable: `<button type="button" aria-pressed={selected} aria-label="{card label}, {zone label}">`; extra suffix `, playable` is not added (a button in the tab order with a hint line is enough). Non-selectable cards are plain `<div>` text, not buttons and not focusable, so tabbing through a 10-card hand only stops on legal cards.
- Action buttons: visible text is the accessible name; add `aria-label` only when text is ambiguous (for example the choice buttons: `aria-label="{action label} {card label} as {choice}"`).
- Live regions (both `role="status"` / `aria-live="polite"`, one each, visually hidden via `.sr-only`):
  1. Turn region: the header block above.
  2. Event region: announces the newest log line(s) since the last render (diff by length; when the log is capped at 50 entries and its length does not grow, diff by last line) and "Selected {card}, choose an option" after a pick. Debounce to one announcement per animation frame; never announce my own opponent hand changes.
- Keyboard: Tab moves between legal cards, then action bar buttons, then log toggle. Enter/Space activates. Escape cancels a selection. No custom arrow-key roving (keep it simple and predictable).
- Not-your-turn: action bar hidden; a muted panel "Waiting for {name}..." (`--text-primary`). No-legal-action while it is my turn: panel "No moves available. The game will continue when others act." plus, for debugging, nothing else (do not expose engine internals).
- Game over: `GameOverPanel` replaces the bar, `role="status"`, heading "Game over", "Winner: {names}" or "Winners: a, b" (resolve ids through `players`; unknown id shows "Unknown player"), "Draw" when `winners` is empty, then a `.btn.btn-primary` link "Back to lobby" (`<Link to="/lobby">`). Focus moves to the panel heading (`tabIndex={-1}`) when `result` first becomes non-null.

### 1.8 Log

`LogPanel`: heading button "Game log ({n})" with `aria-expanded` and `aria-controls`; list is an `<ol>` of `--font-mono` `.72rem` lines, newest at the bottom, auto-scrolls to the bottom when already at the bottom. Collapsed by default below 700px, open by default above. The list itself is not a live region (the event region above handles announcements).

### 1.9 States to build

Loading/malformed view (`state` null or `engine !== 1`): "Loading game..." / "This game uses a newer engine version." Phase with no actions for me, spectator (not in `players`): no action bar, header shows "Watching". Rejected action: handled by the platform toast. Large hands (40+ cards in a public row): horizontal scroll, no virtualisation in v1.

---

## Screen 2: Game designer

Platform chrome inside `AppShell`; lazy-loaded routes `/designer` and `/designer/:id`. Global classes with prefix `dz-`, one file `designer.css`.

### 2.1 Entry points (small edits to lobby, owned by the platform)

- Lobby: a secondary link `Design a game` (`.btn .btn-secondary .btn-sm`, wired as `<Link to="/designer">`) in a row above "Join a room", replacing no content. Do not copy the admin link's inline styles.
- Lobby: new section "Custom games" placed after "New game": a catalogue (reuse `.game-catalogue` / `.game-card`) listing playable definitions (examples first with an "Example" pill, then mine) from `GET /api/designer/definitions` filtered to `isValid`. Each card has name, description, `{min}-{max} players`, a `Create room` `.btn-primary .btn-full` calling `POST /api/designer/definitions/{id}/play` then `navigate('/room/{roomId}')`; error 400 shows an inline `role="alert"` message with the first diagnostic. Invalid definitions (mine only) show "Needs fixes" and an `Edit` link instead of `Create room`.
- The lobby's `games` list must filter out `gameId === 'custom'` before rendering "New game" (the normal API still returns it). Empty state for the section: "No custom games yet. Design one."

### 2.2 `/designer` list

- Page header: "Game designer" (h1), `New game` `.btn-primary` opens a `dz-dialog` (bottom sheet below 700px using `.bottom-sheet`, centred modal above): radio group "Start from" with "Blank starter" (default) and each example ("Copy of Crazy Eights" and so on); optional name field; `Create` posts `POST /definitions { name, templateId }` and navigates to `/designer/{id}`.
- Two sections: "My games" and "Examples", each a list of `dz-def-card`s (reuse the `.game-card` look): name, description (2-line clamp), players, validity badge (`Valid` with check glyph / `Has errors` with cross glyph, text plus icon), updated date (`--font-mono`).
- Actions per card (44px targets, wrapping row): `Edit` (examples show `View`), `Play` (disabled with title text when invalid), and for mine `Delete` (`.btn-danger .btn-sm`). Examples also get `Make a copy`.
- Delete confirmation: dialog with focus trap, title "Delete {name}?", body "This cannot be undone. Rooms already started keep working.", buttons `Cancel` (default focus) and `Delete game`. On success announce "Deleted {name}" in a polite region and focus the list heading.
- Loading skeleton: three `dz-def-card` placeholders using `--surface-float`. Empty "My games": "You have not made a game yet." plus New game button. Network error: `.info-box.info-error` with Retry.

### 2.3 `/designer/:id` editor frame

Structure:

```
dz-editor-header   back link "All games", name (h1), dirty indicator, Save, Play now (menu on narrow)
dz-problems-bar    "3 problems" button (toggles problems panel)  [hidden when 0]
dz-tabs            Basics | Pieces | Rules | Look | Test | JSON
dz-tabpanel        content of the active tab
dz-problems-panel  list of diagnostics (right drawer >=1100px, bottom sheet below)
```

- Tabs: ARIA tabs pattern (`role="tablist"`, roving tabindex, Left/Right/Home/End, `aria-selected`, `aria-controls`); tab buttons are 44px tall; the list scrolls horizontally on mobile (`overflow-x:auto`, no wrap), selected tab has a gold underline and `aria-current`-equivalent via `aria-selected`. Tab state is in the URL hash (`#rules`) so reload and links work. A tab with errors shows a count badge (text "2", with `aria-label="2 problems"`).
- State lives in one `useDefinitionEditor(id)` hook: `{ definition, revision, dirty, diagnostics, save, setDefinition }`; tabs are controlled views of `definition`. Edits are immutable updates; dirty = JSON deep-differs from the last saved snapshot.
- Dirty indicator: header shows a gold dot plus the text "Unsaved changes" (both, not colour only); when clean: "Saved" in `--text-primary`. `beforeunload` and a router blocker warn on leaving when dirty. `Ctrl/Cmd+S` saves.
- Save: `PUT /definitions/{id} { content, revision }`. Button states: idle, `Saving...` (disabled), done (announce "Saved, revision N" politely). On success the returned `diagnostics` replace the current ones. Validation (`POST /validate`) is also called debounced 800ms after edits so diagnostics stay fresh without saving; the latest response wins (ignore out-of-order responses with a request counter). Saving is allowed with errors (a work-in-progress game is valid to store; `Play` is not).
- **409 conflict**: dialog "This game changed elsewhere" with three buttons: `Reload latest` (discards my edits after a second confirm line), `Keep my version` (refetch only the revision and re-save on top, replacing the other change), `Download my JSON` (saves the local content as a file so nothing is lost). Default focus on `Download my JSON`. The dialog is `role="alertdialog"`.
- **Read-only (examples)**: a banner at the top of the editor: "This is an example. Make a copy to edit it." with a `Make a copy` `.btn-primary` (posts `templateId`, navigates to the copy). All inputs are `disabled` or `readOnly`, block and text editors are read-only (Blockly `readOnly: true`), Save is hidden, and `Play now` stays available. Non-owner non-example games cannot be reached (API 403 -> redirect to list with a message).
- Diagnostics: `dz-field` wraps every input with `id`, label, hint, and an error slot. The editor builds a `Map<path, Diagnostic[]>`; a field registers its path (for example `meta.minPlayers`, `actions[2].effect`, `phases[0].onEnter`); diagnostics whose path starts with a field's path but is longer (for example `actions[2].effect` inside the effect slot) are shown on the nearest registered ancestor. Display: error text under the field with an icon glyph and `role="alert"` only on first appearance (avoid re-announcing), `aria-invalid="true"` and `aria-describedby` on the control, red `--status-error` border for errors, `--status-warning` for warnings; the message always carries a prefix word "Error:" or "Warning:" so colour is not the only signal. The text editor additionally underlines `line`/`column` positions when provided.
- Problems panel: a list sorted by severity then path; each row is a button "Error in actions[2].effect: message" that switches to the right tab, expands the right section and focuses the field (`document.getElementById` of the field id derived from the path; fallback to the section heading). Paths map to tabs by prefix: `meta` -> Basics; `components`, `zones`, `vars` -> Pieces; `functions`, `setup`, `phases`, `actions` -> Rules; `view` -> Look.

### 2.4 Tabs content

All lists use the same `dz-list` pattern: an ordered list of `dz-item` disclosure sections (`<details>`-like using a button with `aria-expanded`), each with a header (id/name, short summary, `Move up`, `Move down`, `Remove` icon buttons with `aria-label`s such as "Move action playCard up") and a body. `Add {thing}` is a `.btn-secondary .btn-sm` at the end of each list. Remove of a non-empty item asks a one-line inline confirmation ("Remove? Yes / No"), not a dialog. Ids are slug-checked live (`[a-z][A-Za-z0-9]*`) and show the validator's collision errors from the shared namespace.

**Basics**: name (text), description (textarea), min players and max players (number inputs, 1 to 8, with min <= max validation), teams (radio: "No teams" / "Teams by seat (seats 1 and 3 vs 2 and 4)"). Read-only summary card: "Players {min}-{max}".

**Pieces** (three collapsible sections, each with its own `Add`):
- *Component sets*: per set: id, starting zone (select, shared zones only), copies (number, default 1), constant properties (key/value rows), and a **product editor**: rows of `property name` + comma-separated chip values (typing a value and pressing Enter or comma adds a chip; chips have a remove button with `aria-label="Remove {value}"`; numbers and `true`/`false` are detected). A live count line below: "4 suits x 13 ranks = 52 components" (`--font-mono`), computed as product of value counts times copies; a total across sets with a warning at over 2,000 ("Over the 2,000 component limit") shown with the field's diagnostic. Preview: first 6 generated property combos as small text tags.
- *Zones*: per zone: id, label, scope (shared/player segmented control), visibility (select with plain-language options: "Everyone sees all cards", "Only the owner", "Nobody (face down)", "Only the top card"; "Only the owner" disabled for shared scope), layout (pile/row/fan segmented control with a tiny icon and text).
- *Variables*: per variable: id, label, scope (global/player), initial value (text/number/bool control chosen by a type select), "Show to players" checkbox.

**Rules**:
- *Functions*: id, parameter chips, body slot (expression).
- *Setup*: one script slot.
- *Phases*: per phase: id, label, active (select: "Current player" / "Everyone at once"), prompt, `onEnter` script slot, and the allowed actions as a checkbox list of all actions (names from the actions list).
- *Actions*: per action: id, label, up to two parameters (name, label, `from` expression slot; the add button is disabled at two), requirements (list of `when` expression slot + message text input), and the `effect` script slot. Parameter names are shown as `Available names` chips above the effect and requirement slots (click to insert at the cursor in text mode).

**Look**: card label expression slot (with `card` bound), card colour expression slot (hint: "Return one of red, dark, blue, green, gold, plain" plus a row of the six palette swatches, each with the colour name as text), status line expression slot. Decision: no live card preview in v1 (no endpoint evaluates an expression); the tab is three slots plus the swatch legend.

**Test**:
- Validate section: `Validate` button (`POST /validate`), result "No problems" (success glyph) or the diagnostics list (same component as the problems panel).
- Simulate section: `Players` (number, bounded by meta min/max) and `Games` (number 1 to 200, default 20) inputs, `Run simulation` (`POST /simulate`; spinner text "Running..." with `aria-busy`; cancel by unmount only; a 10-second server cap is mentioned in the hint). Results as a definition list in `--font-mono`: Completed, Dead ends, Limit hits, Average actions, Draws, Wins by seat (a small table: "Seat 1: 8", with a text bar made of CSS widths from a data attribute? No inline styles allowed, so use `<progress>`-style elements: one `<meter min=0 max=games value=n>` per seat with a text value next to it). Each non-zero failure metric (dead ends, limit hits, rule errors) is shown with a warning glyph and word. Rule errors list the distinct messages. A collapsible "Sample game log" `<ol>` of the first game.
- `Play now`: `POST /definitions/{id}/play`; on 400 show the diagnostics inline and switch to the problems panel; on success `navigate('/room/{roomId}')`. If the editor is dirty it first saves, then plays (button label "Save and play now").

**JSON**: full-width monospaced `<textarea>` (`--font-mono`, `spellcheck=false`, `wrap=off`) with the pretty-printed definition. It is committed to the editor state on blur or via an `Apply changes` button; invalid JSON shows a parse error (message, line) and does not change state. Warning hint: "Advanced. Applying replaces everything you changed in the other tabs". Plus `Copy JSON` and `Download` buttons.

### 2.5 Rule slots: block or text (the key design)

Component `RuleSlot` with props `{ path, kind: 'expr' | 'script', value, onChange, context, readOnly }`.

Three display modes, one per slot, remembered per user in `localStorage` (`meepliton.designer.mode`, default text on narrow, see 2.6):

1. **Collapsed preview** (default for every slot): a read-only `<pre class="dz-slot-preview">` showing the formatted text (via `/format`, cached per node JSON string) truncated to 3 lines with a fade; the whole preview is a single `<button aria-expanded="false" aria-label="Edit {slot label}">`. Empty slot shows "Not set. Edit". Diagnostics for this path show beneath it, and the border is error-coloured.
2. **Text editor** (expanded): `<textarea>` with `--font-mono`, auto-height, `aria-label="{slot label} (text)"`. Edits are debounced 500ms and sent to `/parse`; on success the AST is stored in the definition (the slot always stores AST in the definition, never raw text, except while there are parse errors: the last good AST is kept and the textarea content stays local until valid). Parse diagnostics (`line`, `column`) appear under the textarea.
3. **Block editor** (expanded): Blockly workspace (see 2.7), 280px tall on desktop (resizable with a drag handle, keyboard `Alt+Up/Down` resizes), max 60vh on landscape phones. Changes serialise workspace to AST immediately (mechanical mapping in the spec's table) and update the definition.

Expanded slot header: segmented control `Blocks | Text` (`role="radiogroup"`, 44px targets), `Close` button (returns to preview), and a "?" help line listing available names. Switching mode converts via `/parse` or `/format` (blocks <-> AST <-> text); if conversion fails, stay in the current mode and show the diagnostic. Only one slot is expanded at a time per tab (opening another collapses the previous, which is flushed first). This keeps at most one Blockly workspace alive; Blockly and its CSS are loaded with dynamic `import()` on first expansion in block mode (separate chunk). Workspace is disposed on collapse.

Round-trip rule: the text view is canonical for display; the AST stores `id`s so block positions are not preserved across mode switches (workspace layout is auto-arranged top-down on load). Notes (`note`) are shown as block comments and as `// note` in text.

### 2.6 Narrow screens

- Below 700px: slots default to **Text** and the `Blocks` option is shown but enabled only when `window.matchMedia('(min-width: 700px) and (min-height: 420px)')` matches (that is landscape phones and tablets and desktop). When disabled it has the helper text "Blocks need a wider screen. Rotate your phone or use a tablet or computer."; the text editor is fully functional, so phone users can still design everything.
- The saved mode preference is ignored below 700px width (text enforced), so rotating does not surprise users mid-edit; on landscape/wide they may choose Blocks.
- Tabs scroll horizontally; the editor header collapses: `Save` stays visible, `Play now` moves into a `More` menu button; problems panel is a bottom sheet (`.bottom-sheet`). Forms are single column; key/value and chip rows wrap. All tap targets are at least 44px.
- At 700 to 1100px: two-column forms where sensible (Basics fields, zone fields); Blockly gets the full tab width. At 1100px and above: container `max-width: 1100px`; problems panel becomes a persistent right column (320px) instead of a sheet.
- The mobile text view includes a lightweight "Insert" `<select>`-style menu (button "Insert...") that lists catalog functions/commands and names by category and inserts template text at the cursor (`count(list)`, `move(component, zone)`), so non-coders on phones are not typing from memory.

### 2.7 Block toolbox and Blockly theme

Toolbox (category flyout, built from `GET /catalog` plus the live definition; rebuilt when variables/zones/functions/parameters change):

| Category | Contents |
|---|---|
| Values | number, text, true/false, null, `list`, built-ins (`me`, `current`, `players`, `phase`), `get` property block |
| Logic | `binary` with `== != && \|\|`, `unary !`, `cond` (if/then/else expression) |
| Math | `binary` with `+ - * / %` and `< <= > >=`, `unary -`, catalog functions in "Math and text" |
| Lists | catalog functions in Lists |
| Queries | catalog functions in Queries (blocks include the lambda variable field and body input) |
| Zones | catalog functions in Zones |
| Players | catalog functions in Players |
| Statements | `var`, `assign`, `if` (with else), `foreach` |
| Commands | catalog commands (move, shuffle, goto, log, endGame, ...), grouped by catalog `category` as sub-headings |
| This game | dynamic: one `ref` block per global/player variable and per shared zone (plus a `get` on `me` for player zones), one `call` block per user function, and the current context's parameters (the action's parameter names and the lambda/loop variables in scope are provided as `ref` blocks) |

Context-sensitivity: `random` is hidden from toolbox where the validator forbids it (`require`, `from`, `view`, functions). `Commands` and `Statements` appear only for script slots; expression slots show only expression categories. Slot type defines the root: expression slot -> a single output block connected to a fixed root block "result" (a non-deletable `input_value` anchor block), script slot -> a statement stack under a "do" root. Disconnected blocks produce a "stray blocks" warning (a diagnostic with the slot path) and are ignored on serialisation.

Colours and theming: register a Blockly theme `meepliton` built from tokens read at runtime with `getComputedStyle(document.documentElement).getPropertyValue('--token')` (so dark and `[data-theme="light"]` both work; rebuild and `workspace.setTheme()` when the theme attribute changes via a `MutationObserver`). Category colours (block `colour`): Values `--accent`, Logic `--neon-magenta`, Math `--neon-cyan`, Lists/Queries `--status-success`, Zones `--neon-orange`, Players `--status-info`, Statements `--edge-strong`-lighter via `--text-primary`, Commands `--neon-magenta`, This game `--accent`. Because Blockly needs concrete colour strings, resolve tokens in JS and mix with `color-mix`-equivalent by setting `colourSecondary/Tertiary` via a small helper using a canvas-free lightness shift (no hex literals in source: all base colours come from tokens). Workspace: background `--surface-float`, grid `--edge-subtle`, toolbox and flyout `--surface-overlay`, text on blocks `--surface-base` (dark ink on neon fills, contrast checked at 4.5:1 for each category colour in both themes; the plan's rule: if a token fails, lighten the fill, never the text). Fonts: `--font-mono` for block text. Selected block outline `--accent`; cursor/focus outline gold 2px. The Blockly stylesheet overrides live in `blockly-theme.css` (global, scoped under `.dz-blockly`).

### 2.8 Accessibility of the designer

- The **Text** mode is the accessible equivalent of Blocks and is first-class: whenever Blockly is shown, the slot header always contains the visible `Text` option, and an `sr-only` sentence at the start of the workspace container states "The block editor has limited screen reader support. Use the Text option for an accessible editor." with a skip button "Switch to text editor" placed before the workspace in tab order. If the user's `prefers-reduced-motion` or a screen-reader hint cannot be detected (it cannot), do not auto-switch; the guidance is permanent.
- Blockly keyboard navigation plugin (`@blockly/keyboard-navigation`) is enabled so keyboard users can still operate blocks; the workspace container has `role="application"` and `aria-label="Block editor for {slot label}"`; Escape moves focus back to the slot header.
- Problems panel items, tabs, dialogs (focus trap, Escape closes, focus returns to the trigger), chips, and icon buttons all have accessible names. Icon-only buttons always have `aria-label`.
- Announcements (polite live region at the editor root): "Saved", "Save failed", "Validation found N problems" (debounced, only when the count changes), "Switched to text editor", simulation results summary ("20 games: 20 completed, 0 problems").
- Status and severity always use text plus glyph, not colour alone.

---

## Implementation checklists

### Renderer (frontend developer A)

1. Add `games/custom/` skeleton, `index.tsx`, registry entry; hide `custom` in the lobby list (coordinate with designer dev, one-line filter).
2. `useActionPicker` hook with unit tests (narrowing, immediate dispatch, ambiguous card in two params, reset on legalActions change).
3. `CardFace`, `CardBack`, `ZoneView` with all layout/visibility cases; `styles.module.css` with palette tokens.
4. `GameHeader` plus live regions.
5. `OpponentPanel` and team markers/grouping; `MyArea`.
6. `ActionBar` with bare actions, card-bound hint, narrowed choice buttons, Cancel, grouping by type.
7. Not-your-turn, no-moves, spectator and loading states.
8. `LogPanel` (collapsible) and `GameOverPanel` with lobby link and focus handling.
9. Responsive pass at 375, 768, 1280; sticky action bar; horizontal scroll behaviour.
10. Keyboard and screen-reader pass; contrast check of every palette colour on `--surface-float`.
11. Manual test against the example games (Crazy Eights, a trick-taking example) with two test users.

### Designer (frontend developer B)

1. Routes, lazy loading, `designer/` skeleton; API client (`api.ts`) with typed calls from `engine/types.ts`; `useDefinitionEditor` hook (state, dirty, save, 409, debounced validate).
2. `/designer` list page, New game dialog, delete confirmation, empty/loading/error states; lobby entry point and "Custom games" section.
3. Editor frame: header, tabs (ARIA), dirty indicator, read-only mode with "Make a copy", beforeunload/router guard, Ctrl+S.
4. `dz-field` with diagnostics wiring (`path` map) and problems panel (drawer/sheet) with jump-to-field.
5. Basics and Look tabs (simple forms).
6. Pieces tab: product chip editor with live count, zones, variables.
7. Rules tab: lists for functions, phases, actions; parameters and requirements.
8. `RuleSlot` text mode and collapsed preview (`/parse`, `/format`, caching, debounce) - rules tab fully usable at this point, including phones.
9. Test tab (validate, simulate, `<meter>` results, Play now) and JSON tab.
10. Blockly: lazy-loaded wrapper, catalog-driven block definitions, mechanical AST <-> workspace serialisers (round-trip tests against the spec mapping), toolbox with "This game" category, theme from tokens (dark and light), narrow-screen gating, keyboard plugin, accessibility notice.
11. Responsive and accessibility pass; contrast check of Blockly category colours in both themes.

---

## Risks

1. **Blockly bundle size and CSS conflicts** (about 700 KB): keep it in a dynamic chunk, scope overrides under `.dz-blockly`. If the keyboard-navigation plugin proves unstable, ship without it; the Text mode remains the accessible path.
2. **Block <-> AST fidelity**: unsupported shapes (a string slot holding text, lambda bodies, `list` with variable arity) can break round-trips. Mitigation: always normalise through `/parse` before loading blocks, and unit-test each row of the mapping table.
3. **Card-bound action detection** relies on card ids appearing in `params`. Actions whose parameter is a card id inside a zone I cannot see (not in my rendered cards) will be treated as bare buttons with `paramLabels`; confirm with the engine owner that `paramLabels` is always populated.
4. **Large legal-action sets** (up to 500 per player): choice buttons could overflow. Cap displayed choices at 24 per group with "Show all" disclosure.
5. **Concurrent edits** (409 flow) loses work if the user chooses Reload; the "Download my JSON" default focus is the mitigation.
6. **Contrast**: `--text-muted` fails AA on dark surfaces; palette colours on `--surface-float` and Blockly category fills must be measured, not assumed.
7. **Validation volume**: debounced `/validate` on every edit may overload the API for large definitions; keep debounce at 800ms and drop stale responses.
8. **Look tab has no live card preview** in v1 (no endpoint evaluates an expression). Flag for the engine owner if a `/preview` endpoint is desired later.
