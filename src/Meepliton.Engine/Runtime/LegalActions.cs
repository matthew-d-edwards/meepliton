using System.Text.Json;
namespace Meepliton.Engine;

/// <summary>One thing a player still has to give for an action that cannot be listed one button per combination.</summary>
/// <param name="Candidates">What may be chosen (value and display text), or null when the choice is not a list or depends on other inputs.</param>
/// <param name="Min">number: lowest value; pickMany and order: fewest items. Null when it depends on other inputs.</param>
/// <param name="Bounds">amounts: the least and most of each candidate (kind), in the candidates' order.</param>
/// <param name="Route">route: where it starts and the steps it can be built from.</param>
internal sealed record RunnableInput(
    string Name, string Label, ParamKind Kind, IReadOnlyList<(object? Value, string Label)>? Candidates, long? Min, long? Max, int? MaxLength,
    IReadOnlyList<(long Min, long Max)>? Bounds = null, RunnableRoute? Route = null);

/// <summary>What a client needs to build a route link by link (format reference, 29.5): the start, the steps, where it stops and may finish.</summary>
internal sealed record RunnableRoute(
    string From, IReadOnlyList<(string Link, string From, string To, string Label)> Steps, IReadOnlyList<string> Stops,
    IReadOnlyList<string>? Ends, bool Revisit);

/// <summary>An action a player may take, with rule-typed parameter values.</summary>
/// <param name="Params">Every parameter for a plain action; only the picks made so far for an action with <paramref name="Inputs"/>.</param>
/// <param name="Inputs">The parameters left to fill in, or null for an action that is fully specified.</param>
/// <param name="Example">One completion found while checking that the action can be done, as wire values.</param>
/// <param name="Input">How the action may be taken other than by its button (format reference, 21.3); null for most actions and for the platform's own.</param>
/// <param name="Side">True for a side move: the player is not active, and the phase lets them do this anyway (31).</param>
/// <param name="Reason">Set only on a refused choice (13.7): why it may not be taken.</param>
/// <param name="Backs">For each parameter that offers a piece the viewer cannot see, the place its back is in.</param>
internal sealed record RunnableAction(
    string Type, string Label, Dictionary<string, object?> Params, Dictionary<string, string> ParamLabels,
    IReadOnlyList<RunnableInput>? Inputs = null, Dictionary<string, object?>? Example = null, InputDef? Input = null, bool Side = false, string? Reason = null,
    Dictionary<string, string>? Backs = null);

/// <summary>Filled in by a listing: whether it was cut short, and why (format reference, 24.1).</summary>
internal sealed class ListingNote
{
    public const string Count = "count";
    public const string Steps = "steps";

    /// <summary>
    /// Null for a complete list. <see cref="Count"/>: the list is full and at least one more move exists (or could not be ruled out
    /// within the step budget). <see cref="Steps"/>: the step budget ran out before the list was full.
    /// </summary>
    public string? Cut { get; private set; }

    public void Mark(string reason)
    {
        if (Cut != Steps) Cut = reason;
    }

    public static string? Message(string? cut, EngineLimits limits) => cut switch
    {
        Count => $"Only the first {limits.MaxLegalActions:N0} moves are listed; there may be more, and a move that is not listed can still be played.",
        Steps => $"Listing the moves took more than {limits.MaxSteps:N0} steps, so the list stops early; a move that is not listed can still be played.",
        _ => null,
    };
}

/// <summary>
/// Lists what a player may do right now. An action made only of <c>pick</c> parameters is listed once per combination;
/// an action with any other kind is listed once, with its <see cref="RunnableAction.Inputs"/>, and only when a completion
/// that passes every requirement exists, as far as a search of <see cref="SearchBudget"/> completions can tell (15.1).
/// </summary>
internal sealed class LegalActions
{
    /// <summary>How many candidate completions are tried before an action is listed without a guarantee.</summary>
    public const int SearchBudget = 2_000;

    /// <summary>How many random completions a bot tries before giving up on an action.</summary>
    private const int RandomAttempts = 40;

