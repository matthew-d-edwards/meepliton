# Architect and security review: looks, layout and MCP

Scope: `ad8e69f..ef978d9`. Read-only review. Paths: `studio/` is `apps/frontend/src/platform/designer/studio/`, `custom/` is `apps/frontend/src/games/custom/`, `Engine/` is `src/Meepliton.Engine/`, `Api/` is `src/Meepliton.Api/Services/`.

**Verdict: not ready to merge.** One account can stall the server with `validate_game`, and the new automatic log tells every player a secret choice. The look model also breaks games when a place, a word, a row or a picture changes. I found no route from a game definition to code execution, and none to CSS, HTML or remote-URL injection.

Evidence: **[ran]** I ran it (scratch programs outside the repo, against the built engine/API and the bundled model); **[read]** found by reading only.

Checks run: vitest on `studio` and `custom`, 668 passed; `dotnet test` on the picture, guide, looks/log, trees and face tests, 41 passed.

## Must fix

### Security

1. **`validate_game` can starve the whole server.** [ran]
   - Where: `Api/Mcp/McpTools.cs:330` calls `EditorReader.Report` (`EditorReader.cs:18`) synchronously on the request thread. It has no concurrency gate and no daily budget. `simulate_games` and `preview_actions` have both a gate and a budget.
   - Scenario: one user sends the 60 calls a minute they are allowed, all at once, each with a definition near the size cap. On 4 cores the batch took 10.4 s, and other work queued on the thread pool waited 10.2 s. Moves and SignalR messages in every room wait the same way. A smaller container is worse.
   - The per-call limits do work: a new engine for each call, and hostile 250 KB games were cut at the 128 MB allocation limit in about 0.3 to 0.5 s once warm. The gap is the number of calls at once.
   - Fix: run it behind a gate of 1 or 2 with `WaitAsync(0)` that answers `busy`, as `TryOutService` does. Give `validate_game` units in the budget table. Lower the time limit to about 2 s.

2. **The automatic log publishes a secret choice.** [ran]
   - Where: `Engine/Runtime/Undo.cs:131-157` (`Say`), called from `GameRunner.cs:85`. It leaves out hidden pieces, numbers and `text` inputs, but writes any other string a `pick` holds: a word from a list, or a player.
   - Scenario: turns are taken one at a time and "Choose" sets `me.secret`, which only its owner sees. Bob's view has no value for Ann, but his log reads `Ann: Choose rock`. "Mark a player" into an owner-only value gives `Ann: Mark Bob`. Only phases where everyone chooses at once are protected.
   - Format 41.4 says a typed word is not written, but does not say that a picked word or player is.
   - Fix: write only pieces, places and links that everyone can see, and leave out words and players. If a designer wants those, the rule writes its own log line. Update 41.4 and add this case to `LooksAndLogTests`.

3. **Renaming a picture in Studio lets `delete_picture` destroy one that is in use.** [read]
   - Where: `studio/Looks.tsx:120` renames only in the definition. The stored row keeps its old name; `RenameAssetAsync` has one caller, the MCP tool. `McpTools.Pictures.cs` (`ListPictures`, `PictureAsync`) looks pictures up by the stored name.
   - Scenario: rename `back` to `rear` in Studio. `list_pictures` still says `back`, with `usedIn: []`. The assistant deletes `back` as unused; the row goes and every card back is broken. `delete_picture rear` answers "no picture of that name". Uploading a new `back` in Studio is refused, because the row still has the name.
   - Fix: one source for the name. Join on the asset **id** in the definition's `assets` list and stop using the stored name for anything but the upload default.

4. **Some uses of a picture are not counted.** [ran for Studio, read for MCP]
   - Where: `Api/Mcp/PictureRefs.cs:18` never visits `table`. `studio/model/looks.ts:27` (`eachPicture`) visits neither `table.widgets[].image` nor `style.icons`.
   - Scenario: a game has a `picture` widget showing `mat`. `delete_picture mat` succeeds and the bytes are gone. In Studio, `mat` used as an icon also shows no uses and is deleted.
   - Fix: add both places to both walkers, with one shared fixture that names a picture in every place the format allows.

### Correctness

