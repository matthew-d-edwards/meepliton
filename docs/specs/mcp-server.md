# MCP server: Meepliton's rules engine for people's own AI

Status: refined (implementation-ready). Milestone M4 of `docs/specs/engine-core.md`.
Normative engine contract: `docs/specs/engine-core-format.md` (here "format").

A designer connects their own AI assistant to Meepliton; acting as that designer, it does what the Workshop does. Every tool
wraps an existing designer service; no engine changes.

## 1. Hosting and transport

- **Inside `Meepliton.Api`**, route `POST /mcp` (Streamable HTTP). Reason: the tools are the designer services and
  `DefinitionAccess`; a separate process would duplicate them.
- **SDK: `ModelContextProtocol.AspNetCore` 2.4.1** (verified on the NuGet registration API: 2.4.1, 2026-12-04, targets
  net8/9/10). Do not take 2.5.0 (published 2026-12-18, too new). Fallback if the SDK fights us: hand-rolled JSON-RPC 2.0 over
  `POST /mcp` for `initialize`, `tools/list`, `tools/call`, `resources/*`, `prompts/*`.
- **Stateless mode** (`HttpServerTransportOptions.Stateless = true`): no session affinity needed across Container Apps
  replicas, and no tool needs server-to-client requests.
- Request body cap on `/mcp`: 320 KB (definition 256 KB plus envelope). Tool output cap: 200 KB; larger outputs are cut and
  carry `"truncated": true`.

## 2. Auth

**Decision: personal access tokens (PATs) now; OAuth later** (owner question 1). Reason: PATs work in every desktop and CLI
MCP client with one header; OAuth 2.1 is only needed for web-hosted connectors.

- Format `mpl_pat_` + 32 random bytes base64url. Stored as SHA-256 hex (the secret is high-entropy, so a slow hash adds
  nothing) plus the first 12 characters as a display prefix. Shown once at creation.
- Sent as `Authorization: Bearer mpl_pat_...`. New authentication scheme `Pat` (`PatAuthenticationHandler`): looks up the hash,
  rejects revoked/expired tokens and locked-out users, sets `NameIdentifier = userId`, `scope = designer`, `pat_id`. Updates
  `LastUsedAt` at most once a minute.
- `/mcp` requires policy `McpDesigner` = scheme `Pat` only + claim `scope=designer`. The session cookie never authenticates
  `/mcp` (no cross-site calls from a browser), and a PAT never authenticates any other route.
- The PAT principal never carries the `Admin` role: `DesignerCaller.IsAdmin` is always false over MCP.
- Expiry: 30, 90 (default) or 365 days. At most 5 active tokens per user. Revoking takes effect on the next call.

**A token can:** everything `DefinitionAccess` lets this user do to game content: see own, shared-with-me, public and example
games; create, edit (owner or editor), delete (owner, see 4); validate, parse, format, simulate, preview; create a test room
for a game the user may play.
**A token cannot:** change sharing, members or art; read or act in rooms, chat, players, profiles, results or leaderboards;
use admin powers; manage tokens.

**Limits** (ASP.NET Core rate limiter, new; partitioned by `pat_id`): 60 calls per minute, 1,000 per day. Heavy tools keep the
existing service guards (1 simulation at a time per user, 4 per process; 2 previews per user, 8 per process; 10 s and 2 s
budgets). Daily per-user budgets, counted from the audit table's `units` over the last 24 h: 2,000 simulated games, 5,000
preview actions, 300 saves, 20 test rooms. Over budget: error `budget_exhausted` with the reset time.

## 3. Tools

Names are snake_case. Inputs accept a game either as `game_id` (saved, the caller must see it) or `content` (an unsaved
definition object, max 256 KB). Tool failures return `isError: true` with `{ "code", "message" }`; codes:
`not_found` (also when not visible; never reveal existence), `forbidden`, `conflict` (+ `revision`), `invalid_input`,
`too_large`, `busy`, `timeout`, `budget_exhausted`, `game_limit`. Messages are the services' plain-English messages.

