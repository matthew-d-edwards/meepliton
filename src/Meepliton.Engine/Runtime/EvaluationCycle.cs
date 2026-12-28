namespace Meepliton.Engine;

/// <summary>
/// The evaluation cycle (format reference, section 13.5). Every accepted action, and game creation, is processed
/// as one unit by this class, on a working copy of the state: if anything throws, the caller drops the copy and
/// the stored state is unchanged.
///
/// <code>
/// 1. Check   the game is not over, the player is active, the phase lists the action, the parameters are
///            among the candidates, every require holds.
/// 2. Do      turns: run the effect.  simultaneous: store the submission; when everyone is in, resolve them
///            in order and run the phase's 'resolved' rules.
/// 3. React   run triggered rules for each thing that happened, in the order it happened; for one event,
///            rules run in definition order. Things that happen during a rule join the queue. When the queue is
///            empty, watched values are worked out again (21.2, see <c>EvaluationCycle.Watches.cs</c>); one that
///            changed is a thing that happened, so React goes on.
/// 4. Settle  evaluate standing rules in definition order; when one fires, go back to 3.
/// 5. Advance apply a pending goto / enter / leave ('left' rules, then 'entered' or 'resumed') and go back to 3;
///            then, when finishTurn() was asked, hand the turn on and go back to 3.
/// 6. Finish  when nothing is pending, save. If endGame was called the game is over.
/// </code>
/// The built-in <c>$tick</c> action is not a player's choice but the clock: it fires what has run out (15.3, see
/// <c>EvaluationCycle.Clock.cs</c>) and then continues with steps 3 to 6. When a <see cref="TraceSink"/> is given, each step
/// says in it what it did (see <c>EvaluationCycle.Trace.cs</c>).
/// </summary>
internal sealed partial class EvaluationCycle(GameModel model, GameState state, Budget budget, TraceSink? trace = null)
{
    // ---- entry points ----

    /// <summary>Starts a game: setup, then the first phase's 'entered' rules, then steps 3-6 like any action.</summary>
    public void StartGame()
    {
        _running = "setup";
        _handedOn = true;
        state.Starting = true;
        if (model.Setup is { } setup)
        {
            state.Quiet = true; // what setup sets is how the game starts, not a change (21.2); pieces it moves are still reacted to
            try
            {
                Execute(setup, new Scope(null), me: null);
            }
            finally
            {
                state.Quiet = false;
            }
        }
        // Setup choosing who starts is not a change of turn: a 'turn' rule would run the first turn's start twice.
        for (var n = state.Events.Count; n > 0; n--)
        {
            var ev = state.Events.Dequeue();
            if (ev is not TurnChanged) state.Events.Enqueue(ev);
        }
        PrimeWatches(); // how things stand after setup is what watched values are first compared with
        if (state.PendingChange is null && !state.IsOver) state.PendingChange = new PhaseChange(PhaseChangeKind.Goto, model.Phases[0].Id);
        Run();
        state.Starting = false;
    }