5. **`AsTrees` rewrites game data that happens to be called `when`.** [ran]
   - Where: `Engine/GameEngine.cs:416-427` (`Whens`) turns any string under any key `when`, except inside `builder`, into a rule tree. Every MCP save goes through it (`McpTools.cs:455`).
   - Scenario: a timeline game has the card property `when: "dawn"`. After any `patch_game`, even an unrelated one, the card holds `{"op":"ref","name":"dawn"}` and the game fails with "Values must be text, whole numbers or true/false". `style.icons.when` breaks the same way.
   - Fix: convert `when` only where format 16.2 allows it, through the loader's own slots, not by walking for a key name.

6. **Deleting a place that has a look makes the game invalid.** [ran]
   - Where: `studio/model/objects.ts:948` (`remove`, case `place`) leaves `style.zones[id]` or `style.boards[id]`, and every `table.widgets` entry with `of: id`.
   - Scenario: put Pile in a tray, then delete Pile. The delete is allowed; the game then fails with "There is no zone 'pile'" and cannot be played. No Studio control can clear it, because the place's panel is gone. With an arranged table, an empty hole also stays in the grid.
   - Fix: remove the style entry and the widgets in the same step.

7. **Faces lose or swap their pictures when values or rows change.** [ran]
   - Rename a word: `renameValue` (`objects.ts:865`) does not touch `look.shows[].colours` / `pictures` or `spaces.picture.pictures`. Renaming Moss to Fern changed its chosen colour `#222222` to the default `#c23b33`.
   - Delete a row: "Its own picture" is stored by row number (`looks.ts:234`), and `setRows` (`objects.ts:437`) does not move it. Rows Ant, Bee, Cat with one picture each: after deleting Ant, Bee shows the ant and Cat shows the bee. Pasting or reordering rows has the same cause.
   - A word added through MCP: `adopt.ts:29` (`columnsOf`) only adds missing columns. A new `green` card leaves the column's words at red, blue. The first edit in Studio rewrites the face without green, and that card loses its colour.
   - Fix: make values in a look a target of `renameValue` / `removeValue`; key row pictures by the item's id; merge new words into an existing list column.

8. **An upload throws away edits made while it runs.** [read]
   - Where: `studio/Looks.tsx:80, 95, 136`. Each waits for the server and then commits a whole definition built from the `def` it started with.
   - Scenario: add ten pictures, and while they upload rename a property. When the upload ends, the rename disappears with no message.
   - Fix: apply the change to the current definition when the answer arrives (`commit` takes a function of the latest `def`).

9. **Arranging the table freezes it at the smallest player count.** [ran for the model]
   - Where: `studio/TryIt.tsx:33` starts at `minPlayers`. `custom/widgets/derive.ts:112, 125` leaves out the `players` widget when nobody else is seated. `studio/model/table.ts:20` (`arranged`) then stores exactly what was drawn.
   - Scenario: a game for 1 to 4. Open Table and move the log. The stored widgets are `actions, me, hand, log`. With four players nobody sees the others' scores or places, and the bar offers nothing to put them back; only Automatic does, which discards the arrangement. For 2 to 4 players the seats box keeps the height worked out for one opponent.
   - Fix: while arranging, use `maxPlayers`, and always store a `players` widget when `maxPlayers > 1`.

## Should fix

**Security and server**

