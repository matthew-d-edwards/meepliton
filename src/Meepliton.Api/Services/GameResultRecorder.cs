using System.Text.Json;
using Meepliton.Api.Models;

namespace Meepliton.Api.Services;

/// <summary>Pure helpers that turn a finished game into <see cref="GameResultRecord"/> rows.</summary>
public static class GameResultRecorder
{
    /// <summary>
    /// Built-in games use their game id. Custom rooms use <c>custom:&lt;definitionId&gt;</c> with the
    /// name from the definition metadata, falling back to the module name.
    /// </summary>
    public static (string GameKey, string GameName) ResolveGame(Room room, string moduleName)
    {
        if (room.GameId != "custom") return (room.GameId, moduleName);

        var (name, _, _) = RoomService.ReadCustomMeta(room);
        string? definitionId = null;
        if (room.GameOptions?.RootElement is { ValueKind: JsonValueKind.Object } root &&
            root.TryGetProperty("definitionId", out var d) && d.ValueKind == JsonValueKind.String)
            definitionId = d.GetString();

        var key = string.IsNullOrEmpty(definitionId) ? "custom" : $"custom:{definitionId}";
        return (key, string.IsNullOrWhiteSpace(name) ? moduleName : name!);
    }

    /// <summary>One row per seated player. No winners means a draw for everyone.</summary>
    public static List<GameResultRecord> BuildRows(
        string roomId, string gameKey, string gameName,
        IReadOnlyList<string> playerIds, IReadOnlyList<string> winnerIds, DateTimeOffset finishedAt)
    {
        var distinct = playerIds.Distinct().ToList();
        var winners = new HashSet<string>(winnerIds);
        var draw = winners.Count == 0;
        return distinct.Select(pid => new GameResultRecord
        {
            RoomId      = roomId,
            GameKey     = gameKey,
            GameName    = gameName,
            PlayerId    = pid,
            Outcome     = draw ? "draw" : winners.Contains(pid) ? "win" : "loss",
            PlayerCount = distinct.Count,
            FinishedAt  = finishedAt,
        }).ToList();
    }
}
