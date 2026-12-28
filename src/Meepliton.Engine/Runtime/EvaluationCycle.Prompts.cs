namespace Meepliton.Engine;

/// <summary>
/// Questions, confirmations and the manual end of turn (format reference, section 20). A confirmation is a question that holds an
/// action; the end of a turn is a question that holds a change of turn. Answering is an action like any other: its script runs, then
/// steps 3 to 6.
/// </summary>
internal sealed partial class EvaluationCycle
{
    /// <summary>The built-in action that answers a question: <c>{ "prompt": "pr3", "choice": "yes" }</c>, or <c>{ "prompt": "pr3", "picked": ... }</c>.</summary>
    public const string AnswerAction = "$answer";

    /// <summary>The built-in action of a phase that lets a player end their turn early (<c>endTurn.anytime</c>).</summary>
    public const string EndTurnAction = "$endTurn";

    /// <summary>The built-in action that takes back the last move (see <c>Undo.cs</c>); never reaches the cycle.</summary>
    public const string UndoAction = "$undo";

    private bool _handedOn;
    private HashSet<string>? _activeAtStart;

    /// <summary>True when an action only opened a question and changed nothing else (so there is nothing to take back).</summary>
    public bool OnlyAsked { get; private set; }

    /// <summary>
    /// True to note whether the move's scripts look at something the acting player cannot see, also in a game without take-back
    /// (a confirmation's dry run needs to know; see <see cref="WhatWouldEnd"/>).
    /// </summary>
    public bool WatchHidden { get; init; }

    /// <summary>True when the move's scripts looked at a piece or variable the acting player cannot see (see <see cref="HiddenWatch"/>).</summary>
    public bool ReadHidden => state.Watch?.Read == true;

    /// <summary>
    /// Starts noting what the move's scripts look at. Called once the move has been checked: what a requirement or a list of
    /// choices reads is already told by which moves are on offer, so it is not part of what the move itself found out.
    /// </summary>
    private void BeginHiddenWatch(string playerId)
    {
        if (WatchHidden || model.Meta.Undo != "none") state.Watch = HiddenWatch.Start(model, state, playerId);
    }

    /// <summary>Notes who is acting: a manual-end phase starts holding the change of turn, and a rule that waits for the turn to be handed on starts counting.</summary>
    private void BeginTurnWatch(string playerId)
    {
        state.HoldingFor = HoldsTurnEnd(playerId) ? playerId : null;
        _handedOn = false;
        _activeAtStart = model.HasTurnEndRules ? [.. ActivePlayers()] : null;
    }

    private bool HoldsTurnEnd(string playerId) =>
        model.PhaseById[state.Phase].EndTurn is { Manual: true } && ActivePlayers() is [var only] && only == playerId;

    /// <summary>Why a player may not take an ordinary action now because of an open question, or null.</summary>
    private string? PromptBlocks(string playerId)
    {
        if (state.Prompts.Count == 0) return null;
        if (state.Prompts.Any(p => p.Player == playerId)) return "Answer the open question first.";
        return state.Prompts.FirstOrDefault(p => p.Blocks) is { } blocking ? $"Waiting for {NameOf(blocking.Player)} to answer." : null;
    }

    // ---- confirmations ----

    /// <summary>
    /// Holds the action behind a question when it asks for one. True means the action did not run: it is held behind the question,
    /// or the question was closed at once because there was nothing to answer, and then <paramref name="closed"/> is that question
    /// (never on the table), whose <c>onEmpty</c> has run.
    /// </summary>
    private bool AskFirst(string playerId, ActionDef action, Scope scope, ActionRequest request, out PromptInstance? closed)
    {
        closed = null;
        var held = new HeldAction(action.Id, action.Params.ToDictionary(p => p.Name, p => Values.Wire(scope.TryGet(p.Name, out var v) ? v : null)));
        if (action.StartsWithHold)
        {
            var hold = (DoStmt)action.Effect.Statements[0];
            var evaluator = Evaluator(playerId, allowRandom: false);
            var values = hold.Args.Select(a => evaluator.Evaluate(a, scope)).ToList();
            if (values.Count == 0 || values[0] is not string id || !model.PromptById.TryGetValue(id, out var def))
                throw new RuleException($"hold(): there is no prompt '{(values.Count == 0 ? "" : Values.Str(values[0]))}'.");
            if (values.Count - 1 != def.Params.Count)
                throw new RuleException($"hold(): prompt '{id}' takes {def.Params.Count} value(s) but {values.Count - 1} were given.");
            trace?.Add("do", "hold", $"{NameOf(playerId)}'s '{action.Label}' was held while they answer '{id}'.", path: ActionPath(action));
            _running = $"prompt '{def.Id}'";
            OnlyAsked = PromptHost.Open(model, state, budget, Evaluator(playerId, allowRandom: true), playerId, def, values.Skip(1).ToList(), held) is not null;
            if (!OnlyAsked)
            {
                trace?.Add("do", "empty", $"There was nothing to answer in '{id}', so it was not asked{(def.OnEmpty is null ? "" : " and its 'onEmpty' script ran")}.");
                closed = new PromptInstance("", def.Id, playerId, new Dictionary<string, object?>(), "", Blocks: false, Public: false, null, held);
            }
            return true;
        }
        var text = ConfirmText(playerId, action, scope, request);
        if (text is null) return false;
        trace?.Add("do", "hold", $"{NameOf(playerId)}'s '{action.Label}' was held until they confirm.", path: ActionPath(action));
        PromptHost.OpenBuiltIn(state, PromptInstance.Confirm, playerId, text, isPublic: false, held);
        OnlyAsked = true;
        return true;
    }