    private readonly GameModel _model;
    private readonly GameState _state;
    private readonly EngineLimits _limits;
    private readonly Budget _budget;
    private readonly IRuleEvaluator _evaluator;
    private readonly CardAppearance _appearance;
    private readonly ActionGate _gate;
    private readonly string _player;
    private readonly List<(string Message, bool IsLimit)>? _problems;
    private readonly ListingNote? _note;
    private readonly List<RunnableAction> _result = [];
    /// <summary>Set in a refused listing, which collects these instead of <see cref="_result"/>.</summary>
    private readonly List<RunnableAction>? _refused;
    /// <summary>Set with it: the look that limits its choices to what the player sees (33.2).</summary>
    private readonly IRuleEvaluator? _look;

    private LegalActions(GameModel model, GameState state, string player, EngineLimits limits, List<(string, bool)>? problems, ListingNote? note = null, Budget? budget = null, HiddenIds? asSeen = null)
    {
        _note = note;
        _model = model;
        _state = state;
        _player = player;
        _limits = limits;
        _problems = problems;
        _budget = budget ?? new Budget(limits);
        _evaluator = RuleEvaluators.Create(_model, state, _budget, player, allowRandom: false);
        _look = asSeen is null ? null : new Interpreter(_model, state, _budget, player, allowRandom: false) { Viewer = asSeen };
        _refused = asSeen is null ? null : [];
        _appearance = new CardAppearance(_model, state, _budget, player);
        _gate = new ActionGate(_model, state, _evaluator);
    }

    /// <summary>
    /// The actions <paramref name="playerId"/> may take, capped at the limit. Rule errors and limit hits are reported
    /// through <paramref name="problems"/>; a list that was cut short is marked on <paramref name="note"/>.
    /// With <paramref name="asSeen"/>, lists instead the choices the player is refused, each with its reason (13.7): a choice is
    /// listed only when the player's own look at the table offers it too, and the reason is the one that refuses it if sent.
    /// </summary>
    public static List<RunnableAction> For(
        CompiledGame game, GameState state, string playerId, EngineLimits limits, List<(string Message, bool IsLimit)>? problems = null,
        ListingNote? note = null, HiddenIds? asSeen = null)
    {
        if (state.IsOver || !state.PlayerById.ContainsKey(playerId)) return [];
        if (asSeen is not null && (PromptActions.Newest(state, playerId) is not null || state.Prompts.Any(p => p.Blocks))) return [];
        if (PromptActions.Newest(state, playerId) is { } open)
        {
            var answers = PromptActions.For(game, state, open, limits, problems, note);
            if (open.PromptId != PromptInstance.EndTurn) answers.AddRange(Undo.Offer(game, state, playerId));
            return answers;
        }
        if (state.Prompts.Any(p => p.Blocks)) return [.. Undo.Offer(game, state, playerId)];
        IReadOnlyList<string>? side = null;
        try
        {
            var budget = new Budget(limits);
            if (!EvaluationCycle.ActivePlayers(game.Model, state, budget).Contains(playerId))
            {
                // Not their turn: only what the phase lets them do on the side (31), and never "End turn" or "Take back".
                side = EvaluationCycle.SideActions(game.Model, state, budget, playerId);
                if (side.Count == 0) return [];
            }
        }
        catch (RuleException e)
        {
            problems?.Add((e.Message, e is RuleLimitException));
            return [];
        }
        var lister = new LegalActions(game.Model, state, playerId, limits, problems, note, asSeen: asSeen);
        if (side is not null)
        {
            lister.ListAll(side);
            return lister._refused ?? lister._result.Select(a => a with { Side = true }).ToList();
        }
        lister.ListAll(game.Model.PhaseById[state.Phase].Actions);
        lister.ListEndTurn();
        lister._result.AddRange(Undo.Offer(game, state, playerId));
        return lister._refused ?? lister._result;
    }

    /// <summary>
    /// <c>canAct(player)</c> (format reference, 13.5): would the player have a move in the current phase if they were to act? True too while
    /// any question is open (someone still has something to do). Stops at the first legal move and charges the caller's step budget.
    /// </summary>
    public static bool CanAct(GameModel model, GameState state, string playerId, Budget budget)
    {
        if (budget.Probing) throw new RuleException("canAct() cannot be used in what decides whether a move is allowed.");
        if (state.IsOver) return false;
        if (state.Prompts.Count > 0 || state.Phase.Length == 0) return true; // a question is open, or play has not begun
        var problems = new List<(string Message, bool IsLimit)>();
        var lister = new LegalActions(model, state, playerId, budget.Limits with { MaxLegalActions = 1 }, problems, budget: budget);
        budget.Probing = true;
        try
        {
            foreach (var actionId in model.PhaseById[state.Phase].Actions)
                lister.Enumerate(model.ActionById[actionId], 0, new Scope(null), []);
        }
        finally
        {
            budget.Probing = false;
        }
        if (lister._result.Count > 0) return true;
        return problems.Count == 0 ? false : throw new RuleException(problems[0].Message);
    }

