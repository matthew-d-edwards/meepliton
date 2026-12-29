namespace Meepliton.Engine;

/// <summary>A request to play an action; parameter values are rule values (or JSON scalars from a client).</summary>
/// <param name="Confirmed">True when the action is being tried out or has been confirmed, so it is not held for a question again.</param>
internal sealed record ActionRequest(string Type, IReadOnlyDictionary<string, object?> Params, bool Confirmed = false);

/// <summary>The result of running an action on an in-memory state.</summary>
/// <param name="Stuck">True when the action was refused because it would leave the game with nobody to act (13.5).</param>
internal sealed record Outcome(GameState? State, string? Rejection, bool LimitHit, IReadOnlyList<TraceEntry>? Trace = null, bool Stuck = false);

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
            if (model.SetById[c.Set].FaceDown) state.EditPiece(c.Id).Hidden = true;
        }
        // A board that grows starts with room round every piece that starts on it.
        if (model.HasGrowingBoards)
            foreach (var key in state.ComponentList.Select(c => c.StartZone).Distinct().ToList()) BoardGrowth.Around(state, model, limits, key);
        state.InitCurrent(ordered[0].Id);
        state.SeeTime(now);

        try
        {
            var opening = new EvaluationCycle(model, state, new Budget(limits));
            opening.StartGame();
            foreach (var passed in opening.Passed) state.AddLog(new LogLine(passed));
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
        work.Glimpses.Clear(); // what the last move showed is over
        var cutsBefore = work.SearchCuts;
        work.SeeTime(now);
        var sink = trace ? new TraceSink() : null;
        if (request.Type == EvaluationCycle.UndoAction || IsTakeBack(state, playerId, request))
        {
            // A timer that fires ends every take-back (20.2), and what has run out fires before any action: so once something is due
            // there is nothing left to take back, even though no clock check has landed yet.
            if (state.Undo is not null && state.PlayerById.ContainsKey(playerId) && new EvaluationCycle(game.Model, work, new Budget(limits)).AnythingDue)
            {
                sink?.Add("check", "refused", "Refused: time has run out.");
                return Reject("Time has run out, so that can no longer be taken back.", sink);
            }
            return Undo.Take(game, state, playerId, sink);
        }
        try
        {
            var cycle = new EvaluationCycle(game.Model, work, new Budget(limits), sink);
            var rejection = cycle.Process(playerId, request);
            if (work.SearchCuts > cutsBefore)
                sink?.Add("finish", "searchCut", $"longestTrail() stopped at its bound of {limits.MaxSearchSteps.ToString("N0", System.Globalization.CultureInfo.InvariantCulture)} search steps {work.SearchCuts - cutsBefore} time(s) and gave the best trail it had found.");
            if (rejection is not null) return Reject(rejection, sink);
            if (cycle.ClockFired) work.Undo = null; // a timer fired on the way: nothing before it can be taken back
            else Undo.Record(game, state, work, playerId, request, cycle.OnlyAsked, cycle.ReadHidden);
            work.Watch = null;
            // After the watch for hidden reads is put away: drawing the table for the log reads nothing on the mover's behalf.
            if (!game.Model.WritesLog && work.PlayerById.TryGetValue(playerId, out var mover))
            {
                // Time that ran out is nobody's move, whoever's clock check or action found it (41.4).
                var moved = cycle.AfterClock ?? state;
                if (request.Type == EvaluationCycle.TickAction) work.AddLog(AutoLog.Line(game, state, work, null, request, null, limits));
                else
                {
                    if (cycle.AfterClock is not null) work.AddLog(AutoLog.Line(game, state, moved, null, request, null, limits));
                    var action = cycle.OnlyAsked || Undo.IsDeclined(state, request) ? null : Undo.ActionOf(game.Model, state, request);
                    // Choices made together: nobody ever views the table as it stood when the last choice was locked in, so no line
                    // is drawn from it. The last chooser's line shows others no change; all that came about is nobody's.
                    // A face is said once: not again after the clock's line, and never the move before's (which `state` still holds).
                    work.AddLog(AutoLog.Line(game, moved, cycle.AllIn is null ? work : moved, mover, request, action, limits, shownBefore: cycle.AllIn is null ? cycle.AfterClock : moved));
                    if (cycle.AllIn is not null) work.AddLog(AutoLog.Line(game, moved, work, null, request, null, limits, together: true, shownBefore: cycle.AfterClock));
                }
            }
            foreach (var passed in cycle.Passed) work.AddLog(new LogLine(passed));
            return new Outcome(work, null, false, sink?.Entries);
        }
        catch (RuleLimitException e)
        {
            sink?.Add("finish", "error", e.Message);
            return new Outcome(null, e.Message, true, sink?.Entries);
        }
        catch (RuleException e)
        {
            sink?.Add("finish", "error", "Rule error: " + e.Message);
            return Reject("Rule error: " + e.Message, sink) with { Stuck = e is StuckException };
        }
    }

    /// <summary>"Take back" in the end-of-turn question is the same as <c>$undo</c>.</summary>
    private static bool IsTakeBack(GameState state, string playerId, ActionRequest request) =>
        request.Type == EvaluationCycle.AnswerAction && request.Params.GetValueOrDefault("choice") as string == PromptActions.BackChoice
        && state.Prompts.Any(p => p.Id == request.Params.GetValueOrDefault("prompt") as string && p.Player == playerId && p.PromptId == PromptInstance.EndTurn);

    private static Outcome Reject(string message, TraceSink? sink = null) => new(null, message, false, sink?.Entries);
}