    private string? ConfirmText(string playerId, ActionDef action, Scope scope, ActionRequest request)
    {
        if (action.ConfirmText is { } expression)
        {
            var written = Evaluator(playerId, allowRandom: false).Evaluate(expression.Node, scope);
            if (written is not null && Values.Str(written) is { Length: > 0 } custom) return custom;
            // blank or nothing: ask the standard question instead of an empty one
            return StandardQuestion(action, scope, playerId, null);
        }
        var phase = model.PhaseById[state.Phase];
        if (action.NoConfirm) return null; // "confirm": false opts out of a game or phase that asks before the last action
        if (!action.ConfirmAlways && (phase.Confirm ?? model.Meta.Confirm) != "last") return null;
        var cannotTell = false;
        var ends = action.ConfirmAlways ? null : WhatWouldEnd(playerId, request, out cannotTell);
        if (!action.ConfirmAlways && ends is null && !cannotTell) return null;
        return StandardQuestion(action, scope, playerId, ends);
    }

    private string StandardQuestion(ActionDef action, Scope scope, string playerId, string? ends)
    {
        var look = new CardAppearance(model, state, budget, playerId);
        var hidden = new HiddenIds(model, state, playerId); // a piece the player may not see is described by its place only
        var labels = action.Params.Select(p => hidden.Describe(scope.TryGet(p.Name, out var v) ? v : null, look)).ToList();
        var question = labels.Count == 0 ? $"{action.Label}?" : $"{action.Label} ({string.Join(", ", labels)})?";
        return ends is null ? question : $"{question} This ends {ends}.";
    }

    /// <summary>
    /// Whether taking the action would end the player's turn or the game, found by trying it on a copy: "the game", "your turn" or
    /// null. An action that cannot be tried (a rule error) gives null, and the real attempt then reports the error.
    /// <para>
    /// The copy has the same random stream and the same hidden cards as the real game, so what it finds out is exactly what
    /// will happen. When that depended on something the player cannot know yet (the try used randomness, moved or showed a
    /// piece they could not see, or read such a piece or a variable they are not shown), saying "this ends your turn" only when it will would tell them the roll or the card before they
    /// commit. Then <paramref name="cannotTell"/> is true and nothing is predicted: the plain question is asked, every time
    /// (format reference, 20.6).
    /// </para>
    /// </summary>
    private string? WhatWouldEnd(string playerId, ActionRequest request, out bool cannotTell)
    {
        cannotTell = false;
        var copy = state.Clone();
        try
        {
            var mine = ActivePlayers().Contains(playerId); // a side move has no turn of its own to end
            var trial = new EvaluationCycle(model, copy, new Budget(budget.Limits)) { WatchHidden = true };
            var rejected = trial.Process(playerId, request with { Confirmed = true }) is not null;
            cannotTell = !rejected && (copy.Counter != state.Counter || trial.ReadHidden || Undo.LearnedSomething(model, state, copy, playerId));
            if (rejected || cannotTell) return null;
            if (copy.IsOver) return "the game";
            return !mine || ActivePlayers(model, copy, new Budget(budget.Limits)).Contains(playerId) ? null : "your turn";
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            return null;
        }
    }

    // ---- answering ----

