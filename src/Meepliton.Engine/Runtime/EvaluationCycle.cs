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
///            in order and run afterAll.
/// 3. React   run triggered rules for each thing that happened, in the order it happened; for one event,
///            rules run in definition order. Things that happen during a rule join the queue.
/// 4. Settle  evaluate standing rules in definition order; when one fires, go back to 3.
/// 5. Advance apply a pending goto / enter / leave (onExit, then onEnter or onResume) and go back to 3.
/// 6. Finish  when nothing is pending, save. If endGame was called the game is over.
/// </code>
/// </summary>
internal sealed class EvaluationCycle(GameModel model, GameState state, Budget budget)
{
    // ---- entry points ----

    /// <summary>Starts a game: setup, then the first phase's onEnter, then steps 3-6 like any action.</summary>
    public void StartGame()
    {
        if (model.Setup is { } setup) Execute(setup, new Scope(null), me: null);
        if (state.PendingChange is null && !state.IsOver) state.PendingChange = new PhaseChange(PhaseChangeKind.Goto, model.Phases[0].Id);
        Run();
    }

    /// <summary>Processes one player action. Returns why it was rejected, or null when it was accepted.</summary>
    public string? Process(string playerId, ActionRequest request)
    {
        if (Check(playerId, request, out var action, out var scope) is { } rejection) return rejection;   // 1
        Do(playerId, action!, scope!);                                                                     // 2
        Run();                                                                                             // 3-6
        state.Turn++;
        return null;
    }

    // ---- 1. Check ----

