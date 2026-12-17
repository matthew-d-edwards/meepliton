using System.Text.Json;

namespace Meepliton.Api.Models;

public class Room
{
    public string  Id          { get; set; } = Guid.NewGuid().ToString();
    public string  GameId      { get; set; } = string.Empty;
    public string  HostId      { get; set; } = string.Empty;
    public string  JoinCode    { get; set; } = string.Empty;
    public RoomStatus Status   { get; set; } = RoomStatus.Waiting;
    public int     StateVersion { get; set; } = 0;
    public JsonDocument? GameState   { get; set; }
    public JsonDocument? GameOptions { get; set; }
    /// <summary>For a custom room: the definition it plays, copied out of the options so lookups need not read them.</summary>
    public string? DefinitionId { get; set; }
    /// <summary>For a custom room: the game's name, copied out of the options for the lobby list.</summary>
    public string? CustomName   { get; set; }
    public DateTimeOffset  CreatedAt  { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset  UpdatedAt  { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ExpiresAt  { get; set; }
}

public enum RoomStatus { Waiting, InProgress, Finished, Closed }

public class RoomPlayer
{
    public string Id        { get; set; } = Guid.NewGuid().ToString();
    public string RoomId    { get; set; } = string.Empty;
    public string UserId    { get; set; } = string.Empty;
    public int    SeatIndex { get; set; }
    public DateTimeOffset JoinedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class ActionLog
{
    public long   Id          { get; set; }
    public string RoomId      { get; set; } = string.Empty;
    public string PlayerId    { get; set; } = string.Empty;
    public JsonDocument Action { get; set; } = null!;
    public int    StateVersion { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class Game
{
    public string  Id          { get; set; } = string.Empty; // gameId
    public string  Name        { get; set; } = string.Empty;
    public string  Description { get; set; } = string.Empty;
    public int     MinPlayers  { get; set; }
    public int     MaxPlayers  { get; set; }
    public string? ThumbnailUrl { get; set; }
}

/// <summary>
/// A data-driven ("custom") game definition authored in the designer.
/// <see cref="Content"/> is an opaque JSON document owned by the engine.
/// </summary>
public class GameDefinition
{
    public string  Id          { get; set; } = Guid.NewGuid().ToString();
    public string? OwnerId     { get; set; }          // null for seeded examples
    public string  Name        { get; set; } = string.Empty;
    public string  Description { get; set; } = string.Empty;
    public int     MinPlayers  { get; set; }
    public int     MaxPlayers  { get; set; }
    public JsonDocument Content { get; set; } = null!;
    public int     Revision    { get; set; } = 1;
    public bool    IsExample   { get; set; }
    public bool    IsValid     { get; set; }
    /// <summary>The id of the game this one expands (format reference, 16.3), or null for a game that can be played on its own. Taken from <c>content.extends</c> whenever content is saved.</summary>
    public string? ExtendsId   { get; set; }
    /// <summary>"private" (default) or "public".</summary>
    public string  Visibility  { get; set; } = "private";
    public bool    AllowCopy   { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>A user the owner has shared a definition with. Unique on (DefinitionId, UserId).</summary>
public class GameDefinitionMember
{
    public string Id           { get; set; } = Guid.NewGuid().ToString();
    public string DefinitionId { get; set; } = string.Empty;
    public string UserId       { get; set; } = string.Empty;
    public string Role         { get; set; } = "tester"; // "editor" | "tester"
    public DateTimeOffset AddedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>An uploaded image (piece, board, card back, background) belonging to a definition.</summary>
public class GameAsset
{
    public string Id           { get; set; } = Guid.NewGuid().ToString();
    public string DefinitionId { get; set; } = string.Empty;
    public string OwnerId      { get; set; } = string.Empty;
    public string Name         { get; set; } = string.Empty;
    public string ContentType  { get; set; } = string.Empty;
    public int    Size         { get; set; }
    public byte[] Data         { get; set; } = [];

    /// <summary>Pixel size, read from the file header on upload; 0 for a row that predates the columns until it is next listed.</summary>
    public int    Width        { get; set; }
    public int    Height       { get; set; }

    /// <summary>SHA-256 of <see cref="Data"/> in lower-case hex; the strong validator behind the ETag, changed whenever the bytes are.</summary>
    public string Hash         { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>One row per seated player per finished game. Unique on (RoomId, PlayerId).</summary>
public class GameResultRecord
{
    public string Id          { get; set; } = Guid.NewGuid().ToString();
    public string RoomId      { get; set; } = string.Empty;
    public string GameKey     { get; set; } = string.Empty;
    public string GameName    { get; set; } = string.Empty;
    public string PlayerId    { get; set; } = string.Empty;
    public string Outcome     { get; set; } = string.Empty; // "win" | "loss" | "draw"
    public int    PlayerCount { get; set; }
    public DateTimeOffset FinishedAt { get; set; } = DateTimeOffset.UtcNow;
}
