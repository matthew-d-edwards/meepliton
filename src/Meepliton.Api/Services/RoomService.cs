using System.Text.Json;
using Meepliton.Api.Data;
using Meepliton.Api.Models;

namespace Meepliton.Api.Services;

/// <summary>Creates rooms. Shared by POST /api/rooms and (later) the designer's play endpoint.</summary>
public class RoomService(PlatformDbContext db)
{
    public async Task<Room> CreateRoomAsync(
        string hostId, string gameId, JsonDocument? options, CancellationToken ct = default)
    {
        var room = new Room
        {
            GameId    = gameId,
            HostId    = hostId,
            JoinCode  = GenerateJoinCode(),
            ExpiresAt = DateTimeOffset.UtcNow.AddHours(48),
            // AD-9: transport the opaque options blob unchanged into room.GameOptions
            // so CreateInitialState receives it when the host starts the game.
            GameOptions = options,
        };
        if (gameId == "custom")
        {
            room.DefinitionId = ReadDefinitionId(options);
            room.CustomName   = ReadCustomMeta(room).Name;
        }
        db.Rooms.Add(room);
        db.RoomPlayers.Add(new RoomPlayer { RoomId = room.Id, UserId = hostId, SeatIndex = 0 });
        await db.SaveChangesAsync(ct);
        return room;
    }

    static string GenerateJoinCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // excludes O, I, 0, 1
        return new string(Enumerable.Range(0, 6).Select(_ => chars[Random.Shared.Next(chars.Length)]).ToArray());
    }

    /// <summary>
    /// Reads definition metadata from a custom room's options (<c>definition.meta</c>), if present.
    /// </summary>
    public static (string? Name, int? MinPlayers, int? MaxPlayers) ReadCustomMeta(Room room)
    {
        if (room.GameId != "custom" || room.GameOptions is null) return (null, null, null);
        var root = room.GameOptions.RootElement;
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("definition", out var def) || def.ValueKind != JsonValueKind.Object ||
            !def.TryGetProperty("meta", out var meta) || meta.ValueKind != JsonValueKind.Object)
            return (null, null, null);

        string? name = meta.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null;
        int? min = meta.TryGetProperty("minPlayers", out var mn) && mn.ValueKind == JsonValueKind.Number && mn.TryGetInt32(out var a) ? a : null;
        int? max = meta.TryGetProperty("maxPlayers", out var mx) && mx.ValueKind == JsonValueKind.Number && mx.TryGetInt32(out var b) ? b : null;
        return (name, min, max);
    }

    /// <summary>Reads <c>definitionId</c> from a custom room's options, if present.</summary>
    public static string? ReadDefinitionId(JsonDocument? options) =>
        options?.RootElement is { ValueKind: JsonValueKind.Object } root &&
        root.TryGetProperty("definitionId", out var d) && d.ValueKind == JsonValueKind.String
            ? d.GetString() : null;
}
