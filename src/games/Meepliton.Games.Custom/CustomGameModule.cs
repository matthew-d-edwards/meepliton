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
/// </summary>
public sealed class CustomGameModule : IGameModule, IGameHandler
{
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
        return GameEngine.CreateInitialState(game, enginePlayers, seed);
    }

    public JsonDocument? ProjectStateForPlayer(JsonDocument fullState, string playerId)
    {
        var game = GameEngine.LoadFromState(fullState.RootElement);
        return GameEngine.Project(game, fullState.RootElement, playerId);
    }

    public GameResult Handle(GameContext ctx)
    {
        try
        {
            var game   = GameEngine.LoadFromState(ctx.CurrentState.RootElement);
            var result = GameEngine.Apply(game, ctx.CurrentState.RootElement, ctx.PlayerId, ctx.Action.RootElement);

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