    /// <summary>A phase that lets the player end their turn early offers "End turn" among the choices.</summary>
    private void ListEndTurn()
    {
        if (_model.PhaseById[_state.Phase].EndTurn is { Anytime: true }) _result.Add(new RunnableAction(EvaluationCycle.EndTurnAction, "End turn", [], []));
    }

    private bool Full => _result.Count >= _limits.MaxLegalActions;

    /// <summary>Set once the list is full and one more legal move has been found: nothing further is looked at.</summary>
    private bool _stop;

    /// <summary>A rule error met while listing. Once the list is full nothing more is reported: what lies past the cap was never looked at before.</summary>
    private void Report(string message)
    {
        if (!Full) _problems?.Add((message, false));
    }

    /// <summary>A legal move that does not fit: the list is marked as cut and the listing ends.</summary>
    private void Overflow()
    {
        _note?.Mark(ListingNote.Count);
        _stop = true;
    }

    private void ListAll(IReadOnlyList<string> actions)
    {
        try
        {
            foreach (var actionId in actions)
                Enumerate(_model.ActionById[actionId], 0, new Scope(null), []);
        }
        catch (RuleLimitException e)
        {
            // A full list that ran out of steps while looking for one more move is cut by its size, as it always was: no problem is reported.
            if (Full) _note?.Mark(ListingNote.Count);
            else
            {
                _problems?.Add((e.Message, true));
                _note?.Mark(ListingNote.Steps);
            }
        }
    }

