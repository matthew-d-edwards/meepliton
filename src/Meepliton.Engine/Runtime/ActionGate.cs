namespace Meepliton.Engine;

/// <summary>Why an action may not be done: the message shown, and where in the definition the refusing rule is written.</summary>
/// <param name="Path">JSON path of the refusing condition, for example <c>actions[2].require[0].when</c>.</param>
/// <param name="RuleId">The id of the <c>check</c> rule that denied the action; null for a <c>require</c>.</param>
internal sealed record Refusal(string Message, string Path, string? RuleId = null);

/// <summary>The yes/no part of step 1 of the cycle: may this action, with these parameters, be done now?</summary>
internal sealed class ActionGate(GameModel model, GameState state, IRuleEvaluator evaluator)
{
    /// <summary>
    /// The first reason the action is refused, or null when it may be done: the action's own <c>require</c>s first, then
    /// every <c>check</c> rule that applies (format reference, 15.5), each in definition order.
    /// </summary>
    /// <param name="unfilled">Parameters not yet given: only the <c>require</c>s that do not ask about them are checked.</param>
    /// <exception cref="RuleException">A condition did not give a true/false answer.</exception>
    public Refusal? Refuse(ActionDef action, Scope scope, IReadOnlySet<string>? unfilled = null)
    {
        foreach (var r in action.Require)
        {
            if (unfilled is not null && AstNames.Referenced([r.When.Node]).Overlaps(unfilled)) continue;
            if (evaluator.Evaluate(r.When.Node, scope) is not bool ok)
                throw new RuleException("A requirement did not give a true/false answer.");
            if (!ok) return new Refusal(r.Message, r.When.Slot.Path);
        }
        if (unfilled is not null) return null;
        foreach (var (rule, self) in LiveRules.RulesFor(model, state, RuleDef.Check))
        {
            if (rule.Action is not null && rule.Action != action.Id) continue;
            var inner = new Scope(scope);
            inner.Declare("action", action.Id);
            if (self is not null) inner.Declare("self", self);
            var denied = evaluator.Evaluate(rule.If!.Node, inner) as bool?
                ?? throw new RuleException($"The 'if' of rule '{rule.Id}' must be true or false.");
            if (denied) return new Refusal(rule.Deny!, rule.If.Slot.Path, rule.Id);
        }
        return MovesNothing(action, scope) ? new Refusal("There is nothing to move", action.Effect.Slot.Path) : null;
    }

    /// <summary>
    /// A move that would move nothing is not a move: an action that only moves pieces, and perhaps ends the turn, when
    /// every place it moves from is empty (format reference, 13.5).
    /// </summary>
    private bool MovesNothing(ActionDef action, Scope scope)
    {
        if (evaluator is not Interpreter look) return false;
        var moves = 0;
        foreach (var statement in action.Effect.Statements)
        {
            if (statement is DoStmt { Fn: "finishTurn" }) continue;
            if (statement is not DoStmt { Fn: "move", Args.Count: >= 2 } move) return false;
            var what = look.Evaluate(move.Args[0], scope);
            if (what is string || (what is not null && look.CountOf(what) > 0)) return false;
            moves++;
        }
        return moves > 0;
    }
}