| Tool | Input | Output |
|---|---|---|
| `get_catalog` | `{ section?: "values"\|"operators"\|"events"\|"functions"\|"commands" }` | the engine catalog (`GameEngine.Catalog()`), or one section |
| `get_format_section` | `{ section: string }` (e.g. `"2"`, `"13.2"`, `"23"`; `"index"` lists headings) | the Markdown of that section of the format |
| `list_games` | `{ kind?: "mine"\|"shared"\|"examples"\|"public"\|"all" = "mine" }` | `[{ id, name, description, minPlayers, maxPlayers, isExample, isMine, myRole, isValid, extends, revision, updatedAt }]` |
| `get_game` | `{ game_id, paths?: string[] (max 20) }` | `{ id, name, revision, isValid, myRole, visibility, options, expansions, content }`; with `paths`, `content` is `{ "<path>": value }` only |
| `create_game` | `{ name?: string (≤80), from_game_id?: string }` | `{ id, revision }` (blank starter, or copy where `CanCopy`) |
| `update_game` | `{ game_id, revision, content }` | `{ revision, valid, problems }` |
| `patch_game` | `{ game_id, revision, ops: Op[] (1-200), dry_run?: bool }` | `{ revision, valid, problems }`; with `dry_run`, no save and `revision` unchanged |
| `delete_game` | `{ game_id, confirm_name }` | `{ deleted: true }` |
| `validate_game` | `{ game_id \| content, options?, expansions?: string[] }` | `{ valid, problems }` |
| `parse_rule_text` | `{ text (≤16 KB), kind: "expr"\|"script" }` | `{ node, problems }` |
| `format_rule` | `{ node, kind }` | `{ text }` |
| `simulate_games` | `{ game_id \| content, players, games: 1-200 = 50, options?, expansions?, first_game_log?: bool }` | `{ games, completed, deadEnds, limitHits, ruleErrors, averageActions, winsBySeat, draws, endReasons, sampleLog, firstGameLog? }` |
| `preview_actions` | `{ game_id \| content, players?, seed?, actions?: [{ seat, action: { type, params }, afterSeconds? }] (≤500), view_seat?, seats?: int[], options?, expansions?, include?: ["views","trace","explain","log"] }` | the `/api/designer/preview` response; `views` only for `seats` (default: `view_seat`); `include` defaults to `["views","log","explain"]` |
| `create_test_room` | `{ game_id, options?, expansions? }` | `{ roomId, joinCode, joinUrl: "https://meepliton.com/join/{code}" }` |

**`problems`** = `[{ severity: "error"|"warning", path, thing, message, line?, column?, setting? }]`: the engine diagnostic plus
`thing`, the `label` (else `id`) of the nearest enclosing object on `path`, e.g. `"Play card"`. The Workshop's sentences live
in the frontend (`workshop/problemWords.ts`) and are not ported.

**`Op`** (JSON Patch subset): `{ op: "add"|"remove"|"replace"|"move"|"test", path, value?, from? }`. `path` is a JSON
Pointer where an array segment may be `@<id>`, meaning the element whose `id` equals it, e.g.
`/actions/@playCard/effect`, `/phases/@main/actions/-`. Ops apply in order to a copy; any failed op (missing path, unknown id,
failed `test`) aborts all with `invalid_input` naming the op index. Patch request ≤ 64 KB. This is what makes large games
(a Catan- or Railways-of-the-World-sized definition near 256 KB) workable: read with `get_game.paths`, change with `patch_game`.

**`builder`**: `update_game` keeps the stored `builder` when `content` omits it; `patch_game` refuses paths under `/builder`.
The Workshop already marks blocks whose rules were edited outside it ("edited").

**Resources:** `meepliton://format/{section}` (template), `meepliton://designer-guide`, `meepliton://catalog`; same text as
the tools, since not every client reads resources.

**Prompts:** `make_game` `{ description, players }`: steps the AI through catalog → `create_game` → small `patch_game` steps
→ `validate_game` → `simulate_games` → `preview_actions` → `create_test_room`. `fix_game` `{ game_id }`: validate, simulate,
read dead ends and `explain`, patch, repeat at most 5 times.

Server `instructions`: "Read `get_format_section index` and `get_catalog` first; prefer `patch_game` with `@id` paths."

## 4. Safety

- **Data only.** Definitions are JSON run by the deterministic engine; no tool runs code. All engine limits apply unchanged
  (format, 2 "Limits": 100,000 steps per action, 256 KB definition, 512 KB state, 250 ms per action).
- **Same permissions as the UI.** Every tool builds `DesignerCaller` from the PAT principal and goes through the existing
  services, so `DefinitionAccess` decides every read and write; invisible games answer `not_found`.