    /// <summary>Processes <c>$answer</c>: closes the question, runs the chosen answer's script, then steps 3 to 6.</summary>
    private string? Answer(string playerId, ActionRequest request)
    {
        if (state.IsOver) return "The game is over.";
        if (!state.PlayerById.ContainsKey(playerId)) return "You are not a player in this game.";
        if (request.Params.GetValueOrDefault("prompt") is not string id || state.Prompts.FirstOrDefault(p => p.Id == id && p.Player == playerId) is not { } open)
            return "That question is no longer open.";
        if (state.Prompts.Last(p => p.Player == playerId) != open) return "Answer the newest question first.";

        var def = open.IsBuiltIn ? null : model.PromptById.GetValueOrDefault(open.PromptId);
        if (!open.IsBuiltIn && def is null) return "That question is no longer part of the game.";
        var scope = def is null ? new Scope(null) : PromptHost.ArgScope(def, open.Args);
        var choiceId = request.Params.GetValueOrDefault("choice") as string;
        PromptChoiceDef? choice = null;
        object? picked = null;
        var script = def?.Do;
        if (open.PromptId == PromptInstance.Confirm && choiceId is not ("yes" or "no")) return "Answer yes or no.";
        if (open.PromptId == PromptInstance.EndTurn && choiceId != "end") return "The only answer is to end your turn (or take the move back).";
        if (def is { Input: { } input })
        {
            var domain = ActionInputs.Domain(input, Evaluator(playerId, allowRandom: false), model, state, budget, scope);
            if (!ActionInputs.TryBind(domain, request.Params.GetValueOrDefault(PromptDef.InputName), state, () => null, out picked, out var problem)) return problem;
            scope.Declare(PromptDef.InputName, picked);
        }
        else if (def is not null)
        {
            choice = def.Choices.FirstOrDefault(c => c.Id == choiceId);
            if (choice is null) return "That is not one of the answers on offer.";
            scope.Declare("answer", choice.Id);
            script = choice.Do;
        }

        state.Prompts.Remove(open);
        state.Actor = playerId;
        trace?.Add("check", "answer", $"{NameOf(playerId)} answered{(choiceId is null ? "" : $" '{choiceId}'")}.");
        state.HoldingFor = open.PromptId == PromptInstance.EndTurn ? null : HoldsTurnEnd(playerId) ? playerId : null;
        _handedOn = false;
        _activeAtStart = model.HasTurnEndRules ? [.. ActivePlayers()] : null;
        BeginHiddenWatch(playerId);
        try
        {
            state.PromptRequest = open.PromptId switch { PromptInstance.Confirm => choiceId == "yes" ? "resume" : null, PromptInstance.EndTurn => "endTurn", _ => null };
            if (script is not null)
            {
                _watchDirty = true;
                _running = $"prompt '{open.PromptId}'";
                state.Mover = playerId;
                Evaluator(playerId, allowRandom: true).Execute(script.Statements, new Scope(scope));
                state.Mover = null;
                NoteNobody();
            }
            var rejection = ApplyRequest(playerId, open);
            if (rejection is not null) return rejection;
            Run();
            EnsureEndPrompt();
            state.Turn++;
            return null;
        }
        finally
        {
            state.HoldingFor = null;
            state.PromptRequest = null;
        }
    }

    /// <summary>What <c>resume()</c>, <c>cancel()</c> or <c>endTurnNow()</c> asked for. Returns a reason when a held action can no longer be done.</summary>
    private string? ApplyRequest(string playerId, PromptInstance answered)
    {
        var request = state.PromptRequest;
        state.PromptRequest = null;
        switch (request)
        {
            case "resume":
                if (answered.Held is not { } held) throw new RuleException("resume() can only be used in an answer to a held action.");
                var again = new ActionRequest(held.Action, held.Params, Confirmed: true);
                var watch = state.Watch;
                state.Watch = null; // checking is not looking (see BeginHiddenWatch)
                var reason = Check(playerId, again, out var action, out var scope);
                state.Watch = watch;
                if (reason is not null)
                {
                    TraceRefusal(reason);
                    return reason;
                }
                trace?.Add("do", "resume", $"{NameOf(playerId)}'s held '{action!.Label}' went ahead.", path: ActionPath(action));
                Do(playerId, action!, scope!);
                return null;
            case "cancel":
                if (answered.Held is null) throw new RuleException("cancel() can only be used in an answer to a held action.");
                trace?.Add("do", "cancel", $"{NameOf(playerId)}'s held action was dropped.");
                return null;
            case "endTurn":
                if (state.Hold is null) throw new RuleException("endTurnNow(): no change of turn is waiting.");
                ApplyHold();
                return null;
            default:
                return null;
        }
    }

    // ---- the end of a turn ----

