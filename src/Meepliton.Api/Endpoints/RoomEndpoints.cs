using Meepliton.Api.Data;
using Meepliton.Api.Helpers;
using Meepliton.Api.Hubs;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Meepliton.Contracts;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Endpoints;

public static class RoomEndpoints
{
    public static void MapRoomEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api").RequireAuthorization();

        group.MapGet("/lobby", async (HttpContext ctx, PlatformDbContext db, IEnumerable<IGameModule> modules) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;

            // Rooms the user is a member of, excluding finished rooms.
            var userRooms = await db.RoomPlayers
                .Where(rp => rp.UserId == userId)
                .Join(db.Rooms, rp => rp.RoomId, r => r.Id, (rp, r) => r)
                .Where(r => r.Status != RoomStatus.Finished)
                // Not the options: a custom game's definition can be large, and the list only needs its name.
                .Select(r => new Room { Id = r.Id, GameId = r.GameId, Status = r.Status, JoinCode = r.JoinCode, GameState = r.GameState, CustomName = r.CustomName })
                .ToListAsync();

            // Load players (with user info) for all rooms in one query.
            var roomIds     = userRooms.Select(r => r.Id).ToList();
            var now         = DateTimeOffset.UtcNow;
            var onlineThreshold = now.AddMinutes(-5);

            var allPlayers = await db.RoomPlayers
                .Where(rp => roomIds.Contains(rp.RoomId))
                .Join(db.Users, rp => rp.UserId, u => u.Id,
                    (rp, u) => new
                    {
                        rp.RoomId,
                        u.Id,
                        u.DisplayName,
                        u.AvatarUrl,
                        u.Email,
                        u.LastSeenAt,
                        rp.SeatIndex,
                    })
                .OrderBy(p => p.SeatIndex)
                .ToListAsync();

            // Group by room for O(1) lookup.
            var playersByRoom = allPlayers
                .GroupBy(p => p.RoomId)
                .ToDictionary(g => g.Key, g => g.ToList());

            // Build a lookup from gameId → module for gameName resolution.
            var moduleMap = modules.ToDictionary(m => m.GameId, StringComparer.OrdinalIgnoreCase);

            var rooms = userRooms.Select(r =>
            {
                var roomPlayers = playersByRoom.TryGetValue(r.Id, out var list) ? list : [];
                var playerDtos  = roomPlayers.Select(p => new
                {
                    id          = p.Id,
                    displayName = p.DisplayName,
                    avatarUrl   = AvatarHelper.ResolveAvatarUrl(p.AvatarUrl, p.Email),
                    seatIndex   = p.SeatIndex,
                    connected   = p.LastSeenAt >= onlineThreshold,
                }).ToList();

                string?  currentTurnPlayerId = null;
                int?     roundNumber         = null;
                if (r.GameState is not null)
                {
                    var root = r.GameState.RootElement;

                    // Resolve whose turn it is. Games store the current player as an integer
                    // seat index. Try the two convention field names used across game modules:
                    // "currentPlayerIndex" (LiarsDice, FThat, DeadMansSwitch) and
                    // "currentPlayer" (Skyline). Resolve the index to a user ID via seatIndex.
                    int? turnSeatIndex = null;
                    if (root.TryGetProperty("currentPlayerIndex", out var cpiProp) &&
                        cpiProp.ValueKind == System.Text.Json.JsonValueKind.Number &&
                        cpiProp.TryGetInt32(out var cpi))
                    {
                        turnSeatIndex = cpi;
                    }
                    else if (root.TryGetProperty("currentPlayer", out var cpProp) &&
                             cpProp.ValueKind == System.Text.Json.JsonValueKind.Number &&
                             cpProp.TryGetInt32(out var cp))
                    {
                        turnSeatIndex = cp;
                    }

                    if (turnSeatIndex is not null)
                    {
                        currentTurnPlayerId = roomPlayers
                            .FirstOrDefault(p => p.SeatIndex == turnSeatIndex.Value)?.Id;
                    }

                    if (root.TryGetProperty("roundNumber", out var rnProp) &&
                        rnProp.ValueKind == System.Text.Json.JsonValueKind.Number &&
                        rnProp.TryGetInt32(out var rn) && rn > 0)
                    {
                        roundNumber = rn;
                    }
                }

                return new
                {
                    roomId              = r.Id,
                    gameId              = r.GameId,
                    gameName            = r.CustomName
                                          ?? (moduleMap.TryGetValue(r.GameId, out var mod) ? mod.Name : r.GameId),
                    status              = MapStatus(r.Status),
                    playerCount         = roomPlayers.Count,
                    joinCode            = r.JoinCode,
                    players             = playerDtos,
                    currentTurnPlayerId,
                    roundNumber,
                };
            });

            var games = modules.Select(m => new
            {
                gameId       = m.GameId,
                name         = m.Name,
                description  = m.Description,
                minPlayers   = m.MinPlayers,
                maxPlayers   = m.MaxPlayers,
                setupOptions = m.SetupOptions,
            });

            return Results.Ok(new { rooms, games });
        });

        group.MapGet("/games", (IEnumerable<IGameModule> modules) =>
            Results.Ok(modules.Select(m => new
            {
                gameId       = m.GameId,
                name         = m.Name,
                description  = m.Description,
                minPlayers   = m.MinPlayers,
                maxPlayers   = m.MaxPlayers,
                setupOptions = m.SetupOptions,
            })));

        group.MapPost("/rooms", async (CreateRoomRequest req, HttpContext ctx, RoomService rooms, DefinitionAccess access, CancellationToken ct) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;

            // Custom rooms are created only by the play endpoint, which validates and size-checks the definition it stores.
            // Accepting client-written options here would skip all of that.
            if (req.GameId == "custom")
                return Results.BadRequest(new { message = "Custom games are started from the game's own page." });
            if (req.Options is not null && req.Options.RootElement.GetRawText().Length > MaxRoomOptionsChars)
                return Results.BadRequest(new { message = "The game options are too large." });
            var room   = await rooms.CreateRoomAsync(userId, req.GameId, req.Options, ct);
            return Results.Created($"/api/rooms/{room.Id}", new { roomId = room.Id, joinCode = room.JoinCode });
        });

        group.MapGet("/rooms/{roomId}", async (string roomId, HttpContext ctx, PlatformDbContext db, DefinitionAccess access,
            IEnumerable<IGameModule> modules, GameDispatcher dispatcher, CancellationToken ct) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room = await db.Rooms.FindAsync(new object[] { roomId }, ct);
            // Only people seated in a room may read it; everyone else gets the same 404 as a missing room.
            if (room is null || !await access.IsSeatedAsync(roomId, userId, ct)) return Results.NotFound();

            var module = modules.FirstOrDefault(m => m.GameId == room.GameId);
            var meta   = RoomService.ReadCustomMeta(room);

            return Results.Ok(new RoomDto(
                Id:           room.Id,
                GameId:       room.GameId,
                HostId:       room.HostId,
                JoinCode:     room.JoinCode,
                Status:       room.Status,
                StateVersion: room.StateVersion,
                GameState:    room.GameState is null ? null : dispatcher.ProjectStateForPlayerOrFull(room.GameId, room.GameState, userId),
                CreatedAt:    room.CreatedAt,
                UpdatedAt:    room.UpdatedAt,
                ExpiresAt:    room.ExpiresAt,
                GameName:     meta.Name ?? module?.Name ?? room.GameId,
                MinPlayers:   meta.MinPlayers ?? module?.MinPlayers ?? 0,
                MaxPlayers:   meta.MaxPlayers ?? module?.MaxPlayers ?? 0));
        });

        group.MapPost("/rooms/join", async (JoinRoomRequest req, HttpContext ctx, PlatformDbContext db, IEnumerable<IGameModule> modules, IHubContext<GameHub> hubContext, CancellationToken ct) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room   = await db.Rooms.FirstOrDefaultAsync(r => r.JoinCode == req.Code, ct);
            if (room is null) return Results.NotFound();

            // 409 for rooms that are no longer joinable.
            if (room.Status == RoomStatus.InProgress)
                return Results.Conflict(new { message = "Room has already started" });
            if (room.Status == RoomStatus.Finished)
                return Results.Conflict(new { message = "Room has ended" });

            // Idempotent — return 200 if the caller is already in the room. Double-submits (StrictMode, double taps)
            // are serialised per room in this process; the unique indexes on room_players are the cross-process backstop.
            int? joinedSeat = null;
            using (await JoinLocks.EnterAsync(room.Id, ct))
            {
                for (var attempt = 0; attempt < 3 && joinedSeat is null; attempt++)
                {
                    if (await db.RoomPlayers.AnyAsync(rp => rp.RoomId == room.Id && rp.UserId == userId, ct)) break;

                    // A full table is refused here, not only when the game starts. A custom game's limit is the one its definition states.
                    var maxPlayers = RoomService.ReadCustomMeta(room).MaxPlayers ?? modules.FirstOrDefault(m => m.GameId == room.GameId)?.MaxPlayers ?? 0;
                    if (maxPlayers > 0 && await db.RoomPlayers.CountAsync(rp => rp.RoomId == room.Id, ct) >= maxPlayers)
                        return Results.Conflict(new { message = "Room is full" });

                    var seats = await db.RoomPlayers.Where(rp => rp.RoomId == room.Id).Select(rp => rp.SeatIndex).ToListAsync(ct);
                    var seat = seats.Count == 0 ? 0 : seats.Max() + 1;
                    var row = new RoomPlayer { RoomId = room.Id, UserId = userId, SeatIndex = seat };
                    db.RoomPlayers.Add(row);
                    try
                    {
                        await db.SaveChangesAsync(ct);
                        joinedSeat = seat;
                    }
                    catch (DbUpdateException)
                    {
                        // Another request got there first (same user, or the same seat): forget our row and look again.
                        db.Entry(row).State = EntityState.Detached;
                    }
                }
            }

            if (joinedSeat is { } newSeat)
            {
                // Notify all players already in the room that a new player joined.
                var user = await db.Users.FindAsync(new object[] { userId }, ct);
                if (user is not null)
                {
                    await hubContext.Clients.Group(room.Id).SendAsync("PlayerJoined", new
                    {
                        id          = user.Id,
                        displayName = user.DisplayName,
                        avatarUrl   = AvatarHelper.ResolveAvatarUrl(user.AvatarUrl, user.Email),
                        seatIndex   = newSeat,
                        connected   = true,
                    }, ct);
                }
            }
            return Results.Ok(new { roomId = room.Id });
        });

        group.MapPost("/rooms/{roomId}/start", async (string roomId, HttpContext ctx, PlatformDbContext db, IEnumerable<IGameModule> modules, IHubContext<GameHub> hubContext, CancellationToken ct) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room   = await db.Rooms.FindAsync(new object[] { roomId }, ct);
            if (room is null || room.HostId != userId) return Results.Forbid();

            var module = modules.FirstOrDefault(m => m.GameId == room.GameId);
            if (module is null) return Results.Problem($"Unknown game: {room.GameId}");

            var playerCount = await db.RoomPlayers.Where(rp => rp.RoomId == roomId).Select(rp => rp.UserId).Distinct().CountAsync(ct);
            if (playerCount < module.MinPlayers)
                return Results.BadRequest(new { message = $"Need at least {module.MinPlayers} players to start." });

            var players = (await db.RoomPlayers
                .Where(rp => rp.RoomId == roomId)
                .Join(db.Users, rp => rp.UserId, u => u.Id, (rp, u) => new { u.Id, u.DisplayName, u.AvatarUrl, u.Email, rp.SeatIndex })
                .ToListAsync(ct))
                .OrderBy(p => p.SeatIndex)
                .GroupBy(p => p.Id).Select(g => g.First()) // defensive: one seat per user, whatever the table holds
                .Select(p => new PlayerInfo(p.Id, p.DisplayName, AvatarHelper.ResolveAvatarUrl(p.AvatarUrl, p.Email), p.SeatIndex))
                .ToList();

            try
            {
                room.GameState = module.CreateInitialState(players, room.GameOptions);
            }
            catch (ArgumentException ex)
            {
                // Invalid setup (e.g. player count outside a custom game's range). Room stays Waiting.
                return Results.BadRequest(new { message = ex.Message });
            }
            room.Status       = RoomStatus.InProgress;
            room.StateVersion = 1;
            await db.SaveChangesAsync(ct);

            // Notify all players that the game has started.
            await hubContext.Clients.Group(roomId).SendAsync("GameStarted", new { roomId }, ct);

            // Broadcast the initial game state so every client immediately renders
            // the board without waiting for a player action.
            if (module.HasStateProjection)
            {
                // Signal all players to pull their own projected state via GetState.
                await hubContext.Clients.Group(roomId).SendAsync("StateChanged", ct);
            }
            else
            {
                await hubContext.Clients.Group(roomId).SendAsync("StateUpdated", room.GameState, ct);
            }

            return Results.NoContent();
        });

        group.MapGet("/rooms/{roomId}/players", async (string roomId, HttpContext ctx, PlatformDbContext db, DefinitionAccess access, CancellationToken ct) =>
        {
            var callerId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            if (!await access.IsSeatedAsync(roomId, callerId, ct)) return Results.NotFound();
            var rawPlayers = await db.RoomPlayers
                .Where(rp => rp.RoomId == roomId)
                .Join(db.Users, rp => rp.UserId, u => u.Id,
                    (rp, u) => new { u.Id, u.DisplayName, u.AvatarUrl, u.Email, rp.SeatIndex })
                .OrderBy(p => p.SeatIndex)
                .ToListAsync(ct);

            var players = rawPlayers
                .Select(p => new { id = p.Id, displayName = p.DisplayName, avatarUrl = AvatarHelper.ResolveAvatarUrl(p.AvatarUrl, p.Email), seatIndex = p.SeatIndex })
                .ToList();
            return Results.Ok(players);
        });

        group.MapDelete("/rooms/{roomId}/players/{userId}", async (string roomId, string userId, HttpContext ctx, PlatformDbContext db, IHubContext<GameHub> hubContext, CancellationToken ct) =>
        {
            var callerId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room     = await db.Rooms.FindAsync(new object[] { roomId }, ct);
            if (room is null || room.HostId != callerId) return Results.Forbid();
            if (callerId == userId) return Results.Forbid();
            if (room.Status != RoomStatus.Waiting) return Results.Conflict(new { message = "Cannot remove a player while the game is in progress or finished." });

            var entry = await db.RoomPlayers.FirstOrDefaultAsync(rp => rp.RoomId == roomId && rp.UserId == userId, ct);
            if (entry is null) return Results.NotFound();

            db.RoomPlayers.Remove(entry);
            await db.SaveChangesAsync(ct);
            await hubContext.Clients.User(userId).SendAsync("PlayerRemoved", new { roomId, reason = "Removed by host" }, ct);
            return Results.NoContent();
        });

        group.MapPost("/rooms/{roomId}/transfer-host", async (string roomId, TransferHostRequest req, HttpContext ctx, PlatformDbContext db, IHubContext<GameHub> hubContext, CancellationToken ct) =>
        {
            var callerId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room     = await db.Rooms.FindAsync(new object[] { roomId }, ct);
            if (room is null || room.HostId != callerId) return Results.Forbid();
            if (req.TargetUserId == callerId) return Results.BadRequest(new { message = "Cannot transfer host to yourself." });
            if (room.Status != RoomStatus.Waiting) return Results.Conflict(new { message = "Cannot transfer host while the game is in progress or finished." });

            var isMember = await db.RoomPlayers.AnyAsync(rp => rp.RoomId == roomId && rp.UserId == req.TargetUserId, ct);
            if (!isMember) return Results.NotFound(new { message = "Target user is not a member of this room." });

            var oldHostId  = room.HostId;
            room.HostId    = req.TargetUserId;
            await db.SaveChangesAsync(ct);
            await hubContext.Clients.Group(roomId).SendAsync("HostTransferred", new { newHostId = req.TargetUserId, oldHostId }, ct);
            return Results.NoContent();
        });

        group.MapDelete("/rooms/{roomId}", async (string roomId, HttpContext ctx, PlatformDbContext db) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room   = await db.Rooms.FindAsync(roomId);
            if (room is null || room.HostId != userId) return Results.Forbid();
            db.Rooms.Remove(room);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        group.MapGet("/rooms/{roomId}/action-log", async (string roomId, HttpContext ctx, PlatformDbContext db, CancellationToken ct) =>
        {
            var userId = ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value!;
            var room   = await db.Rooms.FindAsync(new object[] { roomId }, ct);
            if (room is null || room.HostId != userId) return Results.Forbid();

            var rows = await db.ActionLog
                .Where(a => a.RoomId == roomId)
                .Join(db.Users, a => a.PlayerId, u => u.Id,
                    (a, u) => new
                    {
                        id          = a.Id,
                        userId      = a.PlayerId,
                        displayName = u.DisplayName,
                        actionJson  = a.Action,
                        createdAt   = a.CreatedAt,
                    })
                .OrderBy(e => e.createdAt)
                .ToListAsync(ct);
            // Moves a player took back (undo) are not part of the game any more: only the player themselves sees what they were.
            var takenBack = room.GameId == "custom" ? TakenBack(rows.Select(r => (r.id, r.userId, r.actionJson))) : [];
            var entries = rows
                // Hidden-information safety: in a data-driven game other players' choices can be secret
                // (simultaneous phases, face-down picks), so until the game is over the host only
                // receives their own actions in full. Other players' entries keep id/user/time.
                .Select(e => room.GameId == "custom" && e.userId != userId && (room.Status != RoomStatus.Finished || takenBack.Contains(e.id))
                    ? new { e.id, e.userId, e.displayName, actionJson = RedactedAction, e.createdAt }
                    : e)
                .ToList();

            return Results.Ok(entries);
        });

        app.MapGet("/api/health", () => Results.Ok(new { Status = "healthy" }));
    }

    /// <summary>
    /// The log entries that were taken back: each <c>$undo</c> (or "Take back" answer) cancels the same player's latest earlier move that
    /// is still standing, and is itself part of the taking back.
    /// </summary>
    public static HashSet<long> TakenBack(IEnumerable<(long Id, string UserId, System.Text.Json.JsonDocument Action)> entries)
    {
        var standing = new Dictionary<string, Stack<List<long>>>();
        var back = new HashSet<long>();
        foreach (var (id, user, action) in entries)
        {
            var root = action.RootElement;
            var type = root.ValueKind == System.Text.Json.JsonValueKind.Object && root.TryGetProperty("type", out var t) ? t.GetString() : null;
            var takesBack = type == "$undo" || (type == "$answer" && root.TryGetProperty("params", out var p) && p.TryGetProperty("choice", out var c) && c.GetString() == "back");
            if (!standing.TryGetValue(user, out var stack)) standing[user] = stack = new Stack<List<long>>();
            if (takesBack && stack.Count > 0)
            {
                back.Add(id);
                back.UnionWith(stack.Pop().Where(x => x >= 0));
            }
            else if (type == "$answer" && root.TryGetProperty("params", out var q) && q.TryGetProperty("choice", out var yes) && yes.GetString() == "yes"
                     && stack.Count > 0 && !stack.Peek().Contains(-1))
            {
                // Confirming a held move logs two rows (the held request, then the answer); they are taken back together.
                // A -1 in a group marks it as closed, so a later answer does not join it.
                stack.Peek().Add(id);
                stack.Peek().Add(-1);
            }
            else if (type is not "$tick") stack.Push(type == "$answer" ? [id, -1] : [id]);
        }
        return back;
    }

    private static readonly System.Text.Json.JsonDocument RedactedAction =
        System.Text.Json.JsonDocument.Parse("""{"redacted":true}""");

    // Maps RoomStatus enum to the lowercase string values expected by the frontend.
    static string MapStatus(RoomStatus status) => status switch
    {
        RoomStatus.Waiting    => "waiting",
        RoomStatus.InProgress => "playing",
        RoomStatus.Finished   => "finished",
        _                     => status.ToString().ToLowerInvariant(),
    };

    record RoomDto(
        string Id, string GameId, string HostId, string JoinCode, RoomStatus Status, int StateVersion,
        System.Text.Json.JsonDocument? GameState, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt,
        DateTimeOffset? ExpiresAt, string GameName, int MinPlayers, int MaxPlayers);
    private const int MaxRoomOptionsChars = 16 * 1024;

    record CreateRoomRequest(string GameId, System.Text.Json.JsonDocument? Options = null);
    record JoinRoomRequest(string Code);
    record TransferHostRequest(string TargetUserId);
}


/// <summary>Per-room async locks so concurrent joins to one room run one at a time in this process.</summary>
internal static class JoinLocks
{
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, SemaphoreSlim> Locks = new();

    public static async Task<IDisposable> EnterAsync(string roomId, CancellationToken ct)
    {
        var gate = Locks.GetOrAdd(roomId, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(ct);
        return new Releaser(gate);
    }

    private sealed class Releaser(SemaphoreSlim gate) : IDisposable
    {
        public void Dispose() => gate.Release();
    }
}
