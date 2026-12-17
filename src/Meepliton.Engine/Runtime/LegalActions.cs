namespace Meepliton.Engine;

/// <summary>One thing a player still has to give for an action that cannot be listed one button per combination.</summary>
/// <param name="Candidates">What may be chosen (value and display text), or null when the choice is not a list or depends on other inputs.</param>
/// <param name="Min">number: lowest value; pickMany and order: fewest items. Null when it depends on other inputs.</param>
internal sealed record RunnableInput(
    string Name, string Label, ParamKind Kind, IReadOnlyList<(object? Value, string Label)>? Candidates, long? Min, long? Max, int? MaxLength);

/// <summary>An action a player may take, with rule-typed parameter values.</summary>
/// <param name="Params">Every parameter for a plain action; only the picks made so far for an action with <paramref name="Inputs"/>.</param>
/// <param name="Inputs">The parameters left to fill in, or null for an action that is fully specified.</param>
/// <param name="Example">One completion found while checking that the action can be done, as wire values.</param>
/// <param name="Input">How the action may be taken other than by its button (format reference, 21.3); null for most actions and for the platform's own.</param>
internal sealed record RunnableAction(
    string Type, string Label, Dictionary<string, object?> Params, Dictionary<string, string> ParamLabels,
    IReadOnlyList<RunnableInput>? Inputs = null, Dictionary<string, object?>? Example = null, InputDef? Input = null);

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
    private readonly List<RunnableAction> _result = [];

    private LegalActions(CompiledGame game, GameState state, string player, EngineLimits limits, List<(string, bool)>? problems)
    {
        _model = game.Model;
        _state = state;
        _player = player;
        _limits = limits;
        _problems = problems;
        _budget = new Budget(limits);
        _evaluator = RuleEvaluators.Create(_model, state, _budget, player, allowRandom: false);
        _appearance = new CardAppearance(_model, state, _budget, player);
        _gate = new ActionGate(_model, state, _evaluator);
    }

    /// <summary>
    /// The actions <paramref name="playerId"/> may take, capped at the limit. Rule errors and limit hits are reported
    /// through <paramref name="problems"/>.
    /// </summary>
    public static List<RunnableAction> For(
        CompiledGame game, GameState state, string playerId, EngineLimits limits, List<(string Message, bool IsLimit)>? problems = null)
    {
        if (state.IsOver || !state.PlayerById.ContainsKey(playerId)) return [];
        if (PromptActions.Newest(state, playerId) is { } open)
        {
            var answers = PromptActions.For(game, state, open, limits, problems);
            if (open.PromptId != PromptInstance.EndTurn) answers.AddRange(Undo.Offer(game, state, playerId));
            return answers;
        }
        if (state.Prompts.Any(p => p.Blocks)) return [.. Undo.Offer(game, state, playerId)];
        try
        {
            if (!EvaluationCycle.ActivePlayers(game.Model, state, new Budget(limits)).Contains(playerId)) return [];
        }
        catch (RuleException e)
        {
            problems?.Add((e.Message, e is RuleLimitException));
            return [];
        }
        var lister = new LegalActions(game, state, playerId, limits, problems);
        lister.ListAll();
        lister.ListEndTurn();
        lister._result.AddRange(Undo.Offer(game, state, playerId));
        return lister._result;
    }

    /// <summary>A phase that lets the player end their turn early offers "End turn" among the choices.</summary>
    private void ListEndTurn()
    {
        if (_model.PhaseById[_state.Phase].EndTurn is { Anytime: true }) _result.Add(new RunnableAction(EvaluationCycle.EndTurnAction, "End turn", [], []));
    }

    private bool Full => _result.Count >= _limits.MaxLegalActions;

    private void ListAll()
    {
        try
        {
            foreach (var actionId in _model.PhaseById[_state.Phase].Actions)
            {
                Enumerate(_model.ActionById[actionId], 0, new Scope(null), []);
                if (Full) break;
            }
        }
        catch (RuleLimitException e)
        {
            _problems?.Add((e.Message, true));
        }
    }

    /// <summary>Walks the leading <c>pick</c> parameters one candidate at a time; the first other kind turns the rest into inputs.</summary>
    private void Enumerate(ActionDef action, int index, Scope scope, Dictionary<string, object?> chosen)
    {
        if (Full) return;
        if (index < action.Params.Count && action.Params[index].Kind != ParamKind.Pick)
        {
            ListWithInputs(action, index, scope, chosen);
            return;
        }
        if (index == action.Params.Count)
        {
            if (Guard(() => _gate.Refuse(action, scope) is null))
                _result.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), Input: action.Input));
            return;
        }

        var param = action.Params[index];
        List<object?> candidates;
        try
        {
            candidates = ActionInputs.Domain(param, _evaluator, _state, _budget, scope).Candidates;
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            _problems?.Add((e.Message, false));
            return;
        }
        foreach (var candidate in candidates)
        {
            var inner = new Scope(scope);
            inner.Declare(param.Name, candidate);
            chosen[param.Name] = candidate;
            Enumerate(action, index + 1, inner, chosen);
            if (Full) break;
        }
        chosen.Remove(param.Name);
    }

    /// <summary>Runs a yes/no rule check; a rule error is reported and counts as "no".</summary>
    private bool Guard(Func<bool> check)
    {
        try
        {
            return check();
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            _problems?.Add((e.Message, false));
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
                inputs.Add(dependsOnInput ? Describe(param, null) : Describe(param, ActionInputs.Domain(param, _evaluator, _state, _budget, scope)));
            }
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            _problems?.Add((e.Message, false));
            return;
        }

        var search = new Search(this, action);
        if (!search.Run(first, scope, out var example)) return;
        var completion = chosen.ToDictionary(kv => kv.Key, kv => Values.Wire(kv.Value));
        foreach (var (name, value) in example ?? []) completion[name] = value;
        _result.Add(new RunnableAction(action.Id, action.Label, new Dictionary<string, object?>(chosen), Labels(action, chosen), inputs,
            example is null ? null : completion, action.Input));
    }

    private RunnableInput Describe(ActionParamDef param, ParamDomain? d)
    {
        IReadOnlyList<(object?, string)>? candidates = null;
        long? min = null, max = null;
        if (d is not null)
        {
            if (param.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order)
                candidates = d.Candidates.Take(_limits.MaxLegalActions).Select(c => (c, Describe(c))).ToList();
            if (param.Kind is ParamKind.PickMany or ParamKind.Order or ParamKind.Number) (min, max) = (d.Min, d.Max);
        }
        return new RunnableInput(param.Name, param.Label, param.Kind, candidates, min, max, param.Kind == ParamKind.Text ? param.MaxLength : null);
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
                owner._problems?.Add((_error, false));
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
                    return owner._gate.Refuse(action, scope) is null;
                }
                catch (RuleException e) when (e is not RuleLimitException)
                {
                    _error ??= e.Message;
                    return false;
                }
            }
            var param = action.Params[index];
            var domain = ActionInputs.Domain(param, owner._evaluator, owner._state, owner._budget, scope);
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
            case LinkRef l when model.BoardById.TryGetValue(l.Board, out var declared) && state.Board(declared) is var board && board.LinkById.TryGetValue(l.Id, out var link):
                return board.SpaceById[link.From].Label + " – " + board.SpaceById[link.To].Label;
            case ZoneRef z:
                var bar = z.Key.IndexOf('|');
                var zoneId = bar < 0 ? z.Key : z.Key[..bar];
                return model.ZoneById.TryGetValue(zoneId, out var zone) ? zone.Label : z.Key;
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
        var me = new LegalActions(game, state, playerId, limits, problems);
        var first = 0;
        while (def.Params[first].Kind == ParamKind.Pick) first++;
        for (var attempt = 0; attempt < RandomAttempts; attempt++)
        {
            var scope = new Scope(null);
            var values = new Dictionary<string, object?>(action.Params);
            foreach (var (name, value) in action.Params) scope.Declare(name, value);
            var ok = true;
            for (var i = first; ok && i < def.Params.Count; i++)
            {
                var domain = ActionInputs.Domain(def.Params[i], me._evaluator, state, me._budget, scope);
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