    /// <summary>After a manual-end action: when a change of turn is held, make sure its question is open (the built-in one, or the phase's own).</summary>
    private void EnsureEndPrompt()
    {
        if (state.Hold is not { } hold || state.IsOver) return;
        OnlyAsked = false;
        if (hold.PromptId is { } open && state.Prompts.Any(p => p.Id == open)) return;
        var phase = model.PhaseById[state.Phase];
        PromptInstance? asked;
        if (phase.EndTurn?.Prompt is { } custom && model.PromptById.TryGetValue(custom, out var def))
            asked = PromptHost.Open(model, state, budget, Evaluator(hold.Player, allowRandom: true), hold.Player, def, [], held: null);
        else
            asked = PromptHost.OpenBuiltIn(state, PromptInstance.EndTurn, hold.Player, "", isPublic: true, held: null);
        hold.PromptId = asked?.Id;
        trace?.Add("finish", "hold", $"{NameOf(hold.Player)}'s turn is done and waits for 'End turn'.");
    }

    /// <summary>Hands the turn on: the change that was held is applied (who is current, then the phase change or the end of the game), then steps 3 to 6 follow.</summary>
    private void ApplyHold()
    {
        var hold = state.Hold!;
        _watchDirty = true;
        state.Hold = null;
        state.HoldingFor = null;
        state.Prompts.RemoveAll(p => p.Id == hold.PromptId);
        _running = "ending the turn";
        trace?.Add("do", "endTurn", $"{NameOf(hold.Player)} ended their turn; the held change was applied.");
        if (hold.HasCurrent) state.SetCurrent(hold.Current);
        if (hold.Winners is { } winners)
        {
            state.Winners = winners;
            state.PendingChange = null;
        }
        else if (hold.Phase is { } phase) state.PendingChange = phase;
    }

    /// <summary>Processes <c>$endTurn</c> in a phase that lets the player end early: its <c>do</c> script runs, then steps 3 to 6.</summary>
    private string? EndTurnEarly(string playerId)
    {
        if (state.IsOver) return "The game is over.";
        if (!state.PlayerById.ContainsKey(playerId)) return "You are not a player in this game.";
        if (PromptBlocks(playerId) is { } waiting) return waiting;
        if (model.PhaseById[state.Phase].EndTurn is not { Anytime: true } end) return "You cannot end your turn here.";
        if (!ActivePlayers().Contains(playerId)) return "It's not your turn.";
        _handedOn = false;
        _activeAtStart = model.HasTurnEndRules ? [.. ActivePlayers()] : null;
        _watchDirty = true;
        _running = "ending the turn early";
        trace?.Add("do", "endTurn", $"{NameOf(playerId)} ended their turn early.", path: PhasePath(model.PhaseById[state.Phase]) + ".endTurn");
        Evaluator(playerId, allowRandom: true).Execute(end.Do!.Statements, new Scope(null));
        Run();
        state.Turn++;
        return null;
    }

    /// <summary>
    /// A question's time ran out: it is closed, and its <c>onTimeout</c> (an answer to take for the player, or a script) runs, followed
    /// by what that script asked for with <c>resume()</c>, <c>cancel()</c> or <c>endTurnNow()</c>.
    /// </summary>
    private void FirePromptTimeout(string instanceId)
    {
        var open = state.Prompts.First(p => p.Id == instanceId);
        _watchDirty = true;
        state.Prompts.Remove(open);
        var def = model.PromptById.GetValueOrDefault(open.PromptId);
        trace?.Add("do", "timeout", $"The time to answer '{def?.Id ?? open.PromptId}' ran out for {NameOf(open.Player)}.");
        if (def is null) return;
        _running = $"time limit of prompt '{def.Id}'";
        var scope = PromptHost.ArgScope(def, open.Args);
        var script = def.OnTimeoutChoice is { } id ? def.Choices.First(c => c.Id == id).Do : def.OnTimeout;
        if (def.OnTimeoutChoice is { } choice) scope.Declare("answer", choice);
        // The answer is taken for the player, so what it asks for is done as if they had given it: resume() lets the held action
        // go ahead (when it is no longer allowed it is dropped, as it would be at "Yes"), cancel() drops it, endTurnNow() hands the
        // turn on. Nothing is left behind for the next question that runs out in the same clock check.
        state.PromptRequest = null;
        try
        {
            if (script is not null) Evaluator(open.Player, allowRandom: true).Execute(script.Statements, new Scope(scope));
            if (ApplyRequest(open.Player, open) is { } refused)
                trace?.Add("do", "skipped", $"{NameOf(open.Player)}'s held action was dropped when the time ran out: {refused}");
        }
        finally
        {
            state.PromptRequest = null;
        }
    }
}
