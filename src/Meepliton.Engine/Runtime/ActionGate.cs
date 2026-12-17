namespace Meepliton.Engine;

/// <summary>The yes/no part of step 1 of the cycle: may this action, with these parameters, be done now?</summary>
internal static class ActionGate
{
    /// <summary>Why the action is refused (the message of the first failing requirement), or null when it may be done.</summary>
    /// <exception cref="RuleException">A requirement did not give a true/false answer.</exception>
    public static string? Refuse(ActionDef action, IRuleEvaluator evaluator, Scope scope)
    {
        foreach (var r in action.Require)
        {
            if (evaluator.Evaluate(r.When.Node, scope) is not bool ok)
                throw new RuleException("A requirement did not give a true/false answer.");
            if (!ok) return r.Message;
        }
        return null;
    }
}