    /// <summary>Walks the leading <c>pick</c> parameters one candidate at a time; the first other kind turns the rest into inputs.</summary>
    private void Enumerate(ActionDef action, int index, Scope scope, Dictionary<string, object?> chosen)
    {
        if (_stop || (Full && _note is null)) return; // nobody asked whether more exist: stop at the cap, as before
        if (index < action.Params.Count && action.Params[index].Kind != ParamKind.Pick)
        {
            ListWithInputs(action, index, scope, chosen);
            return;
        }
        if (index == action.Params.Count)
        {
            Refusal? no = null;
            var allowed = Guard(() => (no = _gate.Refuse(action, scope)) is null);
            if (_refused is not null)
            {
                if (no is null) return;
                _refused.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), Reason: no.Message));
                _stop = _refused.Count >= _limits.MaxLegalActions;
                return;
            }
            if (!allowed) return;
            if (Full) Overflow();
            else _result.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), Input: action.Input));
            return;
        }

        var param = action.Params[index];
        List<object?> candidates;
        try
        {
            candidates = ActionInputs.Domain(param, _evaluator, _model, _state, _budget, scope).Candidates;
            if (_look is not null)
            {
                var seen = ActionInputs.Domain(param, _look, _model, _state, _budget, scope).Candidates.Select(Key).ToHashSet();
                candidates = candidates.Where(c => seen.Contains(Key(c))).ToList();
            }
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            Report(e.Message);
            return;
        }
        foreach (var candidate in candidates)
        {
            var inner = new Scope(scope);
            inner.Declare(param.Name, candidate);
            chosen[param.Name] = candidate;
            Enumerate(action, index + 1, inner, chosen);
            if (_stop || (Full && _note is null)) break;
        }
        chosen.Remove(param.Name);
    }

    private static string Key(object? value) => JsonSerializer.Serialize(Values.Wire(value));

    /// <summary>Runs a yes/no rule check; a rule error is reported and counts as "no".</summary>
    private bool Guard(Func<bool> check)
    {
        try
        {
            return check();
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            Report(e.Message);
            return false;
        }
    }

    private Dictionary<string, string> Labels(ActionDef action, Dictionary<string, object?> chosen) =>
        action.Params.Where(p => chosen.ContainsKey(p.Name)).ToDictionary(p => p.Name, p => Describe(chosen[p.Name]));

    // ---- actions with inputs ----

    private void ListWithInputs(ActionDef action, int first, Scope scope, Dictionary<string, object?> chosen)
    {
        var pending = action.Params.Skip(first).Select(p => p.Name).ToHashSet();
        var inputs = new List<RunnableInput>();
        try
        {
            for (var i = first; i < action.Params.Count; i++)
            {
                var param = action.Params[i];
                var dependsOnInput = AstNames.Referenced(param.Expressions.Select(e => e.Node)).Overlaps(pending);
                inputs.Add(dependsOnInput ? Describe(param, null) : Describe(param, ActionInputs.Domain(param, _evaluator, _model, _state, _budget, scope)));
            }
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            Report(e.Message);
            return;
        }

        var search = new Search(this, action);
        var found = search.Run(first, scope, out var example);
        if (_refused is not null)
        {
            // Refused only when nothing at all could be entered. With a range that holds nothing, only what does not ask about
            // the inputs can say why.
            if (found) return;
            var reason = search.Reason;
            if (reason is null) Guard(() => (reason = _gate.Refuse(action, scope, pending)?.Message) is null);
            if (reason is null) return;
            _refused.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), Reason: reason));
            _stop = _refused.Count >= _limits.MaxLegalActions;
            return;
        }
        if (!found) return;
        if (Full)
        {
            Overflow();
            return;
        }
        var completion = chosen.ToDictionary(kv => kv.Key, kv => Values.Wire(kv.Value));
        foreach (var (name, value) in example ?? []) completion[name] = value;
        _result.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), inputs,
            example is null ? null : completion, action.Input));
    }

    private RunnableInput Describe(ActionParamDef param, ParamDomain? d) => DescribeInput(param, d, Describe, _limits, _note);

    /// <summary>
    /// What a client is told about one input: its candidates, counts or range, the kinds and bounds of an <c>amounts</c>, the steps of
    /// a <c>route</c>. With no domain (it depends on inputs not yet given) only the name and kind are told.
    /// </summary>
    public static RunnableInput DescribeInput(ActionParamDef param, ParamDomain? d, Func<object?, string> describe, EngineLimits limits, ListingNote? note)
    {
        IReadOnlyList<(object?, string)>? candidates = null;
        IReadOnlyList<(long, long)>? bounds = null;
        RunnableRoute? route = null;
        long? min = null, max = null;
        if (d is not null)
        {
            if (param.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && param.Start is null)
            {
                if (d.Candidates.Count > limits.MaxLegalActions) note?.Mark(ListingNote.Count);
                candidates = d.Candidates.Take(limits.MaxLegalActions).Select(c => (c, describe(c))).ToList();
            }
            if (param.Kind is ParamKind.PickMany or ParamKind.Order or ParamKind.Number or ParamKind.Amounts) (min, max) = (d.Min, d.Max);
            if (d.Amounts is { } amounts)
            {
                candidates = amounts.Keys.Select(k => (k, describe(k))).ToList();
                bounds = amounts.Keys.Select((_, i) => (amounts.Min[i], amounts.Max[i])).ToList();
            }
            if (d.Route is { } r)
            {
                if (r.Steps.Count > limits.MaxLegalActions) note?.Mark(ListingNote.Count);
                route = new RunnableRoute(
                    r.KeyOf(r.Start),
                    r.Steps.Take(limits.MaxLegalActions).Select(s =>
                    {
                        var value = r.ValueOf(s.Link);
                        return (Values.Wire(value) as string ?? Values.Str(value), r.KeyOf(s.From), r.KeyOf(s.To), describe(value));
                    }).ToList(),
                    r.Stops.Select(r.KeyOf).ToList(), r.Ends?.Select(r.KeyOf).ToList(), r.Revisit);
            }
        }
        return new RunnableInput(param.Name, param.Label, param.Kind, candidates, min, max, param.Kind == ParamKind.Text ? param.MaxLength : null, bounds, route);
    }

    /// <summary>
    /// Looks for one completion of the inputs that passes every requirement. Found: the action is listed. Not found
    /// after trying every value: it is not. Budget spent (or free text, which cannot be enumerated): listed, unproven.
    /// </summary>
    private sealed class Search(LegalActions owner, ActionDef action)
    {
        private int _tried;
        private bool _exhaustive = true;
        private string? _error;
        private readonly Dictionary<string, object?> _found = [];

        /// <summary>Why the first completion tried was not allowed.</summary>
        public string? Reason { get; private set; }

        public bool Run(int first, Scope scope, out Dictionary<string, object?>? example)
        {
            example = null;
            if (Walk(first, scope))
            {
                example = _found;
                return true;
            }
            if (_error is not null)
            {
                owner.Report(_error);
                return false;
            }
            return !_exhaustive;
        }

        private bool Walk(int index, Scope scope)
        {
            if (index == action.Params.Count)
            {
                _tried++;
                try
                {
                    var no = owner._gate.Refuse(action, scope);
                    Reason ??= no?.Message;
                    return no is null;
                }
                catch (RuleException e) when (e is not RuleLimitException)
                {
                    _error ??= e.Message;
                    return false;
                }
            }
            var param = action.Params[index];
            var domain = ActionInputs.Domain(param, owner._evaluator, owner._model, owner._state, owner._budget, scope);
            if (!ActionInputs.IsExhaustive(domain)) _exhaustive = false;
            foreach (var value in ActionInputs.Samples(domain))
            {
                var inner = new Scope(scope);
                inner.Declare(param.Name, value);
                if (Walk(index + 1, inner))
                {
                    _found[param.Name] = Values.Wire(value);
                    return true;
                }
                if (_tried >= SearchBudget)
                {
                    _exhaustive = false;
                    return false;
                }
            }
            if (!ActionInputs.IsExhaustive(domain)) _exhaustive = false; // a listing of routes that stopped at its bound
            return false;
        }
    }

    // ---- display text ----

    /// <summary>Display text for an action parameter value: a card label, player name, space label, or the value as text.</summary>
    private string Describe(object? value) => Describe(value, _model, _state, _appearance);

    public static string Describe(object? value, GameModel model, GameState state, CardAppearance appearance)
    {
        switch (value)
        {
            case ZoneRef z when state.PlaceOf(model, z.Key) is { Space: { } space }:
                return space.Label;
            case LinkRef l when state.BoardAt(model, l.Board) is { } board && board.LinkById.TryGetValue(l.Id, out var link):
                return board.SpaceById[link.From].Label + " – " + board.SpaceById[link.To].Label;
            case ZoneRef z:
                return model.Where(z.Key).Container?.Label ?? z.Key;
            case string s when state.PlayerById.TryGetValue(s, out var player): return player.Name;
            case string s when state.Components.ContainsKey(s): return appearance.Of(s).Label;
            case List<object?> list: return string.Join(", ", list.Select(x => Describe(x, model, state, appearance)));
            default: return Values.Str(value);
        }
    }

    // ---- bots ----

    /// <summary>
    /// Fills in the inputs of a listed action at random and validly, trying a bounded number of times and then falling
    /// back to the completion the listing found. Null when no completion could be made. Gives wire values.
    /// </summary>
    public static Dictionary<string, object?>? Complete(
        CompiledGame game, GameState state, string playerId, RunnableAction action, Func<ulong, ulong> below, EngineLimits limits,
        List<(string Message, bool IsLimit)>? problems)
    {
        if (action.Type == EvaluationCycle.AnswerAction) return PromptActions.Complete(game, state, playerId, action, below, limits);
        var def = game.Model.ActionById[action.Type];
        var me = new LegalActions(game.Model, state, playerId, limits, problems);
        var first = 0;
        while (first < def.Params.Count && def.Params[first].Kind == ParamKind.Pick) first++;
        for (var attempt = 0; attempt < RandomAttempts; attempt++)
        {
            var scope = new Scope(null);
            var values = new Dictionary<string, object?>(action.Params);
            foreach (var (name, value) in action.Params) scope.Declare(name, value);
            var ok = true;
            for (var i = first; ok && i < def.Params.Count; i++)
            {
                var domain = ActionInputs.Domain(def.Params[i], me._evaluator, game.Model, state, me._budget, scope);
                ok = ActionInputs.TryRandom(domain, below, state, out var value);
                scope.Declare(def.Params[i].Name, value);
                values[def.Params[i].Name] = value;
            }
            if (ok && me.Guard(() => me._gate.Refuse(def, scope) is null))
                return values.ToDictionary(kv => kv.Key, kv => Values.Wire(kv.Value));
        }
        return action.Example;
    }
}
