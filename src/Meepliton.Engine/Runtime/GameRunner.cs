namespace Meepliton.Engine;

/// <summary>A request to play an action; parameter values are rule values (or JSON scalars from a client).</summary>
internal sealed record ActionRequest(string Type, IReadOnlyDictionary<string, object?> Params);

/// <summary>The result of running an action on an in-memory state.</summary>
internal sealed record Outcome(GameState? State, string? Rejection, bool LimitHit, IReadOnlyList<TraceEntry>? Trace = null);

/// <summary>Game flow: creating a game and applying actions.</summary>
internal static class GameRunner
{
    // ---- creation ----

    public static GameState Create(CompiledGame game, IReadOnlyList<EnginePlayer> players, ulong seed, EngineLimits limits, DateTimeOffset? now = null)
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
        state.SeeTime(now);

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

    /// <param name="now">The current time, given by the host (format reference, 15.3); null for a game without clocks.</param>
    /// <param name="trace">True to record what the evaluation cycle did.</param>
    public static Outcome Apply(
        CompiledGame game, GameState state, string playerId, ActionRequest request, EngineLimits limits, DateTimeOffset? now = null, bool trace = false)
    {
        var work = state.Clone();
        work.SeeTime(now);
        var sink = trace ? new TraceSink() : null;
        try
        {
            var rejection = new EvaluationCycle(game.Model, work, new Budget(limits), sink).Process(playerId, request);
            return rejection is null ? new Outcome(work, null, false, sink?.Entries) : Reject(rejection, sink);
        }
        catch (RuleLimitException e)
        {
            sink?.Add("finish", "error", e.Message);
            return new Outcome(null, e.Message, true, sink?.Entries);
        }
        catch (RuleException e)
        {
            sink?.Add("finish", "error", "Rule error: " + e.Message);
            return Reject("Rule error: " + e.Message, sink);
        }
    }

    private static Outcome Reject(string message, TraceSink? sink = null) => new(null, message, false, sink?.Entries);
}