- **No room, chat or player data.** `create_test_room` returns only ids; nothing reads rooms back.
- **Live games.** Rooms keep their own resolved snapshot (format 16.1), so edits never change a game in progress. Two MCP-only
  rules: (a) a save that would leave a **public** game with errors is refused (`conflict`, "This game is public; fix the
  problems before saving, or save it in the Workshop") so an AI loop cannot quietly take a shared game offline; private
  games may be saved invalid as work in progress. (b) `delete_game` needs `confirm_name` equal to the game's name and is
  refused for public games and games with open rooms (deleting breaks their art).
- **Concurrency.** Every write needs `revision`; a stale one returns `conflict` with the current revision (the Workshop gets
  the same 409 on its next save).
- **Audit.** Every `tools/call` writes one `mcp_audit` row (below): who, which token, tool, game id, outcome, duration, sizes,
  units. No content is stored. Rows older than 90 days are deleted by a new step in the startup `MigrationRunner`.

## 5. Data model, endpoints, UI

Migration `AddMcpTokensAndAudit` (platform context):

- `personal_access_tokens`: `Id` (text GUID), `UserId` (text, FK users, cascade), `Name` (≤60), `Prefix` (12), `TokenHash`
  (64, unique index), `Scope` (`"designer"`), `CreatedAt`, `ExpiresAt`, `LastUsedAt?`, `RevokedAt?`. Index `(UserId)`.
- `mcp_audit`: `Id` (bigserial), `UserId`, `TokenId`, `Tool` (≤40), `DefinitionId?`, `Outcome` (`ok` or the error code),
  `DurationMs`, `InputBytes`, `OutputBytes`, `Units` (games simulated, preview actions, 1 per save or room), `CreatedAt`.
  Index `(UserId, CreatedAt)`.

Endpoints (cookie auth, `/api/auth` group):

- `GET /api/auth/me/tokens` → `[{ id, name, prefix, createdAt, expiresAt, lastUsedAt }]` (active only)
- `POST /api/auth/me/tokens` `{ name, expiresInDays: 30|90|365 }` → `{ id, name, prefix, expiresAt, token }` (only time
  `token` is returned); 409 at 5 active
- `DELETE /api/auth/me/tokens/{id}` → 204 (sets `RevokedAt`; 404 if not the caller's)

Profile page: a new "AI assistants" section on `ProfilePage.tsx` lists tokens (name, prefix, last used, expiry, Revoke) with
one "New token" form (name, expiry); the new token appears once with a Copy button and a copy-ready snippet for
`https://meepliton.com/mcp`, then never again.

## 6. Test plan (`src/Meepliton.Tests`)

Unit/integration per tool (`Integration/Mcp*Tests.cs`, `WebApplicationFactory` + InMemory DB as `DesignerEndpointTests`):

- Auth: no header, bad, revoked, expired token → 401; cookie alone → 401 on `/mcp`; PAT on `/api/designer/*` → 401;
  admin user's PAT cannot see another user's private game.
- Each tool: happy path; `not_found` for another user's private game; `forbidden` for edit as tester; size caps; `conflict`
  on stale revision.
- `patch_game`: `@id` resolution, `-` append, failed `test` aborts all, `/builder` refused, `dry_run` saves nothing.
- Public-game invalid save refused; private invalid save allowed; `delete_game` name mismatch and open-room refusals.
- Budgets: rate limit 61st call → error; daily simulate budget from audit `units`; audit row written for ok and error.
- Token endpoints: shown once, hash stored (never plaintext), 6th token 409, revoke.

End-to-end (`McpEndToEndTests`): `ModelContextProtocol` client over `HttpClientTransport` against the test server with a PAT:
`initialize`, `tools/list` (exactly the 14 tools), `create_game` blank → `patch_game` adds a deck, a hand zone, a "play"
action and an end rule → `validate_game` (no errors) → `simulate_games` 20 games, 2 players (`completed` 20, `deadEnds` 0) →
`preview_actions` 3 actions (views for seat 0, log non-empty) → `create_test_room` (join code returned, room has
`definitionId`). Also `resources/read meepliton://format/2` and `prompts/get make_game`.

## 7. Build order and ownership

Backend agent (owns `src/Meepliton.Api/**`, `src/Meepliton.Tests/**`):

1. `Models/PersonalAccessToken.cs`, `Models/McpAuditEntry.cs`, DbSets, migration `AddMcpTokensAndAudit`.
2. `Services/Mcp/PatService.cs` + `Endpoints/TokenEndpoints.cs` (the three routes). **Frontend can start once this API is
   fixed (it is fixed by this spec).**
3. `Identity/PatAuthenticationHandler.cs`, scheme and `McpDesigner` policy in `Program.cs`; rate limiter `mcp`.
4. Package `ModelContextProtocol.AspNetCore` 2.4.1; `Services/Mcp/McpTools*.cs` (attribute tools), `McpResultMapper`
   (reads `IStatusCodeHttpResult`/`IValueHttpResult` from the existing services, so UI paths are untouched),
   `JsonPatchById.cs`, `FormatSections.cs` (splits `engine-core-format.md`, copied to output as content), `McpAudit` filter,
   budgets; `app.MapMcp("/mcp").RequireAuthorization("McpDesigner").RequireRateLimiting("mcp")`.
5. Tests above. 6. `devops`: nothing beyond the migration (runs at startup).

Frontend agent (owns `apps/frontend/src/platform/account/**`): `ProfilePage.tsx` "AI assistants" section, `account.css`,
API calls; `ux` and `ally` review. `docs`: a short "Connect your AI" section in `docs/designer-guide.md`.

**Out of scope:** OAuth; art upload, sharing and members over MCP; reading rooms or results; AI opponents; porting the
Workshop's problem sentences; a versions/publishing table; stdio transport.
