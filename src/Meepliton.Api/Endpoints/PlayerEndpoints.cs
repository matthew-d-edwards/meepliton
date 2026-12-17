using Meepliton.Api.Data;
using Meepliton.Api.Helpers;
using Meepliton.Api.Models;
using Meepliton.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Meepliton.Api.Endpoints;

public static class PlayerEndpoints
{
    public static void MapPlayerEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api").RequireAuthorization();

        group.MapGet("/players/{id}", async (string id, HttpContext ctx, PlatformDbContext db, DefinitionAccess access, CancellationToken ct) =>
        {
            var user = await db.Users.AsNoTracking()
                .Where(u => u.Id == id)
                .Select(u => new { u.Id, u.DisplayName, u.AvatarUrl, u.Email, u.CreatedAt })
                .FirstOrDefaultAsync(ct);
            if (user is null) return Results.NotFound();

            var raw = await db.GameResults.AsNoTracking()
                .Where(r => r.PlayerId == id).ToListAsync(ct);

            // A private game's name must not leak through someone else's profile: custom games the caller
            // cannot see are shown as one anonymous "Private game" entry.
            var visible = await access.VisibleCustomKeysAsync(DesignerCaller.From(ctx.User), raw.Select(r => r.GameKey), ct);
            var results = raw.Select(r => r.GameKey.StartsWith("custom:", StringComparison.Ordinal) && !visible.Contains(r.GameKey)
                ? new GameResultRecord { Id = r.Id, RoomId = r.RoomId, GameKey = "custom", GameName = "Private game",
                                         PlayerId = r.PlayerId, Outcome = r.Outcome, PlayerCount = r.PlayerCount, FinishedAt = r.FinishedAt }
                : r).ToList();

            var totals = new
            {
                played = results.Count,
                wins   = results.Count(r => r.Outcome == "win"),
                draws  = results.Count(r => r.Outcome == "draw"),
                losses = results.Count(r => r.Outcome == "loss"),
            };

            var byGame = results.GroupBy(r => r.GameKey)
                .Select(g => new
                {
                    gameKey  = g.Key,
                    gameName = g.OrderByDescending(r => r.FinishedAt).First().GameName,
                    played   = g.Count(),
                    wins     = g.Count(r => r.Outcome == "win"),
                    draws    = g.Count(r => r.Outcome == "draw"),
                    losses   = g.Count(r => r.Outcome == "loss"),
                })
                .OrderByDescending(g => g.played).ThenBy(g => g.gameName)
                .ToList();

            var recent = results.OrderByDescending(r => r.FinishedAt).Take(20)
                .Select(r => new { roomId = r.RoomId, gameKey = r.GameKey, gameName = r.GameName,
                                   outcome = r.Outcome, playerCount = r.PlayerCount, finishedAt = r.FinishedAt })
                .ToList();

            var designed = await db.GameDefinitions.AsNoTracking()
                .Where(d => d.OwnerId == id && d.Visibility == "public" && d.IsValid && !d.IsExample)
                .OrderByDescending(d => d.UpdatedAt)
                .Select(d => new { id = d.Id, name = d.Name, description = d.Description })
                .ToListAsync(ct);

            return Results.Ok(new
            {
                id          = user.Id,
                displayName = user.DisplayName,
                avatarUrl   = AvatarHelper.ResolveAvatarUrl(user.AvatarUrl, user.Email),
                memberSince = (DateTimeOffset?)user.CreatedAt,
                totals,
                byGame,
                recent,
                designed,
            });
        });

        group.MapGet("/leaderboard", async (string? game, HttpContext ctx, PlatformDbContext db, DefinitionAccess access, CancellationToken ct) =>
        {
            // Grouped in the database: one row per game, one row per player, never the whole results table.
            var allGames = await db.GameResults.AsNoTracking()
                .GroupBy(r => r.GameKey)
                .Select(g => new { GameKey = g.Key, GameName = g.OrderByDescending(r => r.FinishedAt).Select(r => r.GameName).First() })
                .ToListAsync(ct);

            // Private custom games are left out of the list, and asking for one by key finds nothing.
            var visible = await access.VisibleCustomKeysAsync(DesignerCaller.From(ctx.User), allGames.Select(r => r.GameKey), ct);
            bool Hidden(string key) => key.StartsWith("custom:", StringComparison.Ordinal) && !visible.Contains(key);

            var games = allGames.Where(r => !Hidden(r.GameKey))
                .Select(r => new { gameKey = r.GameKey, gameName = r.GameName })
                .OrderBy(g => g.gameName)
                .ToList();

            var query = db.GameResults.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(game)) query = query.Where(r => r.GameKey == game);
            // The all-games board counts games with at least two players, so a one-player custom game cannot be used to farm wins.
            else query = query.Where(r => r.PlayerCount >= 2);
            // The all-games board counts every game, but a hidden key requested directly has no board.
            if (!string.IsNullOrEmpty(game) && Hidden(game)) query = query.Where(r => false);

            var rows = (await query.GroupBy(r => r.PlayerId)
                .Select(g => new { PlayerId = g.Key, Played = g.Count(), Wins = g.Count(r => r.Outcome == "win") })
                .ToListAsync(ct))
                .Select(x => new { x.PlayerId, x.Played, x.Wins, WinRate = (double)x.Wins / x.Played })
                .OrderByDescending(x => x.Wins).ThenByDescending(x => x.WinRate)
                .ThenBy(x => x.Played).ThenBy(x => x.PlayerId, StringComparer.Ordinal)
                .Take(50)
                .ToList();

            var ids = rows.Select(r => r.PlayerId).ToList();
            var users = await db.Users.AsNoTracking().Where(u => ids.Contains(u.Id))
                .Select(u => new { u.Id, u.DisplayName, u.AvatarUrl, u.Email })
                .ToDictionaryAsync(u => u.Id, ct);

            var entries = rows.Select((r, i) =>
            {
                users.TryGetValue(r.PlayerId, out var u);
                return new
                {
                    rank        = i + 1,
                    playerId    = r.PlayerId,
                    displayName = u?.DisplayName ?? "Unknown player",
                    avatarUrl   = u is null ? null : AvatarHelper.ResolveAvatarUrl(u.AvatarUrl, u.Email),
                    played      = r.Played,
                    wins        = r.Wins,
                    winRate     = Math.Round(r.WinRate, 4),
                };
            }).ToList();

            return Results.Ok(new { games, entries });
        });
    }
}