10. **The API can be deployed with an old editor reader.** `bundle.test.ts` compares the bytes, but it runs only in the `frontend` job. The `backend` job in `.github/workflows/deploy.yml` builds and deploys without waiting for it. `esbuild` is also only a transitive dependency, so a lockfile update can change the output. Fix: `needs: frontend`, and pin `esbuild` in `devDependencies`. The bundle did match its source today. [ran]
11. **GIF gets past the pixel limit in the Studio upload.** `Api/Designer/ImageHeader.cs:29` reads only the logical screen size, and a frame inside may be larger. Frame count is not limited for GIF, animated WebP or animated PNG. MCP refuses GIF, but not the other two. Fix: refuse GIF and animated files. [read]
12. **Photos keep their location data.** Files are stored and served as sent, so a phone photo used as a card shows its GPS position to everyone at the table. Fix: strip EXIF/XMP, or re-encode in the browser before sending. [read]
13. **`upload_picture` does the work before it takes the budget.** `McpTools.Pictures.cs:51` writes up to 3 MB, and `SaveAsync` reserves the unit after that. With the budget used up, each call still inserts and deletes 3 MB. Fix: reserve first. [read]
14. **Deleting a picture breaks rooms in play.** Rooms keep their own copy of the definition, with the picture's id. `delete_game` refuses while rooms are open for this reason; `delete_picture` and Studio's delete do not check. [read]
15. **Studio's delete cannot be undone.** `studio/Looks.tsx:146` deletes the bytes at once, before the save has succeeded. Undo brings back an entry whose file is gone. Fix: delete unused bytes later, on the server. [read]
16. **The game list now loads every listed game in full.** `Api/Designer/DefinitionService.cs` (`ListAsync`, `covers`) reads each definition's content, up to 256 KB each, to find one cover id. The lobby uses this list, so 200 public games can mean tens of MB per visit. Fix: keep the cover id in a column, written by `ApplyContent`. [read]
17. **Rules sent as text can be stored over the size limit.** The 256 KB check is on the text; the trees are about 2 to 3 times larger for the examples. A 114 KB draft became 536 KB. [ran] It is saved as invalid, and `patch_game` then refuses every patch whose result is still over 256 KB. Fix: check again after `AsTrees`, before saving.
18. **A long "only when" gives "Something went wrong on our side".** `GameEngine.cs:413-414` parses with the default depth of 64. A condition with 70 joined parts validates, but `AsTrees` throws. [ran] Fix: use the engine's depth limit and return a problem that names the rule.
19. **A piece kind with the id `constructor` stops Studio opening the game.** `adopt.ts:165` looks ids up in a plain object. The engine accepts the id, Studio throws while rendering, and `validate_game` answers "Could not check". [ran] It cannot reach other users' data. Fix: look up own keys only (`Object.hasOwn`) or use a `Map`.

**Contract**

20. `PictureFit` in `apps/frontend/src/engine/types.ts:650` allows `tile` for places; the engine makes that an error (`DefinitionLoader.Style.cs`, `Fits`).
21. Comments in `DefinitionLoader.cs:549`, `GameModel.cs:230` and `CardAppearance.cs:18` cite section 35.1; the section is 40.1. `GameModel.cs:63` lists a space shape `none` that is not accepted.
22. The other §40, §41 and layout fields I compared (shows, shapes, theme words, area, frame, title, display, max, name, cover) agree between engine, TypeScript and spec.

**Drift and duplication**

23. **Two layout systems.** Section 18 `areas` / `group` / `phone` / `playerPanel` still work beside `table.widgets`: `custom/tableLayout.ts` (164 lines), `caseB` in `derive.ts:148` (about 80), and engine loading, normalizing and checks. Only 6 example games use `areas`. Nothing is deployed, so convert those and delete it.
24. **Several ways to say what a piece looks like.** `view.card` has `label`, `color`, `image`, `face`, `parts`, `mark`, `outline`, `aspect` and now `shows`. Format 40.1 itself says `face: "art"` with `image` equals one `shows` entry. Keep `label` and `detail` as words, and `shows` as the drawing.
25. **Looks are stored twice.** `builder.studio.kinds[].look` / `.spaces` and `view.card` / `boards[].view`. `adopt.ts` can already read the first from the second, and `DropStaleNotes` exists only to manage the copy. Items 3, 6 and 7 come from the same kind of split.
26. **Small copies.** Pip layouts in `Shows.tsx:14` and `VarValue.tsx`; the colour-word set three times (`Shows.tsx`, twice in `BoardView.tsx`); fonts and patterns listed in the engine, `theme.ts` and `looks.ts`; picture walkers in C# and TypeScript (item 4).
27. `studio/dressed.ts` (222 lines) is data for the pinned games, used only by tests and tools, but sits beside the product code. No product file has a per-game branch that I found.

**Left from review 3 (its items 12 to 16)**

| Item | State |
|---|---|
| 12. Growth brings back removed cells | **Remains**: `Engine/Model/BoardEdits.cs:57`; spec 39.2 still does not say |
| 13. Growth stops silently at 400 | **Remains**: the spec now says "silently", but `gamecheck` reports nothing |
| 14. Any property called `turned` is taken as the turn count | **Remains**: `studio/model/objects.ts:578` |
| 15. Refusal reasons are decided on the full state | **Remains**: no warning in `model/problems.ts` |
| 16. A hidden growing board shows where its pieces are | **Remains**: neither the option's words nor the counts changed |