    private string? Check(string playerId, ActionRequest request, out ActionDef? action, out Scope? scope)
    {
        action = null;
        scope = null;
        if (state.IsOver) return "The game is over.";
        if (!state.PlayerById.ContainsKey(playerId)) return "You are not a player in this game.";
        if (!model.ActionById.TryGetValue(request.Type, out action)) return $"Unknown action '{request.Type}'.";
        if (!model.PhaseById[state.Phase].Actions.Contains(action.Id)) return "That action isn't available right now.";
        if (!ActivePlayers().Contains(playerId)) return "It's not your turn.";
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
            var domain = ActionInputs.Domain(p, check, state, budget, scope);
            if (!ActionInputs.TryBind(domain, value, state, StaleReason(action), out var bound, out var problem)) return problem;
            scope.Declare(p.Name, bound);
        }
        return new ActionGate(model, state, check).Refuse(action, scope)?.Message;
    }

    /// <summary>
    /// What to say when a picked value is no longer a candidate: the action's own <c>stale</c> message, or, when several
    /// players may act in turn-free order (a race, not a simultaneous phase), that the thing is gone.
    /// </summary>
    private Func<string?> StaleReason(ActionDef action) =>
        () => action.Stale ?? (!model.PhaseById[state.Phase].Simultaneous && ActivePlayers().Count > 1 ? "Too late — that is no longer available." : null);

    // ---- 2. Do ----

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
        if (active.All(state.Submissions.ContainsKey)) ResolveSubmissions(phase);
    }

    private void RunEffect(ActionDef action, Scope scope, string playerId)
    {
        Evaluator(playerId, allowRandom: true).Execute(action.Effect.Statements, new Scope(scope));
        state.Events.Enqueue(new Acted(playerId, action.Id));
    }

    /// <summary>
    /// Resolves locked-in submissions one at a time in <c>resolveOrder</c> (default <c>order</c>), each re-checked:
    /// one that is no longer allowed is skipped and logged. Submitters missing from the order resolve afterwards,
    /// in seat order. Then <c>afterAll</c> runs.
    /// </summary>
    private void ResolveSubmissions(PhaseDef phase)
    {
        var order = phase.ResolveOrder is { } expression
            ? PlayerList(Evaluator(null, allowRandom: false).Evaluate(expression.Node, new Scope(null)), "resolveOrder")
            : [.. state.Order];
        order.AddRange(state.Players.Select(p => p.Id).Where(id => state.Submissions.ContainsKey(id) && !order.Contains(id)));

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
                state.AddLog($"{state.PlayerById[playerId].Name}'s '{action.Label}' was skipped: {reason}");
                continue;
            }
            RunEffect(action, scope!, playerId);
        }

        state.Submissions.Clear();
        if (phase.AfterAll is { } afterAll) Execute(afterAll, new Scope(null), me: null);
    }

    // ---- 3-6. Run until nothing is left to do ----

    /// <summary>Steps 3 to 6: react, settle, advance, repeat; then finish.</summary>
    private void Run()
    {
        while (!state.IsOver)
        {
            React();                                                    // 3
            if (state.IsOver) break;
            if (FireFirstStandingRule()) continue;                      // 4, then back to 3
            if (state.PendingChange is not null) { Advance(); continue; } // 5, then back to 3
            break;
        }
        Finish();                                                       // 6
    }

    /// <summary>3. Runs triggered rules for each event in the order it happened; rules for one event run in definition order.</summary>
    private void React()
    {
        while (state.Events.Count > 0 && !state.IsOver)
        {
            var ev = state.Events.Dequeue();
            budget.Tick();
            var (kind, scope, me) = Describe(ev);
            foreach (var (rule, self) in LiveRules.RulesFor(model, state, kind).ToList())
            {
                if (!StillApplies(self) || !Watches(rule, ev)) continue;
                var local = WithSelf(scope, self);
                if (!Holds(rule, local, me)) continue;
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
            var scope = WithSelf(new Scope(null), self);
            if (!Holds(rule, scope, me: null)) continue;
            budget.CountStandingFiring();
            Execute(rule.Do!, new Scope(scope), me: null);
            return true;
        }
        return false;
    }

    /// <summary>5. Applies the pending goto / enter / leave: onExit of the phase being left, then onEnter or onResume.</summary>
    private void Advance()
    {
        var change = state.PendingChange!;
        state.PendingChange = null;
        budget.CountPhaseChange();

        var leaving = state.Phase.Length == 0 ? null : model.PhaseById[state.Phase];
        switch (change.Kind)
        {
            case PhaseChangeKind.Goto:
                RunPhaseScript(leaving?.OnExit);
                state.Phase = change.Target!;
                RunPhaseScript(model.PhaseById[state.Phase].OnEnter);
                break;

            case PhaseChangeKind.Enter:
                if (leaving is null) throw new RuleException("enter() needs a current phase to start on top of.");
                if (state.Stack.Count + 2 > budget.Limits.MaxPhaseDepth)
                    throw new RuleLimitException($"Rule limit exceeded: phases are stacked more than {budget.Limits.MaxPhaseDepth} deep.");
                state.Stack.Add(state.Phase); // the covered phase is suspended, not exited: no onExit
                state.Phase = change.Target!;
                RunPhaseScript(model.PhaseById[state.Phase].OnEnter);
                break;

            default: // Leave
                if (state.Stack.Count == 0) throw new RuleException("leave(): there is no phase beneath this one to return to.");
                RunPhaseScript(leaving!.OnExit);
                state.Phase = state.Stack[^1];
                state.Stack.RemoveAt(state.Stack.Count - 1);
                RunPhaseScript(model.PhaseById[state.Phase].OnResume);
                break;
        }
        state.Submissions.Clear(); // a phase change always starts a fresh round of submissions
    }

    /// <summary>6. Nothing is pending: the state is ready to save. When the game is over, records the scores.</summary>
    private void Finish()
    {
        state.Events.Clear(); // once the game is over nothing else is reacted to
        if (state.IsOver)
        {
            state.PendingChange = null;
            RecordScores();
            return;
        }
        if (model.PhaseById[state.Phase].Actions.Count == 0)
            throw new RuleException($"The game is stuck: phase '{state.Phase}' has no actions and did not move on.");
    }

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

    private void Execute(CompiledScript script, Scope scope, string? me) =>
        Evaluator(me, allowRandom: true).Execute(script.Statements, scope);

    private void RunPhaseScript(CompiledScript? script)
    {
        if (script is not null) Execute(script, new Scope(null), me: null);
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
                scope.Declare("to", Values.FromKey(model, state, m.To));
                return ("moved", scope, null);
            case Changed c:
                if (c.Player is not null) scope.Declare("player", c.Player);
                scope.Declare("old", c.Old);
                scope.Declare("new", c.New);
                return ("changed", scope, null);
            case Acted a:
                scope.Declare("action", a.Action);
                return ("acted", scope, a.Player);
            case TurnChanged t:
                scope.Declare("previous", t.Previous);
                return ("turn", scope, null);
            default:
                throw new InvalidOperationException("Unknown event.");
        }
    }

    private static bool Watches(RuleDef rule, GameEvent ev) => ev switch
    {
        Changed c => rule.Var == c.Var,
        Acted a => rule.Action is null || rule.Action == a.Action,
        _ => true,
    };
}
