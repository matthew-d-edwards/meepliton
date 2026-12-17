using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using Meepliton.Contracts;
using Meepliton.Engine;

namespace Meepliton.Games.Custom;

/// <summary>
/// Hosts the data-driven rules engine inside the standard game contracts. The room options carry
/// <c>{ definitionId, expansionIds, options, definition }</c>: <c>definition</c> is the game as put together for this table (expansions
/// merged, options set; format reference, 16.4). It may still hold <c>when</c>s that depend on the number of players, which are worked
/// out here when the game starts and the seats are known. The room state then pins a normalized snapshot, so a room keeps playing the
/// exact game it started with and never looks at the game it came from again.
/// <para>
/// Clocks (format reference, 15.3): the engine never reads a clock, so this module gives it the time, always from the server's
/// own <see cref="TimeProvider"/>, never from the client. Any seated player's client may send <c>{ "type": "$tick" }</c> when a
/// timer it can see has run out; it is only effective when something really is due, and at most one is looked at per second
/// per room.
/// </para>
/// </summary>
public sealed class CustomGameModule(TimeProvider clock) : IGameModule, IGameHandler
{
    /// <summary>The shortest time between two clock checks in one room, in milliseconds.</summary>
    public const int MinTickIntervalMs = 1_000;

    private const int MaxTrackedRooms = 5_000;

    private readonly ConcurrentDictionary<string, long> _lastTick = new();

    public CustomGameModule() : this(TimeProvider.System)
    {
    }

    public string  GameId        => "custom";
    public string  Name          => "Custom game";
    public string  Description   => "A game built in the designer.";
    public int     MinPlayers    => 1;
    public int     MaxPlayers    => 8;
    public bool    AllowLateJoin => false;
    public bool    SupportsAsync => false;
    public bool    SupportsUndo  => false;
    public string? ThumbnailUrl  => null;
    public bool    HasStateProjection => true;

    public JsonDocument CreateInitialState(IReadOnlyList<PlayerInfo> players, JsonDocument? options)
    {
        if (options is null ||
            options.RootElement.ValueKind != JsonValueKind.Object ||
            !options.RootElement.TryGetProperty("definition", out var definition) ||
            definition.ValueKind != JsonValueKind.Object)
            throw new ArgumentException("This room has no game definition, so it cannot be started.");

        CompiledGame game;
        try
        {
            game = GameEngine.Compile(definition);
        }
        catch (DefinitionException ex)
        {
            throw new ArgumentException(ex.Message, ex);
        }

        if (players.Count < game.MinPlayers || players.Count > game.MaxPlayers)
            throw new ArgumentException(
                $"{game.Name} needs {game.MinPlayers}-{game.MaxPlayers} players, but {players.Count} are seated.");

        var enginePlayers = players
            .OrderBy(p => p.SeatIndex)
            .Select((p, i) => new EnginePlayer(p.Id, p.DisplayName, i))
            .ToList();

        var seed = BitConverter.ToUInt64(RandomNumberGenerator.GetBytes(8));
        try
        {
            return GameEngine.CreateInitialState(game, enginePlayers, seed, clock.GetUtcNow());
        }
        catch (InvalidOperationException ex)
        {
            // A rule failed during setup, or the starting state is too large: the room stays waiting and the host is told why.
            throw new ArgumentException(ex.Message, ex);
        }
    }

    public JsonDocument? ProjectStateForPlayer(JsonDocument fullState, string playerId)
    {
        var game = GameEngine.LoadFromState(fullState.RootElement);
        return GameEngine.Project(game, fullState.RootElement, playerId);
    }

    private static bool IsTick(JsonElement action) =>
        action.ValueKind == JsonValueKind.Object && action.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String
        && type.GetString() == "$tick";

    /// <summary>Records a clock check for the room and says whether the previous one was less than <see cref="MinTickIntervalMs"/> ago.</summary>
    private bool TooSoon(string roomId, DateTimeOffset now)
    {
        var ms = now.ToUnixTimeMilliseconds();
        if (_lastTick.Count > MaxTrackedRooms)
            foreach (var (room, at) in _lastTick)
                if (ms - at > 60_000) _lastTick.TryRemove(room, out _);
        if (_lastTick.TryGetValue(roomId, out var previous) && ms - previous < MinTickIntervalMs) return true;
        _lastTick[roomId] = ms;
        return false;
    }

    public GameResult Handle(GameContext ctx)
    {
        try
        {
            var now = clock.GetUtcNow();
            if (IsTick(ctx.Action.RootElement) && TooSoon(ctx.RoomId, now))
                return new GameResult(ctx.CurrentState, RejectionReason: "Clock checks are limited to one a second.");

            var game   = GameEngine.LoadFromState(ctx.CurrentState.RootElement);
            var result = GameEngine.Apply(game, ctx.CurrentState.RootElement, ctx.PlayerId, ctx.Action.RootElement, now);

            if (result.NewState is null)
                return new GameResult(ctx.CurrentState, RejectionReason: result.Rejection ?? "The action was rejected.");

            if (!result.GameOver)
                return new GameResult(result.NewState);

            return new GameResult(result.NewState, Effects:
            [
                new GameOverEffect(result.Winners.Count == 1 ? result.Winners[0] : null),
                new GameResultEffect(result.Winners),
            ]);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return new GameResult(ctx.CurrentState, RejectionReason: "That action could not be processed.");
        }
    }
}