## What I checked and found sound

- **Script engine:** only the bundled file is run. The game reaches it as a string for `JSON.parse`, never as code. Each call has its own engine, so nothing carries over to the next. A timeout or limit gives "Could not check", not a failure.
- **Looks:** colours must be hex or a known word, fonts and patterns are fixed lists, and picture ids are checked and encoded. No path puts designer text into CSS, HTML or a remote address.
- **Pictures served:** type comes from the bytes, SVG and HTML are refused, and the answer carries `nosniff`, a sandbox policy, `private, no-cache` and an access check on every request, including the 304. Every picture tool uses `DefinitionAccess`.
- **Quota:** the owner and game locks hold within one process only; the code says so. A second replica needs a database lock.
- **Requests:** the body cap is about 4 MB, applied after authentication and the rate limit. All four picture tools are audited by name, without content.
- **Tokens:** the secret is sent once in the create answer, and the page drops it when closed. I found no logging of it.
- **Rule text:** 19 expressions with nested precedence, negatives and quoted strings came back identical; all 19 example games convert without change (existing test).

## Reduction plan

Studio is about 8,170 lines of non-test TypeScript, including `dressed.ts` and `writer.ts`. Savings are estimates from reading.

| # | Step | Saves |
|---|---|---|
| 1 | Move `writer.ts` and `dressed.ts` to a test folder (accounting only) | 379 |
| 2 | One resolver for "what is this expression" in `words.ts` (review 3, step 2) | 150 |
| 3 | One look store: read faces and spaces from the engine's fields; delete the `look` / `spaces` notes and `DropStaleNotes` | 120, and 15 in C# |
| 4 | One list of "everything that names X" for places, words, rows and pictures, used by `uses`, `remove`, `renameValue` and `eachPicture`; fixes items 4, 6 and 7 | 90 |
| 5 | One ask command and one row in `Asks.tsx` (review 3, step 3) | 230 |
| 6 | One slot function in `reach.ts` (review 3, step 4) | 280 |
| 7 | Properties in one shape; places and boards in one path (review 3, steps 5 and 7) | 210 |
| 8 | `Looks.tsx`: one "value, then control" row for pictures and colours; one picture control | 80 |
| 9 | Remove painted steps, named events and `addSides` (review 3, steps 8 to 10; needs the owner's yes) | 360 |
| | **Studio total** | **about 1,900, giving about 6,270** |
| 10 | Outside Studio: delete section 18 layout (item 23) | 250 in the frontend, plus engine code |
| 11 | Outside Studio: merge the `view.card` drawing keys into `shows` (item 24) | about 150 in `Cards.tsx` and the engine |

Do step 4 first: it fixes three Must-fix items. Do step 3 only after it, because the automatic matching of pictures by name depends on the notes today.

## Test gaps

1. **Many validations at once**, with another request that must still answer quickly.
2. **Hidden choices in the log:** a picked word, player and place set into an owner-only value, checked from another seat's view.
3. **Delete, rename and reorder with a look set:** for each pinned game, change every place, word, row and picture; each allowed result must validate and keep the right picture on the right piece.
4. **A picture named everywhere the format allows**, run through both walkers.
5. **Studio and MCP in turn on one game:** rename in one, list and delete in the other; add a word in one, edit a face in the other.
6. **`AsTrees` on data:** properties and icon words called `when`, `if` and `do`; a condition near the depth limit; a result over 256 KB.
7. **Arranging at the lowest count, then playing at the highest.**
8. **An edit made while an upload is running.**
9. **An animated picture, and a GIF whose frame is larger than its screen.**

## Unverified

- No browser was opened, so items 3, 8, 9 and 15 are not confirmed on screen.
- Item 1 was measured in a console program on the thread pool, not through Kestrel; the starting cost of the runtime is included in the 10.4 s.
- Item 11: how each browser treats an oversized GIF frame was not tried.
- Board picture alignment on resize and across shapes, and the repeating picture on a growing board: read only. I found no error in the arithmetic, and did not check it on hex boards.
- The full API and integration suites were not run.
