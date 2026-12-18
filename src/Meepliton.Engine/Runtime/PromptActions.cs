namespace Meepliton.Engine;

/// <summary>What a player can do while a question is open for them: the answers (format reference, 20.5), as legal actions.</summary>
internal static class PromptActions
{
    /// <summary>The choice of the built-in end-of-turn question that takes the move back (same as <c>$undo</c>).</summary>
    public const string BackChoice = "back";

    /// <summary>The question a player must answer first (the newest one open for them), or null.</summary>
    public static PromptInstance? Newest(GameState state, string player) => state.Prompts.LastOrDefault(p => p.Player == player);

    /// <summary>The answers on offer for an open question. A question that asks for a value is one action with <see cref="RunnableAction.Inputs"/>.</summary>
    public static List<RunnableAction> For(CompiledGame game, GameState state, PromptInstance open, EngineLimits limits, List<(string Message, bool IsLimit)>? problems,
        ListingNote? note = null)
    {
        var model = game.Model;
        RunnableAction Answer(string choice, string label) =>
            new(EvaluationCycle.AnswerAction, label, new Dictionary<string, object?> { ["prompt"] = open.Id, ["choice"] = choice }, []);

        if (open.PromptId == PromptInstance.Confirm) return [Answer("yes", "Yes"), Answer("no", "No")];
        if (open.PromptId == PromptInstance.EndTurn)
        {
            var end = new List<RunnableAction> { Answer("end", "End turn") };
            if (Undo.For(model, state, open.Player) is { } back) end.Add(Answer(BackChoice, back.Label));
            return end;
        }
        if (!model.PromptById.TryGetValue(open.PromptId, out var def)) return [];
        if (def.Input is null) return def.Choices.Select(c => Answer(c.Id, c.Label)).ToList();
        try
        {
            var budget = new Budget(limits);
            var domain = ActionInputs.Domain(def.Input, RuleEvaluators.Create(model, state, budget, open.Player, allowRandom: false), state, budget, PromptHost.ArgScope(def, open.Args));
            var look = new CardAppearance(model, state, budget, open.Player);
            if (def.Input.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order && domain.Candidates.Count > limits.MaxLegalActions)
                note?.Mark(ListingNote.Count);
            if (def.Input.Kind == ParamKind.Pick)
            {
                // Choosing one piece is listed once per candidate, like an action with a pick parameter.
                return domain.Candidates.Take(limits.MaxLegalActions).Select(c => new RunnableAction(
                    EvaluationCycle.AnswerAction, LegalActions.Describe(c, model, state, look),
                    new Dictionary<string, object?> { ["prompt"] = open.Id, [PromptDef.InputName] = c }, [])).ToList();
            }
            var input = Describe(def.Input, domain, model, state, look, limits);
            return [new RunnableAction(EvaluationCycle.AnswerAction, open.Text, new Dictionary<string, object?> { ["prompt"] = open.Id }, [], [input])];
        }
        catch (RuleException e) when (e is not RuleLimitException)
        {
            problems?.Add((e.Message, false));
            return [];
        }
    }

    private static RunnableInput Describe(ActionParamDef param, ParamDomain d, GameModel model, GameState state, CardAppearance look, EngineLimits limits)
    {
        IReadOnlyList<(object?, string)>? candidates = null;
        long? min = null, max = null;
        if (param.Kind is ParamKind.Pick or ParamKind.PickMany or ParamKind.Order)
            candidates = d.Candidates.Take(limits.MaxLegalActions).Select(c => (c, LegalActions.Describe(c, model, state, look))).ToList();
        if (param.Kind is ParamKind.PickMany or ParamKind.Order or ParamKind.Number) (min, max) = (d.Min, d.Max);
        return new RunnableInput(param.Name, param.Label, param.Kind, candidates, min, max, param.Kind == ParamKind.Text ? param.MaxLength : null);
    }

    /// <summary>For bots: a random valid value for the input of an open question (wire values), or null when none can be made.</summary>
    public static Dictionary<string, object?>? Complete(CompiledGame game, GameState state, string player, RunnableAction action, Func<ulong, ulong> below, EngineLimits limits)
    {
        var model = game.Model;
        var open = state.Prompts.FirstOrDefault(p => p.Id == (string?)action.Params["prompt"]);
        if (open is null || !model.PromptById.TryGetValue(open.PromptId, out var def) || def.Input is null) return null;
        var budget = new Budget(limits);
        var domain = ActionInputs.Domain(def.Input, RuleEvaluators.Create(model, state, budget, player, allowRandom: false), state, budget, PromptHost.ArgScope(def, open.Args));
        if (!ActionInputs.TryRandom(domain, below, state, out var value)) return null;
        return new Dictionary<string, object?>(action.Params) { [PromptDef.InputName] = Values.Wire(value) };
    }
}
