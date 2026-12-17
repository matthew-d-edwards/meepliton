namespace Meepliton.Engine;

/// <summary>Answers "why can this player not do this action right now?" (see <see cref="GameEngine.Explain"/>).</summary>
internal static class ActionExplainer
{
    /// <summary>How many combinations of choices are tried before giving up on finding one that works.</summary>
    private const int ProbeBudget = 300;

    public static IReadOnlyList<ActionExplanation> Explain(CompiledGame game, GameState state, string playerId, string? actionId, EngineLimits limits)
    {
        var model = game.Model;
        var phase = model.PhaseById[state.Phase];
        List<string> ids = actionId is null ? [.. phase.Actions] : [actionId];
        var result = new List<ActionExplanation>();
        foreach (var id in ids)
        {
            if (!model.ActionById.TryGetValue(id, out var action))
            {
                result.Add(new ActionExplanation(id, id, false, "notInPhase", $"There is no action '{id}'."));
                continue;
            }
            result.Add(ExplainOne(model, state, playerId, phase, action, limits));
        }
        return result;
    }

    private static ActionExplanation ExplainOne(GameModel model, GameState state, string playerId, PhaseDef phase, ActionDef action, EngineLimits limits)
    {
        ActionExplanation No(string kind, string reason, string? path = null, string? ruleId = null, string? param = null) =>
            new(action.Id, action.Label, false, kind, reason, path, ruleId, param);

        if (state.IsOver) return No("over", "The game is over.");
        if (!state.PlayerById.ContainsKey(playerId)) return No("notActive", "You are not a player in this game.");
        if (state.Prompts.Any(p => p.Player == playerId)) return No("prompt", "Answer the open question first.");
        if (state.Prompts.FirstOrDefault(p => p.Blocks) is { } blocking) return No("prompt", $"Waiting for {state.PlayerById[blocking.Player].Name} to answer.");
        if (!phase.Actions.Contains(action.Id)) return No("notInPhase", $"'{action.Label}' is not available in the phase '{phase.Label}'.");
        try
        {
            if (!EvaluationCycle.ActivePlayers(model, state, new Budget(limits)).Contains(playerId))
                return No("notActive", "It's not your turn.");

            var budget = new Budget(limits);
            var probe = new Probe(action, RuleEvaluators.Create(model, state, budget, playerId, allowRandom: false), model, state, budget);
            if (probe.Walk(0, new Scope(null))) return new ActionExplanation(action.Id, action.Label, true);
            if (probe.FirstRefusal is { } r) return No(r.RuleId is null ? "require" : "denied", r.Message, r.Path, r.RuleId);
            return No("noCandidates", $"There is nothing to choose for '{probe.EmptyParam}' right now.", param: probe.EmptyParam);
        }
        catch (RuleException e)
        {
            return No("error", "Rule error: " + e.Message);
        }
    }

    /// <summary>Walks the parameters' candidates, trying each combination against the action's requirements and the check rules.</summary>
    private sealed class Probe(ActionDef action, IRuleEvaluator evaluator, GameModel model, GameState state, Budget budget)
    {
        private readonly ActionGate _gate = new(model, state, evaluator);
        private int _tried;

        public Refusal? FirstRefusal { get; private set; }

        public string? EmptyParam { get; private set; }

        public bool Walk(int index, Scope scope)
        {
            if (index == action.Params.Count)
            {
                _tried++;
                var refusal = _gate.Refuse(action, scope);
                FirstRefusal ??= refusal;
                return refusal is null;
            }
            var param = action.Params[index];
            var domain = ActionInputs.Domain(param, evaluator, state, budget, scope);
            if (domain.IsEmpty)
            {
                EmptyParam ??= param.Label;
                return false;
            }
            foreach (var value in ActionInputs.Samples(domain))
            {
                var inner = new Scope(scope);
                inner.Declare(param.Name, value);
                if (Walk(index + 1, inner)) return true;
                if (_tried >= ProbeBudget) return false;
            }
            return false;
        }
    }
}