    /// <summary>Processes one player action. Returns why it was rejected, or null when it was accepted.</summary>
    public string? Process(string playerId, ActionRequest request)
    {
        if (request.Type == TickAction) return Tick(playerId);
        FireDueFirst(playerId); // a deadline that has passed is dealt with before anybody's action (15.3)
        if (request.Type == AnswerAction) return Answer(playerId, request);
        if (request.Type == EndTurnAction) return EndTurnEarly(playerId);
        BeginTurnWatch(playerId);
        try
        {
            if (Check(playerId, request, out var action, out var scope) is { } rejection)                  // 1
            {
                TraceRefusal(rejection);
                return rejection;
            }
            trace?.Add("check", "accepted", $"{NameOf(playerId)}'s '{action!.Label}' was accepted: every requirement and check rule allows it.", path: ActionPath(action));
            if (_sideMove) trace?.Add("check", "also", $"It is not {NameOf(playerId)}'s turn: '{action!.Label}' is a side move, so whose turn it is does not change.", path: PhasePath(model.PhaseById[state.Phase]) + ".also");
            BeginHiddenWatch(playerId);
            if (!request.Confirmed && AskFirst(playerId, action!, scope!, request, out var closed))
            {
                // The question could not be asked (nothing to pick) and its onEmpty ran instead: that is a script like any other,
                // so what it asked for (resume() lets the held action go ahead) and steps 3 to 6 follow.
                if (closed is not null)
                {
                    _watchDirty = true;
                    if (ApplyRequest(playerId, closed) is { } refused) return refused;
                    Run();                                                                                 // 3-6
                    EnsureEndPrompt();
                }
                state.Turn++;
                return null;
            }
            Do(playerId, action!, scope!);                                                                 // 2
            Run();                                                                                         // 3-6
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

    /// <summary>The rule or action after which the turn was first nobody's, for the message of a game left stuck.</summary>
    private string? _nobodyBy;

    private void NoteNobody()
    {
        if (state.Current is null) _nobodyBy ??= _running;
    }

    // ---- 1. Check ----

    private string? Check(string playerId, ActionRequest request, out ActionDef? action, out Scope? scope)
    {
        action = null;
        scope = null;
        if (state.IsOver) return "The game is over.";
        if (!state.PlayerById.ContainsKey(playerId)) return "You are not a player in this game.";
        if (PromptBlocks(playerId) is { } waiting) return waiting;
        if (!model.ActionById.TryGetValue(request.Type, out action)) return $"Unknown action '{request.Type}'.";
        var phase = model.PhaseById[state.Phase];
        _sideMove = false;
        if (phase.Side is null)
        {
            if (!phase.Actions.Contains(action.Id)) return "That action isn't available right now.";
            if (!ActivePlayers().Contains(playerId)) return "It's not your turn.";
        }
        else if (!ActivePlayers().Contains(playerId))
        {
            // Not their turn: the phase may still let them do this on the side (31).
            var wanted = action.Id;
            if (!SideActions(model, state, budget, playerId).Contains(wanted))
                return phase.Actions.Contains(wanted) || phase.Side.Any(s => s.Actions.Contains(wanted)) ? "It's not your turn." : "That action isn't available right now.";
            _sideMove = true;
        }
        else if (!phase.Actions.Contains(action.Id)) return "That action isn't available right now.";
        return CheckAction(action, playerId, request.Params, out scope);
    }

    /// <summary>Parameter values valid for their kind, every require true. Also used to re-check a submission when it resolves.</summary>
    private string? CheckAction(ActionDef action, string playerId, IReadOnlyDictionary<string, object?> supplied, out Scope? scope)
    {
        scope = new Scope(null);
        var check = Evaluator(playerId, allowRandom: false);
        foreach (var p in action.Params)
        {
            if (!supplied.TryGetValue(p.Name, out var value)) return $"Choose a value for '{p.Label}'.";
            var domain = ActionInputs.Domain(p, check, model, state, budget, scope);
            if (!ActionInputs.TryBind(domain, value, state, StaleReason(action), out var bound, out var problem)) return problem;
            scope.Declare(p.Name, bound);
        }
        _refusal = new ActionGate(model, state, check).Refuse(action, scope);
        return _refusal?.Message;
    }

    /// <summary>
    /// What to say when a picked value is no longer a candidate: the action's own <c>stale</c> message, or, when several
    /// players may act in turn-free order (a race, not a simultaneous phase), that the thing is gone.
    /// </summary>
    private Func<string?> StaleReason(ActionDef action) =>
        () => action.Stale ?? (!model.PhaseById[state.Phase].Simultaneous && (_sideMove || ActivePlayers().Count > 1) ? "Too late — that is no longer available." : null);

    // ---- 2. Do ----

    /// <summary>The game with every choice made together locked in and none yet carried out, for the log; null when none were.</summary>
    public GameState? AllIn { get; private set; }

    private void Do(string playerId, ActionDef action, Scope scope)
    {
        var phase = model.PhaseById[state.Phase];
        if (!phase.Simultaneous)
        {
            RunEffect(action, scope, playerId);
            return;
        }

        // Simultaneous: lock the choice in (replacing an earlier one); resolve when everyone is in.
        state.Submissions[playerId] = new Submission(action.Id,
            action.Params.ToDictionary(p => p.Name, p => Values.Wire(scope.TryGet(p.Name, out var v) ? v : null)));
        var active = ActivePlayers();
        trace?.Add("do", "submission", $"{NameOf(playerId)} locked in '{action.Label}'; {active.Count(id => !state.Submissions.ContainsKey(id))} still to choose.", path: ActionPath(action));
        if (!active.All(state.Submissions.ContainsKey)) return;
        if (!model.WritesLog) AllIn = state.Clone();
        ResolveSubmissions(phase);
    }

    private void RunEffect(ActionDef action, Scope scope, string playerId)
    {
        _watchDirty = true;
        state.Actor = playerId;
        _running = $"action '{action.Id}'";
        trace?.Add("do", "effect", $"{NameOf(playerId)}'s '{action.Label}' ran its effect.", path: ActionPath(action) + ".effect");
        // A leading hold(...) asked its question when the action was taken; by the time the effect runs it has been answered.
        state.Mover = playerId;
        Evaluator(playerId, allowRandom: true).Execute(action.StartsWithHold ? action.Effect.Statements.Skip(1).ToList() : action.Effect.Statements, new Scope(scope), _running);
        state.Mover = null;
        NoteNobody();
        state.Events.Enqueue(new Acted(playerId, action.Id));
    }

    /// <summary>
    /// Resolves locked-in submissions one at a time in <c>resolveOrder</c> (default <c>order</c>), each re-checked:
    /// one that is no longer allowed is skipped and logged. Submitters missing from the order resolve afterwards,
    /// in seat order. Then the phase's <c>resolved</c> rules run.
    /// </summary>
    private void ResolveSubmissions(PhaseDef phase)
    {
        var order = phase.ResolveOrder is { } expression
            ? PlayerList(Evaluator(null, allowRandom: false).Evaluate(expression.Node, new Scope(null)), "resolveOrder")
            : [.. state.Order];
        order.AddRange(state.Players.Select(p => p.Id).Where(id => state.Submissions.ContainsKey(id) && !order.Contains(id)));

        _watchDirty = true;
        trace?.Add("do", "resolve", $"Resolving {state.Submissions.Count} locked-in choice(s) in order.", path: PhasePath(phase));
        foreach (var playerId in order)
        {
            if (!state.Submissions.TryGetValue(playerId, out var submission)) continue;
            var action = model.ActionById[submission.Type];
            Scope? scope = null;
            var reason = ActivePlayers().Contains(playerId)
                ? CheckAction(action, playerId, submission.Params, out scope)
                : "they are no longer taking part";
            if (reason is not null)
            {
                // The choice was never carried out, and that it was not may say what it was: only the one who made it reads the line.
                state.AddLog(new LogLine(null, new Dictionary<string, string?> { [playerId] = $"{state.PlayerById[playerId].Name}'s '{action.Label}' was skipped: {reason}" }));
                trace?.Add("do", "skipped", $"{NameOf(playerId)}'s '{action.Label}' was skipped: {reason}", path: ActionPath(action));
                continue;
            }
            RunEffect(action, scope!, playerId);
        }

        state.Submissions.Clear();
        Fire(RuleDef.Resolved, phase);
        _roundPlayed = phase.Id;
    }

    /// <summary>A simultaneous phase whose round has just been resolved: if the game stays in it, the next round begins.</summary>
    private string? _roundPlayed;

    /// <summary>
    /// Something happened to a phase (35.3): its rules for that run here and now, in order: those written on the phase, the
    /// definition's own, then those of pieces in play. (What happens while they run joins the queue, like anything else.)
    /// </summary>
    private void Fire(string happened, PhaseDef? phase, bool timeLimit = false)
    {
        if (phase is null) return;
        foreach (var (rule, self) in LiveRules.RulesFor(model, state, happened).ToList())
        {
            if ((rule.Phase is { } about && about != phase.Id) || !StillApplies(self)) continue;
            var scope = WithSelf(new Scope(null), self);
            if (!Holds(rule, scope, me: null)) continue;
            if (!timeLimit) _running = phase.Rules.Contains(rule) ? $"phase script '{phase.Id}'" : $"rule '{rule.Id}'";
            trace?.Add(happened == RuleDef.Entered || happened == RuleDef.Left || happened == RuleDef.Resumed ? "advance" : "do", "rule",
                $"Rule '{rule.Id}' ran because phase '{phase.Label}' was {(happened == RuleDef.Timeout ? "out of time" : happened)}.", rule.Id, rule.Path);
            Execute(rule.Do!, new Scope(scope), me: null);
        }
    }

    // ---- 3-6. Run until nothing is left to do ----

    /// <summary>Steps 3 to 6: react, settle, advance, repeat; then finish.</summary>
    private void Run()
    {
        while (!state.IsOver)
        {
            React();                                                    // 3
            if (state.IsOver) break;
            if (CheckWatches()) continue;                               // 3, again: a watched value changed, so its rule reacts
            if (state.Hold is null && FireFirstStandingRule()) continue; // 4 (paused while a change of turn is held), then back to 3
            if (state.PendingChange is not null) { Advance(); continue; } // 5, then back to 3
            if (_roundPlayed is { } round)                              // 5: the game stayed, so the stage is entered again
            {
                _roundPlayed = null;
                if (round != state.Phase) continue;
                Fire(RuleDef.Entered, model.PhaseById[round]);
                continue;
            }
            if (state.Finishing is not null) { HandOn(); continue; }    // everything has settled: the turn ends, then back to 3
            if (PassBlocked()) continue;                                // no rule dealt with a player who cannot move
            break;
        }
        Finish();                                                       // 6
    }

    /// <summary>A log line for each player passed over because they could not move; written after the line of the move.</summary>
    public List<string> Passed { get; } = [];

    /// <summary>
    /// The default for a player who cannot move (13.5): once every rule has had its say, a current player with no legal move
    /// while somebody else has one is passed over. A standing rule of the game's own runs first and so replaces this; when
    /// nobody can move nothing happens here.
    /// </summary>
    private bool PassBlocked()
    {
        if (state.Hold is not null || state.Prompts.Count > 0 || state.Timers.Count > 0 || state.Current is not { } current || Passed.Count >= state.Order.Count) return false;
        var phase = model.PhaseById[state.Phase];
        if (phase.Simultaneous || phase.Side is not null || phase.TimeLimit is not null || phase.EndTurn is { Anytime: true }
            || phase.Actions.Count == 0 || phase.Active.Node is not RefExpr { Name: "current" }) return false;
        try
        {
            bool Can(string id) => LegalActions.CanAct(model, state, id, new Budget(budget.Limits));
            if (Can(current) || !state.Order.Any(Can)) return false;
        }
        catch (RuleException)
        {
            return false; // a condition that cannot be worked out decides nothing
        }
        Passed.Add($"{NameOf(current)} cannot move");
        state.Finishing = current;
        HandOn();
        return true;
    }

    /// <summary>
    /// Applies <c>finishTurn()</c>: <c>current = next(current)</c>, unless something else has handed the turn on (or is holding
    /// it for "End turn") since it was asked.
    /// </summary>
    private void HandOn()
    {
        var from = state.Finishing;
        state.Finishing = null;
        if (state.Current != from || state.Hold is { HasCurrent: true }) return;
        _watchDirty = true;
        _running = "ending the turn";
        trace?.Add("advance", "endTurn", $"{NameOf(from!)}'s turn ended.");
        state.SetCurrent(Evaluator(null, allowRandom: false).Evaluate(new CallExpr("next", [new RefExpr("current")]), new Scope(null)) as string);
    }

    /// <summary>3. Runs triggered rules for each event in the order it happened; rules for one event run in definition order.</summary>
    private void React()
    {
        while (state.Events.Count > 0 && !state.IsOver)
        {
            var ev = state.Events.Dequeue();
            budget.Tick();
            if (ev is TurnChanged) _handedOn = true;
            if (ev is Changed { Owner: { Kind: Owner.Place, Id: var gone } } && !state.Zones.ContainsKey(gone) && state.PlaceOf(model, gone) is not { Link: not null })
                continue; // the space or link was taken off its board since
            var (kind, scope, me) = Describe(ev);
            foreach (var (rule, self) in LiveRules.RulesFor(model, state, kind).ToList())
            {
                if (!StillApplies(self) || !Watches(rule, ev, self)) continue;
                var local = WithSelf(WithThing(scope, rule, ev), self);
                if (!Holds(rule, local, me)) continue;
                _running = $"rule '{rule.Id}'";
                trace?.Add("react", "rule", $"Rule '{rule.Id}' ran because {EventText(ev)}.", rule.Id, rule.Path);
                budget.CountTriggeredFiring();
                Execute(rule.Do!, new Scope(local), me);
                if (state.IsOver) return;
            }
        }
    }

    /// <summary>4. Fires the first standing rule (definition order) whose condition holds; true means "go back to React".</summary>
    private bool FireFirstStandingRule()
    {
        foreach (var (rule, self) in LiveRules.RulesFor(model, state, RuleDef.Always))
        {
            budget.Tick();
            if (rule.TurnEnd && !_handedOn) continue; // settle: "turnEnd" rules wait until the turn is handed on
            var scope = WithSelf(new Scope(null), self);
            if (!Holds(rule, scope, me: null)) continue;
            _running = $"rule '{rule.Id}'";
            trace?.Add("settle", "rule", $"Standing rule '{rule.Id}' ran: its condition is true.", rule.Id, rule.Path);
            budget.CountStandingFiring();
            var ending = state.Finishing;
            state.Finishing = null;
            state.TurnGiven = false;
            Execute(rule.Do!, new Scope(scope), me: null);
            // A turn a standing rule ends is handed on at once: "whoever cannot move is skipped" is then false for the next.
            if (state.Finishing is not null) HandOn();
            else state.Finishing = state.TurnGiven ? null : ending;
            return true;
        }
        return false;
    }

    /// <summary>5. Applies the pending goto / enter / leave: the 'left' rules of the phase being left, then 'entered' or 'resumed'.</summary>
    private void Advance()
    {
        var change = state.PendingChange!;
        state.PendingChange = null;
        _roundPlayed = null; // a change of phase enters the next one itself
        _watchDirty = true;
        budget.CountPhaseChange();

        var leaving = state.Phase.Length == 0 ? null : model.PhaseById[state.Phase];
        state.PhaseDue = null; // the new phase's clock starts in step 6
        TraceAdvance(change, leaving);
        switch (change.Kind)
        {
            case PhaseChangeKind.Goto:
                Fire(RuleDef.Left, leaving);
                state.Phase = change.Target!;
                var first = state.Starting;
                state.Starting = false; // setup is over: the first stage is entered in the first turn
                if (first) Fire("started", model.PhaseById[state.Phase]);
                Fire(RuleDef.Entered, model.PhaseById[state.Phase]);
                break;

            case PhaseChangeKind.Enter:
                if (leaving is null) throw new RuleException("enter() needs a current phase to start on top of.");
                if (state.Stack.Count + 2 > budget.Limits.MaxPhaseDepth)
                    throw new RuleLimitException($"Rule limit exceeded: phases are stacked more than {budget.Limits.MaxPhaseDepth} deep.");
                state.Stack.Add(state.Phase); // the covered phase is suspended, not left: no 'left' rules
                state.Phase = change.Target!;
                Fire(RuleDef.Entered, model.PhaseById[state.Phase]);
                break;

            default: // Leave
                if (state.Stack.Count == 0) throw new RuleException("leave(): there is no phase beneath this one to return to.");
                Fire(RuleDef.Left, leaving);
                state.Phase = state.Stack[^1];
                state.Stack.RemoveAt(state.Stack.Count - 1);
                Fire(RuleDef.Resumed, model.PhaseById[state.Phase]);
                break;
        }
        state.Submissions.Clear(); // a phase change always starts a fresh round of submissions
        if (model.HasTurnEndRules && !_handedOn && _activeAtStart is { } before && !ActivePlayers().ToHashSet().SetEquals(before)) _handedOn = true;
    }

    /// <summary>6. Nothing is pending: the state is ready to save. When the game is over, records the scores.</summary>
    private void Finish()
    {
        state.Events.Clear(); // once the game is over nothing else is reacted to
        state.Finishing = null; // and no turn is handed on
        state.Purge();
        if (state.IsOver)
        {
            state.PendingChange = null;
            if (state.Phase.Length == 0) state.Phase = model.Phases[0].Id; // ended during setup: rest on the first phase, without entering it
            state.EndedBy ??= _running;
            RecordScores();
            state.PhaseDue = null;
            state.Timers.Clear();
            TraceGameOver();
            return;
        }
        StartPhaseClock();
        // A change of turn that is being held may leave the game in a phase with nothing to do; the held change moves it on.
        if (state.Hold is not null) return;
        var phase = model.PhaseById[state.Phase];
        if (phase.Actions.Count == 0)
            throw new StuckException($"The game is stuck: phase '{state.Phase}' has no actions and did not move on.");
        // Nobody to act (13.5): no player is active, no question is open, no clock is running and the phase has no side moves, so
        // no move could ever be made again. The move that would leave the game there is refused, and says why.
        if (state.Prompts.Count == 0 && state.NextDue is null && phase.Side is null && ActivePlayers().Count == 0)
            throw new StuckException($"The game is stuck: nobody is left to act in phase '{state.Phase}' ({NobodyBecause(phase)}), and nothing is waiting. "
                + "Add a rule for when that happens (on \"turn\" with current == null, or a standing rule), or end the game.");
    }

    private string NobodyBecause(PhaseDef phase) =>
        phase.Active.Node is not RefExpr { Name: "current" } ? "its 'active' names no player"
        : state.Order.Count == 0 ? "it is nobody's turn: every player has left the turn order, so next() gave nobody"
        : $"it is nobody's turn: 'current' was set to nothing{(_nobodyBy is null ? "" : $" by {_nobodyBy}")}";

    private void RecordScores()
    {
        if (model.Score is not { } score) return;
        var evaluator = Evaluator(null, allowRandom: false);
        var scores = new Dictionary<string, long>();
        foreach (var p in state.Players)
        {
            var scope = new Scope(null);
            scope.Declare("player", p.Id);
            scores[p.Id] = evaluator.Evaluate(score.Node, scope) as long?
                ?? throw new RuleException("result.score must give a whole number for every player.");
        }
        state.Scores = scores;
    }

    // ---- who may act ----

    /// <summary>True while the action being processed is a side move: taken by a player who is not active (31).</summary>
    private bool _sideMove;

    /// <summary>
    /// The actions a player who is not active may take in the current phase (format reference, 31): those of every <c>side</c> entry
    /// whose <c>who</c> names them, in the order written, each once. Empty for an active player, in a phase without side moves and
    /// once the game is over.
    /// </summary>
    public static IReadOnlyList<string> SideActions(GameModel model, GameState state, Budget budget, string playerId)
    {
        if (state.IsOver || model.PhaseById[state.Phase].Side is not { } side) return [];
        var actions = new List<string>();
        IRuleEvaluator? evaluator = null;
        foreach (var entry in side)
        {
            if (entry.Who is not null)
            {
                evaluator ??= RuleEvaluators.Create(model, state, budget, null, allowRandom: false);
                var value = evaluator.Evaluate(entry.Who.Node, new Scope(null));
                if (value is null) continue;
                if (!PlayerList(state, value is string id ? new List<object?> { id } : value, "A side move's 'who'").Contains(playerId)) continue;
            }
            foreach (var action in entry.Actions)
                if (!actions.Contains(action)) actions.Add(action);
        }
        return actions;
    }

    /// <summary>The players who may act in the current phase: its <c>active</c> expression, as player ids.</summary>
    public List<string> ActivePlayers() => ActivePlayers(model, state, budget);

    public static List<string> ActivePlayers(GameModel model, GameState state, Budget budget)
    {
        if (state.IsOver) return [];
        var value = RuleEvaluators.Create(model, state, budget, null, allowRandom: false)
            .Evaluate(model.PhaseById[state.Phase].Active.Node, new Scope(null));
        return value is null ? [] : PlayerList(state, value is string id ? new List<object?> { id } : value, "A phase's 'active'");
    }

    private List<string> PlayerList(object? value, string what) => PlayerList(state, value, what);

    private static List<string> PlayerList(GameState state, object? value, string what)
    {
        if (value is not List<object?> list) throw new RuleException($"{what} must give a list of players, not {Values.TypeName(value)}.");
        var ids = new List<string>();
        foreach (var item in list)
        {
            if (item is not string id || !state.PlayerById.ContainsKey(id)) throw new RuleException($"{what} must hold only players.");
            if (!ids.Contains(id)) ids.Add(id);
        }
        return ids;
    }

    // ---- helpers ----

    private IRuleEvaluator Evaluator(string? me, bool allowRandom) => RuleEvaluators.Create(model, state, budget, me, allowRandom);

    private void Execute(CompiledScript script, Scope scope, string? me)
    {
        _watchDirty = true;
        Evaluator(me, allowRandom: true).Execute(script.Statements, scope, _running);
        NoteNobody();
    }

    /// <summary>A rule written on a piece binds <c>self</c> to it (format reference, 15.2).</summary>
    private static Scope WithSelf(Scope scope, string? self)
    {
        if (self is null) return scope;
        var inner = new Scope(scope);
        inner.Declare("self", self);
        return inner;
    }

    /// <summary>A piece's rule stops applying when the piece was destroyed or has left play earlier in the same event.</summary>
    private bool StillApplies(string? self) =>
        self is null || (state.Location.ContainsKey(self) && LiveRules.IsLive(model, state, self));

    private bool Holds(RuleDef rule, Scope scope, string? me)
    {
        if (rule.If is null) return true;
        var value = Evaluator(me, allowRandom: false).Evaluate(rule.If.Node, scope);
        return value as bool? ?? throw new RuleException($"The 'if' of rule '{rule.Id}' must be true or false, not {Values.TypeName(value)}.");
    }

    /// <summary>The names an event binds for the rules that react to it (section 13.4).</summary>
    private (string Kind, Scope Scope, string? Me) Describe(GameEvent ev)
    {
        var scope = new Scope(null);
        switch (ev)
        {
            case Moved m:
                scope.Declare("piece", m.Piece);
                scope.Declare("from", m.From is null ? null : Values.FromKey(model, state, m.From));
                scope.Declare("to", m.To is null ? null : Values.FromKey(model, state, m.To));
                return ("moved", scope, null);
            case Changed c:
                // One shape for every owner (33.1): the game (thing is nothing), a player, a piece or a place.
                if (c.Owner.Kind == Owner.Player) scope.Declare("player", c.Owner.Id);
                var declared = model.HasPlaceDecls ? model.Var(state, c.Owner, c.Name)?.Declaration : null;
                scope.Declare("old", Seen(declared, c.Old));
                scope.Declare("new", Seen(declared, c.New));
                return ("changed", scope, null);
            case WatchChanged w:
                if (w.Player is not null)
                {
                    scope.Declare("player", w.Player);
                    scope.Declare("thing", w.Player);
                }
                scope.Declare("old", w.Old);
                scope.Declare("new", w.New);
                return ("changed", scope, null);
            case Acted a:
                scope.Declare("action", a.Action);
                return ("acted", scope, a.Player);
            case TurnChanged t:
                scope.Declare("previous", t.Previous);
                return ("turn", scope, null);
            case TimerFired f:
                scope.Declare("timer", f.Name);
                return ("timer", scope, null);
            default:
                throw new InvalidOperationException("Unknown event.");
        }
    }

    /// <summary>A stored value as rules see it: a place's key becomes the place.</summary>
    private object? Seen(PropertyDecl? declaration, object? stored) =>
        declaration is null ? stored : Declared.Read(declaration, stored, state, model);

    /// <summary>
    /// A changed rule gets <c>thing</c>: the player, piece or place whose value changed, or nothing for the game's.
    /// </summary>
    private Scope WithThing(Scope scope, RuleDef rule, GameEvent ev)
    {
        if (ev is not Changed c) return scope;
        var inner = new Scope(scope);
        inner.Declare("thing", c.Owner.Kind switch
        {
            Owner.Game => null,
            Owner.Place => Values.FromKey(model, state, c.Owner.Id),
            _ => c.Owner.Id,
        });
        return inner;
    }

    /// <summary>True when the rule reacts to this event: for a change, when it is a change of what the rule watches (21.2).</summary>
    private bool Watches(RuleDef rule, GameEvent ev, string? self) => ev switch
    {
        Changed c => model.Changes.Of(rule) is ValueTarget t && t.Kind == c.Owner.Kind && t.Name == c.Name
            && t.On == model.DeclaredOn(state, c.Owner) && (!t.OwnOnly || c.Owner.Id == self),
        WatchChanged w => self is null && rule.Id == w.RuleId && model.Changes.Of(rule) is WatchTarget,
        Acted a => rule.Action is null || rule.Action == a.Action,
        TimerFired f => rule.Timer == f.Name,
        _ => true,
    };
}
