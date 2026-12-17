namespace Meepliton.Engine;

/// <summary>A request to play an action; parameter values are rule values (or JSON scalars from a client).</summary>
internal sealed record ActionRequest(string Type, IReadOnlyDictionary<string, object?> Params);

/// <summary>The result of running an action on an in-memory state.</summary>
internal sealed record Outcome(GameState? State, string? Rejection, bool LimitHit);

/// <summary>An action a player may take, with rule-typed parameter values.</summary>
internal sealed record RunnableAction(
    string Type, string Label, Dictionary<string, object?> Params, Dictionary<string, string> ParamLabels);

/// <summary>Game flow: creating a game, applying actions, entering phases and enumerating legal actions.</summary>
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

    // ---- legal actions ----

    /// <summary>
    /// Lists the actions <paramref name="playerId"/> may take: parameter candidates times requirements,
    /// capped at the limit. Rule errors and limit hits are reported through <paramref name="problems"/>.
    /// </summary>
    public static List<RunnableAction> Legal(
        CompiledGame game, GameState state, string playerId, EngineLimits limits, List<(string Message, bool IsLimit)>? problems = null)
    {
        var model = game.Model;
        var result = new List<RunnableAction>();
        if (state.IsOver || !state.PlayerById.ContainsKey(playerId)) return result;
        var phase = model.PhaseById[state.Phase];

        var budget = new Budget(limits);
        try
        {
            if (!EvaluationCycle.ActivePlayers(model, state, budget).Contains(playerId)) return result;
        }
        catch (RuleException e)
        {
            problems?.Add((e.Message, e is RuleLimitException));
            return result;
        }
        var evaluator = RuleEvaluators.Create(model, state, budget, playerId, allowRandom: false);
        var appearance = new CardAppearance(model, state, budget, playerId);
        try
        {
            foreach (var actionId in phase.Actions)
            {
                var action = model.ActionById[actionId];
                Enumerate(action, 0, new Scope(null), []);
                if (result.Count >= limits.MaxLegalActions) break;
            }
        }
        catch (RuleLimitException e)
        {
            problems?.Add((e.Message, true));
        }
        return result;

        void Enumerate(ActionDef action, int index, Scope scope, Dictionary<string, object?> chosen)
        {
            if (result.Count >= limits.MaxLegalActions) return;
            if (index == action.Params.Count)
            {
                try
                {
                    foreach (var r in action.Require)
                    {
                        if (evaluator.Evaluate(r.When.Node, scope) is not bool ok) throw new RuleException("A requirement did not give a true/false answer.");
                        if (!ok) return;
                    }
                }
                catch (RuleException e) when (e is not RuleLimitException)
                {
                    problems?.Add((e.Message, false));
                    return;
                }
                var labels = action.Params.ToDictionary(p => p.Name, p => Describe(chosen[p.Name], model, state, appearance));
                result.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), labels));
                return;
            }

            var param = action.Params[index];
            List<object?> candidates;
            try
            {
                candidates = Values.AsList(state, evaluator.Evaluate(param.From.Node, scope));
            }
            catch (RuleException e) when (e is not RuleLimitException)
            {
                problems?.Add((e.Message, false));
                return;
            }
            foreach (var candidate in candidates)
            {
                var inner = new Scope(scope);
                inner.Declare(param.Name, candidate);
                chosen[param.Name] = candidate;
                Enumerate(action, index + 1, inner, chosen);
                if (result.Count >= limits.MaxLegalActions) break;
            }
            chosen.Remove(param.Name);
        }
    }

    /// <summary>Display text for an action parameter value.</summary>
    public static string Describe(object? value, GameModel model, GameState state, CardAppearance appearance)
    {
        switch (value)
        {
            case ZoneRef z when model.PlaceByKey.TryGetValue(z.Key, out var place) && place.Space is { } space:
                return space.Label;
            case LinkRef l when model.BoardById.TryGetValue(l.Board, out var board) && board.LinkById.TryGetValue(l.Id, out var link):
                return board.SpaceById[link.From].Label + " – " + board.SpaceById[link.To].Label;
            case ZoneRef z:
                var bar = z.Key.IndexOf('|');
                var zoneId = bar < 0 ? z.Key : z.Key[..bar];
                return model.ZoneById.TryGetValue(zoneId, out var zone) ? zone.Label : z.Key;
            case string s when state.PlayerById.TryGetValue(s, out var player): return player.Name;
            case string s when state.Components.ContainsKey(s): return appearance.Of(s).Label;
            default: return Values.Str(value);
        }
    }
}
