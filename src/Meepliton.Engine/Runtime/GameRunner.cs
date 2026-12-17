namespace Meepliton.Engine;

/// <summary>A request to play an action; parameter values are rule values (or JSON scalars from a client).</summary>
internal sealed record ActionRequest(string Type, IReadOnlyDictionary<string, object?> Params);

/// <summary>The result of running an action on an in-memory state.</summary>
internal sealed record Outcome(GameState? State, string? Rejection, bool LimitHit);

/// <summary>Game flow: creating a game and applying actions.</summary>
internal static class GameRunner
{
    // ---- creation ----

    public static GameState Create(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed, EngineLimits limits)
    {
        var model = game.Model;
        ArgumentNullException.ThrowIfNull(players);
        if (players.Count < model.Meta.MinPlayers || players.Count > model.Meta.MaxPlayers)
            throw new ArgumentException($"{model.Meta.Name} needs {model.Meta.MinPlayers}-{model.Meta.MaxPlayers} players, not {players.Count}.", nameof(players));
        if (players.Any(p => string.IsNullOrEmpty(p.Id)) || players.Select(p => p.Id).Distinct().Count() != players.Count)
            throw new ArgumentException("Players need distinct, non-empty ids.", nameof(players));
        if (players.Select(p => p.Seat).Distinct().Count() != players.Count)
            throw new ArgumentException("Players need distinct seats.", nameof(players));

        var ordered = players.OrderBy(p => p.Seat).ToList();
        var state = StateJson.Blank(model, ordered, seed);
        if (ordered.Any(p => state.Components.ContainsKey(p.Id)))
            throw new ArgumentException("A player id may not look like a component id (c1, c2, ...).", nameof(players));
        if (state.ComponentList.Count > limits.MaxComponents)
            throw new ArgumentException($"{model.Meta.Name} would have {state.ComponentList.Count} pieces with {players.Count} players; the limit is {limits.MaxComponents}.", nameof(players));
        foreach (var c in state.ComponentList)
        {
            state.Zones[c.StartZone].Add(c.Id);
            state.Location[c.Id] = c.StartZone;
        }
        state.InitCurrent(ordered[0].Id);

        try
        {
            new EvaluationCycle(model, state, new Budget(limits)).StartGame();
        }
        catch (RuleException e)
        {
            throw new InvalidOperationException("The game could not be set up: " + e.Message, e);
        }
        return state;
    }

    // ---- applying ----

    public static Outcome Apply(CompiledGame game, GameState state, string playerId, ActionRequest request, EngineLimits limits)
    {
        var work = state.Clone();
        try
        {
            var rejection = new EvaluationCycle(game.Model, work, new Budget(limits)).Process(playerId, request);
            return rejection is null ? new Outcome(work, null, false) : Reject(rejection);
        }
        catch (RuleLimitException e)
        {
            return new Outcome(null, e.Message, true);
        }
        catch (RuleException e)
        {
            return Reject("Rule error: " + e.Message);
        }
    }

    private static Outcome Reject(string message) => new(null, message, false);
}
