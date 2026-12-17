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
        state.Current = ordered[0].Id;

        var budget = new Budget(limits);
        try
        {
            if (model.Setup is { } setup)
                RuleEvaluators.Create(model, state, budget, null, allowRandom: true).Execute(setup.Statements, new Scope(null));
            if (state.PendingGoto is null && !state.IsOver) state.PendingGoto = model.Phases[0].Id;
            RunPhaseChain(model, state, budget);
        }
        catch (RuleException e)
        {
            throw new InvalidOperationException("The game could not be set up: " + e.Message, e);
        }
        return state;
    }

    /// <summary>Applies pending <c>goto</c>s, running each new phase's onEnter, until the phase waits for a player.</summary>
    public static void RunPhaseChain(GameModel model, GameState state, Budget budget)
    {
        while (state.PendingGoto is { } next && !state.IsOver)
        {
            budget.CountPhaseChange();
            state.PendingGoto = null;
            state.Phase = next;
            if (model.PhaseById[next].OnEnter is { } onEnter)
                RuleEvaluators.Create(model, state, budget, null, allowRandom: true).Execute(onEnter.Statements, new Scope(null));
        }
        state.PendingGoto = null;
        if (!state.IsOver && model.PhaseById[state.Phase].Actions.Count == 0)
            throw new RuleException($"The game is stuck: phase '{state.Phase}' has no actions and did not move on.");
    }

    // ---- applying ----

    public static Outcome Apply(CompiledGame game, GameState state, string playerId, ActionRequest request, EngineLimits limits)
    {
        var model = game.Model;
        if (state.IsOver) return Reject("The game is over.");
        if (!state.PlayerById.ContainsKey(playerId)) return Reject("You are not a player in this game.");
        if (!model.ActionById.TryGetValue(request.Type, out var action)) return Reject($"Unknown action '{request.Type}'.");
        var phase = model.PhaseById[state.Phase];
        if (!phase.Actions.Contains(action.Id)) return Reject("That action isn't available right now.");
        if (!phase.ActiveAll && state.Current != playerId) return Reject("It's not your turn.");

        var work = state.Clone();
        var budget = new Budget(limits);
        try
        {
            var scope = new Scope(null);
            var check = RuleEvaluators.Create(model, work, budget, playerId, allowRandom: false);

            foreach (var p in action.Params)
            {
                if (!request.Params.TryGetValue(p.Name, out var supplied))
                    return Reject($"Choose a value for '{p.Label}'.");
                var candidates = Values.AsList(work, check.Evaluate(p.From.Node, scope));
                budget.Tick(candidates.Count);
                var match = candidates.FindIndex(c => Matches(c, supplied));
                if (match < 0) return Reject($"That is not a valid choice for '{p.Label}'.");
                scope.Declare(p.Name, candidates[match]);
            }
            foreach (var r in action.Require)
            {
                if (check.Evaluate(r.When.Node, scope) is not bool ok)
                    throw new RuleException("A requirement did not give a true/false answer.");
                if (!ok) return Reject(r.Message);
            }

            RuleEvaluators.Create(model, work, budget, playerId, allowRandom: true).Execute(action.Effect.Statements, new Scope(scope));
            RunPhaseChain(model, work, budget);
            work.Turn++;
            return new Outcome(work, null, false);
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

    /// <summary>A submitted value matches a candidate directly, or by key when the candidate is a zone.</summary>
    private static bool Matches(object? candidate, object? supplied) =>
        Values.Equal(candidate, supplied) || supplied is string s && Values.Wire(candidate) is string key && candidate is ZoneRef or LinkRef && s == key;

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
        if (!phase.ActiveAll && state.Current != playerId) return result;

        var budget = new Budget(limits);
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
